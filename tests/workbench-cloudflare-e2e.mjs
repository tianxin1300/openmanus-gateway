import assert from "node:assert/strict";

const baseUrl = process.env.WORKER_URL;
const token = process.env.WORKER_TEST_TOKEN;
const e2eSecret = process.env.WORKBENCH_E2E_SECRET;
const githubToken = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY || "tianxin1300/openmanus-gateway";
const runId = process.env.GITHUB_RUN_ID || String(Date.now());
const owner = repo.split("/")[0];
const actor = "workbench-e2e";
const baseBranch = `e2e-workbench-runtime-${runId}`;
const testPath = `e2e-workbench-runtime-${runId}.txt`;
let tempBranch = "";
const extraBranches = [];

function required(value, label) {
  if (!value) throw new Error(`Missing ${label}`);
  return value;
}
required(baseUrl, "WORKER_URL");
required(token, "WORKER_TEST_TOKEN");
required(e2eSecret, "WORKBENCH_E2E_SECRET");
required(githubToken, "GITHUB_TOKEN");

async function gh(path, method = "GET", body) {
  const response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = raw; }
  if (!response.ok) {
    const error = new Error(`GitHub ${method} ${path}: HTTP ${response.status} ${JSON.stringify(data).slice(0, 500)}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function worker(path, { method = "GET", body, auth = true, e2e = false, allowStatuses = [] } = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      ...(auth ? { Authorization: `Bearer ${token}` } : {}),
      ...(e2e ? { "x-workbench-e2e": e2eSecret } : {}),
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = raw; }
  if (!response.ok && !allowStatuses.includes(response.status)) throw new Error(`Worker ${method} ${path}: HTTP ${response.status} ${JSON.stringify(data).slice(0, 700)}`);
  return data;
}

async function deleteRef(branch) {
  if (!branch) return;
  try {
    await gh(`git/refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, "DELETE");
  } catch (error) {
    if (!(error.status === 404 || (error.status === 422 && /Reference does not exist/i.test(error.message)))) throw error;
  }
}

const mainBefore = (await gh("git/ref/heads/main")).object.sha;
try {
  // Exercise a real SQLite-backed Durable Object across separate Worker requests.
  const lockId = `e2e:${repo.toLowerCase()}`;
  const lockA = { lock_id: lockId, token: `a-${runId}`, operation: "runtime-e2e" };
  const acquired = await worker("/__e2e/do/branch-lock", { method: "POST", body: lockA, auth: false, e2e: true });
  assert.equal(acquired.ok, true, "first DO lock request must acquire");
  const competing = await worker("/__e2e/do/branch-lock", {
    method: "POST",
    body: { ...lockA, token: `b-${runId}` },
    auth: false,
    e2e: true,
    allowStatuses: [409]
  });
  assert.equal(competing.ok, false, "second HTTP request must observe persisted DO lock");
  assert.equal(competing.busy, true, "second HTTP request must be rejected as busy");
  const renewed = await worker("/__e2e/do/branch-renew", { method: "POST", body: lockA, auth: false, e2e: true });
  assert.equal(renewed.ok, true, "DO lock renewal must persist");
  const released = await worker("/__e2e/do/branch-unlock", { method: "POST", body: lockA, auth: false, e2e: true });
  assert.equal(released.ok, true, "DO lock release must persist");

  // Create a disposable target branch; the real Worker merge route must never target main.
  const mainRef = await gh("git/ref/heads/main");
  await gh("git/refs", "POST", { ref: `refs/heads/${baseBranch}`, sha: mainRef.object.sha });
  const created = await worker("/api/code/branch/create", {
    method: "POST",
    body: { repo, project: `runtime-e2e-${runId}`, base: baseBranch }
  });
  tempBranch = created.branch || "";
  assert.equal(created.ok, true, `real branch/create route failed: ${created.msg || ""}`);
  assert.ok(tempBranch.startsWith("code/"), "Worker must create a guarded code/ branch");

  // A second create call must return the same persisted branch, not create another one.
  const duplicate = await worker("/api/code/branch/create", {
    method: "POST",
    body: { repo, project: `runtime-e2e-${runId}`, base: baseBranch }
  });
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.branch, tempBranch, "idempotent create must reuse the persisted branch");

  // Write one test file to the disposable temp branch using real GitHub Git Data APIs.
  const baseCommit = await gh(`git/commits/${mainRef.object.sha}`);
  const blob = await gh("git/blobs", "POST", {
    content: `Cloudflare Worker runtime E2E ${runId}\\n`,
    encoding: "utf-8"
  });
  const tree = await gh("git/trees", "POST", {
    base_tree: baseCommit.tree.sha,
    tree: [{ path: testPath, mode: "100644", type: "blob", sha: blob.sha }]
  });
  const editCommit = await gh("git/commits", "POST", {
    message: `test: Cloudflare Worker runtime E2E ${runId}`,
    tree: tree.sha,
    parents: [mainRef.object.sha]
  });
  await gh(`git/refs/heads/${tempBranch.split("/").map(encodeURIComponent).join("/")}`, "PATCH", {
    sha: editCommit.sha,
    force: false
  });

  // Exercise the real HTTP merge route, DO lock, GitHub merge transaction, and KV history.
  const merged = await worker("/api/code/branch/merge", {
    method: "POST",
    body: { repo, branch: tempBranch, summary: `Cloudflare Worker runtime E2E ${runId}` }
  });
  assert.equal(merged.ok, true, `real branch/merge route failed: ${merged.msg || ""}`);
  assert.equal(merged.merged, true);
  assert.equal(merged.branch_deleted, true);
  assert.ok(merged.commit_sha, "merge route must return the real resulting commit SHA");

  const current = await worker(`/api/code/branch/current?repo=${encodeURIComponent(repo)}`);
  assert.equal(current.active, false, "KV branch record must be removed after successful merge");
  const targetRef = await gh(`git/ref/heads/${baseBranch}`);
  assert.equal(targetRef.object.sha, merged.commit_sha, "disposable target ref must point at Worker merge commit");
  const mergeCommit = await gh(`git/commits/${merged.commit_sha}`);
  assert.equal(mergeCommit.parents.length, 2, "real Worker merge must create a two-parent commit");
  const content = await gh(`contents/${encodeURIComponent(testPath)}?ref=${encodeURIComponent(baseBranch)}`);
  assert.equal(Buffer.from(content.content, "base64").toString("utf8"), `Cloudflare Worker runtime E2E ${runId}\\n`);

  const history = await worker("/__e2e/kv/history", { auth: false, e2e: true });
  assert.equal(history.ok, true);
  const historyRecord = history.rows.find(row => row.commit_sha === merged.commit_sha && row.actor === actor);
  const historyActorMatch = !!historyRecord;
  console.log("OBSERVED REAL KV HISTORY: " + JSON.stringify({keys:history.keys,rows:history.rows}));
  const authenticatedHistory = await worker("/api/code/history?repo=" + encodeURIComponent(repo), { allowStatuses: [400, 401, 403] });
  const authenticatedHistoryRows = Array.isArray(authenticatedHistory.history) ? authenticatedHistory.history : [];
  const authenticatedHistoryRecord = authenticatedHistoryRows.find(row => row.id === (historyRecord && historyRecord.id));
  console.log("OBSERVED AUTHENTICATED HISTORY: " + JSON.stringify({ok:authenticatedHistory.ok,count:authenticatedHistoryRows.length,ids:authenticatedHistoryRows.map(row=>row.id),matched:!!authenticatedHistoryRecord}));

  const missingTemp = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/${tempBranch.split("/").map(encodeURIComponent).join("/")}`, {
    headers: { Authorization: `Bearer ${githubToken}`, Accept: "application/vnd.github+json" }
  });
  assert.equal(missingTemp.status, 404, "merged temp branch must be deleted in GitHub");


  // WB3 live matrix: every operation crosses the deployed temporary Worker HTTP
  // boundary and uses its real SQLite-backed Durable Object/KV/GitHub integration.
  let livePassed = 0, liveFailed = 0, liveAttempted = 0;
  const liveFailures = [];
  async function liveCase(id, input, operation, expected, failureRule, run) {
    liveAttempted++;
    try {
      await run();
      livePassed++;
      console.log("PASS " + id + " | input=" + JSON.stringify(input) + " | operation=" + operation + " | expected=" + expected + " | fail-if=" + failureRule);
    } catch (error) {
      liveFailed++;
      const detail = String(error && error.message || error).slice(0, 1000);
      liveFailures.push({ id, detail });
      console.error("FAIL " + id + " | input=" + JSON.stringify(input) + " | operation=" + operation + " | expected=" + expected + " | fail-if=" + failureRule + " | actual=" + detail);
    }
  }
  async function rawWorker(path, options = {}) {
    const method = options.method || "GET";
    const headers = {};
    if (options.tokenValue !== null) headers.Authorization = "Bearer " + (options.tokenValue === undefined ? token : options.tokenValue);
    if (options.e2eValue !== undefined) headers["x-workbench-e2e"] = options.e2eValue;
    if (options.bodyText !== undefined) headers["Content-Type"] = options.contentType || "application/json";
    const response = await fetch(new URL(path, baseUrl), { method, headers, ...(options.bodyText !== undefined ? {body:options.bodyText} : {}) });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch { data = raw; }
    return { status: response.status, data };
  }

  // 30 online real-verification cases: ten independent persisted DO lock lifecycles.
  for (let i=1;i<=10;i++) {
    const lockId="online:"+runId+":"+i, ownerToken="online-owner-"+runId+"-"+i;
    await liveCase("WB3-ONLINE-"+String((i-1)*3+1).padStart(3,"0"),{lock_id:lockId,token:ownerToken,operation:"online-probe-"+i},"POST /__e2e/do/branch-lock","real temporary DO persists the acquired lock","acquire response is not ok",async()=>{
      const a=await worker("/__e2e/do/branch-lock",{method:"POST",body:{repo,lock_id:lockId,token:ownerToken,operation:"online-probe-"+i},auth:false,e2e:true});
      assert.equal(a.ok,true);
    });
    await liveCase("WB3-ONLINE-"+String((i-1)*3+2).padStart(3,"0"),{lock_id:lockId,token:ownerToken},"POST /__e2e/do/branch-renew","real DO renews the existing lease","renewal fails for owning token",async()=>{
      const r=await worker("/__e2e/do/branch-renew",{method:"POST",body:{repo,lock_id:lockId,token:ownerToken,operation:"online-probe-"+i},auth:false,e2e:true});
      assert.equal(r.ok,true);
    });
    await liveCase("WB3-ONLINE-"+String((i-1)*3+3).padStart(3,"0"),{lock_id:lockId,token:ownerToken},"POST /__e2e/do/branch-unlock","real DO releases the lease","unlock fails for owning token",async()=>{
      const r=await worker("/__e2e/do/branch-unlock",{method:"POST",body:{repo,lock_id:lockId,token:ownerToken,operation:"online-probe-"+i},auth:false,e2e:true});
      assert.equal(r.ok,true);
    });
  }

  // 20 real security/permission cases. Denied requests must not create refs.
  const securityInputs=[
    ["missing bearer",null,repo,{repo,project:"sec-"+runId+"-01",base:baseBranch}],
    ["empty bearer","",repo,{repo,project:"sec-"+runId+"-02",base:baseBranch}],
    ["random bearer","invalid-token",repo,{repo,project:"sec-"+runId+"-03",base:baseBranch}],
    ["expired-looking bearer","expired.token.value",repo,{repo,project:"sec-"+runId+"-04",base:baseBranch}],
    ["wrong e2e secret",token,repo,{repo,project:"sec-"+runId+"-05",base:baseBranch}],
    ["no e2e secret",token,repo,{repo,project:"sec-"+runId+"-06",base:baseBranch}],
    ["unallowlisted repository",token,"attacker/other-repo",{repo:"attacker/other-repo",project:"sec-"+runId+"-07",base:baseBranch}],
    ["empty repository",token,"",{repo:"",project:"sec-"+runId+"-08",base:baseBranch}],
    ["empty project safe fallback",token,repo,{repo,project:"",base:baseBranch}],
    ["missing base ref",token,repo,{repo,project:"sec-"+runId+"-10",base:"no-such-base-"+runId}],
    ["protected main merge",token,repo,{repo,branch:"main"}],
    ["protected master merge",token,repo,{repo,branch:"master"}],
    ["protected release merge",token,repo,{repo,branch:"release"}],
    ["discard main",token,repo,{repo,branch:"main"}],
    ["discard master",token,repo,{repo,branch:"master"}],
    ["discard release",token,repo,{repo,branch:"release"}],
    ["wrong repo current read",token,"attacker/other-repo",null],
    ["wrong repo history read",token,"attacker/other-repo",null],
    ["unauthorized DO history",null,repo,null],
    ["unknown E2E action",null,repo,null]
  ];
  for(let i=0;i<securityInputs.length;i++){
    const row=securityInputs[i], label=row[0], tokenValue=row[1], repoValue=row[2], body=row[3];
    await liveCase("WB3-SEC-"+String(i+1).padStart(3,"0"),{label,token:tokenValue===null?"absent":tokenValue==="invalid-token"?"invalid":"provided",repo:repoValue,body},"real Worker HTTP authorization/validation request",i===8?"empty project uses a safe repo-scoped code/ fallback and is cleaned":"request rejected and no unauthorized mutation occurs",i===8?"fallback branch leaves code/ namespace or active KV record leaks":"request accepted or unauthorized ref created",async()=>{
      let response;
      let protectedTempBranch="";
      if(i>=10&&i<=15){
        const setup=await worker("/api/code/branch/create",{method:"POST",body:{repo,project:"security-protected-"+runId+"-"+i,base:baseBranch}});
        assert.equal(setup.ok,true,"security test must establish a real active temp branch");
        protectedTempBranch=setup.branch;
        extraBranches.push(protectedTempBranch);
      }
      if(i===18) response=await rawWorker("/__e2e/kv/history",{tokenValue:null});
      else if(i===19) response=await rawWorker("/__e2e/do/not-a-real-action",{tokenValue:null,e2eValue:e2eSecret});
      else if(i===4) response=await rawWorker("/__e2e/do/branch-lock",{method:"POST",tokenValue:null,e2eValue:"wrong-secret",bodyText:JSON.stringify({repo,lock_id:"bad-e2e",token:"x"})});
      else if(i===5) response=await rawWorker("/__e2e/do/branch-lock",{method:"POST",tokenValue:null,bodyText:JSON.stringify({repo,lock_id:"no-e2e",token:"x"})});
      else if(i===16) response=await rawWorker("/api/code/branch/current?repo="+encodeURIComponent(repoValue),{tokenValue});
      else if(i===17) response=await rawWorker("/api/code/history?repo="+encodeURIComponent(repoValue),{tokenValue});
      else if(i>=10&&i<=12) response=await rawWorker("/api/code/branch/merge",{method:"POST",tokenValue,bodyText:JSON.stringify(body)});
      else if(i>=13&&i<=15) response=await rawWorker("/api/code/branch/discard",{method:"POST",tokenValue,bodyText:JSON.stringify(body)});
      else if(i===9||i===6||i===7||i===8) response=await rawWorker("/api/code/branch/create",{method:"POST",tokenValue,bodyText:JSON.stringify(body)});
      else response=await rawWorker("/api/code/branch/current?repo="+encodeURIComponent(repo),{tokenValue});
      if(i===8){
        assert.equal(response.status,200,label+" fallback HTTP status");
        assert.equal(response.data?.ok,true,label+" must use safe fallback");
        assert.ok(String(response.data.branch||"").startsWith("code/"),label+" must stay in code/ namespace");
        extraBranches.push(response.data.branch);
        const fallbackCurrent=await worker("/api/code/branch/current?repo="+encodeURIComponent(repo));
        assert.equal(fallbackCurrent.branch,response.data.branch,label+" active branch readback");
        const fallbackCleanup=await worker("/api/code/branch/discard",{method:"POST",body:{repo,branch:response.data.branch}});
        assert.equal(fallbackCleanup.ok,true,label+" fallback cleanup");
      }else{
        assert.ok(response.status>=400||response.data?.ok===false,label+" must be rejected (HTTP "+response.status+")");
      }
      if(protectedTempBranch){
        const cleanup=await worker("/api/code/branch/discard",{method:"POST",body:{repo,branch:protectedTempBranch}});
        assert.equal(cleanup.ok,true,"protected branch rejection must leave disposable branch recoverable");
      }
    });
  }

  // 20 real concurrency/conflict cases: five independent DO lock races.
  for(let i=1;i<=5;i++){
    const lockId="race:"+runId+":"+i, ownerToken="race-owner-"+runId+"-"+i, rivalToken="race-rival-"+runId+"-"+i;
    await liveCase("WB3-RACE-"+String((i-1)*4+1).padStart(3,"0"),{lockId,ownerToken},"POST lock acquire","first contender owns real DO lock","first acquire rejected",async()=>{
      const r=await worker("/__e2e/do/branch-lock",{method:"POST",body:{repo,lock_id:lockId,token:ownerToken,operation:"race"},auth:false,e2e:true});assert.equal(r.ok,true);
    });
    await liveCase("WB3-RACE-"+String((i-1)*4+2).padStart(3,"0"),{lockId,rivalToken},"POST competing lock acquire","second contender rejected as busy","two tokens acquire same lock",async()=>{
      const r=await worker("/__e2e/do/branch-lock",{method:"POST",body:{repo,lock_id:lockId,token:rivalToken,operation:"race"},auth:false,e2e:true,allowStatuses:[409]});assert.equal(r.ok,false);assert.equal(r.busy,true);
    });
    await liveCase("WB3-RACE-"+String((i-1)*4+3).padStart(3,"0"),{lockId,rivalToken},"POST wrong-token unlock","wrong token cannot release owner's lock","wrong token releases another owner's lease",async()=>{
      const r=await worker("/__e2e/do/branch-unlock",{method:"POST",body:{repo,lock_id:lockId,token:rivalToken,operation:"race"},auth:false,e2e:true,allowStatuses:[409]});assert.equal(r.ok,false);
    });
    await liveCase("WB3-RACE-"+String((i-1)*4+4).padStart(3,"0"),{lockId,ownerToken},"POST owner unlock","owner releases its own lock","owner cannot release its lease",async()=>{
      const r=await worker("/__e2e/do/branch-unlock",{method:"POST",body:{repo,lock_id:lockId,token:ownerToken,operation:"race"},auth:false,e2e:true});assert.equal(r.ok,true);
    });
  }

  // Supplemental true-concurrency checks: two real HTTP requests are released from one gate.
  // These are stress/regression checks and are not counted as additional unique acceptance quota.
  for(let i=1;i<=5;i++){
    const lockId="simultaneous:"+runId+":"+i;
    const contenders=["simultaneous-a-"+runId+"-"+i,"simultaneous-b-"+runId+"-"+i];
    await liveCase("WB3-RACE-CONCURRENT-"+String(i).padStart(3,"0"),{lockId,contenders},"barrier-released Promise.all POST requests to the same SQLite Durable Object lock","exactly one contender acquires; the other receives busy; winner can release","both acquire, neither acquires, loser is not busy, or winner cannot release",async()=>{
      let releaseGate;
      const gate=new Promise(resolve=>{releaseGate=resolve;});
      const started=contenders.map(async contender=>{
        await gate;
        return {token:contender,result:await worker("/__e2e/do/branch-lock",{method:"POST",body:{repo,lock_id:lockId,token:contender,operation:"simultaneous-race"},auth:false,e2e:true,allowStatuses:[409]})};
      });
      releaseGate();
      const outcomes=await Promise.all(started);
      const winners=outcomes.filter(item=>item.result.ok===true);
      const losers=outcomes.filter(item=>item.result.ok!==true);
      assert.equal(winners.length,1,"exactly one concurrent lock contender must win");
      assert.equal(losers.length,1,"exactly one concurrent lock contender must lose");
      assert.equal(losers[0].result.busy,true,"losing concurrent contender must observe busy lease");
      const unlocked=await worker("/__e2e/do/branch-unlock",{method:"POST",body:{repo,lock_id:lockId,token:winners[0].token,operation:"simultaneous-race"},auth:false,e2e:true});
      assert.equal(unlocked.ok,true,"winning concurrent contender must release its lease");
    });
  }

  // 15 real failure-recovery cases; all refs are disposable and cleaned in finally.
  for(let i=1;i<=15;i++){
    const project="recover-"+runId+"-"+String(i).padStart(2,"0");
    await liveCase("WB3-RECOVER-"+String(i).padStart(3,"0"),{repo,project,base:baseBranch,attempt:i},"real branch create/discard retry or invalid-base recovery","failure surfaced, recoverable record retained or cleanup idempotent","failure reported as success or untracked ref remains",async()=>{
      if(i===1){
        const bad=await rawWorker("/api/code/branch/create",{method:"POST",tokenValue:token,bodyText:JSON.stringify({repo,project,base:"missing-base-"+runId})});
        assert.ok(bad.status>=400||bad.data?.ok===false,"missing base must fail closed");
        const currentBad=await worker("/api/code/branch/current?repo="+encodeURIComponent(repo));
        assert.equal(currentBad.active,false);
      }else if(i===2){
        const missing=await rawWorker("/api/code/branch/discard",{method:"POST",tokenValue:token,bodyText:JSON.stringify({repo,branch:"code/not-created-"+runId})});
        assert.ok(missing.status>=400||missing.data?.ok===false||missing.data?.already_absent===true);
      }else if(i===3){
        assert.ok(historyRecord,"rollback requires a real history row from the prior real merge");
        assert.equal(authenticatedHistory.ok,true,"authenticated history route must respond successfully");
        assert.ok(authenticatedHistoryRecord,"authenticated /api/code/history must expose the same row found in raw KV; visible ids="+JSON.stringify(authenticatedHistoryRows.map(row=>row.id)));
        const rollbackHistory=await worker("/api/code/history?repo="+encodeURIComponent(repo),{allowStatuses:[400,401,403]});
        const rollbackRows=Array.isArray(rollbackHistory.history)?rollbackHistory.history:[];
        const rollbackRecord=rollbackRows.find(row=>row.id===historyRecord.id);
        const rawHistoryNow=await worker("/__e2e/kv/history",{auth:false,e2e:true});
        const rawHistoryRecord=(rawHistoryNow.rows||[]).find(row=>row.id===historyRecord.id);
        console.log("OBSERVED HISTORY BEFORE ROLLBACK: "+JSON.stringify({authenticatedOk:rollbackHistory.ok,authenticatedIds:rollbackRows.map(row=>row.id),rawIds:(rawHistoryNow.rows||[]).map(row=>row.id),recordVisible:!!rollbackRecord,rawRecordVisible:!!rawHistoryRecord}));
        assert.equal(rollbackHistory.ok,true,"authenticated history must still be readable immediately before rollback");
        assert.ok(rollbackRecord,"rollback history row must survive preceding audit operations; visible ids="+JSON.stringify(rollbackRows.map(row=>row.id)));
        assert.ok(rawHistoryRecord,"raw KV must still contain the original rollback row");
        const rollback=await worker("/api/code/rollback",{method:"POST",body:{repo,id:rollbackRecord.id}});
        assert.equal(rollback.ok,true,"real rollback route: "+(rollback.msg||rollback.reply||""));
        assert.ok(rollback.commit_sha,"rollback must create a new commit");
        const rolledRef=await gh("git/ref/heads/"+baseBranch);
        assert.equal(rolledRef.object.sha,rollback.commit_sha,"rollback must advance the disposable target ref");
        const rolledCommit=await gh("git/commits/"+rollback.commit_sha);
        assert.ok(rolledCommit.parents.some(parent=>parent.sha===merged.commit_sha),"rollback commit must preserve merge commit as parent");
        const rolledFile=await fetch("https://api.github.com/repos/"+repo+"/contents/"+encodeURIComponent(testPath)+"?ref="+encodeURIComponent(baseBranch),{headers:{Authorization:"Bearer "+githubToken,Accept:"application/vnd.github+json"}});
        assert.equal(rolledFile.status,404,"rollback must restore the file's absent state from previous SHA");
      }else{
        const createdRecovery=await worker("/api/code/branch/create",{method:"POST",body:{repo,project,base:baseBranch}});
        assert.equal(createdRecovery.ok,true,"recovery "+i+" create");
        const recoveryBranch=createdRecovery.branch;
        extraBranches.push(recoveryBranch);
        if(i%3===0){
          const wrong=await rawWorker("/api/code/branch/discard",{method:"POST",tokenValue:token,bodyText:JSON.stringify({repo,branch:"code/wrong-"+i})});
          assert.ok(wrong.status>=400||wrong.data?.ok===false,"wrong branch identity must be rejected");
        }
        const discardedRecovery=await worker("/api/code/branch/discard",{method:"POST",body:{repo,branch:recoveryBranch}});
        assert.equal(discardedRecovery.ok,true,"recovery "+i+" discard");
        const repeated=await worker("/api/code/branch/discard",{method:"POST",body:{repo,branch:recoveryBranch}});
        assert.ok(repeated.ok===true||repeated.already_absent===true);
      }
    });
  }

  // 25 multi-project lifecycle checks run after rollback so their audit rows cannot evict the rollback fixture from the 20-entry history window.
  for (let i=1;i<=25;i++) {
    const project="live-project-"+runId+"-"+String(i).padStart(2,"0");
    await liveCase("WB3-PROJECT-"+String(i).padStart(3,"0"),{repo,project,base:baseBranch},"branch/create -> branch/current -> branch/discard","unique code/ branch is persisted, returned and deleted without moving main","branch identity differs or cleanup fails",async()=>{
      const createdProject=await worker("/api/code/branch/create",{method:"POST",body:{repo,project,base:baseBranch}});
      assert.equal(createdProject.ok,true,"project "+i+" create: "+(createdProject.msg||""));
      const projectBranch=createdProject.branch;
      assert.ok(projectBranch&&projectBranch.startsWith("code/"));
      extraBranches.push(projectBranch);
      const currentProject=await worker("/api/code/branch/current?repo="+encodeURIComponent(repo));
      assert.equal(currentProject.active,true);
      assert.equal(currentProject.branch,projectBranch);
      const discardedProject=await worker("/api/code/branch/discard",{method:"POST",body:{repo,branch:projectBranch}});
      assert.equal(discardedProject.ok,true,"project "+i+" discard: "+(discardedProject.msg||""));
      const afterDiscard=await worker("/api/code/branch/current?repo="+encodeURIComponent(repo));
      assert.equal(afterDiscard.active,false);
    });
  }

  const expectedLiveAttempts=115;
  console.log("L4 LIVE RESULT: "+livePassed+"/"+expectedLiveAttempts+" passed; "+liveFailed+" failed; "+(expectedLiveAttempts-liveAttempted)+" not attempted.");
  if (liveFailures.length) console.error("L4 LIVE FAILURES: "+JSON.stringify(liveFailures));
  assert.equal(liveAttempted,expectedLiveAttempts,"all 110 planned live cases plus 5 supplemental concurrent checks must be attempted");
  assert.equal(historyActorMatch,true,"real KV history must persist the resulting commit and authenticated actor");
  assert.equal(liveFailed,0,"all 110 planned live cases and 5 supplemental concurrent checks must pass; failures are reported after the full matrix completes");

  console.log(`PASS: real Worker HTTP routes, SQLite Durable Object lock contention/renew/release, KV branch/history persistence, and isolated GitHub merge verified. commit=${merged.commit_sha}`);
} finally {
  // Attempt every cleanup independently so one failed deletion cannot skip the others.
  const cleanupErrors = [];
  for (const branch of [...extraBranches].reverse()) {
    try { await deleteRef(branch); } catch (error) { cleanupErrors.push("extra branch " + branch + ": " + error.message); }
  }
  if (tempBranch) {
    try {
      await worker("/api/code/branch/discard", { method: "POST", body: { repo, branch: tempBranch } });
    } catch (error) {
      console.error("Worker discard cleanup warning:", error.message);
    }
    try { await deleteRef(tempBranch); } catch (error) { cleanupErrors.push(`temp branch ${tempBranch}: ${error.message}`); }
  }
  try { await deleteRef(baseBranch); } catch (error) { cleanupErrors.push(`base branch ${baseBranch}: ${error.message}`); }
  try {
    const mainAfter = (await gh("git/ref/heads/main")).object.sha;
    assert.equal(mainAfter, mainBefore, "main must remain byte-for-byte at the same commit SHA");
    console.log(`PASS: main unchanged at ${mainAfter}; disposable target and temp refs cleaned.`);
  } catch (error) {
    cleanupErrors.push(`main integrity check: ${error.message}`);
  }
  if (cleanupErrors.length) throw new Error("Runtime E2E cleanup/integrity failures: " + cleanupErrors.join(" | "));
}
