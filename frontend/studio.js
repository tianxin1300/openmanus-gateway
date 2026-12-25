/* studio.js —— 代码模式开关 + 改动预览面板（推 / 不推）
 *
 * 用法：在 index.html 里 </body> 前面加一行（只需加这一行，其余都在这个文件里）：
 *     <script src="studio.js"></script>
 *
 * 做四件事：
 *  1. 输入框上面加一个「代码模式」小药丸开关（颜色和旁边的「定位」药丸一致，手机上也在）。打开后，发给后端的每条聊天请求都带
 *     code_mode:true 和 code_project（聚合体 / 就医伴侣）。后端看到 code_mode 就一定进代码模式，不再猜你说了什么。
 *  2. 后端改完、生成了待推送的修改，就弹出「改动预览」面板：每处改动按 文件 + 行号 + 删除/新增 显示。
 *  3. 面板底下两个按钮：「推」→ 推到 GitHub；「不推」→ 丢弃。点一下就行，不用再打字回「推」。
 *  4. v108 防死循环：面板右上角「强制清空」一键清掉服务器里暂存的改动；发新消息时上一个没处理的预览自动收掉；
 *     10 分钟没点「推 / 不推」自动过期收掉。
 *
 * 后端接口（都要登录，沿用页面里的 authFetch / 登录 token）：
 *     GET  /api/code/pending          读取待推送的修改（带 left = 还剩多少毫秒过期）
 *     POST /api/code/confirm {yes}    yes:true = 推，yes:false = 不推
 *     POST /api/code/clear            强制清空（旧后端没有这个接口时，退回「不推」，效果一样）
 */
(function () {
  "use strict";
  if (window.__omStudio) return;

  var KEY_PROJ = "om_code_project", PROJECTS = [];
  var state = { on: false, project: window.OM_CODE_PROJECT || "聚合体" };
  var requestedTaskId = "";
  var requestedTaskRepo = "";
  var requestedPanel = "terminal";
  try {
    var initialQuery = new URLSearchParams(window.location.search || "");
    requestedTaskId = String(initialQuery.get("task_id") || "").trim();
    requestedTaskRepo = String(initialQuery.get("repo") || "").trim();
    requestedPanel = initialQuery.get("panel") === "task" ? "task" : "terminal";
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(requestedTaskRepo)) state.project = requestedTaskRepo;
    if (requestedTaskId) window.__omActiveTaskId = requestedTaskId;
  } catch (e) {}
  var mcpMissingAttempts = 0;
  var panelState = "";   // "" | "pending"（等你点推/不推）| "result"（已出结果，等你关掉）
  var autoDebugTimer = null, mcpPollTimer = 0, mcpLastNotice = "", mcpResumeInFlight = false, mcpResumeLastKey = "", mcpResumeLastAt = 0;
  var mcpRateLimitAttempts = 0, mcpMaxBackoffMs = 60000;
  var runnerEventController = null, runnerEventKey = "", runnerLastSeq = 0;

  function parseRetryAfterMs(response) {
    try {
      var raw = response && response.headers && typeof response.headers.get === "function" ? response.headers.get("Retry-After") : "";
      if (!raw) return 0;
      var trimmed = String(raw).trim();
      if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Math.max(0, Math.min(mcpMaxBackoffMs, Math.round(Number(trimmed) * 1000)));
      var dt = Date.parse(trimmed);
      if (Number.isFinite(dt)) return Math.max(0, Math.min(mcpMaxBackoffMs, dt - Date.now()));
    } catch (e) {}
    return 0;
  }
  function computePollingBackoffMs(attempt, baseMs, retryAfterMs) {
    if (retryAfterMs > 0) return Math.min(mcpMaxBackoffMs, retryAfterMs);
    var exp = Math.min(mcpMaxBackoffMs, Math.round(baseMs * Math.pow(2, Math.max(0, (Number(attempt) || 1) - 1))));
    var jitter = Math.round(exp * 0.15 * Math.random());
    return Math.min(mcpMaxBackoffMs, exp + jitter);
  }
  function isTerminalTaskStatus(status) {
    var st = String(status || "").trim().toLowerCase();
    return ["completed", "success", "done", "failed", "failure", "error", "timed_out", "cancelled", "canceled", "discarded", "action_required", "stream_stopped", "expired", "aborted"].includes(st);
  }
  function syncStopButtonState(stopButton, opts) {
    if (!stopButton) return;
    var o = opts || {};
    var isTerminal = !!o.isTerminal;
    var isCancelling = !isTerminal && !!o.isCancelling;
    var canCancel = !isTerminal && !isCancelling && !!o.canCancel;
    stopButton.hidden = isTerminal;
    stopButton.disabled = isTerminal || isCancelling || !canCancel;
    stopButton.textContent = isCancelling ? "取消中…" : "停止";
  }

  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  state.on = false;
  var saved = ls(KEY_PROJ); if (saved) state.project = saved;

  function gw() {
    try {
      if (typeof window !== "undefined" && window.GatewayClient && typeof window.GatewayClient.getBaseUrl === "function") return window.GatewayClient.getBaseUrl();
      return typeof GATEWAY !== "undefined" ? GATEWAY : "";
    } catch (e) { return ""; }
  }
  function loggedIn() {
    try {
      if (typeof window !== "undefined" && window.GatewayClient && typeof window.GatewayClient.isAuthenticated === "function") return window.GatewayClient.isAuthenticated();
      return typeof authToken === "undefined" ? true : !!authToken;
    } catch (e) { return true; }
  }
  // 开发台 API 统一走主聊天 authFetch；仅在主入口尚未就绪时回退到同一 GatewayClient。
  function api(path, opt) {
    if (typeof authFetch === "function") return authFetch(gw() + path, opt || {});
    if (typeof window !== "undefined" && window.GatewayClient && typeof window.GatewayClient.fetch === "function") {
      return window.GatewayClient.fetch(path, opt || {});
    }
    return Promise.reject(new Error("主聊天认证入口尚未初始化，开发台请求已停止。"));
  }
  function loadProjects(refreshStatus) {
    if (!loggedIn()) return Promise.resolve();
    var statusRequest = refreshStatus ? ghAppRefresh(true, false) : (ghAppStatusPromise || ghAppRefresh(true, false));
    var githubRepos = [];
    return Promise.resolve(statusRequest).then(function (status) {
      if (!status || status.ok !== true || !status.connected) throw new Error("GitHub App 未连接；请先在主聊天页连接 GitHub。");
      var selected = new Set((Array.isArray(status.selected_repository_ids) ? status.selected_repository_ids : []).map(String));
      githubRepos = (Array.isArray(status.repositories) ? status.repositories : []).filter(function (repo) {
        return repo && selected.has(String(repo.id)) && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(repo.full_name || ""));
      });
      return api("/api/code/projects", { cache: "no-store" }).then(function (response) {
        return response.json().catch(function () { return { ok: false, msg: "项目列表响应不是 JSON" }; });
      });
    }).then(function (data) {
      if (!data || data.ok !== true || !Array.isArray(data.projects)) throw new Error((data && data.msg) || "读取 Worker 代码访问仓库失败");
      var codeByName = new Map(data.projects.filter(function (project) {
        return project && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(project.repo || ""));
      }).map(function (project) { return [String(project.repo).toLowerCase(), project]; }));
      PROJECTS = githubRepos.filter(function (repo) { return codeByName.has(String(repo.full_name).toLowerCase()); })
        .map(function (repo) { return codeByName.get(String(repo.full_name).toLowerCase()); });
      if (sel) {
        sel.replaceChildren();
        githubRepos.forEach(function (repo) {
          var project = codeByName.get(String(repo.full_name).toLowerCase());
          var option = el("option", "", project
            ? String(project.label || project.repo) + " · " + project.repo
            : String(repo.full_name) + " · 代码访问未启用");
          option.value = String(repo.full_name);
          option.disabled = !project;
          sel.appendChild(option);
        });
        var selectedProject = PROJECTS.find(function (project) { return project.repo === state.project || project.label === state.project; }) || PROJECTS[0];
        state.project = selectedProject ? selectedProject.repo : "";
        sel.value = state.project;
        sel.disabled = !selectedProject;
        if (selectedProject) ls(KEY_PROJ, state.project);
      }
      if (!PROJECTS.length) {
        state.on = false;
        if (hintEl) hintEl.textContent = githubRepos.length
          ? "GitHub 已连接 · 已授权仓库 " + githubRepos.length + " 个，但未通过 GitHub App Installation 仓库访问门禁"
          : "GitHub 已连接，但尚未选择授权仓库";
        syncToggle();
      } else {
        if (hintEl) hintEl.textContent = "GitHub 已连接 · 已授权仓库 " + githubRepos.length + " 个 · Agent 可访问 " + PROJECTS.length + " 个";
        syncToggle();
      }
    }).catch(function (error) {
      PROJECTS = [];
      state.on = false;
      if (sel) { sel.replaceChildren(); sel.disabled = true; }
      if (hintEl) hintEl.textContent = "GitHub/代码仓库状态读取失败：" + (error && error.message || error);
      syncToggle();
      toast("开发台 GitHub 仓库状态读取失败");
    });
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;   // 一律用 textContent：后端返回的代码里就算有 <script>，也只会当文字显示
    return n;
  }

  /* ---------- 样式已统一迁移至 /studio-components.css 与 /visual-system.css ---------- */

  /* ---------- 小提示 ---------- */
  var toastTimer = 0;
  function toast(msg) {
    var t = document.getElementById("om-toast");
    if (!t) { t = el("div"); t.id = "om-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 3200);
  }

  /* ---------- 项目选择器与工作台快捷栏（意图由服务端统一分类，不再提供客户端代码模式开关） ---------- */
  var box = null, sel = null, hintEl = null;
  function syncToggle() {
    state.on = false;
    if (sel) sel.hidden = !PROJECTS.length;
    if (hintEl) hintEl.hidden = false;
  }
  var ghAppPanel = null, ghAppBackdrop = null, ghAppCloseButton = null, ghAppStatus = null, ghAppRepos = [], ghAppSelected = [], ghAppConnected = false, ghAppConnectButton = null, ghAppSavedNotice = null, ghAppSavedNoticeTimer = 0, ghAppStatusPromise = null, ghAppStatusValue = null, ghAppStatusAt = 0, ghAppUnauthorizedUntil = 0, ghAppRetryAt = 0, ghAppBackoffMs = 5000;
  function ghAppUpdateConnectionStatus() {
    var status = document.getElementById("composer-github-status");
    var label = document.getElementById("composer-github-label");
    if (!status || !label) return;
    var selected = ghAppRepos.filter(function (repo) { return ghAppSelected.indexOf(String(repo.id)) >= 0; });
    status.dataset.state = ghAppConnected ? "connected" : (ghAppStatusValue ? "disconnected" : "loading");
    if (!ghAppStatusValue) label.textContent = "GitHub 状态读取中…";
    else if (!ghAppConnected) label.textContent = "GitHub 未连接";
    else if (!selected.length) label.textContent = "GitHub 已连接 · 未选择仓库";
    else label.textContent = "GitHub 已连接 · " + selected[0].full_name + (selected.length > 1 ? " +" + (selected.length - 1) : "");
    status.title = ghAppConnected ? selected.map(function (repo) { return repo.full_name; }).join("\n") : "GitHub App 连接状态";
  }
  function closeGitHubSheet() {
    if (ghAppPanel) ghAppPanel.hidden = true;
    if (ghAppBackdrop) ghAppBackdrop.hidden = true;
    if (ghAppConnectButton) ghAppConnectButton.setAttribute("aria-expanded", "false");
  }
  function ghAppUpdateButtonLabel() {
    if (!ghAppConnectButton) return;
    var selectedCount = ghAppSelected.length;
    ghAppConnectButton.replaceChildren(el("span", "om-github-button-text", ghAppConnected ? "GitHub 仓库 " + selectedCount : "连接 GitHub"));
    ghAppConnectButton.setAttribute("aria-label", ghAppConnected
      ? "管理 GitHub 授权仓库，已选 " + selectedCount + " 个"
      : "连接 GitHub App 并管理授权仓库");
    ghAppUpdateConnectionStatus();
  }
  function ghAppShowSavedNotice(count) {
    if (!ghAppSavedNotice) return;
    ghAppSavedNotice.textContent = "已保存 " + count + " 个仓库";
    ghAppSavedNotice.hidden = false;
    clearTimeout(ghAppSavedNoticeTimer);
    ghAppSavedNoticeTimer = setTimeout(function () {
      if (ghAppSavedNotice) ghAppSavedNotice.hidden = true;
    }, 2000);
  }
  function ghAppMessage(message, href) {
    if (!ghAppStatus) return;
    ghAppStatus.replaceChildren(document.createTextNode(String(message || "")));
    if (href && String(href).startsWith("https://github.com/")) {
      ghAppStatus.appendChild(document.createTextNode(" · "));
      var link = el("a", "", "查看 Relay Run"); link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
      ghAppStatus.appendChild(link);
    }
  }
  function ghAppRefresh(quiet, updatePanel) {
    var updateUi = updatePanel !== false;
    var now = Date.now();
    if (ghAppStatusPromise) return ghAppStatusPromise;
    if (quiet && (document.hidden || now < ghAppUnauthorizedUntil || now < ghAppRetryAt)) return Promise.resolve(ghAppStatusValue);
    if (quiet && ghAppStatusValue && now - ghAppStatusAt < 60000) return Promise.resolve(ghAppStatusValue);
    if (updateUi && ghAppPanel) ghAppPanel.hidden = false;
    if (updateUi && ghAppConnectButton) ghAppConnectButton.setAttribute("aria-expanded", "true");
    if (updateUi) ghAppMessage("服务端状态：正在查询 GitHub App Installation…");
    var request = api("/api/github/app/status", { cache: "no-store", rawUnauthorized: true }).then(function (r) {
      if (r.status === 401) {
        ghAppStatusValue = null;
        ghAppUnauthorizedUntil = Date.now() + 300000;
        throw Object.assign(new Error("GitHub 授权状态返回 HTTP 401；自动重试已暂停 5 分钟。"), { status: 401 });
      }
      if (!r.ok) throw Object.assign(new Error("GitHub 授权状态返回 HTTP " + r.status), { status: r.status });
      return r.json().catch(function () { throw new Error("GitHub 状态响应无法解析（HTTP " + r.status + "）"); });
    }).then(function (j) {
      if (!j || !j.ok) throw new Error(j && j.msg || "GitHub 授权状态读取失败");
      ghAppConnected = !!j.connected;
      var connectionStatus = document.getElementById("composer-github-status");
      var connectionLabel = document.getElementById("composer-github-label");
      if (connectionStatus) connectionStatus.dataset.state = j.repository_reachable ? "ok" : "error";
      if (connectionLabel) connectionLabel.textContent = j.repository_reachable
        ? (j.connected ? "GitHub 已连接" : "GitHub 仓库可达")
        : "GitHub 仓库不可达";
      ghAppRepos = Array.isArray(j.repositories) ? j.repositories : [];
      ghAppSelected = Array.isArray(j.selected_repository_ids) ? j.selected_repository_ids.map(String) : [];
      ghAppStatusValue = j; ghAppStatusAt = Date.now();
      ghAppUnauthorizedUntil = 0; ghAppRetryAt = 0; ghAppBackoffMs = 5000;
      ghAppUpdateButtonLabel();
      if (updateUi && ghAppConnectButton) {
        ghAppConnectButton.setAttribute("aria-expanded", "true");
      }
      if (updateUi && ghAppPanel) {
        ghAppPanel.hidden = false;
        ghAppRender(j);
      }
      if (updateUi) {
        var names = ghAppRepos.map(function (repo) { return repo.full_name; }).filter(Boolean);
        ghAppMessage(ghAppConnected
          ? "服务端状态：已安装 · GitHub 账号 @" + (j.account && j.account.login || "unknown") +
            " · Installation 授权仓库 " + ghAppRepos.length + " 个 · 聚合体已选 " + ghAppSelected.length +
            " 个" + (names.length ? "：" + names.join("、") : "")
          : "服务端状态：未安装（当前聚合体账号没有可用的 GitHub App Installation）");
      }
      return j;
    }).catch(function (e) {
      if (!e || e.status !== 401) {
        ghAppRetryAt = Date.now() + ghAppBackoffMs;
        ghAppBackoffMs = Math.min(300000, ghAppBackoffMs * 2);
      }
      if (!updateUi) {
        var connectionStatus = document.getElementById("composer-github-status");
        var connectionLabel = document.getElementById("composer-github-label");
        if (connectionStatus) connectionStatus.dataset.state = "error";
        if (connectionLabel) connectionLabel.textContent = "GitHub 状态暂不可用";
      }
      if (updateUi) {
        if (ghAppPanel) ghAppPanel.hidden = false;
        if (ghAppBackdrop) ghAppBackdrop.hidden = false;
        ghAppMessage("服务端状态：查询失败 · " + (e && e.message || e));
        if (!quiet) toast("GitHub Installation 状态查询失败");
      }
      return null;
    }).finally(function () {
      if (ghAppStatusPromise === request) ghAppStatusPromise = null;
    });
    ghAppStatusPromise = request;
    return request;
  }
  // One shared GitHub App status reader for the main chat, code mode and Workbench.
  // Workbench forces a fresh read without opening or otherwise changing the main-chat panel.
  function ghAppResumeAfterInstall() {
    // 页面初始化只更新顶部连接状态，不自动弹出仓库面板。
    return ghAppRefresh(false, false);
  }
  function ghAppRender(data) {
    if (!ghAppPanel) return;
    ghAppPanel.replaceChildren();
    if (ghAppCloseButton) ghAppPanel.appendChild(ghAppCloseButton);
    if (ghAppStatus) ghAppPanel.appendChild(ghAppStatus);
    ghAppMessage(data.connected && data.account ? "已连接 @" + data.account.login + " · Installation 仓库 " + ghAppRepos.length + " 个" : "尚未连接 GitHub App");
    if (!data.connected) {
      ghAppPanel.appendChild(el("div", "om-meta", "点击“连接 GitHub”，在 GitHub 安装页选择允许此应用访问的仓库。"));
      return;
    }
    var list = el("div", "om-github-repo-list");
    ghAppRepos.forEach(function (repo) {
      var row = el("div", "om-github-repo-row"); row.style.cssText = "display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line,#ddd)";
      var label = el("label", ""); label.style.cssText = "display:flex;align-items:center;gap:8px;min-width:0;flex:1";
      var check = el("input"); check.type = "checkbox"; check.checked = ghAppSelected.indexOf(String(repo.id)) >= 0;
      check.setAttribute("aria-label", "授权仓库 " + repo.full_name);
      check.addEventListener("change", function () {
        var id = String(repo.id);
        ghAppSelected = check.checked ? ghAppSelected.concat([id]) : ghAppSelected.filter(function (x) { return x !== id; });
        run.disabled = !check.checked || !data.selected_repository_ids.map(String).includes(id);
      });
      label.appendChild(check); label.appendChild(el("span", "", repo.full_name)); row.appendChild(label);
      var run = el("button", "om-refresh", "运行验证"); run.type = "button";
      run.disabled = ghAppSelected.indexOf(String(repo.id)) < 0;
      run.addEventListener("click", function () {
        if (run.disabled) return;
        run.disabled = true; ghAppMessage("正在触发 " + repo.full_name + " 的受控 Relay…");
        api("/api/github/app/dispatch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repository_id: String(repo.id), target_ref: repo.default_branch || "main" }) })
          .then(function (r) { return r.json().catch(function () { return { ok: false, msg: "调度响应无法解析（HTTP " + r.status + "）" }; }); })
          .then(function (result) { ghAppMessage(result && result.ok ? result.message : (result && result.msg || "Relay 触发失败"), result && result.relay_run_url); run.disabled = false; })
          .catch(function (error) { ghAppMessage("Relay 触发失败：" + (error && error.message || error)); run.disabled = false; });
      });
      row.appendChild(run); list.appendChild(row);
    });
    ghAppPanel.appendChild(list);
    var save = el("button", "om-refresh", "保存授权仓库"); save.type = "button";
    save.addEventListener("click", function () {
      save.disabled = true; ghAppMessage("正在保存仓库选择…");
      var saveUrl = new URL("/api/github/app/repositories", gw() || window.location.origin).toString();
      api("/api/github/app/repositories", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ selected_repository_ids: ghAppSelected }) })
        .then(function (r) {
          return r.json().catch(function () { return { ok: false, msg: "保存响应不是有效 JSON", http_status: r.status }; })
            .then(function (result) { result.http_status = r.status; return result; });
        })
        .then(function (result) {
          if (!result || !result.ok) {
            var detail = "HTTP " + (result && result.http_status || "未知") + " · " + (result && result.msg || "保存失败");
            if (result && result.request_id) detail += " · 请求 ID " + result.request_id;
            throw new Error(detail);
          }
          ghAppSelected = Array.isArray(result.selected_repository_ids) ? result.selected_repository_ids.map(String) : ghAppSelected.slice();
          if (ghAppConnectButton) {
            ghAppUpdateButtonLabel();
            ghAppConnectButton.setAttribute("aria-expanded", "false");
          }
          closeGitHubSheet();
          ghAppUpdateConnectionStatus();
          ghAppShowSavedNotice(ghAppSelected.length);
        }).catch(function (error) {
          var detail = error && error.message || String(error);
          ghAppMessage("保存失败：PUT " + saveUrl + "；未获得成功响应。若错误为网络层 Load failed，通常表示浏览器拦截了跨域预检或连接失败。详情：" + detail);
        })
        .finally(function () { save.disabled = false; });
    });
    ghAppPanel.appendChild(save);
  }
  function activateGitHubConnect() {
    if (!ghAppConnectButton || ghAppConnectButton.disabled) return;
    if (ghAppConnected) {
      var toolsMenu = document.getElementById("composer-tools-menu");
      var toolsToggle = document.getElementById("composer-tools-toggle");
      if (toolsMenu) toolsMenu.hidden = true;
      if (toolsToggle) toolsToggle.setAttribute("aria-expanded", "false");
      ghAppPanel.hidden = !ghAppPanel.hidden;
      if (ghAppBackdrop) ghAppBackdrop.hidden = ghAppPanel.hidden;
      ghAppConnectButton.setAttribute("aria-expanded", ghAppPanel.hidden ? "false" : "true");
      ghAppUpdateButtonLabel();
      ghAppMessage(ghAppPanel.hidden ? "GitHub 仓库面板已收起" : "正在刷新 GitHub 授权仓库…");
      if (!ghAppPanel.hidden) ghAppRefresh(false);
      return;
    }
    var closedToolsMenu = document.getElementById("composer-tools-menu");
    var closedToolsToggle = document.getElementById("composer-tools-toggle");
    if (closedToolsMenu) closedToolsMenu.hidden = true;
    if (closedToolsToggle) closedToolsToggle.setAttribute("aria-expanded", "false");
    ghAppConnectButton.disabled = true;
    ghAppConnectButton.setAttribute("aria-busy", "true");
    ghAppConnectButton.textContent = "正在连接 GitHub…";
    ghAppMessage("正在请求 GitHub 用户授权并查找现有安装…");
    api("/api/github/app/install", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then(function (r) { return r.json().catch(function () { return { ok: false, msg: "连接响应无法解析" }; }); })
      .then(function (j) {
        if (!j || !j.ok || !String(j.install_url || "").startsWith("https://")) throw new Error(j && j.msg || "GitHub 后端安装入口无效");
        var launch = new URL(j.install_url);
        var gatewayOrigin = new URL(gw() || window.location.origin).origin;
        if (launch.origin !== gatewayOrigin || launch.pathname !== "/api/github/app/install" || !launch.searchParams.get("ticket")) throw new Error("GitHub 后端安装入口校验失败");
        ghAppMessage("正在进入聚合体后端授权入口…");
        window.location.assign(launch.toString());
      }).catch(function (error) {
        ghAppMessage("连接 GitHub 失败：" + (error && error.message || error));
      }).finally(function () {
        ghAppConnectButton.disabled = false;
        ghAppConnectButton.removeAttribute("aria-busy");
        if (!ghAppConnected) ghAppUpdateButtonLabel();
      });
  }

  function mountGitHubApp(toolbarBar) {
    ghAppConnectButton = el("button", "om-refresh om-github-connect-button", "连接 GitHub");
    ghAppConnectButton.id = "om-github-connect";
    ghAppConnectButton.type = "button";
    ghAppConnectButton.setAttribute("aria-label", "连接 GitHub App 并管理授权仓库");
    ghAppConnectButton.setAttribute("aria-expanded", "false");
    ghAppPanel = el("div", "om-github-app-panel"); ghAppPanel.hidden = true;
    ghAppPanel.setAttribute("role", "dialog"); ghAppPanel.setAttribute("aria-modal", "true"); ghAppPanel.setAttribute("aria-label", "GitHub 授权仓库");
    ghAppBackdrop = el("div", "om-github-app-backdrop"); ghAppBackdrop.hidden = true; ghAppBackdrop.setAttribute("aria-hidden", "true");
    ghAppCloseButton = el("button", "om-github-sheet-close", "关闭"); ghAppCloseButton.type = "button";
    ghAppCloseButton.setAttribute("aria-label", "关闭 GitHub 仓库面板"); ghAppCloseButton.addEventListener("click", closeGitHubSheet);
    ghAppBackdrop.addEventListener("click", closeGitHubSheet);
    document.addEventListener("keydown", function (event) { if (event.key === "Escape" && ghAppPanel && !ghAppPanel.hidden) { closeGitHubSheet(); if (ghAppConnectButton) ghAppConnectButton.focus(); } });
    ghAppStatus = el("div", "om-meta"); ghAppStatus.setAttribute("role", "status"); ghAppStatus.setAttribute("aria-live", "polite");
    ghAppPanel.appendChild(ghAppStatus);
    ghAppConnectButton.addEventListener("click", activateGitHubConnect);
    ghAppSavedNotice = el("div", "om-meta");
    ghAppSavedNotice.setAttribute("role", "status");
    ghAppSavedNotice.setAttribute("aria-live", "polite");
    ghAppSavedNotice.hidden = true;
    toolbarBar.appendChild(ghAppConnectButton);
    toolbarBar.appendChild(ghAppSavedNotice);
    document.body.appendChild(ghAppBackdrop);
    document.body.appendChild(ghAppPanel);
    ghAppResumeAfterInstall();
  }

  function mountToggle() {
    if (document.getElementById("om-code-bar")) return;
    box = null;
    sel = el("select"); sel.id = "om-code-project"; sel.setAttribute("aria-label", "工作台默认项目仓库"); sel.disabled = true;
    sel.value = state.project;
    hintEl = el("span", "om-hint", "执行类型由服务端自动识别");
    var bothBtn = el("button", "", "同时启动"); bothBtn.id = "om-both-start"; bothBtn.type = "button";
    var bothStatus = el("span", ""); bothStatus.id = "om-both-status"; bothStatus.setAttribute("role", "status"); bothStatus.setAttribute("aria-live", "polite");
    var historyBtn = el("button", "om-refresh", "历史版本"); historyBtn.type = "button"; historyBtn.addEventListener("click", showHistory);
    bothBtn.addEventListener("click", startBoth);
    sel.addEventListener("change", function () { state.project = sel.value; ls(KEY_PROJ, state.project); currentPending = null; hide(); toast("当前工作台仓库：「" + state.project + "」"); refreshPending(true); });
    var toolbar = document.getElementById("composer-toolbar");
    var inner = document.getElementById("composer-inner");
    if (toolbar || inner) {
      var bar = el("div"); bar.id = "om-code-bar"; bar.appendChild(sel); bar.appendChild(hintEl); bar.appendChild(bothBtn); bar.appendChild(historyBtn); bar.appendChild(bothStatus);
      mountGitHubApp(bar);
      if (toolbar) toolbar.insertBefore(bar, toolbar.firstChild);
      else inner.insertBefore(bar, inner.firstChild);
    } else { document.body.appendChild(sel); sel.style.cssText = "position:fixed;left:130px;bottom:94px;z-index:999"; }
    syncToggle();
  }

  function initComposerToolsMenu() {
    var toggle = document.getElementById("composer-tools-toggle");
    var menu = document.getElementById("composer-tools-menu");
    if (!toggle || !menu || toggle.dataset.bound === "true") return;
    toggle.dataset.bound = "true";
    function closeMenu() { menu.hidden = true; toggle.setAttribute("aria-expanded", "false"); }
    toggle.addEventListener("click", function () { var open = menu.hidden; menu.hidden = !open; toggle.setAttribute("aria-expanded", open ? "true" : "false"); });
    document.addEventListener("click", function (event) { if (menu.hidden || menu.contains(event.target) || toggle.contains(event.target)) return; closeMenu(); });
    document.addEventListener("keydown", function (event) { if (event.key === "Escape" && !menu.hidden) { closeMenu(); toggle.focus(); } });
  }

  /* ---------- 主页「同时启动」事件按钮：直接触发 Pages + Worker 后端任务 ---------- */
  var bothPollTimer = 0, bothBusy = false, bothButton = null, bothStatusNode = null;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initComposerToolsMenu, { once: true });
  else initComposerToolsMenu();
  function setBothStatus(message, href) {
    if (!bothStatusNode) return;
    while (bothStatusNode.firstChild) bothStatusNode.removeChild(bothStatusNode.firstChild);
    bothStatusNode.appendChild(document.createTextNode(String(message || "")));
    if (href && /^https:\/\//.test(href)) {
      bothStatusNode.appendChild(document.createTextNode(" · "));
      var a = el("a", "", "查看 Actions"); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer";
      bothStatusNode.appendChild(a);
    }
  }
  function bothStateLabel(j) {
    var runs = Array.isArray(j && j.runs) ? j.runs : [];
    var parts = runs.map(function (r) {
      var name = r.kind === "worker" ? "Worker" : "Pages";
      var status = r.conclusion || r.status || "queued";
      return name + "：" + status;
    });
    return (j.state || j.status || "queued") + (parts.length ? "（" + parts.join("；") + "）" : "");
  }
  function refreshBothStatus(quiet) {
    return api("/api/code/both", { method: "GET", cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return { ok: false, msg: "状态响应无法解析（HTTP " + r.status + "）" }; }); })
      .then(function (j) {
        if (!j || !j.ok) { if (!quiet) setBothStatus(j && j.msg || "读取部署状态失败"); return null; }
        var id = j.request_id || j.run_id || "任务编号暂不可用";
        setBothStatus("任务 " + id + " · " + bothStateLabel(j), j.actions_url || j.run_url);
        if (j.state === "success" || j.state === "failure") {
          if (bothPollTimer) clearInterval(bothPollTimer);
          bothPollTimer = 0;
          if (bothButton) { bothButton.disabled = false; bothButton.textContent = "同时启动"; }
        } else if (!bothPollTimer) {
          bothPollTimer = setInterval(function () { refreshBothStatus(true); }, 5000);
        }
        return j;
      })
      .catch(function (e) { if (!quiet) setBothStatus("状态读取失败：" + (e && e.message || e)); return null; });
  }
  function startBoth() {
    if (bothBusy) return;
    if (!window.confirm("同时启动会触发 Pages + Worker 生产部署到 main，可能更新线上网站和 Worker。临时分支请使用独立 Preview。确认继续？")) return;
    if (bothButton) { bothButton.disabled = true; bothButton.textContent = "启动中…"; }
    bothBusy = true; setBothStatus("正在请求后端启动 Pages + Worker…");
    api("/api/code/both", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: "main", confirm_production: true }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, msg: "服务器返回非 JSON 响应（HTTP " + r.status + "）" }; }); })
      .then(function (j) {
        if (!j || !j.ok) {
          setBothStatus((j && j.msg) || "同时启动失败" + (j && j.active_request_id ? " · 现有任务 " + j.active_request_id : ""));
          if (bothButton) { bothButton.disabled = false; bothButton.textContent = "同时启动"; }
          return;
        }
        var id = j.request_id || j.run_id || "任务编号暂不可用";
        setBothStatus("已提交任务 " + id + " · " + bothStateLabel(j), j.actions_url || j.run_url);
        if (!bothPollTimer && j.state !== "success" && j.state !== "failure") {
          bothPollTimer = setInterval(function () { refreshBothStatus(true); }, 5000);
        }
        refreshBothStatus(true);
      })
      .catch(function (e) {
        setBothStatus("启动请求失败：" + (e && e.message || e));
        if (bothButton) { bothButton.disabled = false; bothButton.textContent = "同时启动"; }
      })
      .finally(function () { bothBusy = false; if (bothButton && bothButton.textContent === "启动中…") { bothButton.disabled = false; bothButton.textContent = "同时启动"; } });
  }

  /* ---------- 不再由前端强行注入 code_mode；意图路由统一由服务端分类器决定 ---------- */

  /* ---------- 改动预览面板 ---------- */
  var panel = null, stEl = null, yesBtn = null, noBtn = null, fcBtn = null, footer = null, closeTimer = 0, expTimer = 0, reopenBtn = null, currentPending = null, panelCollapsed = false, refreshBusy = false;
  function ensurePanel() {
    if (panel) return panel;
    panel = el("div"); panel.id = "om-code-panel"; panel.hidden = true;
    panel.setAttribute("role", "region"); panel.setAttribute("aria-label", "代码改动预览");
    document.body.appendChild(panel);
    reopenBtn = el("button", ""); reopenBtn.id = "om-code-reopen"; reopenBtn.type = "button"; reopenBtn.textContent = "▤ 查看待处理改动"; reopenBtn.setAttribute("aria-label", "重新打开代码改动预览");
    reopenBtn.addEventListener("click", function () { panelCollapsed = false; if (currentPending) render(currentPending); else refreshPending(true); });
    document.body.appendChild(reopenBtn);
    return panel;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function hide() { clearTimeout(closeTimer); clearTimeout(expTimer); clearTimeout(autoDebugTimer); if (panel) panel.hidden = true; if (reopenBtn) reopenBtn.classList.remove("on"); panelState = ""; panelCollapsed = false; currentPending = null; }
  function collapse() { clearTimeout(closeTimer); if (panel) panel.hidden = true; if (reopenBtn) reopenBtn.classList.add("on"); panelCollapsed = true; }
  function refreshPending(quiet) {
    if (refreshBusy) return Promise.resolve(); refreshBusy = true;
    if (stEl && !quiet) say("正在刷新待处理改动…");
    return api("/api/code/pending?repo=" + encodeURIComponent(state.project), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && j.pending && j.pending.edits && j.pending.edits.length) {
        currentPending = j.pending; render(j.pending);
        if (panelCollapsed) { panel.hidden = true; if (reopenBtn) reopenBtn.classList.add("on"); }
        if (["verifying", "repairing", "rolling_back"].includes(j.pending.status)) {
          clearTimeout(autoDebugTimer); autoDebugTimer = setTimeout(check, 2500);
        } else clearTimeout(autoDebugTimer);
      } else {
        currentPending = null; hide();
        if (j && j.auto_debug_result) toast(j.auto_debug_result.message || "自动修复失败，本次临时分支已回滚。");
        else if (!quiet) toast("当前没有待处理的改动");
      }
    }).catch(function (e) { if (!quiet) toast("刷新失败：" + (e && e.message || e)); })
      .finally(function () { refreshBusy = false; });
  }
  function linkify(node, text) {   // 文字里的网址变成可点的链接（只处理 http / https）
    clear(node);
    String(text).split(/(https?:\/\/[^\s]+)/).forEach(function (part) {
      if (/^https?:\/\//.test(part)) { var a = el("a", "", part); a.href = part; a.target = "_blank"; a.rel = "noopener noreferrer"; node.appendChild(a); }
      else if (part) node.appendChild(document.createTextNode(part));
    });
  }
  function diffBox(old, nw) {
    var pre = el("div", "om-diff");
    String(old).split("\n").forEach(function (l) { pre.appendChild(el("div", "om-del", "- " + l)); });
    String(nw).split("\n").forEach(function (l) { pre.appendChild(el("div", "om-add", "+ " + l)); });
    return pre;
  }
  var fileDecision = {}, conflictChoices = {};
  function selectedPaths() { return Object.keys(fileDecision).filter(function (p) { return fileDecision[p] !== false; }); }
  function loadHistory(host) {
    api("/api/code/history?repo=" + encodeURIComponent(state.project), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      clear(host);
      (j.history || []).filter(function (h) { return h && h.commit_sha; }).slice(0, 30).forEach(function (h) {
        var row = el("div", "om-history-row");
        row.appendChild(el("span", "", (h.commit_sha || "").slice(0, 12) + " · " + (h.at || "时间未知") + " · " + (h.summary || "代码修改") + " · " + (h.files || []).join(", ")));
        var b = el("button", "", "回滚"); b.type = "button";
        b.addEventListener("click", function () {
          if (!window.confirm("确定创建新回滚提交，恢复到这个版本之前的文件内容？不会重写或删除 main 历史。")) return;
          b.disabled = true;
          api("/api/code/rollback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: h.id, repo: String(h.repo || state.project) }) })
            .then(function (x) { return x.json(); }).then(function (d) { toast(d.reply || d.msg || (d.ok ? "回滚提交已创建" : "回滚失败")); if (d.ok) loadHistory(host); else b.disabled = false; })
            .catch(function () { b.disabled = false; toast("回滚请求失败，结果未确认"); });
        });
        row.appendChild(b); host.appendChild(row);
      });
      if (!(j.history || []).some(function (h) { return h && h.commit_sha; })) host.appendChild(el("div", "om-meta", "暂无已推送版本"));
    }).catch(function () { clear(host); host.appendChild(el("div", "om-meta", "历史版本读取失败")); });
  }
  function showHistory() {
    var root = ensurePanel(); clear(root); panelState = "history";
    var head = el("div", "om-ph"); head.appendChild(el("strong", "", "历史版本"));
    var close = el("button", "om-x", "×"); close.type = "button"; close.addEventListener("click", hide); head.appendChild(close); root.appendChild(head);
    var list = el("div", "om-history"); list.style.maxHeight = "60vh"; root.appendChild(list); loadHistory(list); root.hidden = false;
  }
  function loadTree(host, p, body) {
    var search = el("input"); search.placeholder = "搜索文件…"; search.setAttribute("aria-label", "搜索文件"); host.appendChild(search);
    var list = el("div"); host.appendChild(list); var files = [];
    api("/api/code/tree?repo=" + encodeURIComponent(p.repo || "") + "&ref=" + encodeURIComponent(p.branch || p.baseBranch || "main"), { cache: "no-store" })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok) throw new Error(j && j.msg || "读取失败"); files = j.files || []; paint(); })
      .catch(function () { list.appendChild(el("div", "om-meta", "文件树读取失败")); });
    function paint() {
      clear(list); var q = search.value.trim().toLowerCase();
      files.filter(function (x) { return !q || x.toLowerCase().indexOf(q) >= 0; }).slice(0, 500).forEach(function (f) {
        var b = el("button", "", "▸ " + f); b.type = "button";
        b.addEventListener("click", function () {
          var cards = body.querySelectorAll(".om-edit"), target = null;
          Array.prototype.forEach.call(cards, function (card) { if (card.dataset.file === f) target = card; });
          if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
        });
        list.appendChild(b);
      });
    }
    search.addEventListener("input", paint);
  }
  function renderConflicts(items) {
    var root = ensurePanel(), old = root.querySelector(".om-conflicts"); if (old) old.remove();
    var box = el("div", "om-history om-conflicts"); box.appendChild(el("strong", "", "冲突合并"));
    (items || []).forEach(function (c) {
      var row = el("div", "om-history-row"); row.appendChild(el("span", "", c.path));
      ["mine", "theirs", "merge"].forEach(function (choice) {
        var b = el("button", conflictChoices[c.path] && conflictChoices[c.path].choice === choice ? "om-picked" : "", choice === "mine" ? "我的" : choice === "theirs" ? "对方版本" : "手动合并");
        b.type = "button";
        b.addEventListener("click", function () {
          var content = choice === "merge" ? window.prompt("请输入该文件完整的合并内容", c.merge || c.mine || c.theirs || "") : "";
          if (choice === "merge" && content === null) return;
          conflictChoices[c.path] = { choice: choice, content: content || "" }; renderConflicts(items);
        });
        row.appendChild(b);
      });
      box.appendChild(row);
    });
    root.appendChild(box);
  }
  function render(p) {
    clearTimeout(closeTimer); clearTimeout(expTimer);
    currentPending = p; fileDecision = {}; (p.edits || []).forEach(function (e) { fileDecision[e.path] = true; });
    var root = ensurePanel(); clear(root); panelState = "pending";
    var head = el("div", "om-ph");
    head.appendChild(el("strong", "", "改动预览"));
    head.appendChild(el("span", "om-meta", (p.project || state.project) + " · " + p.branch + " · " + p.edits.length + " 处"));
    if (p.preview_url) { var pl = el("a", "om-preview-link", "当前线上预览 · 共用登录"); pl.href = p.preview_url; pl.target = "_blank"; pl.rel = "noopener noreferrer"; pl.title = "打开当前生产站点；不会加载过期的临时 Pages 预览"; head.appendChild(pl); }
    var refreshBtn = el("button", "om-refresh", "刷新 ↻"); refreshBtn.type = "button"; refreshBtn.addEventListener("click", function () { refreshPending(false); }); head.appendChild(refreshBtn);
    var touchY = null; head.addEventListener("touchstart", function (ev) { if (ev.touches && ev.touches.length === 1) touchY = ev.touches[0].clientY; }, {passive:true});
    head.addEventListener("touchend", function (ev) { if (touchY == null || !ev.changedTouches || !ev.changedTouches.length) return; var dy = ev.changedTouches[0].clientY - touchY; touchY = null; if (Math.abs(dy) > 42) refreshPending(false); }, {passive:true});
    fcBtn = el("button", "om-fc", "强制清空"); fcBtn.type = "button"; fcBtn.title = "删除本次临时分支并清除待处理记录"; fcBtn.addEventListener("click", forceClear); head.appendChild(fcBtn);
    var x = el("button", "om-x", "×"); x.type = "button"; x.setAttribute("aria-label", "收起改动预览"); x.addEventListener("click", collapse); head.appendChild(x); root.appendChild(head);
    var layout = el("div", "om-layout"), tree = el("aside", "om-tree"), body = el("div", "om-pb");
    loadTree(tree, p, body); layout.appendChild(tree);
    if (p.summary) { var s = el("div", "om-meta", "需求：" + p.summary); s.style.marginBottom = "8px"; s.style.whiteSpace = "normal"; body.appendChild(s); }
    (p.warn || []).forEach(function (w) { body.appendChild(el("div", "om-warn", "⚠️ " + w)); });
    (p.edits || []).forEach(function (e) {
      var card = el("div", "om-edit"); card.dataset.file = e.path;
      card.appendChild(el("div", "om-file", e.path + (e.line ? " · 第 " + e.line + " 行" : "")));
      card.appendChild(diffBox(e.old, e.new));
      var actions = el("div", "om-file-actions");
      var accept = el("button", "om-picked", "接受"), reject = el("button", "", "拒绝"); accept.type = reject.type = "button";
      accept.addEventListener("click", function () { fileDecision[e.path] = true; accept.className = "om-picked"; reject.className = ""; });
      reject.addEventListener("click", function () { fileDecision[e.path] = false; reject.className = "om-rejected"; accept.className = ""; });
      actions.appendChild(accept); actions.appendChild(reject); card.appendChild(actions); body.appendChild(card);
    });
    layout.appendChild(body); root.appendChild(layout);
    var hist = el("div", "om-history"); hist.appendChild(el("strong", "", "历史版本")); var histRows = el("div"); hist.appendChild(histRows); root.appendChild(hist); loadHistory(histRows);
    footer = el("div", "om-pf"); stEl = el("div", "om-st", "修改只写入临时分支；点推送后才合并到 main。");
    noBtn = el("button", "om-btn om-no", "丢弃"); noBtn.type = "button";
    yesBtn = el("button", "om-btn om-yes", "推送已接受文件"); yesBtn.type = "button";
    noBtn.addEventListener("click", function () { decide(false); }); yesBtn.addEventListener("click", function () { decide(true); });
    footer.appendChild(stEl); footer.appendChild(noBtn); footer.appendChild(yesBtn); root.appendChild(footer);
    root.hidden = !!panelCollapsed; if (reopenBtn) reopenBtn.classList.toggle("on", !!panelCollapsed); body.scrollTop = 0;
    if (["verifying", "repairing", "rolling_back"].includes(p.status)) {
      yesBtn.disabled = true; noBtn.disabled = true;
      if (p.status === "verifying") say("正在运行测试与构建；通过后才开放推送审核…");
      else if (p.status === "repairing") say("测试失败，Agent 正在读取错误日志并自动修复（第 " + Number(p.auto_debug && p.auto_debug.attempts || 0) + " / " + Number(p.auto_debug && p.auto_debug.max_attempts || 2) + " 次）…");
      else say("自动修复已达到上限，正在回滚本次临时分支…");
    } else if (p.auto_debug && p.auto_debug.status === "passed") {
      say("测试与构建已通过。请检查下面的 diff，再决定接受哪些文件。", "om-okc");
    }
    if (!["verifying", "repairing", "rolling_back"].includes(p.status)) {
      var left = typeof p.left === "number" ? p.left : 10 * 60 * 1000;
      expTimer = setTimeout(function () { if (panelState !== "pending") return; hide(); toast("预览超过 10 分钟未处理，已自动丢弃"); clearOnServer().catch(function () {}); }, Math.max(1000, left));
    }
  }
  function busy(b) { if (yesBtn) yesBtn.disabled = b; if (noBtn) noBtn.disabled = b; if (fcBtn) fcBtn.disabled = b; }
  function say(text, cls) { if (!stEl) return; stEl.className = "om-st" + (cls ? " " + cls : ""); linkify(stEl, text); }
  function showResult(text, ok, still, wasNo) {
    say(text, ok ? "om-okc" : "om-errc");
    if (still) { busy(false); if (yesBtn) yesBtn.textContent = "重试"; if (noBtn) noBtn.textContent = "丢弃临时分支"; panelState = "pending"; return; }   // 失败后保留分支和剩余修改，可直接重试
    clearTimeout(expTimer); panelState = "result";
    if (yesBtn) yesBtn.remove(); if (noBtn) noBtn.remove(); if (fcBtn) fcBtn.remove();
    var c = el("button", "om-btn", "关闭"); c.type = "button"; c.addEventListener("click", hide); footer.appendChild(c);
    if (wasNo && ok) closeTimer = setTimeout(hide, 1500);
  }
  function decide(yes) {
    var p = currentPending;
    if (!p || !(p.pending_id || p.id) || !Number.isInteger(Number(p.version)) || !p.project) {
      busy(false); say("预览信息不完整，请先刷新改动预览再操作。", "om-errc"); return;
    }
    var selected = yes ? selectedPaths() : [];
    if (!yes && !window.confirm("不推会删除本次临时分支及其中的未接受改动，main 不会改变。确定拒绝？")) return;
    if (yes && !selected.length && !window.confirm("没有选择接受任何文件；继续将删除本次临时分支及全部未接受改动。确定继续？")) return;
    var operationId = "studio-" + (window.crypto && typeof window.crypto.randomUUID === "function" ? window.crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
    var payload = {
      yes: !!yes,
      repo: String(p.repo || state.project),
      pending_id: String(p.pending_id || p.id),
      version: Number(p.version),
      project: String(p.project),
      task_id: String(p.task_id || ""),
      operation_id: operationId,
      accepted_paths: yes ? selected : null,
      confirm_delete: !yes || (yes && !selected.length),
      conflict_resolutions: conflictChoices
    };
    busy(true); say(yes ? "正在接受并合并到 " + (p.baseBranch || "main") + "…" : "正在拒绝并删除临时修改…");
    api("/api/code/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, reply: "服务器返回的不是 JSON（HTTP " + r.status + "）" }; }); })
      .then(function (j) {
        var message = j.reply || j.msg || (j.ok ? "操作完成" : "操作失败");
        if (j.conflicts && j.conflicts.length) renderConflicts(j.conflicts);
        return api("/api/code/pending?repo=" + encodeURIComponent(state.project), { cache: "no-store" }).then(function (r) { return r.json(); }).catch(function () { return null; }).then(function (pj) {
          var still = !!(pj && pj.ok && pj.pending && pj.pending.edits && pj.pending.edits.length);
          if (still) currentPending = pj.pending;
          else if (j.ok) currentPending = null;
          showResult(message, !!j.ok, still, !yes);
        });
      })
      .catch(function (e) { showResult("请求失败：" + (e && e.message || e), false, true, !yes); });
  }

  /* ---------- v108：强制清空 / 自动过期时清服务器里的暂存 ---------- */
  function clearOnServer() {
    return api("/api/code/force-clear", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repo: String((currentPending && currentPending.repo) || state.project || "") }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, msg: "服务器返回的不是 JSON（HTTP " + r.status + "）" }; }); });
  }
  function forceClear() {
    busy(true); say("正在清空…");
    clearOnServer().then(function (j) {
      if (j && j.ok === true) { hide(); toast("已强制清空，面板已关闭"); }
      else { busy(false); say((j && (j.reply || j.msg)) || "清空失败", "om-errc"); }
    }).catch(function (e) { busy(false); say("清空失败：" + (e && e.message || e), "om-errc"); });
  }

  /* ---------- 读取待推送的修改 ---------- */

  function closeRunnerTerminal() {
    if (runnerEventController) {
      try { runnerEventController.abort(); } catch (e) {}
    }
    runnerEventController = null;
    runnerEventKey = "";
  }
  function runnerTerminalStatus(value) {
    var node = document.getElementById("wb-terminal-status");
    if (node) node.textContent = String(value || "");
    if (typeof syncRunnerTerminalDots === "function") syncRunnerTerminalDots(window.__omActiveTaskStatus || "running");
  }
  function runnerSourceTag(source) {
    var s = String(source || "");
    if (s === "actions_runner") return { key: "actions_runner", label: "[Actions]" };
    if (s === "github_reconcile") return { key: "github_reconcile", label: "[GitHub 回读]" };
    return { key: "ai_mcp", label: "[AI/MCP]" };
  }
  function runnerSafeGithubUrl(raw) {
    var u = String(raw || "");
    return /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:actions\/runs\/\d+|commit\/[0-9a-f]{7,40}|pull\/[1-9]\d*)(?:[/?#].*)?$/i.test(u) ? u : "";
  }
  function renderRunnerStructuredBlock(entry) {
    var entryType = String(entry && entry.type || "");
    var blockType = entryType === "test_result" ? "test" : entryType;
    var block = document.createElement("div");
    block.className = "wb-terminal-block wb-terminal-" + blockType + "-block";
    if (entry && entry.conclusion) block.dataset.conclusion = String(entry.conclusion).toLowerCase();
    if (entry && entry.source) block.dataset.source = String(entry.source);
    var head = document.createElement("div");
    head.className = "wb-block-head";
    var src = runnerSourceTag(entry && entry.source);
    var badge = document.createElement("span");
    badge.className = "wb-source-badge";
    badge.dataset.source = src.key;
    badge.textContent = src.label;
    head.appendChild(badge);
    var title = document.createElement("strong");
    title.textContent = entryType === "diff"
      ? String(entry.text || ("Diff · " + (entry.branch || entry.operation || "")))
      : entryType === "test_result"
        ? String(entry.text || ("测试结果 · " + (entry.conclusion || "")))
        : entryType === "commit"
          ? String(entry.text || ("Commit " + String(entry.commit_sha || "").slice(0, 12)))
          : String(entry.text || "GitHub 日志回读校验");
    head.appendChild(title);
    var linkUrl = runnerSafeGithubUrl(entry && (entry.pr_url || entry.commit_url || entry.run_url));
    if (linkUrl) {
      var link = document.createElement("a");
      link.className = "wb-block-link";
      link.href = linkUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = entry.pr_number ? ("PR #" + entry.pr_number) : entry.commit_url ? String(entry.commit_sha || "").slice(0, 8) : ("Run #" + String(entry.run_id || ""));
      head.appendChild(link);
    }
    block.appendChild(head);
    var body = document.createElement("div");
    body.className = "wb-block-body";
    if (entryType === "diff") {
      String(entry.diff || "").split(/\r?\n/).forEach(function (dLine) {
        var row = document.createElement("div");
        if (dLine.indexOf("diff --git ") === 0 || dLine.indexOf("--- ") === 0 || dLine.indexOf("+++ ") === 0) {
          row.className = "wb-diff-file-head";
        } else if (dLine.indexOf("@@") === 0) {
          row.className = "wb-diff-line wb-diff-hunk";
        } else if (dLine.indexOf("+") === 0) {
          row.className = "wb-diff-line wb-diff-add";
        } else if (dLine.indexOf("-") === 0) {
          row.className = "wb-diff-line wb-diff-del";
        } else {
          row.className = "wb-diff-line wb-diff-ctx";
        }
        row.textContent = dLine || " ";
        body.appendChild(row);
      });
    } else if (entryType === "test_result") {
      var parts = [];
      if (entry.workflow) parts.push("workflow=" + entry.workflow);
      if (entry.tests != null) parts.push("tests=" + entry.tests);
      if (entry.pass != null) parts.push("pass=" + entry.pass);
      if (entry.fail != null) parts.push("fail=" + entry.fail);
      if (entry.skipped != null && entry.skipped > 0) parts.push("skipped=" + entry.skipped);
      if (entry.duration_ms != null) parts.push("duration=" + Math.round(Number(entry.duration_ms)) + "ms");
      body.textContent = parts.join(" · ") || String(entry.text || "");
    } else if (entryType === "commit") {
      var commitParts = [];
      if (entry.commit_sha) commitParts.push("SHA " + entry.commit_sha);
      if (entry.branch) commitParts.push("分支 " + entry.branch);
      if (entry.pr_number) commitParts.push("PR #" + entry.pr_number);
      body.textContent = commitParts.join(" · ") || String(entry.text || "");
    } else if (entryType === "reconcile") {
      body.textContent = "Runner " + String(entry.runner_lines || 0) + " 行 · GitHub " + String(entry.github_lines || 0) + " 行" +
        (entry.backfilled_lines ? (" · 补齐 " + String(entry.backfilled_lines) + " 行") : "") +
        (entry.aligned ? " · 序号对齐" : " · 存在差异");
    }
    block.appendChild(body);
    return block;
  }
  function syncRunnerApproveButton(task) {
    var btn = document.getElementById("runner-terminal-approve");
    if (!btn) return;
    var statusVal = String(task && (task.approval_status || task.status) || "").toLowerCase();
    var prUrl = String(task && task.pr_url || "");
    var prNum = String(task && task.pr_number || "");
    var isCancelledOrFailed = task && (task.cancel_requested === true || ["cancelled", "canceled", "cancelling", "failed"].includes(String(task.status || "").toLowerCase()));
    var validPr = /^[1-9]\d*$/.test(prNum) && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[1-9]\d*$/.test(prUrl);
    var show = !isCancelledOrFailed && statusVal === "awaiting_approval" && validPr;
    btn.hidden = !show;
    btn.disabled = !show;
    if (show && btn.dataset) {
      btn.dataset.taskId = String(task.task_id || requestedTaskId || "");
      btn.dataset.repo = String(task.repo || requestedTaskRepo || state.project || "");
      btn.dataset.prNumber = prNum;
      btn.dataset.headSha = String(task.pr_head_sha || task.head_sha || "");
    }
  }
  function appendRunnerTerminalEntry(entry, eventId) {
    var output = document.getElementById("wb-terminal-output");
    if (!output || !entry) return;
    var sequence = Number(entry.seq || entry.sequence || eventId || 0);
    if (!Number.isSafeInteger(sequence) || sequence <= runnerLastSeq) return;
    var notice = document.getElementById("runner-terminal-stream-notice");
    if (notice) notice.remove();
    runnerLastSeq = sequence;
    var entryType = String(entry.type || "log");
    var scrollToLatest = function () { output.scrollTop = output.scrollHeight; };
    if (entryType === "diff" || entryType === "test_result" || entryType === "commit" || entryType === "reconcile") {
      output.appendChild(renderRunnerStructuredBlock(entry));
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(scrollToLatest);
      else scrollToLatest();
      return;
    }
    var src = runnerSourceTag(entry.source || (entryType === "ai_tool" || entryType === "mcp_dispatch" || entryType === "task_event" ? "ai_mcp" : "actions_runner"));
    var prefix = src.label + " " + ([entry.job_id, entry.step].filter(Boolean).join(" / ") || (src.key === "ai_mcp" ? "Agent" : "Runner"));
    var line = String(entry.line != null ? entry.line : (entry.text || ""));
    var level = /\b(error|failed|failure|fatal|exception)\b|❌|错误|失败/i.test(line) ? "error" :
      /\b(warn|warning)\b|⚠|警告/i.test(line) ? "warn" :
      /\b(success|passed|pass|completed)\b|✓|✔|成功|通过/i.test(line) ? "success" : "info";
    var group = output.lastElementChild;
    if (!group || group.tagName !== "DETAILS" || group.dataset.groupKey !== prefix) {
      group = document.createElement("details");
      group.className = "runner-log-group";
      group.dataset.groupKey = prefix;
      group.dataset.source = src.key;
      group.open = true;
      var summary = document.createElement("summary");
      summary.className = "runner-log-prefix";
      var badge = document.createElement("span");
      badge.className = "wb-source-badge";
      badge.dataset.source = src.key;
      badge.textContent = src.label;
      var sumLabel = document.createElement("span");
      sumLabel.textContent = [entry.job_id, entry.step].filter(Boolean).join(" / ") || (src.key === "ai_mcp" ? "Agent / MCP" : "Runner");
      summary.append(badge, sumLabel);
      var lines = document.createElement("div");
      lines.className = "runner-log-lines";
      group.append(summary, lines);
      output.appendChild(group);
    }
    var lineHost = group.querySelector(".runner-log-lines");
    var lineNode = document.createElement("div");
    lineNode.className = "runner-log-line";
    lineNode.dataset.level = level;
    lineNode.dataset.seq = String(sequence);
    lineNode.textContent = line;
    lineHost.appendChild(lineNode);
    while (output.textContent.length > 60000 && output.firstElementChild && output.firstElementChild !== group) {
      output.firstElementChild.remove();
    }
    while (output.textContent.length > 60000 && lineHost.firstElementChild && lineHost.firstElementChild !== lineNode) {
      lineHost.firstElementChild.remove();
    }
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(scrollToLatest);
    else scrollToLatest();
  }
  function runnerTerminalNotice(message) {
    var output = document.getElementById("wb-terminal-output");
    if (!output) return;
    var notice = document.getElementById("runner-terminal-stream-notice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "runner-terminal-stream-notice";
      notice.className = "runner-terminal-stream-notice";
      notice.setAttribute("role", "status");
      output.prepend(notice);
    }
    notice.textContent = String(message || "");
    output.scrollTop = output.scrollHeight;
  }
  function applyRunnerTerminalEvent(type, data, eventId) {
    if (type === "log" || type === "ai_tool" || type === "mcp_dispatch" || type === "task_event" ||
        type === "runner_stream_complete" || type === "diff" || type === "test_result" ||
        type === "commit" || type === "reconcile") {
      appendRunnerTerminalEntry(Object.assign({}, data || {}, { type: (data && data.type) || type }), eventId);
    } else if (type === "status") {
      var relay = data.relay_run_id ? "Relay #" + data.relay_run_id : "Relay 等待关联";
      var target = data.target_run_id ? "Target #" + data.target_run_id : "Target 等待关联";
      runnerTerminalStatus(relay + " · " + target + " · " + String(data.status || "queued") + (data.conclusion ? " / " + data.conclusion : ""));
      if (data.status === "awaiting_approval" && typeof syncRunnerApproveButton === "function") syncRunnerApproveButton(data);
    } else if (type === "gap") {
      runnerTerminalStatus("日志回放窗口存在序号缺口：从 " + String(data.oldest_sequence || 0) + " 起补齐可用记录；当前序号 " + String(data.current_sequence || 0));
    } else if (type === "done") {
      runnerTerminalStatus("终态：" + String(data.conclusion || data.status || "completed"));
      // Keep the aborted controller as a same-task terminal sentinel so polling
      // cannot reconnect to an already completed Runner stream.
      if (runnerEventController) runnerEventController.abort();
    } else if (type === "error") {
      var statusCode = Number(data.http_status || 0);
      var category = String(data.category || data.message || "stream_error").replace(/[^a-zA-Z0-9_.:-]/g, "").slice(0, 96);
      var message = "日志读取异常" + (statusCode ? " · HTTP " + statusCode : "") + " · " + (category || "stream_error");
      runnerTerminalStatus(message);
      runnerTerminalNotice(message);
    } else if (type === "stream_complete") {
      var finalSeq = Number(data && (data.final_seq != null ? data.final_seq : data.seq) || runnerLastSeq || 0);
      if (finalSeq > runnerLastSeq) runnerLastSeq = finalSeq;
      var termState = String(data && (data.conclusion || data.status) || "completed");
      runnerTerminalStatus("终态：" + termState + " · 最终序号 #" + String(finalSeq));
      var termOutput = document.getElementById("wb-terminal-output");
      if (termOutput && !termOutput.querySelector(".wb-terminal-status-line")) {
        var endLine = document.createElement("div");
        endLine.className = "wb-terminal-status-line";
        endLine.dataset.status = String(data && data.status || "completed").toLowerCase();
        endLine.textContent = "■ 日志流已完成 · " + termState + " · seq=" + String(finalSeq);
        termOutput.appendChild(endLine);
      }
      if (typeof syncRunnerApproveButton === "function") syncRunnerApproveButton(data);
      if (runnerEventController) runnerEventController.abort();
    }
  }
  function parseRunnerSseBlock(block) {
    var event = "message", id = "", data = [];
    String(block || "").split(/\r?\n/).forEach(function (line) {
      if (line.indexOf("event:") === 0) event = line.slice(6).trim();
      else if (line.indexOf("id:") === 0) id = line.slice(3).trim();
      else if (line.indexOf("data:") === 0) data.push(line.slice(5).replace(/^ /, ""));
    });
    if (!data.length) return;
    try { applyRunnerTerminalEvent(event, JSON.parse(data.join("\n")), id); } catch (e) {}
  }
  function connectRunnerTerminal(requestId, taskId, repo) {
    var terminalPage = document.getElementById("runner-terminal-page");
    if (terminalPage && terminalPage.hidden) return;
    if (!taskId || !repo || !loggedIn()) return;
    var panel = document.getElementById("wb-terminal");
    var output = document.getElementById("wb-terminal-output");
    if (!panel || !output || typeof AbortController !== "function" || typeof ReadableStream === "undefined") return;
    var key = String(repo) + "|" + String(taskId);
    if (runnerEventKey === key && runnerEventController) return;
    closeRunnerTerminal();
    runnerEventKey = key;
    runnerLastSeq = 0;
    output.replaceChildren();
    runnerTerminalNotice("正在连接 Gateway 统一任务终端流，等待首条真实事件…");
    runnerTerminalStatus("等待 AI/MCP 与 GitHub Actions 事件");
    var controller = new AbortController();
    runnerEventController = controller;
    var query = "?mode=task&repo=" + encodeURIComponent(repo) + "&task_id=" + encodeURIComponent(taskId) + (requestId ? "&request_id=" + encodeURIComponent(requestId) : "");
    (async function () {
      var sseErrorAttempts = 0;
      while (!controller.signal.aborted) {
        var nextDelayMs = 800;
        try {
          var cursorStr = String(runnerLastSeq);
          var response = await api("/api/code/runner/events" + query + "&after=" + encodeURIComponent(cursorStr) + "&last_seq=" + encodeURIComponent(cursorStr), {
            cache: "no-store",
            signal: controller.signal,
            headers: { "Accept": "text/event-stream", "Last-Event-ID": cursorStr }
          });
          if (!response.ok) {
            var errStatus = Number(response.status || 0);
            if (errStatus === 401 || errStatus === 403 || errStatus === 404) {
              runnerTerminalStatus("日志连接已停止 · HTTP " + errStatus);
              runnerTerminalNotice("日志连接已停止（HTTP " + errStatus + "），不再自动重连");
              break;
            }
            sseErrorAttempts += 1;
            var errRetryAfter = parseRetryAfterMs(response);
            var httpErr = new Error("Runner SSE HTTP " + errStatus);
            httpErr.httpStatus = errStatus;
            httpErr.retryAfterMs = errRetryAfter;
            throw httpErr;
          }
          if (!response.body || typeof response.body.getReader !== "function") {
            sseErrorAttempts += 1;
            throw new Error("Runner SSE unavailable");
          }
          sseErrorAttempts = 0;
          var reader = response.body.getReader();
          var decoder = new TextDecoder();
          var buffer = "";
          while (!controller.signal.aborted) {
            var part = await reader.read();
            if (part.done) {
              // The Worker intentionally rotates bounded SSE streams. EOF is normal;
              // reconnect silently with the last acknowledged sequence.
              break;
            }
            buffer += decoder.decode(part.value, { stream: true });
            var split;
            while ((split = buffer.indexOf("\n\n")) >= 0) {
              var block = buffer.slice(0, split);
              buffer = buffer.slice(split + 2);
              parseRunnerSseBlock(block);
            }
          }
        } catch (error) {
          if (controller.signal.aborted) break;
          if (!sseErrorAttempts) sseErrorAttempts = 1;
          var rawMsg = String(error && error.message || "");
          var httpMatch = rawMsg.match(/HTTP\s+(\d{3})/i);
          var httpStatus = Number((error && error.httpStatus) || (httpMatch ? httpMatch[1] : 0));
          var retryAfterMs = Number((error && error.retryAfterMs) || 0);
          if (httpStatus === 401 || httpStatus === 403 || httpStatus === 404) {
            runnerTerminalStatus("日志连接已停止 · HTTP " + httpStatus);
            break;
          }
          nextDelayMs = computePollingBackoffMs(sseErrorAttempts, (httpStatus === 429 || httpStatus === 503) ? 2000 : 1200, retryAfterMs);
          var category = httpStatus ? "http_error" : /network|fetch|load failed|failed to fetch/i.test(rawMsg) ? "network_error" : "stream_read_error";
          var statusMsg = "日志连接异常" + (httpStatus ? " · HTTP " + httpStatus : "") + " · " + category + (sseErrorAttempts >= 10 ? "；已停止重连" : "；" + Math.ceil(nextDelayMs / 1000) + "s 后按 sequence 重试");
          runnerTerminalStatus(statusMsg);
          runnerTerminalNotice(statusMsg);
          if (sseErrorAttempts >= 10) break;
        }
        if (!controller.signal.aborted) await new Promise(function (resolve) { setTimeout(resolve, nextDelayMs); });
      }
    })();
  }

  function renderMcpTaskStatus(data) {
    var label = document.getElementById("wb-task-status-label");
    var content = document.getElementById("wb-task-status-content");
    var links = document.getElementById("wb-task-run-links");
    if (!data) return;
    var activeTaskId = String(requestedTaskId || window.__omActiveTaskId || "");
    if (activeTaskId && data.task_id && String(data.task_id) !== activeTaskId) return;
    var rawTaskStatus = String(data.task_status || "").toLowerCase();
    var runnerStatus = String(data.runner_status || data.status || "queued").toLowerCase();
    var taskIsCancelled = rawTaskStatus === "cancelled" || rawTaskStatus === "canceled";
    var taskIsCancelling = !taskIsCancelled && (rawTaskStatus === "cancelling" || data.cancel_requested === true);
    var taskIsFailed = ["failed", "failure", "error", "timed_out"].includes(rawTaskStatus) ||
      (lastPipelineTask && String(lastPipelineTask.task_id || "") === String(data.task_id || "") &&
       ["failed", "failure", "error", "timed_out"].includes(String(lastPipelineTask.status || "").toLowerCase()));
    var taskStillRunning = ["running", "verifying", "queued", "pending", "cancelling", "authorizing"].includes(rawTaskStatus) || data.needs_resume === true || taskIsCancelling;
    var effectiveStage = String(data.task_stage || data.stage || (lastPipelineTask && String(lastPipelineTask.task_id || "") === String(data.task_id || "") ? lastPipelineTask.stage : "") || "");
    var effectiveStageLabel = humanizeTaskStage(effectiveStage);
    var terminalStatus = taskIsCancelled ? "cancelled" : taskIsCancelling ? "cancelling" : taskIsFailed ? "failed" : (taskStillRunning && runnerStatus === "completed" ? "running" : runnerStatus);
    var statusText = taskIsCancelled
      ? ("已取消" + (effectiveStageLabel ? " · " + effectiveStageLabel : ""))
      : taskIsCancelling
      ? ("取消中…" + (effectiveStageLabel ? " · " + effectiveStageLabel : ""))
      : taskIsFailed
      ? ("已失败" + (effectiveStageLabel ? " · " + effectiveStageLabel : ""))
      : (taskStillRunning && runnerStatus === "completed")
      ? ("Runner 已完成 · 任务进行中" + (effectiveStageLabel ? " · " + effectiveStageLabel : ""))
      : (String(data.status || "queued") + (data.conclusion ? " · conclusion=" + data.conclusion : "") +
        (data.test_conclusion ? " · tests=" + data.test_conclusion : "") +
        (data.delivery_conclusion ? " · delivery=" + data.delivery_conclusion : "") +
        (data.log_delivery_state ? " · logs=" + data.log_delivery_state : ""));
    if (data.error_code && !taskIsCancelled) {
      statusText += " · " + String(data.error_code) + (data.retryable === true ? "（可重试）" : "");
    }
    if (data.rate_limited === true || String(data.watch_status || "") === "rate_limited_waiting") {
      statusText += " · ⏳ GitHub API 限流降级等待中（不判失败）" + (data.next_poll_at ? " · 下次探测 " + String(data.next_poll_at).slice(11, 19) + "Z" : "");
    }
    if (data.watch_error || data.jobs_error || data.artifacts_error || data.evidence_error) {
      var errParts = [data.watch_error, data.jobs_error, data.artifacts_error, data.evidence_error].filter(Boolean);
      statusText += " · ⚠ " + errParts.join(" / ");
    }
    if (label) label.textContent = statusText;
    var headerTask = document.getElementById("runner-terminal-task-id");
    var headerRun = document.getElementById("runner-terminal-run-id");
    var stopButton = document.getElementById("runner-terminal-stop");
    var visibleTerminalStatus = document.getElementById("wb-terminal-status");
    if (visibleTerminalStatus) visibleTerminalStatus.textContent = statusText;
    if (headerTask) headerTask.textContent = String(data.task_id || requestedTaskId || window.__omActiveTaskId || "—");
    if (headerRun) {
      var targetRunId = String(data.target_run_id || "");
      var relayRunId = String(data.relay_run_id || "");
      var runId = targetRunId || relayRunId;
      var runUrl = String(data.target_run_url || data.relay_run_url || "");
      headerRun.textContent = runId ? "#" + runId : (["completed", "failed", "cancelled"].includes(terminalStatus) ? "未获取" : "等待 Target Run");
      if (/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(runUrl)) {
        headerRun.href = runUrl; headerRun.hidden = false;
      } else { headerRun.removeAttribute("href"); }
    }
    window.__omActiveTaskStatus = terminalStatus;
    if (typeof syncRunnerTerminalDots === "function") syncRunnerTerminalDots(terminalStatus);
    if (stopButton) {
      var taskStatusForStop = String(data.task_status || data.status || "queued").toLowerCase();
      var stopStage = String(data.task_stage || data.stage || effectiveStage || "").toLowerCase();
      var stopStageKeepsTaskActive = data.needs_resume === true ||
        ["pr_creation_authorized", "pr_creation_pending", "mcp_request_pending", "relay_running", "runner_executing", "verifying", "verify_pending", "repairing"].includes(stopStage);
      var stopIsTerminal = taskIsCancelled || taskIsFailed || taskStatusForStop === "awaiting_approval" ||
        (!taskIsCancelling && !stopStageKeepsTaskActive &&
          (isTerminalTaskStatus(taskStatusForStop) || isTerminalTaskStatus(terminalStatus) || terminalStatus === "awaiting_approval"));
      var hasCancellableRun = /^\d{1,20}$/.test(String(data.target_run_id || "")) || /^\d{1,20}$/.test(String(data.relay_run_id || ""));
      var canCancelNonTerminal = !stopIsTerminal && !taskIsCancelled && !taskIsFailed && !taskIsCancelling && rawTaskStatus !== "awaiting_approval";
      syncStopButtonState(stopButton, {
        isTerminal: stopIsTerminal,
        isCancelling: taskIsCancelling,
        canCancel: hasCancellableRun || canCancelNonTerminal
      });
    }
    if (!content || !links) return;
    content.replaceChildren(); links.replaceChildren();
    function item(name, value) {
      var card = document.createElement("div"); card.className = "wb-task-status-item";
      var small = document.createElement("small"); small.textContent = name;
      var strong = document.createElement("strong"); strong.textContent = String(value || "—");
      card.append(small, strong); content.appendChild(card);
    }
    function runLink(labelText, id, url) {
      var runId = String(id || "");
      if (!runId) return;
      var repoParts = String(data.repo || "").split("/");
      var repoPath = repoParts.length === 2 && repoParts.every(function (part) { return /^[A-Za-z0-9_.-]+$/.test(part); }) ? repoParts.join("/") : "";
      var href = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+/.test(String(url || ""))
        ? String(url) : (/^\d+$/.test(runId) && repoPath ? "https://github.com/" + repoPath + "/actions/runs/" + runId : "");
      if (!href) return;
      var link = el("a", "", labelText + " #" + runId); link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer"; links.appendChild(link);
    }
    item("task_id", data.task_id);
    item("工作流", data.workflow);
    item("ref", data.ref);
    item("执行状态", data.status);
    item("conclusion", data.conclusion || data.target_conclusion || "等待终态");
    item("head SHA", data.head_sha);
    item("日志 sequence", data.log_sequence);
    item("最后成功 sequence", data.last_success_sequence);
    item("stream_complete", data.stream_complete_received ? "已收到" : "未收到");
    item("最后接收记录", data.last_received_record ? "seq " + data.last_received_record.sequence + " · source " + data.last_received_record.source_sequence + " · " + data.last_received_record.job_id : "尚未收到");
    item("日志投递状态", data.log_delivery_state || "unknown");
    item("测试结论", data.test_conclusion || "尚无独立测试结论");
    item("投递结论", data.delivery_conclusion || "尚无独立投递结论");
    runLink("Relay Run", data.relay_run_id, data.relay_run_url);
    runLink("Target Run", data.target_run_id, data.target_run_url);
  }


  /* ---------- 8 格任务步骤流水线（只读真实事件与 stage，禁止猜测） ---------- */
  var TASK_PIPELINE_STEPS = [
    { key: "created", label: "任务创建" },
    { key: "queued", label: "排队" },
    { key: "create_branch", label: "建分支" },
    { key: "write_commit", label: "写文件提交" },
    { key: "dispatch_verify", label: "Dispatch 验证" },
    { key: "diff_sha", label: "Diff 与 SHA 核对" },
    { key: "create_pr", label: "创建 PR" },
    { key: "awaiting_approval", label: "awaiting_approval" }
  ];
  var STAGE_TO_PIPELINE_STEP = {
    created: "created", task_created: "created", ai_generating: "created", request_received: "created",
    intent_declared: "created", authorization_decided: "created", proposal_repair_retry: "created",
    proposal_validation_failed: "created", proposal_persisted: "created", proposal_task_id_corrected: "created",
    proposal_missing: "created", proposal_patch_invalid: "created", proposal_persist_failed: "created",
    proposal_persist_size_exceeded: "created", proposal_integrity_mismatch: "created", proposal_read_failed: "created",
    proposal_invalid: "created", proposal_empty: "created", manifest_invalid: "created", manifest_conflict: "created",
    manifest_locked: "created", no_changes: "created", manifest_path_violation: "created",
    proposal_task_id_mismatch: "write_commit",
    queued: "queued", task_queued: "queued", mcp_request_queued: "queued", mcp_request_attempt_started: "queued",
    create_branch: "create_branch", branch_creation_pending: "create_branch", chat_branch_creation_pending: "create_branch",
    branch_created: "create_branch", branch_created_idempotent: "create_branch", branch_creation_failed: "create_branch",
    branch_ready_for_write: "create_branch", checkpoint_created: "create_branch", checkpoint_conflict: "create_branch",
    checkpoint_failed: "create_branch", relay_running: "create_branch", mcp_request_pending: "create_branch",
    mcp_request_reconciled: "create_branch", mcp_request_reconcile_error: "create_branch", reconcile_error: "create_branch",
    write_file: "write_commit", save_file: "write_commit", save_file_pending: "write_commit",
    patch_file: "write_commit", patch_file_pending: "write_commit", patch_file_completed: "write_commit",
    write_policy_denied: "write_commit", update_file: "write_commit", update_file_pending: "write_commit",
    update_file_completed: "write_commit", update_file_failed: "write_commit", patch_file_failed: "write_commit",
    file_committed: "write_commit",
    changes_staged: "write_commit", pending_create_failed: "write_commit",
    new_file_checkpoint_conflict: "write_commit", checkpoint_file_missing: "write_commit",
    dispatch_verify: "dispatch_verify", runner_executing: "dispatch_verify", verifying: "dispatch_verify",
    verify_pending: "dispatch_verify", verify_started: "dispatch_verify", verify_passed: "dispatch_verify",
    verify_completed: "dispatch_verify", verify_failed: "dispatch_verify", repairing: "dispatch_verify", preview_pending: "dispatch_verify",
    preview_ready: "dispatch_verify", preview_failed: "dispatch_verify",
    diff_sha: "diff_sha", diff_ready: "diff_sha", diff_verified: "diff_sha", sha_verified: "diff_sha", sha_mismatch: "diff_sha",
    diff_computed: "diff_sha", branch_sha_mismatch: "diff_sha",
    create_pr: "create_pr", pr_creating: "create_pr", pr_creation_pending: "create_pr",
    pr_creation_authorized: "create_pr", pr_created: "create_pr", pr_created_unpersisted: "create_pr", pr_state_recovered: "create_pr", pull_request_created: "create_pr",
    pr_create_failed: "create_pr", pr_creation_failed: "create_pr", pr_opened: "create_pr", pr_updated: "create_pr",
    awaiting_review: "awaiting_approval", awaiting_approval: "awaiting_approval",
    task_awaiting_approval: "awaiting_approval", approval_pending: "awaiting_approval",
    completed: "awaiting_approval", task_done: "awaiting_approval"
  };
  var STAGE_HUMAN_LABELS = {
    created: "任务已创建",
    task_created: "任务已创建",
    queued: "任务已排队",
    task_queued: "任务已排队",
    authorizing: "正在授权",
    ai_generating: "正在生成修改提案",
    manifest_locked: "任务范围已锁定",
    manifest_invalid: "任务清单无效",
    manifest_conflict: "任务清单冲突",
    manifest_path_violation: "路径超出任务允许范围",
    proposal_repair_retry: "提案格式自修复重试",
    proposal_validation_failed: "提案格式校验失败",
    proposal_task_id_mismatch: "提案 task_id 与当前任务不一致",
    proposal_task_id_corrected: "已自动修正提案 task_id",
    proposal_persisted: "提案已持久化",
    proposal_missing: "缺少持久化提案正文",
    proposal_patch_invalid: "提案补丁无效或超限",
    proposal_persist_failed: "提案持久化失败",
    proposal_persist_size_exceeded: "提案体积超出上限",
    proposal_integrity_mismatch: "提案完整性校验失败",
    proposal_read_failed: "读取提案正文失败",
    proposal_invalid: "提案内容无效",
    proposal_empty: "提案内容为空",
    no_changes: "未产生文件改动",
    create_branch: "创建临时分支",
    branch_creation_pending: "正在创建临时分支",
    chat_branch_creation_pending: "正在创建临时分支",
    branch_created: "临时分支已创建",
    branch_created_idempotent: "临时分支已就绪",
    branch_creation_failed: "创建临时分支失败",
    branch_ready_for_write: "临时分支已就绪",
    checkpoint_created: "检查点已创建",
    checkpoint_conflict: "检查点冲突",
    checkpoint_failed: "检查点保存失败",
    checkpoint_file_missing: "检查点文件缺失",
    new_file_checkpoint_conflict: "新文件已存在",
    save_file: "写入文件",
    save_file_pending: "正在写入文件",
    update_file: "提交文件",
    update_file_pending: "正在提交文件",
    update_file_completed: "文件已提交",
    update_file_failed: "文件提交失败",
    patch_file: "写入补丁",
    patch_file_pending: "正在写入补丁",
    patch_file_completed: "补丁已写入",
    patch_file_failed: "补丁写入失败",
    write_policy_denied: "写入策略拒绝",
    write_completed: "写入已完成",
    file_committed: "文件已提交",
    mcp_request_reconcile_error: "派发状态对账异常",
    mcp_request_cancelling: "正在取消请求",
    mcp_request_failed: "派发请求失败",
    mcp_request_pending: "派发请求等待中",
    mcp_request_reconciled: "派发状态已对账",
    verifying: "正在验证",
    verify_pending: "正在验证",
    verify_completed: "验证已完成",
    verify_passed: "验证通过",
    verify_failed: "验证失败",
    diff_verified: "Diff 与 SHA 已核对",
    sha_verified: "SHA 核对一致",
    sha_mismatch: "SHA 不一致",
    branch_sha_mismatch: "分支 SHA 不一致",
    pr_creation_authorized: "已授权创建 PR",
    pr_creation_pending: "正在创建 PR",
    pr_created: "PR 已创建",
    pr_created_unpersisted: "PR 已创建待收敛",
    pr_state_recovered: "已恢复 PR 状态",
    pr_create_failed: "创建 PR 失败",
    pr_creation_failed: "创建 PR 失败",
    aggregate_version_conflict: "任务状态版本冲突",
    cancelled_with_open_pr: "任务已取消（需关闭 PR）",
    task_cancelled: "任务已取消",
    cancelling: "取消中",
    cancelled: "已取消",
    awaiting_approval: "等待审批",
    task_awaiting_approval: "等待审批",
    completed: "已完成",
    failed: "已失败"
  };
  function humanizeTaskStage(stage) {
    var raw = String(stage || "").trim();
    if (!raw) return "";
    return STAGE_HUMAN_LABELS[raw.toLowerCase()] || raw;
  }
  var STEP_PENDING_EVENT_NAMES = new Set([
    "ai_generating", "branch_creation_pending", "chat_branch_creation_pending", "relay_running",
    "mcp_request_pending", "mcp_request_reconciled", "save_file_pending", "patch_file_pending",
    "runner_executing", "verifying", "verify_pending", "verify_started", "repairing",
    "preview_pending", "pr_creating", "pr_creation_authorized", "pr_creation_pending", "approval_pending"
  ]);
  var STEP_SUCCESS_EVENT_NAMES = new Set([
    "created", "task_created", "request_received", "intent_declared", "authorization_decided",
    "proposal_task_id_corrected", "proposal_persisted",
    "queued", "task_queued", "mcp_request_queued", "mcp_request_attempt_started",
    "branch_created", "branch_created_idempotent", "branch_ready_for_write", "checkpoint_created",
    "patch_file_completed", "write_completed", "file_committed", "changes_staged",
    "verify_passed", "preview_ready",
    "diff_ready", "sha_verified", "diff_computed",
    "pr_created", "pull_request_created", "pr_opened",
    "awaiting_approval", "task_awaiting_approval"
  ]);
  var pipelineExpandedState = { taskId: "", openMap: {}, userTouched: false, lastCurrentKey: "" };
  var lastPipelineTask = null;
  function safeGhRunUrl(u) {
    var s = String(u || "").trim();
    return /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(s) ? s : "";
  }
  function safeGhPrUrl(u) {
    var s = String(u || "").trim();
    return /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[1-9]\d*$/.test(s) ? s : "";
  }
  function shortEventTime(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
    var parsed = Date.parse(s);
    if (Number.isFinite(parsed)) {
      try {
        return new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai", hour12: false,
          hour: "2-digit", minute: "2-digit", second: "2-digit"
        }).format(new Date(parsed));
      } catch (e) {
        var bjt = new Date(parsed + 8 * 3600000);
        return bjt.toISOString().slice(11, 19);
      }
    }
    var m2 = /\b(\d{2}:\d{2}:\d{2})\b/.exec(s);
    return m2 ? m2[1] : s.slice(0, 19);
  }
  function mapStageToPipelineStep(stage, context) {
    var key = String(stage || "").trim().toLowerCase();
    if (!key) return "";
    if (key === "proposal_task_id_corrected" || key === "proposal_task_id_mismatch") {
      var evPhase = String(context && context.phase || "").trim().toLowerCase();
      if (evPhase === "save_file") return "write_commit";
      if (evPhase === "proposal_persist") return "created";
    }
    if (key === "mcp_request_completed" || key === "mcp_request_failed") {
      var op = String(context && context.operation || "").trim().toLowerCase();
      var wf = String(context && context.workflow || "").trim().toLowerCase();
      if (op === "create_branch") return "create_branch";
      if (op === "patch_file" || op === "update_file" || op === "delete_file") return "write_commit";
      if (op === "create_pr") return "create_pr";
      if (wf === "test-project.yml" || op === "dispatch_verify") return "dispatch_verify";
      return key === "mcp_request_failed" ? "create_branch" : "create_branch";
    }
    return STAGE_TO_PIPELINE_STEP[key] || "";
  }
  function stepIndexByKey(key) {
    for (var i = 0; i < TASK_PIPELINE_STEPS.length; i++) {
      if (TASK_PIPELINE_STEPS[i].key === key) return i;
    }
    return -1;
  }
  function isStepFailureName(name) {
    var s = String(name || "").toLowerCase();
    return /fail|error|conflict|mismatch|violation|denied/.test(s);
  }
  function buildTaskPipeline(task) {
    var t = task && typeof task === "object" ? task : {};
    var cp = t.checkpoint && typeof t.checkpoint === "object" ? t.checkpoint : {};
    var mcp = t.mcp_request && typeof t.mcp_request === "object" ? t.mcp_request : {};
    var events = Array.isArray(t.events) ? t.events : [];
    var rawStage = String(t.stage || t.task_stage || "").trim();
    var rawStatus = String(t.task_status || t.status || "").trim().toLowerCase();
    var rawConclusion = String(t.conclusion || "").trim().toLowerCase();
    var mcpOperation = String(t.operation || t.resume_phase || (mcp.target_inputs && mcp.target_inputs.operation) || "").trim().toLowerCase();
    var mcpWorkflow = String(t.workflow || mcp.target_workflow || "").trim().toLowerCase();
    var stageContext = { operation: mcpOperation, workflow: mcpWorkflow };
    var branch = String(t.branch || cp.branch || (mcp.target_inputs && mcp.target_inputs.branch) || "").trim();
    var baseSha = String(t.base_sha || cp.base_sha || "").trim();
    var rawCommitSha = String(t.commit_sha || t.execution_sha || (t.head_sha || "") || (mcpOperation !== "create_branch" ? mcp.commit_sha || "" : "")).trim();
    var hasDistinctCommit = !!(rawCommitSha && mcpOperation !== "create_branch" && (!baseSha || rawCommitSha.toLowerCase() !== baseSha.toLowerCase()));
    var commitSha = hasDistinctCommit ? rawCommitSha : "";
    var rawHeadSha = String(t.diff_head_sha || t.pr_head_sha || t.execution_sha || t.head_sha || commitSha || "").trim();
    var hasDistinctHead = !!(rawHeadSha && (!baseSha || rawHeadSha.toLowerCase() !== baseSha.toLowerCase()));
    var headSha = hasDistinctHead ? rawHeadSha : "";
    var mcpSameRequest = !t.request_id || !mcp.request_id || String(t.request_id) === String(mcp.request_id);
    var relayRunId = String(t.relay_run_id || (mcpSameRequest ? mcp.relay_run_id : "") || "").trim();
    var relayRunUrl = safeGhRunUrl(t.relay_run_url || (mcpSameRequest ? mcp.relay_run_url : "") || "");
    var targetRunId = String(t.target_run_id || t.execution_run_id || (mcpSameRequest ? mcp.target_run_id : "") || "").trim();
    var targetRunUrl = safeGhRunUrl(t.target_run_url || (mcpSameRequest ? mcp.target_run_url : "") || "");
    var prNumber = String(t.pr_number || "").trim();
    var prUrl = safeGhPrUrl(t.pr_url || "");
    var hasRealPr = !!(prUrl && /^[1-9]\d*$/.test(prNumber));
    var stageLc = rawStage.toLowerCase();
    var hasReconcileError = stageLc === "mcp_request_reconcile_error" || stageLc === "reconcile_error" ||
      stageLc.indexOf("reconcile_error") >= 0;
    var tearDetected = hasReconcileError && (rawStatus === "success" || rawStatus === "completed" || rawConclusion === "success" || (!relayRunId && !targetRunId));
    var isCancelledTerm = ["cancelled", "canceled", "aborted"].indexOf(rawStatus) >= 0 || ["cancelled", "canceled", "aborted"].indexOf(rawConclusion) >= 0;
    var isTerminalFail = hasReconcileError || isCancelledTerm ||
      ["failed", "failure", "error", "timed_out", "discarded", "action_required", "expired", "startup_failure", "stale"].indexOf(rawStatus) >= 0 ||
      ["failure", "failed", "timed_out", "target_run_monitor_timeout", "evidence_incomplete", "target_run_not_correlated", "discarded", "action_required", "expired", "startup_failure", "stale"].indexOf(rawConclusion) >= 0;

    var steps = TASK_PIPELINE_STEPS.map(function (def) {
      return {
        key: def.key,
        label: def.label,
        status: "pending",
        time: "",
        reason: "",
        unmappedStage: "",
        evidence: [],
        logs: []
      };
    });
    var stepHasSuccessEvent = new Array(steps.length).fill(false);
    var step0HasTaskCreatedTime = false;
    var failedIdx = -1;
    var lastMappedIdx = -1;
    var maxReachedIdx = -1;

    events.forEach(function (ev) {
      if (!ev || typeof ev !== "object") return;
      var evType = String(ev.type || ev.status || "").trim();
      var evStage = String(ev.stage || "").trim();
      var evCtx = { operation: ev.operation || mcpOperation, workflow: ev.workflow || mcpWorkflow, phase: ev.phase || "" };
      var targetKey = mapStageToPipelineStep(evType, evCtx) || mapStageToPipelineStep(evStage, evCtx);
      if (!targetKey) {
        var bucketIdx = lastMappedIdx >= 0 ? lastMappedIdx : 0;
        var line = [shortEventTime(ev.at || ev.server_time || ev.time), evType || evStage || "event", ev.reason || ev.error || ev.error_code || ""].filter(Boolean).join(" · ");
        steps[bucketIdx].logs.push(line);
        return;
      }
      var idx = stepIndexByKey(targetKey);
      if (idx < 0) return;
      lastMappedIdx = idx;
      if (idx > maxReachedIdx) maxReachedIdx = idx;
      var step = steps[idx];
      var evNameLc = String(evType || evStage || "").toLowerCase();
      var tStr = shortEventTime(ev.at || ev.server_time || ev.time);
      if (tStr) {
        if (idx === 0) {
          if (evNameLc === "task_created") {
            step.time = tStr;
            step0HasTaskCreatedTime = true;
          } else if (evNameLc === "created" && !step0HasTaskCreatedTime && !step.time) {
            step.time = tStr;
          }
        } else {
          step.time = tStr;
        }
      }
      var rawEvErr = String(ev.error || "").trim();
      var cleanEvErr = rawEvErr && !/^[\[{]/.test(rawEvErr) ? rawEvErr : "";
      var corrText = (ev.from && ev.to) ? (String(ev.from) + " → " + String(ev.to)) : String(ev.summary || "");
      var detail = [tStr, evType || evStage, ev.path || "", ev.branch || "", corrText || ev.reason || cleanEvErr || ev.error_code || ev.conclusion || ""].filter(Boolean).join(" · ");
      step.logs.push(detail);
      if (isStepFailureName(evType) || isStepFailureName(evStage) || (ev.conclusion && String(ev.conclusion).toLowerCase() !== "success")) {
        step.status = "failed";
        var evReasonPrimary = String(ev.reason || cleanEvErr || ev.conclusion || "").trim();
        var evReasonCode = String(ev.error_code || evType || evStage || "").trim();
        var evReasonLabel = evReasonCode ? humanizeTaskStage(evReasonCode) : "";
        step.reason = evReasonPrimary && evReasonCode && evReasonPrimary !== evReasonCode && evReasonCode !== "mcp_request_reconcile_error"
          ? evReasonPrimary
          : (evReasonPrimary && evReasonPrimary !== evReasonCode
            ? (evReasonPrimary + "（" + evReasonCode + "）")
            : (evReasonPrimary || (evReasonLabel && evReasonLabel !== evReasonCode ? (evReasonLabel + "（" + evReasonCode + "）") : evReasonCode) || "执行失败"));
        failedIdx = idx;
      } else if (step.status !== "failed") {
        // Strict per-step evidence: pending/reconcile events leave the step running unless it is a concrete completion event (and PR exists for awaiting_approval)
        var isPrGateBlocked = (targetKey === "create_pr" || targetKey === "awaiting_approval") && !hasRealPr;
        var isWriteGateBlocked = (targetKey === "write_commit" || targetKey === "diff_sha") && !hasDistinctCommit && !hasDistinctHead && (evNameLc === "mcp_request_reconciled" || evNameLc === "write_completed");
        var isExplicitSuccess = STEP_SUCCESS_EVENT_NAMES.has(evNameLc) || (!STEP_PENDING_EVENT_NAMES.has(evNameLc) && evType !== "mcp_request_reconciled");
        if (evNameLc === "mcp_request_reconciled" && String(ev.status || "").toLowerCase() === "completed") {
          isExplicitSuccess = (idx === 2 && !!branch) || (idx === 3 && hasDistinctCommit) || (idx === 4 && String(ev.conclusion || "").toLowerCase() === "success");
        }
        if (isExplicitSuccess && !isPrGateBlocked && !isWriteGateBlocked) {
          step.status = "success";
          stepHasSuccessEvent[idx] = true;
        } else if (step.status === "pending") {
          step.status = "running";
        }
      }
    });

    // Authoritative step-level evidence checks (NEVER backfill unstarted/unverified earlier steps!)
    if (!stepHasSuccessEvent[0] && (t.created_at || t.task_id)) {
      if (steps[0].status === "pending" && failedIdx !== 0) {
        steps[0].status = "success";
        stepHasSuccessEvent[0] = true;
      }
      if (!steps[0].time && t.created_at) steps[0].time = shortEventTime(t.created_at);
    }
    if (branch && (stageLc === "branch_created" || stageLc === "branch_ready_for_write" || stageLc === "checkpoint_created" ||
        hasDistinctCommit || (mcpOperation === "create_branch" && rawStatus === "completed" && rawConclusion === "success"))) {
      if (steps[2].status !== "failed" && !hasReconcileError) {
        steps[2].status = "success";
        stepHasSuccessEvent[2] = true;
        if (!steps[2].time && t.updated_at) steps[2].time = shortEventTime(t.updated_at);
      }
      maxReachedIdx = Math.max(maxReachedIdx, 2);
    }
    if (hasDistinctCommit && !hasReconcileError) {
      if (steps[3].status !== "failed") {
        steps[3].status = "success";
        stepHasSuccessEvent[3] = true;
      }
      maxReachedIdx = Math.max(maxReachedIdx, 3);
    }
    if ((String(t.test_conclusion || "").toLowerCase() === "success" ||
        (mcpWorkflow === "test-project.yml" && rawConclusion === "success")) && !hasReconcileError) {
      if (steps[4].status !== "failed") {
        steps[4].status = "success";
        stepHasSuccessEvent[4] = true;
      }
      maxReachedIdx = Math.max(maxReachedIdx, 4);
    }
    if (t.diff_head_sha && t.diff_base_sha && String(t.diff_head_sha).toLowerCase() !== String(t.diff_base_sha).toLowerCase() &&
        (!t.execution_sha || String(t.execution_sha).toLowerCase() === String(t.diff_head_sha).toLowerCase()) && !hasReconcileError) {
      if (steps[5].status !== "failed") {
        steps[5].status = "success";
        stepHasSuccessEvent[5] = true;
      }
      maxReachedIdx = Math.max(maxReachedIdx, 5);
    }
    if (hasRealPr && !hasReconcileError) {
      if (steps[6].status !== "failed") {
        steps[6].status = "success";
        stepHasSuccessEvent[6] = true;
      }
      maxReachedIdx = Math.max(maxReachedIdx, 6);
    }

    var mappedStageKey = mapStageToPipelineStep(rawStage, stageContext);
    var mappedStageIdx = mappedStageKey ? stepIndexByKey(mappedStageKey) : -1;
    var unmappedStage = rawStage && !mappedStageKey ? rawStage : "";

    if (mappedStageIdx >= 0) {
      // Never let awaiting_approval/completed stage promote past PR gate when PR does not exist
      if ((mappedStageIdx === 7 || mappedStageIdx === 6) && !hasRealPr && !isTerminalFail) {
        mappedStageIdx = hasDistinctCommit ? (steps[4].status === "success" ? (steps[5].status === "success" ? 6 : 5) : 4) : (branch ? 2 : Math.max(0, maxReachedIdx));
      }
      maxReachedIdx = Math.max(maxReachedIdx, mappedStageIdx);
      if (!steps[mappedStageIdx].time && t.updated_at && steps[mappedStageIdx].status === "success") {
        steps[mappedStageIdx].time = shortEventTime(t.updated_at);
      }
    }

    var canEnterAwaitingApproval = !isTerminalFail && !tearDetected && hasRealPr && hasDistinctCommit &&
      (rawStatus === "awaiting_approval" || stageLc === "awaiting_approval" || stageLc === "awaiting_review" ||
        stageLc === "task_awaiting_approval" || stepHasSuccessEvent[7]);
    var isRealTaskCompleted = !isTerminalFail && !tearDetected && hasRealPr && hasDistinctCommit &&
      (rawStatus === "completed" || rawStatus === "success") && !canEnterAwaitingApproval && mcpOperation !== "create_branch";

    var currentIdx = failedIdx >= 0 ? failedIdx : (mappedStageIdx >= 0 ? mappedStageIdx : Math.max(0, maxReachedIdx));
    if (hasReconcileError || tearDetected) {
      var tearIdx = mappedStageIdx >= 0 ? mappedStageIdx : 2;
      currentIdx = tearIdx;
      steps[tearIdx].status = "failed";
      var rawReconcileErr = String(t.error || (mcp && mcp.error) || t.evidence_error || (mcp && mcp.evidence_error) || t.conclusion || "").trim();
      var cleanReconcileErr = (rawReconcileErr && !/^[\[{]/.test(rawReconcileErr)) ? rawReconcileErr : "";
      var reconcileCode = String(t.error_code || rawStage || "mcp_request_reconcile_error").trim();
      steps[tearIdx].reason = tearDetected
        ? ("状态撕裂：" + (rawStage || "mcp_request_reconcile_error") + " 与 status=" + (rawStatus || "unknown") + " 并存" + ((!relayRunId && !targetRunId) ? "，Run ID 空白" : ""))
        : (cleanReconcileErr && cleanReconcileErr !== reconcileCode
          ? (cleanReconcileErr + "（" + reconcileCode + "）")
          : (cleanReconcileErr || reconcileCode));
      for (var k = tearIdx + 1; k < steps.length; k++) {
        if (steps[k].status !== "failed") steps[k].status = "pending";
      }
    } else if (isTerminalFail) {
      steps[currentIdx].status = "failed";
      if (!steps[currentIdx].reason) {
        var rawFailErr = String(t.error || (mcp && mcp.error) || t.evidence_error || t.watch_error || rawConclusion || "").trim();
        var cleanFailErr = (rawFailErr && !/^[\[{]/.test(rawFailErr)) ? rawFailErr : "";
        var conclusionHints = {
          target_run_monitor_timeout: "监控超时（GitHub API 限流或 Target Run 未及时返回终态）",
          target_run_not_correlated: "未能在限定轮询内关联到 Target Run",
          evidence_incomplete: "Run 已结束但结果产物或 diff 证据不完整",
          timed_out: "任务执行超时",
          cancelled: "任务已取消",
          canceled: "任务已取消",
          startup_failure: "工作流启动失败",
          action_required: "工作流需要人工介入"
        };
        var hint = conclusionHints[rawConclusion] || conclusionHints[rawStatus] || "";
        var failCode = String(t.error_code || rawConclusion || rawStage || "").trim();
        var failLabel = failCode ? humanizeTaskStage(failCode) : "";
        if (hint && cleanFailErr && cleanFailErr !== rawConclusion && cleanFailErr !== hint) {
          steps[currentIdx].reason = hint + " · " + cleanFailErr;
        } else if (hint) {
          steps[currentIdx].reason = hint + (rawConclusion && rawConclusion !== hint ? "（" + rawConclusion + "）" : "");
        } else {
          steps[currentIdx].reason = cleanFailErr && failCode && cleanFailErr !== failCode
            ? (cleanFailErr + "（" + failLabel + "）")
            : (cleanFailErr || (failLabel && failLabel !== failCode ? (failLabel + "（" + failCode + "）") : failCode) || "任务失败");
        }
      }
      for (var f = currentIdx + 1; f < steps.length; f++) {
        steps[f].status = "pending";
      }
    } else if (canEnterAwaitingApproval || isRealTaskCompleted) {
      if (steps[7].status !== "failed") {
        steps[7].status = "success";
        if (!steps[7].time && t.updated_at) steps[7].time = shortEventTime(t.updated_at);
      }
      currentIdx = 7;
    } else {
      // Never mark unverified steps as success; if the active step already succeeded with evidence (e.g. branch_created),
      // keep it green or advance highlight to the next pending step without falsely checking off missing steps.
      if (steps[currentIdx].status === "success" && currentIdx < steps.length - 1 && steps[currentIdx + 1].status === "pending") {
        currentIdx = currentIdx + 1;
      }
      if (steps[currentIdx].status === "pending") {
        steps[currentIdx].status = "running";
      }
    }

    // Attach unmapped stage verbatim directly below the current cell (never guess!)
    if (unmappedStage && steps[currentIdx]) {
      steps[currentIdx].unmappedStage = unmappedStage;
    }

    // Attach per-step evidence (strictly scoped to that step!)
    if (branch) steps[2].evidence.push({ label: "分支", text: branch, href: "" });
    if (relayRunId || relayRunUrl) steps[2].evidence.push({ label: "Relay Run", text: relayRunId ? ("#" + relayRunId) : "打开 Relay Run", href: relayRunUrl });
    if (targetRunId || targetRunUrl) steps[2].evidence.push({ label: "Write Run", text: targetRunId ? ("#" + targetRunId) : "打开 Write Run", href: targetRunUrl });
    if (commitSha) steps[3].evidence.push({ label: "commit SHA", text: commitSha, href: "" });
    if (targetRunId || targetRunUrl) steps[4].evidence.push({ label: "Run", text: targetRunId ? ("#" + targetRunId) : "打开 Run", href: targetRunUrl });
    if (baseSha) steps[5].evidence.push({ label: "base SHA", text: baseSha, href: "" });
    if (headSha) steps[5].evidence.push({ label: "head SHA", text: headSha, href: "" });
    if (prUrl || prNumber) steps[6].evidence.push({ label: "PR", text: prNumber ? ("PR #" + prNumber) : "打开 PR", href: prUrl });

    var overallStatus = (hasReconcileError || tearDetected || (isTerminalFail && !isCancelledTerm))
      ? "failed"
      : isCancelledTerm ? "cancelled"
      : canEnterAwaitingApproval ? "awaiting_approval"
      : isRealTaskCompleted ? "success" : "running";
    if (overallStatus !== "running") {
      for (var si = 0; si < steps.length; si++) {
        if (steps[si].status === "running") {
          steps[si].status = (si === currentIdx && overallStatus === "failed") ? "failed" : "pending";
        }
      }
    }

    return {
      taskId: String(t.task_id || ""),
      overallStatus: overallStatus,
      tearDetected: tearDetected,
      currentStepKey: steps[currentIdx] ? steps[currentIdx].key : "created",
      currentStepIndex: currentIdx,
      unmappedStage: unmappedStage,
      steps: steps
    };
  }
  function renderTaskPipeline(task) {
    var host = document.getElementById("runner-terminal-pipeline");
    if (!host || !task || typeof task !== "object") return null;
    lastPipelineTask = task;
    var pipe = buildTaskPipeline(task);
    if (pipelineExpandedState.taskId !== pipe.taskId) {
      pipelineExpandedState = { taskId: pipe.taskId, openMap: {}, userTouched: false, lastCurrentKey: pipe.currentStepKey };
      pipelineExpandedState.openMap[pipe.currentStepKey] = true;
    } else if (!pipelineExpandedState.userTouched && pipelineExpandedState.lastCurrentKey !== pipe.currentStepKey) {
      pipelineExpandedState.openMap = {};
      pipelineExpandedState.openMap[pipe.currentStepKey] = true;
      pipelineExpandedState.lastCurrentKey = pipe.currentStepKey;
    }
    host.hidden = false;
    host.replaceChildren();
    var summary = document.createElement("div");
    summary.className = "rt-pipe-summary";
    var left = document.createElement("span");
    left.textContent = "步骤流水线 · 当前第 " + (pipe.currentStepIndex + 1) + "/" + pipe.steps.length + " 格：" + (pipe.steps[pipe.currentStepIndex] ? pipe.steps[pipe.currentStepIndex].label : "");
    var badge = document.createElement("span");
    badge.className = "rt-pipe-badge";
    badge.dataset.status = pipe.overallStatus;
    var isRateLimitedWait = pipe.overallStatus === "running" && (task.rate_limited === true || String(task.watch_status || "") === "rate_limited_waiting");
    badge.textContent = pipe.tearDetected ? "状态撕裂 · 非成功" :
      pipe.overallStatus === "failed" ? "已失败" :
      pipe.overallStatus === "cancelled" ? "已取消" :
      pipe.overallStatus === "awaiting_approval" ? "等待审批" :
      pipe.overallStatus === "success" ? "已完成" :
      isRateLimitedWait ? "限流等待中" : "进行中";
    summary.appendChild(left);
    summary.appendChild(badge);
    host.appendChild(summary);

    var grid = document.createElement("div");
    grid.className = "rt-pipe-grid";
    pipe.steps.forEach(function (step, idx) {
      var cell = document.createElement("div");
      cell.className = "rt-step";
      cell.dataset.stepKey = step.key;
      cell.dataset.status = step.status;
      var isOpen = !!pipelineExpandedState.openMap[step.key];

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rt-step-btn";
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      var icon = document.createElement("span");
      icon.className = "rt-step-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = step.status === "success" ? "✓" : step.status === "failed" ? "!" : step.status === "running" ? "" : String(idx + 1);
      var title = document.createElement("span");
      title.className = "rt-step-title";
      title.textContent = (idx + 1) + ". " + step.label;
      btn.appendChild(icon);
      btn.appendChild(title);
      if (step.time && (step.status === "success" || step.status === "failed")) {
        var timeEl = document.createElement("span");
        timeEl.className = "rt-step-time";
        timeEl.textContent = step.time;
        btn.appendChild(timeEl);
      }

      var body = document.createElement("div");
      body.className = "rt-step-body";
      body.hidden = !isOpen;
      if (step.reason) {
        var rEl = document.createElement("div");
        rEl.className = "rt-step-reason";
        rEl.textContent = "断点原因：" + step.reason;
        body.appendChild(rEl);
      }
      if (step.unmappedStage) {
        var uEl = document.createElement("div");
        uEl.className = "rt-step-unmapped";
        uEl.textContent = "未映射阶段原文：" + step.unmappedStage;
        body.appendChild(uEl);
      }
      if (step.evidence.length) {
        var evBox = document.createElement("div");
        evBox.className = "rt-step-ev";
        step.evidence.forEach(function (evItem) {
          var item = document.createElement("span");
          item.className = "rt-step-ev-item";
          var k = document.createElement("span");
          k.className = "rt-step-ev-key";
          k.textContent = evItem.label + "：";
          item.appendChild(k);
          if (evItem.href) {
            var a = document.createElement("a");
            a.href = evItem.href; a.target = "_blank"; a.rel = "noopener noreferrer";
            a.textContent = evItem.text;
            item.appendChild(a);
          } else {
            var v = document.createElement("span");
            v.textContent = evItem.text;
            item.appendChild(v);
          }
          evBox.appendChild(item);
        });
        body.appendChild(evBox);
      }
      if (step.logs.length) {
        var pre = document.createElement("pre");
        pre.className = "rt-step-logs";
        pre.textContent = step.logs.join("\n");
        body.appendChild(pre);
      } else {
        var empty = document.createElement("div");
        empty.className = "rt-step-logs-empty";
        empty.textContent = "本步暂无事件日志";
        body.appendChild(empty);
      }

      btn.addEventListener("click", function () {
        pipelineExpandedState.userTouched = true;
        var nextOpen = !pipelineExpandedState.openMap[step.key];
        pipelineExpandedState.openMap[step.key] = nextOpen;
        body.hidden = !nextOpen;
        btn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      });

      cell.appendChild(btn);
      cell.appendChild(body);
      grid.appendChild(cell);
    });
    host.appendChild(grid);
    return pipe;
  }

  function renderPersistedTaskDetail(task) {
    if (!task || typeof task !== "object") return;
    var activeTaskId = String(requestedTaskId || window.__omActiveTaskId || "");
    if (activeTaskId && task.task_id && String(task.task_id) !== activeTaskId) return;
    var page = document.getElementById("runner-terminal-page");
    var inspector = document.getElementById("runner-terminal-inspector");
    var bodyNode = document.getElementById("runner-terminal-inspector-body");
    if (!page || !inspector || !bodyNode) return;
    var pipe = renderTaskPipeline(task);
    var stageNode = document.getElementById("runner-terminal-stage");
    var stageValue = String(task.stage || "");
    var stageLabel = humanizeTaskStage(stageValue);
    if (stageNode) {
      stageNode.textContent = stageLabel;
      stageNode.title = stageValue;
      if (stageNode.dataset) stageNode.dataset.stage = stageValue;
      var stageMeta = stageNode.closest(".runner-terminal-meta");
      if (stageMeta) stageMeta.hidden = !stageValue;
    }
    var taskHeaderId = document.getElementById("runner-terminal-task-id");
    if (taskHeaderId && task.task_id) taskHeaderId.textContent = String(task.task_id);
    var pipeOverall = pipe ? pipe.overallStatus : String(task.status || "").toLowerCase();
    var persistedStatus = String(task.task_status || task.status || "").toLowerCase();
    var persistedStage = String(task.stage || stageValue || "").toLowerCase();
    var persistedStageKeepsTaskActive = task.needs_resume === true ||
      ["pr_creation_authorized", "pr_creation_pending", "mcp_request_pending", "relay_running", "runner_executing", "verifying", "verify_pending", "repairing"].includes(persistedStage);
    var persistedHardTerminal = ["failed", "failure", "error", "timed_out", "cancelled", "canceled", "discarded", "aborted"].includes(persistedStatus) ||
      ["failed", "failure", "error", "timed_out", "cancelled", "canceled", "aborted"].includes(pipeOverall);
    var persistedAwaitingApproval = persistedStatus === "awaiting_approval" || pipeOverall === "awaiting_approval";
    var effectivePipeOverall = persistedStageKeepsTaskActive && !persistedHardTerminal && !persistedAwaitingApproval ? "running" : pipeOverall;
    var isTear = !!(pipe && pipe.tearDetected);
    var isCancellingTop = effectivePipeOverall === "cancelling" || task.cancel_requested === true && !isTerminalTaskStatus(effectivePipeOverall);
    var isTerminalTop = isTear || persistedHardTerminal || persistedAwaitingApproval || (!persistedStageKeepsTaskActive && isTerminalTaskStatus(effectivePipeOverall));
    var topState = (isTear || ["failed", "failure", "error", "timed_out"].includes(effectivePipeOverall)) ? "failed"
      : effectivePipeOverall === "awaiting_approval" ? "awaiting_approval"
      : (effectivePipeOverall === "success" || effectivePipeOverall === "completed" || effectivePipeOverall === "done") ? "completed"
      : (effectivePipeOverall === "cancelled" || effectivePipeOverall === "canceled" || effectivePipeOverall === "aborted") ? "cancelled"
      : isCancellingTop ? "cancelling"
      : "running";
    var topText = isTear ? "状态撕裂 · 非成功"
      : topState === "failed" ? ("已失败" + (stageLabel ? " · " + stageLabel : ""))
      : topState === "awaiting_approval" ? "等待审批"
      : topState === "completed" ? "已完成"
      : topState === "cancelled" ? "已取消"
      : topState === "cancelling" ? ("取消中…" + (stageLabel ? " · " + stageLabel : ""))
      : ("进行中" + (stageLabel ? " · " + stageLabel : "") + (task.error_code ? " · " + String(task.error_code) : ""));
    var statusEl = document.getElementById("wb-terminal-status");
    var statusLabelEl = document.getElementById("wb-task-status-label");
    var stopBtn = document.getElementById("runner-terminal-stop");
    if (isTerminalTop) {
      if (statusEl) statusEl.textContent = topText;
      if (statusLabelEl) statusLabelEl.textContent = topText;
      window.__omActiveTaskStatus = topState;
      if (typeof syncRunnerTerminalDots === "function") syncRunnerTerminalDots(topState);
      if (stopBtn) syncStopButtonState(stopBtn, { isTerminal: true, isCancelling: false, canCancel: false });
    } else {
      if (statusEl && (!statusEl.textContent || statusEl.textContent.indexOf("等待") >= 0 || statusEl.textContent.indexOf("进行中") === 0 || statusEl.textContent.indexOf("取消中") === 0)) statusEl.textContent = topText;
      if (statusLabelEl && (!statusLabelEl.textContent || statusLabelEl.textContent.indexOf("等待") >= 0 || statusLabelEl.textContent.indexOf("进行中") === 0 || statusLabelEl.textContent.indexOf("取消中") === 0)) statusLabelEl.textContent = topText;
      window.__omActiveTaskStatus = topState;
      if (typeof syncRunnerTerminalDots === "function") syncRunnerTerminalDots(topState);
      if (stopBtn) syncStopButtonState(stopBtn, { isTerminal: false, isCancelling: isCancellingTop, canCancel: !isCancellingTop });
    }
    var runNode = document.getElementById("runner-terminal-run-id");
    if (runNode) {
      var runId = String(task.target_run_id || task.execution_run_id || "");
      var runUrl = String(task.target_run_url || "");
      if (runUrl && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/[0-9]+$/.test(runUrl)) {
        runNode.href = runUrl; runNode.textContent = runId ? "#" + runId : "打开 Actions";
        runNode.hidden = false;
      } else if (isTerminalTop) {
        runNode.removeAttribute("href"); runNode.textContent = runId ? "#" + runId : "未获取";
        runNode.hidden = false;
      } else { runNode.removeAttribute("href"); runNode.textContent = ""; runNode.hidden = true; }
    }
    var branchNode = document.getElementById("runner-terminal-branch");
    if (branchNode) {
      var nextTaskId = String(task.task_id || "");
      var prevTaskId = String(branchNode.dataset && branchNode.dataset.taskId || "");
      var existingBranch = String(branchNode.textContent || "").trim();
      var branch = String(task.branch || task.checkpoint && task.checkpoint.branch || "").trim();
      if (branch) {
        branchNode.textContent = branch;
        if (branchNode.dataset) branchNode.dataset.taskId = nextTaskId;
      } else if (!prevTaskId || prevTaskId !== nextTaskId || !existingBranch || existingBranch === "—") {
        branchNode.textContent = "";
        if (branchNode.dataset) branchNode.dataset.taskId = nextTaskId;
      }
      var shownBranch = String(branchNode.textContent || "").trim();
      var branchMeta = branchNode.closest(".runner-terminal-meta");
      if (branchMeta) branchMeta.hidden = !shownBranch || shownBranch === "—";
    }
    var signature = [task.updated_at || "", task.stage || "", task.branch || "", task.diff_head_sha || "",
      task.execution_sha || "", task.commit_sha || "", task.pr_head_sha || "", task.pr_url || "",
      task.approval_status || "", task.status || ""].join("|");
    if (inspector.dataset.snapshot === signature) return;
    inspector.dataset.snapshot = signature;
    var evidence = document.createElement("div");
    evidence.className = "runner-terminal-evidence";
    function add(label, value) {
      if (value == null || value === "") return;
      var item = document.createElement("span");
      item.textContent = label + " · " + String(value);
      evidence.appendChild(item);
    }
    add("分支", task.branch || task.checkpoint && task.checkpoint.branch);
    add("Diff SHA", task.diff_head_sha);
    add("执行 SHA", task.execution_sha);
    add("提交 SHA", task.commit_sha);
    add("PR HEAD", task.pr_head_sha);
    bodyNode.replaceChildren();
    if (evidence.childNodes.length) bodyNode.appendChild(evidence);
    var prUrl = String(task.pr_url || "");
    if (prUrl && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[1-9][0-9]*$/.test(prUrl)) {
      var prLink = document.createElement("a");
      prLink.href = prUrl; prLink.target = "_blank"; prLink.rel = "noopener noreferrer";
      prLink.textContent = "打开待审 PR";
      bodyNode.appendChild(prLink);
    }
    var diffButton = document.createElement("button");
    diffButton.type = "button";
    diffButton.textContent = "查看 Diff";
    diffButton.disabled = !task.repo || !task.task_id || !(task.branch || task.diff_head_sha);
    var diffOutput = document.createElement("pre");
    diffOutput.className = "runner-terminal-diff";
    diffOutput.hidden = true;
    diffButton.addEventListener("click", async function () {
      diffButton.disabled = true;
      diffButton.textContent = "正在读取 Diff…";
      try {
        var response = await api("/api/code/branch/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ repo: String(task.repo || state.project), task_id: String(task.task_id || requestedTaskId) })
        });
        var result = await response.json().catch(function () { return {}; });
        if (!response.ok || !result.ok) throw new Error(result.msg || ("HTTP " + response.status));
        var files = Array.isArray(result.files) ? result.files : [];
        diffOutput.textContent = files.length ? files.map(function (file) {
          return [file.path || file.previous_path || "文件", file.patch || ("+" + (file.additions || 0) + " / -" + (file.deletions || 0))].join("\n");
        }).join("\n\n") : "当前任务没有可显示的文件差异。";
        diffOutput.hidden = false;
        diffButton.textContent = "刷新 Diff";
      } catch (error) {
        diffOutput.textContent = "Diff 读取失败：" + String(error && error.message || error);
        diffOutput.hidden = false;
        diffButton.textContent = "重试读取 Diff";
      } finally { diffButton.disabled = false; }
    });
    if (task.branch || task.diff_head_sha) {
      bodyNode.appendChild(diffButton);
      bodyNode.appendChild(diffOutput);
    }
    var hasRealPrForApproval = !!(prUrl && /^[1-9]\d*$/.test(String(task.pr_number || "")));
    var approvalStatus = String(task.approval_status || task.status || "");
    var showApprovalBtn = approvalStatus === "awaiting_approval" && hasRealPrForApproval;
    if (showApprovalBtn) {
      var approvalButton = document.createElement("button");
      approvalButton.type = "button";
      approvalButton.textContent = "打开审批操作";
      approvalButton.addEventListener("click", function () {
        if (window.omStudio && typeof window.omStudio.openTaskApproval === "function") {
          window.omStudio.openTaskApproval(String(task.task_id || requestedTaskId), String(task.repo || state.project));
        }
      });
      bodyNode.appendChild(approvalButton);
    }
    if (typeof syncRunnerApproveButton === "function") syncRunnerApproveButton(task);
    inspector.hidden = !(evidence.childNodes.length || prUrl || !diffButton.disabled || showApprovalBtn);
    if (!inspector.dataset.userToggled) inspector.open = false;
    if (inspector.hidden) inspector.open = false;
  }

  function refreshPersistedTaskDetail(taskId, repo) {
    var id = String(taskId || requestedTaskId || window.__omActiveTaskId || "");
    var scope = String(repo || requestedTaskRepo || state.project || "");
    if (!id || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(scope) || !loggedIn()) return Promise.resolve(null);
    var query = "?repo=" + encodeURIComponent(scope) + "&task_id=" + encodeURIComponent(id);
    return api("/api/code/tasks" + query, { cache: "no-store" })
      .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (result) {
        if (String(requestedTaskId || window.__omActiveTaskId || "") !== id) return null;
        if (!result || result.ok !== true || !result.task || String(result.task.task_id || "") !== id ||
            String(result.task.repo || "").toLowerCase() !== scope.toLowerCase()) return null;
        renderPersistedTaskDetail(result.task);
        return result.task;
      })
      .catch(function () { return null; });
  }

  /* ---------- 读取 task_id 对应的 dispatch 任务 ---------- */
  function refreshMcpStatus() {
    if (!loggedIn()) {
      if (mcpPollTimer) clearTimeout(mcpPollTimer); mcpPollTimer = 0;
      if (!requestedTaskId) closeRunnerTerminal();
      return Promise.resolve(null);
    }
    var taskId = String(requestedTaskId || window.__omActiveTaskId || "");
    if (!taskId) return Promise.resolve(null);
    refreshPersistedTaskDetail(taskId, requestedTaskRepo || state.project);
    var statusPath = "/api/code/mcp/status?task_id=" + encodeURIComponent(taskId);
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(state.project || ""))) statusPath += "&repo=" + encodeURIComponent(state.project);
    return api(statusPath, { cache: "no-store" })
      .then(function (r) {
        var httpStatus = Number(r && r.status || 0);
        if (httpStatus === 401 || httpStatus === 403) {
          if (mcpPollTimer) clearTimeout(mcpPollTimer); mcpPollTimer = 0;
          if (runnerEventController) { try { runnerEventController.abort(); } catch (e) {} }
          var authLabel = document.getElementById("wb-task-status-label");
          if (authLabel) authLabel.textContent = "登录已失效或无权访问该任务";
          return { __stopPoll: true, httpStatus: httpStatus };
        }
        if (httpStatus === 429 || httpStatus === 503) {
          var retryAfterMs = parseRetryAfterMs(r);
          mcpRateLimitAttempts += 1;
          var rlLabel = document.getElementById("wb-task-status-label");
          if (mcpRateLimitAttempts >= 10) {
            if (mcpPollTimer) clearTimeout(mcpPollTimer); mcpPollTimer = 0;
            if (rlLabel) rlLabel.textContent = "请求受限或服务繁忙，已暂停轮询";
            return { __stopPoll: true, httpStatus: httpStatus };
          }
          var rlDelay = computePollingBackoffMs(mcpRateLimitAttempts, 2500, retryAfterMs);
          if (rlLabel) rlLabel.textContent = "请求受限或服务繁忙，" + Math.ceil(rlDelay / 1000) + "s 后退避重试…";
          if (!mcpPollTimer) mcpPollTimer = setTimeout(function () { mcpPollTimer = 0; refreshMcpStatus(); }, rlDelay);
          return { __stopPoll: true, httpStatus: httpStatus, retryAfterMs: rlDelay };
        }
        if (!r.ok) {
          mcpRateLimitAttempts += 1;
          var errDelay = computePollingBackoffMs(mcpRateLimitAttempts, 2500, parseRetryAfterMs(r));
          if (mcpRateLimitAttempts < 10 && !mcpPollTimer) mcpPollTimer = setTimeout(function () { mcpPollTimer = 0; refreshMcpStatus(); }, errDelay);
          return { __stopPoll: true, httpStatus: httpStatus, retryAfterMs: errDelay };
        }
        return r.json().catch(function () { return { ok: false }; });
      })
      .then(function (j) {
        if (String(requestedTaskId || window.__omActiveTaskId || "") !== taskId) return null;
        if (j && j.__stopPoll) return null;
        if (j && j.forbidden === true) {
          if (mcpPollTimer) clearTimeout(mcpPollTimer); mcpPollTimer = 0;
          if (runnerEventController) { try { runnerEventController.abort(); } catch (e) {} }
          var forbidLabel = document.getElementById("wb-task-status-label");
          if (forbidLabel) forbidLabel.textContent = "无权访问该任务";
          return null;
        }
        if (!j || j.ok !== true || j.found !== true) {
          mcpMissingAttempts++;
          var label = document.getElementById("wb-task-status-label");
          if (label && requestedTaskId) label.textContent = mcpMissingAttempts >= 20 ? "未找到任务记录" : "等待 Gateway 创建任务记录…";
          if (requestedTaskId && mcpMissingAttempts < 20 && !mcpPollTimer) {
            var missDelay = computePollingBackoffMs(Math.min(mcpMissingAttempts, 5), 2500, 0);
            mcpPollTimer = setTimeout(function () { mcpPollTimer = 0; refreshMcpStatus(); }, missDelay);
          }
          return null;
        }
        mcpMissingAttempts = 0;
        mcpRateLimitAttempts = 0;
        if (j.repo) state.project = String(j.repo);
        renderMcpTaskStatus(j);
        var prevPipe = lastPipelineTask && String(lastPipelineTask.task_id || "") === taskId ? lastPipelineTask : null;
        var sameReqPipe = !!(prevPipe && (!j.request_id || !prevPipe.request_id || String(prevPipe.request_id) === String(j.request_id)));
        var subOp = String(j.operation || j.resume_phase || (prevPipe && prevPipe.operation) || "");
        var isSubRequestRunningTask = (j.task_status === "running" || j.task_status === "authorizing") || (j.status === "completed" && (subOp === "create_branch" || subOp === "patch_file" || subOp === "create_pr" || j.needs_resume));
        var mergedPipeStatus = j.task_status || (isSubRequestRunningTask ? "running" : (j.status || (prevPipe && prevPipe.status) || ""));
        renderTaskPipeline(Object.assign({}, prevPipe || {}, {
          task_id: taskId, request_id: j.request_id || (prevPipe && prevPipe.request_id) || "", repo: j.repo || requestedTaskRepo || state.project,
          operation: subOp, workflow: j.workflow || (prevPipe && prevPipe.workflow) || "",
          status: mergedPipeStatus,
          conclusion: isSubRequestRunningTask ? null : (j.conclusion || (sameReqPipe && prevPipe && prevPipe.conclusion) || null),
          stage: j.task_stage || j.stage || (prevPipe && prevPipe.stage) || "",
          branch: j.branch || (prevPipe && prevPipe.branch) || "",
          base_sha: j.base_sha || (prevPipe && prevPipe.base_sha) || "",
          relay_run_id: j.relay_run_id || (sameReqPipe && prevPipe && prevPipe.relay_run_id) || "",
          relay_run_url: j.relay_run_url || (sameReqPipe && prevPipe && prevPipe.relay_run_url) || "",
          target_run_id: j.target_run_id || (sameReqPipe && prevPipe && prevPipe.target_run_id) || "",
          target_run_url: j.target_run_url || (sameReqPipe && prevPipe && prevPipe.target_run_url) || "",
          commit_sha: j.commit_sha || (prevPipe && prevPipe.commit_sha) || "",
          head_sha: j.head_sha || (prevPipe && prevPipe.head_sha) || "",
          pr_number: j.pr_number || (prevPipe && prevPipe.pr_number) || "",
          pr_url: j.pr_url || (prevPipe && prevPipe.pr_url) || "",
          error: j.error || (sameReqPipe && prevPipe && prevPipe.error) || "",
          error_code: j.error_code || (sameReqPipe && prevPipe && prevPipe.error_code) || "",
          retryable: typeof j.retryable === "boolean" ? j.retryable : (sameReqPipe && prevPipe ? prevPipe.retryable : undefined),
          evidence_error: j.evidence_error || (sameReqPipe && prevPipe && prevPipe.evidence_error) || "",
          watch_error: j.watch_error || "",
          test_conclusion: j.test_conclusion || (sameReqPipe && prevPipe && prevPipe.test_conclusion) || "",
          delivery_conclusion: j.delivery_conclusion || (sameReqPipe && prevPipe && prevPipe.delivery_conclusion) || "",
          rate_limited: j.rate_limited === true,
          watch_status: j.watch_status || "",
          next_poll_at: j.next_poll_at || null
        }));
        refreshPersistedTaskDetail(taskId, j.repo || requestedTaskRepo || state.project);
        var terminalPage = document.getElementById("runner-terminal-page");
        if (j.request_id && (j.repo || state.project) && terminalPage && !terminalPage.hidden) connectRunnerTerminal(j.request_id, taskId, j.repo || state.project);
        if (j.needs_resume === true && !mcpResumeInFlight) {
          var resumeRepo = String(j.repo || requestedTaskRepo || state.project || "");
          var resumeKey = taskId + ":" + String(j.resume_phase || j.operation || "") + ":" + String(j.task_stage || j.stage || "") + ":" + String(j.commit_sha || j.head_sha || "");
          if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(resumeRepo) && (resumeKey !== mcpResumeLastKey || (Date.now() - mcpResumeLastAt) >= 5000)) {
            mcpResumeInFlight = true;
            mcpResumeLastKey = resumeKey;
            mcpResumeLastAt = Date.now();
            api("/api/code/tasks/resume", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ repo: resumeRepo, task_id: taskId })
            })
              .then(function (rr) { return rr.json().catch(function () { return { ok: false }; }); })
              .then(function (rj) {
                if (rj && rj.task) {
                  renderPersistedTaskDetail(rj.task);
                }
                if (rj && !rj.pending && rj.status === "failed") {
                  toast("自动续跑失败：" + String(rj.msg || rj.error_code || "未知错误"));
                }
              })
              .catch(function (resumeErr) {
                var resumeMsg = String((resumeErr && resumeErr.message) || resumeErr || "网络错误");
                runnerTerminalStatus("自动续跑请求失败 · " + resumeMsg);
                if (typeof toast === "function") toast("自动续跑失败：" + resumeMsg);
              })
              .finally(function () { mcpResumeInFlight = false; });
          }
        }
        var _pollTaskStatus = String(j.task_status || "").toLowerCase();
        var _pollSubOp = String(j.operation || j.resume_phase || "").toLowerCase();
        var _pollHasPr = !!(j.pr_number && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/\d+(?:$|[?#])/.test(String(j.pr_url || "")));
        var _pollTaskTerminal = isTerminalTaskStatus(_pollTaskStatus) ||
          (_pollTaskStatus === "awaiting_approval" && _pollHasPr) ||
          (!_pollTaskStatus && isTerminalTaskStatus(j.status) && j.needs_resume !== true && !["create_branch", "patch_file", "create_pr"].includes(_pollSubOp));
        if (!_pollTaskTerminal && (j.needs_resume === true || ["queued", "pending", "submitting", "requested", "waiting", "running", "in_progress", "cancelling"].includes(String(j.status || "").toLowerCase()) || String(j.status || "").toLowerCase() === "authorizing" || ["running", "verifying", "authorizing", "cancelling"].includes(_pollTaskStatus))) {
          if (!mcpPollTimer) mcpPollTimer = setTimeout(function () { mcpPollTimer = 0; refreshMcpStatus(); }, 2500);
          return j;
        }
        if (mcpPollTimer) clearTimeout(mcpPollTimer); mcpPollTimer = 0;
        if (_pollTaskTerminal && runnerEventController) { try { runnerEventController.abort(); } catch (e) {} }
        var noticeKey = String(j.request_id || "") + ":" + String(j.status || "") + ":" + String(j.conclusion || j.commit_sha || "");
        if (noticeKey !== mcpLastNotice) {
          mcpLastNotice = noticeKey;
          if (j.workflow === "test-project.yml" || (requestedTaskId && j.conclusion && !j.tool)) {
            if (j.conclusion) toast("任务已结束 · conclusion=" + String(j.conclusion));
          } else if (j.status === "completed") {
            toast(String(j.message || "MCP Relay 写入已完成") + " · commit " + String(j.commit_sha || "").slice(0, 12) + (j.needs_resume ? "；正在自动续跑后续阶段…" : ""));
          } else {
            toast(String(j.message || "MCP Relay 写入失败"));
          }
        }
        return j;
      })
      .catch(function () {
        mcpMissingAttempts++;
        var label = document.getElementById("wb-task-status-label");
        var netDelay = computePollingBackoffMs(Math.min(mcpMissingAttempts, 6), 2500, 0);
        if (label) label.textContent = mcpMissingAttempts >= 10 ? "任务状态读取失败" : "状态接口暂时不可用，" + Math.ceil(netDelay / 1000) + "s 后重试…";
        if (requestedTaskId && mcpMissingAttempts < 10 && !mcpPollTimer) mcpPollTimer = setTimeout(function () { mcpPollTimer = 0; refreshMcpStatus(); }, netDelay);
        return null;
      });
  }
  function check() {
    if (!loggedIn()) return;
    if (PROJECTS.length && state.project) refreshPending(true);
    if (requestedTaskId || window.__omActiveTaskId) refreshMcpStatus();
  }

  function mountRunnerTerminalPage() {
    var mount = document.getElementById("runner-terminal-mount");
    var terminal = document.getElementById("wb-terminal");
    if (mount && terminal && terminal.parentNode !== mount) mount.appendChild(terminal);
    return !!(mount && terminal);
  }

  function openRunnerTerminalPage(taskId, repo) {
    var id = String(taskId || window.__omActiveTaskId || requestedTaskId || "").trim();
    if (!/^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(id)) {
      if (typeof toast === "function") toast("当前对话没有可打开的 Agent 任务终端");
      return false;
    }
    var switchedTask = !!(lastPipelineTask && String(lastPipelineTask.task_id || "") !== id);
    if (switchedTask) {
      lastPipelineTask = null;
      var oldInsp = document.getElementById("runner-terminal-inspector");
      if (oldInsp && oldInsp.dataset) oldInsp.dataset.snapshot = "";
      var oldRun = document.getElementById("runner-terminal-run-id");
      if (oldRun) { oldRun.removeAttribute("href"); oldRun.textContent = "等待 Target Run"; }
      var oldBranch = document.getElementById("runner-terminal-branch");
      if (oldBranch) { oldBranch.textContent = "—"; if (oldBranch.dataset) oldBranch.dataset.taskId = id; }
    }
    requestedTaskId = id;
    if (repo && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(repo))) {
      requestedTaskRepo = String(repo);
      state.project = requestedTaskRepo;
    }
    window.__omActiveTaskId = id;
    mountRunnerTerminalPage();
    var page = document.getElementById("runner-terminal-page");
    if (!page) return false;
    page.hidden = false;
    page.setAttribute("aria-hidden", "false");
    document.body.classList.add("runner-terminal-open");
    var taskNode = document.getElementById("runner-terminal-task-id");
    if (taskNode) taskNode.textContent = id;
    var stopBtnInit = document.getElementById("runner-terminal-stop");
    if (stopBtnInit) {
      var initSt = String(window.__omActiveTaskStatus || "running").toLowerCase();
      var initTerm = !switchedTask && (isTerminalTaskStatus(initSt) || initSt === "awaiting_approval");
      var initCancelling = !switchedTask && !initTerm && initSt === "cancelling";
      syncStopButtonState(stopBtnInit, { isTerminal: initTerm, isCancelling: initCancelling, canCancel: !initTerm && !initCancelling });
    }
    renderTaskPipeline({ task_id: id, repo: requestedTaskRepo || state.project, status: "running", stage: "created", events: [] });
    var output = document.getElementById("wb-terminal-output");
    if (output && !runnerEventController) output.textContent = "正在读取真实 GitHub Actions Runner 日志…";
    if (typeof syncRunnerApproveButton === "function") syncRunnerApproveButton(null);
    refreshPersistedTaskDetail(id, requestedTaskRepo || state.project).then(function (task) {
      if (String(requestedTaskId || window.__omActiveTaskId || "") !== id) return;
      var taskRepo = (task && task.repo) || requestedTaskRepo || state.project;
      if (task && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(taskRepo || ""))) {
        connectRunnerTerminal("", id, String(taskRepo));
      }
      if (task && (task.approval_status === "awaiting_approval" || task.status === "awaiting_approval") &&
          task.pr_url && task.pr_number &&
          window.omStudio && typeof window.omStudio.openTaskApproval === "function") {
        window.omStudio.openTaskApproval(id, task.repo || requestedTaskRepo || state.project);
      }
    });
    refreshMcpStatus();
    return true;
  }

  function closeRunnerTerminalPage() {
    var page = document.getElementById("runner-terminal-page");
    if (page) { page.hidden = true; page.setAttribute("aria-hidden", "true"); }
    document.body.classList.remove("runner-terminal-open");
    closeRunnerTerminal();
    if (window.omStudio && typeof window.omStudio.closeTaskApproval === "function") window.omStudio.closeTaskApproval();
  }

  async function stopCurrentMcpTask() {
    var taskId = String(requestedTaskId || window.__omActiveTaskId || "");
    var button = document.getElementById("runner-terminal-stop");
    if (!taskId || !loggedIn()) { if (typeof toast === "function") toast("当前任务不可停止"); return; }
    if (button) syncStopButtonState(button, { isTerminal: false, isCancelling: true, canCancel: false });
    try {
      var response = await api("/api/code/mcp/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: taskId, repo: String(requestedTaskRepo || state.project || ""), cancel_scope: "backend_task" })
      });
      var result = await response.json().catch(function () { return {}; });
      if (!response.ok || !result.ok) throw new Error(result.msg || ("HTTP " + response.status));
      if (result.confirmed_cancelled === true || result.status === "cancelled") {
        if (mcpPollTimer) clearTimeout(mcpPollTimer); mcpPollTimer = 0;
        if (runnerEventController) { try { runnerEventController.abort(); } catch (e) {} }
        window.__omActiveTaskStatus = "cancelled";
        if (button) syncStopButtonState(button, { isTerminal: true, isCancelling: false, canCancel: false });
        runnerTerminalStatus("任务已取消 · 后续流水线阶段已停止");
        if (typeof toast === "function") toast(result.msg || "任务已取消");
      } else {
        if (button) syncStopButtonState(button, { isTerminal: false, isCancelling: true, canCancel: false });
        runnerTerminalStatus("已请求 GitHub 停止 · 等待 Actions 确认最终状态");
        if (typeof toast === "function") toast("已提交停止请求，最终状态以 GitHub Actions 确认结果为准");
        refreshMcpStatus();
      }
    } catch (error) {
      if (button) syncStopButtonState(button, { isTerminal: false, isCancelling: false, canCancel: true });
      if (typeof toast === "function") toast("停止失败：" + (error && error.message || error));
    }
  }

  function bindRunnerTerminalControls() {
    var insp = document.getElementById("runner-terminal-inspector");
    if (insp && !insp.__omToggleBound) {
      insp.__omToggleBound = true;
      insp.open = false;
      insp.addEventListener("toggle", function () { insp.dataset.userToggled = "1"; });
    }
    ["wb-terminal-open"].forEach(function (id) {
      var button = document.getElementById(id);
      if (button && !button.__runnerTerminalBound) {
        button.__runnerTerminalBound = true;
        button.addEventListener("click", function () {
          openRunnerTerminalPage(window.__omActiveTaskId || requestedTaskId);
        });
      }
    });
    var back = document.getElementById("runner-terminal-back");
    if (back && !back.__runnerTerminalBound) {
      back.__runnerTerminalBound = true;
      back.addEventListener("click", closeRunnerTerminalPage);
    }
    var stop = document.getElementById("runner-terminal-stop");
    if (stop && !stop.__runnerTerminalBound) {
      stop.__runnerTerminalBound = true;
      stop.addEventListener("click", stopCurrentMcpTask);
    }
    var approve = document.getElementById("runner-terminal-approve");
    if (approve && !approve.__runnerTerminalBound) {
      approve.__runnerTerminalBound = true;
      approve.addEventListener("click", function () {
        var id = String((approve.dataset && approve.dataset.taskId) || requestedTaskId || window.__omActiveTaskId || "");
        var repo = String((approve.dataset && approve.dataset.repo) || requestedTaskRepo || state.project || "");
        if (id && window.omStudio && typeof window.omStudio.openTaskApproval === "function") {
          window.omStudio.openTaskApproval(id, repo);
        }
      });
    }
  }

  function init() {
    mountRunnerTerminalPage();
    bindRunnerTerminalControls();
    mountToggle();
    var ready = loadProjects();
    if (typeof document.getElementById === "function") {
      bothButton = document.getElementById("om-both-start");
      bothStatusNode = document.getElementById("om-both-status");
      if (bothStatusNode) refreshBothStatus(true);
    }
    Promise.resolve(ready).then(function () { if (state.on && PROJECTS.length) setTimeout(check, 800); });
    window.omStudio = {
      state: state, check: check, hide: hide,
      openTask: function (taskId, repo) {
        requestedTaskId = String(taskId || "");
        if (requestedTaskId) window.__omActiveTaskId = requestedTaskId;
        if (repo) state.project = String(repo);
        return refreshMcpStatus();
      },
      openTerminal: openRunnerTerminalPage,
      buildTaskPipeline: function (t) { return typeof buildTaskPipeline === "function" ? buildTaskPipeline(t) : null; },
      renderTaskPipeline: function (t) { return typeof renderTaskPipeline === "function" ? renderTaskPipeline(t) : null; },
      openTaskApproval: function (taskId, repo) {
        var id = String(taskId || requestedTaskId || "");
        if (!id) return Promise.resolve(false);
        requestedTaskId = id;
        if (repo) { requestedTaskRepo = String(repo); state.project = requestedTaskRepo; }
        return refreshPending(true).then(function () {
          var host = document.getElementById("runner-terminal-approval");
          var pendingCancelled = currentPending && (currentPending.cancel_requested === true || ["cancelled", "canceled", "cancelling"].includes(String(currentPending.status || "").toLowerCase()));
          var pendingRepo = String(currentPending && currentPending.repo || "").trim().toLowerCase();
          var targetRepoNorm = String(repo || requestedTaskRepo || state.project || "").trim().toLowerCase();
          var repoMismatch = !!(pendingRepo && targetRepoNorm && pendingRepo !== targetRepoNorm);
          if (!currentPending || pendingCancelled || repoMismatch || String(currentPending.task_id || "") !== id || !panel || !host) {
            if (panel) { panel.hidden = true; if (panel.parentNode !== document.body) document.body.appendChild(panel); }
            if (reopenBtn) reopenBtn.classList.remove("on");
            return false;
          }
          host.appendChild(panel); panel.hidden = false;
          var inspector = document.getElementById("runner-terminal-inspector"); if (inspector && inspector.dataset.userToggled) inspector.open = true;
          return true;
        });
      },
      closeTaskApproval: function () {
        if (panel) { panel.hidden = true; if (panel.parentNode !== document.body) document.body.appendChild(panel); }
        if (reopenBtn) reopenBtn.classList.remove("on");
      },
      enable: function () { return false; },
      disable: function () { state.on = false; return false; }
    };
    window.__omStudio = true;
    if (requestedTaskId) {
      var openTaskView = function () { openRunnerTerminalPage(requestedTaskId); };
      if (document.readyState === "complete") setTimeout(openTaskView, 100);
      else window.addEventListener("load", function () { setTimeout(openTaskView, 100); }, { once: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  // One shared GitHub App status reader for the main chat, code mode and Workbench.
  // Workbench forces a fresh read without opening or otherwise changing the main-chat panel.
  if (typeof window !== "undefined") window.refreshGitHubAppStatus = function () { return ghAppRefresh(false, false); };
})();
