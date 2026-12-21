import {
  App, TAbstractFile, TFile, normalizePath } from "obsidian";
import {
  Task, Staff, Idea, Period, Goal,
  parseTaskLine, parseStaff, parseLogMonth, parseIdeaLine, parseGoalLine, cleanGoalContent, upsertNoteEntry, setNoteGeneral,
  newTaskLine, newLogLine, newGoalLine, toggleTaskLine, setTaskDue, setTaskField, stripFields, fields,
  parseLogTodo, setLogTodo,
  todayISO, monthBounds, asText,
} from "./data";

const isTaskLineRe = (l?: string) => /^\s*[-*+]\s+\[[ xX]\]/.test(l || "");

/** 这一行的「标题」是什么（任务行、日程记录行都算；判断不出来返回 undefined） */
function lineTitleAt(line: string): string | undefined {
  const t = /^(\s*)([-*+])\s+\[(.)\]\s+(.*)$/.exec(line);
  if (t) return parseTaskLine(line, { file: "", line: 0, project: "" })?.title;
  const c = /^\s*[-*+]\s+(?:(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})\s+)?(.+)$/.exec(line);
  if (c) return stripFields(c[3]).trim() || undefined;
  return undefined;
}

/**
 * 行号过期时的找回：**完整标题**精确匹配，别用 `includes` 撞到同名/近名（「工作对齐」和「工作对齐 2」是两条）。
 * 同名多条时取离旧行号最近的——宁可按近的猜，也不拿远处的同名顶包；找不到返回 -1（调用方应放弃这次写入）。
 */
function findLineByTitle(lines: string[], line: number, title: string): number {
  if (line >= 0 && line < lines.length && lineTitleAt(lines[line]) === title) return line;
  const cands: number[] = [];
  for (let i = 0; i < lines.length; i++) if (lineTitleAt(lines[i]) === title) cands.push(i);
  if (!cands.length) return -1;
  if (cands.length === 1) return cands[0];
  let best = cands[0];
  for (const c of cands) if (Math.abs(c - line) < Math.abs(best - line)) best = c;
  return best;
}

export interface TLTSettings {
  /** TLT 的根目录；下面六个路径默认都在它下面，留空表示直接用库根目录 */
  root: string;
  tasksFolder: string;
  teamFolder: string;
  logsFolder: string;
  ideasFile: string;
  /** 目标文件（一行一个方向）：TLT/goals.md */
  goalsFile: string;
  /** "这天要做的"按什么收：due＝只看截止日（默认）；span＝跨天任务在区间内每天都算 */
  dayTaskScope?: "due" | "span";
  /** 我是谁：crew 里的名字。填了之后日历清单可只显示我名下的任务 */
  whoAmI?: string;
  /** 日历清单的近期窗口：只看 📅 在「这天 + N 天」以内的（0 = 不设上限，默认 7） */
  recentDays?: number;
  /** 日历清单的人员过滤：me＝只看我的（默认，但没设「我是谁」时不生效）；all＝全部 */
  dayWho?: "me" | "all";
  /** 日历清单的归属过滤：all＝工作+个人（默认）；work；personal */
  dayScope?: "all" | "work" | "personal";
  tagsFile: string;
  defaultPeriod: Period;
  /** 工作台两侧栏是否折叠（视图状态，跟着库走） */
  sideCollapsed?: boolean;
  /**
   * 任务页哪些分组是展开的：**按组名共享**（late/todo/done/orphans/pending/wip），
   * 所以在"本月"里展开了「进行中」，切到"本周"、某个项目下也还是展开的。空/缺省＝全部折叠。
   */
  taskGroupsOpen?: string[];
  /** 「任务」页签右上角的数量角标（"今天到期 + 逾期"的未完成条数）。默认开。 */
  taskBadge?: boolean;
  /** 目标文件是否已整理成「关键词 + 内容」的一行格式（一次性迁移的标记） */
  goalsMerged?: boolean;
  /** MCP 服务（只读，仅桌面端）：给别的 agent 查任务用。默认关。 */
  mcpEnabled?: boolean;
  mcpPort?: number;
  mcpToken?: string;
  mcpBind?: "local" | "lan";
  railCollapsed?: boolean;
  /** 排序口径（老版本共用一份，现在只用于迁移） */
  sortBy?: "name" | "created" | "due";
  /** 1 = 正序，-1 = 反向（老版本共用） */
  sortDir?: 1 | -1;
  /** 日历：每周从周一（1）还是周日（0）开始 */
  weekStart?: 0 | 1;
  /** 三类东西各记各的排序：项目 / 里程碑 / 任务 */
  sortProjects?: SortCfg;
  sortMilestones?: SortCfg;
  sortTasks?: SortCfg;
}

/** 项目 / 里程碑 / 任务各自的排序口径 */
export type SortKey = "name" | "created" | "due" | "progress" | "pri";
export interface SortCfg { by: SortKey; dir: 1 | -1 }
export const SORT_KEYS: Record<"project" | "milestone" | "task", SortKey[]> = {
  project: ["name", "progress", "created", "due"],
  milestone: ["name", "created", "due", "progress"],
  task: ["name", "pri", "due", "created"],
};
export const DEFAULT_SORT: SortCfg = { by: "name", dir: 1 };
/** 选这个口径时默认往哪个方向：优先级是"紧急在前"，其余是正序 */
export const SORT_DEFAULT_DIR: Record<SortKey, 1 | -1> = { name: 1, created: 1, due: 1, progress: 1, pri: -1 };

export const DEFAULT_SETTINGS: TLTSettings = {
  root: "",
  tasksFolder: "TLT/tasks",
  teamFolder: "TLT/crew",
  logsFolder: "TLT/logs",
  ideasFile: "TLT/ideas.md",
  goalsFile: "TLT/goals.md",
  tagsFile: "TLT/tags.md",
  defaultPeriod: "m",
  sideCollapsed: false,
  railCollapsed: false,
  taskGroupsOpen: [],
  taskBadge: true,
  mcpEnabled: false,
  mcpPort: 27888,
  mcpToken: "",
  mcpBind: "local",
  sortBy: "name",
  sortDir: 1,
  weekStart: 1,
  sortProjects: { ...DEFAULT_SORT },
  sortMilestones: { ...DEFAULT_SORT },
  sortTasks: { ...DEFAULT_SORT },
};

/**
 * 根目录 → 六个默认路径。
 * 根目录是「放 TLT 目录的地方」，所以真正的数据目录是 <根目录>/TLT；
 * 留空表示放在库根目录（即 TLT/）；如果根目录本身就叫 TLT，就不再套一层。
 */
export function pathsFromRoot(root: string) {
  const base = root.trim().replace(/^\/+|\/+$/g, "").replace(/\/+/g, "/");
  const dir = !base ? "TLT" : /(^|\/)TLT$/i.test(base) ? base : `${base}/TLT`;
  const join = (sub: string) => `${dir}/${sub}`;
  return {
    tasksFolder: join("tasks"),
    teamFolder: join("crew"),
    logsFolder: join("logs"),
    ideasFile: join("ideas.md"),
    goalsFile: join("goals.md"),
    tagsFile: join("tags.md"),
  };
}

/** 受根目录管辖的六个路径 */

export const PATH_KEYS = ["tasksFolder", "teamFolder", "logsFolder", "ideasFile", "goalsFile", "tagsFile"] as const;
export type PathSettingKey = (typeof PATH_KEYS)[number];

export const PEOPLE_COLORS = ["#F0C24B", "#6C8CFF", "#27C1A3", "#B57BFF", "#F2994A", "#FF7A9C", "#5FD6B4", "#7C8BA1"];

/** 从正文开头的 frontmatter 里取 desc（不依赖 metadataCache 的索引时机） */
function textDesc(text: string): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return "";
  const line = /^desc:\s*(.*)$/m.exec(m[1]) || /^description:\s*(.*)$/m.exec(m[1]);
  if (!line) return "";
  return line[1].trim().replace(/^["']|["']$/g, "");
}

/** 从正文开头的 frontmatter 里取某个字段（如 aka） */
function textFmField(text: string, key: string): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return "";
  const line = new RegExp(`^${key}\\s*:\\s*(.*)$`, "m").exec(m[1]);
  if (!line) return "";
  return line[1].trim().replace(/^["']|["']$/g, "");
}

/**
 * 自动简称（头像框里的关键词，最多 4 个字/字母）：
 * - 名字里有中文：取"中文字最多的那个词"的前 4 个字（"pickme 标注工具研发"→「标注工具」，「示例工具」→「示例工具」）
 * - 全英文：取最后一个长度 ≥ 4 的词的前 4 个字母大写（"mvlab aula"→「AULA」，"mvlab omniwise"→「OMNI」）
 * - 兜底：整名前 4 个字符
 * 想要更贴的叫法，就在项目信息里手写「简称」（存 frontmatter：aka）——写成 2–6 个字都放得下。
 */
export function deriveAka(name: string): string {
  const tokens = name.split(/[\s\-_·/]+/).filter((x) => x.length > 1);
  const cjkCount = (t: string) => Array.from(t).filter((c) => /[\u2e80-\u9fff\uff00-\uffef]/.test(c)).length;
  const bestCjk = tokens.filter((t) => cjkCount(t) > 0).sort((a, b) => cjkCount(b) - cjkCount(a))[0];
  if (bestCjk) return Array.from(bestCjk).slice(0, 4).join("");
  const latin = tokens.filter((t) => /^[A-Za-z0-9]+$/.test(t) && t.length >= 4).pop();
  if (latin) return latin.slice(0, 4).toUpperCase();
  return Array.from(name.trim()).slice(0, 4).join("");
}

/** 关键词的"宽度单位"：中文/全角算 1，其它算 0.55——头像框的宽窄与字号都按它算 */
export function akaUnits(s: string): number {
  return Array.from(s).reduce((n, ch) => n + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55), 0);
}

/** 截到放得下的宽度（超了加省略号）；完整值留在 tooltip / 项目信息里 */
export function fitAka(s: string, maxUnits: number): string {
  if (akaUnits(s) <= maxUnits) return s;
  const chars = Array.from(s);
  while (chars.length > 1 && akaUnits(chars.join("") + "…") > maxUnits) chars.pop();
  return chars.join("") + "…";
}

export class Store {
  /** 由插件注入：store 内部改了设置时落盘 */
  onSettingsChange?: () => void | Promise<void>;
  /** 每次数据读完（load 完成）通知一声：日记块这类"不在视图里"的界面靠它跟着更新 */
  onDataChange?: () => void;
  private dataChangeTimer: number | null = null;
  private async saveSettingsSafe() { try { await this.onSettingsChange?.(); } catch { /* 存不下不影响功能 */ } }
  app: App;
  settings: TLTSettings;
  tasks: Task[] = [];
  logs: Task[] = [];
  staff: Staff[] = [];
  ideas: Idea[] = [];
  /** 目标（方向）：TLT/goals.md，一行一个 */
  goals: Goal[] = [];
  loaded = false;
  /** 正在读盘：这期间视图不要重画（数据是空的，重画会闪成空列表） */
  loading = false;

  constructor(app: App, settings: TLTSettings) {
    this.app = app;
    this.settings = settings;
  }

  /* ---------------- 读 ---------------- */

  private inFolder(path: string, folder: string) {
    const f = folder.replace(/\/+$/, "");
    return path === f || path.startsWith(f + "/");
  }

  private filesIn(folder: string): TFile[] {
    return this.app.vault.getMarkdownFiles().filter((f) => this.inFolder(f.path, folder));
  }

  /**
   * 建文件。冷启动时 Obsidian 的库索引可能还不认识已存在的文件，
   * getAbstractFileByPath 返回 null 于是走到 create，而 create 抛
   * 「File already exists.」——只要文件确实在，就不算失败。
   */
  async createSafe(path: string, content: string): Promise<void> {
    try {
      await this.app.vault.create(path, content);
    } catch (e) {
      const exists = await this.app.vault.adapter.exists(path).catch(() => false);
      if (exists) return;
      throw e;
    }
  }

  async ensureFolder(folder: string) {
    const parts = normalizePath(folder).split("/");
    let cur = "";
    for (const p of parts) {
      cur = cur ? `${cur}/${p}` : p;
      if (!this.app.vault.getAbstractFileByPath(cur)) {
        try { await this.app.vault.createFolder(cur); } catch { /* 并发创建忽略 */ }
      }
    }
  }

  /** 个人源：私用草稿，可从这里发布 */
  async ensureVault() {
    await this.ensureFolder(this.settings.tasksFolder);
    await this.ensureFolder(this.settings.teamFolder);

    await this.ensureFolder(this.settings.ideasFile.split("/").slice(0, -1).join("/") || ".");
  }

  /** 只加载一次（视图可能早于 onload 就恢复，那时数据还没读） */
  async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    await this.load();
  }

  /**
   * 读盘。**必须排队串行**：两个 load 交错跑（一个已经清空、另一个还在 await 读文件）
   * 会把同一份文件塞两遍 —— 界面上就是"每个源出现两次"。
   */
  private queue: Promise<void> = Promise.resolve();
  async load(): Promise<void> {
    const run = this.queue.then(() => this.doLoad());
    this.queue = run.then(() => { /* 上一轮出错也不卡住后面的 */ }, () => { /* 同上 */ });
    return run;
  }

  private async doLoad() {
    // 读盘期间数组是空的：这段时间**不能让视图重画**，否则侧栏会闪一下"还没有项目/0 条随手记"
    // （用户报过：折叠再展开后项目与随手记全空）。
    this.loading = true;
    try {
    this.tasks = [];
    this.logs = [];
    this.staff = [];
    this.ideas = [];
    this.goals = [];
    this.projectAkas = {};
    this.tags = [];

    // 任务：一个项目一个文件，H2 = 里程碑，缩进 checklist = 步骤
    this.projectDescs = {};
    this.projectSections = new Map();
    this.msMeta = new Map();
    this.projectPins = {};
    for (const file of this.filesIn(this.settings.tasksFolder)) {
      const text = await this.app.vault.cachedRead(file);
      const project = file.basename;
      const pfm = (this.app.metadataCache.getFileCache(file)?.frontmatter || {}) as Record<string, unknown>;
      // 描述就存在项目文件的 frontmatter（desc）。**优先读正文**：metadataCache 是异步索引出来的，
      // 刚建/刚改的文件常常还取不到 frontmatter——那样描述会被读成空，改名保存时就把 desc 行删了（用户报过）。
      this.projectDescs[project] = textDesc(text) || asText(pfm["desc"]) || asText(pfm["description"]);
      // 简称（头像上的关键词）：frontmatter 写 aka 就用手写的，否则按名字自动取
      this.projectAkas[project] = textFmField(text, "aka") || asText(pfm["aka"]);
      this.projectPins[project] = pfm["pin"] === true || pfm["pin"] === "true";
      let milestone: string | undefined;
      const sections: string[] = [];
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const h = /^##\s+(.+?)\s*$/.exec(line);
        if (h) { milestone = h[1].trim(); sections.push(milestone); continue; }
        if (/^#\s/.test(line)) { milestone = undefined; continue; }
        // 里程碑自己的状态行（不是任务）：`[ms:: 🌕] [ms-done:: 2026-11-01]`
        if (milestone && /\[ms::|\[ms-done::/.test(line)) {
          const k = `${project}::${milestone}`;
          const prev = this.msMeta.get(k) || {};
          const st = /\[ms::\s*([^\]]*)\]/.exec(line);
          if (st) prev.done = /🌕|done|完成/i.test(st[1]);
          const da = /\[ms-done::\s*([^\]]*)\]/.exec(line);
          if (da && da[1].trim()) prev.doneAt = da[1].trim();
          this.msMeta.set(k, prev);
          continue;
        }
        const t = parseTaskLine(line, { file: file.path, line: i, project, milestone });
        if (!t) continue;
        // 任务下面的整个缩进子块：缩进 checklist ＝ 子项；缩进引用行（>）＝ 备注
        // （备注和子项可以穿插；只认形态，不认位置，所以互不干扰）
        const steps: { done: boolean; text: string }[] = [];
        const noteLines: string[] = [];
        let j = i + 1;
        while (j < lines.length && /^\s{2,}/.test(lines[j])) {
          const ln = lines[j];
          const s = /^\s{2,}[-*+]\s+\[(.)\]\s+(.*)$/.exec(ln);
          if (s) steps.push({ done: s[1].toLowerCase() === "x", text: s[2].replace(/\[[a-zA-Z\u4e00-\u9fa5]+::[^\]]*\]/g, "").trim() });
          else {
            const q = /^\s{2,}>\s?(.*)$/.exec(ln);
            if (q) noteLines.push(q[1]);
          }
          j++;
        }
        if (steps.length) t.steps = steps;
        if (noteLines.length) t.note = noteLines.join("\n");
        this.tasks.push(t);
        i = j - 1;
      }
      if (sections.length) this.projectSections.set(project, sections);
    }

    // 人员：team/*.md 的 frontmatter
    const staff = this.filesIn(this.settings.teamFolder);
    staff.forEach((file, idx) => {
      const fm = (this.app.metadataCache.getFileCache(file)?.frontmatter || {}) as Record<string, unknown>;
      const s = parseStaff(file.basename, file.path, fm);
      if (!s.color) s.color = PEOPLE_COLORS[idx % PEOPLE_COLORS.length];
      this.staff.push(s);
    });

    // 记录：logs 月文件
    for (const file of this.filesIn(this.settings.logsFolder)) {
      const text = await this.app.vault.cachedRead(file);
      this.logs.push(...parseLogMonth(text, file.path));
    }

    // 想法：单文件，一行一个
    const ideasPath = normalizePath(this.settings.ideasFile);
    const ideaFile = this.asFile(this.app.vault.getAbstractFileByPath(ideasPath));
    if (ideaFile) {
      const text = await this.app.vault.cachedRead(ideaFile);
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const body: string[] = [];
        let j = i + 1;
        while (j < lines.length && /^\s{2,}>/.test(lines[j])) { body.push(lines[j].replace(/^\s*>\s?/, "")); j++; }
        const it = parseIdeaLine(lines[i], ideaFile.path, i, body.join("\n"));
        if (it) this.ideas.push(it);
        i = Math.max(i, j - 1);
      }
    }

    // 目标：单文件，一行一个（首个词＝关键词）
    const goalsPath = normalizePath(this.settings.goalsFile || "TLT/goals.md");
    const goalFile = this.asFile(this.app.vault.getAbstractFileByPath(goalsPath));
    if (goalFile) {
      const text = await this.app.vault.cachedRead(goalFile);
      text.split(/\r?\n/).forEach((line, i) => {
        const g = parseGoalLine(line, goalFile.path, i);
        if (g) this.goals.push(g);
      });
    }

    await this.loadTags();

    // 兜底去重：同一行/同一文件只留一条（保留先出现的）
    const uniqBy = <T>(list: T[], key: (x: T) => string): T[] => {
      const seen = new Set<string>();
      return list.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
    };
    this.tasks = uniqBy(this.tasks, (t) => `${t.file}#${t.line}`);
    this.logs = uniqBy(this.logs, (t) => `${t.file}#${t.line}`);
    this.staff = uniqBy(this.staff, (s) => s.file);
    this.goals = uniqBy(this.goals, (g) => g.id);

    this.loaded = true;
    // 读完通知一声（下一拍）：日记块不在视图里，不通知它就一直是旧的
    // 用 window 的定时器（弹窗兼容）；纯 node 测试环境没有 window，跳过这次通知即可
    if (this.dataChangeTimer === null && typeof window !== "undefined") {
      this.dataChangeTimer = window.setTimeout(() => {
        this.dataChangeTimer = null;
        try { this.onDataChange?.(); } catch (e) { console.warn("TLT: 数据变更回调失败", e); }
      }, 0);
    }
    } finally {
      this.loading = false;
    }
  }

  /* ---------------- 快捷命令用的读写 ---------------- */

  /** 事件流目录：<TLT>/events/YYYY-MM.md，一行一条，只追加（时间属性的底账） */
  eventsDir(): string {
    const dataDir = this.settings.tasksFolder.replace(/\/tasks\/?$/, "");
    return normalizePath(`${dataDir}/events`);
  }

  /**
   * 追加一条事件。同一分钟内的同一条事件不会重复写（重复触发只在第一次落一行）。
   * 这是"时间属性"的底账：项目/里程碑/任务的产生与结束都记在这里，供将来的时间线图谱用。
   */
  async appendEvent(ev: { kind: string; project?: string; milestone?: string; task?: string; note?: string }): Promise<void> {
    // 事件流是"底账"，写不进去最多丢一条痕迹；绝不能因为它失败，让勾选/改名这些正事半路断掉
    try { await this.appendEventInner(ev); } catch (e) { console.warn("TLT: 事件流写入失败（不影响任务本身）", e); }
  }

  private async appendEventInner(ev: { kind: string; project?: string; milestone?: string; task?: string; note?: string }): Promise<void> {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const stamp = `${day} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const parts = [stamp, ev.kind];
    if (ev.project) parts.push(`project=${ev.project.replace(/\s+/g, "_")}`);
    if (ev.milestone) parts.push(`milestone=${ev.milestone.replace(/\s+/g, "_")}`);
    if (ev.task) parts.push(`task=${ev.task.replace(/\s+/g, "_")}`);
    if (ev.note) parts.push(`note=${ev.note.replace(/\s+/g, "_")}`);
    const line = `- ${parts.join(" ")}`;

    await this.ensureFolder(this.eventsDir());
    const path = normalizePath(`${this.eventsDir()}/${day.slice(0, 7)}.md`);
    let file = this.asFile(this.app.vault.getAbstractFileByPath(path));
    if (!file) {
      await this.createSafe(path, `# 事件 ${day.slice(0, 7)}\n\n`);
      file = this.asFile(this.app.vault.getAbstractFileByPath(path));
      if (!file) return;
    }
    await this.app.vault.process(file, (data) => {
      // 同一分钟里的同一条事件只留一行（重复触发不会写两遍）
      if (data.split("\n").some((l) => l.trim() === line.trim())) return data;
      return data.replace(/\s*$/, "") + `\n${line}\n`;
    });
  }

  /** 归档目录：和 tasks 同一个 TLT 目录下的 archive/（跟着任务目录走，不额外加设置项） */
  archiveDir(): string {
    const dataDir = this.settings.tasksFolder.replace(/\/tasks\/?$/, "");
    return normalizePath(`${dataDir}/archive`);
  }

  /** 任务目录下的项目文件（不看有没有任务，空项目也列出来） */
  projectFiles(): TFile[] {
    return this.filesIn(this.settings.tasksFolder).slice().sort((a, b) => a.basename.localeCompare(b.basename));
  }

  /** 读一个项目文件里的任务行（行号 + 所属里程碑 + 勾选状态 + 原文） */
  async projectTaskLines(file: TFile): Promise<{ line: number; raw: string; title: string; done: boolean; milestone: string }[]> {
    const text = await this.app.vault.cachedRead(file);
    const lines = text.split(/\r?\n/);
    const out: { line: number; raw: string; title: string; done: boolean; milestone: string }[] = [];
    let milestone = "";
    lines.forEach((ln, i) => {
      const h = /^##\s+(.+?)\s*$/.exec(ln);
      if (h) { milestone = h[1].trim(); return; }
      if (/^#\s/.test(ln)) { milestone = ""; return; }
      const m = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(ln);
      if (!m) return;
      const title = m[2].replace(/\[[a-zA-Z\u4e00-\u9fa5]+::[^\]]*\]/g, "")
        .replace(/\s*[🛫📅➕✅⏫🔼🔽⏬🔁🏁](\s*\d{4}-\d{2}-\d{2})?/gu, " ")   // 行内标记与日期标记都不进标题
        .replace(/\s{2,}/g, " ").trim();
      out.push({ line: i, raw: ln, title, done: m[1].toLowerCase() === "x", milestone });
    });
    return out;
  }

  /** 把项目文件移进归档目录（文件还在库里，只是不再出现在工作台） */
  async archiveProject(file: TFile): Promise<boolean> {
    await this.ensureFolder(this.archiveDir());
    const dir = this.archiveDir();
    let target = normalizePath(`${dir}/${file.name}`);
    let n = 2;
    while (this.app.vault.getAbstractFileByPath(target)) {
      target = normalizePath(`${dir}/${file.basename}-${n}.md`);
      n++;
    }
    await this.app.fileManager.renameFile(file, target);
    return true;
  }

  /** 归档区里的项目文件（已归档项目） */
  archivedProjects(): TFile[] {
    return this.filesIn(this.archiveDir()).slice().sort((a, b) => a.basename.localeCompare(b.basename));
  }

  /** 把归档的项目搬回任务目录（同名已存在时加序号，不覆盖） */
  async restoreProject(file: TFile): Promise<string | null> {
    await this.ensureFolder(this.settings.tasksFolder);
    const dir = this.settings.tasksFolder;
    let target = normalizePath(`${dir}/${file.name}`);
    let n = 2;
    while (this.app.vault.getAbstractFileByPath(target)) {
      target = normalizePath(`${dir}/${file.basename}-${n}.md`);
      n++;
    }
    await this.app.fileManager.renameFile(file, target);
    await this.appendEvent({ kind: "project.restored", project: file.basename });
    return target;
  }

  /** 项目描述（存在项目文件 frontmatter 的 desc 里） */
  projectDesc(name: string): string {
    return this.projectDescs[name] || "";
  }

  /** 项目简称（头像上的关键词）：手写的 aka 优先，没有就按名字自动取 */
  projectAka(name: string): string {
    return this.projectAkas[name] || deriveAka(name);
  }
  private projectDescs: Record<string, string> = {};
  private projectAkas: Record<string, string> = {};
  /** 每个项目文件里的 ## 小节名（含还没有任务的空小节）：新建里程碑后要立刻看得见 */
  private projectSections = new Map<string, string[]>();
  /** 里程碑的显式状态（写在 ## 小节里的 `[ms:: 🌕] [ms-done:: 日期]` 那行），键＝`项目::里程碑` */
  private msMeta = new Map<string, { done?: boolean; doneAt?: string }>();
  private projectPins: Record<string, boolean> = {};

  /** 项目是否置顶（项目文件 frontmatter 的 pin: true） */
  isPinned(name: string): boolean { return !!this.projectPins[name]; }

  /** 置顶 / 取消置顶：写进项目文件的 frontmatter */
  async setProjectPin(name: string, on: boolean): Promise<boolean> {
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${name}.md`);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const stripped = data.replace(/^pin:.*\r?\n/m, "");
      const hasFm = /^---\r?\n/.test(stripped);
      const end = hasFm ? stripped.indexOf("\n---", 3) : -1;
      const head = hasFm && end > 0 ? stripped.slice(0, end) : "";
      const rest = hasFm && end > 0 ? stripped.slice(end) : stripped;
      if (!on) return hasFm ? `${head}${rest}` : rest;
      return hasFm ? `${head}\npin: true${rest}` : `---\npin: true\n---\n\n${stripped}`;
    });
    this.projectPins[name] = on;
    return true;
  }

  /**
   * 项目信息：改名称（= 改文件名）与描述。
   * 改名会顺带把日志里的 [proj:: 旧名] 一起改掉，否则原来记的"做了什么"会对不上项目。
   */
  async setProjectInfo(from: string, to: string, desc: string, aka = ""): Promise<{ ok: boolean; renamed: boolean; logs: number }> {
    const clean = to.trim().replace(/[\\/:*?"<>|]/g, "");
    if (!clean) return { ok: false, renamed: false, logs: 0 };
    let file = await this.fileByPath(`${this.settings.tasksFolder}/${from}.md`);
    if (!file) return { ok: false, renamed: false, logs: 0 };

    // 写描述与简称：项目文件 frontmatter 的 desc / aka（不碰标题下你自己写的那段 > 说明）
    const wantDesc = desc.trim();
    const wantAka = aka.trim().replace(/\r?\n/g, " ");
    await this.app.vault.process(file, (data) => {
      const stripped = data.replace(/^desc:.*\r?\n/m, "").replace(/^aka:.*\r?\n/m, "");
      const hasFm = /^---\r?\n/.test(stripped);
      const end = hasFm ? stripped.indexOf("\n---", 3) : -1;
      const head = hasFm && end > 0 ? stripped.slice(0, end) : "";
      const rest = hasFm && end > 0 ? stripped.slice(end) : stripped;
      const add: string[] = [];
      if (wantDesc) add.push(`desc: ${wantDesc.replace(/\r?\n/g, " ")}`);
      if (wantAka) add.push(`aka: ${wantAka}`);
      if (!add.length) return hasFm ? `${head}${rest}` : rest;      // 都清空＝把这两行删掉
      const body2 = add.map((l) => `\n${l}`).join("");
      return hasFm ? `${head}${body2}${rest}` : `---${body2}\n---\n\n${stripped}`;
    });
    this.projectDescs[clean] = wantDesc;
    this.projectAkas[clean] = wantAka;
    if (clean === from) return { ok: true, renamed: false, logs: 0 };
    // 改名等于换了 key：描述和置顶状态都要跟着搬，否则"改完名置顶就没了"（用户报过）
    if (this.projectPins[from]) { this.projectPins[clean] = true; delete this.projectPins[from]; }
    if (this.projectDescs[from] !== undefined) { this.projectDescs[clean] = this.projectDescs[from]; delete this.projectDescs[from]; }
    if (this.projectAkas[from] !== undefined) { this.projectAkas[clean] = this.projectAkas[from]; delete this.projectAkas[from]; }

    // 改名：项目文件改名 + 日志里的 [proj::] 跟过来
    let target = normalizePath(`${this.settings.tasksFolder}/${clean}.md`);
    if (this.asFile(this.app.vault.getAbstractFileByPath(target))) {
      let i = 2;
      while (this.asFile(this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.tasksFolder}/${clean} ${i}.md`)))) i++;
      target = normalizePath(`${this.settings.tasksFolder}/${clean} ${i}.md`);
    }
    // 标题行也跟着改名（# 项目名 就是项目的显示名）。
    // 注意：**只有 frontmatter 之后才算标题**；没有标题就插在 frontmatter 之后——
    // 插到文件最前面会把 --- 顶下去，Obsidian 就不认 frontmatter 了（描述会"消失"）。
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let fmEnd = -1;
      if (/^---\s*$/.test(lines[0] ?? "")) {
        for (let i = 1; i < lines.length; i++) if (/^---\s*$/.test(lines[i])) { fmEnd = i; break; }
      }
      const i = lines.findIndex((l, idx) => idx > fmEnd && /^#\s+/.test(l));
      if (i >= 0) { lines[i] = `# ${clean}`; return lines.join("\n"); }
      lines.splice(fmEnd + 1, 0, `# ${clean}`, "");
      return lines.join("\n");
    });
    await this.app.fileManager.renameFile(file, target);
    let logs = 0;
    for (const lf of this.filesIn(this.settings.logsFolder)) {
      let touched = false;
      await this.app.vault.process(lf, (data) => {
        const next = data.replace(new RegExp(`\\[proj::\\s*${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`, "g"), `[proj:: ${clean}]`);
        if (next !== data) { touched = true; return next; }
        return data;
      });
      if (touched) logs++;
    }
    await this.appendEvent({ kind: "project.renamed", project: clean, note: from });
    return { ok: true, renamed: true, logs };
  }

  /** 新建项目文件 */
  async createProject(name: string): Promise<boolean> {
    const clean = name.trim().replace(/[\\/:*?"<>|]/g, "");
    if (!clean) return false;
    const path = normalizePath(`${this.settings.tasksFolder}/${clean}.md`);
    await this.ensureFolder(this.settings.tasksFolder);
    if (this.app.vault.getAbstractFileByPath(path)) return false;
    await this.createSafe(path, `# ${clean}\n\n## 第一个里程碑\n\n- [ ] 示例任务，改成你自己的 🛫 ${todayISO()} 📅 ${todayISO()} [pri:: 1]\n`);
    await this.appendEvent({ kind: "project.created", project: clean });
    return true;
  }

  /** 重命名里程碑：改项目文件里的 `## 标题`（同名已存在则拒绝） */
  async renameMilestone(project: string, from: string, to: string): Promise<boolean> {
    const clean = to.trim();
    if (!clean || clean === from) return false;
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const head = (l: string) => (/^##\s+/.test(l) ? l.replace(/^##\s+/, "").trim() : null);
      const i = lines.findIndex((l) => head(l) === from);
      if (i < 0) return data;
      if (lines.some((l, j) => j !== i && head(l) === clean)) return data;   // 重名，别撞
      lines[i] = `## ${clean}`;
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  /** 给项目加一个里程碑（## 小节） */
  async addMilestone(project: string, name: string): Promise<boolean> {
    const clean = name.trim();
    if (!clean) return false;
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const esc = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (lines.some((l) => new RegExp(`^##\\s+${esc}\\s*$`).test(l))) return data;
      while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
      lines.push("", `## ${clean}`, "");
      return lines.join("\n");
    });
    await this.appendEvent({ kind: "ms.created", project, milestone: clean });
    return true;
  }

  /**
   * 删除里程碑：只删 `## 小节` 这一行和它的状态行，
   * **里面的任务不删**——搬出小节、挪到文件里第一个 `##` 之前（＝"不归里程碑"）。
   */
  async deleteMilestone(project: string, name: string): Promise<boolean> {
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    let touched = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const head = lines.findIndex((l) => new RegExp(`^##\\s+${esc}\\s*$`).test(l));
      if (head < 0) return data;
      let end = lines.length;
      for (let i = head + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) { end = i; break; }
      // 小节里除状态行以外的内容（任务 + 子项 + 说明），保留原顺序、去掉首尾空行
      const keep = lines.slice(head + 1, end).filter((l) => !/\[ms::|\[ms-done::/.test(l));
      while (keep.length && keep[0].trim() === "") keep.shift();
      while (keep.length && keep[keep.length - 1].trim() === "") keep.pop();
      // 剩下：原文去掉这一节（并把它留下的连续空行收成一个）
      const rest = [...lines.slice(0, head), ...lines.slice(end)];
      const out: string[] = [];
      for (const l of rest) {
        if (l.trim() === "" && out.length && out[out.length - 1].trim() === "") continue;
        out.push(l);
      }
      if (keep.length) {
        // 落点：第一个 ## 之前；没有 ## 就接在末尾
        let at = out.findIndex((l) => /^##\s/.test(l));
        if (at < 0) at = out.length;
        while (at > 0 && out[at - 1].trim() === "") at--;        // 贴到上一段之后，不留双空行
        out.splice(at, 0, ...keep, "");
        if (out[at + keep.length + 1] !== undefined && out[at + keep.length + 1].trim() === "") out.splice(at + keep.length + 1, 1);
      }
      touched = true;
      return out.join("\n");
    });
    if (!touched) return false;
    await this.appendEvent({ kind: "ms.deleted", project, milestone: name });
    return true;
  }

  /* ---------------- 写 ---------------- */

  private asFile(f: TAbstractFile | null | undefined): TFile | null {
    return f instanceof TFile ? f : null;
  }

  private async fileByPath(path: string): Promise<TFile | null> {
    return this.asFile(this.app.vault.getAbstractFileByPath(normalizePath(path)));
  }

  /**
   * 按 id（`file#行号`）取任务；行号漂了就只认**唯一同名**。
   * 同名多条且 id 对不上时返回 undefined——宁可这次不刷新，也不能把同名另一条的子项顶到界面上。
   */
  taskByIdentity(id: string, file: string, title: string): Task | undefined {
    const byId = this.tasks.find((t) => t.id === id);
    if (byId) return byId;
    const same = this.tasks.filter((t) => t.file === file && t.title === title);
    return same.length === 1 ? same[0] : undefined;
  }

  /** 只改目标那一行，不重写整个文件 */
  /**
   * 改某一行。**行号可能会漂**（同一文件里别处增删过行，比如刚在别处加了子项），
   * 所以先核对这一行是不是那条任务：对不上就按标题找回来；
   * 还是找不到就**不写**——宁可这次没生效，也不能把改动写到别人头上。
   */
  async patchLine(path: string, lineNo: number, fn: (line: string) => string, title?: string) {
    const file = await this.fileByPath(path);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const onLine = lines[lineNo];
      let i = lineNo;
      const wrong = title
        ? !isTaskLineRe(onLine) || lineTitleAt(onLine) !== title
        : !isTaskLineRe(onLine);
      if (wrong) {
        i = title ? findLineByTitle(lines, lineNo, title) : -1;
        if (i < 0 && !title && isTaskLineRe(onLine)) i = lineNo;
      }
      if (i < 0 || i >= lines.length) {
        console.warn("TLT: 找不到要改的那一行，这次跳过", path, lineNo, title || "");
        return data;
      }
      lines[i] = fn(lines[i]);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  /** 删除一条任务（连同它下面缩进的步骤） */
  /** 按文件 + 行号删掉一条任务（含紧跟的缩进步骤）。行号对不上时按标题兜底找一次。 */
  async removeTaskAt(file: TFile, line: number, title?: string): Promise<boolean> {
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = line;
      if (!isTaskLineRe(lines[start]) || (title && lineTitleAt(lines[start] || "") !== title)) {
        start = title ? findLineByTitle(lines, line, title) : -1;
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[end])) end++;
      lines.splice(start, end - start);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  /* ---------------- 子项（两格缩进的 checklist，只有内容与完成态） ---------------- */

  /** 在项目文件里定位某个任务行（行号可能过期：按**完整标题**找回，同名多条取最近的一条） */
  private findTaskLine(lines: string[], t: Task): number {
    return findLineByTitle(lines, t.line, t.title);
  }

  /** 任务行下面那串缩进 checklist 的范围 [start, end) */
  private stepRange(lines: string[], taskLine: number): { start: number; end: number } {
    let end = taskLine + 1;
    while (end < lines.length && /^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[end])) end++;
    return { start: taskLine + 1, end };
  }

  /** 加一条子项（插在这条任务已有子项之后；没有就直接跟在任务行后） */
  async addStep(t: Task, text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const file = await this.fileByPath(t.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const at = this.findTaskLine(lines, t);
      if (at < 0) return data;
      const { end } = this.stepRange(lines, at);
      lines.splice(end, 0, `  - [ ] ${clean}`);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  /** 勾 / 取消勾某一条子项 */
  async setStepDone(t: Task, index: number, done: boolean): Promise<boolean> {
    return this.patchStep(t, index, (ln) => ln.replace(/^(\s*[-*+]\s+\[).(\])/, `$1${done ? "x" : " "}$2`));
  }

  /** 改子项文字 */
  async setStepText(t: Task, index: number, text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    return this.patchStep(t, index, (ln) => ln.replace(/^(\s*[-*+]\s+\[[ xX]\]\s+).*$/, `$1${clean}`));
  }

  /** 删掉某一条子项 */
  async deleteStep(t: Task, index: number): Promise<boolean> {
    const file = await this.fileByPath(t.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const at = this.findTaskLine(lines, t);
      if (at < 0) return data;
      const { start, end } = this.stepRange(lines, at);
      const target = start + index;
      if (target < start || target >= end) return data;
      lines.splice(target, 1);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  private async patchStep(t: Task, index: number, fn: (line: string) => string): Promise<boolean> {
    const file = await this.fileByPath(t.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const at = this.findTaskLine(lines, t);
      if (at < 0) return data;
      const { start, end } = this.stepRange(lines, at);
      const target = start + index;
      if (target < start || target >= end) return data;
      lines[target] = fn(lines[target]);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  async deleteTask(t: Task) {
    const file = await this.fileByPath(t.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = t.line;
      if (!isTaskLineRe(lines[start]) || lineTitleAt(lines[start] || "") !== t.title) {
        start = findLineByTitle(lines, t.line, t.title);
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[end])) end++;
      lines.splice(start, end - start);
      return lines.join("\n");
    });
    return true;
  }

  async toggleTask(t: Task) {
    const today = todayISO();
    // 目标状态以**文件里那一行**为准，不看内存里的 t.done：
    // 日记块这类"块自己重画"的入口拿到的可能是旧对象，信旧状态会导致连点两次等于没点。
    let willBeDone = !t.done;
    // 勾上：补 [done:: 日期]；取消勾选：把 [done::] 去掉（重开就重开，别留旧完成时间）
    const ok = await this.patchLine(t.file, t.line, (raw) => {
      willBeDone = !/^\s*[-*+]\s+\[x\]/i.test(raw);
      const next = toggleTaskLine(raw);
      return setTaskField(next, "done", willBeDone ? today : null);
    }, t.title);
    await this.appendEvent({
      kind: willBeDone ? "task.done" : "task.reopen",
      project: t.project, task: t.title,
    });
    return ok;
  }

  /**
   * 补改完成时间（忘了按时勾选时用）。
   * 只认已完成的任务：把 `[done::]` 改成指定日期，`[x]` 保持。
   * date 传 null 表示把完成时间清掉（仍然保持已完成，只是不再记日期）。
   */
  async setDoneAt(t: Task, date: string | null) {
    const ok = await this.patchLine(t.file, t.line, (raw) => {
      const done = toggleTaskLine(raw, true);
      return setTaskField(done, "done", date);
    }, t.title);
    if (ok) await this.appendEvent({ kind: "task.doneAt", project: t.project, task: t.title, note: date || "" });
    return ok;
  }

  async setDue(t: Task, due: string) {
    return this.patchLine(t.file, t.line, (l) => setTaskDue(l, due), t.title);
  }

  /** 改任务的开始日（🛫）；传空串表示删掉 */
  async setStart(t: Task, start: string) {
    return this.patchLine(t.file, t.line, (l) => {
      if (!start) return l.replace(/\s*🛫\s*\d{4}-\d{2}-\d{2}/g, "");
      if (/🛫\s*\d{4}-\d{2}-\d{2}/.test(l)) return l.replace(/🛫\s*\d{4}-\d{2}-\d{2}/, `🛫 ${start}`);
      return l.replace(/(\[[^\]]*\]\s*)?$/, (tail) => ` 🛫 ${start}${tail}`);
    }, t.title);
  }

  async setField(t: Task, key: string, value: string | number | null) {
    return this.patchLine(t.file, t.line, (l) => setTaskField(l, key, value), t.title);
  }

  /** 改任务标题：只换标题，🛫/📅 与 [field::] 段原样留在后面 */
  async setTitle(t: Task, title: string) {
    const body = title.trim();
    if (!body) return false;
    const fromTitle = t.title;                 // 改名前的旧标题：同步事件行时按它认领，别把别的任务的事件也改了
    const ok = await this.patchLine(t.file, t.line, (l) => {
      const m = /^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/.exec(l);
      if (!m) return l;
      const rest = m[2];
      const dates = (rest.match(/(?:🛫|📅|✅)\s*\d{4}-\d{2}-\d{2}/g) || []).join(" ");
      const fields = (rest.match(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g) || []).join(" ");
      const tail = [dates, fields].filter(Boolean).join(" ");
      return `${m[1]}${body}${tail ? " " + tail : ""}`;
    }, t.title);
    // 方案C：日程事件行里的标题是任务的镜像，改名后一起同步（不然块上还挂着老名字）
    if (ok) await this.syncTaskEventTitles(t, body, fromTitle);
    return ok;
  }

  /**
   * 任务改名后：把**这条任务名下**的日程事件行标题换成新的。
   *
   * 关键：一个项目文件（[todo::] 指向的那个）里有很多条任务，事件行上的 `[todo:: 文件]`
   * 只说明"哪个文件"，**认哪条任务要看行上的标题**。所以只改「标题 === 改名前的旧标题」的行；
   * 以前按文件一刀切，改一条任务会把同文件里其它任务的日程块全部改名（用户 2026-12-11 报）。
   */
  async syncTaskEventTitles(t: Task, title: string, fromTitle = t.title): Promise<number> {
    let n = 0;
    const paths = [...new Set(this.logs.filter((l) => l.taskFile === t.file).map((l) => l.file))];
    for (const path of paths) {
      const file = await this.fileByPath(path);
      if (!file) continue;
      await this.app.vault.process(file, (data) => data.split(/\r?\n/).map((line) => {
        const m0 = /^\s*[-*+]\s+/.test(line) ? line : "";            // 只看列表行
        if (!m0 || parseLogTodo(fields(line)["todo"]).file !== t.file) return line;
        const m = /^(\s*[-*+]\s+(?:\d{2}:\d{2}\s*(?:[–-]|~)\s*\d{2}:\d{2}\s+)?)(.*)$/.exec(line);
        if (!m) return line;
        const cur = m[2].replace(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g, "").trim();
        if (cur !== fromTitle) return line;    // 不是这条任务的事件——别动
        const fieldText = (m[2].match(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g) || []).join(" ");
        n += 1;
        return `${m[1]}${title}${fieldText ? " " + fieldText : ""}`;
      }).join("\n"));
    }
    return n;
  }

  /**
   * 把一条日程记录**明确**挂到某条任务上：把 `[todo::]` 写成 `路径#行号`。
   * 用户在同名多条里手动指定过之后，下次点这个块就能直接打开那一条（不用再猜）。
   */
  async linkLogToTask(log: Task, t: Task): Promise<boolean> {
    return this.patchLine(log.file, log.line, (raw) => setLogTodo(raw, `${t.file}#${t.line}`), log.title);
  }

  /**
   * 一条日程事件到底挂在哪条任务上。
   * 标题同名多条（比如一个文件里有 3 条「工作对齐」）时，按证据挑：**先看同一天**
   * （块画在哪天＝任务的 plan／完成日／截止日，"和日历块一个口径"），再看时段一致；
   * 都挑不出来就**不认**——当普通记录显示，也绝不默认撞第一条（点开会开到别人身上、
   * 勾子项勾到别人家）。标题对不上时，只有该文件里只有一条任务才敢兜底。
   */
  taskForEvent(log: Task): Task | undefined {
    if (!log.taskFile) return undefined;
    const same = this.tasks.filter((x) => x.kind === "task" && x.file === log.taskFile);
    const titled = same.filter((x) => x.title === log.title);
    if (titled.length === 1) return titled[0];
    if (titled.length > 1) {
      // ① 行号线索优先（用户「固定挂到…」或排期时写下的 `[todo:: 路径#行号]`）：
      //    行号对得上就用它；漂了就取离线索最近的一条
      if (log.taskLine !== undefined) {
        const exact = titled.find((x) => x.line === log.taskLine);
        if (exact) return exact;
        let near = titled[0];
        for (const x of titled) if (Math.abs(x.line - log.taskLine) < Math.abs(near.line - log.taskLine)) near = x;
        return near;
      }
      const day = log.due || "";
      const dayOf = (x: Task) => x.plan || (x.done && x.doneAt ? x.doneAt : x.due || "");
      const byDay = day ? titled.filter((x) => dayOf(x) === day) : [];
      if (byDay.length === 1) return byDay[0];
      if (byDay.length > 1) {
        const byTime = byDay.filter((x) => !!x.st && x.st === log.st && (x.en || "") === (log.en || ""));
        if (byTime.length === 1) return byTime[0];
      }
      return undefined;   // 同名多条又认不出是哪一条：别猜
    }
    return same.length === 1 ? same[0] : undefined;
  }

  /** 把一条任务（连同缩进步骤）搬到另一个项目/里程碑下 */
  async moveTask(t: Task, project: string, milestone?: string) {
    const src = await this.fileByPath(t.file);
    if (!src) return false;
    let raw = "";
    await this.app.vault.process(src, (data) => {
      const lines = data.split(/\r?\n/);
      const start = t.line;
      if (!/^\s*[-*+]\s+\[[ xX]\]/.test(lines[start] || "")) return data;   // 行号漂了就别动
      let end = start + 1;
      while (end < lines.length && /^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[end])) end++;
      raw = lines.slice(start, end).join("\n");
      lines.splice(start, end - start);
      return lines.join("\n");
    });
    if (!raw) return false;
    await this.insertBlock(project, milestone, raw);
    return true;
  }

  /** 把一段原始行插到项目文件的里程碑下（没有就补 H2） */
  private async insertBlock(project: string, milestone: string | undefined, block: string) {
    await this.ensureFolder(this.settings.tasksFolder);
    const path = normalizePath(`${this.settings.tasksFolder}/${project}.md`);
    const file = await this.fileByPath(path);
    if (!file) {
      const head = `# ${project}\n\n${milestone ? `## ${milestone}\n\n` : ""}${block}\n`;
      await this.createSafe(path, head);
      return;
    }
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      if (milestone) {
        const h = lines.findIndex((l) => new RegExp(`^##\\s+${milestone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`).test(l));
        if (h >= 0) {
          let anchor = h + 1;
          for (let i = h + 1; i < lines.length; i++) {
            if (/^#{1,2}\s/.test(lines[i])) break;
            if (/^\s*[-*+]\s+\[.\]/.test(lines[i])) anchor = i + 1;
          }
          lines.splice(anchor, 0, ...block.split("\n"));
          return lines.join("\n");
        }
        lines.push("", `## ${milestone}`, "", ...block.split("\n"));
        return lines.join("\n");
      }
      lines.push(...block.split("\n"));
      return lines.join("\n");
    });
  }

  /** 追加任务到项目文件；若里程碑段落不存在则补 H2 */
  async addTask(project: string, milestone: string | undefined, t: Partial<Task> & { title: string }) {
    await this.ensureFolder(this.settings.tasksFolder);
    if (!t.created) t = { ...t, created: todayISO() };      // 生命周期时间：创建
    await this.appendEvent({ kind: "task.created", project, task: t.title, milestone });
    const path = normalizePath(`${this.settings.tasksFolder}/${project}.md`);
    let file = await this.fileByPath(path);
    const line = newTaskLine(t);
    // 子项跟在任务行下面（两空格缩进的 checklist）
    const block = [line, ...(t.steps ?? []).map((x) => `  - [${x.done ? "x" : " "}] ${x.text}`)];
    if (!file) {
      const head = `# ${project}\n\n${milestone ? `## ${milestone}\n\n` : ""}${block.join("\n")}\n`;
      await this.createSafe(path, head);
      return;
    }
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      if (milestone) {
        const h = lines.findIndex((l) => new RegExp(`^##\\s+${milestone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`).test(l));
        if (h >= 0) {
          let anchor = h + 1;
          for (let i = h + 1; i < lines.length; i++) {
            if (/^#{1,2}\s/.test(lines[i])) break;
            if (/^\s*[-*+]\s+\[.\]/.test(lines[i])) anchor = i + 1;
          }
          lines.splice(anchor, 0, ...block);
          return lines.join("\n");
        }
        lines.push("", `## ${milestone}`, "", ...block);
        return lines.join("\n");
      }
      lines.push(...block);
      return lines.join("\n");
    });
  }

  /** 追加记录到月文件（按 ## 日期分节） */
  async addLog(dateISO: string, rec: { st?: string; en?: string; title: string; project?: string; body?: string; todo?: string }) {
    await this.ensureFolder(this.settings.logsFolder);
    const month = dateISO.slice(0, 7);
    const path = normalizePath(`${this.settings.logsFolder}/${month}.md`);
    let file = await this.fileByPath(path);
    const body = newLogLine(rec);
    if (!file) {
      await this.createSafe(path, `# 记录 ${month}\n\n## ${dateISO}\n\n${body}\n`);
      return;
    }
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const h = lines.findIndex((l) => new RegExp(`^##\\s+${dateISO}\\s*$`).test(l));
      if (h < 0) {
        lines.push("", `## ${dateISO}`, "", body);
        return lines.join("\n");
      }
      let anchor = h + 1;
      for (let i = h + 1; i < lines.length; i++) {
        if (/^##\s/.test(lines[i])) break;
        if (/^\s*[-*+]\s+/.test(lines[i])) {
          anchor = i + 1;
          while (anchor < lines.length && /^\s{2,}>/.test(lines[anchor])) anchor++;
        }
      }
      lines.splice(anchor, 0, body);
      return lines.join("\n");
    });
  }

  /** 改写记录正文：替换该行后面的引用块 */
  /** 改一条记录的时间段（日程拖拽用）：只动行首的 09:30–11:00 那一截 */
  async setLogTime(log: Task, st: string, en: string): Promise<boolean> {
    const file = await this.fileByPath(log.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const hit = (l: string) => /^\s*[-*+]\s+\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\s+/.test(l) && l.includes(log.title);
      let i = log.line >= 0 && lines[log.line] && hit(lines[log.line]) ? log.line : lines.findIndex(hit);
      if (i < 0) return data;
      lines[i] = lines[i].replace(/^(\s*[-*+]\s+)\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}(\s+)/, `$1${st}–${en}$2`);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }

  /**
   * 改一条记录：标题 / 正文都能改。
   * 行首的 `09:30–11:00` 和行尾的字段（[proj::] / [kind::]）都原样保留，只换中间那截标题。
   */
  async updateLog(log: Task, patch: { title?: string; body?: string }) {
    const file = await this.fileByPath(log.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = log.line;
      if (!/^\s*[-*+]\s+/.test(lines[start] || "")) {
        start = lines.findIndex((l) => l.includes(log.title) && /^\s*[-*+]\s+/.test(l));
        if (start < 0) return data;
      }
      const next = patch.title?.trim();
      if (next) {
        // 行首时间段 + 标题 + 行尾字段（字段里可能带 [[双链]]，所以按"最后一个字段起点"切）
        const m = /^(\s*[-*+]\s+(?:\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\s+)?)([\s\S]*?)((?:\s+\[[^\]]*(?:\]\][^\]]*)*\])*)\s*$/.exec(lines[start]);
        if (m) lines[start] = `${m[1]}${next}${m[3] ? " " + m[3].trim() : ""}`;
      }
      if (patch.body !== undefined) {
        let end = start + 1;
        while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
        const quoted = patch.body.trim() ? patch.body.trim().split(/\r?\n/).map((l) => `  > ${l}`) : [];
        lines.splice(start + 1, end - start - 1, ...quoted);
      }
      return lines.join("\n");
    });
    return true;
  }

  /**
   * 找到"这条任务/记录自己的缩进子块"的起止行，以及其中 `  > ` 备注行的行号。
   * 任务版和记录版的区别：任务的备注上面可能夹着子项，所以要扫**整个子块**，不能只看紧邻的行。
   */
  private locateBlock(lines: string[], t: { line: number; title: string }): { start: number; end: number; noteAt: number[] } | null {
    const isItem = (l?: string) => /^\s*[-*+]\s+/.test(l || "");
    let start = t.line >= 0 && lines[t.line] && isItem(lines[t.line]) ? t.line : -1;
    if (start < 0 || lineTitleAt(lines[start] || "") !== t.title) {
      start = findLineByTitle(lines, t.line, t.title);
    }
    if (start < 0) return null;
    let end = start + 1;
    while (end < lines.length && /^\s{2,}\S/.test(lines[end])) end++;
    const noteAt: number[] = [];
    for (let i = start + 1; i < end; i++) if (/^\s{2,}>/.test(lines[i])) noteAt.push(i);
    return { start, end, noteAt };
  }

  /** 把备注原文写成缩进引用行 */
  private noteToLines(note: string): string[] {
    const body = note.replace(/\s+$/, "");
    return body ? body.split(/\r?\n/).map((l) => `  > ${l}`) : [];
  }

  /**
   * 写任务的**整段**备注（通用说明 + 所有按天条目一起换掉）。
   * 只动 `  > ` 那些行：子项、你自己的其它缩进行一律不碰。
   */
  async setTaskNote(t: Task, note: string): Promise<boolean> {
    const file = await this.fileByPath(t.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const loc = this.locateBlock(lines, t);
      if (!loc) return data;
      const fresh = this.noteToLines(note);
      // 统一安放：先把这条任务子块里**所有**旧的备注行摘掉，再把新备注插在“最后一个子项之后”。
      // 不做“原地替换”——一遇到子项/手写内容交错，索引就会算错（踩过）。
      const drop = new Set<number>();
      let anchor = loc.start;                       // 没有子项就紧跟任务行
      for (let i = loc.start + 1; i < loc.end; i++) {
        if (/^\s{2,}>/.test(lines[i])) drop.add(i);
        else if (/^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[i])) anchor = i;
      }
      const out: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        if (!drop.has(i)) out.push(lines[i]);
        if (i === anchor) out.push(...fresh);
      }
      ok = true;
      return out.join("\n");
    });
    if (ok) await this.appendEvent({ kind: "task.note", project: t.project, milestone: t.milestone, task: t.title });
    return ok;
  }

  /** 只换"通用说明"，按天条目原样保留 */
  async setTaskGeneralNote(t: Task, text: string): Promise<boolean> {
    return this.setTaskNote(t, setNoteGeneral(t.note || "", text));
  }

  /** 写某一天的条目（text 为空＝删掉这天）；不动通用说明与别的日子 */
  async setTaskNoteEntry(t: Task, date: string, text: string): Promise<boolean> {
    return this.setTaskNote(t, upsertNoteEntry(t.note || "", date, text));
  }

  async updateLogBody(log: Task, body: string) {
    const file = await this.fileByPath(log.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = log.line;
      if (!/^\s*[-*+]\s+/.test(lines[start] || "")) {
        start = lines.findIndex((l) => l.includes(log.title) && /^\s*[-*+]\s+/.test(l));
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      const quoted = body.trim() ? body.trim().split(/\r?\n/).map((l) => `  > ${l}`) : [];
      lines.splice(start + 1, end - start - 1, ...quoted);
      return lines.join("\n");
    });
    return true;
  }

  /**
   * 把一条记录挪到另一天：删掉原位置那行（含正文），插到目标日期的 `## 日期` 段里。
   * 跨天拖动记录块用的——记录是"实际发生的事"，挪位置就是改它记在哪一天。
   */
  async moveLogToDate(log: Task, dateISO: string): Promise<boolean> {
    const file = await this.fileByPath(log.file);
    if (!file) return false;
    const month = dateISO.slice(0, 7);
    const sameFile = log.file.endsWith(`/${month}.md`);
    const todo = log.taskFile ? log.taskFile + (log.taskLine !== undefined ? "#" + log.taskLine : "") : undefined;
    const line = newLogLine({ st: log.st, en: log.en, title: log.title, project: log.project, body: log.note, todo });
    if (sameFile) {
      let ok = false;
      await this.app.vault.process(file, (data) => {
        const lines = data.split(/\r?\n/);
        let start = lines.findIndex((l) => /^\s*[-*+]\s+/.test(l) && l.includes(`[mid:: ${log.id}]`));
        if (start < 0) start = lines.findIndex((l) => /^\s*[-*+]\s+\d{1,2}:\d{2}/.test(l) && l.includes(log.title));
        if (start < 0) return data;
        let end = start + 1;
        while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
        lines.splice(start, end - start);
        const h = lines.findIndex((l) => new RegExp(`^##\\s+${dateISO}\\s*$`).test(l));
        // 注意：正文已经写在 line 里了（newLogLine 会带 `  > …`），别再拼一遍——
        // 以前这里又拼了一份，移动日程后正文会重复（用户 2026-11-30 报的）
        if (h >= 0) {
          let last = h + 1;
          for (let i = h + 1; i < lines.length; i++) {
            if (/^##\s/.test(lines[i])) break;
            if (/^\s*[-*+]\s+/.test(lines[i])) last = i + 1;
          }
          lines.splice(last, 0, line);
        } else {
          lines.push("", `## ${dateISO}`, "", line);
        }
        ok = true;
        return lines.join("\n");
      });
      return ok;
    }
    // 跨月：从原文件删掉，再到目标月的文件里追加
    await this.deleteLog(log);
    await this.ensureFolder(this.settings.logsFolder);
    const path = normalizePath(`${this.settings.logsFolder}/${month}.md`);
    let target = this.asFile(this.app.vault.getAbstractFileByPath(path));
    if (!target) {
      await this.createSafe(path, `# 记录 ${month}\n\n## ${dateISO}\n\n${line}\n`);
      return true;
    }
    await this.app.vault.process(target, (data) => {
      const lines = data.split(/\r?\n/);
      const h = lines.findIndex((l) => new RegExp(`^##\\s+${dateISO}\\s*$`).test(l));
      if (h >= 0) {
        let last = h + 1;
        for (let i = h + 1; i < lines.length; i++) {
          if (/^##\s/.test(lines[i])) break;
          if (/^\s*[-*+]\s+/.test(lines[i])) last = i + 1;
        }
        lines.splice(last, 0, line);
      } else {
        lines.push("", `## ${dateISO}`, "", line);
      }
      return lines.join("\n");
    });
    return true;
  }

  /** 删除一条记录（含它的引用块） */
  async deleteLog(log: Task) {
    const file = await this.fileByPath(log.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = log.line;
      if (!/^\s*[-*+]\s+/.test(lines[start] || "")) {
        start = lines.findIndex((l) => l.includes(log.title) && /^\s*[-*+]\s+/.test(l));
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      lines.splice(start, end - start);
      return lines.join("\n");
    });
    return true;
  }

  /* ---------- 标签库（TLT/tags.md，一行一个） ---------- */

  tags: string[] = [];

  async loadTags() {
    const path = normalizePath(this.settings.tagsFile || "TLT/tags.md");
    const file = await this.fileByPath(path);
    if (!file) { this.tags = []; return; }
    const text = await this.app.vault.cachedRead(file);
    this.tags = text.split(/\r?\n/)
      .map((l) => l.replace(/^\s*[-*+]\s*/, "").trim())
      .filter((l) => l && !l.startsWith("#"));
  }

  private async tagsFileOrCreate() {
    const path = normalizePath(this.settings.tagsFile || "TLT/tags.md");
    let file = await this.fileByPath(path);
    if (!file) {
      await this.ensureFolder(path.split("/").slice(0, -1).join("/") || ".");
      await this.createSafe(path, `# 标签\n\n`);
      file = await this.fileByPath(path);
    }
    return file;
  }

  async addTag(name: string) {
    const n = name.trim().replace(/^#/, "");
    if (!n || this.tags.includes(n)) return false;
    const file = await this.tagsFileOrCreate();
    if (!file) return false;
    await this.app.vault.process(file, (data) => `${data.replace(/\s*$/, "")}\n- ${n}\n`);
    this.tags.push(n);
    return true;
  }

  /** 改名：标签库 + 所有用到它的随手记一起改 */
  async renameTag(from: string, to: string) {
    const n = to.trim().replace(/^#/, "");
    if (!n || n === from) return false;
    const file = await this.tagsFileOrCreate();
    if (file) {
      await this.app.vault.process(file, (data) => data.split(/\r?\n/)
        .map((l) => (/^\s*[-*+]\s+/.test(l) && l.replace(/^\s*[-*+]\s*/, "").trim() === from ? `- ${n}` : l))
        .join("\n"));
    }
    for (const it of this.ideas) {
      let touched = false;
      // 老数据把标签存在 [type::] / [stage::] 里，那些也会显示成标签——一起改，
      // 并顺手转成正规的 [tags::]（updateIdea 会把 type/stage 从行里去掉）
      if (it.type === from) { it.type = ""; touched = true; }
      if (it.stage === from) { it.stage = ""; touched = true; }
      if ((it.tags || []).includes(from)) {
        it.tags = (it.tags || []).map((t) => (t === from ? n : t));
        touched = true;
      } else if (touched) {
        it.tags = [...(it.tags || []).filter((t) => t !== n), n];
      }
      if (touched) await this.updateIdea(it);
    }
    this.tags = this.tags.map((t) => (t === from ? n : t)).filter((t, i, a) => a.indexOf(t) === i);
    return true;
  }

  async deleteTag(name: string) {
    const file = await this.tagsFileOrCreate();
    if (file) {
      await this.app.vault.process(file, (data) => `${data.split(/\r?\n/)
        .filter((l) => !(/^\s*[-*+]\s+/.test(l) && l.replace(/^\s*[-*+]\s*/, "").trim() === name))
        .join("\n")}\n`);
    }
    for (const it of this.ideas) {
      let touched = false;
      if (it.type === name) { it.type = ""; touched = true; }
      if (it.stage === name) { it.stage = ""; touched = true; }
      if ((it.tags || []).includes(name)) { it.tags = (it.tags || []).filter((t) => t !== name); touched = true; }
      if (touched) await this.updateIdea(it);
    }
    this.tags = this.tags.filter((t) => t !== name);
    return true;
  }

  async addIdea(it: { title: string; tags?: string[]; body?: string }) {
    const path = normalizePath(this.settings.ideasFile);
    let file = await this.fileByPath(path);
    const line = `- ${it.title} [at:: ${todayISO()}]` +
      (it.tags && it.tags.length ? ` [tags:: ${it.tags.join(", ")}]` : "") +
      (it.body ? "\n" + it.body.split(/\r?\n/).map((l) => `  > ${l}`).join("\n") : "");
    if (!file) {
      await this.createSafe(path, `# 想法池\n\n${line}\n`);
      return;
    }
    await this.app.vault.process(file, (data) => `${data.replace(/\s*$/, "")}\n${line}\n`);
  }

  async deleteIdea(it: Idea) {
    const file = await this.fileByPath(it.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = it.line;
      if (!/^\s*[-*+]\s+/.test(lines[start] || "")) {
        start = lines.findIndex((l) => /^\s*[-*+]\s+/.test(l) && l.includes(it.title));
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      lines.splice(start, end - start);
      return lines.join("\n");
    });
    return true;
  }

  async updateIdea(it: Idea) {
    const file = await this.fileByPath(it.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = it.line;
      if (!/^\s*[-*+]\s+/.test(lines[start] || "")) {
        start = lines.findIndex((l) => /^\s*[-*+]\s+/.test(l) && l.includes(it.title));
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      let head = `- ${it.title} [at:: ${it.at}]`;
      if (it.tags && it.tags.length) head += ` [tags:: ${it.tags.join(", ")}]`;
      const body = it.body && it.body.trim()
        ? it.body.trim().split(/\r?\n/).map((l) => `  > ${l}`)
        : [];
      lines.splice(start, end - start, head, ...body);
      return lines.join("\n");
    });
    return true;
  }

  /* ---------------- 目标（方向） ---------------- */

  goalByKey(key: string): Goal | undefined {
    const k = key.trim().toLowerCase();
    return this.goals.find((g) => g.key.toLowerCase() === k);
  }

  private goalsFileOrCreate(): Promise<TFile | null> { return this.fileByPath(normalizePath(this.settings.goalsFile || "TLT/goals.md")); }

  /**
   * 改一个文件的通用写法：优先 `vault.process`（新 API）；环境里没有就退到 `read + modify`
   * （两者都是老牌 API）。以后别的写入想复用也可以走这里。
   */
  private async processFile(file: TFile, fn: (data: string) => string): Promise<void> {
    const vault = this.app.vault as unknown as { process?: (f: TFile, fn: (d: string) => string) => Promise<string> };
    if (typeof vault.process === "function") { await vault.process(file, fn); return; }
    await this.app.vault.modify(file, fn(await this.app.vault.read(file)));
  }

  async addGoal(g: { key: string; content?: string }): Promise<boolean> {
    const key = g.key.trim();
    if (!key) return false;
    const path = normalizePath(this.settings.goalsFile || "TLT/goals.md");
    const line = newGoalLine({ key, content: g.content });
    let file = await this.fileByPath(path);
    if (!file) {
      await this.createSafe(path, `# 目标\n\n${line}\n`);
      return true;
    }
    await this.processFile(file, (data) => `${data.replace(/\s*$/, "")}\n${line}\n`);
    return true;
  }

  async updateGoal(g: Goal, patch: { key?: string; content?: string }): Promise<boolean> {
    const file = await this.fileByPath(g.file);
    if (!file) return false;
    const next = newGoalLine({
      key: (patch.key ?? g.key).trim(),
      content: patch.content ?? g.content,
    });
    await this.processFile(file, (data) => {
      const lines = data.split(/\r?\n/);
      let at = g.line;
      if (!/^\s*[-*+]\s+/.test(lines[at] || "")) {
        at = lines.findIndex((l) => parseGoalLine(l, g.file, 0)?.key === g.key);
        if (at < 0) return data;
      }
      lines[at] = next;
      return lines.join("\n");
    });
    return true;
  }

  async deleteGoal(g: Goal): Promise<boolean> {
    const file = await this.fileByPath(g.file);
    if (!file) return false;
    await this.processFile(file, (data) => {
      const lines = data.split(/\r?\n/);
      let at = g.line;
      if (!(parseGoalLine(lines[at] || "", g.file, 0)?.key === g.key)) {
        at = lines.findIndex((l) => parseGoalLine(l, g.file, 0)?.key === g.key);
        if (at < 0) return data;
      }
      lines.splice(at, 1);
      return lines.join("\n");
    });
    return true;
  }

  /**
   * 老目标格式的一次性整理：`- title 个人成就 [desc:: …]`（说明还可能跨行）→ `- title 个人成就 …`。
   * 只在插件启动时跑一次（由 settings.goalsMerged 把关）；改之前先把原文件另存一份 .bak-日期.md。
   */
  async migrateGoalsFormat(): Promise<{ changed: number; backup?: string }> {
    const path = normalizePath(this.settings.goalsFile || "TLT/goals.md");
    const file = await this.fileByPath(path);
    if (!file) return { changed: 0 };
    const vault = this.app.vault as unknown as { read?: (f: TFile) => Promise<string> };
    const text = typeof vault.read === "function" ? await vault.read(file) : await this.app.vault.cachedRead(file);
    const lines = text.split(/\r?\n/);
    const out: string[] = [];
    let changed = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const m = /^\s*[-*+]\s+(.*)$/.exec(line);
      if (!m) { out.push(line); continue; }
      // 把这条目标后面的"续行"先收起来（旧说明里的换行会写成裸行，像用户报的那次）
      const parts = [m[1]];
      let j = i + 1;
      while (j < lines.length) {
        const nx = lines[j];
        if (!nx.trim() || /^\s*#/.test(nx) || /^\s*[-*+]\s+/.test(nx)) break;
        parts.push(nx);
        j++;
      }
      i = j - 1;
      let raw = parts.join(" ").replace(/\s{2,}/g, " ").trim();
      // 老的 [desc:: …]：可能在行内闭合，也可能一路吃到这条的末尾
      const dm = /\[desc::\s*([\s\S]*?)\]?\s*$/.exec(raw);
      if (dm) raw = raw.slice(0, dm.index).trim() + " " + dm[1].replace(/\s+/g, " ").trim();
      raw = raw.trim();
      const km = /^([^\s·:：]+)\s*[·:：]?\s*(.*)$/.exec(raw);
      const key = (km ? km[1] : raw).trim();
      const content = cleanGoalContent(km ? km[2] : "");
      const next = `- ${key}${content ? ` ${content}` : ""}`;
      if (next !== line) changed++;
      out.push(next);
    }
    const nextText = out.join("\n");
    if (nextText === text) return { changed: 0 };
    const stamp = todayISO().replace(/-/g, "");
    let backup: string | undefined;
    try {
      const bak = path.replace(/\.md$/, `.bak-${stamp}.md`);
      await this.app.vault.create(bak, text);
      backup = bak;
    } catch (e) { console.error("TLT: 目标迁移备份失败（照常继续）", e); }
    await this.processFile(file, () => nextText);
    return { changed, backup };
  }

  /* ---------------- 人员 ---------------- */

  async addStaff(name: string, role?: string) {
    const clean = name.trim().replace(/[\\/:*?"<>|]/g, "-");
    if (!clean) return false;
    const path = normalizePath(`${this.settings.teamFolder}/${clean}.md`);
    if (this.asFile(this.app.vault.getAbstractFileByPath(path))) return false;
    await this.ensureFolder(this.settings.teamFolder);
    await this.createSafe(path, `---\ntlt: staff\nrole: ${(role || "算法工程师").trim()}\ncapacity: 100\ndays: 5\nskills: []\nstatus: active\n---\n\n# ${clean}\n`);
    return true;
  }

  async removeStaff(staff: Staff) {
    const f = this.asFile(this.app.vault.getAbstractFileByPath(staff.file));
    if (!f) return false;
    await this.app.fileManager.trashFile(f);
    return true;
  }

  /* ---------------- 派生 ---------------- */

  allTasks() { return [...this.tasks, ...this.logs]; }
  projects(): string[] { return Array.from(new Set(this.tasks.map((t) => t.project))).sort(); }
  milestones(project?: string): { name: string; project: string; tasks: Task[]; meta?: { done?: boolean; doneAt?: string } }[] {
    const map = new Map<string, Task[]>();
    // 项目文件里写了 ## 小节就算数——哪怕还没往里放任务（不然"新建里程碑"完看不见它）
    for (const [proj, names] of this.projectSections) {
      if (project && proj !== project) continue;
      for (const n of names) map.set(`${proj}::${n}`, []);
    }
    for (const t of this.tasks) {
      if (project && t.project !== project) continue;
      if (!t.milestone) continue;
      const k = `${t.project}::${t.milestone}`;
      map.set(k, [...(map.get(k) || []), t]);
    }
    return Array.from(map.entries()).map(([k, tasks]) => {
      const [p, n] = k.split("::");
      return { name: n, project: p, tasks, meta: this.msMeta.get(k) };
    });
  }

  /**
   * 里程碑算不算已完成：**只看显式标记**（`[ms:: 🌕]` / 卡片上的 ✓）。
   * 任务全勾完不再自动等于完成——里程碑是"交付节点"，勾任务只是"我这边干完了"。
   */
  milestoneDone(m: { meta?: { done?: boolean } }): boolean {
    return m.meta?.done === true;
  }

  /** 任务都勾完了、但还没标完成：前端拿这个来提醒一句 */
  milestoneTasksAllDone(m: { tasks: Task[] }): boolean {
    return m.tasks.length > 0 && m.tasks.every((t) => t.done);
  }

  /**
   * 显式标完成 / 退回进行中。两个方向都落成**显式字段**：
   *  完成   → `[ms:: 🌕] [ms-done:: 日期]`
   *  进行中 → `[ms:: 🌙]`（只有 🌙 才盖得住"任务全勾完"这个派生结论）
   */
  async setMilestoneDone(project: string, name: string, done: boolean): Promise<boolean> {
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    const today = todayISO();
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const head = lines.findIndex((l) => new RegExp(`^##\\s+${esc}\\s*$`).test(l));
      if (head < 0) return data;
      // 小节范围：下一个 ## 之前
      let end = lines.length;
      for (let i = head + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) { end = i; break; }
      const metaIdx = lines.findIndex((l, i) => i > head && i < end && /\[ms::|\[ms-done::/.test(l));
      if (done) {
        const line = `[ms:: 🌕] [ms-done:: ${today}]`;
        if (metaIdx >= 0) {
          const keep = lines[metaIdx].replace(/\[ms::\s*[^\]]*\]/g, "").replace(/\[ms-done::\s*[^\]]*\]/g, "").trim();
          lines[metaIdx] = keep ? `${keep} ${line}` : line;
        } else {
          lines.splice(head + 1, 0, line);
        }
      } else {
        // 退回进行中：一定要留下显式的 🌙——否则"任务都勾完了"这个派生结论还会把状态顶回已完成
        const keep = metaIdx >= 0 ? lines[metaIdx].replace(/\[ms::\s*[^\]]*\]/g, "").replace(/\[ms-done::\s*[^\]]*\]/g, "").trim() : "";
        const line = keep ? `${keep} [ms:: 🌙]` : "[ms:: 🌙]";
        if (metaIdx >= 0) lines[metaIdx] = line; else lines.splice(head + 1, 0, line);
      }
      return lines.join("\n");
    });
    await this.appendEvent({ kind: done ? "ms.done" : "ms.reopen", project, milestone: name });
    return true;
  }
  monthTasks(ref = new Date()) {
    const { start, end } = monthBounds(ref);
    const live = this.tasks.filter((t) => t.kind === "task");
    const inM = (d?: string) => !!d && d >= start && d <= end;
    return {
      late: live.filter((t) => !t.done && inM(t.due) && t.due < todayISO()),
      todo: live.filter((t) => !t.done && inM(t.due) && t.due >= todayISO()),
      done: live.filter((t) => t.done && inM(t.due)),
      pending: live.filter((t) => !t.done && !t.due),
    };
  }
}
