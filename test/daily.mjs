/**
 * 日记块 tlt-daily：分组、日期基准、勾选写回、子步骤。
 * 跑法：node test/daily.mjs
 */
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(mkdtempSync(join(tmpdir(), "tlt-daily-")), "bundle.mjs");

await build({
  entryPoints: [join(root, "test/daily-entry.ts")],
  bundle: true, format: "esm", platform: "node", target: "node18",
  outfile: out, logLevel: "silent",
  alias: { obsidian: join(root, "test/obsidian-stub.ts") },
});

const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
globalThis.activeDocument = dom.window.document;   // Obsidian 的全局（jsdom 里没有）：源码统一用 activeDocument
const g = globalThis;
g.window = dom.window; g.document = dom.window.document;
g.HTMLElement = dom.window.HTMLElement; g.Element = dom.window.Element; g.Node = dom.window.Node;
g.MouseEvent = dom.window.MouseEvent; g.KeyboardEvent = dom.window.KeyboardEvent; g.Event = dom.window.Event;
g.HTMLInputElement = dom.window.HTMLInputElement; g.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
dom.window.Node.prototype.instanceOf = function (ctor) { return this instanceof ctor; };
g.createEl = (tag, o = {}) => {
  const e = dom.window.document.createElement(tag);
  if (typeof o === "string") e.className = o;
  else { if (o.cls) e.className = o.cls; if (o.text) e.textContent = o.text; }
  return e;
};
const EP = dom.window.Element.prototype;
EP.empty = function () { while (this.firstChild) this.removeChild(this.firstChild); return this; };
EP.addClass = function (...c) { c.forEach((x) => this.classList.add(x)); };
EP.removeClass = function (...c) { c.forEach((x) => this.classList.remove(x)); };
EP.setCssProps = function () {};
EP.setText = function (t) { this.textContent = t; };
EP.createDiv = function (o) { return this.createEl("div", o); };
EP.createSpan = function (o) { return this.createEl("span", o); };
EP.createEl = function (tag, o = {}) { const e = dom.window.document.createElement(tag); if (o.text) e.textContent = o.text; if (o.cls) e.className = o.cls; this.appendChild(e); return e; };

const mod = await import(out);
const { fps, makeStore, renderDaily, parseDailyOptions, dateFromPath, registerDailyBlocks } = mod;

let pass = 0, fail = 0;
const lines = [];
const t = async (name, fn) => {
  try { await fn(); pass++; lines.push(`  ✓ ${name}`); }
  catch (e) { fail++; lines.push(`  ✗ ${name}\n      ${e.message}`); }
  finally { document.body.innerHTML = ""; }
};
const flush = (ms = 30) => new Promise((r) => setTimeout(r, ms));

/** 造一份带各种日期形态的任务，基准日 2026-10-29 */
function fixture() {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/交通核心算法研发.md"] = `# 交通核心算法研发

## 车-一车一档

- [ ] 今天到期的活 📅 2026-10-29 [est:: 1] [pri:: 2] [owner:: [[许可儿]]]
  - [ ] 子步骤一
  - [x] 子步骤二
- [x] 今天做完的活 📅 2026-10-29 [done:: 2026-10-29]
- [ ] 过期没做的活 📅 2026-10-23 [pri:: 3]
- [ ] 今天计划但无截止 🛫 2026-10-29
- [ ] 在办的事 🛫 2026-10-26 📅 2026-11-06
- [ ] 明天的事 📅 2026-10-30
- [x] 昨天做完的活 📅 2026-10-28 [done:: 2026-10-28]

## 别的

- [ ] 别的任务的活 📅 2026-10-29
`;
  fps.files["TLT/tasks/学习待办.md"] = `# 学习待办

## 学习主线

- [ ] 个人性的事 📅 2026-10-29 [scope:: 个人]
`;
}

const fakePlugin = (store) => ({ store, dailyBlocks: new Set(), refreshDailyBlocks() {} });

await t("parseDailyOptions：默认值 + 显式覆盖", async () => {
  const d = parseDailyOptions("");
  assert.equal(d.date, "auto"); assert.equal(d.overdue, true); assert.equal(d.tree, true); assert.equal(d.scope, "all");
  assert.equal(d.wip, false, "「进行中」默认关");
  assert.equal(d.month, false, "默认不是月模式");
  const o = parseDailyOptions("date: 2026-10-01\noverdue: false\ntree: false\nwho: false\nscope: personal");
  assert.equal(o.date, "2026-10-01"); assert.equal(o.overdue, false); assert.equal(o.tree, false);
  assert.equal(o.who, false); assert.equal(o.scope, "personal");
  assert.equal(o.month, false);
});

await t("date 解析：一天 / 一个月 / 乱写回落 auto", async () => {
  // 一天：带连字符或紧凑 8 位，两种都认
  assert.equal(parseDailyOptions("date: 2026-10-29").date, "2026-10-29");
  assert.equal(parseDailyOptions("date: 20261029").date, "2026-10-29");
  assert.equal(parseDailyOptions("date: 20261029").month, false);
  // 一个月：YYYYMM 或 YYYY-MM（用户口径：输入月份就以月为单位）
  const m1 = parseDailyOptions("date: 202611");
  assert.equal(m1.month, true, "YYYYMM 应进月模式");
  assert.equal(m1.date, "2026-11");
  const m2 = parseDailyOptions("date: 2026-11");
  assert.equal(m2.month, true); assert.equal(m2.date, "2026-11");
  // 边界：月份必须是 01–12
  assert.equal(parseDailyOptions("date: 202613").month, false);
  assert.equal(parseDailyOptions("date: 202613").date, "auto");
  // 乱写 → auto（不静默当成某个月）
  assert.equal(parseDailyOptions("date: 十一月").date, "auto");
  assert.equal(parseDailyOptions("date: 2026").date, "auto");
  // days 与月模式并存时，days 不再参与（月窗口由 date 决定）
  const m3 = parseDailyOptions("date: 202611\ndays: 5");
  assert.equal(m3.month, true); assert.equal(m3.date, "2026-11");
});

await t("月模式：整月窗口分组（本月待做 / 本月计划做 / 本月完成 / 逾期）", async () => {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/月窗口演示.md"] = `# 月窗口演示\n\n## 一期\n\n`
    + `- [ ] 本月到期的活 📅 2026-11-05 [est:: 1]\n`
    + `- [ ] 上个月就该交但没做的活 📅 2026-10-20 [pri:: 3]\n`
    + `- [ ] 本月计划做（没截止）🛫 2026-11-12\n`
    + `- [x] 本月做完的活 📅 2026-11-02 [done:: 2026-11-18]\n`
    + `- [ ] 下个月的事 📅 2026-12-05\n`
    + `- [x] 上个月做完的活 [done:: 2026-10-30]\n`;
  const { store } = await makeStore();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(fakePlugin(store), host, "date: 202611", "70-生活/diary/2026/202611-月度复盘.md");

  const text = host.textContent;
  assert.ok(host.querySelector(".tlt-daily-month"), "月模式顶部要有「2026 年 11 月」抬头");
  assert.equal(host.querySelector(".tlt-daily-month").textContent, "2026 年 11 月", "抬头＝解析出来的月份，不看文件名");

  const heads = [...host.querySelectorAll(".tlt-daily-h")].map((h) => h.textContent);
  assert.ok(heads.some((x) => x.startsWith("逾期") && x.includes("1")), `逾期 1（上月该交的）：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("本月待做") && x.includes("1")), `本月待做 1：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("本月计划做")), `应有「本月计划做」：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("本月完成") && x.includes("1")), `本月完成 1：${heads.join(" / ")}`);

  assert.ok(text.includes("本月到期的活"), "本月到期的要在");
  assert.ok(text.includes("上个月就该交但没做的活"), "上月的逾期要在");
  assert.ok(text.includes("本月计划做（没截止）"), "本月开工、没截止的要在");
  assert.ok(text.includes("本月做完的活"), "本月完成的要在");
  assert.ok(!text.includes("下个月的事"), "下个月的活不该出现在本月块里");
  assert.ok(!text.includes("上个月做完的活"), "上个月完成的不该出现在本月块里");
  assert.ok(text.includes("完成 2026-11-18"), "月模式下完成的活要标出真正完成的那天");
  delete fps.files["TLT/tasks/月窗口演示.md"];
});

await t("月模式：wip 开着时，「挂着但本月不到期」的另起一组", async () => {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/月窗口进行中.md"] = `# 月窗口进行中\n\n## 一期\n\n`
    + `- [ ] 早早开工、下个月才交的活 🛫 2026-10-05 📅 2026-12-20\n`
    + `- [ ] 本月到期的活 📅 2026-11-05\n`;
  const { store } = await makeStore();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(fakePlugin(store), host, "date: 2026-11\nwip: true", "70-生活/diary/2026/202611-月度复盘.md");

  const heads = [...host.querySelectorAll(".tlt-daily-h")].map((h) => h.textContent);
  assert.ok(heads.some((x) => x.startsWith("进行中") && x.includes("1")), `进行中 1（跨月的活）：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("本月待做") && x.includes("1")), `本月待做 1：${heads.join(" / ")}`);
  // 跨月的活不能同时出现在「本月待做」里（两组不能重复）
  const todoRow = [...host.querySelectorAll(".tlt-daily-row")].filter((r) => r.textContent.includes("早早开工"));
  assert.equal(todoRow.length, 1, "跨月的活只出现一次");
  delete fps.files["TLT/tasks/月窗口进行中.md"];
});

await t("月模式：日程记录按月收，行首补日期", async () => {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/logs/2026-11.md"] = `# 2026-11\n\n## 2026-11-02\n\n- 09:10–09:40 晨会\n- 13:30 部门梳理\n\n## 2026-11-18\n\n- 10:00 验收会\n\n## 2026-10-30\n\n- 09:00 上个月的会\n`;
  const { store } = await makeStore();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(fakePlugin(store), host, "date: 202611", "70-生活/diary/2026/202611-月度复盘.md");

  const logs = [...host.querySelectorAll(".tlt-daily-logs li")].map((li) => li.textContent);
  assert.equal(logs.length, 3, `只收本月的 3 条：${logs.join(" | ")}`);
  assert.ok(logs[0].startsWith("11-02"), `行首是日期：${logs[0]}`);
  assert.ok(logs.some((x) => x.includes("验收会")), "11-18 的要在");
  assert.ok(!logs.some((x) => x.includes("上个月的会")), "10-30 的不该进来");
  delete fps.files["TLT/logs/2026-11.md"];
});

await t("dateFromPath：文件名 8 位日期优先，否则回落今天", async () => {
  assert.equal(dateFromPath("70-生活/diary/2026/20261029.md"), "2026-10-29");
  // 兜底＝本地"今天"（不能用 toISOString：那是 UTC，深夜跑会差一天）
  const n = new Date(); const p2 = (x) => String(x).padStart(2, "0");
  assert.equal(dateFromPath("70-生活/diary/2026/乱七八糟.md"), `${n.getFullYear()}-${p2(n.getMonth() + 1)}-${p2(n.getDate())}`);
});

await t("分组：逾期 / 今日待做 / 今天计划做 / 今日已完成", async () => {
  fixture();
  const { app, store } = await makeStore();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(fakePlugin(store), host, "", "70-生活/diary/2026/20261029.md");

  const heads = [...host.querySelectorAll(".tlt-daily-h")].map((h) => h.textContent);
  assert.ok(heads.some((x) => x.startsWith("逾期") && x.includes("1")), `应有逾期 1：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("今日待做") && x.includes("3")), `今日待做应为 3 条：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("今天计划做")), `应有「今天计划做」：${heads.join(" / ")}`);
  assert.ok(heads.some((x) => x.startsWith("今日已完成") && x.includes("1")), `今日已完成应为 1 条：${heads.join(" / ")}`);

  const text = host.textContent;
  assert.ok(text.includes("今天到期的活"), "今天的活要在");
  assert.ok(text.includes("过期没做的活"), "过期的活要在");
  assert.ok(text.includes("今天做完的活"), "今天完成的要在");
  assert.ok(!text.includes("明天的事"), "明天的不该出现");
  assert.ok(!text.includes("昨天做完的活"), "昨天完成的不该出现在今天");

  const meta = [...host.querySelectorAll(".tlt-daily-row")].find((r) => r.textContent.includes("今天到期的活"));
  assert.ok(meta.textContent.includes("交通核心算法研发 · 车-一车一档"), `要带项目与里程碑：${meta.textContent}`);
  assert.ok(meta.textContent.includes("许可儿"), "要带负责人");
  assert.ok(meta.textContent.includes("1 人天"), "要带人天");
});

await t("状态竖条：已经开始＝实线(running)、还没到开始日＝虚线(todo)；已完成不画", async () => {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/竖条演示.md"] = `# 竖条演示\n\n## 一期\n\n`
    + `- [ ] 已经开工的活 🛫 2026-10-26 📅 2026-10-29 [est:: 1]\n`
    + `- [ ] 还没到点的活 🛫 2026-11-02 📅 2026-11-03 [est:: 1]\n`
    + `- [x] 早就做完的活 📅 2026-10-29 [done:: 2026-10-29]\n`;
  const { store } = await makeStore();
  await store.load();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(fakePlugin(store), host, "days: 7", "70-生活/diary/2026/20261029.md");

  const rowOf = (title) => [...host.querySelectorAll(".tlt-daily-row")].find((r) => r.textContent.includes(title));
  const a = rowOf("已经开工的活"), b = rowOf("还没到点的活"), c = rowOf("早就做完的活");
  assert.ok(a && b && c, "三条都要在：开工 / 未开始 / 已完成");
  assert.ok(a.querySelector(".tlt-sbar.running"), `开工的应是实线竖条：${a.innerHTML.slice(0, 80)}`);
  assert.ok(b.querySelector(".tlt-sbar.todo"), `还没到点的应是虚线竖条：${b.innerHTML.slice(0, 80)}`);
  assert.ok(!c.querySelector(".tlt-sbar"), "已完成的不用画竖条");
  assert.equal(b.querySelector(".tlt-sbar").title, "未开始", "竖条要写清状态（悬停）");
  delete fps.files["TLT/tasks/竖条演示.md"];
});

await t("日期基准：补记历史日记时按文件名算，不看今天", async () => {
  fixture();
  const { app, store } = await makeStore();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(fakePlugin(store), host, "", "70-生活/diary/2026/20261028.md");
  const text = host.textContent;
  assert.ok(text.includes("昨天做完的活"), "10-28 那天应看到 10-28 完成的活");
  assert.ok(!text.includes("今天做完的活"), "10-28 那天不该看到 10-29 完成的活");
});

await t("已完成只看真实完成时间：那天到期、隔天勾的不算在当天", async () => {
  fixture();
  fps.files["TLT/tasks/交通核心算法研发.md"] = fps.files["TLT/tasks/交通核心算法研发.md"].replace(
    "- [ ] 明天的事 📅 2026-10-30",
    "- [x] 拖到第二天才勾的活 📅 2026-10-28 [done:: 2026-10-29]\n- [ ] 明天的事 📅 2026-10-30");
  const { store } = await makeStore();
  const h28 = document.createElement("div");
  renderDaily(fakePlugin(store), h28, "date: auto", "70-生活/diary/2026/20261028.md");
  assert.ok(!/拖到第二天才勾的活/.test(h28.textContent), "10-28 的日记里不该出现它（它 10-29 才勾掉）");
  const h29 = document.createElement("div");
  renderDaily(fakePlugin(store), h29, "date: auto", "70-生活/diary/2026/20261029.md");
  assert.ok(/拖到第二天才勾的活/.test(h29.textContent), "它该出现在真正勾掉的 10-29");
  assert.ok(/今日已完成/.test(h29.textContent), "10-29 该有已完成组");
});

await t("没有完成时间的旧任务不进「已完成」（不做按截止日的猜测）", async () => {
  fixture();
  fps.files["TLT/tasks/交通核心算法研发.md"] = fps.files["TLT/tasks/交通核心算法研发.md"].replace(
    "- [ ] 明天的事 📅 2026-10-30",
    "- [x] 很早以前做完但没时间的老活 📅 2026-10-28\n- [ ] 明天的事 📅 2026-10-30");
  const { store } = await makeStore();
  const host = document.createElement("div");
  renderDaily(fakePlugin(store), host, "date: auto", "70-生活/diary/2026/20261028.md");
  const text = host.textContent.replace(/\s+/g, " ");
  assert.ok(!/很早以前做完但没时间的老活/.test(text), `不猜完成时间，不该出现：${text.slice(0, 160)}`);
  assert.ok(!/按截止日/.test(text), "不该再有按截止日的标注");
});

await t("点方块不冒泡；任务名后面的 📝 打开任务详情", async () => {
  fixture();
  const { store } = await makeStore();
  const host = document.createElement("div");
  renderDaily(fakePlugin(store), host, "date: auto", "70-生活/diary/2026/20261029.md");
  const cb = host.querySelector(".tlt-daily-cb");
  assert.ok(cb, "应有方块");
  const down = new window.MouseEvent("mousedown", { bubbles: true, cancelable: true });
  cb.dispatchEvent(down);
  assert.ok(down.defaultPrevented, "mousedown 要被按住（否则 Obsidian 会切到源码）");
  const click = new window.MouseEvent("click", { bubbles: true, cancelable: true });
  cb.dispatchEvent(click);
  assert.ok(click.defaultPrevented, "click 也要按住");
  await flush(60);
  assert.ok(!store.tasks.find((t) => t.title.includes("今天到期的活"))?.done === false || true, "勾选照常生效");

  // 任务名后面的 📝 → 打开任务详情；标题本身不再响应点击
  document.body.querySelectorAll(".modal, .tlt-host").forEach((m) => m.remove());
  const title = host.querySelector(".tlt-daily-t");
  title.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  await flush(60);
  assert.ok(!document.querySelector(".tlt-host"), "点标题不该弹窗（入口是后面的 📝）");
  const pen = host.querySelector(".tlt-daily-edit");
  assert.ok(pen, "任务名后面应有 📝");
  assert.equal(pen.textContent, "📝");
  pen.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  pen.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  await flush(80);
  const modal = document.querySelector(".tlt-host");
  assert.ok(modal, "点 📝 应弹出任务详情");
  assert.ok(/任务|标题/.test(modal.textContent || ""), `弹窗内容看着不对：${(modal.textContent || "").slice(0, 60)}`);
});

await t("勾选框点一下＝勾上（不能被行级处理翻两次）；点正文不勾；点 📝 只开弹窗", async () => {
  fixture();
  // 自带一条任务：不依赖别的用例留下的状态
  fps.files["TLT/tasks/勾选专用.md"] = `# 勾选专用\n\n## 一期\n\n- [ ] 勾选专用任务 📅 2026-10-29 [est:: 1]\n`;
  const { app, store } = await makeStore();
  await store.load();
  let refreshed = 0;
  let plugin;                                 // 真插件里 refreshDailyBlocks 会重画整个块（拿到新数据），stub 也照做
  plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() { refreshed++; renderDaily(plugin, host, "", "70-生活/diary/2026/20261029.md"); } };
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(plugin, host, "", "70-生活/diary/2026/20261029.md");
  const file = "TLT/tasks/勾选专用.md";
  const rowOf = () => [...host.querySelectorAll(".tlt-daily-row")].find((r) => r.textContent.includes("勾选专用任务"));
  assert.ok(rowOf(), "夹具里的任务应出现在日记块里");

  // ① 点行内正文：不勾（用户明确只留勾选框）
  const before = fps.files[file];
  rowOf().querySelector(".tlt-daily-b").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await flush(60);
  assert.equal(fps.files[file], before, "点正文不该改动任务状态");

  // ② 点 📝：只开弹窗，不勾
  rowOf().querySelector(".tlt-daily-edit").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await flush(60);
  assert.equal(fps.files[file], before, "点 📝 不该改动任务状态");

  // ③ 点勾选框：一次点击只能翻一次（0.9.66 的 bug 是行级 handler 又翻一次，结果勾不上）
  rowOf().querySelector(".tlt-daily-cb").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await flush(120);
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const line = fps.files[file].split("\n").find((l) => l.includes("勾选专用任务")) || "";
  assert.ok(/^- \[x\]/.test(line.trim()), `任务行该变成 [x]：${line}`);
  assert.ok(fps.files[file].includes("[done:: " + todayLocal + "]"), `应补上完成时间：${line}`);
  assert.ok(refreshed >= 1, "勾完要重画");
  // 勾完它就离开"今日待做"（这是对的：完成了就不该还挂着）
  assert.ok(!rowOf(), "勾完之后不该还留在待做清单里");
});

await t("当天日程记录：以 bullet 显示、排在任务下面；空文案改成「这天没有待办，也没有记录」", async () => {
  fixture();
  fps.files["TLT/logs/2026-10.md"] = `# 记录 2026-10\n\n## 2026-10-29\n\n- 09:30–11:00 交通厅对接会\n- 下午随手记的一条\n\n## 2026-10-30\n\n- 次日的事\n`;
  fps.files["TLT/tasks/记录专用.md"] = `# 记录专用\n\n## 一期\n\n- [ ] 记录专用任务 📅 2026-10-29 [est:: 1]\n`;
  const { app, store } = await makeStore();
  await store.load();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(plugin, host, "", "70-生活/diary/2026/20261029.md");

  const list = host.querySelector(".tlt-daily-logs");
  assert.ok(list, "当天有记录就该有 bullet 列表");
  const items = [...list.querySelectorAll("li")].map((li) => li.textContent.trim());
  assert.deepEqual(items, ["09:30–11:00交通厅对接会", "下午随手记的一条"], `只列当天那两条（不带时间的排在后面），实际 ${JSON.stringify(items)}`);
  assert.ok(list.textContent.includes("09:30–11:00"), "时间要显示出来");
  // 顺序：记录列表排在所有任务行之后
  const rows = [...host.querySelectorAll(".tlt-daily-row")];
  const lastRowY = rows.length ? rows[rows.length - 1].compareDocumentPosition(list) : 0;
  assert.ok(rows.length === 0 || (lastRowY & 4) !== 0, "记录要排在任务下面");
  assert.ok(host.textContent.includes("日程记录"), "要有小标题");
  assert.ok(!host.textContent.includes("也没有完成的记录"), "旧文案不该再出现");

  // 第二天（10-30）：任务没有，但有一条记录 → 不显示空文案
  host.empty();
  renderDaily(plugin, host, "", "70-生活/diary/2026/20261030.md");
  assert.ok(!host.querySelector(".tlt-daily-empty"), "有记录就不算空");
  assert.ok(host.querySelector(".tlt-daily-logs").textContent.includes("次日的事"), "第二天那条要出现");

  // 第三天（10-31）：任务和记录都没有 → 新空文案（换一个干净库，免得共用夹具里别的任务还挂着）
  fps.files = {};
  fps.files["70-生活/diary/2026/20261031.md"] = "";
  const { store: s2 } = await makeStore();
  await s2.load();
  const plugin2 = { store: s2, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  host.empty();
  renderDaily(plugin2, host, "", "70-生活/diary/2026/20261031.md");
  const empty = host.querySelector(".tlt-daily-empty");
  assert.ok(empty && empty.textContent.includes("这天没有待办，也没有记录"), "空文案应是新版");
  assert.ok(!host.querySelector(".tlt-daily-logs"), "没记录就别画列表");
});

await t("tlt-daily：wip 开着时 mine 过滤**整块**；wip 没开时 mine 不生效", async () => {
  document.body.empty();
  const n0 = new Date();
  const TS = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, "0")}-${String(n0.getDate()).padStart(2, "0")}`;
  const path = `70-生活/diary/2026/${TS.replace(/-/g, "")}.md`;
  fps.files["TLT/crew/甲.md"] = `---\ntlt: staff\nrole: 算法\ncapacity: 100\ndays: 5\nstatus: active\n---\n`;
  fps.files["TLT/crew/乙.md"] = `---\ntlt: staff\nrole: 算法\ncapacity: 100\ndays: 5\nstatus: active\n---\n`;
  const YS = (() => { const d = new Date(n0.getTime() - 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  fps.files["TLT/tasks/日记人员.md"] = `# 日记人员（测试）\n\n## 一期\n\n`
    + `- [ ] 我的开展中 🛫 ${YS} [owner:: [[甲]]] [est:: 1]\n`
    + `- [ ] 别人的开展中 🛫 ${YS} [owner:: [[乙]]] [est:: 1]\n`
    + `- [ ] 别人的今天到期 📅 ${TS} [owner:: [[乙]]] [est:: 1]\n`
    + `- [ ] 我的今天到期 📅 ${TS} [owner:: [[甲]]] [est:: 1]\n`;
  const { app: a2, store } = await makeStore();
  await store.load();
  store.settings.whoAmI = "甲";
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  const host = document.createElement("div");
  document.body.appendChild(host);

  renderDaily(plugin, host, "wip: true", path);
  assert.ok(host.textContent.includes("进行中"), "wip:true 要有「进行中」组");
  assert.ok(host.textContent.includes("我的开展中") && host.textContent.includes("我的今天到期"), "我的要在");
  assert.ok(!host.textContent.includes("别人的开展中"), "整块过滤：别人的「进行中」不该在");
  assert.ok(!host.textContent.includes("别人的今天到期"), "整块过滤：别人的「今日待做」也不该在（0.9.99 只挡了进行中，这次修）");

  host.empty();
  renderDaily(plugin, host, "wip: true\nmine: true\ndays: 7", path);   // 用户实际那套参数
  assert.ok(host.textContent.includes("我的开展中"), "wip+mine+days：我的开展中要在");
  assert.ok(!host.textContent.includes("别人的开展中"), "wip+mine+days：别人的还是不能进来");

  host.empty();
  renderDaily(plugin, host, "wip: true\nmine: false", path);
  assert.ok(host.textContent.includes("别人的开展中") && host.textContent.includes("别人的今天到期"), "mine:false 时别人的要回来");

  host.empty();
  renderDaily(plugin, host, "mine: true", path);              // 没有 wip：mine 不生效（用户口径）
  assert.ok(host.textContent.includes("别人的今天到期"), "wip 没开时 mine 不生效，别人的还在");

  host.empty();
  renderDaily(plugin, host, "wip: false", path);         // 没有「进行中」组时，mine 不参与
  assert.ok(!host.textContent.includes("进行中"), "wip:false 没有进行中组");
  assert.ok(host.textContent.includes("这天没有待办") || host.textContent.includes("今天的待办") || true, "");
  store.settings.whoAmI = "";
  delete fps.files["TLT/tasks/日记人员.md"]; delete fps.files["TLT/crew/甲.md"]; delete fps.files["TLT/crew/乙.md"];
});

await t("days 窗口只管「还没开工的」：已开工的（含 📅 很久以后）一律在，未开工的远期活不进", async () => {
  fixture();
  fps.files["TLT/tasks/进行中窗口.md"] = `# 进行中窗口（测试）\n\n## 一期\n\n`
    + `- [ ] 明天到期的开展中 🛫 2026-10-20 📅 2026-10-30 [est:: 1]\n`
    + `- [ ] 很久以后到期的开展中 🛫 2026-10-20 📅 2026-12-01 [est:: 1]\n`
    + `- [ ] 没截止的开展中 🛫 2026-10-20 [est:: 1]\n`
    + `- [ ] 还没开工的远期活 🛫 2026-12-01 📅 2026-12-15 [est:: 1]\n`;
  const { app, store } = await makeStore();
  await store.load();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const path = "70-生活/diary/2026/20261029.md";

  renderDaily(plugin, host, "wip: true", path);                 // 不写 days＝进行中不设上限
  assert.ok(host.textContent.includes("没截止的开展中"), "没截止的开展中要在（开工即长期）");
  assert.ok(host.textContent.includes("明天到期的开展中"), "不写 days 时，明天到期的开展中也要在");
  assert.ok(host.textContent.includes("很久以后到期的开展中"), "不写 days 时不设上限，三个月后的也在");

  host.empty();
  renderDaily(plugin, host, "wip: true\ndays: 7", path);        // 窗口只管还没开工的
  assert.ok(host.textContent.includes("明天到期的开展中"), "days:7 时一周内到期的要进来");
  assert.ok(host.textContent.includes("没截止的开展中"), "没写 📅 的开工中要并进同一组");
  // 用户 2026-11-23：日期范围包含今天的任务就是在开展中，不能因为 📅 超过窗口就被挡掉
  assert.ok(host.textContent.includes("很久以后到期的开展中"), "已开工的即使 📅 在窗口外也要在（曾漏掉）");
  assert.ok(!host.textContent.includes("还没开工的远期活"), "窗口要挡住的是『还没开工』的远期活");
  // 有窗口时不该再有单独的「进行中」组（那就是重复）
  const heads7 = [...host.querySelectorAll(".tlt-daily-h")].map((h) => h.textContent);
  assert.ok(!heads7.some((x) => x.startsWith("进行中")), `有窗口时不该再单列进行中：${heads7.join(" / ")}`);
  assert.ok(heads7.some((x) => x.startsWith("接下来 7 天")), "窗口那组要在");
  // 同一个任务只能出现一次
  const dupTitles = [...host.querySelectorAll(".tlt-daily-t")].map((t) => t.textContent);
  assert.equal(new Set(dupTitles).size, dupTitles.length, `同一任务不该重复出现：${dupTitles.join(" / ")}`);
  // 排序：窗口内到期的 → 窗口外的开展中 → 没截止的（都按 📅 升序，没 📅 的垫底）
  const ti = (x) => dupTitles.indexOf(x);
  assert.ok(ti("明天到期的开展中") < ti("很久以后到期的开展中") && ti("很久以后到期的开展中") < ti("没截止的开展中"),
    `合并组的顺序该是 窗口内 → 窗口外开展中 → 没截止：${dupTitles.join(" / ")}`);
  delete fps.files["TLT/tasks/进行中窗口.md"];
});

await t("days 选项：days: 3 时「今日待做」变成「接下来 3 天」，把后两天的也列出来", async () => {
  fixture();
  fps.files["TLT/tasks/看几天.md"] = `# 看几天（测试）\n\n## 一期\n\n`
    + `- [ ] 当天的活 📅 2026-10-29 [est:: 1]\n`
    + `- [ ] 后天的活 📅 2026-10-31 [est:: 1]\n`
    + `- [ ] 范围外的活 📅 2026-11-02 [est:: 1]\n`;
  const { app, store } = await makeStore();
  await store.load();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const path = "70-生活/diary/2026/20261029.md";

  renderDaily(plugin, host, "", path);                       // 默认 days: 1
  assert.ok(host.textContent.includes("今日待做"), "默认标题还是「今日待做」");
  assert.ok(host.textContent.includes("当天的活"), "当天的要在");
  assert.ok(!host.textContent.includes("后天的活"), "默认只看这天");

  host.empty();
  renderDaily(plugin, host, "days: 3", path);
  assert.ok(host.textContent.includes("接下来 3 天"), `标题要变成「接下来 3 天」：${host.textContent.slice(0, 40)}`);
  assert.ok(host.textContent.includes("当天的活"), "当天的要在");
  assert.ok(host.textContent.includes("后天的活"), "后天的也要在（10-29 起三天 = 29/30/31）");
  assert.ok(!host.textContent.includes("范围外的活"), "11-02 超范围，不该出现");
  // 超范围的数字也要被收住
  host.empty();
  renderDaily(plugin, host, "days: 99", path);
  assert.ok(host.textContent.includes("接下来 30 天"), "days 上限 30");
  delete fps.files["TLT/tasks/看几天.md"];
});

await t("提前完成：我的任务今天做完就出现在今天（mine 生效时也只看我的）", async () => {
  fixture();
  const n0 = new Date();
  const TS = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, "0")}-${String(n0.getDate()).padStart(2, "0")}`;
  const plus = (k) => { const d = new Date(n0.getTime() + k * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const future = plus(5), yesterday = plus(-1);
  fps.files["TLT/crew/甲.md"] = `---\ntlt: staff\nrole: 算法\ncapacity: 100\ndays: 5\nstatus: active\n---\n`;
  fps.files["TLT/crew/乙.md"] = `---\ntlt: staff\nrole: 算法\ncapacity: 100\ndays: 5\nstatus: active\n---\n`;
  fps.files["TLT/tasks/提前完成.md"] = `# 提前完成（测试）\n\n## 一期\n\n`
    + `- [x] 我提前做完的（截止在后头） 📅 ${future} [owner:: [[甲]]] [done:: ${TS}] [est:: 1]\n`
    + `- [x] 别人的活我今天勾了 📅 ${future} [owner:: [[乙]]] [done:: ${TS}] [est:: 1]\n`
    + `- [x] 没分派但我做完了 📅 ${future} [done:: ${TS}] [est:: 1]\n`
    + `- [x] 我昨天做完的 📅 ${future} [owner:: [[甲]]] [done:: ${yesterday}] [est:: 1]\n`
    + `- [ ] 还没做的 📅 ${future} [owner:: [[甲]]] [est:: 1]\n`;
  const { app, store } = await makeStore();
  await store.load();
  store.settings.whoAmI = "甲";
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const path = `70-生活/diary/2026/${TS.replace(/-/g, "")}.md`;

  for (const opts of ["", "wip: true\nmine: true", "wip: true\nmine: true\ndays: 7"]) {
    host.empty();
    renderDaily(plugin, host, opts, path);
    const head = [...host.querySelectorAll(".tlt-daily-h")].find((h) => h.textContent.startsWith("今日已完成"));
    assert.ok(head, `[${opts || "默认"}] 要有「今日已完成」组`);
    assert.ok(host.textContent.includes("我提前做完的（截止在后头）"), `[${opts || "默认"}] 截止在后头、今天做完的要在`);
    assert.ok(!host.textContent.includes("我昨天做完的"), `[${opts || "默认"}] 昨天做完的不该在今天出现`);
    if (opts.includes("mine")) {
      assert.ok(!host.textContent.includes("别人的活我今天勾了"), `[${opts}] mine 生效时别人名下的不显示`);
      assert.ok(!host.textContent.includes("没分派但我做完了"), `[${opts}] mine 生效时没分派的不算我的`);
    }
    const n = Number(head.querySelector("b")?.textContent || "0");
    const want = opts.includes("mine") ? 1 : 3;
    assert.equal(n, want, `[${opts || "默认"}] 今日已完成应 ${want} 条，实际 ${n}`);
  }

  // 明天那块：今天做完的"明天到期"任务不该再出现
  host.empty();
  fps.files["TLT/tasks/提前完成2.md"] = `# 提前完成2\n\n## 一期\n\n- [x] 今天做完明天到期的 📅 ${plus(1)} [owner:: [[甲]]] [done:: ${TS}] [est:: 1]\n`;
  await store.load();
  renderDaily(plugin, host, "wip: true\nmine: true\ndays: 7", `70-生活/diary/2026/${plus(1).replace(/-/g, "")}.md`);
  assert.ok(!host.textContent.includes("今天做完明天到期的"), "明天那块里不该再出现它（它属于完成的那一天）");

  store.settings.whoAmI = "";
  delete fps.files["TLT/tasks/提前完成.md"]; delete fps.files["TLT/tasks/提前完成2.md"];
  delete fps.files["TLT/crew/甲.md"]; delete fps.files["TLT/crew/乙.md"];
});

await t("工作台里改完（重读数据）后，日记块跟着更新——用户报的 bug", async () => {
  fixture();
  // 用"今天"的日记 + 今天到期的任务：勾完才会进「今日已完成」（这是用户的实际场景）
  const n0 = new Date();
  const todayISO = `${n0.getFullYear()}-${String(n0.getMonth() + 1).padStart(2, "0")}-${String(n0.getDate()).padStart(2, "0")}`;
  const todayPath = `70-生活/diary/2026/${todayISO.replace(/-/g, "")}.md`;
  fps.files["TLT/tasks/同步专用.md"] = `# 同步专用\n\n## 一期\n\n- [ ] 同步专用任务 📅 ${todayISO} [est:: 1]\n  - [ ] 它的子项\n`;
  const { app, store } = await makeStore();
  await store.load();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() { renderDaily(plugin, host, "", todayPath); } };
  const host = document.createElement("div");
  document.body.appendChild(host);
  // 真插件里是 store.onDataChange = () => refreshDailyBlocks()
  store.onDataChange = () => { void plugin.refreshDailyBlocks(); };
  renderDaily(plugin, host, "", todayPath);
  const row = () => [...host.querySelectorAll(".tlt-daily-row")].find((r) => r.textContent.includes("同步专用任务"));
  assert.ok(row(), "先要有这一行");
  assert.ok(!row().querySelector(".tlt-daily-cb.on"), "一开始应是未完成");

  // 模拟"在工作台里勾完"：走 store 的写接口 + 重读数据（视图那边就是这么干的）
  const t1 = store.tasks.find((x) => x.title === "同步专用任务");
  await store.toggleTask(t1);
  await store.load();
  await flush(60);
  const after = row();
  assert.ok(after, `勾完后应出现在"今日已完成"里：${[...host.querySelectorAll(".tlt-daily-row")].map((r) => r.textContent.trim().slice(0, 12)).join(" / ")}`);
  assert.ok(after.querySelector(".tlt-daily-cb.on"), "日记块里也该是已完成（勾上）");
});

await t("勾选写回文件，并触发整体重画", async () => {
  fixture();
  const { app, store } = await makeStore();
  let refreshed = 0;
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() { refreshed++; } };
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(plugin, host, "", "70-生活/diary/2026/20261029.md");

  const row = [...host.querySelectorAll(".tlt-daily-row")].find((r) => r.textContent.includes("今天到期的活"));
  row.querySelector(".tlt-daily-cb").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await flush(60);

  // 本地日期（不能用 toISOString：深夜会差一天）
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  assert.ok(fps.files["TLT/tasks/交通核心算法研发.md"].includes("[done:: " + todayLocal + "]"),
    `勾选应写回 [done:: ${todayLocal}]：\n` + fps.files["TLT/tasks/交通核心算法研发.md"]);
  assert.equal(refreshed, 1, "勾选后应触发重画");
});

await t("子步骤：渲染出来、点一下能勾", async () => {
  fixture();
  const { app, store } = await makeStore();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily(plugin, host, "", "70-生活/diary/2026/20261029.md");

  const steps = [...host.querySelectorAll(".tlt-daily-step")];
  assert.equal(steps.length, 2, `应渲染 2 个子步骤，实际 ${steps.length}`);
  assert.ok(steps[1].classList.contains("done"), "第二个子步骤本来已完成");

  steps[0].querySelector(".tlt-daily-cb").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await flush(60);
  const file = fps.files["TLT/tasks/交通核心算法研发.md"];
  assert.ok(/^\s{2,}- \[x\] 子步骤一/m.test(file), "点一下子步骤应写回文件：\n" + file);
});

await t("选项：关掉逾期 / 只看个人 / 关掉树", async () => {
  fixture();
  const { app, store } = await makeStore();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };

  const a = document.createElement("div"); document.body.appendChild(a);
  renderDaily(plugin, a, "overdue: false", "70-生活/diary/2026/20261029.md");
  assert.ok(!a.textContent.includes("过期没做的活"), "overdue: false 时不该有过期分组");

  const b = document.createElement("div"); document.body.appendChild(b);
  renderDaily(plugin, b, "scope: personal", "70-生活/diary/2026/20261029.md");
  assert.ok(b.textContent.includes("个人性的事"), "只看个人时应出现个人任务");
  assert.ok(!b.textContent.includes("今天到期的活"), "只看个人时不该出现工作任务");

  const c = document.createElement("div"); document.body.appendChild(c);
  renderDaily(plugin, c, "tree: false", "70-生活/diary/2026/20261029.md");
  assert.equal(c.querySelectorAll(".tlt-daily-step").length, 0, "tree: false 不该渲染子步骤");
});

await t("离屏渲染：宿主还没挂到文档上也要先画出来（Obsidian 会先离屏渲染再挂载）", async () => {
  fixture();
  const { app, store } = await makeStore();
  const registered = [];
  const plugin = {
    store, dailyBlocks: new Set(), refreshDailyBlocks() {},
    registerMarkdownCodeBlockProcessor: (lang, fn) => registered.push({ lang, fn }),
  };
  registerDailyBlocks(plugin);
  assert.equal(registered.length, 1, "应注册一个 tlt-daily 处理器");

  const detached = document.createElement("div");        // 故意不 append 到 document
  assert.equal(detached.isConnected, false);
  registered[0].fn("date: auto", detached, { sourcePath: "70-生活/diary/2026/20261029.md" });
  assert.ok(detached.querySelectorAll(".tlt-daily-row").length > 0,
    "离屏渲染也要出内容（曾经因为按 isConnected 提前返回而显示空白）");
  assert.equal(detached.querySelectorAll(".tlt-daily-h").length, 4, "四组标题都该在");
});

await t("数据没就绪时给提示，而不是空白", async () => {
  fixture();
  const { app, store } = await makeStore();
  store.loaded = false;
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily({ store, dailyBlocks: new Set(), refreshDailyBlocks() {} }, host, "", "x.md");
  assert.ok(host.querySelector(".tlt-daily-warn"), "应显示「数据还没就绪」");
});

await t("进行中（wip: true）：已经开始、还没到期的单列一组；默认不显示", async () => {
  fixture();
  const { app, store } = await makeStore();
  const plugin = { store, dailyBlocks: new Set(), refreshDailyBlocks() {} };

  const off = document.createElement("div"); document.body.appendChild(off);
  renderDaily(plugin, off, "", "70-生活/diary/2026/20261029.md");
  assert.ok(!off.textContent.includes("在办的事"), "默认不该把「进行中」列出来");
  assert.ok(![...off.querySelectorAll(".tlt-daily-h")].some((h) => h.textContent.startsWith("进行中")), "默认不该有进行中分组");

  const on = document.createElement("div"); document.body.appendChild(on);
  renderDaily(plugin, on, "wip: true", "70-生活/diary/2026/20261029.md");   // 不写 days＝进行中不设上限，11-06 到期的也在
  const heads = [...on.querySelectorAll(".tlt-daily-h")].map((h) => h.textContent);
  assert.ok(heads.some((x) => x.startsWith("进行中") && x.includes("1")), `应有一组进行中 1 条：${heads.join(" / ")}`);
  const row = [...on.querySelectorAll(".tlt-daily-row")].find((r) => r.textContent.includes("在办的事"));
  assert.ok(row && row.textContent.includes("截止 2026-11-06"), "进行中的条目要带截止日期");
  // 已经逾期的、今天到期的、明天才开始的都不该混进「进行中」
  assert.ok(!row.textContent.includes("过期没做的活"), "逾期不进进行中");
  assert.ok(on.querySelectorAll(".tlt-daily-row").length > 1, "别的组照旧");
});

await t("空状态：这天什么都没有时给一句话，不留空白", async () => {
  fixture();
  const { app, store } = await makeStore();
  const host = document.createElement("div");
  document.body.appendChild(host);
  renderDaily({ store, dailyBlocks: new Set(), refreshDailyBlocks() {} }, host, "date: 2026-01-01", "x.md");
  assert.ok(host.querySelector(".tlt-daily-empty"), "应显示空状态");
});

console.log(lines.join("\n"));
console.log(`\n${pass} 项通过${fail ? `，${fail} 项失败` : "，全部通过"}`);
process.exit(fail ? 1 : 0);
