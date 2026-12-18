#!/usr/bin/env python3
"""Stream real Workbench GitHub Actions step output to the Gateway using GitHub OIDC."""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request


AUDIENCE = "openmanus-runner-log-v1"


def secret_values():
    names = (
        "SECRET_CANARY", "OPENMANUS_USER_TOKEN", "GH_TOKEN", "GITHUB_TOKEN",
        "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY", "CF_API_TOKEN",
        "OPENROUTER_KEYS", "WORKBENCH_E2E_SECRET", "WORKER_TEST_TOKEN",
        "BOOTSTRAP_SECRET", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"
    )
    values = []
    for name in names:
        value = os.environ.get(name, "")
        if not value:
            continue
        if len(value) >= 4:
            values.append(value)
        if name == "OPENROUTER_KEYS":
            values.extend(part.strip() for part in value.split(",") if len(part.strip()) >= 4)
        if "\n" in value or "\r" in value:
            values.extend(part for part in value.splitlines() if len(part) >= 4)
    for name, value in os.environ.items():
        if any(marker in name.upper() for marker in ("_TOKEN", "_SECRET", "_PASSWORD", "_API_KEY", "_PRIVATE_KEY")):
            if value and len(value) >= 8:
                values.append(value)
    return sorted(set(values), key=len, reverse=True)


def redact_line(line, secrets):
    for secret in secrets:
        if secret:
            line = line.replace(secret, "[REDACTED]")
    return line


def oidc_token():
    endpoint = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL", "")
    request_token = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "")
    if not endpoint or not request_token:
        raise RuntimeError("GitHub Actions OIDC is unavailable")
    separator = "&" if "?" in endpoint else "?"
    url = endpoint + separator + urllib.parse.urlencode({"audience": AUDIENCE})
    request = urllib.request.Request(url, headers={"Authorization": "Bearer " + request_token})
    with urllib.request.urlopen(request, timeout=15) as response:
        payload = json.loads(response.read().decode("utf-8"))
    value = payload.get("value", "")
    if not value:
        raise RuntimeError("GitHub Actions did not issue an OIDC token")
    return value


def post_line(endpoint, token, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        endpoint, data=body, method="POST",
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        if response.status not in (200, 202):
            raise RuntimeError("Gateway rejected Runner log event")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", required=True)
    parser.add_argument("--done-file", required=True)
    args = parser.parse_args()

    endpoint = os.environ.get("GATEWAY_RUNNER_LOG_URL", "")
    request_id = os.environ.get("REQUEST_ID", "")
    task_id = os.environ.get("TASK_ID", "")
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    run_id = os.environ.get("GITHUB_RUN_ID", "")
    sha = os.environ.get("GITHUB_SHA", "")
    job_id = os.environ.get("RUNNER_LOG_SOURCE_JOB") or os.environ.get("GITHUB_JOB", "")
    run_attempt = os.environ.get("GITHUB_RUN_ATTEMPT", "1")
    workflow = os.environ.get("RUNNER_LOG_WORKFLOW", "")
    step = os.environ.get("RUNNER_LOG_STEP", "Workbench Runner")
    if not endpoint.startswith("https://") or not request_id or not task_id or not repo or not run_id or not sha or not job_id or not workflow:
        raise RuntimeError("Runner log context is incomplete")
    if not run_attempt.isdigit() or not 1 <= int(run_attempt) <= 1000:
        raise RuntimeError("Runner attempt identity is invalid")

    offset = 0
    source_sequence = 0
    pending = ""
    token = ""
    token_refresh_at = 0.0
    secrets = secret_values()

    while True:
        try:
            with open(args.file, "rb") as stream:
                stream.seek(offset)
                chunk = stream.read()
                offset = stream.tell()
            if chunk:
                pending += chunk.decode("utf-8", errors="replace")
        except FileNotFoundError:
            pass

        lines = pending.split("\n")
        pending = lines.pop()
        if os.path.exists(args.done_file) and pending:
            lines.append(pending)
            pending = ""
        for raw_line in lines:
            raw_line = raw_line.rstrip("\r")
            if not raw_line:
                continue
            source_sequence += 1
            if not token or time.monotonic() >= token_refresh_at:
                token = oidc_token()
                if token not in secrets:
                    secrets.append(token)
                token_refresh_at = time.monotonic() + 180
            line = redact_line(raw_line, secrets + ([token] if token else []))
            if not line:
                continue
            payload = {
                "request_id": request_id,
                "task_id": task_id,
                "repo": repo,
                "workflow": workflow,
                "run_id": run_id,
                "sha": sha,
                "job_id": job_id,
                "source_attempt": int(run_attempt),
                "step": step,
                "source_sequence": source_sequence,
                "line": line[:8000]
            }
            delivered = False
            last_error = None
            for attempt in range(5):
                try:
                    post_line(endpoint, token, payload)
                    delivered = True
                    break
                except urllib.error.HTTPError as error:
                    if error.code == 401 and attempt < 4:
                        token = oidc_token()
                        if token not in secrets:
                            secrets.append(token)
                        token_refresh_at = time.monotonic() + 180
                    elif error.code in (408, 429, 500, 502, 503, 504) and attempt < 4:
                        time.sleep(min(2 ** attempt, 8))
                    else:
                        last_error = error
                        break
                except Exception as error:
                    last_error = error
                    if attempt < 4:
                        time.sleep(min(2 ** attempt, 8))
            if not delivered:
                raise RuntimeError("Runner log delivery failed") from last_error

        if os.path.exists(args.done_file):
            break
        time.sleep(0.5)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("Runner log streaming failed; no credential values were emitted.", file=sys.stderr)
        sys.exit(1)
