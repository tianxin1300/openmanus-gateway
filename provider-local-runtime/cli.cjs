'use strict';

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
const COMMANDS = new Set(['init', 'accounts', 'login', 'models', 'responses', 'logout']);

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
  const result = { command, vaultDir: DEFAULT_VAULT_DIR, accountId: null, model: null, planUsage: false };
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help') return { command: 'help' };
    if (arg === '--plan-usage') {
      if (command !== 'login') throw cliFail('CLI_FLAG_NOT_ALLOWED');
      result.planUsage = true;
      continue;
    }
    if (arg === '--vault-dir' || arg === '--account' || arg === '--model') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw cliFail('CLI_FLAG_VALUE_REQUIRED');
      if (arg === '--vault-dir') result.vaultDir = path.resolve(value);
      if (arg === '--account') result.accountId = value;
      if (arg === '--model') result.model = value;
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
  if (command === 'init' || command === 'accounts') {
    if (result.accountId || result.model || result.planUsage) throw cliFail('CLI_FLAG_NOT_ALLOWED');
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
    '',
    'The vault passphrase is read interactively without echo and is never accepted in argv or environment variables.',
    'For login, open the printed authorization URL in a browser on the same machine so the loopback callback reaches this runtime.',
    'Plan Usage is optional and must be explicitly requested with --plan-usage.'
  ].join('\n') + '\n';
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
  runCli().then(code => { process.exitCode = code; }).catch(error => {
    process.stderr.write('ERROR ' + safeError(error) + '\n');
    process.exitCode = 1;
  });
}

module.exports = { DEFAULT_VAULT_DIR, parseArgs, readSecret, readInput, safeError, helpText, runCli };
