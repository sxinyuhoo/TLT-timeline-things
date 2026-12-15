import { JSDOM } from "jsdom";
import esbuild from "esbuild";
import { strict as assert } from "node:assert";

/* ---------- 1) 造一个最小 DOM ---------- */
const dom = new JSDOM(`<!doctype html><html><body class="theme-dark"></body></html>`, { pretendToBeVisual: true });
const g = globalThis;
g.window = dom.window;
g.document = dom.window.document;
g.HTMLElement = dom.window.HTMLElement;
g.Node = dom.window.Node;
dom.window.Node.prototype.instanceOf = function (ctor) { return this instanceof ctor; };

g.Element = dom.window.Element;
g.Node = dom.window.Node;
g.MouseEvent = dom.window.MouseEvent;
g.KeyboardEvent = dom.window.KeyboardEvent;
g.getComputedStyle = dom.window.getComputedStyle;
g.DOMParser = dom.window.DOMParser;
g.HTMLInputElement = dom.window.HTMLInputElement;
g.HTMLSelectElement = dom.window.HTMLSelectElement;
g.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
g.HTMLElement = dom.window.HTMLElement;
g.Node = dom.window.Node;
dom.window.Node.prototype.instanceOf = function (ctor) { return this instanceof ctor; };

g.createSvg = (tag) => dom.window.document.createElementNS("http://www.w3.org/2000/svg", tag);
g.createDiv = (o = {}) => g.createEl("div", o);
g.createSpan = (o = {}) => g.createEl("span", o);

/** Obsidian 的全局 createEl（测试环境补一个） */
g.createEl = (tag, o = {}) => {
  const e = dom.window.document.createElement(tag);
  if (typeof o === "string") e.className = o;
  else { if (o.cls) e.className = o.cls; if (o.text) e.textContent = o.text; }
  return e;
};

g.__notices = [];

/* 补齐 Obsidian 扩展的 DOM 方法 */
const EP = dom.window.Element.prototype;
EP.empty = function () { while (this.firstChild) this.removeChild(this.firstChild); return this; };
EP.addClass = function (...c) { c.forEach((x) => this.classList.add(x)); };
EP.removeClass = function (...c) { c.forEach((x) => this.classList.remove(x)); };
EP.toggleClass = function (c, on) { this.classList.toggle(c, on); };
EP.hasClass = function (c) { return this.classList.contains(c); };
EP.setText = function (t) { this.textContent = t; };
EP.createSvg = function (tag) { return this.ownerDocument.createElementNS("http://www.w3.org/2000/svg", tag); };
EP.setCssProps = function (obj) { Object.entries(obj || {}).forEach(([k, v]) => this.style.setProperty(k, String(v))); };
EP.createDiv = function (o) { return this.createEl("div", o); };
EP.createSpan = function (o) { return this.createEl("span", o); };
EP.createEl = function (tag, o = {}) {
  const e = document.createElement(tag);
  if (o.text) e.textContent = o.text;
  if (o.cls) e.className = o.cls;
  this.appendChild(e);
  return e;
};

/* ---------- 2) 打包被测代码（obsidian → 桩件） ---------- */
await esbuild.build({
  stdin: {
    contents: `
      export { parseIdeaText, newLogLine } from "./src/data";
      export { WorkbenchView } from "./src/views/workbench";
      export { MessagesView } from "./src/views/messages";
      export { Store } from "./src/store";
      export { TFile } from "obsidian";
      export { TLTSettingTab, TLTPlugin } from "./src/main";
      export { attachFolderSuggest } from "./src/views/folder-suggest";
      export { TFolder } from "obsidian";
      export { TaskModal, QuickTaskModal, ProjectInfoModal, IdeaModal, LogModal, StaffModal, MsgModal, QuickLogModal, MilestoneModal, TaskPeekModal } from "./src/views/modals";
      export { SORT_KEYS, DEFAULT_SORT } from "./src/store";
      export { registerTltIcons, refreshTabHeaders, reviveTltLeaves } from "./src/main";
      export { registeredIcons } from "obsidian";
      export { OverviewPanelView, VIEW_TYPE_PANEL } from "./src/views/panel";
      export { MessagesView as MsgViewForPublish } from "./src/views/messages";
      export { setLanguage, t as tr } from "./src/i18n";
    `,
    resolveDir: process.cwd(),
    sourcefile: "test-entry.ts",
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: "test/bundle.mjs",
  alias: { obsidian: "./test/obsidian-stub.ts" },
  logLevel: "error",
});
const { WorkbenchView, MessagesView, Store, TFile, TFolder, TLTSettingTab, TLTPlugin, setLanguage, tr, attachFolderSuggest, TaskModal, QuickTaskModal, ProjectInfoModal, OverviewPanelView, IdeaModal, LogModal, StaffModal, MsgModal, QuickLogModal, MilestoneModal, TaskPeekModal, SORT_KEYS, newLogLine, registerTltIcons, refreshTabHeaders, reviveTltLeaves, registeredIcons, parseIdeaText: dlibParse } = await import("./bundle.mjs?" + Date.now());
const dlib = { parseIdeaText: dlibParse };
/** 和 src/data.ts 的 ideaFilterTags 同一套规则：type 也算标签，但「想法」不算 */
const ideaTagsOf = (it) => {
  const out = (it.tags || []).slice();
  if (it.type && it.type !== "想法" && !out.includes(it.type)) out.unshift(it.type);
  return out;
};

/* ---------- 3) 假 vault ---------- */
const now = new Date();
const day2 = (iso, n) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const pad = (n) => String(n).padStart(2, "0");
const D = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const files = {
  "TLT/tasks/示例项目.md": `# 示例项目

## V0.7.4 月报

- [ ] 示例任务：报告定稿 🛫 ${D} 📅 ${D} [wl:: 30] [pri:: 2] [owner:: [[我]]]
  - [ ] 汇总场景数据
  - [ ] 对口径
- [ ] 待排期的事 [wl:: 10] [owner:: [[张三]]]

## 推广

- [ ] 示例里程碑：启动 📅 ${D} [wl:: 15] [owner:: [[我]]]
- [ ] 示例任务：画图 📅 ${D} [wl:: 10] [scope:: 个人] [tags:: 论文]
`,
  "TLT/tasks/示例工具.md": `# 示例工具

## 抽样与调优

- [ ] 处理 100 份 🛫 ${D} 📅 ${D} [wl:: 40] [pw:: w] [owner:: [[王五]]]
`,
  "TLT/crew/我.md": `---\ntlt: staff\nrole: 负责人\ncapacity: 100\ndays: 5\nskills: [决策]\nstatus: active\n---\n`,
  "TLT/crew/张三.md": `---\ntlt: staff\nrole: 算法工程师\ncapacity: 80\ndays: 4\nskills: [评测]\nstatus: active\n---\n`,
  "TLT/crew/王五.md": `---\ntlt: staff\nrole: 算法工程师\ncapacity: 100\ndays: 5\n---\n`,
  "TLT/feeds/部门通知.md": `---\ntitle: 部门通知\nowner: 示例同事\n---\n\n- ${D} 部门宣贯 [kind:: ask] [place:: 三楼] [star:: true]\n  > 覆盖全员\n- ${D} 团建 [kind:: event] [state:: ended]\n`,
  "TLT/feeds/个人.md": `---\ntitle: 个人\npersonal: true\nowner: me\n---\n\n- ${D} 记一下周报自动化\n`,
  "TLT/feeds/我的动态.md": `---\ntitle: 我的动态\nowner: me\nmine: true\n---\n\n- ${D} 示例口径 V2 定稿 [kind:: note]\n`,
  ["TLT/logs/" + D.slice(0, 7) + ".md"]: `# 记录\n\n## ${D}\n\n- 09:30–11:00 示例记录：核对口径 [proj:: 示例工具]\n  > 三处差异\n- 11:00–11:40 需求对齐会 [extra:: true]\n`,
  "TLT/ideas.md": `# 想法池\n\n- 回归工具化 [type:: 工具] [stage:: 待验证] [star:: 2] [at:: ${D}]\n- 写论文 [type:: 论文] [stage:: 沉淀] [star:: 3] [at:: ${D}]\n  > 语法即护栏\n`,
};

const fm = {
  "TLT/crew/我.md": { role: "负责人", capacity: 100, days: 5, skills: ["决策"], status: "active" },
  "TLT/crew/张三.md": { role: "算法工程师", capacity: 80, days: 4, skills: ["评测"], status: "active" },
  "TLT/crew/王五.md": { role: "算法工程师", capacity: 100, days: 5 },
  "TLT/feeds/部门通知.md": { title: "部门通知", owner: "示例同事" },
  "TLT/feeds/我的动态.md": { title: "我的动态", owner: "me", mine: true },
  "TLT/feeds/个人.md": { title: "个人", personal: true, owner: "me" },
};

const createdFolders = [];
const createdFolderSet = new Set();
const vault = {
  getMarkdownFiles: () => Object.keys(files).map((p) => new TFile(p)),
  getFiles: () => Object.keys(files).map((p) => new TFile(p)),
  getAllLoadedFiles: () => [...createdFolderSet].map((p) => new TFolder(p)),
  adapter: {
    exists: async (p) => (p in files) || createdFolderSet.has(p),
    read: async (p) => files[p] ?? "",
    write: async (p, c) => { files[p] = c; },
    mkdir: async () => {},
    remove: async () => {},
  },
  cachedRead: async (f) => files[f.path] ?? "",
  getAbstractFileByPath: (p) => (p in files ? new TFile(p) : null),
  process: async (f, fn) => { files[f.path] = fn(files[f.path]); },
  create: async (p, c) => { files[p] = c; },
  createFolder: async (p) => { createdFolders.push(p); createdFolderSet.add(p); },
  on: () => ({}),
};
/** 从文件内容解析 frontmatter：改名/改写之后必须重新算，不能只靠静态表 */
const parseFmNow = (path) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(files[path] || "");
  if (!m) return fm[path] || {};
  const out = {};
  for (const ln of m[1].split("\n")) {
    const i = ln.indexOf(":");
    if (i < 0) continue;
    const k = ln.slice(0, i).trim(), v = ln.slice(i + 1).trim();
    out[k] = v === "true" ? true : v === "false" ? false : v;
  }
  return out;
};

const app = {
  vault,
  metadataCache: { getFileCache: (f) => ({ frontmatter: parseFmNow(f.path) }) },
  workspace: { getLeavesOfType: () => [], getLeaf: () => ({}), getActiveViewOfType: () => null },
  // 搬运走 Obsidian 的 renameFile：实测语义照搬（内容跟着路径走）
  fileManager: {
    renameFile: async (f, to) => { if (f && f.path in files) { files[to] = files[f.path]; delete files[f.path]; } },
    trashFile: async (f) => { if (f && f.path in files) delete files[f.path]; },
  },
};

const store = new Store(app, {
  tasksFolder: "TLT/tasks", teamFolder: "TLT/crew", feedsFolder: "TLT/feeds",
  logsFolder: "TLT/logs", ideasFile: "TLT/ideas.md", defaultPeriod: "m", mineFeed: "我的动态",
});
await store.load();

/* ---------- 4) 断言数据层 ---------- */
let pass = 0;
/** 点弹窗里的按钮（迁移确认等），返回是否点到了 */
const clickModal = async (label) => {
  const modal = document.querySelector(".modal");
  if (!modal) return false;
  const btn = [...modal.querySelectorAll("button")].find((b) => b.textContent === label);
  if (!btn) return false;
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  return true;
};

const t = async (name, fn) => {
  // 用例共享同一份夹具与同一个 store：跑完一律还原，避免"上一个用例把文件搬走了"这类污染
  const snapFiles = JSON.parse(JSON.stringify(files));
  const snapSettings = { ...store.settings };
  try { await fn(); pass++; console.log("  ✓", name); }
  catch (e) { console.log("  ✗", name, "\n    ", e.stack?.split("\n").slice(0,4).join("\n    ")||e.message); process.exitCode = 1; }
  finally {
    Object.keys(files).forEach((k) => { delete files[k]; });
    Object.assign(files, snapFiles);
    Object.assign(store.settings, snapSettings);
    await store.load();
  }
};

console.log("store（真实文件结构）");
await t("任务 5 条、记录 2 条", () => {
  assert.equal(store.tasks.length, 5);
  assert.equal(store.logs.length, 2);
});
await t("里程碑从 H2 解析", () => {
  const ms = store.milestones().map((m) => m.name).sort();
  assert.deepEqual(ms, ["V0.7.4 月报", "抽样与调优", "推广"]);
});
await t("人员 3 位、产能读到", () => {
  assert.equal(store.staff.length, 3);
  assert.equal(store.staff.find((s) => s.name === "张三").capacity, 80);
});
await t("消息源 3 个（含个人）、消息 4 条", () => {
  assert.equal(store.feeds.length, 3);
  assert.equal(store.feeds.reduce((n, f) => n + f.items.length, 0), 4);
});
await t("本月分组：待排期 1 条", () => {
  const m = store.monthTasks(now);
  assert.equal(m.pending.length, 1);
  assert.ok(m.todo.length >= 2);
});

/* ---------- 4b) 想法：正文写回 ---------- */
await t("想法正文（为什么做）能写回并重读", async () => {
  const p = dlib.parseIdeaText("#论文 #测试 test");
  await store.addIdea({ title: p.title, tags: p.tags });
  await store.load();
  const it = store.ideas.find((x) => x.title === "test");
  assert.ok(it, "没写入");
  assert.deepEqual(it.tags, ["论文", "测试"]);
  it.body = "因为每次都要人工抽样";
  await store.updateIdea(it);
  await store.load();
  assert.equal(store.ideas.find((x) => x.title === "test").body, "因为每次都要人工抽样");
});

/* ---------- 5) 渲染冒烟 ---------- */
console.log("\n渲染（jsdom）");
const plugin = {
  settings: {
    root: "TLT", defaultPeriod: "m", tasksFolder: "TLT/tasks", teamFolder: "TLT/crew", feedsFolder: "TLT/feeds",
    logsFolder: "TLT/logs", ideasFile: "TLT/ideas.md", tagsFile: "TLT/tags.md",
    theme: "auto", hubPublish: "http://127.0.0.1:8787", hubSync: "http://127.0.0.1:8788",
    autoSyncMin: 15, autoPushMin: 0, mineFeed: "我的动态", feedIds: {}, feedNames: {},
  },
  store,
  isLight: () => false,
  toggleTheme: () => {},
  applyTheme: () => {},
  publishAll: async () => {},
  syncAll: async () => {},
  seedDemo: async () => {},
  pingHub: async () => true,
  activateMessages: async () => {},
  activeProject: null,
  setActiveProject(p) { this.activeProject = p; },
  togglePanel: () => {},
  activateWorkbench: async () => {},
  refreshAll: () => {},
  vaultName: () => "测试库", hubState: () => ({ publish: "http://127.0.0.1:8787", sync: "http://127.0.0.1:8788", lastSync: "", lastResult: "", lastError: "" }),
  setHubState: () => {},
};

const leaf = { app };

/** 真实插件实例（设置页测试要用它，才能覆盖 applyRootChange 等真实逻辑） */
function makePlugin(overrides = {}) {
  const inst = new TLTPlugin(app, { id: "tlt-timeline-things", dir: "tlt-timeline-things" });
  inst.settings = { ...plugin.settings, appliedRoot: plugin.settings.root, ...overrides };
  inst.store = new Store(app, inst.settings);      // 独立 store：设置类用例不动共享那份
  inst.saveData = async () => {};
  inst.refreshAll = () => {};
  inst.applyTheme = () => {};
  return inst;
}

function mount(cls) {
  const v = new cls(leaf, plugin);
  v.containerEl = document.createElement("div");
  v.contentEl = document.createElement("div");
  v.containerEl.appendChild(v.contentEl);
  document.body.appendChild(v.containerEl);
  return v;
}

await t("工作台渲染：六页签 + 项目 + 记录块 + 消息", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  view.viewDate = D;
  await view.onOpen();
  view.viewDate = D;
  await view.render();
  assert.equal(document.querySelectorAll(".tlt-tab").length, 6);
  assert.equal(document.querySelectorAll(".tlt-proj").length, 2);
  assert.ok(document.querySelectorAll(".tlt-blk").length >= 2, "时间轴里应有记录块");
  assert.ok(!document.querySelector(".tlt-msgs"), "消息中心默认不占版面（浮层，点开才出现）");
  const entry = document.querySelector("[data-msgs]");
  assert.ok(entry, "顶栏要有「消息」入口");
  entry.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(document.querySelector(".tlt-msgs-float"), "点入口该弹出消息中心浮层");
  assert.ok(document.querySelectorAll(".tlt-mnode").length >= 3, "浮层里要渲染消息");
  assert.ok(!document.querySelector(".tlt-main")?.nextElementSibling?.classList.contains("tlt-msgs"),
    "浮层不该夹在工作台布局里挤压内容");
  assert.ok(document.querySelector(".tlt-star"), "节奏里应有星图");
  assert.ok(document.querySelectorAll(".tlt-star .tlt-node").length >= 3, "星图里应有任务节点");
  assert.ok(document.querySelectorAll(".tlt-star .tlt-ring").length === 4, "应有 4 圈时间环");
});

await t("任务视图：工作/个人 标签筛选", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  view.tab = "month";
  await view.onOpen();
  await view.render();
  const btns = [...document.querySelectorAll("[data-tag]")];
  const labels = btns.map((b) => b.textContent);
  // chip 上现在带条数（如「工作 4」），只要求前缀对得上
  assert.ok(labels.some((x) => x.startsWith("全部")) && labels.some((x) => x.startsWith("工作")) && labels.some((x) => x.startsWith("个人")), `标签筛选：${labels}`);
  assert.ok(labels.some((x) => /^工作 \d+$/.test(x)), `工作 chip 该带条数：${labels}`);
  const all = document.querySelectorAll(".tlt-task").length;
  btns.find((b) => b.textContent.startsWith("个人")).dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const only = document.querySelectorAll(".tlt-task").length;
  assert.ok(only > 0 && only < all, `个人筛选后 ${only}/${all}`);
  assert.ok(document.body.textContent.includes("示例任务：画图"), "个人任务没出现");
});

await t("页签顺序：里程碑在任务前面，随手记后是随手画", async () => {
  document.body.empty();
  const v = mount(WorkbenchView);
  await v.onOpen();
  // 「任务」页签右上角可能挂着数量角标，页签名要把它摘掉再比
  const labels = [...document.querySelectorAll(".tlt-tab")].map((b) => {
    const c = b.cloneNode(true);
    c.querySelectorAll(".tlt-tabnum").forEach((x) => x.remove());
    return c.textContent.trim();
  });
  assert.equal(labels.join("/"), "日历/里程碑/任务/人员/随手记/随手画");
  v.tab = "draw";
  await v.render();
  assert.ok(document.body.textContent.includes("功能预留"), "随手画没有预留说明");
});

await t("搜索：能筛任务，且输入焦点不丢", async () => {
  document.body.empty();
  const v = mount(WorkbenchView);
  v.tab = "month";
  await v.onOpen();
  await v.render();
  const all = document.querySelectorAll(".tlt-task").length;
  const input = document.querySelector("[data-search]");
  input.focus();
  input.value = "抽样";
  input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await v.render();
  const now = document.querySelectorAll(".tlt-task").length;
  assert.ok(now > 0 && now < all, `筛完 ${now}/${all}`);
  const again = document.querySelector("[data-search]");
  assert.equal(again.value, "抽样", "搜索词被清掉");
  assert.equal(document.activeElement, again, "焦点丢了");
});

await t("随手记：标签可多选筛选", async () => {
  document.body.empty();
  const v = mount(WorkbenchView);
  v.tab = "ideas";
  await v.onOpen();
  await v.render();
  const btns = [...document.querySelectorAll("[data-itag]")];
  assert.ok(btns.length >= 3, `标签按钮 ${btns.length}`);
  const before = document.querySelectorAll(".tlt-icard").length;
  btns.find((b) => b.textContent === "论文").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 10));
  const one = document.querySelectorAll(".tlt-icard").length;
  [...document.querySelectorAll("[data-itag]")].find((b) => b.textContent === "工具")
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 10));
  const two = document.querySelectorAll(".tlt-icard").length;
  assert.ok(one >= 1 && two >= one, `单选 ${one} 多选 ${two}（总 ${before}）`);
});

await t("任务详情：负责人只显示当前，能展开调整", async () => {
  document.body.empty();
  const v = mount(WorkbenchView);
  v.tab = "month";
  await v.onOpen();
  await v.render();
  const task = v.store.tasks.find((t) => t.kind === "task" && t.owners.length);
  document.querySelector(`[data-task="${task.id}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  const m = [...document.querySelectorAll(".tlt-modal")].pop();
  const shown = [...m.querySelectorAll(".tlt-owner-chip")].map((x) => x.textContent.replace("×", ""));
  assert.deepEqual(shown, task.owners, `应只显示当前负责人，实际 ${shown}`);
  // 负责人：紧凑框选（不是平铺）→ 点「选择…」才展开勾选面板
  const pop = m.querySelector(".tlt-pickpop");
  assert.ok(pop, "没有框选面板");
  assert.ok(pop.classList.contains("tlt-hidden"), "候选一开始应该收着");
  assert.equal(m.querySelectorAll(".tlt-pickrow").length, 0, "没展开前不该平铺人员");
  [...m.querySelectorAll("button")].find((b) => b.textContent.includes("选择")).click();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(!m.querySelector(".tlt-pickpop").classList.contains("tlt-hidden"), "没展开候选");
  assert.ok(m.querySelectorAll(".tlt-pickrow").length >= 1, "展开后应列出人员");
});

await t("里程碑里能点开任务、能勾完成", async () => {
  document.body.empty();
  const v = mount(WorkbenchView);
  v.tab = "ms";
  await v.onOpen();
  await v.render();
  const card = document.querySelector("[data-ms]");
  card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await v.render();
  const row = document.querySelector(".tlt-ms-b [data-task]");
  assert.ok(row, "里程碑展开后没有任务行");
  row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(document.querySelector(".tlt-modal"), "点任务没打开详情");

  // 关掉弹窗再勾选
  document.body.empty();
  const v2 = mount(WorkbenchView);
  v2.tab = "ms";
  await v2.onOpen();
  await v2.render();
  document.querySelector("[data-ms]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await v2.render();
  const firstTask = document.querySelector(".tlt-ms-b [data-task]");
  const id = firstTask.dataset.task;
  const before = v2.store.tasks.find((t) => t.id === id).done;
  const ck = firstTask.querySelector("[data-ck]");
  assert.ok(ck, "任务行里没有勾选框");
  ck.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 30));
  assert.notEqual(v2.store.tasks.find((t) => t.id === id).done, before, "勾选没生效");
});

await t("源名称可改，id 不变", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  const f = mv.store.feeds.find((x) => x.personal);
  const oldId = f.id;
  await mv.store.renameFeed(f, "我的随手记");
  assert.equal(f.name, "我的随手记", "内存里的名称没改");
  assert.equal(f.id, oldId, "id 变了");
  const text = files[`TLT/feeds/${oldId}.md`] || "";
  assert.ok(/^title:\s*我的随手记$/m.test(text), `文件里没写进去：\n${text}`);
  await mv.store.renameFeed(f, "个人");   // 还原，别影响后面的用例
});

await t("设置页：无顶级标题、分节顺序、动作按钮", async () => {
  document.body.empty();
  const plugin = makePlugin();
  const tab = new TLTSettingTab(app, plugin);
  tab.containerEl = document.createElement("div");
  tab.renderSettings();
  const el2 = tab.containerEl;
  assert.equal(el2.querySelectorAll("h1, h2, h3").length, 0, "不该手写标题元素");
  const names = [...el2.querySelectorAll(".setting-item-name")].map((e) => e.textContent);
  assert.deepEqual(names.slice(0, 3), ["界面语言", "每周从哪天开始", "主题"], `通用项应排在最前，实际 ${names.slice(0, 3)}`);
  // 「这天要做的」口径：默认只按截止日，可切到跨天
  const scopeRow = [...el2.querySelectorAll(".setting-item")].find((x) => x.querySelector(".setting-item-name")?.textContent === "「点一下排进时间表」列哪些任务");
  assert.ok(scopeRow && scopeRow.querySelector("select"), "口径设置应是个下拉");
  const opts = [...scopeRow.querySelectorAll("option")].map((o) => o.textContent);
  assert.deepEqual(opts, ["今天截止的（默认）", "开展中的（跨天任务每天都算）"], `下拉选项：${opts}`);
  // 口径真的影响日视图右侧"点一下排进时间表"那个清单
  {
    const dv = mount(WorkbenchView);
    await dv.onOpen();
    const prevScope = dv.store.settings.dayTaskScope;      // 用完还回去，别影响别的用例
    const prevRecent = dv.store.settings.recentDays;
    dv.tab = "today"; dv.calView = "d"; dv.viewDate = D;
    files["TLT/tasks/口径.md"] = `# 口径（测试）\n\n## 一期\n\n- [ ] 今天截止的活 📅 ${D} [created:: ${D}]\n- [ ] 开展中的活 🛫 ${D} 📅 2026-12-31 [created:: ${D}]\n`;
    await dv.store.load();
    dv.store.settings.dayTaskScope = "due";
    await dv.render();
    let chips = [...dv.contentEl.querySelectorAll(".tlt-chipq")].map((c) => c.textContent || "");
    assert.ok(chips.some((c) => c.includes("今天截止的活")), `「今天截止的」应列出来：${chips.join(" / ")}`);
    assert.ok(!chips.some((c) => c.includes("开展中的活")), `默认不该列跨天开展中的：${chips.join(" / ")}`);
    dv.store.settings.dayTaskScope = "span";
    dv.store.settings.recentDays = 0;                      // 这条用例只看口径，别被"近期窗口"挡住
    await dv.render();
    chips = [...dv.contentEl.querySelectorAll(".tlt-chipq")].map((c) => c.textContent || "");
    assert.ok(chips.some((c) => c.includes("开展中的活")), `「开展中的」应列出来：${chips.join(" / ")}`);
    dv.store.settings.dayTaskScope = prevScope;
    dv.store.settings.recentDays = prevRecent;
    delete files["TLT/tasks/口径.md"];
  }
  // 服务地址不再出现在设置里：都在消息中心的发布/订阅面板里填
  for (const gone of ["发布服务地址", "拉取服务地址"]) {
    assert.ok(!names.includes(gone), `设置里不该再有「${gone}」：${names.join(" / ")}`);
  }
  const heads = [...el2.querySelectorAll(".setting-item-heading .setting-item-name")].map((e) => e.textContent);
  assert.deepEqual(heads, ["目录", "日历", "口径", "消息服务", "MCP 服务", "维护"], `分节：${heads}`);
  // 日历是独立一节：口径（占比周期/饱和度）不能被拿来管日程显示
  assert.ok([...el2.querySelectorAll(".setting-item-description")].some((e) => e.textContent.includes("只影响日历")),
    "日历节要先说明它和统计口径无关");
  const buttons = [...el2.querySelectorAll("button")].map((b) => b.textContent);
  assert.ok(buttons.includes("推送我的源") && buttons.includes("同步订阅") && buttons.includes("测试连接"), `按钮：${buttons}`);
  const rootRow = [...el2.querySelectorAll(".setting-item")].find((x) => x.querySelector(".setting-item-name")?.textContent === "根目录");
  assert.ok(rootRow && [...rootRow.querySelectorAll("button")].some((b) => b.textContent === "更新"), "根目录那一行应有「更新」按钮");
  assert.ok(el2.textContent.includes("当前读取"), "缺少当前读取");
  // 目录项：显示当前值，占位符是默认值
  const inputs = [...el2.querySelectorAll("input")];
  const tasks = inputs.find((i) => i.placeholder === "TLT/tasks");
  assert.ok(tasks, "任务目录输入框没有默认值占位");
  assert.equal(tasks.value, "TLT/tasks", "任务目录没显示当前值");
  const phs = inputs.map((i) => i.placeholder).filter(Boolean);
  ["TLT/tasks", "TLT/crew", "TLT/feeds", "TLT/logs", "TLT/ideas.md", "TLT/tags.md"].forEach((d) => {
    assert.ok(phs.includes(d), `缺少默认值占位 ${d}`);
  });
  // 消息服务：间隔下拉的选项
  const selects = [...el2.querySelectorAll("select")];
  assert.ok(selects.some((x) => [...x.options].some((o) => o.textContent === "15 分钟")), "间隔下拉选项不对");
});

await t("设置页：声明式改根目录同样同步六项并建目录", async () => {
  document.body.empty();
  const inst = makePlugin();
  createdFolderSet.add("90-插件运营区");                       // 真机上这个目录是用户先建好的
  const tab = new TLTSettingTab(app, inst);
  tab.containerEl = document.createElement("div");
  await tab.setControlValue("root", "90-插件运营区");
  assert.equal(inst.settings.root, "90-插件运营区", "逐字输入应先把值记下来");
  assert.equal(inst.settings.tasksFolder, "TLT/tasks", "没点「更新」前不该动派生路径");
  assert.equal(createdFolders.some((x) => x.includes("90-插件运营区/TLT")), false, "没点「更新」前不该建目录");
  await tab.alignAndNotify();                                // 点「更新」
  assert.equal(inst.settings.tasksFolder, "90-插件运营区/TLT/tasks", `点更新后应同步：${inst.settings.tasksFolder}`);
  assert.equal(inst.settings.tagsFile, "90-插件运营区/TLT/tags.md");
  await clickModal("确认搬运");                               // 有迁移 → 先确认
  assert.ok(createdFolders.some((x) => x.includes("90-插件运营区/TLT")), "确认搬运后应把目录建出来");
});

await t("点「更新」：路径与根目录对不上时也要收敛（历史状态修复）", async () => {
  // 用户库里出现过：root 已是 Atlas，但六项还是 TLT/*（上一次没同步成功）
  const inst = makePlugin({ root: "Atlas", appliedRoot: "Atlas" });
  createdFolderSet.add("Atlas");
  const r = await inst.applyNow();
  assert.equal(inst.settings.tasksFolder, "Atlas/TLT/tasks", `应派生到新根目录：${inst.settings.tasksFolder}`);
  assert.equal(r.moved, 6, `六项都该同步，实际 ${r.moved}`);
  assert.equal(inst.settings.teamFolder, "Atlas/TLT/crew");
});

await t("设置页：输入只记值，点「更新」才同步六项、建目录", async () => {
  document.body.empty();
  const inst = makePlugin();
  createdFolderSet.add("90-插件运营区");
  const tab = new TLTSettingTab(app, inst);
  tab.containerEl = document.createElement("div");
  let updates = 0;
  tab.update = () => { updates++; };
  const before = createdFolders.length;
  const n0 = (globalThis.__notices || []).length;
  await tab.setControlValue("root", "9");
  await tab.setControlValue("root", "90");
  await tab.setControlValue("root", "90-插件运营区");
  await new Promise((r) => window.setTimeout(r, 900));
  assert.equal(inst.settings.root, "90-插件运营区", "值要记下来");
  assert.equal(inst.settings.tasksFolder, "TLT/tasks", "没点「更新」前派生路径不动");
  assert.equal(createdFolders.length, before, "没点「更新」前不建目录");
  assert.equal(updates, 0, "输入阶段不重画");
  await tab.alignAndNotify();                                   // 点「更新」
  assert.equal(inst.settings.tasksFolder, "90-插件运营区/TLT/tasks", "点更新后应同步六项");
  assert.equal(inst.settings.tagsFile, "90-插件运营区/TLT/tags.md");
  assert.ok(await clickModal("确认搬运"), "有迁移时应弹窗确认");
  assert.ok(createdFolders.some((x) => x.includes("90-插件运营区/TLT")), "确认后应建目录");
  const said = (globalThis.__notices || []).slice(n0).join(" | ");
  assert.ok(/已搬|项路径已同步/.test(said), "应有搬运/同步提示，实际：" + said);
});

await t("点「更新」：派生路径跟随根目录，手工改过的那项不动", async () => {
  const inst = makePlugin({ tasksFolder: "乱写的/任务" });     // 根目录仍是默认 TLT，appliedRoot=TLT
  inst.settings.root = "Other";
  await inst.applyNow();
  assert.equal(inst.settings.tasksFolder, "乱写的/任务", "手工改过的项不该被覆盖");
  assert.equal(inst.settings.logsFolder, "Other/TLT/logs", "仍是派生值的项应跟随");
});

await t("示例数据不含真实姓名与项目名", async () => {
  const inst = makePlugin();
  const created = [];
  // 只记录、不真写，避免污染后面用同一个假 vault 的用例
  const realCreate = app.vault.create;
  app.vault.create = async (p, c) => { created.push([p, c]); return { path: p }; };
  await inst.seedDemo();
  app.vault.create = realCreate;
  const all = created.map(([p, c]) => p + "\n" + c).join("\n");
  ["孙晙书", "许可儿", "刘戎阳", "卢冠宇", "胡昕宇", "千数万问", "MinerU", "TRC"].forEach((bad) => {
    assert.ok(!all.includes(bad), `示例数据里还有真实信息：${bad}`);
  });
  assert.ok(all.includes("示例项目") || all.includes("示例成员"), "示例数据应该有明显是占位的内容");
});

await t("语言切到英文：设置页与工作台文案跟进", async () => {
  document.body.empty();
  const inst = makePlugin();
  setLanguage("en");
  const tab = new TLTSettingTab(app, inst);
  tab.containerEl = document.createElement("div");
  tab.renderSettings();
  const names = [...tab.containerEl.querySelectorAll(".setting-item-name")].map((e) => e.textContent);
  assert.equal(names[0], "Interface language", `英文界面第一项：${names[0]}`);
  assert.equal(tr("任务"), "Tasks");
  setLanguage("zh");
  assert.equal(tr("任务"), "任务", "切回中文没生效");
});

await t("改目录：只列出要搬的文件，不自己搬", async () => {
  const inst = makePlugin({
    root: "90-插件运营区", tasksFolder: "90-插件运营区/TLT/tasks", teamFolder: "90-插件运营区/TLT/crew",
    feedsFolder: "90-插件运营区/TLT/feeds", logsFolder: "90-插件运营区/TLT/logs",
  });
  const realList = app.vault.getMarkdownFiles;
  app.vault.getMarkdownFiles = () => [new TFile("TLT/tasks/示例项目.md"), new TFile("TLT/crew/张三.md"), new TFile("别处/无关.md")];
  const old = { ...inst.settings, root: "TLT", tasksFolder: "TLT/tasks", teamFolder: "TLT/crew",
    feedsFolder: "TLT/feeds", logsFolder: "TLT/logs", ideasFile: "TLT/ideas.md", tagsFile: "TLT/tags.md" };
  const moves = inst.planMove(old);
  assert.equal(moves.length, 2, `应只算 TLT 下的两个文件，实际 ${JSON.stringify(moves)}`);
  assert.equal(moves[0].to, "90-插件运营区/TLT/tasks/示例项目.md");
  assert.equal(moves[1].to, "90-插件运营区/TLT/crew/张三.md");
  app.vault.getMarkdownFiles = realList;      // 还原，别影响后面的用例
});

await t("时序兜底：视图比插件先就绪时不抛错", async () => {
  document.body.empty();
  const el = document.createElement("div");
  document.body.appendChild(el);
  // 现实里的最坏时序：真插件实例，但 store 还没载入过（loaded=false）
  const inst = makePlugin();
  inst.store = new Store(app, { ...inst.settings });
  const v = new WorkbenchView({ app, containerEl: el }, inst);
  v.containerEl = el; v.contentEl = el.createEl("div");
  await v.onOpen();                                            // 不应抛，且会自己把数据载进来
  assert.equal(inst.store.loaded, true, "onOpen 没把数据载进来");
  const m = new MessagesView({ app, containerEl: el.createEl("div") }, inst);
  await m.onOpen();
  assert.ok(true);
});

await t("时序：视图在插件加载中途被恢复，两边都不炸", async () => {
  document.body.empty();
  const inst = makePlugin({ autoSyncMin: 0, autoPushMin: 0 });
  let v = null;
  const origRegister = inst.registerView.bind(inst);
  inst.registerView = (type, factory) => {
    origRegister(type, factory);
    if (String(type).includes("workbench")) {           // 工厂一注册，Obsidian 就可能来建视图
      const el = document.createElement("div");
      document.body.appendChild(el);
      v = factory({ app, containerEl: el });
      v.containerEl = el; v.contentEl = el.createEl("div");
    }
  };
  const loading = inst.onload();
  await new Promise((r) => window.setTimeout(r, 0));     // 让视图的 onOpen 与 onload 抢跑
  if (v) await v.onOpen();
  await loading;                                          // onload 不能被带崩
  assert.ok(v, "视图没被建出来，用例没生效");
  assert.ok((inst.store?.tasks?.length ?? 0) >= 0);
});

await t("时序兜底：某个视图渲染炸了也不影响 onload", async () => {
  const inst = makePlugin({ autoSyncMin: 0, autoPushMin: 0 });
  const badLeaf = { view: { render() { throw new Error("boom"); } } };
  app.workspace.getLeavesOfType = () => [badLeaf];
  await inst.onload();                                         // 不应 reject
  app.workspace.getLeavesOfType = () => [];
  assert.ok(true, "onload 被视图异常带崩了");
});

await t("根目录语义：数据放 <根目录>/TLT 下，留空则用库根目录的 TLT/", async () => {
  const keep = { ...store.settings };
  const inst = makePlugin();
  await inst.applyNow();
  assert.equal(inst.settings.tasksFolder, "TLT/tasks", "根目录留空 → 数据仍在库根 TLT/");
  inst.settings.root = "90-插件运营区";
  await inst.applyNow();
  assert.equal(inst.settings.tasksFolder, "90-插件运营区/TLT/tasks");
  assert.equal(inst.settings.ideasFile, "90-插件运营区/TLT/ideas.md");
  inst.settings.root = "";
  await inst.applyNow();
  assert.equal(inst.settings.tasksFolder, "TLT/tasks", `留空应回到库根 TLT/，实际 ${inst.settings.tasksFolder}`);
  inst.settings.root = "90-插件运营区/TLT";                  // 根目录本身就叫 TLT：不再套一层
  await inst.applyNow();
  assert.equal(inst.settings.tasksFolder, "90-插件运营区/TLT/tasks");
  Object.assign(store.settings, keep);                       // 还原，别影响后面的用例
  await store.load();
});

await t("目录输入补全：Tab / 点击选中已有目录", async () => {
  document.body.empty();
  createdFolderSet.add("TLT"); createdFolderSet.add("TLT/tasks"); createdFolderSet.add("工作");
  const input = document.createElement("input");
  document.body.appendChild(input);
  attachFolderSuggest(app, input);
  input.value = "TL";
  input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  const rows = [...document.querySelectorAll(".tlt-suggest-i")].map((e) => e.textContent);
  assert.ok(rows.includes("TLT"), `候选里应有 TLT，实际 [${rows.join(" / ")}]`);
  assert.ok(!rows.includes("工作"), "不该混进不匹配的目录");
  // Tab 选中第一个
  const ev = new dom.window.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  input.dispatchEvent(ev);
  assert.equal(input.value, "TLT", `Tab 没选中，实际 ${input.value}`);
  // 点选：输入 "工作" 后 mousedown 命中
  input.value = "工"; input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  const work = [...document.querySelectorAll(".tlt-suggest-i")].find((e) => e.textContent === "工作");
  assert.ok(work, "候选里应有 工作");
  work.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  assert.equal(input.value, "工作", `点击没选中，实际 ${input.value}`);
  // 打一个不存在的目录：没有候选，也不报错
  input.value = "不存在的目录"; input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  assert.equal(document.querySelectorAll(".tlt-suggest-i").length, 0, "不存在时不该给候选");
});

await t("补全浮层挂在输入框自己的文档里（设置页可能是独立窗口）", async () => {
  const other = new JSDOM(`<!doctype html><html><body></body></html>`, { pretendToBeVisual: true });
  const od = other.window.document;
  // 另一个文档里的元素也要有 Obsidian 的 DOM 扩展
  const OP = other.window.Element.prototype;
  OP.empty = function () { while (this.firstChild) this.removeChild(this.firstChild); return this; };
  OP.addClass = function (...c) { c.forEach((x) => this.classList.add(x)); };
  OP.removeClass = function (...c) { c.forEach((x) => this.classList.remove(x)); };
  const inp = od.createElement("input");
  od.body.appendChild(inp);
  createdFolderSet.add("TLT");
  attachFolderSuggest(app, inp);
  inp.value = "TL"; inp.dispatchEvent(new other.window.Event("input", { bubbles: true }));
  const pop = [...od.querySelectorAll(".tlt-suggest")][0];
  assert.ok(pop, "浮层没进输入框所在的文档");
  assert.equal(pop.parentElement, od.body, "浮层没挂在输入框所在文档的 body 上");
  assert.ok([...od.querySelectorAll(".tlt-suggest-i")].some((e) => e.textContent === "TLT"), "候选没渲染在正确文档");
});

await t("重画：声明式页优先走框架 update()，不换成命令式", async () => {
  document.body.empty();
  let updated = 0;
  const inst = makePlugin();
  const tab = new TLTSettingTab(app, inst);
  tab.containerEl = document.createElement("div");
  tab.update = () => { updated++; };          // 框架基类在实例原型上提供 update()
  tab.rerender();
  assert.equal(updated, 1, "没有走框架的 update()");
  const inst2 = makePlugin();          // 老客户端：没有 update → 退回命令式
  const tab2 = new TLTSettingTab(app, inst2);
  tab2.containerEl = document.createElement("div");
  tab2.rerender();
  assert.ok(tab2.containerEl.querySelector(".setting-item"), "老客户端应回退到命令式渲染");
});

await t("默认目录改名：TLT/team → TLT/crew（自定义过的不动）", async () => {
  const inst = makePlugin({ teamFolder: "TLT/team" });
  await inst.migrateFolderDefaults();
  assert.equal(inst.settings.teamFolder, "TLT/crew", "老默认值应迁移");
  assert.equal(inst.settings.crewMigrated, true, "应写入迁移标记");
  const inst2 = makePlugin({ teamFolder: "我的/小组" });      // 用户自己改过
  await inst2.migrateFolderDefaults();
  assert.equal(inst2.settings.teamFolder, "我的/小组", "自定义目录不该被动");
  const inst3 = makePlugin({ teamFolder: "TLT/team", crewMigrated: true });   // 迁过一次就不再动
  await inst3.migrateFolderDefaults();
  assert.equal(inst3.settings.teamFolder, "TLT/team", "迁过一次后不该再改");
});

await t("改根目录默认把数据整棵搬过去（不再两边各留一份）", async () => {
  document.body.empty();
  const keep = { ...store.settings };
  const added = [];
  const put = (p, c) => { files[p] = c; added.push(p); };
  put("TLT/tasks/示例项目.md", "- [ ] x");
  put("TLT/crew/张三.md", "---\ntlt: staff\n---\n");
  put("TLT/ideas.md", "# 随手记");
  const inst = makePlugin();                       // 独立 store，设置不污染共享那份
  createdFolderSet.add("工作");
  const fixtureUnderTLT = Object.keys(files).filter((k) => k.startsWith("TLT/")).length;
  const renamed = [];
  const realRename = app.fileManager.renameFile;
  app.fileManager.renameFile = async (f, to) => { renamed.push([f.path, to]); await realRename(f, to); };
  inst.settings.root = "工作";
  const r = await inst.applyNow();
  assert.equal(r.pending, true, "有迁移时应先弹窗确认");
  assert.equal(renamed.length, 0, "确认之前不该动文件");
  const modal = document.querySelector(".modal");
  assert.ok(modal && /迁移 \d+ 个文件/.test(modal.textContent || ""), "弹窗应写清要迁移几个文件");
  [...modal.querySelectorAll("button")].find((b) => b.textContent === "确认搬运")
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r2) => window.setTimeout(r2, 50));
  app.fileManager.renameFile = realRename;
  const diag = JSON.stringify({ r, tasks: inst.settings.tasksFolder, root: inst.settings.root, renamed });
  assert.equal(renamed.length, fixtureUnderTLT, "应把旧目录下所有文件都搬走 | " + diag);
  assert.equal(Object.keys(files).filter((k) => k.startsWith("TLT/")).length, 0, "旧位置不该再有文件");
  assert.ok(renamed.some(([from, to]) => from === "TLT/tasks/示例项目.md" && to === "工作/TLT/tasks/示例项目.md"), "任务文件没搬到新位置");
  assert.ok(renamed.some(([, to]) => to === "工作/TLT/crew/张三.md"), "人员档案没搬");
  assert.ok(renamed.some(([, to]) => to === "工作/TLT/ideas.md"), "随手记没搬");
  Object.assign(store.settings, keep);             // 还原共享状态与夹具
  added.forEach((p) => { delete files[p]; });
});

await t("搬运通知里要写清旧目录是清空还是保留", async () => {
  const inst = makePlugin();
  createdFolderSet.add("工作");
  const said = [];
  const realPush = globalThis.__notices.push.bind(globalThis.__notices);
  globalThis.__notices.push = (m) => { said.push(m); return realPush(m); };
  inst.settings.root = "工作";
  await inst.applyNow();
  await clickModal("确认搬运");
  globalThis.__notices.push = realPush;
  const text = said.join(" | ");
  assert.ok(/已搬 \d+ 个文件到新目录/.test(text), "没报告搬了几个：" + text);
  assert.ok(/旧目录 .*已清空/.test(text), "没写清旧目录状态：" + text);
});

await t("搬不动时只给「确认搬运 / 取消更新」，取消要回滚设置", async () => {
  document.body.empty();
  files["工作/TLT/tasks/示例项目.md"] = "- [ ] 占位";        // 目标已有同名文件 → 冲突
  const inst = makePlugin();
  createdFolderSet.add("工作");
  const before = { root: inst.settings.root, appliedRoot: inst.settings.appliedRoot, tasksFolder: inst.settings.tasksFolder };
  inst.settings.root = "工作";
  const r = await inst.applyNow();
  assert.ok(r.blocked > 0, "应识别出同名冲突");
  const modal = document.querySelector(".modal");
  assert.ok(modal, "应该弹窗");
  const btns = [...modal.querySelectorAll("button")].map((b) => b.textContent);
  assert.deepEqual(btns, ["取消更新", "确认搬运"], "按钮应该是「取消更新 / 确认搬运」，实际：" + btns.join(" / "));
  // 点「取消更新」→ 设置回滚
  modal.querySelectorAll("button")[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r2) => window.setTimeout(r2, 30));
  assert.equal(inst.settings.tasksFolder, before.tasksFolder, "取消后派生路径应回滚");
  assert.equal(inst.settings.appliedRoot, before.appliedRoot, "取消后 appliedRoot 应回滚");
  assert.equal(inst.settings.root, "工作", "用户输入的目标根目录保留（只是没生效）");
  assert.equal(files["TLT/tasks/示例项目.md"] !== undefined, true, "取消后旧位置的文件还在");
  delete files["工作/TLT/tasks/示例项目.md"];
});

await t("冷启动：文件已存在时 createSafe 不算失败", async () => {
  const inst = makePlugin();
  const realCreate = app.vault.create;
  files["TLT/tasks/已存在.md"] = "x";          // 索引不认识它，但磁盘上确实有（冷启动）
  let threw = false;
  app.vault.create = async () => { throw new Error("File already exists."); };
  await inst.store.createSafe("TLT/tasks/已存在.md", "x").catch(() => { threw = true; });
  app.vault.create = realCreate;
  assert.equal(threw, false, "文件已存在时不该向上抛");
});

await t("星图滚轮缩放", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  view.viewDate = D;
  await view.onOpen();
  view.viewDate = D;
  await view.render();
  const box = document.querySelector(".tlt-star-box");
  const ring0 = document.querySelector(".tlt-star .tlt-ring");
  const before = ring0.getAttribute("r");
  const ev = new dom.window.Event("wheel", { bubbles: true, cancelable: true });
  Object.defineProperty(ev, "deltaY", { value: -120 });
  box.dispatchEvent(ev);
  const after = document.querySelector(".tlt-star .tlt-ring").getAttribute("r");
  assert.notEqual(after, before, "滚轮没改变缩放");
});

await t("点星图上的任务：只读详情 + 打开任务", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  view.viewDate = D;
  await view.onOpen();
  view.viewDate = D;
  await view.render();
  const node = document.querySelector(".tlt-star .tlt-node");
  assert.ok(node, "星图里没有节点");
  node.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.ok(document.querySelector(".tlt-peek-title"), "没弹出只读详情");
  const jump = [...document.querySelectorAll(".tlt-m-foot button")].find((b) => b.textContent.includes("打开任务"));
  assert.ok(jump, "详情里没有跳转按钮");
  jump.click();
  // 任务详情现在用输入框装标题（可直接改），所以查 .tlt-input.wide 的值
  const box = document.querySelector(".modal .tlt-input.wide");
  assert.ok(box, "跳转后没打开任务弹窗");
  assert.ok((box.value || "").length > 0, "详情弹窗里标题是空的");
});

await t("切到本月：六组（含「更远」）+ 任务行", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  assert.equal(document.querySelectorAll(".tlt-mgrp").length, 6);   // 逾期 / 要做 / 已完成 / 未分配里程碑 / 待排期 / 更远
  const names = [...document.querySelectorAll(".tlt-mgh")].map((h) => h.textContent);
  assert.ok(names.some((x) => x.includes("未分配里程碑")), `该有「未分配里程碑」这一组：${names.join(" / ")}`);
  assert.ok(document.querySelectorAll(".tlt-task").length >= 3);
});

await t("项目卡：点整体＝筛选；点名字边的小笔＝项目信息", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const total = document.querySelectorAll(".tlt-task").length;

  // 点卡片整体：筛视图（老行为回来了）
  const card = document.querySelector('.tlt-proj[data-proj="示例项目"]');
  assert.ok(card, "侧栏没有示例项目卡片");
  assert.ok(card.querySelector("[data-projedit]"), "名字边上应有一个小笔");
  card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  const shown = [...document.querySelectorAll(".tlt-task")].map((e) => e.dataset.task || "");
  assert.ok(shown.length > 0 && shown.length < total, `点卡片应筛视图：${shown.length} / ${total}`);
  assert.ok(shown.every((id) => id.includes("示例项目")), `混进了别的项目：${shown.join(" / ")}`);
  assert.equal(document.querySelectorAll(".tlt-proj.on").length, 1, "侧栏没标出选中项目");
  assert.ok(document.querySelector(".tlt-crumb-proj"), "面包屑没显示项目名");
  assert.ok(!document.querySelector(".tlt-host"), "点卡片不该弹项目信息");

  // 点小笔：弹项目信息（名称 + 描述），里面不再有「只看这个项目」
  document.querySelector('.tlt-proj[data-proj="示例项目"] [data-projedit]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const info = document.querySelector(".tlt-host");
  assert.ok(info, "点小笔应弹出项目信息");
  assert.equal(info.querySelector("[data-projname]").value, "示例项目");
  assert.ok(info.querySelector("[data-projdesc]"), "应有描述框");
  const labels = [...info.querySelectorAll("button")].map((b) => b.textContent.trim());
  assert.ok(!labels.some((l) => l.includes("只看这个项目")), `弹窗里不该再有只看这个项目：${labels.join("|")}`);
  assert.ok(labels.includes("保存"), `弹窗按钮应是 取消/保存：${labels.join("|")}`);

  // 日历视图同样受限
  const day = "2026-10-25";
  assert.ok(view.tasksForDay(day).every((t) => t.project === "示例项目"), "日历没按项目筛");

  // 里程碑视图
  view.tab = "ms";
  await view.render();
  const msProjects = [...document.querySelectorAll(".tlt-ms-p")].map((e) => e.textContent.trim());
  assert.ok(msProjects.length > 0 && msProjects.every((p) => p === "示例项目"), `里程碑没按项目筛：${msProjects.join(" / ")}`);
});

await t("项目菜单：只剩置顶/里程碑/归档/打开文件；菜单不会伸出窗口", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const more = document.querySelector(".tlt-pmore");
  assert.ok(more, "项目卡应有 ⋯");
  more.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 30));
  const items = [...document.querySelectorAll(".tlt-menu button")].map((b) => b.textContent.trim());
  assert.deepEqual(items, ["置顶项目", "新建里程碑", "归档项目", "打开项目文件"], `菜单项不对：${items.join(" | ")}`);
  // jsdom 不做布局（rect 恒为 0），所以读它写下的定位值
  const menu = document.querySelector(".tlt-menu");
  assert.ok(parseFloat(menu.style.top) >= 8, `菜单不能伸出窗口上沿，实际 top=${menu.style.top}`);
  assert.ok(parseFloat(menu.style.left) >= 8, `菜单不能伸出窗口左沿，实际 left=${menu.style.left}`);
});
await t("任务详情：字段与新建对齐（可直接改标题/项目/里程碑/标签/开始/人天）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const tid = document.querySelector(".tlt-task")?.dataset.task;
  const task = view.store.tasks.find((x) => x.id === tid);
  assert.ok(task, "夹具里没有任务");
  new TaskModal(app, view.store, task, () => {}).open();
  const labels = [...document.querySelectorAll(".modal .tlt-row-l")].map((e) => e.textContent);
  ["项目", "里程碑", "标签", "时间", "工作量", "优先级", "负责人"].forEach((want) => {
    assert.ok(labels.includes(want), `详情里缺「${want}」，实际：${labels.join(" / ")}`);
  });
  // 开始与截止在同一行；标题下不再有重复的小字
  assert.equal(document.querySelectorAll(".modal .tlt-dline input[type=date]").length, 2, "开始/截止应在同一行");
  assert.equal(document.querySelectorAll(".modal .tlt-seg").length, 2, "详情里只该有 工作量/优先级 两个分段（占比已去掉）");
  const detailBtns = [...document.querySelectorAll(".modal .tlt-quick button")].map((b) => b.textContent);
  ["今天", "明天", "三天后", "一周后"].forEach((x) => assert.ok(!detailBtns.includes(x), `详情不该再有快捷日「${x}」`));
  assert.equal(document.querySelectorAll(".modal .tlt-m-meta").length, 0, "标题下不该再有重复的项目/里程碑小字");
  assert.ok(document.querySelector(".modal .tlt-input.wide")?.value, "标题应可编辑且带当前值");
  const opts = [...document.querySelectorAll(".modal select option")].map((o) => o.value);
  assert.ok(opts.includes("示例项目") && opts.includes("__new__"), "项目应有候选也能新建");
});

await t("任务详情：改项目会把任务搬过去（含步骤）", async () => {
  const view = mount(WorkbenchView);
  await view.onOpen();
  const task = view.store.tasks.find((x) => x.project === "示例项目" && x.kind === "task");
  await view.store.moveTask(task, "论文示例", "示例里程碑：基准与实验");
  assert.ok(!(files["TLT/tasks/示例项目.md"] || "").includes(task.title), "源文件里还留着这条任务");
  assert.ok((files["TLT/tasks/论文示例.md"] || "").includes(task.title), "目标项目里没有这条任务");
});

await t("里程碑视图：开展中放上面、已完成放下面", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms";
  await view.render();
  const groups = [...document.querySelectorAll(".tlt-ms-group")].map((e) => (e.textContent || "").replace(/\d+/g, "").trim());
  assert.ok(groups.length >= 1, "没有分组标题");
  assert.equal(groups[0], "开展中", `第一组应是开展中，实际：${groups.join(" / ")}`);
  if (groups.length > 1) assert.equal(groups[1], "已完成", `第二组应是已完成，实际：${groups.join(" / ")}`);
});

await t("人员视图：一行两个 + 星图图例带样张（并说明灰点=已完成）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "staff";
  await view.render();
  // 人员：网格是两列
  const grid = document.querySelector(".tlt-staffgrid");
  assert.ok(grid, "没有人员网格");
  // jsdom 不做样式计算：直接核对样式表里的规则
  // 标签不能互相压住：按 x/y/anchor + 估宽算框，两两比较
  const wrap = [...document.querySelectorAll(".tlt-star .tlt-plab")].map((t) => {
    const str = Array.from(t.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join("");
    const w = Array.from(str).reduce((n, ch) => n + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 10 : 5.8), 0);
    const x = Number(t.getAttribute("x")), y = Number(t.getAttribute("y"));
    const a = t.getAttribute("text-anchor");
    const x0 = a === "end" ? x - w : a === "middle" ? x - w / 2 : x;
    return { str, x0: x0 - 3, x1: x0 + w + 3, y0: y - 11, y1: y + 5 };
  });
  for (let i = 0; i < wrap.length; i++) {
    for (let j = i + 1; j < wrap.length; j++) {
      const a = wrap[i], b = wrap[j];
      const hit = !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
      assert.ok(!hit, `标签压住了：「${a.str}」×「${b.str}」`);
    }
  }
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-staffgrid \{[^}]*repeat\(2,/.test(css), "人员网格不是两列");
  assert.ok(/@media \(max-width: 720px\) \{ \.tlt-staffgrid \{ grid-template-columns: 1fr/.test(css), "窄屏应退回一列");

  // 星图在日历页的「节奏」里：切回去再看图例
  view.tab = "today";
  await view.render();
  const legend = [...document.querySelectorAll(".tlt-star-legend .tlt-lg")].map((e) => e.textContent);
  assert.ok(legend.some((x) => x.includes("已完成")), `图例应说明灰点，实际：${legend.join(" | ")}`);
  ["dot", "dot done", "dia", "line"].forEach((cls) => {
    assert.ok(document.querySelector(`.tlt-star-legend i.${cls.split(" ")[0]}${cls.includes("done") ? ".done" : ""}`), `图例缺样张 ${cls}`);
  });
  assert.ok(document.querySelector(".tlt-star-wrap svg"), "星图 svg 结构变了");
});

await t("发布消息源：不再单独给名称框，地址在这一步填（说明 + 发布服务）", async () => {
  document.body.empty();
  const view = mount(MessagesView);
  await view.onOpen();
  const row = [...document.querySelectorAll(".tlt-fr")].find((x) => !x.classList.contains("add"));
  assert.ok(row, "左栏没有源行");
  row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("发布消息源"));
  assert.ok(btn, "右栏没有发布入口");
  btn.click();
  await new Promise((r) => window.setTimeout(r, 40));
  const inputs = [...document.querySelectorAll(".modal input")];
  assert.equal(inputs.length, 2, `弹窗里应是「发布服务地址」+「说明」两个输入框，实际 ${inputs.length}`);
  assert.ok((document.querySelector(".modal")?.textContent || "").includes("源名称"), "应显示源名称");
});

await t("星图：每个项目一块扇形，长项目名不截成 8 个字", async () => {
  files["TLT/tasks/能力平台-数据底座-SBDS几何路网.md"] = "# 能力平台-数据底座-SBDS几何路网\n\n## 构建\n\n- [ ] 采集道路线形 📅 2026-10-30 [owner:: [[张三]]]\n";
  await store.load();
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const wedges = [...document.querySelectorAll(".tlt-wedge")].map((e) => e.dataset.proj || "");
  assert.ok(wedges.length > 0, "没有扇形底");
  assert.ok(wedges.includes("能力平台-数据底座-SBDS几何路网"), `扇形应带项目名，实际：${wedges.join(" / ")}`);
  const labels = [...document.querySelectorAll(".tlt-plab")].map((e) => e.textContent || "");
  const long = labels.find((x) => x.startsWith("能力平台"));
  assert.ok(long && long.length > 8, `长项目名不该只剩 8 个字，实际：${long}`);
  // 完整名字留在 tooltip 里
  const title = [...document.querySelectorAll(".tlt-plab title")].map((e) => e.textContent);
  assert.ok(title.includes("能力平台-数据底座-SBDS几何路网"), "缺完整名字的 tooltip");
});

await t("发布消息源：服务不通时不许报发布成功", async () => {
  document.body.empty();
  const view = mount(MessagesView);
  await view.onOpen();
  // 地址现在在弹窗里填：先试"空地址"
  view.plugin.settings.lastHub = "";
  const before = view.store.feeds.length;
  const row = [...document.querySelectorAll(".tlt-fr")].find((x) => !x.classList.contains("add"));
  row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  [...document.querySelectorAll("button")].find((b) => b.textContent.includes("发布消息源")).click();
  await new Promise((r) => window.setTimeout(r, 40));
  const n0 = (globalThis.__notices || []).length;
  [...document.querySelectorAll(".modal button")].find((b) => b.textContent === "发布").click();
  await new Promise((r) => window.setTimeout(r, 80));
  const said = (globalThis.__notices || []).slice(n0).join(" | ");
  assert.ok(/填一下发布服务地址/.test(said), "应提示服务地址没填，实际：" + said);
  assert.equal(view.store.feeds.length, before, "服务不通时不该真的发布");

  // 填了地址但连不上：同样不许发布
  view.plugin.pingHubUrl = async () => false;
  [...document.querySelectorAll("button")].find((b) => b.textContent.includes("发布消息源"))?.click();
  await new Promise((r) => window.setTimeout(r, 40));
  const hubIn = [...document.querySelectorAll(".modal input")][0];
  assert.ok(hubIn, "发布弹窗里要有地址输入框");
  hubIn.value = "http://127.0.0.1:8787";
  [...document.querySelectorAll(".modal button")].find((b) => b.textContent === "发布")?.click();
  await new Promise((r) => window.setTimeout(r, 80));
  assert.equal(view.store.feeds.length, before, "ping 不通时也不该发布");
});

await t("发布个人源：从「个人」挪到「我发布的」（只留一份）", async () => {
  document.body.empty();
  const view = mount(MessagesView);
  await view.onOpen();
  const personal = view.store.feeds.find((f) => f.personal);
  assert.ok(personal, "夹具里没有个人源");
  const before = view.store.feeds.length;
  await view.store.publishSource(personal, { name: "对外动态" });
  await view.store.load();
  const after = view.store.feeds;
  assert.equal(after.length, before, `不该多出一个源文件（${before} → ${after.length}）`);
  assert.equal(after.filter((f) => f.personal).length, 0, "「个人」里不该还留着它");
  const pub = after.find((f) => f.name === "对外动态");
  assert.ok(pub && pub.mine && !pub.personal, "「我发布的」里没有它");
  assert.ok(pub.items.length >= 1, "消息应留在原地，不该丢");
  assert.ok(!Object.keys(files).some((k) => k === "TLT/feeds/个人.md"), "个人源文件应已改名为发布 id");

  // 再取消发布：应就地回到「个人」，消息还在
  const n = pub.items.length;
  await view.store.demoteToPersonal(pub, "个人");
  await view.store.load();
  const back = view.store.feeds.find((f) => f.personal);
  assert.ok(back, "取消发布后没回到「个人」");
  assert.ok(!view.store.feeds.some((f) => f.name === "对外动态" && f.mine && !f.personal), "「我发布的」里不该还在");
  assert.equal(back.name, "对外动态", "取消发布后应保留改名后的名字（不再改回「个人」）");
  assert.equal(back.items.length, n, `消息数应保持 ${n}，实际 ${back.items.length}`);
});

await t("新建任务：开始/截止同一行，负责人是框选而不是平铺", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const Quick = (await import("./bundle.mjs?" + Date.now())).QuickTaskModal;
  new Quick(app, view.store, () => {}).open();
  const m = document.querySelector(".modal");
  assert.equal(m.querySelectorAll(".tlt-dline input[type=date]").length, 2, "开始/截止应在同一行");
  assert.equal(m.querySelectorAll(".tlt-pickrow").length, 0, "负责人不该一上来就平铺所有人");
  assert.ok(m.querySelector(".tlt-pickpop"), "负责人应有框选面板");
  [...m.querySelectorAll("button")].find((b) => b.textContent.includes("选择")).click();
  await new Promise((r) => window.setTimeout(r, 20));
  const rows = [...m.querySelectorAll(".tlt-pickrow")];
  assert.ok(rows.length >= 1, "框选面板里应列出人员");
  // 面板要够大：固定定位、至少 300 宽、能滚出多人
  const pop = m.querySelector(".tlt-pickpop");
  const cssPop = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-pickpop \{[^}]*position: fixed/.test(cssPop), "面板应用 fixed 定位（absolute 会被弹窗裁掉）");
  assert.ok(/\.tlt-pickpop \{[^}]*width: 300px/.test(cssPop), "面板宽度至少 300px");
  assert.ok(/\.tlt-pickpop \{[^}]*max-height: 60vh/.test(cssPop), "面板高度给足（60vh）");
  assert.ok(/\.tlt-picksearch \{[^}]*width: 100%/.test(cssPop), "搜索框应占满面板宽度");
  assert.ok(!/\.tlt-picksearch[^{]*\{[^}]*width: 66px/.test(cssPop), "搜索框不该继承 .tlt-input.small 的 66px");
  // 点一个名字 → 变成已选 chip
  rows[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 10));
  assert.ok(m.querySelectorAll(".tlt-owner-chip").length === 1, "选了之后应出现已选 chip");
});

await t("任务行右键：菜单里有详情 / 删除（任务不归档）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const row = [...document.querySelectorAll(".tlt-task")].find((r) => r.textContent.includes("示例任务：报告定稿"));
  assert.ok(row, "应找到那条任务");
  row.dispatchEvent(new dom.window.MouseEvent("contextmenu", { bubbles: true, clientX: 120, clientY: 200 }));
  await new Promise((r) => setTimeout(r, 20));
  const menu = [...document.querySelectorAll(".tlt-menu-i")].map((b) => b.textContent);
  assert.ok(menu.includes("删除任务"), "右键菜单应有删除任务");
  assert.ok(!menu.includes("归档任务"), "任务不归档，菜单里不该再有归档任务");
});

await t("项目卡右键：菜单里有归档项目，确认后文件搬进 archive/", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const card = [...document.querySelectorAll(".tlt-proj")].find((c) => c.textContent.includes("示例项目"));
  assert.ok(card, "应找到「示例项目」那张卡");
  card.dispatchEvent(new dom.window.MouseEvent("contextmenu", { bubbles: true, clientX: 80, clientY: 200 }));
  await new Promise((r) => setTimeout(r, 20));
  const menu = [...document.querySelectorAll(".tlt-menu-i")].map((b) => b.textContent);
  assert.ok(menu.includes("归档项目"), `右键菜单应有归档项目，实际：${menu.join(" / ")}`);
  [...document.querySelectorAll(".tlt-menu-i")].find((b) => b.textContent === "归档项目").click();
  await new Promise((r) => setTimeout(r, 60));
  const body = document.querySelector(".modal .tlt-confirm-body")?.textContent || "";
  assert.ok(body.includes("TLT/archive/示例项目.md"), `确认框应写明去哪：${body}`);
  [...document.querySelectorAll(".modal button")].find((b) => b.textContent === "归档").click();
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(!files["TLT/tasks/示例项目.md"], "原位置应没了");
  assert.ok(files["TLT/archive/示例项目.md"], "应搬到 archive/");
});

await t("已归档项目：侧栏有分组，能展开、能还原回开展中", async () => {
  // 先归档一个项目，再看侧栏
  files["TLT/archive/示例工具.md"] = files["TLT/tasks/示例工具.md"];
  delete files["TLT/tasks/示例工具.md"];
  await store.load();
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const head = [...document.querySelectorAll(".tlt-shead-arch")].find((h) => h.textContent.includes("已归档"));
  assert.ok(head, "侧栏应有「已归档」分组");
  assert.ok(head.textContent.includes("1"), `分组应带项目数：${head.textContent}`);
  const box = document.querySelector(".tlt-archlist");
  assert.ok(box && box.classList.contains("tlt-hidden"), "默认收起（列表隐藏）");
  // 点标题就地展开（不整页重渲染，侧栏不跳回顶部）
  head.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(!document.querySelector(".tlt-archlist").classList.contains("tlt-hidden"), "点标题后应展开");
  const arch = [...document.querySelectorAll(".tlt-proj.arch")];
  assert.equal(arch.length, 1, "展开后应看到已归档项目");
  assert.ok(arch[0].textContent.includes("示例工具"), "应显示项目名");
  // 就地展开：同样的 DOM 节点还在（没有整页重建）
  assert.equal(document.querySelector(".tlt-shead-arch"), head, "展开不该重建侧栏（否则会跳回顶部）");
  // 还原
  arch[0].dispatchEvent(new dom.window.MouseEvent("contextmenu", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  const items = [...document.querySelectorAll(".tlt-menu-i")].map((b) => b.textContent);
  assert.ok(items.includes("还原到开展中"), `应有还原，实际：${items.join(" / ")}`);
  [...document.querySelectorAll(".tlt-menu-i")].find((b) => b.textContent === "还原到开展中").click();
  await new Promise((r) => setTimeout(r, 40));
  [...document.querySelectorAll(".modal button")].find((b) => b.textContent === "还原").click();
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(files["TLT/tasks/示例工具.md"], "应还原回任务目录");
  assert.ok(!files["TLT/archive/示例工具.md"], "归档区不该还有它");
});

await t("星图：项目全部画出来（不再只画前 8 个），标签用更大的字", async () => {
  // 造 11 个项目
  for (let i = 1; i <= 11; i++) {
    files[`TLT/tasks/P${i}.md`] = `# P${i}\n\n## 一期\n\n- [ ] 任务 ${i} 📅 ${D} [wl:: 10]\n`;
  }
  await store.load();
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const wedges = [...document.querySelectorAll(".tlt-star .tlt-wedge")];
  assert.ok(wedges.length >= 13, `星图应画全部项目（2 个原有 + 11 个新），实际 ${wedges.length}`);
  const labels = [...document.querySelectorAll(".tlt-star .tlt-plab")].map((t) => t.textContent);
  assert.ok(labels.length >= 13, `每个项目都该有标签，实际 ${labels.length}`);
  // 标签不能互相压住：按 x/y/anchor + 估宽算框，两两比较
  const wrap = [...document.querySelectorAll(".tlt-star .tlt-plab")].map((t) => {
    const str = Array.from(t.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join("");
    const w = Array.from(str).reduce((n, ch) => n + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 10 : 5.8), 0);
    const x = Number(t.getAttribute("x")), y = Number(t.getAttribute("y"));
    const a = t.getAttribute("text-anchor");
    const x0 = a === "end" ? x - w : a === "middle" ? x - w / 2 : x;
    return { str, x0: x0 - 3, x1: x0 + w + 3, y0: y - 11, y1: y + 5 };
  });
  for (let i = 0; i < wrap.length; i++) {
    for (let j = i + 1; j < wrap.length; j++) {
      const a = wrap[i], b = wrap[j];
      const hit = !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
      assert.ok(!hit, `标签压住了：「${a.str}」×「${b.str}」`);
    }
  }
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const m = /\.tlt-plab \{[^}]*font-size: ([0-9.]+)px/.exec(css);
  assert.ok(m && Number(m[1]) >= 9, `.tlt-plab 字号应不小于 9px，实际 ${m && m[1]}`);
});

await t("点空白处不该切主题（只认主题按钮）", async () => {
  document.body.empty();
  const calls = { theme: 0 };
  plugin.toggleTheme = () => { calls.theme++; };
  const view = mount(WorkbenchView);
  await view.onOpen();
  const blankTargets = [
    document.querySelector(".tlt-work"),
    document.querySelector(".tlt-pane"),
    document.querySelector(".tlt-tabs"),
    document.querySelector(".tlt-side"),
    document.querySelector("body"),
  ].filter(Boolean);
  for (const el of blankTargets) {
    el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.equal(calls.theme, 0, `点空白处不该切主题，实际切了 ${calls.theme} 次`);
  const btn = document.querySelector("[data-tlt-theme]");
  assert.ok(btn, "应有主题按钮");
  btn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(calls.theme, 1, "点主题按钮应切一次");

  // 模拟真实 Obsidian：body 上挂 data-theme，点空白处仍然不能切
  document.body.setAttribute("data-theme", "dark");
  const view2 = mount(WorkbenchView);
  await view2.onOpen();
  document.querySelector(".tlt-work").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(calls.theme, 1, "body 上有 data-theme 时，点空白仍不该切主题");
  document.body.removeAttribute("data-theme");
});

await t("今天的排期从「现在」开始，并跳过已占用的时段", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.viewDate = D;                     // 今天
  const t0 = view.store.tasks.find((t) => !t.done && !t.st) || view.store.tasks[0];
  const toMin = (v) => (v ? Number(v.split(":")[0]) * 60 + Number(v.split(":")[1]) : 0);

  // 按同一套规则算出期望值：现在（30 分钟向下取，不早于 9:00）→ 跳过已占用时段（块默认 1 小时）
  const now = new Date();
  const half = (m) => Math.floor(m / 30) * 30;
  let want = Math.max(9 * 60, half(now.getHours() * 60 + now.getMinutes()));
  const spans = [
    ...view.store.logs.filter((l) => l.due === D),
    ...view.store.tasks.filter((x) => x.due === D && x.st && !x.done && x.id !== t0.id),
  ].map((b) => ({ a: toMin(b.st) || 7 * 60, b: toMin(b.en) || (toMin(b.st) || 7 * 60) + 30 }))
    .filter((r) => r.b > r.a).sort((x, y) => x.a - y.a);
  for (const r of spans) { if (want + 60 <= r.a) break; if (want < r.b) want = r.b; }
  want = half(want);

  await view.scheduleTask(t0);
  await view.store.load();
  const after = view.store.tasks.find((t) => t.id === t0.id);
  const ev = view.store.logs.find((l) => l.due === D && l.taskFile === t0.file && l.title === t0.title);
  if (want + 60 > 24 * 60) {             // 深夜跑测试：这天确实排满了（时间轴是全天的，截止 24:00），不该硬塞
    assert.ok(!ev, "排满时不该写事件");
    return;
  }
  assert.ok(ev, "排期应该写成一条日程事件（logs 里一行）");
  assert.equal(toMin(ev.st), want, `应排在 ${Math.floor(want / 60)}:${String(want % 60).padStart(2, "0")}（现在=${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}），实际 ${ev.st}`);
  assert.ok(ev.en && toMin(ev.en) > toMin(ev.st), "应写入结束时间");
  assert.ok(!after.st && !after.plan, "方案C：任务行不该被写时间/排期");
  assert.ok(toMin(ev.st) >= 9 * 60, "再早也不该早于 9 点");
});

await t("日历：勾掉任务之后，它的计划块还在（只是标成已完成）", async () => {
  document.body.empty();
  files["TLT/tasks/甲项目.md"] = `# 甲项目\n\n## 一期\n\n- [x] 上午谈硬件 📅 ${D} [st:: 09:00] [en:: 12:00] [done:: ${D}] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.viewDate = D;
  await view.render();
  const doneBlk = [...document.querySelectorAll(".tlt-blk.plan")].find((b) => (b.textContent || "").includes("上午谈硬件"));
  assert.ok(doneBlk, "已完成任务的计划块不该消失（消失会被当成记录丢了）");
  assert.ok(doneBlk.classList.contains("done"), "已完成的计划块要带 done 标记（淡显 + 划掉）");
  assert.ok(/已完成/.test(doneBlk.textContent || ""), `块上的说明应写"已完成"：${doneBlk.textContent}`);
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-blk\.plan\.done\s*{[^}]*opacity/.test(css), "样式里要有已完成计划块的淡化规则");
});

await t("日记块：📝 统一贴在这一行最右端（不是跟着标题文字跑）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-daily-b\s*{[^}]*flex:\s*1/.test(css), "任务主体要占满整行，笔才会靠右");
  assert.ok(/\.tlt-daily-edit\s*{[^}]*margin-left:\s*auto/.test(css), "笔要自动推到最右端");
  assert.ok(/\.tlt-daily-trow\s*{[^}]*align-items:\s*flex-start/.test(css), "标题换行时笔要对齐首行");
});

await t("日程块：拖拽改时间 + 右键菜单（删记录 / 取消排期）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.viewDate = D;
  await view.render();
  const blk = document.querySelector(".tlt-blk");
  assert.ok(blk, "日历里应有日程块");
  assert.ok(blk.querySelector(".tlt-blk-grip"), "日程块底部应有拖拽把手");

  // 拖动 1 小时：st 应往后挪（记录块）
  const before = files["TLT/logs/" + D.slice(0, 7) + ".md"];
  const y0 = 300;
  blk.dispatchEvent(new dom.window.MouseEvent("pointerdown", { bubbles: true, clientX: 100, clientY: y0, button: 0 }));
  blk.dispatchEvent(new dom.window.MouseEvent("pointermove", { bubbles: true, clientX: 100, clientY: y0 + 84 }));
  blk.dispatchEvent(new dom.window.MouseEvent("pointerup", { bubbles: true, clientX: 100, clientY: y0 + 84 }));
  await new Promise((r) => setTimeout(r, 80));
  const afterText = files["TLT/logs/" + D.slice(0, 7) + ".md"];
  assert.notEqual(afterText, before, "拖动后应写回文件");

  // 右键菜单
  blk.dispatchEvent(new dom.window.MouseEvent("contextmenu", { bubbles: true, clientX: 120, clientY: 320 }));
  await new Promise((r) => setTimeout(r, 20));
  const menu = [...document.querySelectorAll(".tlt-menu-i")].map((b) => b.textContent);
  assert.ok(menu.some((x) => x.includes("改日期 / 时间…")), `菜单应有「改日期 / 时间…」，实际：${menu.join(" / ")}`);
  assert.ok(menu.some((x) => x.includes("删除") || x.includes("取消排期")), `菜单应有删除/取消排期，实际：${menu.join(" / ")}`);
});

await t("日历口径在 definitions 里也有一份（1.13+ 的设置页读的是它，之前只改了命令式那份）", async () => {
  const tab = new TLTSettingTab(app, makePlugin());
  const defs = tab.getSettingDefinitions();
  const flat = defs.flatMap((d) => (d.type === "group" ? d.items : [d]));
  assert.ok(flat.some((x) => x.control?.key === "dayTaskScope"), `definitions 里要有 dayTaskScope，实际 ${flat.map((x) => x.control?.key || x.name).join(" / ")}`);
  const g = defs.find((d) => d.type === "group" && d.heading === "日历");
  assert.ok(g, `definitions 里要有「日历」分节，实际 ${defs.map((d) => d.heading || d.name).join(" / ")}`);
  const keys = defs.map((d) => (d.type === "group" ? d.heading : d.name));
  assert.deepEqual(keys.filter((k) => ["目录", "日历", "口径", "消息服务", "MCP 服务", "维护"].includes(k)),
    ["目录", "日历", "口径", "消息服务", "MCP 服务", "维护"], `分节顺序：${keys.join(" / ")}`);
  // 控件写入走的就是通用的 setControlValue（bag[key] = value），键在 pick 的联合类型里放开了
  await tab.setControlValue("dayTaskScope", "span");
});

await t("「任务」页签角标：数今天到期+逾期；设置里可关（默认开）", async () => {
  document.body.empty();
  const inst = makePlugin();                     // 真插件：设置页和视图共用同一份 settings
  const view = new WorkbenchView(leaf, inst);
  view.containerEl = document.createElement("div");
  view.contentEl = document.createElement("div");
  view.containerEl.appendChild(view.contentEl);
  document.body.appendChild(view.containerEl);
  await view.onOpen();
  const settingTab = new TLTSettingTab(app, inst);
  const pad2 = (n) => String(n).padStart(2, "0");
  const d = (k) => { const x = new Date(Date.now() + k * 864e5); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; };
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/角标演示.md"] = `# 角标演示（测试）\n\n## 一期\n\n`
    + `- [ ] 今天到期的甲 📅 ${d(0)} [scope:: 工作] [created:: ${d(-3)}]\n`
    + `- [ ] 今天到期的乙 📅 ${d(0)} [scope:: 工作] [created:: ${d(-3)}]\n`
    + `- [ ] 早就逾期的丙 📅 ${d(-4)} [scope:: 工作] [created:: ${d(-9)}]\n`
    + `- [ ] 以后要做的丁 📅 ${d(5)} [scope:: 工作] [created:: ${d(-1)}]\n`
    + `- [ ] 没排期的戊 [scope:: 工作] [created:: ${d(-1)}]\n`
    + `- [x] 已经做完的己 📅 ${d(-2)} [done:: ${d(-1)}] [scope:: 工作] [created:: ${d(-9)}]\n`;
  await view.store.load();
  const badgeOf = () => [...view.contentEl.querySelectorAll(".tlt-tab")].map((b) => ({
    页签: b.dataset.tab, 角标: b.querySelector(".tlt-tabnum")?.textContent || "" }));

  view.store.settings.taskBadge = undefined;      // 没写过 = 默认开
  view.tab = "today";
  await view.render();
  let bs = badgeOf();
  const monthTab = bs.find((x) => x.页签 === "month");
  assert.equal(monthTab.角标, "3", `角标＝今天到期 2 + 逾期 1：${JSON.stringify(bs)}`);
  assert.ok(bs.filter((x) => x.角标).length === 1, `角标只挂在「任务」页签上：${JSON.stringify(bs)}`);
  const badge = [...view.contentEl.querySelectorAll(".tlt-tab")].find((b) => b.dataset.tab === "month").querySelector(".tlt-tabnum");
  assert.match(badge.title, /今天到期 \+ 逾期：3 条/, `角标悬停要写清口径：${badge.title}`);

  // 关掉：界面上立刻没有角标（设置面板走的是 setControlValue → refreshAll）
  await settingTab.setControlValue("taskBadge", false);
  await new Promise((r) => setTimeout(r, 120));
  await view.render();
  assert.equal(badgeOf().find((x) => x.页签 === "month").角标, "", "关掉之后不该再有角标");
  assert.equal(inst.settings.taskBadge, false, "关掉要落进设置");

  // 设置项本身：声明式里要有这个开关（1.13+ 读那份）
  const defs = settingTab.getSettingDefinitions();
  const toggle = defs.flatMap((x) => x.items ?? [x]).find((x) => x.control?.key === "taskBadge");
  assert.ok(toggle, "声明式设置里要有 taskBadge");
  assert.equal(toggle.control.type, "toggle", `该是开关控件：${toggle?.control?.type}`);
  assert.equal(toggle.control.defaultValue, true, "默认值是开");
  assert.equal(settingTab.getControlValue("taskBadge"), false, "刚关掉，读出来该是 false");
  await settingTab.setControlValue("taskBadge", true);
  assert.equal(settingTab.getControlValue("taskBadge"), true, "再打开读出来该是 true");

  // 一条都不沾（全做完/全在未来）→ 不显示角标
  await settingTab.setControlValue("taskBadge", true);
  files["TLT/tasks/角标演示.md"] = `# 角标演示（测试）\n\n## 一期\n\n- [ ] 以后要做的丁 📅 ${d(5)} [scope:: 工作] [created:: ${d(-1)}]\n`;
  await view.store.load();
  await view.render();
  assert.equal(badgeOf().find((x) => x.页签 === "month").角标, "", "没有今天到期/逾期的就不显示角标");
  delete files["TLT/tasks/角标演示.md"];
  view.store.settings.taskBadge = undefined;
});

await t("跨天跟进：第二天打开（心跳错过也算）日历滚到今天；停在未来/当天不抢", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const pad2 = (n) => String(n).padStart(2, "0");
  const d = (k) => { const x = new Date(Date.now() + k * 864e5); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; };
  const today = d(0), yesterday = d(-1), tomorrow = d(1);

  // ① 跨天 + 停在昨天 → 跟到今天（哪怕当时不在日历页签上）
  view.tab = "month"; view.calView = "d"; view.viewDate = yesterday;
  view.nowDay = yesterday;                          // 假装"上次看到的一天"还是昨天
  view.tickNow(new Date());
  assert.equal(view.viewDate, today, `跨天后该跟到今天：${view.viewDate}`);

  // ② 停在未来 → 不动（用户特意翻到明天看）
  view.viewDate = tomorrow; view.nowDay = yesterday;
  view.tickNow(new Date());
  assert.equal(view.viewDate, tomorrow, "停在未来的不该被拽回来");

  // ③ 在别的页签上跨天：角标要就地更新（数量归"今天"，不能等下次重画）
  view.tab = "month"; view.calView = "d"; view.viewDate = yesterday;
  view.nowDay = yesterday;
  await view.render();
  const tabBtn = [...view.contentEl.querySelectorAll(".tlt-tab")].find((b) => b.dataset.tab === "month");
  view.tickNow(new Date());
  assert.ok(tabBtn.querySelector(".tlt-tabnum"), "跨天后角标要还在（就地刷新那条路）");

  // ④ 心跳根本没跑（睡了一夜）：重画时的兜底也要跟
  view.viewDate = yesterday; view.nowDay = yesterday;
  await view.render();
  assert.equal(view.viewDate, today, "重画也要把日历跟到今天");

  // ⑤ 同一会话里手动翻到昨天：没跨天，不许抢
  view.viewDate = yesterday; view.nowDay = today;
  await view.render();
  assert.equal(view.viewDate, yesterday, "没跨天时别抢用户的浏览位置");
});

await t("「改日期 / 时间…」：手动把日程挪到别的天与时间段（不用先删再建）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/logs/2026-11.md"] = `# 记录 2026-11\n\n## ${D}\n\n- 09:30–11:00 要挪走的记录\n  > 第一行：谈了什么\n  > 第二行：下一步\n`;
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = D;
  await view.render();
  const blk = [...view.contentEl.querySelectorAll(".tlt-blk")].find((b) => b.textContent.includes("要挪走的记录"));
  assert.ok(blk, "先要有这个记录块");
  blk.dispatchEvent(new dom.window.MouseEvent("contextmenu", { bubbles: true, clientX: 100, clientY: 300 }));
  await new Promise((r) => setTimeout(r, 20));
  const item = [...document.querySelectorAll(".tlt-menu-i")].find((b) => b.textContent.includes("改日期 / 时间…"));
  assert.ok(item, "菜单里要有改日期 / 时间…");
  item.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  const modal = document.querySelector(".tlt-modal");
  assert.ok(modal, "要弹出改日程弹窗");
  const [dayIn, stIn, enIn] = [...modal.querySelectorAll("input")];
  assert.equal(dayIn.type, "date");
  dayIn.value = "2026-11-20"; stIn.value = "13:00"; enIn.value = "14:30";
  [...modal.querySelectorAll("button")].find((b) => b.textContent === "保存").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 120));
  const src = files["TLT/logs/2026-11.md"];
  assert.ok(src.includes("## 2026-11-20"), `日期要挪过去：${src}`);
  assert.ok(/13:00\s*[–-]\s*14:30/.test(src), `时间要改掉：${src}`);
  assert.ok(!src.includes("09:30–11:00 要挪走的记录"), "旧位置不该还留着");
  // 用户 2026-11-30 报：搬完之后正文重复了一份（newLogLine 已经带了 `  > 正文`，这里又拼了一遍）
  assert.equal((src.match(/第一行：谈了什么/g) || []).length, 1, `正文不许重复：\n${src}`);
  assert.ok(src.includes("第二行：下一步"), "正文要跟着搬过去");
  assert.ok(src.indexOf("第一行：谈了什么") > src.indexOf("13:00–14:30"), "正文要在挪过去的那条下面");

  // 跨月搬也要不重复（同一个毛病的另一条分支）
  await view.store.load();
  const lg = view.store.logs.find((x) => x.title === "要挪走的记录");
  assert.ok(lg, "重读后要有这条记录");
  await view.store.moveLogToDate(lg, "2026-12-03");
  const dec = files["TLT/logs/2026-12.md"] || "";
  assert.ok(dec.includes("## 2026-12-03"), `跨月要落到 12 月文件：${dec}`);
  assert.equal((dec.match(/第一行：谈了什么/g) || []).length, 1, `跨月搬也不许重复：\n${dec}`);
  assert.ok(!(files["TLT/logs/2026-11.md"] || "").includes("第一行：谈了什么"), "原文件里要清干净");
  delete files["TLT/logs/2026-11.md"]; delete files["TLT/logs/2026-12.md"];
});

await t("挂错的日程块能在块详情里单独改名（不动任务本身）", async () => {
  document.body.empty();
  files["TLT/tasks/块改名.md"] = `# 块改名（测试）\n\n## 一期\n\n`
    + `- [ ] 交周报 📅 ${D} [scope:: 工作] [created:: ${D}]\n`
    + `- [ ] 整理台账 📅 ${D} [scope:: 工作] [created:: ${D}]\n`;
  files["TLT/logs/2026-11.md"] = `# 记录 2026-11\n\n## ${D}\n\n- 09:00–10:00 交周报 [proj:: 块改名] [todo:: TLT/tasks/块改名.md]\n`;
  await store.load();
  const log = store.logs.find((l) => l.title === "交周报");
  assert.ok(log, "夹具事件要在");
  const modal = new LogModal(app, store, log, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 120));
  assert.ok(modal.contentEl.querySelector(".tlt-log-title-ro"), "任务事件的标题应是只读展示");
  const renameBtn = [...modal.contentEl.querySelectorAll("button")].find((b) => (b.textContent || "").includes("改这条的名字"));
  assert.ok(renameBtn, `要有「改这条的名字…」逃生口：${[...modal.contentEl.querySelectorAll("button")].map((b) => b.textContent).join(" / ")}`);
  renameBtn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 100));
  const prompt = document.querySelector(".tlt-modal[data-x], .modal .tlt-input-title") || [...document.querySelectorAll("input")].find((i) => i.value === "交周报");
  const input = prompt && prompt.tagName === "INPUT" ? prompt : document.querySelector("input.tlt-input-title");
  assert.ok(input, "要点出改名输入框");
  input.value = "整理台账";
  [...document.querySelectorAll(".tlt-modal, .modal-container")].length; // noop
  const okBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "确定");
  assert.ok(okBtn, "提示框要有确定");
  okBtn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const text = files["TLT/logs/2026-11.md"];
  assert.ok(text.includes("09:00–10:00 整理台账"), `这一条的名字要改成整理台账：\n${text}`);
  assert.ok((files["TLT/tasks/块改名.md"].match(/交周报/g) || []).length === 1, "任务本身的名字不能被改");
  await store.load();
  const ev2 = store.logs.find((l) => l.title === "整理台账" && l.file === "TLT/logs/2026-11.md");
  assert.equal(store.taskForEvent(ev2)?.title, "整理台账", "改完名字后这条块要重新认到整理台账");
  delete files["TLT/tasks/块改名.md"]; delete files["TLT/logs/2026-11.md"];
});

await t("任务改名只动自己的日程事件行；同文件其他任务的事件不许被改（2026-12-11 报的 bug）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/tasks/改名认领.md"] = `# 改名认领（测试）\n\n## 一期\n\n`
    + `- [ ] 交周报 📅 ${D} [scope:: 工作] [created:: ${D}]\n`
    + `- [ ] 整理台账 📅 ${D} [scope:: 工作] [created:: ${D}]\n`;
  files["TLT/logs/2026-11.md"] = `# 记录 2026-11\n\n## ${D}\n\n`
    + `- 09:00–10:00 交周报 [proj:: 改名认领] [todo:: TLT/tasks/改名认领.md]\n`
    + `- 10:00–11:00 整理台账 [proj:: 改名认领] [todo:: TLT/tasks/改名认领.md]\n`;
  await view.store.load();
  const store = view.store;

  // ① 认领规则：按"文件+标题"；文件里有两条任务时，对不上就只能算普通记录
  const evA = store.logs.find((l) => l.title === "交周报");
  const evB = store.logs.find((l) => l.title === "整理台账");
  assert.equal(store.taskForEvent(evA)?.title, "交周报", "按文件+标题要认到交周报");
  assert.equal(store.taskForEvent(evB)?.title, "整理台账", "按文件+标题要认到整理台账");
  const ghost = { ...evA, title: "不存在的任务名" };
  assert.equal(store.taskForEvent(ghost), undefined, "文件里有两条任务、标题又对不上时不许瞎认（以前会认成第一条）");

  // ② 改名：只改自己那条事件行
  const tA = store.tasks.find((x) => x.title === "交周报");
  await store.setTitle(tA, "交周报（改名后）");
  const text = files["TLT/logs/2026-11.md"];
  assert.ok(text.includes("交周报（改名后）"), `自己的事件行要跟着改名：\n${text}`);
  assert.ok(text.includes("整理台账"), `同文件其他任务的事件不许被动：\n${text}`);
  assert.equal((text.match(/整理台账/g) || []).length, 1, "其他任务的标题不该出现两份");

  // ③ 单任务文件仍然允许兜底（老数据里标题和任务名对不上时还能挂上）
  files["TLT/tasks/只有一条.md"] = `# 只有一条（测试）\n\n## 一期\n\n- [ ] 唯一的活 📅 ${D} [scope:: 工作] [created:: ${D}]\n`;
  files["TLT/logs/2026-11.md"] = `# 记录 2026-11\n\n## ${D}\n\n- 10:00–11:00 老名字的块 [todo:: TLT/tasks/只有一条.md]\n`;
  await store.load();
  const evSingle = store.logs.find((l) => l.title === "老名字的块");
  assert.equal(store.taskForEvent(evSingle)?.title, "唯一的活", "文件里只有一条任务时，标题对不上也应该兜底挂上");
  delete files["TLT/tasks/改名认领.md"]; delete files["TLT/tasks/只有一条.md"]; delete files["TLT/logs/2026-11.md"];
});

await t("块里面名称优先：矮块收掉时间行；标题可换两行（CSS 断言）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-blk-t,\s*\.tlt-wbt\s*\{[^}]*white-space:\s*normal/.test(css), "标题要能换行，不能 nowrap 一截了事");
  assert.ok(/\.tlt-blk-c\.tlt-blk-tight\s+\.tlt-blk-m\s*\{\s*display:\s*none/.test(css), "矮块要收掉时间行");
  assert.ok(/\.tlt-wblk\.tlt-wblk-tight\s+\.tlt-wbm\s*\{\s*display:\s*none/.test(css), "周视图矮块也要收掉时间行");
  // 渲染：30 分钟的块（84px/小时 → 42px）应带 tight，不带 short
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/tasks/块高.md"] = `# 块高（测试）\n\n## 一期\n\n- [ ] 半小时的块 📅 ${D} [st:: 14:00] [en:: 14:30] [plan:: ${D}] [created:: ${D}]\n- [ ] 十分钟的块 📅 ${D} [st:: 15:00] [en:: 15:10] [plan:: ${D}] [created:: ${D}]\n`;
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = D;
  await view.render();
  const byTitle = (name) => [...view.contentEl.querySelectorAll(".tlt-blk")].find((b) => b.textContent.includes(name));
  const half = byTitle("半小时的块"), tiny = byTitle("十分钟的块");
  assert.ok(half?.querySelector(".tlt-blk-c.tlt-blk-tight"), "30 分钟的块应是 tight（藏时间、两行标题）");
  assert.ok(tiny?.querySelector(".tlt-blk-c.tlt-blk-short"), "10 分钟的块应是 short（一行标题）");
  delete files["TLT/tasks/块高.md"];
});

await t("周视图滚动位置：重渲/fit 之后不能被清成 0（拖动日程就跳回 0 点那个 bug）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/tasks/滚动恢复.md"] = `# 滚动恢复（测试）\n\n## 一期\n\n- [ ] 滚动用例 📅 ${D} [st:: 14:00] [en:: 15:00] [plan:: ${D}] [created:: ${D}]\n`;
  await view.store.load();
  view.tab = "today"; view.calView = "w"; view.viewDate = D; view.weekScroll = null; view.renderedWeek = "";
  await view.render();
  const sc = () => view.contentEl.querySelector(".tlt-wscroll");
  assert.ok(sc(), "周视图要有滚动壳");
  // jsdom 量不到真实高度：手动给一个，模拟"真的能滚"
  Object.defineProperty(sc(), "clientHeight", { value: 400, configurable: true });
  sc().scrollTop = 300;
  sc().dispatchEvent(new dom.window.Event("scroll"));           // 边滚边记
  assert.equal(view.weekScroll?.top, 300, `滚动位置要记住，实际 ${JSON.stringify(view.weekScroll)}`);
  await view.refresh();                                          // 拖动落盘后的那次重渲
  await new Promise((r) => setTimeout(r, 200));
  const sc2 = view.contentEl.querySelector(".tlt-wscroll");
  Object.defineProperty(sc2, "clientHeight", { value: 400, configurable: true });
  sc2.scrollTop = 0;                                             // 模拟 fit 把 scrollTop 清成 0
  view.reapplyStoredScroll();
  assert.equal(sc2.scrollTop, 300, `补一次恢复后应回到 300，实际 ${sc2.scrollTop}`);
  delete files["TLT/tasks/滚动恢复.md"];
});

await t("手机档日期选择器：日/周/月/年 独占一行，‹ 日期 › 回到今天 在下面排成一行（不折成两行）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-root\[data-tier="phone"\] \.tlt-calview\s*\{\s*flex:\s*1 0 100%/.test(css), "手机档分段控件要独占一行");
  assert.ok(/\.tlt-root\[data-tier="phone"\] \.tlt-dbar \.tlt-dhint\s*\{\s*display:\s*none/.test(css), "手机档把那条统计藏掉，别把选择器挤下去");
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  Object.defineProperty(view.contentEl, "clientWidth", { value: 390, configurable: true });
  view.tab = "today"; view.calView = "w"; view.viewDate = "2026-11-11";
  await view.render();
  const lab = view.contentEl.querySelector(".tlt-dbar .tlt-dlabel");
  assert.equal(lab.textContent.replace(/\s+/g, ""), "11月9日–15日第46周", `手机档要用短日期，实际 ${lab.textContent}`);
  const bar = view.contentEl.querySelector(".tlt-dbar");
  const kids = [...bar.children].map((c) => c.className.split(" ")[0]);
  assert.deepEqual(kids.slice(0, 5), ["tlt-seg", "tlt-dnav", "tlt-dlabel", "tlt-dnav", "tlt-btn"], `选择器顺序：${kids.join(" / ")}`);
  assert.ok(!bar.querySelector(".tlt-dhint"), "手机档不该有那条记录/未排的统计");
  Object.defineProperty(view.contentEl, "clientWidth", { value: 0, configurable: true });
});

await t("手机档周视图：整周 7 列都在（挤不下就横滑，不是只画一天）；列宽由 --tlt-wcolw 定", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/tasks/手机周.md"] = `# 手机周（测试）\n\n## 一期\n\n`
    + `- [ ] 周一的活 📅 2026-11-09 [st:: 14:00] [en:: 14:30] [plan:: 2026-11-09] [created:: 2026-11-09]\n`
    + `- [ ] 周三上午的会 📅 2026-11-11 [st:: 09:30] [en:: 10:30] [plan:: 2026-11-11] [created:: 2026-11-11]\n`
    + `- [ ] 周三另一个会 📅 2026-11-11 [st:: 09:30] [en:: 10:30] [plan:: 2026-11-11] [created:: 2026-11-11]\n`;
  await view.store.load();
  // 让 measureTier 真的判成手机档：容器宽度 < 620（jsdom 量不到就手动给一个）
  Object.defineProperty(view.contentEl, "clientWidth", { value: 390, configurable: true });
  view.tab = "today"; view.calView = "w"; view.viewDate = "2026-11-11";
  await view.render();

  const cols = () => [...view.contentEl.querySelectorAll(".tlt-wcol")];
  assert.equal(cols().length, 7, `手机档也要画满整周 7 列，实际 ${cols().length}`);
  const heads = [...view.contentEl.querySelectorAll(".tlt-whead .tlt-wd")];
  assert.equal(heads.length, 7, "上面仍是整周 7 格");
  assert.ok(heads.every((h) => h.querySelector(".tlt-wdn2")), "每格带当天条数");
  const wed = heads.find((h) => h.dataset.day === "2026-11-11");
  const wedCol = view.contentEl.querySelector('.tlt-wcol[data-day="2026-11-11"]');
  const nBody = wedCol.querySelectorAll(".tlt-wblk").length;
  assert.ok(nBody >= 2, `周三那一列至少要有我放进去的两条，实际 ${nBody}`);
  assert.ok(view.contentEl.querySelector(".tlt-wscroll .tlt-whead"), "手机档日期头要放进横向滚动容器里（跟列一起滑）");
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/data-tier="phone"\]\s*\{[^}]*--tlt-wcolw:\s*148px/.test(css), "手机档列宽变量要有");
  assert.ok(/data-tier="phone"\] \.tlt-wscroll\s*\{[^}]*overflow-x:\s*auto/.test(css), "要能横向滑");
  // 点周一列头 → 进那天的日视图（桌面上就是这个手感）
  heads.find((h) => h.dataset.day === "2026-11-09").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 700));       // 点一下会走一次 ensureData + render
  assert.equal(view.viewDate, "2026-11-09", `点日期应换天，实际 ${view.viewDate}`);
  assert.equal(view.calView, "d", "点列头＝进那天的日视图");
  delete files["TLT/tasks/手机周.md"];
  Object.defineProperty(view.contentEl, "clientWidth", { value: 0, configurable: true });
});

await t("tlt-daily：编辑视图那份也要跟着工作台更新（宿主上记了源码就用当前实例重画，旧闭包不算数）", async () => {
  document.body.empty();
  const n0 = new Date();
  const TS = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, "0")}-${String(n0.getDate()).padStart(2, "0")}`;
  const path = `70-生活/diary/2026/${TS.replace(/-/g, "")}.md`;
  files["TLT/tasks/日记同步.md"] = `# 日记同步（测试）\n\n## 一期\n\n- [ ] 编辑视图要同步的任务 📅 ${TS} [est:: 1]\n`;
  await store.load();
  const inst = makePlugin();
  inst.app = app;
  inst.store = store;

  // 模拟"编辑视图"和"阅读视图"各有一份块：两份都只记了源码（新版处理器会这么做）
  const makeHost = (stale) => {
    const host = document.createElement("div");
    host.className = "tlt-daily-host block-language-tlt-daily";
    host.__tltSrc = ""; host.__tltPath = path;
    host.__tltDraw = () => { if (stale) host.textContent = "旧闭包画的（不该用到）"; };
    document.body.appendChild(host);
    return host;
  };
  const editHost = makeHost(true);
  const readHost = makeHost(true);

  await inst.refreshDailyBlocks();
  await new Promise((r) => setTimeout(r, 260));
  for (const [name, h] of [["编辑视图", editHost], ["阅读视图", readHost]]) {
    assert.ok(!h.textContent.includes("旧闭包"), `${name}不该走旧闭包`);
    assert.ok(h.querySelector(".tlt-daily-row"), `${name}应该真的画出来了`);
    assert.ok(h.textContent.includes("编辑视图要同步的任务"), `${name}里要有那条任务`);
    const cb = h.querySelector(".tlt-daily-row .tlt-daily-cb");
    assert.ok(cb && !cb.classList.contains("on"), `${name}初始应是未完成`);
  }

  // 工作台里勾完 → 重读数据 → 两个视图都要变
  const t1 = store.tasks.find((x) => x.title === "编辑视图要同步的任务");
  await store.toggleTask(t1);
  await store.load();
  await inst.refreshDailyBlocks();
  await new Promise((r) => setTimeout(r, 260));
  for (const [name, h] of [["编辑视图", editHost], ["阅读视图", readHost]]) {
    assert.ok(h.textContent.includes("今日已完成"), `${name}勾完应进「今日已完成」：${h.textContent.slice(0, 40)}`);
  }
  delete files["TLT/tasks/日记同步.md"];
});

await t("日视图清单：我的 / 归属 / 近期窗口 / 折叠 10 条（0.9.97 口径）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const D2 = "2026-11-11";
  files["TLT/crew/甲.md"] = `---\ntlt: staff\nrole: 算法\ncapacity: 100\ndays: 5\nstatus: active\n---\n`;
  files["TLT/crew/乙.md"] = `---\ntlt: staff\nrole: 算法\ncapacity: 100\ndays: 5\nstatus: active\n---\n`;
  const lines = [
    `- [ ] 我的工作开展中 🛫 2026-11-01 📅 2026-11-15 [owner:: [[甲]]] [scope:: 工作] [created:: 2026-11-01]`,
    `- [ ] 别人的开展工作 🛫 2026-11-01 📅 2026-11-15 [owner:: [[乙]]] [scope:: 工作] [created:: 2026-11-01]`,
    `- [ ] 没分派的开展工作 🛫 2026-11-01 📅 2026-11-15 [scope:: 工作] [created:: 2026-11-01]`,
    `- [ ] 我的个人事项 🛫 2026-11-01 📅 2026-11-15 [owner:: [[甲]]] [scope:: 个人] [created:: 2026-11-01]`,
    `- [ ] 我的远期活 🛫 2026-11-01 📅 2026-12-31 [owner:: [[甲]]] [scope:: 工作] [created:: 2026-11-01]`,
    `- [ ] 我的更远未开工 🛫 2026-12-15 📅 2026-12-31 [owner:: [[甲]]] [scope:: 工作] [created:: 2026-11-01]`,
    `- [ ] 今天截止的活 📅 ${D2} [owner:: [[甲]]] [scope:: 工作] [created:: 2026-11-01]`,
  ];
  files["TLT/tasks/清单口径.md"] = `# 清单口径（测试）\n\n## 一期\n\n${lines.join("\n")}\n`;
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = D2;
  // 候选 chip 的 title 现在会带状态后缀（" · 逾期/进行中/未开始"），断言只关心任务名
  const titles = () => [...view.contentEl.querySelectorAll(".tlt-chipq")]
    .map((c) => c.title.replace(/ · (未开始|进行中|逾期)$/, ""));

  // ① 不设「我是谁」+ span + 默认全部归属：所有人、工作+个人都进来，但远期被 7 天窗口挡住
  Object.assign(view.store.settings, { whoAmI: "", dayTaskScope: "span", dayWho: "me", dayScope: "all", recentDays: 7 });
  await view.render();
  let all = titles();
  assert.ok(all.includes("别人的开展工作"), `没设我是谁时不该按人员过滤：${all.join(" / ")}`);
  assert.ok(all.includes("我的个人事项"), "默认应该工作+个人都看");
  // 2026-11-26 改：已经开工的（🛫 已到）不管 📅 多远都要在；窗口只管还没开工的
  assert.ok(all.includes("我的远期活"), "已开工的即使 📅 超过 7 天也要在");
  assert.ok(!all.includes("我的更远未开工"), "还没开工、📅 又在窗口外的不该进来");
  assert.ok(view.contentEl.querySelector(".tlt-box-filters"), "要有过滤条");
  assert.deepEqual([...view.contentEl.querySelectorAll(".tlt-box-filters .tlt-mini")].map((b) => b.textContent),
    ["全部", "工作", "个人"], "没设「我是谁」时不显示「我的」");

  // ② 设了我是谁 + 我的：只留我名下的（未分派不算）
  view.store.settings.whoAmI = "甲";
  await view.render();
  all = titles();
  assert.ok(all.includes("我的工作开展中"), "我的要留下");
  assert.ok(!all.includes("别人的开展工作"), "别人的要去掉");
  assert.ok(!all.includes("没分派的开展工作"), "未分派的不算我的（用户明确）");
  assert.deepEqual([...view.contentEl.querySelectorAll(".tlt-box-filters .tlt-mini")].map((b) => b.textContent),
    ["全部", "工作", "个人", "我的"], "过滤条顺序：全部 / 工作 / 个人 / 我的，且不重复");

  // ③ 归属切工作 / 个人
  view.store.settings.dayScope = "work";
  await view.render();
  assert.ok(titles().includes("我的工作开展中") && !titles().includes("我的个人事项"), "只看工作时个人不该出现");
  view.store.settings.dayScope = "personal";
  await view.render();
  assert.ok(titles().includes("我的个人事项") && !titles().includes("我的工作开展中"), "只看个人时工作不该出现");
  view.store.settings.dayScope = "all";

  // ④ 窗口 0 = 不设上限
  view.store.settings.recentDays = 0;
  await view.render();
  assert.ok(titles().includes("我的远期活"), "0 = 不设上限，远期要回来");
  assert.ok(titles().includes("我的更远未开工"), "0 = 不设上限：还没开工的远期也要回来（窗口关掉）");
  view.store.settings.recentDays = 7;

  // ⑤ 10 条上限 + 展开（另外补 9 条今天的活，让"我的"总数超过 10）
  const extra = Array.from({ length: 9 }, (_, i) => `- [ ] 批量活 ${i + 1} 📅 ${D2} [owner:: [[甲]]] [scope:: 工作] [created:: 2026-11-01]`).join("\n");
  files["TLT/tasks/清单批量.md"] = `# 清单批量（测试）\n\n## 一期\n\n${extra}\n`;
  await view.store.load();
  await view.render();
  const count = [...view.contentEl.querySelectorAll(".tlt-chipq")].length;
  assert.equal(count, 10, `默认最多 10 条，实际 ${count}`);
  const more = view.contentEl.querySelector("[data-unsmore]");
  assert.ok(more && more.textContent.includes("还有"), "超出要有「还有 N 条…」");
  more.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const after = [...view.contentEl.querySelectorAll(".tlt-chipq")].length;
  assert.ok(after > 10, `点开之后要变多，实际 ${after}`);

  Object.assign(view.store.settings, { whoAmI: "", dayWho: "me", dayScope: "all", recentDays: 7, dayTaskScope: "due" });
  delete files["TLT/tasks/清单口径.md"]; delete files["TLT/tasks/清单批量.md"];
  delete files["TLT/crew/甲.md"]; delete files["TLT/crew/乙.md"];
});

await t("任务详情的备注＝整条（通用说明 + 按天条目都看得到、改得动）；日程块菜单不再重复提供写当天备注", async () => {
  document.body.empty();
  files["TLT/tasks/备注整合.md"] = `# 备注整合（测试）\n\n## 一期\n\n- [ ] 带两天备注的活 📅 ${D} [created:: ${D}]\n  > 通用：进门找前台\n  > ${D}：今天和甲方对了口径\n`;
  await store.load();
  const task = store.tasks.find((x) => x.title === "带两天备注的活");
  assert.ok(task, "夹具任务要在");
  const modal = new TaskModal(app, store, task, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 80));
  const box = modal.contentEl.querySelector(".tlt-mdf-ta");
  assert.ok(box, "详情里要有备注输入框");
  const shown = box.value ?? box.textContent;
  assert.ok(shown.includes("通用：进门找前台"), `详情要能看到通用说明：${shown}`);
  assert.ok(shown.includes(`${D}：今天和甲方对了口径`), `详情要能看到当天的条目（用户报的 bug）：${shown}`);

  // 改一改再保存：整条一起写回去，按天条目不能丢
  box.value = shown + `\n> ${D}：又补了一句`;
  box.dispatchEvent(new dom.window.MouseEvent("input", { bubbles: true }));
  [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "保存")
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 250));
  const text = files["TLT/tasks/备注整合.md"];
  assert.ok(text.includes("通用：进门找前台") && text.includes("今天和甲方对了口径") && text.includes("又补了一句"),
    `保存后三条都在：\n${text}`);
  delete files["TLT/tasks/备注整合.md"];
});

await t("删掉日程块时，那一天记的备注也一起清掉（其他天的备注不动）", async () => {
  document.body.empty();
  const day = (n) => { const d = new Date(Date.parse(D) + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const d1 = day(1), d2 = day(2);
  files["TLT/tasks/删块清备注.md"] = `# 删块清备注（测试）\n\n## 一期\n\n- [ ] 两天都排的活 📅 ${day(3)} [created:: ${D}]\n  > ${d1}：第一天记的内容\n  > ${d2}：第二天记的内容\n`;
  files[`TLT/logs/${d1.slice(0, 7)}.md`] = `# 记录 ${d1.slice(0, 7)}\n\n## ${d1}\n\n- 09:30–10:30 两天都排的活 [todo:: TLT/tasks/删块清备注.md]\n\n## ${d2}\n\n- 14:00–15:00 两天都排的活 [todo:: TLT/tasks/删块清备注.md]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.viewDate = d1;
  await view.render();
  const blk = [...view.contentEl.querySelectorAll(".tlt-blk.tevent")].find((b) => (b.textContent || "").includes("两天都排的活"));
  assert.ok(blk, "第一天要有任务日程块");
  blk.dispatchEvent(new dom.window.MouseEvent("contextmenu", { bubbles: true, clientX: 100, clientY: 300 }));
  await new Promise((r) => window.setTimeout(r, 20));
  const del = [...document.querySelectorAll(".tlt-menu-i")].find((b) => b.textContent.includes("删除这个日程块"));
  assert.ok(del, "菜单里要有「删除这个日程块」");
  del.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const confirm = document.querySelector(".tlt-modal");
  assert.ok(confirm && confirm.textContent.includes("备注"), `删之前要提示会连备注一起删：${confirm ? confirm.textContent.slice(0, 80) : "没有弹窗"}`);
  [...confirm.querySelectorAll("button")].find((b) => b.textContent === "删除")
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 250));
  await store.load();
  assert.ok(!store.logs.some((l) => l.due === d1 && l.taskFile === "TLT/tasks/删块清备注.md"), "第一天的日程事件要删掉");
  const text = files["TLT/tasks/删块清备注.md"];
  assert.ok(!text.includes("第一天记的内容"), `第一天那行备注也要清掉：\n${text}`);
  assert.ok(text.includes("第二天记的内容"), `第二天那行备注要留着：\n${text}`);
  assert.ok(text.includes("- [ ] 两天都排的活"), "任务本身要保留");
  delete files["TLT/tasks/删块清备注.md"];
  delete files[`TLT/logs/${d1.slice(0, 7)}.md`];
});

await t("任务事件：详情里标题只读、正文写进任务的当天工作记录；改名后事件行标题跟着同步；备注按日期排序", async () => {
  document.body.empty();
  const d1 = "2026-11-10", d2 = "2026-11-12";
  files["TLT/tasks/事件三连.md"] = `# 事件三连（测试）\n\n## 一期\n\n- [ ] 原名任务 📅 2026-11-20 [created:: ${d1}]\n  > ${d2}：十二号的记录\n  > ${d1}：十号的记录\n`;
  files["TLT/logs/2026-11.md"] = `# 记录 2026-11\n\n## ${d1}\n\n- 09:30–10:30 原名任务 [todo:: TLT/tasks/事件三连.md]\n`;
  await store.load();

  // ① 任务事件的详情：标题只读 + 正文赋值＝任务当天条目
  let task = store.tasks.find((x) => x.title === "原名任务");
  let log = store.logs.find((l) => l.taskFile === "TLT/tasks/事件三连.md");
  assert.ok(task && log, "夹具要在");
  let modal = new LogModal(app, store, log, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 80));
  assert.ok(!modal.contentEl.querySelector("input.tlt-log-title"), "任务事件的详情不该给标题输入框（改名只能去任务详情）");
  assert.ok(modal.contentEl.querySelector(".tlt-log-title-ro")?.textContent.includes("原名任务"), "标题要只读显示出来");
  const body1 = modal.contentEl.querySelector(".tlt-mdf-ta");
  assert.equal((body1.value || "").trim(), "十号的记录", `正文要预填任务当天条目，实际 ${body1.value}`);
  body1.value = "十号：改了内容";
  body1.dispatchEvent(new dom.window.MouseEvent("input", { bubbles: true }));
  [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "保存")
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 250));
  let text = files["TLT/tasks/事件三连.md"];
  assert.ok(text.includes("十号：改了内容"), `保存要写进任务备注：\n${text}`);
  assert.ok(files["TLT/logs/2026-11.md"].includes("- 09:30–10:30 原名任务 [todo::"), "事件行本身不该被动");

  // ② 改名：事件行标题跟着同步
  await store.load();
  task = store.tasks.find((x) => x.title === "原名任务");
  await store.setTitle(task, "新名字任务");
  await new Promise((r) => window.setTimeout(r, 120));
  assert.ok(files["TLT/logs/2026-11.md"].includes("新名字任务 [todo::"), `事件行标题要同步：\n${files["TLT/logs/2026-11.md"]}`);

  // ③ 详情里备注按日期排序（11-10 在 11-12 前面）
  await store.load();
  task = store.tasks.find((x) => x.title === "新名字任务");
  const tm = new TaskModal(app, store, task, () => {});
  tm.open();
  await new Promise((r) => window.setTimeout(r, 80));
  const box = tm.contentEl.querySelector(".tlt-mdf-ta");
  const val = box.value || "";
  assert.ok(val.indexOf("十号") < val.indexOf("十二号"), `备注要按日期升序：${val}`);
  delete files["TLT/tasks/事件三连.md"]; delete files["TLT/logs/2026-11.md"];
});

await t("日视图滚动记忆：被夹成 0 的那次不记（否则每天打开都停在 0 点）", async () => {
  document.body.empty();
  const n0 = new Date();
  const TS = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, "0")}-${String(n0.getDate()).padStart(2, "0")}`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/tasks/滚动门槛.md"] = `# 滚动门槛（测试）\n\n## 一期\n\n- [ ] 门槛用例 📅 ${TS} [created:: ${TS}]\n`;
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = TS;
  await view.render();
  await new Promise((r) => setTimeout(r, 360));
  const g = view.contentEl.querySelector(".tlt-daygrid");
  Object.defineProperty(g, "clientHeight", { value: 400, configurable: true });

  // ① 用户滚到 700：记住
  g.scrollTop = 700;
  g.dispatchEvent(new dom.window.Event("scroll"));
  assert.equal(view.dayScroll?.top, 700, `滚到 700 要记住，实际 ${JSON.stringify(view.dayScroll)}`);

  // ② 容器把 scrollTop 夹成 0 时触发的那次 scroll：不能覆盖记忆
  g.scrollTop = 0;
  g.dispatchEvent(new dom.window.Event("scroll"));
  assert.equal(view.dayScroll?.top, 700, `被夹成 0 的那次不该覆盖记忆，实际 ${JSON.stringify(view.dayScroll)}`);

  // ③ 恢复：把 0 补回 700（jsdom 里"定位到现在"会一直重试，先把 focusPending 清掉模拟稳定状态）
  view.focusPending = null;
  view.reapplyStoredScroll();
  assert.equal(g.scrollTop, 700, `补恢复要回到 700，实际 ${g.scrollTop}`);
  delete files["TLT/tasks/滚动门槛.md"];
});

await t("任务详情：子项多了也不会把「保存」挤出去（弹窗限高可滚 + 底栏吸底 + 子项区自己滚）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.modal-content\.tlt-modal\s*\{[^}]*max-height:[^}]*\}/.test(css), "弹窗内容区要限高");
  assert.ok(/\.modal-content\.tlt-modal\s*\{[^}]*overflow-y:\s*auto/.test(css), "弹窗内容区要能滚");
  assert.ok(/\.modal-content\.tlt-modal \.tlt-m-foot\s*\{[^}]*position:\s*sticky[^}]*bottom:\s*0/.test(css), "底栏要吸底");
  assert.ok(/\.tlt-steps\.in-modal\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/.test(css), "弹窗里的子项区自己限高滚动");

  // 结构前提：底栏必须是弹窗内容区的直接子元素（sticky 才贴着这个滚动容器）
  document.body.empty();
  files["TLT/tasks/子项很多.md"] = `# 子项很多（测试）\n\n## 一期\n\n- [ ] 子项很多的活 📅 ${D} [created:: ${D}]\n`
    + Array.from({ length: 30 }, (_, i) => `  - [ ] 子项 ${i + 1}`).join("\n") + "\n";
  await store.load();
  const task = store.tasks.find((x) => x.title === "子项很多的活");
  const m = new TaskModal(app, store, task, () => {});
  m.open();
  await new Promise((r) => window.setTimeout(r, 80));
  const foot = m.contentEl.querySelector(".tlt-m-foot");
  assert.ok(foot && foot.parentElement === m.contentEl, "底栏要直接挂在 tlt-modal 上");
  assert.ok(m.contentEl.querySelectorAll(".tlt-step").length >= 20, "夹具的 30 个子项要渲染出来");
  const steps = m.contentEl.querySelector(".tlt-steps.in-modal");
  assert.ok(steps && steps.classList.contains("in-modal"), "子项区要有 in-modal 类（限高规则靠它）");
  m.close();
  delete files["TLT/tasks/子项很多.md"];
});

await t("项目改名：描述不许丢（没 H1 的项目也不许破坏 frontmatter；索引没跟上也能读到描述）", async () => {
  document.body.empty();
  const keep = { ...app.metadataCache };
  // 模拟"Obsidian 还没把 frontmatter 索引出来"：这是描述被读成空、改名时把 desc 删掉的根因
  app.metadataCache.getFileCache = () => null;
  files["TLT/tasks/无标题项目.md"] = `---\ndesc: 这个项目是讲 A 的\n---\n\n## 一期\n\n- [ ] 活一条 📅 ${D} [scope:: 工作]\n`;
  files["TLT/tasks/有标题项目.md"] = `---\ndesc: 有标题也要留住\n---\n\n# 有标题项目\n\n## 一期\n\n- [ ] 活一条 📅 ${D} [scope:: 工作]\n`;
  await store.load();
  assert.equal(store.projectDesc("无标题项目"), "这个项目是讲 A 的", `索引没跟上时也要从正文读到描述：${store.projectDesc("无标题项目")}`);

  // ① 没 H1 的项目：改名不能把 --- 顶下去（顶下去 Obsidian 就不认 frontmatter，描述就"消失"）
  await store.setProjectInfo("无标题项目", "无标题项目改", "这个项目是讲 A 的");
  const renamed = files["TLT/tasks/无标题项目改.md"] || "";
  assert.ok(renamed.startsWith("---"), `frontmatter 必须还在第一行：\n${renamed.slice(0, 80)}`);
  assert.ok(/^desc: 这个项目是讲 A 的$/m.test(renamed.split("\n").slice(0, 4).join("\n")), `desc 要在 frontmatter 里：\n${renamed.slice(0, 100)}`);
  assert.ok(!/^# /m.test(renamed.slice(0, 10)), "不许把标题插到 frontmatter 前面");

  // ② 有 H1 的项目：改标题、frontmatter 不动
  await store.setProjectInfo("有标题项目", "有标题项目改", "有标题也要留住");
  const r2 = files["TLT/tasks/有标题项目改.md"] || "";
  assert.ok(r2.startsWith("---") && /^desc: 有标题也要留住$/m.test(r2), `desc 要留着：\n${r2.slice(0, 100)}`);
  assert.ok(/^# 有标题项目改$/m.test(r2), `H1 要跟着改名：\n${r2.slice(0, 120)}`);

  app.metadataCache.getFileCache = keep.getFileCache;
  await store.load();
  delete files["TLT/tasks/无标题项目改.md"]; delete files["TLT/tasks/有标题项目改.md"];
});

await t("任务详情：开始日改到截止日之后，截止日自动跟着顶上去（保存也不会存成反的）", async () => {
  document.body.empty();
  files["TLT/tasks/日期夹紧.md"] = `# 日期夹紧（测试）\n\n## 一期\n\n- [ ] 日期要夹紧 📅 2026-11-20 [created:: 2026-11-11]\n`;
  await store.load();
  const task = store.tasks.find((x) => x.title === "日期要夹紧");
  if (task && !task.start) {
    files["TLT/tasks/日期夹紧.md"] = files["TLT/tasks/日期夹紧.md"].replace("📅 2026-11-20", "🛫 2026-11-11 📅 2026-11-20");
    await store.load();
  }
  const tk = store.tasks.find((x) => x.title === "日期要夹紧");
  const modal = new TaskModal(app, store, tk, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 80));
  const [startEl, dueEl] = [...modal.contentEl.querySelectorAll(".tlt-dline input[type=date]")];
  assert.equal(startEl.value, "2026-11-11");
  assert.equal(dueEl.value, "2026-11-20");

  // 开始日改到 12-01（晚于截止 11-20）→ 截止日立刻跟到 12-01
  startEl.value = "2026-12-01";
  startEl.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  assert.equal(dueEl.value, "2026-12-01", `截止日应顶到开始日，实际 ${dueEl.value}`);
  assert.equal(modal.draft.due, "2026-12-01", "草稿里也要更新（所见即所得）");

  // 再把开始日往回收（11-25，早于 12-01）→ 截止日不往回退
  startEl.value = "2026-11-25";
  startEl.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  assert.equal(dueEl.value, "2026-12-01", "截止日只在被超过时顶上去，不往回退");

  // 保存后文件里不许出现"截止早于开始"
  [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "保存")
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 250));
  const line = (files["TLT/tasks/日期夹紧.md"].split("\n").find((l) => l.includes("日期要夹紧")) || "");
  const st = /🛫 (\d{4}-\d{2}-\d{2})/.exec(line)?.[1] || "";
  const du = /📅 (\d{4}-\d{2}-\d{2})/.exec(line)?.[1] || "";
  assert.ok(st && du && du >= st, `存盘后截止不能早于开始：${line}`);
  delete files["TLT/tasks/日期夹紧.md"];
});

await t("按截止时间排序：同一天里再按开始日（早的在前），不许看着像乱的", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const mk = (title, start, due) => ({ title, start, due, kind: "task", done: false, pri: 1, owners: [], tags: [], steps: [], wl: 0, pw: "m", scope: "工作", project: "P", id: "x", file: "f", line: 0, raw: "" });
  // 复刻用户截图那一屏：截止日 → 开始日
  const list = [
    mk("甲", "2026-11-23", "2026-11-23"),
    mk("乙", "2026-11-19", "2026-11-23"),
    mk("丙", "2026-11-23", "2026-11-24"),
    mk("丁", "2026-11-12", "2026-11-25"),
    mk("戊", "2026-11-25", "2026-11-25"),
    mk("己", "2026-11-02", "2026-11-25"),
    mk("庚", "2026-11-20", "2026-11-26"),
  ];
  view.store.settings.sortTasks = { by: "due", dir: 1 };
  const got = view.sortTasks(list).map((t) => `${t.start}→${t.due}`);
  assert.deepEqual(got, [
    "2026-11-19→2026-11-23",   // 同一个截止日：开始早的在前
    "2026-11-23→2026-11-23",
    "2026-11-23→2026-11-24",
    "2026-11-02→2026-11-25",
    "2026-11-12→2026-11-25",
    "2026-11-25→2026-11-25",
    "2026-11-20→2026-11-26",
  ], `同截止日应按开始日排：${got.join(" / ")}`);

  // 反序：只翻主键（截止日倒序），同一天里仍按开始日升序
  view.store.settings.sortTasks = { by: "due", dir: -1 };
  const rev = view.sortTasks(list).map((t) => t.due);
  assert.deepEqual(rev, ["2026-11-26", "2026-11-25", "2026-11-25", "2026-11-25", "2026-11-24", "2026-11-23", "2026-11-23"],
    `倒序时截止日要从大到小：${rev.join(",")}`);

  // 没有截止日的照旧垫底
  view.store.settings.sortTasks = { by: "due", dir: 1 };
  const withNull = view.sortTasks([...list, mk("无截止", "2026-11-01", undefined)]).map((t) => t.due || "无");
  assert.equal(withNull[withNull.length - 1], "无", "没截止日的要垫底");
  view.store.settings.sortTasks = { by: "name", dir: 1 };
});

await t("任务页分组：默认折叠、按组名共享记忆、组内插细分隔线、最近截止日、状态竖条", async () => {
  document.body.empty();
  const pad2 = (n) => String(n).padStart(2, "0");
  const t0 = (() => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; })();
  const addD = (k) => { const d = new Date(Date.now() + k * 86400000); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
  const soon = addD(2), later = addD(5);
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/分组演示.md"] = `# 分组演示\n\n## 一期\n\n`
    + `- [ ] 已经开工的活 🛫 ${addD(-3)} 📅 ${soon} [scope:: 工作] [created:: ${t0}]\n`
    + `- [ ] 还没到点的活 🛫 ${later} 📅 ${later} [scope:: 工作] [created:: ${t0}]\n`
    + `- [ ] 也还没开始 🛫 ${addD(4)} 📅 ${addD(4)} [scope:: 工作] [created:: ${t0}]\n`;
  await store.load();
  const prevOpen = store.settings.taskGroupsOpen;
  store.settings.taskGroupsOpen = [];
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month"; view.taskDim = "all";      // 任务页的页签值就叫 month；用 all 免得夹具日期跨月时飘
  await view.render();

  const grp = (key) => [...view.contentEl.querySelectorAll(".tlt-mgrp")].find((g) => g.querySelector(`.tlt-mgh[data-grpk="${key}"]`));
  const todoGrp = grp("todo");
  assert.ok(todoGrp, "要有「要做」分组，且分组头带 data-grpk");
  assert.ok(todoGrp.classList.contains("shut"), "默认应该是折叠的");
  assert.ok(todoGrp.querySelector(".tlt-mgchev"), "折叠头要有箭头");

  // 最近截止日：折叠头右侧要有
  const near = todoGrp.querySelector(".tlt-mgnear")?.textContent || "";
  assert.match(near, /最近 \d{2}-\d{2}/, `折叠头要显示最近截止日，实际「${near}」`);

  // 展开：点一下 → 不折叠 + 写进设置（按组名共享）
  todoGrp.querySelector(".tlt-mgh").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.ok(!todoGrp.classList.contains("shut"), "点一下应该展开");
  assert.ok((store.settings.taskGroupsOpen || []).includes("todo"), `展开状态要记进设置：${JSON.stringify(store.settings.taskGroupsOpen)}`);

  // 组内细分隔线：上面是已开始的、下面是还没开始的
  const body = grp("todo").querySelector(".tlt-mgrp-b");
  const sep = body.querySelector(".tlt-sep");
  assert.ok(sep, "「要做」组里两种状态都有时要插细分隔线");
  assert.ok(!/[<>]/.test(sep.textContent), `分隔线不能漏出标签字面量：${sep.textContent}`);
  assert.match(sep.textContent, /以下 2 条还没开始/, `分隔线要写清有几条：${sep.textContent}`);
  assert.match(sep.textContent, /（\d{2}-\d{2} 起）/, `分隔线要写最早的开始日：${sep.textContent}`);
  const nodes = [...body.children];
  const sepAt = nodes.indexOf(sep);
  const before = nodes.slice(0, sepAt).filter((n) => n.classList.contains("tlt-task")).map((n) => n.querySelector(".tlt-task-tx")?.textContent);
  const after = nodes.slice(sepAt + 1).filter((n) => n.classList.contains("tlt-task")).map((n) => n.querySelector(".tlt-task-tx")?.textContent);
  assert.deepEqual(before, ["已经开工的活"], `分隔线上面应是已开始的：${before}`);
  assert.deepEqual(after, ["还没到点的活", "也还没开始"], `分隔线下面应是还没开始的：${after}`);

  // 状态竖条：已开始＝实线(running)、未开始＝虚线(todo)
  const barCls = (title) => [...body.querySelectorAll(".tlt-task")]
    .find((r) => r.querySelector(".tlt-task-tx")?.textContent === title)?.querySelector(".tlt-sbar")?.className.replace("tlt-sbar", "").trim();
  assert.equal(barCls("已经开工的活"), "running", "已开始的竖条应是实线");
  assert.equal(barCls("还没到点的活"), "todo", "未开始的竖条应是虚线");

  // 待排期（没写 🛫 也没写 📅）也要有竖条：点线。
  files["TLT/tasks/待排期演示.md"] = `# 待排期演示\n\n## 一期\n\n- [ ] 还没排期的活 [scope:: 工作]\n`;
  await store.load();
  await view.render();
  const pendGrp = [...view.contentEl.querySelectorAll(".tlt-mgrp")].find((g) => g.querySelector('.tlt-mgh[data-grpk="pending"]'));
  const pendRow = pendGrp && [...pendGrp.querySelectorAll(".tlt-task")].find((r) => r.querySelector(".tlt-task-tx")?.textContent === "还没排期的活");
  assert.ok(pendRow, "待排期任务要在「待排期」组里");
  assert.equal((pendRow.querySelector(".tlt-sbar")?.className || "").replace("tlt-sbar", "").trim(), "unscheduled",
    `待排期也要有竖条（点线）：${pendRow.innerHTML.slice(0, 90)}`);
  delete files["TLT/tasks/待排期演示.md"];

  // 组头小方块的颜色必须彼此能分清（逾期原来和未分配里程碑太像）
  const dots = [...view.contentEl.querySelectorAll(".tlt-mgh .tlt-dot")].map((d) => d.style.background);
  assert.ok(new Set(dots).size === dots.length, `组头颜色不能重复：${dots.join(" / ")}`);

  // 记忆按组名共享：切到「本周」也还是展开的
  view.taskDim = "w";
  await view.render();
  const todoW = [...view.contentEl.querySelectorAll(".tlt-mgrp")].find((g) => g.querySelector('.tlt-mgh[data-grpk="todo"]'));
  assert.ok(todoW && !todoW.classList.contains("shut"), "切维度后仍应保持展开（按组名共享）");

  // 搜索时临时展开有内容的组（不写记忆）
  store.settings.taskGroupsOpen = [];
  view.q = "还没到点";
  await view.render();
  const anyOpen = [...view.contentEl.querySelectorAll(".tlt-mgrp")].filter((g) => !g.classList.contains("shut"));
  assert.ok(anyOpen.length > 0, "搜索/筛选进来时应自动展开有内容的组");
  view.q = "";

  store.settings.taskGroupsOpen = prevOpen ?? [];
  delete files["TLT/tasks/分组演示.md"];
});

await t("已开工的任务不被窗口挡住：任务视图（含今天/本月）与日历候选都要看得见", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const pad2 = (n) => String(n).padStart(2, "0");
  const d = (k) => { const x = new Date(Date.now() + k * 864e5); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; };
  // 今天开工、截止排到 40 天后（跨月）：以前任务视图五个组一个都不沾、日历也不列（用户 2026-11-26 报）
  files["TLT/tasks/新任务可见.md"] = `# 新任务可见（测试）\n\n## 一期\n\n`
    + `- [ ] 今天开工以后的活 🛫 ${d(0)} 📅 ${d(40)} [scope:: 工作] [created:: ${d(0)}]\n`
    + `- [ ] 还没开工的远期活 🛫 ${d(30)} 📅 ${d(45)} [scope:: 工作] [created:: ${d(0)}]\n`;
  await view.store.load();
  Object.assign(view.store.settings, { whoAmI: "", dayTaskScope: "span", dayWho: "all", dayScope: "all", recentDays: 7 });

  const todoTitles = () => [...view.contentEl.querySelectorAll('.tlt-mgrp .tlt-mgh[data-grpk="todo"]')]
    .flatMap((h) => [...h.parentElement.querySelectorAll(".tlt-task-tx")].map((x) => x.textContent));
  view.tab = "month";
  for (const dim of ["d", "w", "m"]) {
    view.taskDim = dim;
    await view.render();
    const titles = todoTitles();
    assert.ok(titles.includes("今天开工以后的活"), `dim=${dim} 的「要做」要收开工的（哪怕 📅 在窗口外）：${titles.join(" / ")}`);
    assert.ok(!titles.includes("还没开工的远期活"), `dim=${dim}：「还没开工 + 📅 在窗口外」的仍然不进`);
  }

  // 日历：span 模式下，窗口（7 天）不该挡已开工的
  view.tab = "today"; view.calView = "d"; view.viewDate = d(0);
  await view.render();
  const chips = [...view.contentEl.querySelectorAll(".tlt-chipq")].map((c) => c.textContent || "");
  assert.ok(chips.some((x) => x.startsWith("今天开工以后的活")), `已开工的要进候选（📅 40 天后）：${chips.join(" / ")}`);
  assert.ok(!chips.some((x) => x.startsWith("还没开工的远期活")), `还没开工、窗口外的不进候选：${chips.join(" / ")}`);
  delete files["TLT/tasks/新任务可见.md"];
});

await t("未完成的活不会因为维度窗口消失：已开工→要做；还没开工、📅 在窗口外→「更远」", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const pad2 = (n) => String(n).padStart(2, "0");
  const d = (k) => { const x = new Date(Date.now() + k * 864e5); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; };
  files["TLT/tasks/更远演示.md"] = `# 更远演示（测试）\n\n## 一期\n\n`
    + `- [ ] 还没开工的远期活 🛫 ${d(30)} 📅 ${d(45)} [scope:: 工作] [created:: ${d(0)}]\n`
    + `- [ ] 今天开工的长活 🛫 ${d(0)} 📅 ${d(40)} [scope:: 工作] [created:: ${d(0)}]\n`;
  await view.store.load();
  const groupTitles = (key) => {
    const h = [...view.contentEl.querySelectorAll(`.tlt-mgh[data-grpk="${key}"]`)][0];
    return h ? [...h.parentElement.querySelectorAll(".tlt-task-tx")].map((x) => x.textContent) : [];
  };
  view.tab = "month"; view.taskDim = "d";
  await view.render();
  assert.ok(groupTitles("todo").includes("今天开工的长活"), `已开工的要进「要做」：${groupTitles("todo").join(" / ")}`);
  assert.ok(groupTitles("later").includes("还没开工的远期活"), `还没开工、窗口外的要进「更远」：${groupTitles("later").join(" / ")}`);
  assert.ok(!groupTitles("todo").includes("还没开工的远期活"), "还没开工的不该混进「要做」");

  view.taskDim = "all";
  await view.render();
  assert.equal(view.contentEl.querySelectorAll('.tlt-mgh[data-grpk="later"]').length, 0, "维度=全部时不该再有「更远」组");
  assert.ok(groupTitles("todo").includes("还没开工的远期活"), "全部维度下它应该回到「要做」");
  delete files["TLT/tasks/更远演示.md"];
});

await t("日视图「这天要做的」：逾期任务也要列出来（红竖条 + 逾期 N 天），已完成的不出现", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const D2 = "2026-11-11";
  files["TLT/tasks/逾期候选.md"] = `# 逾期候选（测试）\n\n## 一期\n\n`
    + `- [ ] 今天到期的活 📅 ${D2} [scope:: 工作] [created:: 2026-11-01]\n`
    + `- [ ] 早就该做的活 📅 2026-11-03 [scope:: 工作] [created:: 2026-11-01]\n`
    + `- [x] 逾期但做完了 📅 2026-11-03 [done:: 2026-11-05] [scope:: 工作] [created:: 2026-11-01]\n`;
  await view.store.load();
  Object.assign(view.store.settings, { whoAmI: "", dayTaskScope: "due", dayWho: "all", dayScope: "all", recentDays: 7 });
  view.tab = "today"; view.calView = "d"; view.viewDate = D2;
  await view.render();
  const chips = () => [...view.contentEl.querySelectorAll(".tlt-chipq")];
  const chipOf = (title) => chips().find((c) => (c.textContent || "").startsWith(title));
  const late = chipOf("早就该做的活");
  assert.ok(late, `逾期任务要出现在「这天要做的」里（原来会整个消失）：${chips().map((c) => c.textContent).join(" / ")}`);
  assert.ok(late.querySelector(".tlt-sbar.late"), "逾期要用任务视图同一套色块：红竖条");
  assert.match(late.textContent, /逾期 \d+ 天/, `要标出逾期几天：${late.textContent}`);
  assert.ok(!chipOf("逾期但做完了"), "已完成的逾期任务不该出现");
  const order = chips().map((c) => c.textContent || "");
  const iToday = order.findIndex((x) => x.startsWith("今天到期的活"));
  const iLate = order.findIndex((x) => x.startsWith("早就该做的活"));
  assert.ok(iToday >= 0 && iLate > iToday, `今天到期的要排在逾期前面：${order.join(" / ")}`);
  delete files["TLT/tasks/逾期候选.md"];
});

await t("左栏可折叠写进设置；消息中心是浮层（点 ✕ 关、点工作台也关）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  assert.ok(document.querySelector(".tlt-side .tlt-fold-btn"), "左栏应有折叠按钮");
  // 消息中心：点入口出现 → 点 ✕ 关掉
  document.querySelector("[data-msgs]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  const float = document.querySelector(".tlt-msgs-float");
  assert.ok(float, "消息中心应作为浮层出现");
  assert.ok(float.querySelector(".tlt-msgs"), "浮层里是原来的消息面板");
  assert.ok(float.querySelector("[data-msgsclose]"), "浮层右上角要有 ✕");
  // 两个键都要在且可见：在独立页打开（tlt-expand-btn）+ 收起（tlt-fold-btn）
  const exp = float.querySelector(".tlt-expand-btn");
  const clo = float.querySelector(".tlt-fold-btn");
  assert.ok(exp && clo, "浮层头部要有「在独立页打开」和「收起」两个键");
  assert.ok(!exp.classList.contains("tlt-hidden"), "「在独立页打开」不能被 in-drawer 那类规则藏掉");
  // 顶栏入口不带未读数字（用户明确要求）
  assert.ok(!document.querySelector("[data-msgs] .tlt-entry-badge"), "消息入口不该显示未读数");
  float.querySelector("[data-msgsclose]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(!document.querySelector(".tlt-msgs-float"), "点 ✕ 应收起");
  // 再打开 → 点工作台收起
  document.querySelector("[data-msgs]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(document.querySelector(".tlt-msgs-float"), "再点入口应重新打开");
  const main = document.querySelector(".tlt-main");
  main.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(!document.querySelector(".tlt-msgs-float"), "点工作台该收起浮层");
  document.querySelector(".tlt-side .tlt-fold-btn").click();
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(document.querySelector(".tlt-side.off"), "左栏应收起成竖条");
  assert.equal(view.store.settings.sideCollapsed, true, "折叠状态应写进设置");
  const reopen = document.querySelector(".tlt-side.off .tlt-fold-btn");
  reopen.click();
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(!document.querySelector(".tlt-side.off"), "再点应展开");
  view.store.settings.sideCollapsed = false;   // 还原，别污染别的用例
});

await t("主题令牌：color-scheme 跟着插件走 + 控件规则压得住主题", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  // 1) 浅色要显式声明 color-scheme，否则日期框 / 滚动条还是系统深色
  assert.ok(/body\.tlt-light\s*\{[^}]*color-scheme:\s*light/.test(css), "浅色块缺 color-scheme: light");
  assert.ok(/body\.tlt-dark\s*\{[^}]*color-scheme:\s*dark/.test(css), "深色块缺 color-scheme: dark");
  // 2) 末尾的兜底块：主题的 button:not(.clickable-icon) 是 (0,1,1)，我们必须更高
  for (const cls of ["tlt-btn", "tlt-tab", "tlt-seg-b", "tlt-dnav"]) {
    assert.ok(css.includes(`:is(.tlt-root, .tlt-modal) .${cls}`), `兜底块里缺少 .${cls}`);
  }
  assert.ok(/:is\(\.tlt-root, \.tlt-modal\) input:not\(\[type="checkbox"\]\)/.test(css), "输入框也要压回来");
  // 3) 不该再依赖 Obsidian 的变量（深色/浅色切换时会不跟随）
  const obsidianVars = [...css.matchAll(/var\(--(background|text|interactive|divider)[a-z-]*/g)].map((m) => m[0]);
  assert.equal(obsidianVars.length, 0, `还有 Obsidian 变量没换：${obsidianVars.slice(0, 5).join(", ")}`);
});

await t("日视图九点看过、十一点还在：心跳要自己把「现在」那条线挪过去（不用切视图）", async () => {
  document.body.empty();
  const n0 = new Date();
  const TS = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, "0")}-${String(n0.getDate()).padStart(2, "0")}`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  files["TLT/tasks/心跳.md"] = `# 心跳（测试）\n\n## 一期\n\n- [ ] 心跳任务 📅 ${TS} [created:: ${TS}]\n`;
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = TS;
  await view.render();
  await new Promise((r) => setTimeout(r, 3600));   // 等"定位到现在"的几次重试都跑完，免得它把线又画回真实时间
  assert.ok(view.contentEl.querySelector(".tlt-now"), "今天要有一条「现在」线");
  view.tickNow(new Date(n0.getFullYear(), n0.getMonth(), n0.getDate(), 15, 30));   // 假装到了 15:30
  const line = view.contentEl.querySelector(".tlt-now");
  const top = parseFloat(line.style.top || "0");
  const want = ((15 * 60 + 30) / 60) * 84;                       // 时间轴全天 00:00 起，84px/小时
  assert.ok(Math.abs(top - want) <= 1, `线的位置该走到 15:30（期望 ${want}px，实际 ${top}px）`);
  assert.ok(line.textContent.includes("15:30"), `标签也要跟着走：${line.textContent}`);
  // 看别的日期时心跳不该插一条"现在"线
  view.viewDate = "2026-11-01";
  await view.render();
  view.tickNow(new Date(n0.getFullYear(), n0.getMonth(), n0.getDate(), 15, 31));
  assert.ok(!view.contentEl.querySelector(".tlt-now"), "非今天的日视图不该有「现在」线");
  delete files["TLT/tasks/心跳.md"];
});

await t("切到人员：卡片 + 饱和度 45%", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "staff";
  await view.render();
  assert.equal(document.querySelectorAll(".tlt-scard").length, 3);
  const pcts = [...document.querySelectorAll(".tlt-spct")].map((e) => e.textContent);
  assert.ok(pcts.length >= 3, `人数不对：${pcts.join(",")}`);
});

await t("切到想法：卡片渲染", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ideas";
  await view.render();
  assert.ok(document.querySelectorAll(".tlt-icard").length >= 2);
});

await t("切到里程碑：三个", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms";
  await view.render();
  assert.equal(document.querySelectorAll(".tlt-ms").length, 3);
});

await t("节奏里点里程碑：弹只读窗，不跳走", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  view.viewDate = D;
  await view.onOpen();
  view.viewDate = D;
  await view.render();
  const dia = document.querySelector("[data-mspeek]");
  assert.ok(dia, "星图里没有里程碑");
  dia.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.ok(document.querySelector(".tlt-peek-title"), "没弹只读窗");
  assert.equal(view.tab, "today", "不该跳到里程碑视图");
});

await t("里程碑视图：点一下展开任务", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms";
  await view.render();
  const card = document.querySelector(".tlt-ms");
  assert.ok(card, "没有里程碑卡");
  card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const open = document.querySelectorAll(".tlt-ms.open").length;
  assert.equal(open, 1, "点了没展开");
  assert.ok(document.querySelectorAll(".tlt-ms.open .tlt-task").length > 0, "展开后没有任务");
});

await t("任务行：只有带子项的任务才画进度环", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const rings = [...document.querySelectorAll(".tlt-stepring")];
  assert.equal(rings.length, 1, `夹具里只有一条任务带子项，应只画 1 个环，实际 ${rings.length}`);
  assert.ok(rings[0].title.includes("0/2"), `悬停要写清进度：${rings[0].title}`);
  assert.ok(rings[0].querySelector("svg circle.tlt-sr-fg"), "环应是 svg 画的");
});

await t("子项：点进度环就地展开，勾一条写回文件", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const ring = document.querySelector(".tlt-stepring");
  ring.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const steps = [...document.querySelectorAll(".tlt-step")];
  assert.equal(steps.length, 2, `展开后应有 2 条子项，实际 ${steps.length}`);
  assert.ok(steps[0].textContent.includes("汇总场景数据"), `第一条应是夹具里的子项：${steps[0].textContent}`);
  assert.ok(document.querySelector(".tlt-step-add"), "应有一个加一条的输入框");

  document.querySelector(".tlt-scb").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.ok(files["TLT/tasks/示例项目.md"].includes("  - [x] 汇总场景数据"), `勾选应写回文件：\n${files["TLT/tasks/示例项目.md"]}`);
  const after = document.querySelector(".tlt-stepring");
  assert.ok(after && after.title.includes("1/2"), `环应跟着更新：${after?.title}`);
});

await t("任务详情：加子项立刻出现（不用关了再开）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const task = store.tasks.find((x) => x.title.includes("报告定稿"));
  assert.ok(task, "夹具里应有那条任务");
  const modal = new TaskModal(leaf.app ?? view.app, store, task, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const before = modal.contentEl.querySelectorAll(".tlt-step").length;
  const add = modal.contentEl.querySelector(".tlt-step-add");
  assert.ok(add, "详情里应有加子项的输入框");
  add.value = "新加的一条";
  add.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 260));
  const after = modal.contentEl.querySelectorAll(".tlt-step").length;
  assert.equal(after, before + 1, `加完应立刻多一行（前 ${before} 后 ${after}），不该等关了再开`);
  assert.ok(files["TLT/tasks/示例项目.md"].includes("  - [ ] 新加的一条"), "也要写回文件");

  // 删除同理：× → 确认 → 立刻少一行
  const del = modal.contentEl.querySelector(".tlt-step-del");
  del.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const okBtn = [...document.querySelectorAll(".modal button")].filter((b) => b.textContent.trim() === "删除").pop();
  assert.ok(okBtn, "应弹出确认框");
  okBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 260));
  const afterDel = modal.contentEl.querySelectorAll(".tlt-step").length;
  assert.equal(afterDel, before, `删完应立刻少一行，实际 ${afterDel}`);
});

await t("子项标记是子弹点：完成的一条划掉", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  const ring = document.querySelector(".tlt-stepring");
  ring.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const rows = [...document.querySelectorAll(".tlt-step")];
  assert.equal(rows.length, 2, "应有 2 条子项");
  assert.ok(!rows[0].classList.contains("done"), "没勾的不该有 done 类");
  rows[0].querySelector(".tlt-scb").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const first = document.querySelector(".tlt-step");
  assert.ok(first.classList.contains("done"), `勾完那一条应带 done：${first.className}`);
  const cssStep = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-step\.done \.tlt-step-t[^}]*line-through/.test(cssStep), "完成态应划掉（读 styles.css 断言）");
  // jsdom 不算样式：圆点这条直接读 styles.css 断言
  const cssDot = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const scbRule = /\.tlt-scb \{([^}]*)\}/.exec(cssDot)?.[1] ?? "";
  assert.ok(/border-radius:\s*999px/.test(scbRule), `子项标记应是小圆点：${scbRule}`);
  assert.ok(!/border-radius:\s*3px/.test(scbRule), "不该再是方框（勾选框）样式");
});

await t("侧栏有「新建项目」入口，点了弹表单", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const add = document.querySelector("[data-newproj]");
  assert.ok(add, "侧栏应有新建项目入口");
  document.body.querySelectorAll(".modal").forEach((m) => m.remove());
  add.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const modal = document.querySelector(".modal");
  assert.ok(modal, "点了应弹出新建项目表单");
  assert.ok(/新建项目/.test(modal.textContent || ""), `表单标题应是新建项目：${(modal.textContent || "").slice(0, 40)}`);
});

await t("排序：项目 / 里程碑 / 任务各排各的，候选口径不一样", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  // 三个项目：进度 0/50/100、创建 10-01/10-05/10-09、截止 12-01/11-15/11-01
  files["TLT/tasks/A项目.md"] = `# A项目\n\n## 一期\n\n- [ ] a1 📅 2026-12-01 [created:: 2026-10-01] [pri:: 1]\n- [ ] a2 📅 2026-12-01 [created:: 2026-10-01] [pri:: 1]\n`;
  files["TLT/tasks/B项目.md"] = `# B项目\n\n## 一期\n\n- [x] b1 📅 2026-11-15 [created:: 2026-10-05] [pri:: 2] [done:: 2026-10-20]\n- [ ] b2 📅 2026-11-15 [created:: 2026-10-05] [pri:: 3]\n`;
  files["TLT/tasks/C项目.md"] = `# C项目\n\n## 一期\n\n- [x] c1 📅 2026-11-01 [created:: 2026-10-09] [pri:: 1] [done:: 2026-10-20]\n- [x] c2 📅 2026-11-01 [created:: 2026-10-09] [pri:: 1] [done:: 2026-10-21]\n`;
  store.settings.sortProjects = { by: "name", dir: 1 };
  store.settings.sortMilestones = { by: "name", dir: 1 };
  store.settings.sortTasks = { by: "name", dir: 1 };
  await store.load();

  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms";
  await view.render();

  // 三份默认口径互不干扰
  assert.deepEqual(view.sortCfg("project"), { by: "name", dir: 1 });
  assert.deepEqual(view.sortCfg("milestone"), { by: "name", dir: 1 });
  assert.deepEqual(view.sortCfg("task"), { by: "name", dir: 1 });

  const projOrder = () => [...document.querySelectorAll("[data-proj]")].map((e) => e.dataset.proj);
  assert.deepEqual(projOrder(), ["A项目", "B项目", "C项目"], `默认按名称：${projOrder().join(",")}`);

  // 项目按进度：0 → 50 → 100
  await view.pickSort("project", "progress");
  assert.deepEqual(projOrder(), ["A项目", "B项目", "C项目"], `按进度升序：${projOrder().join(",")}`);
  await view.pickSort("project", "progress");        // 再点一次＝反向
  assert.deepEqual(projOrder(), ["C项目", "B项目", "A项目"], `按进度降序：${projOrder().join(",")}`);
  // 项目排序不影响另外两栏
  assert.equal(view.sortCfg("milestone").by, "name");
  assert.equal(view.sortCfg("task").by, "name");

  // 项目按截止：C(11-01) → B(11-15) → A(12-01)
  await view.pickSort("project", "due");
  assert.equal(view.sortCfg("project").dir, 1);
  assert.deepEqual(projOrder(), ["C项目", "B项目", "A项目"], `按截止升序：${projOrder().join(",")}`);

  // 里程碑：同一份数据里的三个里程碑，按完成进度排
  await view.pickSort("milestone", "progress");
  // 里程碑名都叫「一期」，靠卡片上的项目标签区分先后
  const msOrder = () => [...document.querySelectorAll("[data-ms]")].map((e) => (e.querySelector(".tlt-ms-p")?.textContent || "").trim());
  assert.deepEqual(msOrder(), ["A项目", "B项目", "C项目"], `里程碑按进度升序：${msOrder().join(",")}`);
  assert.equal(view.sortCfg("project").by, "due", "里程碑排序不该动到项目");

  // 任务：按优先级排（紧急在前＝默认反向）
  view.tab = "month";
  view.taskDim = "all";
  view.proj = "B项目";
  await view.pickSort("task", "pri");
  assert.deepEqual(view.sortCfg("task"), { by: "pri", dir: -1 }, "选优先级默认紧急在前");
  await view.render();
  const taskTitles = [...document.querySelectorAll(".tlt-task")].map((r) => (r.querySelector(".tlt-task-t")?.textContent || "").trim());
  assert.deepEqual(taskTitles.slice(0, 2), ["b2", "b1"], `紧急的该在前：${taskTitles.join(" | ")}`);

  // 候选口径：项目有"完成进度"；任务现在也有"截止时间"（0.9.50 加回来的）
  assert.deepEqual(SORT_KEYS.task, ["name", "pri", "due", "created"], "任务口径：名称 / 优先级 / 截止时间 / 创建时间");
  await view.pickSort("task", "due");
  assert.deepEqual(view.sortCfg("task"), { by: "due", dir: 1 }, "选截止时间默认最近在前");
  assert.ok(SORT_KEYS.project.includes("progress"), "项目要能按进度排");
  assert.deepEqual(SORT_KEYS.milestone, ["name", "created", "due", "progress"]);
});

await t("排序：侧栏有入口；空库时也能新建项目", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  await store.load();
  assert.equal(store.projects().length, 0, "这一步该没有项目了");
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  assert.ok(document.querySelector("[data-sortproj]"), "侧栏应有排序入口");
  const empty = document.querySelector(".tlt-pempty");
  assert.ok(empty, "没有项目时侧栏应给空态");
  const add = empty.querySelector("[data-newproj]");
  assert.ok(add, "空态里要有新建项目按钮");
  add.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const modal = document.querySelector(".modal");
  assert.ok(modal, "点了应弹新建项目表单");
  assert.ok(/新建项目/.test(modal.textContent || ""), `表单标题应是新建项目：${(modal.textContent || "").slice(0, 40)}`);
});

await t("负责人：候选就地展开（不是浮动面板），再点收起", async () => {
  document.body.empty();
  const modal = new QuickTaskModal(leaf.app ?? plugin.app, store, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const pick = modal.contentEl.querySelector("[data-ownerpick]");
  assert.ok(pick, "新建任务里应有选择负责人的按钮");
  pick.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  const pop = modal.contentEl.querySelector(".tlt-pickpop");
  assert.ok(pop && !pop.classList.contains("tlt-hidden"), "点了应就地展开候选");
  assert.ok(pop.classList.contains("inline"), "候选面板应是就地展开的那一种");
  assert.ok(pop.querySelectorAll(".tlt-pickrow").length >= 2, "应列出人员");
  // 就地展开：面板必须是 static 定位（真机上浮动面板会被弹窗裁掉，看着像点了没反应）
  const cssInline = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const rule = /\.tlt-pickpop\.inline \{([^}]*)\}/.exec(cssInline)?.[1] ?? "";
  assert.ok(/position:\s*static/.test(rule), `就地面板必须是 static：${rule}`);
  const again = modal.contentEl.querySelector("[data-ownerpick]");
  again.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  assert.ok(modal.contentEl.querySelector(".tlt-pickpop").classList.contains("tlt-hidden"), "再点一次应收起");
});

await t("新建任务：工作量与截止各填各的（互不影响）", async () => {
  document.body.empty();
  const modal = new QuickTaskModal(leaf.app ?? plugin.app, store, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const dueEl = () => modal.contentEl.querySelector(".tlt-dline input[type=date]:last-of-type");
  const startEl = modal.contentEl.querySelector(".tlt-dline input[type=date]");
  const segBtn = (label) => [...modal.contentEl.querySelectorAll(".tlt-seg-b")].find((b) => b.textContent.trim() === label);
  const addDays = (iso, n) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    const p2 = (x) => String(x).padStart(2, "0");
    return `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
  };
  const today = startEl.value;
  assert.equal(dueEl().value, today, "默认 1 天：开始＝截止＝今天");

  segBtn("3 天").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.equal(dueEl().value, today, "改工作量不该动截止");

  // 反过来：改截止也不该动工作量
  const custom = modal.contentEl.querySelector(".tlt-est-custom");
  const due2 = dueEl();
  due2.value = addDays(today, 4);
  due2.dispatchEvent(new due2.ownerDocument.defaultView.Event("change", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.equal(custom.value, "", "改截止不该动工作量（3 天还是常用档，自定义框应留空）");
  const estRowEl = modal.contentEl.querySelector(".tlt-est-custom")?.closest(".tlt-row") ?? modal.contentEl;
  const picked = [...estRowEl.querySelectorAll(".tlt-seg-b")].filter((b) => b.classList.contains("on")).map((b) => b.textContent.trim());
  assert.deepEqual(picked, ["3 天"], `工作量应还是 3 天：${picked.join(",")}`);
});

await t("项目信息：看得到、改得动名称与描述", async () => {
  document.body.empty();
  const modal = new ProjectInfoModal(leaf.app ?? plugin.app, store, "示例项目", () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const nameEl = modal.contentEl.querySelector("[data-projname]");
  const descEl = modal.contentEl.querySelector("[data-projdesc]");
  assert.ok(nameEl && descEl, "项目信息里应有名称与描述");
  assert.equal(nameEl.value, "示例项目", "名称应预填当前项目名");
  descEl.value = "示例项目：演示用的假项目";
  clickModal("保存");
  await new Promise((r) => window.setTimeout(r, 120));
  // 描述统一存在 frontmatter 的 desc（用户可以自己删标题下那段手写的 > 说明，插件不碰它）
  const text = files["TLT/tasks/示例项目.md"];
  assert.ok(/^desc: 示例项目：演示用的假项目$/m.test(text), `描述应写进 frontmatter：\n${text.slice(0, 140)}`);
  assert.ok(/^# 示例项目$/m.test(text), "正文标题要留着");
  assert.equal(store.projectDesc("示例项目"), "示例项目：演示用的假项目", "重新读盘后描述应读得到");
});

await t("任务详情：工作量与截止各填各的（互不影响）", async () => {
  document.body.empty();
  const task = store.tasks.find((x) => x.title.includes("报告定稿"));
  assert.ok(task, "夹具里应有那条任务");
  const modal = new TaskModal(leaf.app ?? plugin.app, store, task, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const dates = () => [...modal.contentEl.querySelectorAll(".tlt-dline input[type=date]")];
  const segBtn = (label) => [...modal.contentEl.querySelectorAll(".tlt-seg-b")].find((b) => b.textContent.trim() === label);
  const addDays = (iso, n) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    const p2 = (x) => String(x).padStart(2, "0");
    return `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
  };
  const due0 = dates()[1].value;

  segBtn("3 天").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.equal(dates()[1].value, due0, "改工作量不该动截止");

  const dueEl = dates()[1];
  dueEl.value = addDays(due0, 5);
  dueEl.dispatchEvent(new dueEl.ownerDocument.defaultView.Event("change", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.equal(modal.contentEl.querySelector(".tlt-est-custom").value, "", "改截止不该动工作量");
});

await t("日历：切换项目/重渲时保住你滚到的位置，换天才自动定位", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  view.viewDate = D;
  await view.onOpen();
  view.tab = "today";
  view.viewDate = D;
  await view.render();
  const grid = () => document.querySelector(".tlt-daygrid");
  assert.ok(grid(), "日历页应有时间轴");
  grid().scrollTop = 500;
  // 点左边的项目＝触发一次重渲（这是用户报「跳回当前时间」的场景）
  const proj = document.querySelector(".tlt-proj");
  assert.ok(proj, "侧栏应有项目卡");
  proj.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.equal(grid().scrollTop, 500, `重渲后应停在你滚到的位置，实际 ${grid().scrollTop}`);

  // 换一天就该自动定位（不再沿用上一天的滚动位置）
  document.querySelector('[data-dnav="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  const auto = grid().scrollTop;
  assert.notEqual(auto, 500, "换天后应重新定位，而不是沿用上一天的位置");
  assert.ok(auto >= 0 && auto < 2000, `换天后应是合理的时间轴位置，实际 ${auto}`);
});

await t("侧栏项目卡：有描述就显示一行（不用悬停）", async () => {
  document.body.empty();
  await store.setProjectInfo("示例项目", "示例项目", "这个项目用来演示任务与里程碑");
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const card = document.querySelector('.tlt-proj[data-proj="示例项目"]');
  assert.ok(card, "没有项目卡");
  const desc = card.querySelector(".tlt-pdesc");
  assert.ok(desc, "有描述时卡片上应直接显示");
  assert.equal(desc.textContent.trim(), "这个项目用来演示任务与里程碑");
  // 没有描述的项目不该多出这一行
  const other = document.querySelector('.tlt-proj[data-proj="示例工具"]');
  assert.ok(other && !other.querySelector(".tlt-pdesc"), "没描述的项目不该有这一行");
});

await t("置顶：项目排在最前、卡片有标记、星图里排前面", async () => {
  document.body.empty();
  await store.setProjectInfo("示例项目", "示例项目", "");
  await store.setProjectPin("示例工具", true);       // 置顶「示例工具」（侧栏里它本来排后面）
  await store.load();
  assert.ok(store.isPinned("示例工具"), "置顶状态应读得回来");
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const names = [...document.querySelectorAll(".tlt-proj")].map((c) => c.dataset.proj);
  assert.equal(names[0], "示例工具", `置顶的项目应排最前：${names.join(" / ")}`);
  assert.ok(document.querySelector('.tlt-proj[data-proj="示例工具"]').classList.contains("pin"), "卡片应有置顶标记");
  assert.ok(!document.querySelector('.tlt-proj[data-proj="示例项目"]').classList.contains("pin"), "没置顶的不该有标记");

  // 星图：置顶项目的扇形排在最前面（第一块就是它）
  view.tab = "today";
  await view.render();
  const firstWedge = document.querySelector('.tlt-star .tlt-wedge');
  assert.equal(firstWedge?.getAttribute("data-proj"), "示例工具", "星图里置顶项目应排第一块");
});

await t("任务视图：维度里多了「今天」，且只显示今天与逾期的", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.taskDim = "d";
  await view.render();
  const dims = [...document.querySelectorAll("[data-dim]")].map((b) => b.textContent.trim());
  assert.deepEqual(dims, ["今天", "开展中", "本周", "本月", "本季度", "全部"], `维度顺序应是今天在最前、接着开展中：${dims.join(",")}`);
  assert.ok(document.querySelector('[data-dim="d"]').classList.contains("on"), "今天应是选中态");
  const today = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  const iso = `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`;
  const shown = [...document.querySelectorAll(".tlt-task")].map((r) => store.tasks.find((t) => t.id === r.dataset.task)).filter(Boolean);
  assert.ok(shown.length > 0, "今天维度下应有任务");
  assert.ok(shown.every((t) => !t.due || t.due <= iso || t.due === iso), `不该出现未来的任务：${shown.map((t) => t.due).join(",")}`);
});

await t("新建任务：点了项目和里程碑后，表单自动带上", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms";
  await view.render();
  // 点一个里程碑卡（展开它，同时记住它）
  const card = document.querySelector(".tlt-ms");
  assert.ok(card, "应有里程碑卡");
  card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  // 再点「＋ 新建任务」
  view.tab = "month";
  await view.render();
  document.querySelector("[data-newtask]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const projSel = document.querySelector(".tlt-host [data-qproject]");
  const msSel = document.querySelector(".tlt-host [data-qmilestone]");
  assert.ok(projSel && msSel, "应弹出新建任务表单");
  const msName = card.dataset.ms;
  assert.equal(msSel.value, msName, `里程碑应预选成刚点的那个（${msName}），实际 ${msSel.value}`);
  assert.ok(projSel.value && projSel.value !== "未归属", `项目也应预选：${projSel.value}`);
});

await t("完成的任务在行上带完成日期", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.taskDim = "all";
  await view.render();
  const openRow = [...document.querySelectorAll(".tlt-task")].find((r) => !r.classList.contains("done"));
  assert.ok(openRow, "应有未完成的任务");
  openRow.querySelector("[data-ck]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const doneRow = [...document.querySelectorAll(".tlt-task")].find((r) => r.classList.contains("done"));
  assert.ok(doneRow, "应出现已完成的行");
  // 完成日期现在住在右边时间轨的状态句里
  const tag = doneRow.querySelector(".tlt-rail-s");
  assert.ok(tag, `已完成的行应写明完成日期，实际：${doneRow.textContent.slice(0, 80)}`);
  assert.ok(/完成于 \d{2}-\d{2}/.test(tag.textContent), `文案应是「完成于 MM-DD」：${tag.textContent}`);
});

await t("任务行右列：进度环带百分比，时间轨两端就是开始/截止", async () => {
  document.body.empty();
  const day = (n) => { const d = new Date(Date.parse(D) + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## V0.7.4 月报\n\n- [ ] 做了一半的活 🛫 ${day(-6)} 📅 ${day(7)} [created:: ${day(-6)}]\n  - [x] 第一步\n  - [ ] 第二步\n- [ ] 逾期两天 🛫 ${day(-9)} 📅 ${day(-2)}\n- [ ] 只有截止日 📅 ${day(3)}\n- [ ] 还没开始 🛫 ${day(5)} 📅 ${day(20)}\n- [ ] 没排期的事\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.taskDim = "all";
  await view.render();
  const rowOf = (name) => [...document.querySelectorAll(".tlt-task")].find((r) => (r.textContent || "").includes(name));

  // ① 环：中间写百分比，悬停给子项数
  const ringDone = rowOf("做了一半的活").querySelector(".tlt-stepring");
  assert.equal(ringDone.querySelector("text").textContent, "50%", "环里应是百分比");
  assert.ok(ringDone.title.includes("子项 1/2"), `悬停给子项数：${ringDone.title}`);

  // ② 时间轨：两端是日期，中间一条轴，右端跟一句状态
  const rail = rowOf("做了一半的活").querySelector(".tlt-rail");
  assert.ok(rail, "有开始/截止的任务要有时间轨");
  const dates = [...rail.querySelectorAll(".tlt-rail-d")].map((e) => e.textContent.trim());
  assert.deepEqual(dates, [day(-6).slice(5), day(7).slice(5)], `轨道两端应是开始日和截止日：${dates.join(" → ")}`);
  assert.ok(rail.querySelector(".tlt-rail-bar i"), "轨道上应有已过段");
  assert.ok(rail.querySelector(".tlt-rail-now"), "轨道上应标出今天的位置");
  assert.ok(/剩 |今天到期|逾期/.test(rail.querySelector(".tlt-rail-s").textContent), `状态句：${rail.querySelector(".tlt-rail-s").textContent}`);

  // ③ 行上不再散落日期标签；没日期的才写「待排期」
  const meta = rowOf("做了一半的活").querySelector(".tlt-task-m");
  assert.ok(!/\d{2}-\d{2}/.test(meta.textContent), `日期不该再出现在标签堆里：${meta.textContent}`);
  assert.ok(rowOf("没排期的事").querySelector(".tlt-task-m").textContent.includes("待排期"));
  assert.ok(!rowOf("没排期的事").querySelector(".tlt-rail"), "没排期的任务不该有时间轨");

  // ④ 逾期 / 只有截止日 / 未开始，三种说法各不同
  assert.ok(rowOf("逾期两天").querySelector(".tlt-rail-s").classList.contains("late"), "逾期要标红");
  assert.match(rowOf("逾期两天").querySelector(".tlt-rail-s").textContent, /逾期 2 天/);
  const only = rowOf("只有截止日").querySelector(".tlt-rail");
  assert.equal(only.querySelector(".tlt-rail-d").textContent.trim(), "今", "没填开始日：左端写「今」");
  assert.match(only.querySelector(".tlt-rail-s").textContent, /剩 3 天/);
  assert.match(rowOf("还没开始").querySelector(".tlt-rail-s").textContent, /5 天后开始/);
});

await t("任务视图「开展中」：只列已经开始的活，按剩余天数升序", async () => {
  document.body.empty();
  const day = (n) => { const d = new Date(Date.parse(D) + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 逾期两天 🛫 ${day(-9)} 📅 ${day(-2)}\n- [ ] 还有五天 📅 ${day(5)}\n- [ ] 今天到期 🛫 ${day(-1)} 📅 ${D}\n- [ ] 没截止但有开始 🛫 ${day(-3)}\n- [ ] 还没开始 🛫 ${day(4)} 📅 ${day(12)}\n- [ ] 没排期的事\n- [x] 已经完成 📅 ${D} [done:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.taskDim = "run";
  view.proj = "示例项目";        // 只看这一个项目，别的项目里的任务不掺进来
  await view.render();
  const titles = [...document.querySelectorAll(".tlt-task")].map((r) => (r.querySelector(".tlt-task-t")?.textContent || "").trim());
  assert.ok(titles.includes("逾期两天") && titles.includes("还有五天") && titles.includes("今天到期"), `该有的都得在：${titles.join(" | ")}`);
  assert.ok(titles.includes("没截止但有开始"), "有开始没截止也算开展中");
  assert.ok(!titles.includes("还没开始"), `没开始的不算开展中：${titles.join(" | ")}`);
  assert.ok(!titles.includes("没排期的事"), "没日期的不算开展中");
  assert.ok(!titles.includes("已经完成"), "完成的不算开展中");
  // 排序：逾期的排最前，其余按截止日升序，没截止的垫底
  assert.equal(titles[0], "逾期两天", `最该盯的排最前：${titles.join(" | ")}`);
  assert.deepEqual(titles.slice(0, 4), ["逾期两天", "今天到期", "还有五天", "没截止但有开始"], `按剩余天数升序：${titles.join(" | ")}`);
  assert.ok((document.querySelector(".tlt-pane-h")?.textContent || "").includes("开展中"), "工具条上要写明这是开展中");
});

await t("概览入口：点一下只切换一次（别开了又关）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  let calls = 0;
  const old = view.plugin.togglePanel;
  view.plugin.togglePanel = () => { calls += 1; };
  view.contentEl.querySelector("[data-panelopen]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  view.plugin.togglePanel = old;
  assert.equal(calls, 1, `点一次只该切一次（点两次＝开了又关，看起来像没反应），实际 ${calls} 次`);
});

await t("归属：只看 [scope::]（显式写工作/个人；没写＝未标注，不再拿「没标个人」当工作）", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 工作的事 📅 ${D} [tags:: 工作]\n- [ ] 显式工作的事 📅 ${D} [scope:: 工作]\n- [ ] 规范的个人事 📅 ${D} [scope:: 个人]\n- [ ] 只有旧标签的个人事 📅 ${D} [tags:: 个人]\n- [ ] 什么都不写的事 📅 ${D}\n`;
  await store.load();
  const byTitle = (n) => store.tasks.find((t) => t.title === n);
  assert.equal(byTitle("规范的个人事").scope, "个人", "[scope:: 个人] → 个人");
  assert.equal(byTitle("显式工作的事").scope, "工作", "[scope:: 工作] → 工作");
  assert.equal(byTitle("只有旧标签的个人事").scope, "未标注", "只靠 [tags:: 个人] 既不是个人、也不是工作——归属只看 [scope::]");
  assert.equal(byTitle("工作的事").scope, "未标注", "只写 [tags:: 工作] 不算工作归属（工具脚本会给老数据补上 [scope:: 工作]）");
  assert.equal(byTitle("什么都不写的事").scope, "未标注", "没写归属就是未标注，不再默认算工作");

  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.taskDim = "all";
  view.proj = "示例项目";
  view.taskTag = "个人";
  await view.render();
  const own = [...document.querySelectorAll(".tlt-task-t")].map((e) => e.textContent.trim());
  assert.deepEqual(own, ["规范的个人事"], `个人档只该有条字段的：${own.join(" | ")}`);
});

await t("记录：不再有「计划外」开关，也不写 [extra::]", async () => {
  const line = newLogLine({ st: "09:00", en: "10:00", title: "临时被叫去开会" });
  assert.ok(!/extra/.test(line), `记录行不该再带 extra 字段：${line}`);
  document.body.empty();
  files["TLT/logs/" + D.slice(0, 7) + ".md"] = `# 记录 ${D.slice(0, 7)}\n\n## ${D}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.viewDate = D;
  await view.render();
  // 日历右栏「计划与实际」不再出现"临时"
  assert.ok(!(view.contentEl.textContent || "").includes("临时"), "日历里不该再有临时口径");
});

await t("子项：圆点更大、输入框更高、敲完一条焦点回到输入框", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-scb\s*{[^}]*width:\s*10px/.test(css), "子项圆点要放大到 10px（原来 7px 不好点）");
  assert.ok(/\.tlt-step-add[^{]*{[^}]*padding:\s*5px/.test(css), "子项输入框要高一档");
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 带子项的任务 📅 ${D}\n  - [ ] 第一条\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.taskDim = "all";
  view.proj = "示例项目";
  await view.render();
  const ring = document.querySelector(".tlt-stepring");
  ring.dispatchEvent(new MouseEvent("click", { bubbles: true }));    // 点环展开子项
  await new Promise((r) => window.setTimeout(r, 120));
  const input = document.querySelector("[data-stepadd]");
  assert.ok(input, "展开后应有子项输入框");
  input.value = "第二条";
  input.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const input2 = document.querySelector("[data-stepadd]");
  assert.ok(input2, "加完之后输入框还在（保持展开）");
  assert.equal(document.activeElement, input2, "敲完一条，焦点应自动回到子项输入框，好连着敲下一条");
  assert.ok(/\n  - \[ \] 第二条/.test(files["TLT/tasks/示例项目.md"]), `子项应写进文件：\n${files["TLT/tasks/示例项目.md"]}`);
});

await t("随手记卡片：正文用 Obsidian 渲染器（标题/列表/待办/行内格式都要认）", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 一段速记 [at:: ${D}] [tags:: 工具]\n  > # 大标题\n  > ## 小标题\n  > - 先看接口\n  > - [x] 拉样例\n  > - [ ] 写脚本\n  > 普通一句话\n  > **粗体**和 [[双链]]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ideas";
  await view.render();
  await new Promise((r) => setTimeout(r, 140));      // 渲染是异步的
  const card = document.querySelector(".tlt-icard");
  assert.ok(card, "应有随手记卡片");
  assert.ok(card.querySelector("h1"), "# 渲染成一级标题");
  assert.ok(card.querySelector("h2"), "## 渲染成二级标题");
  assert.equal(card.querySelector("h1").textContent, "大标题");
  assert.equal(card.querySelectorAll("li").length, 3, `三条列表项：${card.querySelectorAll("li").length}`);
  const boxes = card.querySelectorAll("input[type=checkbox]");
  assert.equal(boxes.length, 2, `两条待办：${boxes.length}`);
  assert.ok(boxes[0].checked && !boxes[1].checked, "勾选态要跟正文一致");
  assert.ok(card.querySelector("strong"), `行内加粗要渲染：${card.querySelector(".tlt-ib")?.innerHTML.slice(0, 120)}`);
  assert.ok(card.querySelector("a.internal-link"), "双链要渲染成内部链接");
});

await t("随手记：可以一键转成任务（带着那句话和标签）", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 把常用脚本整理成工具 [at:: ${D}] [tags:: 工具, 论文]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ideas";
  await view.render();
  document.querySelector(".tlt-icard").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  const btn = [...document.querySelectorAll(".tlt-btn")].find((b) => (b.textContent || "").includes("转为任务"));
  assert.ok(btn, `随手记详情里应有「转为任务…」：${[...document.querySelectorAll(".tlt-btn")].map((b) => b.textContent).join(" | ")}`);
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const modal = document.querySelector(".tlt-host") || document.querySelector(".modal");
  assert.ok(modal, "点完应弹出新建任务");
  const nameInput = modal.querySelector("input");
  assert.equal(nameInput.value, "把常用脚本整理成工具", `任务名应预填那句话：${nameInput.value}`);
  assert.ok((modal.textContent || "").includes("工具"), "标签要一起带过去");
});

await t("图标：模块一加载就注册（重启后页签不会画成兜底图标）", async () => {
  assert.equal(typeof registerTltIcons, "function", "应导出 registerTltIcons");
  assert.equal(typeof refreshTabHeaders, "function", "应导出 refreshTabHeaders");
  const names = ["tlt-timeline", "tlt-messages", "tlt-gauge"];
  const got = registeredIcons.filter((x) => names.includes(x));
  assert.equal(new Set(got).size, 3, `模块加载时就该注册三个图标，实际：${registeredIcons.join(",")}`);
});

await t("布局：滚动条常驻占位，筛选时不再左右跳", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  for (const sel of [".tlt-work", ".tlt-side-scroll", ".tlt-mtl"]) {
    const re = new RegExp(sel.replace(".", "\\.") + "\\s*{[^}]*scrollbar-gutter:\\s*stable");
    assert.ok(re.test(css), `${sel} 要预留滚动条位置`);
  }
});

await t("随手记详情：一句话输入框是圆角框（和其他框一致）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const m = /\.tlt-idea-title\s*{([^}]*)}/.exec(css);
  assert.ok(m, "要有 .tlt-idea-title 规则");
  assert.ok(/border-radius:\s*8px/.test(m[1]), `一句话框该是圆角：${m[1].trim().slice(0, 60)}`);
  assert.ok(!/border:\s*0/.test(m[1]), "不该再是只有下划线的样式");
});

await t("「我是谁」候选不再卡在旧快照：数据一变就重算；当前值永远在候选里", async () => {
  const inst = makePlugin();
  // ① 数据变更回调要能把设置页的"定义快照"重算一次（1.13+ 的 renderTab 用的是缓存那份）
  let called = 0;
  inst.settingTab = { update: () => { called += 1; } };
  inst.refreshSettingOptions();
  assert.equal(called, 1, "refreshSettingOptions 要调 settingTab.update()");
  inst.settingTab = {};                       // 老客户端上可能没有 update
  inst.refreshSettingOptions();               // 不该抛
  assert.ok(true, "没有 update 也不该抛");

  // ② 当前设的那个人必须留在候选里（crew 里改名/删人也别让下拉退回"不设置"）
  files["TLT/crew/在册的人.md"] = `---\ntlt: staff\nrole: 算法\n---\n`;
  inst.settings.whoAmI = "不在册的老名字";
  await inst.store.load();
  const tab2 = new TLTSettingTab(app, inst);
  const flat = tab2.getSettingDefinitions().flatMap((d) => (d.type === "group" ? d.items : [d]));
  const who = flat.find((x) => x.control?.key === "whoAmI");
  assert.ok(who, "声明式里要有我是谁");
  const opts = Object.keys(who.control.options);
  assert.ok(opts.includes("在册的人"), `crew 里的人要在：${opts.join(",")}`);
  assert.ok(opts.includes("不在册的老名字"), `当前值即使不在 crew 也要留着：${opts.join(",")}`);
  inst.settings.whoAmI = "";
  delete files["TLT/crew/在册的人.md"];
});

await t("随手记弹窗：加标签只剩「标签库」一条路（自由输入框已去掉，不再顺手写共享标签库）", async () => {
  document.body.empty();
  const keep = { ideas: files["TLT/ideas.md"], tags: files["TLT/tags.md"], task: files["TLT/tasks/示例项目.md"] };
  files["TLT/ideas.md"] = `# 想法池\n\n- 标签口径的速记 [at:: ${D}]\n- 另一条带标签的速记 [at:: ${D}] [tags:: 抽检]\n`;
  files["TLT/tags.md"] = "# 标签\n\n- 论文\n";
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 带标签的活 📅 ${D} [tags:: 任务侧标签] [created:: ${D}]\n`;
  await store.load();
  const beforeTags = [...store.tags];
  const it = store.ideas.find((x) => x.title.includes("标签口径的速记"));
  assert.ok(it, "夹具随手记要在");
  const modal = new IdeaModal(leaf.app ?? plugin.app, store, it, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 140));

  assert.ok(!modal.contentEl.querySelector(".tlt-tagin"), "那个自由输入的标签框要去掉（用户 2026-11-30）");
  const libItem = [...modal.contentEl.querySelectorAll(".tlt-taglib-i")].find((x) => (x.textContent || "").includes("抽检"));
  assert.ok(libItem, `标签库里要有别的随手记用过的标签：${[...modal.contentEl.querySelectorAll(".tlt-taglib-i")].map((x) => x.textContent).join(" / ")}`);
  assert.ok(![...modal.contentEl.querySelectorAll(".tlt-taglib-i")].some((x) => (x.textContent || "").includes("任务侧标签")), "任务的标签不许出现在随手记的标签库里");
  assert.ok(![...modal.contentEl.querySelectorAll(".tlt-taglib-i")].some((x) => (x.textContent || "").includes("论文")), "共享标签库(tags.md)里的标签也不许出现（随手记与任务彼此独立）");
  libItem.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  assert.ok([...modal.contentEl.querySelectorAll(".tlt-tagchip")].some((c) => (c.textContent || "").includes("抽检")), "点标签库要能加到这条随手记上");
  assert.deepEqual([...store.tags], beforeTags, "只是点选已有标签，不该往共享标签库写东西");
  modal.close();

  files["TLT/ideas.md"] = keep.ideas; files["TLT/tags.md"] = keep.tags; files["TLT/tasks/示例项目.md"] = keep.task;
});

await t("标签两侧互不影响：随手记建的标签不出现在任务详情，任务标签也不进随手记", async () => {
  document.body.empty();
  const keep = { ideas: files["TLT/ideas.md"], tags: files["TLT/tags.md"], task: files["TLT/tasks/示例项目.md"] };
  files["TLT/ideas.md"] = `# 想法池\n\n- 已经带拓展标签的速记 [at:: ${D}] [tags:: 拓展]\n`;
  files["TLT/tags.md"] = "# 标签\n\n- 只属于标签库\n";
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 任务甲 📅 ${D} [tags:: 任务侧标签] [created:: ${D}]\n`;
  await store.load();

  // ① 任务详情：候选只有任务用过的标签，随手记的「拓展」和 tags.md 都不许出现
  const task = store.tasks.find((x) => x.title === "任务甲");
  const tm = new TaskModal(app, store, task, () => {});
  tm.open();
  await new Promise((r) => window.setTimeout(r, 150));
  const taskChips = [...tm.contentEl.querySelectorAll(".tlt-chip")].map((c) => c.textContent);
  assert.ok(taskChips.includes("任务侧标签"), `任务自己的标签要在：${taskChips.join(" / ")}`);
  assert.ok(!taskChips.includes("拓展"), `随手记的标签不许出现在任务详情：${taskChips.join(" / ")}`);
  assert.ok(!taskChips.includes("只属于标签库"), `共享标签库也不许出现在任务详情：${taskChips.join(" / ")}`);
  tm.close();

  // ② 随手记里「+ 新建标签」：只打在这条随手记上，不写 tags.md
  const beforeTagsMd = files["TLT/tags.md"];
  const it = store.ideas.find((x) => x.title.includes("已经带拓展标签"));
  const im = new IdeaModal(app, store, it, () => {});
  im.open();
  await new Promise((r) => window.setTimeout(r, 150));
  const plus = im.contentEl.querySelector(".tlt-taglib-i.plus");
  assert.ok(plus, "标签库末尾要有 + 新建标签");
  plus.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 100));
  const input = document.querySelector("input.tlt-input-title");
  assert.ok(input, "要弹出标签名输入框");
  input.value = "只在随手记里";
  [...document.querySelectorAll("button")].find((b) => b.textContent === "确定").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.ok([...im.contentEl.querySelectorAll(".tlt-tagchip")].some((c) => (c.textContent || "").includes("只在随手记里")), "新标签要挂到这条随手记上");
  assert.equal(files["TLT/tags.md"], beforeTagsMd, "不该往共享标签库写东西（任务详情就看不到它了）");

  files["TLT/ideas.md"] = keep.ideas; files["TLT/tags.md"] = keep.tags; files["TLT/tasks/示例项目.md"] = keep.task;
});

await t("随手记详情：默认预览（渲染态）、待办点一下就勾上、可切编辑", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 带待办的速记 [at:: ${D}]\n  > - [ ] 第一步\n  > - [ ] 第二步\n`;
  await store.load();
  const it = store.ideas.find((x) => x.title.includes("带待办的速记"));
  const modal = new IdeaModal(leaf.app ?? plugin.app, store, it, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 140));
  const prev = modal.contentEl.querySelector(".tlt-mdf-prev");
  assert.ok(prev && !prev.classList.contains("tlt-hidden"), "正文默认应是预览态");
  const ta = modal.contentEl.querySelector(".tlt-mdf-ta");
  assert.ok(ta.classList.contains("tlt-hidden"), "编辑框默认藏起来");
  const boxes = prev.querySelectorAll("input[type=checkbox]");
  assert.equal(boxes.length, 2, `两条待办都要渲染出来：${boxes.length}`);
  boxes[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  assert.match(ta.value, /- \[x\] 第一步/, `勾选要写回正文：${JSON.stringify(ta.value)}`);
  const edit = [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "编辑");
  assert.ok(edit, "要有「编辑」按钮");
  edit.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.ok(!ta.classList.contains("tlt-hidden"), "点「编辑」应露出编辑框");
  assert.equal(edit.textContent, "预览", "切到编辑后按钮应变成「预览」");
  // 多行正文在编辑框里必须是多行（历史 bug：全挤成一行）
  assert.equal(ta.value.split("\n").length, 2, `编辑框应保留换行：${JSON.stringify(ta.value)}`);
});

await t("随手记卡片：渲染出来的待办也能直接勾（写回文件）", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 卡片勾选 [at:: ${D}]\n  > - [ ] 甲\n  > - [ ] 乙\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ideas";
  await view.render();
  await new Promise((r) => setTimeout(r, 140));
  const card = document.querySelector(".tlt-icard");
  const boxes = card.querySelectorAll("input[type=checkbox]");
  assert.equal(boxes.length, 2, `卡片上应有待办方块：${boxes.length}`);
  boxes[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 160));
  assert.match(files["TLT/ideas.md"], /- \[x\] 甲/, `点一下要写回文件：\n${files["TLT/ideas.md"]}`);
});

await t("随手记转任务：只带标题，不带标签", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 整理脚本 [at:: ${D}] [tags:: 工具, 论文]\n`;
  await store.load();
  const it = store.ideas.find((x) => x.title === "整理脚本");
  const modal = new IdeaModal(leaf.app ?? plugin.app, store, it, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 100));
  const btn = [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent.includes("转为任务"));
  assert.ok(btn, "要有「转为任务…」");
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const host = document.querySelector(".tlt-host") || document.body;
  const name = host.querySelector("input");
  assert.equal(name.value, "整理脚本", "任务名用那句话");
  // 任务表单里会把"所有已知标签"都列出来（只是候选）；要看**选中**的那些
  const on = [...host.querySelectorAll(".tlt-chip.on")].map((c) => c.textContent.trim());
  // 归属那一行（工作/个人）本来就有一个默认选中，标签一个都不该预选
  const tagOn = on.filter((x) => x !== "工作" && x !== "个人");
  assert.deepEqual(tagOn, [], `不该把随手记的标签预选上：${on.join(",")}`);
});

await t("重启后的占位页签：注册完视图要把它们重新实例化（幽灵图标 + tlt-messages 的根因）", async () => {
  assert.equal(typeof reviveTltLeaves, "function", "要导出 reviveTltLeaves");
  const calls = [];
  const placeholder = { view: { getViewType: () => "tlt-messages" }, setViewState: async (s) => { calls.push(s); } };
  const realLeaf = { view: new MessagesView(leaf, plugin), setViewState: async (s) => { calls.push(s); } };
  const old = app.workspace.getLeavesOfType;
  app.workspace.getLeavesOfType = (t) => (t === "tlt-messages" ? [placeholder, realLeaf] : []);
  reviveTltLeaves(app);
  await new Promise((r) => window.setTimeout(r, 60));
  app.workspace.getLeavesOfType = old;
  assert.equal(calls.length, 1, `只有占位那个会被重建，真视图不动；实际重建 ${calls.length} 次`);
  assert.deepEqual(calls[0], { type: "tlt-messages", active: false });
});

await t("日历：记录能改名字（原来只能编辑正文）", async () => {
  document.body.empty();
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const mon = "TLT/logs/" + D.slice(0, 7) + ".md";
  files[mon] = `# 记录 ${D.slice(0, 7)}\n\n## ${D}\n\n- 09:00–11:00 早上开会 [proj:: 示例项目] [kind:: log]\n  > 原来的正文\n`;
  await store.load();
  const log = store.logs.find((l) => l.title === "早上开会");
  assert.ok(log, "夹具里应有这条记录");
  const modal = new LogModal(leaf.app ?? plugin.app, store, log, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 80));
  const input = modal.contentEl.querySelector("input.tlt-log-title");
  assert.ok(input, "记录详情里标题要是个输入框");
  assert.equal(input.value, "早上开会", "标题要预填");
  input.value = "早上对齐会（改名）";
  const ok = [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "保存");
  ok.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const text = files[mon];
  assert.match(text, /- 09:00–11:00 早上对齐会（改名） \[proj:: 示例项目\] \[kind:: log\]/, `标题要换掉、时间和字段要留着：\n${text}`);
  assert.match(text, /> 原来的正文/, "正文不该丢");
});

await t("日历：重叠的块并排显示，各自的颜色不一样", async () => {
  document.body.empty();
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const mon = "TLT/logs/" + D.slice(0, 7) + ".md";
  files[mon] = `# 记录 ${D.slice(0, 7)}\n\n## ${D}\n\n- 09:00–11:00 早上开会 [proj:: 示例项目] [kind:: log]\n`;
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 十点到十二点的活 📅 ${D} [st:: 10:00] [en:: 12:00] [created:: ${D}]\n- [ ] 下午单独的活 📅 ${D} [st:: 14:00] [en:: 15:00] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.viewDate = D;
  await view.render();
  const blkOf = (name) => [...document.querySelectorAll(".tlt-blk")].find((b) => (b.textContent || "").includes(name));
  const a = blkOf("早上开会");
  const b = blkOf("十点到十二点的活");
  const c = blkOf("下午单独的活");
  assert.ok(a && b && c, "三个块都该在");
  // 重叠的两个：并排（左右各半），互不遮挡
  assert.ok(a.classList.contains("tlt-blk-lane") && b.classList.contains("tlt-blk-lane"), "重叠的块要分栏");
  assert.notEqual(a.style.left, b.style.left, `并排就该左右不同：${a.style.left} / ${b.style.left}`);
  assert.match(a.style.width, /100% - 60px/, `宽度要在"扣掉左侧刻度"的可用区里分：${a.style.width}`);
  assert.ok(a.style.left.includes("52px"), `第一栏要从刻度右边开始，不能压住时间：${a.style.left}`);
  // 不重叠的那个：不占车道，满宽
  assert.ok(!c.classList.contains("tlt-blk-lane"), "不重叠的块不该分栏");
  assert.equal(c.style.left, "", "不重叠就不该有 left 偏移");
  // 颜色：按块取，相邻/重叠的块不一样
  // 再加一块跟这两块都重叠 → 三栏，进入"窄块"分支
  files["TLT/tasks/示例项目.md"] += `- [ ] 十点半到十三点 📅 ${D} [st:: 10:30] [en:: 13:00] [created:: ${D}]\n`;
  await store.load();
  await view.render();
  const narrow = [...document.querySelectorAll(".tlt-blk")].filter((b) => b.classList.contains("tlt-blk-narrow"));
  assert.equal(narrow.length, 3, `三块互相重叠时都该是窄块：${narrow.length}`);
  assert.ok(narrow[0].style.left.includes("52px"), `第一块贴着刻度右边：${narrow[0].style.left}`);
  assert.notEqual(narrow[0].style.left, narrow[2].style.left, "三栏的话最右那块不该和最左一样");
  const hueA = a.style.getPropertyValue("--hue"), hueB = b.style.getPropertyValue("--hue");
  assert.ok(hueA && hueB, "每块都要有 --hue");
  assert.notEqual(hueA, hueB, `相邻的块颜色不该一样：${hueA} / ${hueB}`);
  // 记录块是虚线左边条、计划块是实线
  assert.match(css, /\.tlt-blk\.log\s*{[^}]*border-left:\s*3px dashed/);
  assert.match(css, /\.tlt-blk\.plan\s*{[^}]*border-left:\s*3px solid/);
  // 三栏以上特别窄：副信息让位、标题给两行
  assert.match(css, /\.tlt-blk-narrow \.tlt-blk-m\s*{\s*display:\s*none/);
  assert.match(css, /\.tlt-blk-narrow \.tlt-blk-t\s*{[^}]*-webkit-line-clamp:\s*2/);
});

await t("人员视图：人天百分比要有数据可算才显示；缺什么写在卡片上", async () => {
  document.body.empty();
  const mEnd = (() => { const d = new Date(D + "T00:00:00"); d.setMonth(d.getMonth() + 1, 0); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 有估算有排期 📅 ${mEnd} [est:: 10] [owner:: [[甲]]] [created:: ${D}]\n`
    + `- [ ] 有排期没估算 📅 ${mEnd} [owner:: [[甲]]] [created:: ${D}]\n`
    + `- [ ] 没排期但有估算 [est:: 4] [owner:: [[甲]]] [created:: ${D}]\n`
    + `- [ ] 乙的项目外任务 📅 ${mEnd} [est:: 2] [owner:: [[乙]]] [created:: ${D}]\n`;
  files["TLT/crew/甲.md"] = `---\nrole: 算法\ndays: 5\ncapacity: 100\n---\n`;
  files["TLT/crew/乙.md"] = `---\nrole: 算法\ndays: 5\ncapacity: 100\n---\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "staff";
  await view.render();
  const card = (name) => [...document.querySelectorAll("[data-staff]")].find((c) => c.dataset.staff === name);
  const 甲 = card("甲"), 乙 = card("乙");
  assert.ok(甲 && 乙, "两个人都要有卡片");
  // 甲：有 10 人天的在窗口内 → 有百分比
  assert.match(甲.querySelector(".tlt-spct").textContent, /^\d+%$/, `甲该有百分比：${甲.querySelector(".tlt-spct").textContent}`);
  // 卡上要写清"本周期几项"和缺什么
  const txt = 甲.textContent;
  assert.ok(/本周期 2 项/.test(txt), `要写明本周期几项：${txt}`);
  assert.ok(/1 项没填工作量/.test(txt), `要指出谁没填工作量：${txt}`);
  assert.ok(/1 项没排期/.test(txt), `要指出没排期的：${txt}`);
  // 乙只有 2 人天，pct 比甲低（同产能）
  const pctOf = (el2) => parseInt(el2.querySelector(".tlt-spct").textContent, 10);
  assert.ok(pctOf(甲) > pctOf(乙), `甲该比乙忙：${pctOf(甲)} vs ${pctOf(乙)}`);

  // 全都没填工作量的人：显示 —，不给假的 0%
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 没估算 📅 ${mEnd} [owner:: [[丙]]] [created:: ${D}]\n`;
  files["TLT/crew/丙.md"] = `---\nrole: 算法\ndays: 5\ncapacity: 100\n---\n`;
  await store.load();
  await view.render();
  const 丙 = card("丙");
  assert.equal(丙.querySelector(".tlt-spct").textContent, "—", "没数据就不该显示 0%");
  assert.ok(/1 项没填工作量/.test(丙.textContent), `要写清原因：${丙.textContent}`);
});

await t("人员详情：手上的任务能点开，直接编辑", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 待改的任务 📅 ${D} [est:: 2] [owner:: [[甲]]] [created:: ${D}]\n`;
  files["TLT/crew/甲.md"] = `---\nrole: 算法\ndays: 5\ncapacity: 100\n---\n`;
  await store.load();
  const staff = store.staff.find((s2) => s2.name === "甲");
  const modal = new StaffModal(leaf.app ?? plugin.app, store, staff, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 120));
  const row = modal.contentEl.querySelector(".tlt-staff-task.click");
  assert.ok(row, "任务行要能点");
  assert.ok(row.querySelector(".tlt-row-pen"), "行尾要有 📝 提示可点");
  row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  const open = [...document.querySelectorAll(".tlt-host, .modal")].pop();
  assert.ok(open, "点任务行应弹出任务详情");
  const name = open.querySelector("input, textarea");     // 标题现在是会自动长高的 textarea
  assert.equal(name.value, "待改的任务", `弹的应该是这条任务：${name.value}`);
});

await t("人员视图：按 本月 / 下个月 / 全部 筛选", async () => {
  document.body.empty();
  const pad2 = (x) => String(x).padStart(2, "0");
  const now = new Date(D + "T00:00:00");
  const eom = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const EOM = `${eom.getFullYear()}-${pad2(eom.getMonth() + 1)}-${pad2(eom.getDate())}`;
  const nmA = new Date(now.getFullYear(), now.getMonth() + 1, 10);
  const NM = `${nmA.getFullYear()}-${pad2(nmA.getMonth() + 1)}-${pad2(nmA.getDate())}`;
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 本月的活 📅 ${EOM} [est:: 8] [owner:: [[甲]]] [created:: ${D}]\n`
    + `- [ ] 下个月的活 📅 ${NM} [est:: 6] [owner:: [[甲]]] [created:: ${D}]\n`
    + `- [ ] 没排期的活 [est:: 2] [owner:: [[甲]]] [created:: ${D}]\n`;
  files["TLT/crew/甲.md"] = `---\nrole: 算法\ndays: 5\ncapacity: 100\n---\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "staff";
  await view.render();
  const chips = [...document.querySelectorAll("[data-staffdim]")].map((b) => b.textContent.trim());
  assert.deepEqual(chips, ["本月", "下个月", "全部"], `筛选档位：${chips.join(",")}`);
  const card = () => [...document.querySelectorAll("[data-staff]")].find((c) => c.dataset.staff === "甲");
  const num = (sel) => card().querySelector(sel)?.textContent || "";
  // 本月：只算 8 人天那条
  assert.match(num(".tlt-smeta"), /本周期 1 项/, `本月该只算 1 项：${num(".tlt-smeta")}`);
  assert.match(num(".tlt-smeta"), /8 \/ 21\.7 人天/, `本月人天：${num(".tlt-smeta")}`);
  // 切到下个月：只算 6 人天那条
  document.querySelector('[data-staffdim="nm"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.match(num(".tlt-smeta"), /本周期 1 项/, `下个月该只算 1 项：${num(".tlt-smeta")}`);
  assert.match(num(".tlt-smeta"), /6 \/ 21\.7 人天/, `下个月人天：${num(".tlt-smeta")}`);
  // 全部：三条都算（含没排期的 2 人天），分母是一个季度
  document.querySelector('[data-staffdim="all"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.match(num(".tlt-smeta"), /本周期 3 项/, `全部该算 3 项：${num(".tlt-smeta")}`);
  assert.match(num(".tlt-smeta"), /16 \/ 65 人天/, `全部人天与季度分母：${num(".tlt-smeta")}`);
  assert.ok(!/没排期/.test(num(".tlt-sgap")), `全部口径下不该再统计"没排期"：${num(".tlt-sgap")}`);
});

await t("新建任务：子项能建（回车加一条、写进文件、光标留在框里）", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const modal = new QuickTaskModal(leaf.app ?? plugin.app, store, () => {}, { project: "新项目", title: "" });
  modal.open();
  await new Promise((r) => window.setTimeout(r, 80));
  const title = modal.contentEl.querySelector("input");
  title.value = "带子项的新任务";
  const stepInput = modal.contentEl.querySelector(".tlt-step-add");
  assert.ok(stepInput, "新建任务表单里要有子项输入框");
  const addOne = async (txt) => {
    const input = modal.contentEl.querySelector(".tlt-step-add");
    input.value = txt;
    input.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await new Promise((r) => window.setTimeout(r, 40));
  };
  await addOne("第一步");
  await addOne("第二步");
  const rows = [...modal.contentEl.querySelectorAll(".tlt-step .tlt-step-t")].map((e) => e.textContent);
  assert.deepEqual(rows, ["第一步", "第二步"], `两条子项都在：${rows.join(",")}`);
  assert.equal(document.activeElement, modal.contentEl.querySelector(".tlt-step-add"), "加完焦点还在输入框");
  // 删一条
  modal.contentEl.querySelector(".tlt-step-del").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 40));
  assert.equal(modal.contentEl.querySelectorAll(".tlt-step-t").length, 1, "点 × 能删");
  assert.deepEqual(modal.draft.steps, ["第二步"], `提交前草稿里的子项：${JSON.stringify(modal.draft.steps)}`);
  const ok2 = [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "创建");
  assert.ok(ok2, `找不到创建按钮：${[...modal.contentEl.querySelectorAll("button")].map((b) => b.textContent).join("|")}`);
  const ok = ok2;
  ok.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 220));
  const created = Object.keys(files).find((k) => k.startsWith("TLT/tasks/") && files[k].includes("带子项的新任务"));
  assert.ok(created, `该建出任务文件：${Object.keys(files).filter((k) => k.startsWith("TLT/tasks/")).join(",")}`);
  const text = files[created];
  assert.match(text, /\n  - \[ \] 第二步/, `子项要跟在任务行下面（两空格缩进）：\n${text}`);
  assert.ok(!/第一步/.test(text), "删掉的那条不该写进去");
});

await t("行号漂了也要改对行：按标题找回来，找不到就不写", async () => {
  document.body.empty();
  files["TLT/tasks/漂移.md"] = `# 漂移\n\n## 一\n\n- [ ] 甲任务 📅 ${D}\n- [ ] 乙任务 📅 ${D}\n`;
  await store.load();
  const a = store.tasks.find((t) => t.title === "甲任务");
  assert.ok(a, "夹具没读出来");
  // 在它上面插一行（模拟"在别处加了子项/任务"），且不重载 store → a.line 就漂了
  files["TLT/tasks/漂移.md"] = `# 漂移\n\n## 一\n\n- [ ] 新来的 📅 ${D}\n- [ ] 甲任务 📅 ${D}\n- [ ] 乙任务 📅 ${D}\n`;
  const ok = await store.toggleTask(a);
  assert.ok(ok, "漂了也该找得到那条任务");
  const text = files["TLT/tasks/漂移.md"];
  assert.match(text, /- \[x\] 甲任务/, `勾的必须是甲：\n${text}`);
  assert.match(text, /- \[ \] 新来的/, "不能把别人勾上");
  assert.match(text, /- \[ \] 乙任务/, "乙也不该被动");
  // 真找不到：不写（宁可这次不生效）
  const ghost = { ...a, title: "根本没有这条", line: 2 };
  const ok2 = await store.toggleTask(ghost);
  assert.equal(ok2, false, "找不到就别写");
  assert.match(files["TLT/tasks/漂移.md"], /- \[x\] 甲任务/, "文件不该被乱改");
  assert.match(files["TLT/tasks/漂移.md"], /- \[ \] 新来的/, "也不该顺手改别人");
});

await t("事件流写不进去，也不能连累勾选本身", async () => {
  document.body.empty();
  files["TLT/tasks/事件失败.md"] = `# 事件失败\n\n## 一\n\n- [ ] 要勾的活 📅 ${D}\n`;
  await store.load();
  const t2 = store.tasks.find((x) => x.title === "要勾的活");
  const real = store.appendEventInner;
  store.appendEventInner = async () => { throw new Error("events 写不进去"); };
  const ok = await store.toggleTask(t2);          // 不该抛
  store.appendEventInner = real;
  assert.ok(ok, "勾选本身要成功");
  assert.match(files["TLT/tasks/事件失败.md"], /- \[x\] 要勾的活/, "任务文件要改到");
});

await t("日记块刷新：按 DOM 找人（宿主换掉也刷得到）、节流合并、编辑/阅读两种壳都认", async () => {
  document.body.empty();
  const inst = makePlugin();
  inst.app = app;
  let drawn = 0;
  const host = document.createElement("div");
  host.className = "tlt-daily-host";
  host.__tltDraw = () => { drawn += 1; };
  document.body.appendChild(host);
  const plain = document.createElement("div");       // 没有画法的块：不该炸
  plain.className = "block-language-tlt-daily";
  document.body.appendChild(plain);
  // 实时预览那种壳：画法挂在外层 .tlt-daily-host，外面再包一层 block-language-*
  const wrap = document.createElement("div");
  wrap.className = "cm-preview-code-block block-language-tlt-daily";
  const inner = document.createElement("div");
  inner.className = "tlt-daily-host";
  inner.__tltDraw = () => { drawn += 1; };
  wrap.appendChild(inner);
  document.body.appendChild(wrap);

  await inst.refreshDailyBlocks();
  await new Promise((r) => setTimeout(r, 260));       // 节流 150ms，等它落地
  assert.equal(drawn, 2, `两种壳里的画法都要被调到，实际 ${drawn}`);
  // 连点多次只重画一次（150ms 内合并）
  drawn = 0;
  void inst.refreshDailyBlocks(); void inst.refreshDailyBlocks(); void inst.refreshDailyBlocks();
  await new Promise((r) => setTimeout(r, 260));
  assert.equal(drawn, 2, `节流后仍是每个块一次，实际 ${drawn}`);
});

await t("数据一变（工作台改完）→ 日记块自动重画，不用按 Cmd+E", async () => {
  document.body.empty();
  const inst = makePlugin();
  inst.app = app;
  inst.store = store;                      // 用加载好的那份数据
  let drawn = 0;
  const host = document.createElement("div");
  host.className = "tlt-daily-host";
  host.__tltDraw = () => { drawn += 1; };
  document.body.appendChild(host);
  // 真插件里接线：store.onDataChange = () => refreshDailyBlocks()
  store.onDataChange = () => { void inst.refreshDailyBlocks(); };
  await store.load();                      // 模拟"工作台改完重读数据"
  await new Promise((r) => setTimeout(r, 320));
  assert.ok(drawn >= 1, `数据读完后日记块应自动重画，实际 ${drawn}`);
  store.onDataChange = undefined;
});

await t("消息弹窗：自己的源能删消息，订阅来的不给删", async () => {
  document.body.empty();
  files["TLT/feeds/我的源.md"] = `---\ntitle: 我的源\nowner: me\nmine: true\n---\n\n# 我的源\n\n- ${D} 自己的一条\n`;
  files["TLT/feeds/远程-别人的源.md"] = `---\ntitle: 别人的源\nremote: http://hub/sub?id=x\nowner: 别人\n---\n\n# 别人的源\n\n- ${D} 别人的一条 [mid:: x-1]\n`;
  await store.load();
  const own = store.feeds.flatMap((f) => f.items).find((m) => m.title === "自己的一条");
  const modal = new MsgModal(leaf.app ?? plugin.app, store, own, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 100));
  const labels = () => [...modal.contentEl.querySelectorAll("button")].map((b) => b.textContent.trim());
  assert.ok(labels().includes("删除这条消息"), `自己的源要有删除：${labels().join(" | ")}`);
  modal.close();

  const remote = store.feeds.flatMap((f) => f.items).find((m) => m.title === "别人的一条");
  const modal2 = new MsgModal(leaf.app ?? plugin.app, store, remote, () => {});
  modal2.open();
  await new Promise((r) => window.setTimeout(r, 100));
  const labels2 = [...modal2.contentEl.querySelectorAll("button")].map((b) => b.textContent.trim());
  assert.ok(!labels2.includes("删除这条消息"), `订阅来的不该给删：${labels2.join(" | ")}`);
});

await t("任务详情：完成时间能补改，但入口藏在时间线里且要过弹窗", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [x] 忘记按时勾的活 📅 ${D} [done:: ${D}] [created:: ${D}]\n`;
  await store.load();
  const task = store.tasks.find((x) => x.title === "忘记按时勾的活");
  const modal = new TaskModal(leaf.app ?? plugin.app, store, task, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 100));
  // 行上不该有入口（要进详情）；详情里也要先展开时间线
  // 时间线默认收起，而且**必须真的有个「展开」按钮**（以前这个按钮挂错了节点，永远打不开）
  const tlBtn = [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent.trim() === "展开");
  assert.ok(tlBtn, `时间线默认收起，就该有「展开」可点：${[...modal.contentEl.querySelectorAll("button")].map((b) => b.textContent.trim()).join("|")}`);
  const tlBox = modal.contentEl.querySelector(".tlt-tl");
  assert.ok(tlBox.classList.contains("tlt-hidden"), "默认应该是收起的");
  tlBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 160));
  const tlOpen = modal.contentEl.querySelector(".tlt-tl");
  assert.ok(!tlOpen.classList.contains("tlt-hidden"), "点了展开就该露出来");
  assert.equal([...modal.contentEl.querySelectorAll("button")].filter((b) => b.textContent.trim() === "收起").length, 1, "展开后按钮应变成「收起」");
  const fix = [...modal.contentEl.querySelectorAll("button")].find((b) => b.title.includes("补改完成时间"));
  assert.ok(fix, "展开后应该看得到补改入口");
  assert.match(fix.textContent, /补改/, `入口带上文字更好找：${fix.textContent}`);
  assert.ok(fix, `时间线里要有 ✎ 补改入口：${[...modal.contentEl.querySelectorAll("button")].map((b) => b.textContent).join("|")}`);
  fix.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  const dlg = [...document.querySelectorAll(".tlt-host, .modal")].pop();
  assert.ok(dlg, "应弹出改完成时间的弹窗");
  assert.ok((dlg.textContent || "").includes("完成时间"), "弹窗要说明改的是什么");
  const input = dlg.querySelector('input[type="date"]');
  assert.ok(input, "要有日期输入框");
  assert.ok(input.max, "完成时间不该能填到未来");
  input.value = "2026-10-20";
  const ok = [...dlg.querySelectorAll("button")].find((b) => b.textContent.includes("确认修改"));
  ok.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 220));
  const text = files["TLT/tasks/示例项目.md"];
  assert.match(text, /- \[x\] 忘记按时勾的活 📅 \S+ \[created:: \S+\] \[done:: 2026-10-20\]/, `完成时间应改成 10-20 且保持已完成：${JSON.stringify(text)}`);
});

await t("工作台侧栏：去掉了本周期档位，「完成 a/b」跟选中项目走", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/甲项目.md"] = `# 甲项目\n\n## 一\n\n- [x] 完成的 📅 ${D} [done:: ${D}]\n- [ ] 没完成的 📅 ${D}\n`;
  files["TLT/tasks/乙项目.md"] = `# 乙项目\n\n## 一\n\n- [ ] 乙的一条 📅 ${D}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  assert.equal([...document.querySelectorAll("[data-period]")].length, 0, "本周期档位该去掉了");
  const foot = () => document.querySelector(".tlt-sfoot")?.textContent || "";
  assert.match(foot(), /完成 1\/3/, `没选项目时看全部：${foot()}`);
  view.proj = "甲项目";
  await view.render();
  assert.match(foot(), /完成 1\/2/, `选了项目就看它：${foot()}`);
  assert.ok(!/我 \d+%/.test(foot()), `不该再有"本周我"那项：${foot()}`);
});

await t("日历：已完成的块挂在「完成于」那天；改回完成时间，块也回去", async () => {
  document.body.empty();
  const day = (n) => { const d = new Date(Date.parse(D) + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const yesterday = day(-1);
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [x] 第二天才补勾的活 📅 ${D} [st:: 09:00] [en:: 10:00] [done:: ${yesterday}] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  const blkOn = async (d) => {
    view.viewDate = d;
    await view.render();
    return [...document.querySelectorAll(".tlt-blk.plan")].find((b) => (b.textContent || "").includes("第二天才补勾的活"));
  };
  assert.ok(await blkOn(yesterday), "已完成：块该在「完成于」那天（昨天）");
  assert.ok(!(await blkOn(D)), "已完成：截止日那天不该再挂着一个块（否则就成了两块）");
  // 事后把完成时间改回今天 → 块跟着回到今天
  const task = store.tasks.find((x) => x.title === "第二天才补勾的活");
  await store.setDoneAt(task, D);
  await store.load();
  assert.ok(await blkOn(D), "改回完成时间后，块该回到那天");
  assert.ok(!(await blkOn(yesterday)), "原来那天就不该再留着");
});

await t("任务详情：有开始日但没截止日的旧任务，保存不该偷偷补一个截止日", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 只有开始日 🛫 ${D} [created:: ${D}]\n`;
  await store.load();
  const task = store.tasks.find((x) => x.title === "只有开始日");
  const modal = new TaskModal(leaf.app ?? plugin.app, store, task, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 120));
  const save = [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent.trim() === "保存");
  save.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  const text = files["TLT/tasks/示例项目.md"];
  assert.ok(!/📅/.test(text), `不该凭空多出截止日：\n${text}`);
  assert.ok(!/\[due::/.test(text), "也不该多出 due 字段");
  assert.match(text, /- \[ \] 只有开始日 🛫 \S+/, "开始日要留着");
});

await t("排进时间表（方案C）：写成日程事件、任务行一字不动；连排两天＝两个块并存", async () => {
  document.body.empty();
  const day = (n) => { const d = new Date(Date.parse(D) + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const later = day(3);
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 交期在后头的活 📅 ${later} [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  const task = store.tasks.find((x) => x.title === "交期在后头的活");
  const d1 = day(1), d2 = day(2);

  // ① 排到明天
  view.viewDate = d1;
  await view.render();
  await view.scheduleTask(task);
  await new Promise((r) => window.setTimeout(r, 150));
  const text = files["TLT/tasks/示例项目.md"];
  assert.match(text, new RegExp(`📅 ${later}`), `截止日一个字都不能动：\n${text}`);
  assert.ok(!/\[plan::/.test(text), `方案C：不再往任务行写排期日：\n${text}`);
  assert.ok(!/\[st::/.test(text), `方案C：不再往任务行写时间：\n${text}`);
  await store.load();
  const ev1 = store.logs.find((l) => l.due === d1 && l.taskFile === "TLT/tasks/示例项目.md");
  assert.ok(ev1, `要写下第一天的事件（logs/${d1.slice(0, 7)}.md）：${store.logs.map((l) => l.title + "@" + l.due).join(" / ")}`);
  assert.ok(/\[todo:: TLT\/tasks\/示例项目\.md\]/.test(files[`TLT/logs/${d1.slice(0, 7)}.md`] || ""), "事件行要带 [todo:: 任务文件]");

  // ② 再排到后天：两个事件并存，两个块都能看到（这就是"搬走"被修掉的地方）
  view.viewDate = d2;
  await view.render();
  await view.scheduleTask(task);
  await new Promise((r) => window.setTimeout(r, 150));
  await store.load();
  const evs = store.logs.filter((l) => l.taskFile === "TLT/tasks/示例项目.md");
  assert.equal(evs.length, 2, `两天各一条事件，实际 ${evs.length}`);
  for (const [dd, label] of [[d1, "第一天"], [d2, "第二天"]]) {
    view.viewDate = dd;
    await view.render();
    const blk = [...document.querySelectorAll(".tlt-blk.tevent")].find((b) => (b.textContent || "").includes("交期在后头的活"));
    assert.ok(blk, `${label}的块要还在（${dd}）`);
  }
  // 排过的日子不再出现在"点一下排进时间表"候选里
  view.viewDate = d1;
  await view.render();
  assert.ok(![...view.contentEl.querySelectorAll(".tlt-chipq")].some((c) => c.title.includes("交期在后头的活")),
    "当天已排过的事件，不该再出现在候选清单里");

  // ③ 截止日那天不出现块
  view.viewDate = later;
  await view.render();
  const there = [...document.querySelectorAll(".tlt-blk")].find((b) => (b.textContent || "").includes("交期在后头的活"));
  assert.ok(!there, "截止日那天不该出现这个块（排期和截止是两回事）");
});

await t("计划块优先看排期日：有 [plan::] 就不按截止日/完成日挂", async () => {
  document.body.empty();
  const day = (n) => { const d = new Date(Date.parse(D) + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const planDay = day(-2);
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [x] 有排期日的活 📅 ${D} [plan:: ${planDay}] [st:: 09:00] [en:: 10:00] [done:: ${D}] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  const blkOn = async (d) => {
    view.viewDate = d;
    await view.render();
    return [...document.querySelectorAll(".tlt-blk.plan")].some((b) => (b.textContent || "").includes("有排期日的活"));
  };
  assert.ok(await blkOn(planDay), "块该挂在排期日");
  assert.ok(!(await blkOn(D)), "不该按完成日/截止日再挂一块");
});

await t("日历档位：日/周/月/年切换，导航按档位步进", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 本周的活 📅 ${D} [st:: 09:00] [en:: 10:00] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  await view.render();
  const segs = [...document.querySelectorAll("[data-calview]")].map((b) => b.textContent.trim());
  assert.deepEqual(segs, ["日", "周", "月", "年"], `档位该是 日周月年：${segs.join(",")}`);
  const label = () => document.querySelector(".tlt-dlabel")?.textContent || "";

  document.querySelector('[data-calview="w"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.equal(document.querySelectorAll(".tlt-wcol").length, 7, "周视图该有 7 列");
  // 列容器是 52px 刻度 + 7 列：第一格必须是占位，不然周一会挤进 52px 那栏
  const colsBox = document.querySelector(".tlt-wcols");
  assert.ok(colsBox && colsBox.firstElementChild.classList.contains("tlt-wgut2"), "列容器第一格该是刻度占位");
  assert.ok(/第 \d+ 周/.test(label()), `周标签要带周号：${label()}`);
  const beforeW = view.viewDate;
  document.querySelector('[data-dnav="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.equal(view.viewDate, day2(beforeW, 7), `周视图的 › 该跳一周：${beforeW} → ${view.viewDate}`);

  document.querySelector('[data-calview="m"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.equal(document.querySelectorAll(".tlt-mcell").length, 42, "月视图该是 6×7 格");
  assert.ok(/年 \d+ 月/.test(label()), `月标签：${label()}`);
  const beforeM = view.viewDate;
  document.querySelector('[data-dnav="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  const bm = new Date(beforeM + "T00:00:00");
  bm.setMonth(bm.getMonth() + 1);          // 用 Date 算：跨年（12 月 → 次年 1 月）也对
  assert.equal(view.viewDate, `${bm.getFullYear()}-${pad(bm.getMonth() + 1)}-01`, `月视图的 › 该跳一个月：${beforeM} → ${view.viewDate}`);

  document.querySelector('[data-calview="y"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  // 年视图现在是一整条热力图：列＝周、行＝星期（7 行 53 列左右），月份以标签标出来
  const rows = document.querySelectorAll(".tlt-yhrow");
  assert.equal(rows.length, 8, `7 行星期 + 1 行月份标签：${rows.length}`);
  assert.equal(rows[0].querySelectorAll(".tlt-yhmtxt").length, 53, `一年约 53 周：${rows[0].querySelectorAll(".tlt-yhmtxt").length}`);
  const monthLabels = [...rows[0].querySelectorAll(".tlt-yhmtxt")].filter((e) => e.textContent.trim()).length;
  assert.equal(monthLabels, 12, `月份标签该有 12 个：${monthLabels}`);
  assert.ok(/^\d{4} 年/.test(label()), `年标签：${label()}`);
  const beforeY = view.viewDate;
  document.querySelector('[data-dnav="1"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.ok(view.viewDate.startsWith(String(Number(beforeY.slice(0, 4)) + 1)), `年视图的 › 该跳一年：${beforeY} → ${view.viewDate}`);
});

await t("周视图：块写标题+起止时间，点列头进那天的日视图", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 周里的一条 📅 ${D} [st:: 09:00] [en:: 10:30] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.calView = "w";
  view.viewDate = D;
  await view.render();
  const blk = [...document.querySelectorAll(".tlt-wblk")].find((b) => (b.textContent || "").includes("周里的一条"));
  assert.ok(blk, "周视图里该有这一块");
  assert.equal(blk.querySelector(".tlt-wbm").textContent, "09:00–10:30", `块上要写起止时间：${blk.textContent}`);
  assert.ok(blk.style.getPropertyValue("--hue"), "块要有自己的色相");
  // 点列头 = 进那天的日视图
  const head = [...document.querySelectorAll(".tlt-wd")].find((c) => c.dataset.day === D);
  head.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.equal(view.calView, "d", "点列头该进日视图");
  assert.equal(view.viewDate, D, "而且停在点的那天");
});

await t("周视图：跨天拖动＝改排期日（完成的连带改完成日），上下拖＝改时间", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  // 用"本周周三"当锚点：周一是每周第一天，往右拖一列一定有下一天（不然周日/周一会被边界夹住）
  const dow = new Date(D + "T00:00:00").getDay();          // 0=周日
  const backToWed = dow === 0 ? -4 : 3 - dow;               // 回到本周周三
  const WED = day2(D, backToWed), next = day2(WED, 1);
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 拖到明天的活 📅 ${WED} [st:: 09:00] [en:: 10:00] [created:: ${WED}]\n`
    + `- [x] 完成的活 📅 ${WED} [st:: 14:00] [en:: 15:00] [done:: ${WED}] [created:: ${WED}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.calView = "w";
  view.viewDate = WED;
  await view.render();
  const drag = async (title, dx, dy) => {
    const blk = [...document.querySelectorAll(".tlt-wblk")].find((b) => (b.textContent || "").includes(title));
    assert.ok(blk, `没找到块：${title}`);
    const PE = dom.window.PointerEvent || dom.window.MouseEvent;
    const mk = (type, x, y) => new PE(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y });
    blk.dispatchEvent(mk("pointerdown", 100, 200));
    window.dispatchEvent(mk("pointermove", 100 + dx, 200 + dy));
    window.dispatchEvent(mk("pointerup", 100 + dx, 200 + dy));
    await new Promise((r) => window.setTimeout(r, 250));
  };
  // 往右拖一列（120px 兜底列宽）→ 排期日变成明天
  await drag("拖到明天的活", 120, 0);
  let text = files["TLT/tasks/示例项目.md"];
  assert.match(text, new RegExp(`- \\[ \\] 拖到明天的活 📅 ${WED}[^\\n]*\\[plan:: ${next}\\]`), `排期日该挪到隔天、截止日不动：${JSON.stringify(text)}`);
  // 完成的活：排期日和完成日一起挪
  await drag("完成的活", 120, 0);
  text = files["TLT/tasks/示例项目.md"];
  assert.match(text, new RegExp(`\\[plan:: ${next}\\]`), `完成的活也该挪：\n${text}`);
  assert.match(text, new RegExp(`- \\[x\\] 完成的活[^\\n]*\\[done:: ${next}\\]`), `完成日要跟着挪：\n${text}`);
});

await t("月视图：每格最多 4 行，多出来的收成「+N 个」；点日程开详情、点格子进那天", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/") || k.startsWith("TLT/logs/")) delete files[k]; });
  const lines = [1, 2, 3, 4, 5, 6].map((n) => `- [ ] 第${n}件事 📅 ${D} [st:: 0${n}:00] [en:: 0${n}:30] [created:: ${D}]`).join("\n");
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n${lines}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.calView = "m";
  view.viewDate = D;
  await view.render();
  const cell = [...document.querySelectorAll(".tlt-mcell")].find((c) => c.dataset.day === D);
  assert.ok(cell, "该有今天这一格");
  assert.equal(cell.querySelectorAll(".tlt-mrow").length, 4, `6 条时列前 4 条：${cell.querySelectorAll(".tlt-mrow").length}`);
  assert.equal(cell.querySelector(".tlt-mmore").textContent, "+2 个", `多出来的要写 +N：${cell.querySelector(".tlt-mmore")?.textContent}`);
  assert.match(cell.querySelector(".tlt-mdc").textContent, /6 条/, "格子角上要写当天总数");
  // 点「+N 个」→ 进那天的日视图
  cell.querySelector(".tlt-mmore").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.equal(view.calView, "d", "点 +N 该进日视图");
  assert.equal(view.viewDate, D, "停在那天");
  // 点某一条 → 弹详情
  view.calView = "m";
  await view.render();
  const cell2 = [...document.querySelectorAll(".tlt-mcell")].find((c) => c.dataset.day === D);
  cell2.querySelector(".tlt-mrow").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.ok(document.querySelector(".tlt-host, .modal"), "点日程该弹详情");
});

await t("年视图：热力图四档（1–2 浅、3–4 中、5+ 深）", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  const y = D.slice(0, 4);
  const mk = (n, day) => Array.from({ length: n }, (_, i) => `- [ ] ${day} 第${i}件 📅 ${day} [st:: 09:00] [en:: 09:30] [created:: ${day}]`).join("\n");
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + mk(1, `${y}-03-05`) + "\n" + mk(3, `${y}-03-06`) + "\n" + mk(5, `${y}-03-07`) + "\n";
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.calView = "y";
  view.viewDate = `${y}-03-05`;
  await view.render();

  const cellOf = (d) => [...document.querySelectorAll(".tlt-ycell")].find((c) => c.dataset.day === d);
  assert.ok(cellOf(`${y}-03-05`).classList.contains("l1"), "1 条＝浅蓝");
  assert.ok(cellOf(`${y}-03-06`).classList.contains("l2"), "3 条＝天蓝");
  assert.ok(cellOf(`${y}-03-07`).classList.contains("l3"), "5 条＝深蓝");
  assert.ok(cellOf(`${y}-03-08`).classList.contains("l0"), "没有日程的格子是空的");
  assert.ok(/条日程|没有日程/.test(cellOf(`${y}-03-06`).title), `格子要有悬停说明：${cellOf(`${y}-03-06`).title}`);
});

await t("一键排进日历：默认一小时", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 排一下 📅 ${D} [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.viewDate = D;
  await view.render();
  const task = store.tasks.find((x) => x.title === "排一下");
  view.viewDate = day2(D, 1);                   // 排到明天，跟"现在几点"解耦
  await view.render();
  await view.scheduleTask(task);
  await new Promise((r) => window.setTimeout(r, 150));
  // 方案C：排期写进 logs 的事件行（任务行不动）
  await store.load();
  const ev = store.logs.find((l) => l.due === day2(D, 1) && l.taskFile === "TLT/tasks/示例项目.md" && l.title === "排一下");
  assert.ok(ev, "排完要有一条事件：" + store.logs.map((l) => `${l.title}@${l.due}`).join(" / "));
  const mins = (v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  assert.equal(mins(ev.en) - mins(ev.st), 60, `默认该是一小时：${ev.st}–${ev.en}`);
  const line = files["TLT/tasks/示例项目.md"].split("\n").find((l) => l.includes("排一下"));
  assert.ok(!/\[st::/.test(line), `任务行不该被写时间：${line}`);
});

await t("消息详情：删除在最左，删完详情框自动关掉", async () => {
  document.body.empty();
  files["TLT/feeds/我的源.md"] = `---\ntitle: 我的源\nowner: me\nmine: true\n---\n\n# 我的源\n\n- ${D} 要删的那条\n- ${D} 留着的那条\n`;
  await store.load();
  const msg = store.feeds.flatMap((f) => f.items).find((m) => m.title === "要删的那条");
  const modal = new MsgModal(leaf.app ?? plugin.app, store, msg, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 120));
  const labels = [...modal.contentEl.querySelectorAll(".tlt-m-foot button")].map((b) => b.textContent.trim());
  assert.equal(labels[0], "删除这条消息", `删除该在最左边：${labels.join(" | ")}`);
  assert.equal(labels[labels.length - 1], "关闭", `关闭该收尾：${labels.join(" | ")}`);
  assert.ok(labels.indexOf("编辑") > 0 && labels.indexOf("编辑") < labels.indexOf("关闭"), `编辑该在右边一组：${labels.join(" | ")}`);
  // 点删除 → 确认 → 详情框要自己关掉
  modal.contentEl.querySelector(".tlt-m-foot button").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  const confirm = [...document.querySelectorAll("button")].find((b) => /^(确认|删除)$/.test(b.textContent.trim()));
  assert.ok(confirm, `该弹确认框：${[...document.querySelectorAll("button")].map((b) => b.textContent.trim()).join("|")}`);
  confirm.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 250));
  assert.ok(!(files["TLT/feeds/我的源.md"] || "").includes("要删的那条"), "文件里该删掉了");
  assert.ok(!modal.containerEl?.isConnected, "详情框应该自己关掉（不该还要手动点关闭）");
});

await t("月视图：点格子空白＝就地建日程；点日期数字＝还是去那天", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 一条 📅 ${D} [st:: 09:00] [en:: 10:00]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "m"; view.viewDate = D;
  await view.render();
  const cell = [...view.contentEl.querySelectorAll(".tlt-mcell")].find((c) => c.dataset.day === D);
  // 空白（格子本体）→ 建日程
  cell.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  const dlg = [...document.querySelectorAll(".tlt-host")].find((h) => h.textContent.includes("记一条"));
  assert.ok(dlg, `点空白该弹出建日程：${document.body.textContent.slice(0, 120)}`);
  assert.match(dlg.textContent, new RegExp(D), `建日程默认就是这天：${dlg.textContent.slice(0, 80)}`);
  dlg.remove();
  // 日期数字 → 进日视图
  view.calView = "m";
  await view.render();
  const cell2 = [...view.contentEl.querySelectorAll(".tlt-mcell")].find((c) => c.dataset.day === D);
  cell2.querySelector(".tlt-mdnum").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.equal(view.calView, "d", "点日期数字该进日视图");
  assert.equal(view.viewDate, D, "停在那天");
});

await t("周视图：点列空白＝按点的高度建日程（30 分钟），点列头＝去那天", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 一条 📅 ${D} [st:: 09:00] [en:: 10:00]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "w"; view.viewDate = D;
  await view.render();
  const col = [...view.contentEl.querySelectorAll(".tlt-wcol")].find((c) => c.dataset.day === D);
  col.dispatchEvent(new MouseEvent("click", { bubbles: true, clientY: 0 }));
  await new Promise((r) => window.setTimeout(r, 150));
  const dlg = [...document.querySelectorAll(".tlt-host")].find((h) => h.textContent.includes("记一条"));
  assert.ok(dlg, `点列空白该弹出建日程：${document.body.textContent.slice(0, 120)}`);
  dlg.remove();
  view.calView = "w";
  await view.render();
  const head = [...view.contentEl.querySelectorAll(".tlt-wd")].find((c) => c.dataset.day === D);
  head.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  assert.equal(view.calView, "d", "点列头该进日视图");
});

await t("Esc：焦点在搜索框里也必须吃掉，不能让它去切 Obsidian 标签页", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const input = view.contentEl.querySelector('input[data-search="1"]');
  assert.ok(input, "视图里该有搜索框");
  const prevActive = app.workspace.getActiveViewOfType;
  app.workspace.getActiveViewOfType = () => view;      // 桩件默认返回 null，这里得让它认得"我就是当前视图"
  input.focus();
  const ev = new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  window.dispatchEvent(ev);
  await new Promise((r) => window.setTimeout(r, 80));
  assert.ok(ev.defaultPrevented, "Esc 必须被吃掉（不然后台会切标签页）");
  assert.notEqual(document.activeElement, input, "顺带把焦点从输入框里让出来");
  app.workspace.getActiveViewOfType = prevActive;
});

await t("周视图：点一下块（没拖动）不写文件、也不报「已改到…」", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  const before = `- [ ] 点一下试试 📅 ${D} [st:: 09:00] [en:: 10:00] [created:: ${D}]`;
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n${before}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "w"; view.viewDate = D;
  await view.render();
  const blk = [...view.contentEl.querySelectorAll(".tlt-wblk")].find((b) => b.textContent.includes("点一下试试"));
  assert.ok(blk, "该有周块");
  const PE = dom.window.PointerEvent || dom.window.MouseEvent;
  const mk = (type, x, y) => new PE(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y });
  blk.dispatchEvent(mk("pointerdown", 100, 200));
  window.dispatchEvent(mk("pointerup", 100, 200));
  await new Promise((r) => window.setTimeout(r, 250));
  assert.ok(files["TLT/tasks/示例项目.md"].includes(before), `点一下不该改文件：\n${files["TLT/tasks/示例项目.md"]}`);
});

await t("周视图：拖块的下缘＝只改结束时间（开始时间不动）", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 高度试验 📅 ${D} [st:: 09:00] [en:: 10:00] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "w"; view.viewDate = D;
  await view.render();
  const blk = [...view.contentEl.querySelectorAll(".tlt-wblk")].find((b) => b.textContent.includes("高度试验"));
  assert.ok(blk, "该有周块");
  const grip = blk.querySelector(".tlt-wgrip");
  assert.ok(grip, "块的下缘要有把手（拖高度）");
  const PE = dom.window.PointerEvent || dom.window.MouseEvent;
  const mk = (type, x, y) => new PE(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y });
  grip.dispatchEvent(mk("pointerdown", 100, 230));
  window.dispatchEvent(mk("pointermove", 100, 286));      // 周视图 56px＝1 小时 → 往下 56px＝+1 小时
  window.dispatchEvent(mk("pointerup", 100, 286));
  await new Promise((r) => window.setTimeout(r, 300));
  const text = files["TLT/tasks/示例项目.md"];
  assert.match(text, /\[st:: 09:00\]/, `开始时间不该动：${text}`);
  assert.match(text, /\[en:: 11:00\]/, `结束时间该变 11:00：${JSON.stringify(text)}`);
});

await t("样式：年视图铺满宽度、选中日不再整列蒙底色", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-yheat\s*{[^}]*width:\s*100%/.test(css), "年视图热力图要铺满（不再 max-content 左对齐）");
  assert.ok(/\.tlt-yhrow\s+\.tlt-ycell\s*{[^}]*flex:\s*1 1 0/.test(css), "热力格的列要均分宽度");
  assert.ok(/\.tlt-wgrip\s*{[^}]*bottom:\s*0/.test(css), "周块下缘要有高度把手");
  const wts = (await import("node:fs")).readFileSync("src/views/workbench.ts", "utf8");
  assert.ok(/"tlt-wcol" \+ \(k === todayISO\(\) \? " today" : ""\)/.test(wts), "周列只挂 today，不再挂 sel");
});

await t("里程碑状态：只看显式标记（任务全勾完不再自动完成）", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 没做完的活 📅 ${D}\n\n## 二期\n`;
  await store.load();
  const ms = () => store.milestones("示例项目");
  const one = () => ms().find((m) => m.name === "一期");
  // 没标就是没完成——哪怕任务全勾完也不再自动算完成
  assert.equal(store.milestoneDone(one()), false, "没显式标记＝没完成");
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [x] 全勾完了 📅 ${D} [done:: ${D}]\n\n## 二期\n`;
  await store.load();
  assert.equal(store.milestoneDone(one()), false, "任务全勾完也不再自动算完成");
  assert.equal(store.milestoneTasksAllDone(one()), true, "但要知道'任务都勾完了'，好提醒用户标一下");
  // 显式标完成：即便任务没勾完也算完成（并记下完成日）
  await store.setMilestoneDone("示例项目", "一期", true);
  await store.load();
  const text = files["TLT/tasks/示例项目.md"];
  assert.match(text, /\[ms:: 🌕\]/, `该写进文件：${JSON.stringify(text)}`);
  assert.match(text, new RegExp(`\\[ms-done:: ${D}\\]`), `该记完成日：${JSON.stringify(text)}`);
  assert.equal(store.milestoneDone(one()), true, "显式完成优先");
  // 空里程碑：只有显式才可能完成
  const two = () => ms().find((m) => m.name === "二期");
  assert.equal(store.milestoneDone(two()), false, "空里程碑一样：没标就没完成");
  await store.setMilestoneDone("示例项目", "二期", true);
  await store.load();
  assert.equal(store.milestoneDone(two()), true, "空里程碑可以手动标完成");
  // 退回进行中：清掉字段，回到派生
  await store.setMilestoneDone("示例项目", "一期", false);
  await store.load();
  const after = files["TLT/tasks/示例项目.md"];
  assert.ok(!/\[ms-done::/.test(after.split("## 二期")[0]), `退回后不该留着完成日：${JSON.stringify(after)}`);
  assert.equal(store.milestoneDone(one()), false, "退回后就是进行中");
  // 视图里的按钮 + 不一致提醒
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms"; view.proj = "示例项目";
  // 让"一期"里有条没勾的任务，好验"标完成但有没勾的 → 只提醒"
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 还没做完的活 📅 ${D}\n\n## 二期\n`;
  await store.load();
  await store.setMilestoneDone("示例项目", "一期", true);
  await store.load();
  await view.render();
  const btn = view.contentEl.querySelector('[data-msdone="示例项目::一期"]');
  assert.ok(btn, "卡片上要有标完成/退回的按钮");
  view.expanded.add("一期");
  await view.render();
  assert.match(view.contentEl.textContent, /手动标的完成/, "显式完成但任务没勾完，要给一句提醒（不自动改）");
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 300));
  await store.load();
  assert.equal(store.milestoneDone(ms().find((m) => m.name === "一期")), false, "点一下就退回进行中");
  // 回归：任务全勾完的里程碑，手动退回进行中之后也必须保持"进行中"
  // （以前退回什么都不写，"任务全勾完"会立刻把状态顶回去）
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 三期\n\n- [x] 全做完了 📅 ${D} [done:: ${D}]\n`;
  await store.load();
  const three = () => store.milestones("示例项目").find((m) => m.name === "三期");
  assert.equal(store.milestoneDone(three()), false, "任务全勾完也只是提醒，不算完成");
  await store.setMilestoneDone("示例项目", "三期", false);
  await store.load();
  assert.equal(store.milestoneDone(three()), false, "退回后仍是进行中");
  assert.match(files["TLT/tasks/示例项目.md"], /\[ms:: 🌙\]/, `退回要留显式的 🌙：${JSON.stringify(files["TLT/tasks/示例项目.md"])}`);
});

await t("里程碑详情：改名 + 删除（删除不动里面的任务，只让它们变成「不归里程碑」）", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 甲 📅 ${D}\n- [ ] 乙 📅 ${D}\n\n## 二期\n\n- [ ] 丙 📅 ${D}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms"; view.proj = "示例项目";
  await view.render();
  // 打开里程碑详情（卡片上的 ✎）
  const card = [...view.contentEl.querySelectorAll(".tlt-ms")].find((c) => c.dataset.ms === "一期");
  assert.ok(card, "该有一期的卡片");
  card.querySelector(".tlt-ms-edit:not(.tlt-ms-toggle)").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  let dlg = [...document.querySelectorAll(".tlt-host")].find((h) => h.querySelector("[data-msdel]"));
  assert.ok(dlg, "该弹出里程碑详情");
  const input = dlg.querySelector("input");
  assert.equal(input.value, "一期", "详情里名字预填当前里程碑名");
  // 改名
  input.value = "一期（改）";
  [...dlg.querySelectorAll("button")].find((b) => b.textContent.includes("保存"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 300));
  await store.load();
  assert.match(files["TLT/tasks/示例项目.md"], /## 一期（改）/, `改名该落到文件：${JSON.stringify(files["TLT/tasks/示例项目.md"])}`);
  // 删除：确认框 → 小节没了、两条任务还在、变成不归里程碑
  await view.render();
  const card2 = [...view.contentEl.querySelectorAll(".tlt-ms")].find((c) => c.dataset.ms === "一期（改）");
  card2.querySelector(".tlt-ms-edit:not(.tlt-ms-toggle)").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  dlg = [...document.querySelectorAll(".tlt-host")].find((h) => h.querySelector("[data-msdel]"));
  const delBtn = dlg.querySelector("[data-msdel]");
  assert.ok(delBtn.classList.contains("danger"), "删除按钮要用危险样式");
  delBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  const confirm = [...document.querySelectorAll(".tlt-host")].find((h) => h.textContent.includes("不归里程碑"));
  assert.ok(confirm, "删除要先问一句，并说清任务不会被删");
  [...confirm.querySelectorAll("button")].find((b) => b.textContent.includes("删除"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 350));
  await store.load();
  const text = files["TLT/tasks/示例项目.md"];
  assert.ok(!/## 一期（改）/.test(text), `小节该没了：${JSON.stringify(text)}`);
  assert.match(text, /- \[ \] 甲/, "甲还在");
  assert.match(text, /- \[ \] 乙/, "乙还在");
  assert.ok(/## 二期/.test(text), "别的小节不许动");
  const orphan = store.tasks.filter((t) => t.title === "甲" || t.title === "乙");
  assert.equal(orphan.length, 2, "两条任务都还在库里");
  assert.ok(orphan.every((t) => !t.milestone), `它们该是"不归里程碑"：${orphan.map((t) => t.milestone).join(", ")}`);
  const ms = store.milestones("示例项目").map((m) => m.name);
  assert.ok(!ms.includes("一期（改）"), `里程碑列表里不该还有它：${ms.join(", ")}`);
  assert.ok(ms.includes("二期"), `别的里程碑还在：${ms.join(", ")}`);
});

await t("进度环：弧的旋转原点必须＝圆心（等于 viewBox 中心，不是早先 14×14 小环的 7,7）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  const rule = /\.tlt-sr-fg\s*{([^}]*)}/.exec(css);
  assert.ok(rule, "该有 .tlt-sr-fg 规则");
  assert.ok(/transform-origin:\s*13px\s+13px/.test(rule[1]), `旋转原点要在圆心 13,13：${rule[1].replace(/\s+/g, " ").slice(0, 120)}`);
  assert.ok(/transform:\s*rotate\(-90deg\)/.test(rule[1]), "弧要从 12 点方向起画");
  // 代码里的圆心常量也得是 13（CX）——两边对不上的时候，弧整段会被顶偏
  const src = (await import("node:fs")).readFileSync("src/views/workbench.ts", "utf8");
  assert.ok(/const R = 10\.2, C = 2 \* Math\.PI \* R, CX = 13;/.test(src), "环的圆心常量该是 CX = 13");
});

await t("日历默认时间：30 分钟粒度向下取（11:13→11:00、11:40→11:30），默认时长 1 小时", async () => {
  // 口径检查走源码（避免依赖运行时刻）
  const src = (await import("node:fs")).readFileSync("src/data.ts", "utf8");
  assert.ok(/export const floorToHalfHour = \(min: number\) => Math\.floor\(min \/ 30\) \* 30;/.test(src), "要有 30 分钟向下取的助手");
  assert.ok(/export const nowHalfHour = /.test(src), "要有\"现在的半小时刻度\"助手");
  // 建日程弹窗：开始时间给 11:00，结束该默认 12:00（1 小时）
  document.body.empty();
  new QuickLogModal(app, store, D, () => {}, "11:00").open();
  await new Promise((r) => window.setTimeout(r, 120));
  const dlg = [...document.querySelectorAll(".tlt-host")].pop();
  const times = [...dlg.querySelectorAll('input[type="time"]')].map((i) => i.value);
  assert.equal(times[0], "11:00", `开始时间应预填：${times.join(" / ")}`);
  assert.equal(times[1], "12:00", `默认时长该是 1 小时：${times.join(" / ")}`);
  dlg.remove();
});

await t("周视图点空白的时间换算：像素→时间（全天制，0:00 起，64px/小时）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "w"; view.viewDate = D;
  await view.render();
  // jsdom 里 inner 的 rect 全是 0，于是 clientY 就是"距表格顶部的像素"：
  // 64px = 1 小时，表格覆盖全天（0:00 起）→ 300px ≈ 4h41m → 向下取到 04:30
  const inner = view.contentEl.querySelector(".tlt-winner");
  assert.ok(inner, "周视图要有 .tlt-winner");
  assert.equal(view.timeAtY(300), "04:30", `300px 应是 04:30，实际 ${view.timeAtY(300)}`);
  assert.equal(view.timeAtY(64), "01:00", `64px 应是 01:00，实际 ${view.timeAtY(64)}`);
  assert.equal(view.timeAtY(0), "00:00", `顶部是 00:00，实际 ${view.timeAtY(0)}`);
  assert.equal(view.timeAtY(64 * 23), "23:00", `23 小时后是 23:00，实际 ${view.timeAtY(64 * 23)}`);
});

await t("概览→工作台联动：未指派/紧急/未排期 真的筛，不是只换页签", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 有人有期 📅 ${D} [owner:: [[张三]]] [created:: ${D}]\n`
    + `- [ ] 没人有期 📅 ${D} [created:: ${D}]\n`
    + `- [ ] 没人没期 [created:: ${D}]\n`
    + `- [ ] 火烧眉毛 📅 ${D} [pri:: 3] [owner:: [[张三]]] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const titles = () => [...view.contentEl.querySelectorAll(".tlt-task-t")].map((e) => e.textContent.trim());
  await view.focusOn({ tab: "month", dim: "all", quick: "noowner" });
  assert.deepEqual(titles().sort(), ["没人有期", "没人没期"].sort(), `未指派筛选：${titles()}`);
  assert.ok(view.contentEl.querySelector("[data-qclear2]"), "要有「筛选中」小条，能点掉");
  view.contentEl.querySelector("[data-qclear2]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  assert.equal(titles().length, 4, `点掉筛选该回到全部：${titles()}`);
  await view.focusOn({ tab: "month", dim: "all", quick: "urgent" });
  assert.deepEqual(titles(), ["火烧眉毛"], `紧急筛选：${titles()}`);
  await view.focusOn({ tab: "month", dim: "all", quick: "nodue" });
  assert.deepEqual(titles(), ["没人没期"], `未排期筛选：${titles()}`);
});

await t("归属筛选：工作/个人按 [scope::] 显式筛，未标注单独一档（补完老数据就消失）", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 显式工作 📅 ${D} [scope:: 工作] [created:: ${D}]\n`
    + `- [ ] 显式个人 📅 ${D} [scope:: 个人] [created:: ${D}]\n`
    + `- [ ] 没写归属 📅 ${D} [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month"; view.taskDim = "all"; view.taskTag = null;
  await view.render();
  const chips = [...view.contentEl.querySelectorAll("[data-tag]")].map((b) => [b.dataset.tag, b.textContent.trim()]);
  assert.ok(chips.some(([v, t]) => v === "未标注" && / 1$/.test(t)), `没写归属的该单独一档：${JSON.stringify(chips)}`);
  const titles = () => [...view.contentEl.querySelectorAll(".tlt-task-t")].map((e) => e.textContent.trim());
  view.contentEl.querySelector('[data-tag="工作"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  assert.deepEqual(titles(), ["显式工作"], `工作档只该有显式写 scope 的：${titles()}`);
  view.contentEl.querySelector('[data-tag="个人"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  assert.deepEqual(titles(), ["显式个人"], `个人档：${titles()}`);
  view.contentEl.querySelector('[data-tag="未标注"]').dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  assert.deepEqual(titles(), ["没写归属"], `未标注档：${titles()}`);
});

await t("任务行右栏：进度环占固定槽位，时间轨的四个位置逐行对齐", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-ringslot\s*{[^}]*width:\s*26px/.test(css), "没子项的任务也要占一个 26px 的环槽位");
  assert.ok(/\.tlt-rail \.tlt-rail-d\s*{[^}]*min-width:\s*30px/.test(css), "起止日期列要等宽");
  assert.ok(/\.tlt-rail \.tlt-rail-s\s*{[^}]*min-width:\s*58px/.test(css), "剩余天数文案要等宽");
  // 结构契约：不管有没有子项，右栏都要有「环位 + 轨」
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 有子项 📅 ${D} [scope:: 工作]\n  - [ ] 一\n`
    + `- [ ] 无子项 📅 ${D} [scope:: 工作]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month"; view.proj = "示例项目";
  await view.render();
  const rows = [...view.contentEl.querySelectorAll(".tlt-task")];
  assert.equal(rows.length, 2, "两条任务");
  rows.forEach((r) => {
    const slot = r.querySelector(".tlt-stepring, .tlt-ringslot");
    const rail = r.querySelector(".tlt-rail");
    assert.ok(slot && rail, `每行都要有环位 + 时间轨：${r.textContent.slice(0, 12)}`);
  });
});

await t("日历搜索：搜索框下弹结果，点了跳到那天并把块闪两下；折叠按钮用 SVG 不是文本箭头", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  const far = day2(D, 12);
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n`
    + `- [ ] 找得到我 📅 ${far} [st:: 14:30] [en:: 15:30] [scope:: 工作] [created:: ${D}]\n`
    + `- [ ] 别的活 📅 ${D} [st:: 09:00] [en:: 10:00] [scope:: 工作] [created:: ${D}]\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "m"; view.q = "找得到";
  await view.render();
  const pop = view.contentEl.querySelector(".tlt-csearch");
  assert.ok(pop, "日历页签里搜东西该在搜索框下弹结果");
  const rows = [...pop.querySelectorAll(".tlt-csearch-i")];
  assert.equal(rows.length, 1, `只该命中一条：${rows.map((r) => r.textContent).join(" | ")}`);
  assert.match(rows[0].textContent, /14:30/, "结果里要带时间");
  rows[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 260));
  assert.equal(view.viewDate, far, "点了要跳到那一天");
  assert.equal(view.calView, "d", "切换成日视图");
  const blk = [...view.contentEl.querySelectorAll(".tlt-blk")]
    .find((b) => (b.querySelector(".tlt-blk-t")?.textContent || "").includes("找得到我"));
  assert.ok(blk, "日视图里该有那个块");
  assert.ok(blk.classList.contains("tlt-flash"), "跳过去要闪两下（.tlt-flash）");
  // 折叠/展开按钮：SVG 图标，不是文本 ‹ ›（有些字体里会渲染成问号）
  const folds = [...view.contentEl.querySelectorAll(".tlt-fold-btn")];
  assert.ok(folds.length > 0, "该有折叠按钮");
  folds.forEach((b) => {
    assert.ok(b.querySelector("svg"), `折叠按钮要是 SVG 图标：${JSON.stringify(b.textContent)}`);
    assert.equal(b.textContent.trim(), "", `不该再有文本字符：${b.textContent}`);
  });
});

await t("小图标一律内联 SVG（不依赖图标注册表，避免字体/注册失败时显示成问号）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "d"; view.viewDate = D;
  await view.render();
  const sels = [".tlt-fold-btn", "[data-sortproj]", ".tlt-pmore", ".tlt-pedit", ".tlt-dnav", ".tlt-padd", ".tlt-stepring, .tlt-ringslot"];
  for (const sel of sels) {
    const e = view.contentEl.querySelector(sel);
    if (!e) continue;
    if (sel.includes("stepring")) continue;                 // 进度环是数据图形，不是图标
    assert.ok(e.querySelector("svg"), `${sel} 里该有内联 svg，实际文本=${JSON.stringify(e.textContent)}`);
    assert.equal(e.textContent.trim(), "", `${sel} 不该再靠文字符号画图标：${e.textContent}`);
  }
  // 里程碑卡片上的 ✓/↺ 也要是 svg
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n[ms:: 🌕]\n\n- [ ] 一条 📅 ${D} [scope:: 工作]\n`;
  await store.load();
  view.tab = "ms"; view.proj = "示例项目";
  await view.render();
  const tog = view.contentEl.querySelector(".tlt-ms-toggle");
  assert.ok(tog && tog.querySelector("svg"), "里程碑完成按钮要用 svg，不是 ✓/↺ 字符");
});

await t("置顶项目改名后仍然置顶 · 开展中只有一个「进行中」分栏", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/甲项目.md"] = `---\npin: true\n---\n\n# 甲项目\n\n## 一期\n\n- [ ] 有截止的活 📅 ${D} [scope:: 工作]\n- [ ] 没截止的活 🛫 ${D} [scope:: 工作]\n`;
  await store.load();
  assert.equal(store.projectPins["甲项目"], true, "初始应置顶");
  const r = await store.setProjectInfo("甲项目", "乙项目", "");
  assert.ok(r.renamed, "应改名成功");
  assert.equal(store.projectPins["乙项目"], true, `改名后置顶要跟着走：${JSON.stringify(store.projectPins)}`);
  assert.equal(store.projectPins["甲项目"], undefined, "旧名字的置顶要清掉");
  await store.load();
  assert.equal(store.projectPins["乙项目"], true, "重新读盘后仍然置顶");
  assert.match(files["TLT/tasks/乙项目.md"], /^---\npin: true/m, `文件里的 pin 要还在：${files["TLT/tasks/乙项目.md"].slice(0, 40)}`);

  // 开展中：只该有一个「进行中」
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month"; view.taskDim = "run"; view.proj = "乙项目";
  await view.render();
  const names = [...view.contentEl.querySelectorAll(".tlt-mgh")].map((h) => h.textContent);
  const inprog = names.filter((x) => x.includes("进行中"));
  assert.equal(inprog.length, 1, `开展中只该有一个「进行中」分栏：${names.join(" / ")}`);
  assert.ok(!names.some((x) => x.includes("有截止") || x.includes("没截止")), `不该再有"有截止/没截止"两条：${names.join(" / ")}`);
  const rows = [...view.contentEl.querySelectorAll(".tlt-task-t")].map((e) => e.textContent.trim());
  assert.ok(rows.includes("有截止的活") && rows.includes("没截止的活"), `两条都该在「进行中」里：${rows.join(" | ")}`);
});

await t("任务页头：信息在左、两种筛选与排序在右（同一右缘）；标题编辑保持单行、列表可折两行", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-task-head \{[\s\S]{0,140}grid-template-columns: minmax\(0, 1fr\) auto/.test(css), "页头该是左信息/右控件的两列网格");
  assert.ok(/\.tlt-th-l3 \{ grid-column: 2; grid-row: 1; justify-content: flex-end/.test(css), "归属筛选在右列");
  assert.ok(/\.tlt-th-l5 \{ grid-column: 2; grid-row: 3; justify-content: flex-end/.test(css), "排序也在右列");
  assert.ok(/\.tlt-task-tx \{[\s\S]{0,160}-webkit-line-clamp: 2/.test(css), "列表里长标题折两行");
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month"; view.taskDim = "all"; view.taskTag = null;
  await view.render();
  const head = view.contentEl.querySelector(".tlt-task-head");
  const rows = [...head.children];
  const box = (e) => e.getBoundingClientRect();
  const l1 = rows.find((r) => r.classList.contains("tlt-th-l1"));
  const l2 = rows.find((r) => r.classList.contains("tlt-th-l2"));
  const l3 = rows.find((r) => r.classList.contains("tlt-th-l3"));
  const l5 = rows.find((r) => r.classList.contains("tlt-th-l5"));
  assert.ok(l1 && l2 && l3 && l5, "五行都要在");
  assert.ok(Math.abs(box(l1).left - box(l2).left) < 1.5, `左侧两行左缘该一致：${box(l1).left} vs ${box(l2).left}`);
  assert.ok(box(l3).left > box(l1).right - 2, `筛选该在信息右侧：l3=${box(l3).left}, l1.right=${box(l1).right}`);
  assert.ok(Math.abs(box(l3).right - box(l5).right) < 1.5, `右列各行右缘该一致：${box(l3).right} vs ${box(l5).right}`);
  // 标题编辑：回到单行 input
  const task = view.store.tasks[0];
  if (task) {
    const m = new TaskModal(view.app, view.store, task, () => {});
    m.open();
    const field = m.contentEl.querySelector(".tlt-input.wide");
    assert.equal(field?.tagName, "INPUT", `标题该是单行 input，实际 ${field?.tagName}`);
    m.close();
  }
});

await t("日历定位：容器还没高度时不能把「定位到现在」用掉（更新后第一次打开停在 0 点的坑）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "d"; view.calAt = new Date();
  await view.render();
  // jsdom 没有布局：clientHeight 恒为 0，正是"插件刚更新完、视图还没稳"的状态
  view.focusPending = 9 * 60;
  view.applyCalendarFocus();
  assert.equal(view.focusPending, 9 * 60, "该等容器有高度再定位，不能提前把 focus 用掉");
  assert.ok(typeof view.onResize === "function", "要有 onResize：拿到真实尺寸时补做一次定位");
  // 视图还没挂进 DOM（查不到时间轴容器）时同理：focus 不能被丢掉
  view.tab = "month"; view.calView = "d";
  await view.render();
  view.focusPending = 10 * 60;
  view.applyCalendarFocus();
  assert.equal(view.focusPending, 10 * 60, "查不到容器时也要留着 focus，等挂载后再定位");
});

await t("任务弹窗：点子项文字能就地编辑（不用删了重加）", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目

## 一期

- [ ] 带子项的任务 📅 ${D} [created:: ${D}]
  - [ ] 第一步
  - [x] 第二步
`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();                    // 夹具是刚写进去的：要重读一次才拿得到
  const task = view.store.tasks.find((x) => x.title.includes("带子项"));
  assert.ok(task && task.steps.length === 2, `夹具要有两条子项，实际 ${task?.steps?.length}`);
  const m = new TaskModal(view.app, view.store, task, () => {});
  m.open();
  const span = m.contentEl.querySelector(".tlt-step-t");
  assert.ok(span, "弹窗里要渲染出子项文字");
  span.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 80));
  const input = m.contentEl.querySelector(".tlt-step-edit");
  assert.ok(input, "点子项文字应换成输入框（就地编辑）");
  assert.equal(input.value, "第一步", `输入框该带上原文：${input.value}`);
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));

  // 用户报的场景：**新加**一条子项之后，再点它还能不能编辑
  const add = m.contentEl.querySelector(".tlt-step-add");
  assert.ok(add, "要有「加一条子项」输入框");
  add.value = "刚敲的一条";
  add.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => setTimeout(r, 120));
  const spans = [...m.contentEl.querySelectorAll(".tlt-step-t")];
  const fresh = spans.find((x) => x.textContent === "刚敲的一条");
  assert.ok(fresh, `新加的子项要出现在弹窗里：${spans.map((x) => x.textContent).join(" / ")}`);
  fresh.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 80));
  const input2 = m.contentEl.querySelector(".tlt-step-edit");
  assert.ok(input2, "新加的子项也必须能点开编辑（用户报的就是这条）");
  assert.equal(input2.value, "刚敲的一条", `编辑框要带上新子项的文字：${input2.value}`);
  m.close();
});

await t("泳道图：以今天为中心取窗口（看不到的才裁掉）、跨天是长条、只写截止日是圆点", async () => {
  document.body.empty();
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  files["TLT/tasks/甲项目.md"] = `# 甲项目

## 一期

- [ ] 甲逾期 🛫 ${d(-15)} 📅 ${d(-3)} [created:: ${d(-20)}]
- [ ] 甲跨天 🛫 ${d(-2)} 📅 ${d(9)} [created:: ${d(-2)}]
- [x] 甲完成 🛫 ${d(-12)} 📅 ${d(-5)} [created:: ${d(-18)}] [done:: ${d(-4)}]
- [ ] 甲只有截止 📅 ${d(6)} [created:: ${d(-1)}]
- [ ] 甲很久以前 🛫 ${d(-200)} 📅 ${d(-190)} [created:: ${d(-210)}]
`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  view.tab = "today"; view.calView = "m"; view.rhythmView = "lanes";
  await view.render();
  const box = view.contentEl.querySelector(".tlt-lanes");
  assert.ok(box, "节奏区要能切到泳道图");
  const bars = [...view.contentEl.querySelectorAll(".tlt-lane-b")];
  const titles = bars.map((b) => b.title.split("\n")[0]);
  assert.ok(titles.some((x) => x.includes("甲跨天")), `窗口内的任务要画出来：${titles.join(" / ")}`);
  assert.ok(!titles.some((x) => x.includes("甲很久以前")), `窗口外的老任务不该占屏幕（这就是"只看到老任务"的根因）：${titles.join(" / ")}`);
  assert.ok(bars.some((b) => b.classList.contains("late")), "逾期的条要有 late 标记");
  assert.ok(bars.some((b) => b.classList.contains("done")), "已完成的条要有 done 标记");
  assert.ok(bars.some((b) => b.classList.contains("dot")), "只写截止日的画成圆点");
  const span = bars.find((b) => (b.title || "").includes("甲跨天"));
  assert.ok(parseFloat(span.style.width) > 5, `跨天任务该是一条长条，实际宽 ${span.style.width}`);
  assert.ok(bars.every((b) => b.dataset.task), "每根条都要能点开任务");
  assert.match(view.contentEl.querySelector(".tlt-lane-foot")?.textContent || "", /纵轴＝项目/, "要有怎么读的说明");
  bars[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 120));
  assert.ok(document.querySelector(".tlt-host"), "点任务条应打开任务详情");
});

await t("新建任务弹窗：子项加完之后还能就地改（用户报的就是这条）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const m = new QuickTaskModal(view.app, view.store, "示例项目", null, () => {});
  m.open();
  await new Promise((r) => setTimeout(r, 80));      // 等弹窗自己的"聚焦标题"定时器先跑完，别来抢焦点
  const add = m.contentEl.querySelector(".tlt-step-add");
  add.value = "第一条";
  add.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  add.value = "第二条";
  add.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const spans = [...m.contentEl.querySelectorAll(".tlt-step-t")];
  assert.equal(spans.length, 2, `应有两步子项，实际 ${spans.length}`);
  assert.ok(m.contentEl.querySelectorAll(".tlt-step-no").length === 2, "新建弹窗里子项该有序号（不是没意义的勾选框）");
  spans[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  const input = m.contentEl.querySelector(".tlt-step-edit");
  assert.ok(input, "新加的子项要能点开编辑");
  assert.equal(input.value, "第一条", `编辑框该带上原文：${input.value}`);
  input.value = "第一条改过";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => setTimeout(r, 80));
  const after = [...m.contentEl.querySelectorAll(".tlt-step-t")].map((x) => x.textContent);
  assert.deepEqual(after, ["第一条改过", "第二条"], `改完该留在草稿里：${after.join(" / ")}`);
  m.close();
});

await t("日历定位：记下来的\"0\"不当回事——没真滚过就照常定位到此刻", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "d";
  view.viewDate = D;
  view.dayScroll = { day: D, top: 0 };            // 老代码会把这种"假 0"当成用户位置，回去就停在 0 点
  await view.render();
  assert.ok(view.focusPending !== null, "假 0 不该被当成滚动位置，应该走\"定位到此刻\"这条路");
  assert.ok(!view.contentEl.querySelector(".tlt-daygrid")?.dataset.scrollTop, "也不该往容器上写 dataset.scrollTop");
  // 真滚过（top > 4）才恢复
  view.dayScroll = { day: D, top: 300 };
  await view.render();
  assert.equal(view.contentEl.querySelector(".tlt-daygrid")?.scrollTop, 300, "真滚过就恢复原位置");
});

await t("折叠面板：收起再展开内容不丢（读盘期间不重画，不闪成空列表）", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目

## 一期

- [ ] 还在的任务 📅 ${D} [created:: ${D}]
`;
  files["TLT/ideas.md"] = `- 一条随手记 [at:: ${D}]\n`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  view.tab = "month"; view.taskDim = "m";
  await view.render();
  const sideText = () => view.contentEl.querySelector(".tlt-side")?.textContent || "";
  assert.match(sideText(), /示例项目/, `收缩前该有项目卡：${sideText().slice(0, 40)}`);
  // ① 收起 → 展开，内容还在
  await view.setPanels({ sideCollapsed: true });
  assert.equal(view.contentEl.querySelectorAll(".tlt-proj").length, 0, "收起后就该看不到列表");
  await view.setPanels({ sideCollapsed: false });
  assert.match(sideText(), /示例项目/, `展开后项目卡必须回来：${sideText().slice(0, 40)}`);
  assert.ok(/随手记/.test(view.contentEl.querySelector(".tlt-side")?.textContent || ""), "随手记那一块也要在");
  // ② 读盘中重画：不许把列表冲掉（store 一加载就清空数组，纯属中间态）
  const before = sideText();
  view.store.loading = true;
  const saved = view.store.tasks;
  view.store.tasks = [];
  await view.render();
  view.store.tasks = saved;
  view.store.loading = false;
  assert.equal(sideText(), before, `读盘期间的重画该被跳过，不该清空界面：${sideText().slice(0, 40)}`);
});

await t("任务备注：解析（通用说明 + 按天条目多行）、写入不碰子项、加子项后不丢", async () => {
  document.body.empty();
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  files["TLT/tasks/备注项目.md"] = `# 备注项目

## 一期

- [ ] 带备注的任务 📅 ${d(5)} [created:: ${d(-1)}]
  > 通用说明：找 [[老周]] 拿进门条
  > ${d(0)}：带备用电源
  >   - 先测 A2 点位
  >   - 拍杆件编号的照片
- [ ] 没备注的任务 📅 ${d(6)} [created:: ${d(-1)}]
`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  const t1 = view.store.tasks.find((x) => x.title === "带备注的任务");
  assert.ok(t1, "要有带备注的任务");
  assert.match(t1.note || "", /通用说明：找 \[\[老周\]\] 拿进门条/, `备注要读到：${t1.note}`);
  assert.match(t1.note || "", new RegExp(`${d(0)}：带备用电源`), "按天条目要读到");
  assert.match(t1.note || "", /先测 A2 点位/, "条目里的续行也要算进同一条");

  // ① 写"今天"这条：只动这一天，通用说明与别的日子不动
  await view.store.setTaskNoteEntry(t1, d(0), "带备用电源\n改到 10:00 再到");
  await view.store.load();
  const after1 = view.store.tasks.find((x) => x.title === "带备注的任务").note || "";
  assert.match(after1, /通用说明：找 \[\[老周\]\] 拿进门条/, "通用说明不能被动");
  assert.match(after1, new RegExp(`${d(0)}：带备用电源\\n改到 10:00 再到`), `当天条目要整体替换成两行：${after1}`);

  // ② 加一天的新条目：按日期升序插进去
  await view.store.setTaskNoteEntry(t1, d(-3), "提前一天踩点");
  await view.store.load();
  const after2 = view.store.tasks.find((x) => x.title === "带备注的任务").note || "";
  const lines = after2.split("\n").filter((l) => /^\d{4}-\d{2}-\d{2}：/.test(l));
  assert.deepEqual(lines.map((l) => l.slice(0, 10)), [d(-3), d(0)], `日期条目要升序：${lines.join(" | ")}`);

  // ③ 关键：备注之后又加子项，两边都不受影响
  const t2 = view.store.tasks.find((x) => x.title === "带备注的任务");
  await view.store.addStep(t2, "后来加的子项");
  await view.store.load();
  const t3 = view.store.tasks.find((x) => x.title === "带备注的任务");
  assert.equal(t3.steps.length, 1, `子项要写进去：${JSON.stringify(t3.steps)}`);
  assert.match(t3.note || "", new RegExp(`${d(0)}：带备用电源`), "加子项后备注不能丢");
  const raw = files["TLT/tasks/备注项目.md"];
  const noteLines = raw.split("\n").filter((l) => /^\s{2}>/.test(l));
  assert.ok(noteLines.some((l) => l.includes("老周")), `文件里备注行应包含通用说明：\n${noteLines.join("\n")}`);
  assert.ok(/^\s{2}- \[ \] 后来加的子项/m.test(raw), `文件里应有新加的子项：…${raw.slice(-200)}`);
  // ④ 再改一次备注：不会写出重复的引用行
  await view.store.setTaskGeneralNote(t3, "通用说明：改过了");
  await view.store.load();
  const t4 = view.store.tasks.find((x) => x.title === "带备注的任务");
  const gcount = (t4.note || "").split("\n").filter((l) => l.includes("通用说明")).length;
  if (gcount !== 1) console.log("  调试·文件内容 >>>\n" + files["TLT/tasks/备注项目.md"].split("\n").map((l) => "  | " + l).join("\n") + "\n  <<<");
  assert.equal(gcount, 1, `通用说明只该有一条（实际 ${gcount}）`);
  assert.match(t4.note || "", new RegExp(`${d(0)}：带备用电源`), "改通用说明后备注条目还在");
  assert.equal(t4.steps.length, 1, "子项也还在");
});

await t("「这天要做的」口径设置：默认只看截止日，可切到跨天每天出现", async () => {
  document.body.empty();
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  files["TLT/tasks/跨天项目.md"] = `# 跨天项目

## 一期

- [ ] 跨三天的活 🛫 ${d(-1)} 📅 ${d(1)} [created:: ${d(-2)}]
`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = d(0);      // 今天（区间中间）
  await view.render();
  const listText = () => view.contentEl.querySelector(".tlt-dayside")?.textContent || "";
  assert.ok(!listText().includes("跨三天的活"), `默认只按截止日：今天不该出现它\n${listText().slice(0, 80)}`);
  view.store.settings.dayTaskScope = "span";
  await view.render();
  assert.ok(listText().includes("跨三天的活"), `切到跨天后今天要出现\n${listText().slice(0, 80)}`);
  view.store.settings.dayTaskScope = "due";
});

await t("日程块：有备注带 ✎ 标记、菜单有「写备注…」；悬浮预览把备注渲染出来", async () => {
  document.body.empty();
  const d0 = "2026-11-04";
  files["TLT/tasks/备注项目.md"] = `# 备注项目

## 一期

- [ ] 排进日历的活 📅 ${d0} [st:: 09:00] [en:: 10:00] [plan:: ${d0}] [created:: ${d0}]
  > 通用说明：记得带 [[老周]] 的进门条
  > ${d0}：今天先测 A2
`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  view.tab = "today"; view.calView = "d"; view.viewDate = d0;
  await view.render();
  const blk = [...view.contentEl.querySelectorAll(".tlt-blk")].find((b) => b.textContent.includes("排进日历的活"));
  assert.ok(blk, "日历里要有这个块");
  assert.ok(blk.querySelector(".tlt-blk-note"), "有备注的块要带 ✎ 标记");
  // 悬浮预览：备注渲染进 .tlt-peek-note
  const task = view.store.tasks.find((x) => x.title === "排进日历的活");
  const peek = new TaskPeekModal(view.app, view.store, task, () => {});
  peek.open();
  await new Promise((r) => setTimeout(r, 60));
  const noteBox = peek.contentEl.querySelector(".tlt-peek-note");
  assert.ok(noteBox, "预览里要有备注区");
  assert.match(noteBox.textContent || "", /老周/, `备注该被渲染出来：${noteBox?.textContent}`);
  assert.match(noteBox.textContent || "", /今天先测 A2/, `按天条目也要出现在预览里：${noteBox?.textContent}`);
  peek.close();
  // 菜单里应该有「写备注…」
  blk.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }));
  await new Promise((r) => setTimeout(r, 60));
  const menu = [...document.querySelectorAll(".tlt-menu-i")].map((b) => b.textContent);
  assert.ok(menu.some((x) => x.includes("写备注")), `块菜单要有写备注：${menu.join(" / ")}`);
});

await t("任务详情：备注排在子项下面", async () => {
  document.body.empty();
  files["TLT/tasks/顺序项目.md"] = `# 顺序项目

## 一期

- [ ] 带子项和备注的任务 📅 ${D} [created:: ${D}]
  - [ ] 第一步
  > 通用说明：写在下面就对
`;
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  const task = view.store.tasks.find((x) => x.title === "带子项和备注的任务");
  assert.ok(task, "夹具没读出来");
  const m = new TaskModal(view.app, view.store, task, () => {});
  m.open();
  const steps = m.contentEl.querySelector(".tlt-steps");
  const note = m.contentEl.querySelector(".tlt-mdf-ta");
  assert.ok(steps, "弹窗里要有子项区");
  assert.ok(note, "弹窗里要有备注框");
  // 用 DOM 位置判断先后：可见的「备注」在「子项」下面
  const after = !!(steps.compareDocumentPosition(note) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(after, "备注框应该排在子项区之后");
  assert.ok((m.draft.note || "").includes("通用说明：写在下面就对"), `备注要预填整条（含通用说明）：${m.draft.note}`);
  m.close();
});

await t("消息中心：订阅来的源右栏有「立即同步」，点了只拉这一个源", async () => {
  document.body.empty();
  files["TLT/feeds/远程-示例订阅.md"] = `---
title: 示例订阅
remote: http://127.0.0.1:8788/feed/demo
owner: 示例同事
own: false
---

# 示例订阅

- ${D} 订阅来的消息 [kind:: note]
`;
  const view = mount(MessagesView);
  await view.onOpen();
  await view.store.load();          // 夹具是刚写进去的：确保重读（store 可能已 loaded）
  await view.render();
  const feed = view.store.feeds.find((f) => f.remote);
  assert.ok(feed, `夹具里应有订阅来的源：${view.store.feeds.map((f) => f.name).join(",")}`);
  const row = [...view.contentEl.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("示例订阅"));
  assert.ok(row, `左栏应有这个源：${[...view.contentEl.querySelectorAll(".tlt-fr")].map((r) => r.textContent.trim().slice(0, 8)).join(" / ")}`);
  row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 80));
  const btn = view.contentEl.querySelector("[data-syncnow]");
  assert.ok(btn, "右栏要有「立即同步」");
  assert.match(btn.textContent, /立即同步/);
  // 点它：只拉这一个源（用桩替掉真实网络请求）
  const calls = [];
  const orig = view.store.syncSubscriptions.bind(view.store);
  view.store.syncSubscriptions = async (only) => { calls.push({ only }); return { added: 2, updated: 1, removed: 0, failed: [], at: D }; };
  globalThis.__notices.length = 0;
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 160));
  assert.equal(calls.length, 1, "点一次应只触发一次同步");
  assert.equal(calls[0].only, feed.remote, `应只同步这一个源：${JSON.stringify(calls[0])}`);
  assert.ok(globalThis.__notices.some((n) => /已同步/.test(n)), `应有已同步提示：${globalThis.__notices.slice(-3).join(" | ")}`);
  view.store.syncSubscriptions = orig;
});

await t("消息中心：时间排序（默认新→旧，可切旧→新）", async () => {
  document.body.empty();
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  files["TLT/feeds/个人.md"] = `---
title: 个人
personal: true
owner: me
---

- ${d(-5)} 五天前的一条
- ${d(-1)} 昨天的一条
- ${d(0)} 今天的一条
`;
  const view = mount(MessagesView);
  await view.onOpen();
  await view.store.load();      // 夹具刚写进去：确保重读
  view.range = "all";
  await view.render();
  const mine = ["今天的一条", "昨天的一条", "五天前的一条"];
  const order = () => [...view.contentEl.querySelectorAll(".tlt-nm")].map((e) => e.textContent.trim()).filter((x) => mine.includes(x));
  assert.deepEqual(order(), ["今天的一条", "昨天的一条", "五天前的一条"], `默认新→旧：${order().join(" / ")}`);
  // 切到旧→新
  const ascBtn = [...view.contentEl.querySelectorAll("[data-msgsort]")].find((b) => b.dataset.msgsort === "asc");
  ascBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(order(), ["五天前的一条", "昨天的一条", "今天的一条"], `切到旧→新：${order().join(" / ")}`);
  // 再切回来
  [...view.contentEl.querySelectorAll("[data-msgsort]")].find((b) => b.dataset.msgsort === "desc")
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(order(), ["今天的一条", "昨天的一条", "五天前的一条"], "切回新→旧");
});

await t("迁移：老的「发布服务地址」会被接过来，已发布源的订阅地址不再空白", async () => {
  document.body.empty();
  const inst = new TLTPlugin(app, { id: "tlt-timeline-things", dir: "tlt-timeline-things" });
  inst.settings = { ...plugin.settings };
  inst.store = new Store(app, inst.settings);
  inst.saveData = async () => {};
  // 模拟一个"老库"的 data.json：只有旧的 hubPublish
  inst.loadData = async () => ({ hubPublish: "http://192.168.1.10:8787/", root: "TLT", appliedRoot: "TLT" });
  await inst.loadSettings();
  assert.equal(inst.settings.lastHub, "http://192.168.1.10:8787", `旧地址应迁移到 lastHub：${inst.settings.lastHub}`);
});

await t("备注字段：打 [[ 弹文件补全、回车插入 [[文件名]]；![[ 优先图片；|别名 里不补全", async () => {
  document.body.empty();
  files["TLT/tasks/顺序项目.md"] = `# 顺序项目\n\n## 一期\n\n- [ ] 带备注的任务 📅 ${D} [created:: ${D}]\n`;
  files["TLT/素材/杆件编号.png"] = "x";
  files["TLT/素材/报告模板.md"] = "# 报告模板\n";
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.store.load();
  const task = view.store.tasks.find((x) => x.title === "带备注的任务");
  assert.ok(task, "夹具没读出来");
  const m = new TaskModal(view.app, view.store, task, () => {});
  m.open();
  const ta = m.contentEl.querySelector(".tlt-mdf-ta");
  assert.ok(ta, "备注字段要在");
  // 空的备注默认就在编辑态（不用点按钮）；确认一下再打字
  assert.ok(!ta.classList.contains("tlt-hidden"), "空备注应直接可编辑");

  const type = (text) => {
    ta.value = text;
    ta.setSelectionRange(text.length, text.length);
    ta.dispatchEvent(new MouseEvent("input", { bubbles: true }));
  };
  const popRows = () => [...document.querySelectorAll(".tlt-suggest .tlt-suggest-i")].map((r) => r.textContent);

  // ⓪ 方向键要能移动高亮（用户报的 bug：keyup 二次刷新把高亮打回第一条）
  ta.value = "[[";
  ta.setSelectionRange(2, 2);
  ta.dispatchEvent(new MouseEvent("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  const onIdx = () => [...document.querySelectorAll(".tlt-suggest .tlt-suggest-i")].findIndex((r) => r.classList.contains("on"));
  const rowsAll = document.querySelectorAll(".tlt-suggest .tlt-suggest-i").length;
  assert.ok(rowsAll >= 3, `[[ 应列出多个候选（含按钮事件触发的一次）：${rowsAll}`);
  const i0 = onIdx();
  assert.equal(i0, 0, `初始高亮在第一条：${i0}`);
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  ta.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true }));   // 关键：抬起键也会触发一次刷新
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(onIdx(), 1, `按下键后高亮应下移一格：${onIdx()}`);
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  ta.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(onIdx(), 2, `再按一次应再下移：${onIdx()}`);
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  ta.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowUp", bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(onIdx(), 1, `上键应回一格：${onIdx()}`);
  // 回到第一条再继续后面的用例
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await new Promise((r) => setTimeout(r, 30));

  // ① 打 [[报 → 应出现「报告模板」，且只列匹配的
  type("先看 [[报");
  await new Promise((r) => setTimeout(r, 40));
  const rows = popRows();
  assert.ok(rows.some((x) => x.includes("报告模板")), `应弹出候选：${rows.join(" / ")}`);
  assert.ok(!rows.some((x) => x.includes("顺序项目")), `不匹配的不该出现：${rows.join(" / ")}`);
  // 回车插入
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(ta.value, "先看 [[报告模板]]", `插入结果：${JSON.stringify(ta.value)}`);
  assert.equal(ta.selectionStart, ta.value.length, "光标应落在 ]] 之后");
  assert.ok(!document.querySelector(".tlt-suggest:not(.tlt-hidden)"), "插入后候选应收起");

  // ② ![[ → 图片优先
  type("看图 ![[");
  await new Promise((r) => setTimeout(r, 40));
  const imgRows = popRows();
  assert.ok(imgRows.length >= 2, `![[ 应弹候选：${imgRows.join(" / ")}`);
  assert.match(imgRows[0], /杆件编号/, `图片应排第一：${imgRows.join(" / ")}`);
  assert.equal(ta.value.trim().split("\\n").length, 1, "插入只改一行");
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(ta.value, "看图 ![[杆件编号.png]]", `附件应带后缀（和 Obsidian 一致）：${JSON.stringify(ta.value)}`);

  // ③ 写了别名就不弹
  type("看 [[报告模板|模板");
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(!document.querySelector(".tlt-suggest:not(.tlt-hidden)"), "别名里不该弹候选");

  // ④ 没有匹配：不插入、不报错
  const before = "乱打 [[zzzzzz";
  type(before);
  await new Promise((r) => setTimeout(r, 40));
  ta.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(ta.value, before, "没有候选时回车不应改动内容");
  m.close();
});

await t("日历默认定位：周视图居中 08:30；手机档日/周视图交给 CSS 可滚（不写死内联高）", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/data-tier="phone"\] \.tlt-daygrid \{[^}]*max-height: 58vh[^}]*overflow-y: auto/.test(css),
    "手机档日视图要有可滚上限");
  assert.ok(/data-tier="phone"\] \.tlt-wscroll \{[^}]*max-height: 58vh/.test(css), "手机档周视图也要有可滚上限");

  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today"; view.calView = "w"; view.viewDate = D;      // 就是今天
  view.focusPending = null; view.weekScroll = null; view.renderedWeek = "";
  await view.render();
  assert.equal(view.focusPending, 8 * 60 + 30, `周视图默认从 08:30 开始看（510 分钟），实际 ${view.focusPending}`);
  assert.equal(view.focusTop, true, "周视图应顶对齐（顶部就是 08:30，别从 5 点多露头）");
  // 今天：日视图以"现在"为准，且居中（42% 处）
  view.calView = "d"; view.focusPending = null; view.dayScroll = null; view.renderedDay = "";
  await view.render();
  const d = new Date();
  assert.equal(view.focusPending, d.getHours() * 60 + d.getMinutes(), "今天的日视图仍应定位到此刻");
  assert.equal(view.focusTop, false, "今天的日视图是居中偏上，不是顶对齐");
  // 非今天：顶部应为 08:00
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yiso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  view.viewDate = yiso; view.focusPending = null; view.dayScroll = null; view.renderedDay = "";
  await view.render();
  assert.equal(view.focusPending, 8 * 60, `非今天的日视图顶部应是 08:00（480 分钟），实际 ${view.focusPending}`);
  assert.equal(view.focusTop, true, "非今天的日视图应顶对齐");
});

await t("触摸适配：手机档没有 hover 也能看见按钮、命中区够大；块身要长按才拖", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/@media \(hover: none\)/.test(css), "要有 hover:none 分支");
  for (const sel of ["tlt-pmore", "tlt-pedit", "tlt-ms-act", "tlt-row-pen", "tlt-step-del", "tlt-rename"]) {
    assert.ok(new RegExp(`\\.${sel}[^{]*\\{[^}]*opacity: \\.85`).test(css) || new RegExp(`\\.${sel},`).test(css),
      `${sel} 在触摸屏要常显`);
  }
  assert.ok(/body\.is-mobile \.modal\.tlt-host \{ width: 96vw/.test(css), "手机弹窗要给满宽度");
  // 长按拖动：触摸 pointerdown 不能立刻进入拖动，200ms 后才算
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "day"; view.calAt = new Date(); await view.render();
  const blk = view.contentEl.querySelector(".tlt-blk");
  if (!blk) return;                        // 当天没块时这条只验 CSS 契约
  const fire = (type, pointerType) => blk.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerType, clientY: 100 }));
  fire("pointerdown", "touch");
  assert.ok(!blk.classList.contains("dragging"), "手指刚按下不该进入拖动（要能滚动页面）");
  await new Promise((r) => setTimeout(r, 260));
  assert.ok(blk.classList.contains("dragging"), "长按 200ms 后该进入拖动");
  blk.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerType: "touch", clientY: 100 }));
  // 鼠标：按下即拖
  const blk2 = view.contentEl.querySelector(".tlt-blk");
  blk2.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse", clientY: 100 }));
  assert.ok(blk2.classList.contains("dragging"), "鼠标按下就该进入拖动");
});

await t("断点档位：宽档三栏不变；中/窄/手机档按档收栏，抽屉与浮层可用", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  // CSS 契约：四档的收栏规则都在
  // 两侧收起后同宽（48px），宽度不再随档位变来变去
  assert.ok(/\.tlt-side\.off, \.tlt-msgs\.off \{[^}]*width: 48px/.test(css), "两侧收起后该同宽 48px");
  assert.ok(/\.tlt-msgs \{[\s\S]{0,120}width: 232px/.test(css), "消息栏要跟项目栏同宽 232px");
  assert.ok(/\[data-tier="phone"\] \.tlt-side\.off,[\s\S]{0,80}display: none/.test(css), "手机档两栏不占宽");
  assert.ok(/\.tlt-root\[data-tier="phone"\] \.tlt-task \{ flex-wrap: wrap/.test(css), "手机档任务行要两行式");
  assert.ok(/\.tlt-root\[data-tier="phone"\] \.tlt-list|\.tlt-root\[data-tier="phone"\] \.tlt-mlist \{ display: none/.test(css), "手机档月历格子简化");
  assert.ok(/\.tlt-phone-only \{ display: none \}|\.tlt-root \.tlt-phone-only \{ display: none/.test(css), "手机专属按钮默认隐藏");
  // 行为契约：渲染时把档位写到 dataset 上（jsdom 没有真实宽度 → 落到 wide）
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  assert.equal(view.contentEl.dataset.tier, "wide", `没有布局宽度时应落到 wide：${view.contentEl.dataset.tier}`);
  // 桌面档（宽/中/窄）默认**不收栏**：自动收栏只在手机档，
  // 否则开着两侧栏的桌面窗口会被收成图标条，看起来像手机端逻辑（用户报过）
  assert.ok(!view.cfg.sideCollapsed, "桌面档不该自动收起项目栏");
  assert.ok(!view.cfg.railCollapsed, "桌面档不该自动收起消息栏");
  // 抽屉：打开后有遮罩、有标题、点遮罩能关
  view.openDrawer("side");
  const drawer = view.contentEl.querySelector(".tlt-drawer");
  const shade = view.contentEl.querySelector(".tlt-shade");
  assert.ok(drawer && shade, "抽屉与遮罩都要在");
  assert.match(drawer.textContent, /项目与列表/, `抽屉标题：${drawer.textContent.slice(0, 20)}`);
  shade.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.ok(!view.contentEl.querySelector(".tlt-drawer"), "点遮罩该关掉抽屉");
  // 浮层：星图
  view.openSheet("星图", () => view.starMap());
  const sheet = view.contentEl.querySelector(".tlt-drawer.sheet");
  assert.ok(sheet && sheet.querySelector("svg"), "星图浮层里要有 svg");
});

await t("月视图：5 条时最后一行「+N 个」不会被裁掉", async () => {
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  // 现在的契约：列能缩（minmax(0,1fr)）、行跟内容长（auto），格子有 min-height 兜底
  assert.ok(/\.tlt-mgrid\s*{[^}]*grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/.test(css), "列必须能缩，否则窄窗口整张表横向溢出");
  assert.ok(/\.tlt-mgrid\s*{[^}]*grid-auto-rows:\s*auto/.test(css), "行高要跟内容长，不能钉死");
  // 密度契约：行更高、字更大，但格子更矮（留白少一点，行数够就行时格子自己会长）
  assert.ok(/\.tlt-mcell\s*{[^}]*min-height:\s*98px/.test(css), "格子的基础高度要收一点（留白别太多）");
  assert.ok(/\.tlt-mrow\s*{[^}]*min-height:\s*20px/.test(css), "行的行高再大一点");
  assert.ok(/\.tlt-mrow\s*{[^}]*font-size:\s*10\.5px/.test(css), "月视图日程字号 10.5px");
  assert.ok(/\.tlt-mcell\.out\s*{[^}]*opacity:\s*\.68/.test(css), "非本月的日期别淡到看不清");
  assert.ok(/\.tlt-mrow,\s*\.tlt-mmore\s*{\s*flex:\s*none/.test(css), "行不许被压扁");
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  const lines = [1, 2, 3, 4, 5].map((n) => `- [ ] 第${n}件事 📅 ${D} [st:: 0${n}:00] [en:: 0${n}:30] [created:: ${D}]`).join("\n");
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n${lines}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "today";
  view.calView = "m";
  view.viewDate = D;
  await view.render();
  const cell = [...document.querySelectorAll(".tlt-mcell")].find((c) => c.dataset.day === D);
  const list = cell.querySelector(".tlt-mlist");
  const more = cell.querySelector(".tlt-mmore");
  assert.ok(more, "该有 +N 行");
  // 内容没被裁：列表内容高 ≤ 列表可视高
  assert.ok(list.scrollHeight <= list.clientHeight + 1, `列表内容被裁了：${list.scrollHeight} > ${list.clientHeight}`);
  assert.equal([...list.children].length, 5, `4 条 + +N = 5 行：${list.children.length}`);
});
await t("里程碑视图：「＋ 新建里程碑」按钮在页头，点了能起名", async () => {
  document.body.empty();
  Object.keys(files).forEach((k) => { if (k.startsWith("TLT/tasks/")) delete files[k]; });
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 一条 📅 ${D}\n`;
  await store.load();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ms";
  view.proj = "示例项目";
  await view.render();
  const btn = view.contentEl.querySelector("[data-newms]");
  assert.ok(btn, "里程碑页头要有新建按钮");
  assert.match(btn.textContent, /新建里程碑/, `按钮文案：${btn.textContent}`);
  btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 150));
  const dlg = document.querySelector(".tlt-host, .modal");
  assert.ok(dlg, "点了该弹起名框");
  const input = dlg.querySelector("input");
  assert.ok(input, "要有名字输入框");
  input.value = "二期";
  const ok = [...dlg.querySelectorAll("button")].find((b) => /确定|保存|创建|OK/.test(b.textContent));
  assert.ok(ok, `起名框要有确认按钮：${[...dlg.querySelectorAll("button")].map((b) => b.textContent).join("|")}`);
  ok.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 250));
  assert.match(files["TLT/tasks/示例项目.md"], /## 二期/, `里程碑该写进项目文件：\n${files["TLT/tasks/示例项目.md"]}`);
  // 空小节也要立刻出现在视图里（以前只列"有任务的小节"，新建完看不见）
  assert.match(view.contentEl.textContent, /二期/, `新建完里程碑该马上出现在视图里`);
});

await t("概览面板：读数与 store 对得上，且跟着当前项目过滤", async () => {
  document.body.empty();
  plugin.activeProject = null;
  const v = new OverviewPanelView(leaf, plugin);
  v.containerEl = document.createElement("div");
  v.contentEl = document.createElement("div");
  v.containerEl.appendChild(v.contentEl);
  document.body.appendChild(v.containerEl);
  await v.onOpen();
  const num = (label) => {
    const card = [...v.contentEl.querySelectorAll(".tlt-pn-card")].find((c) => c.textContent.includes(label));
    return card ? Number(card.querySelector(".tlt-pn-val").textContent) : NaN;
  };
  // 用 store 自己算一遍期望值（同一套规则）
  const today = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  const iso = `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`;
  const all = store.tasks.filter((t) => t.kind === "task");
  const open = all.filter((t) => !t.done);
  assert.equal(num("逾期"), open.filter((t) => t.due && t.due < iso).length, "逾期数不对");
  assert.equal(num("未指派"), open.filter((t) => !t.owners.length).length, "未指派数不对");
  assert.equal(num("未排期"), open.filter((t) => !t.due).length, "未排期数不对");
  assert.ok(v.contentEl.querySelector(".tlt-pn-done"), "应有完成度一块");

  // 切到某个项目：数字跟着变小
  plugin.activeProject = "示例项目";
  await v.render();
  const scoped = num("未排期");
  const scopedOpen = store.tasks.filter((t) => t.kind === "task" && t.project === "示例项目" && !t.done);
  assert.equal(scoped, scopedOpen.filter((t) => !t.due).length, "按项目过滤后数字不对");
  assert.ok(v.contentEl.querySelector(".tlt-pn-scope").textContent.includes("示例项目"), "标题应显示当前项目");
  plugin.activeProject = null;
});

await t("换了名字的项目不会把视图卡成空的", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  view.proj = "早就改名了的项目";      // 模拟：筛选里留着一个已不存在的项目名
  await view.render();
  assert.equal(view.proj, null, "不存在的项目应被清掉，而不是让视图空着");
  assert.ok(document.querySelectorAll(".tlt-task").length > 0, `清掉之后应能看到任务，实际 ${document.querySelectorAll(".tlt-task").length}`);
});

await t("项目改名后：筛选要么跟着换名、要么干净地退回全部", async () => {
  document.body.empty();
  // ① 真的把项目改名（文件 + 标题都改）
  await store.setProjectInfo("示例工具", "示例工具改名了", "");
  await store.load();
  assert.ok(store.projects().includes("示例工具改名了"), "改名应生效");

  // ② 筛选里还留着旧名字：render 会把它清掉，视图不会卡成空的
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.proj = "示例工具";                 // 旧名（已经不存在的项目）
  await view.render();
  assert.equal(view.proj, null, "不存在的项目应被清掉");
  assert.ok(document.querySelectorAll(".tlt-task").length > 0, "退回全部后应能看到任务");

  // ③ 改名发生在"正筛着这个项目"的时候：onDone 里换成新名字，不会被清掉
  view.proj = "示例工具改名了";
  plugin.activeProject = "示例工具改名了";
  await view.render();
  assert.equal(view.proj, "示例工具改名了", "新名字应留得住");

  // 收尾：把项目名改回夹具的名字，别污染后面的用例
  await store.setProjectInfo("示例工具改名了", "示例工具", "");
  await store.load();
});

await t("消息中心：个人栏有「＋ 新建消息源」，建完能用", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  const add = document.querySelector("[data-newfeed]");
  assert.ok(add, "个人分组上应有新建消息源按钮");
  add.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  const input = document.querySelector(".modal input");
  assert.ok(input, "应弹出名称输入框");
  input.value = "第二本";
  const ok = [...document.querySelectorAll(".modal button")].find((b) => /确认|创建|确定/.test(b.textContent));
  ok.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 160));
  assert.ok(files["TLT/feeds/第二本.md"], `应建出 feeds/第二本.md，实际：${Object.keys(files).filter((k) => k.includes("feeds")).join(", ")}`);
  assert.ok(/personal: true/.test(files["TLT/feeds/第二本.md"]), "应是个人源");
  await store.load();
  assert.ok(store.feeds.some((f) => f.name === "第二本" && f.personal), "读回来应是个个人源");
});

await t("新建任务：负责人面板里能直接新建人员", async () => {
  document.body.empty();
  const before = store.staff.length;
  const modal = new QuickTaskModal(leaf.app ?? plugin.app, store, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  modal.contentEl.querySelector("[data-ownerpick]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  const search = modal.contentEl.querySelector("[data-ownersearch]");
  assert.ok(search, "候选面板里应有搜索框");
  assert.ok(modal.contentEl.querySelector("[data-owneradd]"), "候选面板里应有「＋ 新建人员」");
  // 回车对着一个不存在的人：不该直接建号，只提示
  search.value = "查无此人";
  search.dispatchEvent(new search.ownerDocument.defaultView.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 160));
  assert.ok(!files["TLT/crew/查无此人.md"], "回车不该直接建出人员档案");
  // 走「＋ 新建人员」弹窗
  modal.contentEl.querySelector("[data-owneradd]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 100));
  const staffModal = [...document.querySelectorAll(".tlt-host")].find((m) => m.querySelector("[data-staffname]"));
  assert.ok(staffModal, "应弹出新建人员面板");
  staffModal.querySelector("[data-staffname]").value = "新来的同事";
  staffModal.querySelector("[data-staffrole]").value = "算法工程师";
  staffModal.querySelector("[data-staffok]").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 240));
  assert.ok(files["TLT/crew/新来的同事.md"], `应建出人员档案，实际：${Object.keys(files).filter((k) => k.includes("crew")).join(", ")}`);
  await store.load();
  assert.equal(store.staff.length, before + 1, "人员数应 +1");
  assert.ok(store.staff.some((x) => x.name === "新来的同事"), "应读得到新人员");
});

await t("输入法合成中的回车不提交（改源名不会被打断）", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  // 选中一个自己的源（个人源），右栏才会出现改名入口
  const personal = store.feeds.find((f) => f.personal);
  assert.ok(personal, "夹具里应有个人源");
  const row = [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes(personal.name));
  assert.ok(row, `应有「${personal.name}」这一行，实际：${[...document.querySelectorAll(".tlt-fr")].map((r) => r.textContent).join(" | ")}`);
  row.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const pen = document.querySelector(".tlt-rename");
  assert.ok(pen, "右栏应有改名按钮");
  pen.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 80));
  const inp = document.querySelector(".tlt-d-titlewrap input");
  assert.ok(inp, "应进入就地编辑");
  inp.value = "abc";
  const win = inp.ownerDocument.defaultView;
  inp.dispatchEvent(new win.CompositionEvent("compositionstart", { bubbles: true }));
  inp.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.ok(document.querySelector(".tlt-d-titlewrap input"), "合成期间的回车不该提交（输入框应还在）");
  inp.dispatchEvent(new win.CompositionEvent("compositionend", { bubbles: true }));
  inp.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 200));
  assert.ok(!document.querySelector(".tlt-d-titlewrap input"), "合成结束后的回车才提交");
});

await t("概览面板：完成度以下是 紧急 / 饱和人员 / 空闲人员，不再列明细", async () => {
  document.body.empty();
  plugin.activeProject = null;
  const v = new OverviewPanelView(leaf, plugin);
  v.containerEl = document.createElement("div");
  v.contentEl = document.createElement("div");
  v.containerEl.appendChild(v.contentEl);
  document.body.appendChild(v.containerEl);
  await v.onOpen();
  const txt = v.contentEl.textContent;
  // 完成度以下换成三张卡：紧急 / 饱和人员 / 空闲人员
  const card = (label) => [...v.contentEl.querySelectorAll(".tlt-pn-card")].find((c) => c.textContent.includes(label));
  assert.ok(card("紧急"), "应有「紧急」卡");
  assert.ok(card("饱和人员"), "应有「饱和人员」卡");
  assert.ok(card("空闲人员"), "应有「空闲人员」卡");
  assert.ok(!/里程碑/.test(txt) && !/近期完成/.test(txt), `里程碑/近期完成 应已移除：${txt.slice(0, 160)}`);
  assert.ok(!v.contentEl.querySelector(".tlt-pn-item"), "不该再列明细");
  // 数字对得上
  const urgent = store.tasks.filter((t) => t.kind === "task" && !t.done && t.pri >= 3).length;
  assert.equal(Number(card("紧急").querySelector(".tlt-pn-val").textContent), urgent, "紧急数应等于未完成且优先级=紧急的条数");
});

await t("个人消息源能删；发布过的/订阅来的不给删", async () => {
  document.body.empty();
  const { Store: StoreCls } = { Store };
  const personal = store.feeds.find((f) => f.personal);
  assert.ok(personal, "夹具应有个人源");
  const r1 = await store.removeFeed(personal);
  assert.ok(r1.ok, "个人源应能删");
  await store.load();
  assert.ok(!store.feeds.some((f) => f.personal), "删完列表里不该还有它");

  // 发布过的：拒绝，并给出原因
  fpsLike: {
    const p = store.feeds[0];
    if (p) {
      const fake = { ...p, personal: false, mine: true, remote: undefined };
      const r2 = await store.removeFeed(fake);
      assert.equal(r2.ok, false, "发布过的源不该被直接删");
      assert.equal(r2.reason, "mine", "应说明是「我发布的」");
    }
  }
  void StoreCls;
});

await t("随手记标签：不写 type 就不该冒出一个「想法」标签", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 没有类型的一条 [at:: ${D}] [tags:: sparkle]\n`;
  await store.load();
  const it = store.ideas.find((x) => x.title.includes("没有类型的一条"));
  assert.ok(it, "夹具没读出来");
  assert.equal(it.type, "", "没有 [type::] 时 type 应为空，而不是默认「想法」");
  assert.deepEqual(ideaTagsOf(it), ["sparkle"], `标签只该有 sparkle：${ideaTagsOf(it).join(",")}`);

  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "ideas";
  await view.render();
  const chips = [...document.querySelectorAll("[data-itag]")].map((b) => b.textContent.trim());
  assert.ok(!chips.includes("想法"), `筛选条里不该有「想法」：${chips.join(" / ")}`);
});

await t("随手记标签：标签库改名能改到 [type::] 上的标签", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 专利点一 [type:: patent] [at:: ${D}]\n- 专利点二 [type:: patent] [at:: ${D}]\n- 另类 [tags:: patent] [at:: ${D}]\n`;
  await store.load();
  const ok = await store.renameTag("patent", "专利");
  assert.ok(ok, "改名应成功");
  const text = files["TLT/ideas.md"];
  assert.ok(!/\[type:: patent\]/.test(text), `type 里的旧名应改掉：\n${text}`);
  assert.ok(!/\[tags:: patent\]/.test(text), `tags 里的旧名也应改掉：\n${text}`);
  await store.load();
  const names = store.ideas.map((i) => ideaTagsOf(i).join(","));
  assert.ok(names.every((n) => !n.includes("patent")), `重新读盘后不该再有 patent：${names.join(" | ")}`);
  assert.ok(names.some((n) => n.includes("专利")), `应出现新名字：${names.join(" | ")}`);
});

await t("随手记标签：删掉基于 [type::] 的标签，保存后不再回来", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 带类型的 [type:: paper] [at:: ${D}]\n`;
  await store.load();
  const it = store.ideas.find((x) => x.title === "带类型的");
  assert.deepEqual(ideaTagsOf(it), ["paper"], "先确认显示为 paper");
  it.tags = ideaTagsOf(it).filter((t) => t !== "paper");   // 弹窗里把它删掉
  await store.updateIdea(it);
  await store.load();
  const after = store.ideas.find((x) => x.title === "带类型的");
  assert.deepEqual(ideaTagsOf(after), [], `保存后不该再有 paper：${ideaTagsOf(after).join(",")}`);
  assert.ok(!/\[type:: paper\]/.test(files["TLT/ideas.md"]), `文件里也不该留着 type：\n${files["TLT/ideas.md"]}`);
});

await t("优先级：只保留 普通/高/紧急，历史值 0 归到普通", async () => {
  document.body.empty();
  files["TLT/tasks/示例项目.md"] = `# 示例项目\n\n## 一期\n\n- [ ] 低优先级的旧任务 📅 ${D} [pri:: 0]\n- [ ] 普通任务 📅 ${D} [pri:: 1]\n- [ ] 高任务 📅 ${D} [pri:: 2]\n- [ ] 紧急任务 📅 ${D} [pri:: 3]\n`;
  await store.load();
  const pri = (title) => store.tasks.find((t) => t.title.includes(title))?.pri;
  assert.equal(pri("低优先级"), 1, "pri 0 应归到 1（普通）");
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  await view.render();
  assert.equal(document.querySelectorAll(".tlt-priflag").length, 0, "行上不该再有「高/紧急」文字标签");
  const dots = [...document.querySelectorAll(".tlt-pd")];
  assert.equal(dots.length, 2, `只有 高/紧急 两条该有点：${dots.length}`);
});

await t("截止日期：选开始日就跟着填截止日（日历才会开在同一个月份）", async () => {
  document.body.empty();
  const modal = new QuickTaskModal(leaf.app ?? plugin.app, store, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const [startEl, dueEl] = [...modal.contentEl.querySelectorAll(".tlt-dline input[type=date]")];
  // 选开始日：挑一个和"默认截止日（今天/明天）"不相干的远期日期，否则 follow() 会提前 return
  startEl.value = "2027-12-20";
  startEl.dispatchEvent(new startEl.ownerDocument.defaultView.Event("change", { bubbles: true }));
  assert.equal(dueEl.value, "2027-12-20", `选开始日后截止框应跟着填，实际 ${dueEl.value}`);
  assert.ok(dueEl.classList.contains("is-auto"), "自动跟随的值要有淡显标记");
  assert.equal(modal.draft.due, "2027-12-20", "跟着填的值也要进任务（所见即所得）");
  // 用户自己改截止日 → 之后不再跟
  dueEl.value = "2027-12-25";
  dueEl.dispatchEvent(new dueEl.ownerDocument.defaultView.Event("change", { bubbles: true }));
  assert.equal(modal.draft.due, "2027-12-25");
  startEl.value = "2026-12-01";
  startEl.dispatchEvent(new startEl.ownerDocument.defaultView.Event("change", { bubbles: true }));
  assert.equal(dueEl.value, "2027-12-25", "用户自己定过截止日后，不该被开始日再改");
});

await t("截止日期：开始日变了，截止日跟着换（用户还没自己定过）", async () => {
  document.body.empty();
  const modal = new QuickTaskModal(leaf.app ?? plugin.app, store, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const [startEl, dueEl] = [...modal.contentEl.querySelectorAll(".tlt-dline input[type=date]")];
  const set = (v) => {
    startEl.value = v;
    startEl.dispatchEvent(new startEl.ownerDocument.defaultView.Event("change", { bubbles: true }));
  };
  set("2026-11-12");
  assert.equal(dueEl.value, "2026-11-12");
  set("2026-12-03");
  assert.equal(dueEl.value, "2026-12-03", "换开始日，截止日要跟着换");
  assert.equal(modal.draft.due, "2026-12-03");
});

await t("截止日期：改已有任务时，开始日不许顶掉已填好的截止日", async () => {
  document.body.empty();
  const task = store.tasks.find((x) => x.title.includes("示例任务")) || store.tasks[0];
  task.start = "2026-11-01"; task.due = "2026-11-30";
  const modal = new TaskModal(leaf.app ?? plugin.app, store, task, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const [startEl, dueEl] = [...modal.contentEl.querySelectorAll(".tlt-dline input[type=date]")];
  assert.equal(dueEl.value, "2026-11-30", "先确认原来的截止日在");
  startEl.value = "2026-11-05";
  startEl.dispatchEvent(new startEl.ownerDocument.defaultView.Event("change", { bubbles: true }));
  assert.equal(dueEl.value, "2026-11-30", `开始日改了也不该动截止日，实际 ${dueEl.value}`);
  assert.equal(modal.draft.due, "2026-11-30");
});

await t("概览面板：点「全部工作」能把工作台的筛选一起清掉", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  view.tab = "month";
  view.proj = "示例项目";
  plugin.setActiveProject("示例项目");
  await view.render();
  assert.equal(view.proj, "示例项目", "先确认筛选生效");

  // 面板上的芯片点击 → 插件的 clearActiveProject → 工作台叶子（真点击，用的是真实插件类）
  const realPlugin = makePlugin();
  realPlugin.store = store;                  // 用加载好的那份数据
  realPlugin.app = app;
  realPlugin.activeProject = "示例项目";
  const realLeaves = () => [{ view }];
  app.workspace.getLeavesOfType = (t) => (t === "tlt-workbench" || t === "tlt-overview" ? realLeaves() : []);
  view.plugin = realPlugin;                  // 工作台视图认这个插件实例（focusOn 里要回写 activeProject）
  const pv = new OverviewPanelView(leaf, realPlugin);
  pv.containerEl = document.createElement("div");
  pv.contentEl = document.createElement("div");
  pv.containerEl.appendChild(pv.contentEl);
  document.body.appendChild(pv.containerEl);
  await pv.onOpen();
  const chip = pv.contentEl.querySelector("[data-pnclear]");
  assert.ok(chip, "有筛选时范围芯片应可点");
  chip.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 120));
  assert.equal(view.proj, null, "点芯片后工作台的筛选应被清掉");
  assert.equal(realPlugin.activeProject, null, "插件里的 activeProject 也应清掉");
  app.workspace.getLeavesOfType = () => [];
});

await t("随手记：去掉一个已选标签后，标签库立刻出现它（可以接着编辑）", async () => {
  document.body.empty();
  files["TLT/ideas.md"] = `# 想法池\n\n- 带两个标签的一条 [at:: ${D}] [tags:: patent, paper]\n`;
  files["TLT/tags.md"] = `# 标签\n\n- patent\n- paper\n`;
  await store.load();
  const it = store.ideas.find((x) => x.title.includes("带两个标签"));
  const modal = new IdeaModal(leaf.app ?? plugin.app, store, it, () => {});
  modal.open();
  await new Promise((r) => window.setTimeout(r, 60));
  const libNames = () => [...modal.contentEl.querySelectorAll(".tlt-taglib-n")].map((e) => e.textContent.trim());
  assert.ok(!libNames().includes("patent"), `已选的标签不该出现在库里：${libNames().join(",")}`);
  // 去掉已选的 patent（点它 chip 上的 ×）
  const chip = [...modal.contentEl.querySelectorAll(".tlt-tagchip")].find((c) => c.textContent.includes("patent"));
  assert.ok(chip, "应有 patent 这个已选 chip");
  chip.querySelector("i").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => window.setTimeout(r, 60));
  assert.ok(libNames().includes("patent"), `去掉之后它该立刻回到标签库里：${libNames().join(",")}`);
  assert.ok(modal.contentEl.querySelector(".tlt-taglib-i [data-x]") || modal.contentEl.querySelectorAll(".tlt-taglib-i i").length > 0,
    "库里的标签应有 ✎ 可以编辑");
});

await t("工作台头部：概览面板入口是 SVG 图标，且挨着明暗切换", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  await view.render();
  const btn = view.contentEl.querySelector("[data-panelopen]");
  assert.ok(btn, "头部应有概览面板入口");
  assert.equal((btn.textContent || "").trim(), "", "不该再用文字方块 ▤ 当图标");
  assert.ok(btn.querySelector("svg"), "应该是 SVG 图标");
  const theme = view.contentEl.querySelector("[data-tlt-theme]");
  assert.ok(theme, "应有明暗切换");
  // 位置：面板按钮紧挨在明暗切换前面（同一组按钮里相邻）
  assert.equal(btn.nextElementSibling, theme, `面板入口应该紧挨着明暗切换，实际后面是 ${btn.nextElementSibling?.className}`);
});

await t("概览面板：读数排布更紧凑（项目并进完成度行、三个数字排一行）", async () => {
  document.body.empty();
  const pv = new OverviewPanelView(leaf, plugin);
  pv.containerEl = document.createElement("div");
  pv.contentEl = document.createElement("div");
  pv.containerEl.appendChild(pv.contentEl);
  document.body.appendChild(pv.containerEl);
  await pv.onOpen();
  const rows = [...pv.contentEl.querySelectorAll(".tlt-pn-blockrow")].map((e) => e.textContent.trim());
  assert.ok(rows.some((t) => t.includes("项目") && t.includes("完成")), `项目与完成应在同一行：${rows.join(" | ")}`);
  const three = pv.contentEl.querySelectorAll(".tlt-pn-grid.three .tlt-pn-card");
  assert.equal(three.length, 3, "紧急 / 饱和人员 / 空闲人员 三张卡应排成一行");
  // jsdom 不吃外部样式表，直接读 styles.css 里的规则（和 .tlt-scb 圆点那条一个套路）
  const css = (await import("node:fs")).readFileSync("styles.css", "utf8");
  assert.ok(/\.tlt-pn-grid\.three\s*{[^}]*1fr 1fr 1fr/.test(css), "styles.css 里三列布局的规则要在");
});

await t("独立消息中心渲染", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  assert.ok(document.querySelectorAll(".tlt-fr").length >= 2);
  assert.ok(document.querySelectorAll(".tlt-card").length >= 2);
});

await t("点页签一次只切一次（监听不重复）", async () => {
  document.body.empty();
  const view = mount(WorkbenchView);
  await view.onOpen();
  const btn = document.querySelector('[data-tab="month"]');
  btn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(document.querySelectorAll(".tlt-tab.on").length, 1);
  assert.equal(document.querySelectorAll(".tlt-mgrp").length, 6);   // 逾期 / 要做 / 已完成 / 未分配里程碑 / 待排期 / 更远   // 逾期 / 要做 / 已完成 / 未分配里程碑 / 待排期
});

/* ---------- 6) 消息中心：聚焦 / 取消 / 右侧面板 ---------- */
await t("消息中心：搜索 / 日期工具 / 六种形态", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  const all = document.querySelectorAll(".tlt-card").length;
  const si = document.querySelector('[data-focuskey="msgsearch"]');
  assert.ok(si, "没有搜索框");
  si.focus();
  si.value = "宣贯";
  si.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  const hit = document.querySelectorAll(".tlt-card").length;
  assert.ok(hit > 0 && hit < all, `搜索 ${hit}/${all}`);
  assert.equal(document.activeElement, document.querySelector('[data-focuskey="msgsearch"]'), "焦点丢了");

  // 输入法合成期间不该筛
  const inp = document.querySelector('[data-focuskey="msgsearch"]');
  inp.value = "宣贯团";
  inp.dispatchEvent(new dom.window.Event("compositionstart", { bubbles: true }));
  inp.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(document.querySelectorAll(".tlt-card").length, hit, "合成期间被筛掉了");

  inp.value = ""; inp.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));

  const segs = [...document.querySelectorAll(".tlt-fm-tools .tlt-seg-b")].map((b) => b.textContent);
  assert.equal(segs.join("/"), "全部/今天/近 7 天/近 30 天/时间 ↓/时间 ↑", `工具条：${segs}`);
  assert.equal(document.querySelectorAll(".tlt-st").length, 0, "状态筛选应已移除");
  assert.ok([...document.querySelectorAll(".tlt-tlink")].some((b) => b.textContent === "回到今天"), "没有回到今天");
  const MODE_LABELS = ["卡片", "河流", "紧凑", "按源分带", "可缩放时间轴", "月度热力", "人物脉络"];
  const vbtn = document.querySelector(".tlt-viewbtn");
  assert.ok(vbtn, "没有形态切换按钮");
  assert.ok(vbtn.textContent.includes("卡片"), `按钮文案：${vbtn.textContent}`);

  const pick = async (label) => {
    document.querySelector(".tlt-viewbtn").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
    const it = [...document.querySelectorAll(".tlt-menu-i")].find((b) => b.textContent.includes(label));
    assert.ok(it, `菜单里没有 ${label}`);
    it.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 30));
  };
  await pick("河流");
  assert.ok(document.querySelectorAll(".tlt-srow").length > 0, "河流没渲染");
  await pick("紧凑");
  assert.ok(document.querySelectorAll(".tlt-crow").length > 0, "紧凑没渲染");
  await pick("按源分带");
  assert.ok(document.querySelectorAll(".tlt-band").length > 0, "分带没渲染");
  await pick("可缩放时间轴");
  assert.ok(document.querySelectorAll(".tlt-axis-g").length > 0, "时间轴没画出来");
  const beforeSpan = document.querySelector(".tlt-axis-hint").textContent;
  const svg = document.querySelector(".tlt-axis-svg");
  const ev2 = new dom.window.Event("wheel", { bubbles: true, cancelable: true });
  Object.defineProperty(ev2, "deltaY", { value: -120 });
  svg.dispatchEvent(ev2);
  await new Promise((r) => setTimeout(r, 30));
  assert.notEqual(document.querySelector(".tlt-axis-hint").textContent, beforeSpan, "滚轮没缩放");
  await pick("月度热力");
  assert.ok(document.querySelectorAll(".tlt-heat-c").length > 20, "热力没渲染");
  await pick("人物脉络");
  assert.ok(document.querySelectorAll(".tlt-net-o").length > 0, "人物脉络没渲染");
  await pick("卡片");
  const dayHead = document.querySelector(".tlt-mday-n");
  assert.ok(dayHead && /^\d+$/.test(dayHead.textContent.trim()), "日期头不对");
});

await t("工作台搜索不影响右栏消息", async () => {
  document.body.empty();
  const v = mount(WorkbenchView);
  v.tab = "month";
  await v.onOpen();
  await v.render();
  const before = document.querySelectorAll(".tlt-msgs .tlt-mnode").length;
  const i = document.querySelector("[data-search]");
  i.focus();
  i.value = "周报";
  i.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await v.render();
  const after = document.querySelectorAll(".tlt-msgs .tlt-mnode").length;
  assert.equal(after, before, "右栏被搜索过滤了");
});

await t("消息弹框：先标题后内容，来源是左下角徽章", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("个人"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  document.querySelector(".tlt-card").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  const m = [...document.querySelectorAll(".tlt-modal")].pop();
  const order = [...m.children].map((e) => e.className.split(" ")[0]);
  assert.equal(order[0], "tlt-m-title");
  assert.ok(["tlt-m-body", "tlt-5w", "tlt-m-foot"].includes(order[1]), `顺序：${order}`);
  const badge = m.querySelector(".tlt-srcbadge");
  assert.ok(badge && badge.textContent.includes("个人"), "没有来源徽章");
  assert.ok(m.querySelector(".tlt-foot-left"), "徽章不在底栏左侧");
  assert.ok(!m.textContent.includes("这是个人草稿"), "旧提示还在");
});

await t("消息中心：点源 → 右栏换面板；再点 → 回概览", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  const mineRow = [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("我的动态"));
  mineRow.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  let title = document.querySelector(".tlt-fm-side .tlt-d-title").textContent;
  assert.ok(title.includes("我的动态"), `右栏还是 ${title}`);
  assert.ok([...document.querySelectorAll(".tlt-d-act button")].some((b) => b.textContent.includes("取消发布")), "没有取消发布");
  const again = [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("我的动态"));
  again.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  title = document.querySelector(".tlt-fm-side .tlt-d-title").textContent;
  assert.equal(title, "消息源管理");
});

await t("消息中心：单击只选一个，⌘ 点才多选", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  const rows = [...document.querySelectorAll(".tlt-fr")].filter((r) => r.textContent.trim());
  rows.find((r) => r.textContent.includes("部门通知")).dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const n1 = document.querySelectorAll(".tlt-card").length;
  [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("我的动态"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true, metaKey: true }));
  const n2 = document.querySelectorAll(".tlt-card").length;
  assert.equal(document.querySelectorAll(".tlt-fr.on").length, 2, "没有多选");
  assert.ok(n2 >= n1, "多选后消息数没变多");
  assert.equal(document.querySelector(".tlt-fm-side .tlt-d-title").textContent, "已选 2 个源");
  // 单击换成单个，右栏应该回到"某个源"的管理面板
  [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("部门通知"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(document.querySelectorAll(".tlt-fr.on").length, 1, "单击没有收敛成单选");
});

await t("消息中心：点消息开弹框（不改筛选）", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("部门通知"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const before = document.querySelectorAll(".tlt-card").length;
  document.querySelector(".tlt-card").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.ok(document.querySelector(".tlt-modal .tlt-m-title"), "没弹出消息弹框");
  assert.equal(document.querySelectorAll(".tlt-fr.on").length, 1, "筛选被清掉了");
  assert.equal(document.querySelectorAll(".tlt-card").length, before, "时间线被重置");
});

await t("个人消息：弹框里不再有「发布为消息源」（单条消息不发布成源了）", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  [...document.querySelectorAll(".tlt-fr")].find((r) => r.textContent.includes("个人"))
    .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const title = document.querySelector(".tlt-fm-side .tlt-d-title").textContent;
  assert.equal(title, "个人");
  const card = document.querySelector(".tlt-card");
  card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const btns = [...document.querySelectorAll(".tlt-modal button")].map((b) => b.textContent);
  assert.ok(btns.some((t) => t.includes("转为任务")), "没有转为任务");
  // 动作已展平：不再有「⋯」菜单，发布入口就在按钮行里
  assert.ok(!document.querySelector(".tlt-modal .tlt-more"), "不该再有多菜单");
  assert.ok(!btns.some((x) => x.includes("发布为消息源")), `单条消息不再能发布成源：${btns.join(" / ")}`);
  assert.ok(btns.some((x) => x.includes("结束这条")), "按钮行里应有结束这条");
  assert.ok(btns.some((x) => x.includes("编辑")), "按钮行里应有编辑");
});

await t("消息弹框：转为任务打开新建表单并预填", async () => {
  document.body.empty();
  const mv = mount(MessagesView);
  await mv.onOpen();
  const card = document.querySelector(".tlt-card");
  const title = card.querySelector(".tlt-nm").textContent;
  card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  [...document.querySelectorAll(".tlt-modal button")].find((b) => b.textContent.includes("转为任务")).click();
  const input = document.querySelector(".tlt-modal .tlt-input.wide");
  assert.ok(input, "没有打开新建任务表单");
  assert.equal(input.value, title, "标题没预填");
});

console.log(`\n${pass} 项通过${process.exitCode ? "，有失败" : "，全部通过"}`);

/* 测试跑完就退出：onload 里注册的定时器会把事件循环挂住 */
process.exit(process.exitCode ?? 0);
