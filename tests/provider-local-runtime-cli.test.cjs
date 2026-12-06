'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { parseArgs, runCli, safeError, pairLocalRuntime, runRuntimeService } = require('../provider-local-runtime/cli.cjs');
const { ProviderLocalVault } = require('../provider-local-runtime/vault.cjs');
const { LocalRuntimeTaskDO, handleLocalRuntimeRoute } = require('../provider-local-runtime/bridge-worker.mjs');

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
  assert.equal(parseArgs(['pair', '--gateway', 'https://gateway.example.test', '--account', 'account-1']).gateway, 'https://gateway.example.test');
  assert.equal(parseArgs(['serve']).command, 'serve');
  assert.throws(() => parseArgs(['pair']), error => error.code === 'CLI_GATEWAY_REQUIRED');
  assert.throws(() => parseArgs(['pair', '--gateway', 'https://gateway.example.test']), error => error.code === 'CLI_ACCOUNT_REQUIRED');
  assert.throws(() => parseArgs(['serve', '--gateway', 'https://gateway.example.test']), error => error.code === 'CLI_FLAG_NOT_ALLOWED');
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


test('PLR-CLI-008: pairing sends only account metadata and persists the returned runtime registration', async t => {
  const identity = crypto.generateKeyPairSync('ed25519');
  const publicKeyJwk = identity.publicKey.export({ format: 'jwk' });
  let saved = null, sent = null;
  const scopes = ['offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'];
  const vault = {
    getRuntimeIdentity: () => null,
    getOrCreateHostId: async () => 'urn:uuid:123e4567-e89b-42d3-a456-426614174000',
    getOrCreateRuntimeIdentity: async () => ({ public_key_jwk: publicKeyJwk }),
    list: () => [{
      id: 'openai-local-account-01', provider: 'openai', auth_mode: 'openai_chatgpt_siwc',
      subject: 'verified-subject', scopes
    }],
    get: () => ({ subject: 'verified-subject', access_token: 'must-not-send', refresh_token: 'must-not-send' }),
    saveRuntimeRegistration: async value => {
      saved = value;
      return { runtime_id: value.runtimeId, gateway_url: 'https://gateway.example.test', accounts: 1 };
    }
  };
  const result = await pairLocalRuntime({
    vault, gateway: 'https://gateway.example.test/', pairingCode: 'A'.repeat(32), accountIds: ['openai-local-account-01'],
    listModelsImpl: async () => [{ slug: 'gpt-local', display_name: 'GPT Local' }],
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://gateway.example.test/api/local-runtime/pair/complete');
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true, runtime_id: 'runtime-id-00000001', status: 'active' }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
  });
  assert.equal(result.runtime_id, 'runtime-id-00000001');
  assert.equal(saved.runtimeId, 'runtime-id-00000001');
  assert.equal(sent.accounts.length, 1);
  assert.equal(sent.accounts[0].provider, 'openai');
  assert.equal(sent.accounts[0].models[0].slug, 'gpt-local');
  assert.equal(sent.accounts[0].subject_hash, crypto.createHash('sha256').update('verified-subject').digest('hex'));
  assert.doesNotMatch(JSON.stringify(sent), /must-not-send|access_token|refresh_token/);
});

test('PLR-CLI-009: signed runtime service recovers a lost acknowledgement without invoking the model twice', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  const accountId = 'openai-local-account-01';
  await vault.put({
    id: accountId, provider: 'openai', auth_mode: 'openai_chatgpt_siwc',
    subject: 'verified-local-subject',
    scopes: ['openid', 'profile', 'email', 'offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'],
    access_token: 'access-token-value-123456',
    refresh_token: 'refresh-token-value-123456',
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    client_id: 'oaiapp_localruntime12345',
    id_token: 'eyJhbGciOiJSUzI1NiIsImtpZCI6InRlc3QifQ.eyJzdWIiOiJsb2NhbCJ9.' + 'A'.repeat(120),
    ext_agent_host_id: hostId,
    issuer: 'https://auth.openai.com',
    token_type: 'Bearer'
  });
  const identity = await vault.getOrCreateRuntimeIdentity();
  const runtimeId = 'runtime-id-00000001';
  await vault.saveRuntimeRegistration({ runtimeId, gatewayUrl: 'https://gateway.example.test/' });

  class MemoryStorage {
    constructor() { this.values = new Map(); }
    async get(key) { return this.values.get(key) ?? null; }
    async put(key, value) { this.values.set(key, structuredClone(value)); }
    async delete(key) { return this.values.delete(key); }
    async list(options = {}) {
      const prefix = options.prefix || '';
      return new Map([...this.values.entries()].filter(([key]) => key.startsWith(prefix)));
    }
  }
  const storage = new MemoryStorage();
  const taskId = '123e4567-e89b-42d3-a456-426614174000';
  const owner = 'owner-local-runtime';
  await storage.put('runtime', {
    runtime_id: runtimeId, owner, host_id: hostId,
    public_key_jwk: identity.public_key_jwk,
    device_label: 'test', accounts: [{
      account_id: accountId, provider: 'openai', auth_mode: 'openai_chatgpt_siwc',
      subject_hash: crypto.createHash('sha256').update('verified-local-subject').digest('hex'),
      scopes: ['offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'],
      models: [{ slug: 'gpt-local', display_name: 'GPT Local' }]
    }],
    status: 'active', created_at: new Date().toISOString(), last_seen_at: null
  });
  await storage.put('task:' + taskId, {
    task_id: taskId, runtime_id: runtimeId, owner, account_id: accountId,
    provider: 'openai', model: 'gpt-local',
    request: { model: 'gpt-local', input: [{ role: 'user', content: 'hello from AgentOS' }] },
    consent_id: '123e4567-e89b-42d3-a456-426614174001',
    consent_expires_at: Date.now() + 300000,
    created_at: new Date().toISOString(), expires_at: Date.now() + 600000,
    status: 'pending', lease_token: null, lease_expires_at: null, result: null, error_code: null
  });
  const runtime = new LocalRuntimeTaskDO({ id: { toString: () => runtimeId }, storage }, {});
  const stub = { fetch: (url, init) => runtime.fetch(new Request(url, init)) };
  const env = { LOCAL_RUNTIME_TASKS: {
    idFromName: () => ({ toString: () => runtimeId }),
    idFromString: id => { if (id !== runtimeId) throw new Error('unknown runtime'); return { toString: () => runtimeId }; },
    get: () => stub
  } };
  let modelCalls = 0, loseFirstAck = true;
  const fetchBridge = async (url, init) => {
    const response = await handleLocalRuntimeRoute(new Request(url, init), env, new URL(url), async () => owner);
    if (url.endsWith('/api/local-runtime/tasks/ack') && loseFirstAck) {
      loseFirstAck = false;
      return new Response(JSON.stringify({ ok: false, code: 'SIMULATED_RESPONSE_LOST' }), { status: 502 });
    }
    return response;
  };
  await assert.rejects(runRuntimeService({
    vault, fetchImpl: fetchBridge, maxPolls: 1,
    listModelsImpl: async () => [{ slug: 'gpt-local', display_name: 'GPT Local' }],
    runResponsesImpl: async ({ request }) => {
      modelCalls++;
      assert.equal(request.input[0].content, 'hello from AgentOS');
      return { completed: true, text: 'local result', usage: { total_tokens: 3 } };
    },
    sleep: async () => {}
  }), error => error.code === 'SIMULATED_RESPONSE_LOST');
  assert.equal(modelCalls, 1);
  assert.ok(vault.getPendingRuntimeAck());

  const recovered = await runRuntimeService({
    vault, fetchImpl: fetchBridge, maxPolls: 1,
    listModelsImpl: async () => [{ slug: 'gpt-local', display_name: 'GPT Local' }],
    runResponsesImpl: async () => { modelCalls++; throw new Error('must not invoke again'); },
    sleep: async () => {}
  });
  assert.equal(recovered.completed, 0);
  assert.equal(modelCalls, 1);
  assert.equal(vault.getPendingRuntimeAck(), null);
  const savedTask = await storage.get('task:' + taskId);
  assert.equal(savedTask.status, 'completed');
  assert.equal(savedTask.result.text, 'local result');
  vault.close();
});
