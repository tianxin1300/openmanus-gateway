'use strict';

const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { ProviderLocalVault } = require('./vault.cjs');
const {
  startSiwcAuthorization,
  completeSiwcAuthorization,
  revokeSiwcCredential,
  listSiwcModels,
  runSiwcResponses
} = require('./siwc.cjs');

const DEFAULT_VAULT_DIR = path.join(os.homedir(), '.openmanus-gateway', 'provider-vault');
const COMMANDS = new Set(['init', 'accounts', 'login', 'models', 'responses', 'logout', 'pair', 'serve']);
const SIWC_PLAN_SCOPES = ['offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'];

function cliFail(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function parseArgs(argv) {
  if (!Array.isArray(argv)) throw cliFail('CLI_ARGUMENTS_INVALID');
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === 'help') return { command: 'help' };
  const command = argv[0];
  if (!COMMANDS.has(command)) throw cliFail('CLI_COMMAND_UNSUPPORTED');
  const result = {
    command, vaultDir: DEFAULT_VAULT_DIR, accountId: null, accountIds: [], model: null,
    planUsage: false, gateway: null, deviceLabel: null
  };
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help') return { command: 'help' };
    if (arg === '--plan-usage') {
      if (command !== 'login') throw cliFail('CLI_FLAG_NOT_ALLOWED');
      result.planUsage = true;
      continue;
    }
    if (['--vault-dir', '--account', '--model', '--gateway', '--device-label'].includes(arg)) {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw cliFail('CLI_FLAG_VALUE_REQUIRED');
      if (arg === '--vault-dir') result.vaultDir = path.resolve(value);
      if (arg === '--account') {
        if (command === 'pair') result.accountIds.push(value);
        else result.accountId = value;
      }
      if (arg === '--model') result.model = value;
      if (arg === '--gateway') result.gateway = value;
      if (arg === '--device-label') result.deviceLabel = value;
      continue;
    }
    throw cliFail('CLI_FLAG_UNSUPPORTED');
  }
  if (command !== 'responses' && result.model) throw cliFail('CLI_FLAG_NOT_ALLOWED');
  if (command === 'models' || command === 'logout') {
    if (!result.accountId) throw cliFail('CLI_ACCOUNT_REQUIRED');
  }
  if (command === 'responses' && (!result.accountId || !result.model)) {
    throw cliFail('CLI_ACCOUNT_AND_MODEL_REQUIRED');
  }
  if (command === 'pair' && !result.gateway) throw cliFail('CLI_GATEWAY_REQUIRED');
  if (command === 'pair' && !result.accountIds.length) throw cliFail('CLI_ACCOUNT_REQUIRED');
  if (command === 'pair' && new Set(result.accountIds).size !== result.accountIds.length) throw cliFail('CLI_ACCOUNT_DUPLICATE');
  if (command !== 'pair' && result.accountIds.length) throw cliFail('CLI_FLAG_NOT_ALLOWED');
  if (command !== 'pair' && (result.gateway || result.deviceLabel)) throw cliFail('CLI_FLAG_NOT_ALLOWED');
  if (command === 'pair' && (result.accountId || result.model || result.planUsage)) throw cliFail('CLI_FLAG_NOT_ALLOWED');
  if (command === 'serve' && (result.accountId || result.model || result.planUsage)) throw cliFail('CLI_FLAG_NOT_ALLOWED');
  if (command === 'init' || command === 'accounts') {
    if (result.accountId || result.model || result.planUsage || result.gateway || result.deviceLabel) throw cliFail('CLI_FLAG_NOT_ALLOWED');
  }
  return result;
}

async function readSecret(label, input = process.stdin, output = process.stdout) {
  if (!input || !input.isTTY || typeof input.setRawMode !== 'function') throw cliFail('CLI_INTERACTIVE_TTY_REQUIRED');
  const previousRaw = Boolean(input.isRaw);
  if (typeof input.setEncoding === 'function') input.setEncoding('utf8');
  output.write(label || 'Vault passphrase: ');
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let secret = '';
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      input.off('data', onData);
      try { input.setRawMode(previousRaw); } catch {}
      input.pause();
      output.write('\n');
    };
    const onData = chunk => {
      for (const character of String(chunk)) {
        if (character === '\u0003') {
          cleanup();
          reject(cliFail('CLI_CANCELLED'));
          return;
        }
        if (character === '\r' || character === '\n' || character === '\u0004') {
          cleanup();
          if (!secret) reject(cliFail('CLI_PASSPHRASE_REQUIRED'));
          else resolve(secret);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          secret = secret.slice(0, -1);
          continue;
        }
        if (character.charCodeAt(0) >= 32 && character !== '\u0000') secret += character;
      }
    };
    input.on('data', onData);
  });
}

async function readInput(stream, maximumBytes = 1024 * 1024) {
  let value = '';
  for await (const chunk of stream) {
    value += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    if (Buffer.byteLength(value, 'utf8') > maximumBytes) throw cliFail('CLI_INPUT_TOO_LARGE');
  }
  if (!value.trim()) throw cliFail('CLI_INPUT_REQUIRED');
  return value.trim();
}

function safeError(error) {
  const parts = [error && error.code || 'LOCAL_RUNTIME_ERROR'];
  if (error && Number.isInteger(error.status) && error.status > 0) parts.push('HTTP ' + error.status);
  if (error && error.providerErrorCode) parts.push('provider_code=' + error.providerErrorCode);
  if (error && error.requestId) parts.push('request_id=' + error.requestId);
  return parts.join(' ');
}

function helpText() {
  return [
    'OpenManus Gateway Local Runtime',
    '',
    'Commands:',
    '  init [--vault-dir DIR]',
    '  accounts [--vault-dir DIR]',
    '  login [--account ID] [--plan-usage] [--vault-dir DIR]',
    '  models --account ID [--vault-dir DIR]',
    '  responses --account ID --model SLUG [--vault-dir DIR] < prompt.txt',
    '  logout --account ID [--vault-dir DIR]',
    '  pair --gateway HTTPS_ORIGIN --account ID [--account ID...] [--device-label LABEL] [--vault-dir DIR]',
    '  serve [--vault-dir DIR]',
    '',
    'The vault passphrase is read interactively without echo and is never accepted in argv or environment variables.',
    'For login, open the printed authorization URL in a browser on the same machine so the loopback callback reaches this runtime.',
    'Plan Usage is optional and must be explicitly requested with --plan-usage.'
  ].join('\n') + '\n';
}

function normalizeGatewayOrigin(value) {
  let parsed;
  try { parsed = new URL(String(value || '')); } catch { throw cliFail('CLI_GATEWAY_URL_INVALID'); }
  const loopback = parsed.hostname === '127.0.0.1' || parsed.hostname === '::1' || parsed.hostname === 'localhost';
  if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) ||
      parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw cliFail('CLI_GATEWAY_URL_INVALID');
  }
  return parsed.origin;
}

async function parseGatewayResponse(response) {
  let payload;
  try { payload = await response.json(); } catch { throw cliFail('LOCAL_RUNTIME_GATEWAY_RESPONSE_INVALID'); }
  if (!response.ok || !payload || payload.ok !== true) {
    const error = cliFail(payload && /^[A-Z0-9_]{1,96}$/.test(String(payload.code || '')) ? payload.code : 'LOCAL_RUNTIME_GATEWAY_FAILED');
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function pairLocalRuntime({ vault, gateway, pairingCode, accountIds, deviceLabel = 'Local Runtime', fetchImpl = globalThis.fetch, listModelsImpl = listSiwcModels }) {
  const gatewayUrl = normalizeGatewayOrigin(gateway);
  if (typeof pairingCode !== 'string' || !/^[A-Za-z0-9_-]{30,40}$/.test(pairingCode)) throw cliFail('CLI_PAIRING_CODE_INVALID');
  const current = vault.getRuntimeIdentity();
  if (current && current.runtime_id) throw cliFail('CLI_RUNTIME_ALREADY_PAIRED');
  if (!Array.isArray(accountIds) || !accountIds.length || accountIds.some(id => typeof id !== 'string') ||
      new Set(accountIds).size !== accountIds.length) throw cliFail('CLI_ACCOUNT_REQUIRED');
  const hostId = await vault.getOrCreateHostId();
  const identity = await vault.getOrCreateRuntimeIdentity();
  const metadataById = new Map(vault.list().map(account => [account.id, account]));
  const accounts = [];
  for (const accountId of accountIds) {
    const metadata = metadataById.get(accountId);
    if (!metadata || metadata.provider !== 'openai' || metadata.auth_mode !== 'openai_chatgpt_siwc' ||
        !SIWC_PLAN_SCOPES.every(scope => (metadata.scopes || []).includes(scope))) {
      throw cliFail('CLI_LOCAL_ACCOUNT_NOT_PLAN_USAGE_ELIGIBLE');
    }
    const credential = vault.get(metadata.id, { allowExpired: true });
    if (!credential || typeof credential.subject !== 'string' || !credential.subject) {
      throw cliFail('CLI_LOCAL_ACCOUNT_IDENTITY_INVALID');
    }
    const models = await listModelsImpl({ vault, accountId: metadata.id, fetchImpl });
    if (!Array.isArray(models) || !models.length) throw cliFail('CLI_LOCAL_ACCOUNT_MODELS_UNAVAILABLE');
    accounts.push({
      account_id: metadata.id,
      provider: 'openai',
      auth_mode: 'openai_chatgpt_siwc',
      subject_hash: crypto.createHash('sha256').update(credential.subject).digest('hex'),
      scopes: SIWC_PLAN_SCOPES,
      models: models.map(model => ({ slug: model.slug, display_name: model.display_name || model.slug }))
    });
  }
  let response;
  try {
    response = await fetchImpl(gatewayUrl + '/api/local-runtime/pair/complete', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        pairing_code: pairingCode,
        host_id: hostId,
        public_key_jwk: identity.public_key_jwk,
        device_label: String(deviceLabel || 'Local Runtime').trim().slice(0, 80),
        accounts
      }),
      redirect: 'error'
    });
  } catch { throw cliFail('LOCAL_RUNTIME_GATEWAY_NETWORK'); }
  const payload = await parseGatewayResponse(response);
  if (typeof payload.runtime_id !== 'string' || !payload.runtime_id) throw cliFail('LOCAL_RUNTIME_PAIR_RESPONSE_INVALID');
  const registration = await vault.saveRuntimeRegistration({
    runtimeId: payload.runtime_id,
    gatewayUrl,
    deviceLabel: deviceLabel || 'Local Runtime'
  });
  return { runtime_id: registration.runtime_id, gateway_url: registration.gateway_url, accounts: accounts.length };
}

function sleepWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(cliFail('CLI_CANCELLED'));
    const timer = setTimeout(done, ms);
    function done() {
      if (signal) signal.removeEventListener('abort', abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      reject(cliFail('CLI_CANCELLED'));
    }
    if (signal) signal.addEventListener('abort', abort, { once: true });
  });
}

async function runRuntimeService({
  vault, fetchImpl = globalThis.fetch, listModelsImpl = listSiwcModels,
  runResponsesImpl = runSiwcResponses, signal, pollIntervalMs = 2000,
  maxPolls = Infinity, sleep = sleepWithSignal, onLog = () => {}
}) {
  const identity = vault.getRuntimeIdentity();
  if (!identity || !identity.runtime_id || !identity.gateway_url || !identity.private_key_jwk) {
    throw cliFail('LOCAL_RUNTIME_NOT_PAIRED');
  }
  const privateKey = crypto.createPrivateKey({ key: identity.private_key_jwk, format: 'jwk' });
  const postSigned = async (pathname, body) => {
    const rawBody = JSON.stringify(body);
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(18).toString('base64url');
    const digest = crypto.createHash('sha256').update(rawBody).digest('hex');
    const canonical = ['POST', pathname, timestamp, nonce, digest].join('\n');
    const signature = crypto.sign(null, Buffer.from(canonical), privateKey).toString('base64url');
    let response;
    try {
      response = await fetchImpl(identity.gateway_url + pathname, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-local-runtime-id': identity.runtime_id,
          'x-local-runtime-timestamp': timestamp,
          'x-local-runtime-nonce': nonce,
          'x-local-runtime-signature': signature
        },
        body: rawBody,
        redirect: 'error',
        ...(signal ? { signal } : {})
      });
    } catch {
      if (signal && signal.aborted) throw cliFail('CLI_CANCELLED');
      throw cliFail('LOCAL_RUNTIME_GATEWAY_NETWORK');
    }
    return parseGatewayResponse(response);
  };
  const sendPendingAck = async () => {
    const pending = vault.getPendingRuntimeAck();
    if (!pending) return false;
    await postSigned('/api/local-runtime/tasks/ack', pending);
    await vault.clearPendingRuntimeAck(pending.task_id);
    onLog('Acknowledged recovered task ' + pending.task_id);
    return true;
  };
  await sendPendingAck();
  let polls = 0, completed = 0, idle = 0;
  while (!(signal && signal.aborted) && polls < maxPolls) {
    const claim = await postSigned('/api/local-runtime/tasks/claim', { runtime_id: identity.runtime_id });
    polls++;
    const task = claim.task;
    if (!task) {
      idle++;
      if (polls >= maxPolls) break;
      await sleep(pollIntervalMs, signal);
      continue;
    }
    idle = 0;
    let ack;
    try {
      const credential = vault.get(task.account_id);
      if (!credential || credential.provider !== 'openai' || credential.auth_mode !== 'openai_chatgpt_siwc' ||
          !SIWC_PLAN_SCOPES.every(scope => (credential.scopes || []).includes(scope))) {
        throw cliFail('LOCAL_RUNTIME_ACCOUNT_NOT_AVAILABLE');
      }
      const models = await listModelsImpl({ vault, accountId: task.account_id, fetchImpl });
      if (!Array.isArray(models) || !models.some(model => model.slug === task.model)) {
        throw cliFail('LOCAL_RUNTIME_MODEL_NOT_AVAILABLE');
      }
      const result = await runResponsesImpl({
        vault, accountId: task.account_id, request: task.request, fetchImpl, signal
      });
      if (!result || result.completed !== true || typeof result.text !== 'string' || result.text.length > 200000) {
        throw cliFail('LOCAL_RUNTIME_RESULT_INVALID');
      }
      ack = {
        runtime_id: identity.runtime_id, task_id: task.task_id, lease_token: task.lease_token,
        account_id: task.account_id, outcome: 'completed',
        result: { text: result.text, usage: result.usage || {} }
      };
    } catch (error) {
      const code = /^[A-Z0-9_]{1,96}$/.test(String(error && error.code || '')) ? error.code : 'LOCAL_RUNTIME_TASK_FAILED';
      ack = {
        runtime_id: identity.runtime_id, task_id: task.task_id, lease_token: task.lease_token,
        account_id: task.account_id, outcome: 'failed', error_code: code
      };
    }
    await vault.savePendingRuntimeAck(ack);
    await postSigned('/api/local-runtime/tasks/ack', ack);
    await vault.clearPendingRuntimeAck(task.task_id);
    completed++;
    onLog((ack.outcome === 'completed' ? 'Completed task ' : 'Failed task ') + task.task_id);
    if (polls >= maxPolls) break;
  }
  return { polls, completed, idle };
}

async function runCli(options = {}) {
  const argv = options.argv || process.argv.slice(2);
  const stdin = options.stdin || process.stdin;
  const stdout = options.stdout || process.stdout;
  const stderr = options.stderr || process.stderr;
  const readSecretImpl = options.readSecretImpl || readSecret;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const Vault = options.Vault || ProviderLocalVault;
  const deps = options.deps || {};
  let args;
  try { args = parseArgs(argv); }
  catch (error) {
    stderr.write('ERROR ' + safeError(error) + '\n');
    return 2;
  }
  if (args.command === 'help') {
    stdout.write(helpText());
    return 0;
  }

  let vault;
  try {
    const passphrase = await readSecretImpl('Vault passphrase: ', stdin, stdout);
    vault = new Vault(args.vaultDir);
    await vault.unlock(passphrase);
    if (args.command === 'init') {
      await vault.getOrCreateHostId();
      stdout.write('Local encrypted vault initialized.\n');
      return 0;
    }
    if (args.command === 'accounts') {
      const accounts = vault.list();
      if (!accounts.length) stdout.write('No local provider accounts. Run login to connect one.\n');
      for (const account of accounts) {
        stdout.write([
          account.id,
          account.provider,
          account.auth_mode,
          account.status || 'connected',
          account.email || account.subject || 'account',
          (account.scopes || []).join(' ')
        ].join('\t') + '\n');
      }
      return 0;
    }
    if (args.command === 'login') {
      const hostId = await vault.getOrCreateHostId();
      const account = args.accountId
        ? vault.get(args.accountId, { allowExpired: true, allowDisconnected: true })
        : null;
      if (args.accountId && !account) throw cliFail('CLI_ACCOUNT_NOT_FOUND');
      const start = deps.startSiwcAuthorization || startSiwcAuthorization;
      const complete = deps.completeSiwcAuthorization || completeSiwcAuthorization;
      const pending = await start({ hostId, account, planUsage: args.planUsage });
      stdout.write('Open this URL in a browser on the same machine:\n' + pending.authorizationUrl + '\n');
      try {
        const callback = await pending.waitForCallback();
        const result = await complete({
          vault, pending, callback, existingAccountId: account && account.id,
          planUsage: args.planUsage, fetchImpl
        });
        stdout.write('Connected local OpenAI account: ' + result.account.id + '\n');
        stdout.write('Plan Usage enabled: ' + (result.plan_usage_enabled ? 'yes' : 'no') + '\n');
        return 0;
      } finally {
        await pending.close().catch(() => {});
      }
    }
    if (args.command === 'pair') {
      const pairingCode = await readSecretImpl('Pairing code: ', stdin, stdout);
      const result = await pairLocalRuntime({
        vault, gateway: args.gateway, pairingCode, accountIds: args.accountIds, deviceLabel: args.deviceLabel || 'Local Runtime', fetchImpl,
        listModelsImpl: deps.listSiwcModels || listSiwcModels
      });
      stdout.write('Local Runtime paired: ' + result.runtime_id + '\\n');
      stdout.write('Gateway: ' + result.gateway_url + '\\n');
      stdout.write('Plan Usage accounts bound: ' + result.accounts + '\\n');
      return 0;
    }
    if (args.command === 'serve') {
      const result = await runRuntimeService({
        vault, fetchImpl, signal: options.signal,
        listModelsImpl: deps.listSiwcModels || listSiwcModels,
        runResponsesImpl: deps.runSiwcResponses || runSiwcResponses,
        pollIntervalMs: deps.pollIntervalMs == null ? 2000 : deps.pollIntervalMs,
        maxPolls: deps.maxPolls == null ? Infinity : deps.maxPolls,
        sleep: deps.sleep || sleepWithSignal,
        onLog: message => stdout.write(message + '\\n')
      });
      stdout.write('Local Runtime stopped. Tasks handled: ' + result.completed + '\\n');
      return 0;
    }
    if (args.command === 'models') {
      const list = deps.listSiwcModels || listSiwcModels;
      const models = await list({ vault, accountId: args.accountId, fetchImpl });
      for (const model of models) stdout.write(model.slug + '\t' + model.display_name + '\n');
      return 0;
    }
    if (args.command === 'responses') {
      if (stdin.isTTY) stdout.write('Enter your prompt, then press Ctrl+D to submit.\n');
      const input = await readInput(stdin);
      const run = deps.runSiwcResponses || runSiwcResponses;
      const result = await run({
        vault,
        accountId: args.accountId,
        request: { model: args.model, input: [{ role: 'user', content: input }] },
        fetchImpl,
        onEvent: event => {
          if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') stdout.write(event.delta);
        }
      });
      stdout.write('\n');
      if (result.usage) stdout.write('Usage: ' + JSON.stringify(result.usage) + '\n');
      return 0;
    }
    if (args.command === 'logout') {
      const revoke = deps.revokeSiwcCredential || revokeSiwcCredential;
      const result = await revoke({ vault, accountId: args.accountId, fetchImpl });
      stdout.write('Local tokens cleared; account mapping retained for reauthorization.\n');
      stdout.write('Remote revocation confirmed: ' + (result.remote_revocation_confirmed ? 'yes' : 'no') + '\n');
      if (!result.remote_revocation_confirmed) stdout.write('Remote revocation was not confirmed; local tokens are still cleared.\n');
      return 0;
    }
    throw cliFail('CLI_COMMAND_UNSUPPORTED');
  } catch (error) {
    stderr.write('ERROR ' + safeError(error) + '\n');
    return 1;
  } finally {
    if (vault) vault.close();
  }
}

if (require.main === module) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  runCli({ signal: controller.signal }).then(code => { process.exitCode = code; }).catch(error => {
    process.stderr.write('ERROR ' + safeError(error) + '\n');
    process.exitCode = 1;
  }).finally(() => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  });
}

module.exports = { DEFAULT_VAULT_DIR, parseArgs, readSecret, readInput, safeError, helpText, normalizeGatewayOrigin, pairLocalRuntime, runRuntimeService, runCli };
