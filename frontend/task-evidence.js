(function () {
  "use strict";
  const evidenceByTask = new Map();
  const rootsByTask = new Map();

  function safeRepo(value) {
    const repo = String(value || "").trim();
    return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) ? repo : "";
  }
  function safeRunUrl(repo, id, supplied) {
    const url = String(supplied || "").trim();
    if (/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(url)) return url;
    return repo && /^\d{4,}$/.test(String(id || "")) ? "https://github.com/" + repo + "/actions/runs/" + id : "";
  }
  function safePrUrl(value) {
    const url = String(value || "").trim();
    return /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/\d+$/.test(url) ? url : "";
  }
  function buildTaskEvidenceModel(task, status, href) {
    const t = task && typeof task === "object" ? task : {};
    const s = status && typeof status === "object" ? status : {};
    const taskId = String(t.task_id || s.task_id || "").trim();
    const repo = safeRepo(t.repo || s.repo || "");
    const branch = String(t.branch || t.checkpoint && t.checkpoint.branch || s.branch || "").trim();
    const taskUrl = taskId && repo
      ? new URL("?task_id=" + encodeURIComponent(taskId) + "&repo=" + encodeURIComponent(repo), href || "https://zhineng-et5.pages.dev/").toString()
      : "";
    const branchUrl = repo && /^code\/[A-Za-z0-9._/-]{3,}$/.test(branch)
      ? "https://github.com/" + repo + "/tree/" + branch.split("/").map(encodeURIComponent).join("%2F")
      : "";
    const requests = [];
    const seenRequests = new Set();
    const history = Array.isArray(t.mcp_requests) ? t.mcp_requests : [];
    for (const item of [...history, t.mcp_request, s]) {
      if (!item || typeof item !== "object") continue;
      const requestId = String(item.request_id || "");
      const op = String(item.operation || item.tool || "MCP").trim();
      const attempt = item.attempt == null ? "" : " · attempt " + String(item.attempt);
      const identity = requestId || [op, item.relay_run_id, item.target_run_id].join(":");
      if (seenRequests.has(identity)) continue;
      seenRequests.add(identity);
      const relayId = String(item.relay_run_id || "");
      const targetId = String(item.target_run_id || item.run_id || "");
      const relayUrl = safeRunUrl(repo, relayId, item.relay_run_url);
      const targetUrl = safeRunUrl(repo, targetId, item.target_run_url || item.run_url);
      if (relayUrl) requests.push({ label: op + attempt + " · Relay Run #" + relayId, url: relayUrl, kind: "relay" });
      if (targetUrl && targetId !== relayId) requests.push({ label: op + attempt + " · Write Run #" + targetId, url: targetUrl, kind: "write" });
    }
    const prUrl = safePrUrl(s.pr_url || t.pr_url);
    const prNumber = String(s.pr_number || t.pr_number || "");
    const logState = String(s.log_delivery_state || t.log_delivery_state || t.mcp_request && t.mcp_request.log_delivery_state || "").toLowerCase();
    const logError = String(s.log_delivery_error || t.log_delivery_error || t.mcp_request && t.mcp_request.log_delivery_error || "").trim();
    const errors = [
      s.error, s.watch_error, s.evidence_error,
      t.error, t.mcp_request && t.mcp_request.error,
      ...(Array.isArray(t.events) ? t.events.slice().reverse().map(e => e && e.error).filter(Boolean).slice(0, 2) : [])
    ].map(value => String(value || "").trim()).filter(Boolean);
    let failure = errors[0] || "";
    if (logState === "failed" || logError) {
      failure = "日志投递断点：" + (logError || failure || "Runner 日志未完整送达");
    }
    const effectiveTaskStatus = String(s.task_status || t.status || s.status || "").toLowerCase();
    const terminal = ["failed", "failure", "completed", "success", "awaiting_approval", "cancelled", "canceled"].includes(effectiveTaskStatus);
    return {
      taskId, repo, branch, taskUrl, branchUrl, requests, prUrl, prNumber,
      stage: String(s.task_stage || s.stage || t.stage || ""),
      failure, terminal, logState, logError,
      writeCommitVerified: s.write_commit_verified === true || t.write_commit_verified === true
    };
  }
  function makeLink(label, url) {
    const a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.textContent = label;
    a.addEventListener("click", event => event.stopPropagation());
    return a;
  }
  function updateRoot(root, receipt) {
    const taskId = String(receipt && receipt.task_id || "");
    if (!taskId) return;
    const cached = evidenceByTask.get(taskId) || {};
    const model = buildTaskEvidenceModel(cached.task || {}, cached.status || receipt, window.location && window.location.href);
    const taskNode = root.querySelector(".dispatch-receipt-id");
    const branchNode = root.querySelector(".dispatch-receipt-branch");
    const taskRow = taskNode && taskNode.closest(".dispatch-receipt-row");
    const branchRow = branchNode && branchNode.closest(".dispatch-receipt-row");
    if (taskRow) {
      taskRow.hidden = false;
      taskNode.replaceChildren(makeLink(taskId, model.taskUrl || "?task_id=" + encodeURIComponent(taskId)));
    }
    if (branchRow) {
      branchRow.hidden = false;
      branchNode.replaceChildren(model.branchUrl ? makeLink(model.branch || "分支", model.branchUrl) : document.createTextNode(model.branch || "创建中"));
    }
    const prNode = root.querySelector(".dispatch-receipt-pr");
    const prRow = prNode && prNode.closest(".dispatch-receipt-row");
    if (prRow && model.prUrl) {
      prRow.hidden = false;
      prNode.replaceChildren(makeLink(model.prNumber ? "PR #" + model.prNumber : "打开 PR", model.prUrl));
    }
    let evidence = root.querySelector(".dispatch-receipt-evidence");
    if (!evidence) {
      evidence = document.createElement("div");
      evidence.className = "dispatch-receipt-evidence";
      evidence.setAttribute("aria-live", "polite");
      root.appendChild(evidence);
    }
    evidence.replaceChildren();
    if (model.taskUrl) {
      const row = document.createElement("div");
      row.className = "dispatch-receipt-row";
      const label = document.createElement("span"); label.className = "dispatch-receipt-label"; label.textContent = "任务详情";
      const value = document.createElement("span"); value.className = "dispatch-receipt-value"; value.appendChild(makeLink("打开任务详情", model.taskUrl));
      row.append(label, value); evidence.appendChild(row);
    }
    model.requests.forEach(item => {
      const row = document.createElement("div");
      row.className = "dispatch-receipt-row";
      const label = document.createElement("span"); label.className = "dispatch-receipt-label"; label.textContent = item.kind === "relay" ? "Relay" : "Write";
      const value = document.createElement("span"); value.className = "dispatch-receipt-value"; value.appendChild(makeLink(item.label, item.url));
      row.append(label, value); evidence.appendChild(row);
    });
    if (model.terminal && model.failure) {
      const row = document.createElement("div");
      row.className = "dispatch-receipt-row dispatch-receipt-failure";
      const label = document.createElement("span"); label.className = "dispatch-receipt-label"; label.textContent = "失败断点";
      const value = document.createElement("span"); value.className = "dispatch-receipt-value"; value.textContent = model.failure;
      row.append(label, value); evidence.appendChild(row);
    } else if (model.logState === "failed") {
      const row = document.createElement("div");
      row.className = "dispatch-receipt-row dispatch-receipt-failure";
      const label = document.createElement("span"); label.className = "dispatch-receipt-label"; label.textContent = "日志投递";
      const value = document.createElement("span"); value.className = "dispatch-receipt-value"; value.textContent = "写入已核验成功；日志投递失败：" + (model.logError || "unknown");
      row.append(label, value); evidence.appendChild(row);
    }
  }
  function install() {
    if (window.__omTaskEvidenceInstalled) return;
    const originalReceipt = window.createDispatchReceiptUI;
    const originalAuthFetch = window.authFetch;
    if (typeof originalReceipt !== "function" || typeof originalAuthFetch !== "function") return;
    window.__omTaskEvidenceInstalled = true;
    window.authFetch = async function (url, options) {
      const response = await originalAuthFetch.apply(this, arguments);
      try {
        const path = String(url || "");
        if (path.includes("/api/code/mcp/status") || path.includes("/api/code/tasks?")) {
          const clone = response.clone();
          clone.json().then(data => {
            if (!data || data.ok !== true) return;
            const taskId = String(data.task_id || data.task && data.task.task_id || new URL(path, window.location.href).searchParams.get("task_id") || "");
            if (!taskId) return;
            const current = evidenceByTask.get(taskId) || {};
            if (data.task) current.task = data.task;
            else current.status = data;
            evidenceByTask.set(taskId, current);
            (rootsByTask.get(taskId) || []).forEach(item => updateRoot(item.root, item.receipt));
          }).catch((err) => { console.warn("task-evidence parse failed", err); });
        }
      } catch (err) { console.warn("task-evidence hook failed", err); }
      return response;
    };
    window.createDispatchReceiptUI = function (message) {
      const result = originalReceipt.apply(this, arguments);
      try {
        if (result && result.root && message && message.dispatchReceipt) {
          const receipt = message.dispatchReceipt;
          const taskId = String(receipt.task_id || "");
          const roots = rootsByTask.get(taskId) || [];
          roots.push({ root: result.root, receipt });
          rootsByTask.set(taskId, roots);
          updateRoot(result.root, receipt);
        }
      } catch (err) { console.warn("task-evidence receipt attach failed", err); }
      return result;
    };
  }
  window.__omTaskEvidenceBuild = buildTaskEvidenceModel;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();
})();