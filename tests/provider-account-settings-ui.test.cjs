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
  assert.match(source, /当前接入以用户自有官方 API Key 为主/);
  assert.match(source, /Google Gemini CLI 的 Google 账号 OAuth 仅用于 Gemini Code Assist/);
  assert.match(source, /Vertex AI 用户 ADC 尚未接入且必须留在用户控制的 Local Runtime/);
  assert.match(source, /Google Gemini Developer API 仍使用官方 API Key/);
  assert.match(source, /Google AI Pro\/Ultra 订阅额度不是通用 Developer API 权益/);
  assert.match(source, /apiKeyInput\.type = "password"/);
  assert.match(source, /method: "POST"[\s\S]*?api_key: key/);
  assert.match(source, /finally \{\s*apiKeyInput\.value = ""/);
  assert.doesNotMatch(source, /localStorage|lsSet\(|lsGet\(/);
});

test('PACC-UI-002: account is verified against the Provider before it is offered for service binding', () => {
  assert.match(source, /\/api\/provider-accounts/);
  assert.match(source, /\/verify/);
  assert.match(source, /account\.status === "verified"/);
  assert.match(source, /account\.verification_status === "verified"/);
  assert.match(source, /a\.auth_grant\.status === "active"/);
  assert.match(source, /Date\.parse\(a\.expires_at\) > Date\.now\(\)/);
  assert.match(source, /account\.verified_models/);
});

test('PACC-UI-003: Feishu and Cron service bindings use only authenticated owner-scoped APIs', () => {
  assert.match(source, /id: "feishu_agent"/);
  assert.match(source, /id: "cron_issue_agent"/);
  assert.match(source, /\/api\/provider-account-bindings\//);
  assert.match(source, /method: "PUT"[\s\S]*?provider_account_id: accountSelect\.value[\s\S]*?provider_model: modelSelect\.value[\s\S]*?fallback_account_ids: \[\]/);
  assert.match(source, /method: "DELETE"[\s\S]*?confirm: true/);
  assert.doesNotMatch(source, /user_id\s*:/);
});

test('PACC-UI-004: mobile settings controls remain full-width and wrap action buttons', () => {
  assert.match(source, /width:100%;min-width:0;box-sizing:border-box/);
  assert.match(source, /flex-wrap:wrap/);
  assert.match(source, /aria-live", "polite"/);
  assert.match(source, /grid-template-columns:minmax\(0,1fr\)/);
});

test('PACC-UI-005: profile settings actually mounts the ProviderAccount and service-binding UI', () => {
  const profile = frontend.slice(frontend.indexOf('if (view === "profile")'), frontend.indexOf('} else if (view === "code-preferences")'));
  assert.match(profile, /renderProviderAccountSettings\(box\)/);
});


test('PACC-UI-006: local grant expiry is explicit and rotation clears prior verification before re-verifying', () => {
  assert.match(source, /datetime-local/);
  assert.match(source, /expires_at: expiryInput\.value \? new Date\(expiryInput\.value\)\.toISOString\(\) : null/);
  assert.match(source, /\/rotate/);
  assert.match(source, /新 API Key/);
  assert.match(source, /rotateInput\.value = ""/);
  assert.match(source, /密钥轮换并重新验证成功/);
});


test('PACC-UI-007: rotation outcome remains visible after refreshing account and binding state', () => {
  assert.match(source, /const rotationMessage =/);
  assert.match(source, /await refreshAccounts\(\);\s*status\.textContent = rotationMessage/);
  assert.match(source, /本地截止/);
});


test('PACC-UI-009: settings distinguish official ChatGPT SIWC from API Key and disclose local-runtime boundary', () => {
  assert.match(source, /OpenAI 官方 ChatGPT 登录（SIWC）是并行路径/);
  assert.match(source, /身份登录与可选 Plan Usage 分开授权/);
  assert.match(source, /用户控制的本地\/自托管 Runtime 持有/);
  assert.match(source, /不能存入云端 Worker/);
  assert.match(source, /当前接入以用户自有官方 API Key 为主/);
});

test('PACC-UI-008: image and audio controls use owner-scoped service bindings and capability-filtered models', () => {
  assert.match(source, /id: "image_generation"/);
  assert.match(source, /id: "audio_transcription"/);
  assert.match(source, /gpt-image-/);
  assert.match(source, /whisper-large-v3/);
  assert.match(source, /gpt-transcribe/);
  assert.match(frontend, /j\.data_url \? await fetch\(j\.data_url\)/);
  assert.match(frontend, /authFetch\(GATEWAY \+ "\/api\/transcribe", \{ method: "POST", body: form \}\)/);
});


test('PACC-UI-010: Cerebras is selectable as a separate user-owned inference Provider', () => {
  assert.match(source, /"cerebras"/);
  assert.match(source, /cerebras: "Cerebras Inference"/);
  assert.match(source, /Cerebras Inference API Key 可作为独立推理平台接入/);
});
