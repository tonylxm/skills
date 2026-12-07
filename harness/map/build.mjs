#!/usr/bin/env node
// Builds a self-contained AIOS map page from the files on this machine, no dependencies.
// Usage: node harness/map/build.mjs [--offline] [--no-open] [--out <file>]
import { readFileSync, writeFileSync, readdirSync, existsSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const CLAUDE = join(homedir(), '.claude');
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = outAt >= 0 ? resolve(args[outAt + 1]) : join(CLAUDE, 'aios-map.html');

// The skills repo is public and this page embeds CLAUDE.md and memory, so it must never land inside it.
// realpath, because ~/.claude/skills is a symlink into the repo.
let outDir;
try { outDir = realpathSync(dirname(OUT)); } catch { console.error(`Output folder ${dirname(OUT)} does not exist.`); process.exit(1); }
if (outDir === REPO || outDir.startsWith(REPO + sep)) {
  console.error(`Refusing to write ${OUT}: the page holds personal data and the repo is public.`);
  process.exit(1);
}

const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
const list = (d) => { try { return readdirSync(d); } catch { return []; } };
const json = (p) => { try { return JSON.parse(read(p)); } catch { return {}; } };
const run = (cmd, a, timeout = 20000) => {
  try { return execFileSync(cmd, a, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; }
};
const clip = (s, n = 240) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function frontmatter(text) {
  const out = {};
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return out;
  for (const line of m[1].split('\n')) {
    const k = line.match(/^\s*([\w-]+):\s*(.*)$/);
    if (k && !(k[1] in out)) out[k[1]] = k[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
const body = (text) => text.replace(/^---\n[\s\S]*?\n---\n?/, '');
const firstPara = (text) => body(text).split('\n').find((l) => l.trim() && !l.startsWith('#'))?.trim() ?? '';
const headings = (text) => [...body(text).matchAll(/^##+ (.+)$/gm)].map((m) => m[1]);
// withFileTypes does not follow symlinks, so a dangling or cyclic link cannot crash or loop the walk.
const mdFiles = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? mdFiles(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : []);
  } catch { return []; }
};

const hubs = [
  { id: 'me', title: 'Who I am', blurb: 'Global instructions and what memory knows about you', hue: 35 },
  { id: 'skills', title: 'Skills', blurb: 'Your skills repo, with what calls what', hue: 150 },
  { id: 'rules', title: 'Rules', blurb: 'Conventions and the repo AGENTS.md', hue: 260 },
  { id: 'harness', title: 'Harness', blurb: 'Agents, output style and hooks', hue: 320 },
  { id: 'conn', title: 'Connectors & plugins', blurb: 'MCP connectors and installed plugins', hue: 210 },
  { id: 'memory', title: 'Memory', blurb: 'Saved memory files per project', hue: 85 },
];
const nodes = [];
const notes = [];
const add = (n) => nodes.push({ desc: '', facts: [], lines: [], badges: [], calls: [], by: [], ...n });

const claudeMd = read(join(CLAUDE, 'CLAUDE.md'));
for (const sec of claudeMd.split(/^## /m).slice(1)) {
  const [title, ...rest] = sec.split('\n');
  const lines = rest.filter((l) => l.startsWith('- ')).map((l) => clip(l.slice(2)));
  add({ id: `me:${title}`, hub: 'me', group: 'Global instructions', title, desc: `${lines.length} rules`, lines });
}

const skillDirs = list(REPO).filter((d) => existsSync(join(REPO, d, 'SKILL.md'))).sort();
const origins = {};
for (const l of read(join(REPO, 'README.md')).split('\n')) {
  const m = l.match(/^\| \[([\w-]+)\]\([^)]*\) \| .*? \| (.*) \|$/);
  if (m) origins[m[1]] = m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}
for (const s of skillDirs) {
  const fm = frontmatter(read(join(REPO, s, 'SKILL.md')));
  const files = mdFiles(join(REPO, s));
  const text = files.map(read).join('\n');
  const calls = skillDirs.filter((t) => t !== s && new RegExp(`\\]\\((?:\\.\\./)+${t}/|\`/?${t}\``).test(text));
  add({
    id: `skills:${s}`, hub: 'skills', group: 'Skills', title: s, desc: fm.description ?? '',
    facts: [['Origin', origins[s] ?? 'not in README table'], ['Last commit', run('git', ['-C', REPO, 'log', '-1', '--format=%cs', '--', s]).trim() || 'uncommitted'], ['Markdown files', String(files.length)]],
    calls: calls.map((t) => `skills:${t}`),
  });
}
for (const n of nodes) for (const t of n.calls) nodes.find((x) => x.id === t)?.by.push(n.id);
for (const n of nodes) if (n.hub === 'skills' && !n.by.length) n.badges.push('Not referenced by other skills');

const ruleFile = (id, group, title, file, desc) => {
  const text = read(file);
  if (text) add({ id, hub: 'rules', group, title, desc: desc ?? firstPara(text), lines: headings(text) });
};
ruleFile('rules:conventions', 'Conventions', 'conventions (SKILL.md)', join(REPO, 'conventions/SKILL.md'), frontmatter(read(join(REPO, 'conventions/SKILL.md'))).description);
for (const f of list(join(REPO, 'conventions/references')).sort()) ruleFile(`rules:${f}`, 'Conventions', f, join(REPO, 'conventions/references', f));
ruleFile('rules:agents', 'Repo AGENTS.md', 'AGENTS.md (skills repo)', join(REPO, 'AGENTS.md'));

const settings = json(join(CLAUDE, 'settings.json'));
for (const f of list(join(CLAUDE, 'agents')).filter((x) => x.endsWith('.md'))) {
  const text = read(join(CLAUDE, 'agents', f));
  const fm = frontmatter(text);
  add({ id: `harness:agent:${f}`, hub: 'harness', group: 'Agents', title: fm.name ?? f, desc: fm.description ?? '', facts: [['Model', fm.model ?? 'default'], ['Tools', fm.tools ?? 'all']] });
}
for (const f of list(join(CLAUDE, 'output-styles')).filter((x) => x.endsWith('.md'))) {
  const text = read(join(CLAUDE, 'output-styles', f));
  const name = f.replace(/\.md$/, '');
  add({ id: `harness:style:${f}`, hub: 'harness', group: 'Output styles', title: name, desc: frontmatter(text).description ?? firstPara(text), badges: settings.outputStyle === name ? ['Active'] : [] });
}
for (const [event, entries] of Object.entries(settings.hooks ?? {})) {
  entries.forEach((e, i) => (e.hooks ?? []).forEach((hk, j) => add({
    id: `harness:hook:${event}:${i}:${j}`, hub: 'harness', group: 'Hooks',
    title: (hk.command ?? hk.type ?? event).split('/').pop(), desc: hk.command ?? '',
    facts: [['Event', event], ['Matcher', e.matcher ?? 'all']],
  })));
}

const domainOf = (u) => { try { return new URL(u).hostname.split('.').slice(-2).join('.'); } catch { return ''; } };

if (args.includes('--offline')) notes.push('Connectors not checked (--offline).');
else {
  const out = run('claude', ['mcp', 'list'], 40000);
  const found = [...out.matchAll(/^(.+?): (.+) - (.+)$/gm)];
  if (!found.length) notes.push('`claude mcp list` returned nothing, so connectors are missing.');
  for (const [, raw, url, status] of found) {
    const label = status.replace(/^[^\w]+/, '');
    const group = /connected/i.test(label) && !/needs|fail/i.test(label) ? 'Connected' : /needs auth/i.test(label) ? 'Needs authentication' : 'Other';
    const claudeAi = raw.startsWith('claude.ai ');
    const domain = claudeAi && /(^|\.)anthropic\.com$/.test(domainOf(url)) ? 'claude.ai' : domainOf(url);
    add({ id: `conn:mcp:${raw}`, hub: 'conn', group, title: raw.replace(/^claude\.ai /, ''), desc: label, domain, facts: [['Source', claudeAi ? 'claude.ai connector' : 'MCP server'], ['URL', url]] });
  }
}
const plugins = json(join(CLAUDE, 'plugins/installed_plugins.json')).plugins ?? {};
for (const [key, installs] of Object.entries(plugins)) {
  const on = settings.enabledPlugins?.[key] === true;
  const homepage = json(join(installs[0]?.installPath ?? '', '.claude-plugin/plugin.json')).homepage ?? '';
  add({ id: `conn:plugin:${key}`, hub: 'conn', group: on ? 'Plugins (enabled)' : 'Plugins (disabled)', title: key.split('@')[0], desc: key, domain: domainOf(homepage), facts: [['Version', installs[0]?.version ?? '?'], ['Scope', installs[0]?.scope ?? '?'], ...(homepage ? [['Homepage', homepage]] : [])] });
}

// Icons sit in a cache outside the repo, so rebuilds do not refetch and --offline still shows them.
const iconCache = join(CLAUDE, 'aios-map-icons.json');
const icons = json(iconCache);
async function fetchIcon(domain) {
  const get = (u) => fetch(u, { signal: AbortSignal.timeout(4000) });
  let base = `https://${domain}/`;
  let hrefs = [];
  try {
    const page = await get(base);
    base = page.url;
    hrefs = [...(await page.text()).slice(0, 200000).matchAll(/<link\b[^>]*>/gi)].map((m) => m[0])
      .filter((t) => /rel=["'][^"']*icon/i.test(t) && !/mask-icon/i.test(t)).map((t) => t.match(/href=["']([^"']+)["']/i)?.[1]).filter(Boolean);
  } catch {}
  for (const href of [...hrefs, '/favicon.ico']) {
    try {
      const res = await get(new URL(href, base));
      const type = res.headers.get('content-type')?.split(';')[0] ?? '';
      const buf = Buffer.from(await res.arrayBuffer());
      if (res.ok && type.startsWith('image/') && buf.length < 100_000) return `data:${type};base64,${buf.toString('base64')}`;
    } catch {}
  }
  return null;
}
const missing = [...new Set(nodes.map((n) => n.domain).filter((d) => d && !icons[d]))];
if (!args.includes('--offline')) {
  const got = await Promise.all(missing.map(fetchIcon));
  missing.forEach((d, i) => { if (got[i]) icons[d] = got[i]; });
  if (got.some(Boolean)) writeFileSync(iconCache, JSON.stringify(icons));
}
for (const n of nodes) if (n.domain) { n.icon = icons[n.domain] ?? null; n.facts.push(['Site', `https://${n.domain}`]); }

const projects = join(CLAUDE, 'projects');
for (const dir of list(projects).sort()) {
  const label = dir.replace(/^-Users-[^-]+/, '').replace(/^-+/, '') || dir;
  for (const f of list(join(projects, dir, 'memory')).filter((x) => x.endsWith('.md') && x !== 'MEMORY.md')) {
    const text = read(join(projects, dir, 'memory', f));
    const fm = frontmatter(text);
    const n = { id: `memory:${dir}:${f}`, hub: 'memory', group: label, title: fm.name ?? f, desc: fm.description ?? '', facts: [['Type', fm.type ?? 'unknown']], lines: [clip(body(text).trim(), 600)] };
    add(n);
    if (fm.type === 'user') add({ ...n, id: `me:memory:${dir}:${f}`, hub: 'me', group: 'From memory' });
  }
}

const data = { built: new Date().toISOString(), hubs, nodes, notes };
const payload = JSON.stringify(data).replace(/</g, '\\u003c');
const html = TEMPLATE().replace('/*DATA*/', () => payload);
writeFileSync(OUT, html);
console.log(`Wrote ${OUT}: ${hubs.map((h) => `${h.title} ${nodes.filter((n) => n.hub === h.id).length}`).join(', ')}`);
if (!args.includes('--no-open') && process.platform === 'darwin') run('open', [OUT]);

function TEMPLATE() {
  return String.raw`<!doctype html>
<html lang="en">
<head>
<script>try{var t=localStorage.getItem('aios-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AIOS map</title>
<style>
/* Tokens copied from @tonylxm/tactile v0.1.4. The registry is React and Tailwind, this page is plain HTML, so keep them in sync by hand. */
:root{--ease-out:cubic-bezier(.23,1,.32,1);--ease-slide:cubic-bezier(.32,.72,0,1);--ease-spring:ease-out;--duration-press:140ms;--duration-release:200ms;--duration-fast:150ms;--duration-slide:280ms;--press-scale:.97;--raised-highlight:inset 0 1px 0 rgb(255 255 255/.2);--raised-highlight-pressed:inset 0 1px 0 rgb(255 255 255/0);--raised-shadow:0 1px 1px rgb(0 0 0/.1),0 2px 4px -1px rgb(0 0 0/.14);--raised-shadow-pressed:0 0 0 rgb(0 0 0/.1),0 1px 1px -1px rgb(0 0 0/.1)}
@supports (transition-timing-function:linear(0,1)){:root{--ease-spring:linear(0,.22 8%,.72 20%,1.04 34%,1.07 40%,.98 56%,1.01 72%,1)}}
:root{color-scheme:light dark;--sun-s:1;--sun-r:0deg;--moon-s:0;--moon-r:90deg;--bg:oklch(97.5% .008 85);--surface:oklch(99% .004 85);--ink:oklch(24% .02 60);--muted:oklch(46% .02 60);--line:oklch(84% .012 80);--accent:oklch(50% .14 35);accent-color:var(--accent);scrollbar-color:var(--line) transparent}
/* Follows the system until the header toggle sets data-theme (same model as Milly). The dark tokens appear twice because CSS cannot share them across a media query and an attribute. */
:root[data-theme=light]{color-scheme:light}
:root[data-theme=dark]{color-scheme:dark;--bg:oklch(19% .012 60);--surface:oklch(24% .014 60);--ink:oklch(93% .01 80);--muted:oklch(72% .015 80);--line:oklch(36% .015 70);--accent:oklch(76% .13 55);--raised-highlight:inset 0 1px 0 rgb(255 255 255/.08);--raised-shadow:0 1px 1px rgb(0 0 0/.4),0 2px 6px -1px rgb(0 0 0/.5);--raised-shadow-pressed:0 0 0 rgb(0 0 0/.4),0 1px 1px -1px rgb(0 0 0/.4);--sun-s:0;--sun-r:-90deg;--moon-s:1;--moon-r:0deg}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:oklch(19% .012 60);--surface:oklch(24% .014 60);--ink:oklch(93% .01 80);--muted:oklch(72% .015 80);--line:oklch(36% .015 70);--accent:oklch(76% .13 55);--raised-highlight:inset 0 1px 0 rgb(255 255 255/.08);--raised-shadow:0 1px 1px rgb(0 0 0/.4),0 2px 6px -1px rgb(0 0 0/.5);--raised-shadow-pressed:0 0 0 rgb(0 0 0/.4),0 1px 1px -1px rgb(0 0 0/.4);--sun-s:0;--sun-r:-90deg;--moon-s:1;--moon-r:0deg}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
::selection{background:color-mix(in oklch,var(--accent) 30%,transparent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button{font:inherit;color:inherit;cursor:pointer}
h1,h2,h3{text-wrap:balance;margin:0;line-height:1.2}
header{padding:0 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg);z-index:2}
.bar{display:flex;gap:12px;align-items:center;padding:12px 0}
#tabs{position:relative;display:flex;gap:4px;overflow-x:auto;padding:0 0 8px;scrollbar-width:none}
#tabs[hidden]{display:none}
.tab{position:relative;z-index:1;border:0;background:none;color:var(--muted);min-height:44px;padding:0 14px;border-radius:4px;white-space:nowrap}
.tab[aria-current=page]{color:var(--ink)}
.pill{position:absolute;left:0;top:0;height:44px;width:var(--w,0);transform:translateX(var(--x,0));border-radius:4px;background:var(--surface);border:1px solid var(--line);opacity:0}
.pill.on{opacity:1}
.brand{border:0;background:none;font-weight:700;font-size:16px;padding:8px 4px;min-height:44px}
.search{flex:1;min-width:0;max-width:420px;margin-left:auto;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:4px;background:var(--surface);color:var(--ink);font:inherit}
main{max-width:1100px;margin:0 auto;padding:20px 16px 120px}
.top{display:flex;align-items:center;gap:12px;margin-bottom:20px}
.count{color:var(--muted)}
.stage{position:relative;aspect-ratio:16/10;min-height:460px}
.stage svg{position:absolute;inset:0;width:100%;height:100%}
.stage line{stroke:var(--muted);stroke-width:1.2;stroke-dasharray:4 4;vector-effect:non-scaling-stroke;opacity:.5}
.stage line.on{stroke:var(--accent);opacity:1}
.center,.hub{position:absolute;left:var(--x);top:var(--y);transform:translate(-50%,calc(-50% + var(--lift,0px)));text-align:center;border:1px solid var(--line);border-radius:6px;padding:18px 20px}
.center{--x:50%;--y:50%;background:var(--surface);width:190px}
.center h1{font-size:28px}
.center p{margin:4px 0 0;color:var(--muted);font-size:13px}
.hub{width:210px;background:color-mix(in oklch,var(--surface),oklch(70% .13 var(--h)) 24%);border-color:color-mix(in oklch,var(--line),oklch(60% .13 var(--h)) 40%)}
.hub b{display:block;font-size:17px}
.hub .n{display:block;font-size:26px;font-weight:700;margin:2px 0}
.hub small{display:block;color:var(--muted);line-height:1.35}
.hub:hover,.hub:focus-visible{--lift:-4px}
.group{margin:0 0 24px}
.group h2{font-size:14px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px}
.chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
.chip{display:flex;gap:10px;align-items:flex-start;text-align:left;border:1px solid var(--line);background:var(--surface);border-radius:4px;padding:10px 12px;min-height:44px;overflow-wrap:anywhere}
.chip .txt{min-width:0}
.ico{flex:none;width:20px;height:20px;border-radius:4px;object-fit:contain;margin-top:1px}
img.ico{background:oklch(97% 0 0);padding:2px}
.ico.lg{width:32px;height:32px;border-radius:4px;margin:0}
.mono{display:grid;place-items:center;font-size:12px;font-weight:700;background:color-mix(in oklch,var(--surface),oklch(70% .13 var(--h)) 40%)}
.ttl{display:flex;gap:10px;align-items:center;margin:4px 0 8px}
.ttl h2{margin:0}
.phead{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.acts{display:flex;gap:2px;margin:-8px -10px 0 0;flex:none}
.icon-btn{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:4px;background:none;color:var(--muted);flex:none}
.icon-btn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.icon-btn[aria-pressed=true]#pin{color:var(--accent)}
.icon-btn[aria-pressed=true]#pin svg{fill:color-mix(in oklch,currentColor 25%,transparent)}
@media(hover:hover) and (pointer:fine){.icon-btn:hover{color:var(--ink);background:color-mix(in oklch,var(--surface),var(--ink) 8%)}}
.swap{position:relative;width:18px;height:18px}
.swap .i{position:absolute;inset:0;display:grid;place-items:center}
.swap .sun{transform:scale(var(--sun-s)) rotate(var(--sun-r))}
.swap .moon{transform:scale(var(--moon-s)) rotate(var(--moon-r))}
.chip:hover{border-color:var(--accent)}
.chip small{display:block;color:var(--muted);margin-top:2px}
.chip.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.empty{color:var(--muted)}
#panel{position:fixed;z-index:4;top:0;right:0;bottom:0;width:min(420px,100%);background:var(--surface);border-left:1px solid var(--line);padding:20px;overflow:auto;box-shadow:-8px 0 32px oklch(0% 0 0/.12)}
#panel[hidden],#tray[hidden]{display:none}
#panel h2{font-size:22px;overflow-wrap:anywhere}
#panel .kind{color:var(--muted);font-size:13px}
#panel a{color:var(--accent);text-underline-offset:3px;overflow-wrap:anywhere}
#panel h3{font-size:13px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin:18px 0 6px}
#panel ul{margin:0;padding-left:18px}
#panel li{margin:2px 0}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:12px 0}
dt{color:var(--muted)}
dd{margin:0;overflow-wrap:anywhere}
.badge{display:inline-block;border:1px solid var(--accent);color:var(--accent);border-radius:4px;padding:1px 10px;font-size:12px;margin:0 6px 6px 0}
.btn{border:1px solid var(--line);background:var(--bg);border-radius:4px;min-height:44px;padding:0 14px;box-shadow:var(--raised-highlight),var(--raised-shadow)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--bg)}
.btn:active{background:color-mix(in oklch,var(--bg),black 7%);box-shadow:var(--raised-highlight-pressed),var(--raised-shadow-pressed)}
.btn.primary:active{background:color-mix(in oklch,var(--accent),black 12%)}
@media(hover:hover) and (pointer:fine){.btn:hover{background:color-mix(in oklch,var(--bg),var(--ink) 5%)}.btn.primary:hover{background:color-mix(in oklch,var(--accent),black 6%)}.tab:hover{color:var(--ink)}}
.link{border:0;background:none;color:var(--accent);text-decoration:underline;text-underline-offset:3px;padding:4px 0;min-height:32px;text-align:left}
#tray{position:fixed;z-index:3;left:0;right:0;bottom:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 16px;background:var(--surface);border-top:1px solid var(--line)}

.wrap{display:contents}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
th{color:var(--muted);font-weight:600;width:20%}
footer{max-width:1100px;margin:0 auto;padding:0 16px 24px;color:var(--muted);font-size:13px}
@media(min-width:720px){body.has-panel{padding-right:420px}body.has-panel #tray{right:420px}}
@media(max-width:719px){
.stage{aspect-ratio:auto;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.stage svg{display:none}
.center,.hub{position:static;transform:none;width:auto}
.center{grid-column:1/-1}
.hub{text-align:left;min-height:44px}
#panel{top:auto;left:0;width:100%;max-height:78vh;border-left:0;border-top:1px solid var(--line);border-radius:6px 6px 0 0}
.chips{grid-template-columns:1fr}
.link{min-height:44px}
}
@media(prefers-reduced-motion:no-preference){
.hub,.center{transition:transform .18s var(--ease-out),border-color .18s}
.btn{transition:transform var(--duration-release) var(--ease-spring),box-shadow var(--duration-release) var(--ease-out),background-color var(--duration-fast) var(--ease-out)}
.btn:active{transform:scale(var(--press-scale)) translateY(1px);transition-duration:var(--duration-press)}
.tab{transition:transform var(--duration-release) var(--ease-spring),color var(--duration-fast)}
.swap .i{transition:transform 200ms cubic-bezier(.2,.8,.2,1)}
.icon-btn:active{transform:scale(.92)}
.tab:active{transform:scale(.96)}
.pill{transition:transform var(--duration-slide) var(--ease-slide),width var(--duration-slide) var(--ease-slide),opacity var(--duration-fast)}
.pill.jump{transition:none}
.stage line{transition:stroke .18s,opacity .18s}
.chip{transition:border-color .15s}
main.enter>*{animation:rise .22s ease-out}
#panel{animation:slide .2s ease-out}
@keyframes rise{from{opacity:0;transform:translateY(6px)}}
@keyframes slide{from{opacity:0;transform:translateX(24px)}}
#panel.closing{animation:slide-out .15s ease-in forwards}
@keyframes slide-out{to{opacity:0;transform:translateX(24px)}}
@media(max-width:719px){#panel{animation-name:sheet}#panel.closing{animation-name:sheet-out}@keyframes sheet{from{opacity:0;transform:translateY(24px)}}@keyframes sheet-out{to{opacity:0;transform:translateY(24px)}}}
}
</style>
</head>
<body>
<header>
  <div class="bar">
    <button class="brand" id="home" type="button">AIOS map</button>
    <input class="search" id="q" type="search" placeholder="Search ( / )" aria-label="Search everything">
    <button class="icon-btn" id="theme" type="button" aria-label="Dark theme" title="Dark theme" aria-pressed="false"><span class="swap"><span class="i sun"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg></span><span class="i moon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg></span></span></button>
  </div>
  <nav id="tabs" aria-label="Sections" hidden></nav>
</header>
<main id="main"></main>
<footer id="foot"></footer>
<aside id="panel" role="region" aria-label="Details" hidden></aside>
<div id="tray" hidden></div>
<script id="data" type="application/json">/*DATA*/</script>
<script>
(function () {
  var D = JSON.parse(document.getElementById('data').textContent);
  var byId = Object.create(null), hubById = Object.create(null);
  D.nodes.forEach(function (n) { byId[n.id] = n; });
  D.hubs.forEach(function (x) { hubById[x.id] = x; });
  var S = { q: '', open: null, pins: [], cmp: false };
  var NS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };

  function h(tag, a) {
    var e = document.createElement(tag);
    Object.keys(a || {}).forEach(function (k) {
      var v = a[k];
      if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    });
    [].slice.call(arguments, 2).flat(Infinity).forEach(function (c) {
      if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    });
    return e;
  }
  var count = function (hub) { return D.nodes.filter(function (n) { return n.hub === hub; }).length; };
  var titles = function (ids) { return ids.map(function (i) { return byId[i].title; }).join(', ') || 'none'; };

  function icon(n, size) {
    if (n.icon) return h('img', { class: 'ico ' + size, src: n.icon, alt: '' });
    if (n.hub !== 'conn') return null;
    var hue = 0;
    for (var i = 0; i < n.title.length; i++) hue = (hue * 31 + n.title.charCodeAt(i)) % 360;
    return h('span', { class: 'ico mono ' + size, style: '--h:' + hue, 'aria-hidden': 'true' }, n.title.charAt(0).toUpperCase());
  }

  function chip(n) {
    return h('button', { class: 'chip' + (S.open === n.id ? ' on' : ''), type: 'button', 'data-id': n.id, onclick: function () { openNode(n.id); } },
      icon(n, ''), h('span', { class: 'txt' }, n.title, n.desc ? h('small', {}, n.desc.length > 90 ? n.desc.slice(0, 89) + '…' : n.desc) : null));
  }

  function groups(ns) {
    var order = [], map = {};
    ns.forEach(function (n) { if (!map[n.group]) { map[n.group] = []; order.push(n.group); } map[n.group].push(n); });
    return order.map(function (g) {
      return h('section', { class: 'group' }, h('h2', {}, g + ' (' + map[g].length + ')'), h('div', { class: 'chips' }, map[g].map(chip)));
    });
  }

  function overview() {
    var stage = h('div', { class: 'stage' });
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    stage.append(svg);
    stage.append(h('div', { class: 'center' }, h('h1', {}, 'AIOS'), h('p', {}, D.nodes.length + ' things, built from disk')));
    D.hubs.forEach(function (hb, i) {
      var a = (-90 + i * 360 / D.hubs.length) * Math.PI / 180;
      var x = 50 + 37 * Math.cos(a), y = 50 + 38 * Math.sin(a);
      var ln = document.createElementNS(NS, 'line');
      Object.entries({ x1: 50, y1: 50, x2: x, y2: y }).forEach(function (kv) { ln.setAttribute(kv[0], kv[1]); });
      svg.append(ln);
      var on = function () { ln.classList.add('on'); }, off = function () { ln.classList.remove('on'); };
      stage.append(h('button', {
        class: 'hub', type: 'button', style: '--x:' + x + '%;--y:' + y + '%;--h:' + hb.hue, 'aria-label': hb.title + ', ' + count(hb.id) + ' items',
        onclick: function () { go(hb.id); }, onmouseenter: on, onmouseleave: off, onfocus: on, onblur: off
      }, h('b', {}, hb.title), h('span', { class: 'n' }, String(count(hb.id))), h('small', {}, hb.blurb)));
    });
    return stage;
  }

  function hubView(id) {
    var hb = hubById[id], ns = D.nodes.filter(function (n) { return n.hub === id; });
    return h('div', {}, h('div', { class: 'top' }, h('h1', {}, hb.title), h('span', { class: 'count' }, String(ns.length))),
      ns.length ? groups(ns) : h('p', { class: 'empty' }, 'Nothing found for this hub.'));
  }

  function results() {
    var q = S.q.toLowerCase();
    var ns = D.nodes.filter(function (n) { return (n.title + ' ' + n.desc + ' ' + n.group + ' ' + n.lines.join(' ')).toLowerCase().indexOf(q) >= 0; });
    return h('div', {}, h('div', { class: 'top' }, h('h1', {}, 'Search'), h('span', { class: 'count' }, ns.length + ' matches')),
      D.hubs.map(function (hb) {
        var m = ns.filter(function (n) { return n.hub === hb.id; });
        return m.length ? h('section', { class: 'group' }, h('h2', {}, hb.title + ' (' + m.length + ')'), h('div', { class: 'chips' }, m.map(chip))) : null;
      }), ns.length ? null : h('p', { class: 'empty' }, 'No matches.'));
  }

  function compare() {
    var a = byId[S.pins[0]], b = byId[S.pins[1]];
    var both = function (k) { return a[k].filter(function (x) { return b[k].indexOf(x) >= 0; }); };
    var keys = [];
    a.facts.concat(b.facts).forEach(function (f) { if (keys.indexOf(f[0]) < 0) keys.push(f[0]); });
    var fact = function (n, k) { var f = n.facts.filter(function (x) { return x[0] === k; })[0]; return f ? f[1] : '-'; };
    var row = function (l, x, y) { return h('tr', {}, h('th', {}, l), h('td', {}, x), h('td', {}, y)); };
    return h('div', {}, h('div', { class: 'top' }, h('h1', {}, 'Compare')),
      h('table', {}, h('tr', {}, h('th', {}), h('th', {}, a.title), h('th', {}, b.title)),
        row('Where', hubById[a.hub].title, hubById[b.hub].title),
        row('Description', a.desc || '-', b.desc || '-'),
        keys.map(function (k) { return row(k, fact(a, k), fact(b, k)); }),
        row('Calls', titles(a.calls), titles(b.calls)),
        row('Called by', titles(a.by), titles(b.by)),
        row('Both call', titles(both('calls')), ''),
        row('Both called by', titles(both('by')), '')));
  }

  function render() {
    var hub = hubById[location.hash.slice(1)] ? location.hash.slice(1) : '';
    var m = $('main');
    var view = S.q ? 'results' : S.cmp && S.pins.length === 2 ? 'compare' : hub || 'overview';
    // Animate only on a view change: search re-renders on every keystroke.
    m.classList.toggle('enter', m.dataset.view !== view);
    m.dataset.view = view;
    m.replaceChildren(view === 'results' ? results() : view === 'compare' ? compare() : hub ? hubView(hub) : overview());
    renderTabs(view);
    var f = $('foot');
    f.replaceChildren(h('span', {}, 'Built ' + new Date(D.built).toLocaleString() + '. Regenerate: node harness/map/build.mjs. '), D.notes.join(' '));
    renderTray();
  }

  function renderTabs(view) {
    var nav = $('tabs');
    if (!nav.children.length) {
      nav.append(h('span', { class: 'pill', 'aria-hidden': 'true' }));
      D.hubs.forEach(function (hb) { nav.append(h('button', { class: 'tab', type: 'button', 'data-hub': hb.id, onclick: function () { go(hb.id); } }, hb.title)); });
    }
    var wasHidden = nav.hidden, pill = nav.querySelector('.pill'), active = null;
    nav.hidden = view === 'overview';
    nav.querySelectorAll('.tab').forEach(function (t) {
      var on = t.getAttribute('data-hub') === view;
      if (on) { t.setAttribute('aria-current', 'page'); active = t; } else t.removeAttribute('aria-current');
    });
    pill.classList.toggle('jump', wasHidden);
    pill.classList.toggle('on', !!active);
    if (active) {
      pill.style.setProperty('--x', active.offsetLeft + 'px');
      pill.style.setProperty('--w', active.offsetWidth + 'px');
      active.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
    if (wasHidden) requestAnimationFrame(function () { pill.classList.remove('jump'); });
  }

  function renderTray() {
    var t = $('tray');
    t.hidden = !S.pins.length;
    t.replaceChildren(h('div', { class: 'wrap' }, h('span', {}, 'Compare:'), S.pins.map(function (id) {
      return h('button', { class: 'btn', type: 'button', 'aria-label': 'Remove ' + byId[id].title, onclick: function () { togglePin(id); } }, byId[id].title + ' ×');
    }), S.pins.length === 2 ? h('button', { class: 'btn primary', type: 'button', onclick: function () { S.cmp = true; closePanel(); render(); } }, 'Compare') : h('span', { class: 'count' }, 'pick one more')));
  }

  function list(title, ids) {
    return ids.length ? [h('h3', {}, title), h('div', {}, ids.map(function (i) {
      return h('div', {}, h('button', { class: 'link', type: 'button', onclick: function () { openNode(i); } }, byId[i].title));
    }))] : [];
  }

  var PIN = '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
  var X = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
  // Static path strings only, never node data.
  function iconBtn(id, label, paths, onclick, pressed) {
    var b = h('button', { class: 'icon-btn', type: 'button', id: id, 'aria-label': label, title: label, 'aria-pressed': pressed === undefined ? null : String(pressed), onclick: onclick });
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths + '</svg>';
    return b;
  }
  function togglePinFor(id) { return function () { togglePin(id); }; }

  // Only http(s) URLs become links, built as DOM nodes so page text is never parsed as HTML.
  function linkify(text) {
    return String(text).split(/(https?:\/\/[^\s<>"')]+)/).map(function (part, i) {
      if (i % 2 === 0) return part;
      var url = part.replace(/[.,;:!?]+$/, ''), tail = part.slice(url.length);
      return [h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url), tail];
    });
  }

  function renderPanel() {
    var p = $('panel'), n = byId[S.open];
    document.body.classList.toggle('has-panel', !!n);
    clearTimeout(p.timer);
    p.classList.remove('closing');
    if (!n) {
      if (p.hidden) return;
      var hide = function () { p.hidden = true; p.classList.remove('closing'); p.replaceChildren(); };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide();
      else { p.classList.add('closing'); p.timer = setTimeout(hide, 160); }
      return;
    }
    p.hidden = false;
    var pinned = S.pins.indexOf(n.id) >= 0;
    p.replaceChildren(h('div', { class: 'wrap' },
      h('div', { class: 'phead' },
        h('div', {},
          h('div', { class: 'kind' }, hubById[n.hub].title + (n.group === hubById[n.hub].title ? '' : ' · ' + n.group)),
          h('div', { class: 'ttl' }, icon(n, 'lg'), h('h2', {}, n.title))),
        h('div', { class: 'acts' },
          iconBtn('pin', pinned ? 'Unpin from compare' : 'Pin to compare', PIN, togglePinFor(n.id), pinned),
          iconBtn('close', 'Close', X, closePanel))),
      n.badges.map(function (b) { return h('span', { class: 'badge' }, b); }),
      n.desc ? h('p', {}, linkify(n.desc)) : null,
      n.facts.length ? h('dl', {}, n.facts.map(function (f) { return [h('dt', {}, f[0]), h('dd', {}, linkify(f[1]))]; })) : null,
      n.lines.length ? [h('h3', {}, 'Contents'), h('ul', {}, n.lines.map(function (l) { return h('li', {}, linkify(l)); }))] : null,
      list('Calls', n.calls), list('Called by', n.by)));
  }

  // Panel changes only mark the selected chip: re-rendering main would replay its entrance animation.
  function markOn() {
    document.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-id') === S.open); });
  }
  // The page stays live behind the panel, so picking another chip switches it in one click.
  function openNode(id) {
    var wasOpen = !!S.open;
    S.open = id; renderPanel(); markOn();
    if (!wasOpen) $('close').focus();
  }
  function closePanel(skipFocus) {
    var id = S.open;
    S.open = null; renderPanel(); markOn();
    var el = id && [].slice.call(document.querySelectorAll('.chip')).filter(function (c) { return c.getAttribute('data-id') === id; })[0];
    if (el && skipFocus !== true) el.focus();
  }
  function togglePin(id) {
    var i = S.pins.indexOf(id), wasCmp = S.cmp;
    if (i >= 0) S.pins.splice(i, 1); else if (S.pins.length < 2) S.pins.push(id); else S.pins = [S.pins[1], id];
    if (S.pins.length < 2) S.cmp = false;
    var pinFocus = document.activeElement && document.activeElement.id === 'pin';
    renderPanel(); renderTray();
    if (pinFocus && $('pin')) $('pin').focus();
    if (wasCmp) render();
  }
  // A changed hash re-renders through hashchange; an unchanged one needs the explicit render.
  function go(hub) {
    S.cmp = false; S.q = ''; $('q').value = '';
    S.open = null; renderPanel();
    if (location.hash.slice(1) === hub) render(); else location.hash = hub;
  }

  var DARK = '(prefers-color-scheme: dark)';
  function effectiveDark() { var t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia(DARK).matches; }
  function syncTheme() { $('theme').setAttribute('aria-pressed', String(effectiveDark())); }
  $('theme').addEventListener('click', function () {
    var next = effectiveDark() ? 'light' : 'dark';
    var swap = function () {
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('aios-theme', next); } catch (e) {}
      syncTheme();
    };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // A second click mid-transition skips the first, which rejects its promises; the swap still runs.
      var vt = document.startViewTransition(swap);
      vt.ready.catch(function () {}); vt.finished.catch(function () {});
    } else swap();
  });
  matchMedia(DARK).addEventListener('change', syncTheme);
  syncTheme();

  $('home').addEventListener('click', function () { go(''); });
  document.addEventListener('click', function (e) {
    if (S.open && !e.target.closest('#panel, .chip, #tray, header')) closePanel(true);
  });
  $('q').addEventListener('input', function (e) { S.q = e.target.value.trim(); render(); });
  window.addEventListener('hashchange', render);
  document.addEventListener('keydown', function (e) {
    var typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (e.key === '/' && !typing) { e.preventDefault(); $('q').focus(); }
    else if (e.key === 'Escape') {
      if (S.open) closePanel();
      else if (S.q) { S.q = ''; $('q').value = ''; render(); }
      else if (S.cmp) { S.cmp = false; render(); }
      else if (location.hash.length > 1) go('');
    }
  });
  render();
})();
</script>
</body>
</html>
`;
}
