'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const frontend = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');

function loadIntent() {
  const start = frontend.indexOf('function isStructuredCommand(t) {');
  const end = frontend.indexOf('const routeChoice =', start);
  assert.ok(start >= 0 && end > start, 'command and writing intent helpers exist');
  const source = frontend.slice(start, end);
  const sandbox = { JSON, String, RegExp, Object, Array };
  vm.runInNewContext(source + '\nglobalThis.intent = {isStructuredCommand,isToolCommandIntent,isCommandModeExit,isExplicitWritingRequest,hardClassify};', sandbox);
  return sandbox.intent;
}

test('CHAT-CMD-001: dispatch JSON routes to Agent tools and never to long-writing mode', () => {
  const intent = loadIntent();
  const command = JSON.stringify({target_workflow:'verify-project.yml',target_ref:'main',target_inputs:{request_id:'cmd-12345678'}});
  assert.equal(intent.isStructuredCommand(command), true);
  assert.equal(intent.isToolCommandIntent(command), true);
  assert.equal(intent.hardClassify(command), false);
});

test('CHAT-CMD-002: explicit command mode is sticky until explicit exit or writing request', () => {
  const intent = loadIntent();
  assert.equal(intent.isToolCommandIntent('直接执行命令'), true);
  assert.equal(intent.isCommandModeExit('退出命令模式'), true);
  assert.equal(intent.isExplicitWritingRequest('请帮我写一篇长文报告'), true);
  assert.equal(intent.hardClassify('请帮我写一篇长文报告'), true);
  assert.equal(intent.hardClassify('这个任务很复杂，请直接执行命令'), false);
  assert.match(frontend, /else if \(isToolCommandIntent\(text\)\) c\.commandMode = true/);
  assert.match(frontend, /const commandMode = c\.commandMode === true/);
  assert.match(frontend, /if \(commandMode\) um\.command_mode = true/);
});

test('CHAT-CMD-003: command mode invokes the existing Agent tool API with an empty history', () => {
  assert.match(frontend, /taskMessage\.command_mode === true/);
  assert.match(frontend, /authFetch\(GATEWAY \+ \"\/api\/chat\"/);
  assert.match(frontend, /message: taskMessage\.text \|\| "", history: \[\]/);
  assert.doesNotMatch(frontend, /message: taskMessage\.ctx \|\| taskMessage\.text/);
  assert.match(frontend, /command_mode: true/);
  assert.match(frontend, /budget_ms: 60000/);
  assert.match(worker, /const commandMode = b\.command_mode === true/);
  assert.match(worker, /const baseSystem = commandMode \? \(fsAgentSystem\(cx\) \+ cognitive\.systemPrompt\)/);
  assert.match(worker, /includeUserMemory: !commandMode, includeProjectMemory: !commandMode, includePreferences: !commandMode/);
});

test('CHAT-CMD-004: command-mode request timeout is bounded and does not inherit long-writing timeout', () => {
  assert.match(frontend, /const requestTimeoutMs = commandMode \? 65000/);
  assert.match(frontend, /rotationBudgetMs = 90000/);
  assert.match(frontend, /content: full\.slice\(-1500\)/);
});

test('CHAT-MODEL-001: 413 shrinks context and output budget before one changed retry', async () => {
  const start = worker.indexOf('function compactModelMessages(messages) {');
  const end = worker.indexOf('// ================= 信息查询', start);
  assert.ok(start >= 0 && end > start, 'compact helper and callOAI source exist');
  const source = worker.slice(start, end);
  const calls = [];
  const sandbox = {
    TOKEN_ERR: /max_tokens|max_completion_tokens|tokens|limit/i,
    Date, Number, String, JSON, Object, Array,
    streamWithContinue: async () => { throw new Error('unexpected stream'); },
    chatOpenAI: async (_url, _key, body) => {
      calls.push(JSON.parse(JSON.stringify(body)));
      if (calls.length === 1) return {ok:false,status:413,text:async()=>'payload too large'};
      return {ok:true,json:async()=>({choices:[{message:{content:'ok'},finish_reason:'stop'}]})};
    }
  };
  vm.runInNewContext(source + '\nglobalThis.testCallOAI = callOAI;', sandbox);
  const messages = [
    {role:'system',content:'tool contract'},
    {role:'user',content:'very old conversation'.repeat(100)},
    {role:'assistant',content:'previous assistant answer'},
    {role:'user',content:'{"target_workflow":"verify-project.yml"}'}
  ];
  const result = await sandbox.testCallOAI({url:'https://example.invalid',ms:5000,body:(model,rows)=>({model,messages:rows,max_tokens:8192})},'test-key','test-model',messages,false,async()=>{});
  assert.equal(result.text,'ok');
  assert.equal(calls.length,2);
  assert.notDeepEqual(calls[0],calls[1],'the retry must not resend the identical request');
  assert.equal(calls[1].messages.length,3,'old conversation history is removed');
  assert.equal(calls[1].max_tokens,2048);
});

test('CHAT-MODEL-002: token-related 400 uses one compact changed request; generic 400 immediately falls through', async () => {
  const start = worker.indexOf('function compactModelMessages(messages) {');
  const end = worker.indexOf('// ================= 信息查询', start);
  const source = worker.slice(start, end);
  const messages = [{role:'system',content:'tool contract'},{role:'user',content:'old'.repeat(100)},{role:'user',content:'current command'}];
  const tokenCalls = [];
  const tokenSandbox = {
    TOKEN_ERR: /max_tokens|max_completion_tokens|tokens|limit/i,
    Date, Number, String, JSON, Object, Array,
    streamWithContinue: async () => { throw new Error('unexpected stream'); },
    chatOpenAI: async (_url,_key,body) => {
      tokenCalls.push(JSON.parse(JSON.stringify(body)));
      if (tokenCalls.length===1) return {ok:false,status:400,text:async()=>'max_tokens exceeds limit'};
      return {ok:true,json:async()=>({choices:[{message:{content:'ok'}}]})};
    }
  };
  vm.runInNewContext(source+'\nglobalThis.testCallOAI = callOAI;',tokenSandbox);
  const tokenResult=await tokenSandbox.testCallOAI({url:'https://example.invalid',ms:5000,body:(model,rows)=>({model,messages:rows,max_tokens:8192})},'k','m',messages,false,async()=>{});
  assert.equal(tokenResult.text,'ok');
  assert.equal(tokenCalls.length,2);
  assert.notDeepEqual(tokenCalls[0],tokenCalls[1]);

  const genericCalls=[];
  const genericSandbox={
    TOKEN_ERR:/max_tokens|max_completion_tokens|tokens|limit/i,
    Date,Number,String,JSON,Object,Array,
    streamWithContinue:async()=>{throw new Error('unexpected stream');},
    chatOpenAI:async()=>{genericCalls.push(true);return {ok:false,status:400,text:async()=>'invalid request body'};}
  };
  vm.runInNewContext(source+'\nglobalThis.testCallOAI = callOAI;',genericSandbox);
  const genericResult=await genericSandbox.testCallOAI({url:'https://example.invalid',ms:5000,body:(model,rows)=>({model,messages:rows,max_tokens:8192})},'k','m',messages,false,async()=>{});
  assert.equal(genericResult,null);
  assert.equal(genericCalls.length,1,'generic 400 is not retried on the same model');
});

test('CHAT-MODEL-003: Agent tool failure reports the actual provider HTTP/timeout code', () => {
  assert.match(worker, /failures\.push\(String\(event\.provider \|\| name\).*event\.error_code/);
  assert.match(worker, /why = failures\.length \? failures\.slice\(-2\)\.join\("；"\)/);
  assert.match(worker, /modelFail = "模型没接上（" \+ \(info\.tried \|\| \[\]\)\.join/);
  assert.match(worker, /if \(!raw && !commandMode && !cx\.steps\.length/);
  assert.match(worker, /else if \(modelFail\) reply = "❌ 这次没处理成：" \+ String\(modelFail\)\.slice\(0, 320\)/);
});
test('CHAT-MODEL-004: Gemini 413 retries only with compacted content and a lower output budget', async () => {
  const geminiStart = worker.indexOf('async function tryGemini(messages, key, preferred, options = {}) {');
  const geminiEnd = worker.indexOf('// v32：Claude 模型', geminiStart);
  const helperStart = worker.indexOf('function compactModelMessages(messages) {');
  const helperEnd = worker.indexOf('// ---- v33：自动续写', helperStart);
  assert.ok(geminiStart >= 0 && geminiEnd > geminiStart && helperStart > geminiEnd && helperEnd > helperStart);
  const source = worker.slice(geminiStart, geminiEnd) + worker.slice(helperStart, helperEnd);
  const calls = [];
  const sandbox = {
    WORK_MODELS: {gemini:['gemini-test']},
    TOKEN_ERR: /max_tokens|max_completion_tokens|tokens|limit/i,
    Date, Number, String, JSON, Object, Array, Math, Set,
    getGeminiModel: async () => ({ver:'v1beta',model:'gemini-test'}),
    toGemini: rows => rows.filter(x=>x.role!=='system').map(x=>({role:x.role,parts:[{text:x.content}]})),
    T: ms => ({timeoutMs:ms}),
    modelProviderFetch: async (_url,options) => {
      const body=JSON.parse(options.body); calls.push(body);
      if(calls.length===1) return {ok:false,status:413,text:async()=>'payload too large'};
      return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Gemini recovered'}]},finishReason:'STOP'}]})};
    }
  };
  vm.runInNewContext(source+'\nglobalThis.testTryGemini = tryGemini;',sandbox);
  const messages=[{role:'system',content:'tool contract'},{role:'user',content:'old'.repeat(100)},{role:'user',content:'current command'}];
  const result=await sandbox.testTryGemini(messages,'test-key','gemini-test',{details:true,modelOnly:true,maxTokens:8192,timeoutMs:5000});
  assert.equal(result.text,'Gemini recovered');
  assert.equal(calls.length,2);
  assert.notDeepEqual(calls[0],calls[1]);
  assert.equal(calls[1].generationConfig.maxOutputTokens,2048);
});


test('CHAT-CMD-005: command mode never enters the outer Agent fallback with duplicated tool context', () => {
  const start = worker.indexOf('async function runWorkChat(o) {');
  const end = worker.indexOf('\\nfunction fsAgentSystem(cx)', start);
  assert.ok(start >= 0 && end > start, 'the shared outer Agent loop exists');
  const body = worker.slice(start, end);
  assert.match(body, /const commandMode = cx\\.commandMode === true/);
  assert.match(body, /if \\(!raw && !commandMode && !cx\\.steps\\.length/);
  assert.match(body, /fallbackMsgs = \\[\\{ role: "system", content: fsAgentSystem\\(cx\\) \\+ cognitive\\.systemPrompt \\}, \.\.\.cognitive\\.history, \\{ role: "user", content: text \\}\\]/);
  assert.match(body, /const msgs = \\[\\{ role: "system", content: baseSystem \\}, \.\.\.\\(commandMode \\? \\[\\] : cognitive\\.history\\), \\{ role: "user", content: text \\}\\]/);
});

test('CHAT-MODEL-006: Gemini timeout retries the same request exactly once', async () => {
  const geminiStart = worker.indexOf('async function tryGemini(messages, key, preferred, options = {}) {');
  const geminiEnd = worker.indexOf('// v32：Claude 模型', geminiStart);
  const helperStart = worker.indexOf('function compactModelMessages(messages) {');
  const helperEnd = worker.indexOf('// ---- v33：自动续写', helperStart);
  assert.ok(geminiStart >= 0 && geminiEnd > geminiStart && helperStart > geminiEnd && helperEnd > helperStart);
  const source = worker.slice(geminiStart, geminiEnd) + worker.slice(helperStart, helperEnd);
  const calls = [];
  const sandbox = {
    WORK_MODELS: {gemini:['gemini-test']},
    TOKEN_ERR: /max_tokens|max_completion_tokens|tokens|limit/i,
    getGeminiModel: async () => ({ver:'v1beta',model:'gemini-test'}),
    toGemini: rows => rows.filter(x=>x.role!=='system').map(x=>({role:x.role,parts:[{text:x.content}]})),
    T: () => undefined,
    modelProviderFetch: async (_url,options) => {
      calls.push(JSON.parse(options.body));
      throw Object.assign(new Error('request timed out'),{name:'TimeoutError'});
    }
  };
  vm.runInNewContext(source+'\nglobalThis.testTryGemini = tryGemini;',sandbox);
  const messages=[{role:'system',content:'tool contract'},{role:'user',content:'current command'}];
  const result=await sandbox.testTryGemini(messages,'test-key','gemini-test',{details:true,modelOnly:true,maxTokens:8192,timeoutMs:5000});
  assert.equal(result.text,'');
  assert.equal(result.error,'Gemini 请求超时');
  assert.equal(calls.length,2,'Gemini retries a timeout exactly once');
  assert.deepEqual(calls[0],calls[1],'timeout retry preserves the same request');
});

test('CHAT-MODEL-005: timeout retries the same model exactly once', async () => {
  const start = worker.indexOf('function compactModelMessages(messages) {');
  const end = worker.indexOf('// ================= 信息查询', start);
  const source = worker.slice(start, end);
  const calls=[];
  const sandbox={
    TOKEN_ERR:/max_tokens|max_completion_tokens|tokens|limit/i,
    Date,Number,String,JSON,Object,Array,
    streamWithContinue:async()=>{throw new Error('unexpected stream');},
    chatOpenAI:async(_url,_key,body)=>{
      calls.push(body);
      if(calls.length===1) throw Object.assign(new Error('request timed out'),{name:'TimeoutError'});
      return {ok:true,json:async()=>({choices:[{message:{content:'timeout recovered'}}]})};
    }
  };
  vm.runInNewContext(source+'\nglobalThis.testCallOAI = callOAI;',sandbox);
  const result=await sandbox.testCallOAI({url:'https://example.invalid',ms:5000,body:(model,rows)=>({model,messages:rows,max_tokens:2048})},'k','m',[{role:'user',content:'command'}],false,async()=>{});
  assert.equal(result.text,'timeout recovered');
  assert.equal(calls.length,2);
});

