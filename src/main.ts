import {
  App, Plugin, PluginSettingTab, Setting, WorkspaceLeaf, Notice, normalizePath, requestUrl, Platform,
  type SettingDefinition, type SettingDefinitionItem,
} from "obsidian";
import { Store, TLTSettings, DEFAULT_SETTINGS, pathsFromRoot, PATH_KEYS } from "./store";
import type { SortCfg } from "./store";
import { WorkbenchView, VIEW_TYPE_WORKBENCH } from "./views/workbench";
import { MessagesView, VIEW_TYPE_MESSAGES } from "./views/messages";
import { addIcon } from "obsidian";
import { OverviewPanelView, VIEW_TYPE_PANEL } from "./views/panel";
import { MoveDataModal } from "./views/modals";
import {
  taskRegisterFlow, newProjectFlow, newMilestoneFlow, deleteTaskFlow,
  archiveProjectFlow, quickMenuFlow, quickIdeaFlow, newMessageFlow,
} from "./actions";
import { todayISO, asText, type Period } from "./data";
import { t, t as T, setLanguage, LANGUAGE_LABELS, type Language } from "./i18n";
import { TLTMCPServer, newMcpToken } from "./mcp";
import { attachFolderSuggest } from "./views/folder-suggest";
import { registerDailyBlocks, renderDaily } from "./views/daily";

type ThemeMode = "auto" | "light" | "dark";

/** catch 里拿到的值一律按 unknown 处理，取一条能显示的文案 */
const errMsg = (e: unknown): string =>
  e instanceof Error ? e.message : typeof e === "string" ? e : "未知错误";

/** 设置里所有字符串型字段的键（给目录输入框用） */
type PathKey =
  | "root" | "tasksFolder" | "teamFolder" | "feedsFolder" | "logsFolder"
  | "ideasFile" | "tagsFile" | "mineFeed" | "hubPublish" | "hubSync";

interface Settings extends TLTSettings {
  theme: ThemeMode;
  language: Language;
  /** 人员目录 team → crew 的一次性迁移标记 */
  crewMigrated?: boolean;
  /** 上一次「更新」时实际生效的根目录（用户改了但没点更新时，用它算派生差异） */
  appliedRoot?: string;
  hubPublish: string;
  hubSync: string;
  autoSyncMin: number;
  autoPushMin: number;
}

const DEFAULTS: Settings = {
  ...DEFAULT_SETTINGS,
  theme: "auto",
  language: "auto",
  hubPublish: "http://127.0.0.1:8787",
  hubSync: "http://127.0.0.1:8788",
  autoSyncMin: 15,
  autoPushMin: 0,
};

/**
 * 自带图标。不复用 activity / rss / gauge 这类通用 id——别的插件用 addIcon 注册同名 id 会覆盖掉，
 * 页签上就变成别人的图标。用 tlt-* 前缀，谁也撞不上。
 * 这个函数在**模块加载时**也调一次：Obsidian 重启时会先恢复上次打开的页签，
 * 那时候 onload 可能还没跑，图标没注册上就会显示成兜底图标（幽灵那样），而且之后不会自己再刷。
 */
export function registerTltIcons() {
  addIcon("tlt-timeline", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3 8 4-16 3 8h4"/></svg>');
  addIcon("tlt-messages", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>');
  // 折叠/展开、翻页箭头：不用文本字符 ‹ ›（有些主题字体里会渲染成问号），一律用自带 SVG
  addIcon("tlt-chev-l", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>');
  addIcon("tlt-dots", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>');
  addIcon("tlt-list", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>');
  addIcon("tlt-updown", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 3 0 18M7 3 3 7m4-4 4 4M17 21V3m0 18 4-4m-4 4-4-4"/></svg>');
  addIcon("tlt-chev-d", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>');
  addIcon("tlt-chev-r", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>');
  addIcon("tlt-gauge", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>');
}

/**
 * 重启 / 重载插件时，Obsidian 会先把上次打开的页签恢复成"占位视图"——图标是兜底的幽灵，
 * 标题直接写视图类型（如 tlt-messages）。注册好视图类之后要把这些占位**重新实例化**，
 * 否则它们会一直挂着占位（用户看到的就是"幽灵图标 + tlt-messages"）。
 */
export function reviveTltLeaves(app: App) {
  const pairs: [string, unknown][] = [
    [VIEW_TYPE_WORKBENCH, WorkbenchView],
    [VIEW_TYPE_MESSAGES, MessagesView],
    [VIEW_TYPE_PANEL, OverviewPanelView],
  ];
  for (const [type, cls] of pairs) {
    let leaves: { view?: unknown; setViewState?: (s: { type: string; active?: boolean }) => Promise<void> }[] = [];
    try { leaves = app.workspace.getLeavesOfType(type); } catch (e) { console.error("TLT: 取页签失败", e); }
    for (const leaf of leaves) {
      if (cls && leaf.view instanceof (cls as new (...a: never[]) => unknown)) continue;   // 已经是真视图
      try { void leaf.setViewState?.({ type, active: false }); } catch (e) { console.error("TLT: 恢复页签失败", e); }
    }
  }
}

/** 页签头只会渲染一次：图标后注册的话得手动让它重画 */
export function refreshTabHeaders(app: App) {
  const ws = app.workspace as unknown as {
    getLeavesOfType?: (t: string) => { view?: { getViewType?: () => string }; updateHeader?: () => void }[];
  };
  const fix = (leaf: { view?: { getViewType?: () => string }; updateHeader?: () => void }) => {
    try {
      const t = leaf.view?.getViewType?.() || "";
      if (t.startsWith("tlt-") && typeof leaf.updateHeader === "function") leaf.updateHeader();
    } catch (e) { console.error("TLT: 刷新页签图标失败", e); }
  };
  for (const type of ["tlt-workbench", "tlt-messages", "tlt-overview"]) {
    try { ws.getLeavesOfType?.(type)?.forEach(fix); } catch (e) { console.error("TLT: 刷新页签图标失败", e); }
  }
}

export class TLTPlugin extends Plugin {
  settings: Settings;
  store: Store;
  /** 重画日记块的节流定时器 */
  private dailyTimer: number | null = null;
  private hub = { publish: "", sync: "", lastSync: "", lastResult: "", lastError: "" };
  /** 已注册的命令 + 取名字的函数：切语言时原地改名，不用重载插件 */
  private cmdNames: { cmd: { name: string }; full: () => string }[] = [];
  private settingTab?: TLTSettingTab;
  /** 日记里 tlt-daily 块的渲染入口（数据一变就整体重画；宿主已离线的顺手摘掉） */
  /** 日记块画在哪儿由 DOM 说了算：这里只记"这个 host 会怎么画"（挂在元素上，见 daily.ts） */

  /**
   * 重画所有可见的日记块。
   * 以前维护一份 Set<{host,draw}>：宿主要是被 Obsidian 重画（缓存复用 / 视图重渲染）就断了，
   * 断了以后刷新全部落空——用户那边看到的就是"点了勾、改了日期，块里什么都没变"。
   * 现在直接按 DOM 找块、取挂在元素上的画法，谁在页面上就刷谁。
   */
  /**
   * 只重画日记块（不重读数据——重读由调用方负责）。
   * 这里**绝不能**再 await store.load()：数据读完会回调 onDataChange → 又调回这里，形成死循环。
   */
  refreshDailyBlocks(): Promise<void> {
    // 节流：一次数据变更可能牵动很多次刷新，150ms 内合并成一次重画
    if (this.dailyTimer !== null) return Promise.resolve();
    this.dailyTimer = window.setTimeout(() => {
      this.dailyTimer = null;
      this.drawDailyBlocks();
    }, 150);
    return Promise.resolve();
  }

  /** 立刻把所有日记块重画一遍（选择器放宽：阅读视图、实时预览、弹窗里的都算） */
  private drawDailyBlocks(): void {
    const hosts = new Set<HTMLElement>();
    document
      .querySelectorAll<HTMLElement>('[class*="block-language-tlt-daily"], .tlt-daily-host, .tlt-daily')
      .forEach((el) => {
        // 块本身可能被包了一层：往上找到真正挂着画法的那个宿主
        const owner = el.closest("[class*='block-language-tlt-daily'], .tlt-daily-host") ?? el;
        if (owner.instanceOf(HTMLElement)) hosts.add(owner);
      });
    let n = 0;
    hosts.forEach((host) => {
      const h = host as unknown as { __tltSrc?: string; __tltPath?: string; __tltDraw?: () => void };
      try {
        if (typeof h.__tltSrc === "string" && typeof h.__tltPath === "string") {
          // 用**当前实例**重画：编辑视图/阅读视图各一份、插件更新后留下的旧块，都会拿到最新数据
          renderDaily(this, host, h.__tltSrc, h.__tltPath);
          n += 1;
          return;
        }
        if (typeof h.__tltDraw === "function") { h.__tltDraw(); n += 1; }   // 老的块（没记源码）退回旧画法
      } catch (e) {
        console.error(T("TLT: 日记块渲染失败"), e);
      }
    });
    if (!n) console.debug("TLT: 没有找到需要重画的日记块");
  }

  /**
   * 注册命令。注意：Obsidian 的 addCommand 会就地改写传入对象的 name（加上插件名前缀），
   * 所以这里必须把「文案 key」单独记住、切换语言时用 t(key) 重新求值，
   * 不能读 entry.name —— 那样只会把注册那一刻的语言再写一遍。
   */
  /** 清掉核心面板里属于「上一个文件」的内容（私有接口，失败就算了，不影响使用） */
  private clearFileSidePanels() {
    for (const type of ["outline", "backlink", "outgoing-link", "localgraph"]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        const v = leaf.view as unknown as { onFileOpen?: (f: null) => void };
        try { v.onFileOpen?.(null); } catch { /* 核心面板接口变了也不该影响插件 */ }
      }
    }
  }

  private cmd(id: string, key: string, callback: () => void) {
    const prefix = () => this.manifest.name || this.manifest.id || "TLT";
    const full = () => `${prefix()}: ${t(key)}`;
    const entry = { id, name: t(key), callback };
    const c = this.addCommand(entry) as unknown as { name: string } | undefined;
    const target = c && typeof c === "object" && "name" in c ? c : entry;
    this.cmdNames.push({ cmd: target, full });
    return target;
  }

  /** 切语言后：命令名、设置页、两个视图一起换 */
  relabel() {
    this.cmdNames.forEach((x) => { x.cmd.name = x.full(); });

    // 视图页签的标题来自 getDisplayText()，Obsidian 只在建标签时读一次；
    // 不显式刷新，切完语言页签还挂着旧语言的名字。
    for (const type of [VIEW_TYPE_WORKBENCH, VIEW_TYPE_MESSAGES]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        const l = leaf as unknown as {
          updateHeader?: () => void;
          containerEl?: HTMLElement;
          view?: { getDisplayText?: () => string };
        };
        // updateHeader() 只改标签页上的标题，不改视图头部那条大标题
        if (typeof l.updateHeader === "function") l.updateHeader();
        const text = l.view?.getDisplayText?.();
        const titleEl = l.containerEl?.querySelector<HTMLElement>(".view-header-title");
        if (text && titleEl) {
          if (typeof titleEl.setText === "function") titleEl.setText(text);
          else titleEl.textContent = text;
        }
      }
    }

    this.refreshAll();

    // 设置页：声明式设置的行是"渲染时快照"——update() 只重算数据，renderTab() 才重建 DOM。
    // 只调 update() 时刚改的那一项仍是旧语言；只 renderTab() 时用的又是旧数据。
    // 两个都调（先刷数据、再重建 DOM），顺手保住滚动位置。
    const tab = this.settingTab as unknown as {
      update?: () => void;
      renderTab?: () => void;
      rerender?: () => void;
      containerEl?: HTMLElement;
    } | undefined;
    if (tab && typeof tab.update === "function" && typeof tab.renderTab === "function") {
      const repaint = () => {
        tab.update?.();
        const keep = tab.containerEl?.scrollTop ?? 0;
        tab.renderTab?.();
        if (tab.containerEl) tab.containerEl.scrollTop = keep;
      };
      repaint();
      // 再补一帧：触发的这一行（语言下拉）会被框架用自己的旧定义重画一次，
      // 不同步重建的话，只有这一行要等下次打开设置才更新
      window.setTimeout(repaint, 0);
    } else {
      tab?.rerender?.();
    }
  }

  async onload() {
    // 重启时 Obsidian 会先恢复上次打开的标签页，视图可能在本函数跑完前就开始渲染，
    // 所以 settings / store 这两个字段必须**立刻**有值，不能等 loadSettings()。
    this.settings = { ...DEFAULTS };
    this.store = new Store(this.app, this.settings);
    this.store.onSettingsChange = () => this.saveSettings();
    try {
      await this.boot();
    } catch (e) {
      // 兜底：任何一处出错都别让 Obsidian 报「插件加载失败」——给出可读原因，插件保持可用
      console.error("TLT: 加载失败", e);
      const detail = e instanceof Error ? (e.stack || e.message) : String(e);
      new Notice(t("TLT 加载出错：{msg}", { msg: errMsg(e) }));
      void this.dumpLoadError(detail);
    }
  }

  /**
   * 默认目录改名的一次性迁移：人员目录 team → crew。
   * 只认「还等于旧默认值」的情况，用户自己改过的不动；旧目录里的文件会问要不要搬。
   */
  async migrateFolderDefaults() {
    const s = this.settings;
    if (s.crewMigrated || s.teamFolder !== "TLT/team") return;
    const before = { ...s };
    s.teamFolder = "TLT/crew";
    s.crewMigrated = true;
    await this.saveSettings();
    await this.relocate(before);          // 先把旧 team 目录里的档案搬进 crew/
    await this.store.ensureVault();
    new Notice(t("人员目录已由 TLT/team 改为 TLT/crew"));
  }

  /** 自检：把版本、数据量、目录、上次加载错误写进插件目录，出问题时一看就知道 */
  /** 加载出错时把原因写进插件目录，方便事后排查（用户只看到一句「加载失败」时尤其有用） */
  private async dumpLoadError(detail: string) {
    try {
      const dir = this.manifest.dir ?? `.obsidian/plugins/${this.manifest.id}`;
      await this.app.vault.adapter.write(
        `${dir}/load-error.log`,
        `v${this.manifest.version}  ${new Date().toISOString()}\n${detail}\n`,
      );
    } catch {
      /* 诊断文件写不出来就算了，不能因此再抛一次 */
    }
  }

  private async boot() {
    await this.loadSettings();
    if (this.settings.appliedRoot === undefined) {
      this.settings.appliedRoot = this.settings.root;   // 老数据没有这个字段：以当前根目录为准
      await this.saveSettings();
    }
    if (!this.settings.publisherName) {
      // 发布者名默认取库名：订阅的人能看出"这是谁的源"，也是自订阅判断的依据
      this.settings.publisherName = this.vaultName();
      await this.saveSettings();
    }
    await this.migrateFolderDefaults();
    this.store.settings = this.settings;
    setLanguage(this.settings.language);
    this.store = new Store(this.app, this.settings);
    this.store.onSettingsChange = () => this.saveSettings();
    // 工作台/命令里改完任务会重读数据：这时把日记块也重画一遍，
    // 否则日记里那块还停在旧状态（用户报过：工作台勾完了，日记里还是未完成）。
    this.store.onDataChange = () => {
      void this.refreshDailyBlocks();
      this.refreshSettingOptions();     // crew 变了 / 首次 load 恰好没读到人 → 设置页的候选要跟着重算
    };

    registerTltIcons();

    this.registerView(VIEW_TYPE_WORKBENCH, (leaf: WorkspaceLeaf) => new WorkbenchView(leaf, this));
    this.registerView(VIEW_TYPE_MESSAGES, (leaf: WorkspaceLeaf) => new MessagesView(leaf, this));
    this.registerView(VIEW_TYPE_PANEL, (leaf: WorkspaceLeaf) => new OverviewPanelView(leaf, this));

    this.addRibbonIcon("activity", T("时间线工作台"), () => { void this.activateWorkbench(); });

    this.cmd("open-workbench", "打开工作台", () => { void this.activateWorkbench(); });
    this.cmd("open-messages", "打开消息中心（独立页）", () => { void this.activateMessages(); });
    this.cmd("open-panel", "打开/关闭 TLT 概览面板（右侧栏）", () => { void this.togglePanel(); });
    const refresh = () => this.refreshAll();
    // —— 快捷命令（原生，不依赖 QuickAdd）——
    this.cmd("quick-menu", "快捷命令…", () => quickMenuFlow(this.app, this.store, refresh, { workbench: () => this.activateWorkbench(), messages: () => this.activateMessages() }));
    this.cmd("new-task", "登记任务", () => taskRegisterFlow(this.app, this.store, refresh));
    this.cmd("new-idea", "随手记", () => quickIdeaFlow(this.app, this.store, refresh));
    this.cmd("new-message", "新建消息", () => newMessageFlow(this.app, this.store, refresh));
    this.cmd("new-project", "新建项目", () => newProjectFlow(this.app, this.store, refresh));
    this.cmd("new-milestone", "新建里程碑", () => { void newMilestoneFlow(this.app, this.store, refresh); });
    this.cmd("archive-project", "归档项目", () => { void archiveProjectFlow(this.app, this.store, refresh); });
    this.cmd("delete-task", "删除任务", () => { void deleteTaskFlow(this.app, this.store, refresh); });
    this.cmd("toggle-theme", "切换明暗", () => this.toggleTheme());
    this.cmd("hub-publish", "推送到发布服务", () => { void this.publishAll(); });
    this.cmd("hub-sync", "从拉取服务同步", () => { void this.syncAll(); });

    registerDailyBlocks(this);

    // 布局恢复完成后再让页签重画一次：重启时页签可能在图标注册之前就画好了
    try {
      const ws = this.app.workspace as unknown as { onLayoutReady?: (cb: () => void) => void };
      ws.onLayoutReady?.(() => { reviveTltLeaves(this.app); refreshTabHeaders(this.app); });
      window.setTimeout(() => { reviveTltLeaves(this.app); refreshTabHeaders(this.app); }, 800);
    } catch (e) { console.error("TLT: 刷新页签图标失败", e); }

    this.applyTheme();
    await this.store.ensureVault();
    await this.store.load();
    // 设置页放到首次读完数据之后再注册：设置里有些下拉（比如「我是谁」）要读 crew / 任务里的人员，
    // 早注册的话用户一旦在数据就绪前打开设置，那份下拉就是空的——而且不会再自动重来。
    this.settingTab = new TLTSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.refreshSettingOptions();
    window.setTimeout(() => this.refreshSettingOptions(), 1500);
    if (this.settings.mcpEnabled) void this.mcpApply(true);      // 开着的话，插件加载时就把服务带起来

    let timer: number | null = null;
    const reload = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        await this.store.load();
        this.refreshAll();
      }, 400);
    };
    this.register(() => { if (this.dailyTimer !== null) window.clearTimeout(this.dailyTimer); });
    this.registerEvent(this.app.vault.on("modify", reload));
    this.registerEvent(this.app.vault.on("create", reload));
    this.registerEvent(this.app.vault.on("delete", reload));
    this.registerEvent(this.app.vault.on("rename", reload));
    // 换主题（或跟随系统日夜切换）时重新落一次令牌类
    this.registerEvent(this.app.workspace.on("css-change", () => this.applyTheme()));
    // 切到 TLT 的视图时，把右侧那些「按活动文件渲染」的核心面板（大纲、双链、出链、局部图）清空，
    // 免得它们继续显示上一个文件的内容——TLT 不是文件视图，那些内容对不上号。
    this.registerEvent(this.app.workspace.on("file-open", () => { void this.refreshDailyBlocks(); }));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => { void this.refreshDailyBlocks(); }));
    this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => {
      const type = leaf?.view?.getViewType?.();
      if (type !== VIEW_TYPE_WORKBENCH && type !== VIEW_TYPE_MESSAGES) return;
      this.clearFileSidePanels();
    }));

    // 重启后 Obsidian 会恢复上次打开的视图，那时 store 还是空的；数据读完必须补一次重画。
    // 这一步绝不能把 onload 带崩：视图自己出问题不该让插件「加载失败」。
    try { this.refreshAll(); } catch (e) { console.error("TLT: 首次刷新失败", e); }
    this.setupTimers();
  }

  /** 自动同步 / 自动推送：改设置或重启都会先清掉旧定时器再按当前值重建 */
  private timers: number[] = [];
  setupTimers() {
    this.timers.forEach((id) => window.clearInterval(id));
    this.timers = [];
    const sync = Number(this.settings.autoSyncMin) || 0;
    const push = Number(this.settings.autoPushMin) || 0;
    if (sync > 0) {
      const id = window.setInterval(() => { void this.syncAll(true); }, sync * 60_000);
      this.registerInterval(id);
      this.timers.push(id);
    }
    if (push > 0) {
      const id = window.setInterval(() => { void this.publishAll(true); }, push * 60_000);
      this.registerInterval(id);
      this.timers.push(id);
    }
  }

  onunload() {
    document.body.removeClass("tlt-light"); document.body.removeClass("tlt-dark");
    void this.mcp?.stop();                       // 插件卸载 / 关库时把 MCP 服务收掉
  }

  /* ---------- 配置 ---------- */

  async loadSettings() {
    const saved = (await this.loadData()) as Partial<Settings> | null;
    this.settings = { ...DEFAULTS, ...saved };
    // 老版本的排序是项目/里程碑/任务共用一份：一次性摊到三份上，之后各排各的
    if (saved && !saved.sortProjects && !saved.sortMilestones && !saved.sortTasks && (saved.sortBy || saved.sortDir)) {
      const by = saved.sortBy || "name";
      const legacy: SortCfg = { by, dir: saved.sortDir === -1 ? -1 : 1 };
      this.settings.sortProjects = { ...legacy };
      this.settings.sortMilestones = { ...legacy };
      this.settings.sortTasks = { ...legacy };
    }
    // 迁移：以前"发布服务地址"配在设置里，现在改成发布时填一次并记住。
    // 老库升级后把旧值接过来，否则已发布源的订阅地址会显示成空白。
    if (!this.settings.lastHub && this.settings.hubPublish) {
      this.settings.lastHub = String(this.settings.hubPublish).replace(/\/$/, "");
      await this.saveSettings();
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
    this.store.settings = this.settings;
    await this.store.load();
    this.refreshAll();
  }

  /**
   * 只存设置、**不动数据**。给"折叠面板/换排序"这类纯界面状态用：
   * 它们没必要重读整个库（重读期间数据是空的，界面会闪成空列表，用户报过"折叠再展开全空"）。
   */
  async saveUiState() {
    await this.saveData(this.settings);
    this.store.settings = this.settings;
  }

  /* ================= MCP 服务（只读，仅桌面端） ================= */

  /** 当前跑着的 MCP 服务实例（没开就是 null） */
  mcp: TLTMCPServer | null = null;
  private mcpLastErr = "";

  /** 设置页要的状态：跑没跑、地址、端口、绑定范围、最近一次错误 */
  mcpState(): { running: boolean; url: string; port: number; bind: "local" | "lan"; error: string } {
    if (this.mcp) return this.mcp.state;
    return {
      running: false, url: "",
      port: Number(this.settings.mcpPort) || 27888,
      bind: this.settings.mcpBind === "lan" ? "lan" : "local",
      error: this.mcpLastErr,
    };
  }

  /** mcpApply 的串行队列：起停是"停旧→起新"，两个并发调用会各自停掉对方刚起的服务、把状态清空（真实踩过） */
  private mcpQueue: Promise<string> = Promise.resolve("");

  /**
   * 按设置起停 MCP 服务。silent=false 时出错弹 Notice（设置页里点「应用」用）。
   * 总开关是立即生效的；端口 / 绑定范围改了要再点「应用」。并发调用会自动排队。
   */
  async mcpApply(silent = true): Promise<string> {
    const run = () => this.mcpApplyNow(silent);
    const p = this.mcpQueue.then(run, run);
    this.mcpQueue = p.then(() => "", () => "");
    return p;
  }

  private async mcpApplyNow(silent: boolean): Promise<string> {
    try { await this.mcp?.stop(); } catch { /* 已经停了 */ }
    this.mcp = null;
    this.mcpLastErr = "";
    if (!this.settings.mcpEnabled) return "";
    if (!Platform.isDesktop) {
      this.mcpLastErr = T("当前环境跑不了本地服务（MCP 仅桌面端可用）");
      if (!silent) new Notice(this.mcpLastErr);
      return this.mcpLastErr;
    }
    if (!this.settings.mcpToken) {
      this.settings.mcpToken = newMcpToken();
      await this.saveSettings();
    }
    const srv = new TLTMCPServer(this);
    this.mcp = srv;
    const port = Number(this.settings.mcpPort) || 27888;
    const bind = this.settings.mcpBind === "lan" ? "lan" : "local";
    const err = await srv.start(port, bind, this.settings.mcpToken || "");
    if (err) {
      this.mcp = null; this.mcpLastErr = err;
      if (!silent) new Notice(err);
      return err;
    }
    if (!silent) new Notice(T("MCP 服务已启动：{u}", { u: srv.state.url }));
    return "";
  }

  /** 接入片段：Claude Code 一行命令 + 通用 JSON（给 MCP 客户端直接抄） */
  mcpConfigText(): string {
    const port = this.mcp?.state.port || Number(this.settings.mcpPort) || 27888;
    const url = `http://127.0.0.1:${port}/mcp`;
    const tok = this.settings.mcpToken || T("<先打开开关，令牌会自动生成>");
    const head = `# Claude Code / Codex\nclaude mcp add --transport http tlt ${url} --header "Authorization: Bearer ${tok}"`;
    const json = `\n\n# 通用 JSON（Claude Desktop / Cursor 等）\n{\n  "mcpServers": {\n    "tlt": {\n      "type": "streamable-http",\n      "url": "${url}",\n      "headers": { "Authorization": "Bearer ${tok}" }\n    }\n  }\n}`;
    const lan = this.settings.mcpBind === "lan"
      ? `\n\n# 局域网模式：把上面的 127.0.0.1 换成这台机器的局域网 IP（别的机器才连得上）`
      : "";
    return head + json + lan;
  }

  /**
   * 让设置页重新取一次「控件定义」。
   *
   * 为什么需要：1.13+ 的声明式设置页是**渲染时快照**——它只在 update() 时才调
   * getSettingDefinitions()，之后 renderTab() 一直用缓存那份。于是：
   *   · 「我是谁」的候选（读 crew）会停在上一次快照那一刻的名单上；
   *   · 如果注册时那次 load 恰好没读到 crew（iCloud 文件还没拉下来），下拉就会**一直是空的**，
   *     显示成默认的「不设置」，点开也没人可选——用户 2026-12-08 报的"我是谁打不开"就是这个。
   * 所以：每次数据 load 完、以及注册后各刷一次。
   */
  refreshSettingOptions() {
    const tab = this.settingTab as unknown as { update?: () => void } | null;
    try {
      if (tab && typeof tab.update === "function") tab.update();
    } catch (e) {
      console.warn("TLT: 刷新设置页候选失败", e);
    }
  }

  /** 库名：发布者名的默认值（拿不到就退回插件名） */
  vaultName(): string {
    const v = this.app.vault as unknown as { getName?: () => string };
    try { return v.getName?.() || this.manifest.name || "tlt"; } catch { return this.manifest.name || "tlt"; }
  }

  /* ---------- 主题 ---------- */

  /** Obsidian 现在是深是浅（类可能挂在 body 或 html 上，都问一遍，最后按背景亮度兜底） */
  private obsidianIsDark(): boolean {
    const cls = `${document.body.className} ${document.documentElement.className}`;
    if (/\btheme-dark\b/.test(cls)) return true;
    if (/\btheme-light\b/.test(cls)) return false;
    const c = getComputedStyle(document.body);
    const raw = (c.getPropertyValue("--background-primary") || c.backgroundColor || "").trim();
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(raw);
    if (m) return (Number(m[1]) + Number(m[2]) + Number(m[3])) / 3 < 128;
    return false;
  }
  isLight(): boolean {
    if (this.settings.theme === "light") return true;
    if (this.settings.theme === "dark") return false;
    return !this.obsidianIsDark();                            // auto：跟随 Obsidian
  }
  /** auto 也要落到一个明确类上：否则深浅切换时只有 CSS 猜得到，界面自己不知道 */
  applyTheme() {
    const light = this.isLight();
    document.body.toggleClass("tlt-light", light);
    document.body.toggleClass("tlt-dark", !light);
  }
  toggleTheme() {
    // 三态循环：浅 → 深 → 跟随系统
    const cur = this.settings.theme;
    this.settings.theme = cur === "light" ? "dark" : cur === "dark" ? "auto" : "light";
    // 布局恢复完成后再让页签重画一次：重启时页签可能在图标注册之前就画好了
    try {
      const ws = this.app.workspace as unknown as { onLayoutReady?: (cb: () => void) => void };
      ws.onLayoutReady?.(() => { reviveTltLeaves(this.app); refreshTabHeaders(this.app); });
      window.setTimeout(() => { reviveTltLeaves(this.app); refreshTabHeaders(this.app); }, 800);
    } catch (e) { console.error("TLT: 刷新页签图标失败", e); }

    this.applyTheme();
    void this.saveData(this.settings);
    this.refreshAll();
    new Notice({ light: T("浅色"), dark: T("深色"), auto: T("跟随系统") }[this.settings.theme]);
  }

  /* ---------- Hub ---------- */

  hubState() {
    return {
      publish: this.settings.lastHub ?? "",
      sync: "",
      lastSync: this.hub.lastSync,
      lastResult: this.hub.lastResult,
      lastError: this.hub.lastError,
      syncMin: this.settings.autoSyncMin,
      pushMin: this.settings.autoPushMin,
    };
  }
  setHubState(patch: Partial<typeof this.hub>) { this.hub = { ...this.hub, ...patch }; }

  async publishAll(silent = false) {
    const mine = this.store.feeds.filter((f) => f.mine);
    if (!mine.length) { new Notice(T("没有我发布的源")); return; }
    try {
      let total = 0;
      let skipped = 0;
      for (const f of mine) {
        const hub = f.hub || this.settings.lastHub || "";
        if (!hub) { skipped += 1; continue; }          // 没填过地址的源跳过（在右栏手动推一次即可记住）
        const r = await this.store.publishFeed(f, hub);
        total += r.count || 0;
      }
      if (skipped) new Notice(T("{n} 个源还没记住发布地址：在右栏手动推一次就会记住", { n: skipped }), 5000);
      this.setHubState({ lastResult: `推送 ${mine.length} 个源 / ${total} 条`, lastError: "" });
      if (!silent) new Notice(`已推送 ${mine.length} 个源（${total} 条）`);
      this.refreshAll();
    } catch (e) {
      const msg = errMsg(e);
      this.setHubState({ lastError: T("推送失败：") + msg });
      new Notice(T("推送失败：") + msg);
    }
  }

  async syncAll(silent = false) {
    try {
      const r = await this.store.syncSubscriptions();
      const stamp = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
      this.setHubState({ lastSync: stamp, lastResult: `新增 ${r.added} 条`, lastError: r.failed.length ? `${r.failed.length} 个源拉取失败` : "" });
      if (!silent) new Notice(`同步完成：新增 ${r.added} 条${r.failed.length ? `，${r.failed.length} 个源没拉到` : ""}`);
      this.refreshAll();
    } catch (e) {
      const msg = errMsg(e);
      this.setHubState({ lastError: T("同步失败：") + msg });
      new Notice(T("同步失败：") + msg);
    }
  }

  /* ---------- 视图 ---------- */

  async activateWorkbench() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_WORKBENCH)[0];
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_WORKBENCH, active: true });
    }
    await workspace.revealLeaf(leaf);
  }

  /** 工作台当前选中的项目：概览面板跟着它过滤 */
  activeProject: string | null = null;
  setActiveProject(p: string | null) {
    if (this.activeProject === p) return;
    this.activeProject = p;
    for (const l of this.app.workspace.getLeavesOfType(VIEW_TYPE_PANEL)) {
      const v = l.view as unknown as { render?: () => Promise<void> | void };
      try { void v.render?.(); } catch (e) { console.error("TLT: 面板刷新失败", e); }
    }
  }

  /** 面板上的「全部工作」：插件状态 + 工作台视图一起清（只清一边，视图重新渲染就会把筛选带回来） */
  async clearActiveProject() {
    this.setActiveProject(null);
    for (const l of this.app.workspace.getLeavesOfType(VIEW_TYPE_WORKBENCH)) {
      const v = l.view as unknown as { focusOn?: (o: { proj?: string | null }) => Promise<void> | void };
      try { await v.focusOn?.({ proj: null }); } catch (e) { console.error("TLT: 清筛选失败", e); }
    }
  }

  /**
   * 右侧栏的 TLT 概览面板：开着就关，关着就开。
   * 注意：**不能拿"已有的那个右侧叶子"来换视图**——那里通常挂着别的插件（比如 pickme）的面板，
   * 换掉等于把人家拆了，而某些插件会自己再弹回来，用户看到的就是"打开 TLT 却显示别人的内容"。
   * 所以：优先新建一个右侧叶子（getRightLeaf(true)），换完还要校验真的换上了。
   */
  async togglePanel() {
    const { workspace } = this.app;
    const open = workspace.getLeavesOfType(VIEW_TYPE_PANEL);
    if (open.length) { for (const l of open) l.detach(); return; }

    const tryOpen = async (leaf: WorkspaceLeaf | null) => {
      if (!leaf) return false;
      try {
        await leaf.setViewState({ type: VIEW_TYPE_PANEL, active: true });
      } catch (e) {
        console.error("TLT: 打开概览面板失败", e);
        return false;
      }
      const type = leaf.view?.getViewType?.();
      if (type !== VIEW_TYPE_PANEL) return false;
      // 右侧栏如果被收起来了，叶子开出来也是看不见的——先把它展开再 reveal
      const split = (workspace as unknown as { rightSplit?: { expand?: () => void } }).rightSplit;
      try { split?.expand?.(); } catch (e) { console.error("TLT: 展开右侧栏失败", e); }
      await workspace.revealLeaf(leaf);
      return true;
    };

    // ① 右侧栏新建一个叶子（不碰别人的面板）
    if (await tryOpen(workspace.getRightLeaf(true))) return;
    // ② 右侧实在开不出来（右侧栏被收起来了之类）：退回主区开一个页签，别静默失败
    if (await tryOpen(workspace.getLeaf("tab"))) {
      new Notice(T("右侧栏开不出来，概览面板先开在主区了"));
      return;
    }
    new Notice(T("概览面板没打开：这个窗口可能不支持分屏"));
  }

  async activateMessages() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_MESSAGES)[0];
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_MESSAGES, active: true });
    }
    await workspace.revealLeaf(leaf);
  }

  refreshAll() {
    void this.refreshDailyBlocks();
    const draw = (type: string) => {
      for (const l of this.app.workspace.getLeavesOfType(type)) {
        try {
          const v = l.view as WorkbenchView | MessagesView;
          if (v && typeof v.render === "function") void v.render();
        } catch (e) {
          console.error("TLT: 刷新视图失败", e);   // 一个视图画不出来，不能连累别的
        }
      }
    };
    draw(VIEW_TYPE_WORKBENCH);
    draw(VIEW_TYPE_MESSAGES);
    draw(VIEW_TYPE_PANEL);
    void this.refreshDailyBlocks();
  }

  /* ---------- 示例数据 ---------- */

  /** 测一下消息服务能不能通（发布端看 /feeds，订阅端看 /subscriptions） */
  /** 探一下某个发布服务地址通不通（地址现在由发布弹窗给，不再来自设置） */
  async pingHubUrl(hubUrl: string, silent = false) {
    const kind = "publish" as const;
    const base = (hubUrl || "").trim().replace(/\/$/, "");
    const label = "发布服务";
    if (!base) { if (!silent) new Notice(T("还没填发布服务地址")); return false; }
    try {
      const res = await requestUrl({
        url: `${base}${kind === "publish" ? "/feeds" : "/subscriptions"}`,
        method: "GET", throw: false,
      });
      if (res.status >= 400) { if (!silent) new Notice(`${label}返回 HTTP ${res.status}`); return false; }
      const body = res.json as { feeds?: unknown[]; subs?: unknown[] };
      const n = kind === "publish" ? (body.feeds?.length ?? 0) : (body.subs?.length ?? 0);
      if (!silent) {
        new Notice(kind === "publish" ? `发布服务通，已注册 ${n} 个源` : `拉取服务通，已订阅 ${n} 个源`);
      }
      return true;
    } catch (e) {
      if (!silent) new Notice(`${label}连不上：${errMsg(e)}`);
      return false;
    }
  }

  /**
   * 写入一份**虚构**的示例数据，方便先看界面。
   * 这里的所有人名、项目、消息都是编的占位内容，不含任何真实信息。
   * 已存在的文件一律不覆盖。
   */
  async seedDemo() {
    const s = this.store.settings;
    await this.store.ensureVault();
    const w = async (path: string, content: string) => {
      const p = normalizePath(path);
      if (this.app.vault.getAbstractFileByPath(p)) return;
      await this.store.createSafe(p, content);
    };
    const d = todayISO();

    await w(`${s.teamFolder}/示例成员.md`, `---\ntlt: staff\nrole: 负责人\ncapacity: 100\ndays: 5\nskills: [决策, 评审]\nstatus: active\n---\n`);
    await w(`${s.teamFolder}/张三.md`, `---\ntlt: staff\nrole: 工程师\ncapacity: 100\ndays: 5\nskills: [实现, 文档]\nstatus: active\n---\n`);
    await w(`${s.teamFolder}/李四.md`, `---\ntlt: staff\nrole: 工程师\ncapacity: 90\ndays: 5\nskills: [测试, 数据]\nstatus: active\n---\n`);

    await w(`${s.tasksFolder}/示例项目.md`, `# 示例项目

## 第一阶段

- [ ] 这是示例任务，换成你自己的 🛫 ${d} 📅 ${d} [est:: 1] [pri:: 2] [owner:: [[示例成员]]]
  - [ ] 这是子步骤，用两格缩进
  - [ ] 勾选会写回这一行
- [ ] 示例任务：没有里程碑的也可以 📅 ${d} [est:: 0.5] [owner:: [[张三]]]
`);

    await w(`${s.feedsFolder}/我的消息源.md`, `---
title: 我的消息源
owner: me
mine: true
cadence: 随手发
desc: 我发布出去的动态
---

# 我的消息源

- ${d} 示例消息：这条会出现在消息中心 [star:: true]
  > 正文写在缩进的引用里，可以留空。
`);

    await w(`${s.logsFolder}/${d.slice(0, 7)}.md`, `# 记录 ${d.slice(0, 7)}

## ${d}

- 09:30–11:00 示例记录：做了什么 [proj:: 示例项目]
  > 记录是实际发生的时间块，和任务的计划分开。
- 11:00–11:40 示例记录：临时插进来的会议
  > 记录就是"实际发生的事"，不加计划外的标记。
`);

    await w(s.ideasFile, `# 随手记

- 示例随手记：一行一条，用 #标签 归类 [at:: ${d}]
  > 正文可选，写为什么记下来最有用。
- 示例随手记：看到就记，不用想放哪个项目 [tags:: 示例] [at:: ${d}]
`);

    await this.store.load();
    this.refreshAll();
    new Notice(T("已写入示例数据（内容都是编的，可直接删）"));
  }

  /**
   * 根目录变了：只把"还等于旧默认值"的那几项挪过去，用户单独改过的不动。
   * 声明式设置与命令式设置都走这里，避免两条路径行为不一致。
   */
  /**
   * 「更新」按钮唯一会做的事：按当前设置重建派生路径，并把旧位置的数据搬过来。
   * 打字阶段只写设置值、别的什么都不动（用户要求：只有点「更新」才真正更新）。
   */
  async applyNow(): Promise<{ movedFiles: number; blocked: number; pending: boolean; kept: number; moved: number }> {
    const s = this.settings;
    const snapshot = { ...s };
    const after = pathsFromRoot(s.root);
    // 判断某一项现在是不是「从某个根目录派生出来的」：只要它等于派生尾巴
    // （`TLT/tasks` 或 `<任意>/TLT/tasks`）就认为可以跟着根目录走；
    // 完全自定的路径（如 `乱写的/任务`）才保留。
    const isDerived = (value: string, tail: string) => value === tail || value.endsWith(`/${tail}`);
    const tails = pathsFromRoot("");            // TLT/tasks、TLT/crew…（不含根目录前缀的尾巴）
    let moved = 0, kept = 0;
    PATH_KEYS.forEach((k) => {
      if (isDerived(s[k], tails[k])) { s[k] = after[k]; moved++; }
      else kept++;
    });
    s.appliedRoot = s.root;
    await this.saveSettings();
    const res = await this.relocate(snapshot, async () => {   // 取消更新：整次操作回滚
      Object.assign(this.settings, snapshot);
      await this.saveSettings();
      new Notice(t("已取消更新，设置与目录都保持原样"));
    });
    if (!res.pending) await this.store.ensureVault();    // 没有迁移就直接补建
    return { ...res, kept, moved };
  }

  /**
   * 把旧位置的数据搬到新位置。
   * 只有在"目标已有同名文件"时才弹窗，且弹窗只有两个出口：确认搬运 / 取消更新。
   */
  /**
   * 把旧位置的数据搬到新位置。
   * 只要这次更新涉及迁移，就先弹窗把「从哪搬到哪、搬几个」摆出来，由用户确认；
   * 弹窗只有两个出口：确认搬运 / 取消更新（取消会把整次操作回滚）。
   */
  private async relocate(old: Settings, onCancel?: () => void | Promise<void>): Promise<{ movedFiles: number; blocked: number; pending: boolean }> {
    const moves = this.planMove(old);
    if (!moves.length) return { movedFiles: 0, blocked: 0, pending: false };
    const blocked = moves.filter((m) => this.app.vault.getAbstractFileByPath(m.to));
    const info = {
      fromDir: this.oldDataDir(old),
      toDir: this.oldDataDir(this.settings),
      moves,
      blocked: blocked.length,
    };
    new MoveDataModal(this.app, info, async () => {
      const st = await this.doMove(moves);
      await this.store.ensureVault();
      await this.notifyMove(old, st.moved);
      this.refreshAll();
    }, onCancel).open();
    return { movedFiles: 0, blocked: blocked.length, pending: true };
  }

  /** 旧数据目录的路径（去掉 /tasks 尾巴） */
  private oldDataDir(old: TLTSettings): string {
    return old.tasksFolder.replace(/\/tasks$/, "").replace(/\/+$/, "");
  }

  /** 旧数据目录里还剩几个 md（搬完之后调用） */
  private countIn(dir: string): number {
    if (!dir) return 0;
    return this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(`${dir}/`)).length;
  }

  /** 搬运结果提示：搬了几个 + 旧目录是保留还是已清空，都写在通知里 */
  async notifyMove(old: TLTSettings, moved: number) {
    const dir = this.oldDataDir(old);
    const left = this.countIn(dir);
    const bits: string[] = [];
    if (moved) bits.push(t("已搬 {n} 个文件到新目录", { n: moved }));
    if (!bits.length) return;
    bits.push(left === 0
      ? t("旧目录 {dir} 已清空，空文件夹保留（需要的话自行删除）", { dir })
      : t("旧目录 {dir} 仍有 {n} 个文件（同名未覆盖）", { dir, n: left }));
    new Notice(bits.join(" · "), 8000);
  }


  private async doMove(moves: { from: string; to: string }[]): Promise<{ moved: number; skipped: number }> {
    let moved = 0, skipped = 0;
    for (const m of moves) {
      const f = this.app.vault.getAbstractFileByPath(m.from);
      if (!f) continue;
      if (this.app.vault.getAbstractFileByPath(m.to)) { skipped++; continue; }   // 同名不覆盖
      await this.ensureParent(m.to);
      await this.app.fileManager.renameFile(f, m.to);
      moved++;
    }
    await this.store.load();
    this.refreshAll();
    return { moved, skipped };
  }

  /**
   * 路径改了、旧目录里还有数据：问要不要一起搬过去。
   * 不auto搬 —— 动用户的文件必须有明确同意。
   */
  /** 旧路径 → 新路径的文件级搬运计划（只算真实存在、且新旧不同的） */
  planMove(old: TLTSettings): { from: string; to: string }[] {
    const s = this.settings;
    const out: { from: string; to: string }[] = [];
    const folders: ("tasksFolder" | "teamFolder" | "feedsFolder" | "logsFolder")[] =
      ["tasksFolder", "teamFolder", "feedsFolder", "logsFolder"];
    for (const k of folders) {
      const from = old[k] || "";
      const to = s[k] || "";
      if (!from || from === to) continue;
      for (const f of this.app.vault.getMarkdownFiles()) {
        if (f.path.startsWith(from.replace(/\/+$/, "") + "/")) {
          out.push({ from: f.path, to: `${to}/${f.path.slice(from.length + 1)}` });
        }
      }
    }
    for (const k of ["ideasFile", "tagsFile"] as const) {
      const from = old[k] || "";
      const to = s[k] || "";
      if (from && from !== to && this.app.vault.getAbstractFileByPath(from)) out.push({ from, to });
    }
    return out;
  }

  private async ensureParent(filePath: string) {
    const dir = filePath.split("/").slice(0, -1).join("/");
    if (dir) await this.store.ensureFolder(dir);
  }

}

export default TLTPlugin;

/**
 * 设置页。
 * 组织方式与 pickme 一致：不加顶级标题、通用项放最上面、分节用 setSetting 标题、
 * 每项都写清「改了会怎样」，动作类集中在各自小节里。
 * 声明式（1.13+ 的设置搜索）与命令式（老客户端 / 需要按钮的地方）两套字段保持一致。
 */
/**
 * 「我是谁」的候选：**只从 crew/ 里来**（用户明确：不要从任务 owner 里猜）。
 * 设置页已改到首次 load 之后注册，所以这里拿到的人员一定是齐的。
 */
function whoOptions(plugin: TLTPlugin): Record<string, string> {
  const out: Record<string, string> = { "": t("不设置") };
  const names = (plugin.store?.staff ?? []).map((x) => x.name).filter(Boolean);
  // 当前设的那个人永远留在候选里：crew 里万一改了名/删了人，下拉也不该退回"不设置"
  const cur = (plugin.settings?.whoAmI ?? "").trim();
  if (cur && !names.includes(cur)) names.push(cur);
  names.sort((a, b) => a.localeCompare(b)).forEach((n) => { out[n] = n; });
  return out;
}

export class TLTSettingTab extends PluginSettingTab {
  plugin: TLTPlugin;
  constructor(app: App, plugin: TLTPlugin) { super(app, plugin); this.plugin = plugin; }

  /** 1.13+ 的设置搜索读这里 */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const text = (key: PathKey, name: string, desc: string, dflt: string): SettingDefinition => ({
      name: t(name), desc: t(desc), control: { type: "text", key, placeholder: dflt, defaultValue: dflt },
    });
    /** 目录类字段用官方目录控件：自带补全，Tab / 点击即可选中已有目录 */
    const folder = (key: PathKey, name: string, desc: string, dflt: string): SettingDefinition => ({
      name: t(name), desc: t(desc),
      control: {
        type: "folder", key, placeholder: dflt, defaultValue: dflt, includeRoot: key === "root",
        filter: (f) => !f.path.startsWith(".") && !f.path.includes("/."),
      },
    });
    const pick = (
      key: "defaultPeriod" | "autoSyncMin" | "autoPushMin" | "theme" | "language" | "dayTaskScope" | "recentDays" | "whoAmI" | "mcpBind",
      name: string, desc: string, options: Record<string, string>,
    ): SettingDefinition => ({ name: t(name), desc: t(desc), control: { type: "dropdown", key, options } });
    const every = { "0": t("关闭"), "5": t("5 分钟"), "15": t("15 分钟"), "30": t("30 分钟"), "60": t("1 小时") };
    const d = DEFAULTS;

    return [
      pick("language", T("界面语言"), T("设置面板与插件界面用什么语言。"),
        { auto: t("自动（跟随 Obsidian）"), zh: LANGUAGE_LABELS.zh, en: LANGUAGE_LABELS.en }),
      pick("theme", T("主题"), T("跟随 Obsidian，或强制深色/浅色。主界面右上角也能切。"),
        { auto: t("跟随 Obsidian"), dark: t("深色"), light: t("浅色") }),
      {
        type: "group", heading: t("目录"),
        items: [
          folder("root", T("根目录"), T("TLT 目录放在这里：下面六项都在它的 TLT 子目录下；留空表示放在库根目录（即 TLT/）。输入只做记录，点右边的「更新」才真正生效（重建六项路径 + 把数据搬过去）。"), d.root),
          { name: t("更新"), desc: t("按当前设置重建六个路径，并把旧位置的数据搬过来；目标已有同名文件时才会问你。"), action: () => { void this.alignAndNotify(); } },
          folder("tasksFolder", T("任务目录"), T("一个项目一个文件，## 小节是里程碑，任务一行一条。"), d.tasksFolder),
          folder("teamFolder", T("人员目录"), T("一人一个文件，frontmatter 写 role / capacity / days / skills。"), d.teamFolder),
          folder("feedsFolder", T("消息源目录"), T("一个源一个文件，正文列表一行一条消息。"), d.feedsFolder),
          folder("logsFolder", T("记录目录"), T("按月一个文件，正文用 ## 日期 分节。"), d.logsFolder),
          text("ideasFile", T("随手记文件"), T("单文件，一行一条。"), d.ideasFile),
          text("tagsFile", T("标签库文件"), T("单文件，一行一个标签。"), d.tagsFile),
        ],
      },
      {
        type: "group", heading: t("日历"),
        items: [
          {
            name: t("我是谁"),
            desc: t("选一个 crew 里的人员。设了之后，日历右侧「这天要做的」可以只列我名下的任务（不设＝不按人员过滤）。"),
            control: { type: "dropdown", key: "whoAmI", options: whoOptions(this.plugin) },
          },
          pick("recentDays", T("「这天要做的」看多远"),
            T("开展中的任务，📅 超过「这天 + 这么多天」的就不列出来（0 = 不设上限）。默认 7 天。"),
            { "7": t("7 天（默认）"), "14": t("14 天"), "30": t("30 天"), "0": t("不设上限") }),
          pick("dayTaskScope", T("「点一下排进时间表」列哪些任务"),
            T("日历日视图右侧那个清单（标题「这天要做的」）的口径。只影响日历日程怎么显示，和下面的统计口径（占比周期、饱和度）不是一回事。"),
            { due: t("今天截止的（默认）"), span: t("开展中的（跨天任务每天都算）") }),
          { name: t("任务页签上显示数量"),
            desc: t("像消息提醒一样，在「任务」页签右上角标出「今天到期 + 逾期」的未完成条数。不想看就关掉（默认开）。"),
            control: { type: "toggle", key: "taskBadge", defaultValue: true } },
        ],
      },
      {
        type: "group", heading: t("口径"),
        items: [
          pick("defaultPeriod", T("默认占比周期"), T("占比与饱和度的默认口径，界面上随时可切。"),
            { w: t("本周"), m: t("本月"), q: t("本季度") }),
        ],
      },
      {
        type: "group", heading: t("消息服务"),
        items: [

          pick("autoSyncMin", T("自动同步间隔"), T("按这个间隔自动拉取订阅的源。"), every),
          pick("autoPushMin", T("自动推送间隔"), T("按这个间隔把我发布的源推上去。"), every),
        ],
      },
      {
        type: "group", heading: t("MCP 服务"),
        items: [
          { name: t("MCP 服务（只读）"),
            desc: t("打开后 Obsidian 会在本机开一个只读的 MCP 服务（Streamable HTTP），供其他 agent（Claude Code / Codex / Hermes 等）按项目、里程碑、日期、人员查询任务；只能读，不能写。仅桌面端可用；默认关闭。"),
            control: { type: "toggle", key: "mcpEnabled", defaultValue: false, disabled: () => !Platform.isDesktop } },
          { name: t("端口"),
            desc: t("默认 27888。改完点下面的「应用」才生效。"),
            control: { type: "number", key: "mcpPort", min: 1024, max: 65535, step: 1, placeholder: "27888" } },
          pick("mcpBind", T("绑定范围"),
            T("仅本机＝只有这台电脑上的 agent 能连（推荐）；局域网＝内网其他机器也能连，记得把接入配置里的 127.0.0.1 换成这台机器的局域网 IP。改完点「应用」。"),
            { local: t("仅本机（推荐）"), lan: t("局域网") }),
          { name: t("访问令牌"),
            desc: t("连接要带的 Bearer 令牌。点「重置」会换一把新的。"),
            render: (setting) => this.mcpTokenRow(setting) },
          { name: t("服务状态"),
            render: (setting) => this.mcpStatusRow(setting) },
          { name: t("复制接入配置"),
            desc: t("把 Claude Code 和通用 JSON 的接入片段复制到剪贴板。"),
            action: () => { this.copyText(this.plugin.mcpConfigText()); } },
          { name: t("应用（起停服务）"),
            desc: t("端口 / 绑定范围改完点这里；总开关是立即生效的。"),
            action: () => { void this.plugin.mcpApply(false).then(() => { this.rerender(); }); } },
        ],
      },
      {
        type: "group", heading: t("维护"),
        items: [
          { name: t("推送到发布服务"), desc: t("立刻把所有「我发布的源」推一遍。"), action: () => { void this.plugin.publishAll(); } },
          { name: t("从拉取服务同步"), desc: t("立刻拉取一次订阅的源。"), action: () => { void this.plugin.syncAll(); } },
          { name: t("生成示例数据"), desc: t("写一份虚构的样例（人名和项目都是编的），方便先看界面。已存在的文件不覆盖。"), action: () => { void this.plugin.seedDemo(); } },
          { name: t("版本"), desc: this.versionLine() },
        ],
      },
    ];
  }

  /**
   * 重画这一页。1.13+ 的声明式页由框架渲染（update()），
   * 不能拿命令式的 renderSettings() 去 empty + 重建——那会把官方控件一起换掉。
   */
  rerender(): void {
    const up = (this as unknown as { update?: () => void }).update;
    if (typeof up === "function") {
      try { up.call(this); return; } catch { /* 框架不给面子就退回命令式 */ }
    }
    this.renderSettings();
  }

  /** 令牌行：只读输入框 + 复制 + 重置（声明式 render 和命令式两套共用） */
  mcpTokenRow(setting: Setting) {
    const p = this.plugin;
    setting.addText((tc) => {
      tc.setValue(p.settings.mcpToken || t("（还没生成，打开开关就自动生成）"));
      tc.inputEl.readOnly = true;
      tc.inputEl.addClass("tlt-mcp-token");
    });
    setting.addExtraButton((b) => b
      .setIcon("copy")
      .setTooltip(t("复制令牌"))
      .onClick(() => { this.copyText(p.settings.mcpToken || ""); }));
    setting.addExtraButton((b) => b
      .setIcon("rotate-ccw")
      .setTooltip(t("重置令牌"))
      .onClick(() => { void (async () => {
        p.settings.mcpToken = newMcpToken();
        await p.saveSettings();
        await p.mcpApply(true);                       // 换了令牌就按新令牌重启
        this.rerender();
        new Notice(t("令牌已重置"));
      })(); }));
  }

  /** 状态行：跑没跑、地址、以及"改了还没应用"的提示 */
  mcpStatusRow(setting: Setting) {
    const p = this.plugin;
    const st = p.mcpState();
    const cfgPort = Number(p.settings.mcpPort) || 27888;
    const cfgBind = p.settings.mcpBind ?? "local";
    let line: string;
    if (!Platform.isDesktop) line = t("仅桌面端可用（手机端跑不了本地服务）。");
    else if (!p.settings.mcpEnabled) line = t("已停止。");
    else if (st.running) {
      line = t("运行中：{u}", { u: st.url });
      if (st.port !== cfgPort || st.bind !== cfgBind) line += " " + t("（设置里改过的端口 / 绑定还没应用）");
    } else line = t("没起来：{e}", { e: st.error || t("未知错误") });
    setting.setDesc(line);
  }

  /** 复制到剪贴板（给"复制令牌 / 复制接入配置"用） */
  copyText(text: string) {
    if (!text) { new Notice(t("没有可复制的内容")); return; }
    const cb = (navigator as unknown as { clipboard?: { writeText?: (t: string) => Promise<void> } }).clipboard;
    if (!cb || typeof cb.writeText !== "function") { new Notice(t("复制不了，手动选中复制吧")); return; }
    void cb.writeText(text).then(() => new Notice(t("已复制到剪贴板"))).catch(() => new Notice(t("复制不了，手动选中复制吧")));
  }

  /** 版本行：确认「实际加载的是哪个版本」时最有用 */
  versionLine(): string {
    const ver = (this.app as unknown as { appVersion?: string }).appVersion ?? "?";
    return `TLT v${this.plugin.manifest.version} · Obsidian ${ver}`;
  }

  /** 重排路径 + 提示（两套界面共用） */
  async alignAndNotify() {
    const r = await this.plugin.applyNow();
    if (r.pending) return;                       // 迁移交给弹窗确认，提示也由它给
    const dataDir = this.plugin.settings.tasksFolder.replace(/\/tasks$/, "");
    const bits: string[] = [];
    bits.push(t("{n} 项路径已同步", { n: r.moved }));
    if (r.kept) bits.push(t("{n} 项手工设置保持不变", { n: r.kept }));
    if (r.movedFiles) bits.push(t("已搬 {n} 个文件到 {dir}", { n: r.movedFiles, dir: dataDir }));
    bits.push(t("目录已就位"));
    new Notice(bits.join(" · "));   // 旧目录的状态由 notifyMove 单独提示
    await this.plugin.store.load();
    this.plugin.refreshAll();
    this.rerender();
  }

  /**
   * 声明式设置是**每次按键**都调这里：逐字只把值记下来，
   * 派生路径 / 建目录 / 搬数据一律留给「更新」按钮。
   */
  /** 声明式控件读值：数字型字段（recentDays）要和下拉的字符串选项对得上 */
  getControlValue(key: string): unknown {
    const bag = this.plugin.settings as unknown as Record<string, unknown>;
    if (key === "recentDays") {
      const n = bag.recentDays;
      return typeof n === "number" ? String(n) : "7";
    }
    if (key === "taskBadge") return bag.taskBadge !== false;      // 没写过的老库也算"开着"
    if (key === "mcpEnabled") return bag.mcpEnabled === true;     // MCP 服务默认关
    if (key === "mcpPort") return typeof bag.mcpPort === "number" ? bag.mcpPort : 27888;
    if (key === "mcpBind") return bag.mcpBind === "lan" ? "lan" : "local";
    return bag[key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const bag = this.plugin.settings as unknown as Record<string, unknown>;
    bag[key] = key === "recentDays" ? Number(value) || 0
      : key === "taskBadge" ? value !== false
      : key === "mcpEnabled" ? value === true
      : key === "mcpPort" ? Math.min(65535, Math.max(1024, Math.floor(Number(value) || 27888)))
      : key === "mcpBind" ? (value === "lan" ? "lan" : "local")
      : value;                                                          // 下拉给的是字符串，这里收成数字/布尔
    await this.plugin.saveSettings();
    if (key === "taskBadge") { void this.plugin.refreshAll(); }         // 角标立刻跟着开关走
    if (key === "mcpEnabled") {                                         // 总开关立即起停
      // 声明式框架不给控件做 disabled（读过 asar 实现），手机端只能在这里挡：
      // 光开开关也起不来，不如把值挡回去、也不落盘
      if (!Platform.isDesktop && bag.mcpEnabled === true) {
        bag.mcpEnabled = false;
        await this.plugin.saveSettings();
        new Notice(T("当前环境跑不了本地服务（MCP 仅桌面端可用）"));
      }
      void this.plugin.mcpApply(true).then(() => this.rerender());
    }
    if (key === "theme") this.plugin.applyTheme();
    if (key === "language") { setLanguage(asText(value)); this.plugin.relabel(); }
    if (key === "autoSyncMin" || key === "autoPushMin") this.plugin.setupTimers();
  }

  /** 老版本客户端（< 1.13）只认 display()，转发到 renderSettings 以便内部重建这一页 */
  display() { this.renderSettings(); }

  renderSettings() {
    const { containerEl } = this;
    containerEl.empty();
    const p = this.plugin;

    // 通用项：不加标题，放最上面
    new Setting(containerEl)
      .setName(t("界面语言"))
      .setDesc(t("设置面板与插件界面用什么语言。"))
      .addDropdown((dd) => {
        dd.addOption("auto", t("自动（跟随 Obsidian）"))
          .addOption("zh", LANGUAGE_LABELS.zh)
          .addOption("en", LANGUAGE_LABELS.en)
          .setValue(p.settings.language ?? "auto")
          .onChange((v) => {
            p.settings.language = v as Language;
            setLanguage(v);
            void p.saveSettings();
            p.relabel();
          });
      });

    new Setting(containerEl)
      .setName(t("每周从哪天开始"))
      .setDesc(t("日历的周 / 月 / 年视图以此为准（默认周一）。"))
      .addDropdown((dd) => {
        dd.addOption("1", t("周一"))
          .addOption("0", t("周日"))
          .setValue(String(p.settings.weekStart ?? 1))
          .onChange((v) => {
            p.settings.weekStart = v === "0" ? 0 : 1;
            void p.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t("主题"))
      .setDesc(T("跟随 Obsidian，或强制深色/浅色。主界面右上角的按钮也能切。"))
      .addDropdown((d) =>
        d.addOptions({ auto: t("跟随 Obsidian"), dark: t("深色"), light: t("浅色") })
          .setValue(p.settings.theme)
          .onChange((v) => {
            p.settings.theme = v as ThemeMode;
            p.applyTheme();
            void p.saveSettings();
          })
      );

    /* ---------- 目录 ---------- */
    new Setting(containerEl).setName(t("目录")).setHeading();
    const d = DEFAULTS;
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: T("插件只读这几个目录，不扫全库，也不和别的任务插件共用文件。目录不存在会自动创建；路径改完会重新扫描一次，原来的文件不会搬也不会删。"),
    });
    new Setting(containerEl)
      .setName(t("根目录"))
      .setDesc(t("TLT 目录放在这里：下面六项都在它的 TLT 子目录下；留空表示放在库根目录（即 TLT/）。输入只做记录（有候选可 Tab/点击选中），点「更新」才真正生效：重建六项路径，并把旧位置的数据搬过去。"))
      .addButton((b) => b.setButtonText(t("更新")).setTooltip(t("按当前设置重建六个路径，并把数据搬过去")).onClick(() => { void this.alignAndNotify(); }))
      .addText((tc) => {
        tc.setPlaceholder(d.root).setValue(p.settings.root ?? d.root);
        const commit = () => {
          const next = tc.inputEl.value.trim();
          if (next === p.settings.root) return;
          void (async () => {
            p.settings.root = next;
            await p.saveSettings();
            new Notice(t("已记录新的根目录，点「更新」生效"));
          })();
        };
        attachFolderSuggest(p.app, tc.inputEl);
        tc.inputEl.addEventListener("blur", commit);
        tc.inputEl.addEventListener("keydown", (e) => { if (e.isComposing || e.key === "Process") return; if (e.key === "Enter") tc.inputEl.blur(); });
      });

    const folder = (name: PathKey, label: string, desc: string, dflt: string) =>
      new Setting(containerEl)
        .setName(label)
        .setDesc(desc)
        .addText((tc) => {
          tc.setPlaceholder(dflt).setValue(p.settings[name]);
          // 逐字不保存（每敲一个字就重扫一遍库）；失焦或回车只把值记下来，
          // 真正的生效（建目录 / 搬数据）交给该行上面的「更新」按钮。
          const commit = () => {
            const v = tc.inputEl.value.trim();
            if (v === p.settings[name]) return;
            p.settings[name] = v;
            void p.saveSettings();
            new Notice(t("已记录，点「更新」生效"));
          };
          attachFolderSuggest(p.app, tc.inputEl);          // 边打边给候选：Tab / 点击选中
          tc.inputEl.addEventListener("blur", commit);
          tc.inputEl.addEventListener("keydown", (e) => { if (e.isComposing || e.key === "Process") return; if (e.key === "Enter") tc.inputEl.blur(); });
        });
    folder("tasksFolder", t("任务目录"), t("一个项目一个文件，## 小节是里程碑，任务一行一条。"), d.tasksFolder);
    folder("teamFolder", t("人员目录"), t("一人一个文件，frontmatter 写 role / capacity / days / skills。"), d.teamFolder);
    folder("feedsFolder", t("消息源目录"), t("一个源一个文件，正文列表一行一条消息。"), d.feedsFolder);
    folder("logsFolder", t("记录目录"), t("按月一个文件，正文用 ## 日期 分节。"), d.logsFolder);
    folder("ideasFile", t("随手记文件"), t("单文件，一行一条。"), d.ideasFile);
    folder("tagsFile", t("标签库文件"), t("单文件，一行一个标签。"), d.tagsFile);

    /* ---------- 口径 ---------- */
    /* ---------- 日历 ---------- */
    new Setting(containerEl).setName(t("日历")).setHeading();
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: T("只影响日历日程怎么显示，和上面的统计口径（占比周期、饱和度）不是一回事。"),
    });
    new Setting(containerEl)
      .setName(t("我是谁"))
      .setDesc(t("从 crew 里选自己。设了之后，日历右侧「这天要做的」可以只列我名下的任务（不设＝不按人员过滤）。"))
      .addDropdown((dd) => {
        for (const [v, label] of Object.entries(whoOptions(p))) dd.addOption(v, label);
        dd.setValue(p.settings.whoAmI ?? "").onChange((v) => {
          p.settings.whoAmI = v;
          void p.saveSettings();
          void p.refreshAll();
        });
      });
    new Setting(containerEl)
      .setName(t("「这天要做的」看多远"))
      .setDesc(t("开展中的任务，📅 超过「这天 + 这么多天」的就不列出来（0 = 不设上限）。默认 7 天。"))
      .addDropdown((dd) => {
        dd.addOptions({ "7": t("7 天（默认）"), "14": t("14 天"), "30": t("30 天"), "0": t("不设上限") })
          .setValue(String(p.settings.recentDays ?? 7))
          .onChange((v) => {
            p.settings.recentDays = Number(v) || 0;
            void p.saveSettings();
            void p.refreshAll();
          });
      });
    new Setting(containerEl)
      .setName(t("「点一下排进时间表」列哪些任务"))
      .setDesc(t("日历日视图右侧那个清单（标题「这天要做的」）的口径。「今天截止的」= 只列 📅 是这天、还没排时间的；「开展中的」= 另外把 🛫 开始日到 📅 截止日之间的跨天任务，在区间内每一天都列出来。"))
      .addDropdown((dd) => {
        dd.addOption("due", t("今天截止的（默认）"))
          .addOption("span", t("开展中的（跨天任务每天都算）"))
          .setValue(p.settings.dayTaskScope ?? "due")
          .onChange((v) => {
            p.settings.dayTaskScope = v === "span" ? "span" : "due";
            void p.saveSettings();
          });
      });
    new Setting(containerEl)
      .setName(t("任务页签上显示数量"))
      .setDesc(t("像消息提醒一样，在「任务」页签右上角标出「今天到期 + 逾期」的未完成条数。不想看就关掉（默认开）。"))
      .addToggle((tg) => tg
        .setValue(p.settings.taskBadge !== false)
        .onChange((v) => {
          p.settings.taskBadge = v;
          void p.saveSettings();
          void p.refreshAll();
        }));

    new Setting(containerEl).setName(t("口径")).setHeading();
    new Setting(containerEl)
      .setName(t("默认占比周期"))
      .setDesc(t("占比与饱和度的默认口径，界面上随时可切。"))
      .addDropdown((dd) =>
        dd.addOptions({ w: T("本周"), m: T("本月"), q: T("本季度") })
          .setValue(p.settings.defaultPeriod)
          .onChange((v) => {
            p.settings.defaultPeriod = v as Period;
            void p.saveSettings();
          })
      );

    /* ---------- 消息服务 ---------- */
    new Setting(containerEl).setName(t("消息服务")).setHeading();
    new Setting(containerEl)
      .setName(t("发布者名称"))
      .setDesc(t("订阅你消息源的人会看到这个名字，用来区分同名源。默认取库名。"))
      .addText((tc) => tc
        .setPlaceholder(p.vaultName())
        .setValue(p.settings.publisherName || "")
        .onChange((v) => { p.settings.publisherName = v.trim() || p.vaultName(); void p.saveSettings(); }));
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: T("服务是可选的：不填就完全离线，只用库内的 Markdown。发布端与订阅端可以是同一个地址（仓库里的 services-py 就是同进程同端口）。"),
    });
    const intervals = { "0": T("关闭"), "5": T("5 分钟"), "15": T("15 分钟"), "30": T("30 分钟"), "60": T("1 小时") };

    new Setting(containerEl)
      .setName(t("自动同步间隔"))
      .setDesc(t("按这个间隔自动拉取订阅的源。"))
      .addDropdown((dd) =>
        dd.addOptions(intervals).setValue(String(p.settings.autoSyncMin))
          .onChange((v) => { p.settings.autoSyncMin = Number(v); void p.saveSettings(); p.setupTimers(); })
      );
    new Setting(containerEl)
      .setName(t("自动推送间隔"))
      .setDesc(t("按这个间隔把我发布的源推上去。"))
      .addDropdown((dd) =>
        dd.addOptions(intervals).setValue(String(p.settings.autoPushMin))
          .onChange((v) => { p.settings.autoPushMin = Number(v); void p.saveSettings(); p.setupTimers(); })
      );
    const hub = p.hubState();
    new Setting(containerEl)
      .setName(T("推送与同步"))
      .setDesc(hub.lastSync
        ? `上次同步 ${hub.lastSync} · ${hub.lastResult || "无变化"}${hub.lastError ? ` · ${hub.lastError}` : ""}`
        : T("还没同步过。也可以点下面的按钮手动来一次。"))
      .addButton((b) => b.setButtonText(T("推送我的源")).onClick(() => { void p.publishAll(); }))
      .addButton((b) => b.setButtonText(T("同步订阅")).onClick(() => { void p.syncAll(); }))
      .addButton((b) => b.setButtonText(T("测试连接")).onClick(() => { void this.testBoth(); }));
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: T("「测试连接」会分别请求发布服务的 /feeds 与拉取服务的 /subscriptions，只读、不改数据。"),
    });

    /* ---------- 维护 ---------- */
    new Setting(containerEl).setName(t("MCP 服务")).setHeading();
    new Setting(containerEl)
      .setName(t("MCP 服务（只读）"))
      .setDesc(t("打开后 Obsidian 会在本机开一个只读的 MCP 服务（Streamable HTTP），供其他 agent（Claude Code / Codex / Hermes 等）按项目、里程碑、日期、人员查询任务；只能读，不能写。仅桌面端可用；默认关闭。"))
      .addToggle((tg) => tg
        .setValue(!!p.settings.mcpEnabled)
        .setDisabled(!Platform.isDesktop)
        .onChange((v) => { p.settings.mcpEnabled = v; void p.saveSettings(); void p.mcpApply(true).then(() => this.rerender()); }));
    new Setting(containerEl)
      .setName(t("端口"))
      .setDesc(t("默认 27888。改完点下面的「应用」才生效。"))
      .addText((tc) => tc
        .setPlaceholder("27888")
        .setValue(String(p.settings.mcpPort ?? 27888))
        .onChange((v) => { const n = Number(v); if (Number.isFinite(n) && n >= 1024 && n <= 65535) { p.settings.mcpPort = Math.floor(n); void p.saveSettings(); } }));
    new Setting(containerEl)
      .setName(t("绑定范围"))
      .setDesc(t("仅本机＝只有这台电脑上的 agent 能连（推荐）；局域网＝内网其他机器也能连，记得把接入配置里的 127.0.0.1 换成这台机器的局域网 IP。改完点「应用」。"))
      .addDropdown((dd) => dd
        .addOption("local", t("仅本机（推荐）"))
        .addOption("lan", t("局域网"))
        .setValue(p.settings.mcpBind ?? "local")
        .onChange((v) => { p.settings.mcpBind = v === "lan" ? "lan" : "local"; void p.saveSettings(); }));
    const mcpTokenSetting = new Setting(containerEl)
      .setName(t("访问令牌"))
      .setDesc(t("连接要带的 Bearer 令牌。点「重置」会换一把新的。"));
    this.mcpTokenRow(mcpTokenSetting);
    const mcpStatusSetting = new Setting(containerEl).setName(t("服务状态"));
    this.mcpStatusRow(mcpStatusSetting);
    new Setting(containerEl)
      .setName(t("复制接入配置"))
      .setDesc(t("把 Claude Code 和通用 JSON 的接入片段复制到剪贴板。"))
      .addButton((b) => b.setButtonText(t("复制")).onClick(() => { this.copyText(p.mcpConfigText()); }));
    new Setting(containerEl)
      .setName(t("应用（起停服务）"))
      .setDesc(t("端口 / 绑定范围改完点这里；总开关是立即生效的。"))
      .addButton((b) => b.setButtonText(t("应用")).setCta().onClick(() => { void p.mcpApply(false).then(() => { this.rerender(); }); }));

    new Setting(containerEl).setName(t("维护")).setHeading();
    new Setting(containerEl)
      .setName(t("生成示例数据"))
      .setDesc(T("写一份**虚构**的样例（人名和项目都是编的），方便先看界面。已存在的文件不覆盖。"))
      .addButton((b) => b.setButtonText(T("生成")).onClick(() => { void p.seedDemo(); }));
    const store = p.store;
    new Setting(containerEl)
      .setName(T("当前读取"))
      .setDesc(T("{a} 条任务 · {b} 条记录 · {c} 位成员 · {d} 个源（{e} 条消息）· {f} 条随手记", { a: store.tasks.length, b: store.logs.length, c: store.staff.length, d: store.feeds.length, e: store.feeds.reduce((n, f) => n + f.items.length, 0), f: store.ideas.length }));
    this.footerVersion();
  }

  /** 命令式页脚：版本 */
  private footerVersion(): void {
    new Setting(this.containerEl).setName(t("版本")).setDesc(`TLT v${this.plugin.manifest.version} · Obsidian ${(this.app as unknown as { appVersion?: string }).appVersion ?? "?"}`);
  }

  /** 测最近一次用的发布服务（地址不再来自设置，所以只测记住的那个） */
  private async testBoth(): Promise<void> {
    const hub = this.plugin.settings.lastHub || "";
    if (!hub) { new Notice(T("还没有发布过：地址在「发布消息源…」弹窗里填一次就记住了")); return; }
    const okPublish = await this.plugin.pingHubUrl(hub, true);
    new Notice(T("发布服务 {u}：{s}", { u: hub, s: okPublish ? T("正常") : T("连不上") }));
  }
}

// 模块一被加载就注册图标：Obsidian 恢复上次页签发生在 onload 之前/之间，早一步注册就不会画成兜底图标
try { registerTltIcons(); } catch (e) { console.error("TLT: 注册图标失败", e); }
