/**
 * 聚合体首页工作入口与能力目录。
 * 仅负责首页内容模型和静态标记；所有交互继续委托给 index.html 中的现有业务处理器。
 */
const HOME_CATS = [
  {id: "work", name: "工作效率", cards: [
    {i: "◷", t: "提醒 / 待办", c: "说一句“明天 9 点提醒我…”就记下", prompt: "明天上午9点提醒我："},
    {i: "✉", t: "邮件 / 日程", c: "起草邮件、拟时间安排（不读你的邮箱）", prompt: "帮我起草一封邮件。收件人：；事由：；语气：礼貌简洁。"},
    {i: "文", t: "翻译 / 总结", c: "输入框粘贴文章，翻译、提炼要点（聚合体翻译，备用百度 / 有道）", tr: true},
    {i: "▤", t: "文件处理", c: "传 PDF / Excel / Word，读出文字，翻译、提炼要点（不保存文件）", fp: true},
    {i: "⏱", t: "定时任务", c: "每天 / 工作日 / 每周自动跑一次", task: true}
  ]},
  {id: "info", name: "信息查询", cards: [
    {i: "☁", t: "天气", c: "实时 + 未来 7 天（Open-Meteo）", info: "weather"},
    {i: "◉", t: "新闻 / 热搜", c: "免费热搜 + 今日新闻，点进去是官方入口", info: "news"},
    {i: "¥", t: "股票 / 汇率 / 金价", c: "免费联网行情，附来源", info: "quote"},
    {i: "⇄", t: "快递 / 火车 / 航班", c: "官方查询入口：顺丰 / 菜鸟 / 12306 / 智行 / 航旅纵横", info: "logi"}
  ]}
];
function workspaceHomeHTML() {
  const starters = [
    { icon: "⌘", title: "项目开发", copy: "理解仓库与需求，编辑代码、运行验证并形成可审查交付", prompt: "请进入项目开发流程：先读取项目架构与验收记录，定位真实缺口，再直接修改前后端代码、补充测试并验证。" },
    { icon: "◈", title: "Agent 团队", copy: "检查已注册且获授权的 Agent；按能力拆分、交接与互审", prompt: "请检查当前已注册 Agent、能力声明、授权范围和在线状态。只有多个独立 Agent 均真实可调度时才组队分工、交接和互审；否则说明缺口，不得把多次模型调用伪装成多 Agent。" },
    { icon: "⌕", title: "研究与决策", copy: "收集来源、核验事实、比较方案，输出可追溯结论", prompt: "请开展有来源的研究，核对关键事实，比较方案，标记不确定性并给出可追溯结论。" },
    { icon: "↻", title: "自动化流程", copy: "定义触发、权限、审批、运行状态、恢复与交付条件", prompt: "请把目标组织成可执行工作流，明确触发条件、任务依赖、授权、审批、超时、失败恢复、停止条件和验收标准。" }
  ];
  const cards = starters.map(item => '<button class="workspace-starter" type="button" data-prompt="' + item.prompt.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;") + '"><span class="workspace-starter-icon" aria-hidden="true">' + item.icon + '</span><span class="workspace-starter-title">' + item.title + '</span><span class="workspace-starter-copy">' + item.copy + '</span><span class="workspace-starter-arrow" aria-hidden="true">↗</span></button>').join("");
  return '<div id="empty" class="workspace-home workspace-command-center">' +
    '<section class="workspace-hero"><div class="workspace-eyebrow"><span class="workspace-status-dot"></span> TOTAL AGENT · COMMAND CENTER</div>' +
    '<div class="workspace-hero-layout"><div class="workspace-hero-main"><h1 class="workspace-title">把目标交给团队，<span>把结果带回工作台。</span></h1>' +
    '<p class="workspace-description">从任务理解、计划拆解、Agent 协作到工具执行、独立验证与交付，在同一条可追踪的工作链中完成复杂工作。</p>' +
    '<div class="workspace-hero-actions"><button type="button" class="workspace-primary" data-prompt="请先理解我的目标，明确范围与验收标准，然后直接推进可执行工作。">新建任务 <span aria-hidden="true">→</span></button><button type="button" class="workspace-secondary" data-open-workbench>进入项目工作台</button></div></div>' +
    '<aside class="workspace-flow-card"><div class="workspace-flow-heading">执行链路</div><div class="workspace-flow-steps"><span>理解目标</span><i>→</i><span>制定计划</span><i>→</i><span>分工执行</span><i>→</i><span>验证交付</span></div><p>每一步都应绑定任务、权限与证据；未接入的 Agent 或工具不会显示为可用。</p></aside></div>' +
    '<div class="workspace-hero-meta"><span>当前模型 <b id="workspace-current-model">自动选择</b></span><span class="workspace-meta-separator"></span><span>能力状态以实际连接与授权为准</span></div></section>' +
    '<section class="workspace-section workspace-studio-section"><div class="workspace-section-heading"><div><span class="workspace-section-kicker">WORKSPACES</span><h2>选择工作空间</h2></div><span>从一个明确目标开始</span></div><div class="workspace-starter-grid">' + cards + '</div></section>' +
    '<section class="workspace-section workspace-architecture"><div class="workspace-section-heading"><div><span class="workspace-section-kicker">ONE CONNECTED SYSTEM</span><h2>一个团队，四个协作层</h2></div><span>不是功能入口的简单堆叠</span></div>' +
    '<div class="workspace-layer-grid">' +
    '<article class="workspace-layer"><span class="workspace-layer-index">01</span><div><b>AgentOS</b><p>上下文、记忆、规划与反思，为每个 Agent 提供认知能力</p></div></article>' +
    '<article class="workspace-layer"><span class="workspace-layer-index">02</span><div><b>Total Agent</b><p>任务拆解、能力匹配、调度、交接、互审与结果汇总</p></div></article>' +
    '<article class="workspace-layer"><span class="workspace-layer-index">03</span><div><b>Model & Tool Gateway</b><p>连接获授权的模型、Runtime 与工具，并执行权限门禁</p></div></article>' +
    '<article class="workspace-layer"><span class="workspace-layer-index">04</span><div><b>Workbench & Workflow</b><p>项目执行、自动化、测试验证、审计与可追踪交付</p></div></article>' +
    '</div></section>' +
    '<section class="workspace-section workspace-agent-registry" id="workspace-agent-registry"><div class="workspace-section-heading"><div><span class="workspace-section-kicker">AGENT REGISTRY</span><h2>登记你的 Agent</h2></div><span>先声明能力，再完成连接验证</span></div>' +
    '<div class="workspace-registry-layout"><form id="workspace-agent-form" class="workspace-registry-form"><label>Agent 名称<input name="name" maxlength="80" required placeholder="例如：代码审查 Agent"></label><label>唯一 ID<input name="id" maxlength="64" required pattern="[a-z0-9][a-z0-9._-]{1,63}" placeholder="例如：code-reviewer"></label><label>运行协议<select name="runtime"><option value="a2a">A2A</option><option value="mcp">MCP</option><option value="local">本地 Runtime</option></select></label><label>能力声明<input name="capabilities" required placeholder="代码审查, 测试分析, 文档生成"></label><label class="workspace-registry-description">说明（可选）<input name="description" maxlength="240" placeholder="Agent 的职责和适用任务"></label><button class="workspace-primary" type="submit">登记 Agent</button><p class="workspace-registry-note">安全状态：新登记项默认“未验证 / 不可调度”。当前只保存能力声明，不接收远程 URL、API Key 或其他凭据。</p></form><div class="workspace-registry-results"><div class="workspace-registry-results-head"><b>已登记的 Agent</b><button type="button" class="workspace-registry-refresh" id="workspace-agent-refresh">刷新</button></div><div id="workspace-agent-list" aria-live="polite"><p class="workspace-registry-empty">正在读取账号下的 Agent 登记…</p></div></div></div></section>' +
    '<section class="workspace-section workspace-capabilities"><div class="workspace-section-heading"><div><span class="workspace-section-kicker">CONNECTED CAPABILITIES</span><h2>工具与日常能力</h2></div><span>保留现有功能入口</span></div>' +
    '<div class="map-panel map-card"><div class="mc-h"><span class="suggestion-icon">⌖</span><span class="mc-t">地图与位置服务</span></div><div class="mp-t">附近站点、地点搜索与路线规划；结果标明实际数据来源</div><div class="mp-t">快速查询</div><div class="map-chips mc-quick"><button type="button" data-nb="bus" data-r="500">公交站</button><button type="button" data-nb="subway" data-r="1000">地铁站</button><button type="button" data-nb="hospital" data-r="1000">医院</button><button type="button" data-nb="bank" data-r="1000">银行</button></div><div class="map-chips mc-main"><button type="button" data-nb="" data-r="0">全部分类</button><button type="button" data-map="open">查路线</button></div></div>' + homeCardsHTML() + '</section></div>';
}
function homeCardsHTML() {
  let cur = "work"; try { cur = localStorage.getItem("om_home_cat") || "work"; } catch (e) {}
  if (!HOME_CATS.some(x => x.id === cur)) cur = "work";
  const esc = x => String(x).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const tabs = HOME_CATS.map(x => '<button type="button" class="cat-tab' + (x.id === cur ? " on" : "") + '" data-cat="' + x.id + '">' + x.name + '</button>').join("");
  const panes = HOME_CATS.map(x => '<div class="cat-grid" data-pane="' + x.id + '"' + (x.id === cur ? "" : " hidden") + '>' + x.cards.map(k =>
    '<button class="suggestion" type="button"' + (k.info ? ' data-info="' + k.info + '"' : k.task ? ' data-task="1"' : k.tr ? ' data-tr="1"' : k.fp ? ' data-fp="1"' : k.pick ? ' data-pick="' + esc(k.prompt) + '"' : ' data-prompt="' + esc(k.prompt) + '"') + '><span class="suggestion-icon">' + k.i + '</span><span class="suggestion-title">' + k.t + '</span><span class="suggestion-copy">' + k.c + '</span></button>').join("") + '</div>').join("");
  return '<div class="cat-box"><div class="cat-tabs">' + tabs + '</div>' + panes + '</div>';
}


/* Agent registry UI uses the authenticated same-origin Worker session. */
async function workspaceLoadAgentRegistry() {
  const list = document.getElementById("workspace-agent-list");
  if (!list) return;
  list.textContent = "正在读取…";
  try {
    if (!GATEWAY) throw new Error("当前 Pages 预览未配置对应 Worker Preview 地址；请通过 ?gateway=https://...workers.dev 指定本分支预览 Worker。");
    const response = await fetch(GATEWAY + "/api/agents/registry", { headers: { Accept: "application/json", ...(authToken ? { Authorization: "Bearer " + authToken } : {}) } });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.msg || "读取失败");
    list.replaceChildren();
    if (!data.agents.length) {
      const empty = document.createElement("p"); empty.className = "workspace-registry-empty";
      empty.textContent = "还没有登记 Agent。登记后仍需完成协议握手和身份验证，才能进入可调度状态。";
      list.appendChild(empty); return;
    }
    for (const agent of data.agents) {
      const card = document.createElement("article"); card.className = "workspace-agent-entry";
      const main = document.createElement("div"); main.className = "workspace-agent-entry-main";
      const name = document.createElement("b"); name.textContent = agent.name;
      const meta = document.createElement("span"); meta.textContent = agent.id + " · " + String(agent.runtime || "").toUpperCase();
      const caps = document.createElement("p"); caps.textContent = (agent.capabilities || []).join(" · ");
      const state = document.createElement("span"); state.className = "workspace-agent-state"; state.textContent = "未验证 · 不可调度";
      main.append(name, meta, caps, state);
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "workspace-agent-remove"; remove.textContent = "移除"; remove.dataset.agentRemove = agent.id;
      card.append(main, remove); list.appendChild(card);
    }
  } catch (error) {
    list.textContent = "Agent 注册表暂不可用：" + String(error && error.message || error);
  }
}
if (typeof document !== "undefined" && !window.__workspaceAgentRegistryBound) {
  window.__workspaceAgentRegistryBound = true;
  document.addEventListener("DOMContentLoaded", workspaceLoadAgentRegistry);
  document.addEventListener("click", async event => {
    if (event.target && event.target.id === "workspace-agent-refresh") workspaceLoadAgentRegistry();
    const remove = event.target && event.target.closest && event.target.closest("[data-agent-remove]");
    if (remove) {
      if (!confirm("移除这个 Agent 的登记信息？")) return;
      if (!GATEWAY) throw new Error("当前 Pages 预览未配置对应 Worker Preview 地址；请通过 ?gateway=https://...workers.dev 指定本分支预览 Worker。");
      const response = await fetch(GATEWAY + "/api/agents/registry", { method: "DELETE", headers: { "Content-Type": "application/json", ...(authToken ? { Authorization: "Bearer " + authToken } : {}) }, body: JSON.stringify({ id: remove.dataset.agentRemove }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) alert(data.msg || "移除失败"); else workspaceLoadAgentRegistry();
    }
  });
  document.addEventListener("submit", async event => {
    if (!event.target || event.target.id !== "workspace-agent-form") return;
    event.preventDefault();
    const form = event.target, values = new FormData(form);
    const body = {
      id: String(values.get("id") || "").trim(),
      name: String(values.get("name") || "").trim(),
      runtime: String(values.get("runtime") || ""),
      capabilities: String(values.get("capabilities") || "").split(/[,，、;；]/).map(x => x.trim()).filter(Boolean),
      description: String(values.get("description") || "").trim()
    };
    const submit = form.querySelector('button[type="submit"]'); submit.disabled = true;
    try {
      if (!GATEWAY) throw new Error("当前 Pages 预览未配置对应 Worker Preview 地址；请通过 ?gateway=https://...workers.dev 指定本分支预览 Worker。");
      const response = await fetch(GATEWAY + "/api/agents/registry", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...(authToken ? { Authorization: "Bearer " + authToken } : {}) }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.msg || "登记失败");
      form.reset(); workspaceLoadAgentRegistry();
    } catch (error) { alert(String(error && error.message || error)); }
    finally { submit.disabled = false; }
  });
}
