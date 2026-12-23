import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import worker, { CodeClaimDO, CodeRunnerDO } from './worker.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'], ['.ico', 'image/x-icon'], ['.woff2', 'font/woff2'],
]);

export class MemoryKV {
  #data = new Map();
  async get(key, options = {}) {
    const name = String(key);
    const row = this.#data.get(name);
    if (!row) return null;
    if (row.expiresAt && row.expiresAt <= Date.now()) { this.#data.delete(name); return null; }
    if (options.type === 'json') { try { return JSON.parse(row.value); } catch { return null; } }
    if (options.type === 'arrayBuffer') return new TextEncoder().encode(row.value).buffer;
    if (options.type === 'stream') return new Blob([row.value]).stream();
    return row.value;
  }
  async put(key, value, options = {}) {
    const ttl = Number(options.expirationTtl || 0);
    this.#data.set(String(key), { value: typeof value === 'string' ? value : String(value), expiresAt: ttl > 0 ? Date.now() + ttl * 1000 : 0 });
  }
  async delete(key) { return this.#data.delete(String(key)); }
  async list({ prefix = '', limit = 1000, cursor } = {}) {
    const keys = [...this.#data.keys()].filter((key) => key.startsWith(prefix)).sort();
    const start = cursor ? Math.max(0, keys.findIndex((key) => key === cursor) + 1) : 0;
    const page = keys.slice(start, start + limit);
    return { keys: page.map((name) => ({ name })), list_complete: start + page.length >= keys.length, cursor: start + page.length < keys.length ? page.at(-1) : undefined };
  }
}

class MemoryStorage {
  #data = new Map();
  async get(key) { return this.#data.get(key); }
  async put(key, value) { this.#data.set(key, structuredClone(value)); }
  async delete(key) { return this.#data.delete(key); }
  async list({ prefix = '' } = {}) { return new Map([...this.#data].filter(([key]) => String(key).startsWith(prefix))); }
  async transaction(callback) {
    const staged = new Map(this.#data);
    const tx = { get: async (key) => staged.get(key), put: async (key, value) => staged.set(key, structuredClone(value)), delete: async (key) => staged.delete(key) };
    const result = await callback(tx);
    this.#data = staged;
    return result;
  }
  async setAlarm() {}
  async deleteAlarm() {}
}

class LocalDurableObjectNamespace {
  constructor(ClassRef, env) { this.ClassRef = ClassRef; this.env = env; this.instances = new Map(); }
  idFromName(name) { return { name: String(name), toString() { return this.name; } }; }
  get(id) {
    const key = String(id?.name || id);
    if (!this.instances.has(key)) {
      const storage = new MemoryStorage();
      const state = { storage, blockConcurrencyWhile: (fn) => fn(), waitUntil: (promise) => Promise.resolve(promise).catch(() => {}) };
      this.instances.set(key, new this.ClassRef(state, this.env));
    }
    const instance = this.instances.get(key);
    return { fetch: (input, init) => instance.fetch(input instanceof Request ? input : new Request(input, init)) };
  }
}

export function createLocalEnv(overrides = {}) {
  const env = { ...process.env, LOCAL_DEV: '1', ...overrides };
  env.KV = overrides.KV || new MemoryKV();
  env.CODE_CLAIMS = overrides.CODE_CLAIMS || new LocalDurableObjectNamespace(CodeClaimDO, env);
  env.CODE_RUNNER = overrides.CODE_RUNNER || new LocalDurableObjectNamespace(CodeRunnerDO, env);
  return env;
}

async function serveStatic(pathname, response, staticRoot) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return false; }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const root = path.resolve(staticRoot);
  const target = path.resolve(root, relative);
  if (target !== root && !target.startsWith(root + path.sep)) return false;
  try {
    const body = await readFile(target);
    const extension = path.extname(target).toLowerCase();
    const headers = {
      'content-type': MIME.get(extension) || 'application/octet-stream',
      'x-content-type-options': 'nosniff',
    };
    // Mirror frontend/_headers so the local L4 server exercises production cache policy.
    if (extension === '.css' || extension === '.js') {
      headers['cache-control'] = 'public, max-age=31536000, immutable';
    } else if (extension === '.html') {
      headers['cache-control'] = 'no-cache, max-age=0, must-revalidate';
    } else {
      headers['cache-control'] = 'no-store, no-cache, must-revalidate';
      headers.pragma = 'no-cache';
      headers.expires = '0';
    }
    response.writeHead(200, headers);
    response.end(body);
    return true;
  } catch { return false; }
}

async function __handleTmpOps(req, res) {
  const ip = req.socket?.remoteAddress || '';
  if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') {
    res.writeHead(403, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'loopback_only' }));
    return;
  }
  const send = (status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  let raw = '';
  for await (const c of req) raw += c;
  let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: 'bad_json' }); }
  const ghToken = process.env.GATEWAY_GITHUB_TOKEN || '';
  const ghRepo = process.env.GATEWAY_GITHUB_REPO || '';
  const cfToken = process.env.CLOUDFLARE_API_TOKEN || '';
  const cfAccount = process.env.CLOUDFLARE_ACCOUNT_ID || '';
  if (body.action === 'probe') {
    return send(200, {
      githubToken: { exists: Boolean(ghToken), length: ghToken.length },
      githubRepo: { exists: Boolean(ghRepo), length: ghRepo.length },
      cfToken: { exists: Boolean(cfToken), length: cfToken.length },
      cfAccount: { exists: Boolean(cfAccount), length: cfAccount.length },
    });
  }
  if (body.action === 'gh_api') {
    const r = await fetch('https://api.github.com' + body.path, {
      method: body.method || 'GET',
      headers: {
        authorization: 'Bearer ' + ghToken,
        accept: body.accept || 'application/vnd.github+json',
        'user-agent': 'openmanus-v2-tmp-ops',
        ...(body.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body.body !== undefined ? { body: JSON.stringify(body.body) } : {}),
    });
    const text = await r.text();
    let data = text;
    try { data = text ? JSON.parse(text) : null; } catch {}
    return send(200, { status: r.status, ok: r.ok, data });
  }
  if (body.action === 'gh_download_tarball') {
    const r = await fetch('https://api.github.com' + body.path, {
      headers: {
        authorization: 'Bearer ' + ghToken,
        accept: body.accept || 'application/vnd.github+json',
        'user-agent': 'openmanus-v2-tmp-ops',
      },
      redirect: 'follow',
    });
    const buf = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(body.outPath, buf);
    return send(200, { status: r.status, ok: r.ok, bytes: buf.length, outPath: body.outPath });
  }
  if (body.action === 'cf_api') {
    const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + cfAccount + body.path, {
      method: body.method || 'GET',
      headers: {
        authorization: 'Bearer ' + cfToken,
        ...(body.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body.body !== undefined ? { body: JSON.stringify(body.body) } : {}),
    });
    const text = await r.text();
    let data = text;
    try { data = text ? JSON.parse(text) : null; } catch {}
    return send(200, { status: r.status, ok: r.ok, data });
  }
  return send(400, { error: 'unknown_action' });
}

export function createServer({ env = createLocalEnv(), root = ROOT, workerImpl = worker, maxBodyBytes = 20 * 1024 * 1024 } = {}) {
  const staticRoot = path.resolve(root, 'frontend');
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/__tmp_ops') { await __handleTmpOps(req, res); return; }
      if (url.pathname === '/healthz') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: true, runtime: 'node-local' }));
        return;
      }
      if (url.pathname === '/deploy-config.js') {
        res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
        res.end('window.DEPLOY_CONFIG = Object.freeze({ API_BASE: "" });');
        return;
      }
      const isWorkerRoute = ['/api', '/v1', '/s', '/agg', '/debug', '/register', '/feishu'].some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + '/')) || url.pathname === '/openmanus_tools.yaml' || url.pathname === '/openmanus_tools.yml';
      if (!isWorkerRoute) {
        if (await serveStatic(url.pathname, res, staticRoot)) return;
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Not Found'); return;
      }
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > maxBodyBytes) { res.writeHead(413); res.end('Payload Too Large'); return; } chunks.push(chunk); }
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) if (value !== undefined && !['host', 'content-length', 'connection'].includes(key.toLowerCase())) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      const request = new Request(url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method || 'GET') ? undefined : Buffer.concat(chunks), duplex: 'half' });
      const response = await workerImpl.fetch(request, env, { waitUntil: (promise) => Promise.resolve(promise).catch((error) => console.error('[waitUntil]', error)) });
      const responseHeaders = Object.fromEntries(response.headers.entries());
      res.writeHead(response.status, responseHeaders);
      if (req.method === 'HEAD' || !response.body) { res.end(); return; }
      for await (const chunk of response.body) {
        if (!res.write(chunk)) await new Promise((resolve) => res.once('drain', resolve));
      }
      res.end();
    } catch (error) {
      console.error('[local-server]', error);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: error.message || 'Internal Server Error' }));
    }
  });
  return server;
}

export function startServer({ port = Number(process.env.PORT || 3000), host = process.env.HOST || '0.0.0.0', ...options } = {}) {
  const server = createServer(options);
  server.listen(port, host, () => console.log(`聚合体本地服务已启动：http://${host}:${port}`));
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = startServer();
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}
