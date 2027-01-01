/**
 * 快捷命令（0.5）：登记/新建/归档/删除全套流程。
 * 跑法：node test/commands.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(mkdtempSync(join(tmpdir(), "tlt-cmd-")), "bundle.mjs");

await build({
  entryPoints: [join(root, "test/cmd-entry.ts")],
  bundle: true, format: "esm", platform: "node", target: "node18",
  outfile: out, external: ["obsidian"], logLevel: "silent",
  alias: { obsidian: join(root, "test/obsidian-stub.ts") },
});

const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
globalThis.activeDocument = dom.window.document;   // Obsidian 的全局（jsdom 里没有）：源码统一用 activeDocument
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.MouseEvent = dom.window.MouseEvent;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.HTMLInputElement = dom.window.HTMLInputElement;
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

/* Obsidian 给 DOM 补的那套方法 */
const EP = dom.window.Element.prototype;
EP.empty = function () { while (this.firstChild) this.removeChild(this.firstChild); return this; };
EP.addClass = function (...c) { c.forEach((x) => this.classList.add(x)); };
EP.removeClass = function (...c) { c.forEach((x) => this.classList.remove(x)); };
EP.toggleClass = function (c, on) { this.classList.toggle(c, on); };
EP.setCssProps = function (obj) { Object.entries(obj || {}).forEach(([k, v]) => this.style.setProperty(k, String(v))); };
const g2 = globalThis;
g2.createEl = (tag, o = {}) => {
  const e = dom.window.document.createElement(tag);
  if (typeof o === "string") e.className = o;
  else { if (o.cls) e.className = o.cls; if (o.text) e.textContent = o.text; }
  return e;
};
g2.createDiv = (o = {}) => g2.createEl("div", o);
g2.createSpan = (o = {}) => g2.createEl("span", o);
EP.createDiv = function (o) { return this.createEl("div", o); };
EP.createSpan = function (o) { return this.createEl("span", o); };
EP.createEl = function (tag, o = {}) {
  const e = document.createElement(tag);
  if (o.text) e.textContent = o.text;
  if (o.cls) e.className = o.cls;
  this.appendChild(e);
  return e;
};
globalThis.createEl = (tag, o = {}) => {
  const e = dom.window.document.createElement(tag);
  if (typeof o === "string") e.className = o;
  else { if (o.cls) e.className = o.cls; if (o.text) e.textContent = o.text; }
  return e;
};
const mod = await import(out);
const { makeStore, fps } = mod;

const flush = (ms = 20) => new Promise((r) => dom.window.setTimeout(r, ms));
const clickText = (scope, label) => {
  const btn = [...scope.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
  if (!btn) throw new Error(`找不到按钮「${label}」，实际有：${[...scope.querySelectorAll("button")].map((b) => b.textContent).join(" | ")}`);
  btn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
};
const clickRow = async (text) => {
  const row = [...document.querySelectorAll(".tlt-pickrow")].find((r) => r.textContent.includes(text));
  if (!row) throw new Error(`列表里没有「${text}」，实际有：${[...document.querySelectorAll(".tlt-pickrow")].map((r) => r.textContent).join(" | ")}`);
  row.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await flush(40);
};
const typeInto = async (input, v) => {
  input.value = v;
  input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await flush(20);
};

let pass = 0, fail = 0;
const results = [];

async function t(name, fn) {
  const before = { ...fps.files };
  try {
    await fn();
    pass++; results.push(`  ✓ ${name}`);
  } catch (e) {
    fail++; results.push(`  ✗ ${name} \n      ${e.message}`);
  } finally {
    for (const k of Object.keys(fps.files)) if (!(k in before)) delete fps.files[k];
    for (const k of Object.keys(before)) fps.files[k] = before[k];
    document.body.innerHTML = "";
  }
}

const D = "2026-10-24";
const NEW = () => makeStore();

/* ---------------- ① 登记任务 ---------------- */
await t("登记任务：命令跑通并写进项目文件", async () => {
  const { app, store, refresh } = await NEW();
  // 先建一个项目
  assert.equal(await store.createProject("阿尔法"), true, "项目应建成功");
  await store.load();
  assert.ok(fps.files["TLT/tasks/阿尔法.md"], "项目文件应存在");

  const { taskRegisterFlow } = mod;
  taskRegisterFlow(app, store, refresh);
  await flush(30);
  const modal = document.querySelector(".modal");
  assert.ok(modal, "登记任务应弹出表单");
  const titleInput = modal.querySelector(".tlt-input-title, input.tlt-input");
  assert.ok(titleInput, "应有标题输入框");
  await typeInto(titleInput, "写一版接口文档");
  clickText(modal, "创建");
  await flush(60);
  const text = fps.files["TLT/tasks/阿尔法.md"];
  assert.ok(text.includes("写一版接口文档"), `项目文件里应写上这条任务：\n${text}`);
});

/* ---------------- ② 新建项目 / 新建里程碑 ---------------- */
await t("新建项目：填名称（可带描述）落成一个文件", async () => {
  const { app, store, refresh } = await NEW();
  mod.newProjectFlow(app, store, refresh);
  await flush(30);
  const name = document.querySelector('.modal [data-newname]');
  assert.ok(name, "应弹新建项目弹窗（名称框）");
  const desc = document.querySelector('.modal [data-newdesc]');
  assert.ok(desc, "新建时就该有描述框");
  name.value = "贝塔项目";
  desc.value = "演示用的项目";
  document.querySelector(".modal [data-newok]").click();
  await flush(120);
  const f = fps.files["TLT/tasks/贝塔项目.md"];
  assert.ok(f, "应建出 TLT/tasks/贝塔项目.md");
  assert.ok(/^# 贝塔项目$/m.test(f), "正文里应有 # 项目名 这个标题");
  assert.ok(/^desc: 演示用的项目$/m.test(f), `描述应写进 frontmatter：\n${f.slice(0, 120)}`);
});

await t("新建里程碑：选项目 → 输入名字 → ## 追加", async () => {
  const { app, store, refresh } = await NEW();
  await store.createProject("伽马");
  await store.load();
  void mod.newMilestoneFlow(app, store, refresh);
  await flush(30);
  // ① 选项目
  await clickRow("伽马");
  // ② 输入名字
  const input = document.querySelector(".modal input.tlt-input-title");
  assert.ok(input, "应弹输入框");
  input.value = "第二阶段";
  document.querySelector(".modal .tlt-btn.pri").click();
  await flush(80);
  assert.ok(fps.files["TLT/tasks/伽马.md"].includes("## 第二阶段"), `应加上里程碑：\n${fps.files["TLT/tasks/伽马.md"]}`);
});

/* ---------------- ③ 删除任务 ---------------- */
await t("删除任务：两级选择 + 确认后行被移除", async () => {
  const { app, store, refresh } = await NEW();
  fps.files["TLT/tasks/德尔塔.md"] = `# 德尔塔

## 一期

- [ ] 要删掉的任务 🛫 ${D} 📅 ${D}
- [ ] 要留下的任务 🛫 ${D} 📅 ${D}
`;
  await store.load();
  void mod.deleteTaskFlow(app, store, refresh);   // 不 await：流程要等我们点弹窗
  await flush(30);
  // ① 来源
  await clickRow("德尔塔");
  // ② 任务
  await clickRow("要删掉");
  // ③ 确认
  const confirm = document.querySelector(".modal .tlt-confirm-body");
  assert.ok(confirm, "应有确认框");
  assert.ok(confirm.textContent.includes("要删掉的任务"), "确认框应写清是哪条");
  clickText(document.querySelector(".modal"), "删除");
  await flush(80);
  const text = fps.files["TLT/tasks/德尔塔.md"];
  assert.ok(!text.includes("要删掉的任务"), `要删的那条应没了：\n${text}`);
  assert.ok(text.includes("要留下的任务"), "不该误删别的任务");
});

/* ---------------- ⑤ 归档项目 ---------------- */
await t("归档项目：文件搬进 archive/，原位置消失", async () => {
  const { app, store, refresh } = await NEW();
  fps.files["TLT/tasks/泽塔.md"] = `# 泽塔\n\n## 一期\n\n- [x] 都干完了 📅 ${D}\n`;
  await store.load();
  void mod.archiveProjectFlow(app, store, refresh);   // 不 await：流程要等我们点弹窗
  await flush(30);
  await clickRow("泽塔");
  const body = document.querySelector(".modal .tlt-confirm-body").textContent;
  assert.ok(body.includes("TLT/archive/泽塔.md"), `确认框应写明去哪：${body}`);
  clickText(document.querySelector(".modal"), "归档");
  await flush(80);
  assert.ok(!fps.files["TLT/tasks/泽塔.md"], "原位置应没了");
  assert.ok(fps.files["TLT/archive/泽塔.md"], "应搬到 archive/");
});

/* ---------------- ⑤b 随手记 ---------------- */
await t("随手记：写进 ideas.md，带 #标签", async () => {
  const { app, store, refresh } = await NEW();
  void mod.quickIdeaFlow(app, store, refresh);
  await flush(30);
  const title = document.querySelector(".modal .tlt-idea-title");
  assert.ok(title, "应弹出随手记表单");
  await typeInto(title, "把回归脚本整理成工具");
  clickText(document.querySelector(".modal"), "收录");
  await flush(80);
  const ideas = fps.files["TLT/ideas.md"] || "";
  assert.ok(ideas.includes("把回归脚本整理成工具"), `ideas.md 里应有这条：\n${ideas}`);
});

/* ---------------- ⑤c 新建消息 ---------------- */

/* ---------------- ⑥ 选择器键盘操作 ---------------- */
await t("选择器：打字过滤 + ↑↓ + 回车选中", async () => {
  const { app } = await makeStore();
  const { PickerModal } = mod;
  new PickerModal(app, "测试", [
    { label: "阿尔法", value: "a" },
    { label: "贝塔", value: "b" },
    { label: "伽马", value: "c" },
  ], "过滤", () => {}).open();
  await flush(30);
  const input = document.querySelector(".modal .tlt-picksearch");
  await typeInto(input, "贝");
  const rows = [...document.querySelectorAll(".tlt-pickrow")];
  assert.equal(rows.length, 1, `过滤后应只剩一项，实际 ${rows.length}`);
  await typeInto(input, "");
  input.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  await flush(10);
  const on = document.querySelector(".tlt-pickrow.on");
  assert.ok(on && on.textContent.includes("贝塔"), "↓ 之后应选中第二项");
});

/* ---------------- ⑦ 命令都注册上了 ---------------- */
await t("插件注册了快捷命令 + 一个总入口（消息相关命令已移除）", async () => {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), `版本号要像 x.y.z，实际 ${manifest.version}`);
  assert.ok(Number(manifest.version.split(".")[1]) <= 20, `次版本号看着不对：${manifest.version}`);
  const src = readFileSync(join(root, "src/main.ts"), "utf8");
  for (const id of ["quick-menu", "new-task", "new-idea", "new-project",
    "new-milestone", "archive-project", "delete-task"]) {
    assert.ok(src.includes(`this.cmd("${id}"`), `缺少命令 ${id}`);
  }
  // 消息中心整块移除：这些命令不该再注册
  for (const gone of ["open-messages", "new-message", "hub-publish", "hub-sync"]) {
    assert.ok(!src.includes(`this.cmd("${gone}"`), `消息相关命令应已移除：${gone}`);
  }
});

await t("总入口列出全部动作（消息两项已移除）", async () => {
  const { app, store, refresh } = await NEW();
  mod.quickMenuFlow(app, store, refresh, { workbench: () => {} });
  await flush(30);
  const labels = [...document.querySelectorAll(".tlt-pickrow")].map((r) => r.querySelector(".tlt-pickname")?.textContent || "");
  for (const want of ["登记任务", "随手记", "新建项目", "新建里程碑", "归档项目", "删除任务"]) {
    assert.ok(labels.some((l) => l.includes(want)), `总入口缺「${want}」，实际：${labels.join(" / ")}`);
  }
  for (const gone of ["新建消息", "打开消息中心"]) {
    assert.ok(!labels.some((l) => l.includes(gone)), `消息相关动作应已移除：${gone}`);
  }
});

/* ---------------- 里程碑重命名 ---------------- */
await t("里程碑重命名：改 ## 标题，任务跟着走；重名/空名不改", async () => {
  const { store } = await NEW();
  fps.files["TLT/tasks/米.md"] = `# 米\n\n## 一期\n\n- [ ] 甲 📅 2026-10-30\n\n## 二期\n\n- [ ] 乙 📅 2026-11-02\n`;
  await store.load();
  assert.equal(await store.renameMilestone("米", "一期", "第一阶段"), true, "应改名成功");
  await store.load();
  const text = fps.files["TLT/tasks/米.md"];
  assert.ok(text.includes("## 第一阶段"), `标题应改掉：\n${text}`);
  assert.ok(!text.includes("## 一期"), "旧标题不该还在");
  const ms = store.milestones("米").find((m) => m.name === "第一阶段");
  assert.ok(ms && ms.tasks.length === 1 && ms.tasks[0].title.includes("甲"), "任务应跟着新标题");
  // 重名
  assert.equal(await store.renameMilestone("米", "第一阶段", "二期"), false, "同名已存在应拒绝");
  // 空名
  assert.equal(await store.renameMilestone("米", "第一阶段", "   "), false, "空名应拒绝");
  // 不存在的小节
  assert.equal(await store.renameMilestone("米", "没有这个", "随便"), false, "找不到小节应返回 false");
  assert.ok(fps.files["TLT/tasks/米.md"].includes("## 第一阶段"), "拒绝时文件不能被动过");
});

/* ---------------- 定时任务：关掉就真的不跑 ---------------- */

/* ---------------- 发布 ID / 订阅判定 / 取消发布保名 ---------------- */





/* ---------------- 并发读盘不该出现"同一个源两遍" ---------------- */

await t("并发 load()：第二轮要等第一轮读完，不会交错读盘", async () => {
  const { app, store } = await NEW();
  fps.files["TLT/tasks/甲.md"] = `# 甲\n\n## 一期\n\n- [ ] 甲的活 📅 2026-10-26\n`;
  fps.files["TLT/tasks/乙.md"] = `# 乙\n\n## 一期\n\n- [ ] 乙的活 📅 2026-10-26\n`;
  await store.load();

  // 记录读盘顺序：交错读 → 甲,甲,乙,乙…；排队读 → 甲,乙,甲,乙…（成组）
  const seq = [];
  const orig = app.vault.cachedRead;
  app.vault.cachedRead = async (f) => {
    seq.push(f.path.split("/").pop().replace(".md", ""));
    await new Promise((r) => setTimeout(r, 1));      // 让出事件循环，制造交错机会
    return orig(f);
  };
  const p1 = store.load();
  const p2 = store.load();
  await Promise.all([p1, p2]);
  app.vault.cachedRead = orig;

  const ids = seq.join(",");
  const dupAdj = seq.some((x, i) => i > 0 && seq[i - 1] === x);
  assert.ok(!dupAdj, `两个 load 交错读盘（同一文件连读两次）：${ids}`);
  assert.equal(store.tasks.filter((t) => t.title === "甲的活").length, 1, "甲的活 不该出现两份");
  assert.equal(store.tasks.filter((t) => t.title === "乙的活").length, 1, "乙的活 不该出现两份");
});

await t("并发 load() 时写入不丢：排队执行，最后一次能读到新内容", async () => {
  const { store } = await NEW();
  fps.files["TLT/tasks/甲.md"] = `# 甲\n\n## 一期\n\n- [ ] 旧的活\n`;
  await store.load();
  const p1 = store.load();
  fps.files["TLT/tasks/甲.md"] = `# 甲\n\n## 一期\n\n- [ ] 旧的活\n- [ ] 新的活\n`;
  const p2 = store.load();
  await Promise.all([p1, p2]);
  const titles = store.tasks.filter((t) => t.file.endsWith("甲.md")).map((t) => t.title);
  assert.ok(titles.includes("新的活"), `最后一次 load 应读到新内容，实际 ${titles.join(" / ")}`);
  assert.equal(titles.filter((x) => x === "新的活").length, 1, "新的活 不该出现两份");
});


/* ---------------- 子项：只有内容与完成态（0.9.0） ---------------- */
const STEPS_FIX = `---
tlt: project
status: active
---
# 伽马

## 一期

- [ ] 收数据 [pri:: 2]
  - [x] 导出清单
  - [ ] 核对口径
- [ ] 另一条
`;

await t("子项：加 / 勾 / 改 / 删都写回原来那一行", async () => {
  const { store } = await NEW();
  fps.files["TLT/tasks/伽马.md"] = STEPS_FIX;
  await store.load();
  const task = store.tasks.find((x) => x.title === "收数据");
  assert.ok(task, "夹具任务没解析出来");
  assert.equal(task.steps.length, 2, `应解析出 2 个子项，实际 ${task.steps.length}`);
  assert.equal(task.steps[0].done, true, "第一条应是已完成");
  assert.equal(task.steps[1].done, false);

  await store.addStep(task, "与标注组对齐");
  let text = fps.files["TLT/tasks/伽马.md"];
  assert.ok(/^  - \[ \] 与标注组对齐$/m.test(text), `新子项应缩进两格：\n${text}`);
  const lines = text.split("\n");
  assert.ok(lines.findIndex((l) => l.includes("与标注组对齐")) < lines.findIndex((l) => l.trim() === "- [ ] 另一条"),
    "子项不能插到下一条任务下面");

  await store.load();
  const t2 = store.tasks.find((x) => x.title === "收数据");
  await store.setStepDone(t2, 1, true);
  await store.setStepText(t2, 1, "核对口径（含口径表）");
  text = fps.files["TLT/tasks/伽马.md"];
  assert.ok(/^  - \[x\] 核对口径（含口径表）$/m.test(text), `勾选与改文字应落在同一行：\n${text}`);

  await store.load();
  const t3 = store.tasks.find((x) => x.title === "收数据");
  await store.deleteStep(t3, 0);
  text = fps.files["TLT/tasks/伽马.md"];
  assert.ok(!/导出清单/.test(text), "删掉的子项应从文件里消失");
  assert.ok(/核对口径（含口径表）/.test(text), "其它子项要留着");
  assert.ok(/- \[ \] 另一条/.test(text), "下一条任务不能受影响");
});

/* ---------------- 时间戳：创建 / 完成（0.9.0） ---------------- */
const todayYmd = () => { const d = new Date(); const p2 = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };

await t("时间戳：新建写 [created::]，勾选写 [done::]，取消勾选去掉", async () => {
  const { store } = await NEW();
  await store.createProject("贝塔");
  await store.load();
  await store.addTask("贝塔", undefined, { title: "写一版接口文档" });
  const ymd = todayYmd();
  let text = fps.files["TLT/tasks/贝塔.md"];
  assert.ok(text.includes(`[created:: ${ymd}]`), `新建任务应带创建日：\n${text}`);

  await store.load();
  const task = store.tasks.find((x) => x.title === "写一版接口文档");
  assert.equal(task.created, ymd, "created 应被解析出来");
  await store.toggleTask(task);
  text = fps.files["TLT/tasks/贝塔.md"];
  assert.ok(text.includes(`[done:: ${ymd}]`), `勾完应补完成日：\n${text}`);

  await store.load();
  const done = store.tasks.find((x) => x.title === "写一版接口文档");
  assert.equal(done.doneAt, ymd, "doneAt 应被解析出来");
  await store.toggleTask(done);
  text = fps.files["TLT/tasks/贝塔.md"];
  assert.ok(!text.includes("[done::"), `取消勾选应去掉完成日：\n${text}`);
  assert.ok(text.includes(`[created:: ${ymd}]`), "创建日不能被顺手抹掉");
});

/* ---------------- 事件流：TLT/events/YYYY-MM.md（0.9.0） ---------------- */
const evKey = () => Object.keys(fps.files).find((k) => /^TLT\/events\/\d{4}-\d{2}\.md$/.test(k));

await t("事件流：建项目 / 建任务 / 完成 / 重开各留一行", async () => {
  const { store } = await NEW();
  await store.createProject("伽马");
  await store.load();
  await store.addTask("伽马", "一期", { title: "写文档" });
  await store.load();
  const tk = store.tasks.find((x) => x.title === "写文档");
  await store.toggleTask(tk);
  await store.load();
  const tk2 = store.tasks.find((x) => x.title === "写文档");
  await store.toggleTask(tk2);          // 重开

  const key = evKey();
  assert.ok(key, `应建出事件文件，实际文件：${Object.keys(fps.files).join(", ")}`);
  const txt = fps.files[key];
  for (const kind of ["project.created", "task.created", "task.done", "task.reopen"]) {
    assert.ok(txt.includes(kind), `缺 ${kind}：\n${txt}`);
  }
  assert.ok(/^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} /m.test(txt), `行首应是「日期 时:分」：\n${txt}`);
  const dup = txt.trim().split("\n").filter((l) => l.includes("task.done"));
  assert.equal(dup.length, 1, `同一条事件不该写两遍：\n${txt}`);
});

await t("里程碑：只有显式标记才记 ms.done（任务勾完不再自动算完成）", async () => {
  const { store } = await NEW();
  fps.files["TLT/tasks/德尔塔.md"] = `---\ntlt: project\nstatus: active\n---\n# 德尔塔\n\n## 一期\n\n- [ ] 收尾 [pri:: 1]\n`;
  await store.load();
  assert.ok(!evKey(), `第一次读盘不该凭空写事件，实际：${evKey()}`);
  const tk = store.tasks.find((x) => x.title === "收尾");
  await store.toggleTask(tk);                            // 任务勾完了
  await store.load();
  // 勾任务本身会记一条 task.done，这里只要求"没有 ms.done"
  const ev0 = evKey();
  assert.ok(!ev0 || !fps.files[ev0].includes("ms.done"), `任务全勾完不该自动记 ms.done：${ev0 ? fps.files[ev0] : "(无事件文件)"}`);
  const ms = store.milestones("德尔塔").find((m) => m.name === "一期");
  assert.equal(store.milestoneDone(ms), false, "没显式标记＝没完成");
  assert.equal(store.milestoneTasksAllDone(ms), true, "但要知道任务都勾完了");
  await store.setMilestoneDone("德尔塔", "一期", true);  // 手动标完成 → 这时候才记事件
  const key = evKey();
  assert.ok(key, "应写出事件文件");
  assert.ok(fps.files[key].includes("ms.done"), `应记一次 ms.done：\n${fps.files[key]}`);
  await store.setMilestoneDone("德尔塔", "一期", false); // 退回 → 记 ms.reopen
  assert.ok(fps.files[key].includes("ms.reopen"), `退回要记 ms.reopen：\n${fps.files[key]}`);
});

/* ---------------- 项目信息：改名 + 描述（0.9.2） ---------------- */
await t("项目信息：描述写进 frontmatter，改名连文件与日志一起改", async () => {
  const { store } = await NEW();
  fps.files["TLT/tasks/阿尔法.md"] = `# 阿尔法\n\n## 一期\n\n- [ ] 一条任务 [pri:: 1]\n`;
  fps.files["TLT/logs/2026-10.md"] = `# 2026-10\n\n## 2026-10-20\n\n- 09:30–10:30 写方案 [proj:: 阿尔法]\n- 11:00–12:00 别的事 [proj:: 别的项目]\n`;
  await store.load();

  const r = await store.setProjectInfo("阿尔法", "阿尔法平台", "做演示用的项目");
  assert.ok(r.ok, "应保存成功");
  assert.ok(r.renamed, "改了名字就该搬文件");
  const text = fps.files["TLT/tasks/阿尔法平台.md"];
  assert.ok(text, `项目文件应改名成阿尔法平台.md，实际有：${Object.keys(fps.files).filter((k) => k.includes("tasks")).join(", ")}`);
  // 描述统一存 frontmatter 的 desc；正文标题跟着改名
  assert.ok(/^# 阿尔法平台$/m.test(text), `正文标题应跟着改名：\n${text.slice(0, 80)}`);
  assert.ok(/^desc: 做演示用的项目$/m.test(text), `描述应写进 frontmatter：\n${text.slice(0, 140)}`);
  assert.ok(!fps.files["TLT/tasks/阿尔法.md"], "旧文件不该还在");
  const logs = fps.files["TLT/logs/2026-10.md"];
  assert.ok(/\[proj:: 阿尔法平台\]/.test(logs), `日志里的项目名应一起改：\n${logs}`);
  assert.ok(!/\[proj:: 阿尔法\]/.test(logs.replace(/阿尔法平台/g, "")), "旧名不该留着");
  assert.ok(/\[proj:: 别的项目\]/.test(logs), "别的项目不能被动");

  await store.load();
  assert.equal(store.projectDesc("阿尔法平台"), "做演示用的项目", "重新读盘应能读到描述");
  assert.ok(store.projects().includes("阿尔法平台"), "项目列表应换成新名");
});

await t("项目信息：只改描述（不改名）也能存", async () => {
  const { store } = await NEW();
  fps.files["TLT/tasks/贝塔.md"] = `# 贝塔\n\n## 一期\n\n- [ ] 一条\n`;
  await store.load();
  const r = await store.setProjectInfo("贝塔", "贝塔", "只加一段描述");
  assert.ok(r.ok && !r.renamed, "同名应只写描述");
  assert.ok(/^desc: 只加一段描述$/m.test(fps.files["TLT/tasks/贝塔.md"]), fps.files["TLT/tasks/贝塔.md"]);
  assert.ok(fps.files["TLT/tasks/贝塔.md"].includes("# 贝塔"), "正文不能被吃掉");
});

/* ---------------- 订阅：只拉自己订的那一个源（0.9.10） ---------------- */



/* ---------------- 订阅来的源：只能起别名，不能改发布者的名字 ---------------- */



/* ---------------- 市场可检索性（README / manifest 关键词） ---------------- */
await t("manifest 描述：够短、且带上主要检索词", async () => {
  const m = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  const d = m.description || "";
  assert.ok(d.length <= 250, `描述应 ≤250 字符，实际 ${d.length}`);
  for (const kw of ["task", "tasks", "schedule", "calendar", "milestone", "任务", "日程", "里程碑"]) {   // message 已随消息中心移除
    assert.ok(d.toLowerCase().includes(kw.toLowerCase()), `manifest 描述里缺关键词「${kw}」：${d}`);
  }
});

await t("manifest 合规：名字标点、描述结尾（目录会按这两条隐藏插件）", async () => {
  const m = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  const name = m.name || "";
  const bad = [...name].filter((c) => !/^[A-Za-z0-9 \-+()]$/.test(c));
  assert.equal(bad.length, 0, `名字里只允许字母数字与 - + ( )，实际多了：${bad.join("")}（${name}）`);
  assert.ok(!/obsidian/i.test(name), "名字里不能有 Obsidian");
  assert.ok(!/plugin$/i.test(name.trim()), "名字不能以 Plugin 结尾");
  const d = m.description || "";
  assert.ok(!/obsidian/i.test(d), "描述里不能有 Obsidian");
  assert.ok(/[.?!)]$/.test(d), `描述必须以 . ? ! ) 结尾，实际结尾：${JSON.stringify(d.slice(-1))}`);
  assert.ok(d.length <= 250, `描述 ≤250 字符，实际 ${d.length}`);
  assert.ok(!/\bthis plugin\b/i.test(d), "描述别写 this plugin");
  const keys = Object.keys(m);
  const ok = ["id", "name", "description", "author", "version", "minAppVersion", "isDesktopOnly", "authorUrl", "fundingUrl", "helpUrl"];
  const extra = keys.filter((k) => !ok.includes(k));
  assert.equal(extra.length, 0, `manifest 里出现目录不认的字段：${extra.join(", ")}`);
});

await t("README（中英）：有关键词对照表，且覆盖 tasks/timeline/schedule", async () => {
  // README.md 是英文（GitHub/目录默认展示的那份），中文在 README.zh.md
  // 注意：英文版里会**故意**出现中文（标签页名、命令名这类界面文案要中英并列），所以只校验"开头是英文 + 切换链接指向中文版"
  const mainReadme = readFileSync(join(root, "README.md"), "utf8");
  const firstLines = mainReadme.split("\n")
    .filter((l) => l.trim() && !l.includes("README."))     // 语言切换那行不算
    .slice(0, 2).join("\n");
  assert.ok(!/[\u4e00-\u9fa5]/.test(firstLines), `默认 README 的开头应为英文：${firstLines}`);
  assert.ok(/\[中文\]\(README\.zh\.md\)/.test(mainReadme), "英文 README 里要有指向中文版的链接");
  const zhReadme = readFileSync(join(root, "README.zh.md"), "utf8");
  assert.ok(/\[English\]\(README\.md\)/.test(zhReadme), "中文 README 里要有指向英文版的链接");
  for (const f of ["README.md", "README.zh.md"]) {
    const s = readFileSync(join(root, f), "utf8").toLowerCase();
    for (const kw of ["tasks", "timeline", "schedule", "calendar", "milestone"]) {
      assert.ok(s.includes(kw), `${f} 里没提到「${kw}」`);
    }
    assert.ok(/甘特|gantt/.test(s), `${f} 里没提甘特/gantt`);
    assert.ok(/看板|kanban/.test(s), `${f} 里没提看板/kanban`);
    assert.ok(/工时|workload/.test(s), `${f} 里没提工时/workload`);
  }
});

console.log(results.join("\n"));
console.log(`\n${pass} 项通过${fail ? `，${fail} 项失败` : "，全部通过"}`);
process.exit(fail ? 1 : 0);
