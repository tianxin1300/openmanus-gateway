'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'frontend/index.html'),'utf8');
const visual=fs.readFileSync(path.join(root,'frontend/visual-system.css'),'utf8');
const workspace=fs.readFileSync(path.join(root,'frontend/aggregator-workspace.css'),'utf8');
const studio=fs.readFileSync(path.join(root,'frontend/aggregator-studio.css'),'utf8');
const components=fs.readFileSync(path.join(root,'frontend/studio-components.css'),'utf8');
const styles=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]);

test('one shared fixed-dark token system owns chat and Workbench surfaces',()=>{
 assert.match(visual,/--om-bg:\s*#09090b/);
 assert.match(visual,/--om-surface:\s*#18181b/);
 assert.match(visual,/--om-ink:\s*#f4f4f5/);
 assert.match(visual,/--om-muted:\s*#a1a1aa/);
 assert.match(visual,/--om-focus:\s*var\(--om-muted\)/,'keyboard focus must use a declared canonical token');
 assert.match(visual,/--agg-canvas:\s*var\(--om-bg\)/);
 assert.match(visual,/#auth-card[\s\S]*?background:\s*var\(--om-surface\)\s*!important/);
 assert.match(visual,/#wb-right[\s\S]*?background:\s*var\(--om-surface\)\s*!important/);
 assert.doesNotMatch(visual+workspace+studio,/prefers-color-scheme/);
 assert.ok(styles.every(css=>!css.includes('prefers-color-scheme')),'inline styles must not branch on device theme');
 assert.equal((styles.join('').match(/#[0-9a-f]{3,8}/gi)||[]).length,0,'inline UI styles must consume shared tokens, not hard-coded hex colors');
 assert.ok(!styles.join('').includes('rgb(')&&!styles.join('').includes('rgba('),'inline UI styles must not hard-code RGB colors');
 assert.equal(visual.split(':root {').length-1,1,'visual-system.css must own one palette root');
 assert.equal(((workspace+studio+components).match(/#[0-9a-f]{3,8}/gi)||[]).length,0,'component styles must not define a competing hex palette');
 assert.ok(!(workspace+studio+components).includes('rgb(')&&!(workspace+studio+components).includes('rgba('),'component styles must not hard-code RGB colors');
 assert.equal((styles[0].match(/:root\s*\{/g)||[]).length,1,'legacy global style must alias the canonical palette only once');
 assert.ok(styles[0].includes('--box-bg:var(--om-surface-2)'));
 assert.doesNotMatch(visual,/color-scheme:\s*light dark/);
 assert.match(studio,/color-scheme:\s*dark/);
 assert.doesNotMatch(html,/id="aggregator-dark-minimal-theme"|id="wb-professional-theme"/);
 assert.doesNotMatch(components,/OpenManus unified always-dark shell/);
 assert.match(visual,/#composer-toolbar[\s\S]*?var\(--om-surface-2\)/);
});

test('workspace home uses neutral flat surfaces rather than light gradients',()=>{
 assert.match(workspace,/\.workspace-hero[\s\S]*?background:\s*var\(--om-surface\)\s*!important/);
 assert.doesNotMatch(workspace,/gradient\s*\(/i);
 assert.match(workspace,/--agg-canvas:\s*var\(--om-bg\)/);
});
