# my-github-mcp Worker

This directory contains the standalone Cloudflare Worker that exposes the repository's
GitHub MCP tools. It is deployed independently from the `openmanus-gateway` Worker.

## Workers Builds configuration

The Cloudflare Workers Builds configuration is attached to the existing production
script `my-github-mcp` and the GitHub repository
`tianxin1300/openmanus-gateway`.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root directory | `/integrations/my-github-mcp` |
| Path include filter | `integrations/my-github-mcp/**` |
| Path exclude filter | None |
| Build command | `echo 'No build step required'` |
| Deploy command | `npx wrangler deploy` |
| Wrangler configuration | `integrations/my-github-mcp/wrangler.toml` |
| Wrangler entrypoint | `worker.js` |
| Worker script name | `my-github-mcp` |

Automatic builds are enabled. A push to `main` triggers this Worker build only when
the changed paths match `integrations/my-github-mcp/**`. Changes elsewhere in the
monorepo (including the Gateway root) do not trigger this Worker build.

The dedicated Wrangler file is required: do not run this deployment from the
repository root, whose `wrangler.toml` targets `openmanus-gateway`. The
`keep_vars = true` setting preserves existing production variables and bindings.

## Runtime credentials and bindings

Production requires two Cloudflare `secret_text` bindings on the **`my-github-mcp` Worker**:

- `MCP_DISPATCH_TOKEN` — authenticates the existing public MCP Connector. Keep its current value unless intentionally rotating the Connector credential.
- `GATEWAY_GITHUB_TOKEN` — the GitHub API token used by the direct Bearer path in `worker.js`. Set this exact binding name when provisioning or rotating the GitHub token.

Create/update these secrets in Cloudflare Worker settings (or with `wrangler secret put` from this integration directory). Do not put secret values in this repository, a Wrangler `[vars]` section, build environment variables, documentation, or logs. The Wrangler configuration deliberately declares names only, never values.

## MCP tool inventory

## Request authentication and execution paths

The public Connector remains connected directly to:

`https://my-github-mcp.tianxinyuan881.workers.dev/mcp`

Every public MCP request must pass the existing `Authorization: Bearer <MCP_DISPATCH_TOKEN>` check at the Worker HTTP boundary. A direct Bearer call does not need caller-supplied Gateway HMAC headers or a GitHub App user-installation binding. For direct GitHub API operations, the Worker uses its server-side `GATEWAY_GITHUB_TOKEN` secret; the token is never returned to the Connector. The existing `MCP_DISPATCH_TOKEN` remains the Connector access credential and is not repurposed as the GitHub API token.

Gateway-originated internal calls continue to use the existing signed `X-Openmanus-Context` / `X-Openmanus-Signature` path, including the Gateway-provided Installation Token, task Manifest, request correlation, SHA checks and HMAC verification. The direct Bearer path and the internal HMAC path coexist; the public Connector is not redirected to Gateway and no OAuth flow is introduced.

Direct Bearer operations are restricted server-side: writes to `main`, merge/rollback operations, path traversal and sensitive Secrets/credential paths are rejected. Other repository reads, non-main file updates through the existing Relay, and allowed workflow dispatches remain available. The fixed main L4 validation adapter and Gateway-originated internal calls continue to use the private `GATEWAY` Service Binding with their existing signed service context.

The Worker currently declares these tools in its MCP `tools/list` response:

| Tool | Purpose |
| --- | --- |
| `dispatch_workflow` | Dispatch through the controlled Relay using either a direct Bearer-authenticated Installation Token or signed Gateway context; the fixed main L4 adapter remains available. |
| `get_task_status` | Read persisted Runner status and log-delivery evidence for the Gateway-configured `AGENT_USER`; read-only and service-authenticated. |
| `get_file` | Read a file from the allowlisted repository. |
| `update_file` | Update a file in the allowlisted repository. |

The source declaration is the inventory contract, not proof that a particular
production deployment is serving it. Verify the deployed Worker version and call
`tools/list` against the production endpoint after a successful Workers Build.

### Fixed main L4 validation adapter

One deliberately narrow exception is accepted through `dispatch_workflow` without
a caller-supplied Gateway context. Its complete argument contract is exactly:

```json
{
  "target_workflow": "test-project.yml",
  "target_ref": "main",
  "target_inputs": {
    "ref": "main",
    "authorize_l4": "yes"
  }
}
```

The MCP Worker generates the task_id and request_id itself, then signs a short-lived
service context with the existing shared service secret for the Gateway's dedicated
`/api/internal/mcp/l4-dispatch` endpoint. It reaches Gateway only through the dedicated
`GATEWAY` Service Binding (not a public URL). Gateway verifies the bearer token and HMAC
context, binds the configured `AGENT_USER`, and dispatches through the existing
`MY_GITHUB_MCP` Service Binding. The Relay independently requires the GitHub App
Installation actor, exact main/ref/authorization inputs, and Gateway-generated IDs.

No caller-provided task identity or extra input is accepted by this adapter. It does
not authorize other workflows, refs, merge operations, or production deployments.
The `GATEWAY` Service Binding is restricted to this internal Gateway endpoint by code;
Gateway-originated ordinary MCP operations continue to require their existing signed
Gateway authorization context. Direct Connector calls use the separately described
Bearer-authenticated path and the `GATEWAY_GITHUB_TOKEN` secret; this does not
disable or weaken HMAC validation for Gateway-originated requests.
In particular, `get_task_status` must only be invoked with its intended
service-authenticated context. If Gateway authorization-context validation fails,
fix the legitimate server-side context injection; never bypass authorization or
weaken the Worker checks.

## Deployment verification

For each intended release, retain evidence for all four independent checks:

1. A Workers Build was created by the configured GitHub push trigger.
2. That build completed successfully.
3. Cloudflare reports a new production Worker version.
4. The deployed version's source revision equals the exact Git commit that caused
   the build (for a merge, the corresponding merge commit SHA).

A configured trigger or a successful Gateway deployment alone is not sufficient
to claim that this Worker was automatically deployed. Do not manually upload or
deploy this Worker to manufacture build evidence.
