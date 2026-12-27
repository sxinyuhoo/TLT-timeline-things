/**
 * MCP 服务：协议层（initialize / tools / 鉴权 / 边界）+ 六个工具的筛选口径。
 * 在 jsdom 里起真的 http 服务，用 fetch 打真协议——不是直接调函数。
 * 跑法：node test/mcp.mjs
 */
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(mkdtempSync(join(tmpdir(), "tlt-mcp-")), "bundle.mjs");

await build({
  entryPoints: [join(root, "test/mcp-entry.ts")],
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

/* 关键：MCP 服务器要靠运行期 require("http") 起服务。桌面端是 Electron 给的 window.require；
   测试里把 Node 的 require 挂上去，就等于"在桌面端跑"。 */
const req = createRequire(import.meta.url);
dom.window.require = (m) => req(m);

const mod = await import(out);
const { fps, makeStore, makeApp, TLTMCPServer, newMcpToken, todayISO, TLTPlugin } = mod;

let pass = 0, fail = 0;
const lines = [];
const t = async (name, fn) => {
  try { await fn(); pass++; lines.push(`  ✓ ${name}`); }
  catch (e) { fail++; lines.push(`  ✗ ${name}\n      ${e.message}`); }
};

const ISO = (base, n) => {
  const d = new Date(base + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const T0 = todayISO();                     // 基准日＝真今天（状态口径按它算）
const D = (n) => ISO(T0, n);

/* ---------------- 假库：覆盖五种状态 / 两个项目 / 两个里程碑 / 两个人 ---------------- */
function fixture() {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/交通核心算法研发.md"] = `# 交通核心算法研发

## 车-一车一档

- [ ] 逾期没做的活 📅 ${D(-3)} [pri:: 3] [owner:: [[甲]]] [scope:: 工作] [wl:: 30] [pw:: 2]
  - [ ] 子步骤一
  - [x] 子步骤二
  > ${D(-4)}：先打了一版基线
- [ ] 今天到期的活 📅 ${D(0)} [owner:: [[甲]]] [tags:: 抽检]
- [ ] 在办的活 🛫 ${D(-2)} 📅 ${D(5)} [owner:: [[乙]]] [scope:: 个人] [est:: 3]
- [ ] 以后要做的活 🛫 ${D(3)} 📅 ${D(10)} [owner:: [[乙]]]
- [ ] 还没排期的活 [est:: 2]
- [x] 上周完成的活 📅 ${D(-5)} [done:: ${D(-5)}] [owner:: [[甲]]]
- [ ] 甲的另一条 📅 ${D(2)} [owner:: [[甲]]]

## 另一个里程碑

- [ ] 别的里程碑的活 📅 ${D(1)}
`;
  fps.files["TLT/tasks/学习待办.md"] = `# 学习待办

- [ ] 学一学 MCP 协议 📅 ${D(4)}
`;
  fps.files["TLT/crew/甲.md"] = `---
tlt: staff
role: 算法工程师
capacity: 80
days: 5
skills: 排程,调度
status: active
---

# 甲
`;
  fps.files["TLT/crew/乙.md"] = `---
tlt: staff
role: 产品经理
capacity: 100
days: 5
skills: []
status: active
---

# 乙
`;
  // 日程：这条任务被排过一次（tlt_task 里要能看到）
  fps.files["TLT/logs/2026-06.md"] = `## ${D(-2)}

- 09:00–10:00 在办的活 [todo:: TLT/tasks/交通核心算法研发.md]
  > 记了一笔：先按 A 方案推进
  > 风险点：接口还没定
`;
}

/* ---------------- 起服务 + 打协议 ---------------- */
const TOKEN = "t0ken-abc";
let srv = null, base = "", port = 0;

const rpc = async (method, params, opt = {}) => {
  const token = "token" in opt ? opt.token : TOKEN;
  const res = await fetch(base, {
    method: opt.method || "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opt.origin ? { Origin: opt.origin } : {}),
    },
    body: opt.raw !== undefined ? opt.raw
      : JSON.stringify({ jsonrpc: "2.0", ...(opt.notify ? {} : { id: opt.id ?? 1 }), method, params }),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* 非 JSON 就留着 null */ }
  return { status: res.status, json, text };
};

const call = async (name, args) => {
  const r = await rpc("tools/call", { name, arguments: args });
  assert.equal(r.status, 200, `tools/call ${name} 应 200`);
  const c = r.json.result.content[0];
  return { data: JSON.parse(c.text), isError: !!r.json.result.isError, raw: c.text };
};

fixture();
const { store } = await makeStore();
const plugin = { store, settings: { mcpToken: TOKEN }, manifest: { version: "9.9.9-test" } };

srv = new TLTMCPServer(plugin);
let err = "";
for (let i = 0; i < 4 && !base; i++) {
  port = 28600 + i * 13 + Math.floor(Math.random() * 7);
  err = await srv.start(port, "local", TOKEN);
  if (!err) base = srv.state.url;
}
if (!base) { console.error("起不了服务：", err); process.exit(1); }

/* ---------------- 协议层 ---------------- */
await t("起服务后 state 是运行中，有地址", () => {
  const st = srv.state;
  assert.equal(st.running, true);
  assert.match(st.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
});
await t("没带令牌 → 401", async () => {
  const r = await rpc("tools/list", {}, { token: "" });
  assert.equal(r.status, 401);
});
await t("令牌不对 → 401", async () => {
  const r = await rpc("tools/list", {}, { token: "wrong" });
  assert.equal(r.status, 401);
});
await t("外站 Origin → 403（防 rebinding）；回环 Origin 放行", async () => {
  const bad = await rpc("tools/list", {}, { origin: "https://evil.example" });
  assert.equal(bad.status, 403);
  const ok = await rpc("tools/list", {}, { origin: `http://localhost:${port}` });
  assert.equal(ok.status, 200);
});
await t("GET → 405；路径不对 → 404", async () => {
  const r1 = await fetch(base, { method: "GET", headers: { Authorization: `Bearer ${TOKEN}` } });
  assert.equal(r1.status, 405);
  const r2 = await fetch(`http://127.0.0.1:${port}/nope`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: "{}" });
  assert.equal(r2.status, 404);
});
await t("initialize：客户端报的版本要回声，不认识的回落最新", async () => {
  const a = await rpc("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "t" } });
  assert.equal(a.json.result.protocolVersion, "2025-06-18");
  assert.equal(a.json.result.serverInfo.name, "tlt-timeline-things");
  assert.equal(a.json.result.serverInfo.version, "9.9.9-test");
  assert.ok(a.json.result.capabilities.tools, "要声明 tools 能力");
  const b = await rpc("initialize", { protocolVersion: "1999-01-01" });
  assert.equal(b.json.result.protocolVersion, "2026-07-28");
});
await t("notifications/initialized → 202 且无响应体", async () => {
  const r = await rpc("notifications/initialized", {}, { notify: true });
  assert.equal(r.status, 202);
  assert.equal(r.text, "");
});
await t("ping / 未知方法 / 坏 JSON", async () => {
  assert.deepEqual((await rpc("ping")).json.result, {});
  const r = await rpc("no/such/method");
  assert.equal(r.json.error.code, -32601);
  const bad = await rpc("tools/list", {}, { raw: "{不是 json" });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, -32700);
});
await t("tools/list：七个工具、名字齐、都有 schema", async () => {
  const r = await rpc("tools/list");
  const names = r.json.result.tools.map((x) => x.name).sort();
  assert.deepEqual(names, ["tlt_milestones", "tlt_overview", "tlt_people", "tlt_projects", "tlt_schedule", "tlt_task", "tlt_tasks"]);
  for (const x of r.json.result.tools) {
    assert.equal(x.inputSchema.type, "object", `${x.name} 要有 inputSchema`);
    assert.ok(x.description && x.description.length > 10, `${x.name} 要有描述`);
  }
  // 描述别与实际字段脱节（用户按 tools/list 的描述判断功能，漏改描述被当场点到过）
  const byName = Object.fromEntries(r.json.result.tools.map((x) => [x.name, x]));
  for (const key of ["dueTomorrow", "startingTomorrow", "scheduledTomorrow"]) {
    assert.ok(byName.tlt_overview.description.includes(key), `tlt_overview 描述要提到 ${key}`);
  }
  for (const key of ["scheduledFrom", "scheduledTo", "onDate"]) {
    assert.ok(byName.tlt_tasks.description.includes(key), `tlt_tasks 描述要提到 ${key}`);
    assert.ok(key in byName.tlt_tasks.inputSchema.properties, `tlt_tasks 参数要有 ${key}`);
  }
});
await t("未知工具 → isError（不是崩掉）", async () => {
  const r = await rpc("tools/call", { name: "tlt_nope", arguments: {} });
  assert.equal(r.status, 200);
  assert.equal(r.json.result.isError, true);
  assert.ok(r.json.result.content[0].text.includes("tlt_nope"));
});

/* ---------------- 工具口径 ---------------- */
await t("tlt_overview：项目 / 里程碑 / 任务 / 人员计数", async () => {
  const { data } = await call("tlt_overview", {});
  assert.equal(data.projects, 2);
  assert.equal(data.milestones.total, 2);
  assert.equal(data.tasks.total, 9);
  assert.equal(data.tasks.open, 8);
  assert.equal(data.tasks.overdue, 1);
  assert.equal(data.tasks.dueToday, 1);
  assert.equal(data.people, 2);
  assert.equal(data.date, T0);
});
await t("tlt_projects：未完成/逾期计数", async () => {
  const { data } = await call("tlt_projects", {});
  const jt = data.find((x) => x.project === "交通核心算法研发");
  const xx = data.find((x) => x.project === "学习待办");
  assert.equal(jt.openTasks, 7);
  assert.equal(jt.overdueTasks, 1);
  assert.equal(jt.milestones, 2);
  assert.equal(xx.openTasks, 1);
});
await t("tlt_milestones：按项目筛 + 起止日期", async () => {
  const { data } = await call("tlt_milestones", {});
  assert.equal(data.length, 2);
  const m = data.find((x) => x.milestone === "车-一车一档");
  assert.equal(m.openTasks, 6);
  assert.equal(m.doneTasks, 1);
  assert.equal(m.earliestDue, D(-5));
  assert.equal(m.latestDue, D(10));
  const one = await call("tlt_milestones", { project: "学习" });
  assert.deepEqual(one.data, []);
});
await t("tlt_tasks 默认口径：只列未完成，按截止日升序", async () => {
  const { data } = await call("tlt_tasks", {});
  assert.equal(data.count, 8);
  const titles = data.tasks.map((x) => x.title);
  assert.ok(!titles.includes("上周完成的活"), "默认不该含已完成");
  const dues = data.tasks.map((x) => x.due).filter(Boolean);
  assert.deepEqual(dues, dues.slice().sort(), "要按截止日升序");
});
await t("tlt_tasks 五种状态筛得准（含「只有 📅 没 🛫 算进行中」）", async () => {
  const g = async (status) => (await call("tlt_tasks", { status })).data.tasks.map((x) => x.title).sort();
  assert.deepEqual(await g("逾期"), ["逾期没做的活"]);
  assert.deepEqual(await g("未开始"), ["以后要做的活"]);
  assert.deepEqual(await g("待排期"), ["还没排期的活"]);
  assert.deepEqual(await g("已完成"), ["上周完成的活"]);
  assert.deepEqual(await g("running"), ["今天到期的活", "别的里程碑的活", "在办的活", "学一学 MCP 协议", "甲的另一条"].sort());
});
await t("tlt_tasks：项目 / 里程碑 / 负责人 / 归属 / 关键词", async () => {
  const p = await call("tlt_tasks", { project: "学习" });
  assert.deepEqual(p.data.tasks.map((x) => x.title), ["学一学 MCP 协议"]);
  const m = await call("tlt_tasks", { milestone: "另一个" });
  assert.deepEqual(m.data.tasks.map((x) => x.title), ["别的里程碑的活"]);
  const o = await call("tlt_tasks", { owner: "乙" });
  assert.deepEqual(o.data.tasks.map((x) => x.title).sort(), ["以后要做的活", "在办的活"]);
  const s = await call("tlt_tasks", { scope: "个人" });
  assert.deepEqual(s.data.tasks.map((x) => x.title), ["在办的活"]);
  const w = await call("tlt_tasks", { scope: "work" });
  assert.deepEqual(w.data.tasks.map((x) => x.title), ["逾期没做的活"]);
  const k = await call("tlt_tasks", { text: "MCP" });
  assert.deepEqual(k.data.tasks.map((x) => x.title), ["学一学 MCP 协议"]);
});
await t("tlt_tasks：日期窗口 + includeDone + limit", async () => {
  const a = await call("tlt_tasks", { dueFrom: D(3) });
  assert.deepEqual(a.data.tasks.map((x) => x.title).sort(), ["以后要做的活", "在办的活", "学一学 MCP 协议"]);
  const b = await call("tlt_tasks", { dueTo: D(0) });
  assert.deepEqual(b.data.tasks.map((x) => x.title).sort(), ["今天到期的活", "逾期没做的活"]);
  const c = await call("tlt_tasks", { owner: "甲", includeDone: true });
  assert.deepEqual(c.data.tasks.map((x) => x.title).sort(), ["上周完成的活", "今天到期的活", "甲的另一条", "逾期没做的活"].sort());
  const d = await call("tlt_tasks", { limit: 2 });
  assert.equal(d.data.tasks.length, 2);
  assert.equal(d.data.count, 8);
  assert.equal(d.data.truncated, true);
});
await t("任务字段：日期 / 状态 / 负责人 / 工作量 / 子项进度都在", async () => {
  const { data } = await call("tlt_tasks", { text: "逾期没做" });
  const x = data.tasks[0];
  assert.equal(x.due, D(-3));
  assert.equal(x.state, "late");
  assert.deepEqual(x.owners, ["甲"]);
  assert.equal(x.scope, "工作");
  assert.equal(x.wl, 30);
  assert.equal(x.pw, 2);
  assert.equal(x.pri, 3);
  assert.equal(x.steps.total, 2);
  assert.equal(x.steps.done, 1);
  assert.equal(x.hasNote, true);
  assert.equal(x.project, "交通核心算法研发");
  assert.equal(x.milestone, "车-一车一档");
});
await t("tlt_task：按 id 拿详情（备注 + 子项 + 日程）", async () => {
  const list = await call("tlt_tasks", { text: "在办" });
  const id = list.data.tasks[0].id;
  const { data } = await call("tlt_task", { id });
  assert.equal(data.found, true);
  assert.equal(data.title, "在办的活");
  assert.deepEqual(data.events, [{ date: D(-2), st: "09:00", en: "10:00", note: "记了一笔：先按 A 方案推进\n风险点：接口还没定" }]);
  const note = await call("tlt_tasks", { text: "逾期没做" });
  const d2 = (await call("tlt_task", { id: note.data.tasks[0].id })).data;
  assert.ok(d2.note.includes("先打了一版基线"), "备注要带上");
  assert.deepEqual(d2.steps.map((x) => x.done), [false, true]);
});
await t("tlt_task：按标题找 / 找不到就说没找到", async () => {
  const a = await call("tlt_task", { title: "在办的活" });
  assert.equal(a.data.found, true);
  const b = await call("tlt_task", { title: "不存在的活" });
  assert.equal(b.data.found, false);
});
await t("tlt_people：在职人员 + 在手量与逾期", async () => {
  const { data } = await call("tlt_people", {});
  const jia = data.find((x) => x.name === "甲");
  assert.equal(jia.role, "算法工程师");
  assert.equal(jia.capacity, 80);
  assert.equal(jia.openTasks, 3);
  assert.equal(jia.overdue, 1);
  assert.deepEqual(jia.skills, ["排程", "调度"]);
});
/* ---------------- 排期（[plan::]）与「那天要做什么」 ---------------- */
/* 换一份夹具：三个日期是三件事——🛫 开工、📅 截止、[plan::] 排期。
   工具每次调用都从 plugin.store 现取，所以换库只需要换 plugin.store。 */
function fixture2() {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/排期样例.md"] = `# 排期样例

## 一摊子活

- [ ] 排到明天甲的活 📅 ${D(4)} [plan:: ${D(1)}] [st:: 09:00] [en:: 10:00]
- [ ] 排到明天乙的活 🛫 ${D(0)} 📅 ${D(6)} [plan:: ${D(1)}]
- [ ] 排到后天的活 📅 ${D(2)} [plan:: ${D(2)}]
- [ ] 明天到期的活 📅 ${D(1)}
- [ ] 明天开工的活 🛫 ${D(1)} 📅 ${D(8)}
- [ ] 明天还在开展的活 🛫 ${D(-3)} 📅 ${D(5)}
- [ ] 已经逾期的活 📅 ${D(-2)}
- [x] 明天做完的活 📅 ${D(1)} [done:: ${D(1)}]
- [ ] 晚点做的活 🛫 ${D(10)} 📅 ${D(12)}
- [ ] 还没排期的活 📅 ${D(3)}
`;
}
fixture2();
const { store: store2 } = await makeStore();
plugin.store = store2;

await t("tlt_overview：明天三个计数（截止 / 开工 / 排期）各归各", async () => {
  const { data } = await call("tlt_overview", {});
  assert.equal(data.tasks.dueTomorrow, 1, "明天截止 1 条");
  assert.equal(data.tasks.startingTomorrow, 1, "明天开工 1 条");
  assert.equal(data.tasks.scheduledTomorrow, 2, "排期明天 2 条");
});
await t("tlt_tasks：按排期筛（scheduledFrom / scheduledTo），没排期的不算", async () => {
  const byTo = await call("tlt_tasks", { scheduledTo: D(1) });
  assert.deepEqual(byTo.data.tasks.map((x) => x.title).sort(), ["排到明天乙的活", "排到明天甲的活"].sort());
  const byFrom = await call("tlt_tasks", { scheduledFrom: D(2) });
  assert.deepEqual(byFrom.data.tasks.map((x) => x.title), ["排到后天的活"]);
  const win = await call("tlt_tasks", { scheduledFrom: D(1), scheduledTo: D(2) });
  assert.deepEqual(win.data.tasks.map((x) => x.title).sort(), ["排到后天的活", "排到明天甲的活", "排到明天乙的活"].sort());
  assert.ok(!(await call("tlt_tasks", { scheduledFrom: D(0) })).data.tasks.some((x) => x.title === "还没排期的活"),
    "没排期的不该被排期区间捞进来");
});
await t("tlt_tasks：onDate＝那天要做什么（排期/到期/逾期/开展中，且不含已完成）", async () => {
  const { data } = await call("tlt_tasks", { onDate: D(1) });
  const got = data.tasks.map((x) => x.title).sort();
  assert.deepEqual(got, ["排到明天甲的活", "排到明天乙的活", "明天到期的活", "明天开工的活", "明天还在开展的活", "已经逾期的活"].sort());
  assert.ok(!got.includes("明天做完的活"), "已完成的不算「要做什么」");
  assert.ok(!got.includes("排到后天的活"), "后天才排的不该混进明天");
  assert.ok(!got.includes("晚点做的活"), "开工和截止都在后面的不该混进来");
});
await t("任务字段：排期日与计划时间段也在返回里", async () => {
  const { data } = await call("tlt_tasks", { scheduledTo: D(1), text: "甲" });
  const x = data.tasks[0];
  assert.equal(x.plan, D(1));
  assert.equal(x.st, "09:00");
  assert.equal(x.en, "10:00");
});

/* ---------------- 日程记录（TLT/logs）：tlt_schedule ---------------- */
function fixture3() {
  for (const k of Object.keys(fps.files)) delete fps.files[k];
  fps.files["TLT/tasks/交通核心算法研发.md"] = `# 交通核心算法研发

- [ ] 在办的活 🛫 ${D(-2)} 📅 ${D(5)}
`;
  fps.files["TLT/logs/2026-06.md"] = `## ${D(-5)}

- 09:00–10:00 周会：对齐排期 [proj:: 交通核心算法研发] [who:: [[甲]]]
  > 结论：先做 A
- 11:00–12:00 随手记的整理

## ${D(-2)}

- 14:00–15:30 湖南算法信科测试
  > 1. 评分要有区分度
  > 2. 冲突消解没出结果，待解决
- 16:00–17:00 在办的活 [todo:: TLT/tasks/交通核心算法研发.md] [who:: [[乙]]] [out:: [[测试报告]]]

## ${D(0)}

- 08:30–09:00 晨会 [who:: [[甲]], [[乙]]] [scope:: 工作]
`;
}
fixture3();
const { store: store3 } = await makeStore();
plugin.store = store3;

await t("tlt_schedule：默认全量、按日期+时间升序，未挂任务的记录也在", async () => {
  const { data } = await call("tlt_schedule", {});
  assert.equal(data.count, 5);
  assert.deepEqual(data.entries.map((x) => x.title), ["周会：对齐排期", "随手记的整理", "湖南算法信科测试", "在办的活", "晨会"]);
  const hn = data.entries.find((x) => x.title === "湖南算法信科测试");
  assert.equal(hn.taskFile, undefined, "没挂任务的记录要有，且不硬凑 taskFile");
});
await t("tlt_schedule：日期区间 / 某一天 / 项目 / 人员 / 关键词", async () => {
  const win = await call("tlt_schedule", { dateFrom: D(-2) });
  assert.equal(win.data.count, 3);
  const day = await call("tlt_schedule", { onDate: D(-2) });
  assert.deepEqual(day.data.entries.map((x) => x.title), ["湖南算法信科测试", "在办的活"]);
  const proj = await call("tlt_schedule", { project: "交通" });
  assert.deepEqual(proj.data.entries.map((x) => x.title).sort(), ["周会：对齐排期", "在办的活"].sort(), "记录自己没写 proj 时按它挂的任务归属");
  const who = await call("tlt_schedule", { owner: "甲" });
  assert.deepEqual(who.data.entries.map((x) => x.title).sort(), ["周会：对齐排期", "晨会"].sort());
  const kw = await call("tlt_schedule", { text: "湖南" });
  assert.equal(kw.data.count, 1);
});
await t("tlt_schedule：只看挂了 / 没挂任务的 + 正文与产出物", async () => {
  const off = await call("tlt_schedule", { linked: false });
  assert.deepEqual(off.data.entries.map((x) => x.title).sort(), ["周会：对齐排期", "湖南算法信科测试", "随手记的整理", "晨会"].sort());
  const on = await call("tlt_schedule", { linked: true });
  assert.deepEqual(on.data.entries.map((x) => x.title), ["在办的活"]);
  assert.deepEqual(on.data.entries[0].files, ["测试报告"]);
  assert.equal(on.data.entries[0].taskFile, "TLT/tasks/交通核心算法研发.md");
  const hn = (await call("tlt_schedule", { text: "湖南" })).data.entries[0];
  assert.equal(hn.note, "1. 评分要有区分度\n2. 冲突消解没出结果，待解决", "记录正文要原样多行带出");
  assert.equal(hn.st, "14:00");
  assert.equal(hn.en, "15:30");
  const week = (await call("tlt_schedule", { text: "周会" })).data.entries[0];
  assert.equal(week.note, "结论：先做 A");
  assert.deepEqual(week.owners, ["甲"]);
});

await t("停掉之后端口就断了", async () => {
  await srv.stop();
  assert.equal(srv.state.running, false);
  let refused = false;
  try { await fetch(base, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: "{}" }); }
  catch { refused = true; }
  assert.equal(refused, true, "stop 之后应该连不上");
});
await t("跑不了本地服务的环境（手机端）：起不来，但不抛错", async () => {
  const saved = dom.window.require;
  delete dom.window.require;                    // 模拟手机端：拿不到 require("http")
  const srv2 = new TLTMCPServer(plugin);
  const e2 = await srv2.start(28700, "local", TOKEN);
  assert.ok(e2, "应给出「跑不了」的说明");
  assert.ok(/桌面端|跑不了/.test(e2), `错误文案要讲明白：${e2}`);
  assert.equal(srv2.state.running, false);
  await srv2.stop();
  dom.window.require = saved;                   // 还原，后面的用例还要用
});
await t("并发起服（onload 自动起 + 立刻又点应用）：排队，不互相把状态清空", async () => {
  const inst = new TLTPlugin(makeApp(), { id: "tlt-timeline-things", version: "test" });
  inst.store = store;                              // 真插件、真 mcpApply：验的就是那段串行队列
  inst.settings = { ...store.settings, mcpEnabled: true, mcpToken: TOKEN, mcpPort: 28760, mcpBind: "local" };
  inst.saveSettings = async () => {};
  const [e1, e2] = await Promise.all([inst.mcpApply(true), inst.mcpApply(true)]);
  assert.equal(e1 + e2, "", `两次都不该报错：${e1} / ${e2}`);
  const st = inst.mcpState();
  assert.equal(st.running, true, "结束后应该有服务在跑");
  assert.match(st.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
  const r = await fetch(st.url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) });
  assert.equal(r.status, 200, "排队之后端口真的在听");
  await inst.mcp.stop();
});

await t("令牌生成：两把不一样、长度够", () => {
  const a = newMcpToken(), b = newMcpToken();
  assert.notEqual(a, b);
  assert.match(a, /^[0-9a-f]{48}$/);
});

console.log(lines.join("\n"));
console.log(`\nMCP：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
