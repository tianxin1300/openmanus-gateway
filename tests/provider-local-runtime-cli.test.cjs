'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { parseArgs, runCli, safeError } = require('../provider-local-runtime/cli.cjs');

const passphrase = 'cli-test-vault-passphrase';

function output() {
  let value = '';
  return { write: chunk => { value += String(chunk); }, get value() { return value; } };
}

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'local-runtime-cli-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

function runOptions(argv, directory, extras = {}) {
  return {
    argv: [...argv, '--vault-dir', directory],
    stdin: extras.stdin || Readable.from([]),
    stdout: extras.stdout || output(),
    stderr: extras.stderr || output(),
    readSecretImpl: async () => passphrase,
    ...extras
  };
}

test('PLR-CLI-001: parser supports only explicit local runtime commands and rejects passphrase arguments', () => {
  assert.equal(parseArgs(['--help']).command, 'help');
  assert.equal(parseArgs(['login', '--plan-usage']).planUsage, true);
  assert.equal(parseArgs(['models', '--account', 'account-1']).accountId, 'account-1');
  assert.throws(() => parseArgs(['models']), error => error.code === 'CLI_ACCOUNT_REQUIRED');
  assert.throws(() => parseArgs(['responses', '--account', 'account-1']), error => error.code === 'CLI_ACCOUNT_AND_MODEL_REQUIRED');
  assert.throws(() => parseArgs(['accounts', '--passphrase', 'secret']), error => error.code === 'CLI_FLAG_UNSUPPORTED');
  assert.throws(() => parseArgs(['models', '--plan-usage', '--account', 'a']), error => error.code === 'CLI_FLAG_NOT_ALLOWED');
  assert.throws(() => parseArgs(['models', '--account', 'a', '--model', 'ignored']), error => error.code === 'CLI_FLAG_NOT_ALLOWED');
});

test('PLR-CLI-002: init creates a local encrypted vault and accounts lists metadata only', async t => {
  const directory = await fixture(t);
  const initOut = output();
  assert.equal(await runCli(runOptions(['init'], directory, { stdout: initOut })), 0);
  assert.match(initOut.value, /Local encrypted vault initialized/);
  const accountsOut = output();
  assert.equal(await runCli(runOptions(['accounts'], directory, { stdout: accountsOut })), 0);
  assert.match(accountsOut.value, /No local provider accounts/);
  assert.doesNotMatch(accountsOut.value, /access_token|refresh_token|client_secret/);
});

test('PLR-CLI-003: login prints same-machine authorization URL and reports only non-secret account metadata', async t => {
  const directory = await fixture(t);
  const stdout = output();
  let closeCount = 0;
  const result = await runCli(runOptions(['login', '--plan-usage'], directory, {
    stdout,
    deps: {
      startSiwcAuthorization: async ({ hostId, planUsage }) => {
        assert.match(hostId, /^urn:uuid:/);
        assert.equal(planUsage, true);
        return {
          authorizationUrl: 'https://auth.openai.com/oauth/authorize?state=one-time-state',
          waitForCallback: async () => ({ code: 'one-time-code', state: 'one-time-state' }),
          close: async () => { closeCount++; }
        };
      },
      completeSiwcAuthorization: async ({ planUsage }) => ({
        account: { id: 'local-account-1', access_token: 'must-not-print' },
        plan_usage_enabled: planUsage
      })
    }
  }));
  assert.equal(result, 0);
  assert.match(stdout.value, /same machine/);
  assert.match(stdout.value, /https:\/\/auth\.openai\.com/);
  assert.match(stdout.value, /local-account-1/);
  assert.match(stdout.value, /Plan Usage enabled: yes/);
  assert.doesNotMatch(stdout.value, /must-not-print|one-time-code/);
  assert.equal(closeCount, 1);
});

test('PLR-CLI-004: models and Responses stream through injected local provider adapters', async t => {
  const directory = await fixture(t);
  const modelsOut = output();
  assert.equal(await runCli(runOptions(['models', '--account', 'local-account-1'], directory, {
    stdout: modelsOut,
    deps: { listSiwcModels: async () => [{ slug: 'gpt-local', display_name: 'GPT Local' }] }
  })), 0);
  assert.match(modelsOut.value, /gpt-local\tGPT Local/);

  const responseOut = output();
  assert.equal(await runCli(runOptions(['responses', '--account', 'local-account-1', '--model', 'gpt-local'], directory, {
    stdin: Readable.from(['hello local model']),
    stdout: responseOut,
    deps: {
      runSiwcResponses: async ({ request, onEvent }) => {
        assert.equal(request.model, 'gpt-local');
        assert.equal(request.input[0].content, 'hello local model');
        await onEvent({ type: 'response.output_text.delta', delta: 'Hello from local SIWC' });
        return { completed: true, usage: { total_tokens: 4 } };
      }
    }
  })), 0);
  assert.match(responseOut.value, /Hello from local SIWC/);
  assert.match(responseOut.value, /"total_tokens":4/);
});

test('PLR-CLI-005: logout reports local token clearing separately from remote revocation', async t => {
  const directory = await fixture(t);
  const stdout = output();
  assert.equal(await runCli(runOptions(['logout', '--account', 'local-account-1'], directory, {
    stdout,
    deps: { revokeSiwcCredential: async () => ({
      local_tokens_cleared: true, remote_revocation_confirmed: false,
      code: 'SIWC_REMOTE_REVOCATION_UNCONFIRMED'
    }) }
  })), 0);
  assert.match(stdout.value, /Local tokens cleared/);
  assert.match(stdout.value, /Remote revocation confirmed: no/);
  assert.match(stdout.value, /still cleared/);
});

test('PLR-CLI-006: CLI errors never echo raw provider messages or secret material', async t => {
  const error = new Error('provider response included secret_access_token_value');
  error.code = 'SIWC_PROVIDER_FAILURE';
  error.status = 401;
  error.requestId = 'req_cli_test';
  const formatted = safeError(error);
  assert.match(formatted, /SIWC_PROVIDER_FAILURE/);
  assert.match(formatted, /HTTP 401/);
  assert.match(formatted, /req_cli_test/);
  assert.doesNotMatch(formatted, /secret_access_token_value/);

  const directory = await fixture(t);
  const stderr = output();
  const result = await runCli(runOptions(['models', '--account', 'account-1'], directory, {
    stderr,
    deps: { listSiwcModels: async () => { throw error; } }
  }));
  assert.equal(result, 1);
  assert.match(stderr.value, /SIWC_PROVIDER_FAILURE/);
  assert.doesNotMatch(stderr.value, /secret_access_token_value/);
});

test('PLR-CLI-007: non-interactive passphrase input is rejected rather than read from argv or environment', async () => {
  const stderr = output();
  const result = await runCli({
    argv: ['init'],
    stdin: Readable.from([]),
    stdout: output(),
    stderr
  });
  assert.equal(result, 1);
  assert.match(stderr.value, /CLI_INTERACTIVE_TTY_REQUIRED/);
});
