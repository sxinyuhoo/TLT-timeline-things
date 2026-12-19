/**
 * MCP 活的检查：拿**真库 + 真 main.js**在 jsdom 里跑一遍 onload，开起 MCP 服务，
 * 再用 fetch 打真协议（initialize / tools/list / tools/call）。
 *
 * 跑法：node tools/mcp-live-check.mjs "<库目录>" [端口]
 * 例：  node tools/mcp-live-check.mjs "/Users/sean/.../Ideaverse Lite 1.5"
 *
 * 只读：不动库里的任何文件（saveData 被换成空操作），服务跑完就停。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import Module from "node:module";
import esbuild from "esbuild";
import { JSDOM } from "jsdom";

const VAULT = process.argv[2];
if (!VAULT) { console.error("用法：node tools/mcp-live-check.mjs \"<库目录>\" [端口]"); process.exit(2); }
const PORT = Number(process.argv[3]) || (28600 + Math.floor(Math.random() * 900));
const PLUGIN_DIR = path.join(VAULT, ".obsidian/plugins/tlt-timeline-things");
const require_ = createRequire(import.meta.url);

let bad = 0;
const ok = (msg) => console.log(`  ✓ ${msg}`);
const no = (msg) => { bad++; console.error(`  ✗ ${msg}`); };

/* ---------- 1) DOM ---------- */
const dom = new JSDOM(`<!doctype html><html><body class="theme-dark"></body></html>`, { pretendToBeVisual: true, url: "app://obsidian.md/index.html" });
const w = dom.window;
const g = globalThis;
g.window = w; g.document = w.document;
g.HTMLElement = w.HTMLElement; g.Element = w.Element; g.Node = w.Node;
g.MouseEvent = w.MouseEvent; g.KeyboardEvent = w.KeyboardEvent; g.Event = w.Event;
g.getComputedStyle = w.getComputedStyle; g.DOMParser = w.DOMParser;
g.HTMLInputElement = w.HTMLInputElement; g.HTMLSelectElement = w.HTMLSelectElement; g.HTMLTextAreaElement = w.HTMLTextAreaElement;
g.Node.prototype.instanceOf = function (ctor) { return this instanceof ctor; };
g.createEl = (tag, o = {}) => { const e = w.document.createElement(tag); if (typeof o === "string") e.className = o; else { if (o.cls) e.className = o.cls; if (o.text) e.textContent = o.text; } return e; };
g.createDiv = (o) => g.createEl("div", o);
g.createSpan = (o) => g.createEl("span", o);
g.createSvg = (t) => w.document.createElementNS("http://www.w3.org/2000/svg", t);
w.moment = { locale: () => "zh-cn" };
const EP = w.Element.prototype;
EP.empty = function () { while (this.firstChild) this.removeChild(this.firstChild); return this; };
EP.addClass = function (...c) { c.forEach((x) => this.classList.add(x)); };
EP.removeClass = function (...c) { c.forEach((x) => this.classList.remove(x)); };
EP.toggleClass = function (c, on) { this.classList.toggle(c, on); };
EP.createEl = function (tag, o = {}) { const e = w.document.createElement(tag); if (o.text) e.textContent = o.text; if (o.cls) e.className = o.cls; this.appendChild(e); return e; };
EP.createDiv = function (o) { return this.createEl("div", typeof o === "string" ? { cls: o } : o); };
EP.createSpan = function (o) { return this.createEl("span", typeof o === "string" ? { cls: o } : o); };
EP.setCssProps = function () {};
EP.setText = function (t) { this.textContent = t; };

/* ---------- 2) obsidian 桩件 ---------- */
await esbuild.build({
  entryPoints: ["test/obsidian-stub.ts"], bundle: true, format: "cjs", platform: "node",
  outfile: "/tmp/obs-stub.cjs", logLevel: "error",
});
const stub = require_("/tmp/obs-stub.cjs");
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === "obsidian") return stub;
  return origLoad.apply(this, [req, ...rest]);
};

/* ---------- 3) fs 撑起来的库 ---------- */
const root = path.resolve(VAULT);
const files = new Map();
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (p.includes("70-生活/diary") || p.endsWith("/diary")) continue;   // 隐私：日记一律不读
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".md")) files.set(path.relative(root, p), fs.readFileSync(p, "utf8"));
  }
})(root);
const settings = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "data.json"), "utf8"));

const TFile = stub.TFile;
const vault = {
  getMarkdownFiles: () => [...files.keys()].map((p) => new TFile(p)),
  getAbstractFileByPath: (p) => (files.has(p) ? new TFile(p) : null),
  cachedRead: async (f) => files.get(f.path) ?? "",
  read: async (f) => files.get(f.path) ?? "",
  create: async (p, c) => { files.set(p, c); return new TFile(p); },
  createFolder: async () => {},
  modify: async () => {},
  adapter: { exists: async (p) => files.has(p), read: async (p) => files.get(p) ?? "", write: async (p, c) => { files.set(p, c); }, mkdir: async () => {}, remove: async () => {} },
  on: () => ({}), off: () => {},
};
/** 真库里 frontmatter 是有内容的（角色/产能/技能），这里按真文件解析，别给空对象 */
const fmOf = (path) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(files.get(path) || "");
  if (!m) return {};
  const out = {};
  for (const ln of m[1].split("\n")) {
    const i = ln.indexOf(":");
    if (i < 0) continue;
    const k = ln.slice(0, i).trim();
    const v = ln.slice(i + 1).trim();
    if (v.startsWith("[") && v.endsWith("]")) out[k] = v.slice(1, -1).split(",").map((x) => x.trim()).filter(Boolean);
    else out[k] = v === "true" ? true : v === "false" ? false : v;
  }
  return out;
};

const app = {
  vault,
  metadataCache: { getFileCache: (f) => ({ frontmatter: fmOf(f?.path || "") }) },
  workspace: { getLeavesOfType: () => [], getLeaf: () => ({ setViewState: async () => {} }), on: () => ({}), onLayoutReady: (cb) => cb() },
  fileManager: { renameFile: async () => {} },
};

/* ---------- 4) 真 main.js + onload ---------- */
const mod = require_(path.join(PLUGIN_DIR, "main.js"));
const PluginClass = mod.default ?? mod;
const realManifest = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "manifest.json"), "utf8"));
const inst = new PluginClass(app, { ...realManifest, dir: PLUGIN_DIR });
inst.loadData = async () => settings;
inst.saveData = async () => {};                     // 只读：绝不改库里的文件
await inst.onload();
ok(`onload 完成：任务 ${inst.store?.tasks?.length} / 源 ${inst.store?.feeds?.length} / 人员 ${inst.store?.staff?.length}（插件 ${realManifest.version}）`);

/* ---------- 5) 开服务 + 打协议 ---------- */
const TOKEN = "live-" + Math.random().toString(16).slice(2);
inst.settings.mcpEnabled = true;
inst.settings.mcpToken = TOKEN;
inst.settings.mcpPort = PORT;
inst.settings.mcpBind = "local";
const err = await inst.mcpApply(true);
if (err) no(`服务起不来：${err}`); else ok(`MCP 服务已起：${inst.mcpState().url}`);

const base = inst.mcpState().url;
const rpc = async (method, params, opt = {}) => {
  const res = await fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${opt.token ?? TOKEN}`, ...(opt.origin ? { Origin: opt.origin } : {}) },
    body: opt.raw ?? JSON.stringify({ jsonrpc: "2.0", ...(opt.notify ? {} : { id: 1 }), method, params }),
  });
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { /* 留着 null */ }
  return { status: res.status, json, text };
};
const call = async (name, args) => {
  const r = await rpc("tools/call", { name, arguments: args });
  const c = r.json?.result?.content?.[0];
  if (!c || r.json.result.isError) throw new Error(`tools/call ${name} 失败：${c ? c.text : r.text.slice(0, 200)}`);
  return JSON.parse(c.text);
};

try {
  if ((await rpc("tools/list", {}, { token: "nope" })).status !== 401) no("错令牌没挡住"); else ok("错令牌 → 401");
  if ((await rpc("tools/list", {}, { origin: "https://evil.example" })).status !== 403) no("外站 Origin 没挡住"); else ok("外站 Origin → 403");

  const init = await rpc("initialize", { protocolVersion: "2026-07-28", clientInfo: { name: "tlt-live-check" } });
  if (init.json?.result?.protocolVersion === "2026-07-28") ok(`initialize ✓（${init.json.result.serverInfo.name} v${init.json.result.serverInfo.version}）`);
  else no(`initialize 不对：${init.text.slice(0, 200)}`);

  const list = await rpc("tools/list");
  const names = (list.json?.result?.tools || []).map((x) => x.name);
  if (names.length === 7) ok(`tools/list ✓ ${names.join(" / ")}`); else no(`工具数不对：${names.join(" / ")}`);

  const ov = await call("tlt_overview", {});
  ok(`tlt_overview：项目 ${ov.projects} / 里程碑 ${ov.milestones.total} / 未完成任务 ${ov.tasks.open}（逾期 ${ov.tasks.overdue}，今天到期 ${ov.tasks.dueToday}）/ 人员 ${ov.people}`);

  const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
  const plate = await call("tlt_tasks", { onDate: tomorrow });
  ok(`tlt_tasks onDate=明天 → ${plate.count} 条要做的` + (plate.tasks.length ? `：` + plate.tasks.slice(0, 4).map((x) => `[${x.state}]${x.title}`).join(" · ").slice(0, 200) : ""));
  if (ov.tasks.dueTomorrow === undefined || ov.tasks.scheduledTomorrow === undefined) no("tlt_overview 缺「明天」的计数");
  else ok(`明天计数：截止 ${ov.tasks.dueTomorrow} / 开工 ${ov.tasks.startingTomorrow} / 排期 ${ov.tasks.scheduledTomorrow}`);
  const planned = await call("tlt_tasks", { scheduledFrom: tomorrow, scheduledTo: tomorrow, limit: 500 });
  ok(`按排期筛（明天）：${planned.count} 条`);

  const tasks = await call("tlt_tasks", { limit: 5 });
  ok(`tlt_tasks 前 5 条（共 ${tasks.count} 条未完成）：` + tasks.tasks.map((x) => `[${x.state}]${x.title}`).join(" · ").slice(0, 300));

  const projs = await call("tlt_projects", {});
  ok(`tlt_projects：${projs.length} 个项目（${projs.slice(0, 3).map((p) => `${p.project}(未完成${p.openTasks})`).join(" / ")}${projs.length > 3 ? " …" : ""}）`);

  const people = await call("tlt_people", {});
  ok(`tlt_people：${people.length} 人（${people.slice(0, 3).map((p) => `${p.name}${p.openTasks}条`).join(" / ")}${people.length > 3 ? " …" : ""}）`);

  const one = tasks.tasks[0];
  if (one) {
    const det = await call("tlt_task", { id: one.id });
    if (det.found && det.title === one.title) ok(`tlt_task ✓「${one.title}」（子项 ${det.steps.length} / 日程 ${det.events.length} / 备注 ${det.note ? "有" : "无"}）`);
    else no(`tlt_task 详情不对：${JSON.stringify(det).slice(0, 200)}`);
  }
  const sched = await call("tlt_schedule", { onDate: tomorrow, limit: 3 });
  ok(`tlt_schedule(明天) → ${sched.count} 条记录` + (sched.entries.length ? `：` + sched.entries.map((x) => `${x.st || ""}${x.title}${x.note ? "（带正文）" : ""}`).join(" · ").slice(0, 200) : ""));
  const ms = await call("tlt_milestones", {});
  ok(`tlt_milestones：${ms.length} 个（${ms.slice(0, 3).map((m) => `${m.milestone}:${m.state}(${m.openTasks}条)`).join(" / ")}${ms.length > 3 ? " …" : ""}）`);
} catch (e) {
  no(`协议过程抛错：${e.message}`);
}

if (process.env.TLT_MCP_KEEP === "1") {
  // 留着服务跑：给"用真 MCP 客户端连一遍"用（按 Ctrl+C 结束）
  console.log(`\n服务保持中：${base}  （令牌见下）`);
  console.log(`TLT_MCP_TOKEN=${TOKEN}`);
  setInterval(() => {}, 1 << 30);
} else {
  await inst.mcp?.stop();
  ok("服务已停");
  console.log(bad ? `\nMCP 活检查：${bad} 处不对 ✗` : "\nMCP 活检查：全部通过 ✓");
  process.exit(bad ? 1 : 0);
}
