import { MarkdownPostProcessorContext, Notice } from "obsidian";
import type TLTPlugin from "../main";
import { Task, todayISO, addDays, taskState, monthRangeOf } from "../data";
import { t as T } from "../i18n";
import { el, TaskModal } from "./modals";

/**
 * 日记里的 TLT 块：把「今天要做什么」直接渲染进日记，勾选写回 TLT 的任务文件。
 *
 *   ```tlt-daily
 *   date: auto        # auto = 用文件名里的日期（补记历史日记也对）
 *                     # 2026-10-29（或 20261029）= 某一天
 *                     # 202611（或 2026-11）= 整月：写成月份就是月窗口，days 不再需要（写了也忽略）
 *   overdue: true     # 把过期未完成的单列一组
 *   wip: true         # 再多一组「进行中」：已经开始（🛫 已到）还没做完的（不写 days 时不设上限）
 *   mine: true        # wip 开着时生效：整块只留我名下的（要先在设置里填「我是谁」）
 *   tree: true        # 展开任务的子步骤，点子步骤也能勾
 *   who: true         # 显示负责人
 *   scope: all        # all | work | personal
 *   days: 3           # 看几天（不写＝只看这天）：3＝从这天起三天（「今日待做」变成「接下来 3 天」）
 *                     #   注意：这个窗口只管**还没开工**的；已经开工的（🛫 已到）只要没做完就会列出来，
 *                     #   哪怕 📅 还在很久以后——"开展中"就该看得见（用户 2026-11-23）
 *                     #   月模式下不需要 days（整月窗口由 date 决定），写了忽略
 *   ```
 *
 * 不依赖 Tasks / Dataview 插件：数据来自 TLT 自己的 store，勾选走 store.toggleTask / setStepDone。
 */
export interface DailyOptions {
  /** "auto" = 按文件名里的日期；YYYY-MM-DD = 某一天；YYYY-MM = 整月 */
  date: string;
  /** date 是月份 → 整月窗口（「本月待做 / 本月完成」那几组） */
  month: boolean;
  overdue: boolean;
  /** 再看一组「进行中」：🛫 已到、但还没到期（或没设截止）的未完成任务 */
  wip: boolean;
  tree: boolean;
  who: boolean;
  scope: "all" | "work" | "personal";
  /** 只在 wip: true 时生效：开了「进行中」那一组时，只列我名下的（需要设置里先填「我是谁」） */
  mine: boolean;
  /** 看几天：不写（0）＝只看这天（「进行中」不设上限，回到原行为）；N≥2＝从这天起 N 天。月模式下忽略 */
  days: number;
}

/** date 的三种写法（顺序不能反：先认 8 位的一天，再认 6 位的月份） */
export function parseDateOption(val: string): { date: string; month: boolean } {
  const c = val.replace(/[-/.\s]/g, "");
  if (/^\d{4}(0[1-9]|1[0-2])(0[1-9]|1\d|2\d|3[01])$/.test(c)) return { date: `${c.slice(0, 4)}-${c.slice(4, 6)}-${c.slice(6, 8)}`, month: false };
  if (/^\d{4}(0[1-9]|1[0-2])$/.test(c)) return { date: `${c.slice(0, 4)}-${c.slice(4, 6)}`, month: true };
  return { date: "auto", month: false };
}

export function parseDailyOptions(source: string): DailyOptions {
  const o: DailyOptions = { date: "auto", month: false, overdue: true, wip: false, tree: true, who: true, scope: "all", mine: true, days: 0 };
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const m = /^([a-zA-Z]+)\s*[:：]\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim().replace(/^["']|["']$/g, "");
    if (key === "date") {
      const p = parseDateOption(val);
      o.date = p.date; o.month = p.month;
    }
    else if (key === "overdue") o.overdue = val !== "false" && val !== "no";
    else if (key === "wip" || key === "inprogress") o.wip = val !== "false" && val !== "no";
    else if (key === "tree") o.tree = val !== "false" && val !== "no";
    else if (key === "who") o.who = val !== "false" && val !== "no";
    else if (key === "scope") o.scope = val === "work" || val === "personal" ? val : "all";
    else if (key === "mine") o.mine = val !== "false" && val !== "no";
    else if (key === "days" || key === "span") {
      const n = Number(val);
      o.days = Number.isFinite(n) && n >= 2 ? Math.min(30, Math.floor(n)) : 0;
    }
  }
  return o;
}

/** 文件名里的 8 位日期 → 那天；否则今天（和用户原来的日记约定一致：补记历史日记按文件名算） */
export function dateFromPath(path: string): string {
  const base = (path.split("/").pop() ?? "").replace(/\.md$/, "");
  const digits = base.replace(/\D/g, "");
  if (digits.length >= 8) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  return todayISO();
}

const isPersonal = (t: Task) => t.scope === "个人";        // 只看 [scope::]，不猜 tags

/**
 * 选出要展示的任务。
 *
 * 三种窗口都用同一套规则，只换 `[from, to]`：
 *   · 日模式（默认）      from = to = 那天
 *   · 日模式 + days: N    from = 那天，to = 那天 + N - 1
 *   · 月模式（date 写月份）from = 月初，to = 月末
 *
 * 各组的含义（对窗口而言）：
 *   overdue  未完成且 📅 在窗口之前
 *   todo     未完成且 📅 落在窗口内
 *   planned  未完成、没 📅，但 🛫 落在窗口内（"计划在窗口里开工"）
 *   wip      未完成、🛫 ≤ 窗口末尾，且（📅 在窗口之后 或 没 📅 且 🛫 在窗口之前）
 *            —— 也就是"开着但不在窗口内到期"的那些，即"顺手在办的活"
 *   farDue / loose：wip 里"📅 在窗口之后"和"没 📅"的两档，窗口模式下合并进主组用
 *   done     完成时间（[done::]，不看 📅）落在窗口内
 */
function pick(tasks: Task[], o: DailyOptions, date: string, mineName = "") {
  const scopeOk = (t: Task) =>
    o.scope === "all" || (o.scope === "personal" ? isPersonal(t) : !isPersonal(t));
  // mine：wip 开着才生效（用户口径），生效时**整块**只看我名下的（未分派不算）
  const filterAllMine = o.wip && o.mine && !!mineName;
  // mine：wip 开着才生效（用户口径），生效时整块（含已完成）只看我名下的
  const pool = tasks.filter((t) => t.kind !== "log" && scopeOk(t)
    && (!filterAllMine || t.owners.includes(mineName)));
  const from = date;
  const to = o.month ? monthRangeOf(date.slice(0, 7)).end : (o.days >= 2 ? addDays(date, o.days - 1) : date);   // 窗口右端（含）
  const windowed = o.month || o.days >= 2;
  const inWin = (d: string) => d >= from && d <= to;

  const overdue = pool.filter((t) => !t.done && t.due && t.due < from);
  const todo = pool.filter((t) => !t.done && t.due && inWin(t.due));
  // 「进行中」：已经开始（🛫 ≤ 窗口末）、还没做完、且不在窗口内到期。
  // 已经出现的两组不要重复列：📅 落在窗口内的在「待做」，🛫 在窗口内的无截止任务在「计划做」。
  const wipAll = pool.filter((t) => !t.done && !!t.start && t.start <= to);
  const wip = wipAll.filter((t) => (t.due ? t.due > to : t.start < from));
  const loose = wipAll.filter((t) => !t.due && t.start < from);
  const farDue = wipAll.filter((t) => !!t.due && t.due > to);
  const planned = pool.filter((t) => !t.done && !t.due && !!t.start && inWin(t.start));
  // 「已完成」只看**真实的完成时间**（`[done:: 日期]`），不做任何"按截止日"的近似。
  // 那天到期、后来才勾掉的任务，会出现在**它真正被勾掉的那天**的日记里。
  const done = pool.filter((t) => t.done && !!t.doneAt && inWin(t.doneAt));
  const rank = (a: Task, b: Task) =>
    (a.due || "9999").localeCompare(b.due || "9999") || b.pri - a.pri || (b.est || 0) - (a.est || 0);
  return {
    windowed,
    from,
    to,
    overdue: overdue.sort(rank),
    wip: wip.sort(rank),
    planned: planned.sort(rank),
    todo: todo.sort(rank),
    done: done.sort((a, b) => (a.doneAt || "").localeCompare(b.doneAt || "")),
    loose,
    farDue,
  };
}

/** 渲染一个 tlt-daily 块（导出出来是为了能在测试里直接调） */
export function renderDaily(plugin: TLTPlugin, host: HTMLElement, source: string, path: string) {
  host.empty();
  const box = el("div", "tlt-daily");
  host.appendChild(box);
  const store = plugin.store;
  if (!store || !store.loaded) {
    // 数据还没读完（冷启动常见）：先给一句提示，store 读完那一刻 refreshDailyBlocks() 会重画
    box.appendChild(el("div", "tlt-daily-warn", T("TLT 数据还没就绪，稍等或重开这篇笔记")));
    return;
  }
  const o = parseDailyOptions(source);
  // 月模式：date 存的是 "YYYY-MM"，窗口从月初算；日模式照旧（auto 走文件名里的 8 位日期）
  const date = o.month ? `${o.date}-01` : (o.date === "auto" ? dateFromPath(path) : o.date);
  const rng = o.month ? monthRangeOf(o.date) : { start: date, end: date };
  const g = pick(store.tasks, o, date, (store.settings.whoAmI ?? "").trim());
  // 状态竖条的参照日：日模式＝那天（补记历史日记也对）；月模式＝把"今天"夹进这个月
  // （当月＝今天；过去的月份＝月末，没做完的就该显示逾期；未来的月份＝月初，谁也还没逾期）
  const stateRef = o.month
    ? (todayISO() < rng.start ? rng.start : todayISO() > rng.end ? rng.end : todayISO())
    : date;

  const row = (t: Task, kind: "late" | "todo" | "done") => {
    const r = el("div", "tlt-daily-row" + (kind === "done" ? " done" : ""));
    if (kind !== "done") {                                       // 状态竖条：虚线＝未开始、实线＝进行中、红＝逾期、点线紫＝待排期
      const st = taskState(t, stateRef);
      const bar = el("i", "tlt-sbar " + st);
      bar.title = st === "todo" ? T("未开始") : st === "late" ? T("逾期") : st === "unscheduled" ? T("待排期") : T("进行中");
      r.appendChild(bar);
    }
    const cb = el("i", "tlt-daily-cb" + (t.done ? " on" : ""));
    // 在阅读视图里点代码块，Obsidian 会顺手切到源码——把事件按住，只做勾选
    const hold = (ev: Event) => { ev.preventDefault(); ev.stopPropagation(); };
    let busy = false;                                    // 防连点：一次只放一个写盘动作过去
    const doToggle = () => {
      if (busy) return;
      busy = true;
      void (async () => {
        try {
          const ok = await store.toggleTask(t);
          if (!ok) new Notice(T("没找到这条任务（文件可能刚被改过），重开这篇笔记再试一次"));
        } catch (e) {
          console.error("TLT: 勾选失败", e);
          new Notice(T("勾选没写进去，看看控制台里的报错"));
        } finally {
          busy = false;
          // 先重读数据再重画：日记块里的任务对象是自己那份，不重读的话重画还是旧状态
          void store.load().catch(() => undefined).then(() => plugin.refreshDailyBlocks());
        }
      })();
    };
    cb.addEventListener("mousedown", hold);
    cb.addEventListener("click", (ev) => { hold(ev); doToggle(); });
    r.appendChild(cb);
    // 只有勾选框能勾（用户明确要求）。
    // 注意：行上**不能**再挂 click 做 toggle——勾选框的点击会冒泡到行，一次点击翻两次，
    // 表现就是"点了没反应"（0.9.66 踩过）。行上只按住 mousedown，避免阅读视图顺手切源码。
    r.addEventListener("mousedown", hold);
    const body = el("div", "tlt-daily-b");
    const titleLine = el("div", "tlt-daily-trow");
    titleLine.appendChild(el("div", "tlt-daily-t", t.title));
    // 任务名后面一个笔：点它编辑（标题本身不响应点击，免得误触）
    const edit = el("button", "tlt-daily-edit", "📝");
    edit.title = T("编辑这条任务");
    edit.addEventListener("mousedown", hold);
    edit.addEventListener("click", (ev) => {
      hold(ev);
      new TaskModal(plugin.app, store, t, () => plugin.refreshDailyBlocks()).open();
    });
    titleLine.appendChild(edit);
    body.appendChild(titleLine);
    const bits: string[] = [`${t.project}${t.milestone ? " · " + t.milestone : ""}`];
    const dueIsToday = o.month ? t.due === todayISO() : t.due === date;
    if (t.due && kind !== "done") bits.push(dueIsToday ? T("今天到期") : T("截止 {d}", { d: t.due }));
    if (t.due && kind === "done") bits.push(T("截止 {d}", { d: t.due }));
    // 月模式下，完成的行要写清是哪天完成的（月视图里"什么时候做完的"才是重点）
    if (o.month && kind === "done" && t.doneAt) bits.push(T("完成 {d}", { d: t.doneAt }));
    if (t.est !== undefined) bits.push(`${t.est} ${T("人天")}`);
    if (t.pri >= 2) bits.push(t.pri >= 3 ? T("紧急") : T("高"));
    if (o.who && t.owners.length) bits.push(t.owners.join(T("、")));

    body.appendChild(el("div", "tlt-daily-m", bits.join(" · ")));
    if (o.tree && t.steps.length) {
      const steps = el("div", "tlt-daily-steps");
      t.steps.forEach((st, i) => {
        const sr = el("div", "tlt-daily-step" + (st.done ? " done" : ""));
        const sc = el("i", "tlt-daily-cb small" + (st.done ? " on" : ""));
        sc.addEventListener("mousedown", hold);
        sc.addEventListener("click", (ev) => {
          hold(ev);
          void (async () => {
            try { await store.setStepDone(t, i, !st.done); }
            catch (e) { console.error("TLT: 子项勾选失败", e); }
            finally { void store.load().catch(() => undefined).then(() => plugin.refreshDailyBlocks()); }
          })();
        });
        sr.append(sc, el("span", "", st.text));
        steps.appendChild(sr);
      });
      body.appendChild(steps);
    }
    r.appendChild(body);
    return r;
  };

  const section = (label: string, list: Task[], kind: "late" | "todo" | "done") => {
    if (!list.length) return;
    const h = el("div", "tlt-daily-h" + (kind === "late" ? " late" : ""));
    h.append(el("span", "", label), el("b", "", String(list.length)));
    box.appendChild(h);
    list.forEach((t) => box.appendChild(row(t, kind)));
  };

  // 月模式：块顶上写清这是哪个月（date 可以是写死的月份，不看文件名）
  if (o.month) {
    const y = o.date.slice(0, 4), mi = String(Number(o.date.slice(5, 7)));
    box.appendChild(el("div", "tlt-daily-month", T("{y} 年 {m} 月", { y, m: mi })));
  }

  const windowed = g.windowed;
  // 日 + days 窗口 + wip：合成一组（loose＝"没写 📅 但已开工"的），不再重复列「进行中」
  // （月模式不合并：整月待做就是待做，"挂在手上但本月不到期"的另起一组「进行中」）
  const mergedMode = windowed && !o.month && o.wip;
  const merged = mergedMode
    ? [...g.todo, ...g.farDue, ...g.loose].sort((a, b) =>
        (a.due || "9999").localeCompare(b.due || "9999") || b.pri - a.pri)
    : g.todo;
  if (o.overdue) section(T("逾期"), g.overdue, "late");
  section(o.month ? T("本月待做") : (windowed ? T("接下来 {n} 天", { n: o.days }) : T("今日待做")), merged, "todo");
  section(o.month ? T("本月计划做") : T("今天计划做"), g.planned, "todo");
  if (o.wip && !mergedMode) section(T("进行中"), g.wip, "todo");     // 没窗口（或月模式）时才单列进行中
  section(o.month ? T("本月完成") : T("今日已完成"), g.done, "done");

  // 这一段时间的日程记录（日历里"实际发生的事"）：统一排在任务下面，一行一条 bullet。
  // 数据就是 TLT/logs/<月>.md 里 `## 某天` 段落的那些行（解析成 kind === "log" 的记录）。
  // 月模式下跨天：按日期 + 时刻排，行首补一个 MM-DD。
  const logs = store.logs
    .filter((l) => l.due >= rng.start && l.due <= rng.end)
    .sort((a, b) => (a.due || "").localeCompare(b.due || "") || (a.st || "99:99").localeCompare(b.st || "99:99"));
  if (logs.length) {
    const h = el("div", "tlt-daily-h");
    h.append(el("span", "", T(o.month ? "本月日程" : "日程记录")), el("b", "", String(logs.length)));
    box.appendChild(h);
    const ul = el("ul", "tlt-daily-logs");
    logs.forEach((l) => {
      const li = el("li", "");
      if (o.month && l.due) li.appendChild(el("span", "tlt-daily-lt tlt-daily-ld", l.due.slice(5)));
      if (l.st) li.appendChild(el("span", "tlt-daily-lt", l.en ? `${l.st}–${l.en}` : l.st));
      li.appendChild(el("span", "tlt-daily-lb", l.title));
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }

  if ((!o.overdue || !g.overdue.length) && !merged.length && !g.planned.length && !g.done.length
      && !(o.wip && !mergedMode && g.wip.length) && !logs.length) {
    box.appendChild(el("div", "tlt-daily-empty", T(o.month ? "这个月没有待办，也没有记录" : "这天没有待办，也没有记录")));
  }
}

/**
 * 注册 `tlt-daily` 代码块。
 *
 * 注意两件事：
 *  ① 首次渲染**不能**因为 `host.isConnected === false` 就跳过——Obsidian 有时先在离屏片段里渲染、
 *     再挂到文档上；按 isConnected 提前返回会得到一个空块（实测就是这样"看不见事项"的）。
 *     所以只记「画过没有」，清理留到数据刷新那一轮。
 *  ② 渲染函数与宿主元素一起记，数据一变全部重画；宿主已经离线的（笔记关了）顺手摘掉，别攒内存。
 */
export function registerDailyBlocks(plugin: TLTPlugin) {
  plugin.registerMarkdownCodeBlockProcessor("tlt-daily", (source: string, host: HTMLElement, ctx: MarkdownPostProcessorContext) => {
    host.addClass("tlt-daily-host");                    // 自己打个记号，刷新时按它找人
    // 把"画这一块需要的东西"记在元素上：源码 + 所在笔记路径。
    // 重画时由**当前插件**自己重建渲染（见 TLTPlugin.drawDailyBlocks），不走旧闭包——
    // 编辑视图和阅读视图可能各有一份块，插件更新后旧闭包还指向旧 store，表现就是"一边更新了、另一边没更新"。
    const hostWithDaily = host as unknown as { __tltSrc?: string; __tltPath?: string; __tltDraw?: () => void };
    hostWithDaily.__tltSrc = source;
    hostWithDaily.__tltPath = ctx.sourcePath;
    const draw = () => renderDaily(plugin, host, source, ctx.sourcePath);
    hostWithDaily.__tltDraw = draw;
    draw();
  });
}
