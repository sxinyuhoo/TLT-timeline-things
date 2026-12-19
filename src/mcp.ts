/**
 * TLT 的 MCP 服务（只读）。
 *
 * 为什么自己写：通用 MCP 插件给的是"读写文件 / 全文搜索"，而这里要的是 **TLT 语义**——
 * 按项目 / 里程碑 / 任务、日期、人员筛选，还能看到状态、工作量、子项进度。这些只有插件
 * 自己（store 里已经解析好）才给得出。
 *
 * 形态：在 Obsidian（**仅桌面端**）里开一个本地 HTTP 服务，说 **Streamable HTTP** 版的
 * Model Context Protocol（当前协议版本 2026-07-28；请求＝POST 一条 JSON-RPC，回应＝一个
 * JSON 对象，允许无会话状态）。只绑回环 + Bearer 令牌；**不提供任何写操作**。
 *
 * 用 Node 的 http 模块靠 `window.require`（桌面端 Electron 有；手机端拿不到 → 服务不可用，
 * 设置页会说明）。src 里只用重装后的运行期 require，不引入 @types/node。
 */

import type { Task } from "./data";
import { addDays, hhmmToMin, taskState, todayISO } from "./data";
import type TLTPlugin from "./main";
import { t as T } from "./i18n";

/** 运行期 require（桌面端才有）。声明成"可能不存在"，手机端走到这里就是 null。 */
declare const require: ((m: string) => unknown) | undefined;

interface HttpReq {
  method?: string;
  url?: string;
  setEncoding?: (enc: string) => void;
  headers: Record<string, string | string[] | undefined>;
  on: (ev: string, cb: (chunk?: unknown) => void) => void;
  socket?: { remoteAddress?: string };
}
interface HttpRes {
  statusCode: number;
  setHeader: (k: string, v: string) => void;
  end: (body?: string) => void;
}
interface HttpServerLike {
  listen: (port: number, host: string, cb: () => void) => void;
  close: (cb?: () => void) => void;
  on: (ev: string, cb: (err?: { code?: string; message?: string }) => void) => void;
}
interface HttpLike {
  createServer: (cb: (req: HttpReq, res: HttpRes) => void) => HttpServerLike;
}

/** 协议版本：新→旧。客户端报哪个我们支持哪个，都不认识就回最新的。 */
const MCP_VERSIONS = ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26"];
const MCP_LATEST = "2026-07-28";

/** 从一个作用域里挖出 require 函数（桌面端挂在 window 上；打包后的模块里也有一个） */
function reqOf(scope: unknown): ((m: string) => unknown) | undefined {
  if (!scope) return undefined;
  const f = (scope as { require?: unknown }).require;
  return typeof f === "function" ? f as (m: string) => unknown : undefined;
}

function loadHttp(): HttpLike | null {
  const loads = [reqOf(window), typeof require === "function" ? require : undefined]
    .filter((f): f is (m: string) => unknown => !!f);
  for (const load of loads) {
    try {
      const mod: unknown = load.call(window, "http");   // this 绑到 window 上（Electron 的 require 认这个）
      if (mod && typeof (mod as HttpLike).createServer === "function") return mod as HttpLike;
    } catch { /* 这个作用域没有，试下一个 */ }
  }
  return null;
}

/** 把 unknown 的异常折成一句话（官方 lint 不许直接 String(e)） */
function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try { return JSON.stringify(e) ?? "unknown"; } catch { return "unknown"; }
}

/** 生成访问令牌（24 字节 hex）。优先用系统随机源，退化到 Math.random（本地令牌够用）。 */
export function newMcpToken(): string {
  const bytes = new Uint8Array(24);
  try { window.crypto.getRandomValues(bytes); }
  catch { for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256); }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/* ======================= 工具（读 store，全部只读） ======================= */

interface ToolDef {
  name: string;
  description: string;
  schema: Record<string, unknown>;
  run: (args: Record<string, unknown>) => unknown;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown, dflt: number, min: number, max: number): number => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, Math.floor(n)));
};
const hit = (field: string | undefined, q: string): boolean =>
  !q || (field || "").toLowerCase().includes(q.toLowerCase());

/** 状态别名 → 内部状态（跟着 data.ts 的 taskState 口径：done/late/running/todo/unscheduled） */
const STATUS_ALIAS: Record<string, string> = {
  逾期: "late", overdue: "late", late: "late",
  进行中: "running", running: "running", wip: "running",
  未开始: "todo", "not-started": "todo", not_started: "todo", todo: "todo",
  待排期: "unscheduled", unscheduled: "unscheduled",
  已完成: "done", done: "done",
};

/**
 * 「那天要做什么」：排期那天、截止那天、已逾期，或那天处于开展中（🛫≤那天≤📅）。
 * 口径对齐插件自己的日历：「排期」和「截止」是两件事，跨天任务每天都算。
 */
function onPlateOn(t: Task, day: string): boolean {
  if (t.plan === day) return true;                                   // 那天排进了时间表
  if (t.due === day) return true;                                    // 那天到期
  if (t.due && t.due < day) return true;                             // 逾期还欠着
  if (t.start && t.start <= day && (!t.due || t.due >= day)) return true;   // 那天在开展中
  return false;
}

/** 一条任务在 MCP 里的形态：给 agent 看的字段，保持扁平、好读 */
function taskView(t: Task) {
  const state = taskState(t);
  return {
    id: t.id,
    title: t.title,
    project: t.project,
    ...(t.milestone ? { milestone: t.milestone } : {}),
    ...(t.start ? { start: t.start } : {}),
    ...(t.due ? { due: t.due } : {}),
    ...(t.plan ? { plan: t.plan } : {}),                       // 排期日（[plan::]，＝日历上的计划块挂哪天）
    ...(t.st ? { st: t.st } : {}),
    ...(t.en ? { en: t.en } : {}),
    state,
    ...(t.done ? { done: true, doneAt: t.doneAt || null } : {}),
    ...(t.owners.length ? { owners: t.owners } : {}),
    scope: t.scope,
    ...(t.est !== undefined ? { est: t.est } : {}),
    ...(t.wl ? { wl: t.wl, pw: Number(t.pw) || t.pw } : {}),          // pw 一般是"人天"数字，归一成 number 给 agent 用
    pri: t.pri,
    ...(t.tags.length ? { tags: t.tags } : {}),
    steps: { total: t.steps.length, done: t.steps.filter((x) => x.done).length },
    ...(t.note ? { hasNote: true } : {}),
  };
}

function makeTools(plugin: TLTPlugin): ToolDef[] {
  const store = () => plugin.store;

  return [
    {
      name: "tlt_overview",
      description:
        "TLT 工作台的全局概览：项目 / 里程碑 / 任务 / 人员数量。" +
        "tasks 里给这些计数：overdue 逾期、dueToday 今天到期，以及**明天三个**——dueTomorrow（📅 明天到期）、" +
        "startingTomorrow（🛫 明天开工）、scheduledTomorrow（[plan::] 排期到明天）；要「那天要做的」用 tlt_tasks 的 onDate。先调它建立上下文，再按需查细节。",
      schema: { type: "object", additionalProperties: false, properties: {} },
      run: () => {
        const s = store();
        const today = todayISO();
        const tomorrow = addDays(today, 1);
        const ms = s.milestones();
        const open = s.tasks.filter((t) => t.kind === "task" && !t.done);
        return {
          date: today,
          projects: s.projects().length,
          milestones: { total: ms.length, done: ms.filter((m) => m.meta?.done).length },
          tasks: {
            total: s.tasks.filter((t) => t.kind === "task").length,
            open: open.length,
            overdue: open.filter((t) => t.due && t.due < today).length,
            dueToday: open.filter((t) => t.due === today).length,
            dueTomorrow: open.filter((t) => t.due === tomorrow).length,
            startingTomorrow: open.filter((t) => t.start === tomorrow).length,      // 明天开工（🛫）
            scheduledTomorrow: open.filter((t) => t.plan === tomorrow).length,      // 排期到明天（[plan::]，日历计划块）
          },
          people: s.staff.filter((x) => x.status === "active").length,
        };
      },
    },
    {
      name: "tlt_projects",
      description: "项目清单：名称、描述（frontmatter desc）、里程碑数、未完成任务数、逾期数。",
      schema: { type: "object", additionalProperties: false, properties: {} },
      run: () => {
        const s = store();
        const today = todayISO();
        return s.projects().map((p) => {
          const tasks = s.tasks.filter((t) => t.kind === "task" && t.project === p);
          return {
            project: p,
            desc: s.projectDesc(p) || undefined,
            milestones: s.milestones(p).length,
            openTasks: tasks.filter((t) => !t.done).length,
            overdueTasks: tasks.filter((t) => !t.done && t.due && t.due < today).length,
          };
        });
      },
    },
    {
      name: "tlt_milestones",
      description: "里程碑清单（可按项目筛）：所在项目、状态（done=显式标了完成 / open）、未完成与已完成任务数、最早与最晚截止日。",
      schema: {
        type: "object", additionalProperties: false,
        properties: { project: { type: "string", description: "项目名（子串匹配，不区分大小写；不填＝全部项目）" } },
      },
      run: (args) => {
        const s = store();
        const q = str(args.project);
        return s.milestones().filter((m) => hit(m.project, q)).map((m) => {
          const open = m.tasks.filter((t) => !t.done);
          const done = m.tasks.filter((t) => t.done);
          const dues = m.tasks.map((t) => t.due).filter((x): x is string => !!x).sort();
          return {
            project: m.project,
            milestone: m.name,
            state: m.meta?.done ? "done" : "open",
            ...(m.meta?.doneAt ? { doneAt: m.meta.doneAt } : {}),
            openTasks: open.length,
            doneTasks: done.length,
            earliestDue: dues.length ? dues[0] : undefined,
            latestDue: dues.length ? dues[dues.length - 1] : undefined,
          };
        });
      },
    },
    {
      name: "tlt_tasks",
      description:
        "按条件查任务（核心查询）。筛选：project / milestone / owner / scope / status / dueFrom / dueTo / text / scheduledFrom / scheduledTo / onDate；" +
        "默认只列**未完成**的，按截止日升序。status 五档：overdue 逾期、running 进行中、not_started 未开始、unscheduled 待排期、done 已完成（中文也可）。" +
        "日期都是 YYYY-MM-DD。" +
        "三个日期是三件事，别混：" +
        "dueFrom/dueTo 按**截止日**（📅）；scheduledFrom/scheduledTo 按**排期日**（[plan::]，＝日历上真正排进时间表的计划块）；" +
        "onDate 问「**那天要做什么**」＝排期那天、或截止那天、或已逾期，或那天处于开展中（🛫≤那天≤📅），只列未完成。" +
        "注意「开工日」（🛫）目前不支持区间筛，用 status=not_started / running 区分。",
      schema: {
        type: "object", additionalProperties: false,
        properties: {
          project: { type: "string", description: "项目名（子串匹配）" },
          milestone: { type: "string", description: "里程碑名（子串匹配）" },
          owner: { type: "string", description: "负责人姓名（子串匹配）" },
          scope: { type: "string", enum: ["工作", "个人", "未标注", "work", "personal", "unlabeled"], description: "归属" },
          status: { type: "string", enum: Object.keys(STATUS_ALIAS), description: "状态（五档，中英文皆可）" },
          dueFrom: { type: "string", description: "截止日（📅）≥ 此日期（YYYY-MM-DD）" },
          dueTo: { type: "string", description: "截止日（📅）≤ 此日期（YYYY-MM-DD）" },
          scheduledFrom: { type: "string", description: "排期日（[plan::]）≥ 此日期（YYYY-MM-DD）" },
          scheduledTo: { type: "string", description: "排期日（[plan::]）≤ 此日期（YYYY-MM-DD）" },
          onDate: { type: "string", description: "那天要做什么（YYYY-MM-DD）：排期/截止正好那天，或已逾期，或那天处于开展中；只列未完成。适合直接问「明天要做什么」" },
          text: { type: "string", description: "标题关键词（子串匹配）" },
          includeDone: { type: "boolean", description: "把已完成的也算进来（默认 false）" },
          limit: { type: "number", description: "最多返回几条（默认 100，上限 500）" },
        },
      },
      run: (args) => {
        const s = store();
        const qProject = str(args.project), qMs = str(args.milestone), qOwner = str(args.owner);
        const qText = str(args.text);
        const sc = str(args.scope);
        const scope = sc === "work" ? "工作" : sc === "personal" ? "个人" : sc === "unlabeled" ? "未标注" : sc;
        const stRaw = str(args.status);
        const st = stRaw ? STATUS_ALIAS[stRaw.toLowerCase()] || STATUS_ALIAS[stRaw] : "";
        const from = str(args.dueFrom), to = str(args.dueTo);
        const schedFrom = str(args.scheduledFrom), schedTo = str(args.scheduledTo);
        const onDate = str(args.onDate);
        const includeDone = args.includeDone === true || st === "done";
        const limit = num(args.limit, 100, 1, 500);
        const rows = s.tasks
          .filter((t) => t.kind === "task")
          .filter((t) => (includeDone ? true : !t.done))
          .filter((t) => hit(t.project, qProject) && hit(t.milestone, qMs) && hit(qText ? t.title : "", qText))
          .filter((t) => !qOwner || t.owners.some((o) => hit(o, qOwner)))
          .filter((t) => !scope || t.scope === scope)
          .filter((t) => !from || (t.due || "") >= from)
          .filter((t) => !to || (t.due || "9999") <= to)
          .filter((t) => !schedFrom || (t.plan || "") >= schedFrom)          // 没排期的不算"排期在区间内"
          .filter((t) => !schedTo || (t.plan || "9999") <= schedTo)
          .filter((t) => !onDate || (!t.done && onPlateOn(t, onDate)))
          .filter((t) => !st || taskState(t) === st)
          .sort((a, b) => (a.due || "9999-99-99").localeCompare(b.due || "9999-99-99") || a.title.localeCompare(b.title))
          .map(taskView);
        return { count: rows.length, ...(rows.length > limit ? { truncated: true, limit } : {}), tasks: rows.slice(0, limit) };
      },
    },
    {
      name: "tlt_task",
      description: "单条任务详情：按 id（file#行号）或标题（可再加 project 定位）查。返回全部字段 + 任务的**备注原文**（含按天条目）+ 子项清单 + 它的**日程记录**（哪天排过、几点到几点，记录下面写的正文也一并带出）。",
      schema: {
        type: "object", additionalProperties: false,
        properties: {
          id: { type: "string", description: "任务 id：`文件路径#行号`（tlt_tasks 返回的就是它）" },
          title: { type: "string", description: "任务标题（精确匹配；不填 id 时用它）" },
          project: { type: "string", description: "搭配 title 缩小范围（子串匹配）" },
        },
        anyOf: [{ required: ["id"] }, { required: ["title"] }],
      },
      run: (args) => {
        const s = store();
        const id = str(args.id), title = str(args.title), proj = str(args.project);
        const t = id
          ? s.tasks.find((x) => x.kind === "task" && x.id === id)
          : s.tasks.find((x) => x.kind === "task" && x.title === title && hit(x.project, proj));
        if (!t) return { found: false, hint: id ? `没有 id=${id} 的任务` : `没有标题为「${title}」的任务` };
        let pool = s.logs.filter((l) => l.taskFile === t.file && l.title === t.title);
        if (!pool.length) pool = s.logs.filter((l) => l.taskFile === t.file && l.title.includes(t.title));   // 改过名的老日程按包含兜一下
        const events = pool
          .map((l) => ({ date: l.due, st: l.st || "", en: l.en || "", ...(l.note ? { note: l.note } : {}) }))
          .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
        return {
          found: true,
          ...taskView(t),
          note: t.note || "",
          steps: t.steps.map((x) => ({ text: x.text, done: x.done })),
          events,
        };
      },
    },
    {
      name: "tlt_schedule",
      description:
        "查**日程记录**（写在 TLT/logs 月文件里的那些行）：日期区间 / 项目 / 人员 / 关键词；返回时间、标题、**记录正文**、产出物、" +
        "以及它挂着哪条任务——**没挂任务的记录照样能查到**。回答「这周做了什么」「那天记了啥」「哪些记录还没归到任务」用这个。" +
        "项目筛选会把「挂到某条任务」的记录按其所属项目归档。日期都是 YYYY-MM-DD，按日期+时间升序。",
      schema: {
        type: "object", additionalProperties: false,
        properties: {
          dateFrom: { type: "string", description: "记录日期 ≥（YYYY-MM-DD）" },
          dateTo: { type: "string", description: "记录日期 ≤（YYYY-MM-DD）" },
          onDate: { type: "string", description: "只看某一天的记录（YYYY-MM-DD）" },
          project: { type: "string", description: "项目名（子串匹配；记录自己没写项目时，按它挂的任务归属）" },
          owner: { type: "string", description: "参与人姓名（子串匹配）" },
          text: { type: "string", description: "标题关键词（子串匹配）" },
          linked: { type: "boolean", description: "只看挂了任务的（true）或只看没挂任务的（false）；不填＝都看" },
          limit: { type: "number", description: "最多返回几条（默认 100，上限 500）" },
        },
      },
      run: (args) => {
        const s = store();
        const from = str(args.dateFrom), to = str(args.dateTo), on = str(args.onDate);
        const qProject = str(args.project), qOwner = str(args.owner), qText = str(args.text);
        const linked = typeof args.linked === "boolean" ? args.linked : undefined;
        const limit = num(args.limit, 100, 1, 500);
        /** 记录自己写了 [proj::] 就用它；没写但挂着任务，就按那条任务的项目算（真库里多数记录都没写 proj） */
        const projOf = (l: Task): string => {
          if (l.project) return l.project;
          if (!l.taskFile) return "";
          const t = s.tasks.find((x) => x.kind === "task" && x.file === l.taskFile && x.title === l.title);
          return t ? t.project : "";
        };
        const rows = s.logs
          .filter((l) => !from || (l.due || "") >= from)
          .filter((l) => !to || (l.due || "9999") <= to)
          .filter((l) => !on || l.due === on)
          .filter((l) => hit(projOf(l), qProject))
          .filter((l) => !qOwner || l.owners.some((o) => hit(o, qOwner)))
          .filter((l) => hit(qText ? l.title : "", qText))
          .filter((l) => linked === undefined || !!l.taskFile === linked)
          .sort((a, b) => (a.due || "").localeCompare(b.due || "") || (hhmmToMin(a.st) || 0) - (hhmmToMin(b.st) || 0))
          .map((l) => {
            const proj = projOf(l);
            return {
              id: l.id,
              date: l.due,
              ...(l.st ? { st: l.st } : {}),
              ...(l.en ? { en: l.en } : {}),
              title: l.title,
              ...(proj ? { project: proj } : {}),
              ...(l.owners.length ? { owners: l.owners } : {}),
              ...(l.tags.length ? { tags: l.tags } : {}),
              scope: l.scope,
              ...(l.taskFile ? { taskFile: l.taskFile } : {}),
              ...(l.note ? { note: l.note } : {}),
              ...(l.files.length ? { files: l.files } : {}),
            };
          });
        return { count: rows.length, ...(rows.length > limit ? { truncated: true, limit } : {}), entries: rows.slice(0, limit) };
      },
    },
    {
      name: "tlt_people",
      description: "人员清单（可只在职）：角色、产能（%）、每周天数、当前在手的未完成任务数与工作量（人天）、逾期数。",
      schema: {
        type: "object", additionalProperties: false,
        properties: { activeOnly: { type: "boolean", description: "只看在职的（默认 true）" } },
      },
      run: (args) => {
        const s = store();
        const today = todayISO();
        const activeOnly = args.activeOnly !== false;
        return s.staff
          .filter((x) => (activeOnly ? x.status === "active" : true))
          .map((x) => {
            const mine = s.tasks.filter((t) => t.kind === "task" && !t.done && t.owners.includes(x.name));
            return {
              name: x.name,
              role: x.role,
              capacity: x.capacity,
              days: x.days,
              ...(x.skills.length ? { skills: x.skills } : {}),
              openTasks: mine.length,
              openEst: mine.reduce((a, t) => a + (t.est ?? 0), 0) || undefined,
              overdue: mine.filter((t) => t.due && t.due < today).length,
            };
          });
      },
    },
  ];
}

/* ======================= 服务器 ======================= */

export interface McpState {
  running: boolean;
  url: string;
  port: number;
  bind: "local" | "lan";
  error: string;
}

const ok = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const rpcErr = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

export class TLTMCPServer {
  private srv: HttpServerLike | null = null;
  private host = "127.0.0.1";
  private port = 0;
  private err = "";
  private tools: ToolDef[];

  constructor(private plugin: TLTPlugin) {
    this.tools = makeTools(plugin);
  }

  get state(): McpState {
    const bind: "local" | "lan" = this.host === "0.0.0.0" ? "lan" : "local";
    return {
      running: this.srv !== null,
      url: this.srv ? `http://${bind === "lan" ? "127.0.0.1" : this.host}:${this.port}/mcp` : "",
      port: this.port,
      bind,
      error: this.err,
    };
  }

  /** 启动。返回错误消息（成功为空串）。端口占用等失败都在这。 */
  async start(port: number, bind: "local" | "lan", token: string, onError?: (msg: string) => void): Promise<string> {
    await this.stop();
    this.err = "";
    const http = loadHttp();
    if (!http) {
      this.err = T("当前环境跑不了本地服务（MCP 仅桌面端可用）");
      return this.err;
    }
    const host = bind === "lan" ? "0.0.0.0" : "127.0.0.1";
    this.port = port;
    this.host = host;
    return await new Promise<string>((resolve) => {
      const server = http.createServer((req, res) => {
        try { this.handle(req, res, token); } catch (e) {
          console.error("TLT MCP: 处理请求失败", e);
          try { res.statusCode = 500; res.end(JSON.stringify(rpcErr(null, -32603, "internal error"))); } catch { /* 已经断了 */ }
        }
      });
      server.on("error", (e) => {
        const msg = e?.code === "EADDRINUSE"
          ? T("端口 {p} 被占用了，换一个端口再试", { p: String(port) })
          : T("启动失败：{m}", { m: errText(e) });
        this.err = msg; this.srv = null;
        onError?.(msg);
        resolve(msg);
      });
      server.listen(port, host, () => { this.srv = server; resolve(""); });
    });
  }

  async stop(): Promise<void> {
    const srv = this.srv;
    this.srv = null;
    if (!srv) return;
    await new Promise<void>((resolve) => {
      try { srv.close(() => resolve()); } catch { resolve(); }
    });
  }

  /* ---------- 请求处理（Streamable HTTP，POST 一条 JSON-RPC） ---------- */

  private tokenOk(req: HttpReq, token: string): boolean {
    if (!token) return false;
    const auth = req.headers["authorization"];
    const bearer = (Array.isArray(auth) ? auth[0] : auth || "").replace(/^Bearer\s+/i, "").trim();
    const url = req.url || "";
    const q = /[?&]token=([^&]+)/.exec(url)?.[1];
    const given = bearer || (q ? decodeURIComponent(q) : "");
    return !!given && given === token;
  }

  private handle(req: HttpReq, res: HttpRes, token: string): void {
    // 只服务本机回环：浏览器来的请求带 Origin，一律拒（防 DNS rebinding 那类把戏）
    const origin = req.headers["origin"];
    const o = Array.isArray(origin) ? origin[0] : origin;
    if (o && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(o)) {
      res.statusCode = 403; res.end(JSON.stringify(rpcErr(null, -32000, "forbidden origin"))); return;
    }
    const path = (req.url || "").split("?")[0];
    if (path !== "/mcp" && path !== "/mcp/") { res.statusCode = 404; res.end("not found"); return; }
    if (req.method !== "POST") {
      res.statusCode = 405; res.setHeader("Allow", "POST");
      res.end(JSON.stringify(rpcErr(null, -32000, "POST only"))); return;
    }
    if (!this.tokenOk(req, token)) {
      res.statusCode = 401; res.setHeader("WWW-Authenticate", "Bearer");
      res.end(JSON.stringify(rpcErr(null, -32001, "unauthorized"))); return;
    }
    let body = "";
    req.setEncoding?.("utf8");
    req.on("data", (chunk) => { body += typeof chunk === "string" ? chunk : ""; });
    req.on("end", () => {
      let msg: { id?: unknown; method?: string; params?: Record<string, unknown> } | null = null;
      try { msg = JSON.parse(body) as typeof msg; } catch { msg = null; }
      if (!msg || typeof msg !== "object") {
        res.statusCode = 400; res.end(JSON.stringify(rpcErr(null, -32700, "parse error"))); return;
      }
      const id = msg.id;
      const isNotification = id === undefined || id === null;
      const reply = (payload: unknown, code = 200) => {
        res.statusCode = code;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(payload));
      };
      const m = msg.method || "";
      if (m === "initialize") {
        const pv = msg.params?.protocolVersion;
        const want = typeof pv === "string" ? pv : "";
        reply(ok(id, {
          protocolVersion: MCP_VERSIONS.includes(want) ? want : MCP_LATEST,
          capabilities: { tools: {} },
          serverInfo: { name: "tlt-timeline-things", version: this.plugin.manifest?.version || "" },
          instructions: T("TLT 工作台（Obsidian 插件）的只读任务数据。用 tlt_tasks 按项目/里程碑/日期/人员筛任务，tlt_task 看单条详情，tlt_schedule 查日程记录（含正文）。"),
        }));
        return;
      }
      if (isNotification) { res.statusCode = 202; res.end(); return; }        // initialized / cancelled 之类
      if (m === "ping") { reply(ok(id, {})); return; }
      if (m === "tools/list") {
        reply(ok(id, { tools: this.tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema })) }));
        return;
      }
      if (m === "tools/call") {
        const rawName = msg.params?.name;
        const name = typeof rawName === "string" ? rawName : "";
        const rawArgs = msg.params?.arguments;
        const args: Record<string, unknown> = rawArgs && typeof rawArgs === "object" ? rawArgs as Record<string, unknown> : {};
        const tool = this.tools.find((t) => t.name === name);
        if (!tool) { reply(ok(id, { content: [{ type: "text", text: T("未知工具：{n}", { n: name }) }], isError: true })); return; }
        try {
          const result = tool.run(args);
          reply(ok(id, { content: [{ type: "text", text: JSON.stringify(result) }] }));
        } catch (e) {
          const m2 = errText(e);
          console.error(`TLT MCP: 工具 ${name} 出错`, e);
          reply(ok(id, { content: [{ type: "text", text: T("工具执行出错：{m}", { m: m2 }) }], isError: true }));
        }
        return;
      }
      reply(rpcErr(id, -32601, `method not found: ${m}`), 200);
    });
  }
}
