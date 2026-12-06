'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const start = worker.indexOf('function fsToolPolicyCheck(');
const end = worker.indexOf('const fsIsWrite =', start);
assert.ok(start >= 0 && end > start, 'server-side tool policy helper exists');
const source = worker.slice(start, end);

function policyFor(tool, args, registry = [tool]) {
  const sandbox = { FS_TOOLS: registry, Set, Array, Object, String };
  vm.runInNewContext(source + '\nglobalThis.check = fsToolPolicyCheck;', sandbox);
  return sandbox.check(tool, args);
}

test('TOOL-POLICY-001: only the exact registered tool object is accepted', () => {
  const registered = { name: 'read_data', params: 'query: search text' };
  assert.equal(policyFor(registered, { query: 'x' }).ok, true);
  const foreign = { name: 'read_data', params: 'query: search text' };
  assert.equal(policyFor(foreign, { query: 'x' }, [registered]).reason, 'tool_not_registered');
});

test('TOOL-POLICY-002: malformed argument containers fail closed', () => {
  const tool = { name: 'read_data', params: 'query: search text' };
  assert.equal(policyFor(tool, null).reason, 'args_not_object');
  assert.equal(policyFor(tool, ['x']).reason, 'args_not_object');
});

test('TOOL-POLICY-003: undeclared top-level arguments are rejected', () => {
  const tool = { name: 'read_data', params: 'query: search text; limit: result count' };
  assert.equal(policyFor(tool, { query: 'x', limit: 3 }).ok, true);
  const result = policyFor(tool, { query: 'x', bypass: true });
  assert.equal(result.reason, 'unknown_args');
  assert.deepEqual(Array.from(result.fields), ['bypass']);
});

test('TOOL-POLICY-004: the policy gate runs before confirmation, ownership checks and tool side effects', () => {
  const execAt = worker.indexOf('async function fsAgentExec(');
  const gateAt = worker.indexOf('const policy = fsToolPolicyCheck(tool, args);', execAt);
  const dangerAt = worker.indexOf('const dangerous =', execAt);
  const runAt = worker.indexOf('return await fsToolPolicyExecute(cx,tool,args,approvedRef)', execAt);
  assert.ok(execAt >= 0 && gateAt > execAt && dangerAt > gateAt && runAt > dangerAt);
});


test('TOOL-POLICY-005: slash-separated parameter aliases are all declared', () => {
  const tool = { name: 'search_messages', params: 'keyword: query; chat: group; from / to: date range' };
  assert.equal(policyFor(tool, { keyword: 'x', chat: 'team', from: '2026-01-01', to: '2026-01-02' }).ok, true);
});

test('TOOL-POLICY-006: full-width separators and explicit aliases are parsed', () => {
  const wiki = { name: 'create_wiki_page', params: 'space_id: id；title: title；content: body；parent_node_token: parent' };
  assert.equal(policyFor(wiki, { space_id: '12345', title: 'T', content: 'C' }).ok, true);
  const group = { name: 'add_to_group', params: 'chat: group（或 chat_id: oc_ id）; members: ids' };
  assert.equal(policyFor(group, { chat_id: 'oc_123', members: ['ou_123'] }).ok, true);
});

test('TOOL-POLICY-007: runtime executor blocks side effects for malformed and undeclared arguments', async () => {
  const registered={name:'safe_write',params:'value: text',write:false,run:async()=>{calls++;return{ok:true,text:'done'};}};
  let calls=0;
  const execStart=worker.indexOf('async function fsAgentExec('),execEnd=worker.indexOf('\nasync function fsAgentRun(',execStart);
  assert.ok(execStart>=0&&execEnd>execStart);
  const sandbox={FS_TOOLS:[registered],FS_MAX_WRITES:5,fsPendSet:async()=>{},fsPendDel:async()=>{},
    fsPendingApprovalMatches:async()=>false,fsPendingApprovalCreate:async()=>({}),fsOwns:async()=>true,
    fsToolArgsFingerprint:async()=> 'fp',
    providerAuditAppend:async(_env,user,event)=>({...event,event_id:'d'.repeat(32),actor_user_id:user,occurred_at:new Date().toISOString()}),
    Date,String,Object,Array,Set,Math,JSON};
  vm.runInNewContext(worker.slice(start,execEnd)+'\nglobalThis.exec=fsAgentExec;',sandbox);
  const cx={env:{},pkey:'p',memoryUser:'user-1',chat:'chat-1',taskId:'task-1',correlationId:'a'.repeat(32),
    agentRunId:'b'.repeat(32),agentId:'web_chat_agent',repo:'',projectId:'',msg:{},writeN:0};
  const extra=await sandbox.exec(cx,registered,{value:'x',bypass:true},false);
  assert.equal(extra.ok,false);assert.equal(calls,0);
  const malformed=await sandbox.exec(cx,registered,['x'],false);
  assert.equal(malformed.ok,false);assert.equal(calls,0);
  const foreign={...registered};
  const cloned=await sandbox.exec(cx,foreign,{value:'x'},false);
  assert.equal(cloned.ok,false);assert.equal(calls,0);
  const valid=await sandbox.exec(cx,registered,{value:'x'},false);
  assert.equal(valid.ok,true);assert.equal(calls,1);
});


test('TOOL-POLICY-008: real search_messages contract preserves chat_id as a valid alias', () => {
  assert.match(worker, /name: "search_messages"[\s\S]{0,1200}params: "keyword:[^"]*chat \/ chat_id:/);
  const tool = {
    name: 'search_messages',
    params: 'keyword: search term; chat / chat_id: group name or group id; from / to: date range'
  };
  assert.equal(policyFor(tool, { keyword: '报销', chat_id: 'oc_123' }).ok, true);
  assert.equal(policyFor(tool, { keyword: '报销', chat: '项目群' }).ok, true);
});


test('TOOL-POLICY-009: model-supplied confirmed=true cannot authorize a dangerous tool', async () => {
  let calls=0;
  const dangerous={name:'delete_record',params:'record_id: target',danger:true,run:async(_cx,args)=>{calls++;return{ok:true,args};}};
  const execStart=worker.indexOf('async function fsAgentExec('),execEnd=worker.indexOf('\nasync function fsAgentRun(',execStart);
  const sandbox={FS_TOOLS:[dangerous],FS_MAX_WRITES:5,fsPendSet:async()=>{},fsPendDel:async()=>{},
    fsPendingApprovalMatches:async(cx,pending,tool)=>!!(cx.userConfirmedPending&&pending&&pending.tool===tool.name&&
      pending.actor_user_id===cx.memoryUser&&pending.chat_id===cx.chat&&pending.task_id===cx.taskId&&
      pending.correlation_id===cx.correlationId&&pending.agent_run_id===cx.agentRunId&&pending.agent_id===cx.agentId&&pending.args_fingerprint==='fp'),
    fsPendingApprovalCreate:async()=>{throw new Error('unexpected new approval');},fsOwns:async()=>true,
    fsToolArgsFingerprint:async()=> 'fp',
    providerAuditAppend:async(_env,user,event)=>({...event,event_id:'d'.repeat(32),actor_user_id:user,occurred_at:new Date().toISOString()}),
    FS_PEND_TTL:300000,Date,String,Object,Array,Set,Math,JSON};
  vm.runInNewContext(worker.slice(start,execEnd)+'\nglobalThis.exec=fsAgentExec;',sandbox);
  const pending={tool:'delete_record',args:{record_id:'approved-target'},at:Date.now(),actor_user_id:'user-1',chat_id:'chat-1',
    task_id:'task-1',correlation_id:'a'.repeat(32),agent_run_id:'b'.repeat(32),agent_id:'web_chat_agent',
    approval_id:'c'.repeat(32),approval_kind:'dangerous_tool',args_fingerprint:'fp'};
  const cx={env:{},pkey:'pending',pend:pending,memoryUser:'user-1',chat:'chat-1',taskId:'task-1',
    correlationId:'a'.repeat(32),agentRunId:'b'.repeat(32),agentId:'web_chat_agent',userConfirmedPending:false,writeN:0,msg:{}};
  const forged=await sandbox.exec(cx,dangerous,{record_id:'attacker-target'},true);
  assert.equal(forged.held,true);
  assert.equal(calls,0,'model confirmed=true is ignored without a current-user confirmation');
  cx.userConfirmedPending=true;
  const approved=await sandbox.exec(cx,dangerous,{record_id:'attacker-target'},false);
  assert.equal(approved.ok,true);
  assert.equal(approved.args.record_id,'approved-target','the approved stored parameters are executed, never model-rewritten parameters');
  assert.equal(calls,1);
});

test('TOOL-POLICY-010: pending approval is bound to the same user, chat, task, correlation and Agent-run', async () => {
  const start=worker.indexOf('function fsExplicitApprovalText('),end=worker.indexOf('function fsToolPolicyCheck(',start);
  assert.ok(start>=0&&end>start);
  const sandbox={FS_PEND_TTL:300000,Date,String,Set,TextEncoder,crypto:require('node:crypto').webcrypto};
  vm.runInNewContext(worker.slice(start,end)+'\nglobalThis.restore=fsPendingApprovalRestore;globalThis.matches=fsPendingApprovalMatches;globalThis.fingerprint=fsToolArgsFingerprint;',sandbox);
  const tool={name:'delete_record'};
  const pending={tool:'delete_record',args:{record_id:'x'},at:Date.now(),actor_user_id:'user-1',chat_id:'chat-1',
    task_id:'task-1',correlation_id:'a'.repeat(32),agent_run_id:'b'.repeat(32),agent_id:'web_chat_agent',
    approval_id:'c'.repeat(32),approval_kind:'dangerous_tool',args_fingerprint:''};
  pending.args_fingerprint=await sandbox.fingerprint(tool,pending.args);
  const cx={pend:{...pending},memoryUser:'user-1',chat:'chat-1'};
  assert.equal(sandbox.restore(cx,'确认'),true);
  assert.equal(cx.taskId,'task-1');
  assert.equal(cx.correlationId,'a'.repeat(32));
  assert.equal(cx.agentRunId,'b'.repeat(32));
  assert.equal(cx.userConfirmedPending,true);
  assert.equal(await sandbox.matches(cx,pending,tool),true);
  const wrongTask={...cx,taskId:'task-other'};
  assert.equal(await sandbox.matches(wrongTask,pending,tool),false);
  const wrongUser={...cx,memoryUser:'user-2'};
  assert.equal(await sandbox.matches(wrongUser,pending,tool),false);
  const wrongProject={...cx,repo:'owner/other'};
  assert.equal(await sandbox.matches(wrongProject,pending,tool),false);
  const notConfirmed={...cx,userConfirmedPending:false};
  assert.equal(await sandbox.matches(notConfirmed,pending,tool),false);
  const continuation={...cx,pend:{...pending},userConfirmedPending:true};
  assert.equal(sandbox.restore(continuation,'继续'),true);
  assert.equal(continuation.userConfirmedPending,false,'generic continue is not an approval phrase');
});


test('TOOL-POLICY-011: tool execution requires an owner/task-bound policy audit decision before side effects', async () => {
  const start=worker.indexOf('const fsIsWrite ='),end=worker.indexOf('async function fsAgentExec(',start);
  assert.ok(start>=0&&end>start);
  const events=[];
  const tool={name:'safe_read',params:'query: search text',write:false,run:async()=>({ok:true,text:'done'})};
  const sandbox={FS_TOOLS:[tool],FS_MAX_WRITES:5,fsToolPolicyCheck:()=>({ok:true}),fsIsWrite:()=>false,
    fsToolArgsFingerprint:async()=> 'fingerprint-1',
    providerAuditAppend:async(_env,user,event)=>{events.push({...event,actor_user_id:user});return{...event,event_id:'e'.repeat(32),actor_user_id:user};},
    Date,String,Object,Array,Set,Math,JSON};
  vm.runInNewContext(worker.slice(start,end)+'\nglobalThis.decide=fsToolPolicyDecision;',sandbox);
  const cx={env:{},memoryUser:'user-1',taskId:'task-1',correlationId:'a'.repeat(32),agentRunId:'b'.repeat(32),agentId:'web_chat_agent',repo:'owner/repo'};
  const allowed=await sandbox.decide(cx,tool,{query:'hello'},null);
  assert.equal(allowed.ok,true);
  assert.equal(events[0].event_type,'policy.decision');
  assert.equal(events[0].policy_version,'g0-agent-tool-policy/1');
  assert.equal(events[0].action,'tool.read');
  assert.equal(events[0].decision,'allow');
  assert.equal(events[0].actor_user_id,'user-1');
  assert.equal(events[0].resource_scope.resource_fingerprint,'fingerprint-1');
  const unknown=await sandbox.decide(cx,{...tool,name:'unregistered'},{query:'hello'},null);
  assert.equal(unknown.ok,false);
  assert.equal(events.at(-1).decision,'deny');
  const dangerous={...tool,name:'dangerous_write',danger:true,write:true};
  sandbox.FS_TOOLS.push(dangerous);
  const unapproved=await sandbox.decide(cx,dangerous,{query:'hello'},null);
  assert.equal(unapproved.ok,false);
  assert.equal(events.at(-1).reason_code,'TOOL_APPROVAL_REQUIRED');
  const approval={approval_id:'c'.repeat(32),user_confirmed:true,actor_user_id:'user-1',task_id:'task-1',
    correlation_id:'a'.repeat(32),agent_run_id:'b'.repeat(32),agent_id:'web_chat_agent',args_fingerprint:'fingerprint-1',approval_kind:'dangerous_tool'};
  const approved=await sandbox.decide(cx,dangerous,{query:'hello'},approval);
  assert.equal(approved.ok,true);
  assert.equal(events.at(-1).approval_required,true);
  assert.equal(events.at(-1).approved_by_user,true);
  assert.equal(events.at(-1).approval_ref,approval.approval_id);
  const failSandbox={...sandbox,providerAuditAppend:async()=>{throw new Error('audit unavailable');}};
  vm.runInNewContext(worker.slice(start,end)+'\nglobalThis.decide=fsToolPolicyDecision;',failSandbox);
  const failed=await failSandbox.decide(cx,tool,{query:'hello'},null);
  assert.equal(failed.code,'TOOL_POLICY_AUDIT_UNAVAILABLE');
});