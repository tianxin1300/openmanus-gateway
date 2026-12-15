'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const handlerStart = worker.indexOf('const writingRotation = b.writing_rotation === true;');
const handlerEnd = worker.indexOf('if (!interrupted)', handlerStart);
const handler = worker.slice(handlerStart, handlerEnd);
const routeStart = worker.indexOf('async function tryAllFree(');
const routeEnd = worker.indexOf('// ================= v34 连接器', routeStart);
const route = worker.slice(routeStart, routeEnd);

test('all chat requests rotate OpenRouter, Groq, Gemini, then NVIDIA', () => {
  assert.match(handler, /canonicalRotation: !writingRotation/);
  assert.match(worker, /canonicalRotation: true/); // hot-news validation retries use the same provider chain
  assert.match(route, /opts\.canonicalRotation \? \["OpenRouter", "Groq", "Gemini", "NVIDIA"\]/);
  assert.match(route, /models: WORK_MODELS\.groq/);
  assert.match(route, /WORK_MODELS\.groq\.filter/);
  assert.match(route, /gemini-3\.8-flash/);
  assert.match(route, /gemini-3\.5-flash-lite/);
  assert.match(route, /z-ai\/glm-5\.3:free/);
  assert.match(route, /meta\/muse-ember-1\.1:free/);
  assert.match(route, /google\/gemma-4-31b:free/);
  assert.match(route, /NVIDIA-Nemotron-3\.5-Super-VL-120B-A12B-NVFP4/);
  assert.match(route, /modelOnly: opts\.canonicalRotation \|\| opts\.modelOnly/);
});

test('finish_reason=length resumes with the next provider and preserves already emitted text', () => {
  assert.match(route, /noAutoContinue: opts\.providerOnly === true \|\| opts\.canonicalRotation === true/);
  assert.match(worker, /noAutoContinue: options\.noAutoContinue === true/);
  assert.match(route, /opts\.canonicalRotation && r\.finish_reason === "length"/);
  assert.match(route, /partial = all \|\| r\.text; hops\+\+; attempts\+\+;/);
  assert.match(route, /continue providerLoop/);
  assert.match(route, /name === "Groq" && model === "openai\/gpt-oss-20b"/);
  assert.match(route, /content: partial/);
  assert.match(route, /从断开的地方直接往下写，不要重复上面已写的内容/);
  assert.match(worker, /finish_reason: r\.finish \|\| ""/);
  assert.match(worker, /candidate\.finishReason === "MAX_TOKENS" \? "length"/);
});

test('Kaggle is not invoked by any chat or model-rotation path', () => {
  assert.equal((worker.match(/kaggleStream\(/g) || []).length, 0, 'Kaggle streaming function is fully removed');
  assert.doesNotMatch(handler, /kaggleStream|AGG/);
  assert.match(handler, /Kaggle 不参与任何聊天或模型轮换/);
  assert.match(worker, /const SRC_ORDER = \["Groq", "OpenRouter", "Cerebras", "DeepSeek", "Zhipu", "NVIDIA", "Gemini"/);
});

test('the public chat path does not alter credentials, task ID generation, or deployment configuration', () => {
  assert.match(handler, /canonicalRotation: !writingRotation/);
  assert.match(worker, /const apiTaskId =/);
  assert.doesNotMatch(handler, /GROQ_API_KEY\s*=|GEMINI_API_KEY\s*=|OPENROUTER_API_KEY\s*=/);
});
