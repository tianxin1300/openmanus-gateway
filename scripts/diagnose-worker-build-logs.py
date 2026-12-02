#!/usr/bin/env python3
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
TOKEN = os.environ["CLOUDFLARE_API_TOKEN"]
ACCOUNT = os.environ["CLOUDFLARE_ACCOUNT_ID"]
BUILDS = [
    "4a42e2da-abbb-427d-8e25-1863d0947dcc",
    "60c19dec-82b2-421c-8dae-e6cf185e17ac",
]
BASE = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/builds/builds/"

def get_json(url):
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {TOKEN}"}, method="GET")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            status = response.status
            body = response.read()
    except urllib.error.HTTPError as error:
        status = error.code
        body = error.read()
    except Exception as error:
        return 0, {"success": False, "errors": [{"message": type(error).__name__}]}
    try:
        return status, json.loads(body.decode("utf-8", "replace"))
    except Exception:
        return status, {"success": False, "errors": [{"message": "response was not valid JSON"}]}

def redact(value):
    value = str(value)
    value = re.sub(r"(?i)Bearer\s+\S+", "Bearer [REDACTED]", value)
    value = re.sub(r"(?i)(token|secret|password|api[_-]?key)(\s*[:=]\s*)[^\s,;]+", r"\1\2[REDACTED]", value)
    value = re.sub(r"\b[A-Fa-f0-9]{64,}\b", "[LONG_HEX_REDACTED]", value)
    value = re.sub(r"(?i)([?&](?:token|key|secret|password)=)[^&\s]+", r"\1[REDACTED]", value)
    return value[:1200]

summary = []
for build_id in BUILDS:
    meta_status, meta = get_json(BASE + build_id)
    logs_status, logs = get_json(BASE + build_id + "/logs")
    (OUT / f"metadata-{build_id}.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    (OUT / f"logs-{build_id}.json").write_text(json.dumps(logs, ensure_ascii=False), encoding="utf-8")
    summary.append(f"BUILD {build_id}")
    summary.append(f"metadata_http={meta_status} logs_http={logs_status}")
    if meta.get("success"):
        result = meta.get("result") or {}
        trigger = result.get("build_trigger_metadata") or {}
        for key in ("build_outcome", "status", "commit_hash", "created_on", "modified_on", "running_on", "stopped_on"):
            if result.get(key) is not None:
                summary.append(f"{key}={redact(result[key])}")
        for key in ("branch", "build_command", "build_trigger_source", "author"):
            if trigger.get(key) is not None:
                summary.append(f"trigger.{key}={redact(trigger[key])}")
    else:
        for error in meta.get("errors", []):
            summary.append("metadata_error=" + redact(error.get("message", "unknown")))
    if logs.get("success"):
        result = logs.get("result") or {}
        summary.append(f"logs_truncated={result.get('truncated', False)}")
        for row in result.get("lines", []):
            message = row[-1] if isinstance(row, list) and row else row
            message = str(message)
            if re.search(r"error|failed|failure|exit|10067|10069|quota|limit|namespace|worker|wrangler|npm|node|build", message, re.I):
                summary.append("log=" + redact(message))
    else:
        for error in logs.get("errors", []):
            summary.append("logs_error=" + redact(error.get("message", "unknown")))
    summary.append("")

(OUT / "summary.txt").write_text("\n".join(summary) + "\n", encoding="utf-8")
