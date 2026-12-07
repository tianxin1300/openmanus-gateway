'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const frontend = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
const start = frontend.indexOf('function renderProviderAccountSettings(box) {');
const end = frontend.indexOf('function showSettings(view = "main") {', start);
assert.ok(start >= 0 && end > start, 'ProviderAccount settings renderer exists before settings router');
const source = frontend.slice(start, end);

test('PACC-UI-001: ProviderAccount creation is explicit API-key only and never persists the secret in browser storage', () => {
  assert.match(source, /用户自有官方 API Key 的加密账户管理/);
  assert.match(source, /OpenAI ChatGPT SIWC 身份登录与可选 Plan Usage 是两种独立授权/);
  assert.match(source, /Plan Usage 令牌必须留在用户控制的 Local Runtime/);
  assert.match(source, /Google Gemini CLI OAuth 仅用于 Gemini Code Assist/);
  assert.match(source, /Vertex AI 用户 ADC 也必须留在用户控制的 Local Runtime/);
  assert.match(source, /apiKeyInput\.type = "password"/);
  assert.match(source, /method: "POST"[\s\S]*?api_key: key/);
  assert.match(source, /finally \{\s*apiKeyInput\.value = ""/);
  assert.doesNotMatch(source, /localStorage|lsSet\(|lsGet\(/);
});

test('PACC-UI-002: account is verified against the Provider before it can be treated as usable', () => {
  assert.match(source, /\/api\/provider-accounts/);
  assert.match(source, /\/verify/);
  assert.match(source, /account\.status === "verified"/);
  assert.match(source, /account\.verification_status === "verified"/);
  assert.match(source, /account\.auth_grant && account\.auth_grant\.status === "active"/);
  assert.match(source, /Date\.parse\(account\.expires_at\) <= Date\.now\(\)/);
  assert.match(source, /account\.verified_models/);
});

test('PACC-UI-003: all account mutations use authenticated owner-scoped ProviderAccount endpoints', () => {
  assert.match(source, /if \(!authToken\)/);
  assert.match(source, /authFetch\(GATEWAY \+ "\/api\/provider-accounts"/);
  assert.match(source, /\/rotate/);
  assert.match(source, /method: "DELETE"/);
  assert.doesNotMatch(source, /user_id\s*:/);
  assert.doesNotMatch(source, /owner_id\s*:/);
  assert.doesNotMatch(source, /tenant_id\s*:/);
});

test('PACC-UI-004: mobile settings controls remain full-width and wrap action buttons', () => {
  assert.match(source, /width:100%;min-width:0;box-sizing:border-box/);
  assert.match(source, /flex-wrap:wrap/);
  assert.match(source, /aria-live", "polite"/);
  assert.match(source, /grid-template-columns:minmax\(0,1fr\)/);
});

test('PACC-UI-005: profile settings actually mounts the ProviderAccount UI', () => {
  const profile = frontend.slice(frontend.indexOf('if (view === "profile")'), frontend.indexOf('} else if (view === "code-preferences")'));
  assert.match(profile, /renderProviderAccountSettings\(box\)/);
});

test('PACC-UI-006: rotation resets prior verification, re-verifies, and clears the replacement secret', () => {
  assert.match(source, /datetime-local/);
  assert.match(source, /expires_at: expiryInput\.value \? new Date\(expiryInput\.value\)\.toISOString\(\) : null/);
  assert.match(source, /\/rotate/);
  assert.match(source, /新 API Key/);
  assert.match(source, /rotateInput\.value = ""/);
  assert.match(source, /密钥已轮换，但新凭据验证失败/);
  assert.match(source, /密钥轮换并重新验证成功/);
});

test('PACC-UI-007: Workbench binding selects only a verified owner account and a model returned by verification', () => {
  assert.match(source, /\/api\/provider-account-bindings\/workbench_agent/);
  assert.match(source, /account\.status === "verified"/);
  assert.match(source, /account\.verification_status === "verified"/);
  assert.match(source, /account\.auth_grant\.status === "active"/);
  assert.match(source, /account\.verified_models/);
  assert.match(source, /provider_account_id: workbenchAccount\.value/);
  assert.match(source, /provider_model: workbenchModel\.value/);
  assert.match(source, /fallback_account_ids: \[\]/);
  assert.match(source, /method: "DELETE"[\s\S]*?confirm: true/);
  assert.doesNotMatch(source, /feishu_agent|cron_issue_agent|image_generation|audio_transcription/);
  assert.match(source, /只有验证通过且未撤销的账户可供已接入的调用入口使用/);
});

test('PACC-UI-008: account status and failures remain visible to assistive technology', () => {
  assert.match(source, /role", "status"/);
  assert.match(source, /aria-live", "polite"/);
  assert.match(source, /账户列表读取失败/);
  assert.match(source, /账户已撤销/);
});
