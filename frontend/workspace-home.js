/**
 * Agent 首页登记区域。
 * 仅渲染当前页面风格下的 Agent Registry；不承载其他首页模块。
 */
function workspaceHomeHTML() {
  const html = `
    <div id="empty" class="workspace-home workspace-minimal-empty workspace-agent-home">
      <section id="workspace-agent-panel" aria-labelledby="workspace-agent-title">
        <header class="workspace-agent-heading">
          <span class="workspace-agent-kicker">AGENT REGISTRY</span>
          <h2 id="workspace-agent-title">Agent</h2>
          <p>登记 Agent 名称、运行协议与能力声明。登记不代表连接成功或具备调度资格。</p>
        </header>
        <div class="workspace-registry-layout">
          <form id="workspace-agent-form" class="workspace-registry-form">
            <label>Agent 名称
              <input name="name" maxlength="80" required placeholder="例如：代码审查 Agent">
            </label>
            <label>唯一 ID
              <input name="id" maxlength="64" required pattern="[a-z0-9][a-z0-9._-]{1,63}" placeholder="例如：code-reviewer">
            </label>
            <label>运行协议
              <select name="runtime">
                <option value="a2a">A2A</option>
                <option value="mcp">MCP</option>
                <option value="local">本地 Runtime</option>
              </select>
            </label>
            <label>能力声明
              <input name="capabilities" required placeholder="代码审查, 测试分析, 文档生成">
            </label>
            <label class="workspace-registry-description">说明（可选）
              <input name="description" maxlength="240" placeholder="Agent 的职责和适用任务">
            </label>
            <button type="submit">登记 Agent</button>
            <p class="workspace-registry-note">仅保存能力声明，不接收远程 URL、API Key 或其他凭据。所有新登记项均为未验证、不可调度。</p>
          </form>
          <section class="workspace-registry-results" aria-labelledby="workspace-agent-list-title">
            <div class="workspace-registry-results-head">
              <b id="workspace-agent-list-title">已登记的 Agent</b>
              <button type="button" class="workspace-registry-refresh" id="workspace-agent-refresh">刷新</button>
            </div>
            <div id="workspace-agent-list" aria-live="polite">
              <p class="workspace-registry-empty">正在读取账号下的 Agent 登记…</p>
            </div>
            <p id="workspace-agent-feedback" class="workspace-agent-feedback" role="status" aria-live="polite"></p>
          </section>
        </div>
      </section>
    </div>
    <style>
      #workspace-agent-panel { width:min(100%,920px); margin:0 auto; padding:24px 0 32px; color:var(--agg-ink,#f4f4f5); }
      #workspace-agent-panel .workspace-agent-heading { margin:0 0 18px; }
      #workspace-agent-panel .workspace-agent-kicker { color:var(--agg-subtle,#71717a); font-size:10px; font-weight:700; letter-spacing:1.15px; }
      #workspace-agent-panel .workspace-agent-heading h2 { margin:7px 0 5px; color:var(--agg-ink,#f4f4f5); font-size:20px; font-weight:650; letter-spacing:-.25px; }
      #workspace-agent-panel .workspace-agent-heading p { margin:0; color:var(--agg-muted,#a1a1aa); font-size:12px; line-height:1.65; }
      #workspace-agent-panel .workspace-registry-layout { grid-template-columns:minmax(0,1fr) minmax(0,1.08fr); gap:12px; }
      #workspace-agent-panel .workspace-registry-form,
      #workspace-agent-panel .workspace-registry-results { padding:15px; border:1px solid var(--agg-line,#27272a); border-radius:12px; background:var(--agg-panel,#1c1c1e); box-shadow:none; }
      #workspace-agent-panel .workspace-registry-form { gap:10px; }
      #workspace-agent-panel .workspace-registry-form label { color:var(--agg-muted,#a1a1aa); font-size:11px; font-weight:550; }
      #workspace-agent-panel .workspace-registry-form input,
      #workspace-agent-panel .workspace-registry-form select { min-height:38px; border:1px solid #3a3a3c; border-radius:8px; background:#121214; color:var(--agg-ink,#f4f4f5); font-size:12px; }
      #workspace-agent-panel .workspace-registry-form input::placeholder { color:#71717a; }
      #workspace-agent-panel .workspace-registry-form input:focus,
      #workspace-agent-panel .workspace-registry-form select:focus { outline:1px solid #71717a; border-color:#71717a; }
      #workspace-agent-panel .workspace-registry-form>button { min-height:38px; border:1px solid #3a3a3c; border-radius:8px; background:#2c2c2e; color:#f4f4f5; font-size:12px; font-weight:600; box-shadow:none; }
      #workspace-agent-panel .workspace-registry-form>button:hover,
      #workspace-agent-panel .workspace-registry-refresh:hover,
      #workspace-agent-panel .workspace-agent-remove:hover { background:#3a3a3c !important; color:#fff !important; }
      #workspace-agent-panel .workspace-registry-note { color:var(--agg-subtle,#71717a); font-size:10px; }
      #workspace-agent-panel .workspace-registry-results-head { border-bottom-color:var(--agg-line,#27272a); }
      #workspace-agent-panel .workspace-registry-results-head b { color:var(--agg-ink,#f4f4f5); font-size:12px; }
      #workspace-agent-panel .workspace-registry-refresh,
      #workspace-agent-panel .workspace-agent-remove { border:1px solid #3a3a3c !important; border-radius:7px !important; background:transparent !important; color:var(--agg-muted,#a1a1aa) !important; box-shadow:none !important; }
      #workspace-agent-panel .workspace-registry-empty { color:var(--agg-subtle,#71717a); }
      #workspace-agent-panel .workspace-agent-entry { border-bottom-color:var(--agg-line,#27272a); }
      #workspace-agent-panel .workspace-agent-entry-main b { color:var(--agg-ink,#f4f4f5); }
      #workspace-agent-panel .workspace-agent-entry-main>span:not(.workspace-agent-state),
      #workspace-agent-panel .workspace-agent-entry-main p { color:var(--agg-muted,#a1a1aa); }
      #workspace-agent-panel .workspace-agent-state { width:auto; padding:0; border-radius:0; background:transparent; color:var(--agg-muted,#a1a1aa); font-size:10px; font-weight:500; }
      #workspace-agent-panel .workspace-agent-feedback { min-height:0; margin:9px 0 0; color:var(--agg-subtle,#71717a); font-size:10px; line-height:1.5; }
      #workspace-agent-panel button:disabled { opacity:.55; cursor:wait; }
      @media (max-width:900px) { #workspace-agent-panel .workspace-registry-layout { grid-template-columns:1fr; } }
      @media (max-width:520px) {
        #workspace-agent-panel { padding:14px 0 22px; }
        #workspace-agent-panel .workspace-registry-form { grid-template-columns:1fr; }
        #workspace-agent-panel .workspace-registry-form .workspace-registry-description,
        #workspace-agent-panel .workspace-registry-form>button,
        #workspace-agent-panel .workspace-registry-note { grid-column:1; }
        #workspace-agent-panel .workspace-registry-form,
        #workspace-agent-panel .workspace-registry-results { padding:12px; }
      }
    </style>`;
  Promise.resolve().then(() => workspaceLoadAgentRegistry());
  return html;
}

async function workspaceRegistryRequest(method, body) {
  if (!GATEWAY) throw new Error("当前页面未配置可用的 Worker 地址。");
  const options = {
    method,
    headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  };
  const response = await authFetch(GATEWAY + "/api/agents/registry", options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.msg || data.message || ("服务返回 " + response.status));
  return data;
}

async function workspaceLoadAgentRegistry() {
  const list = document.getElementById("workspace-agent-list");
  if (!list) return;
  list.textContent = "正在读取…";
  try {
    const data = await workspaceRegistryRequest("GET");
    list.replaceChildren();
    const agents = Array.isArray(data.agents) ? data.agents : [];
    if (!agents.length) {
      const empty = document.createElement("p");
      empty.className = "workspace-registry-empty";
      empty.textContent = "还没有登记 Agent。登记后仍需完成协议握手和身份验证。";
      list.appendChild(empty);
      return;
    }
    for (const agent of agents) {
      const card = document.createElement("article");
      card.className = "workspace-agent-entry";
      const main = document.createElement("div");
      main.className = "workspace-agent-entry-main";
      const name = document.createElement("b");
      name.textContent = String(agent.name || "未命名 Agent");
      const meta = document.createElement("span");
      meta.textContent = String(agent.id || "") + " · " + String(agent.runtime || "").toUpperCase();
      const caps = document.createElement("p");
      caps.textContent = Array.isArray(agent.capabilities) ? agent.capabilities.join(" · ") : "";
      const state = document.createElement("span");
      state.className = "workspace-agent-state";
      state.textContent = "未验证 · 不可调度";
      main.append(name, meta, caps, state);
      if (agent.description) {
        const description = document.createElement("p");
        description.textContent = String(agent.description);
        main.appendChild(description);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "workspace-agent-remove";
      remove.textContent = "移除";
      remove.dataset.agentRemove = String(agent.id || "");
      card.append(main, remove);
      list.appendChild(card);
    }
  } catch (error) {
    list.textContent = "Agent 登记暂不可用：" + String(error && error.message || error);
  }
}

if (typeof document !== "undefined" && typeof window !== "undefined" && !window.__workspaceAgentRegistryBound) {
  window.__workspaceAgentRegistryBound = true;
  document.addEventListener("click", async event => {
    const target = event.target && event.target.closest ? event.target : null;
    if (!target) return;
    if (target.id === "workspace-agent-refresh") {
      const button = target;
      button.disabled = true;
      try { await workspaceLoadAgentRegistry(); }
      finally { button.disabled = false; }
      return;
    }
    const remove = target.closest("[data-agent-remove]");
    if (remove) {
      if (!confirm("移除这个 Agent 的登记信息？")) return;
      remove.disabled = true;
      const feedback = document.getElementById("workspace-agent-feedback");
      try {
        await workspaceRegistryRequest("DELETE", { id: remove.dataset.agentRemove });
        if (feedback) feedback.textContent = "登记已移除。";
        await workspaceLoadAgentRegistry();
      } catch (error) {
        remove.disabled = false;
        if (feedback) feedback.textContent = "移除失败：" + String(error && error.message || error);
      }
    }
  });
  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!form || form.id !== "workspace-agent-form") return;
    event.preventDefault();
    const values = new FormData(form);
    const body = {
      id: String(values.get("id") || "").trim(),
      name: String(values.get("name") || "").trim(),
      runtime: String(values.get("runtime") || ""),
      capabilities: String(values.get("capabilities") || "").split(/[,，、;；]/).map(value => value.trim()).filter(Boolean),
      description: String(values.get("description") || "").trim()
    };
    const submit = form.querySelector('button[type="submit"]');
    const feedback = document.getElementById("workspace-agent-feedback");
    if (submit) submit.disabled = true;
    if (feedback) feedback.textContent = "正在登记…";
    try {
      await workspaceRegistryRequest("POST", body);
      form.reset();
      if (feedback) feedback.textContent = "登记已保存；当前状态为未验证 / 不可调度。";
      await workspaceLoadAgentRegistry();
    } catch (error) {
      if (feedback) feedback.textContent = "登记失败：" + String(error && error.message || error);
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}
