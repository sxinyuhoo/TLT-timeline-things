import { t as T } from "../i18n";
import { ItemView, WorkspaceLeaf, Notice, TFile } from "obsidian";
import type TLTPlugin from "../main";
import { Store, DEFAULT_SETTINGS, SORT_KEYS, DEFAULT_SORT, SORT_DEFAULT_DIR, akaUnits, fitAka } from "../store";
import type { SortCfg, SortKey } from "../store";
import type { Idea } from "../data";
import {
  Task, Period, todayISO, addDays, noteGeneralText,
  hhmmToMin, minToHHMM, inPeriod, workloadBreakdown, staffWindowDays, D, parseIdeaText, ideaTags, ideaFilterTags, toggleMdCheckbox, floorToHalfHour, nowHalfHour, isPersonal, noteEntryText, taskState } from "../data";
import type { StaffDim } from "../data";
import { TaskModal, LogModal, QuickLogModal, QuickTaskModal, StaffModal, AddStaffModal, IdeaModal, TaskPeekModal, MilestonePeekModal, MilestoneModal, ProjectInfoModal, GoalModal, PromptModal, NoteEntryModal, popMenu, el, BlockWhenModal } from "./modals";
import { confirmArchiveProject, confirmDeleteTask, confirmRestoreProject } from "../archive";
import { buildOverviewBody } from "./overview";
import { ConfirmModal } from "./picker";
import { setSvgMarkup, svgIcon } from "./dom";
import { MarkdownRenderer } from "obsidian";
import { newProjectFlow, newMilestoneFlow } from "../actions";

export const VIEW_TYPE_WORKBENCH = "tlt-workbench";

/** 日历块的色相盘：低饱和、跟插件配色一路 */
const BLK_PALETTE = ["#5B6CFF", "#4FB59A", "#8B7CF6", "#D9A05F", "#D9755C", "#7C8BA1", "#B58BC4"];

const DAY_FROM = 0, DAY_TO = 24 * 60, HOUR_PX = 84;          // 时间轴＝全天 00:00–24:00（每小时 84px：30 分钟的块也有 42px，标题+时间放得下）
const DAY_END_WRITE = 23 * 60 + 59;
/** 周视图打开时默认居中的时刻（08:30）：早上到上午这一段最常看 */
const WEEK_FOCUS_MIN = 8 * 60 + 30;                            // 写进文件的最大结束时间（"24:00" 不是合法的 time 值）
/** 时间轴左边留给刻度、右边留边距（与 styles.css 里 .tlt-blk 的 left/right 保持一致） */
const GUTTER = 52, RIGHT_PAD = 8;
/** 周视图里一小时占多少像素（比日视图压得紧） */
const WEEK_HOUR = 64;                     // 周视图每小时多少像素（30 分钟的块＝32px，够放标题；一天放不下就内部滚）
const HOUR_css = () => WEEK_HOUR;

/**
 * 一个任务的日程块挂在哪一天：排期日 → 完成日（已完成）→ 截止日。
 * 排期日和截止日是两件事，这里只决定"画在哪天的日历上"。
 */
function dayOfBlock(t: Task): string {
  if (t.plan) return t.plan;
  if (t.done && t.doneAt) return t.doneAt;
  return t.due || "";
}
type TaskDim = "d" | "run" | "w" | "m" | "q" | "all";
type CalView = "d" | "w" | "m" | "y";
type SortScope = "project" | "milestone" | "task";
/** 排序口径的中文名（下拉菜单和按钮上都用它） */
function sortLabel(k: SortKey): string {
  return { name: T("名称"), created: T("创建时间"), due: T("截止时间"), progress: T("完成进度"), pri: T("优先级") }[k];
}
const weekday = (i: number) => [T("日"), T("一"), T("二"), T("三"), T("四"), T("五"), T("六")][i] || "";

/** ISO 周号（第几周） */
function isoWeek(isoDate: string): number {
  const d = D(isoDate);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** 把日期挪到所在周的第一天（周几开头由设置决定） */
function weekStartOf(isoDate: string, start: 0 | 1): string {
  const d = D(isoDate);
  const back = (d.getDay() - start + 7) % 7;
  return addDays(isoDate, -back);
}
/** 周的 7 天 */
function weekDays(isoDate: string, start: 0 | 1): string[] {
  const first = weekStartOf(isoDate, start);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}
/** 某个月的网格：从该月第一天所在周的第一天开始，铺满 6 行（月视图固定高度，不会跳） */
function monthGrid(isoDate: string, start: 0 | 1): string[] {
  const d = D(isoDate);
  const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  const gridStart = weekStartOf(first, start);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

/** 一块日程（计划块或记录块）——日/周/月/年四种视图共用同一份口径 */
interface CalBlock {
  /** plan＝任务自带时间的老式计划块；tevent＝挂在任务上的日程事件（方案C，存在 logs 里）；log＝纯记录 */
  kind: "plan" | "log" | "tevent";
  item: Task;
  /** tevent 专用：这条事件对应的任务（点开走任务详情；老式 plan 块的 item 本身就是任务） */
  task?: Task;
  /** tevent 专用：任务的完成日在这条事件之后 → 那天排了但没按期完成 */
  missed?: boolean;
  title: string;
  a: number;
  b: number;
  st?: string;
  en?: string;
  done: boolean;
}
/** 两个 ISO 日期相差几天（b - a）。候选 chip 里算"逾期 N 天"用（timeRail 里有自己那份局部实现，不动它） */
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
}

/**
 * 任务的状态竖条（2px，贴行最左缘）。只用"线"不用点（圆点已被子项/优先级/分组头占用）：
 *   逾期＝红实线 · 进行中＝蓝实线 · 未开始＝灰虚线 · 待排期＝紫点线（和组头同色） · 已完成不画
 */
function stateBarOf(t: Task): HTMLElement | null {
  const st = taskState(t);
  if (st === "done") return null;
  const bar = el("i", "tlt-sbar " + st);
  const word = st === "todo" ? T("未开始") : st === "late" ? T("逾期") : st === "unscheduled" ? T("待排期") : T("进行中");
  bar.title = word;
  return bar;
}
/** 状态词（给悬停提示用；没有状态可说的返回空串） */
function stateLabel(t: Task): string {
  const st = taskState(t);
  return st === "todo" ? T("未开始") : st === "late" ? T("逾期")
    : st === "unscheduled" ? T("待排期") : st === "running" ? T("进行中") : "";
}

/** 一组任务按状态切成"已开始 / 还没开始"；只有两种都有才返回（否则不用插分隔线） */
function taskRowSplit(list: Task[]): { started: Task[]; notStarted: Task[] } | null {
  const started: Task[] = [], notStarted: Task[] = [];
  list.forEach((t) => (taskState(t) === "todo" ? notStarted : started).push(t));
  return started.length && notStarted.length ? { started, notStarted } : null;
}

/** 任务行排序兜底：先开始日（早的在前、没写的垫底），再名称 */
const byStartThenName = (x: Task, y: Task) =>
  (x.start || "9999-99-99").localeCompare(y.start || "9999-99-99")
  || x.title.localeCompare(y.title, "zh");

const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
/** 粗略估宽（星图标签 9.5px 字号）：中文按 10px，其余按 5.8px */
const labelWidth = (s: string) => Array.from(s).reduce((w, ch) => w + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 10 : 5.8), 0);

/** 项目配色：星图扇形与侧栏色块共用，颜色一致才好认 */
const PROJ_COLORS = ["#5B6CFF", "#F0C24B", "#27C1A3", "#B57BFF", "#F2994A", "#FF7A9C", "#5FD6B4", "#7C8BA1"];

export class WorkbenchView extends ItemView {
  plugin: TLTPlugin;
  get store(): Store { return this.plugin.store; }

  /**
   * 视图有可能比插件的 store 先就绪（重启恢复标签页时会撞上），
   * 所以设置统一走这里：拿不到就用默认值，渲染绝不因此抛错。
   */
  private get cfg() { return (this.plugin as { store?: Store } | undefined)?.store?.settings ?? DEFAULT_SETTINGS; }
  /**
   * 「任务」页签角标的数量：**今天到期 + 逾期**（未完成、📅 ≤ 今天）。
   * 全局统计，不看任务页当前的筛选（角标是提醒，不是视图的一部分）。
   */
  private dueBadgeCount(): number {
    const today = todayISO();
    return this.store.tasks.filter((t) => t.kind === "task" && !t.done && !!t.due && t.due <= today).length;
  }

  /** 就地改「任务」页签上的角标（跨天时用：不整页重画，免得打断用户手上正在做的事） */
  private refreshTabBadge() {
    const tbtn = this.contentEl.querySelector<HTMLElement>('.tlt-tab[data-tab="month"]');
    if (!tbtn) return;
    const n = this.store.settings.taskBadge === false ? 0 : this.dueBadgeCount();
    const old = tbtn.querySelector<HTMLElement>(".tlt-tabnum");
    if (n <= 0) { old?.remove(); return; }
    const text = n > 99 ? "99+" : String(n);
    const tip = T("今天到期 + 逾期：{n} 条", { n });
    if (old) { old.textContent = text; old.title = tip; return; }
    const n2 = el("i", "tlt-tabnum", text);
    n2.title = tip;
    tbtn.appendChild(n2);
  }

  private tab = "today";
  private viewDate = todayISO();
  /** 日历的档位：日 / 周 / 月 / 年 */
  private calView: CalView = "d";
  private period: Period;
  private proj: string | null = null;
  private q = "";
  private expanded = new Set<string>();
  /* 节奏面板不再切图（条带/泳道已并入：跨度看星图、拥挤度看负载条） */
  private taskDim: TaskDim = "m";
  private showArchived = false;
  /** 日历时间轴滚到哪了（按日期记）：同一天重渲要保住，换天才自动定位 */
  private dayScroll: { day: string; top: number } | null = null;
  private renderedDay = "";
  /** 上一屏"确实画过周视图"的日期（重渲恢复位置要用，不能用日视图的 renderedDay 顶替） */
  private renderedWeek = "";
  /** 当前断点档位（见 measureTier） */
  private tier: "wide" | "mid" | "narrow" | "phone" = "wide";
  /** 用户在哪一档手动改过收栏（那一档就不再自动收） */
  private manualSide: string | null = null;
  private manualRail: string | null = null;
  /** 最后点过的里程碑：新建任务时默认落在它下面 */
  private msSel: { project: string; name: string } | null = null;
  private expandedSteps = new Set<string>();
  private get sideOff() { return !!this.cfg.sideCollapsed; }

  /* ---------------- 断点档位（宽 / 中 / 窄 / 手机） ----------------
   * 判断依据是**这个视图容器**有多宽，不是窗口——Obsidian 自己的左右侧栏占多少，只有容器知道。
   * 每档的默认收栏策略：中档收左栏、手机档全收（点左上角唤出抽屉）。
   * 用户在某一档手动展开过，那一档就不再自动收（不跟人抢）。
   */
  private measureTier(): "wide" | "mid" | "narrow" | "phone" {
    const w = this.contentEl.clientWidth || 1200;
    const mobile = activeDocument.body.classList.contains("is-mobile");
    if (w < 620) return "phone";
    if (mobile && w < 900) return "phone";
    if (w < 840) return "narrow";
    if (w < 1120) return "mid";
    return "wide";
  }

  /** 按当前宽度决定收栏策略；返回是否有变化（渲染开头调用，避免渲染完再改引起抖动） */
  private applyTier(): void {
    const t = this.measureTier();
    this.tier = t;
    this.contentEl.dataset.tier = t;
    // 只在真正的手机档自动收栏：桌面窗口开着侧栏时（约 900px）不该被收起来——
    const wantSideCollapsed = t === "phone";
    const wantRailCollapsed = t === "phone";
    if (this.manualSide !== t && !!this.cfg.sideCollapsed !== wantSideCollapsed) this.cfg.sideCollapsed = wantSideCollapsed;
    if (this.manualRail !== t && !!this.cfg.railCollapsed !== wantRailCollapsed) this.cfg.railCollapsed = wantRailCollapsed;
  }
  private get railOff() { return !!this.cfg.railCollapsed; }
  private taskTag: string | null = null;
  /** 人员视图的时间窗口：本月 / 下个月 / 全部 */
  private staffDim: StaffDim = "m";
  /** 月视图的看法：日程（月历网格，默认）/ 概览（读数与人员）。纯界面状态，不落盘。 */
  private monthMode: "grid" | "overview" = "grid";

  /** 概览面板点进来的快捷筛选（任务侧）：late 逾期 / noowner 未指派 / nodue 未排期 / urgent 紧急 */
  quick: "late" | "noowner" | "nodue" | "urgent" | "monthdue" | null = null;
  /** 概览面板点进来的快捷筛选（人员侧）：busy 饱和 / idle 空闲 */
  staffOnly: "busy" | "idle" | null = null;
  private starZoom = 1;
  private scrollToMin: number | null = null;
  /** 日历里"待居中到视口 42%"的时刻（分钟）；应用一次就清掉 */
  private focusPending: number | null = null;
  /** 「这天要做的」展开到哪一天（按日期记：换天就收回折叠） */
  private unsMoreFor = "";
  /** 分钟级心跳：日视图里"现在"那条线要自己走，不能等切视图才刷新 */
  private nowTimer: number | null = null;
  /** 上次心跳时认为是"今天"的那天，用来发现跨天 */
  private nowDay = "";
  /** 每 30 秒走一次：日视图（今天）里把"现在"那条线挪到当下的位置；跨天则整页重画 */
  private startNowTicker() {
    if (this.nowTimer !== null) return;
    this.nowDay = todayISO();
    this.nowTimer = window.setInterval(() => { this.tickNow(); }, 30_000);
  }

  /**
   * 跨天跟进：日历停在过去（尤其"旧的今天"）就滚到新的一天。
   *
   * 为什么单独抽出来：心跳可能根本没机会跑（电脑睡了一夜、或者当时不在日历页签上），
   * 那一次"跨天"就被吃掉了——表现就是用户报的"第二天打开 Obsidian，日历还停在昨天"。
   * 所以每次重画也查一次。
   */
  private followToday(day = todayISO()): boolean {
    const crossed = this.nowDay !== "" && day !== this.nowDay;
    this.nowDay = day;
    if (crossed && this.viewDate < day) { this.viewDate = day; return true; }
    return crossed;
  }

  /**
   * 心跳一次。`at` 只给测试用；正常走系统时间。
   * 只动"现在"那条线：不重画整个日历，也不会把用户正在看的滚动位置拽走。
   */
  tickNow(at?: Date) {
    const now = at ?? new Date();
    const nm = now.getHours() * 60 + now.getMinutes();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const crossed = this.followToday(day);      // 跨天了就把日历跟到今天（停在未来的不动）
    if (this.tab !== "today") {
      if (crossed) this.refreshTabBadge();      // 页签上的数量角标也归"今天"，就地更新（不整页重画）
      return;
    }
    if (crossed) {
      // 跨天了：日期条、"今天"高亮、"现在"线全都要重算
      void this.render();
      return;
    }
    if (this.calView !== "d" || this.viewDate !== day) return;
    const line = this.contentEl.querySelector<HTMLElement>(".tlt-now");
    if (!line) { void this.render(); return; }        // 刚进入 0:00–24:00 的可视区间，补一条
    line.style.top = `${((nm - DAY_FROM) / 60) * HOUR_PX}px`;
    const b = line.querySelector("b");
    if (b) b.setText(T("现在 {t}", { t: minToHHMM(nm) }));
  }

  /** "定位到现在"重试次数：容器还没真实高度时不能写 scrollTop，等它稳 */
  private focusTries = 0;
  /** 定位方式：false＝把目标时刻放到视口 42% 处（居中偏上）；true＝让目标时刻**贴着视口顶部** */
  private focusTop = false;
  /** 上一次自动居中的"视图+日期"，用来判断这次要不要重新居中 */
  private calFocusKey = "";
  /** 周视图同一天重渲时恢复的滚动位置（上一屏还是周视图才作数） */
  private weekScroll: { day: string; top: number } | null = null;
  /** 日历搜索跳转后要高亮的那个块（按标题找） */
  private flashTitle: string | null = null;
  private ideaTags: Set<string> = new Set();
  private starPan = { x: 0, y: 0 };

  constructor(leaf: WorkspaceLeaf, plugin: TLTPlugin) {
    super(leaf);
    this.plugin = plugin;
    this.period = plugin.settings.defaultPeriod;
  }

  getViewType() { return VIEW_TYPE_WORKBENCH; }
  getDisplayText() { return T("时间线工作台"); }
  getIcon() { return "tlt-timeline"; }

  /** 只在自己这个视图是活动叶子时生效；弹窗开着、或焦点在输入框里就交给它们自己处理 */
  private guardEscape(ev: KeyboardEvent) {
    if (ev.key !== "Escape") return;
    if (this.app.workspace.getActiveViewOfType(WorkbenchView) !== this) return;
    if (activeDocument.querySelector(".modal-container")) return;
    const ae = activeDocument.activeElement as HTMLElement | null;
    if (ae && this.contentEl.contains(ae) &&
      (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) {
      // 焦点在本视图的输入框里：Esc = 清掉搜索词并让出焦点（绝不把 Esc 让给 Obsidian 去切标签页）
      if (ae.instanceOf(HTMLInputElement) && ae.dataset.search === "1") {   // 就是上面那条搜索框
        if (this.q) { this.q = ""; ae.value = ""; ae.blur(); void this.render(); }
        else ae.blur();
      } else ae.blur();
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    this.contentEl.querySelectorAll<HTMLElement>(".tlt-pickpop:not(.tlt-hidden)")
      .forEach((pop) => pop.addClass("tlt-hidden"));
    ev.preventDefault();
    ev.stopPropagation();
  }

  private ro: ResizeObserver | null = null;
  private roRaf = 0;

  /** 视图区域尺寸一变（插件刚装完/刚更新、叶子刚开、拖分隔条）就重算高度并补做一次定位 */
  private onViewSized() {
    if (this.roRaf) return;                       // 一帧只做一次，避免和 fitCalendarHeight 互相触发
    this.roRaf = window.requestAnimationFrame(() => {
      this.roRaf = 0;
      try { this.fitCalendarHeight(); } catch { /* 布局还没稳，下一帧再说 */ }
      this.reapplyStoredScroll();     // fit 改高度可能把 scrollTop 夹小，补回用户上次的位置
      this.applyCalendarFocus();
    });
  }

  async onOpen() {
    // 本视图里按 Esc：先收掉自己的浮层，然后吃掉这个键——别让 Obsidian 把活动标签页切走
    this.registerDomEvent(window, "keydown", (ev) => this.guardEscape(ev), true);
    // 回到窗口（睡了一夜/切走又切回来）时立刻对一次表：跨天就马上跟到今天，不等下一次心跳
    this.registerDomEvent(window, "focus", () => { this.tickNow(); });
    this.registerDomEvent(activeDocument, "visibilitychange", () => { if (!activeDocument.hidden) this.tickNow(); });
    this.contentEl.addEventListener("click", (ev) => { void this.onClick(ev); });
    await this.ensureData();
    // 挂 ResizeObserver：视图从"没有尺寸"变成"有尺寸"的那一刻补做定位。
    // 只靠 setTimeout 重试不够——插件刚更新完，第一屏可能好几秒都没有真实高度。
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.onViewSized());
      this.ro.observe(this.contentEl);
    }
    await this.render();
    this.startNowTicker();                 // 打开就开心跳：日历上的"现在"要自己走
  }
  async onClose() {
    this.ro?.disconnect();
    this.ro = null;
    if (this.nowTimer !== null) { window.clearInterval(this.nowTimer); this.nowTimer = null; }
    this.contentEl.empty();
  }

  async refresh() {
    await this.ensureData(true);
    await this.render();
    this.startNowTicker();
  }

  /**
   * 视图可能比插件先就绪（重启时 Obsidian 会恢复上次打开的标签页），
   * 那时 plugin.store 还不存在——这里一律宽容处理，绝不往外抛。
   */
  private async ensureData(force = false) {
    const s = (this.plugin as { store?: Store } | undefined)?.store;
    if (!s) return;
    try {
      if (force) await s.load(); else await s.ensureLoaded();
    } catch (e) {
      console.error(T("TLT: 载入数据失败"), e);
    }
  }

  /* ================= 渲染 ================= */

  async render() {
    this.followToday();     // 心跳错过（睡了一夜/不在日历页签）时，重画也要把日历跟到新的一天
    // 读盘还没完成就别重画：此刻 store 里的数组是清空状态，画出来就是"还没有项目 / 随手记 0"
    const st0 = (this.plugin as { store?: { loading?: boolean; tasks?: unknown[] } } | undefined)?.store;
    if (st0?.loading && !(st0.tasks || []).length) return;
    const root = this.contentEl;
    const prevScroll = root.querySelector<HTMLElement>(".tlt-work")?.scrollTop || 0;
    const prevSide = root.querySelector<HTMLElement>(".tlt-side-scroll")?.scrollTop || 0;
    const prevGrid = root.querySelector<HTMLElement>(".tlt-daygrid");
    // 上一屏还是日视图 → 记住它滚到哪；上一屏不是（月/周/任务…）→ 缓存作废，
    // 否则"很久以前那次日视图的 0"会在下一次打开日视图时把自动居中顶掉（用户报过）
    // 只在"真的滚过"或"容器确有高度"时才记：视图隐藏/还没布局时 clientHeight 是 0，
    // 这时抓到的是假值 0，记下来之后每次回来都会"恢复"到顶部（用户报的就是这个）。
    if (prevGrid && this.renderedDay && prevGrid.scrollTop > 4 && (prevGrid.clientHeight > 80 || prevGrid.scrollTop > 4)) {
      this.dayScroll = { day: this.renderedDay, top: prevGrid.scrollTop };
    } else if (!prevGrid) {
      this.dayScroll = null;      // 上一屏压根不在日视图 → 旧位置作废；还在日视图只是没量到高度 → 留着别丢
    }
    const prevWsc = root.querySelector<HTMLElement>(".tlt-wscroll");
    if (prevWsc && this.renderedWeek && (prevWsc.clientHeight > 80 || prevWsc.scrollTop > 4)) {
      this.weekScroll = { day: this.renderedWeek, top: prevWsc.scrollTop };
    } else if (!prevWsc) {
      this.weekScroll = null;
    }
    this.renderedWeek = "";
    // 输入框在 render 里会被重建，先记下焦点与光标位置，建完再还回去
    const ae = activeDocument.activeElement;
    const focusKey = ae?.instanceOf(HTMLInputElement) && ae.dataset.focuskey
      ? { key: ae.dataset.focuskey, start: ae.selectionStart ?? 0, end: ae.selectionEnd ?? 0 }
      : null;
    // 项目被改名/删掉后，筛选里留着的旧名字会让整屏空着——先清掉（用户报告过这个）
    const aliveProjects = this.store.projects();
    if (this.proj && !aliveProjects.includes(this.proj)) this.proj = null;
    if (this.msSel && !aliveProjects.includes(this.msSel.project)) this.msSel = null;
    const aliveMs = new Set(this.store.milestones().map((m) => m.name));
    [...this.expanded].forEach((k) => { if (!aliveMs.has(k)) this.expanded.delete(k); });

    this.applyTier();                     // 先按当前宽度定档，再画（画完再改会抖一下）
    root.empty();
    root.addClass("tlt-root");
    root.dataset.tier = this.tier;

    const app = el("div", "tlt");
    app.appendChild(this.sidebar());
    app.appendChild(this.main());
    root.appendChild(app);
    this.bindInputs(app);
    const work = app.querySelector<HTMLElement>(".tlt-work");
    if (work) work.scrollTop = prevScroll;
    const side = app.querySelector<HTMLElement>(".tlt-side-scroll");
    if (side) side.scrollTop = prevSide;

    if (focusKey) {
      const again = root.querySelector<HTMLInputElement>(`[data-focuskey="${focusKey.key}"]`);
      if (again) {
        again.focus();
        try { again.setSelectionRange(focusKey.start, focusKey.end); } catch { /* number 型 input 不支持 */ }
      }
    }

    // 日历时间轴：挂上 DOM 后（①恢复上次滚动位置 ②按真实视口高度校正格子高度与定位）
    const grid = root.querySelector<HTMLElement>(".tlt-daygrid");
    if (grid?.dataset.scrollTop) {
      grid.scrollTop = Number(grid.dataset.scrollTop) || 0;
      delete grid.dataset.scrollTop;
    }
    const wsc = root.querySelector<HTMLElement>(".tlt-wscroll");
    if (wsc?.dataset.scrollTop) {
      wsc.scrollTop = Number(wsc.dataset.scrollTop) || 0;
      delete wsc.dataset.scrollTop;
    }
    try { this.fitCalendarHeight(); } catch (e) { console.error("TLT: 日历高度校正失败", e); }
    this.reapplyStoredScroll();                                  // fit 改了高度，有时会把 scrollTop 清成 0，补回来
    window.setTimeout(() => { this.reapplyStoredScroll(); this.applyCalendarFocus(); }, 120);   // 等高度彻底稳了再对位置（40ms 时偶发还差一截）
  }

  /* ---------- 左栏 ---------- */

  /* ---------- 排序：项目 / 里程碑 / 任务各排各的 ---------- */

  private sortCfg(scope: SortScope): SortCfg {
    const k = scope === "project" ? "sortProjects" : scope === "milestone" ? "sortMilestones" : "sortTasks";
    const cfg = (this.cfg as unknown as Record<string, SortCfg | undefined>)[k];
    if (!cfg || !cfg.by || !SORT_KEYS[scope].includes(cfg.by)) return { ...DEFAULT_SORT };
    return cfg;
  }

  /**
   * 通用排序：名称走中文比较；数字（进度、优先级）按数值；取不到值的一律排最后；
   * 打平时按名称兜底，免得同值的时候顺序乱跳。
   */
  private sortBy<T>(scope: SortScope, items: T[], nameOf: (x: T) => string, keyOf: (x: T) => string | number | null): T[] {
    const { by, dir } = this.sortCfg(scope);
    if (by === "name") {
      return [...items].sort((x, y) => nameOf(x).localeCompare(nameOf(y), "zh") * dir);
    }
    return [...items].sort((x, y) => {
      const a = keyOf(x), b = keyOf(y);
      if (a === null && b === null) return nameOf(x).localeCompare(nameOf(y), "zh");
      if (a === null) return 1;                       // 没有值的永远垫底（不跟方向走）
      if (b === null) return -1;
      const c = typeof a === "number" && typeof b === "number"
        ? a - b
        : String(a).localeCompare(String(b));
      return c !== 0 ? c * dir : nameOf(x).localeCompare(nameOf(y), "zh");
    });
  }

  /** 一组任务里最早/最晚的那个日期（项目、里程碑用它的任务推算） */
  private edgeDate(list: Task[], pick: "created" | "due", min: boolean): string | null {
    const vals = list.map((t) => (pick === "created" ? t.created : t.due) || "").filter(Boolean).sort();
    if (!vals.length) return null;
    return min ? vals[0] : vals[vals.length - 1];
  }

  /** 进度：已完成 ÷ 全部（0–100，没任务算 null＝排最后） */
  private pctOf(list: Task[]): number | null {
    if (!list.length) return null;
    return Math.round((list.filter((t) => t.done).length / list.length) * 100);
  }

  private sortTasks(list: Task[]): Task[] {
    const cfg = this.sortCfg("task");
    // 「按截止时间」：截止日为主键，**同一个截止日里再按开始日**（早的开始在前、没开始日的垫底），
    // 最后按名称。只按名称兜底的话，同一天里的行看着像乱的（用户报过：左列 23/19/12/25/02 跳来跳去）。
    if (cfg.by === "due") {
      return [...list].sort((x, y) => {
        const a = x.due || null, b = y.due || null;
        if (a !== null && b !== null) {
          const c = String(a).localeCompare(String(b));
          if (c !== 0) return c * cfg.dir;
        } else if (a === null && b !== null) return 1;
        else if (a !== null && b === null) return -1;
        return byStartThenName(x, y);
      });
    }
    return this.sortBy("task", list, (t) => t.title, (t) => (
      cfg.by === "pri" ? t.pri
        : cfg.by === "created" ? (t.created || null)
        : null
    ));
  }

  private sortControl(scope: SortScope): HTMLElement {
    const btn = el("button", "tlt-btn tiny tlt-sortbtn");
    const { by, dir } = this.sortCfg(scope);
    btn.textContent = T("排序：{label} {dir}", { label: sortLabel(by), dir: dir === 1 ? "↑" : "↓" });
    btn.title = T("排序（只管这一栏）：点开选口径，再点同一个换方向");
    btn.dataset.sort = scope;
    btn.onclick = (ev) => { ev.stopPropagation(); this.sortMenu(btn, scope); };
    return btn;
  }

  /** 排序菜单：三类东西的候选口径不一样（项目能按进度/截止，任务只能按名称/优先级/创建） */
  private sortMenu(anchor: HTMLElement, scope: SortScope) {
    const { by, dir } = this.sortCfg(scope);
    const mark = (k: SortKey) => (by === k ? (dir === 1 ? " ↑" : " ↓") : "");
    const items = SORT_KEYS[scope].map((k) => ({
      label: sortLabel(k) + mark(k),
      onClick: () => void this.pickSort(scope, k),
    }));
    items.push({ label: T("反向排列"), onClick: () => void this.pickSort(scope, by, true) });
    popMenu(anchor, items, "right");
  }

  private async pickSort(scope: SortScope, by: SortKey, flip = false) {
    const cur = this.sortCfg(scope);
    const next: SortCfg = by === cur.by && !flip
      ? { by, dir: cur.dir === 1 ? -1 : 1 }          // 点同一个＝换方向
      : { by, dir: flip ? (cur.dir === 1 ? -1 : 1) : SORT_DEFAULT_DIR[by] };
    const k = scope === "project" ? "sortProjects" : scope === "milestone" ? "sortMilestones" : "sortTasks";
    (this.cfg as unknown as Record<string, SortCfg>)[k] = next;
    const p = this.plugin as unknown as { saveSettings?: () => Promise<void> };
    try { await p.saveSettings?.(); } catch { /* 存不下也不影响这次排序 */ }
    await this.render();
  }

  private sidebar(inDrawer = false): HTMLElement {
    const s = el("aside", inDrawer ? "tlt-side in-drawer" : "tlt-side");
    if (this.sideOff && !inDrawer) {
      s.addClass("off");
      const reopen = el("button", "tlt-fold-btn");
      const phone = this.tier === "phone";
      svgIcon(reopen, phone ? "menu" : "chev-r");
      reopen.title = phone ? T("打开项目与列表") : T("展开项目栏");
      reopen.onclick = () => {
        if (phone) this.openDrawer("side");
        else void this.setPanels({ sideCollapsed: false });
      };
      s.appendChild(reopen);
      return s;
    }
    const top = el("div", "tlt-brand");
    const dot = el("span", "tlt-mark");
    top.append(dot, el("b", "", "TLT"));
    const folder = el("span", "tlt-fold", "TLT/");
    folder.title = `${this.cfg.tasksFolder} · ${this.cfg.teamFolder}`;
    top.appendChild(folder);
    const fold = el("button", "tlt-fold-btn");
    svgIcon(fold, "chev-l");
    fold.title = T("收起项目栏");
    fold.onclick = () => { void this.setPanels({ sideCollapsed: true }); };
    top.appendChild(fold);
    s.appendChild(top);

    const scroll = el("div", "tlt-side-scroll");
    const shead = el("div", "tlt-shead tlt-shead-proj");
    shead.appendChild(el("span", "tlt-shead-t", T("项目 · 进度")));
    const acts = el("div", "tlt-shead-acts");
    const psort = el("button", "tlt-padd");
    svgIcon(psort, "updown", 13);
    psort.title = T("项目排序：名称 / 完成进度 / 创建时间 / 截止时间");
    psort.dataset.sortproj = "1";
    psort.onclick = (ev) => { ev.stopPropagation(); this.sidebarSortMenu(psort); };
    const padd = el("button", "tlt-padd");
    svgIcon(padd, "plus", 13);
    padd.title = T("新建项目");
    padd.dataset.newproj = "1";
    padd.onclick = () => newProjectFlow(this.app, this.store, () => this.render());
    acts.append(psort, padd);
    shead.appendChild(acts);
    scroll.appendChild(shead);
    const all = this.store.tasks;
    const projTasks = (name: string) => all.filter((t) => t.project === name);
    const projKey = (p2: string): string | number | null => {
      const list2 = projTasks(p2);
      const by = this.sortCfg("project").by;
      if (by === "progress") return this.pctOf(list2);
      if (by === "created") return this.edgeDate(list2, "created", true);
      if (by === "due") return this.edgeDate(list2, "due", false);
      return null;
    };
    const projects = this.sortBy("project", this.store.projects(), (p2) => p2, projKey)
      .sort((a, b) => Number(this.store.isPinned(b)) - Number(this.store.isPinned(a)));   // 置顶的永远在最上面
    if (!projects.length) {
      // 空态也得有入口，否则新库里根本没有"新建项目"可点
      const empty = el("div", "tlt-pempty");
      empty.appendChild(el("span", "", T("还没有项目")));
      const add = el("button", "tlt-btn tiny", T("＋ 新建项目"));
      add.dataset.newproj = "1";
      add.onclick = () => newProjectFlow(this.app, this.store, () => this.render());
      empty.appendChild(add);
      scroll.appendChild(empty);
    }
    // 头像框的宽度：**整列统一**（按最长关键词算，30–66px）——每个框各宽各的会让名字左缘参差；
    // 字号按关键词的"宽度单位"分档：中文 4–6 字、英文两个词都放得下，超长才会截（截了全称进 tooltip）。
    const akaOf = new Map<string, string>();
    const akaU = new Map<string, number>();
    projects.forEach((p) => {
      const a = fitAka(this.store.projectAka(p) || "·", 4.6);
      akaOf.set(p, a); akaU.set(p, akaUnits(a));
    });
    const maxU = Math.max(2, ...projects.map((p) => akaU.get(p) || 0));
    const avW = Math.max(30, Math.min(50, Math.round(13 + maxU * 9.2)));      // 上限 50：侧栏只有 232px，框再宽名字就没地方了
    const avFont = (u: number) => (u <= 1.3 ? 11.5 : u <= 2.4 ? 10.5 : u <= 3.6 ? 9.5 : 8.5);
    projects.forEach((p) => {
      const list = all.filter((t) => t.project === p);
      const pct = list.length ? Math.round((list.filter((t) => t.done).length / list.length) * 100) : 0;
      const pinned = this.store.isPinned(p);
      const card = el("div", "tlt-proj" + (this.proj === p ? " on" : "") + (pinned ? " pin" : ""));
      card.dataset.proj = p;
      card.setCssProps({ "--tlt-avw": avW + "px" });
      const row = el("div", "tlt-prow");
      // 头像＝项目色 + 关键词（frontmatter aka 或自动取，像飞书群头像那样先认头像）；
      // 外圈一圈细环表示完成度——数字退到 tooltip，行里只留名字与真正要紧的标记
      const doneCount = list.filter((t) => t.done).length;
      const av = el("span", "tlt-pav");
      av.setCssProps({ "--tlt-sw": this.projColor(p), "--tlt-pct": pct + "%" });
      const akaFull = this.store.projectAka(p) || "·";
      const akaShow = akaOf.get(p) || "·";
      const akaEl = el("b", "tlt-pav-k", akaShow);
      akaEl.setCssProps({ "--tlt-pafs": avFont(akaU.get(p) || 0) + "px" });
      av.appendChild(akaEl);
      av.title = (akaShow !== akaFull ? `${akaFull} · ` : "") + T("{p}% 完成（{d}/{n}）", { p: pct, d: doneCount, n: list.length });
      const nameEl = el("span", "tlt-pname", p);
      const pdesc = this.store.projectDesc(p);
      if (pdesc) nameEl.title = pdesc;
      else nameEl.title = p;
      row.append(av, nameEl, el("span", "tlt-ppct2", pct + "%"));      // 进度：环 + 数字（悬停还有明细）
      // 重点标记：逾期条数（有才出现，红点）
      const lateN = list.filter((t) => !t.done && t.due && t.due < todayISO()).length;
      if (lateN) {
        const late = el("span", "tlt-plate", String(lateN));
        late.title = T("{n} 条逾期", { n: lateN });
        row.appendChild(late);
      }
      // 名称边上的小笔：改名称 / 描述 / 简称（点卡片整体仍然是筛选）
      const edit = el("button", "tlt-pedit");
      svgIcon(edit, "pen", 12);
      edit.title = T("项目信息（名称 / 描述 / 简称）");
      edit.dataset.projedit = p;
      row.appendChild(edit);
      // 项目级动作：悬停出现「…」，右键也可以
      const more = el("button", "tlt-pmore");
      svgIcon(more, "dots", 13);
      more.title = T("新建里程碑 / 归档项目");
      more.dataset.projmenu = p;
      more.onclick = (ev) => { ev.stopPropagation(); this.projectMenu(more, p); };
      row.appendChild(more);
      card.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.projectMenu(card, p, { x: ev.clientX, y: ev.clientY });
      });
      card.appendChild(row);
      // 描述只给当前选中的那个项目显示一行（其他的挂在名字 tooltip 里）——少即是多
      if (pdesc && this.proj === p) card.appendChild(el("div", "tlt-pdesc", pdesc));
      scroll.appendChild(card);
    });
    // 已归档：和里程碑视图一样分组，默认收起
    const archived = this.store.archivedProjects();
    if (archived.length) {
      const head = el("div", "tlt-shead tlt-shead-arch");
      const caret = el("span", "tlt-caret");
      const paintCaret = () => { caret.empty(); svgIcon(caret, this.showArchived ? "chev-d" : "chev-r", 12); };
      paintCaret();
      head.append(caret, el("span", "", `${T("已归档")} · ${archived.length}`));
      const listBox = el("div", "tlt-archlist");
      if (!this.showArchived) listBox.addClass("tlt-hidden");
      head.onclick = () => {
        this.showArchived = !this.showArchived;
        listBox.toggleClass("tlt-hidden", !this.showArchived);
        paintCaret();
      };
      scroll.append(head, listBox);
      {
        archived.forEach((f) => {
          const card = el("div", "tlt-proj arch");
          card.dataset.archproj = f.path;
          const row = el("div", "tlt-prow");
          const avA = el("span", "tlt-pav arch");
          card.setCssProps({ "--tlt-avw": avW + "px" });
          avA.appendChild(el("b", "tlt-pav-k", fitAka(this.store.projectAka(f.basename) || "·", 4.6)));
          row.append(avA, el("span", "tlt-pname", f.basename));
          const more = el("button", "tlt-pmore");
          svgIcon(more, "dots", 13);
          more.title = T("还原 / 打开文件");
          more.onclick = (ev) => { ev.stopPropagation(); this.archivedMenu(more, f); };
          row.appendChild(more);
          const meta = el("div", "tlt-pmeta", `${this.cfg.tasksFolder.replace(/\/tasks$/, "")}/archive`);
          card.append(row, meta);
          card.addEventListener("contextmenu", (ev) => { ev.preventDefault(); this.archivedMenu(card, f, { x: ev.clientX, y: ev.clientY }); });
          card.addEventListener("click", (ev) => {
            if ((ev.target as HTMLElement).closest(".tlt-pmore")) return;
            this.openProjectFile(f);
          });
          listBox.appendChild(card);
        });
      }
    }

    const idea = this.store.ideas;
    const box = el("div", "tlt-ideabox");
    box.dataset.tab = "ideas";
    box.append(el("span", "", T("✦ 随手记")), el("b", "", String(idea.length)));
    const stale = idea.filter((i) => i.stage !== "已立项" && (Date.now() - D(i.at).getTime()) / 864e5 > 14).length;
    if (stale) box.append(el("span", "tlt-stale", T("{n} 条待回看", { n: stale })));
    scroll.appendChild(box);
    s.appendChild(scroll);

    // 底部进度：跟着当前选中的项目走（没选就是全库）
    const scope = this.proj ? all.filter((t) => t.project === this.proj) : all;
    const done = scope.filter((t) => t.done).length;
    const foot = el("div", "tlt-sfoot");
    const footLine = el("span", "", T("完成 {a}/{b}", { a: done, b: scope.length }));
    footLine.title = this.proj ? T("当前项目的完成情况（点侧栏顶部的项目名回到全部）") : T("全部任务的完成情况");
    foot.appendChild(footLine);
    s.appendChild(foot);
    return s;
  }

  /* ---------- 主区 ---------- */

  private main(): HTMLElement {
    const m = el("main", "tlt-main");
    const top = el("div", "tlt-top");
    // 手机档：两栏全收起，改由顶栏这两个按钮唤出抽屉
    const mSide = el("button", "tlt-btn tlt-icobtn tlt-phone-only");
    mSide.dataset.drawer = "side";
    mSide.title = T("项目与列表");
    svgIcon(mSide, "menu", 15);
    top.appendChild(mSide);

    const crumbs = el("div", "tlt-crumbs");
    const who = this.proj
      ? el("b", "tlt-crumb-proj", this.proj)
      : el("b", "", T("全部工作"));
    if (this.proj) {
      who.dataset.projclear = "1";
      who.title = T("只看这一个项目，点击回到全部");
    }
    crumbs.appendChild(who);
    if (this.tier !== "phone") {          // 手机档只留项目名，页签名让位给标题宽度
      crumbs.append(el("span", "tlt-sep", "/"), el("span", "", this.tabName()));
      if (this.proj) crumbs.appendChild(el("span", "tlt-hint2", T("已按项目筛选")));
    }
    top.appendChild(crumbs);
    top.appendChild(el("div", "tlt-spacer"));

    const search = el("div", "tlt-search");
    const input = el("input");
    input.placeholder = { today: T("搜索任务 / 记录"), month: T("搜索任务"), ms: T("搜索里程碑"), staff: T("搜索人员"), ideas: T("搜索随手记"), draw: "" }[this.tab] || T("搜索");
    input.value = this.q;
    input.dataset.search = "1";
    input.dataset.focuskey = "search";
    search.appendChild(input);
    // 日历页签：搜索不筛时间轴，而是在搜索框下面弹结果（点了跳过去，并把那个块闪两下）
    if (this.tab === "today") {
      const hits = this.calSearchHits();
      if (hits.length || this.q.trim()) {
        const pop = el("div", "tlt-csearch");
        if (!hits.length) pop.appendChild(el("div", "tlt-csearch-empty", T("没有匹配的日程")));
        hits.slice(0, 12).forEach((h) => {
          // 用 div 不用 button：Obsidian 给 button 定了固定高度（约 30px），两行内容会被切掉
          const row = el("div", "tlt-csearch-i");
          row.setAttribute("role", "button");
          row.tabIndex = 0;
          row.dataset.calgoto = `${h.day}|${h.title}`;
          row.append(
            el("span", "tlt-csearch-n", h.title),                                  // 第一行：任务名
            el("span", "tlt-csearch-m",                                            // 第二行：日期 · 时间（灰、小）
              `${h.day.slice(5)} · ${h.st ? `${h.st}${h.en ? "–" + h.en : ""}` : T("全天")}`),
          );
          pop.appendChild(row);
        });
        if (hits.length > 12) pop.appendChild(el("div", "tlt-csearch-empty", T("还有 {n} 条，再打几个字缩小范围", { n: hits.length - 12 })));
        search.appendChild(pop);
      }
    }
    top.appendChild(search);

    // 手机档：节奏条整块收起来，星图改从这里用全屏浮层看
    const starBtn = el("button", "tlt-btn tlt-icobtn tlt-phone-only");
    starBtn.dataset.star = "1";
    starBtn.title = T("星图");
    svgIcon(starBtn, "spark", 14);
    top.appendChild(starBtn);
    const theme = el("button", "tlt-btn tlt-theme-btn", this.plugin.isLight() ? "☾" : "☀");
    theme.dataset.tltTheme = "1";
    theme.title = T("切换明暗");
    theme.onclick = (ev) => { ev.stopPropagation(); this.plugin.toggleTheme(); };
    const add = el("button", "tlt-btn pri lg tlt-newbtn", T("＋ 新建"));
    add.dataset.newtask = "1";
    top.append(theme, add);
    m.appendChild(top);

    const tabs = el("div", "tlt-tabs");
    // 「任务」页签上的数量角标：像消息提醒一样标出"今天到期 + 逾期"的未完成条数（设置里可关，默认开）
    const badgeN = this.store.settings.taskBadge === false ? 0 : this.dueBadgeCount();
    [["today", T("日历")], ["goals", T("目标")], ["ms", T("里程碑")], ["month", T("任务")], ["staff", T("人员")], ["ideas", T("随手记")], ["draw", T("随手画")]].forEach(([k, label]) => {
      const b = el("button", "tlt-tab" + (this.tab === k ? " on" : ""), T(label));
      b.dataset.tab = k;
      if (k === "month" && badgeN > 0) {
        const n = el("i", "tlt-tabnum", badgeN > 99 ? "99+" : String(badgeN));
        n.title = T("今天到期 + 逾期：{n} 条", { n: badgeN });
        b.appendChild(n);
      }
      tabs.appendChild(b);
    });
    m.appendChild(tabs);

    const work = el("div", "tlt-work");
    if (this.tab === "today") {
      if (this.calView === "d") work.appendChild(this.paneToday());
      else if (this.calView === "w") work.appendChild(this.paneCalWeek());
      else if (this.calView === "m") work.appendChild(this.paneCalMonth());
      else work.appendChild(this.paneCalYear());
    }
    if (this.tab === "month") work.appendChild(this.paneMonth());
    if (this.tab === "goals") work.appendChild(this.paneGoals());
    if (this.tab === "staff") work.appendChild(this.paneStaff());
    if (this.tab === "ideas") work.appendChild(this.paneIdeas());
    if (this.tab === "ms") work.appendChild(this.paneMilestones());
    if (this.tab === "draw") work.appendChild(this.paneDraw());
    m.appendChild(work);
    return m;
  }

  private tabName() {
    const names: Record<string, string> = { today: T("日历"), month: T("任务"), ms: T("里程碑"), goals: T("目标"), staff: T("人员"), ideas: T("随手记"), draw: T("随手画") };
    return names[this.tab] ? T(names[this.tab]) : "";
  }

  /* ---------- 日历 ---------- */

  /** 项目色：与侧栏色块、星图扇形保持一致 */
  projColor(name: string): string {
    const list = this.store.projects();
    const i = list.indexOf(name);
    return PROJ_COLORS[(i < 0 ? 0 : i) % PROJ_COLORS.length];
  }

  private tasksForDay(k: string) {
    return this.store.tasks
      .filter((t) => !this.proj || t.project === this.proj)          // 侧栏选中的项目
      .filter((t) => t.due === k || (t.start && t.due && t.start <= k && t.due >= k));
  }

  private paneToday(): HTMLElement {
    const p = el("div", "tlt-pane");
    const sel = this.viewDate;


    // 7 天条
    const strip = el("div", "tlt-strip");
    for (let i = -3; i <= 3; i++) {
      const k = addDays(sel, i);
      const cell = el("div", "tlt-ds" + (k === sel ? " sel" : "") + (k === todayISO() ? " today" : ""));
      cell.dataset.day = k;
      cell.append(el("span", "tlt-dw", weekday(D(k).getDay())), el("span", "tlt-dn", String(D(k).getDate())));
      const b = el("span", "tlt-db" + (this.tasksForDay(k).length ? " on" : ""));
      cell.appendChild(b);
      strip.appendChild(cell);
    }
    // 节奏在上：档位切换 + 日期导航 + 7 天条
    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());
    p.appendChild(strip);

    // 时间轴 + 右栏
    const wrap = el("div", "tlt-daywrap");
    const grid = el("div", "tlt-daygrid");
    grid.dataset.slotgrid = "1";
    grid.addEventListener("scroll", () => {
      if (grid.scrollTop <= 4) return;                 // 0（含被容器夹回去的 0）不算"用户滚过"
      this.dayScroll = { day: this.viewDate, top: grid.scrollTop };
    }, { passive: true });
    const inner = el("div", "tlt-dayinner");
    inner.style.height = `${((DAY_TO - DAY_FROM) / 60) * HOUR_PX}px`;
    for (let mnt = DAY_FROM; mnt < DAY_TO; mnt += 60) {
      const h = el("div", "tlt-hour");
      h.style.top = `${((mnt - DAY_FROM) / 60) * HOUR_PX}px`;
      h.appendChild(el("span", "", minToHHMM(mnt)));
      inner.appendChild(h);
    }
    const logs = this.logsOn(sel);
    // 计划块：任务自己带了时间。完成的任务也留着它的计划块——勾完就"日程消失"会让人以为记录丢了
    // 计划块挂在哪天，按优先级：排期日（[plan::]）→ 完成日（已完成）→ 截止日。
    // 排期日和截止日**是两回事**：排期说"打算哪天做"，截止说"最晚什么时候交"，
    // 所以「排进时间表」只写排期日，不动截止日。
    const plans = this.store.tasks.filter((t) => t.st && dayOfBlock(t) === sel)
      .map((t) => {
        const a = hhmmToMin(t.st) || DAY_FROM;
        const b = hhmmToMin(t.en) || a + 60;
        return { kind: "plan" as const, id: t.id, item: t, title: t.title, a, b,
          meta: `${t.st}–${t.en} · ${t.done ? T("已完成") : T("计划")}${t.wl ? " · " + t.wl + "%" : ""}`,
          done: t.done };
      });
    const tEvents: { kind: "tevent"; id: string; item: Task; task?: Task; title: string; a: number; b: number; meta: string; done: boolean; missed: boolean }[] = [];
    const recs: { kind: "log"; id: string; item: Task; title: string; a: number; b: number; meta: string; done: boolean }[] = [];
    logs.forEach((l) => {
      const a = hhmmToMin(l.st) || DAY_FROM;
      const b = hhmmToMin(l.en) || a + 30;
      if (l.taskFile) {
        // 挂任务的事件：按"文件 + 标题（+行号线索）"找回任务；找不到就退化成一条普通记录（不报错、不丢内容）
        const t = this.store.taskForEvent(l);
        if (t) {
          const missed = t.done && !!t.doneAt && t.doneAt > l.due;
          tEvents.push({
            kind: "tevent", id: l.id, item: l, task: t, title: l.title, a, b,
            meta: `${l.st}–${l.en} · ${t.done ? (missed ? T("未按期完成") : T("已完成")) : T("计划")}${t.project ? " · " + t.project : ""}`,
            done: t.done, missed,
          });
          return;
        }
        // 同名多条又认不出来：照样挂这条日程，标成"待认领"，点它时列出来让用户选（别掉成纯记录、更别乱认）
        const cands = this.store.tasks.filter((x) => x.kind === "task" && x.file === l.taskFile && x.title === l.title);
        if (cands.length) {
          tEvents.push({
            kind: "tevent", id: l.id, item: l, task: undefined, title: l.title, a, b,
            meta: `${l.st}–${l.en} · ${T("同名 {n} 条待认领", { n: cands.length })}`,
            done: false, missed: false,
          });
          return;
        }
      }
      recs.push({ kind: "log", id: l.id, item: l, title: l.title, a, b,
        meta: `${l.st}–${l.en} · ${T("记录")}${l.project ? " · " + l.project : ""}`,
        done: false });
    });
    // 重叠的块并排（同一簇共用车道数），每块配一个稳定的色相
    const all = [...plans, ...tEvents, ...recs].sort((x, y) => x.a - y.a || x.b - y.b);
    const lay = this.laneLayout(all.map((x) => ({ a: x.a, b: x.b })));
    const usedHues = new Set<string>();
    all.forEach((x, i) => {
      const { lane, lanes } = lay[i];
      const blk = el("div", `tlt-blk ${x.kind === "tevent" ? "plan tevent" : x.kind}`
        + (x.done ? " done" : "") + (x.kind === "tevent" && x.missed ? " missed" : "")
        + (x.kind === "tevent" && !x.task ? " amb" : ""));
      if (x.kind === "plan") blk.dataset.task = x.id; else blk.dataset.log = x.id;   // tevent 也是改那行记录
      blk.style.top = `${((x.a - DAY_FROM) / 60) * HOUR_PX}px`;
      blk.style.height = `${Math.max(26, ((x.b - x.a) / 60) * HOUR_PX)}px`;
      if (lanes > 1) {
        // 并排：在"刻度右侧的可用区"里等分——左边 52px 留给时间刻度、右边 8px 留边距，
        // 不能按整条宽度算，否则第一栏会盖住刻度（这就是之前并排时块压住时间的原因）
        blk.style.left = `calc(${GUTTER}px + (100% - ${GUTTER + RIGHT_PAD}px) * ${(lane / lanes).toFixed(4)})`;
        blk.style.width = `calc((100% - ${GUTTER + RIGHT_PAD}px) / ${lanes} - 4px)`;
        blk.classList.add("tlt-blk-lane");
        if (lanes >= 3) blk.classList.add("tlt-blk-narrow");     // 特别窄的：标题给两行，副信息收起来
      }
      blk.style.setProperty("--hue", this.hueFor(x.id, usedHues));
      blk.title = `${x.title}\n${x.meta}`;
      const c = el("div", "tlt-blk-c");
      // 矮块（不到 34px，约 25 分钟以内）：只留标题，别把时间那行裁成半个字
      const hpx = ((x.b - x.a) / 60) * HOUR_PX;
      // 高度不够时把「时间」那行收掉，优先让日程名称看得见：
      //   <34px（约 25 分钟内）→ 只有 1 行标题；<56px（约 40 分钟）→ 两行标题、不显时间
      if (hpx < 34) c.addClass("tlt-blk-short");
      else if (hpx < 56) c.addClass("tlt-blk-tight");
      const titleEl = el("div", "tlt-blk-t", x.title);
      const srcTask = x.kind === "tevent" && x.task ? x.task : x.item;
      const noteText = srcTask.note || "";
      if (noteText) {                     // 有备注：标题后一个小记号，悬停优先看"这一天"的条目
        const pen = el("span", "tlt-blk-note", "✎");
        const day = x.kind === "tevent" ? (x.item.due || "") : (x.item.plan || "");
        const dayNote = day ? noteEntryText(noteText, day).trim() : "";
        pen.title = dayNote || noteGeneralText(noteText).split("\n")[0] || noteText.split("\n")[0];
        titleEl.appendChild(pen);
      }
      c.append(titleEl, el("div", "tlt-blk-m", x.meta));
      blk.appendChild(c);
      this.wireDrag(blk, c, {
        kind: x.kind, id: x.id, a: x.a, b: x.b,
        onMenu: (at) => this.blockMenu(x.kind, x.item, at),
      });
      inner.appendChild(blk);
    });
    if (sel === todayISO()) {
      const now = new Date();
      const nm = now.getHours() * 60 + now.getMinutes();
      if (nm > DAY_FROM && nm < DAY_TO) {
        const line = el("div", "tlt-now");
        line.style.top = `${((nm - DAY_FROM) / 60) * HOUR_PX}px`;
        line.appendChild(el("b", "", T("现在 {t}", { t: minToHHMM(nm) })));
        inner.appendChild(line);
      }
    }
    grid.appendChild(inner);
    wrap.appendChild(grid);

    // 右栏
    const side = el("div", "tlt-dayside");
    const allUns = this.unscheduled(sel);
    const CAP = 10;                                          // 一屏看完的"今天候选"，多的折叠
    const expanded = this.unsMoreFor === sel;
    const uns = expanded ? allUns : allUns.slice(0, CAP);
    const b1 = el("div", "tlt-box");
    const h1 = el("div", "tlt-box-h");
    h1.append(el("span", "", T("这天要做的")), el("span", "tlt-hint2", T("点一下排进时间表")));
    b1.appendChild(h1);
    // 过滤条：谁 + 工作/个人。给我的默认「我的 + 工作和个人」，这里就地切
    const st = this.store.settings;
    const me = (st.whoAmI ?? "").trim();
    const bar = el("div", "tlt-box-filters");
    ([["all", T("全部")], ["work", T("工作")], ["personal", T("个人")]] as const).forEach(([k, label]) => {
      const b = el("button", "tlt-mini" + ((st.dayScope ?? "all") === k ? " on" : ""), label);
      b.dataset.dayscope = k;
      bar.appendChild(b);
    });
    if (me) {
      // 「我的」是开关（只看我 / 不看人员），别和归属里的「全部」混成一个词
      bar.appendChild(el("span", "tlt-box-sep"));
      const mineOn = (st.dayWho ?? "me") === "me";
      const b = el("button", "tlt-mini" + (mineOn ? " on" : ""), T("我的"));
      b.dataset.daywho = mineOn ? "all" : "me";       // 点一下＝切到另一边
      b.title = mineOn ? T("只看我名下的，点一下看全部") : T("看全部，点一下只看我名下的");
      bar.appendChild(b);
    }
    if (allUns.length && allUns.length !== uns.length) {
      const hint = el("span", "tlt-box-more", T("已隐藏 {n} 条", { n: allUns.length - uns.length }));
      hint.title = T("共 {n} 条，超出的折叠起来了", { n: allUns.length });
      bar.appendChild(hint);
    }
    b1.appendChild(bar);
    if (allUns.length) {
      const chips = el("div", "tlt-chips");
      uns.forEach((t) => {
        const c = el("span", "tlt-chipq");
        c.dataset.sched = t.id;
        c.textContent = `${t.title}${t.wl ? " · " + t.wl + "%" : ""}`;
        const lateDays = t.due ? -dayDiff(todayISO(), t.due) : 0;    // 相对"今天"算，和任务视图同一个口径
        if (lateDays > 0) c.appendChild(el("span", "tlt-chip-late", " · " + T("逾期 {n} 天", { n: lateDays })));
        const segs = this.segsOn(sel, t);
        if (segs > 0) c.appendChild(el("span", "tlt-chip-seg", " · " + T("已排 {n} 段", { n: segs })));
        c.title = `${t.title}${stateLabel(t) ? " · " + stateLabel(t) : ""}`;   // 状态补充在悬停里，不占地方
        const sb = stateBarOf(t);            // 竖条要最后插：textContent 会把已挂上的子节点清掉
        if (sb) c.insertBefore(sb, c.firstChild);
        chips.appendChild(c);
      });
      b1.appendChild(chips);
      if (allUns.length > CAP) {
        const more = el("button", "tlt-box-morebtn");
        more.dataset.unsmore = "1";
        more.textContent = expanded ? T("收起") : T("还有 {n} 条…", { n: allUns.length - CAP });
        b1.appendChild(more);
      }
    } else b1.appendChild(el("div", "tlt-empty", T("都排上了")));
    side.appendChild(b1);

    const plan = plans.length + tEvents.length;      // 老式计划块 + 新式日程事件
    const b2 = el("div", "tlt-box");
    b2.appendChild(el("div", "tlt-box-h", T("这天 · 计划与实际")));
    [[T("计划"), plan], [T("记录"), logs.length]].forEach(([n, v]) => {
      const r = el("div", "tlt-sum");
      r.append(el("span", "tlt-sum-n", String(n)));
      const bar2 = el("span", "tlt-sum-b");
      const fill = el("i"); fill.style.width = `${Math.min(100, (Number(v) / 6) * 100)}%`;
      bar2.appendChild(fill);
      r.append(bar2, el("span", "tlt-sum-v", T("{n} 条", { n: v })));
      b2.appendChild(r);
    });
    side.appendChild(b2);
    wrap.appendChild(side);
    p.appendChild(wrap);

    // 时间轴定位：刚排期的任务 → 它的开始时间；同一天重渲 → 保住你滚到的位置；
    // 换了日子才自动定位（今天＝此刻前 1.5 小时，别的天＝9:00）
    const jump = this.scrollToMin;
    this.scrollToMin = null;
    const d0 = new Date();
    const nowMin = d0.getHours() * 60 + d0.getMinutes();
    // 定位口径：把要看的那个时刻放在**视口中间偏上**（0.42 处），不再顶在视口最上面
    // 真正的高度要等挂进 DOM 才知道，所以这里只记"要看的时刻"，由 fitWeekHeight 统一定位
    this.renderedDay = sel;
    if (jump !== null) { this.focusPending = jump; this.focusTop = false; }
    else if (this.dayScroll && this.dayScroll.day === sel && this.dayScroll.top > 4) {
      grid.dataset.scrollTop = String(Math.max(0, this.dayScroll.top));
      this.focusPending = null;                      // 同一天重渲：保住用户滚到的位置，别又居中回去
    } else {
      // 今天：把"现在"放到视口 42% 处；别的日子：让 **08:00 贴着顶部**（原来居中 9:00，实际从 6 点就开始了）
      const today = sel === todayISO();
      this.focusPending = today ? nowMin : 8 * 60;
      this.focusTop = !today;
    }
    return p;
  }

  private logsOn(k: string): Task[] {
    return this.store.logs.filter((l) => l.due === k).sort((a, b) => (hhmmToMin(a.st) || 0) - (hhmmToMin(b.st) || 0));
  }
  /** 这天给这条任务排了几段（日程事件 + 任务自带的计划块各算一段）：候选里的"已排 N 段"标记用 */
  private segsOn(k: string, t: Task): number {
    const fromLogs = this.store.logs.filter((l) => l.due === k && l.taskFile === t.file && l.title === t.title).length;
    const own = t.st && dayOfBlock(t) === k ? 1 : 0;
    return fromLogs + own;
  }

  /**
   * 「这天要做的」候选：当天截止的 + （span 模式下）已经开展中的。
   * 过滤口径（用户在 0.9.97 定的）：
   *  · 人员：设了「我是谁」且选了「我的」→ **只认显式 owner**（未分派的不算我的）；
   *  · 归属：默认「工作 + 个人」都看（这是"我一整天"的工作台，不是纯工作台），可在框头切；
   *  · 近期：span 模式下 📅 超过「这天 + N 天」的不进来（N 默认 7，可在设置里改，0=不设）；
   * 排序：今天截止/已逾期 → 📅 近 → 优先级高 → 🛫 近。
   */
  private unscheduled(k: string) {
    const st = this.store.settings;
    const span = st.dayTaskScope === "span";
    const me = (st.whoAmI ?? "").trim();
    const who = st.dayWho ?? "me";
    const scope = st.dayScope ?? "all";
    const days = Number(st.recentDays ?? 7);
    const limit = days > 0 ? addDays(k, days) : "";
    const inScope = (t: Task) => (scope === "all" ? true : scope === "personal" ? isPersonal(t) : !isPersonal(t));
    const mineOnly = !!me && who === "me";
    const rank = (t: Task) => (t.due === k ? 0 : t.due && t.due < k ? 1 : 2);
    return this.store.tasks
      .filter((t) => {
        if (t.done) return false;                    // 勾了完成才从"这天要做的"里消失
        // 排过的不再藏起来：它还是这天要做的活，**再点一下＝再排一段**（用户 2026-12-15：
        // 上午排过、下午接着做，以前它从候选里消失，只能自己手动再建块）
        if (!inScope(t)) return false;
        if (mineOnly && !t.owners.includes(me)) return false;
        // 候选有三条路（"这天要做的"＝这天能排的事）：
        //   ① 📅 ≤ 这天：逾期 / 当天到期的（用户 2026-11-23：逾期的不能消失）——两种口径都算；
        //   ② 开展中：🛫 ≤ 这天——"跨天任务每天都算"，**不受"看多远"限制**（用户 2026-11-26：
        //      新建的任务走了 🛫=今天、📅 排到窗口外，结果整个消失）；
        //   ③ 还没开工、但 📅 落在"看多远"窗口内——提前排得进。
        //   「看多远」现在只管 ③（以前它把 ② 也一起挡了）。
        const startedByK = !!t.start && t.start <= k;
        const withinWindow = (d: string) => !limit || d <= limit;
        const dueOk = (!!t.due && t.due <= k)
          || (span && !!t.due && startedByK)
          || (span && !!t.due && !!t.start && !startedByK && withinWindow(t.due));
        if (!dueOk) return false;
        return true;
      })
      .sort((a, b) =>
        rank(a) - rank(b)
        || (a.due || "9999").localeCompare(b.due || "9999")
        || b.pri - a.pri
        || (a.start || "9999").localeCompare(b.start || "9999")
        || a.title.localeCompare(b.title));
  }

  private rhythm(): HTMLElement {
    const wrap = el("div", "tlt-rhythm");
    const days: string[] = [];
    for (let i = -3; i <= 17; i++) days.push(addDays(todayISO(), i));
    const load = (k: string) => this.store.tasks.filter((t) => t.due && t.start ? t.start <= k && t.due >= k : t.due === k).length;
    const dueN = this.store.tasks.filter((t) => !t.done && t.due && t.due >= todayISO() && t.due <= days[days.length - 1]).length;
    const msN = this.store.milestones().filter((m) => m.tasks.some((t) => t.due && t.due >= todayISO())).length;
    let busy = days[0], bn = -1;
    days.forEach((k) => { const n = load(k); if (n > bn) { bn = n; busy = k; } });

    const head = el("div", "tlt-rhythm-h");
    head.append(el("span", "tlt-rhythm-t", T("节奏 · 21 天")));
    head.appendChild(el("span", "tlt-rhythm-s", T("{a} 个到期 · {b} 个里程碑 · 最挤 {c}（{d} 件）", { a: dueN, b: msN, c: `${D(busy).getMonth() + 1}/${D(busy).getDate()}`, d: bn })));
    head.appendChild(el("span", "tlt-spacer"));
    wrap.appendChild(head);

    // 图不再切换：左＝星图（项目×时间跨度），右＝21 天负载条（哪天挤）。两种信息并排看。
    const body = el("div", "tlt-rhythm-b");
    body.appendChild(this.starMap());
    body.appendChild(this.loadStrip(days, load));
    wrap.appendChild(body);
    return wrap;
  }

  /**
   * 21 天负载条：一天一列，柱高＝那天要做的活（跨天任务每天都算，和星图同一口径）。
   * 按周分组留缝；今天用强调色钉住；点一下跳去那天。
   * 标题行与星图同款（.tlt-chart-h），柱区与星图画布同高、页脚行同高——两张图左右对齐。
   */
  private loadStrip(days: string[], load: (k: string) => number): HTMLElement {
    const box = el("div", "tlt-load");
    const head = el("div", "tlt-chart-h");
    head.append(el("span", "tlt-chart-t", T("21 天负载")), el("span", "tlt-chart-s", T("柱高＝那天要做的活")));
    box.appendChild(head);
    const max = Math.max(1, ...days.map(load));
    const row = el("div", "tlt-load-row");
    const ticks = el("div", "tlt-load-ticks");
    days.forEach((k) => {
      const n = load(k);
      const dw = D(k).getDay();
      const col = el("span", "tlt-load-c"
        + (k === todayISO() ? " today" : "")
        + (dw === 1 ? " week0" : "")
        + (dw === 0 || dw === 6 ? " wk" : ""));
      col.dataset.day = k;                                    // 点一下＝跳去那天（复用 [data-day] 委托）
      const bar = el("i", "tlt-load-b");
      const lvl = !n ? "z0" : n >= max ? "z3" : n >= Math.max(1, Math.round(max / 2)) ? "z2" : "z1";
      bar.addClass("lvl-" + lvl);
      bar.style.height = `${!n ? 4 : 10 + Math.round((n / max) * 84)}%`;
      col.appendChild(bar);
      col.title = T("{k} · {n} 件", { k, n });
      row.appendChild(col);
      const tk = el("span", "tlt-load-k" + (dw === 1 ? " week0" : "") + (k === todayISO() ? " today" : ""));
      tk.textContent = k === todayISO() ? T("今") : dw === 1 ? k.slice(5).replace("-", "/") : "";
      ticks.appendChild(tk);
    });
    box.appendChild(row);
    box.appendChild(ticks);
    return box;
  }

  /** 极坐标时间线：半径=时间，扇区=项目，连线=同一个人 */
  private starMap(): HTMLElement {
    const box = el("div", "tlt-star-box");
    // 小标题行：和右边「21 天负载」同一套（标题 + 一句说明）——两张图各说各的，图例不再飘到中间
    const head = el("div", "tlt-chart-h");
    head.append(el("span", "tlt-chart-t", T("星图")),
      el("span", "tlt-chart-s", T("扇区＝项目 · 半径＝时间（一圈 7 天）· 滚轮缩放")));
    box.appendChild(head);
    const wrap = el("div", "tlt-star-wrap");
    const svg = createSvg("svg");
    svg.setAttribute("class", "tlt-star");
    let dw = 540, dh = 302;
    const paint = (w: number, h: number) => {
      dw = w; dh = h;                                   // 记下当前尺寸：滚轮缩放/拖动重画都按它
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      setSvgMarkup(svg, this.starBody(w, h));
    };
    const redraw = () => paint(dw, dh);
    // 先给一版；挂载后按容器真实尺寸重画——1 SVG 单位＝1 CSS 像素，
    // 画布高度由 CSS 给定（--tlt-chart-h），宽屏不会再被放大拉高
    paint(dw, dh);
    window.setTimeout(() => {
      const w = Math.round(wrap.clientWidth || 0) || dw;
      const h = Math.round(wrap.clientHeight || 0) || dh;
      paint(Math.max(280, w), Math.max(150, h));
    }, 0);
    wrap.appendChild(svg);
    box.appendChild(wrap);
    // 图例：挂在星图自己下面（横排一行、带顶线），和右边柱状图的刻度行同一高度
    const legend = el("div", "tlt-star-legend");
    legend.appendChild(el("span", "tlt-lg-k", T("图例")));
    const item = (mark: string, text: string) => {
      const r = el("div", "tlt-lg");
      const i = el("i", mark);
      r.append(i, el("span", "", text));
      legend.appendChild(r);
    };
    item("dot", T("任务：未完成"));
    item("dot done", T("任务：已完成"));
    item("dia", T("里程碑"));
    item("line", T("同一个人"));
    box.appendChild(legend);

    box.addEventListener("wheel", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = this.starZoom * (e.deltaY < 0 ? 1.12 : 0.89);
      this.starZoom = Math.max(0.6, Math.min(2.6, next));
      redraw();
    }, { passive: false });

    // 触摸屏没有滚轮 → 双指捏合缩放
    const pts = new Map<number, { x: number; y: number }>();
    let pinchStart = 0, pinchZoom = 1, pinching = false;
    const dist2 = () => {
      const v = Array.from(pts.values());
      return v.length < 2 ? 0 : Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
    };
    box.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch") return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { pinching = true; pinchStart = dist2(); pinchZoom = this.starZoom; }
    }, true);
    box.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinching && pinchStart > 8) {
        this.starZoom = Math.max(0.6, Math.min(2.6, pinchZoom * (dist2() / pinchStart)));
        redraw();
      }
    }, true);
    const endPt = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) { pinching = false; pinchStart = 0; }
    };
    box.addEventListener("pointerup", endPt, true);
    box.addEventListener("pointercancel", endPt, true);

    let dragging = false, sx = 0, sy = 0, px = 0, py = 0;
    svg.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("[data-peek],[data-mspeek]")) return;
      dragging = true; sx = e.clientX; sy = e.clientY; px = this.starPan.x; py = this.starPan.y;
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      if (pinching) return;          // 双指缩放时不要同时平移
      if (!dragging) return;
      this.starPan = { x: px + (e.clientX - sx), y: py + (e.clientY - sy) };
      redraw();
    });
    svg.addEventListener("pointerup", () => { dragging = false; });
    svg.addEventListener("pointercancel", () => { dragging = false; });
    return box;
  }

  /** 星图的 SVG 内容（随缩放/平移变化） */
  private starBody(W: number, H: number): string {
    const cx = W / 2 + this.starPan.x, cy = H / 2 + this.starPan.y;
    // 半径跟着画布走：留 36px 给两圈标签（外圈 R+26 + 字高）
    const R = Math.max(40, Math.min(W, H) / 2 - 36) * this.starZoom;
    const r0 = Math.max(18, R * 0.4);
    const FROM = -3, TO = 21;
    const tasks = this.store.tasks.filter((t) => t.due);
    // 全部项目都画：扇形数 = 项目数（之前只取前 8 个，项目多了会悄悄少画）
    const projects = Array.from(new Set(tasks.map((t) => t.project)))
      .sort((a, b) => Number(this.store.isPinned(b)) - Number(this.store.isPinned(a)));   // 置顶的项目排在前面
    const span = 360 / Math.max(1, projects.length);
    const at = (d: string) => {
      const diff = Math.round((D(d).getTime() - D(todayISO()).getTime()) / 864e5);
      const f = Math.max(0, Math.min(1, (diff - FROM) / (TO - FROM)));
      return r0 + f * (R - r0);
    };
    const pos: Record<string, [number, number]> = {};
    const byP: Record<string, Task[]> = {};
    tasks.forEach((t) => { if (t.due) (byP[t.project] = byP[t.project] || []).push(t); });

    let body = "";
    /** 标签占位框：两圈交错时用来判断会不会压住 */
    const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
    // 每个项目一块扇形底（颜色与侧栏色块一致），这样"哪块属于哪个项目"一眼可见
    projects.forEach((p, i) => {
      const a0 = ((-90 + i * span) * Math.PI) / 180;
      const a1 = ((-90 + (i + 1) * span) * Math.PI) / 180;
      const rr = R + 10;
      const x0 = cx + Math.cos(a0) * rr, y0 = cy + Math.sin(a0) * rr;
      const x1 = cx + Math.cos(a1) * rr, y1 = cy + Math.sin(a1) * rr;
      const list = byP[p] || [];
      const open = list.filter((t) => !t.done).length;
      body += `<path class="tlt-wedge" data-proj="${escapeXml(p)}" d="M${cx.toFixed(1)} ${cy.toFixed(1)} L${x0.toFixed(1)} ${y0.toFixed(1)} A${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z" fill="${this.projColor(p)}" opacity=".1"><title>${escapeXml(p)} · ${T("未完成")} ${open} / ${T("共")} ${list.length}</title></path>`;
    });
    [0, 7, 14, 21].forEach((d) => {
      const r = r0 + (d / 21) * (R - r0);
      body += `<circle class="tlt-ring" cx="${cx}" cy="${cy}" r="${r.toFixed(1)}"/>`;
      body += `<text class="tlt-rlab" x="${(cx + 3).toFixed(1)}" y="${(cy - r + 9).toFixed(1)}">${d === 0 ? T("今天") : "+" + d + " " + T("天")}</text>`;
    });
    projects.forEach((p, i) => {
      const a = ((-90 + i * span) * Math.PI) / 180;
      body += `<line class="tlt-spoke" x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * (R + 8)).toFixed(1)}" y2="${(cy + Math.sin(a) * (R + 8)).toFixed(1)}"/>`;
    });

    // 标签：两圈交错 + 先到先得。
    // 项目一多，同一圈的字会互相压住；撞到已放好的就往外挪一圈，两圈都放不下才不画
    //（不画也不丢信息：扇形上有 tooltip，左侧栏也列着全部项目）。
    // 摆放顺序按任务数从多到少——忙的项目优先拿到位置，被挤掉的总是小项目。
    // 长度不按「几个字」硬截，而是按画布还剩多少宽度截（外圈 R+26 到画布边，两头各留 6）：
    // 画布窄一点也放得下，不至于一截就贴到边。
    const avail = Math.max(36, Math.min(104, W / 2 - (R + 26) - 6));
    const fit = (p: string) => {
      if (labelWidth(p) <= avail) return p;
      const chars = Array.from(p);
      while (chars.length > 1 && labelWidth(chars.join("") + "…") > avail) chars.pop();
      return chars.join("") + "…";
    };
    const labelOrder = projects.map((p, i) => i).sort((a, b) => (byP[projects[b]] || []).length - (byP[projects[a]] || []).length);
    labelOrder.forEach((i) => {
      const p = projects[i];
      const am = ((-90 + (i + 0.5) * span) * Math.PI) / 180;
      const anchor = Math.abs(Math.cos(am)) < 0.3 ? "middle" : Math.cos(am) > 0 ? "start" : "end";
      const label = fit(p);
      const w = labelWidth(label);
      for (const ring of [R + 12, R + 26]) {
        const lx = cx + Math.cos(am) * ring, ly = cy + Math.sin(am) * ring;
        const x0 = anchor === "end" ? lx - w : anchor === "middle" ? lx - w / 2 : lx;
        const box = { x0: x0 - 3, x1: x0 + w + 3, y0: ly - 11, y1: ly + 5 };
        if (boxes.some((b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1))) continue;
        boxes.push(box);
        body += `<text class="tlt-plab" data-proj="${escapeXml(p)}" x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" fill="${this.projColor(p)}">${escapeXml(label)}<title>${escapeXml(p)}</title></text>`;
        break;
      }
    });

    projects.forEach((p, i) => {
      const list = (byP[p] || []).slice().sort((a, b) => (a.due || "").localeCompare(b.due || ""));
      list.forEach((t, j) => {
        const base = -90 + i * span;
        const off = list.length > 1 ? (j / (list.length - 1) - 0.5) * span * 0.62 : 0;
        const a = ((base + off) * Math.PI) / 180;
        const r = at(t.due);
        pos[t.id] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      });
    });

    const owners = Array.from(new Set(tasks.flatMap((t) => t.owners)));
    owners.forEach((o) => {
      const list = tasks.filter((t) => t.owners.includes(o) && t.due).sort((a, b) => (a.due || "").localeCompare(b.due || ""));
      if (list.length < 2) return;
      for (let i = 0; i < list.length - 1; i++) {
        const a = pos[list[i].id], b2 = pos[list[i + 1].id];
        if (!a || !b2) continue;
        body += `<path class="tlt-plink" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b2[0].toFixed(1)} ${b2[1].toFixed(1)}"/>`;
      }
    });

    tasks.forEach((t) => {
      const p = pos[t.id];
      if (!p) return;
      const r = (2.2 + Math.min(3, (t.est || 0) * 0.4)) * Math.max(0.85, this.starZoom);
      body += `<g class="tlt-node-g" data-peek="${t.id}">
        <circle class="tlt-hit" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(r + 7).toFixed(1)}"/>
        <circle class="tlt-node" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r.toFixed(1)}"
          fill="${t.done ? "var(--tlt-ink4)" : "var(--tlt-acc)"}" opacity="${t.done ? 0.45 : 0.9}"/>
        <title>${escapeXml(t.title)}</title></g>`;
    });

    this.store.milestones().forEach((m) => {
      const dues = m.tasks.map((t) => t.due).filter((d): d is string => !!d).sort();
      if (!dues.length) return;
      const i = projects.indexOf(m.project);
      if (i < 0) return;
      const a = ((-90 + i * span) * Math.PI) / 180;
      const r = at(dues[dues.length - 1]);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      body += `<g class="tlt-ms-g" data-mspeek="${escapeXml(m.project)}::${escapeXml(m.name)}">
        <rect class="tlt-hit" x="${(x - 8).toFixed(1)}" y="${(y - 8).toFixed(1)}" width="16" height="16"/>
        <rect class="tlt-ms-dia" x="${(x - 3.2).toFixed(1)}" y="${(y - 3.2).toFixed(1)}" width="6.4" height="6.4"
          transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>
        <title>${escapeXml(m.name)}</title></g>`;
    });
    return body;
  }

  /* ---------- 目标（方向） ---------- */

  /** 目标的颜色：按顺序取色（和项目配色同一盘，望过去能对得上） */
  goalColor(key: string): string {
    const i = this.store.goals.findIndex((g) => g.key.toLowerCase() === key.toLowerCase());
    return PROJ_COLORS[(i < 0 ? 0 : i) % PROJ_COLORS.length];
  }

  private paneGoals(): HTMLElement {
    const p = el("div", "tlt-pane");
    const head = el("div", "tlt-pageh");
    const h2 = el("h2", "tlt-pageh-t", T("目标"));
    head.append(h2);
    const addBtn = el("button", "tlt-btn pri tlt-goal-add", "＋ " + T("新建目标"));
    addBtn.onclick = () => new GoalModal(this.app, this.store, undefined, () => this.render()).open();
    head.appendChild(addBtn);
    p.appendChild(head);

    if (!this.store.goals.length) {
      // 空态只留一句话（「＋ 新建目标」标题旁边已经有了，下方不再重复一个框）
      p.appendChild(el("div", "tlt-goal-hint", T("主线方向：不知道下一步做什么的时候，先来这儿看一眼。")));
      return p;
    }

    const wrap = el("div", "tlt-goals");
    // 目标只是"提醒"：不挂任务、不算进度——一张卡就是一句话（关键词大字 + 名称 + 说明）
    this.store.goals.forEach((g, i) => {
      const card = el("div", "tlt-goal");
      card.setCssProps({ "--tlt-sw": this.goalColor(g.key) });
      const meta = el("div", "tlt-goal-meta");
      meta.append(
        el("span", "tlt-goal-no", String(i + 1).padStart(2, "0")),
        el("i", "tlt-goal-ml"),
      );
      card.appendChild(meta);
      card.appendChild(el("div", "tlt-goal-k", g.key));
      if (g.content) card.appendChild(el("p", "tlt-goal-d", g.content));

      const foot = el("div", "tlt-goal-foot");
      const editBtn = el("button", "tlt-btn tiny", T("编辑"));
      editBtn.onclick = (ev) => { ev.stopPropagation(); new GoalModal(this.app, this.store, g, () => this.render()).open(); };
      foot.appendChild(editBtn);
      card.appendChild(foot);
      wrap.appendChild(card);
    });
    p.appendChild(wrap);
    return p;
  }

  /* ---------- 年度盘点（年视图用） ---------- */

  /**
   * 年度盘点：以这一年为范围，把「做完了多少、哪个月最拼、哪个项目产出最多、
   * 哪些里程碑拿下了、记了多少」翻一遍。全部由库里的数据现算，不另存。
   */
  private yearReview(year: number): HTMLElement {
    const box = el("div", "tlt-review");
    const head = el("div", "tlt-pageh");
    head.append(
      el("h2", "tlt-pageh-t", T("年度盘点 · {y}", { y: year })),
      el("p", "tlt-pageh-s", T("以这一年为范围翻一遍：做完了多少、哪个月最拼、哪个项目产出最多。")),
    );
    box.appendChild(head);

    const all = this.store.tasks;
    const dueY = all.filter((t) => t.due && t.due.startsWith(`${year}-`));
    const doneOf = (t: Task) => (t.done ? (t.doneAt || t.due || "") : "");
    const doneY = all.filter((t) => t.done && doneOf(t).startsWith(`${year}-`));
    const rate = dueY.length ? Math.round((dueY.filter((t) => t.done).length / dueY.length) * 100) : 0;
    const perMonth = Array.from({ length: 12 }, (_, i) =>
      doneY.filter((t) => doneOf(t).slice(5, 7) === String(i + 1).padStart(2, "0")).length);
    const maxM = Math.max(1, ...perMonth);
    const totalDone = perMonth.reduce((a, b) => a + b, 0);
    const busyI = totalDone ? perMonth.indexOf(Math.max(...perMonth)) : -1;
    const byProj = new Map<string, number>();
    doneY.forEach((t) => byProj.set(t.project || T("未归属"), (byProj.get(t.project || T("未归属")) || 0) + 1));
    const topProj = [...byProj.entries()].sort((a, b) => b[1] - a[1])[0];
    const msDone = this.store.milestones().filter((m) => m.meta?.done);
    const logsY = this.store.logs.filter((l) => l.due && l.due.startsWith(`${year}-`)).length;
    const ideasY = this.store.ideas.filter((i) => (i.at || "").startsWith(`${year}-`)).length;

    const chap = (no: string, cat: string, big: string, desc: string) => {
      const c = el("div", "tlt-chap");
      const m = el("div", "tlt-chap-meta");
      m.append(el("span", "tlt-chap-no", no), el("i", "tlt-chap-ml"), el("span", "tlt-chap-cat", cat));
      c.appendChild(m);
      c.appendChild(el("div", "tlt-chap-big", big));
      c.appendChild(el("p", "tlt-chap-d", desc));
      return c;
    };
    const chaps = el("div", "tlt-chaps");
    chaps.appendChild(chap("01", T("完成"), T("{n} 件", { n: doneY.length }),
      dueY.length ? T("这一年到期 {n} 条，完成率 {p}%", { n: dueY.length, p: rate }) : T("这一年还没有到期的任务")));
    chaps.appendChild(chap("02", T("最拼的月"), busyI >= 0 ? T("{m} 月", { m: busyI + 1 }) : "—",
      busyI >= 0 ? T("这个月完成了 {n} 件", { n: perMonth[busyI] }) : T("还没有完成的任务")));
    chaps.appendChild(chap("03", T("产出最多"), topProj ? topProj[0] : "—",
      topProj ? T("这个项目完成了 {n} 件", { n: topProj[1] }) : T("暂无")));
    chaps.appendChild(chap("04", T("里程碑"), T("{a}/{b}", { a: msDone.length, b: this.store.milestones().length }),
      msDone.length ? T("拿下：{names}", { names: msDone.slice(0, 3).map((m) => m.name).join(" · ") }) : T("还没有标完成的里程碑")));
    chaps.appendChild(chap("05", T("记录与随想"), T("{n} 条", { n: logsY }),
      T("日历上记了 {a} 条记录 · 随手记写了 {b} 条", { a: logsY, b: ideasY })));
    box.appendChild(chaps);

    // 按月完成（12 根小柱，最拼的那根给强调色）
    const barsBox = el("div", "tlt-rv-barsbox");
    barsBox.appendChild(el("div", "tlt-rv-h", T("按月完成")));
    const bars = el("div", "tlt-rv-bars");
    perMonth.forEach((n, i) => {
      const col = el("div", "tlt-rv-b" + (i === busyI && n ? " busy" : ""));
      const bar = el("i");
      bar.style.height = `${n ? Math.max(6, Math.round((n / maxM) * 100)) : 3}%`;
      col.append(bar, el("span", "tlt-rv-l", String(i + 1)));
      col.title = T("{m} 月 · 完成 {n} 件", { m: i + 1, n });
      bars.appendChild(col);
    });
    barsBox.appendChild(bars);
    box.appendChild(barsBox);

    return box;
  }

  /* ---------- 本月 ---------- */

  private qChip(host: HTMLElement) {
    if (!this.q) return;
    const chip = el("button", "tlt-qchip", T("搜索：{q} ✕", { q: this.q }));
    chip.dataset.qclear = "1";
    chip.title = T("清掉搜索词");
    host.appendChild(chip);
  }

  private paneMonth(): HTMLElement {
    const p = el("div", "tlt-pane");
    const m = this.tasksInDim();
    // 任务页头分四行：维度标签 / 计数 / 归属与标签 / 维度与排序。
    // 挤一行放不下（用户报过）：两种筛选各自成行，计数也单独一行。
    const head = el("div", "tlt-pane-h tlt-task-head");
    const label = { d: T("今天"), run: T("开展中"), w: T("本周"), m: T("本月"), q: T("本季度"), all: T("全部") }[this.taskDim];
    const l1 = el("div", "tlt-th-l1");
    l1.appendChild(el("span", "tlt-th-dim", label));
    head.appendChild(l1);
    const counts = this.taskDim === "run"
      ? T("{a} 逾期 / {b} 进行中", { a: m.late.length, b: m.todo.length + m.pending.length })
      : T("{a} 逾期 / {b} 要做 / {c} 已完成 / {d} 未分配里程碑 / {e} 待排期 / {f} 更远",
          { a: m.late.length, b: m.todo.length, c: m.done.length, d: m.orphans.length, e: m.pending.length, f: (m.later ?? []).length });
    if (this.tier === "phone") {
      // 手机档：标签与计数并成一行（控制区已经占三行，省一行给列表）
      l1.appendChild(el("span", "tlt-th-cnt", " · " + counts));
    } else {
      const l2 = el("div", "tlt-th-l2");
      l2.appendChild(el("span", "", counts));
      head.appendChild(l2);
    }
    // 归属只看 [scope::]（工作也显式写）；没标的单独一档，标完就消失
    const inScope = this.store.tasks.filter((t) => t.kind === "task" && (!this.proj || t.project === this.proj));
    const realTags = Array.from(new Set(this.store.tasks.flatMap((t) => t.tags || [])))
      .filter((x) => x !== "工作" && x !== "个人");        // 工作/个人是归属，不是标签
    const scopes: string[] = ["工作", "个人"];
    if (inScope.some((t) => t.scope === "未标注")) scopes.push("未标注");
    const countOf = (v: string | null) => !v ? inScope.length
      : scopes.includes(v) ? inScope.filter((t) => t.scope === v).length
      : inScope.filter((t) => (t.tags || []).includes(v)).length;
    const tf = el("div", "tlt-seg tlt-tag-seg");
    const mkChip = (tv: string | null, label: string, tip?: string) => {
      const b = el("button", "tlt-seg-b" + (this.taskTag === tv ? " on" : ""), `${label} ${countOf(tv)}`);
      b.dataset.tag = tv ?? "";
      if (tip) b.title = tip;
      tf.appendChild(b);
    };
    mkChip(null, T("全部"));
    scopes.forEach((sc) => mkChip(sc, T(sc),
      sc === "工作" ? T("只看显式写了 [scope:: 工作] 的任务") : sc === "个人" ? T("只看显式写了 [scope:: 个人] 的任务")
        : T("还没有归属的任务（没写 [scope::]，旧任务见 tools/backfill-scope.mjs）")));
    realTags.forEach((tg) => mkChip(tg, tg));
    const l3 = el("div", "tlt-th-l3");
    l3.appendChild(tf);
    head.appendChild(l3);
    const seg = el("div", "tlt-seg tlt-tdim");     // 任务页自己的类名：人员页那套 .tlt-dim-seg 是 210px/9px，套这里会挤成一团
    ([["d", T("今天")], ["run", T("开展中")], ["w", T("本周")], ["m", T("本月")], ["q", T("本季度")], ["all", T("全部")]] as const).forEach(([k, t]) => {
      const b2 = el("button", "tlt-seg-b" + (this.taskDim === k ? " on" : ""), t);
      b2.dataset.dim = k;
      seg.appendChild(b2);
    });
    const l4 = el("div", "tlt-th-l4");
    l4.appendChild(seg);
    head.appendChild(l4);
    const l5 = el("div", "tlt-th-l5");
    l5.appendChild(this.sortControl("task"));
    head.appendChild(l5);
    p.appendChild(head);
    if (this.quick) {
      const f = el("div", "tlt-pane-h");
      const chip = el("button", "tlt-qs-filter",
        T("筛选中：{n}", { n: { late: T("逾期"), noowner: T("未指派"), nodue: T("未排期"), urgent: T("紧急"), monthdue: T("本月到期") }[this.quick] }) + "  ×");
      chip.dataset.qclear2 = "1";
      chip.title = T("点一下取消这个筛选");
      f.appendChild(chip);
      p.appendChild(f);
    }
    this.qChip(p);
    const selDesc = this.proj ? this.store.projectDesc(this.proj) : "";
    if (selDesc) p.appendChild(el("div", "tlt-pane-sub", selDesc));
    // 分组带稳定的 key（折叠记忆按这个共享；label 只是显示名）
    const groups: [string, string, Task[], string][] = this.taskDim === "run" ? [
      ["late", T("已逾期"), m.late, "#E5534B"],
      ["wip", T("进行中"), [...m.todo, ...m.pending], "#5B6CFF"],
    ] : [
      // 「逾期」是状态、不受维度限制，所以标签不带前缀；其余带「本月/本周」前缀
      ["late", T("逾期"), m.late, "#E5534B"],
      ["todo", T("{l}要做", { l: label }), m.todo, "#5B6CFF"],
      ["done", T("{l}已完成", { l: label }), m.done, "#4FB59A"],
      ["orphans", T("未分配里程碑"), m.orphans, "#E8B04B"],
      ["pending", T("待排期（未分配时间）"), m.pending, "#8B7CF6"],
    ];
    // 「更远」只在有维度的档位出现（维度=全部时它天然为空）
    if (this.taskDim !== "all") groups.push(["later", T("更远"), m.later ?? [], "#45B7C9"]);
    const openKeys = new Set(this.store.settings.taskGroupsOpen ?? []);
    // 从概览点筛选进来、或在任务页搜索时，自动展开有内容的组（否则点进来一片折叠，像坏了）；
    // 这只是"临时展开"，不写进记忆。
    const forceOpen = !!this.quick || !!this.q;
    groups.forEach(([key, name, list, color]) => {
      const g = el("div", "tlt-mgrp");
      const open = forceOpen || openKeys.has(key);
      const h = el("div", "tlt-mgh");
      h.dataset.grpk = key;
      const chev = el("span", "tlt-mgchev");
      svgIcon(chev, "chev-r", 11);
      const dot = el("span", "tlt-dot"); dot.style.background = color;
      h.append(chev, dot, el("span", "", name), el("span", "tlt-mgc", String(list.length)));
      const near = list.map((t) => t.due || "").filter(Boolean).sort()[0];
      if (near) {
        const nd = el("span", "tlt-mgnear", T("最近 {d}", { d: near.slice(5) }));
        h.appendChild(nd);
      }
      g.appendChild(h);
      const body = el("div", "tlt-mgrp-b");
      if (!open) g.addClass("shut");
      if (!list.length) body.appendChild(el("div", "tlt-empty", T("没有")));
      const shown = this.taskDim === "run"
        ? [...list].sort((x, y) => (x.due || "9999-99-99").localeCompare(y.due || "9999-99-99") || byStartThenName(x, y))
        : this.sortTasks(list);
      // 「要做」这一组里两种状态都有（已开始 / 还没开始）→ 中间插一条细分隔线，
      // 分隔线以上是已开始的、以下是还没开始的（两组各自仍按截止日排）
      const split = key === "todo" ? taskRowSplit(shown) : null;
      if (split) {
        split.started.forEach((t) => body.appendChild(this.taskRow(t)));
        const firstStart = split.notStarted.map((t) => t.start || "").filter(Boolean).sort()[0];
        body.appendChild(el("div", "tlt-sep",
          T("以下 {n} 条还没开始", { n: split.notStarted.length }) + (firstStart ? T("（{d} 起）", { d: firstStart.slice(5) }) : "")));
        split.notStarted.forEach((t) => body.appendChild(this.taskRow(t)));
      } else {
        shown.forEach((t) => body.appendChild(this.taskRow(t)));
      }
      g.appendChild(body);
      h.addEventListener("click", () => {
        const cur = new Set(this.store.settings.taskGroupsOpen ?? []);
        if (cur.has(key)) cur.delete(key); else cur.add(key);
        this.store.settings.taskGroupsOpen = [...cur];
        g.classList.toggle("shut");                       // 就地开合，不整页重画（免得滚动位置乱跳）
        const p = this.plugin as unknown as { saveUiState?: () => Promise<void> };
        void (async () => { try { await p.saveUiState?.(); } catch { /* 存不下不影响这次开合 */ } })();
      });
      p.appendChild(g);
    });
    return p;
  }

  /** 任务视图的维度：本周 / 本月 / 本季度 / 全部 */
  private tasksInDim() {
    const all = this.store.tasks.filter((t) => t.kind === "task")
      .filter((t) => !this.proj || t.project === this.proj)
      .filter((t) => !this.q || t.title.includes(this.q) || (t.project || "").includes(this.q) || (t.milestone || "").includes(this.q))
      .filter((t) => !this.taskTag ||
        (["工作", "个人", "未标注"].includes(this.taskTag) ? t.scope === this.taskTag : (t.tags || []).includes(this.taskTag)))
      // 概览面板点进来的那一下：真的按那一类筛，别只是换个页签
      .filter((t) => !this.quick
        || (this.quick === "late" ? !t.done && !!t.due && t.due < todayISO()
          : this.quick === "noowner" ? !t.done && !t.owners.length
          : this.quick === "nodue" ? !t.done && !t.due
          : this.quick === "monthdue" ? !t.done && !!t.due && t.due >= todayISO() && inPeriod(t.due, "m")
          : !t.done && (t.pri || 1) >= 3));
    const dim = this.taskDim;
    const period = (dim === "all" || dim === "run" ? "all" : dim) as Period;
    const inDim = (d?: string) => (dim === "all" ? true : dim === "d" ? d === todayISO() : !!d && inPeriod(d, period));
    const today = todayISO();
    // 「开展中」：没完成的、排过期的；只有截止日的也算（时间轨按今天起算）
    if (dim === "run") {
      const open = all.filter((t) => !t.done && (t.start || t.due) && (!t.start || t.start <= today));
      return {
        late: open.filter((t) => t.due && t.due < today),
        todo: open.filter((t) => t.due && t.due >= today),
        done: [],
        pending: open.filter((t) => !t.due),
      };
    }
    // 已完成的按"这个窗口里完成/到期的"算
    const doneIn = (t: Task) => (dim === "d" ? t.doneAt === today || t.due === today : inDim(t.due));
    const noDue = all.filter((t) => !t.done && !t.due);
    return {
      // 「逾期」不再受维度窗口限制：📅 过了就是逾期，哪怕是上个月的（用户 2026-11-26：
      // 未完成的活不该因为窗口而整个消失）
      late: all.filter((t) => !t.done && t.due && t.due < today),
      // 「要做」= 📅 落在当前窗口里的 + **已经开工的**（🛫 已到，哪怕 📅 在窗口之外）。
      // 用户 2026-11-26：今天新建的任务因为 📅 排到下个月，在"本月"视图里五个组一个都不沾、
      // 整个消失——已经开工的就是"现在的事"，不该被窗口挡住。还没开工、📅 又在窗口外的仍然不进（窗口挡它们）。
      todo: all.filter((t) => !t.done && t.due && t.due >= today
        && (inDim(t.due) || (!!t.start && t.start <= today))),
      done: all.filter((t) => t.done && doneIn(t)),
      // 没里程碑、也没排期：最容易掉地上的那一类，单独列一张清单（不和「待排期」重复）
      orphans: noDue.filter((t) => !t.milestone),
      pending: noDue.filter((t) => !!t.milestone),
      // 「更远」：📅 在窗口之外的未来活（还没到窗口里的）。单独一组收着，默认折叠；
      // 这样"未完成的活在任何维度下都看得见"。维度=全部时天然为空，就不画这一组。
      later: dim === "all" ? [] : all.filter((t) => !t.done && !!t.due && t.due >= today && !inDim(t.due)),
    };
  }

  /**
   * 子项进度环：只有带子项的任务才画；点一下就地展开子项。
   * 环里写百分比（不再只是悬停才看得到 3/7）——环＝活干完了多少，时间轨＝日历走了多少。
   */
  private stepRing(t: Task): HTMLElement {
    const total = t.steps.length;
    const done = t.steps.filter((x) => x.done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const ring = el("span", "tlt-stepring" + (t.done ? " all" : done === total ? " ready" : ""));
    ring.dataset.steps = t.id;
    ring.title = T("子项 {a}/{b}（{p}%）· 点一下展开", { a: done, b: total, p: pct });
    const R = 10.2, C = 2 * Math.PI * R, CX = 13;
    const svg = createSvg("svg");
    svg.setAttribute("viewBox", "0 0 26 26");
    svg.setAttribute("width", "26");
    svg.setAttribute("height", "26");
    const bg = createSvg("circle");
    bg.setAttribute("class", "tlt-sr-bg");
    bg.setAttribute("cx", String(CX)); bg.setAttribute("cy", String(CX)); bg.setAttribute("r", String(R));
    const fg = createSvg("circle");
    fg.setAttribute("class", "tlt-sr-fg");
    fg.setAttribute("cx", String(CX)); fg.setAttribute("cy", String(CX)); fg.setAttribute("r", String(R));
    fg.setAttribute("stroke-dasharray", String(C));
    fg.setAttribute("stroke-dashoffset", String(Math.max(0, C * (1 - pct / 100))));
    const txt = createSvg("text");
    txt.setAttribute("class", "tlt-sr-t");
    txt.setAttribute("x", String(CX)); txt.setAttribute("y", String(CX + 2.6));
    txt.setAttribute("text-anchor", "middle");
    txt.textContent = `${pct}%`;
    svg.append(bg, fg, txt);
    ring.appendChild(svg);
    return ring;
  }

  /**
   * 时间轨：开始 → 截止这条轴上，今天走到哪儿了。
   * 跟上面的环分工明确——环看"活干完了多少"，这条看"日历走了多少"。
   * 没填开始日期的按今天算起点（用户口径：只有截止日也算开展中）。
   * 开始、截止两个日期就住在这条轨道的两端，不再散在标签堆里。
   */
  private timeRail(t: Task): HTMLElement | null {
    const today = todayISO();
    const start = t.start || "";
    const due = t.due || "";
    if (!start && !due) return null;
    const DAY = 86400000;
    const days = (x: string, y: string) => Math.round((Date.parse(y) - Date.parse(x)) / DAY);
    const from = start || today;
    const box = el("span", "tlt-rail" + (t.done ? " done" : ""));
    box.appendChild(el("span", "tlt-rail-d", start ? start.slice(5) : T("今")));
    if (due) {
      const bar = el("span", "tlt-rail-bar");
      const a = Date.parse(from), b = Date.parse(due);
      const span = Math.max(1, b - a);
      const pct = Math.min(100, Math.max(0, Math.round(((Date.parse(today) - a) / span) * 100)));
      const fill = el("i");
      fill.style.width = pct + "%";
      bar.appendChild(fill);
      const now = el("span", "tlt-rail-now");
      now.style.left = pct + "%";
      bar.appendChild(now);
      box.appendChild(bar);
      box.appendChild(el("span", "tlt-rail-d", due.slice(5)));
    }
    const left = due ? days(today, due) : 0;
    const hasStart = !!start;
    let text: string, mod = "";
    if (t.done) {
      text = t.doneAt ? T("完成于 {d}", { d: t.doneAt.slice(5) }) : T("已完成");
    } else if (due && left < 0) {
      text = T("逾期 {n} 天", { n: -left }); mod = "late";
    } else if (due && left === 0) {
      text = T("今天到期"); mod = "warn";
    } else if (due && hasStart && start > today) {
      text = T("{n} 天后开始", { n: days(today, start) });
    } else if (due) {
      text = T("剩 {n} 天", { n: left });
    } else {
      text = T("进行中 · 第 {n} 天", { n: Math.max(1, days(start, today) + 1) });
    }
    box.appendChild(el("span", "tlt-rail-s" + (mod ? " " + mod : ""), text));
    box.title = due
      ? T("开始 {a} · 截止 {b} · 今天走了 {p}%", { a: start || T("（未填，按今天算）"), b: due, p: Math.min(100, Math.max(0, Math.round(((Date.parse(today) - Date.parse(from)) / Math.max(1, Date.parse(due) - Date.parse(from))) * 100))) })
      : T("开始 {a} · 没有截止", { a: start });
    return box;
  }

  private stepBlock(t: Task): HTMLElement {
    const box = el("div", "tlt-steps");
    t.steps.forEach((st, i) => {
      const row = el("div", "tlt-step" + (st.done ? " done" : ""));
      const cb = el("i", "tlt-scb" + (st.done ? " on" : ""));
      cb.dataset.step = `${t.id}|${i}`;
      const txt = el("span", "tlt-step-t", st.text);
      txt.dataset.steptext = `${t.id}|${i}`;
      txt.title = T("点一下改文字");
      const del = el("button", "tlt-step-del", "×");
      del.dataset.stepdel = `${t.id}|${i}`;
      del.title = T("删掉这条子项");
      row.append(cb, txt, del);
      box.appendChild(row);
    });
    const add = el("input", "tlt-step-add");
    add.dataset.stepadd = t.id;
    add.placeholder = T("加一条子项，回车");
    box.appendChild(add);
    return box;
  }

  /** 项目菜单：新建里程碑 / 归档项目 / 打开文件 */
  /** 侧栏窄，排序用一个小菜单（只排项目，跟里程碑/任务互不影响） */
  private sidebarSortMenu(anchor: HTMLElement) {
    this.sortMenu(anchor, "project");
  }

  private projectMenu(anchor: HTMLElement, p: string, at?: { x: number; y: number }) {
    const file = this.app.vault.getAbstractFileByPath(`${this.cfg.tasksFolder}/${p}.md`);
    popMenu(anchor, [
      { label: this.store.isPinned(p) ? T("取消置顶") : T("置顶项目"), onClick: () => { void (async () => {
        await this.store.setProjectPin(p, !this.store.isPinned(p));
        await this.store.load();
        await this.render();
      })(); } },
      { label: T("新建里程碑"), onClick: () => this.promptMilestone(p) },
      { label: T("归档项目"), onClick: () => { if (file instanceof TFile) confirmArchiveProject(this.app, this.store, file, () => this.render()); } },
      { label: T("打开项目文件"), onClick: () => {
        if (!(file instanceof TFile)) return;
        const leaf = this.app.workspace.getLeaf(true) as unknown as { openFile?: (f: TFile) => Promise<void> };
        if (leaf && typeof leaf.openFile === "function") void leaf.openFile(file);
        else new Notice(T("当前窗口不支持打开文件"));
      } },
    ], "right", at);
  }

  /** 已归档项目：还原 / 打开文件 */
  private archivedMenu(anchor: HTMLElement, f: TFile, at?: { x: number; y: number }) {
    popMenu(anchor, [
      { label: T("还原到开展中"), onClick: () => confirmRestoreProject(this.app, this.store, f, () => this.render()) },
      { label: T("打开项目文件"), onClick: () => this.openProjectFile(f) },
    ], "right", at);
  }

  private openProjectFile(f: TFile) {
    const leaf = this.app.workspace.getLeaf(true) as unknown as { openFile?: (x: TFile) => Promise<void> };
    if (leaf && typeof leaf.openFile === "function") void leaf.openFile(f);
    else new Notice(T("当前窗口不支持打开文件"));
  }

  /** 两侧栏折叠：写进设置（重开 Obsidian 也记得），然后重画 */
  /** 窄档/手机档：收起来的栏用**抽屉**唤出（不占版面、不挤压主区） */
  private openDrawer(kind: "side") {
    const root = this.contentEl;
    root.querySelector(".tlt-shade")?.remove();
    root.querySelector(".tlt-drawer")?.remove();
    const shade = el("div", "tlt-shade");
    const panel = el("div", "tlt-drawer");
    const head = el("div", "tlt-drawer-h");
    head.appendChild(el("b", "", T("项目与列表")));
    const x = el("button", "tlt-drawer-x");
    svgIcon(x, "close", 14);
    x.title = T("关闭");
    head.appendChild(x);
    panel.appendChild(head);
    const body = el("div", "tlt-drawer-b");
    // 抽屉里就是「项目与列表」那份侧栏（inDrawer 会跳过折叠态，永远画完整内容）
    body.appendChild(this.sidebar(true));
    panel.appendChild(body);
    const close = () => { shade.remove(); panel.remove(); };
    x.onclick = close;
    shade.onclick = close;
    root.append(shade, panel);
  }

  /** 手机档等：整块内容用全屏浮层看（星图这类"一屏大图"） */
  private openSheet(title: string, build: () => HTMLElement) {
    const root = this.contentEl;
    root.querySelector(".tlt-shade")?.remove();
    root.querySelector(".tlt-drawer")?.remove();
    const shade = el("div", "tlt-shade");
    const panel = el("div", "tlt-drawer sheet");
    const head = el("div", "tlt-drawer-h");
    head.appendChild(el("b", "", title));
    const x = el("button", "tlt-drawer-x");
    svgIcon(x, "close", 14);
    x.title = T("关闭");
    head.appendChild(x);
    panel.appendChild(head);
    const body = el("div", "tlt-drawer-b sheet-b");
    body.appendChild(build());
    panel.appendChild(body);
    const close = () => { shade.remove(); panel.remove(); };
    x.onclick = close;
    shade.onclick = close;
    root.append(shade, panel);
  }

  private async setPanels(patch: { sideCollapsed?: boolean; railCollapsed?: boolean }) {
    if (patch.sideCollapsed !== undefined) this.manualSide = this.tier;     // 记住：这一档别再自动收
    if (patch.railCollapsed !== undefined) this.manualRail = this.tier;
    Object.assign(this.cfg, patch);
    const p = this.plugin as unknown as { saveUiState?: () => Promise<void>; saveSettings?: () => Promise<void> };
    try { await (p.saveUiState ?? p.saveSettings)?.(); } catch { /* 存不下也不影响这次折叠 */ }
    await this.render();
  }

  /** 里程碑菜单：重命名 / 打开详情 / 展开收起 */
  private milestoneMenu(anchor: HTMLElement, m: { name: string; project: string; tasks: Task[] }, at?: { x: number; y: number }) {
    popMenu(anchor, [
      { label: T("编辑里程碑…"), onClick: () => this.promptRenameMilestone(m) },
      { label: T("打开详情"), onClick: () => new MilestonePeekModal(this.app, this.store, m, () => {
        this.tab = "ms"; this.proj = m.project; void this.render();
      }).open() },
      { label: this.expanded.has(m.name) ? T("收起") : T("展开"), onClick: async () => {
        if (this.expanded.has(m.name)) this.expanded.delete(m.name); else this.expanded.add(m.name);
        await this.render();
      } },
    ], "right", at);
  }

  /** 里程碑详情：改名 + 删除（删除不动里面的任务，只把它们变成"不归里程碑"） */
  private promptRenameMilestone(m: { name: string; project: string; tasks?: Task[] }) {
    new MilestoneModal(this.app, this.store, {
      name: m.name, project: m.project, tasks: m.tasks || [],
      onRenamed: (name) => { if (this.expanded.delete(m.name)) this.expanded.add(name); },
      onChanged: () => { void this.render(); },
      onDeleted: () => { this.expanded.delete(m.name); void this.render(); },
    }).open();
  }

  /** 面板跳转入口：切页签 / 维度（可选） */
  async focusOn(opts: { tab?: string; dim?: string; proj?: string | null; quick?: string | null; staffOnly?: string | null }) {
    if (opts.tab) this.tab = opts.tab;
    if (opts.dim) this.taskDim = opts.dim as TaskDim;
    this.quick = (opts.quick || null) as typeof this.quick;
    this.staffOnly = (opts.staffOnly || null) as typeof this.staffOnly;
    if (opts.proj !== undefined) {
      this.proj = opts.proj;
    }
    await this.render();
  }

  /** 新建任务：已经点了项目 / 里程碑就把它们带上（不用再手选一遍） */
  private openNewTask() {
    const proj = this.proj || this.msSel?.project || undefined;
    const milestone = proj && this.msSel && this.msSel.project === proj ? this.msSel.name : undefined;
    new QuickTaskModal(this.app, this.store, () => this.refresh(), { project: proj, milestone }).open();
  }

  private promptMilestone(p: string) {
    new PromptModal(this.app, T("新建里程碑"), T("里程碑名（项目文件里的 ## 小节）"), async (name) => {
      const ok = await this.store.addMilestone(p, name);
      if (!ok) { new Notice(T("没加成：名字空了，或者这个里程碑已经在了")); return; }
      await this.store.load();
      await this.render();
      new Notice(T("已在 {p} 加了里程碑：{n}", { p, n: name }), 3000);
    }).open();
  }

  /** 任务菜单：详情 / 删除（任务不做归档，归档是项目级的） */
  private taskMenu(t: Task, at?: { x: number; y: number }, anchor?: HTMLElement) {
    const file = this.app.vault.getAbstractFileByPath(t.file);
    if (!(file instanceof TFile)) return;
    popMenu(anchor ?? this.contentEl, [
      { label: T("打开详情"), onClick: () => new TaskModal(this.app, this.store, t, () => this.render()).open() },
      { label: T("标记完成（连同子项）"), onClick: () => { void (async () => {
        for (let i = 0; i < t.steps.length; i++) {
          if (!t.steps[i].done) await this.store.setStepDone(t, i, true);
        }
        const fresh = this.findTask(t.id);
        if (fresh && !fresh.done) await this.store.toggleTask(fresh);
        await this.refresh();
      })(); } },
      { label: T("删除任务"), danger: true, onClick: () => confirmDeleteTask(this.app, this.store, { file, line: t.line, title: t.title, milestone: t.milestone, done: t.done }, () => this.render()) },
    ], "right", at);
  }

  private taskRow(t: Task): HTMLElement {
    const r = el("div", "tlt-task" + (t.done ? " done" : ""));
    r.dataset.task = t.id;
    const stateBar = stateBarOf(t);          // 2px 竖条：虚线＝未开始、实线＝进行中、红＝逾期（已完成/待排期不画）
    if (stateBar) r.appendChild(stateBar);
    const cb = el("i", "tlt-cb" + (t.done ? " on" : ""));
    cb.dataset.ck = t.id;
    r.appendChild(cb);
    const body = el("div", "tlt-task-b");
    const title = el("div", "tlt-task-t");
    if (t.pri >= 2) {
      // 高＝橙色点，紧急＝红点（更大一圈）；紧急另外在元信息里写一个「紧急」小标签，
      // 光靠颜色分不清高与紧急（用户提过）
      const pr = el("i", "tlt-pd" + (t.pri >= 3 ? " u" : ""));
      title.appendChild(pr);
    }
    const tx = el("span", "tlt-task-tx");     // 文本单独一层：列表里长标题最多折两行，圆点仍跟第一行对齐
    tx.appendChild(activeDocument.createTextNode(t.title));
    title.appendChild(tx);
    body.appendChild(title);
    const meta = el("div", "tlt-task-m");
    if (t.milestone) meta.appendChild(el("span", "tlt-tag", t.milestone));
    // 开始 / 截止不再写在标签堆里——它们住在右边的时间轨上；只有两边都没有才写「待排期」
    if (!t.start && !t.due) meta.appendChild(el("span", "", T("待排期")));
    if (t.est !== undefined) meta.appendChild(el("span", "tlt-wl", `${t.est} ${T("人天")}`));
    else if (t.wl) meta.appendChild(el("span", "tlt-wl", `${t.wl}%`));
    if (t.scope === "个人") meta.appendChild(el("span", "tlt-tag own", T("个人")));
    else if (t.scope === "未标注") meta.appendChild(el("span", "tlt-tag own", T("未标注")));
    (t.tags || []).forEach((tg) => meta.appendChild(el("span", "tlt-tag", tg)));
    if (t.owners.length) meta.appendChild(el("span", "", t.owners.join(T("、"))));
    if (t.files.length) meta.appendChild(el("span", "", `▤ ${t.files.length}`));
    body.appendChild(meta);
    r.appendChild(body);
    // 右列：环（子项完成度）＋ 时间轨（时间走到哪了）
    // 右栏（进度环 + 时间轨）：环**永远占一个槽位**——没有子项的也留白，
    // 这样每一行的时间轨都从同一个 x 开始，"剩 N 天"也落在同一列（用户：没对齐不好看）
    const aside = el("div", "tlt-task-x");
    aside.appendChild(t.steps.length ? this.stepRing(t) : el("span", "tlt-ringslot"));
    const rail = this.timeRail(t);
    if (rail) aside.appendChild(rail);
    r.appendChild(aside);
    if (this.expandedSteps.has(t.id)) r.appendChild(this.stepBlock(t));
    r.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.taskMenu(t, { x: ev.clientX, y: ev.clientY }, r);
    });
    return r;
  }

  /* ---------- 人员 ---------- */

  private paneStaff(): HTMLElement {
    const p = el("div", "tlt-pane");
    const dim = this.staffDim;
    const allRows = this.store.staff.map((s) => ({
      s, sat: workloadBreakdown(this.store.tasks, s.name, dim, { capacity: s.capacity, days: s.days }),
    }));
    // 「饱和 / 空闲」只看算得出的人（和卡片上的 — 口径一致）
    const rows = !this.staffOnly ? allRows
      : allRows.filter((r) => r.sat.hasEst && (this.staffOnly === "busy" ? r.sat.pct >= 100 : r.sat.pct < 60));
    const over = allRows.filter((r) => r.sat.pct >= 100).length;
    const idle = allRows.filter((r) => r.sat.pct < 60).length;
    const avg = allRows.length ? Math.round(allRows.reduce((a, r) => a + r.sat.pct, 0) / allRows.length) : 0;
    const head = el("div", "tlt-pane-h");
    head.append(el("span", "", T("{n} 人 · 平均 {a}% · {o} 人超载 · {i} 人偏闲", { n: allRows.length, a: avg, o: over, i: idle })));
    head.appendChild(el("span", "tlt-src", this.cfg.teamFolder));
    head.appendChild(el("span", "tlt-spacer"));
    const add = el("button", "tlt-btn", T("＋ 添加成员"));
    add.dataset.addstaff = "1";
    head.appendChild(add);
    p.appendChild(head);
    // 时间筛选：本月 / 下个月 / 全部
    const seg = el("div", "tlt-seg tlt-dim-seg");
    ([["m", T("本月")], ["nm", T("下个月")], ["all", T("全部")]] as const).forEach(([k, label]) => {
      const b = el("button", "tlt-seg-b" + (dim === k ? " on" : ""), label);
      b.dataset.staffdim = k;
      seg.appendChild(b);
    });
    const segRow = el("div", "tlt-pane-h");
    segRow.appendChild(seg);
    if (this.staffOnly) {
      const chip = el("button", "tlt-qs-filter", T("筛选中：{n}", { n: this.staffOnly === "busy" ? T("饱和人员") : T("空闲人员") }) + "  ×");
      chip.dataset.qclear3 = "1";
      chip.title = T("点一下取消这个筛选");
      segRow.appendChild(chip);
    }
    p.appendChild(segRow);
    p.appendChild(el("div", "tlt-hint", T("档案来自 crew/<姓名>.md 的 frontmatter——岗位、产能、在岗天数都在文件里改；TLT 只读，任务侧只负责分配与统计。")));
    p.appendChild(el("div", "tlt-hint", dim === "all"
      ? T("口径「全部」：所有未完成任务都算，分母＝一个季度的产能（每人 {n} 人天）。同一套算法：任务要填了工作量才进得去。", { n: staffWindowDays("all", 5, 100) })
      : T("百分比＝{w}内未完成任务的人天 ÷ 该月可用人天。任务要同时满足：派给了这个人、有截止日（落在{w}）、填了工作量；缺哪样卡片上会写出来。", { w: dim === "nm" ? T("下个月") : T("本月") })));

    const grid = el("div", "tlt-staffgrid");
    rows.forEach(({ s, sat }) => {
      const card = el("div", "tlt-scard" + (sat.pct >= 100 ? " hot" : ""));
      card.dataset.staff = s.name;
      const h = el("div", "tlt-sh");
      const av = el("span", "tlt-av", s.name.slice(-2));
      av.style.background = s.color;
      const who = el("div", "tlt-who");
      who.append(el("div", "tlt-sname", s.name), el("div", "tlt-srole", `${s.role || "—"}${s.days < 5 ? T(" · 每周 {n} 天", { n: s.days }) : ""}`));
      // 没有可算的数据就显示 —，别拿一个假的 0% 糊人
      const pct = el("span", "tlt-spct", sat.hasEst ? sat.pct + "%" : "—");
      if (!sat.hasEst) pct.title = T("本周期没有能算的工作量（任务没截止日或没填工作量）");
      h.append(av, who, pct);
      card.appendChild(h);
      const bar = el("div", "tlt-sbar");
      const fill = el("i"); fill.style.width = `${Math.min(100, sat.pct)}%`;
      if (sat.pct >= 100) fill.addClass("hot"); else if (sat.pct < 60) fill.addClass("idle");
      bar.appendChild(fill);
      card.appendChild(bar);
      const meta = el("div", "tlt-smeta");
      meta.append(el("span", "", T("{n} 项任务", { n: sat.mine.length })),
        el("span", "", T("本周期 {k} 项", { k: sat.inWin.length })),
        el("span", "", T("{a} / {b} 人天", { a: sat.sum, b: sat.avail })));
      card.appendChild(meta);
      // 缺什么就说什么：不然 0% 永远像个 bug
      const gaps: string[] = [];
      if (sat.noEst.length) gaps.push(T("{n} 项没填工作量", { n: sat.noEst.length }));
      // 「全部」口径下，没排期的任务本来就都算进来了，不用再当缺口报
      if (dim !== "all" && sat.noDue.length) gaps.push(T("{n} 项没排期", { n: sat.noDue.length }));
      if (sat.otherPeriod) gaps.push(T("{n} 项不在本周期", { n: sat.otherPeriod }));
      if (gaps.length) card.appendChild(el("div", "tlt-sgap", gaps.join(" · ")));
      grid.appendChild(card);
    });
    p.appendChild(grid);
    if (!rows.length) p.appendChild(el("div", "tlt-empty", T("{dir} 里还没有人员档案", { dir: this.cfg.teamFolder })));
    return p;
  }

  /* ---------- 想法 ---------- */

  private paneIdeas(): HTMLElement {
    const p = el("div", "tlt-pane");
    const cap = el("div", "tlt-cap");
    const i = el("input");
    i.placeholder = T("随手记一句，前面可以加 #标签，例：#论文 #灵感 把常用脚本整理成工具");
    i.dataset.ideanew = "1";
    const plus = el("button", "tlt-btn lg", T("＋ 随手记"));
    plus.dataset.ideanewmodal = "1";
    const sp = el("span", "tlt-plus"); svgIcon(sp, "spark", 11);
    cap.append(sp, i, plus);
    p.appendChild(cap);
    p.appendChild(el("div", "tlt-hint", T("用 # 打标签，想打几个打几个。回车收录；也可以点「＋ 随手记」用表单。")));
    const prev = el("div", "tlt-idea-prev");
    prev.dataset.ideaprev = "1";
    p.appendChild(prev);

    // 筛选行只列随手记自己的标签（任务的标签/共享标签库不掺进来）
    const allTags = Array.from(new Set(this.store.ideas.flatMap((i) => ideaFilterTags(i))));
    const shown = this.store.ideas
      .filter((i) => !this.q || i.title.includes(this.q) || (i.body || "").includes(this.q))
      .filter((i) => !this.ideaTags.size || ideaFilterTags(i).some((t) => this.ideaTags.has(t)));
    const stale = this.store.ideas.filter((x) => (Date.now() - D(x.at).getTime()) / 864e5 > 14).length;
    const meta = el("div", "tlt-ideas-meta");
    meta.append(el("span", "", T("{n} 条随手记", { n: shown.length })),
      el("span", "tlt-sep-dot", "·"),
      el("span", "", stale ? T("{n} 条超过两周没动", { n: stale }) : T("没有搁太久的")));
    p.appendChild(meta);

    if (allTags.length) {
      const tf = el("div", "tlt-tagpick");
      const all = el("button", "tlt-tagp" + (this.ideaTags.size ? "" : " on"), T("全部"));
      all.dataset.itag = "";
      tf.appendChild(all);
      allTags.forEach((t) => {
        const b = el("button", "tlt-tagp" + (this.ideaTags.has(t) ? " on" : ""), t);
        b.dataset.itag = t;
        tf.appendChild(b);
      });
      p.appendChild(tf);
    }

    const grid = el("div", "tlt-ideagrid");
    shown.forEach((it) => {
      const c = el("div", "tlt-icard");
      c.dataset.idea = it.id;
      const h = el("div", "tlt-ih");
      ideaTags(it).forEach((tg) => h.append(el("span", "tlt-chip-s", tg)));
      if (!ideaTags(it).length) h.append(el("span", "tlt-itype", T("未打标签")));
      c.append(h, el("div", "tlt-it", it.title));
      if (it.body) {
        const b = el("div", "tlt-ib markdown-rendered");
        // 用 Obsidian 自己的渲染器：加粗/斜体/代码/引用/表格/双链 全部和笔记里一致。
        // 渲染是异步的，渲染完再把清单的勾选接上（点一下就写回文件）。
        void MarkdownRenderer.render(this.app, it.body, b, it.file, this).then(() => {
          b.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((cb, i) => {
            cb.removeAttribute("disabled");
            cb.onclick = (ev) => { ev.preventDefault(); void this.checkIdeaBox(it, i); };
          });
        });
        c.appendChild(b);
      }
      const meta = el("div", "tlt-im");
      meta.append(el("span", "", it.at));
      c.appendChild(meta);
      grid.appendChild(c);
    });
    p.appendChild(grid);
    if (!this.store.ideas.length) p.appendChild(el("div", "tlt-empty", T("还没有随手记。一行就能记，正文可以永远不写。")));
    return p;
  }

  /** 卡片上点待办：翻转正文里第 i 个勾选并写回 */
  private async checkIdeaBox(it: Idea, i: number) {
    const next = toggleMdCheckbox(it.body || "", i);
    if (next === it.body) return;
    it.body = next;
    await this.store.updateIdea(it);
    await this.render();
  }

  /* ---------- 里程碑 ---------- */

  /** 随手画：功能预留 */
  private paneDraw(): HTMLElement {
    const p = el("div", "tlt-pane");
    const head = el("div", "tlt-pane-h");
    head.append(el("span", "", T("随手画 · 功能预留")));
    p.appendChild(head);
    const box = el("div", "tlt-emptybox");
    box.append(
      el("div", "tlt-empty-k", T("随手画")),
      el("div", "tlt-empty-d", T("先占个位置：随手记里的草图、白板、截图批注会在这里。还没有实现，标记为预留。")),
    );
    const chips = el("div", "tlt-quick");
    [T("手绘草图"), T("思维导图"), T("截图批注"), T("与随手记互转")].forEach((t) => chips.appendChild(el("span", "tlt-chip off", t)));
    box.appendChild(chips);
    p.appendChild(box);
    return p;
  }

  /** 一天里每块一个色相：散列取色（稳定），撞了就往下一个顺延，保证相邻/重叠的块不撞色 */
  private hueFor(key: string, used: Set<string>): string {
    let i = 0;
    for (let k = 0; k < key.length; k++) i = (i * 31 + key.charCodeAt(k)) >>> 0;
    let h = BLK_PALETTE[i % BLK_PALETTE.length];
    let guard = 0;
    while (used.has(h) && guard < BLK_PALETTE.length) {
      h = BLK_PALETTE[(BLK_PALETTE.indexOf(h) + 1) % BLK_PALETTE.length];
      guard += 1;
    }
    used.add(h);
    return h;
  }

  /**
   * 时间段重叠的块并排显示，互不遮挡。
   * 做法：按开始时间扫一遍——每个块放进"最早空出来的那条车道"，
   * 同一簇（互相重叠的一串）共用车道数，最后每块拿到 lane / lanes。
   */
  private laneLayout(items: { a: number; b: number }[]): { lane: number; lanes: number }[] {
    const res = items.map(() => ({ lane: 0, lanes: 1 }));
    const order = items.map((_, i) => i).sort((x, y) => items[x].a - items[y].a || items[x].b - items[y].b);
    let cluster: number[] = [];
    let clusterEnd = -1;
    let laneEnds: number[] = [];
    const flush = () => {
      const n = Math.max(1, laneEnds.length);
      cluster.forEach((i) => { res[i].lanes = n; });
      cluster = []; laneEnds = []; clusterEnd = -1;
    };
    for (const i of order) {
      const it = items[i];
      if (cluster.length && it.a >= clusterEnd) flush();          // 跟上一簇不搭界：收掉
      let L = laneEnds.findIndex((end) => end <= it.a);
      if (L < 0) { L = laneEnds.length; laneEnds.push(it.b); } else laneEnds[L] = it.b;
      res[i].lane = L;
      cluster.push(i);
      clusterEnd = Math.max(clusterEnd, it.b);
    }
    if (cluster.length) flush();
    return res;
  }

  /** 某天的所有日程块：计划块（排期日优先）+ 记录块，按开始时间排 */
  private blocksOn(date: string): CalBlock[] {
    const plans: CalBlock[] = this.store.tasks
      .filter((t) => t.st && dayOfBlock(t) === date)
      .map((t) => ({
        kind: "plan" as const, item: t, title: t.title,
        a: hhmmToMin(t.st) || 9 * 60, b: hhmmToMin(t.en) || (hhmmToMin(t.st) || 9 * 60) + 60,
        st: t.st, en: t.en, done: t.done,
      }));
    const tEvents: CalBlock[] = [];
    const recs: CalBlock[] = [];
    this.store.logs.filter((l) => l.due === date).forEach((l) => {
      const base = {
        item: l, title: l.title,
        a: hhmmToMin(l.st) || 9 * 60, b: hhmmToMin(l.en) || (hhmmToMin(l.st) || 9 * 60) + 60,
        st: l.st, en: l.en,
      };
      if (!l.taskFile) { recs.push({ kind: "log", ...base, done: false }); return; }   // 纯记录
      // 挂任务的事件：按"文件 + 标题（+行号线索）"找回任务（改过名找不到就退化成一条普通记录，不报错）
      const t = this.store.taskForEvent(l);
      if (!t) {
        const cands = this.store.tasks.filter((x) => x.kind === "task" && x.file === l.taskFile && x.title === l.title);
        if (cands.length) {       // 同名多条：标成"待认领"（虚线边），点它/右键都能列出来选
          tEvents.push({ kind: "tevent", ...base, task: undefined, done: false, missed: false });
          return;
        }
        recs.push({ kind: "log", ...base, done: false });
        return;
      }
      const doneDay = t.doneAt || "";
      tEvents.push({
        kind: "tevent", ...base, task: t, done: t.done,
        missed: t.done && !!doneDay && doneDay > l.due,      // 完成日在这天之后 → 那天排了没做完
      });
    });
    return [...plans, ...tEvents, ...recs].sort((x, y) => x.a - y.a || x.b - y.b);
  }

  /** 一整年每天的块数（年视图热力图用；一次算好，别一天一天去扫） */
  private yearCounts(year: number): Map<string, number> {
    const map = new Map<string, number>();
    const bump = (d?: string) => { if (d && d.startsWith(`${year}-`)) map.set(d, (map.get(d) || 0) + 1); };
    this.store.tasks.filter((t) => t.st).forEach((t) => bump(dayOfBlock(t)));
    this.store.logs.forEach((l) => bump(l.due));
    return map;
  }

  /** 打开一块日程对应的详情 */
  private openBlock(b: CalBlock) {
    if (b.kind === "plan") { new TaskModal(this.app, this.store, b.item, () => this.refresh()).open(); return; }
    if (b.kind === "tevent") {
      if (b.task) { new TaskModal(this.app, this.store, b.task, () => this.refresh()).open(); return; }
      // 认不出是哪条任务（同名多条）：列出来让用户自己点，别掉进"编辑记录"、更别开到别人身上
      const cands = this.store.tasks.filter((x) => x.kind === "task" && x.file === b.item.taskFile && x.title === b.item.title);
      if (cands.length) { this.sameTitlePicker(cands); return; }
    }
    new LogModal(this.app, this.store, b.item, () => this.refresh()).open();
  }

  /** 同名多条任务时：列出候选（排在哪天 · 完成没 · 里程碑），点谁开谁；remember＝顺手把这条日程固定挂到它上 */
  private sameTitlePicker(cands: Task[], log?: Task, remember = false) {
    const items = cands.map((t) => {
      const bits = [dayOfBlock(t) || T("没排日期"), t.done ? T("已完成") : T("未完成")];
      if (t.milestone) bits.push(t.milestone);
      return {
        label: `${bits.join(" · ")} · ${t.title}`,
        onClick: () => { void (async () => {
          new TaskModal(this.app, this.store, t, () => this.refresh()).open();
          if (remember && log) {
            const ok = await this.store.linkLogToTask(log, t);
            if (ok) {
              new Notice(T("已把这条日程固定挂到「{d} · {t}」", { d: dayOfBlock(t) || T("没排日期"), t: t.title }), 3500);
              await this.refresh();
            }
          }
        })(); },
      };
    });
    const anchor = this.contentEl.querySelector<HTMLElement>(".tlt-daygrid") ?? this.contentEl;
    popMenu(anchor, items, "left");
  }

  /** 日历顶部的档位切换 + 导航标签 */
  private calBar(): HTMLElement {
    const p = this.store.settings.weekStart === 0 ? 0 : 1;
    const sel = this.viewDate;
    const bar = el("div", "tlt-dbar");
    const seg = el("div", "tlt-seg tlt-calview");
    ([["d", T("日")], ["w", T("周")], ["m", T("月")], ["y", T("年")]] as const).forEach(([k, label]) => {
      const b = el("button", "tlt-seg-b" + (this.calView === k ? " on" : ""), label);
      b.dataset.calview = k;
      seg.appendChild(b);
    });
    bar.appendChild(seg);

    const prev = el("button", "tlt-dnav"); svgIcon(prev, "chev-l", 13); prev.dataset.dnav = "-1";
    const next = el("button", "tlt-dnav"); svgIcon(next, "chev-r", 13); next.dataset.dnav = "1";
    const lab = el("div", "tlt-dlabel");
    if (this.calView === "d") {
      const dl = D(sel);
      lab.append(T("{m} 月 {d} 日", { m: dl.getMonth() + 1, d: dl.getDate() }));
      lab.createEl("em", { text: T("周{w}", { w: weekday(dl.getDay()) }) + (sel === todayISO() ? T(" · 今天") : "") });
    } else if (this.calView === "w") {
      const days = weekDays(sel, p);
      const a = D(days[0]), b = D(days[6]);
      if (this.tier === "phone") {
        // 手机档一行放不下长日期：写成「11 月 9 日–15 日 · 第 46 周」
        lab.append(T("{m} 月 {d} 日–{d2} 日", { m: a.getMonth() + 1, d: a.getDate(), d2: b.getDate() }));
        lab.createEl("em", { text: T("第 {w} 周", { w: isoWeek(days[0]) }) });
      } else {
        lab.append(T("{y} 年 {m} 月 {d} 日", { y: a.getFullYear(), m: a.getMonth() + 1, d: a.getDate() }));
        lab.createEl("em", { text: T("到 {m} 月 {d} 日（第 {w} 周）", { m: b.getMonth() + 1, d: b.getDate(), w: isoWeek(days[0]) }) });
      }
    } else if (this.calView === "m") {
      const dl = D(sel);
      lab.append(T("{y} 年 {m} 月", { y: dl.getFullYear(), m: dl.getMonth() + 1 }));
      const inMonth = monthGrid(sel, p).filter((k) => k.startsWith(`${dl.getFullYear()}-${String(dl.getMonth() + 1).padStart(2, "0")}-`));
      lab.createEl("em", { text: T("{n} 条日程", { n: inMonth.reduce((n, k) => n + this.blocksOn(k).length, 0) }) });
    } else {
      const dl = D(sel);
      lab.append(T("{y} 年", { y: dl.getFullYear() }));
      lab.createEl("em", { text: T("{n} 条日程", { n: [...this.yearCounts(dl.getFullYear()).values()].reduce((a, b) => a + b, 0) }) });
    }
    const todayBtn = el("button", "tlt-btn", T("回到今天")); todayBtn.dataset.today = "1";
    bar.append(prev, lab, next, todayBtn, el("span", "tlt-spacer"));
    if (this.calView === "d") {
      bar.appendChild(el("span", "tlt-dhint", T("{a} 条记录 · {b} 条要做的", { a: this.logsOn(sel).length, b: this.unscheduled(sel).length })));
    }
    return bar;
  }

  /**
   * 周视图：7 列 × 同一条时间轴，列头可点（切到那天）。
   * 块的写法照 macOS 日历：标题 + 起止时间；计划块实线左边条、记录块虚线。
   */
  /**
   * 周视图：整块（{DAY_FROM/60} 点到 {DAY_TO/60} 点）尽量一屏放下。
   * 做法是先量"这个格子还能占多高"，再由它反推每小时多少像素（44–80 之间），
   * 这样全屏时不用滚、小窗口里也不至于挤成一条。
   */
  private paneCalWeek(): HTMLElement {
    // 每小时 56px（固定）：7:00–23:00 一共 896px，放不下就由滚动壳内部滚——
    // 不再为了"一屏塞下"把刻度压到 30 出头。刻度要在 const HOUR = HOUR_css() 之前读。
    const hours = (DAY_TO - DAY_FROM) / 60;
    const p = el("div", "tlt-pane");
    const start = this.store.settings.weekStart === 0 ? 0 : 1;
    const days = weekDays(this.viewDate, start);
    const HOUR = HOUR_css(), GUTTER = 52;   // 周视图每小时的高度：跟着 HOUR_css 走，别再各写一份

    p.appendChild(this.rhythm());          // 节奏保持在上面：切视图它不动
    p.appendChild(this.calBar());          // 档位切换 + 导航，四个视图共用
    // 手机档：**整周还是整周**（7 列都在），只是每列宽一点、整块横向滑——
    // 挤成几十像素看不清，只是"能不能一屏放下"的问题，不是"要不要显示一周"的问题。
    const phone = this.tier === "phone";
    const head = el("div", "tlt-whead");
    head.appendChild(el("div", "tlt-wgut"));
    days.forEach((k) => {
      const d = D(k);
      const c = el("div", "tlt-wd" + (k === todayISO() ? " today" : "") + (phone && k === this.viewDate ? " sel" : ""));
      c.dataset.day = k;                       // 列头＝去那天；列身空白＝在这天这个时间点建日程
      c.dataset.goday = "1";
      c.append(el("span", "tlt-wdw", weekday(d.getDay())), el("span", "tlt-wdn", String(d.getDate())));
      if (phone) {
        const n = this.blocksOn(k).length;
        c.appendChild(el("span", "tlt-wdn2", n ? String(n) : ""));    // 当天有几条：一眼扫一周
      }
      head.appendChild(c);
    });
    const scroll = el("div", "tlt-wscroll");
    if (phone) scroll.appendChild(head);        // 手机档：日期头跟列一起横向滑，同时吸顶
    else p.appendChild(head);
    p.appendChild(scroll);
    // 边滚边记：拖动落盘会整页重渲，靠渲染前后各记一次不够稳（fit 改高度会把 scrollTop 清 0）
    scroll.addEventListener("scroll", () => {
      if (scroll.scrollTop <= 4) return;               // 同上：夹成 0 的那次不记
      this.weekScroll = { day: this.viewDate, top: scroll.scrollTop };
    }, { passive: true });
    scroll.style.height = `${HOUR * hours + 8}px`;     // 先按完整时间轴给高，挂进 DOM 后再收进可用高度（内部滚）
    // 打开时把"要看的时刻"放到视口中部偏上：周视图固定 08:30（早上到上午最常看；挂载后由 fitCalendarHeight 应用）
    this.renderedWeek = this.viewDate;
    if (this.scrollToMin !== null) { this.focusPending = this.scrollToMin; this.focusTop = false; }
    else if (this.weekScroll && this.weekScroll.day === this.viewDate) {
      scroll.dataset.scrollTop = String(Math.max(0, this.weekScroll.top));   // 同一天重渲：保住你滚到的位置
      this.focusPending = null;
    } else {
      this.focusPending = WEEK_FOCUS_MIN;                 // 周视图默认从 08:30 开始看（贴着顶部，别从 5 点多露头）
      this.focusTop = true;
    }
    this.scrollToMin = null;
    const inner = el("div", "tlt-winner");
    inner.style.height = `${((DAY_TO - DAY_FROM) / 60) * HOUR}px`;
    for (let mnt = DAY_FROM; mnt < DAY_TO; mnt += 60) {
      const h = el("div", "tlt-hour");
      h.style.top = `${((mnt - DAY_FROM) / 60) * HOUR}px`;
      h.appendChild(el("span", "", minToHHMM(mnt)));
      inner.appendChild(h);
    }
    const cols = el("div", "tlt-wcols");
    cols.appendChild(el("div", "tlt-wgut2"));        // 第一格留给左侧刻度，别让周一到周五挤进 52px 里
    inner.appendChild(cols);
    days.forEach((k) => {
      // 周视图不给"选中日"整列上底色：两个蓝底并排看着像蒙版；今天留一层极淡的
      const col = el("div", "tlt-wcol" + (k === todayISO() ? " today" : ""));
      col.dataset.day = k;
      cols.appendChild(col);
      const blocks = this.blocksOn(k);
      const lay = this.laneLayout(blocks.map((x) => ({ a: x.a, b: x.b })));
      blocks.forEach((x, i) => {
        const { lane, lanes } = lay[i];
        const blk = el("div", `tlt-wblk ${x.kind}` + (x.done ? " done" : "") + (x.kind === "tevent" && !x.task ? " amb" : "") + (lanes > 1 ? " lane" : ""));
        blk.dataset.task = x.kind === "plan" ? x.item.id : "";
        blk.dataset.log = x.kind === "log" ? x.item.id : "";
        blk.dataset.day = k;
        blk.style.top = `${((x.a - DAY_FROM) / 60) * HOUR}px`;
        blk.style.height = `${Math.max(24, ((x.b - x.a) / 60) * HOUR)}px`;
        if (lanes > 1) {
          blk.style.left = `calc((100% - 3px) * ${(lane / lanes).toFixed(4)})`;
          blk.style.width = `calc((100% - 3px) / ${lanes} - 2px)`;
        }
        blk.style.setProperty("--hue", this.hueFor(x.item.id, new Set<string>()));
        // 矮块（<40px，约 35 分钟）优先显示名称：时间那行收掉；极矮（<26px）只留一行标题
        const whpx = Math.max(24, ((x.b - x.a) / 60) * HOUR);
        if (whpx < 26) blk.classList.add("tlt-wblk-short");
        else if (whpx < 40) blk.classList.add("tlt-wblk-tight");
        blk.title = `${x.title}\n${x.st || ""}${x.en ? "–" + x.en : ""} · ${x.kind === "log" ? T("记录") : T("计划")}`;
        blk.append(el("b", "tlt-wbt", x.title),
          el("span", "tlt-wbm", `${x.st || ""}${x.en ? "–" + x.en : ""}`));
        blk.appendChild(el("span", "tlt-wgrip"));      // 下缘把人拖：只改结束时间
        this.wireWeekDrag(blk, x, k);
        col.appendChild(blk);
      });
    });
    scroll.appendChild(inner);
    p.appendChild(scroll);
    void GUTTER;
    window.setTimeout(() => this.fitCalendarHeight(), 30);   // 兜底：万一 render 那次没跑到
    return p;
  }

  /** 周视图里拖块：上下改时间、左右换天（任务→改排期日；完成的连带把完成日挪过去；记录→换到那天的记录里） */
  private wireWeekDrag(blk: HTMLElement, x: CalBlock, day: string) {
    let mode: "move" | "resize" | null = null;
    let moved = false;
    let y0 = 0, x0 = 0, a0 = x.a, b0 = x.b;
    let curA = x.a, curB = x.b, shiftDay = 0;
    const col = blk.parentElement;
    // 列宽拿不到（还没布局）时按 120px 估，免得横向拖一下跳到很远的天
    const colW = () => { const w = col ? col.getBoundingClientRect().width : 0; return w > 8 ? w : 120; };
    const dayAt = (dx: number) => {
      const start = this.store.settings.weekStart === 0 ? 0 : 1;
      const days = weekDays(this.viewDate, start);
      const idx = days.indexOf(day);
      const move = Math.round(dx / colW());
      return days[Math.max(0, Math.min(6, idx + move))] || day;
    };
    const onMove = (ev: PointerEvent) => {
      if (!mode) return;
      ev.preventDefault();
      const dy = ev.clientY - y0;
      const dx = ev.clientX - x0;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;      // 动过就不当点击了
      const snap = (m: number) => Math.round(m / 15) * 15;
      if (mode === "resize") {                   // 拖下缘：只动结束时间
        curB = Math.max(a0 + 15, Math.min(DAY_END_WRITE, snap(b0 + (dy / HOUR_css()) * 60)));
        blk.style.height = `${Math.max(16, ((curB - a0) / 60) * HOUR_css())}px`;
        return;
      }
      curA = Math.max(DAY_FROM, Math.min(DAY_TO - 15, snap(a0 + (dy / HOUR_css()) * 60)));
      blk.style.top = `${((curA - DAY_FROM) / 60) * HOUR_css()}px`;
      const target = dayAt(dx);
      shiftDay = target === day ? 0 : (D(target).getTime() - D(day).getTime()) / 86400000;
      blk.classList.toggle("shifting", shiftDay !== 0);
    };
    const onUp = (ev: PointerEvent) => {
      if (mode === "resize") {                   // 高度拖完：写回结束时间
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        blk.classList.remove("dragging", "shifting");
        const wasResize = curB !== b0;
        mode = null;
        if (wasResize) {
          void (async () => {
            if (x.kind === "plan") await this.store.setField(x.item, "en", minToHHMM(curB));
            else await this.store.setLogTime(x.item, minToHHMM(curA), minToHHMM(curB));
            new Notice(T("已改到 {a}–{b}", { a: minToHHMM(curA), b: minToHHMM(curB) }), 2500);
            await this.refresh();
          })();
        }
        return;
      }
      if (mode && !moved) {                       // 没拖动过＝一次普通点击：让它去开详情，不要写文件、也别报"已改到…"
        mode = null; blk.removeClass("dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        return;
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (!mode) return;
      mode = null;
      blk.classList.remove("dragging", "shifting");
      void (async () => {
        const st = minToHHMM(curA), en = minToHHMM(curA + (b0 - a0));
        if (x.kind === "plan") {
          if (shiftDay) {
            const target = addDays(day, shiftDay);
            await this.store.setField(x.item, "plan", target);
            // 已经完成的：完成日也跟着挪——用户就是这么理解这块的（"哪天做了这件事"）
            if (x.item.done) await this.store.setDoneAt({ ...x.item, plan: target }, target);
          }
          if (curA !== a0 || shiftDay) { await this.store.setField(x.item, "st", st); await this.store.setField(x.item, "en", en); }
          if (shiftDay || curA !== a0) new Notice(shiftDay ? T("已挪到 {d} {a}–{b}", { d: addDays(day, shiftDay), a: st, b: en }) : T("已改到 {a}–{b}", { a: st, b: en }), 2500);
        } else {
          if (shiftDay) await this.store.moveLogToDate(x.item, addDays(day, shiftDay));
          await this.store.setLogTime(x.item, st, en);
          if (shiftDay || curA !== a0) new Notice(shiftDay ? T("记录已挪到 {d}", { d: addDays(day, shiftDay) }) : T("已改到 {a}–{b}", { a: st, b: en }), 2500);
        }
        await this.refresh();
      })();
    };
    blk.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      // 抓住下缘的把手＝改结束时间；抓别处＝整体挪
      mode = (ev.target as HTMLElement).classList.contains("tlt-wgrip") ? "resize" : "move";
      y0 = ev.clientY; x0 = ev.clientX; a0 = x.a; b0 = x.b; curA = x.a; curB = x.b;
      blk.classList.add("dragging");
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
    blk.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (moved) { moved = false; return; }                   // 刚才是拖，不是点
      this.openBlock(x);                                      // 点击＝看详情、直接改
    });
    blk.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); this.blockMenu(x.kind, x.item, { x: ev.clientX, y: ev.clientY }); });
  }

  /**
   * 月视图：6×7 格，每格最多 4 行（前 3 条 + 「+N 个」）。
   * 格子里只做"看一眼密度 + 点开详情"，不给拖拽（macOS 也是切到日/周再动）。
   */
  /** 新建里程碑：当前选了项目就直接起名；没选就先问是哪个项目 */
  private async newMilestone(): Promise<void> {
    const proj = this.proj;
    if (!proj) { await newMilestoneFlow(this.app, this.store, () => this.render()); return; }
    new PromptModal(this.app, T("新建里程碑"), T("里程碑名（项目文件里的 ## 小节）"), async (name) => {
      const ok = await this.store.addMilestone(proj, name);
      if (!ok) { new Notice(T("没加成：名字空了，或者这个里程碑已经在了")); return; }
      await this.store.load();
      await this.render();
      new Notice(T("已在 {p} 加了里程碑：{n}", { p: proj, n: name }));
    }).open();
  }

  private paneCalMonth(): HTMLElement {
    const p = el("div", "tlt-pane");
    const start = this.store.settings.weekStart === 0 ? 0 : 1;
    const sel = D(this.viewDate);
    const monthKey = `${sel.getFullYear()}-${String(sel.getMonth() + 1).padStart(2, "0")}`;
    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());
    const grid = el("div", "tlt-mgrid");
    const head = el("div", "tlt-mhead");
    for (let i = 0; i < 7; i++) head.appendChild(el("div", "tlt-mhd", weekday((start + i) % 7)));
    monthGrid(this.viewDate, start).forEach((k) => {
      const d = D(k);
      const cell = el("div", "tlt-mcell"
        + (k.startsWith(monthKey) ? "" : " out")
        + (k === todayISO() ? " today" : "")
        + (k === this.viewDate ? " sel" : ""));
      cell.dataset.day = k;
      const num = el("div", "tlt-mdnum");
      num.dataset.goday = "1";              // 只有点日期数字才是"去那天"，格子里的空白留给"建日程"
      num.append(el("span", "", String(d.getDate())));
      const blocks = this.blocksOn(k);
      const phoneCell = this.tier === "phone";
      // 手机格子只有 ~47px 宽：放不下文字行，条数缩成纯数字，内容用色块表示
      if (blocks.length) num.appendChild(el("span", "tlt-mdc", phoneCell ? String(blocks.length) : T("{n} 条", { n: blocks.length })));
      cell.appendChild(num);
      if (phoneCell) {
        // 色块＝那天的每一条：实心＝已完成，空心＝未完成（颜色跟项目走，和桌面端的色条同一个语言）
        const dots = el("div", "tlt-mdots");
        blocks.slice(0, 5).forEach((b) => {
          const dot = el("i", "tlt-mdot" + (b.done ? " done" : " pend"));
          dot.setCssProps({ "--hue": this.hueFor(b.item.id, new Set<string>()) });
          dot.title = `${b.title}${b.done ? "（已完成）" : ""}`;
          dots.appendChild(dot);
        });
        // 5 块 + 省略号正好排满两行（格子 47px 宽、内容区约 39px）；再多就靠角上的总数说话
        if (blocks.length > 5) dots.appendChild(el("b", "tlt-mdots-more", "…"));
        cell.appendChild(dots);
        grid.appendChild(cell);
        return;
      }
      const list = el("div", "tlt-mlist");
      // 最多 4 条，多出来的收成「+N 个」（用户要的：4 条大概占满一格）
      const shown = blocks.slice(0, blocks.length > 4 ? 4 : blocks.length);
      shown.forEach((b) => {
        const row = el("div", "tlt-mrow " + b.kind + (b.done ? " done" : ""));
        row.style.setProperty("--hue", this.hueFor(b.item.id, new Set<string>()));
        row.append(el("span", "tlt-mrt", b.st ? b.st : T("全天")), el("span", "tlt-mrn", b.title));
        row.title = `${b.title}\n${b.st || ""}${b.en ? "–" + b.en : ""}`;
        row.onclick = (ev) => { ev.stopPropagation(); this.openBlock(b); };
        list.appendChild(row);
      });
      if (blocks.length > 4) {
        const more = el("div", "tlt-mmore", T("+{n} 个", { n: blocks.length - shown.length }));
        more.title = blocks.slice(shown.length).map((b) => b.title).join("\n");
        more.onclick = (ev) => { ev.stopPropagation(); this.viewDate = k; this.calView = "d"; void this.render(); };
        list.appendChild(more);
      }
      cell.appendChild(list);
      grid.appendChild(cell);
    });
    // 月视图有两种看法：**日程**（月历网格，默认）与**概览**（读数 / 完成度 / 紧急与人员）。
    // 并排会把月历挤到周五就没了，所以改成切换；概览跟着当前选中的项目过滤，
    // 点读数就地切页签（不再需要右侧栏那份视图）。
    const segRow = el("div", "tlt-msegrow");
    const segBox = el("div", "tlt-seg tlt-mseg");
    ([["grid", T("日程")], ["overview", T("概览")]] as const).forEach(([k, label]) => {
      const b = el("button", "tlt-seg-b" + (this.monthMode === k ? " on" : ""), label);
      b.dataset.mmode = k;
      segBox.appendChild(b);
    });
    segRow.appendChild(segBox);
    p.appendChild(segRow);

    if (this.monthMode === "overview") {
      const ov = el("div", "tlt-mov");
      const oh = el("div", "tlt-mov-h");
      oh.append(el("b", "", T("概览")), el("span", "tlt-mov-s", this.proj || T("全部工作")));
      ov.appendChild(oh);
      ov.appendChild(buildOverviewBody({
        store: this.store,
        proj: this.proj,
        onJump: (j) => { void this.focusOn({ tab: j.tab, dim: j.dim, quick: j.quick, staffOnly: j.staffOnly }); },
      }));
      p.appendChild(ov);
      return p;
    }

    p.appendChild(head);       // 星期表头只在「日程」模式挂：概览模式不留月历的任何残影
    p.appendChild(grid);
    // 手机档：7 列格子挤得只能看日期与条数，内容一律放到下面的「这天有什么」清单里
    if (this.tier === "phone") {
      const lg = el("div", "tlt-mdots-lg");
      lg.append(
        el("i", "tlt-mdot done lg dot-demo"),
        el("span", "", T("已完成")),
        el("i", "tlt-mdot pend lg dot-demo"),
        el("span", "", T("未完成")),
        el("span", "tlt-mdots-lg-h", T("点某天看内容")),
      );
      p.appendChild(lg);
      p.appendChild(this.monthDayList());
    }
    return p;
  }

  /** 手机档月视图的「这天有什么」：列出选中那天的全部内容，点一行看详情 */
  private monthDayList(): HTMLElement {
    const box = el("div", "tlt-daylist");
    const blocks = this.blocksOn(this.viewDate);
    const d = D(this.viewDate);
    const head = el("div", "tlt-daylist-h");
    head.append(
      el("b", "", `${d.getMonth() + 1}/${d.getDate()} · ${T("周{w}", { w: weekday(d.getDay()) })}`
        + (this.viewDate === todayISO() ? T(" · 今天") : "")),
      el("span", "tlt-daylist-n", T("{n} 条", { n: blocks.length })),
    );
    const add = el("button", "tlt-btn tlt-icobtn");
    svgIcon(add, "plus", 13);
    add.title = T("给这天加日程");
    add.onclick = (ev) => {
      ev.stopPropagation();
      new QuickLogModal(this.app, this.store, this.viewDate, () => { void this.refresh(); }).open();
    };
    head.appendChild(add);
    box.appendChild(head);
    if (!blocks.length) {
      box.appendChild(el("div", "tlt-hint tlt-daylist-empty", T("这天还没有安排")));
      return box;
    }
    blocks.forEach((b) => {
      const row = el("div", "tlt-mrow " + b.kind + (b.done ? " done" : ""));
      row.setCssProps({ "--hue": this.hueFor(b.item.id, new Set<string>()) });
      row.append(el("span", "tlt-mrt", b.st ? `${b.st}${b.en ? "–" + b.en : ""}` : T("全天")),
        el("span", "tlt-mrn", b.title));
      row.title = `${b.title}\n${b.st || ""}${b.en ? "–" + b.en : ""}`;
      row.onclick = (ev) => { ev.stopPropagation(); this.openBlock(b); };
      box.appendChild(row);
    });
    return box;
  }

  /**
   * 年视图：一整年铺成一张热力图——**一列一周、一行一周里的第几天**（GitHub 那种）。
   * 好处是 53 周 × 7 天只占一百来像素高，正常窗口一屏放得下，不用滚；
   * 窗口窄了才会横向滚动，那时自动把**当月**带到中间来。
   * 颜色四档：空 / 1–2 条 / 3–4 条 / 5 条以上。
   */
  private paneCalYear(): HTMLElement {
    const p = el("div", "tlt-pane");
    const year = D(this.viewDate).getFullYear();
    const start = this.store.settings.weekStart === 0 ? 0 : 1;
    const counts = this.yearCounts(year);
    const lvl = (n: number) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : 3);

    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());

    const legend = el("div", "tlt-ylg");
    legend.append(el("span", "", T("淡＝没有日程，越深越忙：")),
      el("i", "tlt-ycell lg l0"), el("span", "tlt-ylgt", T("1–2 条")), el("i", "tlt-ycell lg l1"),
      el("span", "tlt-ylgt", T("3–4 条")), el("i", "tlt-ycell lg l2"),
      el("span", "tlt-ylgt", T("5 条以上")), el("i", "tlt-ycell lg l3"),
      el("span", "tlt-ylgt", T("（点某天进那一天）")));
    p.appendChild(legend);

    // 从"这一年第一周的第一天"铺到"最后一周的最后一天"
    const jan1 = `${year}-01-01`, dec31 = `${year}-12-31`;
    const firstDay = weekStartOf(jan1, start);
    const lastDay = addDays(weekStartOf(dec31, start), 6);
    const weeks: string[][] = [];
    for (let d = firstDay; d <= lastDay; d = addDays(d, 7)) {
      weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
    }

    const scroll = el("div", "tlt-yheat-scroll");
    const heat = el("div", "tlt-yheat");
    const mrow = el("div", "tlt-yhrow tlt-yhm");
    mrow.appendChild(el("i", "tlt-yhgut"));
    // 月份标签：从某月第一天所在的那一列开始写
    const monthAt = new Map<number, number>();
    weeks.forEach((w, i) => {
      w.forEach((k) => {
        if (!k.startsWith(`${year}-`)) return;
        const m = Number(k.slice(5, 7));
        if (!monthAt.has(m)) monthAt.set(m, i);
      });
    });
    weeks.forEach((_, i) => {
      const m = [...monthAt.entries()].find(([, col]) => col === i)?.[0];
      mrow.appendChild(el("i", "tlt-yhmtxt", m ? T("{n} 月", { n: m }) : ""));
    });
    heat.appendChild(mrow);
    for (let row = 0; row < 7; row++) {
      const r = el("div", "tlt-yhrow");
      r.appendChild(el("i", "tlt-yhgut", weekday((start + row) % 7)));
      weeks.forEach((w) => {
        const k = w[row];
        const inYear = k.startsWith(`${year}-`);
        const n = counts.get(k) || 0;
        const cell = el("i", `tlt-ycell l${lvl(n)}`
          + (inYear ? " in" : " out")
          + (k === todayISO() ? " today" : ""));
        cell.dataset.day = k;
        cell.title = `${k} · ${n ? T("{n} 条日程", { n }) : T("没有日程")}`;
        r.appendChild(cell);
      });
      heat.appendChild(r);
    }
    scroll.appendChild(heat);
    p.appendChild(scroll);
    p.appendChild(this.yearReview(year));

    // 窗口放得下就不滚；窄了才会横滚——滚的时候把**当月**带到中间（不是从 1 月开始看）。
    // 注意：回调里现查 DOM——视图可能已经被重画过一轮，闭包里的元素会变成"拆下来的旧节点"。
    const centerOnMonth = (): number => {
      try {
        const box = this.contentEl.querySelector<HTMLElement>(".tlt-yheat-scroll");
        if (!box) return 0;
        const mid = `${year}-${String(D(this.viewDate).getMonth() + 1).padStart(2, "0")}-15`;
        const cur = box.querySelector<HTMLElement>(`.tlt-ycell[data-day="${mid}"]`);
        // 判断"放不放得下"要看**格子那一行**：月份标签的文字是溢出显示的，
        // 算进 scrollWidth 会让这里误判成"放不下"，于是明明对齐着还被滚走。
        const row = box.querySelector<HTMLElement>(".tlt-yhrow:not(.tlt-yhm)");
        const need = row ? row.scrollWidth : box.scrollWidth;
        if (!cur || need <= box.clientWidth + 4) return 0;                 // 放得下就不动
        const r = cur.getBoundingClientRect(), b = box.getBoundingClientRect();
        const delta = (r.left + r.width / 2) - (b.left + b.width / 2);
        if (Math.abs(delta) < 2) return 0;
        box.scrollLeft = Math.max(0, box.scrollLeft + delta);
        return Math.abs(delta);
      } catch { return 0; }
    };
    window.setTimeout(() => {
      // 布局可能还没稳、视图也可能刚被重画：差得远就再对一次，之后交给用户自己滚
      if (centerOnMonth() > 60) window.setTimeout(centerOnMonth, 240);
    }, 40);
    return p;
  }

  /**
   * 周视图挂进 DOM 之后：把滚动壳撑到"能用多少用多少"的高度（内部自己滚）。
   * 刻度固定 56px/小时——不再为了塞进一屏把每小时压到 30 出头（那样早晚时段全糊在一起，用户看不到）。
   */
  /**
   * 日历定位：把"要看的时刻"放到视口 42% 处（居中偏上）。
   * 单独一拍再做——高度、滚动壳都是异步稳下来的，同步阶段算出来的位置会偏。
   */
  private applyCalendarFocus() {
    const focus = this.focusPending;
    if (focus === null) return;
    const box = this.contentEl.querySelector<HTMLElement>(".tlt-daygrid")
      ?? this.contentEl.querySelector<HTMLElement>(".tlt-wscroll");
    // 视图还没挂进 DOM（插件刚更新完、第一屏还没出来）时会查不到容器：
    // 这时候**不能把 focus 丢掉**——丢了就永远停在 0 点（点别的视图再回来才会重新算）。
    if (!box) {
      if (this.focusTries++ < 20) window.setTimeout(() => this.applyCalendarFocus(), 150);
      else this.focusTries = 0;
      return;
    }
    // 容器还没拿到真实高度时（插件刚更新完、视图刚开、叶子还没布局）**不要**定位，也不要把 focus 用掉：
    // 这时候写 scrollTop 会被浏览器夹成 0，表现就是"每次更新后第一次打开日历都停在 0 点"。
    if (box.clientHeight < 80) {
      if (this.focusTries++ < 20) window.setTimeout(() => this.applyCalendarFocus(), 150);
      else this.focusTries = 0;
      return;
    }
    this.focusTries = 0;
    const perHour = box.classList.contains("tlt-daygrid") ? HOUR_PX : HOUR_css();
    const target = Math.max(0, ((focus - DAY_FROM) / 60) * perHour - (this.focusTop ? 0 : box.clientHeight * 0.42));
    if (Math.abs(box.scrollTop - target) > 2) box.scrollTop = target;
    // 回读校验：写进去被夹回 0（容器其实还没可见）→ 目标留着，稍后再试，别停 0 点
    if (target > 40 && box.scrollTop < 8) {
      // 写不进去（容器当时还不可滚）→ 下一帧/稍后再试；手机端布局稳定得比桌面晚
      if (this.focusTries++ < 24) {
        window.requestAnimationFrame(() => this.applyCalendarFocus());
        window.setTimeout(() => this.applyCalendarFocus(), 120);
      } else this.focusTries = 0;
      return;
    }
    this.focusTries = 0;
    this.focusPending = null;                    // 真的写进去了才清：后面手动滚动/重渲都不该再被拽回去
  }

  /** 视图拿到/换掉真实尺寸时（Obsidian 会调）：高度重算 + 补做一次"定位到现在" */
  onResize(): void {
    this.fitCalendarHeight();
    this.reapplyStoredScroll();
    this.applyCalendarFocus();
  }

  private fitCalendarHeight() {
    const work = this.contentEl.querySelector<HTMLElement>(".tlt-work");
    if (!work) return;
    if (work.clientHeight < 200) return;             // 还没布局（或环境没有真实尺寸，比如测试的 jsdom）

    // ① 周视图：滚动壳撑到可用高度，再按"要看的时刻"定位（居中偏上）
    const sc = this.tier === "phone" ? null : this.contentEl.querySelector<HTMLElement>(".tlt-wscroll");
    if (sc) {
      const room = work.clientHeight - (sc.getBoundingClientRect().top - work.getBoundingClientRect().top) - 32;
      const box = Math.max(320, room);
      if (Math.abs(box - sc.clientHeight) > 4) sc.style.height = `${box}px`;
    }

    // ② 日视图：时间轴格子也撑到可用高度（不然"视口中心"和"屏幕中心"不是一回事）
    // 手机档交给 CSS（max-height + 内部滚），这里写内联高度会让它等于内容高度、滚不起来
    const day = this.tier === "phone" ? null : this.contentEl.querySelector<HTMLElement>(".tlt-daygrid");
    if (day) {
      const room = work.clientHeight - (day.getBoundingClientRect().top - work.getBoundingClientRect().top) - 32;
      const box = Math.max(420, room);
      if (Math.abs(box - day.clientHeight) > 4) day.style.height = `${box}px`;
    }
  }

  private paneMilestones(): HTMLElement {
    const p = el("div", "tlt-pane");
    const ms = this.store.milestones(this.proj || undefined)
      .filter((m) => !this.q || m.name.includes(this.q) || (m.project || "").includes(this.q) || m.tasks.some((t) => t.title.includes(this.q)));
    const isDone = (m: { tasks: Task[]; meta?: { done?: boolean } }) => this.store.milestoneDone(m);
    const active = ms.filter((m) => !isDone(m));
    const finished = ms.filter(isDone);

    const head = el("div", "tlt-pane-h");
    head.append(el("span", "", T("{a} 个里程碑 · {b} 开展中 · {c} 已完成", { a: ms.length, b: active.length, c: finished.length })));
    head.appendChild(el("span", "tlt-spacer"));
    head.appendChild(this.sortControl("milestone"));
    // 新建里程碑：跟人员页的「＋ 添加成员」一个样，不用再跑去命令面板
    const addMs = el("button", "tlt-btn", T("＋ 新建里程碑"));
    addMs.dataset.newms = "1";
    addMs.onclick = () => { void this.newMilestone(); };
    head.appendChild(addMs);
    p.appendChild(head);
    this.qChip(p);
    const selDesc = this.proj ? this.store.projectDesc(this.proj) : "";
    if (selDesc) p.appendChild(el("div", "tlt-pane-sub", selDesc));
    if (!ms.length) p.appendChild(el("div", "tlt-empty", T("任务文件里用「## 里程碑名」分节，这里就会出现里程碑。")));

    // 开展中的放上面，已完成的收在下面
    const paintGroup = (group: string, list: { name: string; project: string; tasks: Task[]; meta?: { done?: boolean; doneAt?: string } }[]) => {
      if (!list.length) return;
      const gh = el("div", "tlt-ms-group");
      gh.append(el("span", "", group), el("span", "tlt-mgc", String(list.length)));
      p.appendChild(gh);
      list.forEach((m) => {
        const done = m.tasks.filter((t) => t.done).length;
        const pct = m.tasks.length ? Math.round((done / m.tasks.length) * 100) : 0;   // 0/0 不是满格
        const card = el("div", "tlt-ms" + (this.expanded.has(m.name) ? " open" : ""));
        card.dataset.ms = m.name;
        card.addEventListener("contextmenu", (ev) => {
          ev.preventDefault();
          this.milestoneMenu(card, m, { x: ev.clientX, y: ev.clientY });
        });
        const h = el("div", "tlt-ms-h");
        const dot = el("span", "tlt-dot"); dot.addClass("k-ms");
        const nameEl = el("span", "tlt-ms-n", m.name);
        const edit = el("button", "tlt-ms-edit", "✎");
        edit.title = T("编辑里程碑");
        edit.onclick = (ev) => { ev.stopPropagation(); this.promptRenameMilestone(m); };
        // 状态是显式事实：写了 [ms::] 就听它的，没写才是"任务全勾完"的派生建议
        const doneNow = isDone(m);
        const allDone = !doneNow && this.store.milestoneTasksAllDone(m);
        const toggler = el("button", "tlt-ms-edit tlt-ms-toggle");
        svgIcon(toggler, doneNow ? "undo" : "check", 12);
        if (allDone) toggler.addClass("auto");         // 任务都勾完了，提醒一下"可以标完成"
        toggler.dataset.msdone = `${m.project}::${m.name}`;
        toggler.title = doneNow ? T("标记为进行中") : T("标为已完成");
        toggler.onclick = (ev) => {
          ev.stopPropagation();
          void (async () => {
            const openCnt = m.tasks.filter((t) => !t.done).length;
            const ok = await this.store.setMilestoneDone(m.project, m.name, !doneNow);
            if (!ok) { new Notice(T("没改成功：没找到这个里程碑所在的小节")); return; }
            await this.store.load();
            await this.render();
            if (!doneNow && openCnt) {
              // 标完成但里面还有没勾的：提醒一句，但不替用户改任务
              new Notice(T("已标为完成：{n}（里面还有 {m} 条任务没勾完，只是提醒，不改它们）", { n: m.name, m: openCnt }), 5000);
            } else {
              new Notice(doneNow ? T("已退回进行中：{n}", { n: m.name }) : T("已标为完成：{n}", { n: m.name }), 2500);
            }
          })();
        };
        h.append(dot, nameEl, el("span", "tlt-ms-p", m.project));
        const bar = el("span", "tlt-pbar small");
        const fill = el("i"); fill.style.width = pct + "%";
        bar.appendChild(fill);
        if (allDone) {
          const nudge = el("span", "tlt-ms-nudge", T("可标完成"));
          h.appendChild(nudge);
        }
        const leftover = m.meta?.done ? m.tasks.filter((t) => !t.done).length : 0;
        if (leftover) {
          const warn = el("span", "tlt-ms-warnmark", "⚠");
          warn.title = T("手动标的完成，里面还有 {n} 条任务没勾完", { n: leftover });
          h.appendChild(warn);
        }
        h.append(el("span", "tlt-spacer"), bar, el("span", "tlt-ms-c", `${done}/${m.tasks.length}`), toggler, edit);
        card.appendChild(h);
        if (this.expanded.has(m.name)) {
          const body = el("div", "tlt-ms-b");
          if (m.meta?.done && m.tasks.some((t) => !t.done)) {
            body.appendChild(el("div", "tlt-ms-warn", T("这条是手动标的完成，里面还有 {n} 条任务没勾完", { n: m.tasks.filter((t) => !t.done).length })));
          }
          this.sortTasks(m.tasks).forEach((t) => body.appendChild(this.taskRow(t)));
          card.appendChild(body);
        }
        p.appendChild(card);
      });
    };
    const sortMs = (list: { name: string; project: string; tasks: Task[] }[]) =>
      this.sortBy("milestone", list, (m) => m.name, (m) => {
        const by = this.sortCfg("milestone").by;
        if (by === "progress") return this.pctOf(m.tasks);
        if (by === "created") return this.edgeDate(m.tasks, "created", true);
        if (by === "due") return this.edgeDate(m.tasks, "due", false);
        return null;
      });
    paintGroup(T("开展中"), sortMs(active));
    paintGroup(T("已完成"), sortMs(finished));
    return p;
  }

  /* ---------- 交互 ---------- */

  private bindInputs(root: HTMLElement) {
    // 就地加子项：回车落盘
    root.querySelectorAll<HTMLInputElement>("[data-stepadd]").forEach((input) => {
      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        const v = input.value.trim();
        if (!v) return;
        const task = this.findTask(input.dataset.stepadd ?? "");
        if (!task) return;
        input.value = "";
        void (async () => {
          await this.store.addStep(task, v);
          await this.refresh();
          // 光标回到子项输入框：连着登记第二条不用再点一次
          const again = this.contentEl.querySelector<HTMLInputElement>(`[data-stepadd="${task.id}"]`);
          if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
        })();
      });
    });

    const search = root.querySelector<HTMLInputElement>("[data-search]");
    if (search) {
      let composing = false;
      search.addEventListener("compositionstart", () => { composing = true; });
      search.addEventListener("compositionend", () => {
        composing = false;
        this.q = search.value.trim();
        void this.render();
      });
      search.addEventListener("input", () => {
        if (composing) return;           // 拼音还没选字，别拿半成品去筛
        this.q = search.value.trim();
        void this.render();
      });
    }

    const ideaNew = root.querySelector<HTMLInputElement>("[data-ideanew]");
    const ideaPrev = root.querySelector<HTMLElement>("[data-ideaprev]");
    if (ideaNew && ideaPrev) {
      // 只回显命中的标签；没标签就不出现（正文本身不需要预览）
      const paint = () => {
        const c = parseIdeaText(ideaNew.value.trim());
        if (!c.tags.length) { ideaPrev.empty(); ideaPrev.addClass("hide"); return; }
        ideaPrev.removeClass("hide");
        ideaPrev.empty();
        ideaPrev.createSpan({ cls: "tlt-pv-l", text: T("识别到") });
        c.tags.forEach((tg) => {
          ideaPrev.createSpan({ cls: "tlt-pv on", text: `#${tg}` });
        });
      };
      ideaNew.addEventListener("input", paint);
      paint();
    }
    if (ideaNew) {
      ideaNew.addEventListener("keydown", (e) => { void (async () => {
        if (e.key !== "Enter") return;
        const v = (e.target as HTMLInputElement).value.trim();
        if (!v) return;
        const parsed = parseIdeaText(v);
        await this.store.addIdea({ title: parsed.title, tags: parsed.tags });
        await this.refresh();
        new Notice(T("已收进想法池"));
      })(); });
    }
  }

  /** 空白处点击 → 按坐标算时间 */
  /** 周视图里点某个高度＝那天几点（15 分钟一档） */
  private timeAtY(clientY: number): string | undefined {
    const inner = this.contentEl.querySelector<HTMLElement>(".tlt-winner");
    if (!inner) return undefined;
    const top = inner.getBoundingClientRect().top;
    // 注意起点是 DAY_FROM（表格 0 像素处＝ 7:00），漏掉这一项会让每次点击都落在 7:00 附近
    const raw = DAY_FROM + ((clientY - top) / HOUR_css()) * 60;
    const mins = Math.max(DAY_FROM, Math.min(DAY_TO - 60, floorToHalfHour(raw)));
    return minToHHMM(mins);
  }

  /** 日历搜索的命中项：按标题匹配"有时间的块"（记录 + 排过期/有时间的任务） */
  private calSearchHits(): { day: string; st?: string; en?: string; title: string }[] {
    const q = this.q.trim();
    if (!q) return [];
    const out: { day: string; st?: string; en?: string; title: string }[] = [];
    for (const l of this.store.logs) {
      if (!l.due || !l.title.includes(q)) continue;
      out.push({ day: l.due, st: l.st, en: l.en, title: l.title });
    }
    for (const t of this.store.tasks) {
      if (t.kind !== "task" || !t.title.includes(q)) continue;
      const day = dayOfBlock(t);
      if (!day || (!t.st && !t.en)) continue;
      out.push({ day, st: t.st, en: t.en, title: t.title });
    }
    const today = todayISO();
    return out.sort((a, b) => Math.abs(Date.parse(a.day) - Date.parse(today)) - Math.abs(Date.parse(b.day) - Date.parse(today)));
  }

  /** 跳到某个块：切到那天的日视图、滚到它的时间，并把那个块闪两下 */
  private async gotoCalendarHit(day: string, title: string) {
    const l = this.store.logs.find((x) => x.due === day && x.title === title);
    const t = this.store.tasks.find((x) => x.kind === "task" && x.title === title && dayOfBlock(x) === day);
    const st = l?.st || t?.st || "";
    this.viewDate = day;
    this.calView = "d";
    this.scrollToMin = st ? hhmmToMin(st) : null;
    this.flashTitle = title;
    await this.render();
    window.setTimeout(() => {
      const blk = Array.from(this.contentEl.querySelectorAll<HTMLElement>(".tlt-blk"))
        .find((b) => (b.querySelector(".tlt-blk-t")?.textContent ?? "").trim() === title);
      if (!blk) return;
      blk.classList.add("tlt-flash");
      window.setTimeout(() => blk.classList.remove("tlt-flash"), 1900);
    }, 60);
  }

  private async onClick(ev: MouseEvent) {
    const t = ev.target as HTMLElement;
    // 只认视图内部的命中：closest() 会一路走到 body，
    // 而 body / workspace 上可能带着同名的 data-* 属性（实测 data-theme 会让"点哪都切主题"）
    const pick = (sel: string) => {
      const hit = t.closest<HTMLElement>(sel);
      return hit && this.contentEl.contains(hit) ? hit : null;
    };

    if (pick("[data-star]")) { this.openSheet(T("星图"), () => this.starMap()); return; }
    const dr = pick("[data-drawer]");
    if (dr) { this.openDrawer("side"); return; }

    const calgoto = pick("[data-calgoto]");
    if (calgoto) {
      const [day, title] = (calgoto.dataset.calgoto || "").split("|");
      await this.gotoCalendarHit(day, title);
      return;
    }

    const tab = pick("[data-tab]");
    if (tab) { this.tab = tab.dataset.tab!; await this.render(); return; }

    const day = pick("[data-day]");
    if (day && !pick("[data-slotgrid]")) {
      const k = day.dataset.day ?? "";
      const wkCol = pick(".tlt-wcol[data-day]");
      const mCell = pick(".tlt-mcell[data-day]");
      // 点格子里的空白＝就地建一条日程（周视图还能按点的高度给时间）；点日期数字/列头才去那天
      if (!pick("[data-goday]") && mCell && this.tier === "phone") {
        // 手机档：格子只有几十像素宽，点它是"看这天"（下面的清单跟着换），不是新建
        this.viewDate = k;
        await this.render(); return;
      }
      if (!pick("[data-goday]") && (wkCol || mCell)) {
        // 周视图按点的高度给时间；月视图没有时间轴——今天用"现在向下取到半小时"，别的日子用 09:00
        const startAt = wkCol ? this.timeAtY(ev.clientY)
          : (k === todayISO() ? minToHHMM(nowHalfHour()) : undefined);
        new QuickLogModal(this.app, this.store, k, () => { void this.refresh(); }, startAt).open();
        return;
      }
      // 周/月/年视图里点某天＝进那天的日视图（macOS 的手感）；日视图里就是切日子
      if (this.calView !== "d") this.calView = "d";
      this.viewDate = k;
      await this.render(); return;
    }

    const more = pick("[data-unsmore]");
    if (more) {
      this.unsMoreFor = this.unsMoreFor === this.viewDate ? "" : this.viewDate;
      await this.render(); return;
    }
    const daywho = pick("[data-daywho]");
    if (daywho) {
      this.store.settings.dayWho = daywho.dataset.daywho === "all" ? "all" : "me";
      const p = this.plugin as unknown as { saveUiState?: () => Promise<void> };
      try { await p.saveUiState?.(); } catch { /* 存不下不影响这次切换 */ }
      await this.render(); return;
    }
    const dayscope = pick("[data-dayscope]");
    if (dayscope) {
      const v = dayscope.dataset.dayscope;
      this.store.settings.dayScope = v === "work" || v === "personal" ? v : "all";
      const p2 = this.plugin as unknown as { saveUiState?: () => Promise<void> };
      try { await p2.saveUiState?.(); } catch { /* 同上 */ }
      await this.render(); return;
    }

    const calview = pick("[data-calview]");
    if (calview) { this.calView = (calview.dataset.calview || "d") as CalView; await this.render(); return; }

    const dnav = pick("[data-dnav]");
    if (dnav) {
      const step = Number(dnav.dataset.dnav);
      if (this.calView === "w") this.viewDate = addDays(this.viewDate, 7 * step);
      else if (this.calView === "m") {
        const d = D(this.viewDate);
        const m = new Date(d.getFullYear(), d.getMonth() + step, 1);
        this.viewDate = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-01`;
      } else if (this.calView === "y") {
        const d = D(this.viewDate);
        this.viewDate = `${d.getFullYear() + step}-01-01`;
      } else this.viewDate = addDays(this.viewDate, step);
      await this.render(); return;
    }
    if (pick("[data-today]")) { this.viewDate = todayISO(); await this.render(); return; }

    const msCard = pick("[data-ms]");
    // 点的是卡片里的任务/勾选框时，不要当成"折叠这个里程碑"
    if (msCard && !(ev.target as Element).closest("[data-task],[data-ck]")) {
      const key = msCard.dataset.ms ?? "";
      const hit = this.store.milestones().find((m) => m.name === key);
      // 记下"最后点的里程碑"：接着点新建任务时直接落到它下面
      this.msSel = hit ? { project: hit.project, name: hit.name } : null;
      if (this.expanded.has(key)) this.expanded.delete(key); else this.expanded.add(key);
      await this.render();
      return;
    }

    const itag = pick("[data-itag]");
    if (itag) {
      const v = itag.dataset.itag || "";
      if (!v) this.ideaTags.clear();
      else if (this.ideaTags.has(v)) this.ideaTags.delete(v);
      else this.ideaTags.add(v);
      await this.render();
      return;
    }

    const tagBtn = pick("[data-tag]");
    if (tagBtn) { this.taskTag = tagBtn.dataset.tag || null; await this.render(); return; }
    const staffDim = pick("[data-staffdim]");
    if (staffDim) { this.staffDim = (staffDim.dataset.staffdim || "m") as StaffDim; await this.render(); return; }

    const dim = pick("[data-dim]");
    if (dim) { this.taskDim = dim.dataset.dim as TaskDim; await this.render(); return; }


    const period = pick("[data-period]");
    if (period) { this.period = period.dataset.period as Period; await this.render(); return; }

    const pedit = pick("[data-projedit]");
    if (pedit) {
      const name = pedit.dataset.projedit ?? "";
      new ProjectInfoModal(this.app, this.store, name, (info) => {
        void (async () => {
          if (info?.renamed) await this.store.load();      // 改名后重新读盘：置顶/描述按新名字才对得上
          if (info?.renamed && this.proj === info.from) this.proj = info.to;
          await this.render();
        })();
      }).open();
      return;
    }
    const proj = pick("[data-proj]");
    if (proj) {
      const name = proj.dataset.proj ?? "";
      this.proj = this.proj === name ? null : name;
      // 点项目＝要看这个项目的活：在里程碑/任务视图里就原地筛选，其它视图（日历、人员、
      // 随手记、目标…）则切到里程碑视图——日历页点了项目却什么都没变，很像"没反应"。
      if (this.tab !== "ms" && this.tab !== "month") this.tab = "ms";
      await this.render();
      return;
    }
    if (pick("[data-projclear]")) { this.proj = null; await this.render(); return; }

    if (pick("[data-qclear]")) { this.q = ""; await this.render(); return; }
    if (pick("[data-qclear2]")) { this.quick = null; await this.render(); return; }
    if (pick("[data-qclear3]")) { this.staffOnly = null; await this.render(); return; }
    const mmode = pick("[data-mmode]");
    if (mmode) { this.monthMode = mmode.dataset.mmode === "overview" ? "overview" : "grid"; await this.render(); return; }
    if (pick("[data-newtask]")) { this.openNewTask(); return; }

    if (pick("[data-ideanewmodal]")) { new IdeaModal(this.app, this.store, undefined, () => this.refresh()).open(); return; }


    const ck = pick("[data-ck]");
    if (ck) {
      ev.stopPropagation();
      const task = this.findTask(ck.dataset.ck ?? "");
      if (task) {
        // 勾完成时如果还有没勾的子项，只提醒、不拦着
        if (!task.done && task.steps.length) {
          const open = task.steps.filter((x) => !x.done).length;
          if (open) new Notice(T("还有 {n} 个子项没勾（这次先记完成）", { n: open }), 4000);
        }
        await this.store.toggleTask(task);
        await this.refresh();
      }
      return;
    }

    const log = pick("[data-log]");
    if (log) {
      const l = this.store.logs.find((x) => x.id === log.dataset.log);
      if (l) new LogModal(this.app, this.store, l, () => this.refresh()).open();
      return;
    }

    const idea = pick("[data-idea]");
    if (idea) {
      const it = this.store.ideas.find((x) => x.id === idea.dataset.idea);
      new IdeaModal(this.app, this.store, it, () => this.refresh()).open();
      return;
    }

    if (pick("[data-addstaff]")) {
      new AddStaffModal(this.app, this.store, () => this.refresh()).open();
      return;
    }

    const staff = pick("[data-staff]");
    if (staff) {
      const s = this.store.staff.find((x) => x.name === staff.dataset.staff);
      if (s) new StaffModal(this.app, this.store, s, () => this.refresh()).open();
      return;
    }

    const sched = pick("[data-sched]");
    if (sched) {
      const t = this.findTask(sched.dataset.sched ?? "");
      if (t) await this.scheduleTask(t);
      return;
    }

    const msPeek = pick("[data-mspeek]");
    if (msPeek) {
      const [proj, name] = (msPeek.dataset.mspeek ?? "").split("::");
      const ms = this.store.milestones(proj).find((m) => m.name === name);
      if (ms) {
        new MilestonePeekModal(this.app, this.store, ms, () => {
          this.tab = "ms"; this.proj = proj || null; this.expanded.add(name); void this.render();
        }).open();
      }
      return;
    }

    const peek = pick("[data-peek]");
    if (peek) {
      const t = this.findTask(peek.dataset.peek ?? "");
      if (t) new TaskPeekModal(this.app, this.store, t, () => {
        new TaskModal(this.app, this.store, t, () => this.refresh()).open();
      }).open();
      return;
    }

    // 子项：先处理，别落到"打开任务详情"上
    const ring = pick("[data-steps]");
    if (ring) {
      const id = ring.dataset.steps ?? "";
      if (this.expandedSteps.has(id)) this.expandedSteps.delete(id); else this.expandedSteps.add(id);
      await this.render();
      return;
    }
    const scb = pick("[data-step]");
    if (scb) {
      ev.stopPropagation();
      const [tid, idx] = (scb.dataset.step ?? "").split("|");
      const tk = this.findTask(tid);
      if (tk && tk.steps[Number(idx)]) {
        await this.store.setStepDone(tk, Number(idx), !tk.steps[Number(idx)].done);
        await this.refresh();
      }
      return;
    }
    const sdel = pick("[data-stepdel]");
    if (sdel) {
      ev.stopPropagation();
      const [tid, idx] = (sdel.dataset.stepdel ?? "").split("|");
      const tk = this.findTask(tid);
      if (tk) await this.confirmDeleteStep(tk, Number(idx));
      return;
    }
    const stext = pick("[data-steptext]");
    if (stext) {
      ev.stopPropagation();
      this.editStepText(stext);
      return;
    }

    const task = pick("[data-task]");
    if (task) {
      const tk = this.findTask(task.dataset.task ?? "");
      if (tk) new TaskModal(this.app, this.store, tk, () => this.refresh()).open();
      return;
    }

    const grid = pick("[data-slotgrid]");
    if (grid && !pick(".tlt-blk")) {
      const rect = grid.getBoundingClientRect();
      const y = ev.clientY - rect.top + grid.scrollTop;
      // 默认按 30 分钟粒度向下取：点 11:13 那一段＝11:00 开始（时长默认 1 小时）
      const mins = Math.max(DAY_FROM, Math.min(DAY_TO - 60, floorToHalfHour(DAY_FROM + (y / HOUR_PX) * 60)));
      new QuickLogModal(this.app, this.store, this.viewDate, () => this.refresh(), minToHHMM(mins)).open();
    }
  }

  /**
   * 日程块：拖动改时间、拖底边改结束时间、右键出菜单。
   * 时间只按 5 分钟吸附；松手才落盘（拖的过程中只动画面）。
   */
  private wireDrag(
    blk: HTMLElement,
    body: HTMLElement,
    opts: { kind: "plan" | "log" | "tevent"; id: string; a: number; b: number; onMenu: (at: { x: number; y: number }) => void },
  ) {
    const grip = el("div", "tlt-blk-grip");
    grip.title = T("拖动改结束时间");
    blk.appendChild(grip);
    let mode: "move" | "resize" | null = null;
    let y0 = 0, a0 = opts.a, b0 = opts.b, curA = opts.a, curB = opts.b;
    const snap = (m: number) => Math.round(m / 5) * 5;
    const clamp = (a: number, b: number) => {
      const A = Math.max(DAY_FROM, Math.min(DAY_TO - 15, a));
      const B = Math.max(A + 15, Math.min(DAY_END_WRITE, b));
      return { A, B };
    };
    const paint = (A: number, B: number) => {
      blk.style.top = `${((A - DAY_FROM) / 60) * HOUR_PX}px`;
      blk.style.height = `${Math.max(26, ((B - A) / 60) * HOUR_PX)}px`;
      const m = body.querySelector(".tlt-blk-m");
      if (m) m.textContent = m.textContent?.replace(/^\d{2}:\d{2}[–-]\d{2}:\d{2}/, `${minToHHMM(A)}–${minToHHMM(B)}`) ?? m.textContent;
    };

    blk.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.onMenu({ x: ev.clientX, y: ev.clientY });
    });
    let pressTimer: number | null = null;
    let pressAt = { x: 0, y: 0 };
    let touchPress = false;
    const beginDrag = (ev: PointerEvent, m: "move" | "resize") => {
      mode = m;
      y0 = ev.clientY; a0 = curA; b0 = curB;
      blk.addClass("dragging");
      try { blk.setPointerCapture(ev.pointerId); } catch { /* 老客户端 */ }
    };
    blk.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const m: "move" | "resize" = (ev.target as HTMLElement).classList.contains("tlt-blk-grip") ? "resize" : "move";
      // 触摸屏：块身要**长按 200ms** 才能拖（否则手指一划就是滚动页面）；
      // 右下角把手是专门的拖动区，按下即拖。
      if (ev.pointerType === "touch" && m === "move") {
        touchPress = true;
        pressAt = { x: ev.clientX, y: ev.clientY };
        pressTimer = window.setTimeout(() => {
          if (!touchPress) return;
          touchPress = false;
          beginDrag(ev, "move");
        }, 200);
        ev.stopPropagation();        // 别触发"点空白新建"
        return;                      // 不 preventDefault：留给页面滚动
      }
      beginDrag(ev, m);
      ev.stopPropagation();          // 别触发"点空白新建"，也别顺手打开弹窗
      ev.preventDefault();
    });
    const cancelPress = () => {
      if (pressTimer !== null) { window.clearTimeout(pressTimer); pressTimer = null; }
      touchPress = false;
    };
    blk.addEventListener("pointermove", (ev) => {
      if (touchPress) {              // 还没到长按时长就划走了 → 当滚动，不拖
        if (Math.abs(ev.clientX - pressAt.x) > 8 || Math.abs(ev.clientY - pressAt.y) > 8) cancelPress();
        return;
      }
      if (!mode) return;
      const d = snap(((ev.clientY - y0) / HOUR_PX) * 60);
      const r = mode === "move" ? clamp(a0 + d, a0 + d + (b0 - a0)) : clamp(a0, b0 + d);
      curA = r.A; curB = r.B;
      paint(curA, curB);
    });
    let dragged = false;
    // 拖完那一下的 click 不该再打开弹窗（拖 = 改时间，不是点开）
    blk.addEventListener("click", (ev) => {
      if (!dragged) return;
      dragged = false;
      ev.stopPropagation();
      ev.preventDefault();
    }, true);
    const finish = () => {
      cancelPress();
      if (!mode) return;
      const moved = curA !== opts.a || curB !== opts.b;
      mode = null;
      blk.removeClass("dragging");
      if (moved) { dragged = true; void this.saveBlockTime(opts.kind, opts.id, curA, curB); }
    };
    blk.addEventListener("pointerup", finish);
    blk.addEventListener("pointercancel", finish);
  }

  /** 落盘：计划块写回任务的 [st::]/[en::]，记录块改行首的时间段 */
  private async saveBlockTime(kind: "plan" | "log" | "tevent", id: string, a: number, b: number) {
    const st = minToHHMM(a), en = minToHHMM(b);
    if (kind === "plan") {
      const t = this.store.tasks.find((x) => x.id === id);
      if (!t) return;
      await this.store.setField(t, "st", st);
      await this.store.setField(t, "en", en);
      t.st = st; t.en = en;                 // 内存里同步好，下次渲染自然是对的
      new Notice(T("已改到 {a}–{b}", { a: st, b: en }), 2500);
    } else {
      const l = this.store.logs.find((x) => x.id === id);
      if (!l) return;
      await this.store.setLogTime(l, st, en);
      l.st = st; l.en = en;
      new Notice(T("已改到 {a}–{b}", { a: st, b: en }), 2500);
    }
    // 拖动只改了这一个块的时间：块自己已经画好了，**不要整页重画**——
    // 重画会重建侧栏与星图，用户看到的就是"拖一下，左边和星图跳一下"。
    // 改了时间段不影响项目进度、星图（按截止日）与统计数据，所以这里不需要刷新别的面板。
  }

  /** 日程块右键菜单：编辑 / 删除（计划块是"取消排期"） */
  /**
   * 「改日期 / 时间…」：手动把一条日程挪到别的日子/时间段，不用先删再建。
   * 计划块：日期写 [plan::]（排期日），时间写 [st::]/[en::]——和拖动落盘同一套口径。
   * 记录块：日期=它记在哪一天，时间=行首那一段。
   */
  private openBlockWhen(kind: "plan" | "log" | "tevent", item: Task) {
    const day = kind === "plan" ? (item.plan || todayISO()) : (item.due || todayISO());
    new BlockWhenModal(this.app, T("改日程"), { day, st: item.st || "09:00", en: item.en || "10:00" },
      async (d, st, en) => {
        if (kind === "plan") {
          await this.store.setField(item, "plan", d);
          await this.store.setField(item, "st", st);
          await this.store.setField(item, "en", en);
        } else {
          if (d !== item.due) await this.store.moveLogToDate(item, d);
          await this.store.setLogTime(item, st, en);
        }
        new Notice(T("已改到 {d} {a}–{b}", { d, a: st, b: en }), 2500);
        await this.refresh();
      }).open();
  }

  /**
   * 恢复型定位：把"用户上次滚到的位置"补齐。
   * 挂载时的恢复写在 fitCalendarHeight 之前，而 fit 会改内容高度，可能把 scrollTop 清成 0；
   * 表现就是"拖动一个块，周视图就跳回 0 点"。这里在 fit 之后再压一次。
   */
  private reapplyStoredScroll() {
    if (this.focusPending !== null) return;              // 正在显式定位（跳转/首次打开），别抢
    if (this.tab !== "today") return;
    if (this.calView === "d" && this.dayScroll && this.dayScroll.day === this.viewDate && this.dayScroll.top > 4) {
      const g = this.contentEl.querySelector<HTMLElement>(".tlt-daygrid");
      if (g && g.clientHeight > 80 && Math.abs(g.scrollTop - this.dayScroll.top) > 2) g.scrollTop = this.dayScroll.top;
    } else if (this.calView === "w" && this.weekScroll && this.weekScroll.day === this.viewDate && this.weekScroll.top > 4) {
      const w = this.contentEl.querySelector<HTMLElement>(".tlt-wscroll");
      if (w && w.clientHeight > 80 && Math.abs(w.scrollTop - this.weekScroll.top) > 2) w.scrollTop = this.weekScroll.top;
    }
  }

  private blockMenu(kind: "plan" | "log" | "tevent", item: Task, at: { x: number; y: number }) {
    const items: { label: string; onClick: () => void | Promise<void>; danger?: boolean }[] = [];
    if (kind === "plan") {
      items.push({ label: T("打开任务"), onClick: () => new TaskModal(this.app, this.store, item, () => this.refresh()).open() });
      items.push({ label: T("改日期 / 时间…"), onClick: () => this.openBlockWhen("plan", item) });
      items.push({ label: T("写备注…"), onClick: () => {
        const day = item.plan || todayISO();
        new NoteEntryModal(this.app, this.store, item, day, () => this.refresh()).open();
      } });
      items.push({ label: T("取消排期"), danger: true, onClick: () => {
        const day = item.plan || dayOfBlock(item);
        const hasNote = !!day && !!noteEntryText(item.note || "", day).trim();
        new ConfirmModal(this.app, {
          title: T("取消排期"),
          body: hasNote
            ? T("任务本身保留；**这一天的备注**（{d}）也会一起删掉。", { d: day })
            : T("任务本身保留，只清掉排期日与时间段。"),
          ok: T("取消排期"),
        }, async (ok) => {
          if (!ok) return;
          await this.store.setField(item, "plan", null);
          await this.store.setField(item, "st", null);
          await this.store.setField(item, "en", null);
          if (day && hasNote) await this.store.setTaskNoteEntry(item, day, "");
          new Notice(T("已取消排期"), 2500);
          await this.refresh();
        }).open();
      } });
    } else if (kind === "tevent") {
      // 挂在任务上的日程事件（方案C 存在 logs 里）：打开任务 / 改日期时间 / 写这一天的工作记录 / 删掉这个块
      // 认人走 taskForEvent（同名多条按"同一天 → 同时段"挑）；挑不出来时给一份清单让用户自己点，别默认撞第一条
      const task = this.store.taskForEvent(item);
      const cands = this.store.tasks.filter((x) => x.kind === "task" && x.file === item.taskFile && x.title === item.title);
      if (task) {
        items.push({ label: T("打开任务"), onClick: () => new TaskModal(this.app, this.store, task, () => this.refresh()).open() });
      } else if (cands.length > 1) {
        items.push({ label: T("打开任务（{n} 条同名）…", { n: cands.length }), onClick: () => this.sameTitlePicker(cands, item) });
        items.push({ label: T("固定挂到某条任务…（以后直开）"), onClick: () => this.sameTitlePicker(cands, item, true) });
      }
      items.push({ label: T("改日期 / 时间…"), onClick: () => this.openBlockWhen("tevent", item) });
      items.push({ label: T("删除这个日程块"), danger: true, onClick: () => {
        const day = item.due || this.viewDate;
        const hasNote = !!task && !!noteEntryText(task.note || "", day).trim();
        new ConfirmModal(this.app, {
          title: T("删掉这个日程块"),
          body: hasNote
            ? T("任务本身保留；**这一天的备注**（{d}）也会一起删掉。", { d: day })
            : T("任务本身保留，只删掉这一天排的块。"),
          ok: T("删除"),
        }, async (ok) => {
          if (!ok) return;
          await this.store.deleteLog(item);
          if (task && hasNote) await this.store.setTaskNoteEntry(task, day, "");
          new Notice(T("已删掉这个日程块（任务本身保留）"), 2500);
          await this.refresh();
        }).open();
      } });
    } else {
      items.push({ label: T("编辑记录"), onClick: () => new LogModal(this.app, this.store, item, () => this.refresh()).open() });
      items.push({ label: T("改日期 / 时间…"), onClick: () => this.openBlockWhen("log", item) });
      items.push({ label: T("删除这条记录"), danger: true, onClick: async () => {
        await this.store.deleteLog(item);
        new Notice(T("已删除记录"), 2500);
        await this.refresh();
      } });
    }
    const anchor = this.contentEl.querySelector<HTMLElement>(".tlt-daygrid") ?? this.contentEl;
    popMenu(anchor, items, "left", at);
  }

  /** 把一条任务排进当前日期的第一个空档（排完写回 [st::] [en::]） */
  private async scheduleTask(t: Task) {
    const day = this.viewDate;
    const spans = [
      ...this.store.logs.filter((l) => l.due === day),
      ...this.store.tasks.filter((x) => x.st && !x.done && x.id !== t.id && dayOfBlock(x) === day),
    ]
      .map((b) => ({ a: hhmmToMin(b.st) || DAY_FROM, b: hhmmToMin(b.en) || (hhmmToMin(b.st) || DAY_FROM) + 30 }))
      .filter((r) => r.b > r.a)
      .sort((x, y) => x.a - y.a);

    // 今天：从"现在"开始——按 30 分钟粒度**向下取**（11:13 → 11:00，11:40 → 11:30）
    // 别的日子：从 9 点开始
    let start = 9 * 60;
    if (day === todayISO()) start = Math.max(start, nowHalfHour());
    // 往后挪到第一个不撞的空档（对齐到 30 分钟刻度）
    for (const r of spans) {
      if (start + 60 <= r.a) break;
      if (start < r.b) start = r.b;
    }
    start = floorToHalfHour(start);
    if (start + 60 > DAY_TO) { new Notice(T("这天排满了，换一天试试")); return; }
    const end = Math.min(DAY_END_WRITE, start + 60);  // 默认一小时，要细的自己拖
    // 方案C：排期＝往那天写一条**日程事件**（logs 里一行，带 [todo:: 任务文件]），
    // 任务行一个字节都不动——所以昨天排过的块还在昨天，今天再排就是"两个块"。
    await this.store.addLog(day, {
      st: minToHHMM(start), en: minToHHMM(end), title: t.title, project: t.project,
      todo: t.file + "#" + t.line,        // 行号＝同名多条时的认人线索（认的时候会核对标题，漂了还会就近找回）
    });
    this.scrollToMin = start;
    await this.refresh();
    new Notice(T("已排入 {a}–{b}", { a: minToHHMM(start), b: minToHHMM(end) }));
  }

  private async confirmDeleteStep(t: Task, index: number) {
    const st = t.steps[index];
    if (!st) return;
    new ConfirmModal(this.app, {
      title: T("删掉这条子项"),
      body: `${st.text}\n\n${T("只删子项，任务本身不动。")}`,
      ok: T("删除"),
    }, async (ok) => {
      if (!ok) return;
      await this.store.deleteStep(t, index);
      await this.refresh();
    }).open();
  }

  /** 点文字就地改：换成输入框，回车保存、Esc 取消 */
  private editStepText(span: HTMLElement) {
    const [tid, idxRaw] = (span.dataset.steptext ?? "").split("|");
    const task = this.findTask(tid);
    if (!task) return;
    const idx = Number(idxRaw);
    const input = el("input", "tlt-step-edit");
    const original = span.textContent ?? "";
    input.value = original;
    span.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const commit = (save: boolean) => { void (async () => {
      if (done) return;
      done = true;
      if (save && input.value !== original) await this.store.setStepText(task, idx, input.value);   // 没改动＝取消
      await this.refresh();
    })(); };
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.key === "Process") return;
      if (e.key === "Enter") { e.preventDefault(); commit(true); }
      if (e.key === "Escape") { e.preventDefault(); commit(false); }
    });
    input.addEventListener("blur", () => commit(true));
  }

  private findTask(id: string): Task | undefined {
    return [...this.store.tasks, ...this.store.logs].find((t) => t.id === id);
  }
}
