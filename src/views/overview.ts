import { Store } from "../store";
import { saturation, inPeriod, todayISO, Period } from "../data";
import { t as T } from "../i18n";
import { el } from "./modals";

/** 概览里点某个读数要跳去哪（任务侧 / 人员侧） */
export interface OverviewJump {
  tab: string;
  dim?: string;
  quick?: string | null;
  staffOnly?: string | null;
}

/**
 * 「TLT 概览」的正文（读数 / 完成度 / 紧急 / 饱和人员 / 空闲人员）。
 *
 * 同一份内容有两个落点，都用这一个构建器，别再抄一份：
 * - 工作台「日历 · 月视图」右侧一列（现在的正主）
 * - 右侧栏的 `tlt-overview` 视图（老叶子还能显示，已无入口）
 *
 * `proj` 给了就只统计这一个项目；`onJump` 由调用方决定怎么跳（月视图里是就地切页签，
 * 右栏视图里是先把工作台唤出来）。
 */
export function buildOverviewBody(opts: {
  store: Store;
  proj: string | null;
  onJump: (j: OverviewJump) => void;
}): HTMLElement {
  const { store, proj } = opts;
  const body = el("div", "tlt-pn-body");

  const all = store.tasks.filter((t) => t.kind === "task").filter((t) => !proj || t.project === proj);
  const today = todayISO();
  const open = all.filter((t) => !t.done);
  const late = open.filter((t) => t.due && t.due < today);
  const dim: Period = store.settings.defaultPeriod || "m";
  const monthDue = open.filter((t) => t.due && t.due >= today && inPeriod(t.due, dim));
  const noOwner = open.filter((t) => !t.owners.length);
  const noDue = open.filter((t) => !t.due);
  const doneN = all.filter((t) => t.done).length;
  const projects = proj ? [proj] : store.projects();

  const numCard = (label: string, value: string, mod: string, goto: OverviewJump): HTMLElement => {
    const c = el("div", "tlt-pn-card" + (mod ? " " + mod : ""));
    c.dataset.pngotoTab = goto.tab;
    c.dataset.pngotoDim = goto.dim || "all";
    if (goto.quick) c.dataset.pngotoQuick = goto.quick;
    if (goto.staffOnly) c.dataset.pngotoStaff = goto.staffOnly;
    if (goto.quick || goto.staffOnly) c.dataset.pngotoFiltered = "1";
    c.append(el("span", "tlt-pn-val", value), el("span", "tlt-pn-lab", label));
    return c;
  };

  /* ---- 一、读数 ---- */
  const grid = el("div", "tlt-pn-grid");
  grid.append(
    numCard(T("逾期"), String(late.length), late.length ? "late" : "", { tab: "month", dim: "all", quick: "late" }),
    numCard(T("本月到期"), String(monthDue.length), "", { tab: "month", dim: "m", quick: "monthdue" }),
    numCard(T("未指派"), String(noOwner.length), noOwner.length ? "warn" : "", { tab: "month", dim: "all", quick: "noowner" }),
    numCard(T("未排期"), String(noDue.length), "", { tab: "month", dim: "all", quick: "nodue" }),
  );
  body.appendChild(grid);

  /* ---- 二、完成度 ---- */
  const pct = all.length ? Math.round((doneN / all.length) * 100) : 0;
  const doneCard = el("div", "tlt-pn-block tlt-pn-done");
  doneCard.dataset.pngoto = "done";
  const dr = el("div", "tlt-pn-blockrow");
  // 「项目数」并到这一行，省掉一整行的高度（面板窄，纵向空间金贵）
  dr.append(
    el("span", "tlt-pn-lab", T("项目")), el("span", "tlt-pn-val small", String(projects.length)),
    el("span", "tlt-pn-dot", "·"),
    el("span", "tlt-pn-lab", T("完成")), el("span", "tlt-pn-val", `${pct}%`),
  );
  doneCard.appendChild(dr);
  const bar = el("div", "tlt-pn-bar");
  const fill = el("i");
  fill.style.width = `${pct}%`;
  bar.appendChild(fill);
  doneCard.appendChild(bar);
  doneCard.appendChild(el("div", "tlt-pn-sub", T("已完成 {a} / 共 {b} 条", { a: doneN, b: all.length })));
  body.appendChild(doneCard);

  /* ---- 三、紧急 / 饱和人员 / 空闲人员 ---- */
  const urgent = open.filter((t) => t.pri >= 3);
  const load = staffLoad(store, proj, dim);
  // 只统计"本周期有可算数据"的人：全库都没填工作量时，不该报一堆人空闲
  const busy = load.filter((r) => r.hasEst && r.pct >= 100);
  const idle = load.filter((r) => r.hasEst && r.pct < 60);
  const noData = load.filter((r) => !r.hasEst).length;
  const grid2 = el("div", "tlt-pn-grid three");
  grid2.append(
    numCard(T("紧急"), String(urgent.length), urgent.length ? "late" : "", { tab: "month", dim: "all", quick: "urgent" }),
    numCard(T("饱和人员"), String(busy.length), busy.length ? "warn" : "", { tab: "staff", dim: "all", staffOnly: "busy" }),
    numCard(T("空闲人员"), String(idle.length), "", { tab: "staff", dim: "all", staffOnly: "idle" }),
  );
  body.appendChild(grid2);
  if (noData) body.appendChild(el("div", "tlt-pn-note", T("另有 {n} 人有任务但没填工作量：进不了饱和度统计", { n: noData })));

  // 点块 / 点读数 → 交给调用方跳转
  body.addEventListener("click", (ev) => {
    const t = ev.target as HTMLElement;
    const card = t.closest<HTMLElement>("[data-pngoto]");
    const num = t.closest<HTMLElement>("[data-pngoto-tab]");
    if (card) {
      const t2 = card.dataset.pngoto === "staff" ? "staff" : card.dataset.pngoto === "ms" ? "ms" : "month";
      opts.onJump({ tab: t2, dim: "all" });
      return;
    }
    if (num) {
      opts.onJump({
        tab: num.dataset.pngotoTab || "month",
        dim: num.dataset.pngotoDim || "all",
        quick: num.dataset.pngotoQuick || null,
        staffOnly: num.dataset.pngotoStaff || null,
      });
    }
  });
  return body;
}

/** 未完成任务的 est 之和 ÷ 该人本期可用人天（和工作台的人员页同一套算法） */
function staffLoad(store: Store, proj: string | null, dim: Period): { name: string; pct: number; load: number; hasEst: boolean }[] {
  const tasks = store.tasks.filter((t) => !proj || t.project === proj);
  return store.staff
    .filter((s) => s.status !== "left" && s.status !== "leave")
    .map((s) => {
      const sat = saturation(tasks, s.name, dim, { capacity: s.capacity, days: s.days });
      const win = tasks.filter((t) => t.kind === "task" && !t.done && t.owners.includes(s.name)
        && t.due && inPeriod(t.due, dim) && (t.est !== undefined || t.wl));
      return { name: s.name, pct: sat.pct, load: sat.sum, hasEst: win.length > 0 };
    })
    .filter((r) => r.load > 0 || r.hasEst)
    .sort((a, b) => b.pct - a.pct);
}
