/**
 * Shared lightweight OpenManus Gateway HTTP & auth client for frontend surfaces.
 * Keeps base URL resolution, Bearer token handling, and 401 handling in one place
 * without introducing framework dependencies or exposing server secrets.
 */
(function (root) {
  "use strict";
  if (root.GatewayClient) return;

  var PRODUCTION_GATEWAY = "https://openmanus-gateway.tianxinyuan881.workers.dev";
  var AUTH_KEY = "openmanus_token";
  var memoryToken = null;
  var customBaseUrl = null;
  var unauthorizedHandler = null;
  var statusHandler = null;

  function readStorage(key) {
    try {
      return root.localStorage ? (root.localStorage.getItem(key) || "") : "";
    } catch (_) {
      return "";
    }
  }

  function writeStorage(key, value) {
    try {
      if (!root.localStorage) return;
      if (value) root.localStorage.setItem(key, String(value));
      else root.localStorage.removeItem(key);
    } catch (_) {}
  }

  function resolveBaseUrl(options) {
    var opts = options || {};
    var loc = opts.location || root.location || {};
    var hostname = String(loc.hostname || "");
    var pagesPreview = hostname.endsWith(".pages.dev");
    var search = String(loc.search || "");
    var deployCfg = opts.deployConfig !== undefined ? opts.deployConfig : root.DEPLOY_CONFIG;

    try {
      var raw = search ? (new URLSearchParams(search).get("gateway") || "") : "";
      if (raw) {
        var candidate = new URL(raw);
        var expectedHost = hostname.replace(/^3000(?=--|-)/, "8787");
        var localPreview = candidate.protocol === "https:" &&
          expectedHost &&
          candidate.hostname === expectedHost &&
          candidate.pathname === "/" &&
          !candidate.username &&
          !candidate.password;
        var workerPreview = pagesPreview &&
          candidate.protocol === "https:" &&
          candidate.hostname.endsWith(".workers.dev") &&
          candidate.hostname !== "openmanus-gateway.tianxinyuan881.workers.dev" &&
          candidate.pathname === "/" &&
          !candidate.username &&
          !candidate.password;
        if (localPreview || workerPreview) return candidate.origin;
      }
    } catch (_) {}

    if (deployCfg && typeof deployCfg.API_BASE === "string") {
      return deployCfg.API_BASE.replace(/\/+$/, "");
    }
    return pagesPreview ? "" : (opts.productionGateway || PRODUCTION_GATEWAY);
  }

  function getBaseUrl() {
    if (customBaseUrl !== null) return customBaseUrl;
    return resolveBaseUrl();
  }

  function setBaseUrl(url) {
    if (url === null || url === undefined) {
      customBaseUrl = null;
      return getBaseUrl();
    }
    var clean = String(url).trim().replace(/\/+$/, "");
    if (!clean) {
      customBaseUrl = "";
      return customBaseUrl;
    }
    parseHttpUrl(clean, "Gateway 地址");
    customBaseUrl = clean;
    return customBaseUrl;
  }

  function getToken() {
    if (memoryToken !== null) return memoryToken;
    memoryToken = readStorage(AUTH_KEY);
    return memoryToken;
  }

  function setToken(token) {
    memoryToken = String(token || "");
    writeStorage(AUTH_KEY, memoryToken);
    return memoryToken;
  }

  function isAuthenticated() {
    return Boolean(getToken());
  }

  function setUnauthorizedHandler(fn) {
    unauthorizedHandler = typeof fn === "function" ? fn : null;
  }

  function setStatusHandler(fn) {
    statusHandler = typeof fn === "function" ? fn : null;
  }

  function parseHttpUrl(raw, label) {
    try {
      var parsed = new URL(String(raw));
      if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password) throw new Error("invalid");
      return parsed;
    } catch (_) {
      throw new Error((label || "URL") + " 无效");
    }
  }

  function buildAuthHeaders(headersInit) {
    var HeadersCtor = root.Headers || Headers;
    var headers = new HeadersCtor(headersInit || {});
    var token = getToken();
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", "Bearer " + token);
    }
    return headers;
  }

  function buildScopedAuthHeaders(headersInit, targetUrl) {
    var HeadersCtor = root.Headers || Headers;
    var headers = new HeadersCtor(headersInit || {});
    var token = getToken();
    var gateway = null;
    var target = null;
    try {
      if (getBaseUrl()) gateway = parseHttpUrl(getBaseUrl(), "Gateway 地址");
      target = parseHttpUrl(targetUrl, "请求 URL");
    } catch (_) {
      return headers;
    }
    if (token && gateway && target.origin === gateway.origin && !headers.has("Authorization")) {
      headers.set("Authorization", "Bearer " + token);
    }
    return headers;
  }

  function resolveRequestUrl(pathOrUrl) {
    var raw = String(pathOrUrl || "");
    if (/^https?:\/\//i.test(raw)) return parseHttpUrl(raw, "请求 URL").href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) throw new Error("请求 URL 无效");
    var base = getBaseUrl();
    if (!base) return raw || "";
    parseHttpUrl(base, "Gateway 地址");
    return base + (raw.charAt(0) === "/" ? raw : "/" + raw);
  }

  async function gatewayFetch(pathOrUrl, options) {
    var opts = options || {};
    var fetchImpl = opts.fetchImpl || (typeof root.fetch === "function" ? root.fetch.bind(root) : null);
    if (!fetchImpl) throw new Error("fetch is unavailable");

    var fetchOpts = Object.assign({}, opts);
    delete fetchOpts.fetchImpl;
    delete fetchOpts.rawUnauthorized;

    var url = resolveRequestUrl(pathOrUrl);
    fetchOpts.headers = buildScopedAuthHeaders(opts.headers, url);
    var res = await fetchImpl(url, fetchOpts);
    if (res && (res.status === 401 || res.status === 403 || res.status === 503)) {
      var statusMessages = { 401: "登录已失效，请重新登录", 403: "权限不足，无法完成此请求", 503: "网关服务暂不可用，请稍后重试" };
      if (statusHandler) statusHandler({ status: res.status, message: statusMessages[res.status], response: res });
    }
    if (res && res.status === 401 && !opts.rawUnauthorized) {
      setToken("");
      if (unauthorizedHandler) unauthorizedHandler("登录已失效，请重新登录");
    }
    return res;
  }

  async function requestJson(pathOrUrl, options) {
    var res = await gatewayFetch(pathOrUrl, options);
    var data = await res.json().catch(function () { return {}; });
    return { response: res, data: data };
  }

  async function probeHealth(baseUrl, fetchImpl) {
    var clean = String(baseUrl !== undefined ? baseUrl : getBaseUrl()).trim().replace(/\/+$/, "");
    var fn = fetchImpl || (typeof root.fetch === "function" ? root.fetch.bind(root) : null);
    if (!fn) return { ok: false, status: 0, data: { runtime: "no-fetch-available" } };
    var target = (clean || "") + "/healthz";
    var res = await fn(target, { method: "GET", headers: { "Accept": "application/json" }, cache: "no-store" });
    var data = await res.json().catch(function () { return {}; });
    return { ok: Boolean(res && res.ok && (data.ok === undefined || data.ok === true)), status: res ? res.status : 0, data: data };
  }

  root.GatewayClient = {
    AUTH_KEY: AUTH_KEY,
    PRODUCTION_GATEWAY: PRODUCTION_GATEWAY,
    resolveBaseUrl: resolveBaseUrl,
    getBaseUrl: getBaseUrl,
    setBaseUrl: setBaseUrl,
    getToken: getToken,
    setToken: setToken,
    isAuthenticated: isAuthenticated,
    setUnauthorizedHandler: setUnauthorizedHandler,
    setStatusHandler: setStatusHandler,
    buildAuthHeaders: buildAuthHeaders,
    resolveRequestUrl: resolveRequestUrl,
    fetch: gatewayFetch,
    requestJson: requestJson,
    probeHealth: probeHealth
  };
})(typeof window !== "undefined" ? window : globalThis);
