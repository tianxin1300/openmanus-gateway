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
    { icon: "⌘", title: "构建应用", copy: "从自然语言需求开始，理解项目、编辑代码并验证结果", prompt: "请作为聚合体开发团队，先理解我的目标和现有项目，再制定可验收的实现步骤，直接推进代码、测试和交付。" },
    { icon: "◈", title: "模型与 Agent", copy: "选择当前可用模型；仅在真实 Agent 可调度时启用分工与独立互审", prompt: "请作为 Total Agent，先检查当前任务可用的模型、已接入的独立 Agent 及其授权能力。只有存在多个真实可调度 Agent 时才分工、并行执行和独立互审；如果当前只有单模型路由或缺少 Agent 授权，明确说明能力边界，继续完成可安全执行的部分，不得把多次模型调用描述成多 Agent 协作。" },
    { icon: "⌕", title: "研究与分析", copy: "检索可信来源，分析资料、比较方案并形成结论", prompt: "请对我接下来提供的主题开展有来源的研究，核对关键事实，比较不同方案并形成结构化结论。" },
    { icon: "↻", title: "自动化工作流", copy: "把重复任务组织成有权限、状态和审计的工作流", prompt: "请帮我把这个目标设计成可执行工作流，明确触发条件、任务状态、权限、审批、失败恢复和验收标准。" }
  ];
  const cards = starters.map(item => '<button class="workspace-starter" type="button" data-prompt="' + item.prompt.replace(/&/g, "&amp;").replace(/\"/g, "&quot;").replace(/</g, "&lt;") + '"><span class="workspace-starter-icon" aria-hidden="true">' + item.icon + '</span><span class="workspace-starter-title">' + item.title + '</span><span class="workspace-starter-copy">' + item.copy + '</span><span class="workspace-starter-arrow" aria-hidden="true">↗</span></button>').join("");
  return '<div id="empty" class="workspace-home">' +
    '<section class="workspace-hero"><div class="workspace-eyebrow"><span class="workspace-status-dot"></span> TOTAL AGENT WORKSPACE</div>' +
    '<h1 class="workspace-title">让复杂工作，<span>在一个空间完成。</span></h1>' +
    '<p class="workspace-description">连接你已授权的模型、Agent、工具与项目。从理解目标、协作执行到独立验证和交付，聚合体把完整工作链路组织起来。</p>' +
    '<div class="workspace-hero-actions"><button type="button" class="workspace-primary" data-prompt="请先理解我的目标，列出关键约束与验收标准，然后直接推进可以完成的工作。">开始一项工作 <span aria-hidden="true">→</span></button><button type="button" class="workspace-secondary" data-open-workbench>打开开发工作台</button></div>' +
    '<div class="workspace-hero-meta"><span>当前模型 <b id="workspace-current-model">自动选择</b></span><span class="workspace-meta-separator"></span><span>支持多模型 · 多 Agent · 项目工作流</span></div></section>' +
    '<section class="workspace-section"><div class="workspace-section-heading"><div><span class="workspace-section-kicker">START HERE</span><h2>从目标开始</h2></div><span>选择一个工作入口，或直接在下方输入需求</span></div><div class="workspace-starter-grid">' + cards + '</div></section>' +
    '<section class="workspace-section workspace-capabilities"><div class="workspace-section-heading"><div><span class="workspace-section-kicker">CAPABILITIES</span><h2>工具与能力</h2></div><span>现有功能入口保持可用</span></div>' +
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
