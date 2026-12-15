import {
  App, TAbstractFile, TFile, normalizePath, requestUrl } from "obsidian";
import {
  Task, Staff, Feed, Idea, Msg, Period,
  parseTaskLine, parseStaff, parseMsgLine, parseLogMonth, parseIdeaLine, upsertNoteEntry, setNoteGeneral,
  newTaskLine, newMsgLine, newLogLine, toggleTaskLine, setTaskDue, setTaskField, stripFields,
  todayISO, monthBounds, asText, msgKeyOf,
} from "./data";

/** 消息服务的线上格式（发布端 / 订阅代理），字段都可缺 */
interface WireItem {
  mid?: string; date?: string; title?: string; kind?: string; place?: string;
  who?: string[]; star?: boolean; state?: string; until?: string; ended?: string; body?: string;
}
interface WireFeed {
  url?: string; ok?: boolean; error?: string; id?: string; title?: string; owner?: string; items?: WireItem[];
  fetchedAt?: string;
}
interface PublishResult { ok?: boolean; count?: number; id?: string }

export interface TLTSettings {
  /** TLT 的根目录；下面六个路径默认都在它下面，留空表示直接用库根目录 */
  root: string;
  tasksFolder: string;
  teamFolder: string;
  feedsFolder: string;
  logsFolder: string;
  ideasFile: string;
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
  /** 最近一次用的发布服务地址（只在发布弹窗里填，设置界面不显示；用来预填和推送） */
  lastHub?: string;
  tagsFile: string;
  defaultPeriod: Period;
  mineFeed: string;
  feedIds: Record<string, string>;   // 本地源 → 发布 ID
  /** 发布者名：订阅别人时用来区分"这是谁的源"，默认取库名 */
  publisherName?: string;
  /** 工作台两侧栏是否折叠（视图状态，跟着库走） */
  sideCollapsed?: boolean;
  /**
   * 任务页哪些分组是展开的：**按组名共享**（late/todo/done/orphans/pending/wip），
   * 所以在"本月"里展开了「进行中」，切到"本周"、某个项目下也还是展开的。空/缺省＝全部折叠。
   */
  taskGroupsOpen?: string[];
  /** 「任务」页签右上角的数量角标（"今天到期 + 逾期"的未完成条数）。默认开。 */
  taskBadge?: boolean;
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
  /** 我订阅了哪些源的地址（拉取只认这一份；服务端那张订阅表是所有人共用的） */
  subs?: string[];
  /** 每库一个随机盐：让不同人发布的同名源也不会撞 ID */
  publisherSalt?: string;
  feedNames: Record<string, string>; // 本地源 → 上次用的发布名称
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
  feedsFolder: "TLT/feeds",
  logsFolder: "TLT/logs",
  ideasFile: "TLT/ideas.md",
  tagsFile: "TLT/tags.md",
  defaultPeriod: "m",
  mineFeed: "我的工作动态",
  feedIds: {},
  feedNames: {},
  publisherName: "",
  publisherSalt: "",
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
    feedsFolder: join("feeds"),
    logsFolder: join("logs"),
    ideasFile: join("ideas.md"),
    tagsFile: join("tags.md"),
  };
}

/** 受根目录管辖的六个路径 */
export const PATH_KEYS = ["tasksFolder", "teamFolder", "feedsFolder", "logsFolder", "ideasFile", "tagsFile"] as const;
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

export class Store {
  /** 由插件注入：store 内部改了设置（如订阅清单）时落盘 */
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
  feeds: Feed[] = [];
  ideas: Idea[] = [];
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
  async ensurePersonalFeed() {
    const path = normalizePath(`${this.settings.feedsFolder}/个人.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    // 个人源被发布出去了（文件已改名/改标志，映射还记着）：别再补一个空的，
    // 否则取消发布会变成"并进这个空壳"，用户看到的是"消息被合并到别的源里去了"
    const pubId = (this.settings.feedIds || {})["个人"];
    if (pubId && this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.feedsFolder}/${pubId}.md`))) return;
    await this.ensureFolder(this.settings.feedsFolder);
    await this.createSafe(path,
      `---\ntitle: 个人\npersonal: true\nowner: me\n---\n\n# 个人\n\n（只有自己看的草稿；从这里可以发布到「我发布的源」）\n`);
  }

  async ensureVault() {
    await this.ensureFolder(this.settings.tasksFolder);
    await this.ensureFolder(this.settings.teamFolder);
    await this.ensureFolder(this.settings.feedsFolder);
    await this.ensureFolder(this.settings.logsFolder);
    await this.ensureFolder(this.settings.ideasFile.split("/").slice(0, -1).join("/") || ".");
    await this.ensurePersonalFeed();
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
    this.feeds = [];
    this.ideas = [];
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

    // 消息源：feeds/*.md
    for (const file of this.filesIn(this.settings.feedsFolder)) {
      const text = await this.app.vault.cachedRead(file);
      const fm = (this.app.metadataCache.getFileCache(file)?.frontmatter || {}) as Record<string, unknown>;
      const lines = text.split(/\r?\n/);
      const items: Msg[] = [];
      for (let i = 0; i < lines.length; i++) {
        if (/^#/.test(lines[i])) continue;
        if (!/^\s*[-*+]\s+/.test(lines[i])) continue;
        const body: string[] = [];
        let j = i + 1;
        while (j < lines.length && /^\s{2,}>/.test(lines[j])) { body.push(lines[j]); j++; }
        const m = parseMsgLine(lines[i], file.basename, body);
        if (m) items.push(m);
        i = j - 1;
      }
      const title = asText(fm["title"]) || file.basename;
      const alias = asText(fm["alias"]);
      this.feeds.push({
        id: file.basename,
        file: file.path,
        name: alias || title,
        alias: alias || undefined,
        remoteTitle: alias ? title : undefined,
        desc: asText(fm["desc"]) || asText(fm["description"]),
        cadence: asText(fm["cadence"]),
        owner: asText(fm["owner"]),
        mine: fm["mine"] === true || fm["owner"] === "me",
        remote: asText(fm["remote"]),
        hub: asText(fm["hub"]),
        personal: fm["personal"] === true,
        items,
      });
    }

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

    await this.loadTags();

    // 兜底去重：同一行/同一文件只留一条（保留先出现的）
    const uniqBy = <T>(list: T[], key: (x: T) => string): T[] => {
      const seen = new Set<string>();
      return list.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
    };
    this.tasks = uniqBy(this.tasks, (t) => `${t.file}#${t.line}`);
    this.logs = uniqBy(this.logs, (t) => `${t.file}#${t.line}`);
    this.feeds = uniqBy(this.feeds, (f) => f.file);       // 一个源一个文件
    this.staff = uniqBy(this.staff, (s) => s.file);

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
  private projectDescs: Record<string, string> = {};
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
  async setProjectInfo(from: string, to: string, desc: string): Promise<{ ok: boolean; renamed: boolean; logs: number }> {
    const clean = to.trim().replace(/[\\/:*?"<>|]/g, "");
    if (!clean) return { ok: false, renamed: false, logs: 0 };
    let file = await this.fileByPath(`${this.settings.tasksFolder}/${from}.md`);
    if (!file) return { ok: false, renamed: false, logs: 0 };

    // 写描述：项目文件 frontmatter 的 desc（不碰标题下你自己写的那段 > 说明）
    const wantDesc = desc.trim();
    await this.app.vault.process(file, (data) => {
      const stripped = data.replace(/^desc:.*\r?\n/m, "");
      const hasFm = /^---\r?\n/.test(stripped);
      const end = hasFm ? stripped.indexOf("\n---", 3) : -1;
      const head = hasFm && end > 0 ? stripped.slice(0, end) : "";
      const rest = hasFm && end > 0 ? stripped.slice(end) : stripped;
      if (!wantDesc) return hasFm ? `${head}${rest}` : rest;      // 清空描述＝删掉这一行
      const line = `desc: ${wantDesc.replace(/\r?\n/g, " ")}`;
      return hasFm ? `${head}\n${line}${rest}` : `---\n${line}\n---\n\n${stripped}`;
    });
    this.projectDescs[clean] = wantDesc;
    if (clean === from) return { ok: true, renamed: false, logs: 0 };
    // 改名等于换了 key：描述和置顶状态都要跟着搬，否则"改完名置顶就没了"（用户报过）
    if (this.projectPins[from]) { this.projectPins[clean] = true; delete this.projectPins[from]; }
    if (this.projectDescs[from] !== undefined) { this.projectDescs[clean] = this.projectDescs[from]; delete this.projectDescs[from]; }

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
      const isTask = (l?: string) => /^\s*[-*+]\s+\[[ xX]\]/.test(l || "");
      const onLine = lines[lineNo];
      let i = lineNo;
      const wrong = !onLine || title ? !isTask(onLine) || !onLine.includes(title) : !isTask(onLine);
      if (wrong) {
        const byTitle = title ? lines.findIndex((l) => isTask(l) && l.includes(title)) : -1;
        i = byTitle >= 0 ? byTitle : -1;
        if (i < 0 && !title && isTask(onLine)) i = lineNo;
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
      if (!/^\s*[-*+]\s+\[[ xX]\]/.test(lines[start] || "")) {
        start = title ? lines.findIndex((l) => /^\s*[-*+]\s+\[[ xX]\]/.test(l) && l.includes(title)) : -1;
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

  /** 在项目文件里定位某个任务行（行号可能过期，按标题兜底一次） */
  private findTaskLine(lines: string[], t: Task): number {
    if (t.line >= 0 && t.line < lines.length && lines[t.line]?.includes(t.title)) return t.line;
    return lines.findIndex((l) => /^\s*[-*+]\s+\[[ xX]\]/.test(l) && l.includes(t.title));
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
      if (!/^\s*[-*+]\s+\[[ xX]\]/.test(lines[start] || "")) {
        start = lines.findIndex((l) => /^\s*[-*+]\s+\[[ xX]\]/.test(l) && l.includes(t.title));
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
        if (!line.includes(`[todo:: ${t.file}]`)) return line;
        const m = /^(\s*[-*+]\s+(?:\d{2}:\d{2}\s*(?:[–-]|~)\s*\d{2}:\d{2}\s+)?)(.*)$/.exec(line);
        if (!m) return line;
        const cur = m[2].replace(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g, "").trim();
        if (cur !== fromTitle) return line;    // 不是这条任务的事件——别动
        const fields = (m[2].match(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g) || []).join(" ");
        n += 1;
        return `${m[1]}${title}${fields ? " " + fields : ""}`;
      }).join("\n"));
    }
    return n;
  }

  /**
   * 一条日程事件到底挂在哪条任务上：**先按"文件 + 标题"精确认领**。
   * 标题对不上时，只有该文件里**只有一条任务**才敢兜底——文件里有多条任务时瞎猜，
   * 会把 B 的事件当成 A 的（同样的坑，2026-12-11 一起修）。
   */
  taskForEvent(log: Task): Task | undefined {
    if (!log.taskFile) return undefined;
    const same = this.tasks.filter((x) => x.kind === "task" && x.file === log.taskFile);
    return same.find((x) => x.title === log.title) ?? (same.length === 1 ? same[0] : undefined);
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

  /** 新建一个「我发布的源」文件 */
  async createFeed(id: string, name: string) {
    const safe = id.replace(/[\\/:*?"<>|]/g, "-");
    const path = normalizePath(`${this.settings.feedsFolder}/${safe}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return { ok: false, path };
    await this.ensureFolder(this.settings.feedsFolder);
    await this.createSafe(path, `---\ntitle: ${name}\nowner: me\nmine: true\n---\n\n# ${name}\n\n`);
    return { ok: true, path };
  }

  /** 改源名称：只改 frontmatter 的 title，文件名与 id 不动 */
  /**
   * 改源名称。
   * - 自己的源（个人 / 我发布的）：改的就是 title，发布出去的也叫这个名
   * - 订阅别人的源：**只写本地别名 `alias`**，对方的名称不动；界面显示别名，详情里能看到原名
   */
  async renameFeed(feed: Feed, name: string): Promise<{ ok: boolean; alias: boolean }> {
    const n = name.trim();
    if (!n) return { ok: false, alias: false };
    const file = await this.fileByPath(feed.file);
    if (!file) return { ok: false, alias: false };
    if (feed.remote) {
      await this.app.vault.process(file, (data) => {
        const stripped = data.replace(/^alias:.*\r?\n/m, "");
        if (/^---\r?\n/.test(stripped)) {
          const end = stripped.indexOf("\n---", 3);
          const head = end > 0 ? stripped.slice(0, end) : stripped;
          const rest = end > 0 ? stripped.slice(end) : "";
          return `${head}\nalias: ${n}${rest}`;
        }
        return `---\nalias: ${n}\n---\n\n${stripped}`;
      });
      feed.alias = n;
      feed.remoteTitle = feed.remoteTitle || feed.name;
      feed.name = n;
      return { ok: true, alias: true };
    }
    await this.app.vault.process(file, (data) => {
      if (/^---\r?\n/.test(data)) {
        const end = data.indexOf("\n---", 3);
        const head = end > 0 ? data.slice(0, end) : data;
        const rest = end > 0 ? data.slice(end) : "";
        const next = /^title:.*$/m.test(head)
          ? head.replace(/^title:.*$/m, `title: ${n}`)
          : `${head}\ntitle: ${n}`;
        return next + rest;
      }
      return `---\ntitle: ${n}\n---\n\n${data}`;
    });
    feed.name = n;   // 缓存可能滞后，界面先按新名字走
    return { ok: true, alias: false };
  }

  /** 从一个源里搬走若干条消息（连同正文续行） */
  private async takeMessages(from: Feed, msgs: Msg[]) {
    const file = await this.fileByPath(from.file);
    if (!file) return;
    const keys = msgs.map((m) => `${m.date}\u0000${m.title}`);
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const out: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const m = /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l);
        if (m && keys.includes(`${m[1] || ""}\u0000${stripFields(m[2]).trim()}`)) {
          while (i + 1 < lines.length && /^\s{2,}>/.test(lines[i + 1])) i++;
          continue;
        }
        out.push(l);
      }
      return out.join("\n");
    });
  }

  /**
   * 发布一个源：
   * - 个人 → 我发布的：新建 `feeds/<id>.md`，把选中的草稿搬过去
   * - 已是发布源：只改 id/名称/说明
   */
  /**
   * 改写源文件的 frontmatter 状态（个人 ↔ 已发布）。
   * 个人源发布后应当**从「个人」挪到「我发布的」**，而不是另存一份——所以这里是就地改标志位。
   */
  private async setFeedFlags(feed: Feed, flags: { personal: boolean; mine: boolean; title?: string; desc?: string }) {
    const file = await this.fileByPath(feed.file);
    if (!file) console.warn("TLT: setFeedFlags 找不到文件", feed.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(data);
      const keep: string[] = [];
      const body = m ? data.slice(m[0].length) : data;
      if (m) {
        for (const ln of m[1].split(/\r?\n/)) {
          const k = ln.split(":")[0].trim();
          if (["personal", "mine", "title", "desc"].includes(k)) continue;
          if (ln.trim()) keep.push(ln);
        }
      }
      if (flags.title !== undefined) keep.unshift(`title: ${flags.title}`);
      if (flags.desc !== undefined && flags.desc) keep.push(`desc: ${flags.desc}`);
      if (flags.personal) keep.push("personal: true");
      if (flags.mine) keep.push("mine: true");
      if (!keep.some((l) => l.startsWith("owner:"))) keep.push("owner: me");
      return `---\n${keep.join("\n")}\n---\n${body}`;
    });
    return true;
  }

  /** 把个人源就地变成「我发布的」：文件改名成发布 id，标志位翻转，消息留在原地 */
  private async promoteToPublished(from: Feed, id: string, name: string, desc?: string, cadence?: string) {
    const target = normalizePath(`${this.settings.feedsFolder}/${id}.md`);
    const file = await this.fileByPath(from.file);
    if (!file) return null;
    if (target !== from.file) {
      await this.ensureFolder(this.settings.feedsFolder);
      if (this.app.vault.getAbstractFileByPath(target)) return null;   // 目标已被占用，交给调用方换 id
      await this.app.fileManager.renameFile(file, target);
    }
    await this.setFeedFlags({ ...from, file: target }, { personal: false, mine: true, title: name, desc });
    if (cadence) {
      const f2 = await this.fileByPath(target);
      if (f2) {
        await this.app.vault.process(f2, (data) => (/^cadence:/m.test(data) ? data : data.replace(/^---\n([\s\S]*?)\n---/, (_a, b) => `---\n${b}\ncadence: ${cadence}\n---`)));
      }
    }
    return target;
  }

  async publishSource(from: Feed, opts: { name: string; desc?: string; cadence?: string; hub?: string }) {
    // 发布目标只在这里给（消息中心的发布弹窗），不在设置里配；记住了下次自动填
    if (opts.hub && opts.hub.trim()) {
      this.settings.lastHub = opts.hub.trim().replace(/\/$/, "");
      await this.saveSettingsSafe();
    }
    const name = (opts.name || "").trim();
    if (!name) return { ok: false as const, reason: "empty" };

    // id 不让用户填：按名字生成，重名自动加序号；同一个源再次发布沿用上次的 id
    // 只有"同一个源、同一个名字"才沿用上次的 id；改了名字就按新名字重新派生
    const rememberedId = (this.settings.feedIds || {})[from.id];
    const rememberedName = (this.settings.feedNames || {})[from.id];
    const remembered = rememberedId && rememberedName === name ? rememberedId : undefined;
    const clean = (t: string) => Array.from(t).map((c) => ('\\/:*?"<>|#[]^'.includes(c) ? "-" : c)).join("");
    // 新 ID 一律 slug+短哈希（纯 ASCII）：中文名不再变成 %E4%B8%AA… 这种乱码，
    // 而且不同人发布同名源时哈希不同，不会互相覆盖
    let id = remembered || this.publishIdFor(name);
    if (!remembered) id = clean(id);
    let target = normalizePath(`${this.settings.feedsFolder}/${id}.md`);
    if (!remembered) {
      let base = id, n = 2;
      while (this.app.vault.getAbstractFileByPath(target) && target !== from.file) {
        id = `${base}-${n++}`;
        target = normalizePath(`${this.settings.feedsFolder}/${id}.md`);
      }
    }

    if (from.personal || !from.remote) {
      // 本地源（个人源、以及自己建的草稿源）：就地转成已发布——
      // 文件改名成它的发布 ID，不另存一份、也不把消息搬来搬去
      let pid = id;
      let target2 = normalizePath(`${this.settings.feedsFolder}/${pid}.md`);
      if (target2 !== from.file && this.app.vault.getAbstractFileByPath(target2)) {
        let base = id, n = 2;
        while (this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.feedsFolder}/${base}-${n}.md`))) n++;
        pid = `${base}-${n}`;
        target2 = normalizePath(`${this.settings.feedsFolder}/${pid}.md`);
      }
      const made = await this.promoteToPublished(from, pid, name, opts.desc, opts.cadence);
      if (!made) return { ok: false as const, reason: "rename" };
      this.settings.feedIds = { ...(this.settings.feedIds || {}), [from.id]: pid };
      this.settings.feedNames = { ...(this.settings.feedNames || {}), [from.id]: name };
      return { ok: true as const, path: made, moved: 0, id: pid };
    }

    const head = [
      "---",
      `title: ${name}`,
      "owner: me",
      "mine: true",
      opts.desc ? `desc: ${opts.desc}` : "",
      opts.cadence ? `cadence: ${opts.cadence}` : "",
      "---",
      "",
      `# ${name}`,
      "",
    ].filter((x, i) => x !== "" || i === 3).join("\n") + "\n";

    const lineOf = (m: Msg) =>
      newMsgLine(m) + (m.body ? `\n  > ${m.body.replace(/\r?\n/g, "\n  > ")}` : "");
    const msgs = from.items.slice();
    const keyOf = (date: string, title: string) => `${date}\u0000${title}`;

    const file = this.asFile(this.app.vault.getAbstractFileByPath(target));
    let moved = 0;
    if (!file) {
      await this.ensureFolder(this.settings.feedsFolder);
      await this.createSafe(target, head + msgs.map(lineOf).join("\n") + "\n");
      moved = msgs.length;
    } else {
      // 已存在：按「日期+标题」去重后追加，重复发布会覆盖标题/说明
      const old = await this.app.vault.cachedRead(file);
      const have = new Set(
        old.split(/\r?\n/)
          .map((l) => /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l))
          .filter(Boolean)
          .map((m) => keyOf(m[1] || "", stripFields(m[2]).trim())),
      );
      const fresh = msgs.filter((m) => !have.has(keyOf(m.date, m.title)));
      await this.app.vault.process(file, (data) => {
        const updated = /^---\r?\n[\s\S]*?\r?\n---/.test(data)
          ? data.replace(/^---\r?\n([\s\S]*?)\r?\n---/, (_all, body: string) => {
              const b = /^title:.*$/m.test(body) ? body.replace(/^title:.*$/m, `title: ${name}`) : `${body}\ntitle: ${name}`;
              return `---\n${b}\n---`;
            })
          : `${head}${data}`;
        const tail = fresh.length ? `\n${fresh.map(lineOf).join("\n")}` : "";
        return `${updated.replace(/\s*$/, "")}\n${tail}\n`.replace(/\n{3,}/g, "\n\n");
      });
      moved = fresh.length;
    }

    // 从来源里把这几条搬走（搬失败也不该让整个发布回滚）
    if (from.file !== target && msgs.length) {
      try { await this.takeMessages(from, msgs); } catch { /* 留在原处最多是重复，不丢 */ }
    }
    this.settings.feedIds = { ...(this.settings.feedIds || {}), [from.id]: id };
    return { ok: true as const, path: target, moved, id };
  }

  /** 6 位短哈希（FNV-1a，够用且无依赖） */
  private shortHash(input: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36).padStart(6, "0").slice(0, 6);
  }

  /** 文件名/URL 友好的 slug：保留 ASCII 字母数字，其余折叠成 - */
  private slug(text: string): string {
    const ascii = text.normalize("NFKD").replace(/[^\x20-\x7E]/g, "");
    return ascii.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
  }

  /**
   * 发布 ID：给订阅地址用，必须是纯 ASCII、短、且"我和别人同名也不会撞"。
   * = slug(名字) + 短哈希(发布者名 + 名字 + 每库随机盐)。
   * 同一个人同一个名字永远得到同一个 ID（重复发布会沿用）。
   */
  publishIdFor(name: string): string {
    if (!this.settings.publisherSalt) {
      this.settings.publisherSalt = Math.random().toString(36).slice(2, 10);
    }
    const who = this.settings.publisherName || "tlt";
    const slug = this.slug(name) || "feed";
    return `${slug}-${this.shortHash(`${who}|${name}|${this.settings.publisherSalt}`)}`;
  }

  /** 订阅地址里能不能安全使用的 ID（纯 ASCII、无空格/斜杠） */
  static isCleanId(id: string): boolean {
    return /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(id);
  }

  /** 取消发布：把内容并回个人源，然后把这个源文件删掉（进系统回收站） */
  /**
   * 取消发布：把「我发布的」源就地变回个人源（改名回 个人.md 并翻转标志）。
   * 如果已经有另一个个人源，就把消息并进去、删掉这个文件（老数据兼容）。
   */
  async demoteToPersonal(feed: Feed, personalId: string) {
    const home = normalizePath(`${this.settings.feedsFolder}/${personalId}.md`);
    if (feed.file === home) {
      await this.setFeedFlags(feed, { personal: true, mine: false, title: feed.name || personalId });
      return 0;
    }
    const file = await this.fileByPath(feed.file);
    if (!file) return -1;
    const homeFile = this.asFile(this.app.vault.getAbstractFileByPath(home));

    if (!homeFile) {
      // 个人源不在（发布时改名走了）：就地改名回个人，消息原样带回来。
      // 名字保持用户改过的那个（不强行改回「个人」）
      await this.app.fileManager.renameFile(file, home);
      await this.setFeedFlags({ ...feed, file: home }, { personal: true, mine: false, title: feed.name || personalId });
      return 0;
    }

    // 个人源在，但里面没有任何消息（多半是插件自动补的空壳）→ 用它换掉，不合并
    const homeText = await this.app.vault.cachedRead(homeFile);
    const homeMsgs = (homeText.match(/^\s*[-*+]\s+/gm) || []).length;
    if (homeMsgs === 0) {
      await this.app.fileManager.trashFile(homeFile);
      await this.app.fileManager.renameFile(file, home);
      await this.setFeedFlags({ ...feed, file: home }, { personal: true, mine: false, title: feed.name || personalId });
      return 0;
    }

    // 个人源里确实有内容：只能并回去（老的兜底路径），调用方会提示"已合并 N 条"
    return this.foldBackToPersonal(feed, personalId);
  }

  async foldBackToPersonal(feed: Feed, personalId: string) {
    const personal = this.feeds.find((f) => f.id === personalId);
    const home = personal ? personal.file : normalizePath(`${this.settings.feedsFolder}/${personalId}.md`);

    // 直接读盘，不用内存里的 items：刚发布完那一瞬缓存可能是空的
    const src = await this.fileByPath(feed.file);
    let body = "";
    if (src) {
      const raw = await this.app.vault.read(src);
      body = String(raw)
        .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")     // 去掉 frontmatter
        .replace(/^\s*#.*$/gm, "")                          // 去掉标题行
        .trim();
    }
    const count = (body.match(/^\s*[-*+]\s+/gm) || []).length;

    let pf = await this.fileByPath(home);
    if (!pf) {
      const t = personal ? personal.name : "个人";
      await this.ensureFolder(this.settings.feedsFolder);
      await this.createSafe(home, `---\ntitle: ${t}\npersonal: true\nowner: me\n---\n\n# ${t}\n\n`);
      pf = await this.fileByPath(home);
    }
    if (!pf) return -1;                     // 落不了地就别删源文件，宁可留着重试
    if (body) {
      // 按「日期+标题」去重，避免并回去出现两份
      await this.app.vault.process(pf, (data) => {
        const have = new Set(
          data.split(/\r?\n/)
            .map((l) => /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l))
            .filter(Boolean)
            .map((m) => `${m[1] || ""}\u0000${stripFields(m[2]).trim()}`),
        );
        const add = body.split(/\r?\n/).filter((l) => {
          const m = /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l);
          if (!m) return false;
          return !have.has(`${m[1] || ""}\u0000${stripFields(m[2]).trim()}`);
        });
        return `${data.replace(/\s*$/, "")}\n${add.join("\n")}\n`;
      });
    }
    await this.trashFeedFile(feed);
    return count;
  }

  /** 删掉一个源文件（默认进回收站，可直接恢复） */
  async trashFeedFile(feed: Feed) {
    const file = await this.fileByPath(feed.file);
    if (!file) return false;
    try {
      // 优先走 FileManager：尊重用户在 Obsidian 里的删除偏好（回收站 / 永久删）
      const fm = this.app.fileManager;
      if (fm && typeof fm.trashFile === "function") { await fm.trashFile(file); return true; }
    } catch { /* 落空 */ }
    return false;
  }

  /** 在某个源里发布一条消息 */
  async addMessage(feedName: string, m: Partial<Msg> & { title: string }) {
    const feed = this.feeds.find((f) => f.id === feedName);
    const path = feed ? feed.file : normalizePath(`${this.settings.feedsFolder}/${feedName}.md`);
    let file = await this.fileByPath(path);
    const line = newMsgLine(m) + (m.body ? `\n  > ${m.body.replace(/\n/g, "\n  > ")}` : "");
    if (!file) {
      const head = `---\ntitle: ${feedName}\nmine: true\nowner: me\n---\n\n# ${feedName}\n\n${line}\n`;
      await this.createSafe(path, head);
      return;
    }
    await this.app.vault.process(file, (data) => `${data.replace(/\s*$/, "")}\n${line}\n`);
  }

  /** 改一条消息：整行 + 续行一起重写（5W 都在行内字段里） */
  async updateMessage(feedId: string, msg: Msg, patch: Partial<Msg>): Promise<boolean> {
    const feed = this.feeds.find((f) => f.id === feedId);
    const path = feed ? feed.file : normalizePath(`${this.settings.feedsFolder}/${feedId}.md`);
    const file = await this.fileByPath(path);
    if (!file) return false;
    const next: Msg = { ...msg, ...patch, feed: feedId, id: msg.id, title: patch.title ?? msg.title };
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = lines.findIndex((l) => /^\s*[-*+]\s+/.test(l) && l.includes(msg.title) &&
        (l.includes(`[mid:: ${msg.id}]`) || !msg.id.includes("#")));
      if (start < 0) start = lines.findIndex((l) => l.includes(msg.title));
      if (start < 0) return data;
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      const head = newMsgLine(next) + (next.body ? `\n  > ${next.body.replace(/\r?\n/g, "\n  > ")}` : "");
      lines.splice(start, end - start, ...head.split("\n"));
      return lines.join("\n");
    });
    await this.syncPublishedFeed(feedId);          // 已发布的源：改完顺手同步（没发布就什么都不做）
    return true;
  }

  /**
   * 删一条消息（连同它的引用块正文）。
   * 只有自己拥有的源能删；如果是**已发布**的源，删完顺手把这份最新清单推上去——
   * 服务端是整份替换（/publish），所以订阅者下一轮拉取就少掉这条。
   * 返回 pushed 让界面能如实说"推上去了 / 下次推送再同步"。
   */
  async deleteMessage(feedId: string, msg: Msg): Promise<{ ok: boolean; pushed: boolean }> {
    const feed = this.feeds.find((f) => f.id === feedId);
    const path = feed ? feed.file : normalizePath(`${this.settings.feedsFolder}/${feedId}.md`);
    const file = await this.fileByPath(path);
    if (!file) return { ok: false, pushed: false };
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const hit = (l: string) => /^\s*[-*+]\s+/.test(l) && l.includes(msg.title);
      let start = lines.findIndex((l) => hit(l) && l.includes(`[mid:: ${msg.id}]`));
      if (start < 0) start = lines.findIndex(hit);
      if (start < 0) return data;
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      lines.splice(start, end - start);
      ok = true;
      return lines.join("\n");
    });
    if (!ok || !feed) return { ok, pushed: false };
    return { ok, pushed: await this.syncPublishedFeed(feedId) };
  }

  /**
   * 已发布的源改完（增/删/改消息）之后：先把内存跟文件对齐，再把**最新整份清单**推上去。
   * 一定要先 load()：不重读的话 publishFeed 拿的是旧的 items，删除根本传不到服务端。
   */
  async syncPublishedFeed(feedId: string): Promise<boolean> {
    const pid = (this.settings.feedIds || {})[feedId];
    await this.load();
    const feed = this.feeds.find((f) => f.id === feedId) || this.feeds.find((f) => f.file.endsWith(`/${pid}.md`));
    if (!feed) return false;
    const hub = feed.hub || this.settings.lastHub || "";
    if (!pid || !hub) return false;
    try {
      await this.publishFeed(feed, hub, pid);
      return true;
    } catch (e) {
      console.warn("TLT: 推送失败，下次推送会补上", e);
      return false;
    }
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
    if (start < 0 || !lines[start].includes(t.title)) {
      const byTitle = lines.findIndex((l) => isItem(l) && l.includes(t.title));
      start = byTitle;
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
    const line = newLogLine({ st: log.st, en: log.en, title: log.title, project: log.project, body: log.note });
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

  async setMsgState(feedName: string, msg: Msg, state: "live" | "ended") {
    const feed = this.feeds.find((f) => f.id === feedName);
    if (!feed) return;
    const file = await this.fileByPath(feed.file);
    if (!file) return;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (!/^\s*[-*+]\s+/.test(lines[i])) continue;
        if (!lines[i].includes(msg.title)) continue;
        if (msg.date && !lines[i].includes(msg.date)) continue;
        if (state === "ended") {
          lines[i] = setTaskField(lines[i], "state", "ended");
          lines[i] = setTaskField(lines[i], "ended", todayISO());     // 结束发布时间自动补
        } else {
          lines[i] = setTaskField(lines[i], "state", null);
          lines[i] = setTaskField(lines[i], "ended", null);           // 恢复：结束时间去掉
        }
        break;
      }
      return lines.join("\n");
    });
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

  /* ---------------- 人员 ---------------- */

  /**
   * 删除消息源——**只允许删个人源**。
   * 发布过的源要先「取消发布」（内容搬回个人），订阅来的源走「取消订阅」——
   * 这两类都不该被直接删掉（前者服务端还挂着一份，后者是别人的东西）。
   */
  async removeFeed(feed: Feed): Promise<{ ok: boolean; reason?: "mine" | "remote" | "missing" }> {
    if (feed.mine && !feed.personal) return { ok: false, reason: "mine" };
    if (feed.remote) return { ok: false, reason: "remote" };
    const file = await this.fileByPath(feed.file);
    if (!file) return { ok: false, reason: "missing" };
    await this.app.fileManager.trashFile(file);      // 按用户的删除偏好走（默认进回收站，可恢复）
    this.feeds = this.feeds.filter((f) => f.file !== feed.file);
    return { ok: true };
  }

  /** 这个源里有多少条消息（删之前提示用） */
  feedItemCount(feed: Feed): number { return feed.items.length; }

  /** 新建一个个人消息源（feeds/<名字>.md，personal: true） */
  async createPersonalFeed(name: string): Promise<boolean> {
    const clean = name.trim().replace(/[\\/:*?"<>|]/g, "-");
    if (!clean) return false;
    const path = normalizePath(`${this.settings.feedsFolder}/${clean}.md`);
    if (this.asFile(this.app.vault.getAbstractFileByPath(path))) return false;
    await this.ensureFolder(this.settings.feedsFolder);
    await this.createSafe(path, `---\ntitle: ${clean}\npersonal: true\nowner: me\n---\n\n# ${clean}\n\n`);
    return true;
  }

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

  /* ---------------- Hub：发布 / 拉取 ---------------- */

  /** 统一走 requestUrl：不受 CORS 限制，也不触发审核的 fetch 警告 */
  private async httpJson<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const res = await requestUrl({
      url,
      method: init.method || "GET",
      contentType: "application/json",
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      throw: false,
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    return res.json as T;
  }

  /** 把一个本地源的全部消息推给发布服务 */
  /**
   * 已发布但 ID 不干净（老版本用中文名当 ID）→ 换成 slug+哈希的新 ID。
   * 返回最终使用的 ID；换过就顺手把文件改名，订阅地址也就跟着变干净。
   */
  async ensureCleanPublishId(feed: Feed): Promise<{ id: string; changed: boolean }> {
    const current = (this.settings.feedIds || {})[feed.id] || feed.id;
    if (Store.isCleanId(current)) return { id: current, changed: false };
    const next = this.publishIdFor(feed.name);
    const file = await this.fileByPath(feed.file);
    if (file) {
      const target = normalizePath(`${this.settings.feedsFolder}/${next}.md`);
      if (!this.app.vault.getAbstractFileByPath(target)) {
        try { await this.app.fileManager.renameFile(file, target); } catch { /* 改不动就沿用旧 ID */ }
      }
    }
    const ids = { ...(this.settings.feedIds || {}) };
    delete ids[feed.id];
    ids[next] = next;                       // 已发布的源：文件名就是 ID
    this.settings.feedIds = ids;
    return { id: next, changed: true };
  }

  async publishFeed(feed: Feed, hubUrl: string, publishId?: string) {
    const base = hubUrl.replace(/\/$/, "");
    const pid = publishId || (this.settings.feedIds || {})[feed.id] || feed.id;
    const owner = this.settings.publisherName || "tlt";
    await this.httpJson<PublishResult>(`${base}/register`, {
      method: "POST",
      body: { id: pid, title: feed.name, desc: feed.desc, owner },
    });
    // mid 要**稳定**：以前用序号，删掉中间一条会让后面所有 id 都变，
    // 订阅者那边就会被当成"旧的没了 + 新的来了"。改成按内容生成，同日同名再补序号。
    const slug = (t: string) => t.trim().replace(/\s+/g, "_").replace(/[[\]:#|]/g, "").slice(0, 40) || "msg";
    const seenMid = new Map<string, number>();
    const items = feed.items.map((m) => {
      const base = `${pid}-${m.date}-${slug(m.title)}`;
      const n = (seenMid.get(base) || 0) + 1;
      seenMid.set(base, n);
      return {
        mid: n > 1 ? `${base}-${n}` : base,
        date: m.date, title: m.title, kind: m.kind, place: m.place, who: m.who,
        star: m.star, state: m.state, until: m.until, ended: m.ended, body: m.body,
      };
    });
    return await this.httpJson<PublishResult>(`${base}/publish`, {
      method: "POST",
      body: { id: pid, title: feed.name, items },
    });
  }

  /** 取消发布：从发布服务上摘掉这个源 */
  async unpublishFeed(publishId: string, hubUrl: string) {
    const base = hubUrl.replace(/\/$/, "");
    try { await this.httpJson<unknown>(`${base}/feed?id=${encodeURIComponent(publishId)}`, { method: "DELETE" }); return true; }
    catch { return false; }
  }

  /** 给拉取服务加一个订阅地址 */
  /** 订阅（按规范化 URL 去重，返回 { ok, count, existed }） */
  /**
   * 订阅一个源：**直接抓这个地址**，不再要求先配一个"同步服务"。
   * 传进来的就是源本身的 URL（TLT feed JSON 或 RSS/Atom），多少不同 IP 都可以。
   */
  async subscribeRemote(feedUrl: string, name?: string) {
    const url = feedUrl.trim();
    if (!url) return { ok: false as const, count: 0, reason: "empty" as const };
    // 「这是不是我自己发布的」要比发布用的 ID，不能比本地文件名
    const myIds = new Set(Object.values(this.settings.feedIds || {}));
    this.feeds.filter((f) => f.mine).forEach((f) => myIds.add(f.id));
    const inUrl = /[?&]id=([^&]+)/.exec(url)?.[1] ?? "";
    if (inUrl && myIds.has(inUrl)) return { ok: false as const, count: 0, existed: true, reason: "self" as const };
    // 已经在订阅里了
    const list0 = this.settings.subs || [];
    if (list0.some((u) => u === url)) return { ok: true as const, count: list0.length, existed: true };
    let remote: { title: string; owner: string; items: WireItem[] };
    try {
      remote = await this.fetchFeedRemote(url);
    } catch (e) {
      return { ok: false as const, count: 0, reason: "fetch" as const, error: String(e) };
    }
    const r = await this.applyRemoteFeed({
      url, ok: true, title: name?.trim() || remote.title, owner: remote.owner,
      items: remote.items, fetchedAt: new Date().toISOString(),
    });
    this.settings.subs = [...list0, url];
    await this.saveSettingsSafe();
    await this.load();
    return { ok: true as const, count: r.added, existed: false };
  }

  /** 把这个源的发布目标记进文件（frontmatter 的 hub:），下次推送/展示订阅地址都用它 */
  async setFeedHub(feed: Feed, hub: string) {
    const file = await this.fileByPath(feed.file);
    if (!file || !hub) return false;
    const clean = hub.trim().replace(/\/$/, "");
    await this.app.vault.process(file, (text) => {
      if (/^hub:\s*/m.test(text)) return text.replace(/^hub:\s*.*$/m, `hub: ${clean}`);
      if (/^---\r?\n/.test(text)) return text.replace(/^---\r?\n/, `---\nhub: ${clean}\n`);
      return `---\nhub: ${clean}\n---\n\n${text}`;
    });
    feed.hub = clean;
    return true;
  }

  /** 忘掉一个订阅（本地记录）：文件由调用方决定删还是留 */
  async forgetSub(feedUrl: string) {
    this.settings.subs = (this.settings.subs || []).filter((u) => u !== feedUrl);
    await this.saveSettingsSafe();
    return true;
  }

  /** 兼容旧调用：现在只清本地那条订阅记录（服务端订阅表不再参与拉取） */
  async unsubscribeRemote(syncUrl: string, feedUrl: string) {
    void syncUrl;
    return this.forgetSub(feedUrl);
  }

  /**
   * 直接抓一个订阅地址——**不经过任何"同步服务"**。
   * 支持两种：TLT 的源 JSON（{title, owner, items[]}）和 RSS / Atom（XML）。
   * 这样订阅多少个不同 IP 的源都行，每个源只管自己的地址。
   */
  async fetchFeedRemote(url: string): Promise<{ title: string; owner: string; items: WireItem[]; at?: string }> {
    const res = await requestUrl({ url, method: "GET", throw: false });
    const text = res.text ?? "";
    if (/^\s*</.test(text)) return this.parseFeedXml(text);
    const data = JSON.parse(text) as { title?: string; owner?: string; items?: WireItem[]; updated?: string };
    return {
      title: asText(data.title) || this.hostOf(url),
      owner: asText(data.owner),
      items: Array.isArray(data.items) ? data.items : [],
      at: asText(data.updated) || new Date().toISOString(),
    };
  }

  /** RSS / Atom → 统一的消息条目（尽量宽松：取得到就取，取不到就跳过） */
  private parseFeedXml(xml: string): { title: string; owner: string; items: WireItem[]; at?: string } {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const isAtom = !!doc.querySelector("feed");
    const feedEl = doc.querySelector(isAtom ? "feed" : "channel");
    const title = asText(feedEl?.querySelector(isAtom ? ":scope > title" : "title")?.textContent).trim();
    const owner = asText(feedEl?.querySelector(isAtom ? "author > name" : "managingEditor")?.textContent).trim();
    const iso = (raw?: string) => {
      const t = Date.parse(asText(raw));
      if (Number.isNaN(t)) return "";
      const d = new Date(t);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const items: WireItem[] = [];
    doc.querySelectorAll(isAtom ? "entry" : "item").forEach((el) => {
      const t = asText(el.querySelector(isAtom ? "title" : "title")?.textContent).trim();
      if (!t) return;
      const date = iso(el.querySelector(isAtom ? "updated" : "pubDate")?.textContent);
      const link = asText(el.querySelector(isAtom ? "id" : "guid")?.textContent) || asText(el.querySelector(isAtom ? "link" : "link")?.textContent);
      const body = asText(el.querySelector(isAtom ? "summary" : "description")?.textContent).trim();
      items.push({ mid: link || undefined, date, title: t, kind: "note", body: body || undefined });
    });
    return { title: title || "订阅源", owner, items };
  }

  private hostOf(url: string) {
    try { return new URL(url).host; } catch { return url; }
  }

  /** 从拉取服务同步：把远端消息写进 TLT/feeds/<id>.md（按 mid 去重） */
  /**
   * 我订阅了哪些源。
   * 以前靠服务端的 /pull（那是**全服务器共用的一张订阅表**，别人订的也会回来），
   * 于是"订阅一个源却收到所有人发布的所有源"。现在以本地记录为准：
   * settings.subs（显式订阅过的 URL）＋ 库里已有的远程源（老数据的迁移来源）。
   */
  mySubs(): string[] {
    const fromSettings = this.settings.subs || [];
    const fromFiles = this.feeds.map((f) => f.remote).filter((u): u is string => !!u);
    const norm = (u: string) => {
      try { const x = new URL(u); return `${x.origin}${x.pathname}?${decodeURIComponent(x.search.replace(/^\?/, ""))}`; }
      catch { return u; }
    };
    const out: string[] = [];
    [...fromSettings, ...fromFiles].forEach((u) => { if (u && !out.includes(norm(u))) out.push(norm(u)); });
    return out;
  }

  /**
   * 把"一个远端源的整份清单"落进本地 feeds/<id>.md（按 mid 去重、服务端没有的就删）。
   * 订阅（首次）与同步（每次）都走这里，保证两条路径行为一致。
   */
  async applyRemoteFeed(feed: WireFeed & { url?: string }) {
    let added = 0, updated = 0, removed = 0;
      const items = feed.items ?? [];
      // 注意：items 为空但 ok=true 是有意义的（发布者把源清空了），下面照样会走"删本地多余的"那一步
      if (!feed.ok) return { added, updated, removed };
      const title = asText(feed.title) || asText(feed.id) || "远程源";
      const rawId = title;
      const id = rawId.replace(/[\\/:*?"<>|]/g, "-");
      // 远端源单独前缀，避免和本地同名源混在一起
      const owner = asText(feed.owner) || "";
      const url = asText(feed.url);
      // 先按订阅地址找（发布者改了名字也不会多出一个源），找不到再用「远程-<名字>.md」
      const known = this.feeds.find((x) => x.remote && url && x.remote === url);
      const localId = known ? known.id : `远程-${id}`;
      const path = known ? known.file : normalizePath(`${this.settings.feedsFolder}/远程-${id}.md`);
      let file = this.asFile(this.app.vault.getAbstractFileByPath(path));
      if (!file && known) {                 // 文件被挪走了：按标题那套兜底
        file = this.asFile(this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.feedsFolder}/远程-${id}.md`)));
      }
      if (!file) {
        await this.ensureFolder(this.settings.feedsFolder);
        await this.createSafe(path,
          `---\ntitle: ${title}\nremote: ${asText(feed.url)}${owner ? `\nowner: ${owner}` : ""}\nown: false\n---\n\n# ${title}\n\n`);
        file = this.asFile(this.app.vault.getAbstractFileByPath(path));
        if (!file) return;
      }
      const cur = file ? await this.app.vault.cachedRead(file) : "";
      const alias = /^alias:\s*(.+)$/m.exec(cur)?.[1]?.trim() || "";
      const header = file
        ? `---\ntitle: ${title}\nremote: ${url}${owner ? `\nowner: ${owner}` : ""}${alias ? `\nalias: ${alias}` : ""}\nown: false\n---`
        : "";
      if (header) {
        await this.app.vault.process(file, (text) => {
          const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
          return `${header}\n\n${body.replace(/^\s+/, "")}`;
        });
      }
      await this.app.vault.process(file, (text) => {
        const lines = text.split(/\r?\n/);
        for (const it of items) {
          const mid = asText(it.mid) || `${localId}-${asText(it.date)}-${asText(it.title)}`;
          const idx = lines.findIndex((l) => l.includes(`[mid:: ${mid}]`));
          const stateField = it.state === "ended" ? " [state:: ended]" : "";
          if (idx >= 0) {
            if (it.state === "ended" && !lines[idx].includes("[state:: ended]")) {
              lines[idx] = lines[idx] + stateField; updated++;
            }
            continue;
          }
          const head = `- ${asText(it.date)} ${asText(it.title)}` +
            (it.kind && it.kind !== "note" ? ` [kind:: ${it.kind}]` : "") +
            (it.place ? ` [place:: ${it.place}]` : "") +
            (it.who?.length ? ` [who:: ${it.who.join(", ")}]` : "") +
            (it.star ? ` [star:: true]` : "") +
            (it.until ? ` [until:: ${it.until}]` : "") +
            (it.ended ? ` [ended:: ${it.ended}]` : "") + stateField +
            ` [mid:: ${mid}]`;
          const body = it.body ? [`  > ${String(it.body).replace(/\n/g, "\n  > ")}`] : [];
          lines.push(head, ...body);
          added++;
        }
        // 删消息也要同步过来：服务端那份清单里没有的（本地带 [mid::] 的）就删掉。
        // 没用 mid 的行是本地自己写的，不动它。
        const serverKeys = new Set(items.map((it) => msgKeyOf(asText(it.date), asText(it.title), asText(it.kind) || "note")));
        const keep: string[] = [];
        for (let i = 0; i < lines.length; i++) {
          const hasMid = /\[mid::\s*[^\]]+\]/.test(lines[i]);
          const parsed = hasMid ? parseMsgLine(lines[i], localId, []) : null;
          if (!parsed || serverKeys.has(msgKeyOf(parsed.date, parsed.title, parsed.kind))) { keep.push(lines[i]); continue; }
          while (i + 1 < lines.length && /^\s{2,}>/.test(lines[i + 1])) i++;      // 连正文一起删
          removed += 1;
        }
        return keep.join("\n");
      });
    return { added, updated, removed };
  }

  /**
   * 同步订阅：**逐个直接抓每个源自己的地址**（不再经过一个统一的"拉取服务"）。
   * onlyRemote 传了就只同步那一个（右栏「立即同步」）。
   */
  async syncSubscriptions(onlyRemote?: string) {
    let mine = this.mySubs();
    if (onlyRemote) mine = mine.filter((u) => u === onlyRemote);
    const failed: string[] = [];
    let added = 0, updated = 0, removed = 0;
    for (const url of mine) {
      try {
        const remote = await this.fetchFeedRemote(url);
        const r = await this.applyRemoteFeed({
          url, ok: true, title: remote.title, owner: remote.owner,
          items: remote.items, fetchedAt: new Date().toISOString(),
        });
        added += r.added; updated += r.updated; removed += r.removed;
      } catch {
        failed.push(url);
      }
    }
    return { added, updated, removed, failed, at: new Date().toISOString() };
  }

  /** 兼容旧名字：内部就是同步订阅 */
  async pullFromHub(_syncUrl?: string, onlyRemote?: string) {
    return this.syncSubscriptions(onlyRemote);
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
