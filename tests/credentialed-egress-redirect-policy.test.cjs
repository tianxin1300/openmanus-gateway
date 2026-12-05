'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
function between(startToken, endToken) {
  const start = worker.indexOf(startToken), end = worker.indexOf(endToken, start);
  assert.ok(start >= 0 && end > start, 'expected Worker source boundary: ' + startToken);
  return worker.slice(start, end);
}

test('CEGRESS-001: credential-bearing provider, maps, connectors and task-monitor requests cannot follow redirects', () => {
  const checks = [
    ['model provider transport', between('async function modelProviderFetch(', '\nasync function getGroqModel(')],
    ['Amap REST key', between('function cAmapKit(env)', '\nasync function md5Hex(')],
    ['Tencent signed map URL', between('function cTencentKit(env)', '\nasync function cMapKit(env)')],
    ['Baidu MCP key query', between('async function bdMcpSession(ak)', '\nasync function bdMcpSearch(')],
    ['Baidu diagnostics key query', between('async function baiduDiag(env', '\n// v60：百度')],
    ['static map API keys', between('async function placeStaticMap(', '\n// ---------- v65')],
    ['walking route Amap key', between('async function walkRealOne(', '\nasync function walkRealAll(')],
    ['Amap bus route key', between('async function amapLineFind(', '\nasync function placeLine(')],
    ['Amap bus-line key', between('async function amapBusLines(', '\nfunction pickLineTimes(')],
    ['Amap traffic key', between('async function exTraffic(', '\nasync function exNearby(')],
    ['Shanghai bus token', between('async function placeBusRealtime(', '\nasync function agTodoLoad(')],
    ['TGMENG hot-list key', between('async function refreshHotList(', '\n// ===== v87')],
    ['TGMENG API key', between('async function tangPost(', '\n// ---- 糖果指数')],
    ['Dify application key', between('async function difyChat0(', '\nasync function')],
    ['Coze bot token', between('  const probeCoze = async', '\n  const rows = await Promise.all(PROBE_SRCS')],
    ['Figma token', between('if (path === "/api/connectors/figma/execute"', '\n    // Screenshot proxy')],
    ['GitHub connector PAT', between('if (path === "/api/connectors/github/execute" && request.method === "POST")', '\n    // ---- v24 Figma')],
    ['Worker Actions monitor PAT', between('const listed = await fetch(base + "/actions/workflows/"', '\n      } catch (error)')]
  ];
  for (const [name, source] of checks) {
    if (name === 'Coze bot token') {
      assert.match(source, /modelProviderFetch\(/, 'Coze must use the shared provider transport, which enforces redirect:error');
    } else {
      assert.match(source, /redirect:\s*"error"/, name + ' must reject redirects');
    }
  }
  assert.match(between('async function modelProviderFetch(', '\nasync function getGroqModel('), /redirect:\s*"error"/, 'shared provider transport must reject redirects');
  assert.match(worker, /TrustedClientToken=.*redirect:\s*"error"/s, 'Bing speech token requests must reject redirects');
});

test('CEGRESS-002: custom configured bases are validated as public HTTPS targets before credentials are sent', () => {
  assert.match(worker, /configuredProvider = \["Toter", "Toter2", "Coze", "Dify", "Tgmeng", "ShanghaiBus", "Kaggle"\]/);
  assert.match(worker, /modelProviderUrl\(tangBase\(env\) \+ "\/v1\/hot\/search", "Tgmeng"\)/);
  assert.match(worker, /modelProviderUrl\(String\(env\.SH_BUS_URL \|\| SH_BUS_DEFAULT_URL\), "ShanghaiBus"\)/);
  assert.match(worker, /modelProviderUrl\(AGG \+ "\/api\/tags", "Kaggle"\)/);
  assert.match(worker, /modelProviderUrl\(base \+ "\/chat-messages", "Dify"\)/);
});
