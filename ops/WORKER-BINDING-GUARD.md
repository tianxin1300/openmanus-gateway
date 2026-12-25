# Gateway Worker binding guard

This guard protects the production `openmanus-gateway` Worker during Cloudflare Workers Builds deployments.

## Baseline

`ops/worker-binding-manifest.json` is the reviewed, values-free allowlist of production binding names and binding types. It records 60 bindings: 51 `plain_text`, 5 `secret_text`, 2 Durable Object namespaces, 1 KV namespace, and 1 Service binding.

The manifest deliberately contains no values, resource IDs, secret material, or credentials. A name or type change is a configuration change and must be reviewed explicitly in a PR before the manifest is updated.

## Cloudflare Workers Builds commands

The production Worker is deployed by the existing Cloudflare Workers Builds Git integration for `main`, not by the Pages workflow or the GitHub Actions Relay.

Set only the production command strings in the existing Worker Build configuration:

- Build command: `npm run build && node scripts/worker-binding-guard.mjs validate`
- Deploy command: `node scripts/worker-binding-guard.mjs deploy`

Keep the existing repository connection, `main` branch, build token, root directory, path filters, and all other Build settings unchanged. Do not edit Worker runtime bindings, `wrangler.toml` structure, variable values, variable types, or secret configuration as part of this guard.

The guarded deploy requires the Cloudflare Build runtime to expose `CLOUDFLARE_API_TOKEN` to the deploy command. `CLOUDFLARE_ACCOUNT_ID` may be provided by the Build environment; otherwise the script resolves exactly one account via `wrangler whoami --json`. If credentials or an unambiguous account cannot be resolved, deployment stops before invoking Wrangler.

## Deployment behavior

1. Validate the manifest.
2. Read the bindings from the active production Worker version via the Cloudflare Workers API.
3. Compare the live pre-deploy name/type set with the manifest. Any missing, extra, or type-changed binding blocks deployment before upload.
4. Snapshot the active 100% deployment version for rollback.
5. Run `wrangler deploy --keep-vars`.
6. Read the active deployed version's bindings again and compare them with the pre-deploy snapshot.
7. If a name disappears or a type changes, run `wrangler rollback` to the previous active version, verify that the previous binding set and active version are restored, and fail the build even when rollback succeeds.
8. If rollback cannot be verified, fail the build with an explicit rollback failure.

This is a fail-closed name/type guard. It does not read, log, compare, copy, or restore binding values. It does not create secrets, encrypt variables, or change configuration structure.

## Updating the baseline

A binding addition, removal, or type change requires an owner-reviewed PR that updates the manifest and its tests. Do not update the manifest automatically from live Cloudflare state: doing so would turn accidental production drift into an accepted baseline.
