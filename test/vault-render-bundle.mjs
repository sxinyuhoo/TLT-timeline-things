// test/obsidian-stub.ts
var TFile = class {
  path = "";
  basename = "";
  name = "";
  extension = "md";
  constructor(path = "") {
    this.path = path;
    this.name = path.split("/").pop() || path;
    this.basename = this.name.replace(/\.md$/, "");
  }
};
function normalizePath(p) {
  return p.replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/^\/|\/$/g, "");
}
var ItemView = class {
  app;
  leaf;
  containerEl;
  contentEl;
  constructor(leaf) {
    this.leaf = leaf;
    this.app = leaf?.app ?? globalThis.__app;
    this.containerEl = document.createElement("div");
    this.contentEl = document.createElement("div");
    this.containerEl.appendChild(this.contentEl);
    document.body.appendChild(this.containerEl);
  }
  getViewType() {
    return "";
  }
  getDisplayText() {
    return "";
  }
  getIcon() {
    return "";
  }
  async onOpen() {
  }
  async onClose() {
  }
  /** Obsidian 的 Component.registerDomEvent：真挂监听，卸载时摘掉（视图里用它绑按键） */
  _cleanups = [];
  registerDomEvent(target, type, cb, opts) {
    target.addEventListener(type, cb, opts);
    this._cleanups.push(() => target.removeEventListener(type, cb, opts));
  }
  register(cb) {
    this._cleanups.push(cb);
  }
  unload() {
    this._cleanups.forEach((f) => f());
    this._cleanups = [];
  }
};
var Modal = class {
  app;
  contentEl;
  containerEl;
  modalEl;
  constructor(app) {
    this.app = app;
    this.modalEl = document.createElement("div");
    this.modalEl.className = "modal";
    this.containerEl = document.createElement("div");
    this.contentEl = document.createElement("div");
    this.modalEl.appendChild(this.contentEl);
    this.containerEl.appendChild(this.modalEl);
    document.body.appendChild(this.containerEl);
  }
  open() {
    this.onOpen?.();
  }
  close() {
    this.onClose?.();
    this.containerEl.remove();
  }
};
var Notice = class {
  constructor(message) {
    this.message = message;
    globalThis.__notices?.push(message);
  }
};
async function requestUrl(req) {
  const res = await fetch(req.url, {
    method: req.method || "GET",
    headers: req.contentType ? { "content-type": req.contentType } : void 0,
    body: req.body
  });
  const text = await res.text();
  return {
    status: res.status,
    text,
    json: text ? JSON.parse(text) : null
  };
}
var MarkdownRenderer = {
  render: (_app, md, el2, _path, _comp) => {
    el2.empty();
    const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const inline = (x) => esc(x).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[\[([^\]]+)\]\]/g, '<a class="internal-link">$1</a>');
    let list = null;
    for (const raw of md.split(/\r?\n/)) {
      const line = raw.replace(/\s+$/, "");
      const task = /^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/.exec(line);
      if (task) {
        if (!list) {
          list = document.createElement("ul");
          el2.appendChild(list);
        }
        const li = document.createElement("li");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        if (task[1].toLowerCase() === "x") cb.checked = true;
        cb.disabled = true;
        li.innerHTML = inline(task[2]);
        li.insertBefore(cb, li.firstChild);
        list.appendChild(li);
        continue;
      }
      const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
      if (bullet) {
        if (!list) {
          list = document.createElement("ul");
          el2.appendChild(list);
        }
        const li = document.createElement("li");
        li.innerHTML = inline(bullet[1]);
        list.appendChild(li);
        continue;
      }
      list = null;
      if (!line.trim()) continue;
      const quote = /^\s*>\s?(.*)$/.exec(line);
      if (quote) {
        const bq = document.createElement("blockquote");
        bq.innerHTML = inline(quote[1]);
        el2.appendChild(bq);
        continue;
      }
      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        const hd = document.createElement(`h${h[1].length}`);
        hd.innerHTML = inline(h[2]);
        el2.appendChild(hd);
        continue;
      }
      const p = document.createElement("p");
      p.innerHTML = inline(line);
      el2.appendChild(p);
    }
    return Promise.resolve();
  }
};
var Component = class {
  onload() {
  }
  onunload() {
  }
  load() {
    this.onload();
    return this;
  }
  unload() {
    this.onunload();
  }
  registerEvent() {
  }
  registerInterval() {
  }
  addChild() {
  }
};

// src/data.ts
function toggleMdCheckbox(text, idx) {
  const lines = String(text || "").split("\n");
  let seen = -1;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*[-*+]\s+\[)([ xX])(\]\s.*)$/.exec(lines[i]);
    if (!m) continue;
    seen += 1;
    if (seen !== idx) continue;
    lines[i] = `${m[1]}${m[2].trim() === "" ? "x" : " "}${m[3]}`;
    return lines.join("\n");
  }
  return text;
}
function taskScopeOf(f) {
  const v = f["scope"];
  return v === "\u4E2A\u4EBA" ? "\u4E2A\u4EBA" : v === "\u5DE5\u4F5C" ? "\u5DE5\u4F5C" : "\u672A\u6807\u6CE8";
}
function splitNoteEntries(note) {
  const out = [];
  let cur = null;
  for (const raw of note.split(/\r?\n/)) {
    const m = /^\s*(\d{4}-\d{2}-\d{2})\s*[：:]\s?(.*)$/.exec(raw);
    if (m) {
      cur = { date: m[1], text: m[2] };
      out.push(cur);
    } else if (cur) cur.text += (cur.text ? "\n" : "") + raw;
    else if (raw.trim()) {
      cur = { text: raw };
      out.push(cur);
    }
  }
  return out;
}
function sortNoteLines(note) {
  const blocks = [];
  for (const ln of note.split(/\r?\n/)) {
    const m = /^\s*(\d{4}-\d{2}-\d{2})\s*[：:]/.exec(ln);
    if (m) blocks.push({ key: m[1], lines: [ln] });
    else if (blocks.length && blocks[blocks.length - 1].key) blocks[blocks.length - 1].lines.push(ln);
    else if (blocks.length) blocks[blocks.length - 1].lines.push(ln);
    else blocks.push({ key: "", lines: [ln] });
  }
  const general = blocks.filter((b) => !b.key);
  const dated = blocks.map((b, i) => ({ b, i })).filter((x) => x.b.key).sort((x, y) => x.b.key.localeCompare(y.b.key) || x.i - y.i).map((x) => x.b);
  return [...general, ...dated].map((b) => b.lines.join("\n")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function noteEntryText(note, date) {
  return splitNoteEntries(note).find((e) => e.date === date)?.text ?? "";
}
function noteGeneralText(note) {
  return splitNoteEntries(note).filter((e) => !e.date).map((e) => e.text).join("\n");
}
function setNoteGeneral(note, text) {
  const entries = splitNoteEntries(note).filter((e) => !!e.date);
  const body = text.replace(/\s+$/, "");
  const out = body.trim() ? [{ text: body }, ...entries] : entries;
  return out.map((e) => e.date ? `${e.date}\uFF1A${e.text}` : e.text).join("\n");
}
function upsertNoteEntry(note, date, text) {
  const entries = splitNoteEntries(note);
  const i = entries.findIndex((e) => e.date === date);
  const body = text.replace(/\s+$/, "");
  if (i >= 0) {
    if (body.trim()) entries[i] = { date, text: body };
    else entries.splice(i, 1);
  } else if (body.trim()) {
    entries.push({ date, text: body });
  }
  entries.sort((a, b) => a.date && b.date ? a.date.localeCompare(b.date) : a.date ? 1 : -1);
  return entries.map((e) => e.date ? `${e.date}\uFF1A${e.text}` : e.text).join("\n");
}
var errMsg = (e) => e instanceof Error ? e.message : typeof e === "string" ? e : "\u672A\u77E5\u9519\u8BEF";
var asText = (v) => typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "";
var FIELD_RE = /\[([a-zA-Z\u4e00-\u9fa5]+)::\s*((?:\[\[[^\]]*\]\]|[^\]])*)\]/g;
function fields(line) {
  const out = {};
  let m;
  FIELD_RE.lastIndex = 0;
  while ((m = FIELD_RE.exec(line)) !== null) out[m[1].trim()] = m[2].trim();
  return out;
}
function links(v) {
  if (!v) return [];
  const out = [];
  const re = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
  let m;
  while ((m = re.exec(v)) !== null) out.push(m[1].trim());
  if (!out.length) out.push(...v.split(/[,，、]/).map((s) => s.trim()).filter(Boolean));
  return out;
}
function stripFields(line) {
  return line.replace(FIELD_RE, "").replace(/\s{2,}/g, " ").trim();
}
function dropField(line, key) {
  return line.replace(new RegExp(`\\s*\\[${key}::\\s*(?:\\[\\[[^\\]]*\\]\\]|[^\\]])*\\]`, "g"), "");
}
function setField(line, key, value) {
  const base = dropField(line, key).replace(/\s+$/, "");
  if (value === null || value === "") return base;
  return `${base} [${key}:: ${value}]`;
}
function iso(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
var D = (s) => s ? parseDate(s) : /* @__PURE__ */ new Date(NaN);
function taskState(t2, today = todayISO()) {
  if (t2.done) return "done";
  if (!t2.start && !t2.due) return "unscheduled";
  if (t2.due && t2.due < today) return "late";
  if (t2.start && t2.start > today) return "todo";
  return "running";
}
var isPersonal = (t2) => t2.scope === "\u4E2A\u4EBA";
var todayISO = () => iso(/* @__PURE__ */ new Date());
var floorToHalfHour = (min) => Math.floor(min / 30) * 30;
var nowHalfHour = () => floorToHalfHour((/* @__PURE__ */ new Date()).getHours() * 60 + (/* @__PURE__ */ new Date()).getMinutes());
function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
function hhmmToMin(t2) {
  if (!t2) return NaN;
  const [h, m] = t2.split(":").map(Number);
  return h * 60 + (m || 0);
}
function minToHHMM(m) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(Math.floor(m / 60))}:${p(m % 60)}`;
}
var DATE_EMOJI = { "\u{1F6EB}": "start", "\u{1F4C5}": "due" };
var DONE_EMOJI = ["\u2705"];
function parseTaskLine(raw, ctx) {
  const m = /^(\s*)([-*+])\s+\[(.)\]\s+(.*)$/.exec(raw);
  if (!m) return null;
  const done = m[3].toLowerCase() === "x";
  let body = m[4];
  const f = fields(body);
  let start;
  let due;
  for (const [emoji, key] of Object.entries(DATE_EMOJI)) {
    const re = new RegExp(`${emoji}\\s*(\\d{4}-\\d{2}-\\d{2})`);
    const hit = re.exec(body);
    if (hit) {
      key === "start" ? start = hit[1] : due = hit[1];
      body = body.replace(hit[0], "");
    }
  }
  for (const e of DONE_EMOJI) {
    const re = new RegExp(`${e}\\s*(\\d{4}-\\d{2}-\\d{2})`);
    const hit = re.exec(body);
    if (hit) {
      if (!due) due = hit[1];
      body = body.replace(hit[0], "");
    }
  }
  const title = stripFields(body).replace(/\s{2,}/g, " ").trim();
  if (!title) return null;
  const pri = parseInt(f["pri"] || "1", 10) || 1;
  return {
    id: `${ctx.file}#${ctx.line}`,
    file: ctx.file,
    line: ctx.line,
    raw,
    title,
    done,
    start,
    due,
    plan: f["plan"] || void 0,
    st: f["st"] || void 0,
    en: f["en"] || void 0,
    wl: parseInt(f["wl"] || "0", 10) || 0,
    est: f["est"] !== void 0 ? Number(f["est"]) : void 0,
    pw: f["pw"] || "m",
    pri: Math.max(1, Math.min(3, pri)),
    // 0（低）不再支持：一律归到「普通」
    owners: links(f["owner"] || f["who"] || ""),
    tags: (f["tags"] || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean),
    scope: taskScopeOf(f),
    project: ctx.project,
    milestone: ctx.milestone,
    steps: ctx.steps || [],
    created: f["created"] || void 0,
    doneAt: f["done"] || void 0,
    extra: f["extra"] === "true",
    kind: f["kind"] === "log" ? "log" : "task",
    files: links(f["out"] || "")
  };
}
function newTaskLine(t2) {
  let s = `- [ ] ${t2.title}`;
  if (t2.start) s += ` \u{1F6EB} ${t2.start}`;
  if (t2.due) s += ` \u{1F4C5} ${t2.due}`;
  if (t2.plan) s += ` [plan:: ${t2.plan}]`;
  if (t2.est) s += ` [est:: ${t2.est}]`;
  if (t2.wl) s += ` [wl:: ${t2.wl}]`;
  if (t2.pw && t2.pw !== "m") s += ` [pw:: ${t2.pw}]`;
  if (t2.pri && t2.pri !== 1) s += ` [pri:: ${t2.pri}]`;
  if (t2.owners && t2.owners.length) s += ` [owner:: ${t2.owners.map((o) => `[[${o}]]`).join(", ")}]`;
  if (t2.tags && t2.tags.length) s += ` [tags:: ${t2.tags.join(", ")}]`;
  if (t2.scope) s += ` [scope:: ${t2.scope}]`;
  if (t2.st) s += ` [st:: ${t2.st}]`;
  if (t2.en) s += ` [en:: ${t2.en}]`;
  if (t2.created) s += ` [created:: ${t2.created}]`;
  if (t2.doneAt) s += ` [done:: ${t2.doneAt}]`;
  if (t2.files && t2.files.length) s += ` [out:: ${t2.files.map((o) => `[[${o}]]`).join(", ")}]`;
  return s;
}
function toggleTaskLine(raw, force) {
  return raw.replace(/^(\s*[-*+]\s+\[)(.)(\])/, (_m, a, c, b) => {
    const on = force === void 0 ? c.toLowerCase() !== "x" : force;
    return `${a}${on ? "x" : " "}${b}`;
  });
}
function setTaskDue(raw, due) {
  if (/📅\s*\d{4}-\d{2}-\d{2}/.test(raw)) return raw.replace(/📅\s*\d{4}-\d{2}-\d{2}/, `\u{1F4C5} ${due}`);
  return raw.replace(/(\[[^\]]*\]\s*)?$/, (tail) => ` \u{1F4C5} ${due}${tail}`);
}
function setTaskField(raw, key, value) {
  return setField(raw, key, value);
}
function parseStaff(name, file, fm) {
  const num = (v, dflt) => v === void 0 || v === null || v === "" ? dflt : Number(v) || dflt;
  return {
    name,
    file,
    role: asText(fm["role"]),
    capacity: num(fm["capacity"], 100),
    days: num(fm["days"], 5),
    skills: Array.isArray(fm["skills"]) ? fm["skills"].map((x) => asText(x)) : asText(fm["skills"]).split(/[,，]/).filter(Boolean),
    status: fm["status"] || "active",
    note: asText(fm["note"]),
    color: asText(fm["color"])
  };
}
function msgKeyOf(date, title, kind) {
  return `${date}|${title.trim()}|${kind || "note"}`;
}
function parseMsgLine(line, feedId, bodyLines) {
  const m = /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+)$/.exec(line);
  if (!m) return null;
  const f = fields(m[2]);
  const title = stripFields(m[2]).trim();
  if (!title) return null;
  return {
    id: f["mid"] || `${feedId}#${title.slice(0, 12)}`,
    feed: feedId,
    date: m[1] || f["date"] || todayISO(),
    title,
    kind: f["kind"] || "note",
    place: f["place"] || "",
    who: links(f["who"] || ""),
    pin: f["pin"] || "",
    star: f["star"] === "true",
    state: f["state"] || "live",
    until: f["until"] || "",
    ended: f["ended"] || "",
    body: bodyLines.join("\n").replace(/^\s*>\s?/gm, "").trim(),
    why: f["why"] || "",
    tags: (f["tags"] || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean)
  };
}
function newMsgLine(m) {
  let s = `- ${m.date || todayISO()} ${m.title}`;
  if (m.kind && m.kind !== "note") s += ` [kind:: ${m.kind}]`;
  if (m.place) s += ` [place:: ${m.place}]`;
  if (m.pin) s += ` [pin:: ${m.pin}]`;
  if (m.star) s += ` [star:: true]`;
  if (m.until) s += ` [until:: ${m.until}]`;
  if (m.ended) s += ` [ended:: ${m.ended}]`;
  if (m.who && m.who.length) s += ` [who:: ${m.who.map((o) => `[[${o}]]`).join(", ")}]`;
  if (m.why) s += ` [why:: ${m.why}]`;
  if (m.tags && m.tags.length) s += ` [tags:: ${m.tags.join(", ")}]`;
  if (m.state === "ended") s += ` [state:: ended]`;
  return s;
}
function parseLogMonth(content, file) {
  const out = [];
  let day = "";
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h = /^##\s+(\d{4}-\d{2}-\d{2})/.exec(line);
    if (h) {
      day = h[1];
      continue;
    }
    const m = /^\s*[-*+]\s+(?:(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})\s+)?(.+)$/.exec(line);
    if (!m || !day) continue;
    const f = fields(m[3]);
    const title = stripFields(m[3]).trim();
    if (!title) continue;
    const body = [];
    let j = i + 1;
    while (j < lines.length && /^\s{2,}>/.test(lines[j])) {
      body.push(lines[j]);
      j++;
    }
    out.push({
      id: `${file}#${i}`,
      file,
      line: i,
      raw: line,
      title,
      done: false,
      note: body.length ? body.map((b) => b.replace(/^\s{2,}>\s?/, "")).join("\n").trim() : void 0,
      due: day,
      st: m[1],
      en: m[2],
      taskFile: f["todo"] ? f["todo"].replace(/^\[\[|\]\]$/g, "").trim() || void 0 : void 0,
      wl: 0,
      pw: "m",
      pri: 1,
      owners: links(f["who"] || ""),
      tags: (f["tags"] || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean),
      scope: taskScopeOf(f),
      project: f["proj"] || "",
      milestone: f["ms"] || void 0,
      steps: [],
      extra: f["extra"] === "true",
      kind: "log",
      files: links(f["out"] || "")
    });
    if (f["z"] === "1") out[out.length - 1].note = body.join("\n");
  }
  return out;
}
function newLogLine(t2) {
  let s = "- ";
  if (t2.st) s += `${t2.st}${t2.en ? "\u2013" + t2.en : ""} `;
  s += t2.title;
  if (t2.project) s += ` [proj:: ${t2.project}]`;
  if (t2.todo) s += ` [todo:: ${t2.todo}]`;
  if (t2.body) s += `
  > ${t2.body.replace(/\n/g, "\n  > ")}`;
  return s;
}
function parseIdeaLine(line, file, idx, body) {
  const m = /^\s*[-*+]\s+(.+)$/.exec(line);
  if (!m) return null;
  const f = fields(m[1]);
  const title = stripFields(m[1]).trim();
  if (!title) return null;
  return {
    id: `${file}#${idx}`,
    file,
    line: idx,
    title,
    body,
    // 不兜默认值：没写 type/stage 就是没有。以前兜成「想法」「沉淀」，
    // 导致每条随手记都凭空显示一个「想法」标签，删掉保存后又回来（解析时又生成了）。
    type: f["type"] || "",
    stage: f["stage"] || "",
    star: parseInt(f["star"] || "1", 10) || 1,
    at: f["at"] || todayISO(),
    src: f["src"] || "",
    tags: (f["tags"] || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean)
  };
}
function cleanFeedUrl(raw) {
  return String(raw).trim().replace(/^@url\s*[:：]\s*/i, "").replace(/^url\s*[:：]\s*/i, "").replace(/^[<`"'\s]+|[>`"'\s]+$/g, "");
}
function ideaFilterTags(it) {
  const out = (it.tags || []).slice();
  if (it.type && it.type !== "\u60F3\u6CD5" && !out.includes(it.type)) out.unshift(it.type);
  return out;
}
function ideaTags(it) {
  const out = [];
  if (it.type && it.type !== "\u60F3\u6CD5") out.push(it.type);
  if (it.stage && it.stage !== "\u6C89\u6DC0") out.push(it.stage);
  (it.tags || []).forEach((t2) => {
    if (!out.includes(t2)) out.push(t2);
  });
  return out;
}
function parseIdeaText(text) {
  let t2 = String(text).replace(/\u3000/g, " ").trim();
  const tags = [];
  t2 = t2.replace(/[#＃]\s*([^\s#＃]+)/g, (_m, word) => {
    const w = word.replace(/[*＊]+$/, "");
    if (w) tags.push(w);
    return " ";
  });
  return { title: t2.replace(/\s{2,}/g, " ").trim() || "\u672A\u547D\u540D\u60F3\u6CD5", tags };
}
function inPeriod(dateISO, period, ref = /* @__PURE__ */ new Date()) {
  if (!dateISO) return false;
  const d = parseDate(dateISO);
  if (period === "m") return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
  if (period === "q") {
    const q = Math.floor(ref.getMonth() / 3);
    return d.getFullYear() === ref.getFullYear() && Math.floor(d.getMonth() / 3) === q;
  }
  const start = new Date(ref);
  start.setDate(ref.getDate() - (ref.getDay() + 6) % 7);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const k = iso(d);
  return k >= iso(start) && k <= iso(end);
}
function availableDays(period, days = 5, capacity = 100) {
  const weeks = period === "w" ? 1 : period === "m" ? 4.33 : 13;
  return days * weeks * (capacity / 100);
}
function nextMonthBounds(ref = /* @__PURE__ */ new Date()) {
  const start = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
  const end = new Date(ref.getFullYear(), ref.getMonth() + 2, 0);
  return { start: iso(start), end: iso(end), label: `${start.getFullYear()} \u5E74 ${start.getMonth() + 1} \u6708` };
}
function inStaffWindow(due, dim, ref = /* @__PURE__ */ new Date()) {
  if (dim === "all") return true;
  if (!due) return false;
  if (dim === "m") return inPeriod(due, "m", ref);
  const b = nextMonthBounds(ref);
  return due >= b.start && due <= b.end;
}
function staffWindowDays(dim, days = 5, capacity = 100) {
  return availableDays(dim === "all" ? "q" : "m", days, capacity);
}
function workloadBreakdown(tasks, person, period, opts = {}, ref = /* @__PURE__ */ new Date()) {
  const mine = tasks.filter((t2) => t2.kind === "task" && !t2.done && t2.owners.includes(person));
  const inWin = mine.filter((t2) => period === "w" || period === "q" ? t2.due && inPeriod(t2.due, period, ref) : inStaffWindow(t2.due, period, ref));
  const noDue = mine.filter((t2) => !t2.due);
  const noEst = inWin.filter((t2) => t2.est === void 0 && !t2.wl);
  const est = inWin.filter((t2) => t2.est !== void 0 || t2.wl);
  const avail = staffWindowDays(period === "w" || period === "q" ? "m" : period, opts.days ?? 5, opts.capacity ?? 100);
  const sum = inWin.reduce((n, t2) => n + (t2.est !== void 0 ? t2.est : t2.wl ? t2.wl / 100 * avail : 0), 0);
  const round1 = (x) => Math.round(x * 10) / 10;
  return {
    mine,
    inWin,
    noDue,
    noEst,
    est,
    /** 有截止日、但不在这个窗口里（例如排到下个月） */
    otherPeriod: mine.filter((t2) => t2.due && !inWin.includes(t2)).length,
    /** 这个周期到底有没有"能算"的数据：没有就别显示 0%，那个 0 是假的 */
    hasEst: est.length > 0,
    sum: round1(sum),
    avail: round1(avail),
    pct: avail ? Math.round(sum / avail * 100) : 0
  };
}
function monthBounds(ref = /* @__PURE__ */ new Date()) {
  const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  return { start: iso(start), end: iso(end), label: `${ref.getFullYear()} \u5E74 ${ref.getMonth() + 1} \u6708` };
}

// src/store.ts
var SORT_KEYS = {
  project: ["name", "progress", "created", "due"],
  milestone: ["name", "created", "due", "progress"],
  task: ["name", "pri", "due", "created"]
};
var DEFAULT_SORT = { by: "name", dir: 1 };
var SORT_DEFAULT_DIR = { name: 1, created: 1, due: 1, progress: 1, pri: -1 };
var DEFAULT_SETTINGS = {
  root: "",
  tasksFolder: "TLT/tasks",
  teamFolder: "TLT/crew",
  feedsFolder: "TLT/feeds",
  logsFolder: "TLT/logs",
  ideasFile: "TLT/ideas.md",
  tagsFile: "TLT/tags.md",
  defaultPeriod: "m",
  mineFeed: "\u6211\u7684\u5DE5\u4F5C\u52A8\u6001",
  feedIds: {},
  feedNames: {},
  publisherName: "",
  publisherSalt: "",
  sideCollapsed: false,
  railCollapsed: false,
  taskGroupsOpen: [],
  taskBadge: true,
  sortBy: "name",
  sortDir: 1,
  weekStart: 1,
  sortProjects: { ...DEFAULT_SORT },
  sortMilestones: { ...DEFAULT_SORT },
  sortTasks: { ...DEFAULT_SORT }
};
var PEOPLE_COLORS = ["#F0C24B", "#6C8CFF", "#27C1A3", "#B57BFF", "#F2994A", "#FF7A9C", "#5FD6B4", "#7C8BA1"];
function textDesc(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return "";
  const line = /^desc:\s*(.*)$/m.exec(m[1]) || /^description:\s*(.*)$/m.exec(m[1]);
  if (!line) return "";
  return line[1].trim().replace(/^["']|["']$/g, "");
}
var Store = class _Store {
  constructor(app, settings) {
    this.dataChangeTimer = null;
    this.tasks = [];
    this.logs = [];
    this.staff = [];
    this.feeds = [];
    this.ideas = [];
    this.loaded = false;
    /** 正在读盘：这期间视图不要重画（数据是空的，重画会闪成空列表） */
    this.loading = false;
    /**
     * 读盘。**必须排队串行**：两个 load 交错跑（一个已经清空、另一个还在 await 读文件）
     * 会把同一份文件塞两遍 —— 界面上就是"每个源出现两次"。
     */
    this.queue = Promise.resolve();
    this.projectDescs = {};
    /** 每个项目文件里的 ## 小节名（含还没有任务的空小节）：新建里程碑后要立刻看得见 */
    this.projectSections = /* @__PURE__ */ new Map();
    /** 里程碑的显式状态（写在 ## 小节里的 `[ms:: 🌕] [ms-done:: 日期]` 那行），键＝`项目::里程碑` */
    this.msMeta = /* @__PURE__ */ new Map();
    this.projectPins = {};
    /* ---------- 标签库（TLT/tags.md，一行一个） ---------- */
    this.tags = [];
    this.app = app;
    this.settings = settings;
  }
  async saveSettingsSafe() {
    try {
      await this.onSettingsChange?.();
    } catch {
    }
  }
  /* ---------------- 读 ---------------- */
  inFolder(path, folder) {
    const f = folder.replace(/\/+$/, "");
    return path === f || path.startsWith(f + "/");
  }
  filesIn(folder) {
    return this.app.vault.getMarkdownFiles().filter((f) => this.inFolder(f.path, folder));
  }
  /**
   * 建文件。冷启动时 Obsidian 的库索引可能还不认识已存在的文件，
   * getAbstractFileByPath 返回 null 于是走到 create，而 create 抛
   * 「File already exists.」——只要文件确实在，就不算失败。
   */
  async createSafe(path, content) {
    try {
      await this.app.vault.create(path, content);
    } catch (e) {
      const exists = await this.app.vault.adapter.exists(path).catch(() => false);
      if (exists) return;
      throw e;
    }
  }
  async ensureFolder(folder) {
    const parts = normalizePath(folder).split("/");
    let cur = "";
    for (const p of parts) {
      cur = cur ? `${cur}/${p}` : p;
      if (!this.app.vault.getAbstractFileByPath(cur)) {
        try {
          await this.app.vault.createFolder(cur);
        } catch {
        }
      }
    }
  }
  /** 个人源：私用草稿，可从这里发布 */
  async ensurePersonalFeed() {
    const path = normalizePath(`${this.settings.feedsFolder}/\u4E2A\u4EBA.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    const pubId = (this.settings.feedIds || {})["\u4E2A\u4EBA"];
    if (pubId && this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.feedsFolder}/${pubId}.md`))) return;
    await this.ensureFolder(this.settings.feedsFolder);
    await this.createSafe(
      path,
      `---
title: \u4E2A\u4EBA
personal: true
owner: me
---

# \u4E2A\u4EBA

\uFF08\u53EA\u6709\u81EA\u5DF1\u770B\u7684\u8349\u7A3F\uFF1B\u4ECE\u8FD9\u91CC\u53EF\u4EE5\u53D1\u5E03\u5230\u300C\u6211\u53D1\u5E03\u7684\u6E90\u300D\uFF09
`
    );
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
  async ensureLoaded() {
    if (this.loaded) return;
    await this.load();
  }
  async load() {
    const run = this.queue.then(() => this.doLoad());
    this.queue = run.then(() => {
    }, () => {
    });
    return run;
  }
  async doLoad() {
    this.loading = true;
    try {
      this.tasks = [];
      this.logs = [];
      this.staff = [];
      this.feeds = [];
      this.ideas = [];
      this.tags = [];
      this.projectDescs = {};
      this.projectSections = /* @__PURE__ */ new Map();
      this.msMeta = /* @__PURE__ */ new Map();
      this.projectPins = {};
      for (const file of this.filesIn(this.settings.tasksFolder)) {
        const text = await this.app.vault.cachedRead(file);
        const project = file.basename;
        const pfm = this.app.metadataCache.getFileCache(file)?.frontmatter || {};
        this.projectDescs[project] = textDesc(text) || asText(pfm["desc"]) || asText(pfm["description"]);
        this.projectPins[project] = pfm["pin"] === true || pfm["pin"] === "true";
        let milestone;
        const sections = [];
        const lines = text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const h = /^##\s+(.+?)\s*$/.exec(line);
          if (h) {
            milestone = h[1].trim();
            sections.push(milestone);
            continue;
          }
          if (/^#\s/.test(line)) {
            milestone = void 0;
            continue;
          }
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
          const t2 = parseTaskLine(line, { file: file.path, line: i, project, milestone });
          if (!t2) continue;
          const steps = [];
          const noteLines = [];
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
          if (steps.length) t2.steps = steps;
          if (noteLines.length) t2.note = noteLines.join("\n");
          this.tasks.push(t2);
          i = j - 1;
        }
        if (sections.length) this.projectSections.set(project, sections);
      }
      const staff = this.filesIn(this.settings.teamFolder);
      staff.forEach((file, idx) => {
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter || {};
        const s = parseStaff(file.basename, file.path, fm);
        if (!s.color) s.color = PEOPLE_COLORS[idx % PEOPLE_COLORS.length];
        this.staff.push(s);
      });
      for (const file of this.filesIn(this.settings.feedsFolder)) {
        const text = await this.app.vault.cachedRead(file);
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter || {};
        const lines = text.split(/\r?\n/);
        const items = [];
        for (let i = 0; i < lines.length; i++) {
          if (/^#/.test(lines[i])) continue;
          if (!/^\s*[-*+]\s+/.test(lines[i])) continue;
          const body = [];
          let j = i + 1;
          while (j < lines.length && /^\s{2,}>/.test(lines[j])) {
            body.push(lines[j]);
            j++;
          }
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
          alias: alias || void 0,
          remoteTitle: alias ? title : void 0,
          desc: asText(fm["desc"]) || asText(fm["description"]),
          cadence: asText(fm["cadence"]),
          owner: asText(fm["owner"]),
          mine: fm["mine"] === true || fm["owner"] === "me",
          remote: asText(fm["remote"]),
          hub: asText(fm["hub"]),
          personal: fm["personal"] === true,
          items
        });
      }
      for (const file of this.filesIn(this.settings.logsFolder)) {
        const text = await this.app.vault.cachedRead(file);
        this.logs.push(...parseLogMonth(text, file.path));
      }
      const ideasPath = normalizePath(this.settings.ideasFile);
      const ideaFile = this.asFile(this.app.vault.getAbstractFileByPath(ideasPath));
      if (ideaFile) {
        const text = await this.app.vault.cachedRead(ideaFile);
        const lines = text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const body = [];
          let j = i + 1;
          while (j < lines.length && /^\s{2,}>/.test(lines[j])) {
            body.push(lines[j].replace(/^\s*>\s?/, ""));
            j++;
          }
          const it = parseIdeaLine(lines[i], ideaFile.path, i, body.join("\n"));
          if (it) this.ideas.push(it);
          i = Math.max(i, j - 1);
        }
      }
      await this.loadTags();
      const uniqBy = (list, key) => {
        const seen = /* @__PURE__ */ new Set();
        return list.filter((x) => seen.has(key(x)) ? false : (seen.add(key(x)), true));
      };
      this.tasks = uniqBy(this.tasks, (t2) => `${t2.file}#${t2.line}`);
      this.logs = uniqBy(this.logs, (t2) => `${t2.file}#${t2.line}`);
      this.feeds = uniqBy(this.feeds, (f) => f.file);
      this.staff = uniqBy(this.staff, (s) => s.file);
      this.loaded = true;
      if (this.dataChangeTimer === null && typeof window !== "undefined") {
        this.dataChangeTimer = window.setTimeout(() => {
          this.dataChangeTimer = null;
          try {
            this.onDataChange?.();
          } catch (e) {
            console.warn("TLT: \u6570\u636E\u53D8\u66F4\u56DE\u8C03\u5931\u8D25", e);
          }
        }, 0);
      }
    } finally {
      this.loading = false;
    }
  }
  /* ---------------- 快捷命令用的读写 ---------------- */
  /** 事件流目录：<TLT>/events/YYYY-MM.md，一行一条，只追加（时间属性的底账） */
  eventsDir() {
    const dataDir = this.settings.tasksFolder.replace(/\/tasks\/?$/, "");
    return normalizePath(`${dataDir}/events`);
  }
  /**
   * 追加一条事件。同一分钟内的同一条事件不会重复写（重复触发只在第一次落一行）。
   * 这是"时间属性"的底账：项目/里程碑/任务的产生与结束都记在这里，供将来的时间线图谱用。
   */
  async appendEvent(ev) {
    try {
      await this.appendEventInner(ev);
    } catch (e) {
      console.warn("TLT: \u4E8B\u4EF6\u6D41\u5199\u5165\u5931\u8D25\uFF08\u4E0D\u5F71\u54CD\u4EFB\u52A1\u672C\u8EAB\uFF09", e);
    }
  }
  async appendEventInner(ev) {
    const now = /* @__PURE__ */ new Date();
    const pad = (n) => String(n).padStart(2, "0");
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
      await this.createSafe(path, `# \u4E8B\u4EF6 ${day.slice(0, 7)}

`);
      file = this.asFile(this.app.vault.getAbstractFileByPath(path));
      if (!file) return;
    }
    await this.app.vault.process(file, (data) => {
      if (data.split("\n").some((l) => l.trim() === line.trim())) return data;
      return data.replace(/\s*$/, "") + `
${line}
`;
    });
  }
  /** 归档目录：和 tasks 同一个 TLT 目录下的 archive/（跟着任务目录走，不额外加设置项） */
  archiveDir() {
    const dataDir = this.settings.tasksFolder.replace(/\/tasks\/?$/, "");
    return normalizePath(`${dataDir}/archive`);
  }
  /** 任务目录下的项目文件（不看有没有任务，空项目也列出来） */
  projectFiles() {
    return this.filesIn(this.settings.tasksFolder).slice().sort((a, b) => a.basename.localeCompare(b.basename));
  }
  /** 读一个项目文件里的任务行（行号 + 所属里程碑 + 勾选状态 + 原文） */
  async projectTaskLines(file) {
    const text = await this.app.vault.cachedRead(file);
    const lines = text.split(/\r?\n/);
    const out = [];
    let milestone = "";
    lines.forEach((ln, i) => {
      const h = /^##\s+(.+?)\s*$/.exec(ln);
      if (h) {
        milestone = h[1].trim();
        return;
      }
      if (/^#\s/.test(ln)) {
        milestone = "";
        return;
      }
      const m = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(ln);
      if (!m) return;
      const title = m[2].replace(/\[[a-zA-Z\u4e00-\u9fa5]+::[^\]]*\]/g, "").replace(/\s*[🛫📅➕✅⏫🔼🔽⏬🔁🏁](\s*\d{4}-\d{2}-\d{2})?/gu, " ").replace(/\s{2,}/g, " ").trim();
      out.push({ line: i, raw: ln, title, done: m[1].toLowerCase() === "x", milestone });
    });
    return out;
  }
  /** 把项目文件移进归档目录（文件还在库里，只是不再出现在工作台） */
  async archiveProject(file) {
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
  archivedProjects() {
    return this.filesIn(this.archiveDir()).slice().sort((a, b) => a.basename.localeCompare(b.basename));
  }
  /** 把归档的项目搬回任务目录（同名已存在时加序号，不覆盖） */
  async restoreProject(file) {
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
  projectDesc(name) {
    return this.projectDescs[name] || "";
  }
  /** 项目是否置顶（项目文件 frontmatter 的 pin: true） */
  isPinned(name) {
    return !!this.projectPins[name];
  }
  /** 置顶 / 取消置顶：写进项目文件的 frontmatter */
  async setProjectPin(name, on) {
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${name}.md`);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const stripped = data.replace(/^pin:.*\r?\n/m, "");
      const hasFm = /^---\r?\n/.test(stripped);
      const end = hasFm ? stripped.indexOf("\n---", 3) : -1;
      const head = hasFm && end > 0 ? stripped.slice(0, end) : "";
      const rest = hasFm && end > 0 ? stripped.slice(end) : stripped;
      if (!on) return hasFm ? `${head}${rest}` : rest;
      return hasFm ? `${head}
pin: true${rest}` : `---
pin: true
---

${stripped}`;
    });
    this.projectPins[name] = on;
    return true;
  }
  /**
   * 项目信息：改名称（= 改文件名）与描述。
   * 改名会顺带把日志里的 [proj:: 旧名] 一起改掉，否则原来记的"做了什么"会对不上项目。
   */
  async setProjectInfo(from, to, desc) {
    const clean = to.trim().replace(/[\\/:*?"<>|]/g, "");
    if (!clean) return { ok: false, renamed: false, logs: 0 };
    let file = await this.fileByPath(`${this.settings.tasksFolder}/${from}.md`);
    if (!file) return { ok: false, renamed: false, logs: 0 };
    const wantDesc = desc.trim();
    await this.app.vault.process(file, (data) => {
      const stripped = data.replace(/^desc:.*\r?\n/m, "");
      const hasFm = /^---\r?\n/.test(stripped);
      const end = hasFm ? stripped.indexOf("\n---", 3) : -1;
      const head = hasFm && end > 0 ? stripped.slice(0, end) : "";
      const rest = hasFm && end > 0 ? stripped.slice(end) : stripped;
      if (!wantDesc) return hasFm ? `${head}${rest}` : rest;
      const line = `desc: ${wantDesc.replace(/\r?\n/g, " ")}`;
      return hasFm ? `${head}
${line}${rest}` : `---
${line}
---

${stripped}`;
    });
    this.projectDescs[clean] = wantDesc;
    if (clean === from) return { ok: true, renamed: false, logs: 0 };
    if (this.projectPins[from]) {
      this.projectPins[clean] = true;
      delete this.projectPins[from];
    }
    if (this.projectDescs[from] !== void 0) {
      this.projectDescs[clean] = this.projectDescs[from];
      delete this.projectDescs[from];
    }
    let target = normalizePath(`${this.settings.tasksFolder}/${clean}.md`);
    if (this.asFile(this.app.vault.getAbstractFileByPath(target))) {
      let i = 2;
      while (this.asFile(this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.tasksFolder}/${clean} ${i}.md`)))) i++;
      target = normalizePath(`${this.settings.tasksFolder}/${clean} ${i}.md`);
    }
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let fmEnd = -1;
      if (/^---\s*$/.test(lines[0] ?? "")) {
        for (let i2 = 1; i2 < lines.length; i2++) if (/^---\s*$/.test(lines[i2])) {
          fmEnd = i2;
          break;
        }
      }
      const i = lines.findIndex((l, idx) => idx > fmEnd && /^#\s+/.test(l));
      if (i >= 0) {
        lines[i] = `# ${clean}`;
        return lines.join("\n");
      }
      lines.splice(fmEnd + 1, 0, `# ${clean}`, "");
      return lines.join("\n");
    });
    await this.app.fileManager.renameFile(file, target);
    let logs = 0;
    for (const lf of this.filesIn(this.settings.logsFolder)) {
      let touched = false;
      await this.app.vault.process(lf, (data) => {
        const next = data.replace(new RegExp(`\\[proj::\\s*${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`, "g"), `[proj:: ${clean}]`);
        if (next !== data) {
          touched = true;
          return next;
        }
        return data;
      });
      if (touched) logs++;
    }
    await this.appendEvent({ kind: "project.renamed", project: clean, note: from });
    return { ok: true, renamed: true, logs };
  }
  /** 新建项目文件 */
  async createProject(name) {
    const clean = name.trim().replace(/[\\/:*?"<>|]/g, "");
    if (!clean) return false;
    const path = normalizePath(`${this.settings.tasksFolder}/${clean}.md`);
    await this.ensureFolder(this.settings.tasksFolder);
    if (this.app.vault.getAbstractFileByPath(path)) return false;
    await this.createSafe(path, `# ${clean}

## \u7B2C\u4E00\u4E2A\u91CC\u7A0B\u7891

- [ ] \u793A\u4F8B\u4EFB\u52A1\uFF0C\u6539\u6210\u4F60\u81EA\u5DF1\u7684 \u{1F6EB} ${todayISO()} \u{1F4C5} ${todayISO()} [pri:: 1]
`);
    await this.appendEvent({ kind: "project.created", project: clean });
    return true;
  }
  /** 重命名里程碑：改项目文件里的 `## 标题`（同名已存在则拒绝） */
  async renameMilestone(project, from, to) {
    const clean = to.trim();
    if (!clean || clean === from) return false;
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const head = (l) => /^##\s+/.test(l) ? l.replace(/^##\s+/, "").trim() : null;
      const i = lines.findIndex((l) => head(l) === from);
      if (i < 0) return data;
      if (lines.some((l, j) => j !== i && head(l) === clean)) return data;
      lines[i] = `## ${clean}`;
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }
  /** 给项目加一个里程碑（## 小节） */
  async addMilestone(project, name) {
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
  async deleteMilestone(project, name) {
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    let touched = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const head = lines.findIndex((l) => new RegExp(`^##\\s+${esc}\\s*$`).test(l));
      if (head < 0) return data;
      let end = lines.length;
      for (let i = head + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) {
        end = i;
        break;
      }
      const keep = lines.slice(head + 1, end).filter((l) => !/\[ms::|\[ms-done::/.test(l));
      while (keep.length && keep[0].trim() === "") keep.shift();
      while (keep.length && keep[keep.length - 1].trim() === "") keep.pop();
      const rest = [...lines.slice(0, head), ...lines.slice(end)];
      const out = [];
      for (const l of rest) {
        if (l.trim() === "" && out.length && out[out.length - 1].trim() === "") continue;
        out.push(l);
      }
      if (keep.length) {
        let at = out.findIndex((l) => /^##\s/.test(l));
        if (at < 0) at = out.length;
        while (at > 0 && out[at - 1].trim() === "") at--;
        out.splice(at, 0, ...keep, "");
        if (out[at + keep.length + 1] !== void 0 && out[at + keep.length + 1].trim() === "") out.splice(at + keep.length + 1, 1);
      }
      touched = true;
      return out.join("\n");
    });
    if (!touched) return false;
    await this.appendEvent({ kind: "ms.deleted", project, milestone: name });
    return true;
  }
  /* ---------------- 写 ---------------- */
  asFile(f) {
    return f instanceof TFile ? f : null;
  }
  async fileByPath(path) {
    return this.asFile(this.app.vault.getAbstractFileByPath(normalizePath(path)));
  }
  /** 只改目标那一行，不重写整个文件 */
  /**
   * 改某一行。**行号可能会漂**（同一文件里别处增删过行，比如刚在别处加了子项），
   * 所以先核对这一行是不是那条任务：对不上就按标题找回来；
   * 还是找不到就**不写**——宁可这次没生效，也不能把改动写到别人头上。
   */
  async patchLine(path, lineNo, fn, title) {
    const file = await this.fileByPath(path);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const isTask = (l) => /^\s*[-*+]\s+\[[ xX]\]/.test(l || "");
      const onLine = lines[lineNo];
      let i = lineNo;
      const wrong = !onLine || title ? !isTask(onLine) || !onLine.includes(title) : !isTask(onLine);
      if (wrong) {
        const byTitle = title ? lines.findIndex((l) => isTask(l) && l.includes(title)) : -1;
        i = byTitle >= 0 ? byTitle : -1;
        if (i < 0 && !title && isTask(onLine)) i = lineNo;
      }
      if (i < 0 || i >= lines.length) {
        console.warn("TLT: \u627E\u4E0D\u5230\u8981\u6539\u7684\u90A3\u4E00\u884C\uFF0C\u8FD9\u6B21\u8DF3\u8FC7", path, lineNo, title || "");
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
  async removeTaskAt(file, line, title) {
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
  findTaskLine(lines, t2) {
    if (t2.line >= 0 && t2.line < lines.length && lines[t2.line]?.includes(t2.title)) return t2.line;
    return lines.findIndex((l) => /^\s*[-*+]\s+\[[ xX]\]/.test(l) && l.includes(t2.title));
  }
  /** 任务行下面那串缩进 checklist 的范围 [start, end) */
  stepRange(lines, taskLine) {
    let end = taskLine + 1;
    while (end < lines.length && /^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[end])) end++;
    return { start: taskLine + 1, end };
  }
  /** 加一条子项（插在这条任务已有子项之后；没有就直接跟在任务行后） */
  async addStep(t2, text) {
    const clean = text.trim();
    if (!clean) return false;
    const file = await this.fileByPath(t2.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const at = this.findTaskLine(lines, t2);
      if (at < 0) return data;
      const { end } = this.stepRange(lines, at);
      lines.splice(end, 0, `  - [ ] ${clean}`);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }
  /** 勾 / 取消勾某一条子项 */
  async setStepDone(t2, index, done) {
    return this.patchStep(t2, index, (ln) => ln.replace(/^(\s*[-*+]\s+\[).(\])/, `$1${done ? "x" : " "}$2`));
  }
  /** 改子项文字 */
  async setStepText(t2, index, text) {
    const clean = text.trim();
    if (!clean) return false;
    return this.patchStep(t2, index, (ln) => ln.replace(/^(\s*[-*+]\s+\[[ xX]\]\s+).*$/, `$1${clean}`));
  }
  /** 删掉某一条子项 */
  async deleteStep(t2, index) {
    const file = await this.fileByPath(t2.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const at = this.findTaskLine(lines, t2);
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
  async patchStep(t2, index, fn) {
    const file = await this.fileByPath(t2.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const at = this.findTaskLine(lines, t2);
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
  async deleteTask(t2) {
    const file = await this.fileByPath(t2.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = t2.line;
      if (!/^\s*[-*+]\s+\[[ xX]\]/.test(lines[start] || "")) {
        start = lines.findIndex((l) => /^\s*[-*+]\s+\[[ xX]\]/.test(l) && l.includes(t2.title));
        if (start < 0) return data;
      }
      let end = start + 1;
      while (end < lines.length && /^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[end])) end++;
      lines.splice(start, end - start);
      return lines.join("\n");
    });
    return true;
  }
  async toggleTask(t2) {
    const today = todayISO();
    let willBeDone = !t2.done;
    const ok = await this.patchLine(t2.file, t2.line, (raw) => {
      willBeDone = !/^\s*[-*+]\s+\[x\]/i.test(raw);
      const next = toggleTaskLine(raw);
      return setTaskField(next, "done", willBeDone ? today : null);
    }, t2.title);
    await this.appendEvent({
      kind: willBeDone ? "task.done" : "task.reopen",
      project: t2.project,
      task: t2.title
    });
    return ok;
  }
  /**
   * 补改完成时间（忘了按时勾选时用）。
   * 只认已完成的任务：把 `[done::]` 改成指定日期，`[x]` 保持。
   * date 传 null 表示把完成时间清掉（仍然保持已完成，只是不再记日期）。
   */
  async setDoneAt(t2, date) {
    const ok = await this.patchLine(t2.file, t2.line, (raw) => {
      const done = toggleTaskLine(raw, true);
      return setTaskField(done, "done", date);
    }, t2.title);
    if (ok) await this.appendEvent({ kind: "task.doneAt", project: t2.project, task: t2.title, note: date || "" });
    return ok;
  }
  async setDue(t2, due) {
    return this.patchLine(t2.file, t2.line, (l) => setTaskDue(l, due), t2.title);
  }
  /** 改任务的开始日（🛫）；传空串表示删掉 */
  async setStart(t2, start) {
    return this.patchLine(t2.file, t2.line, (l) => {
      if (!start) return l.replace(/\s*🛫\s*\d{4}-\d{2}-\d{2}/g, "");
      if (/🛫\s*\d{4}-\d{2}-\d{2}/.test(l)) return l.replace(/🛫\s*\d{4}-\d{2}-\d{2}/, `\u{1F6EB} ${start}`);
      return l.replace(/(\[[^\]]*\]\s*)?$/, (tail) => ` \u{1F6EB} ${start}${tail}`);
    }, t2.title);
  }
  async setField(t2, key, value) {
    return this.patchLine(t2.file, t2.line, (l) => setTaskField(l, key, value), t2.title);
  }
  /** 改任务标题：只换标题，🛫/📅 与 [field::] 段原样留在后面 */
  async setTitle(t2, title) {
    const body = title.trim();
    if (!body) return false;
    const fromTitle = t2.title;
    const ok = await this.patchLine(t2.file, t2.line, (l) => {
      const m = /^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/.exec(l);
      if (!m) return l;
      const rest = m[2];
      const dates = (rest.match(/(?:🛫|📅|✅)\s*\d{4}-\d{2}-\d{2}/g) || []).join(" ");
      const fields2 = (rest.match(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g) || []).join(" ");
      const tail = [dates, fields2].filter(Boolean).join(" ");
      return `${m[1]}${body}${tail ? " " + tail : ""}`;
    }, t2.title);
    if (ok) await this.syncTaskEventTitles(t2, body, fromTitle);
    return ok;
  }
  /**
   * 任务改名后：把**这条任务名下**的日程事件行标题换成新的。
   *
   * 关键：一个项目文件（[todo::] 指向的那个）里有很多条任务，事件行上的 `[todo:: 文件]`
   * 只说明"哪个文件"，**认哪条任务要看行上的标题**。所以只改「标题 === 改名前的旧标题」的行；
   * 以前按文件一刀切，改一条任务会把同文件里其它任务的日程块全部改名（用户 2026-12-11 报）。
   */
  async syncTaskEventTitles(t2, title, fromTitle = t2.title) {
    let n = 0;
    const paths = [...new Set(this.logs.filter((l) => l.taskFile === t2.file).map((l) => l.file))];
    for (const path of paths) {
      const file = await this.fileByPath(path);
      if (!file) continue;
      await this.app.vault.process(file, (data) => data.split(/\r?\n/).map((line) => {
        if (!line.includes(`[todo:: ${t2.file}]`)) return line;
        const m = /^(\s*[-*+]\s+(?:\d{2}:\d{2}\s*(?:[–-]|~)\s*\d{2}:\d{2}\s+)?)(.*)$/.exec(line);
        if (!m) return line;
        const cur = m[2].replace(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g, "").trim();
        if (cur !== fromTitle) return line;
        const fields2 = (m[2].match(/\[[^[\]]+::\s*(?:\[\[[^\]]*\]\]|[^\]])*\]/g) || []).join(" ");
        n += 1;
        return `${m[1]}${title}${fields2 ? " " + fields2 : ""}`;
      }).join("\n"));
    }
    return n;
  }
  /**
   * 一条日程事件到底挂在哪条任务上：**先按"文件 + 标题"精确认领**。
   * 标题对不上时，只有该文件里**只有一条任务**才敢兜底——文件里有多条任务时瞎猜，
   * 会把 B 的事件当成 A 的（同样的坑，2026-12-11 一起修）。
   */
  taskForEvent(log) {
    if (!log.taskFile) return void 0;
    const same = this.tasks.filter((x) => x.kind === "task" && x.file === log.taskFile);
    return same.find((x) => x.title === log.title) ?? (same.length === 1 ? same[0] : void 0);
  }
  /** 把一条任务（连同缩进步骤）搬到另一个项目/里程碑下 */
  async moveTask(t2, project, milestone) {
    const src = await this.fileByPath(t2.file);
    if (!src) return false;
    let raw = "";
    await this.app.vault.process(src, (data) => {
      const lines = data.split(/\r?\n/);
      const start = t2.line;
      if (!/^\s*[-*+]\s+\[[ xX]\]/.test(lines[start] || "")) return data;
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
  async insertBlock(project, milestone, block) {
    await this.ensureFolder(this.settings.tasksFolder);
    const path = normalizePath(`${this.settings.tasksFolder}/${project}.md`);
    const file = await this.fileByPath(path);
    if (!file) {
      const head = `# ${project}

${milestone ? `## ${milestone}

` : ""}${block}
`;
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
  async addTask(project, milestone, t2) {
    await this.ensureFolder(this.settings.tasksFolder);
    if (!t2.created) t2 = { ...t2, created: todayISO() };
    await this.appendEvent({ kind: "task.created", project, task: t2.title, milestone });
    const path = normalizePath(`${this.settings.tasksFolder}/${project}.md`);
    let file = await this.fileByPath(path);
    const line = newTaskLine(t2);
    const block = [line, ...(t2.steps ?? []).map((x) => `  - [${x.done ? "x" : " "}] ${x.text}`)];
    if (!file) {
      const head = `# ${project}

${milestone ? `## ${milestone}

` : ""}${block.join("\n")}
`;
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
  async addLog(dateISO, rec) {
    await this.ensureFolder(this.settings.logsFolder);
    const month = dateISO.slice(0, 7);
    const path = normalizePath(`${this.settings.logsFolder}/${month}.md`);
    let file = await this.fileByPath(path);
    const body = newLogLine(rec);
    if (!file) {
      await this.createSafe(path, `# \u8BB0\u5F55 ${month}

## ${dateISO}

${body}
`);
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
  async createFeed(id, name) {
    const safe = id.replace(/[\\/:*?"<>|]/g, "-");
    const path = normalizePath(`${this.settings.feedsFolder}/${safe}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return { ok: false, path };
    await this.ensureFolder(this.settings.feedsFolder);
    await this.createSafe(path, `---
title: ${name}
owner: me
mine: true
---

# ${name}

`);
    return { ok: true, path };
  }
  /** 改源名称：只改 frontmatter 的 title，文件名与 id 不动 */
  /**
   * 改源名称。
   * - 自己的源（个人 / 我发布的）：改的就是 title，发布出去的也叫这个名
   * - 订阅别人的源：**只写本地别名 `alias`**，对方的名称不动；界面显示别名，详情里能看到原名
   */
  async renameFeed(feed, name) {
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
          return `${head}
alias: ${n}${rest}`;
        }
        return `---
alias: ${n}
---

${stripped}`;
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
        const next = /^title:.*$/m.test(head) ? head.replace(/^title:.*$/m, `title: ${n}`) : `${head}
title: ${n}`;
        return next + rest;
      }
      return `---
title: ${n}
---

${data}`;
    });
    feed.name = n;
    return { ok: true, alias: false };
  }
  /** 从一个源里搬走若干条消息（连同正文续行） */
  async takeMessages(from, msgs) {
    const file = await this.fileByPath(from.file);
    if (!file) return;
    const keys = msgs.map((m) => `${m.date}\0${m.title}`);
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const out = [];
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const m = /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l);
        if (m && keys.includes(`${m[1] || ""}\0${stripFields(m[2]).trim()}`)) {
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
  async setFeedFlags(feed, flags) {
    const file = await this.fileByPath(feed.file);
    if (!file) console.warn("TLT: setFeedFlags \u627E\u4E0D\u5230\u6587\u4EF6", feed.file);
    if (!file) return false;
    await this.app.vault.process(file, (data) => {
      const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(data);
      const keep = [];
      const body = m ? data.slice(m[0].length) : data;
      if (m) {
        for (const ln of m[1].split(/\r?\n/)) {
          const k = ln.split(":")[0].trim();
          if (["personal", "mine", "title", "desc"].includes(k)) continue;
          if (ln.trim()) keep.push(ln);
        }
      }
      if (flags.title !== void 0) keep.unshift(`title: ${flags.title}`);
      if (flags.desc !== void 0 && flags.desc) keep.push(`desc: ${flags.desc}`);
      if (flags.personal) keep.push("personal: true");
      if (flags.mine) keep.push("mine: true");
      if (!keep.some((l) => l.startsWith("owner:"))) keep.push("owner: me");
      return `---
${keep.join("\n")}
---
${body}`;
    });
    return true;
  }
  /** 把个人源就地变成「我发布的」：文件改名成发布 id，标志位翻转，消息留在原地 */
  async promoteToPublished(from, id, name, desc, cadence) {
    const target = normalizePath(`${this.settings.feedsFolder}/${id}.md`);
    const file = await this.fileByPath(from.file);
    if (!file) return null;
    if (target !== from.file) {
      await this.ensureFolder(this.settings.feedsFolder);
      if (this.app.vault.getAbstractFileByPath(target)) return null;
      await this.app.fileManager.renameFile(file, target);
    }
    await this.setFeedFlags({ ...from, file: target }, { personal: false, mine: true, title: name, desc });
    if (cadence) {
      const f2 = await this.fileByPath(target);
      if (f2) {
        await this.app.vault.process(f2, (data) => /^cadence:/m.test(data) ? data : data.replace(/^---\n([\s\S]*?)\n---/, (_a, b) => `---
${b}
cadence: ${cadence}
---`));
      }
    }
    return target;
  }
  async publishSource(from, opts) {
    if (opts.hub && opts.hub.trim()) {
      this.settings.lastHub = opts.hub.trim().replace(/\/$/, "");
      await this.saveSettingsSafe();
    }
    const name = (opts.name || "").trim();
    if (!name) return { ok: false, reason: "empty" };
    const rememberedId = (this.settings.feedIds || {})[from.id];
    const rememberedName = (this.settings.feedNames || {})[from.id];
    const remembered = rememberedId && rememberedName === name ? rememberedId : void 0;
    const clean = (t2) => Array.from(t2).map((c) => '\\/:*?"<>|#[]^'.includes(c) ? "-" : c).join("");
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
      let pid = id;
      let target2 = normalizePath(`${this.settings.feedsFolder}/${pid}.md`);
      if (target2 !== from.file && this.app.vault.getAbstractFileByPath(target2)) {
        let base = id, n = 2;
        while (this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.feedsFolder}/${base}-${n}.md`))) n++;
        pid = `${base}-${n}`;
        target2 = normalizePath(`${this.settings.feedsFolder}/${pid}.md`);
      }
      const made = await this.promoteToPublished(from, pid, name, opts.desc, opts.cadence);
      if (!made) return { ok: false, reason: "rename" };
      this.settings.feedIds = { ...this.settings.feedIds || {}, [from.id]: pid };
      this.settings.feedNames = { ...this.settings.feedNames || {}, [from.id]: name };
      return { ok: true, path: made, moved: 0, id: pid };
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
      ""
    ].filter((x, i) => x !== "" || i === 3).join("\n") + "\n";
    const lineOf = (m) => newMsgLine(m) + (m.body ? `
  > ${m.body.replace(/\r?\n/g, "\n  > ")}` : "");
    const msgs = from.items.slice();
    const keyOf = (date, title) => `${date}\0${title}`;
    const file = this.asFile(this.app.vault.getAbstractFileByPath(target));
    let moved = 0;
    if (!file) {
      await this.ensureFolder(this.settings.feedsFolder);
      await this.createSafe(target, head + msgs.map(lineOf).join("\n") + "\n");
      moved = msgs.length;
    } else {
      const old = await this.app.vault.cachedRead(file);
      const have = new Set(
        old.split(/\r?\n/).map((l) => /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l)).filter(Boolean).map((m) => keyOf(m[1] || "", stripFields(m[2]).trim()))
      );
      const fresh = msgs.filter((m) => !have.has(keyOf(m.date, m.title)));
      await this.app.vault.process(file, (data) => {
        const updated = /^---\r?\n[\s\S]*?\r?\n---/.test(data) ? data.replace(/^---\r?\n([\s\S]*?)\r?\n---/, (_all, body) => {
          const b = /^title:.*$/m.test(body) ? body.replace(/^title:.*$/m, `title: ${name}`) : `${body}
title: ${name}`;
          return `---
${b}
---`;
        }) : `${head}${data}`;
        const tail = fresh.length ? `
${fresh.map(lineOf).join("\n")}` : "";
        return `${updated.replace(/\s*$/, "")}
${tail}
`.replace(/\n{3,}/g, "\n\n");
      });
      moved = fresh.length;
    }
    if (from.file !== target && msgs.length) {
      try {
        await this.takeMessages(from, msgs);
      } catch {
      }
    }
    this.settings.feedIds = { ...this.settings.feedIds || {}, [from.id]: id };
    return { ok: true, path: target, moved, id };
  }
  /** 6 位短哈希（FNV-1a，够用且无依赖） */
  shortHash(input) {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36).padStart(6, "0").slice(0, 6);
  }
  /** 文件名/URL 友好的 slug：保留 ASCII 字母数字，其余折叠成 - */
  slug(text) {
    const ascii = text.normalize("NFKD").replace(/[^\x20-\x7E]/g, "");
    return ascii.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
  }
  /**
   * 发布 ID：给订阅地址用，必须是纯 ASCII、短、且"我和别人同名也不会撞"。
   * = slug(名字) + 短哈希(发布者名 + 名字 + 每库随机盐)。
   * 同一个人同一个名字永远得到同一个 ID（重复发布会沿用）。
   */
  publishIdFor(name) {
    if (!this.settings.publisherSalt) {
      this.settings.publisherSalt = Math.random().toString(36).slice(2, 10);
    }
    const who = this.settings.publisherName || "tlt";
    const slug = this.slug(name) || "feed";
    return `${slug}-${this.shortHash(`${who}|${name}|${this.settings.publisherSalt}`)}`;
  }
  /** 订阅地址里能不能安全使用的 ID（纯 ASCII、无空格/斜杠） */
  static isCleanId(id) {
    return /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(id);
  }
  /** 取消发布：把内容并回个人源，然后把这个源文件删掉（进系统回收站） */
  /**
   * 取消发布：把「我发布的」源就地变回个人源（改名回 个人.md 并翻转标志）。
   * 如果已经有另一个个人源，就把消息并进去、删掉这个文件（老数据兼容）。
   */
  async demoteToPersonal(feed, personalId) {
    const home = normalizePath(`${this.settings.feedsFolder}/${personalId}.md`);
    if (feed.file === home) {
      await this.setFeedFlags(feed, { personal: true, mine: false, title: feed.name || personalId });
      return 0;
    }
    const file = await this.fileByPath(feed.file);
    if (!file) return -1;
    const homeFile = this.asFile(this.app.vault.getAbstractFileByPath(home));
    if (!homeFile) {
      await this.app.fileManager.renameFile(file, home);
      await this.setFeedFlags({ ...feed, file: home }, { personal: true, mine: false, title: feed.name || personalId });
      return 0;
    }
    const homeText = await this.app.vault.cachedRead(homeFile);
    const homeMsgs = (homeText.match(/^\s*[-*+]\s+/gm) || []).length;
    if (homeMsgs === 0) {
      await this.app.fileManager.trashFile(homeFile);
      await this.app.fileManager.renameFile(file, home);
      await this.setFeedFlags({ ...feed, file: home }, { personal: true, mine: false, title: feed.name || personalId });
      return 0;
    }
    return this.foldBackToPersonal(feed, personalId);
  }
  async foldBackToPersonal(feed, personalId) {
    const personal = this.feeds.find((f) => f.id === personalId);
    const home = personal ? personal.file : normalizePath(`${this.settings.feedsFolder}/${personalId}.md`);
    const src = await this.fileByPath(feed.file);
    let body = "";
    if (src) {
      const raw = await this.app.vault.read(src);
      body = String(raw).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").replace(/^\s*#.*$/gm, "").trim();
    }
    const count = (body.match(/^\s*[-*+]\s+/gm) || []).length;
    let pf = await this.fileByPath(home);
    if (!pf) {
      const t2 = personal ? personal.name : "\u4E2A\u4EBA";
      await this.ensureFolder(this.settings.feedsFolder);
      await this.createSafe(home, `---
title: ${t2}
personal: true
owner: me
---

# ${t2}

`);
      pf = await this.fileByPath(home);
    }
    if (!pf) return -1;
    if (body) {
      await this.app.vault.process(pf, (data) => {
        const have = new Set(
          data.split(/\r?\n/).map((l) => /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l)).filter(Boolean).map((m) => `${m[1] || ""}\0${stripFields(m[2]).trim()}`)
        );
        const add = body.split(/\r?\n/).filter((l) => {
          const m = /^\s*[-*+]\s+(?:(\d{4}-\d{2}-\d{2})\s+)?(.+?)(?:\s+\[|$)/.exec(l);
          if (!m) return false;
          return !have.has(`${m[1] || ""}\0${stripFields(m[2]).trim()}`);
        });
        return `${data.replace(/\s*$/, "")}
${add.join("\n")}
`;
      });
    }
    await this.trashFeedFile(feed);
    return count;
  }
  /** 删掉一个源文件（默认进回收站，可直接恢复） */
  async trashFeedFile(feed) {
    const file = await this.fileByPath(feed.file);
    if (!file) return false;
    try {
      const fm = this.app.fileManager;
      if (fm && typeof fm.trashFile === "function") {
        await fm.trashFile(file);
        return true;
      }
    } catch {
    }
    return false;
  }
  /** 在某个源里发布一条消息 */
  async addMessage(feedName, m) {
    const feed = this.feeds.find((f) => f.id === feedName);
    const path = feed ? feed.file : normalizePath(`${this.settings.feedsFolder}/${feedName}.md`);
    let file = await this.fileByPath(path);
    const line = newMsgLine(m) + (m.body ? `
  > ${m.body.replace(/\n/g, "\n  > ")}` : "");
    if (!file) {
      const head = `---
title: ${feedName}
mine: true
owner: me
---

# ${feedName}

${line}
`;
      await this.createSafe(path, head);
      return;
    }
    await this.app.vault.process(file, (data) => `${data.replace(/\s*$/, "")}
${line}
`);
  }
  /** 改一条消息：整行 + 续行一起重写（5W 都在行内字段里） */
  async updateMessage(feedId, msg, patch) {
    const feed = this.feeds.find((f) => f.id === feedId);
    const path = feed ? feed.file : normalizePath(`${this.settings.feedsFolder}/${feedId}.md`);
    const file = await this.fileByPath(path);
    if (!file) return false;
    const next = { ...msg, ...patch, feed: feedId, id: msg.id, title: patch.title ?? msg.title };
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      let start = lines.findIndex((l) => /^\s*[-*+]\s+/.test(l) && l.includes(msg.title) && (l.includes(`[mid:: ${msg.id}]`) || !msg.id.includes("#")));
      if (start < 0) start = lines.findIndex((l) => l.includes(msg.title));
      if (start < 0) return data;
      let end = start + 1;
      while (end < lines.length && /^\s{2,}>/.test(lines[end])) end++;
      const head = newMsgLine(next) + (next.body ? `
  > ${next.body.replace(/\r?\n/g, "\n  > ")}` : "");
      lines.splice(start, end - start, ...head.split("\n"));
      return lines.join("\n");
    });
    await this.syncPublishedFeed(feedId);
    return true;
  }
  /**
   * 删一条消息（连同它的引用块正文）。
   * 只有自己拥有的源能删；如果是**已发布**的源，删完顺手把这份最新清单推上去——
   * 服务端是整份替换（/publish），所以订阅者下一轮拉取就少掉这条。
   * 返回 pushed 让界面能如实说"推上去了 / 下次推送再同步"。
   */
  async deleteMessage(feedId, msg) {
    const feed = this.feeds.find((f) => f.id === feedId);
    const path = feed ? feed.file : normalizePath(`${this.settings.feedsFolder}/${feedId}.md`);
    const file = await this.fileByPath(path);
    if (!file) return { ok: false, pushed: false };
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const hit = (l) => /^\s*[-*+]\s+/.test(l) && l.includes(msg.title);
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
  async syncPublishedFeed(feedId) {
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
      console.warn("TLT: \u63A8\u9001\u5931\u8D25\uFF0C\u4E0B\u6B21\u63A8\u9001\u4F1A\u8865\u4E0A", e);
      return false;
    }
  }
  /** 改写记录正文：替换该行后面的引用块 */
  /** 改一条记录的时间段（日程拖拽用）：只动行首的 09:30–11:00 那一截 */
  async setLogTime(log, st, en) {
    const file = await this.fileByPath(log.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const hit = (l) => /^\s*[-*+]\s+\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\s+/.test(l) && l.includes(log.title);
      let i = log.line >= 0 && lines[log.line] && hit(lines[log.line]) ? log.line : lines.findIndex(hit);
      if (i < 0) return data;
      lines[i] = lines[i].replace(/^(\s*[-*+]\s+)\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}(\s+)/, `$1${st}\u2013${en}$2`);
      ok = true;
      return lines.join("\n");
    });
    return ok;
  }
  /**
   * 改一条记录：标题 / 正文都能改。
   * 行首的 `09:30–11:00` 和行尾的字段（[proj::] / [kind::]）都原样保留，只换中间那截标题。
   */
  async updateLog(log, patch) {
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
        const m = /^(\s*[-*+]\s+(?:\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\s+)?)([\s\S]*?)((?:\s+\[[^\]]*(?:\]\][^\]]*)*\])*)\s*$/.exec(lines[start]);
        if (m) lines[start] = `${m[1]}${next}${m[3] ? " " + m[3].trim() : ""}`;
      }
      if (patch.body !== void 0) {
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
  locateBlock(lines, t2) {
    const isItem = (l) => /^\s*[-*+]\s+/.test(l || "");
    let start = t2.line >= 0 && lines[t2.line] && isItem(lines[t2.line]) ? t2.line : -1;
    if (start < 0 || !lines[start].includes(t2.title)) {
      const byTitle = lines.findIndex((l) => isItem(l) && l.includes(t2.title));
      start = byTitle;
    }
    if (start < 0) return null;
    let end = start + 1;
    while (end < lines.length && /^\s{2,}\S/.test(lines[end])) end++;
    const noteAt = [];
    for (let i = start + 1; i < end; i++) if (/^\s{2,}>/.test(lines[i])) noteAt.push(i);
    return { start, end, noteAt };
  }
  /** 把备注原文写成缩进引用行 */
  noteToLines(note) {
    const body = note.replace(/\s+$/, "");
    return body ? body.split(/\r?\n/).map((l) => `  > ${l}`) : [];
  }
  /**
   * 写任务的**整段**备注（通用说明 + 所有按天条目一起换掉）。
   * 只动 `  > ` 那些行：子项、你自己的其它缩进行一律不碰。
   */
  async setTaskNote(t2, note) {
    const file = await this.fileByPath(t2.file);
    if (!file) return false;
    let ok = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const loc = this.locateBlock(lines, t2);
      if (!loc) return data;
      const fresh = this.noteToLines(note);
      const drop = /* @__PURE__ */ new Set();
      let anchor = loc.start;
      for (let i = loc.start + 1; i < loc.end; i++) {
        if (/^\s{2,}>/.test(lines[i])) drop.add(i);
        else if (/^\s{2,}[-*+]\s+\[[ xX]\]/.test(lines[i])) anchor = i;
      }
      const out = [];
      for (let i = 0; i < lines.length; i++) {
        if (!drop.has(i)) out.push(lines[i]);
        if (i === anchor) out.push(...fresh);
      }
      ok = true;
      return out.join("\n");
    });
    if (ok) await this.appendEvent({ kind: "task.note", project: t2.project, milestone: t2.milestone, task: t2.title });
    return ok;
  }
  /** 只换"通用说明"，按天条目原样保留 */
  async setTaskGeneralNote(t2, text) {
    return this.setTaskNote(t2, setNoteGeneral(t2.note || "", text));
  }
  /** 写某一天的条目（text 为空＝删掉这天）；不动通用说明与别的日子 */
  async setTaskNoteEntry(t2, date, text) {
    return this.setTaskNote(t2, upsertNoteEntry(t2.note || "", date, text));
  }
  async updateLogBody(log, body) {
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
  async moveLogToDate(log, dateISO) {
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
    await this.deleteLog(log);
    await this.ensureFolder(this.settings.logsFolder);
    const path = normalizePath(`${this.settings.logsFolder}/${month}.md`);
    let target = this.asFile(this.app.vault.getAbstractFileByPath(path));
    if (!target) {
      await this.createSafe(path, `# \u8BB0\u5F55 ${month}

## ${dateISO}

${line}
`);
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
  async deleteLog(log) {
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
  async setMsgState(feedName, msg, state) {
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
          lines[i] = setTaskField(lines[i], "ended", todayISO());
        } else {
          lines[i] = setTaskField(lines[i], "state", null);
          lines[i] = setTaskField(lines[i], "ended", null);
        }
        break;
      }
      return lines.join("\n");
    });
  }
  async loadTags() {
    const path = normalizePath(this.settings.tagsFile || "TLT/tags.md");
    const file = await this.fileByPath(path);
    if (!file) {
      this.tags = [];
      return;
    }
    const text = await this.app.vault.cachedRead(file);
    this.tags = text.split(/\r?\n/).map((l) => l.replace(/^\s*[-*+]\s*/, "").trim()).filter((l) => l && !l.startsWith("#"));
  }
  async tagsFileOrCreate() {
    const path = normalizePath(this.settings.tagsFile || "TLT/tags.md");
    let file = await this.fileByPath(path);
    if (!file) {
      await this.ensureFolder(path.split("/").slice(0, -1).join("/") || ".");
      await this.createSafe(path, `# \u6807\u7B7E

`);
      file = await this.fileByPath(path);
    }
    return file;
  }
  async addTag(name) {
    const n = name.trim().replace(/^#/, "");
    if (!n || this.tags.includes(n)) return false;
    const file = await this.tagsFileOrCreate();
    if (!file) return false;
    await this.app.vault.process(file, (data) => `${data.replace(/\s*$/, "")}
- ${n}
`);
    this.tags.push(n);
    return true;
  }
  /** 改名：标签库 + 所有用到它的随手记一起改 */
  async renameTag(from, to) {
    const n = to.trim().replace(/^#/, "");
    if (!n || n === from) return false;
    const file = await this.tagsFileOrCreate();
    if (file) {
      await this.app.vault.process(file, (data) => data.split(/\r?\n/).map((l) => /^\s*[-*+]\s+/.test(l) && l.replace(/^\s*[-*+]\s*/, "").trim() === from ? `- ${n}` : l).join("\n"));
    }
    for (const it of this.ideas) {
      let touched = false;
      if (it.type === from) {
        it.type = "";
        touched = true;
      }
      if (it.stage === from) {
        it.stage = "";
        touched = true;
      }
      if ((it.tags || []).includes(from)) {
        it.tags = (it.tags || []).map((t2) => t2 === from ? n : t2);
        touched = true;
      } else if (touched) {
        it.tags = [...(it.tags || []).filter((t2) => t2 !== n), n];
      }
      if (touched) await this.updateIdea(it);
    }
    this.tags = this.tags.map((t2) => t2 === from ? n : t2).filter((t2, i, a) => a.indexOf(t2) === i);
    return true;
  }
  async deleteTag(name) {
    const file = await this.tagsFileOrCreate();
    if (file) {
      await this.app.vault.process(file, (data) => `${data.split(/\r?\n/).filter((l) => !(/^\s*[-*+]\s+/.test(l) && l.replace(/^\s*[-*+]\s*/, "").trim() === name)).join("\n")}
`);
    }
    for (const it of this.ideas) {
      let touched = false;
      if (it.type === name) {
        it.type = "";
        touched = true;
      }
      if (it.stage === name) {
        it.stage = "";
        touched = true;
      }
      if ((it.tags || []).includes(name)) {
        it.tags = (it.tags || []).filter((t2) => t2 !== name);
        touched = true;
      }
      if (touched) await this.updateIdea(it);
    }
    this.tags = this.tags.filter((t2) => t2 !== name);
    return true;
  }
  async addIdea(it) {
    const path = normalizePath(this.settings.ideasFile);
    let file = await this.fileByPath(path);
    const line = `- ${it.title} [at:: ${todayISO()}]` + (it.tags && it.tags.length ? ` [tags:: ${it.tags.join(", ")}]` : "") + (it.body ? "\n" + it.body.split(/\r?\n/).map((l) => `  > ${l}`).join("\n") : "");
    if (!file) {
      await this.createSafe(path, `# \u60F3\u6CD5\u6C60

${line}
`);
      return;
    }
    await this.app.vault.process(file, (data) => `${data.replace(/\s*$/, "")}
${line}
`);
  }
  async deleteIdea(it) {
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
  async updateIdea(it) {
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
      const body = it.body && it.body.trim() ? it.body.trim().split(/\r?\n/).map((l) => `  > ${l}`) : [];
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
  async removeFeed(feed) {
    if (feed.mine && !feed.personal) return { ok: false, reason: "mine" };
    if (feed.remote) return { ok: false, reason: "remote" };
    const file = await this.fileByPath(feed.file);
    if (!file) return { ok: false, reason: "missing" };
    await this.app.fileManager.trashFile(file);
    this.feeds = this.feeds.filter((f) => f.file !== feed.file);
    return { ok: true };
  }
  /** 这个源里有多少条消息（删之前提示用） */
  feedItemCount(feed) {
    return feed.items.length;
  }
  /** 新建一个个人消息源（feeds/<名字>.md，personal: true） */
  async createPersonalFeed(name) {
    const clean = name.trim().replace(/[\\/:*?"<>|]/g, "-");
    if (!clean) return false;
    const path = normalizePath(`${this.settings.feedsFolder}/${clean}.md`);
    if (this.asFile(this.app.vault.getAbstractFileByPath(path))) return false;
    await this.ensureFolder(this.settings.feedsFolder);
    await this.createSafe(path, `---
title: ${clean}
personal: true
owner: me
---

# ${clean}

`);
    return true;
  }
  async addStaff(name, role) {
    const clean = name.trim().replace(/[\\/:*?"<>|]/g, "-");
    if (!clean) return false;
    const path = normalizePath(`${this.settings.teamFolder}/${clean}.md`);
    if (this.asFile(this.app.vault.getAbstractFileByPath(path))) return false;
    await this.ensureFolder(this.settings.teamFolder);
    await this.createSafe(path, `---
tlt: staff
role: ${(role || "\u7B97\u6CD5\u5DE5\u7A0B\u5E08").trim()}
capacity: 100
days: 5
skills: []
status: active
---

# ${clean}
`);
    return true;
  }
  async removeStaff(staff) {
    const f = this.asFile(this.app.vault.getAbstractFileByPath(staff.file));
    if (!f) return false;
    await this.app.fileManager.trashFile(f);
    return true;
  }
  /* ---------------- Hub：发布 / 拉取 ---------------- */
  /** 统一走 requestUrl：不受 CORS 限制，也不触发审核的 fetch 警告 */
  async httpJson(url, init = {}) {
    const res = await requestUrl({
      url,
      method: init.method || "GET",
      contentType: "application/json",
      body: init.body === void 0 ? void 0 : JSON.stringify(init.body),
      throw: false
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    return res.json;
  }
  /** 把一个本地源的全部消息推给发布服务 */
  /**
   * 已发布但 ID 不干净（老版本用中文名当 ID）→ 换成 slug+哈希的新 ID。
   * 返回最终使用的 ID；换过就顺手把文件改名，订阅地址也就跟着变干净。
   */
  async ensureCleanPublishId(feed) {
    const current2 = (this.settings.feedIds || {})[feed.id] || feed.id;
    if (_Store.isCleanId(current2)) return { id: current2, changed: false };
    const next = this.publishIdFor(feed.name);
    const file = await this.fileByPath(feed.file);
    if (file) {
      const target = normalizePath(`${this.settings.feedsFolder}/${next}.md`);
      if (!this.app.vault.getAbstractFileByPath(target)) {
        try {
          await this.app.fileManager.renameFile(file, target);
        } catch {
        }
      }
    }
    const ids = { ...this.settings.feedIds || {} };
    delete ids[feed.id];
    ids[next] = next;
    this.settings.feedIds = ids;
    return { id: next, changed: true };
  }
  async publishFeed(feed, hubUrl, publishId) {
    const base = hubUrl.replace(/\/$/, "");
    const pid = publishId || (this.settings.feedIds || {})[feed.id] || feed.id;
    const owner = this.settings.publisherName || "tlt";
    await this.httpJson(`${base}/register`, {
      method: "POST",
      body: { id: pid, title: feed.name, desc: feed.desc, owner }
    });
    const slug = (t2) => t2.trim().replace(/\s+/g, "_").replace(/[[\]:#|]/g, "").slice(0, 40) || "msg";
    const seenMid = /* @__PURE__ */ new Map();
    const items = feed.items.map((m) => {
      const base2 = `${pid}-${m.date}-${slug(m.title)}`;
      const n = (seenMid.get(base2) || 0) + 1;
      seenMid.set(base2, n);
      return {
        mid: n > 1 ? `${base2}-${n}` : base2,
        date: m.date,
        title: m.title,
        kind: m.kind,
        place: m.place,
        who: m.who,
        star: m.star,
        state: m.state,
        until: m.until,
        ended: m.ended,
        body: m.body
      };
    });
    return await this.httpJson(`${base}/publish`, {
      method: "POST",
      body: { id: pid, title: feed.name, items }
    });
  }
  /** 取消发布：从发布服务上摘掉这个源 */
  async unpublishFeed(publishId, hubUrl) {
    const base = hubUrl.replace(/\/$/, "");
    try {
      await this.httpJson(`${base}/feed?id=${encodeURIComponent(publishId)}`, { method: "DELETE" });
      return true;
    } catch {
      return false;
    }
  }
  /** 给拉取服务加一个订阅地址 */
  /** 订阅（按规范化 URL 去重，返回 { ok, count, existed }） */
  /**
   * 订阅一个源：**直接抓这个地址**，不再要求先配一个"同步服务"。
   * 传进来的就是源本身的 URL（TLT feed JSON 或 RSS/Atom），多少不同 IP 都可以。
   */
  async subscribeRemote(feedUrl, name) {
    const url = feedUrl.trim();
    if (!url) return { ok: false, count: 0, reason: "empty" };
    const myIds = new Set(Object.values(this.settings.feedIds || {}));
    this.feeds.filter((f) => f.mine).forEach((f) => myIds.add(f.id));
    const inUrl = /[?&]id=([^&]+)/.exec(url)?.[1] ?? "";
    if (inUrl && myIds.has(inUrl)) return { ok: false, count: 0, existed: true, reason: "self" };
    const list0 = this.settings.subs || [];
    if (list0.some((u) => u === url)) return { ok: true, count: list0.length, existed: true };
    let remote;
    try {
      remote = await this.fetchFeedRemote(url);
    } catch (e) {
      return { ok: false, count: 0, reason: "fetch", error: String(e) };
    }
    const r = await this.applyRemoteFeed({
      url,
      ok: true,
      title: name?.trim() || remote.title,
      owner: remote.owner,
      items: remote.items,
      fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    this.settings.subs = [...list0, url];
    await this.saveSettingsSafe();
    await this.load();
    return { ok: true, count: r.added, existed: false };
  }
  /** 把这个源的发布目标记进文件（frontmatter 的 hub:），下次推送/展示订阅地址都用它 */
  async setFeedHub(feed, hub) {
    const file = await this.fileByPath(feed.file);
    if (!file || !hub) return false;
    const clean = hub.trim().replace(/\/$/, "");
    await this.app.vault.process(file, (text) => {
      if (/^hub:\s*/m.test(text)) return text.replace(/^hub:\s*.*$/m, `hub: ${clean}`);
      if (/^---\r?\n/.test(text)) return text.replace(/^---\r?\n/, `---
hub: ${clean}
`);
      return `---
hub: ${clean}
---

${text}`;
    });
    feed.hub = clean;
    return true;
  }
  /** 忘掉一个订阅（本地记录）：文件由调用方决定删还是留 */
  async forgetSub(feedUrl) {
    this.settings.subs = (this.settings.subs || []).filter((u) => u !== feedUrl);
    await this.saveSettingsSafe();
    return true;
  }
  /** 兼容旧调用：现在只清本地那条订阅记录（服务端订阅表不再参与拉取） */
  async unsubscribeRemote(syncUrl, feedUrl) {
    return this.forgetSub(feedUrl);
  }
  /**
   * 直接抓一个订阅地址——**不经过任何"同步服务"**。
   * 支持两种：TLT 的源 JSON（{title, owner, items[]}）和 RSS / Atom（XML）。
   * 这样订阅多少个不同 IP 的源都行，每个源只管自己的地址。
   */
  async fetchFeedRemote(url) {
    const res = await requestUrl({ url, method: "GET", throw: false });
    const text = res.text ?? "";
    if (/^\s*</.test(text)) return this.parseFeedXml(text);
    const data = JSON.parse(text);
    return {
      title: asText(data.title) || this.hostOf(url),
      owner: asText(data.owner),
      items: Array.isArray(data.items) ? data.items : [],
      at: asText(data.updated) || (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  /** RSS / Atom → 统一的消息条目（尽量宽松：取得到就取，取不到就跳过） */
  parseFeedXml(xml) {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const isAtom = !!doc.querySelector("feed");
    const feedEl = doc.querySelector(isAtom ? "feed" : "channel");
    const title = asText(feedEl?.querySelector(isAtom ? ":scope > title" : "title")?.textContent).trim();
    const owner = asText(feedEl?.querySelector(isAtom ? "author > name" : "managingEditor")?.textContent).trim();
    const iso2 = (raw) => {
      const t2 = Date.parse(asText(raw));
      if (Number.isNaN(t2)) return "";
      const d = new Date(t2);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const items = [];
    doc.querySelectorAll(isAtom ? "entry" : "item").forEach((el2) => {
      const t2 = asText(el2.querySelector(isAtom ? "title" : "title")?.textContent).trim();
      if (!t2) return;
      const date = iso2(el2.querySelector(isAtom ? "updated" : "pubDate")?.textContent);
      const link = asText(el2.querySelector(isAtom ? "id" : "guid")?.textContent) || asText(el2.querySelector(isAtom ? "link" : "link")?.textContent);
      const body = asText(el2.querySelector(isAtom ? "summary" : "description")?.textContent).trim();
      items.push({ mid: link || void 0, date, title: t2, kind: "note", body: body || void 0 });
    });
    return { title: title || "\u8BA2\u9605\u6E90", owner, items };
  }
  hostOf(url) {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  }
  /** 从拉取服务同步：把远端消息写进 TLT/feeds/<id>.md（按 mid 去重） */
  /**
   * 我订阅了哪些源。
   * 以前靠服务端的 /pull（那是**全服务器共用的一张订阅表**，别人订的也会回来），
   * 于是"订阅一个源却收到所有人发布的所有源"。现在以本地记录为准：
   * settings.subs（显式订阅过的 URL）＋ 库里已有的远程源（老数据的迁移来源）。
   */
  mySubs() {
    const fromSettings = this.settings.subs || [];
    const fromFiles = this.feeds.map((f) => f.remote).filter((u) => !!u);
    const norm = (u) => {
      try {
        const x = new URL(u);
        return `${x.origin}${x.pathname}?${decodeURIComponent(x.search.replace(/^\?/, ""))}`;
      } catch {
        return u;
      }
    };
    const out = [];
    [...fromSettings, ...fromFiles].forEach((u) => {
      if (u && !out.includes(norm(u))) out.push(norm(u));
    });
    return out;
  }
  /**
   * 把"一个远端源的整份清单"落进本地 feeds/<id>.md（按 mid 去重、服务端没有的就删）。
   * 订阅（首次）与同步（每次）都走这里，保证两条路径行为一致。
   */
  async applyRemoteFeed(feed) {
    let added = 0, updated = 0, removed = 0;
    const items = feed.items ?? [];
    if (!feed.ok) return { added, updated, removed };
    const title = asText(feed.title) || asText(feed.id) || "\u8FDC\u7A0B\u6E90";
    const rawId = title;
    const id = rawId.replace(/[\\/:*?"<>|]/g, "-");
    const owner = asText(feed.owner) || "";
    const url = asText(feed.url);
    const known = this.feeds.find((x) => x.remote && url && x.remote === url);
    const localId = known ? known.id : `\u8FDC\u7A0B-${id}`;
    const path = known ? known.file : normalizePath(`${this.settings.feedsFolder}/\u8FDC\u7A0B-${id}.md`);
    let file = this.asFile(this.app.vault.getAbstractFileByPath(path));
    if (!file && known) {
      file = this.asFile(this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.feedsFolder}/\u8FDC\u7A0B-${id}.md`)));
    }
    if (!file) {
      await this.ensureFolder(this.settings.feedsFolder);
      await this.createSafe(
        path,
        `---
title: ${title}
remote: ${asText(feed.url)}${owner ? `
owner: ${owner}` : ""}
own: false
---

# ${title}

`
      );
      file = this.asFile(this.app.vault.getAbstractFileByPath(path));
      if (!file) return;
    }
    const cur = file ? await this.app.vault.cachedRead(file) : "";
    const alias = /^alias:\s*(.+)$/m.exec(cur)?.[1]?.trim() || "";
    const header = file ? `---
title: ${title}
remote: ${url}${owner ? `
owner: ${owner}` : ""}${alias ? `
alias: ${alias}` : ""}
own: false
---` : "";
    if (header) {
      await this.app.vault.process(file, (text) => {
        const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
        return `${header}

${body.replace(/^\s+/, "")}`;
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
            lines[idx] = lines[idx] + stateField;
            updated++;
          }
          continue;
        }
        const head = `- ${asText(it.date)} ${asText(it.title)}` + (it.kind && it.kind !== "note" ? ` [kind:: ${it.kind}]` : "") + (it.place ? ` [place:: ${it.place}]` : "") + (it.who?.length ? ` [who:: ${it.who.join(", ")}]` : "") + (it.star ? ` [star:: true]` : "") + (it.until ? ` [until:: ${it.until}]` : "") + (it.ended ? ` [ended:: ${it.ended}]` : "") + stateField + ` [mid:: ${mid}]`;
        const body = it.body ? [`  > ${String(it.body).replace(/\n/g, "\n  > ")}`] : [];
        lines.push(head, ...body);
        added++;
      }
      const serverKeys = new Set(items.map((it) => msgKeyOf(asText(it.date), asText(it.title), asText(it.kind) || "note")));
      const keep = [];
      for (let i = 0; i < lines.length; i++) {
        const hasMid = /\[mid::\s*[^\]]+\]/.test(lines[i]);
        const parsed = hasMid ? parseMsgLine(lines[i], localId, []) : null;
        if (!parsed || serverKeys.has(msgKeyOf(parsed.date, parsed.title, parsed.kind))) {
          keep.push(lines[i]);
          continue;
        }
        while (i + 1 < lines.length && /^\s{2,}>/.test(lines[i + 1])) i++;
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
  async syncSubscriptions(onlyRemote) {
    let mine = this.mySubs();
    if (onlyRemote) mine = mine.filter((u) => u === onlyRemote);
    const failed = [];
    let added = 0, updated = 0, removed = 0;
    for (const url of mine) {
      try {
        const remote = await this.fetchFeedRemote(url);
        const r = await this.applyRemoteFeed({
          url,
          ok: true,
          title: remote.title,
          owner: remote.owner,
          items: remote.items,
          fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
        added += r.added;
        updated += r.updated;
        removed += r.removed;
      } catch {
        failed.push(url);
      }
    }
    return { added, updated, removed, failed, at: (/* @__PURE__ */ new Date()).toISOString() };
  }
  /** 兼容旧名字：内部就是同步订阅 */
  async pullFromHub(_syncUrl, onlyRemote) {
    return this.syncSubscriptions(onlyRemote);
  }
  /* ---------------- 派生 ---------------- */
  allTasks() {
    return [...this.tasks, ...this.logs];
  }
  projects() {
    return Array.from(new Set(this.tasks.map((t2) => t2.project))).sort();
  }
  milestones(project) {
    const map = /* @__PURE__ */ new Map();
    for (const [proj, names] of this.projectSections) {
      if (project && proj !== project) continue;
      for (const n of names) map.set(`${proj}::${n}`, []);
    }
    for (const t2 of this.tasks) {
      if (project && t2.project !== project) continue;
      if (!t2.milestone) continue;
      const k = `${t2.project}::${t2.milestone}`;
      map.set(k, [...map.get(k) || [], t2]);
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
  milestoneDone(m) {
    return m.meta?.done === true;
  }
  /** 任务都勾完了、但还没标完成：前端拿这个来提醒一句 */
  milestoneTasksAllDone(m) {
    return m.tasks.length > 0 && m.tasks.every((t2) => t2.done);
  }
  /**
   * 显式标完成 / 退回进行中。两个方向都落成**显式字段**：
   *  完成   → `[ms:: 🌕] [ms-done:: 日期]`
   *  进行中 → `[ms:: 🌙]`（只有 🌙 才盖得住"任务全勾完"这个派生结论）
   */
  async setMilestoneDone(project, name, done) {
    const file = await this.fileByPath(`${this.settings.tasksFolder}/${project}.md`);
    if (!file) return false;
    const today = todayISO();
    await this.app.vault.process(file, (data) => {
      const lines = data.split(/\r?\n/);
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const head = lines.findIndex((l) => new RegExp(`^##\\s+${esc}\\s*$`).test(l));
      if (head < 0) return data;
      let end = lines.length;
      for (let i = head + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) {
        end = i;
        break;
      }
      const metaIdx = lines.findIndex((l, i) => i > head && i < end && /\[ms::|\[ms-done::/.test(l));
      if (done) {
        const line = `[ms:: \u{1F315}] [ms-done:: ${today}]`;
        if (metaIdx >= 0) {
          const keep = lines[metaIdx].replace(/\[ms::\s*[^\]]*\]/g, "").replace(/\[ms-done::\s*[^\]]*\]/g, "").trim();
          lines[metaIdx] = keep ? `${keep} ${line}` : line;
        } else {
          lines.splice(head + 1, 0, line);
        }
      } else {
        const keep = metaIdx >= 0 ? lines[metaIdx].replace(/\[ms::\s*[^\]]*\]/g, "").replace(/\[ms-done::\s*[^\]]*\]/g, "").trim() : "";
        const line = keep ? `${keep} [ms:: \u{1F319}]` : "[ms:: \u{1F319}]";
        if (metaIdx >= 0) lines[metaIdx] = line;
        else lines.splice(head + 1, 0, line);
      }
      return lines.join("\n");
    });
    await this.appendEvent({ kind: done ? "ms.done" : "ms.reopen", project, milestone: name });
    return true;
  }
  monthTasks(ref = /* @__PURE__ */ new Date()) {
    const { start, end } = monthBounds(ref);
    const live = this.tasks.filter((t2) => t2.kind === "task");
    const inM = (d) => !!d && d >= start && d <= end;
    return {
      late: live.filter((t2) => !t2.done && inM(t2.due) && t2.due < todayISO()),
      todo: live.filter((t2) => !t2.done && inM(t2.due) && t2.due >= todayISO()),
      done: live.filter((t2) => t2.done && inM(t2.due)),
      pending: live.filter((t2) => !t2.done && !t2.due)
    };
  }
};

// src/i18n.ts
var EN = {
  /* ---------- 通用 ---------- */
  "\u53D6\u6D88": "Cancel",
  "\u4FDD\u5B58": "Save",
  "\u5220\u9664": "Delete",
  "\u521B\u5EFA": "Create",
  "\u53D1\u5E03": "Publish",
  "\u786E\u5B9A": "OK",
  "\u672A\u77E5\u9519\u8BEF": "Unknown error",
  "\u6709 {n} \u6761\u662F\u90A3\u5929\u5230\u671F\u3001\u4E4B\u540E\u624D\u52FE\u6389\u7684\uFF08\u884C\u91CC\u5199\u4E86\u5B9E\u9645\u5B8C\u6210\u65E5\u671F\uFF09\u3002": "{n} rows were due that day but ticked later (the real completion date is shown).",
  "\u9971\u548C\u4EBA\u5458": "People at capacity",
  "\u7A7A\u95F2\u4EBA\u5458": "People with room",
  "\u6309\u622A\u6B62\u65E5\u5F52\u5165": "filed by due date",
  "\u5E26\u300C\u6309\u622A\u6B62\u65E5\u5F52\u5165\u300D\u7684\u51E0\u6761\uFF1A\u5B8C\u6210\u65F6\u95F4\u4ECE 0.9.0 \u624D\u5F00\u59CB\u8BB0\uFF0C\u65E9\u4E8E\u5B83\u7684\u6309\u622A\u6B62\u65E5\u7B97\u3002": "Rows marked \u201Cfiled by due date\u201D come from tasks completed before 0.9.0, when completion dates weren't recorded yet.",
  "\u670D\u52A1\u7AEF\u90A3\u6761\u8FD8\u6CA1\u5220\u6389\uFF08\u670D\u52A1\u8FDE\u4E0D\u4E0A\uFF09\uFF1A\u8BA2\u9605\u8FC7\u7684\u4EBA\u6682\u65F6\u8FD8\u80FD\u62C9\u5230\u65E7\u5185\u5BB9\uFF0C\u7B49\u8FDE\u4E0A\u540E\u518D\u70B9\u4E00\u6B21\u300C\u53D6\u6D88\u53D1\u5E03\u300D\u5373\u53EF": "The copy on the server is still there (couldn't reach it): subscribers can still pull the old content. Press \u201CUnpublish\u201D once more when it's reachable.",
  "\u5F00\u5C55\u4E2D {a} \xB7 \u5DF2\u5B8C\u6210 {b}": "{a} in progress \xB7 {b} done",
  "{n} \u6761\u4EFB\u52A1\u62C6\u4E86\u5B50\u9879": "{n} tasks have sub-items",
  "\u8FD1\u671F\u5B8C\u6210\uFF087 \u5929\uFF09": "Done recently (7 days)",
  "\u6700\u8FD1\u4E00\u6761\uFF1A{t}": "Latest: {t}",
  "\u8FD9 7 \u5929\u8FD8\u6CA1\u6709\u5B8C\u6210\u7684": "Nothing finished in these 7 days",
  "\u5220\u9664\u6D88\u606F\u6E90": "Delete feed",
  "\u5220\u6389\u8FD9\u4E2A\u6E90\uFF08\u8FDB\u56DE\u6536\u7AD9\uFF0C\u53EF\u6062\u590D\uFF09\uFF1B\u91CC\u9762\u7684\u6D88\u606F\u4E00\u8D77\u8D70": "Delete this feed (goes to the trash, recoverable); its messages go with it",
  "\u300C{n}\u300D\u91CC\u7684 {c} \u6761\u6D88\u606F\u4F1A\u4E00\u8D77\u8FDB\u56DE\u6536\u7AD9\uFF08\u53EF\u6062\u590D\uFF09\u3002": "The {c} messages in \u201C{n}\u201D go to the trash too (recoverable).",
  "\u53D1\u5E03\u8FC7\u7684\u6E90\u8981\u5148\u300C\u53D6\u6D88\u53D1\u5E03\u300D\uFF0C\u56DE\u5230\u4E2A\u4EBA\u540E\u624D\u80FD\u5220": "Unpublish it first \u2014 once it's back in Personal you can delete it",
  "\u8BA2\u9605\u6765\u7684\u6E90\u8BF7\u7528\u300C\u53D6\u6D88\u8BA2\u9605\u300D": "For a subscribed feed use \u201CUnsubscribe\u201D",
  "\u5DF2\u5220\u9664\u6D88\u606F\u6E90\u300C{n}\u300D\uFF08\u5728\u56DE\u6536\u7AD9\u91CC\uFF09": "Feed \u201C{n}\u201D deleted (it's in the trash)",
  "\u65B0\u5EFA\u4EBA\u5458": "New person",
  "\u59D3\u540D": "Name",
  "\u59D3\u540D\uFF08\u4F1A\u5EFA\u4E00\u4E2A crew/<\u59D3\u540D>.md\uFF09": "Name (creates crew/<name>.md)",
  "\u7B97\u6CD5\u5DE5\u7A0B\u5E08\uFF08\u53EF\u7559\u7A7A\uFF09": "Algorithm engineer (optional)",
  "\u4EA7\u80FD\u3001\u5728\u5C97\u5929\u6570\u3001\u6280\u80FD\u5728\u751F\u6210\u7684\u6863\u6848\u6587\u4EF6\u91CC\u6539\uFF08\u4EBA\u5458\u9875\u53EF\u6253\u5F00\uFF09\u3002": "Capacity, days and skills are edited in the generated file (open it from the people tab).",
  "\u5148\u5199\u540D\u5B57": "Type a name first",
  "\u300C{n}\u300D\u5DF2\u7ECF\u6709\u6863\u6848\u4E86": "\u201C{n}\u201D already has a profile",
  "\u6CA1\u6709\u300C{n}\u300D\u8FD9\u4E2A\u4EBA\uFF0C\u70B9\u4E0B\u9762\u7684\u300C\uFF0B \u65B0\u5EFA\u4EBA\u5458\u300D\u5EFA\u4E00\u4E2A": "No one named \u201C{n}\u201D \u2014 use \u201C+ New person\u201D below to add them",
  "\u65B0\u5EFA\u6D88\u606F\u6E90": "New feed",
  "\u6E90\u540D\u79F0\uFF08\u4F1A\u5EFA\u4E00\u4E2A feeds/<\u540D\u5B57>.md\uFF0C\u53EA\u6709\u81EA\u5DF1\u770B\uFF09": "Feed name (creates feeds/<name>.md, private to you)",
  "\u6CA1\u5EFA\u6210\uFF1A\u8FD9\u4E2A\u540D\u5B57\u7684\u6E90\u5DF2\u7ECF\u6709\u4E86": "Not created: a feed with that name already exists",
  "\u5DF2\u65B0\u5EFA\u6D88\u606F\u6E90\uFF1A{n}": "Feed created: {n}",
  "\u641C\u540D\u5B57\u6216\u5C97\u4F4D\uFF0C\u6CA1\u6709\u5C31\u56DE\u8F66\u65B0\u5EFA": "Search by name or role \u2014 press Enter to create",
  "\uFF0B \u65B0\u5EFA\u4EBA\u5458": "+ New person",
  "\u5DF2\u65B0\u5EFA\u4EBA\u5458\u300C{n}\u300D\uFF08\u5C97\u4F4D/\u4EA7\u80FD\u53EF\u4EE5\u5728\u4EBA\u5458\u9875\u518D\u6539\uFF09": "Added \u201C{n}\u201D (edit role/capacity on the people tab)",
  "\u300C{n}\u300D\u5DF2\u7ECF\u6709\u6863\u6848\u4E86\uFF0C\u76F4\u63A5\u9009\u5B83\u5C31\u884C": "\u201C{n}\u201D already exists \u2014 just pick it",
  "\u5148\u5728\u641C\u7D22\u6846\u91CC\u6253\u4E0A\u540D\u5B57\uFF0C\u518D\u6309\u56DE\u8F66\u5C31\u80FD\u65B0\u5EFA": "Type a name in the search box, then press Enter to create",
  "\u53F3\u4FA7\u680F\u5F00\u4E0D\u51FA\u6765\uFF0C\u6982\u89C8\u9762\u677F\u5148\u5F00\u5728\u4E3B\u533A\u4E86": "The right sidebar wouldn't open \u2014 the overview panel is in the main area for now",
  "\u6982\u89C8\u9762\u677F\u6CA1\u6253\u5F00\uFF1A\u8FD9\u4E2A\u7A97\u53E3\u53EF\u80FD\u4E0D\u652F\u6301\u5206\u5C4F": "Panel didn't open \u2014 this window may not support splits",
  "\u641C\u7D22\uFF1A{q} \u2715": "Search: {q} \u2715",
  "\u6E05\u6389\u641C\u7D22\u8BCD": "Clear the search",
  "TLT \u6982\u89C8": "TLT overview",
  "\u5F53\u524D\u662F\u5168\u5E93": "Showing every project",
  "TLT \u6982\u89C8\u9762\u677F\uFF08\u53F3\u4FA7\u680F\uFF09": "TLT overview panel (right sidebar)",
  "\u53F3\u4FA7\u680F\u6253\u4E0D\u5F00\uFF0C\u5148\u5728\u53F3\u4FA7\u7559\u4E00\u4E2A\u9762\u677F\u4F4D\u7F6E": "Can't open the right sidebar \u2014 leave a panel slot there first",
  "\u4EBA\u5458\uFF08\u672A\u5B8C\u6210\u4EBA\u5929 / \u4EA7\u80FD\uFF09": "People (open person-days / capacity)",
  "\u70B9\u5F00\u4EBA\u5458\u9875": "Open the people tab",
  "\u8FD8\u6709 {n} \u6761": "{n} more",
  "\u8FD8\u6709 {n} \u4F4D": "{n} more people",
  "\u5DF2\u5B8C\u6210 {a} / \u5171 {b} \u6761": "{a} done of {b}",
  "\u6253\u5F00/\u5173\u95ED TLT \u6982\u89C8\u9762\u677F\uFF08\u53F3\u4FA7\u680F\uFF09": "Open/close the TLT overview panel (right sidebar)",
  "\u8FD9\u4E2A\u9879\u76EE\u662F\u505A\u4EC0\u4E48\u7684\u3001\u4EA4\u4ED8\u4EC0\u4E48\u2026\uFF08\u53EF\u7559\u7A7A\uFF0C\u4E4B\u540E\u4E5F\u80FD\u6539\uFF09": "What this project is for, what it delivers\u2026 (can be left empty and edited later)",
  "\u7F6E\u9876\u9879\u76EE": "Pin project",
  "\u53D6\u6D88\u7F6E\u9876": "Unpin",
  "\u5DF2\u7F6E\u9876": "Pinned",
  "\u5B8C\u6210 {d}": "Done {d}",
  "TLT \u6570\u636E\u8FD8\u6CA1\u5C31\u7EEA\uFF0C\u7A0D\u7B49\u6216\u91CD\u5F00\u8FD9\u7BC7\u7B14\u8BB0": "TLT data isn't ready yet \u2014 wait a moment or reopen this note",
  "TLT: \u65E5\u8BB0\u5757\u6E32\u67D3\u5931\u8D25": "TLT: failed to render a daily block",
  "\u4ECA\u65E5\u5F85\u505A": "Due today",
  "\u4ECA\u5929\u8BA1\u5212\u505A": "Planned for today",
  "\u4ECA\u65E5\u5DF2\u5B8C\u6210": "Done today",
  "\u4ECA\u5929\u5230\u671F": "due today",
  "\u8FD9\u5929\u6CA1\u6709\u5F85\u529E\uFF0C\u4E5F\u6CA1\u6709\u8BB0\u5F55": "Nothing to do and no records on this day",
  "\u65E5\u7A0B\u8BB0\u5F55": "Schedule records",
  "{m} \u4E2A\u91CC\u7A0B\u7891 \xB7 {n} \u6761\u4EFB\u52A1 \xB7 \u5B8C\u6210 {p}%": "{m} milestones \xB7 {n} tasks \xB7 {p}% done",
  "\u8FD9\u4E2A\u9879\u76EE\u662F\u505A\u4EC0\u4E48\u7684\u3001\u4EA4\u4ED8\u4EC0\u4E48\u3001\u6709\u8C01\u5728\u53C2\u4E0E\u2026\uFF08\u5B58\u8FDB\u9879\u76EE\u6587\u4EF6\u7684 frontmatter\uFF1Adesc\uFF09": "What this project is for, what it delivers, who is on it\u2026 (stored as `desc` in the project file's frontmatter)",
  "\u9879\u76EE\u4FE1\u606F": "Project info",
  "\u63CF\u8FF0": "Description",
  "\u9879\u76EE\u4FE1\u606F\uFF08\u540D\u79F0 / \u63CF\u8FF0\uFF09": "Project info (name / description)",
  "\u8FD9\u4E2A\u9879\u76EE\u662F\u505A\u4EC0\u4E48\u7684\u3001\u4EA4\u4ED8\u4EC0\u4E48\u3001\u6709\u8C01\u5728\u53C2\u4E0E\u2026\uFF08\u4F1A\u5199\u8FDB\u9879\u76EE\u6587\u4EF6\u7684 desc\uFF09": "What this project is for, what it delivers, who is on it\u2026 (saved as `desc` in the project file)",
  "\u6539\u540D\u79F0\u4F1A\u8FDE\u6587\u4EF6\u4E00\u8D77\u6539\u540D\uFF0C\u65E5\u5FD7\u91CC\u8BB0\u7684\u300C[proj:: \u65E7\u540D]\u300D\u4E5F\u4F1A\u8DDF\u7740\u6539\u3002": "Renaming also renames the file, and any `[proj:: old name]` in your logs is updated too.",
  "\u6CA1\u4FDD\u5B58\uFF1A\u540D\u5B57\u4E0D\u80FD\u4E3A\u7A7A": "Not saved: the name can't be empty",
  "\u5DF2\u6539\u540D\u4E3A\u300C{n}\u300D{logs}": "Renamed to \u201C{n}\u201D{logs}",
  "\uFF0C{n} \u6761\u65E5\u5FD7\u91CC\u7684\u9879\u76EE\u540D\u4E5F\u6539\u4E86": "; project name updated in {n} log file(s)",
  "\u5DF2\u4FDD\u5B58\u9879\u76EE\u4FE1\u606F": "Project info saved",
  "\u6539\u5DE5\u4F5C\u91CF\u4F1A\u81EA\u52A8\u628A\u622A\u6B62\u6392\u5230\u5F00\u59CB + \u5DE5\u4F5C\u91CF \u5929\uFF08\u624B\u52A8\u6539\u8FC7\u622A\u6B62\u540E\u5C31\u4E0D\u518D\u52A8\uFF09": "Changing the workload moves the due date to start + workload days (stops once you edit the due date yourself)",
  "\u6392\u5E8F": "Sort",
  "\u540D\u79F0": "Name",
  "\u6309\u540D\u79F0": "By name",
  "\u6309\u521B\u5EFA\u65F6\u95F4": "By created",
  "\u6309\u622A\u6B62\u65F6\u95F4": "By due",
  "\u53CD\u5411\u6392\u5217": "Reverse",
  "\u5907\u6CE8\uFF08\u53EF\u7559\u7A7A\uFF1B\u6309\u5929\u6761\u76EE\u5199\u6210 `\u65E5\u671F\uFF1A\u5185\u5BB9`\uFF09": "Note (optional; per-day entries are written as `date: text`)",
  "\u8FD8\u6CA1\u5199\u5185\u5BB9\uFF0C\u70B9\u300C\u7F16\u8F91\u300D\u5199\u70B9\u4EC0\u4E48": "Nothing yet \u2014 click Edit to write",
  "\uFF08\u7A7A\uFF09": "(empty)",
  "\u9884\u89C8": "Preview",
  "\u8FD8\u6CA1\u8BB0\u4F4F\u53D1\u5E03\u670D\u52A1\u5730\u5740\uFF1A\u5728\u300C\u53D1\u5E03\u6D88\u606F\u6E90\u2026\u300D\u91CC\u586B\u4E00\u6B21\uFF08\u6216\u5148\u624B\u52A8\u63A8\u4E00\u6B21\uFF09\uFF0C\u5730\u5740\u5C31\u4F1A\u663E\u793A\u5728\u8FD9\u91CC\u3002": "No publish address remembered yet \u2014 enter it once in the Publish dialog (or push once manually) and the URL will show up here.",
  "\u65F6\u95F4 \u2191": "Time \u2191",
  "\u65F6\u95F4 \u2193": "Time \u2193",
  "{n} \u4E2A\u6E90\u8FD8\u6CA1\u8BB0\u4F4F\u53D1\u5E03\u5730\u5740\uFF1A\u5728\u53F3\u680F\u624B\u52A8\u63A8\u4E00\u6B21\u5C31\u4F1A\u8BB0\u4F4F": "{n} feed(s) have no publish address yet \u2014 push once from the right panel and it will be remembered",
  "\u8FDE\u4E0D\u4E0A": "unreachable",
  "\u6B63\u5E38": "OK",
  "\u53D1\u5E03\u670D\u52A1 {u}\uFF1A{s}": "Publish service {u}: {s}",
  "\u8FD8\u6CA1\u6709\u53D1\u5E03\u8FC7\uFF1A\u5730\u5740\u5728\u300C\u53D1\u5E03\u6D88\u606F\u6E90\u2026\u300D\u5F39\u7A97\u91CC\u586B\u4E00\u6B21\u5C31\u8BB0\u4F4F\u4E86": "Nothing published yet \u2014 the address is remembered once you enter it in the Publish dialog",
  "\u53D1\u5E03\u5230": "Published to",
  "\u586B\u4E00\u4E0B\u53D1\u5E03\u670D\u52A1\u5730\u5740\uFF08\u4F8B\u5982 http://192.168.1.10:8787\uFF09": "Enter the publish service address (e.g. http://192.168.1.10:8787)",
  "http://192.168.1.10:8787\uFF08\u586B\u4E00\u6B21\u5C31\u8BB0\u4F4F\uFF09": "http://192.168.1.10:8787 (remembered after the first time)",
  "\u53D1\u5E03\u670D\u52A1": "Publish service",
  "\u8BA2\u9605\u5730\u5740\uFF08\u5BF9\u65B9\u7ED9\u7684\u5B8C\u6574\u5730\u5740\uFF0C\u4F8B\u5982 http://192.168.1.10:8787/feed?id=\u2026\uFF09": "Subscription URL (the full address you were given, e.g. http://192.168.1.10:8787/feed?id=\u2026)",
  "\u540C\u6B65\u5931\u8D25\uFF08\u670D\u52A1\u8FDE\u4E0D\u4E0A\uFF1F\uFF09\uFF1A{e}": "Sync failed (service unreachable?): {e}",
  "\u5DF2\u540C\u6B65\u300C{n}\u300D\uFF1A\u65B0\u589E {a} \xB7 \u66F4\u65B0 {b}": "Synced \u201C{n}\u201D: +{a} new \xB7 {b} updated",
  "\u540C\u6B65\u4E2D\u2026": "Syncing\u2026",
  "\u7ACB\u5373\u540C\u6B65": "Sync now",
  "\u5DF2\u5199\u8FDB {d} \u7684\u5907\u6CE8": "Saved the note for {d}",
  "\u5DF2\u6E05\u7A7A {d} \u7684\u5907\u6CE8": "Cleared the note for {d}",
  "\u6E05\u7A7A\u8FD9\u5929": "Clear this day",
  "\u4ECA\u5929\u8981\u5E26\u4EC0\u4E48 / \u627E\u8C01 / \u6CE8\u610F\u4EC0\u4E48\u2026": "What to bring / who to meet / what to watch out for\u2026",
  "\u8BB0\u5728\u8FD9\u4E00\u5929\u540D\u4E0B\uFF1A\u652F\u6301 [[\u53CC\u94FE]] \u4E0E markdown\uFF0C\u53EF\u5199\u591A\u884C\u3002\u6E05\u7A7A\uFF1D\u5220\u6389\u8FD9\u4E00\u5929\u7684\u5907\u6CE8\u3002": "Saved under this day: [[links]] and markdown work, multi-line is fine. Clearing it removes this day's note.",
  "\u5907\u6CE8 \xB7 {d}": "Note \xB7 {d}",
  "\u5907\u6CE8\uFF08\u53EF\u7559\u7A7A\uFF0C\u652F\u6301 [[\u53CC\u94FE]] \u4E0E markdown\uFF1B\u6309\u5929\u6761\u76EE\u5199\u6210 `\u65E5\u671F\uFF1A\u5185\u5BB9`\uFF09": "Note (optional; [[links]] and markdown supported; per-day entries are written as `date: text`)",
  "\u4ECA\u5929\u7684\u5907\u6CE8": "Today's note",
  "\u5199\u5907\u6CE8\u2026": "Write a note\u2026",
  "\u5F00\u5C55\u4E2D\u7684\uFF08\u8DE8\u5929\u4EFB\u52A1\u6BCF\u5929\u90FD\u7B97\uFF09": "In progress (multiday ones every day)",
  "\u8DE8\u5929\u4EFB\u52A1\u6BCF\u5929\u90FD\u7B97": "Multi-day tasks every day",
  "\u4ECA\u5929\u622A\u6B62\u7684\uFF08\u9ED8\u8BA4\uFF09": "Due today (default)",
  "\u53EA\u6309\u622A\u6B62\u65E5\uFF08\u9ED8\u8BA4\uFF09": "Due date only (default)",
  "\u65E5\u89C6\u56FE\u53F3\u4FA7\u90A3\u4E2A\u6E05\u5355\u7684\u53E3\u5F84\u3002\u9ED8\u8BA4\u53EA\u770B\u622A\u6B62\u65E5\uFF1B\u6362\u6210\u300C\u8DE8\u5929\u4EFB\u52A1\u6BCF\u5929\u51FA\u73B0\u300D\u540E\uFF0C\u{1F6EB} \u5F00\u59CB\u65E5\u5230 \u{1F4C5} \u622A\u6B62\u65E5\u4E4B\u95F4\u7684\u6BCF\u4E00\u5929\u90FD\u4F1A\u5217\u51FA\u5B83\u3002": "How the list on the right of the day view is built. Default: due date only. With multi-day tasks, a task shows on every day between its \u{1F6EB} start and \u{1F4C5} due.",
  "\u300C\u70B9\u4E00\u4E0B\u6392\u8FDB\u65F6\u95F4\u8868\u300D\u5217\u54EA\u4E9B\u4EFB\u52A1": 'Which tasks the "click to schedule" list offers',
  "\u53EA\u5F71\u54CD\u65E5\u5386\u65E5\u7A0B\u600E\u4E48\u663E\u793A\uFF0C\u548C\u4E0A\u9762\u7684\u7EDF\u8BA1\u53E3\u5F84\uFF08\u5360\u6BD4\u5468\u671F\u3001\u9971\u548C\u5EA6\uFF09\u4E0D\u662F\u4E00\u56DE\u4E8B\u3002": "Only affects how the calendar shows things; it has nothing to do with the workload period / saturation settings below.",
  "\u65E5\u5386\u65E5\u89C6\u56FE\u53F3\u4FA7\u90A3\u4E2A\u6E05\u5355\uFF08\u6807\u9898\u300C\u8FD9\u5929\u8981\u505A\u7684\u300D\uFF09\u7684\u53E3\u5F84\u3002\u300C\u4ECA\u5929\u622A\u6B62\u7684\u300D= \u53EA\u5217 \u{1F4C5} \u662F\u8FD9\u5929\u3001\u8FD8\u6CA1\u6392\u65F6\u95F4\u7684\uFF1B\u300C\u5F00\u5C55\u4E2D\u7684\u300D= \u53E6\u5916\u628A \u{1F6EB} \u5F00\u59CB\u65E5\u5230 \u{1F4C5} \u622A\u6B62\u65E5\u4E4B\u95F4\u7684\u8DE8\u5929\u4EFB\u52A1\uFF0C\u5728\u533A\u95F4\u5185\u6BCF\u4E00\u5929\u90FD\u5217\u51FA\u6765\u3002": `Scope of the list on the right of the day view (titled "Things for this day"). "Due today" = only tasks whose \u{1F4C5} is this day and that aren't scheduled yet; "In progress" = also list multiday tasks (\u{1F6EB} start \u2192 \u{1F4C5} due) on every day in between.`,
  "\u300C\u8FD9\u5929\u8981\u505A\u7684\u300D\u600E\u4E48\u6536\u4EFB\u52A1": "How the day view gathers tasks",
  "\u7EB5\u8F74\uFF1D\u9879\u76EE\uFF0C\u6A2A\u8F74\uFF1D\u5929\uFF1B\u5B9E\u7EBF\u957F\u6761\uFF1D\u8DE8\u5929\u4EFB\u52A1\uFF08\u{1F6EB} \u5F00\u59CB\u65E5 \u2192 \u{1F4C5} \u622A\u6B62\u65E5\uFF09\uFF0C\u5706\u70B9\uFF1D\u53EA\u5199\u4E86\u622A\u6B62\u65E5\u7684\u4EFB\u52A1\uFF1B\u70B9\u4E00\u4E0B\u5F00\u4EFB\u52A1\u8BE6\u60C5\u3002\u7A97\u53E3\uFF1D\u4ECA\u5929\u524D\u540E {a} \u5929\u3002": "Y axis = project, X axis = days; a solid bar = a multi-day task (\u{1F6EB} start \u2192 \u{1F4C5} due), a dot = due-only task; click to open the task. Window = {a} days around today.",
  "\u56DE\u8F66\u4FDD\u5B58\uFF0CEsc \u53D6\u6D88": "Enter to save, Esc to cancel",
  "\u5199\u4E2A \u{1F6EB} \u5F00\u59CB\u65E5\u5C31\u753B\u6210\u8DE8\u5929\u7684\u6761": "add a \u{1F6EB} start date to draw it as a span",
  "\u53EA\u6709\u622A\u6B62\u65E5": "due date only",
  "\u70B9\u4E00\u4E0B\u6539\u6587\u5B57": "Click to edit",
  "\u7EB5\u8F74\uFF1D\u9879\u76EE\uFF0C\u6A2A\u8F74\uFF1D\u5929\uFF08\u4E00\u5929\u4E00\u683C\uFF0C\u6700\u591A\u770B {a} \u5929\uFF09\uFF1B\u70B9\u4E00\u6761\u5F00\u4EFB\u52A1\u8BE6\u60C5\u3002": "Y axis = project, X axis = days (one cell per day, up to {a} days); click a bar to open the task.",
  "\u8FD8\u6CA1\u6709\u5E26\u65E5\u671F\u7684\u4EFB\u52A1\uFF1A\u7ED9\u4EFB\u52A1\u5199\u4E0A \u{1F6EB}\uFF08\u5F00\u59CB\uFF09/ \u{1F4C5}\uFF08\u622A\u6B62\uFF09\u5C31\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\u3002": "No tasks with dates yet \u2014 add \u{1F6EB} (start) / \u{1F4C5} (due) and they show up here.",
  "\u65E0\u622A\u6B62": "no due",
  "\u672A\u5F52\u9879\u76EE": "No project",
  "\u6CF3\u9053": "Swimlanes",
  "{a} \u903E\u671F / {b} \u8981\u505A / {c} \u5DF2\u5B8C\u6210 / {d} \u672A\u5206\u914D\u91CC\u7A0B\u7891 / {e} \u5F85\u6392\u671F": "{a} overdue / {b} to do / {c} done / {d} no milestone / {e} unscheduled",
  "{a} \u903E\u671F / {b} \u8FDB\u884C\u4E2D": "{a} overdue / {b} in progress",
  "\u6253\u5F00\u6D88\u606F": "Open messages",
  "\u6253\u5F00\u9879\u76EE\u4E0E\u5217\u8868": "Open projects & lists",
  "\u9879\u76EE\u4E0E\u5217\u8868": "Projects & lists",
  "{l} \xB7 {a} \u903E\u671F / {b} \u8FDB\u884C\u4E2D": "{l} \xB7 {a} overdue / {b} in progress",
  "\u8FD8\u6709 {n} \u6761\uFF0C\u518D\u6253\u51E0\u4E2A\u5B57\u7F29\u5C0F\u8303\u56F4": "{n} more \u2014 type a bit more to narrow it down",
  "\u6CA1\u6709\u5339\u914D\u7684\u65E5\u7A0B": "No matching schedule",
  "\u5F52\u5C5E": "Ownership",
  "\u672C\u6708\u5230\u671F": "Due this month",
  "\u8FD8\u6CA1\u6709\u5F52\u5C5E\u7684\u4EFB\u52A1\uFF08\u6CA1\u5199 [scope::]\uFF0C\u65E7\u4EFB\u52A1\u89C1 tools/backfill-scope.mjs\uFF09": "Tasks with no ownership yet (no [scope::] field; old data: tools/backfill-scope.mjs)",
  "\u53EA\u770B\u663E\u5F0F\u5199\u4E86 [scope:: \u4E2A\u4EBA] \u7684\u4EFB\u52A1": "Only tasks explicitly marked as personal through the [scope::] field",
  "\u53EA\u770B\u663E\u5F0F\u5199\u4E86 [scope:: \u5DE5\u4F5C] \u7684\u4EFB\u52A1": "Only tasks explicitly marked as work through the [scope::] field",
  "\u672A\u6807\u6CE8": "Unassigned",
  "{l} \xB7 {a} \u903E\u671F / {b} \u8981\u505A / {c} \u5DF2\u5B8C\u6210 / {d} \u672A\u5206\u914D\u91CC\u7A0B\u7891 / {e} \u5F85\u6392\u671F": "{l} \xB7 {a} overdue / {b} to do / {c} done / {d} no milestone / {e} unscheduled",
  "\u53EA\u770B\u6807\u4E86 [scope:: \u4E2A\u4EBA] \u7684\u4EFB\u52A1": "Only tasks marked with the [scope:: personal] field",
  "\u6CA1\u6807 [scope:: \u4E2A\u4EBA] \u7684\u90FD\u7B97\u5DE5\u4F5C\u2014\u2014\u5E93\u91CC\u5927\u90E8\u5206\u4EFB\u52A1\u90FD\u662F\u8FD9\u4E00\u7C7B\uFF0C\u6240\u4EE5\u7B5B\u5B8C\u770B\u7740\u53D8\u5316\u4E0D\u5927": "Anything without a [scope:: personal] field counts as work \u2014 most tasks fall here, so the filtered list barely changes",
  "\u672A\u5206\u914D\u91CC\u7A0B\u7891": "No milestone",
  "\u7F16\u8F91\u91CC\u7A0B\u7891": "Edit milestone",
  "\u7F16\u8F91\u91CC\u7A0B\u7891\u2026": "Edit milestone\u2026",
  "\u6CA1\u6539\u6210\uFF1A\u540C\u540D\u5DF2\u5B58\u5728\uFF0C\u6216\u539F\u6765\u7684\u5C0F\u8282\u5DF2\u4E0D\u5728": "Not renamed: the name already exists, or the section is gone",
  "\u540D\u5B57\u4E0D\u80FD\u662F\u7A7A\u7684": "Name cannot be empty",
  "\u5DF2\u5220\u9664\u91CC\u7A0B\u7891\uFF0C{c} \u6761\u4EFB\u52A1\u5DF2\u53D8\u6210\u300C\u4E0D\u5F52\u91CC\u7A0B\u7891\u300D": "Milestone deleted; {c} task(s) are now \u201Cno milestone\u201D",
  "\u6CA1\u5220\u6210\uFF1A\u6CA1\u627E\u5230\u8FD9\u4E2A\u91CC\u7A0B\u7891\u6240\u5728\u7684\u5C0F\u8282": "Not deleted: could not find that milestone's section",
  "\u53EA\u5220\u300C{n}\u300D\u8FD9\u4E00\u8282\uFF1B\u91CC\u9762\u7684 {c} \u6761\u4EFB\u52A1\u4E00\u4E2A\u90FD\u4E0D\u4F1A\u5220\uFF0C\n\u5B83\u4EEC\u4F1A\u53D8\u6210\u300C\u4E0D\u5F52\u91CC\u7A0B\u7891\u300D\uFF08\u7559\u5728\u540C\u4E00\u4E2A\u9879\u76EE\u6587\u4EF6\u91CC\uFF09\u3002": "Only the \u201C{n}\u201D section is removed; none of its {c} task(s) are deleted \u2014\nthey become \u201Cno milestone\u201D (kept in the same project file).",
  "\u5220\u9664\u91CC\u7A0B\u7891\uFF1A{n}": "Delete milestone: {n}",
  "\u5220\u9664\u91CC\u7A0B\u7891": "Delete milestone",
  "{p} \xB7 {a}/{b} \u6761\u4EFB\u52A1\u5B8C\u6210": "{p} \xB7 {a}/{b} tasks done",
  "\u53EF\u6807\u5B8C\u6210": "Ready to mark done",
  "\u5DF2\u6807\u4E3A\u5B8C\u6210\uFF1A{n}\uFF08\u91CC\u9762\u8FD8\u6709 {m} \u6761\u4EFB\u52A1\u6CA1\u52FE\u5B8C\uFF0C\u53EA\u662F\u63D0\u9192\uFF0C\u4E0D\u6539\u5B83\u4EEC\uFF09": "Marked as done: {n} ({m} task(s) inside are still unchecked \u2014 a reminder only, nothing changed for them)",
  "\u6CA1\u6539\u6210\u529F\uFF1A\u6CA1\u627E\u5230\u8FD9\u4E2A\u91CC\u7A0B\u7891\u6240\u5728\u7684\u5C0F\u8282": "Nothing changed: could not find the section for this milestone",
  "\u8FD9\u6761\u662F\u624B\u52A8\u6807\u7684\u5B8C\u6210\uFF0C\u91CC\u9762\u8FD8\u6709 {n} \u6761\u4EFB\u52A1\u6CA1\u52FE\u5B8C": "This was marked done by hand, but {n} task(s) inside are still unchecked",
  "\u5DF2\u6807\u4E3A\u5B8C\u6210\uFF1A{n}": "Marked as done: {n}",
  "\u5DF2\u9000\u56DE\u8FDB\u884C\u4E2D\uFF1A{n}": "Back to in progress: {n}",
  "\u6807\u8BB0\u4E3A\u8FDB\u884C\u4E2D": "Mark as in progress",
  "\u6807\u4E3A\u5DF2\u5B8C\u6210": "Mark as done",
  "\uFF0B \u65B0\u5EFA\u91CC\u7A0B\u7891": "+ Milestone",
  "\u5220\u9664\u6CA1\u6210\u529F\uFF0C\u770B\u770B\u63A7\u5236\u53F0\u91CC\u7684\u62A5\u9519": "Delete failed \u2014 check the console for the error",
  "\u5468\u65E5": "Sunday",
  "\u5468\u4E00": "Monday",
  "\u65E5\u5386\u7684\u5468 / \u6708 / \u5E74\u89C6\u56FE\u4EE5\u6B64\u4E3A\u51C6\uFF08\u9ED8\u8BA4\u5468\u4E00\uFF09\u3002": "Used by the calendar's week / month / year views (Monday by default).",
  "\u6BCF\u5468\u4ECE\u54EA\u5929\u5F00\u59CB": "Week starts on",
  "\u8BB0\u5F55\u5DF2\u632A\u5230 {d}": "Entry moved to {d}",
  "\u5DF2\u632A\u5230 {d} {a}\u2013{b}": "Moved to {d} {a}\u2013{b}",
  "5 \u6761\u4EE5\u4E0A": "5+",
  "3\u20134 \u6761": "3\u20134",
  "1\u20132 \u6761": "1\u20132",
  "\u6DE1\uFF1D\u6CA1\u6709\u65E5\u7A0B\uFF0C\u8D8A\u6DF1\u8D8A\u5FD9\uFF1A": "Faint = free, darker = busier:",
  "+{n} \u4E2A": "+{n} more",
  "\u5168\u5929": "all day",
  "\u6CA1\u6709\u65E5\u7A0B": "no events",
  "{n} \u6761\u65E5\u7A0B": "{n} events",
  "\u5230 {m} \u6708 {d} \u65E5\uFF08\u7B2C {w} \u5468\uFF09": "to {m}/{d} (week {w})",
  "\u5E74": "Year",
  "\u6708": "Month",
  "\u5468": "Week",
  "\u6CA1\u6392\u8FDB\u65F6\u95F4\u8868": "not scheduled",
  "\u6392\u671F": "Scheduled",
  "\u8865\u6539": "Fix date",
  "\u5DF2\u5220\u9664\uFF08\u4E0B\u6B21\u63A8\u9001\u65F6\u540C\u6B65\uFF09": "Deleted (will sync on the next push)",
  "\u5DF2\u5220\u9664\uFF0C\u5E76\u5DF2\u63A8\u9001\u5230\u53D1\u5E03\u670D\u52A1": "Deleted, and pushed to the publish service",
  "\u6CA1\u627E\u5230\u8FD9\u6761\u6D88\u606F\uFF0C\u6587\u4EF6\u53EF\u80FD\u521A\u88AB\u6539\u8FC7": "That message could not be found \u2014 the file may have just changed",
  "\u53EA\u5220\u672C\u5730\u6587\u4EF6\u91CC\u7684\u8FD9\u4E00\u6761\uFF08\u542B\u5B83\u7684\u6B63\u6587\uFF09\u3002": "Removes just this entry (and its body) from the local file.",
  "\u5220\u5B8C\u4F1A\u628A\u8FD9\u4EFD\u6700\u65B0\u6E05\u5355\u63A8\u9001\u5230\u53D1\u5E03\u670D\u52A1\uFF0C\u8BA2\u9605\u8005\u4E0B\u6B21\u540C\u6B65\u5C31\u770B\u4E0D\u5230\u5B83\u4E86\u3002": "After deleting, the updated list is pushed to the publish service \u2014 subscribers will stop seeing it on their next sync.",
  "\u5220\u9664\u8FD9\u6761\u6D88\u606F": "Delete this message",
  "\u5168\u90E8\u4EFB\u52A1\u7684\u5B8C\u6210\u60C5\u51B5": "Completion across all tasks",
  "\u5F53\u524D\u9879\u76EE\u7684\u5B8C\u6210\u60C5\u51B5\uFF08\u70B9\u4FA7\u680F\u9876\u90E8\u7684\u9879\u76EE\u540D\u56DE\u5230\u5168\u90E8\uFF09": "Completion of the selected project (click the project name on top to go back to all)",
  "\u5B8C\u6210\u65F6\u95F4\u5DF2\u6539\u4E3A {d}": "Completion date set to {d}",
  "\u5B8C\u6210\u65F6\u95F4\u4E0D\u80FD\u586B\u5230\u672A\u6765": "Completion date cannot be in the future",
  "\u5148\u9009\u4E00\u4E2A\u65E5\u671F": "Pick a date first",
  "\u786E\u8BA4\u4FEE\u6539": "Confirm change",
  "\u60F3\u64A4\u9500\u8FD9\u6B21\u4FEE\u6539\uFF1F\u70B9\u300C\u53D6\u6D88\u300D\u5C31\u884C\uFF0C\u6587\u4EF6\u4E0D\u4F1A\u52A8\u3002": "Changed your mind? Cancel \u2014 the file stays untouched.",
  "\u539F\u6765\u8BB0\u7684\u662F {d}\uFF1B\u8FD9\u91CC\u6539\u7684\u662F\u300C\u5B8C\u6210\u65F6\u95F4\u300D\uFF0C\u4EFB\u52A1\u7684\u5B8C\u6210\u72B6\u6001\u4E0D\u52A8\u3002": "Currently recorded as {d}; this only changes the completion date, not the done state.",
  "\u6539\u5B8C\u6210\u65F6\u95F4": "Fix completion date",
  "\u8865\u6539\u5B8C\u6210\u65F6\u95F4\uFF08\u5FD8\u4E86\u6309\u65F6\u52FE\u9009\u65F6\u7528\uFF09": "Fix the completion date (for when you ticked late)",
  "\u52FE\u9009\u6CA1\u5199\u8FDB\u53BB\uFF0C\u770B\u770B\u63A7\u5236\u53F0\u91CC\u7684\u62A5\u9519": "The tick was not written \u2014 check the console for the error",
  "\u6CA1\u627E\u5230\u8FD9\u6761\u4EFB\u52A1\uFF08\u6587\u4EF6\u53EF\u80FD\u521A\u88AB\u6539\u8FC7\uFF09\uFF0C\u91CD\u5F00\u8FD9\u7BC7\u7B14\u8BB0\u518D\u8BD5\u4E00\u6B21": "That task line could not be found (the file may have just changed) \u2014 reopen this note and try again",
  "\u767E\u5206\u6BD4\uFF1D{w}\u5185\u672A\u5B8C\u6210\u4EFB\u52A1\u7684\u4EBA\u5929 \xF7 \u8BE5\u6708\u53EF\u7528\u4EBA\u5929\u3002\u4EFB\u52A1\u8981\u540C\u65F6\u6EE1\u8DB3\uFF1A\u6D3E\u7ED9\u4E86\u8FD9\u4E2A\u4EBA\u3001\u6709\u622A\u6B62\u65E5\uFF08\u843D\u5728{w}\uFF09\u3001\u586B\u4E86\u5DE5\u4F5C\u91CF\uFF1B\u7F3A\u54EA\u6837\u5361\u7247\u4E0A\u4F1A\u5199\u51FA\u6765\u3002": "Percent = effort of open tasks inside {w} \xF7 that month's available days. A task counts only if assigned to this person, due inside {w}, and effort-filled; whatever is missing is listed on the card.",
  "\u53E3\u5F84\u300C\u5168\u90E8\u300D\uFF1A\u6240\u6709\u672A\u5B8C\u6210\u4EFB\u52A1\u90FD\u7B97\uFF0C\u5206\u6BCD\uFF1D\u4E00\u4E2A\u5B63\u5EA6\u7684\u4EA7\u80FD\uFF08\u6BCF\u4EBA {n} \u4EBA\u5929\uFF09\u3002\u540C\u4E00\u5957\u7B97\u6CD5\uFF1A\u4EFB\u52A1\u8981\u586B\u4E86\u5DE5\u4F5C\u91CF\u624D\u8FDB\u5F97\u53BB\u3002": "Scope \u201CAll\u201D: every open task counts; the denominator is one quarter of capacity ({n} person-days each). Same rule \u2014 only tasks with effort filled in are counted.",
  "\u53BB\u6389\u8FD9\u6761\u5B50\u9879": "Remove this sub-task",
  "\u4E0B\u4E2A\u6708": "Next month",
  "\u53E6\u6709 {n} \u4EBA\u6709\u4EFB\u52A1\u4F46\u6CA1\u586B\u5DE5\u4F5C\u91CF\uFF1A\u8FDB\u4E0D\u4E86\u9971\u548C\u5EA6\u7EDF\u8BA1": "{n} more people have tasks but no effort filled in \u2014 they are left out of saturation",
  "\u672C\u5468\u671F\u6CA1\u6709\u80FD\u7B97\u7684\u5DE5\u4F5C\u91CF\uFF08\u4EFB\u52A1\u6CA1\u622A\u6B62\u65E5\u6216\u6CA1\u586B\u5DE5\u4F5C\u91CF\uFF09": "No countable effort this period (tasks lack a due date or effort)",
  "\u672C\u5468\u671F {k} \u9879": "{k} this period",
  "\u8FD9\u4E2A\u4EBA\u624B\u4E0A\u6CA1\u6709\u672A\u5B8C\u6210\u7684\u4EFB\u52A1": "No open tasks for this person",
  "\u6CA1\u4F30": "no effort",
  "\u6253\u5F00\u4EFB\u52A1\u8BE6\u60C5": "Open task",
  "\u70B9\u51FB\u6253\u5F00\u4EFB\u52A1\u8BE6\u60C5\uFF08\u53EF\u6539\u65E5\u671F / \u8D1F\u8D23\u4EBA / \u5DE5\u4F5C\u91CF / \u5B50\u9879\uFF09": "Click to open the task (dates / owners / effort / steps are editable)",
  "\u767E\u5206\u6BD4\uFF1D\u672C\u5468\u671F\u5185\u672A\u5B8C\u6210\u4EFB\u52A1\u7684\u4EBA\u5929 \xF7 \u53EF\u7528\u4EBA\u5929\u3002\u4EFB\u52A1\u8981\u540C\u65F6\u6EE1\u8DB3\uFF1A\u6D3E\u7ED9\u4E86\u8FD9\u4E2A\u4EBA\u3001\u6709\u622A\u6B62\u65E5\uFF08\u843D\u5728\u672C\u5468\u671F\uFF09\u3001\u586B\u4E86\u5DE5\u4F5C\u91CF\uFF1B\u7F3A\u54EA\u6837\u5361\u7247\u4E0A\u4F1A\u5199\u51FA\u6765\u3002": "Percent = effort of this period's open tasks \xF7 available days. A task counts only if it is assigned to this person, has a due date inside the period, and has an effort estimate \u2014 whatever is missing is listed on the card.",
  "{a} \u9879 \xB7 \u5176\u4E2D {b} \u9879\u6CA1\u586B\u5DE5\u4F5C\u91CF": "{a} items \xB7 {b} without effort",
  "\u672C\u5468\u671F\u4EFB\u52A1": "This period",
  "{n} \u9879\u4E0D\u5728\u672C\u5468\u671F": "{n} outside this period",
  "{n} \u9879\u6CA1\u6392\u671F": "{n} unscheduled",
  "{n} \u9879\u6CA1\u586B\u5DE5\u4F5C\u91CF": "{n} without effort",
  "\u8FD9\u6761\u8BB0\u5F55\u53EB\u4EC0\u4E48": "Name this entry",
  "\u6B63\u6587\u8FD8\u662F\u7A7A\u7684\uFF0C\u70B9\u300C\u7F16\u8F91\u300D\u5199\u70B9\u4EC0\u4E48": "Body is empty \u2014 hit \u201CEdit\u201D to write something",
  "\u53D6\u6D88\u52FE\u9009": "Uncheck",
  "\u52FE\u4E0A": "Check",
  "{l} \xB7 {a} \u903E\u671F / {b} \u6709\u622A\u6B62 / {c} \u6CA1\u622A\u6B62": "{l} \xB7 {a} overdue / {b} with due / {c} without due",
  "\u5B50\u9879 {a}/{b}\uFF08{p}%\uFF09\xB7 \u70B9\u4E00\u4E0B\u5C55\u5F00": "Sub-tasks {a}/{b} ({p}%) \xB7 click to expand",
  "\uFF08\u672A\u586B\uFF0C\u6309\u4ECA\u5929\u7B97\uFF09": "(empty \u2014 counted from today)",
  "\u5F00\u59CB {a} \xB7 \u6CA1\u6709\u622A\u6B62": "Start {a} \xB7 no due",
  "\u5F00\u59CB {a} \xB7 \u622A\u6B62 {b} \xB7 \u4ECA\u5929\u8D70\u4E86 {p}%": "Start {a} \xB7 due {b} \xB7 {p}% through",
  "\u8FDB\u884C\u4E2D \xB7 \u7B2C {n} \u5929": "Running \xB7 day {n}",
  "{n} \u5929\u540E\u5F00\u59CB": "Starts in {n} d",
  "\u903E\u671F {n} \u5929": "{n} days overdue",
  "\u5269 {n} \u5929": "{n} days left",
  "\u5DF2\u903E\u671F": "Overdue",
  "\u8FDB\u884C\u4E2D \xB7 \u6CA1\u622A\u6B62": "In progress \xB7 no due",
  "\u8FDB\u884C\u4E2D \xB7 \u6709\u622A\u6B62": "In progress \xB7 has due",
  "\u6CA1\u622A\u6B62": "no due",
  "\u6709\u622A\u6B62": "due-dated",
  "\u4ECA": "today",
  "\u5B8C\u6210\u8FDB\u5EA6": "Progress",
  "\u6392\u5E8F\uFF08\u53EA\u7BA1\u8FD9\u4E00\u680F\uFF09\uFF1A\u70B9\u5F00\u9009\u53E3\u5F84\uFF0C\u518D\u70B9\u540C\u4E00\u4E2A\u6362\u65B9\u5411": "Sort (this column only): pick a key, pick it again to reverse",
  "\u9879\u76EE\u6392\u5E8F\uFF1A\u540D\u79F0 / \u5B8C\u6210\u8FDB\u5EA6 / \u521B\u5EFA\u65F6\u95F4 / \u622A\u6B62\u65F6\u95F4": "Sort projects: name / progress / created / due",
  "\u6392\u5E8F\uFF1A{label} {dir}": "Sort: {label} {dir}",
  "\u9879\u76EE\u6392\u5E8F\uFF1A\u6309\u540D\u79F0 / \u521B\u5EFA\u65F6\u95F4 / \u622A\u6B62\u65F6\u95F4": "Sort projects: by name / created / due",
  "\u6309\u540D\u79F0 / \u521B\u5EFA\u65F6\u95F4 / \u622A\u6B62\u65F6\u95F4\u6392\uFF1B\u70B9\u540C\u4E00\u4E2A\u6362\u65B9\u5411": "Sort by name / created / due; pick the same one again to reverse",
  "\u8FD8\u6CA1\u6709\u9879\u76EE": "No projects yet",
  "\uFF0B \u65B0\u5EFA\u9879\u76EE": "+ New project",
  "\u5B50\u9879 {a}/{b}\uFF0C\u70B9\u4E00\u4E0B\u5C55\u5F00": "Sub-tasks {a}/{b} \u2014 click to expand",
  "\u52A0\u4E00\u6761\u5B50\u9879\uFF0C\u56DE\u8F66": "Add a sub-task, press Enter",
  "\u5220\u6389\u8FD9\u6761\u5B50\u9879": "Delete this sub-task",
  "\u53EA\u5220\u5B50\u9879\uFF0C\u4EFB\u52A1\u672C\u8EAB\u4E0D\u52A8\u3002": "Only the sub-task goes away; the task itself stays.",
  "\u8FD8\u6709 {n} \u4E2A\u5B50\u9879\u6CA1\u52FE\uFF08\u8FD9\u6B21\u5148\u8BB0\u5B8C\u6210\uFF09": "{n} sub-tasks are still unchecked (will be marked done anyway)",
  "\u6807\u8BB0\u5B8C\u6210\uFF08\u8FDE\u540C\u5B50\u9879\uFF09": "Mark done (with sub-tasks)",
  "\u5B50\u9879": "Sub-tasks",
  "\u65F6\u95F4\u7EBF": "Timeline",
  "\u65E0\u5B50\u9879": "None",
  "\u672A\u8BB0\u5F55": "Not recorded",
  "\u8FD8\u6CA1\u6709\u5B50\u9879\u3002\u52A0\u4E00\u6761\u5C31\u6709\u5173\u952E\u6B65\u9AA4\uFF0C\u4EFB\u52A1\u884C\u4E0A\u4F1A\u51FA\u73B0\u8FDB\u5EA6\u73AF\u3002": "No sub-tasks yet. Add one to track key steps \u2014 a progress ring appears on the task row.",
  "{a}/{b}": "{a}/{b}",
  "\u8BBE\u7F6E\u522B\u540D\uFF08\u53EA\u6539\u4F60\u770B\u5230\u7684\u540D\u79F0\uFF09": "Set an alias (only changes what you see)",
  "\u5DF2\u8BBE\u4E3A\u4F60\u8FD9\u8FB9\u7684\u522B\u540D\u300C{n}\u300D\uFF08\u5BF9\u65B9\u7684\u6E90\u540D\u4E0D\u53D8\uFF09": "Alias set to \u201C{n}\u201D (the publisher's name is unchanged)",
  "\u539F\u540D\uFF1A{n}{owner}": "Original name: {n}{owner}",
  " \xB7 \u6765\u81EA {o}": " \xB7 from {o}",
  "\u5C55\u5F00\u9879\u76EE\u680F": "Show projects",
  "\u6536\u8D77\u9879\u76EE\u680F": "Hide projects",
  "\u5C55\u5F00\u6D88\u606F\u680F": "Show messages",
  "\u6536\u8D77\u6D88\u606F\u680F": "Hide messages",
  "\u62D6\u52A8\u6539\u7ED3\u675F\u65F6\u95F4": "Drag to change the end time",
  "\u5DF2\u6539\u5230 {a}\u2013{b}": "Moved to {a}\u2013{b}",
  "\u8C03\u6574\u65F6\u95F4\u2026": "Adjust time\u2026",
  "\u8C03\u6574\u65F6\u95F4\u6BB5": "Adjust time range",
  "\u683C\u5F0F\u50CF 09:30\u201311:00": "Use a format like 09:30\u201311:00",
  "\u53D6\u6D88\u6392\u671F": "Unschedule",
  "\u5DF2\u53D6\u6D88\u6392\u671F": "Unscheduled",
  "\u7F16\u8F91\u8BB0\u5F55": "Edit entry",
  "\u628A\u8FD9\u884C\u5730\u5740\u53D1\u7ED9\u522B\u4EBA\uFF0C\u5BF9\u65B9\u5728\u300C\u8BA2\u9605\u300D\u91CC\u7C98\u8D34\u5373\u53EF": "Send this address to others; they paste it under Subscribe",
  "\u9009\u4E2D\u590D\u5236\uFF0C\u6216\u70B9\u53F3\u8FB9\u7684\u300C\u590D\u5236\u300D": "Select to copy, or click Copy",
  "\u8BA2\u9605\u5730\u5740\u5DF2\u590D\u5236": "Subscribe URL copied",
  "\u590D\u5236\u5931\u8D25\uFF0C\u5DF2\u5E2E\u4F60\u9009\u4E2D\uFF0C\u6309 \u2318C \u590D\u5236": "Copy failed \u2014 selected it for you, press \u2318C",
  "\u8BA2\u9605\u5730\u5740\u5DF2\u6362\u6210\u65B0\u7684\u77ED ID\uFF1A{id}": "Subscribe URL moved to a new short ID: {id}",
  "\u53D1\u5E03\u8005\u540D\u79F0": "Publisher name",
  "\u8BA2\u9605\u4F60\u6D88\u606F\u6E90\u7684\u4EBA\u4F1A\u770B\u5230\u8FD9\u4E2A\u540D\u5B57\uFF0C\u7528\u6765\u533A\u5206\u540C\u540D\u6E90\u3002\u9ED8\u8BA4\u53D6\u5E93\u540D\u3002": "Subscribers see this name, so same-named feeds stay distinguishable. Defaults to your vault name.",
  "\u8BA2\u9605\u5730\u5740\u5DF2\u751F\u6210\uFF0C\u53EF\u5728\u53F3\u680F\u300C\u590D\u5236\u300D\u540E\u53D1\u7ED9\u522B\u4EBA\uFF1A{u}": "Subscribe URL ready \u2014 copy it from the right panel and send it around: {u}",
  "\u8FD9\u4E2A ID \u5DF2\u88AB\u522B\u4EBA\u5360\u7528": "That ID is taken by another publisher",
  "\u91CD\u547D\u540D\u91CC\u7A0B\u7891": "Rename milestone",
  "\u91CD\u547D\u540D": "Rename",
  "\u6539\u9879\u76EE\u6587\u4EF6\u91CC\u8FD9\u4E2A ## \u5C0F\u8282\u7684\u6807\u9898": "Change the `## heading` in the project file",
  "\u6CA1\u6539\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\u3001\u540C\u540D\u5DF2\u5B58\u5728\uFF0C\u6216\u539F\u6765\u7684\u5C0F\u8282\u5DF2\u4E0D\u5728": "Not renamed: empty name, a milestone with that name exists, or the heading is gone",
  "\u5DF2\u91CD\u547D\u540D\u4E3A\uFF1A{n}": "Renamed to: {n}",
  "\u6536\u8D77": "Collapse",
  "\u5C55\u5F00": "Expand",
  "\u521B\u5EFA\u65F6\u95F4": "Created",
  "\u622A\u6B62\u65F6\u95F4": "Due",
  "\u957F\u671F\u6709\u6548": "No deadline",
  "\u7559\u7A7A = \u957F\u671F\u6709\u6548": "Empty = no deadline",
  "\u7559\u7A7A = \u6CA1\u6709\u56FA\u5B9A\u622A\u6B62\uFF0C\u957F\u671F\u6709\u6548": "Empty = no fixed deadline (stays open)",
  "\u6E05\u9664": "Clear",
  "\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4": "Ended at",
  "\u6062\u590D\u540E\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4\u4F1A\u88AB\u53BB\u6389": "Restoring removes the end date",
  "\u7ED3\u675F\u540E\u4F1A\u81EA\u52A8\u8865\u4E0A\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4": "Ending stamps the end date automatically",
  "\u5DF2\u6062\u590D\u53D1\u5E03\uFF0C\u7ED3\u675F\u65F6\u95F4\u5DF2\u53BB\u6389": "Publishing resumed \u2014 end date removed",
  "\u5DF2\u7ED3\u675F\uFF0C\u5DF2\u8BB0\u4E0B\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4": "Ended \u2014 end date recorded",
  "\u622A\u6B62 {d}": "Due {d}",
  "off": "off",
  "{a} / {b} \u4EBA\u5929": "{a} / {b} person-days",
  "{a} \u4E2A\u5230\u671F \xB7 {b} \u4E2A\u91CC\u7A0B\u7891 \xB7 \u6700\u6324 {c}\uFF08{d} \u4EF6\uFF09": "{a} due \xB7 {b} milestones \xB7 busiest {c} ({d} items)",
  "{a} \u4E2A\u91CC\u7A0B\u7891 \xB7 {b} \u5F00\u5C55\u4E2D \xB7 {c} \u5DF2\u5B8C\u6210": "{a} milestones \xB7 {b} active \xB7 {c} done",
  "{a} \u6761\u4EFB\u52A1 \xB7 {b} \u6761\u8BB0\u5F55 \xB7 {c} \u4F4D\u6210\u5458 \xB7 {d} \u4E2A\u6E90\uFF08{e} \u6761\u6D88\u606F\uFF09\xB7 {f} \u6761\u968F\u624B\u8BB0": "{a} tasks \xB7 {b} entries \xB7 {c} people \xB7 {d} feeds ({e} messages) \xB7 {f} notes",
  "{a} \u6761\u8BB0\u5F55 \xB7 {b} \u672A\u6392": "{a} entries \xB7 {b} unscheduled",
  "{a} \u9879\u672A\u5B8C\u6210 \xB7 {b} \u4E2A\u91CC\u7A0B\u7891\u4EFB\u52A1": "{a} open \xB7 {b} with milestones",
  "{d} \u7684\u6D88\u606F": "Messages on {d}",
  "{k} \xB7 {n} \u4EF6": "{k} \xB7 {n} items",
  "{k} \xB7 {n} \u6761": "{k} \xB7 {n} messages",
  "{l}\u5DF2\u5B8C\u6210": "{l} done",
  "{l}\u8981\u505A": "{l} to do",
  "{l}\u903E\u671F": "{l} overdue",
  "{m} \u6708 {d} \u65E5": "{m}/{d}",
  "{n} \u4EBA \xB7 \u5E73\u5747 {a}% \xB7 {o} \u4EBA\u8D85\u8F7D \xB7 {i} \u4EBA\u504F\u95F2": "{n} people \xB7 avg {a}% \xB7 {o} over \xB7 {i} light",
  "{n} \u6761": "{n}",
  "{n} \u6761\u5F85\u56DE\u770B": "{n} to revisit",
  "{n} \u6761\u968F\u624B\u8BB0": "{n} notes",
  "{n} \u9879\u4EFB\u52A1": "{n} tasks",
  "{p}\u6211 {n}%": "{p} \xB7 me {n}%",
  "\u2026\u8FD8\u6709 {n} \u4E2A": "\u2026and {n} more",
  "\u2318 \u70B9\u53EF\u591A\u9009 \xB7 \u5168\u90E8\u6E90": "\u2318 click to multi-select \xB7 all feeds",
  "\u4E34\u65F6\u5360\u4E86\u8FD9\u5929\u8BB0\u5F55\u7684 {n}%": "Ad hoc fills {n}% of this day",
  "\u4ECE {a} \u642C\u5230 {b}\u3002\u642C\u8FD0\u7528 Obsidian \u81EA\u5DF1\u7684\u6539\u540D\uFF0C\u53CC\u94FE\u4E0D\u4F1A\u65AD\uFF1B\u65E7\u76EE\u5F55\u91CC\u7684\u7A7A\u6587\u4EF6\u5939\u4F1A\u4FDD\u7559\uFF0C\u53EF\u4EE5\u81EA\u5DF1\u5220\u3002": "From {a} to {b}. Files move with Obsidian's own rename, so links stay intact; empty folders in the old location are kept \u2014 delete them if you like.",
  "\u4F1A\u5728 {d}/ \u65B0\u5EFA\u4E00\u4E2A\u6863\u6848\u6587\u4EF6\uFF0Cfrontmatter \u91CC\u586B\u5C97\u4F4D\u4E0E\u4EA7\u80FD\u3002": "Creates a profile file under {d}/; role and capacity go in its frontmatter.",
  "\u540C\u6B65\u5B8C\u6210\uFF1A\u65B0\u589E {n} \u6761": "Sync done: {n} new",
  "\u5DF2\u521B\u5EFA {n} \u7684\u6863\u6848\uFF0C\u70B9\u5361\u7247\u53EF\u67E5\u770B/\u7F16\u8F91": "Profile created for {n} \u2014 click the card to view or edit",
  "\u5DF2\u5220\u9664 {n} \u7684\u6863\u6848": "Deleted the profile for {n}",
  "\u5DF2\u53D6\u6D88\u8BA2\u9605\u300C{n}\u300D": "Unsubscribed \u201C{n}\u201D",
  "\u5DF2\u53D6\u6D88\u8BA2\u9605\u300C{n}\u300D\uFF0C\u672C\u5730\u6587\u4EF6\u5DF2\u8FDB\u56DE\u6536\u7AD9": "Unsubscribed \u201C{n}\u201D \u2014 the local file went to the trash",
  "\u5DF2\u6392\u5165 {a}\u2013{b}": "Scheduled {a}\u2013{b}",
  "\u5DF2\u63A8\u9001 {f} \u4E2A\u6E90\uFF08{n} \u6761\uFF09": "Pushed {f} feeds ({n} messages)",
  "\u5DF2\u63A8\u9001 {n} \u6761": "Pushed {n} messages",
  "\u5DF2\u6539\u540D\u4E3A\u300C{n}\u300D": "Renamed to \u201C{n}\u201D",
  "\u5DF2\u8BA2\u9605\u5E76\u540C\u6B65 {n} \u6761": "Subscribed and synced {n} messages",
  "\u5DF2\u9009 {n} \u4E2A \xB7 \u6E05\u9664": "{n} selected \xB7 clear",
  "\u5DF2\u9009 {n} \u4E2A\u6E90": "{n} feeds selected",
  "\u628A\u300C{n}\u300D\u91CC\u7684\u8349\u7A3F\u53D8\u6210\u4E00\u4E2A\u522B\u4EBA\u80FD\u8BA2\u9605\u7684\u6E90\uFF1B\u53D1\u5E03\u540E\u5B83\u4F1A\u51FA\u73B0\u5728\u300C\u6211\u53D1\u5E03\u7684\u300D\u91CC\u3002": "Turn the drafts in \u201C{n}\u201D into a feed others can subscribe to; once published it shows under Published.",
  "\u65B0\u589E {n} \u6761": "+{n} new",
  "\u6CA1\u6709\u6D88\u606F\u5728\u8FD9\u4E2A\u7A97\u53E3\u91CC": "No messages in this window",
  "\u6E90 {s} \xB7 \u6D88\u606F {m}": "{s} feeds \xB7 {m} messages",
  "\u6E90\u540D\u79F0\uFF1A{n}": "Feed name: {n}",
  "\u73B0\u5728 {t}": "now {t}",
  "\u76EE\u6807\u4F4D\u7F6E\u5DF2\u6709 {n} \u4E2A\u540C\u540D\u6587\u4EF6\uFF1A\u8FD9\u4E9B\u4E0D\u4F1A\u88AB\u8986\u76D6\uFF0C\u4F1A\u7559\u5728\u65E7\u76EE\u5F55\uFF0C\u5176\u4F59\u7167\u5E38\u642C\u3002": "{n} files with the same name already exist at the target: they stay put, everything else moves.",
  "\u7A97\u53E3 {n} \u5929 \xB7 \u6EDA\u8F6E\u7F29\u653E \xB7 \u62D6\u52A8\u5E73\u79FB \xB7 \u53CC\u51FB\u56DE\u5230\u9ED8\u8BA4\uFF08\u524D 3 \u5929\u540E 30 \u5929\uFF09": "Window {n} days \xB7 wheel to zoom \xB7 drag to pan \xB7 double-click to reset (\u22123d / +30d)",
  "\u81EA\u52A8\u540C\u6B65\uFF1A{a} \xB7 \u81EA\u52A8\u63A8\u9001\uFF1A{b}\uFF08\u5728\u8BBE\u7F6E\u91CC\u6539\uFF09": "Auto sync: {a} \xB7 auto push: {b} (change in settings)",
  "\u8BA2\u9605\u5730\u5740\uFF1A{u}": "Subscribe URL: {u}",
  "\uFF08\u5E93\u6839\u76EE\u5F55\uFF09": "(vault root)",
  "\u8BA1\u5212\u5916": "ad hoc",
  "\u5728\u5C97": "On duty",
  "\u53EF\u7528": "Available",
  "\u5DF2\u6392": "Allocated",
  "\u6BCF\u5468 {n} \u5929": "{n} days/week",
  "\u6BCF\u6708 {n} \u4EBA\u5929": "{n} person-days/month",
  "{n} \u4EBA\u5929\uFF08{p}%\uFF09": "{n} person-days ({p}%)",
  "\u6863\u6848\u6587\u4EF6\uFF1A{p}": "Profile file: {p}",
  "\u672A\u6392\u671F": "unscheduled",
  "\u672A\u4F30": "not estimated",
  "\u8FDB\u5EA6": "Progress",
  "{a}/{b}\uFF08{p}%\uFF09": "{a}/{b} ({p}%)",
  "{n} \u5929": "{n} days",
  "\u65B0\u5EFA\u968F\u624B\u8BB0": "New note",
  "\u6536\u5F55": "Save",
  "\u6062\u590D\u53D1\u5E03": "Resume publishing",
  "\u7ED3\u675F\u8FD9\u6761": "End this one",
  "\u628A\u300C{t}\u300D\u653E\u8FDB\u4E00\u4E2A\u65B0\u6E90\uFF0C\u522B\u4EBA\u8BA2\u9605\u8FD9\u4E2A\u6E90\u5C31\u80FD\u6536\u5230\u3002": "Puts \u201C{t}\u201D into a new feed others can subscribe to.",
  "\u6539\u540D\u4F1A\u540C\u65F6\u66F4\u65B0 {n} \u6761\u968F\u624B\u8BB0\u3002": "Renaming updates {n} notes too.",
  "\u5DF2\u5220\u9664\u300C{n}\u300D": "Deleted \u201C{n}\u201D",
  "\u8FC1\u79FB {n} \u4E2A\u6587\u4EF6": "Move {n} files",
  "\u672A\u5F52\u5C5E": "Unfiled",
  "\u5DF2\u7ED3\u675F": "Ended",
  "\u4E2A\u4EBA\u6E90": "Personal feed",
  "\u6211\u53D1\u5E03\u7684\u6E90": "Feed I publish",
  "\u6211\u8BA2\u9605\u7684\u6E90": "Feed I subscribe to",
  "\u6BCF\u6B21 {n} \u5206\u949F": "every {n} min",
  "\u6BCF {n} \u5206\u949F": "every {n} min",
  "\u8FD9\u662F\u4F60\u81EA\u5DF1\u53D1\u5E03\u7684\u6E90\uFF0C\u4E0D\u9700\u8981\u8BA2\u9605": "This is a feed you published yourself \u2014 no need to subscribe",
  "\u5DE5\u4F5C": "Work",
  "\u6211\u53D1\u5E03": "Published",
  "\u5DF2\u53D1\u5E03": "Published",
  "-": "-",
  " \xB7 \u4ECA\u5929": " \xB7 today",
  " \xB7 \u5DF2\u7ED3\u675F": " \xB7 ended",
  " \xB7 \u6BCF\u5468 {n} \u5929": " \xB7 {n} days/week",
  " \u5929": "d",
  "ID \u5C31\u662F\u8BA2\u9605\u5730\u5740\u91CC\u7684 ?id=\uFF0C\u5EFA\u597D\u540E\u522B\u6539\u3002": "The ID is the ?id= in the subscribe URL \u2014 don't change it after creating.",
  "TLT \u76EE\u5F55\u653E\u5728\u8FD9\u91CC\uFF1A\u4E0B\u9762\u516D\u9879\u90FD\u5728\u5B83\u7684 TLT \u5B50\u76EE\u5F55\u4E0B\uFF1B\u7559\u7A7A\u8868\u793A\u653E\u5728\u5E93\u6839\u76EE\u5F55\uFF08\u5373 TLT/\uFF09\u3002\u8F93\u5165\u53EA\u505A\u8BB0\u5F55\uFF08\u6709\u5019\u9009\u53EF Tab/\u70B9\u51FB\u9009\u4E2D\uFF09\uFF0C\u70B9\u300C\u66F4\u65B0\u300D\u624D\u771F\u6B63\u751F\u6548\uFF1A\u91CD\u5EFA\u516D\u9879\u8DEF\u5F84\uFF0C\u5E76\u628A\u65E7\u4F4D\u7F6E\u7684\u6570\u636E\u642C\u8FC7\u53BB\u3002": "Where the TLT folder lives: the six paths below sit under its TLT subfolder; leave empty for the vault root (i.e. TLT/). Typing only records the value (Tab or click a suggestion); click Update to apply \u2014 rebuild the six paths and move existing data.",
  "TLT \u76EE\u5F55\u653E\u5728\u8FD9\u91CC\uFF1A\u4E0B\u9762\u516D\u9879\u90FD\u5728\u5B83\u7684 TLT \u5B50\u76EE\u5F55\u4E0B\uFF1B\u7559\u7A7A\u8868\u793A\u653E\u5728\u5E93\u6839\u76EE\u5F55\uFF08\u5373 TLT/\uFF09\u3002\u8F93\u5165\u53EA\u505A\u8BB0\u5F55\uFF0C\u70B9\u53F3\u8FB9\u7684\u300C\u66F4\u65B0\u300D\u624D\u771F\u6B63\u751F\u6548\uFF08\u91CD\u5EFA\u516D\u9879\u8DEF\u5F84 + \u628A\u6570\u636E\u642C\u8FC7\u53BB\uFF09\u3002": "Where the TLT folder lives: the six paths below sit under its TLT subfolder; leave empty for the vault root (i.e. TLT/). Typing only records it; click Update to apply (rebuild the six paths and move data).",
  "TLT: \u8F7D\u5165\u6570\u636E\u5931\u8D25": "TLT: failed to load data",
  "{l} \xB7 {a} \u903E\u671F / {b} \u8981\u505A / {c} \u5DF2\u5B8C\u6210 / {d} \u5F85\u6392\u671F": "{l} \xB7 {a} overdue / {b} to do / {c} done / {d} unscheduled",
  "{n} \u6761\u8D85\u8FC7\u4E24\u5468\u6CA1\u52A8": "{n} untouched for 2+ weeks",
  "\u2605 \u91CD\u8981": "\u2605 Important",
  "\u2726 \u968F\u624B\u8BB0": "\u2726 Notes",
  "\u3001": ", ",
  "\u300C\u6D4B\u8BD5\u8FDE\u63A5\u300D\u4F1A\u5206\u522B\u8BF7\u6C42\u53D1\u5E03\u670D\u52A1\u7684 /feeds \u4E0E\u62C9\u53D6\u670D\u52A1\u7684 /subscriptions\uFF0C\u53EA\u8BFB\u3001\u4E0D\u6539\u6570\u636E\u3002": "\u201CTest connection\u201D calls /feeds on the publish service and /subscriptions on the sync service \u2014 read-only, no changes.",
  "\u4E00": "Mon",
  "\u4E8C": "Tue",
  "\u4E09": "Wed",
  "\u56DB": "Thu",
  "\u4E94": "Fri",
  "\u516D": "Sat",
  "\u65E5": "Sun",
  "\u4E00\u53E5\u8BDD\u8BB0\u4E0B\u6765": "One line is enough",
  "\u4E0B\u9762\u7684 ID \u5C31\u662F\u522B\u4EBA\u8BA2\u9605\u5730\u5740\u91CC\u7684 ?id=\u3002": "The ID below is the ?id= others use to subscribe.",
  "\u4E0E\u968F\u624B\u8BB0\u4E92\u8F6C": "Convert to/from notes",
  "\u4E2A\u4EBA \xB7 \u53D1\u5E03 \xB7 \u8BA2\u9605": "Personal \xB7 Published \xB7 Subscribed",
  "\u4E34\u65F6": "Ad hoc",
  "\u4E3A\u4EC0\u4E48\u505A / \u600E\u4E48\u9A8C\u8BC1": "Why do it / how to verify",
  "\u4E3A\u4EC0\u4E48\u53D1\u8FD9\u6761\uFF08\u53EF\u7559\u7A7A\uFF09": "Why post this (optional)",
  "\u4EA7\u80FD": "capacity",
  "\u4EBA\u5929": "person-days",
  "\u4ECE\u8FD9\u91CC\u540C\u6B65\u8BA2\u9605\u7684\u6E90\u3002": "Sync the feeds you subscribed to from here.",
  "\u4EFB\u52A1\u6587\u4EF6\u91CC\u7528\u300C## \u91CC\u7A0B\u7891\u540D\u300D\u5206\u8282\uFF0C\u8FD9\u91CC\u5C31\u4F1A\u51FA\u73B0\u91CC\u7A0B\u7891\u3002": "Use `## milestone` headings in a project file and they show up here.",
  "\u4F1A\u8BAE\u5BA4 / \u7EBF\u4E0A / \u53EF\u7559\u7A7A": "Room / online / optional",
  "\u4F4E": "Low",
  "\u4FDD\u5B58\u5E76\u63A8\u9001": "Save & push",
  "\u503C\u5F97\u505A\u7684\u7406\u7531\u3001\u53EF\u80FD\u7684\u9A8C\u8BC1\u65B9\u5F0F\uFF08\u53EF\u4EE5\u7559\u7A7A\uFF09": "Why it's worth doing, how you might validate it (optional)",
  "\u5148\u5199\u4E00\u53E5\u8BDD": "Write one line first",
  "\u5148\u5199\u4EFB\u52A1\u540D": "Task name first",
  "\u5148\u5199\u6807\u9898": "Title first",
  "\u5148\u5199\u6E90 ID": "Feed ID first",
  "\u5148\u5360\u4E2A\u4F4D\u7F6E\uFF1A\u968F\u624B\u8BB0\u91CC\u7684\u8349\u56FE\u3001\u767D\u677F\u3001\u622A\u56FE\u6279\u6CE8\u4F1A\u5728\u8FD9\u91CC\u3002\u8FD8\u6CA1\u6709\u5B9E\u73B0\uFF0C\u6807\u8BB0\u4E3A\u9884\u7559\u3002": "Placeholder: sketches, whiteboards and screenshot notes from your notes will live here. Not built yet.",
  "\u5148\u586B\u8BA2\u9605\u5730\u5740": "Fill in the subscribe URL first",
  "\u5148\u9009\u4E00\u4E2A\u6D88\u606F\u6E90": "Pick a feed first",
  "\u5168\u90E8\u5DE5\u4F5C": "All work",
  "\u5176\u4E2D\u4E34\u65F6": "of which ad hoc",
  "\u5185\u5BB9\uFF1A\u5177\u4F53\u8981\u8BF4\u4EC0\u4E48\uFF08\u53EF\u7559\u7A7A\uFF09": "Body: what to say (optional)",
  "\u5199\u4E00\u4EFD**\u865A\u6784**\u7684\u6837\u4F8B\uFF08\u4EBA\u540D\u548C\u9879\u76EE\u90FD\u662F\u7F16\u7684\uFF09\uFF0C\u65B9\u4FBF\u5148\u770B\u754C\u9762\u3002\u5DF2\u5B58\u5728\u7684\u6587\u4EF6\u4E0D\u8986\u76D6\u3002": "Write a **fictional** sample (names and projects are made up) so you can see the UI. Existing files are never overwritten.",
  "\u521B\u5EFA\u5E76\u653E\u5165": "Create & insert",
  "\u5220\u9664\u6807\u7B7E": "Delete tag",
  "\u5220\u9664\u6863\u6848": "Delete profile",
  "\u5220\u9664\u8FD9\u6761\u8BB0\u5F55": "Delete this entry",
  "\u53D1\u5E03\u5931\u8D25\uFF1A\u540D\u79F0\u7A7A\u7740": "Publish failed: name is empty",
  "\u53D1\u5E03\u6D88\u606F\u6E90": "Publish feed",
  "\u53EA\u6709\u6807\u9898\u5FC5\u586B\uFF1B\u65F6\u95F4\u5730\u70B9\u4EBA\u7269\u8FD9\u4E9B\u7559\u7740\u66F4\u597D\u627E\uFF0C\u4E5F\u53EF\u4EE5\u7A7A\u7740\u3002": "Only the title is required; date, place and people help you find it later \u2014 they can stay empty.",
  "\u540C\u540D\u6863\u6848\u5DF2\u5B58\u5728": "A profile with that name already exists",
  "\u540C\u540D\u6E90\u5DF2\u5B58\u5728\uFF0C\u6362\u4E2A ID": "A feed with that name exists \u2014 pick another ID",
  "\u540C\u6B65\u5931\u8D25\uFF1A": "Sync failed: ",
  "\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A": "Name cannot be empty",
  "\u540D\u79F0\u53D6\u81EA\u8FD9\u4E2A\u6E90\u672C\u8EAB\uFF08\u8981\u6539\u5728\u53F3\u680F \u270E \u6539\uFF0C\u53D1\u5E03/\u53D6\u6D88\u53D1\u5E03\u90FD\u4E0D\u4F1A\u53D8\uFF09\u3002\u8BA2\u9605\u5730\u5740\u7531\u63D2\u4EF6\u81EA\u52A8\u751F\u6210\uFF0C\u4E0D\u7528\u81EA\u5DF1\u8D77 ID\u3002": "The name comes from the feed itself (edit it in the right panel \u270E; publishing won't change it). The subscribe URL is generated \u2014 no ID to invent.",
  "\u5468{w}": "{w}",
  "\u5706\uFF1D\u4EBA\uFF08\u6570\u5B57\u662F\u4ED6\u4EEC\u53D1\u7684\u6D88\u606F\u6570\uFF09\uFF0C\u80F6\u56CA\uFF1D\u6D88\u606F\u6E90\uFF0C\u7C97\u7EC6\u4E0D\u4EE3\u8868\u4EC0\u4E48\u3002\u70B9\u6E90\u53EF\u4EE5\u53EA\u770B\u5B83\u3002": "Circle = person (the number is how many messages they posted), capsule = feed; thickness means nothing. Click a feed to filter by it.",
  "\u5728\u72EC\u7ACB\u9875\u6253\u5F00\u6D88\u606F\u4E2D\u5FC3": "Open the message center in its own tab",
  "\u5907\u6CE8": "Note",
  "\u591A": "more",
  "\u5929": "days",
  "\u59D3\u540D\uFF08= \u6587\u4EF6\u540D\uFF09": "Name (= file name)",
  "\u5B8C\u6210 {a}/{b}": "Done {a}/{b}",
  "\u5C11": "fewer",
  "\u5C97\u4F4D\uFF0C\u9ED8\u8BA4\u300C\u7B97\u6CD5\u5DE5\u7A0B\u5E08\u300D": "Role, defaults to \u201CAlgorithm Engineer\u201D",
  "\u5DE5\u4F5C\u91CF": "Effort",
  "\u5DE6\u680F\u53EF\u591A\u9009\u6E90\u6765\u8FC7\u6EE4\u65F6\u95F4\u7EBF\uFF1B\u8FD9\u91CC\u53EA\u7BA1\u7406\u5F53\u524D\u8FD9\u4E00\u4E2A\u6E90\u3002": "Multi-select feeds on the left to filter the timeline; this panel manages only the current one.",
  "\u5DF2\u4FDD\u5B58": "Saved",
  "\u5DF2\u4FDD\u5B58\uFF0C\u4EFB\u52A1\u5DF2\u79FB\u52A8": "Saved \u2014 task moved",
  "\u5DF2\u5199\u5165\u793A\u4F8B\u6570\u636E\uFF08\u5185\u5BB9\u90FD\u662F\u7F16\u7684\uFF0C\u53EF\u76F4\u63A5\u5220\uFF09": "Sample data written (all made up, safe to delete)",
  "\u5DF2\u5199\u5165\u8BB0\u5F55": "Entry saved",
  "\u5DF2\u5199\u56DE\u4EFB\u52A1\u884C": "Written back to the task line",
  "\u5DF2\u5199\u56DE\u8BB0\u5F55": "Written back to the entry",
  "\u5DF2\u521B\u5EFA\u4EFB\u52A1": "Task created",
  "\u5DF2\u521B\u5EFA\u6D88\u606F": "Message created",
  "\u5DF2\u5220\u9664\u4EFB\u52A1": "Task deleted",
  "\u5DF2\u5220\u9664\u60F3\u6CD5": "Note deleted",
  "\u5DF2\u5220\u9664\u8BB0\u5F55": "Entry deleted",
  "\u5DF2\u6536\u8FDB\u60F3\u6CD5\u6C60": "Added to the idea pool",
  "\u5DF2\u6539\u597D": "Updated",
  "\u5DF2\u7ECF\u8BA2\u9605\u8FC7\u8FD9\u4E2A\u6E90": "You already subscribe to this feed",
  "\u5E76\u56DE\u4E2A\u4EBA\u5931\u8D25\uFF0C\u6E90\u6587\u4EF6\u5DF2\u4FDD\u7559\uFF0C\u7A0D\u540E\u518D\u8BD5": "Couldn't fold back into Personal \u2014 the file is kept, try again later",
  "\u5F53\u524D\u8BFB\u53D6": "Reading",
  "\u5F85\u6392\u671F\uFF08\u672A\u5206\u914D\u65F6\u95F4\uFF09": "Unscheduled",
  "\u601D\u7EF4\u5BFC\u56FE": "Mind map",
  "\u6211": "Me",
  "\u6211\u7684\u65B0\u6E90": "My new feed",
  "\u622A\u56FE\u6279\u6CE8": "Screenshot notes",
  "\u624B\u4E0A": "on hand",
  "\u624B\u7ED8\u8349\u56FE": "Sketches",
  "\u6253\u5F00\u4EFB\u52A1 \u2192": "Open task \u2192",
  "\u6253\u5F00\u6240\u5728\u7B14\u8BB0": "Open note",
  "\u6253\u5F00\u6708\u6587\u4EF6": "Open month file",
  "\u6253\u5F00\u6863\u6848\u6587\u4EF6": "Open profile file",
  "\u6253\u5F00\u6D88\u606F\u4E2D\u5FC3": "Open message center",
  "\u6253\u5F00\u8BE6\u60C5": "Open details",
  "\u6253\u5F00\u91CC\u7A0B\u7891 \u2192": "Open milestone \u2192",
  "\u6253\u5F00\u9879\u76EE\u6587\u4EF6": "Open project file",
  "\u6280\u80FD": "Skills",
  "\u628A\u300C\u6211\u53D1\u5E03\u7684\u6E90\u300D\u63A8\u5230\u8FD9\u91CC\u3002": "Push the feeds you published here.",
  "\u628A\u8FD9\u91CC\u7684\u8349\u7A3F\u53D8\u6210\u4E00\u4E2A\u522B\u4EBA\u80FD\u8BA2\u9605\u7684\u6E90": "Turn a draft here into a feed others can subscribe to",
  "\u62C9\u53D6": "Sync",
  "\u6309\u5F53\u524D\u8BBE\u7F6E\u91CD\u5EFA\u516D\u4E2A\u8DEF\u5F84\uFF0C\u5E76\u628A\u6570\u636E\u642C\u8FC7\u53BB": "Rebuild the six paths and move the data over",
  "\u6309\u5F53\u524D\u8BBE\u7F6E\u91CD\u5EFA\u516D\u4E2A\u8DEF\u5F84\uFF0C\u5E76\u628A\u65E7\u4F4D\u7F6E\u7684\u6570\u636E\u642C\u8FC7\u6765\uFF1B\u76EE\u6807\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u65F6\u624D\u4F1A\u95EE\u4F60\u3002": "Rebuild the six paths and move data from the old location; it only asks when a file with the same name already exists.",
  "\u63A8\u9001\u4E0E\u540C\u6B65": "Push & sync",
  "\u63A8\u9001\u5931\u8D25\uFF1A": "Push failed: ",
  "\u63D2\u4EF6\u53EA\u8BFB\u8FD9\u51E0\u4E2A\u76EE\u5F55\uFF0C\u4E0D\u626B\u5168\u5E93\uFF0C\u4E5F\u4E0D\u548C\u522B\u7684\u4EFB\u52A1\u63D2\u4EF6\u5171\u7528\u6587\u4EF6\u3002\u76EE\u5F55\u4E0D\u5B58\u5728\u4F1A\u81EA\u52A8\u521B\u5EFA\uFF1B\u8DEF\u5F84\u6539\u5B8C\u4F1A\u91CD\u65B0\u626B\u63CF\u4E00\u6B21\uFF0C\u539F\u6765\u7684\u6587\u4EF6\u4E0D\u4F1A\u642C\u4E5F\u4E0D\u4F1A\u5220\u3002": "The plugin only reads these folders \u2014 it never scans the whole vault and doesn't share files with other task plugins. Missing folders are created; changing a path just rescans, nothing is moved or deleted.",
  "\u641C\u540D\u5B57\u6216\u5C97\u4F4D": "Search name or role",
  "\u641C\u7D22": "Search",
  "\u641C\u7D22\u4EBA\u5458": "Search crew",
  "\u641C\u7D22\u4EFB\u52A1": "Search tasks",
  "\u641C\u7D22\u4EFB\u52A1 / \u8BB0\u5F55": "Search tasks / entries",
  "\u641C\u7D22\u6D88\u606F": "Search messages",
  "\u641C\u7D22\u91CC\u7A0B\u7891": "Search milestones",
  "\u641C\u7D22\u968F\u624B\u8BB0": "Search notes",
  "\u6539\u6E90\u540D\u79F0": "Rename feed",
  "\u65B0\u5EFA\u6807\u7B7E": "New tag",
  "\u65B0\u5EFA\u91CC\u7A0B\u7891 / \u5F52\u6863\u9879\u76EE": "New milestone / archive project",
  "\u65B0\u6807\u7B7E": "New tag",
  "\u65B0\u6D88\u606F\u9ED8\u8BA4\u8FDB\u8FD9\u91CC\uFF0C\u53EA\u6709\u81EA\u5DF1\u770B\u3002\u8981\u628A\u6574\u4EFD\u6E90\u53D1\u51FA\u53BB\uFF0C\u7528\u4E0A\u9762\u7684\u300C\u53D1\u5E03\u6D88\u606F\u6E90\u2026\u300D\u3002": "New messages land here, visible only to you. To share the whole feed, use \u201CPublish feed\u2026\u201D above.",
  "\u65B0\u91CC\u7A0B\u7891\u540D": "New milestone name",
  "\u65B0\u9879\u76EE\u540D\uFF08= \u6587\u4EF6\u540D\uFF09": "New project name (= file name)",
  "\u666E\u901A": "Normal",
  "\u66F4\u591A": "More",
  "\u670D\u52A1": "Service",
  "\u670D\u52A1\u662F\u53EF\u9009\u7684\uFF1A\u4E0D\u586B\u5C31\u5B8C\u5168\u79BB\u7EBF\uFF0C\u53EA\u7528\u5E93\u5185\u7684 Markdown\u3002\u53D1\u5E03\u7AEF\u4E0E\u8BA2\u9605\u7AEF\u53EF\u4EE5\u662F\u540C\u4E00\u4E2A\u5730\u5740\uFF08\u4ED3\u5E93\u91CC\u7684 services-py \u5C31\u662F\u540C\u8FDB\u7A0B\u540C\u7AEF\u53E3\uFF09\u3002": "Services are optional: leave them empty and everything stays offline, straight from the vault's Markdown. Publishing and syncing can share one address (services-py in the repo runs both on one port).",
  "\u672A\u5206\u914D": "Unassigned",
  "\u672A\u586B\u5C97\u4F4D": "No role",
  "\u672A\u6253\u6807\u7B7E": "Untagged",
  "\u672A\u6307\u6D3E": "Unassigned",
  "\u672A\u8BFB": "Unread",
  "\u6807\u4E3A\u672A\u5B8C\u6210": "Mark as open",
  "\u6807\u7B7E\u540D": "Tag name",
  "\u6807\u7B7E\u5E93\uFF08\u70B9\u4E00\u4E0B\u52A0\u5165\uFF0C\u270E \u4FEE\u6539\uFF09": "Tag library (click to add, \u270E to edit)",
  "\u6807\u8BB0\u5B8C\u6210": "Mark done",
  "\u6807\u9898\u4E0D\u80FD\u7A7A": "Title can't be empty",
  "\u6807\u9898\uFF1A\u4E00\u53E5\u8BDD\u8BF4\u6E05\u8FD9\u6761\u6D88\u606F": "Title: one line that says what this is",
  "\u6863\u6848\u6765\u81EA crew/<\u59D3\u540D>.md \u7684 frontmatter\u2014\u2014\u5C97\u4F4D\u3001\u4EA7\u80FD\u3001\u5728\u5C97\u5929\u6570\u90FD\u5728\u6587\u4EF6\u91CC\u6539\uFF1BTLT \u53EA\u8BFB\uFF0C\u4EFB\u52A1\u4FA7\u53EA\u8D1F\u8D23\u5206\u914D\u4E0E\u7EDF\u8BA1\u3002": "Profiles come from the frontmatter of crew/<name>.md \u2014 role, capacity and working days live in that file. TLT only reads them; the task side just assigns and counts.",
  "\u6B63\u6587\uFF08\u53EF\u7559\u7A7A\uFF09": "Body (optional)",
  "\u6CA1\u6709": "None",
  "\u6CA1\u6709\u5339\u914D\u7684\u4EBA": "No matching person",
  "\u6CA1\u6709\u53EF\u53D1\u5E03\u7684\u6E90": "No feed to publish",
  "\u6CA1\u6709\u6211\u53D1\u5E03\u7684\u6E90": "You haven't published any feed",
  "\u6CA1\u6709\u6401\u592A\u4E45\u7684": "Nothing left sitting",
  "\u6D3B\u52A8": "Event",
  "\u6D4B\u8BD5\u8FDE\u63A5": "Test connection",
  "\u6D88\u606F": "Messages",
  "\u6D88\u606F\u6E90": "Feed",
  "\u6D88\u606F\u6E90\u7BA1\u7406": "Feed management",
  "\u6DFB\u52A0\u6210\u5458": "Add member",
  "\u6E90": "Feeds",
  "\u6E90 ID\uFF08\u82F1\u6587/\u6570\u5B57\u6700\u7A33\uFF0C\u4F5C\u4E3A ?ID=\uFF09": "Feed ID (letters and digits are safest; used as ?id=)",
  "\u6E90\u540D\u79F0\uFF08\u663E\u793A\u7528\uFF09": "Feed name (for display)",
  "\u70B9\u4E00\u4E0B\u6392\u8FDB\u8FD9\u5929\u7684\u65F6\u95F4\u8868": "Click to slot it into this day",
  "\u70B9\u5DE6\u680F\u67D0\u4E2A\u6E90\uFF0C\u8FD9\u91CC\u6362\u6210\u5B83\u7684\u7BA1\u7406\u9762\u677F\uFF08\u53EF\u591A\u9009\u7B5B\u9009\u65F6\u95F4\u7EBF\uFF09\u3002": "Click a feed on the left to manage it here (multi-select to filter the timeline).",
  "\u7248\u672C": "Version",
  "\u72B6\u6001": "Status",
  "\u72B6\u6001\u5DF2\u66F4\u65B0": "Status updated",
  "\u751F\u6210": "Generate",
  "\u7528 # \u6253\u6807\u7B7E\uFF0C\u60F3\u6253\u51E0\u4E2A\u6253\u51E0\u4E2A\u3002\u56DE\u8F66\u6536\u5F55\uFF1B\u4E5F\u53EF\u4EE5\u70B9\u300C\uFF0B \u968F\u624B\u8BB0\u300D\u7528\u8868\u5355\u3002": "Use # to tag, as many as you like. Enter to save; or click \u201C\uFF0B Note\u201D for a form.",
  "\u7D27\u6025": "Urgent",
  "\u7F16\u8F91": "Edit",
  "\u7F16\u8F91\u6807\u7B7E": "Edit tag",
  "\u7F16\u8F91\u6D88\u606F": "Edit message",
  "\u8981\u6C42": "Ask",
  "\u8981\u7BA1\u7406\u67D0\u4E2A\u6E90\uFF0C\u53EA\u9009\u5B83\u4E00\u4E2A\u3002": "To manage a feed, select only that one.",
  "\u8BA1\u5212": "Planned",
  "\u8BA1\u5212\u5916\uFF08\u4E34\u65F6\u63D2\u5165\uFF09": "Ad hoc (inserted)",
  "\u8BA2\u9605": "Subscribed",
  "\u8BA2\u9605\u5730\u5740\uFF08\u53EF\u7C98\u8D34 @URL:\u2026\uFF09": "Subscribe URL (you can paste @URL:\u2026)",
  "\u8BA2\u9605\u5931\u8D25\uFF1A": "Subscribe failed: ",
  "\u8BB0\u5F55": "Logged",
  "\u8BB0\u5F55\u662F\u300C\u5B9E\u9645\u53D1\u751F\u300D\u7684\u4E8B": "Entries are what actually happened",
  "\u8BC6\u522B\u5230": "Detected",
  "\u8BF4\u660E": "About",
  "\u8C01\u5728\u573A / \u8C01\u4EA4\u529E\uFF0C\u9017\u53F7\u5206\u5F00": "Who was there / who asked \u2014 comma separated",
  "\u8C08\u4E86\u4EC0\u4E48 / \u51B3\u5B9A\u4E86\u4EC0\u4E48 / \u4E0B\u4E00\u6B65\uFF08\u4F1A\u5199\u6210\u6587\u4EF6\u91CC\u7684\u5F15\u7528\u5757\uFF09": "What was discussed / decided / next step (becomes a quote block in the file)",
  "\u8DDF\u968F Obsidian\uFF0C\u6216\u5F3A\u5236\u6DF1\u8272/\u6D45\u8272\u3002\u4E3B\u754C\u9762\u53F3\u4E0A\u89D2\u7684\u6309\u94AE\u4E5F\u80FD\u5207\u3002": "Follow Obsidian, or force dark/light. The button in the top right does the same.",
  "\u8F6C\u4E3A\u4EFB\u52A1\u2026": "Convert to task\u2026",
  "\u628A\u8FD9\u53E5\u8BDD\u5EFA\u6210\u4E00\u6761\u4EFB\u52A1\uFF08\u6807\u7B7E\u4E00\u8D77\u5E26\u8FC7\u53BB\uFF09": "Turn this line into a task (tags come along)",
  "\u8FD8\u6CA1\u540C\u6B65\u8FC7\u3002\u4E5F\u53EF\u4EE5\u70B9\u4E0B\u9762\u7684\u6309\u94AE\u624B\u52A8\u6765\u4E00\u6B21\u3002": "Never synced yet. You can also trigger one manually below.",
  "\u8FD8\u6CA1\u586B": "Not set",
  "\u8FD8\u6CA1\u6709\u4EBA\u5458\u6863\u6848\uFF08\u4EBA\u5458\u9875\u53EF\u4EE5\u65B0\u5EFA\uFF09": "No profiles yet (add them on the Crew tab)",
  "\u8FD8\u6CA1\u6709\u6D88\u606F\u3002\u5728 feeds/ \u91CC\u5EFA\u4E00\u4E2A\u6E90\uFF0C\u6216\u70B9 \uFF0B \u53D1\u5E03\u4E00\u6761\u3002": "No messages yet. Create a feed under feeds/, or click \uFF0B to publish one.",
  "\u8FD8\u6CA1\u6709\u968F\u624B\u8BB0\u3002\u4E00\u884C\u5C31\u80FD\u8BB0\uFF0C\u6B63\u6587\u53EF\u4EE5\u6C38\u8FDC\u4E0D\u5199\u3002": "No notes yet. One line is enough; the body can stay empty forever.",
  "\u8FD9\u4E2A\u5468\u671F\u6CA1\u6709\u4EFB\u52A1": "No tasks in this period",
  "\u8FD9\u4E2A\u6E90\u53D1\u4EC0\u4E48\uFF08\u53EF\u7559\u7A7A\uFF09": "What this feed is about (optional)",
  "\u8FD9\u5929\u6392\u6EE1\u4E86\uFF0C\u6362\u4E00\u5929\u8BD5\u8BD5": "This day is full \u2014 try another",
  "\u8FDB\u884C\u4E2D": "In progress",
  "\u9009\u62E9\u2026": "Choose\u2026",
  "\u9009\u62E9\u8D1F\u8D23\u4EBA\u2026": "Choose owner\u2026",
  "\u9017\u53F7\u5206\u5F00\uFF0C\u53EF\u7559\u7A7A": "Comma separated, optional",
  "\u901A\u77E5": "Notice",
  "\u91CD\u8981": "Important",
  "\u968F\u624B\u753B \xB7 \u529F\u80FD\u9884\u7559": "Sketch \xB7 placeholder",
  "\u968F\u624B\u8BB0\u4E00\u53E5\uFF0C\u524D\u9762\u53EF\u4EE5\u52A0 #\u6807\u7B7E\uFF0C\u4F8B\uFF1A#\u8BBA\u6587 #\u7075\u611F \u628A\u5E38\u7528\u811A\u672C\u6574\u7406\u6210\u5DE5\u5177": "Jot a line, start with #tags, e.g. #paper #idea turn scripts into a tool",
  "\u98CE\u9669": "Risk",
  "\u9AD8": "High",
  "\uFF08\u4E0D\u5F52\u91CC\u7A0B\u7891\uFF09": "(no milestone)",
  "\uFF0B \u65B0\u5EFA\u91CC\u7A0B\u7891\u2026": "\uFF0B New milestone\u2026",
  "\uFF0B \u65B0\u5EFA\u9879\u76EE\u2026": "\uFF0B New project\u2026",
  "\u5DF2\u5F52\u6863": "Archived",
  "\u8FD8\u539F\u9879\u76EE": "Restore project",
  "\u8FD8\u539F\u5230\u5F00\u5C55\u4E2D": "Restore to active",
  "\u8FD8\u539F": "Restore",
  "\u8FD8\u539F\u540E\u5B83\u4F1A\u91CD\u65B0\u51FA\u73B0\u5728\u5DE6\u4FA7\u300C\u5F00\u5C55\u4E2D\u300D\u548C\u5DE5\u4F5C\u53F0\u91CC\u3002": "It will show up again under Active and on the workbench.",
  "\u5DF2\u8FD8\u539F\uFF1A{n} \u2192 {p}": "Restored: {n} \u2192 {p}",
  "\u8FD8\u539F\u5931\u8D25\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u88AB\u79FB\u52A8": "Restore failed \u2014 the file may have been moved",
  "\u8FD8\u539F / \u6253\u5F00\u6587\u4EF6": "Restore / open file",
  "\u5F53\u524D\u7A97\u53E3\u4E0D\u652F\u6301\u6253\u5F00\u6587\u4EF6": "This window cannot open files",
  "\u5F52\u6863\u5230": "Archive to",
  "\u968F\u624B\u8BB0": "Quick note",
  "\u65B0\u5EFA\u6D88\u606F": "New message",
  "\u4E00\u53E5\u60F3\u6CD5\u8FDB\u60F3\u6CD5\u6C60\uFF0C\u53EF\u5E26 #\u6807\u7B7E": "One thought into the idea pool, #tags ok",
  "\u8BB0\u4E00\u6761\u6D88\u606F\u5230\u6D88\u606F\u6E90\uFF08\u4E2A\u4EBA / \u6211\u53D1\u5E03\u7684\uFF09": "Log a message into a source (personal / published)",
  "\u4E00\u6761\u4EFB\u52A1\u6536\u8D77\u6765\uFF1A\u4ECE\u9879\u76EE\u91CC\u6458\u6389\uFF0C\u8BB0\u5230 archive/\u9879\u76EE.md": "Park one task: out of the project, recorded in archive/<project>.md",
  "\u9879\u76EE\u7ED3\u675F\u4E86\uFF1A\u6574\u4E2A\u6587\u4EF6\u642C\u8FDB archive/\uFF0C\u5DE5\u4F5C\u53F0\u4E0D\u518D\u663E\u793A": "Project finished: file moves to archive/, off the workbench",
  "\u6CA1\u6709\u53EF\u5199\u7684\u6D88\u606F\u6E90\uFF08\u4E2A\u4EBA\u6E90\u6216\u6211\u53D1\u5E03\u7684\uFF09": "No writable source (personal or published) to post into",
  "\u5FEB\u6377\u547D\u4EE4\u2026": "Quick commands\u2026",
  "TLT \u5FEB\u6377\u547D\u4EE4": "TLT quick commands",
  "\u8F93\u5165\u5173\u952E\u5B57\u8FC7\u6EE4\u547D\u4EE4": "Type to filter commands",
  "\u767B\u8BB0\u4EFB\u52A1": "Log a task",
  "\u65B0\u5EFA\u9879\u76EE": "New project",
  "\u65B0\u5EFA\u91CC\u7A0B\u7891": "New milestone",
  "\u5F52\u6863\u4EFB\u52A1": "Archive a task",
  "\u5F52\u6863\u9879\u76EE": "Archive a project",
  "\u5220\u9664\u4EFB\u52A1": "Delete a task",
  "\u8F93\u5165\u5173\u952E\u5B57\u8FC7\u6EE4": "Type to filter",
  "\u2191\u2193 \u9009\u62E9 \xB7 \u56DE\u8F66\u786E\u8BA4 \xB7 Esc \u53D6\u6D88": "\u2191\u2193 move \xB7 Enter confirm \xB7 Esc cancel",
  "\u6CA1\u6709\u5339\u914D\u9879": "No match",
  "\u4EFB\u52A1\u76EE\u5F55\u91CC\u8FD8\u6CA1\u6709\u9879\u76EE": "No projects in the tasks folder yet",
  "\u4EFB\u52A1\u76EE\u5F55\u91CC\u8FD8\u6CA1\u6709\u9879\u76EE\uFF0C\u5148\u7528\u300C\u65B0\u5EFA\u9879\u76EE\u300D\u5EFA\u4E00\u4E2A": "No projects yet \u2014 create one with \u201CNew project\u201D",
  "\u8F93\u5165\u9879\u76EE\u540D\u8FC7\u6EE4": "Filter by project name",
  "\u8F93\u5165\u5173\u952E\u5B57\u641C\u7D22\u4EFB\u52A1": "Search tasks",
  "\u5168\u5E93\u6240\u6709\u4EFB\u52A1\uFF08\u8DE8\u9879\u76EE\u641C\u7D22\uFF09": "All tasks (search across projects)",
  "\u4E00\u6B21\u5217\u51FA\u5168\u90E8\u9879\u76EE\u91CC\u7684\u4EFB\u52A1": "List tasks from every project",
  "\u5220\u9664\u4EFB\u52A1 \xB7 \u2460 \u9009\u6765\u6E90": "Delete task \xB7 1/3 pick source",
  "\u5220\u9664\u4EFB\u52A1 \xB7 \u2461 \u9009\u4EFB\u52A1": "Delete task \xB7 2/3 pick task",
  "\u5F52\u6863\u4EFB\u52A1 \xB7 \u2460 \u9009\u9879\u76EE": "Archive task \xB7 1/2 pick project",
  "\u5F52\u6863\u4EFB\u52A1 \xB7 \u2461 \u9009\u4EFB\u52A1": "Archive task \xB7 2/2 pick task",
  "\u6765\u6E90": "Source",
  "\u8FD9\u4E00\u884C\u4F1A\u4ECE\u6587\u6863\u91CC\u79FB\u9664\uFF0C\u4E0D\u53EF\u64A4\u9500\uFF08\u53EF\u4ECE\u56DE\u6536\u7AD9/\u6587\u4EF6\u5386\u53F2\u6062\u590D\uFF09\u3002": "This line will be removed; not undoable (recoverable from trash / file history).",
  "\u5F52\u6863": "Archive",
  "\u786E\u8BA4": "Confirm",
  "\u5DF2\u5220\u9664\uFF1A{n}": "Deleted: {n}",
  "\u4EFB\u52A1\u884C\u5185\u5BB9\u5DF2\u53D8\u5316\uFF0C\u5220\u9664\u4E2D\u6B62\uFF08\u8BF7\u91CD\u8BD5\uFF09": "Task line changed \u2014 delete aborted, try again",
  "\u4EFB\u52A1\u884C\u5185\u5BB9\u5DF2\u53D8\u5316\uFF0C\u5F52\u6863\u4E2D\u6B62\uFF08\u8BF7\u91CD\u8BD5\uFF09": "Task line changed \u2014 archive aborted, try again",
  "\u5DF2\u5F52\u6863\uFF1A{n}": "Archived: {n}",
  "\u5DF2\u5F52\u6863\u9879\u76EE\uFF1A{n}": "Project archived: {n}",
  "\u5F52\u6863\u5931\u8D25\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u88AB\u79FB\u52A8": "Archive failed \u2014 the file may have been moved",
  "\u8FD9\u4E2A\u6765\u6E90\u91CC\u6CA1\u6709\u4EFB\u52A1": "No tasks in this source",
  "\u8FD9\u4E2A\u9879\u76EE\u91CC\u6CA1\u6709\u4EFB\u52A1": "No tasks in this project",
  "\u6CA1\u6709\u627E\u5230\u4EFB\u52A1": "No tasks found",
  "\u672A\u5206\u533A": "Unfiled",
  "\u672A\u5B8C\u6210": "open",
  "\u5171": "total",
  "\u8FD8\u6CA1\u6709\u4EFB\u52A1": "no tasks yet",
  "\u9879\u76EE\u540D\uFF08\u4F1A\u5EFA\u6210\u4E00\u4E2A md\uFF0C## \u662F\u91CC\u7A0B\u7891\uFF09": "Project name (becomes a md file; ## are milestones)",
  "\u91CC\u7A0B\u7891\u540D\uFF08\u9879\u76EE\u6587\u4EF6\u91CC\u7684 ## \u5C0F\u8282\uFF09": "Milestone name (a ## section in the project file)",
  "\u6CA1\u5EFA\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\uFF0C\u6216\u8005\u540C\u540D\u9879\u76EE\u5DF2\u5B58\u5728": "Not created: name empty or a project with that name exists",
  "\u6CA1\u52A0\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\uFF0C\u6216\u8005\u8FD9\u4E2A\u91CC\u7A0B\u7891\u5DF2\u7ECF\u5728\u4E86": "Not added: name empty or the milestone already exists",
  "\u5DF2\u65B0\u5EFA\u9879\u76EE\uFF1A{n}": "Project created: {n}",
  "\u5DF2\u5728 {p} \u52A0\u4E86\u91CC\u7A0B\u7891\uFF1A{n}": "Milestone added to {p}: {n}",
  "\u7ED9\u54EA\u4E2A\u9879\u76EE\u52A0\u91CC\u7A0B\u7891": "Which project gets a milestone",
  "\u4E00\u53E5\u8BDD\u8BB0\u4E0B\u6765\uFF0C\u987A\u624B\u6311\u9879\u76EE\u548C\u91CC\u7A0B\u7891": "Jot it down, pick project & milestone",
  "\u5EFA\u4E00\u4E2A\u9879\u76EE\u6587\u4EF6\uFF08## \u662F\u91CC\u7A0B\u7891\uFF09": "Create a project file (## = milestones)",
  "\u7ED9\u5DF2\u6709\u9879\u76EE\u52A0\u4E00\u4E2A ## \u5C0F\u8282": "Add a ## section to a project",
  "\u4ECE\u9879\u76EE\u91CC\u6458\u51FA\u6765\uFF0C\u7559\u6863\u5907\u67E5": "Take it out of the project, keep a record",
  "\u6574\u4E2A\u9879\u76EE\u79FB\u51FA\u5DE5\u4F5C\u53F0": "Move the whole project off the workbench",
  "\u9009\u9879\u76EE \u2192 \u9009\u4EFB\u52A1 \u2192 \u786E\u8BA4": "Pick project \u2192 pick task \u2192 confirm",
  "\u65E5\u5386 / \u4EFB\u52A1 / \u91CC\u7A0B\u7891 / \u4EBA\u5458": "Calendar / tasks / milestones / crew",
  "\u65F6\u95F4\u7EBF\u6D88\u606F": "Timeline messages",
  "\u8FD9\u6761\u4EFB\u52A1\u5DF2\u5B8C\u6210\uFF0C\u4F1A\u4ECE\u9879\u76EE\u91CC\u6458\u6389\u3001\u5728\u5F52\u6863\u6587\u4EF6\u91CC\u7559\u4E00\u6761\u3002": "This task is done; it leaves the project and is kept in the archive file.",
  "\u8FD9\u6761\u4EFB\u52A1\u8FD8\u6CA1\u5B8C\u6210\uFF08\u8FD9\u4E2A\u9879\u76EE\u91CC\u8FD8\u6709 {n} \u6761\u672A\u5B8C\u6210\uFF09\u3002\u4ECD\u7136\u8981\u5F52\u6863\u5417\uFF1F": "This task is still open ({n} open in this project). Archive anyway?",
  "{p} \u8FD8\u6709 {n} \u6761\u672A\u5B8C\u6210\uFF08\u5171 {m} \u6761\uFF09\u3002\u5F52\u6863\u540E\u5B83\u4F1A\u79FB\u51FA\u5DE5\u4F5C\u53F0\uFF0C\u4EFB\u52A1\u4E0D\u4F1A\u4E22\uFF08\u5728 {d} \u91CC\uFF09\u3002": "{p} still has {n} open (of {m}). Archiving moves it off the workbench; tasks stay in {d}.",
  "{p} \u7684\u4EFB\u52A1\u90FD\u5DF2\u5B8C\u6210\uFF08\u5171 {m} \u6761\uFF09\u3002\u5F52\u6863\u540E\u79FB\u51FA\u5DE5\u4F5C\u53F0\uFF0C\u6587\u4EF6\u4ECD\u5728 {d} \u91CC\uFF0C\u968F\u65F6\u80FD\u7FFB\u56DE\u6765\u3002": "All {m} tasks in {p} are done. Archiving moves it off the workbench; the file stays in {d}.",
  "\u5DF2\u53D6\u6D88\u53D1\u5E03\uFF0C\u8FD9\u4E2A\u6E90\u539F\u6837\u56DE\u5230\u300C\u4E2A\u4EBA\u300D": "Unpublished \u2014 the feed itself is back under Personal",
  "\u5DF2\u53D6\u6D88\u53D1\u5E03\uFF0C{n} \u6761\u5E76\u56DE\u300C\u4E2A\u4EBA\u300D\uFF08\u539F\u6765\u90A3\u4E2A\u4E2A\u4EBA\u6E90\u91CC\u5DF2\u6709\u5185\u5BB9\uFF09": "Unpublished \u2014 {n} message(s) merged into Personal (it already had content)",
  "\u622A\u6B62": "Due",
  "\u81EA\u5B9A\u4E49": "Custom",
  "\u5DF2\u53D1\u5E03\u5E76\u63A8\u9001\u300C{name}\u300D\xB7 {n} \u6761 \xB7 \u670D\u52A1\u7AEF\u5DF2\u786E\u8BA4": 'Published and pushed "{name}" \xB7 {n} message(s) \xB7 confirmed by the service',
  "\u5DF2\u63A8\u9001\uFF0C\u4F46\u670D\u52A1\u7AEF\u6CA1\u67E5\u5230\u300C{id}\u300D\uFF0C\u8BF7\u68C0\u67E5\u670D\u52A1\u5730\u5740\uFF1A{hub}": 'Pushed, but the service does not list "{id}" \u2014 check the service URL: {hub}',
  "\u5DF2\u53D6\u6D88\u53D1\u5E03\uFF0C\u6E90\u5DF2\u56DE\u5230\u300C\u4E2A\u4EBA\u300D": "Unpublished \u2014 the feed is back under Personal",
  "\u8FD8\u6CA1\u586B\u53D1\u5E03\u670D\u52A1\u5730\u5740\uFF08\u8BBE\u7F6E \u2192 \u6D88\u606F\u670D\u52A1\uFF09": "No publish service URL yet (Settings \u2192 Message service)",
  "\u53D1\u5E03\u540E\u6CA1\u8BFB\u56DE\u8FD9\u4E2A\u6E90": "The feed could not be read back after publishing",
  "\u5DF2\u53D1\u5E03\u5E76\u63A8\u9001\u300C{name}\u300D\xB7 {n} \u6761": 'Published and pushed "{name}" \xB7 {n} message(s)',
  "\u6E90\u5DF2\u5EFA\u597D\uFF0C\u4F46\u63A8\u9001\u5931\u8D25\uFF1A{msg}\uFF08\u53EF\u5728\u53F3\u680F\u300C\u624B\u52A8\u63A8\u9001\u300D\u91CD\u8BD5\uFF09": "Feed created, but the push failed: {msg} (retry with Push now in the right panel)",
  "\u4EFB\u52A1\uFF1A\u672A\u5B8C\u6210": "Task: open",
  "\u4EFB\u52A1\uFF1A\u5DF2\u5B8C\u6210": "Task: done",
  "\u540C\u4E00\u4E2A\u4EBA": "Same person",
  "\u534A\u5F84\uFF1D\u65F6\u95F4\uFF0C\u4E00\u5708 7 \u5929": "Radius = time, one ring = 7 days",
  "\u5185\u5708\u662F\u4ECA\u5929\uFF1B\u6247\u533A\uFF1D\u9879\u76EE\uFF1B\u6EDA\u8F6E\u7F29\u653E\u3001\u62D6\u52A8\u5E73\u79FB": "Inner ring is today; sectors = projects; scroll to zoom, drag to pan",
  "\u6E90\u540D\u79F0\uFF1A{name}": "Feed name: {name}",
  "TLT \u52A0\u8F7D\u51FA\u9519\uFF1A{msg}": "TLT failed to load: {msg}",
  "\u5173\u95ED": "Off",
  "\u5168\u90E8": "All",
  "\u672C\u5468": "This week",
  "\u672C\u6708": "This month",
  "\u672C\u5B63\u5EA6": "This quarter",
  "\u4ECA\u5929": "Today",
  "\u56DE\u5230\u4ECA\u5929": "Back to today",
  "\u65B0\u5EFA": "New",
  "\uFF0B \u65B0\u5EFA": "\uFF0B New",
  "\u6682\u65E0": "None",
  /* ---------- 主题与语言 ---------- */
  "\u4E3B\u9898": "Theme",
  "\u8DDF\u968F Obsidian": "Match Obsidian",
  "\u8DDF\u968F\u7CFB\u7EDF": "Match system",
  "\u6DF1\u8272": "Dark",
  "\u6D45\u8272": "Light",
  "\u8DDF\u968F Obsidian\uFF0C\u6216\u5F3A\u5236\u6DF1\u8272/\u6D45\u8272\u3002\u4E3B\u754C\u9762\u53F3\u4E0A\u89D2\u4E5F\u80FD\u5207\u3002": "Follow Obsidian, or force dark/light. Also switchable from the top-right of the main view.",
  "\u754C\u9762\u8BED\u8A00": "Interface language",
  "\u8BBE\u7F6E\u9762\u677F\u4E0E\u63D2\u4EF6\u754C\u9762\u7528\u4EC0\u4E48\u8BED\u8A00\u3002": "Language used by the settings panel and the plugin UI.",
  "\u81EA\u52A8\uFF08\u8DDF\u968F Obsidian\uFF09": "Automatic (match Obsidian)",
  /* ---------- 设置：目录 ---------- */
  "\u76EE\u5F55": "Folders",
  "\u6839\u76EE\u5F55": "Root folder",
  "TLT \u76EE\u5F55\u653E\u5728\u8FD9\u91CC\uFF1A\u4E0B\u9762\u516D\u9879\u90FD\u5728\u5B83\u7684 TLT \u5B50\u76EE\u5F55\u4E0B\uFF1B\u7559\u7A7A\u8868\u793A\u653E\u5728\u5E93\u6839\u76EE\u5F55\uFF08\u5373 TLT/\uFF09\u3002\u8F93\u5165\u65F6\u53EF\u76F4\u63A5\u9009\u5DF2\u6709\u76EE\u5F55\uFF1B\u76EE\u5F55\u4E0D\u5B58\u5728\u5C31\u5148\u624B\u6253\u3002\u70B9\u300C\u66F4\u65B0\u300D\u65F6\u8FDE\u6570\u636E\u4E00\u8D77\u642C\u8FC7\u53BB\u3002": "The TLT folder lives here: the six paths below sit under its TLT subfolder; leave empty to put it at the vault root (i.e. TLT/). Pick an existing folder while typing, or type a new one. Click Update to move your data over as well.",
  "TLT \u76EE\u5F55\u653E\u5728\u8FD9\u91CC\uFF1A\u4E0B\u9762\u516D\u9879\u90FD\u5728\u5B83\u7684 TLT \u5B50\u76EE\u5F55\u4E0B\uFF1B\u7559\u7A7A\u8868\u793A\u653E\u5728\u5E93\u6839\u76EE\u5F55\uFF08\u5373 TLT/\uFF09\u3002\u8F93\u5165\u65F6\u6709\u5019\u9009\u53EF Tab/\u70B9\u51FB\u9009\u4E2D\uFF1B\u76EE\u5F55\u4E0D\u5B58\u5728\u5C31\u5148\u624B\u6253\u3002\u70B9\u300C\u66F4\u65B0\u300D\u65F6\u8FDE\u6570\u636E\u4E00\u8D77\u642C\u8FC7\u53BB\u3002": "The TLT folder lives here: the six paths below sit under its TLT subfolder; leave empty to put it at the vault root (i.e. TLT/). Suggestions appear while typing (Tab or click to pick), or type a new path. Click Update to move your data over as well.",
  "\u4EFB\u52A1\u76EE\u5F55": "Tasks folder",
  "\u4E00\u4E2A\u9879\u76EE\u4E00\u4E2A\u6587\u4EF6\uFF0C## \u5C0F\u8282\u662F\u91CC\u7A0B\u7891\uFF0C\u4EFB\u52A1\u4E00\u884C\u4E00\u6761\u3002": "One file per project; a ## heading is a milestone; one task per line.",
  "\u4EBA\u5458\u76EE\u5F55": "People folder",
  "\u4EBA\u5458\u76EE\u5F55\u5DF2\u7531 TLT/team \u6539\u4E3A TLT/crew": "People folder moved from TLT/team to TLT/crew",
  "\u4E00\u4EBA\u4E00\u4E2A\u6587\u4EF6\uFF0Cfrontmatter \u5199 role / capacity / days / skills\u3002": "One file per person; put role / capacity / days / skills in the frontmatter.",
  "\u6D88\u606F\u6E90\u76EE\u5F55": "Feeds folder",
  "\u4E00\u4E2A\u6E90\u4E00\u4E2A\u6587\u4EF6\uFF0C\u6B63\u6587\u5217\u8868\u4E00\u884C\u4E00\u6761\u6D88\u606F\u3002": "One file per feed; each list item in the body is one message.",
  "\u8BB0\u5F55\u76EE\u5F55": "Logs folder",
  "\u6309\u6708\u4E00\u4E2A\u6587\u4EF6\uFF0C\u6B63\u6587\u7528 ## \u65E5\u671F \u5206\u8282\u3002": "One file per month; split days with ## date headings.",
  "\u968F\u624B\u8BB0\u6587\u4EF6": "Notes file",
  "\u5355\u6587\u4EF6\uFF0C\u4E00\u884C\u4E00\u6761\u3002": "A single file, one note per line.",
  "\u6807\u7B7E\u5E93\u6587\u4EF6": "Tags file",
  "\u5355\u6587\u4EF6\uFF0C\u4E00\u884C\u4E00\u4E2A\u6807\u7B7E\u3002": "A single file, one tag per line.",
  /* ---------- 设置：口径 ---------- */
  "\u53E3\u5F84": "Period",
  "\u9ED8\u8BA4\u5360\u6BD4\u5468\u671F": "Default workload period",
  "\u5360\u6BD4\u4E0E\u9971\u548C\u5EA6\u7684\u9ED8\u8BA4\u53E3\u5F84\uFF0C\u754C\u9762\u4E0A\u968F\u65F6\u53EF\u5207\u3002": "Default period for workload and saturation; switchable in the UI at any time.",
  /* ---------- 设置：消息服务 ---------- */
  "\u6D88\u606F\u670D\u52A1": "Message service",
  "\u53D1\u5E03\u670D\u52A1\u5730\u5740": "Publish service URL",
  "\u628A\u300C\u6211\u53D1\u5E03\u7684\u6E90\u300D\u63A8\u5230\u8FD9\u91CC\u3002\u53D1\u5E03\u7AEF\u4E0E\u8BA2\u9605\u7AEF\u53EF\u4EE5\u662F\u540C\u4E00\u4E2A\u5730\u5740\u3002": "Published feeds are pushed here. The publish and pull endpoints can be the same address.",
  "\u62C9\u53D6\u670D\u52A1\u5730\u5740": "Pull service URL",
  "\u4ECE\u8FD9\u91CC\u540C\u6B65\u8BA2\u9605\u7684\u6E90\u3002\u7559\u7A7A\u5219\u5B8C\u5168\u79BB\u7EBF\uFF0C\u53EA\u7528\u5E93\u5185 Markdown\u3002": "Subscribed feeds are pulled from here. Leave empty to stay fully offline with local Markdown only.",
  "\u81EA\u52A8\u540C\u6B65\u95F4\u9694": "Auto-pull interval",
  "\u6309\u8FD9\u4E2A\u95F4\u9694\u81EA\u52A8\u62C9\u53D6\u8BA2\u9605\u7684\u6E90\u3002": "Pull subscribed feeds at this interval.",
  "\u81EA\u52A8\u63A8\u9001\u95F4\u9694": "Auto-push interval",
  "\u6309\u8FD9\u4E2A\u95F4\u9694\u628A\u6211\u53D1\u5E03\u7684\u6E90\u63A8\u4E0A\u53BB\u3002": "Push my published feeds at this interval.",
  "5 \u5206\u949F": "5 minutes",
  "15 \u5206\u949F": "15 minutes",
  "30 \u5206\u949F": "30 minutes",
  "1 \u5C0F\u65F6": "1 hour",
  /* ---------- 设置：维护 ---------- */
  "\u7EF4\u62A4": "Maintenance",
  "\u63A8\u9001\u5230\u53D1\u5E03\u670D\u52A1": "Push to publish service",
  "\u7ACB\u523B\u628A\u6240\u6709\u300C\u6211\u53D1\u5E03\u7684\u6E90\u300D\u63A8\u4E00\u904D\u3002": "Push every published feed right now.",
  "\u4ECE\u62C9\u53D6\u670D\u52A1\u540C\u6B65": "Sync from pull service",
  "\u7ACB\u523B\u62C9\u53D6\u4E00\u6B21\u8BA2\u9605\u7684\u6E90\u3002": "Pull subscribed feeds once, right now.",
  "\u66F4\u65B0": "Update",
  "\u6309\u6839\u76EE\u5F55\u91CD\u5EFA\u516D\u4E2A\u8DEF\u5F84\u5E76\u521B\u5EFA\u76EE\u5F55": "Rebuild the six paths from the root folder and create the folders",
  "\u6309\u4E0A\u9762\u7684\u6839\u76EE\u5F55\u91CD\u5EFA\u516D\u4E2A\u8DEF\u5F84\uFF0C\u5E76\u628A\u65E7\u76EE\u5F55\u91CC\u7684\u6570\u636E\u4E00\u8D77\u642C\u8FC7\u53BB\uFF08\u76EE\u6807\u5DF2\u6709\u540C\u540D\u6587\u4EF6\u65F6\u624D\u4F1A\u95EE\u4F60\uFF09\u3002": "Rebuild the six paths from the root folder above and move the existing data over (you are only asked when a file with the same name is already at the destination).",
  "\u5DF2\u8BB0\u5F55\u65B0\u7684\u6839\u76EE\u5F55\uFF0C\u70B9\u300C\u66F4\u65B0\u300D\u751F\u6548": "New root folder recorded \u2014 click Update to apply",
  "\u516D\u4E2A\u8DEF\u5F84\u5DF2\u66F4\u65B0\uFF0C\u76EE\u5F55\u5DF2\u5C31\u4F4D": "Six paths updated; folders are ready",
  "\u5DF2\u642C {n} \u4E2A\u6587\u4EF6\u5230\u65B0\u76EE\u5F55": "moved {n} file(s) to the new folder",
  "\u65E7\u76EE\u5F55 {dir} \u5DF2\u6E05\u7A7A\uFF0C\u7A7A\u6587\u4EF6\u5939\u4FDD\u7559\uFF08\u9700\u8981\u7684\u8BDD\u81EA\u884C\u5220\u9664\uFF09": "old folder {dir} is now empty; the empty folders are kept (delete them if you like)",
  "\u65E7\u76EE\u5F55 {dir} \u4ECD\u6709 {n} \u4E2A\u6587\u4EF6\uFF08\u540C\u540D\u672A\u8986\u76D6\uFF09": "{n} file(s) still in the old folder {dir} (same-name files were not overwritten)",
  "\u53D6\u6D88\u66F4\u65B0": "Cancel update",
  "\u786E\u8BA4\u642C\u8FD0": "Move files",
  "\u5DF2\u53D6\u6D88\u66F4\u65B0\uFF0C\u8BBE\u7F6E\u4E0E\u76EE\u5F55\u90FD\u4FDD\u6301\u539F\u6837": "Update cancelled \u2014 settings and folders are unchanged",
  "{n} \u9879\u8DEF\u5F84\u5DF2\u540C\u6B65": "{n} path(s) synced",
  "{n} \u9879\u624B\u5DE5\u8BBE\u7F6E\u4FDD\u6301\u4E0D\u53D8": "{n} hand-set path(s) kept as-is",
  "\u5DF2\u642C {n} \u4E2A\u6587\u4EF6\u5230 {dir}": "moved {n} file(s) to {dir}",
  "\u76EE\u5F55\u5DF2\u5C31\u4F4D": "folders are ready",
  "\u5DF2\u6309\u6839\u76EE\u5F55\u66F4\u65B0\u516D\u4E2A\u8DEF\u5F84\uFF0C\u76EE\u5F55\u5DF2\u5C31\u4F4D": "Six paths rebuilt from the root folder; folders are ready",
  "\u6839\u76EE\u5F55\u5DF2\u66F4\u65B0\uFF1B\u65E7\u76EE\u5F55\u91CC\u8FD8\u6709 {n} \u4E2A\u6587\u4EF6\uFF0C\u70B9\u300C\u66F4\u65B0\u300D\u53EF\u4EE5\u642C\u8FC7\u53BB": "Root folder updated; {n} file(s) are still in the old folder \u2014 click Update to move them over",
  "\u751F\u6210\u793A\u4F8B\u6570\u636E": "Generate sample data",
  "\u5199\u4E00\u4EFD\u865A\u6784\u7684\u6837\u4F8B\uFF08\u4EBA\u540D\u548C\u9879\u76EE\u90FD\u662F\u7F16\u7684\uFF09\uFF0C\u65B9\u4FBF\u5148\u770B\u754C\u9762\u3002\u5DF2\u5B58\u5728\u7684\u6587\u4EF6\u4E0D\u8986\u76D6\u3002": "Write a fictional sample (made-up names and projects) so you can see the UI. Existing files are never overwritten.",
  "\u6839\u76EE\u5F55\u5DF2\u66F4\u65B0": "Root folder updated",
  "\u5DF2\u628A {n} \u4E2A\u6587\u4EF6\u642C\u5230 {dir}\uFF08\u65E7\u76EE\u5F55\u7A7A\u4E86\uFF0C\u6587\u4EF6\u5939\u53EF\u4EE5\u81EA\u5DF1\u5220\uFF09": "Moved {n} file(s) to {dir} (the old folders are now empty and can be deleted)",
  "\u6839\u76EE\u5F55\u5DF2\u66F4\u65B0\uFF0C{n} \u9879\u81EA\u5B9A\u4E49\u8DEF\u5F84\u4FDD\u6301\u4E0D\u53D8": "Root folder updated; {n} custom path(s) left untouched",
  "\u516D\u4E2A\u8DEF\u5F84\u5DF2\u6309\u6839\u76EE\u5F55\u91CD\u6392\uFF0C\u76EE\u5F55\u5DF2\u5C31\u4F4D": "All six paths re-aligned to the root folder; folders are ready",
  "\u76EE\u5F55\u5DF2\u66F4\u65B0": "Folder updated",
  "\u5DF2\u8BB0\u5F55\uFF0C\u70B9\u300C\u66F4\u65B0\u300D\u751F\u6548": "Recorded \u2014 click Update to apply",
  /* ---------- 工作台 ---------- */
  "\u65E5\u5386": "Calendar",
  "\u4EFB\u52A1": "Tasks",
  "\u91CC\u7A0B\u7891": "Milestones",
  "\u5F00\u5C55\u4E2D": "In progress",
  "\u5DF2\u5B8C\u6210": "Done",
  "\u4EBA\u5458": "People",
  "\u968F\u624B\u753B": "Sketch",
  "\u65F6\u95F4\u7EBF\u5DE5\u4F5C\u53F0": "Timeline workbench",
  "\u6253\u5F00\u5DE5\u4F5C\u53F0": "Open workbench",
  "\u6253\u5F00\u6D88\u606F\u4E2D\u5FC3\uFF08\u72EC\u7ACB\u9875\uFF09": "Open message center (own tab)",
  "\u65B0\u5EFA\u4EFB\u52A1": "New task",
  "\u5207\u6362\u660E\u6697": "Toggle theme",
  "\u9879\u76EE \xB7 \u8FDB\u5EA6": "Projects \xB7 progress",
  "\u5DF2\u6309\u9879\u76EE\u7B5B\u9009": "filtered by project",
  "\u53EA\u770B\u8FD9\u4E00\u4E2A\u9879\u76EE\uFF0C\u70B9\u51FB\u56DE\u5230\u5168\u90E8": "Showing this project only \u2014 click to go back to all",
  "\u9879\u76EE \u2022 \u8FDB\u5EA6": "Projects \xB7 progress",
  "{dir} \u91CC\u8FD8\u6CA1\u6709\u4EFB\u52A1\u6587\u4EF6": "No task files in {dir} yet",
  "\u641C\u7D22\u4EFB\u52A1/\u8BB0\u5F55": "Search tasks / logs",
  "\u6761\u5E26": "Bars",
  "\u661F\u56FE": "Star map",
  "\u8282\u594F": "Rhythm",
  "\u5B8C\u6210": "Done",
  "\u903E\u671F": "Overdue",
  "\u5F85\u6392\u671F": "Unscheduled",
  /* ---------- 消息中心 ---------- */
  "\u6D88\u606F\u4E2D\u5FC3": "Message center",
  "\u4E2A\u4EBA": "Personal",
  "\u6211\u53D1\u5E03\u7684": "Published",
  "\u6211\u8BA2\u9605\u7684": "Subscribed",
  "\u65B0\u5EFA\u6D88\u606F\u5230\u8FD9\u4E2A\u6E90": "New message in this feed",
  "\u53D1\u5E03\u6D88\u606F\u6E90\u2026": "Publish this feed\u2026",
  "\u624B\u52A8\u63A8\u9001": "Push now",
  "\u53D6\u6D88\u53D1\u5E03": "Unpublish",
  "\u53D6\u6D88\u8BA2\u9605": "Unsubscribe",
  "\u63A8\u9001\u6211\u7684\u6E90": "Push my feeds",
  "\u540C\u6B65\u8BA2\u9605": "Sync subscriptions",
  "\u8BA2\u9605\u8FD9\u4E2A\u6E90": "Subscribe to this feed",
  "feeds/ \u91CC\u8FD8\u6CA1\u6709\u6E90": "No feeds in feeds/ yet",
  "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u6D88\u606F": "No messages match",
  "\u8FD9\u4E2A\u8303\u56F4\u91CC\u6CA1\u6709\u6D88\u606F": "No messages in this range",
  "\u8FD9\u5929\u6CA1\u6709\u6D88\u606F": "No messages on this day",
  "\u8FD1 7 \u5929": "Last 7 days",
  "\u8FD17\u5929": "Last 7 days",
  "\u8FD1 30 \u5929": "Last 30 days",
  "\u8FD130\u5929": "Last 30 days",
  "\u8FD9\u5929\u8981\u505A\u7684": "To do that day",
  "\u70B9\u4E00\u4E0B\u6392\u8FDB\u65F6\u95F4\u8868": "click one to put it on the schedule",
  "\u90FD\u6392\u4E0A\u4E86": "Everything is scheduled",
  "\u8FD9\u5929 \xB7 \u8BA1\u5212\u4E0E\u5B9E\u9645": "That day \xB7 plan vs actual",
  "\u8282\u594F \xB7 21 \u5929": "Rhythm \xB7 21 days",
  "\uFF0B \u6DFB\u52A0\u6210\u5458": "\uFF0B Add member",
  "\uFF0B \u968F\u624B\u8BB0": "\uFF0B Note",
  "{dir} \u91CC\u8FD8\u6CA1\u6709\u4EBA\u5458\u6863\u6848": "No people in {dir} yet",
  "\u8BB0\u4E00\u6761 \xB7 {d}": "Log one \xB7 {d}",
  "\u5361\u7247": "Cards",
  "\u6CB3\u6D41": "River",
  "\u7D27\u51D1": "Compact",
  "\u6309\u6E90\u5206\u5E26": "Bands by feed",
  "\u53EF\u7F29\u653E\u65F6\u95F4\u8F74": "Zoomable axis",
  "\u6708\u5EA6\u70ED\u529B": "Monthly heat",
  "\u4EBA\u7269\u8109\u7EDC": "People threads",
  /* ---------- 弹窗字段 ---------- */
  "\u4EFB\u52A1\u540D": "Task name",
  "\u505A\u4E86\u4EC0\u4E48": "What did you do",
  "\u9879\u76EE": "Project",
  "\u8D1F\u8D23\u4EBA": "Owner",
  "\u6211\u662F\u8C01": "Who am I",
  "\u63A5\u4E0B\u6765 {n} \u5929": "Next {n} days",
  "\u4ECE crew \u91CC\u9009\u81EA\u5DF1\u3002\u8BBE\u4E86\u4E4B\u540E\uFF0C\u65E5\u5386\u53F3\u4FA7\u300C\u8FD9\u5929\u8981\u505A\u7684\u300D\u53EF\u4EE5\u53EA\u5217\u6211\u540D\u4E0B\u7684\u4EFB\u52A1\uFF08\u4E0D\u8BBE\uFF1D\u4E0D\u6309\u4EBA\u5458\u8FC7\u6EE4\uFF09\u3002": "Pick yourself from crew. Once set, the day-view list can show only tasks assigned to you (unset = no owner filter).",
  "\u53EA\u770B\u6211\u540D\u4E0B\u7684\uFF0C\u70B9\u4E00\u4E0B\u770B\u5168\u90E8": "Only mine \u2014 click to see everyone",
  "\u770B\u5168\u90E8\uFF0C\u70B9\u4E00\u4E0B\u53EA\u770B\u6211\u540D\u4E0B\u7684": "Everyone \u2014 click to see only mine",
  "\u4E0D\u8BBE\u7F6E": "Not set",
  "\u9009\u4E00\u4E2A crew \u91CC\u7684\u4EBA\u5458\uFF08\u4E5F\u4F1A\u5217\u51FA\u4EFB\u52A1\u91CC\u51FA\u73B0\u8FC7\u7684\u8D1F\u8D23\u4EBA\uFF09\u3002\u8BBE\u4E86\u4E4B\u540E\uFF0C\u65E5\u5386\u53F3\u4FA7\u300C\u8FD9\u5929\u8981\u505A\u7684\u300D\u53EF\u4EE5\u53EA\u5217\u6211\u540D\u4E0B\u7684\u4EFB\u52A1\uFF08\u4E0D\u8BBE\uFF1D\u4E0D\u6309\u4EBA\u5458\u8FC7\u6EE4\uFF09\u3002": "Pick yourself from crew (owners seen in tasks are listed too). Once set, the day-view list can show only tasks assigned to you (unset = no owner filter).",
  "\u9009\u4E00\u4E2A crew \u91CC\u7684\u4EBA\u5458\u3002\u8BBE\u4E86\u4E4B\u540E\uFF0C\u65E5\u5386\u53F3\u4FA7\u300C\u8FD9\u5929\u8981\u505A\u7684\u300D\u53EF\u4EE5\u53EA\u5217\u6211\u540D\u4E0B\u7684\u4EFB\u52A1\uFF08\u4E0D\u8BBE\uFF1D\u4E0D\u6309\u4EBA\u5458\u8FC7\u6EE4\uFF09\u3002": "Pick yourself from crew. Once set, the day-view list can show only tasks assigned to you (unset = no owner filter).",
  "\u300C\u8FD9\u5929\u8981\u505A\u7684\u300D\u770B\u591A\u8FDC": "How far the day list looks",
  "\u5F00\u5C55\u4E2D\u7684\u4EFB\u52A1\uFF0C\u{1F4C5} \u8D85\u8FC7\u300C\u8FD9\u5929 + \u8FD9\u4E48\u591A\u5929\u300D\u7684\u5C31\u4E0D\u5217\u51FA\u6765\uFF080 = \u4E0D\u8BBE\u4E0A\u9650\uFF09\u3002\u9ED8\u8BA4 7 \u5929\u3002": "In-progress tasks due later than this day + N days are left out (0 = no limit). Default 7 days.",
  "7 \u5929\uFF08\u9ED8\u8BA4\uFF09": "7 days (default)",
  "14 \u5929": "14 days",
  "30 \u5929": "30 days",
  "\u4E0D\u8BBE\u4E0A\u9650": "No limit",
  "\u6211\u7684": "Mine",
  "\u5DF2\u9690\u85CF {n} \u6761": "{n} hidden",
  "\u5171 {n} \u6761\uFF0C\u8D85\u51FA\u7684\u6298\u53E0\u8D77\u6765\u4E86": "{n} in total; the rest are collapsed",
  "\u8FD8\u6709 {n} \u6761\u2026": "{n} more\u2026",
  "\u672A\u6309\u671F\u5B8C\u6210": "Missed that day",
  "\u5199\u8FD9\u4E00\u5929\u7684\u5DE5\u4F5C\u8BB0\u5F55\u2026": "Write this day's note\u2026",
  "\u5220\u9664\u8FD9\u4E2A\u65E5\u7A0B\u5757": "Delete this calendar entry",
  "\u5DF2\u5220\u6389\u8FD9\u4E2A\u65E5\u7A0B\u5757\uFF08\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF09": "Calendar entry deleted (the task itself stays)",
  "\u4EFB\u52A1\u540D\u8BF7\u5728\u4EFB\u52A1\u8BE6\u60C5\u91CC\u6539\uFF0C\u6539\u5B8C\u8FD9\u91CC\u548C\u65E5\u5386\u4E0A\u7684\u5757\u4F1A\u4E00\u8D77\u66F4\u65B0\u3002": "Rename it in the task details; the entry line and calendar blocks follow along.",
  "\u6CA1\u5BF9\u4E0A\u54EA\u6761\u4EFB\u52A1\uFF08\u53EF\u80FD\u6539\u8FC7\u540D\u6216\u642C\u8D70\u4E86\uFF09\uFF0C\u4E0B\u9762\u8BB0\u7684\u5185\u5BB9\u4ECD\u4F1A\u539F\u6837\u4FDD\u7559\u3002": "This entry no longer matches a task (renamed or moved), but what you write below is kept as-is.",
  "\u8FD9\u4E00\u5929\u505A\u4E86\u4EC0\u4E48\uFF08\u8BB0\u5230\u4EFB\u52A1\u5E95\u4E0B\u8FD9\u4E00\u5929\u7684\u5DE5\u4F5C\u8BB0\u5F55\u91CC\uFF09": "What happened this day (saved as this day's note under the task)",
  "\u5DF2\u5199\u8FDB\u4EFB\u52A1\u8FD9\u4E00\u5929\u7684\u5DE5\u4F5C\u8BB0\u5F55": "Saved into that day's note on the task",
  "\u5220\u6389\u8FD9\u4E2A\u65E5\u7A0B\u5757": "Delete this calendar entry",
  "\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF1B**\u8FD9\u4E00\u5929\u7684\u5907\u6CE8**\uFF08{d}\uFF09\u4E5F\u4F1A\u4E00\u8D77\u5220\u6389\u3002": "The task itself stays; **this day's note** ({d}) will be removed too.",
  "\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF0C\u53EA\u5220\u6389\u8FD9\u4E00\u5929\u6392\u7684\u5757\u3002": "The task itself stays; only this day's entry is removed.",
  "\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF0C\u53EA\u6E05\u6389\u6392\u671F\u65E5\u4E0E\u65F6\u95F4\u6BB5\u3002": "The task itself stays; only the scheduled date and time are cleared.",
  "\u4EFB\u52A1\u9875\u7B7E\u4E0A\u663E\u793A\u6570\u91CF": "Show a count on the Task tab",
  "\u50CF\u6D88\u606F\u63D0\u9192\u4E00\u6837\uFF0C\u5728\u300C\u4EFB\u52A1\u300D\u9875\u7B7E\u53F3\u4E0A\u89D2\u6807\u51FA\u300C\u4ECA\u5929\u5230\u671F + \u903E\u671F\u300D\u7684\u672A\u5B8C\u6210\u6761\u6570\u3002\u4E0D\u60F3\u770B\u5C31\u5173\u6389\uFF08\u9ED8\u8BA4\u5F00\uFF09\u3002": "A message-style badge at the top-right of the Tasks tab showing how many undone tasks are due today or overdue. Turn it off to hide (on by default).",
  "\u4ECA\u5929\u5230\u671F + \u903E\u671F\uFF1A{n} \u6761": "{n} due today or overdue",
  "\u6539\u8FD9\u6761\u7684\u540D\u5B57\u2026": "Rename this block\u2026",
  "\u53EA\u6539\u8FD9\u4E00\u6761\u65E5\u7A0B\u4E8B\u4EF6\u7684\u540D\u5B57\uFF08\u4E0D\u4F1A\u52A8\u4EFB\u52A1\u672C\u8EAB\uFF09\uFF1B\u7528\u5728\u300C\u8FD9\u6761\u5757\u6302\u9519\u4E86\u300D\u7684\u65F6\u5019\u3002": "Rename only this schedule event (the task itself is untouched). For blocks that ended up attached to the wrong thing.",
  "\u6539\u8FD9\u6761\u7684\u540D\u5B57": "Rename this block",
  "\u8FD9\u4E00\u6761\u65E5\u7A0B\u4E8B\u4EF6\u7684\u540D\u5B57": "Name for this schedule event",
  "\u5DF2\u6539\u8FD9\u4E00\u6761\u7684\u540D\u5B57": "Block renamed",
  "\u66F4\u8FDC": "Later",
  "{a} \u903E\u671F / {b} \u8981\u505A / {c} \u5DF2\u5B8C\u6210 / {d} \u672A\u5206\u914D\u91CC\u7A0B\u7891 / {e} \u5F85\u6392\u671F / {f} \u66F4\u8FDC": "{a} overdue / {b} to do / {c} done / {d} no milestone / {e} unscheduled / {f} later",
  "\u6700\u8FD1 {d}": "nearest {d}",
  "\u4EE5\u4E0B {n} \u6761\u8FD8\u6CA1\u5F00\u59CB": "{n} not started yet",
  "\uFF08{d} \u8D77\uFF09": " (from {d})",
  "\u672A\u5F00\u59CB": "Not started",
  "\u6539\u65E5\u671F / \u65F6\u95F4\u2026": "Change date / time\u2026",
  "\u6539\u65E5\u7A0B": "Move this entry",
  "\u65E5\u671F\u8981\u50CF 2026-11-11": "The date should look like 2026-11-11",
  "\u65F6\u95F4\u8981\u50CF 09:30": "The time should look like 09:30",
  "\u7ED3\u675F\u8981\u665A\u4E8E\u5F00\u59CB": "The end must be later than the start",
  "\u5DF2\u6539\u5230 {d} {a}\u2013{b}": "Moved to {d} {a}\u2013{b}",
  "\u65E5\u671F\uFF1D\u8FD9\u6761\u65E5\u7A0B\u6392\u5728\u54EA\u5929\uFF1B\u5F00\u59CB / \u7ED3\u675F\uFF1D\u5F53\u5929\u7684\u65F6\u95F4\u6BB5\u3002": "Date = which day this entry sits on; start / end = its time range that day.",
  "\u65E5\u671F": "Date",
  "\u5F00\u59CB": "Start",
  "\u7ED3\u675F": "End",
  "\u5360\u6BD4": "Workload",
  "\u4F18\u5148\u7EA7": "Priority",
  "\u6807\u7B7E": "Tags",
  "\u6B65\u9AA4": "Steps",
  "\u6807\u9898": "Title",
  "\u5185\u5BB9": "Details",
  "\u65F6\u95F4": "Time",
  "\u5730\u70B9": "Place",
  "\u4EBA\u7269": "People",
  "\u7F18\u7531": "Why"
};
var current = "zh";
function currentLanguage() {
  return current === "en" ? "en" : "zh";
}
function t(zh, vars) {
  const template = currentLanguage() === "zh" ? zh : EN[zh] ?? zh;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (all, key) => key in vars ? String(vars[key]) : all);
}

// src/views/dom.ts
function setSvgMarkup(svg, markup) {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`,
    "image/svg+xml"
  );
  const nodes = Array.from(doc.documentElement.childNodes).map((node) => svg.ownerDocument.importNode(node, true));
  svg.replaceChildren(...nodes);
}
var ICON_SHAPES = {
  "chev-l": [["path", { d: "m15 18-6-6 6-6" }]],
  "chev-r": [["path", { d: "m9 18 6-6-6-6" }]],
  "chev-d": [["path", { d: "m6 9 6 6 6-6" }]],
  "pen": [["path", { d: "M12 20h9" }], ["path", { d: "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" }]],
  "plus": [["path", { d: "M12 5v14" }], ["path", { d: "M5 12h14" }]],
  "close": [["path", { d: "M18 6 6 18" }], ["path", { d: "M6 6l12 12" }]],
  "dots": [["circle", { cx: 5, cy: 12, r: 1 }], ["circle", { cx: 12, cy: 12, r: 1 }], ["circle", { cx: 19, cy: 12, r: 1 }]],
  "updown": [["path", { d: "M8 3v18" }], ["path", { d: "M8 3 4 7m4-4 4 4" }], ["path", { d: "M16 21V3" }], ["path", { d: "m16 21 4-4m-4 4-4-4" }]],
  "inbox": [["path", { d: "M3 6h18v12H3z" }], ["path", { d: "m3 7 9 6 9-6" }]],
  "menu": [["path", { d: "M4 6h16M4 12h16M4 18h16" }]],
  "list": [["path", { d: "M8 6h13M8 12h13M8 18h13" }], ["path", { d: "M3 6h.01M3 12h.01M3 18h.01" }]],
  "refresh": [["path", { d: "M21 12a9 9 0 1 1-2.6-6.4" }], ["path", { d: "M21 3v6h-6" }]],
  "expand": [["path", { d: "M15 3h6v6M9 21H3v-6" }], ["path", { d: "M21 3l-7 7M3 21l7-7" }]],
  "star": [["path", { d: "m12 3 2.9 6 6.6.9-4.8 4.6 1.1 6.5L12 18l-5.8 3 1.1-6.5L2.5 9.9 9.1 9Z" }]],
  "warn": [["path", { d: "M12 9v4M12 17h.01" }], ["path", { d: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" }]],
  "check": [["path", { d: "M20 6 9 17l-5-5" }]],
  "undo": [["path", { d: "M3 7v6h6" }], ["path", { d: "M3.5 13a9 9 0 1 0 2.6-6.4L3 9" }]],
  "spark": [["path", { d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" }]]
};
function svgIcon(parent, name, size = 14) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.4");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  for (const [tag, attrs] of ICON_SHAPES[name] || []) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    svg.appendChild(node);
  }
  svg.addClass("tlt-svg");
  parent.appendChild(svg);
  return svg;
}

// src/views/link-suggest.ts
function attachLinkSuggest(app, ta) {
  const doc = ta.ownerDocument;
  const adopt = (el2) => doc === document ? el2 : doc.adoptNode(el2);
  const pop = adopt(createDiv({ cls: "tlt-suggest tlt-hidden" }));
  doc.body.appendChild(pop);
  let hits = [];
  let active = 0;
  let trigger = -1;
  let bang = false;
  let lastQ = "";
  let lastStart = -1;
  const IMG = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
  const files = () => {
    const v = app.vault;
    const all = v.getFiles?.() ?? v.getMarkdownFiles?.() ?? [];
    return all;
  };
  const score = (name, path, q) => {
    const n = name.toLowerCase();
    const p = path.toLowerCase();
    const s = q.toLowerCase();
    if (!s) return 1;
    if (n.startsWith(s)) return 100 - name.length;
    const i = n.indexOf(s);
    if (i >= 0) return 60 - i;
    if (p.includes(s)) return 30;
    let j = 0;
    for (const ch of n) {
      if (ch === s[j]) j++;
      if (j === s.length) break;
    }
    return j === s.length ? 10 : -1;
  };
  const close = () => {
    pop.addClass("tlt-hidden");
    pop.empty();
    hits = [];
    trigger = -1;
    lastQ = "";
    lastStart = -1;
  };
  const probe = () => {
    const pos = ta.selectionStart ?? 0;
    if (pos !== (ta.selectionEnd ?? 0)) return null;
    const before = ta.value.slice(0, pos);
    const open = before.lastIndexOf("[[");
    if (open < 0) return null;
    const q = before.slice(open + 2);
    if (q.includes("]") || q.includes("\n") || q.includes("|")) return null;
    const b = open > 0 && before[open - 1] === "!";
    return { start: b ? open - 1 : open, q, bang: b };
  };
  const paint = () => {
    pop.empty();
    const keepScroll = () => {
      const on = pop.querySelector(".tlt-suggest-i.on");
      on?.scrollIntoView?.({ block: "nearest" });
    };
    hits.forEach((h, i) => {
      const row2 = adopt(createDiv({ cls: "tlt-suggest-i" + (i === active ? " on" : "") }));
      row2.appendChild(adopt(createSpan({ text: h.file.basename })));
      row2.appendChild(adopt(createSpan({ cls: "tlt-suggest-p", text: h.file.path })));
      row2.addEventListener("mousedown", (e) => {
        e.preventDefault();
        pick(i);
      });
      pop.appendChild(row2);
    });
    if (!hits.length) {
      close();
      return;
    }
    const r = ta.getBoundingClientRect();
    pop.style.left = `${Math.round(r.left)}px`;
    pop.style.top = `${Math.round(r.bottom + 4)}px`;
    pop.style.minWidth = `${Math.max(200, Math.min(420, Math.round(r.width)))}px`;
    pop.removeClass("tlt-hidden");
    keepScroll();
  };
  const refresh = () => {
    const p = probe();
    if (!p) {
      close();
      return;
    }
    if (p.start === lastStart && p.q === lastQ && hits.length) {
      bang = p.bang;
      return;
    }
    trigger = p.start;
    bang = p.bang;
    lastStart = p.start;
    lastQ = p.q;
    const scored = files().map((file) => ({ file, score: score(file.basename, file.path, p.q) })).filter((x) => x.score >= 0).sort((a, b) => {
      if (bang) {
        const ai = IMG.test(a.file.name) ? 1 : 0;
        const bi = IMG.test(b.file.name) ? 1 : 0;
        if (ai !== bi) return bi - ai;
      }
      if (b.score !== a.score) return b.score - a.score;
      return a.file.path.length - b.file.path.length;
    }).slice(0, 20);
    hits = scored;
    active = 0;
    paint();
  };
  const pick = (i) => {
    const hit = hits[i];
    if (!hit || trigger < 0) {
      close();
      return;
    }
    const pos = ta.selectionStart ?? 0;
    const name = hit.file.extension === "md" ? hit.file.basename : hit.file.name;
    const link = `${bang ? "!" : ""}[[${name}]]`;
    ta.value = ta.value.slice(0, trigger) + link + ta.value.slice(pos);
    const caret = trigger + link.length;
    ta.setSelectionRange(caret, caret);
    close();
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    ta.focus();
  };
  const onInput = () => refresh();
  const onKey = (ev) => {
    if (pop.hasClass("tlt-hidden")) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (!hits.length) return;
      active = (active + (ev.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length;
      paint();
      return;
    }
    if (ev.key === "Enter" || ev.key === "Tab") {
      ev.preventDefault();
      pick(active);
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  };
  const onBlur = () => window.setTimeout(close, 120);
  const onSel = () => {
    if (!pop.hasClass("tlt-hidden")) refresh();
  };
  ta.addEventListener("input", onInput);
  ta.addEventListener("keydown", onKey);
  ta.addEventListener("blur", onBlur);
  ta.addEventListener("click", onSel);
  ta.addEventListener("keyup", onSel);
  return () => {
    ta.removeEventListener("input", onInput);
    ta.removeEventListener("keydown", onKey);
    ta.removeEventListener("blur", onBlur);
    ta.removeEventListener("click", onSel);
    ta.removeEventListener("keyup", onSel);
    pop.remove();
  };
}

// src/views/md-field.ts
var MarkdownField = class {
  constructor(app, opts) {
    this.modeBtn = null;
    this.comp = new Component();
    this.editing = false;
    this.detachSuggest = null;
    this.app = app;
    this.opts = opts;
    this.el = createDiv({ cls: "tlt-mdf" });
    this.head = this.el.createDiv({ cls: "tlt-mdf-h" });
    if (opts.label) this.head.createSpan({ cls: "tlt-mdf-l", text: opts.label });
    const tail = this.head.createSpan({ cls: "tlt-mdf-tail" });
    if (!opts.readOnly) {
      const btn = tail.createEl("button", { cls: "tlt-btn tiny", text: t("\u7F16\u8F91") });
      btn.type = "button";
      btn.onclick = () => this.setMode(!this.editing);
      this.modeBtn = btn;
    }
    this.preview = this.el.createDiv({ cls: "tlt-mdf-prev markdown-rendered" });
    this.ta = this.el.createEl("textarea", { cls: "tlt-mdf-ta" });
    this.ta.value = opts.value;
    this.ta.placeholder = opts.placeholder ?? "";
    if (opts.minHeight) this.ta.style.minHeight = `${opts.minHeight}px`;
    this.ta.addEventListener("input", () => this.emit());
    this.el.appendChild(this.ta);
    if (!opts.readOnly) this.detachSuggest = attachLinkSuggest(app, this.ta);
    this.comp.load();
    this.setMode(!opts.value.trim() && !opts.readOnly);
  }
  get value() {
    return this.ta.value;
  }
  set value(v) {
    this.ta.value = v ?? "";
    if (!this.editing) void this.paint();
  }
  /** 失焦前把编辑框里的内容同步回值（保存方一般直接读 value） */
  focus() {
    this.ta.focus();
  }
  destroy() {
    try {
      this.detachSuggest?.();
    } catch {
    }
    try {
      this.comp.unload();
    } catch {
    }
  }
  emit() {
    this.opts.onChange?.(this.ta.value);
  }
  setMode(edit) {
    this.editing = edit;
    if (this.modeBtn) this.modeBtn.textContent = edit ? t("\u9884\u89C8") : t("\u7F16\u8F91");
    if (edit) {
      this.preview.addClass("tlt-hidden");
      this.ta.removeClass("tlt-hidden");
      this.ta.focus();
    } else {
      this.ta.addClass("tlt-hidden");
      this.preview.removeClass("tlt-hidden");
      void this.paint();
    }
  }
  async paint() {
    this.preview.empty();
    const md = this.ta.value;
    if (!md.trim()) {
      this.preview.createDiv({
        cls: "tlt-hint",
        text: this.opts.readOnly ? t("\uFF08\u7A7A\uFF09") : t("\u8FD8\u6CA1\u5199\u5185\u5BB9\uFF0C\u70B9\u300C\u7F16\u8F91\u300D\u5199\u70B9\u4EC0\u4E48")
      });
      return;
    }
    await MarkdownRenderer.render(this.app, md, this.preview, this.opts.sourcePath, this.comp);
    if (this.opts.readOnly) return;
    this.preview.querySelectorAll("input[type=checkbox]").forEach((cb, i) => {
      cb.removeAttribute("disabled");
      cb.onclick = (ev) => {
        ev.preventDefault();
        const next = toggleMdCheckbox(this.ta.value, i);
        if (next === this.ta.value) return;
        this.ta.value = next;
        this.emit();
        void this.paint();
      };
    });
  }
};

// src/views/modals.ts
function el(tag, cls, text) {
  const e = createEl(tag);
  if (cls) e.className = cls;
  if (text !== void 0) e.textContent = text;
  return e;
}
function row(parent, label) {
  const r = el("div", "tlt-row");
  r.appendChild(el("span", "tlt-row-l", label));
  const v = el("div", "tlt-row-v");
  r.appendChild(v);
  parent.appendChild(r);
  return v;
}
function seg(parent, opts, cur, onPick) {
  const wrap = el("div", "tlt-seg");
  opts.forEach((o) => {
    const b = el("button", "tlt-seg-b" + (o.v === cur ? " on" : ""), o.t);
    b.onclick = () => {
      wrap.querySelectorAll(".tlt-seg-b").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      onPick(o.v);
    };
    wrap.appendChild(b);
  });
  parent.appendChild(wrap);
  return wrap;
}
var TltModal = class extends Modal {
  constructor(app) {
    super(app);
    this.modalEl?.addClass("tlt-host");
  }
};
var ConfirmModal = class extends TltModal {
  constructor(app, opts, onDone) {
    super(app);
    this.titleText = opts.title;
    this.body = opts.body;
    this.okText = opts.ok || t("\u786E\u8BA4");
    this.danger = opts.danger !== false;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", this.titleText));
    const b = el("div", "tlt-confirm-body");
    this.body.split("\n").forEach((ln) => b.appendChild(el("div", "", ln)));
    contentEl.appendChild(b);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.finish(false);
    const ok = el("button", "tlt-btn " + (this.danger ? "danger" : "pri"), this.okText);
    ok.onclick = () => this.finish(true);
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => ok.focus(), 40);
  }
  finish(ok) {
    this.close();
    void this.onDone(ok);
  }
  onClose() {
    this.contentEl.empty();
  }
};
function projectPicker(app, store, parent, init, draft) {
  const projRow = row(parent, t("\u9879\u76EE"));
  const projWrap = el("div", "tlt-pick");
  const proj = el("select", "tlt-input");
  proj.setAttribute("data-qproject", "1");
  const fillProjects = (keep) => {
    proj.empty();
    [...store.projects(), "\u672A\u5F52\u5C5E"].forEach((p) => {
      const o = createEl("option");
      o.value = p;
      o.textContent = p === "\u672A\u5F52\u5C5E" ? t("\u672A\u5F52\u5C5E") : p;
      if (p === (keep || draft.project)) o.selected = true;
      proj.appendChild(o);
    });
    const n = createEl("option");
    n.value = "__new__";
    n.textContent = t("\uFF0B \u65B0\u5EFA\u9879\u76EE\u2026");
    proj.appendChild(n);
  };
  draft.project = init.project || "";
  fillProjects();
  const projNew = el("input", "tlt-input");
  projNew.placeholder = t("\u65B0\u9879\u76EE\u540D\uFF08= \u6587\u4EF6\u540D\uFF09");
  projNew.addClass("tlt-hidden");
  const msRow = row(parent, t("\u91CC\u7A0B\u7891"));
  const msWrap = el("div", "tlt-pick");
  const msSel = el("select", "tlt-input");
  msSel.setAttribute("data-qmilestone", "1");
  const msNew = el("input", "tlt-input");
  msNew.placeholder = t("\u65B0\u91CC\u7A0B\u7891\u540D");
  msNew.addClass("tlt-hidden");
  const fillMs = () => {
    msSel.empty();
    const list = draft.project ? store.milestones(draft.project).map((m) => m.name) : [];
    const o0 = createEl("option");
    o0.value = "";
    o0.textContent = t("\uFF08\u4E0D\u5F52\u91CC\u7A0B\u7891\uFF09");
    msSel.appendChild(o0);
    list.forEach((name) => {
      const o = createEl("option");
      o.value = name;
      o.textContent = name;
      msSel.appendChild(o);
    });
    const n = createEl("option");
    n.value = "__new__";
    n.textContent = t("\uFF0B \u65B0\u5EFA\u91CC\u7A0B\u7891\u2026");
    msSel.appendChild(n);
    msSel.value = draft.milestone && list.includes(draft.milestone) ? draft.milestone : "";
    msNew.value = "";
    msNew.addClass("tlt-hidden");
  };
  draft.milestone = init.milestone || "";
  fillMs();
  proj.onchange = () => {
    if (proj.value === "__new__") {
      projNew.removeClass("tlt-hidden");
      projNew.focus();
      draft.project = "";
    } else {
      projNew.addClass("tlt-hidden");
      draft.project = proj.value;
      draft.milestone = "";
      fillMs();
    }
  };
  projNew.oninput = () => {
    draft.project = projNew.value.trim();
  };
  msSel.onchange = () => {
    if (msSel.value === "__new__") {
      msNew.removeClass("tlt-hidden");
      msNew.focus();
      draft.milestone = "";
    } else {
      msNew.addClass("tlt-hidden");
      draft.milestone = msSel.value;
    }
  };
  msNew.oninput = () => {
    draft.milestone = msNew.value.trim();
  };
  projWrap.append(proj, projNew);
  projRow.appendChild(projWrap);
  msWrap.append(msSel, msNew);
  msRow.appendChild(msWrap);
}
function scopeRow(parent, draft) {
  const r = row(parent, t("\u5F52\u5C5E"));
  const wrap = el("div", "tlt-quick");
  const paint = () => {
    wrap.empty();
    ["\u5DE5\u4F5C", "\u4E2A\u4EBA"].forEach((v) => {
      const b = el("button", "tlt-chip" + (draft.scope === v ? " on" : ""), t(v));
      b.onclick = () => {
        draft.scope = v;
        paint();
      };
      wrap.appendChild(b);
    });
  };
  paint();
  r.appendChild(wrap);
}
function tagPicker(store, parent, draft) {
  const tagRow = row(parent, t("\u6807\u7B7E"));
  const tagWrap = el("div", "tlt-quick");
  const known = Array.from(new Set(store.tasks.flatMap((x) => x.tags || [])));
  const all = Array.from(/* @__PURE__ */ new Set([...known, ...draft.tags])).filter((x) => x !== "\u5DE5\u4F5C" && x !== "\u4E2A\u4EBA");
  const paint = () => {
    tagWrap.empty();
    all.forEach((tg) => {
      const label = tg === "\u5DE5\u4F5C" ? t("\u5DE5\u4F5C") : tg === "\u4E2A\u4EBA" ? t("\u4E2A\u4EBA") : tg;
      const b = el("button", "tlt-chip" + (draft.tags.includes(tg) ? " on" : ""), label);
      b.onclick = () => {
        draft.tags = draft.tags.includes(tg) ? draft.tags.filter((x) => x !== tg) : [...draft.tags, tg];
        paint();
      };
      tagWrap.appendChild(b);
    });
    const add = el("input", "tlt-input small");
    add.placeholder = t("\u65B0\u6807\u7B7E");
    add.onkeydown = (e) => {
      if (e.key !== "Enter") return;
      const v = add.value.trim();
      if (!v) return;
      if (!all.includes(v)) all.push(v);
      if (!draft.tags.includes(v)) draft.tags.push(v);
      paint();
    };
    tagWrap.appendChild(add);
  };
  paint();
  tagRow.appendChild(tagWrap);
}
function ownerSelect(app, store, parent, draft) {
  const wrap = el("div", "tlt-ownerbox");
  const line = el("div", "tlt-quick");
  const pop = el("div", "tlt-pickpop inline tlt-hidden");
  const draw = () => {
    pop.empty();
    const search = el("input", "tlt-input tlt-picksearch");
    search.placeholder = t("\u641C\u540D\u5B57\u6216\u5C97\u4F4D");
    search.setAttribute("data-ownersearch", "1");
    const list = el("div", "tlt-picklist");
    const fill = () => {
      list.empty();
      const q = search.value.trim();
      const rows = store.staff.filter((x) => !q || x.name.includes(q) || (x.role || "").includes(q));
      if (!rows.length) list.appendChild(el("div", "tlt-hint", t("\u6CA1\u6709\u5339\u914D\u7684\u4EBA")));
      rows.forEach((st) => {
        const on = draft.owners.includes(st.name);
        const r = el("div", "tlt-pickrow" + (on ? " on" : ""));
        r.append(
          el("span", "tlt-pickck" + (on ? " on" : "")),
          el("span", "tlt-pickname", st.name),
          el("span", "tlt-pickrole", st.role || "")
        );
        r.onclick = () => {
          draft.owners = on ? draft.owners.filter((y) => y !== st.name) : [...draft.owners, st.name];
          paint();
          fill();
        };
        list.appendChild(r);
      });
    };
    const createWith = (prefill) => {
      new NewStaffModal(app, store, (created) => {
        draft.owners = draft.owners.includes(created) ? draft.owners : [...draft.owners, created];
        paint();
        fill();
      }).open();
    };
    search.addEventListener("keydown", (ev) => {
      if (ev.isComposing || ev.key === "Process") return;
      if (ev.key !== "Enter") return;
      const q = search.value.trim();
      if (!q) return;
      ev.preventDefault();
      const hit = store.staff.find((x) => x.name === q) || store.staff.filter((x) => x.name.includes(q))[0];
      if (hit) {
        draft.owners = draft.owners.includes(hit.name) ? draft.owners : [...draft.owners, hit.name];
        paint();
        fill();
        return;
      }
      new Notice(t("\u6CA1\u6709\u300C{n}\u300D\u8FD9\u4E2A\u4EBA\uFF0C\u70B9\u4E0B\u9762\u7684\u300C\uFF0B \u65B0\u5EFA\u4EBA\u5458\u300D\u5EFA\u4E00\u4E2A", { n: q }), 3500);
    });
    const addRow = el("button", "tlt-pickadd", t("\uFF0B \u65B0\u5EFA\u4EBA\u5458"));
    addRow.setAttribute("data-owneradd", "1");
    addRow.onclick = (ev) => {
      ev.stopPropagation();
      createWith(search.value.trim());
    };
    search.oninput = fill;
    fill();
    pop.append(search, list, addRow);
  };
  const paint = () => {
    line.empty();
    if (!draft.owners.length) line.appendChild(el("span", "tlt-owner-none", t("\u672A\u6307\u6D3E")));
    draft.owners.forEach((n) => {
      const st = store.staff.find((x2) => x2.name === n);
      const chip = el("span", "tlt-chip on tlt-owner-chip");
      chip.append(el("span", "", n));
      if (st) chip.title = `${st.role} \xB7 ${t("\u4EA7\u80FD")} ${st.capacity}%`;
      const x = el("i", "", "\xD7");
      x.onclick = (ev) => {
        ev.stopPropagation();
        draft.owners = draft.owners.filter((y) => y !== n);
        paint();
      };
      chip.appendChild(x);
      line.appendChild(chip);
    });
    const open = !pop.classList.contains("tlt-hidden");
    const btn = el("button", "tlt-btn tiny", !draft.owners.length ? t("\u9009\u62E9\u8D1F\u8D23\u4EBA\u2026") : open ? t("\u6536\u8D77") : t("\u9009\u62E9\u2026"));
    btn.dataset.ownerpick = "1";
    btn.onclick = (ev) => {
      ev.stopPropagation();
      const isOpen = !pop.classList.contains("tlt-hidden");
      if (isOpen) pop.addClass("tlt-hidden");
      else {
        draw();
        pop.removeClass("tlt-hidden");
      }
      paint();
      if (!isOpen) {
        const box = pop.querySelector(".tlt-picksearch");
        window.setTimeout(() => box?.focus(), 20);
      }
    };
    line.appendChild(btn);
  };
  paint();
  wrap.append(line, pop);
  parent.appendChild(wrap);
}
function seedDue(due, start, commit, mode = "follow") {
  if (mode === "peek") {
    let seeded = false;
    const seed = () => {
      if (seeded || due.value || !start.value) return;
      due.value = start.value;
      due.classList.add("is-auto");
      seeded = true;
    };
    due.addEventListener("pointerdown", seed, true);
    due.addEventListener("mousedown", seed, true);
    due.addEventListener("keydown", seed);
    due.addEventListener("focus", seed);
    due.addEventListener("input", () => {
      seeded = false;
      due.classList.remove("is-auto");
      commit(due.value);
    });
    due.addEventListener("change", () => {
      seeded = false;
      due.classList.remove("is-auto");
      commit(due.value);
    });
    due.addEventListener("blur", () => {
      if (seeded && due.value === start.value) {
        due.value = "";
      }
      due.classList.remove("is-auto");
      seeded = false;
    });
    start.addEventListener("change", () => {
      if (!start.value || !due.value || due.value >= start.value) return;
      seeded = false;
      due.value = start.value;
      due.classList.add("is-auto");
      commit(due.value);
    });
    start.addEventListener("blur", () => {
      if (!start.value || !due.value || due.value >= start.value) return;
      seeded = false;
      due.value = start.value;
      due.classList.add("is-auto");
      commit(due.value);
    });
    return;
  }
  const clampDue = () => {
    if (!start.value || !due.value) return false;
    if (due.value >= start.value) return false;
    due.value = start.value;
    due.classList.add("is-auto");
    commit(due.value);
    return true;
  };
  start.addEventListener("change", clampDue);
  let userSet = false;
  const follow = () => {
    if (clampDue()) return;
    if (userSet || !start.value || due.value === start.value) return;
    due.value = start.value;
    due.classList.add("is-auto");
    commit(start.value);
  };
  start.addEventListener("change", follow);
  start.addEventListener("blur", follow);
  follow();
  due.addEventListener("input", () => {
    userSet = true;
    due.classList.remove("is-auto");
  });
  due.addEventListener("change", () => {
    userSet = true;
    due.classList.remove("is-auto");
    commit(due.value);
  });
}
var NewStaffModal = class extends TltModal {
  constructor(app, store, onDone) {
    super(app);
    this.store = store;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u65B0\u5EFA\u4EBA\u5458")));
    const nameRow = row(contentEl, t("\u59D3\u540D"));
    const name = el("input", "tlt-input wide");
    name.placeholder = t("\u59D3\u540D\uFF08\u4F1A\u5EFA\u4E00\u4E2A crew/<\u59D3\u540D>.md\uFF09");
    name.setAttribute("data-staffname", "1");
    nameRow.appendChild(name);
    const roleRow = row(contentEl, t("\u5C97\u4F4D"));
    const role = el("input", "tlt-input wide");
    role.placeholder = t("\u7B97\u6CD5\u5DE5\u7A0B\u5E08\uFF08\u53EF\u7559\u7A7A\uFF09");
    role.setAttribute("data-staffrole", "1");
    roleRow.appendChild(role);
    contentEl.appendChild(el("div", "tlt-hint", t("\u4EA7\u80FD\u3001\u5728\u5C97\u5929\u6570\u3001\u6280\u80FD\u5728\u751F\u6210\u7684\u6863\u6848\u6587\u4EF6\u91CC\u6539\uFF08\u4EBA\u5458\u9875\u53EF\u6253\u5F00\uFF09\u3002")));
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u521B\u5EFA"));
    ok.setAttribute("data-staffok", "1");
    ok.onclick = () => {
      void (async () => {
        const n = name.value.trim();
        if (!n) {
          new Notice(t("\u5148\u5199\u540D\u5B57"));
          return;
        }
        const made = await this.store.addStaff(n, role.value.trim() || void 0);
        if (!made) {
          new Notice(t("\u300C{n}\u300D\u5DF2\u7ECF\u6709\u6863\u6848\u4E86", { n }));
          this.close();
          void this.onDone(n);
          return;
        }
        await this.store.load();
        this.close();
        void this.onDone(n);
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => name.focus(), 40);
  }
};
var NewProjectModal = class extends TltModal {
  constructor(app, store, onDone) {
    super(app);
    this.store = store;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u65B0\u5EFA\u9879\u76EE")));
    const nameRow = row(contentEl, t("\u540D\u79F0"));
    const name = el("input", "tlt-input wide");
    name.placeholder = t("\u9879\u76EE\u540D\uFF08\u4F1A\u5EFA\u6210\u4E00\u4E2A md\uFF0C## \u662F\u91CC\u7A0B\u7891\uFF09");
    name.setAttribute("data-newname", "1");
    nameRow.appendChild(name);
    const descRow = row(contentEl, t("\u63CF\u8FF0"));
    const desc = el("textarea", "tlt-input tlt-textarea");
    desc.placeholder = t("\u8FD9\u4E2A\u9879\u76EE\u662F\u505A\u4EC0\u4E48\u7684\u3001\u4EA4\u4ED8\u4EC0\u4E48\u2026\uFF08\u53EF\u7559\u7A7A\uFF0C\u4E4B\u540E\u4E5F\u80FD\u6539\uFF09");
    desc.setAttribute("data-newdesc", "1");
    descRow.appendChild(desc);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u521B\u5EFA"));
    ok.setAttribute("data-newok", "1");
    ok.onclick = () => {
      void (async () => {
        const n = name.value.trim();
        const okMade = await this.store.createProject(n);
        if (!okMade) {
          new Notice(t("\u6CA1\u5EFA\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\uFF0C\u6216\u8005\u540C\u540D\u9879\u76EE\u5DF2\u5B58\u5728"));
          return;
        }
        if (desc.value.trim()) await this.store.setProjectInfo(n, n, desc.value);
        await this.store.load();
        this.close();
        void this.onDone();
        new Notice(t("\u5DF2\u65B0\u5EFA\u9879\u76EE\uFF1A{n}", { n }));
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => name.focus(), 40);
    name.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") ok.click();
    });
  }
};
var ProjectInfoModal = class extends TltModal {
  constructor(app, store, from, onDone) {
    super(app);
    this.store = store;
    this.from = from;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u9879\u76EE\u4FE1\u606F")));
    const list = this.store.tasks.filter((t2) => t2.project === this.from);
    const msCount = this.store.milestones(this.from).length;
    const doneCount = list.filter((t2) => t2.done).length;
    const pct = list.length ? Math.round(doneCount / list.length * 100) : 0;
    contentEl.appendChild(el("div", "tlt-hint", t("{m} \u4E2A\u91CC\u7A0B\u7891 \xB7 {n} \u6761\u4EFB\u52A1 \xB7 \u5B8C\u6210 {p}%", { m: msCount, n: list.length, p: pct })));
    const nameRow = row(contentEl, t("\u540D\u79F0"));
    const name = el("input", "tlt-input wide");
    name.value = this.from;
    name.setAttribute("data-projname", "1");
    nameRow.appendChild(name);
    const descRow = row(contentEl, t("\u63CF\u8FF0"));
    const desc = el("textarea", "tlt-input tlt-textarea");
    desc.value = this.store.projectDesc(this.from);
    desc.placeholder = t("\u8FD9\u4E2A\u9879\u76EE\u662F\u505A\u4EC0\u4E48\u7684\u3001\u4EA4\u4ED8\u4EC0\u4E48\u3001\u6709\u8C01\u5728\u53C2\u4E0E\u2026\uFF08\u5B58\u8FDB\u9879\u76EE\u6587\u4EF6\u7684 frontmatter\uFF1Adesc\uFF09");
    desc.setAttribute("data-projdesc", "1");
    descRow.appendChild(desc);
    const hint = el("div", "tlt-hint", t("\u6539\u540D\u79F0\u4F1A\u8FDE\u6587\u4EF6\u4E00\u8D77\u6539\u540D\uFF0C\u65E5\u5FD7\u91CC\u8BB0\u7684\u300C[proj:: \u65E7\u540D]\u300D\u4E5F\u4F1A\u8DDF\u7740\u6539\u3002"));
    contentEl.appendChild(hint);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const save = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    save.onclick = () => {
      void (async () => {
        const to = name.value.trim();
        const r = await this.store.setProjectInfo(this.from, to || this.from, desc.value);
        if (!r.ok) {
          new Notice(t("\u6CA1\u4FDD\u5B58\uFF1A\u540D\u5B57\u4E0D\u80FD\u4E3A\u7A7A"));
          return;
        }
        await this.store.load();
        this.close();
        void this.onDone({ from: this.from, to: to || this.from, renamed: r.renamed });
        new Notice(r.renamed ? t("\u5DF2\u6539\u540D\u4E3A\u300C{n}\u300D{logs}", { n: to, logs: r.logs ? t("\uFF0C{n} \u6761\u65E5\u5FD7\u91CC\u7684\u9879\u76EE\u540D\u4E5F\u6539\u4E86", { n: r.logs }) : "" }) : t("\u5DF2\u4FDD\u5B58\u9879\u76EE\u4FE1\u606F"));
      })();
    };
    foot.append(cancel, save);
    contentEl.appendChild(foot);
  }
};
var TaskModal = class extends TltModal {
  constructor(app, store, task, onChange) {
    super(app);
    this.showTimeline = false;
    this.store = store;
    this.task = task;
    this.onChange = onChange;
    this.draft = {
      title: task.title,
      project: task.project,
      milestone: task.milestone,
      tags: [...task.tags || []],
      scope: task.scope === "\u4E2A\u4EBA" ? "\u4E2A\u4EBA" : "\u5DE5\u4F5C",
      start: task.start,
      due: task.due,
      est: task.est,
      wl: task.wl,
      pw: task.pw,
      pri: task.pri,
      owners: [...task.owners],
      note: task.note || ""
    };
  }
  /** 子项动过之后：重新读盘拿最新的 steps，再重画这一层（不重读会看不到刚加的那条） */
  async refreshSteps(keepFocus = false) {
    await this.store.load();
    const fresh = this.store.tasks.find((x) => x.file === this.task.file && x.title === this.task.title);
    if (fresh) this.task = fresh;
    this.contentEl.empty();
    void this.onOpen();
    if (keepFocus) {
      const input = this.contentEl.querySelector(".tlt-step-add");
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }
  }
  /** 就地改子项文字（回车保存，Esc 取消） */
  editStep(span, index) {
    const input = el("input", "tlt-step-edit");
    const original = span.textContent ?? "";
    input.value = original;
    span.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const commit = (save) => {
      void (async () => {
        if (done) return;
        done = true;
        if (save && input.value !== original) await this.store.setStepText(this.task, index, input.value);
        await this.refreshSteps();
      })();
    };
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.key === "Process") return;
      if (e.key === "Enter") {
        e.preventDefault();
        commit(true);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        commit(false);
      }
    });
    input.addEventListener("blur", () => commit(true));
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    const t2 = this.task;
    const title = el("input", "tlt-input wide");
    title.placeholder = t("\u4EFB\u52A1\u540D");
    title.value = this.draft.title;
    title.oninput = () => {
      this.draft.title = title.value;
    };
    contentEl.appendChild(title);
    projectPicker(this.app, this.store, contentEl, { project: t2.project, milestone: t2.milestone }, this.draft);
    scopeRow(contentEl, this.draft);
    tagPicker(this.store, contentEl, this.draft);
    const dates = row(contentEl, t("\u65F6\u95F4"));
    const dline = el("div", "tlt-dline");
    const start = el("input", "tlt-input date");
    start.type = "date";
    start.value = this.draft.start || "";
    start.title = t("\u5F00\u59CB");
    start.onchange = () => {
      this.draft.start = start.value || void 0;
    };
    const arrow = el("span", "tlt-darrow", "\u2192");
    const dIn = el("input", "tlt-input date");
    dIn.type = "date";
    dIn.value = this.draft.due || "";
    dIn.title = t("\u622A\u6B62");
    dIn.onchange = () => {
      this.draft.due = dIn.value || void 0;
    };
    seedDue(dIn, start, (v) => this.draft.due = v || void 0, "peek");
    dline.append(start, arrow, dIn);
    dates.appendChild(dline);
    const estRow = row(contentEl, t("\u5DE5\u4F5C\u91CF"));
    seg(estRow, [0.5, 1, 2, 3, 5].map((v) => ({ v, t: v + t(" \u5929") })), this.draft.est || 1, (v) => {
      this.draft.est = v;
    });
    const estInput = el("input", "tlt-input small tlt-est-custom");
    estInput.type = "number";
    estInput.step = "0.5";
    estInput.min = "0";
    estInput.value = this.draft.est !== void 0 && ![0.5, 1, 2, 3, 5].includes(this.draft.est) ? String(this.draft.est) : "";
    estInput.placeholder = t("\u81EA\u5B9A\u4E49");
    estInput.onchange = () => {
      const v = Number(estInput.value);
      this.draft.est = Number.isFinite(v) && v > 0 ? v : void 0;
      estRow.querySelectorAll(".tlt-seg-b").forEach((x) => x.classList.remove("on"));
    };
    estRow.appendChild(estInput);
    const pri = row(contentEl, t("\u4F18\u5148\u7EA7"));
    seg(pri, [{ v: 1, t: t("\u666E\u901A") }, { v: 2, t: t("\u9AD8") }, { v: 3, t: t("\u7D27\u6025") }], this.draft.pri || 1, (v) => this.draft.pri = v);
    const whoRowD = row(contentEl, t("\u8D1F\u8D23\u4EBA"));
    ownerSelect(this.app, this.store, whoRowD, this.draft);
    const stepRow = row(contentEl, t("\u5B50\u9879"));
    const stepBox = el("div", "tlt-steps in-modal");
    if (!this.task.steps.length) {
      stepBox.appendChild(el("div", "tlt-hint", t("\u8FD8\u6CA1\u6709\u5B50\u9879\u3002\u52A0\u4E00\u6761\u5C31\u6709\u5173\u952E\u6B65\u9AA4\uFF0C\u4EFB\u52A1\u884C\u4E0A\u4F1A\u51FA\u73B0\u8FDB\u5EA6\u73AF\u3002")));
    }
    this.task.steps.forEach((st, i) => {
      const line = el("div", "tlt-step" + (st.done ? " done" : ""));
      const cb = el("i", "tlt-scb" + (st.done ? " on" : ""));
      cb.onclick = () => {
        void (async () => {
          await this.store.setStepDone(this.task, i, !st.done);
          await this.refreshSteps();
        })();
      };
      const txt = el("span", "tlt-step-t", st.text);
      txt.title = t("\u70B9\u4E00\u4E0B\u6539\u6587\u5B57");
      txt.onclick = () => this.editStep(txt, i);
      const del2 = el("button", "tlt-step-del");
      svgIcon(del2, "close", 11);
      del2.title = t("\u5220\u6389\u8FD9\u6761\u5B50\u9879");
      del2.onclick = () => {
        new ConfirmModal(this.app, {
          title: t("\u5220\u6389\u8FD9\u6761\u5B50\u9879"),
          body: `${st.text}

${t("\u53EA\u5220\u5B50\u9879\uFF0C\u4EFB\u52A1\u672C\u8EAB\u4E0D\u52A8\u3002")}`,
          ok: t("\u5220\u9664")
        }, async (ok) => {
          if (ok) {
            await this.store.deleteStep(this.task, i);
            await this.refreshSteps();
          }
        }).open();
      };
      line.append(cb, txt, del2);
      line.onclick = (ev) => {
        const el2 = ev.target;
        if (el2.closest(".tlt-scb") || el2.closest(".tlt-step-del")) return;
        if (el2.closest(".tlt-step-edit")) return;
        this.editStep(txt, i);
      };
      stepBox.appendChild(line);
    });
    const stepAdd = el("input", "tlt-step-add");
    stepAdd.placeholder = t("\u52A0\u4E00\u6761\u5B50\u9879\uFF0C\u56DE\u8F66");
    stepAdd.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const v = stepAdd.value.trim();
      if (!v) return;
      void (async () => {
        await this.store.addStep(this.task, v);
        await this.refreshSteps(true);
      })();
    });
    stepBox.appendChild(stepAdd);
    stepRow.appendChild(stepBox);
    const noteRow = row(contentEl, t("\u5907\u6CE8"));
    const noteField = new MarkdownField(this.app, {
      value: sortNoteLines(this.draft.note),
      sourcePath: t2.file,
      placeholder: t("\u5907\u6CE8\uFF08\u53EF\u7559\u7A7A\uFF1B\u6309\u5929\u6761\u76EE\u5199\u6210 `\u65E5\u671F\uFF1A\u5185\u5BB9`\uFF09"),
      onChange: (v) => {
        this.draft.note = v;
      },
      minHeight: 64
    });
    noteRow.appendChild(noteField.el);
    const tlRow = row(contentEl, t("\u65F6\u95F4\u7EBF"));
    const tl = el("div", "tlt-tl");
    const tlItems = [
      [t("\u521B\u5EFA"), this.task.created || t("\u672A\u8BB0\u5F55")],
      // 排期日和截止日是两回事，两个都写出来，免得看日历的人以为块挂错了日子
      [t("\u6392\u671F"), this.task.plan ? this.task.plan : t("\u6CA1\u6392\u8FDB\u65F6\u95F4\u8868")],
      [t("\u5B8C\u6210"), this.task.doneAt || t("\u672A\u5B8C\u6210")],
      [t("\u8FDB\u5EA6"), this.task.steps.length ? t("{a}/{b}", { a: this.task.steps.filter((x) => x.done).length, b: this.task.steps.length }) : t("\u65E0\u5B50\u9879")]
    ];
    tlItems.forEach(([k, v]) => {
      const r = el("div", "tlt-tl-r");
      r.append(el("span", "tlt-tl-k", k), el("span", "tlt-tl-v", v));
      if (k === t("\u5B8C\u6210") && this.task.done) {
        const fix = el("button", "tlt-btn tiny", "\u270E " + t("\u8865\u6539"));
        fix.title = t("\u8865\u6539\u5B8C\u6210\u65F6\u95F4\uFF08\u5FD8\u4E86\u6309\u65F6\u52FE\u9009\u65F6\u7528\uFF09");
        fix.onclick = () => new DoneAtModal(this.app, this.store, this.task, () => {
          void (async () => {
            await this.refreshSteps();
            void this.onChange();
          })();
        }).open();
        r.appendChild(fix);
      }
      tl.appendChild(r);
    });
    const tlToggle = el("button", "tlt-btn tiny", this.showTimeline ? t("\u6536\u8D77") : t("\u5C55\u5F00"));
    tlToggle.onclick = () => {
      this.showTimeline = !this.showTimeline;
      this.contentEl.empty();
      void this.onOpen();
    };
    if (!this.showTimeline) tl.addClass("tlt-hidden");
    tlRow.parentElement?.querySelector(".tlt-row-l")?.appendChild(tlToggle);
    tlRow.appendChild(tl);
    const foot = el("div", "tlt-m-foot");
    const save = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    save.onclick = () => {
      void (async () => {
        const d = this.draft;
        if (d.start && d.due && d.due < d.start) {
          d.due = d.start;
        }
        if (d.due !== t2.due) await this.store.setDue(t2, d.due || "");
        if ((d.start || "") !== (t2.start || "")) await this.store.setStart(t2, d.start || "");
        if ((d.note || "") !== (t2.note || "")) await this.store.setTaskNote(t2, d.note || "");
        if (d.wl !== t2.wl) await this.store.setField(t2, "wl", d.wl ?? 0);
        if (d.pw !== t2.pw) await this.store.setField(t2, "pw", d.pw ?? "m");
        if (d.pri !== t2.pri) await this.store.setField(t2, "pri", d.pri ?? 1);
        if ((d.est ?? null) !== (t2.est ?? null)) await this.store.setField(t2, "est", d.est ?? null);
        if ((d.tags || []).join(",") !== (t2.tags || []).join(",")) {
          await this.store.setField(t2, "tags", (d.tags || []).join(", "));
        }
        if (d.scope !== t2.scope) await this.store.setField(t2, "scope", d.scope);
        if ((d.owners || []).join(",") !== t2.owners.join(",")) {
          await this.store.setField(t2, "owner", (d.owners || []).map((o) => `[[${o}]]`).join(", "));
        }
        if (d.title.trim() && d.title.trim() !== t2.title) await this.store.setTitle(t2, d.title.trim());
        const moved = (d.project || "") !== (t2.project || "") || (d.milestone || "") !== (t2.milestone || "");
        if (moved && d.project) await this.store.moveTask(t2, d.project, d.milestone || void 0);
        this.close();
        void this.onChange();
        new Notice(moved ? t("\u5DF2\u4FDD\u5B58\uFF0C\u4EFB\u52A1\u5DF2\u79FB\u52A8") : t("\u5DF2\u5199\u56DE\u4EFB\u52A1\u884C"));
      })();
    };
    const done = el("button", "tlt-btn", t2.done ? t("\u6807\u4E3A\u672A\u5B8C\u6210") : t("\u6807\u8BB0\u5B8C\u6210"));
    done.onclick = () => {
      void (async () => {
        const open2 = t2.steps.filter((x) => !x.done).length;
        if (!t2.done && open2) new Notice(t("\u8FD8\u6709 {n} \u4E2A\u5B50\u9879\u6CA1\u52FE\uFF08\u8FD9\u6B21\u5148\u8BB0\u5B8C\u6210\uFF09", { n: open2 }), 4e3);
        await this.store.toggleTask(t2);
        this.close();
        void this.onChange();
      })();
    };
    const del = el("button", "tlt-btn danger", t("\u5220\u9664\u4EFB\u52A1"));
    del.onclick = () => {
      void (async () => {
        await this.store.deleteTask(t2);
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u5220\u9664\u4EFB\u52A1"));
      })();
    };
    const open = el("button", "tlt-btn", t("\u6253\u5F00\u6240\u5728\u7B14\u8BB0"));
    open.onclick = () => {
      const f = this.app.vault.getAbstractFileByPath(t2.file);
      if (f instanceof TFile) void this.app.workspace.getLeaf(false).openFile(f);
      this.close();
    };
    foot.append(del, done, open, save);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var LogModal = class extends TltModal {
  constructor(app, store, log, onChange) {
    super(app);
    this.store = store;
    this.log = log;
    this.onChange = onChange;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    const taskFile = this.log.taskFile;
    const task = taskFile ? this.store.taskForEvent(this.log) : void 0;
    let title = null;
    if (task) {
      const ro = el("div", "tlt-log-title-ro");
      ro.appendChild(el("span", "", this.log.title));
      const rename = el("button", "tlt-btn tlt-btn-mini", t("\u6539\u8FD9\u6761\u7684\u540D\u5B57\u2026"));
      rename.title = t("\u53EA\u6539\u8FD9\u4E00\u6761\u65E5\u7A0B\u4E8B\u4EF6\u7684\u540D\u5B57\uFF08\u4E0D\u4F1A\u52A8\u4EFB\u52A1\u672C\u8EAB\uFF09\uFF1B\u7528\u5728\u300C\u8FD9\u6761\u5757\u6302\u9519\u4E86\u300D\u7684\u65F6\u5019\u3002");
      rename.onclick = () => {
        new PromptModal(this.app, t("\u6539\u8FD9\u6761\u7684\u540D\u5B57"), t("\u8FD9\u4E00\u6761\u65E5\u7A0B\u4E8B\u4EF6\u7684\u540D\u5B57"), (v) => {
          void (async () => {
            await this.store.updateLog(this.log, { title: v });
            this.close();
            void this.onChange();
            new Notice(t("\u5DF2\u6539\u8FD9\u4E00\u6761\u7684\u540D\u5B57"));
          })();
        }, this.log.title).open();
      };
      ro.appendChild(rename);
      contentEl.appendChild(ro);
      contentEl.appendChild(el("div", "tlt-hint", t("\u4EFB\u52A1\u540D\u8BF7\u5728\u4EFB\u52A1\u8BE6\u60C5\u91CC\u6539\uFF0C\u6539\u5B8C\u8FD9\u91CC\u548C\u65E5\u5386\u4E0A\u7684\u5757\u4F1A\u4E00\u8D77\u66F4\u65B0\u3002")));
    } else if (taskFile && !task) {
      contentEl.appendChild(el("div", "tlt-log-title-ro", this.log.title));
      contentEl.appendChild(el("div", "tlt-hint", t("\u6CA1\u5BF9\u4E0A\u54EA\u6761\u4EFB\u52A1\uFF08\u53EF\u80FD\u6539\u8FC7\u540D\u6216\u642C\u8D70\u4E86\uFF09\uFF0C\u4E0B\u9762\u8BB0\u7684\u5185\u5BB9\u4ECD\u4F1A\u539F\u6837\u4FDD\u7559\u3002")));
    } else {
      title = el("input", "tlt-input wide tlt-log-title");
      title.value = this.log.title;
      title.placeholder = t("\u8FD9\u6761\u8BB0\u5F55\u53EB\u4EC0\u4E48");
      contentEl.appendChild(title);
    }
    contentEl.appendChild(el(
      "div",
      "tlt-m-meta",
      `${this.log.due} \xB7 ${this.log.st || ""}${this.log.en ? "\u2013" + this.log.en : ""}${this.log.project ? " \xB7 " + this.log.project : ""}`
    ));
    const bodyField = new MarkdownField(this.app, {
      value: task ? noteEntryText(task.note || "", this.log.due || "") : this.log.note || "",
      sourcePath: task ? task.file : this.log.file,
      placeholder: task ? t("\u8FD9\u4E00\u5929\u505A\u4E86\u4EC0\u4E48\uFF08\u8BB0\u5230\u4EFB\u52A1\u5E95\u4E0B\u8FD9\u4E00\u5929\u7684\u5DE5\u4F5C\u8BB0\u5F55\u91CC\uFF09") : t("\u8C08\u4E86\u4EC0\u4E48 / \u51B3\u5B9A\u4E86\u4EC0\u4E48 / \u4E0B\u4E00\u6B65\uFF08\u4F1A\u5199\u6210\u6587\u4EF6\u91CC\u7684\u5F15\u7528\u5757\uFF09"),
      minHeight: 74
    });
    contentEl.appendChild(bodyField.el);
    const foot = el("div", "tlt-m-foot");
    const del = el("button", "tlt-btn danger", t("\u5220\u9664\u8FD9\u6761\u8BB0\u5F55"));
    del.onclick = () => {
      void (async () => {
        await this.store.deleteLog(this.log);
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u5220\u9664\u8BB0\u5F55"));
      })();
    };
    const open = el("button", "tlt-btn", t("\u6253\u5F00\u6708\u6587\u4EF6"));
    open.onclick = () => {
      const f = this.app.vault.getAbstractFileByPath(this.log.file);
      if (f instanceof TFile) void this.app.workspace.getLeaf(false).openFile(f);
      this.close();
    };
    const ok = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    ok.onclick = () => {
      void (async () => {
        if (task) {
          await this.store.setTaskNoteEntry(task, this.log.due || "", bodyField.value);
          this.close();
          void this.onChange();
          new Notice(t("\u5DF2\u5199\u8FDB\u4EFB\u52A1\u8FD9\u4E00\u5929\u7684\u5DE5\u4F5C\u8BB0\u5F55"));
          return;
        }
        const t2 = title?.value.trim() ?? this.log.title;
        if (!t2) {
          new Notice(t("\u6807\u9898\u4E0D\u80FD\u7A7A"));
          return;
        }
        await this.store.updateLog(this.log, { title: t2, body: bodyField.value });
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u5199\u56DE\u8BB0\u5F55"));
      })();
    };
    foot.append(del, open, ok);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var DoneAtModal = class extends TltModal {
  constructor(app, store, task, onChange) {
    super(app);
    this.store = store;
    this.task = task;
    this.onChange = onChange;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u6539\u5B8C\u6210\u65F6\u95F4")));
    contentEl.appendChild(el("div", "tlt-m-meta", this.task.title));
    contentEl.appendChild(el("div", "tlt-m-meta", t("\u539F\u6765\u8BB0\u7684\u662F {d}\uFF1B\u8FD9\u91CC\u6539\u7684\u662F\u300C\u5B8C\u6210\u65F6\u95F4\u300D\uFF0C\u4EFB\u52A1\u7684\u5B8C\u6210\u72B6\u6001\u4E0D\u52A8\u3002", { d: this.task.doneAt || t("\u672A\u8BB0\u5F55") })));
    const input = el("input", "tlt-input wide");
    input.type = "date";
    input.value = this.task.doneAt || todayISO();
    input.max = todayISO();
    contentEl.appendChild(input);
    const tip = el("div", "tlt-hint", t("\u60F3\u64A4\u9500\u8FD9\u6B21\u4FEE\u6539\uFF1F\u70B9\u300C\u53D6\u6D88\u300D\u5C31\u884C\uFF0C\u6587\u4EF6\u4E0D\u4F1A\u52A8\u3002"));
    contentEl.appendChild(tip);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u786E\u8BA4\u4FEE\u6539"));
    ok.onclick = () => {
      void (async () => {
        const v = input.value;
        if (!v) {
          new Notice(t("\u5148\u9009\u4E00\u4E2A\u65E5\u671F"));
          return;
        }
        if (v > todayISO()) {
          new Notice(t("\u5B8C\u6210\u65F6\u95F4\u4E0D\u80FD\u586B\u5230\u672A\u6765"));
          return;
        }
        await this.store.setDoneAt(this.task, v);
        this.close();
        void this.onChange();
        new Notice(t("\u5B8C\u6210\u65F6\u95F4\u5DF2\u6539\u4E3A {d}", { d: v }));
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var QuickTaskModal = class extends TltModal {
  constructor(app, store, onChange, preset) {
    super(app);
    this.preset = {};
    this.store = store;
    this.onChange = onChange;
    this.preset = preset || {};
    const pinned = preset?.project && store.projects().includes(preset.project) ? preset.project : "";
    const proj = pinned || store.projects()[0] || "\u672A\u5F52\u5C5E";
    const msList = store.milestones(proj).map((m) => m.name);
    const ms = preset?.milestone && msList.includes(preset.milestone) ? preset.milestone : msList[0] || "";
    this.draft = {
      start: todayISO(),
      due: preset?.due || todayISO(),
      est: 1,
      pri: 1,
      owners: [],
      scope: "\u5DE5\u4F5C",
      project: proj,
      milestone: ms,
      tags: [],
      steps: []
    };
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u65B0\u5EFA\u4EFB\u52A1")));
    const title = el("input", "tlt-input wide");
    title.placeholder = t("\u4EFB\u52A1\u540D");
    title.value = this.preset.title || "";
    contentEl.appendChild(title);
    const projRow = row(contentEl, t("\u9879\u76EE"));
    const projWrap = el("div", "tlt-pick");
    const proj = el("select", "tlt-input");
    proj.setAttribute("data-qproject", "1");
    const fillProjects = (keep) => {
      proj.empty();
      [...this.store.projects(), "\u672A\u5F52\u5C5E"].forEach((p) => {
        const o = createEl("option");
        o.value = p;
        o.textContent = p === "\u672A\u5F52\u5C5E" ? t("\u672A\u5F52\u5C5E") : p;
        if (p === (keep || this.draft.project)) o.selected = true;
        proj.appendChild(o);
      });
      const n = createEl("option");
      n.value = "__new__";
      n.textContent = t("\uFF0B \u65B0\u5EFA\u9879\u76EE\u2026");
      proj.appendChild(n);
    };
    fillProjects();
    const projNew = el("input", "tlt-input");
    projNew.placeholder = t("\u65B0\u9879\u76EE\u540D\uFF08= \u6587\u4EF6\u540D\uFF09");
    projNew.addClass("tlt-hidden");
    proj.onchange = () => {
      if (proj.value === "__new__") {
        projNew.removeClass("tlt-hidden");
        projNew.focus();
        this.draft.project = "";
      } else {
        projNew.addClass("tlt-hidden");
        this.draft.project = proj.value;
        fillMs();
      }
    };
    projNew.oninput = () => {
      this.draft.project = projNew.value.trim();
    };
    projWrap.append(proj, projNew);
    projRow.appendChild(projWrap);
    const msRow = row(contentEl, t("\u91CC\u7A0B\u7891"));
    const msWrap = el("div", "tlt-pick");
    const msSel = el("select", "tlt-input");
    msSel.setAttribute("data-qmilestone", "1");
    const msNew = el("input", "tlt-input");
    msNew.placeholder = t("\u65B0\u91CC\u7A0B\u7891\u540D");
    msNew.addClass("tlt-hidden");
    const fillMs = () => {
      msSel.empty();
      const list = this.draft.project ? this.store.milestones(this.draft.project).map((m) => m.name) : [];
      const o0 = createEl("option");
      o0.value = "";
      o0.textContent = t("\uFF08\u4E0D\u5F52\u91CC\u7A0B\u7891\uFF09");
      msSel.appendChild(o0);
      list.forEach((name) => {
        const o = createEl("option");
        o.value = name;
        o.textContent = name;
        msSel.appendChild(o);
      });
      const n = createEl("option");
      n.value = "__new__";
      n.textContent = t("\uFF0B \u65B0\u5EFA\u91CC\u7A0B\u7891\u2026");
      msSel.appendChild(n);
      msSel.value = list.includes(this.draft.milestone) ? this.draft.milestone : "";
    };
    fillMs();
    msSel.onchange = () => {
      if (msSel.value === "__new__") {
        msNew.removeClass("tlt-hidden");
        msNew.focus();
        this.draft.milestone = "";
      } else {
        msNew.addClass("tlt-hidden");
        this.draft.milestone = msSel.value;
      }
    };
    msNew.oninput = () => {
      this.draft.milestone = msNew.value.trim();
    };
    msWrap.append(msSel, msNew);
    msRow.appendChild(msWrap);
    scopeRow(contentEl, this.draft);
    const tagRow = row(contentEl, t("\u6807\u7B7E"));
    const tagWrap = el("div", "tlt-quick");
    const knownTags = Array.from(new Set(this.store.tasks.flatMap((t2) => t2.tags || [])));
    const allTags = Array.from(/* @__PURE__ */ new Set([...knownTags])).filter((x) => x !== "\u5DE5\u4F5C" && x !== "\u4E2A\u4EBA");
    const paintTags = () => {
      tagWrap.empty();
      allTags.forEach((tg) => {
        const label = tg === "\u5DE5\u4F5C" ? t("\u5DE5\u4F5C") : tg === "\u4E2A\u4EBA" ? t("\u4E2A\u4EBA") : tg;
        const b = el("button", "tlt-chip" + (this.draft.tags.includes(tg) ? " on" : ""), label);
        b.onclick = () => {
          const a = this.draft.tags;
          this.draft.tags = a.includes(tg) ? a.filter((x) => x !== tg) : [...a, tg];
          paintTags();
        };
        tagWrap.appendChild(b);
      });
      const add = el("input", "tlt-input small");
      add.placeholder = t("\u65B0\u6807\u7B7E");
      add.onkeydown = (e) => {
        if (e.key !== "Enter") return;
        const v = add.value.trim();
        if (!v) return;
        if (!allTags.includes(v)) allTags.push(v);
        if (!this.draft.tags.includes(v)) this.draft.tags.push(v);
        paintTags();
      };
      tagWrap.appendChild(add);
    };
    paintTags();
    tagRow.appendChild(tagWrap);
    const dateRow = row(contentEl, t("\u65F6\u95F4"));
    const dline = el("div", "tlt-dline");
    const start = el("input", "tlt-input date");
    start.type = "date";
    start.value = this.draft.start || todayISO();
    start.title = t("\u5F00\u59CB");
    start.onchange = () => {
      this.draft.start = start.value;
    };
    const due = el("input", "tlt-input date");
    due.type = "date";
    due.value = this.draft.due || "";
    due.title = t("\u622A\u6B62");
    due.onchange = () => {
      this.draft.due = due.value || void 0;
    };
    seedDue(due, start, (v) => this.draft.due = v || void 0);
    dline.append(start, el("span", "tlt-darrow", "\u2192"), due);
    dateRow.appendChild(dline);
    const estRow = row(contentEl, t("\u5DE5\u4F5C\u91CF"));
    const estOpts = [0.5, 1, 2, 3, 5].map((v) => ({ v, t: v + t(" \u5929") }));
    seg(estRow, estOpts, this.draft.est || 1, (v) => {
      this.draft.est = v;
      estInput.value = "";
    });
    const estInput = el("input", "tlt-input small tlt-est-custom");
    estInput.type = "number";
    estInput.step = "0.5";
    estInput.min = "0";
    estInput.value = estOpts.some((o) => o.v === this.draft.est) ? "" : String(this.draft.est ?? "");
    estInput.placeholder = t("\u81EA\u5B9A\u4E49");
    estInput.onchange = () => {
      const v = Number(estInput.value);
      this.draft.est = Number.isFinite(v) && v > 0 ? v : 1;
      estRow.querySelectorAll(".tlt-seg-b").forEach((x) => x.classList.remove("on"));
    };
    estRow.appendChild(estInput);
    const priRow = row(contentEl, t("\u4F18\u5148\u7EA7"));
    seg(priRow, [{ v: 1, t: t("\u666E\u901A") }, { v: 2, t: t("\u9AD8") }, { v: 3, t: t("\u7D27\u6025") }], this.draft.pri || 1, (v) => this.draft.pri = v);
    const whoRow = row(contentEl, t("\u8D1F\u8D23\u4EBA"));
    ownerSelect(this.app, this.store, whoRow, this.draft);
    const stepRow = row(contentEl, t("\u5B50\u9879"));
    const stepBox = el("div", "tlt-steps in-modal");
    const addStep = () => {
      const input = el("input", "tlt-step-add");
      input.placeholder = t("\u52A0\u4E00\u6761\u5B50\u9879\uFF0C\u56DE\u8F66");
      input.addEventListener("keydown", (e) => {
        if (e.isComposing || e.key === "Process") return;
        if (e.key !== "Enter") return;
        const v = input.value.trim();
        if (!v) return;
        e.preventDefault();
        this.draft.steps.push(v);
        paintSteps();
        const again = stepBox.querySelector(".tlt-step-add");
        if (again) again.focus();
      });
      return input;
    };
    const paintSteps = () => {
      stepBox.empty();
      this.draft.steps.forEach((txt, i) => {
        const line = el("div", "tlt-step draft");
        line.appendChild(el("span", "tlt-step-no", String(i + 1)));
        const span = el("span", "tlt-step-t", txt);
        span.title = t("\u70B9\u4E00\u4E0B\u6539\u6587\u5B57");
        line.appendChild(span);
        const del = el("button", "tlt-step-del", "\xD7");
        del.title = t("\u53BB\u6389\u8FD9\u6761\u5B50\u9879");
        del.onclick = () => {
          this.draft.steps.splice(i, 1);
          paintSteps();
        };
        line.appendChild(del);
        const startEdit = () => {
          if (line.querySelector(".tlt-step-edit")) return;
          const input = el("input", "tlt-step-edit");
          input.value = this.draft.steps[i] ?? "";
          input.title = t("\u56DE\u8F66\u4FDD\u5B58\uFF0CEsc \u53D6\u6D88");
          span.replaceWith(input);
          input.focus();
          input.select();
          let done = false;
          const commit = (save) => {
            if (done) return;
            done = true;
            if (save) {
              const v = input.value.trim();
              if (v) this.draft.steps[i] = v;
            }
            paintSteps();
          };
          input.addEventListener("keydown", (e) => {
            if (e.isComposing || e.key === "Process") return;
            if (e.key === "Enter") {
              e.preventDefault();
              commit(true);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              commit(false);
            }
          });
          input.addEventListener("blur", () => commit(true));
        };
        span.onclick = startEdit;
        line.onclick = (ev) => {
          const el2 = ev.target;
          if (el2.closest(".tlt-step-del") || el2.closest(".tlt-step-edit")) return;
          startEdit();
        };
        stepBox.appendChild(line);
      });
      stepBox.appendChild(addStep());
    };
    paintSteps();
    stepRow.appendChild(stepBox);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u521B\u5EFA"));
    ok.onclick = () => {
      void (async () => {
        const name = title.value.trim();
        if (!name) {
          new Notice(t("\u5148\u5199\u4EFB\u52A1\u540D"));
          return;
        }
        await this.store.addTask(this.draft.project, this.draft.milestone || void 0, {
          title: name,
          start: this.draft.start,
          due: this.draft.due,
          est: this.draft.est,
          pri: this.draft.pri,
          owners: this.draft.owners,
          tags: this.draft.tags,
          scope: this.draft.scope,
          steps: this.draft.steps.length ? this.draft.steps.map((text) => ({ text, done: false })) : void 0
        });
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u521B\u5EFA\u4EFB\u52A1"));
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => {
      const ae = document.activeElement;
      if (ae && ae !== document.body && this.contentEl.contains(ae)) return;
      title.focus();
    }, 50);
    title.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ok.click();
    });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var QuickLogModal = class extends TltModal {
  constructor(app, store, date, onChange, startAt = "09:00") {
    super(app);
    this.store = store;
    this.date = date;
    this.onChange = onChange;
    this.startAt = startAt;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u8BB0\u4E00\u6761 \xB7 {d}", { d: this.date })));
    contentEl.appendChild(el("div", "tlt-m-meta", t("\u8BB0\u5F55\u662F\u300C\u5B9E\u9645\u53D1\u751F\u300D\u7684\u4E8B")));
    const st = el("input", "tlt-input");
    st.type = "time";
    st.value = this.startAt;
    const en = el("input", "tlt-input");
    en.type = "time";
    const [hh, mm] = this.startAt.split(":").map(Number);
    en.value = minToHHMM(Math.min(23 * 60 + 59, hh * 60 + (mm || 0) + 60));
    const times = el("div", "tlt-times");
    times.append(st, el("span", "tlt-dash", "\u2013"), en);
    contentEl.appendChild(times);
    const title = el("input", "tlt-input wide");
    title.placeholder = t("\u505A\u4E86\u4EC0\u4E48");
    contentEl.appendChild(title);
    const body = el("textarea", "tlt-textarea");
    body.placeholder = t("\u6B63\u6587\uFF08\u53EF\u7559\u7A7A\uFF09");
    contentEl.appendChild(body);
    const foot = el("div", "tlt-m-foot");
    const ok = el("button", "tlt-btn pri", t("\u8BB0\u5F55"));
    ok.onclick = () => {
      void (async () => {
        if (!title.value.trim()) return;
        await this.store.addLog(this.date, {
          st: st.value,
          en: en.value,
          title: title.value.trim(),
          body: body.value.trim() || void 0
        });
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u5199\u5165\u8BB0\u5F55"));
      })();
    };
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => {
      const ae = document.activeElement;
      if (ae && ae !== document.body && this.contentEl.contains(ae)) return;
      title.focus();
    }, 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var StaffModal = class extends TltModal {
  constructor(app, store, staff, onChange) {
    super(app);
    this.store = store;
    this.staff = staff;
    this.onChange = onChange;
  }
  async onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    const s = this.staff;
    const head = el("div", "tlt-staff-head");
    const av = el("span", "tlt-av big", s.name.slice(-2));
    if (s.color) av.style.background = s.color;
    const who = el("div", "tlt-who");
    who.append(el("div", "tlt-staff-name", s.name), el("div", "tlt-staff-role", s.role || t("\u672A\u586B\u5C97\u4F4D")));
    head.append(av, who);
    contentEl.appendChild(head);
    const period = this.store.settings.defaultPeriod;
    const sat = workloadBreakdown(this.store.tasks, s.name, period, { capacity: s.capacity, days: s.days });
    const grid = el("div", "tlt-staff-grid");
    const cell = (label, value) => {
      const c = el("div", "tlt-staff-cell");
      c.append(el("span", "tlt-staff-l", label), el("b", "", value));
      grid.appendChild(c);
    };
    cell(t("\u4EA7\u80FD"), `${s.capacity}%`);
    cell(t("\u5728\u5C97"), t("\u6BCF\u5468 {n} \u5929", { n: s.days }));
    cell(t("\u53EF\u7528"), t("\u6BCF\u6708 {n} \u4EBA\u5929", { n: sat.avail }));
    cell(t("\u5DF2\u6392"), t("{n} \u4EBA\u5929\uFF08{p}%\uFF09", { n: sat.sum, p: sat.pct }));
    cell(t("\u672C\u5468\u671F\u4EFB\u52A1"), t("{a} \u9879 \xB7 \u5176\u4E2D {b} \u9879\u6CA1\u586B\u5DE5\u4F5C\u91CF", { a: sat.inWin.length, b: sat.noEst.length }));
    contentEl.appendChild(grid);
    const skillRow = el("div", "tlt-staff-line");
    skillRow.appendChild(el("span", "tlt-staff-l", t("\u6280\u80FD")));
    const chips = el("div", "tlt-quick");
    (s.skills || []).length ? s.skills.forEach((k) => chips.appendChild(el("span", "tlt-chip on", k))) : chips.appendChild(el("span", "tlt-hint", t("\u8FD8\u6CA1\u586B")));
    skillRow.appendChild(chips);
    contentEl.appendChild(skillRow);
    if (s.note) {
      const noteRow = el("div", "tlt-staff-line");
      noteRow.appendChild(el("span", "tlt-staff-l", t("\u5907\u6CE8")));
      noteRow.appendChild(el("div", "tlt-staff-note", s.note));
      contentEl.appendChild(noteRow);
    }
    const tasks = sat.mine.slice().sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    const listRow = el("div", "tlt-staff-line");
    listRow.appendChild(el("span", "tlt-staff-l", t("\u624B\u4E0A")));
    const ul = el("div", "tlt-staff-tasks");
    if (tasks.length) {
      tasks.forEach((t2) => {
        const r = el("div", "tlt-staff-task click");
        r.title = t("\u70B9\u51FB\u6253\u5F00\u4EFB\u52A1\u8BE6\u60C5\uFF08\u53EF\u6539\u65E5\u671F / \u8D1F\u8D23\u4EBA / \u5DE5\u4F5C\u91CF / \u5B50\u9879\uFF09");
        r.append(el("span", "tlt-staff-tt", t2.title));
        const bits = [];
        if (t2.due) bits.push(t2.due.slice(5));
        else bits.push(t("\u6CA1\u6392\u671F"));
        bits.push(t2.est !== void 0 ? `${t2.est} ${t("\u4EBA\u5929")}` : t("\u6CA1\u4F30"));
        r.append(el("span", "tlt-hint", bits.join(" \xB7 ")));
        const pen = el("button", "tlt-row-pen", "\u{1F4DD}");
        pen.title = t("\u6253\u5F00\u4EFB\u52A1\u8BE6\u60C5");
        r.appendChild(pen);
        r.onclick = (ev) => {
          ev.stopPropagation();
          new TaskModal(this.app, this.store, t2, () => {
            void this.onChange?.();
          }).open();
        };
        ul.appendChild(r);
      });
    } else {
      ul.appendChild(el("div", "tlt-hint", t("\u8FD9\u4E2A\u4EBA\u624B\u4E0A\u6CA1\u6709\u672A\u5B8C\u6210\u7684\u4EFB\u52A1")));
    }
    listRow.appendChild(ul);
    contentEl.appendChild(listRow);
    contentEl.appendChild(el("div", "tlt-hint", t("\u6863\u6848\u6587\u4EF6\uFF1A{p}", { p: s.file })));
    const foot = el("div", "tlt-m-foot");
    const del = el("button", "tlt-btn danger", t("\u5220\u9664\u6863\u6848"));
    del.onclick = () => {
      void (async () => {
        await this.store.removeStaff(s);
        this.close();
        void this.onChange?.();
        new Notice(t("\u5DF2\u5220\u9664 {n} \u7684\u6863\u6848", { n: s.name }));
      })();
    };
    const open = el("button", "tlt-btn pri", t("\u6253\u5F00\u6863\u6848\u6587\u4EF6"));
    open.onclick = () => {
      const file = this.app.vault.getAbstractFileByPath(s.file);
      if (file instanceof TFile) void this.app.workspace.getLeaf(false).openFile(file);
      this.close();
    };
    foot.append(del, open);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var TaskPeekModal = class extends TltModal {
  constructor(app, store, task, onJump) {
    super(app);
    this.store = store;
    this.task = task;
    this.onJump = onJump;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.addClass("tlt-peek");
    const t2 = this.task;
    contentEl.appendChild(el("div", "tlt-peek-title", t2.title));
    const rows = [
      [t("\u9879\u76EE"), `${t2.project}${t2.milestone ? " \xB7 " + t2.milestone : ""}`],
      [t("\u65F6\u95F4"), `${t2.start ? t2.start + " \u2192 " : ""}${t2.due || t("\u672A\u6392\u671F")}`],
      [t("\u5DE5\u4F5C\u91CF"), t2.est !== void 0 ? `${t2.est} ${t("\u4EBA\u5929")}` : t2.wl ? `${t2.wl}%` : t("\u672A\u4F30")],
      [t("\u8D1F\u8D23\u4EBA"), t2.owners.length ? t2.owners.join(t("\u3001")) : t("\u672A\u5206\u914D")],
      [t("\u72B6\u6001"), t2.done ? t("\u5DF2\u5B8C\u6210") : t("\u8FDB\u884C\u4E2D")]
    ];
    rows.forEach(([k, v]) => {
      const r = el("div", "tlt-peek-row");
      r.append(el("span", "tlt-peek-k", k), el("span", "tlt-peek-v", v));
      contentEl.appendChild(r);
    });
    if (t2.note) {
      contentEl.appendChild(el("div", "tlt-peek-sec", t("\u5907\u6CE8")));
      const box = el("div", "tlt-peek-note markdown-rendered");
      contentEl.appendChild(box);
      const parts = [];
      parts.push(noteGeneralText(t2.note));
      splitNoteEntries(t2.note).filter((e) => e.date).forEach((e) => parts.push(`**${e.date}**\uFF1A${e.text}`));
      void MarkdownRenderer.render(this.app, parts.filter(Boolean).join("\n\n"), box, t2.file, this);
    }
    const foot = el("div", "tlt-m-foot");
    const open = el("button", "tlt-btn pri", t("\u6253\u5F00\u4EFB\u52A1 \u2192"));
    open.onclick = () => {
      this.close();
      void this.onJump();
    };
    foot.appendChild(open);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var NoteEntryModal = class extends TltModal {
  constructor(app, store, task, date, onChange) {
    super(app);
    this.store = store;
    this.task = task;
    this.date = date;
    this.onChange = onChange;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u5907\u6CE8 \xB7 {d}", { d: this.date })));
    contentEl.appendChild(el("div", "tlt-hint", t("\u8BB0\u5728\u8FD9\u4E00\u5929\u540D\u4E0B\uFF1A\u652F\u6301 [[\u53CC\u94FE]] \u4E0E markdown\uFF0C\u53EF\u5199\u591A\u884C\u3002\u6E05\u7A7A\uFF1D\u5220\u6389\u8FD9\u4E00\u5929\u7684\u5907\u6CE8\u3002")));
    const area = el("textarea", "tlt-input tlt-textarea tlt-note-ta");
    area.value = noteEntryText(this.task.note || "", this.date);
    area.placeholder = t("\u4ECA\u5929\u8981\u5E26\u4EC0\u4E48 / \u627E\u8C01 / \u6CE8\u610F\u4EC0\u4E48\u2026");
    contentEl.appendChild(area);
    const foot = el("div", "tlt-m-foot");
    const clear = el("button", "tlt-btn danger", t("\u6E05\u7A7A\u8FD9\u5929"));
    clear.onclick = () => {
      void (async () => {
        await this.store.setTaskNoteEntry(this.task, this.date, "");
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u6E05\u7A7A {d} \u7684\u5907\u6CE8", { d: this.date }));
      })();
    };
    const save = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    save.onclick = () => {
      void (async () => {
        await this.store.setTaskNoteEntry(this.task, this.date, area.value);
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u5199\u8FDB {d} \u7684\u5907\u6CE8", { d: this.date }));
      })();
    };
    foot.append(clear, save);
    contentEl.appendChild(foot);
    window.setTimeout(() => area.focus(), 40);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var MilestoneModal = class extends TltModal {
  constructor(app, store, info) {
    super(app);
    this.store = store;
    this.info = info;
    this.onRenamed = info.onRenamed || (() => {
    });
    this.onChanged = info.onChanged || (() => {
    });
    this.onDeleted = info.onDeleted || (() => {
    });
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    this.modalEl?.addClass("tlt-wide");
    const m = this.info;
    const done = m.tasks.filter((t2) => t2.done).length;
    contentEl.appendChild(el("div", "tlt-m-title", t("\u91CC\u7A0B\u7891")));
    contentEl.appendChild(el(
      "div",
      "tlt-m-meta",
      t("{p} \xB7 {a}/{b} \u6761\u4EFB\u52A1\u5B8C\u6210", { p: m.project, a: done, b: m.tasks.length })
    ));
    const lab = el("div", "tlt-m-field");
    lab.appendChild(el("div", "tlt-m-label", t("\u540D\u79F0")));
    const name = el("input", "tlt-input");
    name.value = m.name;
    lab.appendChild(name);
    contentEl.appendChild(lab);
    const foot = el("div", "tlt-m-foot");
    const del = el("button", "tlt-btn danger", t("\u5220\u9664\u91CC\u7A0B\u7891"));
    del.dataset.msdel = `${m.project}::${m.name}`;
    del.onclick = () => {
      new ConfirmModal(this.app, {
        title: t("\u5220\u9664\u91CC\u7A0B\u7891\uFF1A{n}", { n: m.name }),
        body: t("\u53EA\u5220\u300C{n}\u300D\u8FD9\u4E00\u8282\uFF1B\u91CC\u9762\u7684 {c} \u6761\u4EFB\u52A1\u4E00\u4E2A\u90FD\u4E0D\u4F1A\u5220\uFF0C\n\u5B83\u4EEC\u4F1A\u53D8\u6210\u300C\u4E0D\u5F52\u91CC\u7A0B\u7891\u300D\uFF08\u7559\u5728\u540C\u4E00\u4E2A\u9879\u76EE\u6587\u4EF6\u91CC\uFF09\u3002", { n: m.name, c: m.tasks.length }),
        ok: t("\u5220\u9664\u91CC\u7A0B\u7891")
      }, async (yes) => {
        if (!yes) return;
        const ok = await this.store.deleteMilestone(m.project, m.name);
        this.close();
        if (!ok) {
          new Notice(t("\u6CA1\u5220\u6210\uFF1A\u6CA1\u627E\u5230\u8FD9\u4E2A\u91CC\u7A0B\u7891\u6240\u5728\u7684\u5C0F\u8282"));
          return;
        }
        await this.store.load();
        this.onDeleted();
        new Notice(t("\u5DF2\u5220\u9664\u91CC\u7A0B\u7891\uFF0C{c} \u6761\u4EFB\u52A1\u5DF2\u53D8\u6210\u300C\u4E0D\u5F52\u91CC\u7A0B\u7891\u300D", { c: m.tasks.length }), 3500);
      }).open();
    };
    const save = el("button", "tlt-btn", t("\u4FDD\u5B58"));
    save.onclick = () => {
      void (async () => {
        const next = name.value.trim();
        if (!next) {
          new Notice(t("\u540D\u5B57\u4E0D\u80FD\u662F\u7A7A\u7684"));
          return;
        }
        if (next === m.name) {
          this.close();
          return;
        }
        const ok = await this.store.renameMilestone(m.project, m.name, next);
        if (!ok) {
          new Notice(t("\u6CA1\u6539\u6210\uFF1A\u540C\u540D\u5DF2\u5B58\u5728\uFF0C\u6216\u539F\u6765\u7684\u5C0F\u8282\u5DF2\u4E0D\u5728"));
          return;
        }
        await this.store.load();
        this.close();
        this.onRenamed(next);
        this.onChanged();
        new Notice(t("\u5DF2\u91CD\u547D\u540D\u4E3A\uFF1A{n}", { n: next }), 3e3);
      })();
    };
    const close = el("button", "tlt-btn", t("\u5173\u95ED"));
    close.onclick = () => this.close();
    foot.append(del, save, close);
    contentEl.appendChild(foot);
    window.setTimeout(() => name.focus(), 40);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var MilestonePeekModal = class extends TltModal {
  constructor(app, store, milestone, onOpenMs) {
    super(app);
    this.store = store;
    this.milestone = milestone;
    this.onOpenMs = onOpenMs;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    const m = this.milestone;
    const done = m.tasks.filter((t2) => t2.done).length;
    contentEl.appendChild(el("div", "tlt-peek-title", m.name));
    const rows = [
      [t("\u9879\u76EE"), m.project],
      [t("\u8FDB\u5EA6"), t("{a}/{b}\uFF08{p}%\uFF09", { a: done, b: m.tasks.length, p: Math.round(done / m.tasks.length * 100) })],
      [t("\u4EBA\u5929"), t("{n} \u5929", { n: m.tasks.reduce((n, t2) => n + (t2.est || 0), 0) })],
      [t("\u8D1F\u8D23\u4EBA"), Array.from(new Set(m.tasks.flatMap((t2) => t2.owners))).join(t("\u3001")) || t("\u672A\u5206\u914D")]
    ];
    rows.forEach(([k, v]) => {
      const r = el("div", "tlt-peek-row");
      r.append(el("span", "tlt-peek-k", k), el("span", "tlt-peek-v", v));
      contentEl.appendChild(r);
    });
    const list = el("div", "tlt-peek-tasks");
    m.tasks.slice(0, 8).forEach((t2) => {
      const r = el("div", "tlt-peek-task");
      r.append(el("span", "", `${t2.done ? "\u2713" : "\u25CB"} ${t2.title}`), el("span", "tlt-hint", t2.due || ""));
      list.appendChild(r);
    });
    contentEl.appendChild(list);
    const foot = el("div", "tlt-m-foot");
    const rename = el("button", "tlt-btn", t("\u91CD\u547D\u540D"));
    rename.title = t("\u6539\u9879\u76EE\u6587\u4EF6\u91CC\u8FD9\u4E2A ## \u5C0F\u8282\u7684\u6807\u9898");
    rename.onclick = () => {
      this.close();
      new PromptModal(this.app, t("\u91CD\u547D\u540D\u91CC\u7A0B\u7891"), t("\u91CC\u7A0B\u7891\u540D\uFF08\u9879\u76EE\u6587\u4EF6\u91CC\u7684 ## \u5C0F\u8282\uFF09"), async (name) => {
        const ok = await this.store.renameMilestone(m.project, m.name, name);
        new Notice(ok ? t("\u5DF2\u91CD\u547D\u540D\u4E3A\uFF1A{n}", { n: name }) : t("\u6CA1\u6539\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\u3001\u540C\u540D\u5DF2\u5B58\u5728\uFF0C\u6216\u539F\u6765\u7684\u5C0F\u8282\u5DF2\u4E0D\u5728"));
        await this.store.load();
        this.onOpenMs();
      }, m.name).open();
    };
    const open = el("button", "tlt-btn pri", t("\u6253\u5F00\u91CC\u7A0B\u7891 \u2192"));
    open.onclick = () => {
      this.close();
      this.onOpenMs();
    };
    foot.append(rename, open);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var AddStaffModal = class extends TltModal {
  constructor(app, store, onChange) {
    super(app);
    this.store = store;
    this.onChange = onChange;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u6DFB\u52A0\u6210\u5458")));
    contentEl.appendChild(el(
      "div",
      "tlt-m-meta",
      t("\u4F1A\u5728 {d}/ \u65B0\u5EFA\u4E00\u4E2A\u6863\u6848\u6587\u4EF6\uFF0Cfrontmatter \u91CC\u586B\u5C97\u4F4D\u4E0E\u4EA7\u80FD\u3002", { d: this.store.settings.teamFolder })
    ));
    const name = el("input", "tlt-input wide");
    name.placeholder = t("\u59D3\u540D\uFF08= \u6587\u4EF6\u540D\uFF09");
    contentEl.appendChild(name);
    const role = el("input", "tlt-input wide");
    role.placeholder = t("\u5C97\u4F4D\uFF0C\u9ED8\u8BA4\u300C\u7B97\u6CD5\u5DE5\u7A0B\u5E08\u300D");
    contentEl.appendChild(role);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u521B\u5EFA"));
    ok.onclick = () => {
      void (async () => {
        const n = name.value.trim();
        if (!n) return;
        const created = await this.store.addStaff(n);
        if (!created) {
          new Notice(t("\u540C\u540D\u6863\u6848\u5DF2\u5B58\u5728"));
          return;
        }
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u521B\u5EFA {n} \u7684\u6863\u6848\uFF0C\u70B9\u5361\u7247\u53EF\u67E5\u770B/\u7F16\u8F91", { n }));
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => name.focus(), 50);
    name.addEventListener("keydown", (e) => {
      if (e.isComposing || e.key === "Process") return;
      if (e.key === "Enter") ok.click();
    });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var IdeaModal = class extends TltModal {
  constructor(app, store, idea, onChange) {
    super(app);
    this.store = store;
    this.idea = idea;
    this.onChange = onChange;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    const isNew = !this.idea;
    contentEl.appendChild(el("div", "tlt-idea-kicker", isNew ? t("\u65B0\u5EFA\u968F\u624B\u8BB0") : t("\u968F\u624B\u8BB0")));
    const title = el("input", "tlt-idea-title");
    title.placeholder = t("\u4E00\u53E5\u8BDD\u8BB0\u4E0B\u6765");
    title.value = this.idea?.title || "";
    contentEl.appendChild(title);
    let tags = this.idea ? ideaFilterTags(this.idea) : [];
    contentEl.appendChild(el("div", "tlt-field-label", t("\u6807\u7B7E")));
    const tagWrap = el("div", "tlt-idea-tagwrap");
    const paint = () => {
      tagWrap.empty();
      tags.forEach((tg) => {
        const chip = el("span", "tlt-tagchip");
        chip.append(el("span", "", tg));
        const x = el("i", "", "\xD7");
        x.onclick = () => {
          tags = tags.filter((t2) => t2 !== tg);
          paint();
          paintLib();
        };
        chip.appendChild(x);
        tagWrap.appendChild(chip);
      });
    };
    paint();
    contentEl.appendChild(tagWrap);
    contentEl.appendChild(el("div", "tlt-field-label", t("\u6807\u7B7E\u5E93\uFF08\u70B9\u4E00\u4E0B\u52A0\u5165\uFF0C\u270E \u4FEE\u6539\uFF09")));
    const lib = el("div", "tlt-taglib");
    const libTags = () => Array.from(/* @__PURE__ */ new Set([
      ...this.store.ideas.flatMap((i) => ideaFilterTags(i))
    ])).filter((t2) => !tags.includes(t2));
    const paintLib = () => {
      lib.empty();
      libTags().forEach((tg) => {
        const one = el("span", "tlt-taglib-i" + (tags.includes(tg) ? " on" : ""));
        one.append(el("span", "tlt-taglib-n", tg));
        const edit = el("i", "", "\u270E");
        edit.onclick = (ev) => {
          ev.stopPropagation();
          new TagEditModal(this.app, this.store, tg, () => {
            tags = tags.map((t2) => t2 === tg ? "" : t2).filter(Boolean);
            paint();
            paintLib();
          }).open();
        };
        one.appendChild(edit);
        one.onclick = () => {
          if (!tags.includes(tg)) tags.push(tg);
          paint();
          paintLib();
        };
        lib.appendChild(one);
      });
      const plus = el("span", "tlt-taglib-i plus");
      svgIcon(plus, "plus", 12);
      plus.onclick = () => {
        new PromptModal(this.app, t("\u65B0\u5EFA\u6807\u7B7E"), t("\u6807\u7B7E\u540D"), (v) => {
          const name = v.trim().replace(/^#/, "");
          if (!name) return;
          if (!tags.includes(name)) tags.push(name);
          paint();
          paintLib();
        }).open();
      };
      lib.appendChild(plus);
    };
    paintLib();
    contentEl.appendChild(lib);
    const bodyField = new MarkdownField(this.app, {
      value: this.idea?.body || "",
      sourcePath: this.idea?.file || this.store.settings.ideasFile,
      label: t("\u4E3A\u4EC0\u4E48\u505A / \u600E\u4E48\u9A8C\u8BC1"),
      placeholder: t("\u503C\u5F97\u505A\u7684\u7406\u7531\u3001\u53EF\u80FD\u7684\u9A8C\u8BC1\u65B9\u5F0F\uFF08\u53EF\u4EE5\u7559\u7A7A\uFF09"),
      minHeight: 120
    });
    contentEl.appendChild(bodyField.el);
    const foot = el("div", "tlt-m-foot");
    if (!isNew) {
      const del = el("button", "tlt-btn danger", t("\u5220\u9664"));
      del.onclick = () => {
        void (async () => {
          await this.store.deleteIdea(this.idea);
          this.close();
          void this.onChange();
          new Notice(t("\u5DF2\u5220\u9664\u60F3\u6CD5"));
        })();
      };
      foot.appendChild(del);
      foot.appendChild(el("span", "tlt-spacer"));
    }
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", isNew ? t("\u6536\u5F55") : t("\u4FDD\u5B58"));
    ok.onclick = () => {
      void (async () => {
        const t2 = title.value.trim();
        if (!t2) {
          new Notice(t("\u5148\u5199\u4E00\u53E5\u8BDD"));
          return;
        }
        const bd = bodyField.value.trim();
        if (this.idea) {
          this.idea.title = t2;
          this.idea.tags = tags;
          this.idea.body = bd;
          await this.store.updateIdea(this.idea);
        } else {
          await this.store.addIdea({ title: t2, tags, body: bd || void 0 });
        }
        this.close();
        void this.onChange();
        new Notice(isNew ? t("\u5DF2\u6536\u8FDB\u60F3\u6CD5\u6C60") : t("\u5DF2\u4FDD\u5B58"));
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    const editing = this.idea;
    if (editing) {
      const toTask = el("button", "tlt-btn", t("\u8F6C\u4E3A\u4EFB\u52A1\u2026"));
      toTask.title = t("\u628A\u8FD9\u53E5\u8BDD\u5EFA\u6210\u4E00\u6761\u4EFB\u52A1\uFF08\u6807\u7B7E\u4E00\u8D77\u5E26\u8FC7\u53BB\uFF09");
      toTask.onclick = () => {
        void (async () => {
          const t2 = title.value.trim();
          if (!t2) {
            new Notice(t("\u5148\u5199\u4E00\u53E5\u8BDD"));
            return;
          }
          editing.title = t2;
          editing.tags = tags;
          editing.body = bodyField.value.trim();
          await this.store.updateIdea(editing);
          this.close();
          void this.onChange();
          new QuickTaskModal(this.app, this.store, () => {
            void this.store.load();
          }, { title: t2 }).open();
        })();
      };
      foot.insertBefore(toTask, cancel);
    }
    window.setTimeout(() => {
      const ae = document.activeElement;
      if (ae && ae !== document.body && this.contentEl.contains(ae)) return;
      title.focus();
    }, 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};
function popMenu(anchor, items, align = "left", at) {
  document.querySelectorAll(".tlt-menu").forEach((n) => n.remove());
  const m = el("div", "tlt-menu");
  items.forEach((it) => {
    const b = el("button", "tlt-menu-i" + (it.danger ? " danger" : ""), it.label);
    b.onclick = () => {
      m.remove();
      void it.onClick();
    };
    m.appendChild(b);
  });
  document.body.appendChild(m);
  const PAD = 8;
  const r = anchor.getBoundingClientRect();
  const w = m.offsetWidth || 150;
  const h = m.offsetHeight || 120;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left, top;
  if (at) {
    left = at.x + w + PAD <= vw ? at.x : vw - w - PAD;
    top = at.y;
  } else {
    left = align === "right" ? r.right - w : r.left;
    const above = r.top - h - 6;
    const below = r.bottom + 6;
    top = above >= PAD ? above : below + h <= vh - PAD ? below : above;
  }
  m.style.left = `${Math.round(Math.max(PAD, Math.min(left, vw - w - PAD)))}px`;
  m.style.top = `${Math.round(Math.max(PAD, Math.min(top, vh - h - PAD)))}px`;
  const off = (e) => {
    if (!m.contains(e.target)) {
      m.remove();
      document.removeEventListener("mousedown", off);
    }
  };
  window.setTimeout(() => document.addEventListener("mousedown", off), 0);
}
function buildMsgFields(parent, init, store) {
  const d = {
    title: init.title || "",
    date: init.date || todayISO(),
    place: init.place || "",
    who: init.who || "",
    why: init.why || "",
    body: init.body || "",
    tags: init.tags || "",
    kind: "note",
    until: init.until || ""
  };
  const title = el("input", "tlt-input wide tlt-input-title");
  title.placeholder = t("\u6807\u9898\uFF1A\u4E00\u53E5\u8BDD\u8BF4\u6E05\u8FD9\u6761\u6D88\u606F");
  title.value = d.title;
  title.oninput = () => d.title = title.value;
  parent.appendChild(title);
  const body = el("textarea", "tlt-textarea tlt-input-body");
  body.placeholder = t("\u5185\u5BB9\uFF1A\u5177\u4F53\u8981\u8BF4\u4EC0\u4E48\uFF08\u53EF\u7559\u7A7A\uFF09");
  body.value = d.body;
  body.oninput = () => d.body = body.value;
  parent.appendChild(body);
  const rowOf = (label) => {
    const r = el("div", "tlt-row");
    r.appendChild(el("span", "tlt-row-l", label));
    parent.appendChild(r);
    return r;
  };
  const whenRow = rowOf(t("\u521B\u5EFA\u65F6\u95F4"));
  const when = el("input", "tlt-input");
  when.type = "date";
  when.value = d.date;
  when.oninput = () => d.date = when.value;
  whenRow.appendChild(when);
  const untilRow = rowOf(t("\u622A\u6B62\u65F6\u95F4"));
  const until = el("input", "tlt-input tlt-input-until");
  until.type = "date";
  until.value = d.until;
  until.oninput = () => d.until = until.value;
  const clearUntil = el("button", "tlt-btn tiny", t("\u6E05\u9664"));
  clearUntil.title = t("\u7559\u7A7A = \u6CA1\u6709\u56FA\u5B9A\u622A\u6B62\uFF0C\u957F\u671F\u6709\u6548");
  clearUntil.onclick = () => {
    until.value = "";
    d.until = "";
  };
  untilRow.append(until, clearUntil, el("span", "tlt-hint", t("\u7559\u7A7A = \u957F\u671F\u6709\u6548")));
  const whereRow = rowOf(t("\u5730\u70B9"));
  const where = el("input", "tlt-input");
  where.placeholder = t("\u4F1A\u8BAE\u5BA4 / \u7EBF\u4E0A / \u53EF\u7559\u7A7A");
  where.value = d.place;
  where.oninput = () => d.place = where.value;
  whereRow.appendChild(where);
  const whoRow = rowOf(t("\u4EBA\u7269"));
  const who = el("input", "tlt-input");
  who.placeholder = t("\u8C01\u5728\u573A / \u8C01\u4EA4\u529E\uFF0C\u9017\u53F7\u5206\u5F00");
  who.value = d.who;
  who.oninput = () => d.who = who.value;
  whoRow.appendChild(who);
  const whyRow = rowOf(t("\u7F18\u7531"));
  const why = el("input", "tlt-input");
  why.placeholder = t("\u4E3A\u4EC0\u4E48\u53D1\u8FD9\u6761\uFF08\u53EF\u7559\u7A7A\uFF09");
  why.value = d.why;
  why.oninput = () => d.why = why.value;
  whyRow.appendChild(why);
  const tagRow = rowOf(t("\u6807\u7B7E"));
  const tags = el("input", "tlt-input");
  tags.placeholder = t("\u9017\u53F7\u5206\u5F00\uFF0C\u53EF\u7559\u7A7A");
  tags.value = d.tags;
  tags.oninput = () => d.tags = tags.value;
  tagRow.appendChild(tags);
  return {
    titleEl: title,
    value: () => ({
      title: d.title.trim(),
      date: d.date || todayISO(),
      place: d.place.trim(),
      who: d.who.split(/[,，、]/).map((x) => x.trim().replace(/^\[\[|\]\]$/g, "")).filter(Boolean),
      why: d.why.trim(),
      body: d.body.trim(),
      tags: d.tags.split(/[,，]/).map((x) => x.trim().replace(/^#/, "")).filter(Boolean),
      kind: "note"
    })
  };
}
var MsgModal = class extends TltModal {
  constructor(app, store, msg, onChange) {
    super(app);
    this.editing = false;
    this.store = store;
    this.msg = msg;
    this.onChange = onChange;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tlt-modal");
    const m = this.msg;
    const feed = this.store.feeds.find((f) => f.id === m.feed);
    const writable = !!feed?.mine || !!feed?.personal;
    if (this.editing) {
      this.openEdit(contentEl, m, feed);
      return;
    }
    contentEl.appendChild(el("div", "tlt-m-title", m.title));
    if (m.body) contentEl.appendChild(el("div", "tlt-m-body", m.body));
    const w = el("div", "tlt-5w");
    const cell = (k, v) => {
      if (!v) return;
      const c = el("div", "tlt-5w-c");
      c.append(el("span", "tlt-5w-k", k), el("span", "tlt-5w-v", v));
      w.appendChild(c);
    };
    cell(t("\u521B\u5EFA\u65F6\u95F4"), m.date);
    cell(t("\u622A\u6B62\u65F6\u95F4"), m.until || t("\u957F\u671F\u6709\u6548"));
    if (m.ended) cell(t("\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4"), m.ended);
    cell(t("\u5730\u70B9"), m.place);
    cell(t("\u4EBA\u7269"), m.who.join(t("\u3001")));
    cell(t("\u7F18\u7531"), m.why);
    if (w.children.length) contentEl.appendChild(w);
    if (m.tags.length) {
      const tg = el("div", "tlt-quick tlt-msg-tags");
      m.tags.forEach((t2) => tg.appendChild(el("span", "tlt-tag", t2)));
      contentEl.appendChild(tg);
    }
    const foot = el("div", "tlt-m-foot");
    const left = el("div", "tlt-foot-left");
    if (feed) left.appendChild(el("span", "tlt-srcbadge", feed.personal ? t("\u4E2A\u4EBA") : feed.name));
    if (m.star) left.appendChild(el("span", "tlt-srcbadge star", t("\u2605 \u91CD\u8981")));
    if (m.state === "ended") left.appendChild(el("span", "tlt-srcbadge off", t("\u5DF2\u7ED3\u675F")));
    foot.appendChild(left);
    if (writable) {
      const del = el("button", "tlt-btn danger", t("\u5220\u9664\u8FD9\u6761\u6D88\u606F"));
      del.onclick = () => {
        const published = !!(this.store.settings.feedIds || {})[m.feed];
        new ConfirmModal(this.app, {
          title: t("\u5220\u9664\u8FD9\u6761\u6D88\u606F"),
          body: published ? t("\u5220\u5B8C\u4F1A\u628A\u8FD9\u4EFD\u6700\u65B0\u6E05\u5355\u63A8\u9001\u5230\u53D1\u5E03\u670D\u52A1\uFF0C\u8BA2\u9605\u8005\u4E0B\u6B21\u540C\u6B65\u5C31\u770B\u4E0D\u5230\u5B83\u4E86\u3002") : t("\u53EA\u5220\u672C\u5730\u6587\u4EF6\u91CC\u7684\u8FD9\u4E00\u6761\uFF08\u542B\u5B83\u7684\u6B63\u6587\uFF09\u3002"),
          danger: true
        }, async (yes) => {
          if (!yes) return;
          this.close();
          void this.onChange();
          try {
            const r = await this.store.deleteMessage(m.feed, m);
            if (!r.ok) new Notice(t("\u6CA1\u627E\u5230\u8FD9\u6761\u6D88\u606F\uFF0C\u6587\u4EF6\u53EF\u80FD\u521A\u88AB\u6539\u8FC7"));
            else new Notice(r.pushed ? t("\u5DF2\u5220\u9664\uFF0C\u5E76\u5DF2\u63A8\u9001\u5230\u53D1\u5E03\u670D\u52A1") : t("\u5DF2\u5220\u9664\uFF08\u4E0B\u6B21\u63A8\u9001\u65F6\u540C\u6B65\uFF09"), 3e3);
          } catch (e) {
            console.error("TLT: \u5220\u9664\u6D88\u606F\u5931\u8D25", e);
            new Notice(t("\u5220\u9664\u6CA1\u6210\u529F\uFF0C\u770B\u770B\u63A7\u5236\u53F0\u91CC\u7684\u62A5\u9519"));
          } finally {
            void this.onChange();
          }
        }).open();
      };
      foot.appendChild(del);
      foot.appendChild(el("span", "tlt-spacer"));
      const edit = el("button", "tlt-btn", t("\u7F16\u8F91"));
      edit.onclick = () => {
        this.editing = true;
        this.onOpen();
      };
      foot.appendChild(edit);
      const stateBtn = el("button", "tlt-btn", m.state === "ended" ? t("\u6062\u590D\u53D1\u5E03") : t("\u7ED3\u675F\u8FD9\u6761"));
      stateBtn.title = m.state === "ended" ? t("\u6062\u590D\u540E\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4\u4F1A\u88AB\u53BB\u6389") : t("\u7ED3\u675F\u540E\u4F1A\u81EA\u52A8\u8865\u4E0A\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4");
      stateBtn.onclick = () => {
        void (async () => {
          await this.store.setMsgState(m.feed, m, m.state === "ended" ? "live" : "ended");
          this.close();
          void this.onChange();
          new Notice(m.state === "ended" ? t("\u5DF2\u6062\u590D\u53D1\u5E03\uFF0C\u7ED3\u675F\u65F6\u95F4\u5DF2\u53BB\u6389") : t("\u5DF2\u7ED3\u675F\uFF0C\u5DF2\u8BB0\u4E0B\u7ED3\u675F\u53D1\u5E03\u65F6\u95F4"));
        })();
      };
      foot.appendChild(stateBtn);
    }
    const toTask = el("button", "tlt-btn pri", t("\u8F6C\u4E3A\u4EFB\u52A1\u2026"));
    toTask.onclick = () => {
      this.close();
      new QuickTaskModal(this.app, this.store, this.onChange, { title: m.title, due: m.date }).open();
    };
    const close = el("button", "tlt-btn", t("\u5173\u95ED"));
    close.onclick = () => this.close();
    foot.append(toTask, close);
    contentEl.appendChild(foot);
  }
  openEdit(contentEl, m, feed) {
    contentEl.appendChild(el("div", "tlt-m-title", t("\u7F16\u8F91\u6D88\u606F")));
    const f = buildMsgFields(contentEl, {
      title: m.title,
      date: m.date,
      until: m.until,
      place: m.place,
      who: m.who.join("\u3001"),
      why: m.why,
      body: m.body,
      tags: m.tags.join(", "),
      kind: m.kind
    }, this.store);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => {
      this.editing = false;
      this.onOpen();
    };
    const save = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    save.onclick = () => {
      void (async () => {
        const v = f.value();
        if (!v.title) {
          new Notice(t("\u6807\u9898\u4E0D\u80FD\u7A7A"));
          return;
        }
        await this.store.updateMessage(m.feed, m, v);
        this.close();
        void this.onChange();
        new Notice(t("\u5DF2\u4FDD\u5B58"));
      })();
    };
    foot.append(cancel, save);
    contentEl.appendChild(foot);
    window.setTimeout(() => f.titleEl.focus(), 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var TagEditModal = class extends TltModal {
  constructor(app, store, name, onDone) {
    super(app);
    this.store = store;
    this.name = name;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u7F16\u8F91\u6807\u7B7E")));
    contentEl.appendChild(el("div", "tlt-m-meta", t("\u6539\u540D\u4F1A\u540C\u65F6\u66F4\u65B0 {n} \u6761\u968F\u624B\u8BB0\u3002", { n: this.store.ideas.filter((i) => ideaFilterTags(i).includes(this.name)).length })));
    const input = el("input", "tlt-input wide");
    input.value = this.name;
    contentEl.appendChild(input);
    const foot = el("div", "tlt-m-foot");
    const del = el("button", "tlt-btn danger", t("\u5220\u9664\u6807\u7B7E"));
    del.onclick = () => {
      void (async () => {
        await this.store.deleteTag(this.name);
        this.close();
        void this.onDone();
        new Notice(t("\u5DF2\u5220\u9664\u300C{n}\u300D", { n: this.name }));
      })();
    };
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    ok.onclick = () => {
      void (async () => {
        const v = input.value.trim().replace(/^#/, "");
        if (!v) {
          new Notice(t("\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A"));
          return;
        }
        if (v !== this.name) await this.store.renameTag(this.name, v);
        this.close();
        void this.onDone();
        new Notice(t("\u5DF2\u6539\u597D"));
      })();
    };
    foot.append(del, cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var BlockWhenModal = class extends TltModal {
  constructor(app, title, initial, onSave) {
    super(app);
    this.title = title;
    this.initial = initial;
    this.onSave = onSave;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", this.title));
    const row2 = (label, type, value) => {
      const w = el("div", "tlt-m-whenrow");
      w.appendChild(el("span", "tlt-m-whenlabel", label));
      const input = el("input", "tlt-input");
      input.type = type;
      input.value = value;
      w.appendChild(input);
      contentEl.appendChild(w);
      return input;
    };
    const dayIn = row2(t("\u65E5\u671F"), "date", this.initial.day);
    const stIn = row2(t("\u5F00\u59CB"), "time", this.initial.st || "09:00");
    const enIn = row2(t("\u7ED3\u675F"), "time", this.initial.en || "10:00");
    const hint = el("div", "tlt-m-hint", t("\u65E5\u671F\uFF1D\u8FD9\u6761\u65E5\u7A0B\u6392\u5728\u54EA\u5929\uFF1B\u5F00\u59CB / \u7ED3\u675F\uFF1D\u5F53\u5929\u7684\u65F6\u95F4\u6BB5\u3002"));
    contentEl.appendChild(hint);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u4FDD\u5B58"));
    ok.onclick = () => {
      const day = dayIn.value.trim();
      const st = stIn.value.trim(), en = enIn.value.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        new Notice(t("\u65E5\u671F\u8981\u50CF 2026-11-11"));
        return;
      }
      if (!/^\d{2}:\d{2}$/.test(st) || !/^\d{2}:\d{2}$/.test(en)) {
        new Notice(t("\u65F6\u95F4\u8981\u50CF 09:30"));
        return;
      }
      if (hhmmToMin(en) <= hhmmToMin(st)) {
        new Notice(t("\u7ED3\u675F\u8981\u665A\u4E8E\u5F00\u59CB"));
        return;
      }
      this.close();
      void this.onSave(day, st, en);
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => dayIn.focus(), 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var PromptModal = class extends TltModal {
  constructor(app, title, label, onSubmit, initial = "") {
    super(app);
    this.title = title;
    this.label = label;
    this.onSubmit = onSubmit;
    this.initial = initial;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", this.title));
    const input = el("input", "tlt-input wide tlt-input-title");
    input.placeholder = this.label;
    input.value = this.initial;
    contentEl.appendChild(input);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u786E\u5B9A"));
    ok.onclick = () => {
      const v = input.value.trim();
      this.close();
      if (v) void this.onSubmit(v);
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.key === "Process") return;
      if (e.key === "Enter") {
        e.preventDefault();
        ok.click();
      }
    });
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/views/picker.ts
var PickerModal = class extends TltModal {
  constructor(app, title, items, placeholder, onPick) {
    super(app);
    this.cursor = 0;
    this.shown = [];
    this.title = title;
    this.items = items;
    this.placeholder = placeholder;
    this.onPick = onPick;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", this.title));
    const input = el("input", "tlt-input wide tlt-picksearch");
    input.placeholder = this.placeholder || t("\u8F93\u5165\u5173\u952E\u5B57\u8FC7\u6EE4");
    this.inputEl = input;
    contentEl.appendChild(input);
    const list = el("div", "tlt-picklist big");
    this.listEl = list;
    contentEl.appendChild(list);
    const hint = el("div", "tlt-hint", t("\u2191\u2193 \u9009\u62E9 \xB7 \u56DE\u8F66\u786E\u8BA4 \xB7 Esc \u53D6\u6D88"));
    contentEl.appendChild(hint);
    input.oninput = () => {
      this.cursor = 0;
      this.draw();
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        this.move(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        this.move(-1);
      } else if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        this.commit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.finish(null);
      }
    });
    this.draw();
    window.setTimeout(() => input.focus(), 40);
  }
  move(d) {
    if (!this.shown.length) return;
    this.cursor = (this.cursor + d + this.shown.length) % this.shown.length;
    this.draw();
  }
  commit() {
    const it = this.shown[this.cursor];
    if (!it) return;
    this.finish(it.value);
  }
  finish(v) {
    this.close();
    void this.onPick(v);
  }
  draw() {
    const q = this.inputEl.value.trim().toLowerCase();
    this.shown = !q ? this.items : this.items.filter((i) => `${i.label} ${i.hint || ""}`.toLowerCase().includes(q));
    if (this.cursor >= this.shown.length) this.cursor = Math.max(0, this.shown.length - 1);
    this.listEl.empty();
    if (!this.shown.length) {
      this.listEl.appendChild(el("div", "tlt-hint", t("\u6CA1\u6709\u5339\u914D\u9879")));
      return;
    }
    this.shown.forEach((it, idx) => {
      const r = el("div", "tlt-pickrow" + (idx === this.cursor ? " on" : ""));
      r.appendChild(el("span", "tlt-pickname", it.label));
      if (it.hint) r.appendChild(el("span", "tlt-pickrole", it.hint));
      r.onclick = () => this.finish(it.value);
      r.onmouseenter = () => {
        this.cursor = idx;
        this.mark();
      };
      this.listEl.appendChild(r);
    });
  }
  mark() {
    Array.from(this.listEl.children).forEach((c, i) => c.classList.toggle("on", i === this.cursor));
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/archive.ts
function confirmDeleteTask(app, store, t2, refresh) {
  const body = `${t2.title}

${t("\u6765\u6E90")}\uFF1A${t2.file.path}${t2.milestone ? " \xB7 " + t2.milestone : ""}

` + t("\u8FD9\u4E00\u884C\u4F1A\u4ECE\u6587\u6863\u91CC\u79FB\u9664\uFF0C\u4E0D\u53EF\u64A4\u9500\uFF08\u53EF\u4ECE\u56DE\u6536\u7AD9/\u6587\u4EF6\u5386\u53F2\u6062\u590D\uFF09\u3002");
  new ConfirmModal(app, { title: t("\u5220\u9664\u4EFB\u52A1"), body, ok: t("\u5220\u9664") }, async (ok) => {
    if (!ok) return;
    const done = await store.removeTaskAt(t2.file, t2.line, t2.title);
    await store.load();
    await refresh();
    new Notice(done ? t("\u5DF2\u5220\u9664\uFF1A{n}", { n: t2.title }) : t("\u4EFB\u52A1\u884C\u5185\u5BB9\u5DF2\u53D8\u5316\uFF0C\u5220\u9664\u4E2D\u6B62\uFF08\u8BF7\u91CD\u8BD5\uFF09"), 4e3);
  }).open();
}
function confirmRestoreProject(app, store, file, refresh) {
  new ConfirmModal(app, {
    title: t("\u8FD8\u539F\u9879\u76EE"),
    body: `${file.basename}

${store.archiveDir()}/${file.name} \u2192 ${store.settings.tasksFolder}/

` + t("\u8FD8\u539F\u540E\u5B83\u4F1A\u91CD\u65B0\u51FA\u73B0\u5728\u5DE6\u4FA7\u300C\u5F00\u5C55\u4E2D\u300D\u548C\u5DE5\u4F5C\u53F0\u91CC\u3002"),
    ok: t("\u8FD8\u539F"),
    danger: false
  }, async (ok) => {
    if (!ok) return;
    const to = await store.restoreProject(file);
    await store.load();
    await refresh();
    new Notice(to ? t("\u5DF2\u8FD8\u539F\uFF1A{n} \u2192 {p}", { n: file.basename, p: to }) : t("\u8FD8\u539F\u5931\u8D25\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u88AB\u79FB\u52A8"), 4e3);
  }).open();
}
function confirmArchiveProject(app, store, file, refresh) {
  void (async () => {
    const rows = await store.projectTaskLines(file);
    const open = rows.filter((r) => !r.done).length;
    const body = open ? t("{p} \u8FD8\u6709 {n} \u6761\u672A\u5B8C\u6210\uFF08\u5171 {m} \u6761\uFF09\u3002\u5F52\u6863\u540E\u5B83\u4F1A\u79FB\u51FA\u5DE5\u4F5C\u53F0\uFF0C\u4EFB\u52A1\u4E0D\u4F1A\u4E22\uFF08\u5728 {d} \u91CC\uFF09\u3002", { p: file.basename, n: open, m: rows.length, d: store.archiveDir() }) : t("{p} \u7684\u4EFB\u52A1\u90FD\u5DF2\u5B8C\u6210\uFF08\u5171 {m} \u6761\uFF09\u3002\u5F52\u6863\u540E\u79FB\u51FA\u5DE5\u4F5C\u53F0\uFF0C\u6587\u4EF6\u4ECD\u5728 {d} \u91CC\uFF0C\u968F\u65F6\u80FD\u7FFB\u56DE\u6765\u3002", { p: file.basename, m: rows.length, d: store.archiveDir() });
    new ConfirmModal(app, {
      title: t("\u5F52\u6863\u9879\u76EE"),
      body: `${body}

${file.path} \u2192 ${store.archiveDir()}/${file.name}`,
      ok: t("\u5F52\u6863")
    }, async (ok) => {
      if (!ok) return;
      const done = await store.archiveProject(file);
      await store.load();
      await refresh();
      new Notice(done ? t("\u5DF2\u5F52\u6863\u9879\u76EE\uFF1A{n}", { n: file.basename }) : t("\u5F52\u6863\u5931\u8D25\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u88AB\u79FB\u52A8"), 4e3);
    }).open();
  })();
}

// src/views/messages.ts
var VIEW_TYPE_MESSAGES = "tlt-messages";
async function remoteHasFeed(hub, id) {
  try {
    const res = await requestUrl({ url: `${hub.replace(/\/$/, "")}/feeds`, method: "GET", throw: false });
    if (res.status >= 400) return false;
    const body = res.json;
    return (body.feeds || []).some((x) => x.id === id);
  } catch {
    return false;
  }
}
var KIND_COLOR = { ask: "#8B7CF6", event: "#4FB59A", risk: "#D98B5F", note: "#7C8BA1" };
var weekday = (i) => [t("\u65E5"), t("\u4E00"), t("\u4E8C"), t("\u4E09"), t("\u56DB"), t("\u4E94"), t("\u516D")][i] || "";
var escapeXml = (s) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]);
var MessagesView = class _MessagesView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    /** 左栏多选：选中哪些源（空 = 全部源） */
    this.selected = /* @__PURE__ */ new Set();
    this.zoom = "w";
    this.filter = "all";
    this.range = "all";
    this.mode = "card";
    /** 时间排序：desc＝新→旧（默认），asc＝旧→新 */
    this.sortDir = "desc";
    /** 横轴时间线：窗口跨度（天）与中心（相对今天的偏移） */
    this.tlSpan = 33;
    this.tlCenter = 13.5;
    this.heatMonth = todayISO().slice(0, 7);
    this.heatDay = "";
    this.q = "";
    this.plugin = plugin;
  }
  /** 只在自己这个视图是活动叶子时生效；弹窗开着、或焦点在输入框里就交给它们自己处理 */
  guardEscape(ev) {
    if (ev.key !== "Escape") return;
    if (this.app.workspace.getActiveViewOfType(_MessagesView) !== this) return;
    if (document.querySelector(".modal-container")) return;
    const ae = document.activeElement;
    if (ae && this.contentEl.contains(ae) && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) {
      ae.blur();
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    this.contentEl.querySelectorAll(".tlt-pickpop:not(.tlt-hidden)").forEach((pop) => pop.addClass("tlt-hidden"));
    ev.preventDefault();
    ev.stopPropagation();
  }
  get store() {
    return this.plugin.store;
  }
  /**
   * 视图有可能比插件的 store 先就绪（重启恢复标签页时会撞上），
   * 所以设置统一走这里：拿不到就用默认值，渲染绝不因此抛错。
   */
  get cfg() {
    return this.plugin?.store?.settings ?? DEFAULT_SETTINGS;
  }
  getViewType() {
    return VIEW_TYPE_MESSAGES;
  }
  getDisplayText() {
    return t("\u6D88\u606F\u4E2D\u5FC3");
  }
  getIcon() {
    return "tlt-messages";
  }
  async onOpen() {
    this.registerDomEvent(window, "keydown", (ev) => this.guardEscape(ev), true);
    await this.ensureData();
    await this.render();
  }
  async refresh() {
    await this.ensureData(true);
    await this.render();
  }
  /** 视图可能比插件先就绪；拿不到 store 就跳过，绝不抛 */
  async ensureData(force = false) {
    const s = this.plugin?.store;
    if (!s) return;
    try {
      if (force) await s.load();
      else await s.ensureLoaded();
    } catch (e) {
      console.error("TLT: \u8F7D\u5165\u6570\u636E\u5931\u8D25", e);
    }
  }
  /** 新建一个个人消息源（发布之后原来那个就搬走了，得能再建） */
  promptNewFeed() {
    new PromptModal(this.app, t("\u65B0\u5EFA\u6D88\u606F\u6E90"), t("\u6E90\u540D\u79F0\uFF08\u4F1A\u5EFA\u4E00\u4E2A feeds/<\u540D\u5B57>.md\uFF0C\u53EA\u6709\u81EA\u5DF1\u770B\uFF09"), async (name) => {
      const clean = name.trim();
      if (!clean) return;
      const ok = await this.store.createPersonalFeed(clean);
      if (!ok) {
        new Notice(t("\u6CA1\u5EFA\u6210\uFF1A\u8FD9\u4E2A\u540D\u5B57\u7684\u6E90\u5DF2\u7ECF\u6709\u4E86"));
        return;
      }
      await this.store.load();
      await this.render();
      new Notice(t("\u5DF2\u65B0\u5EFA\u6D88\u606F\u6E90\uFF1A{n}", { n: clean }));
    }).open();
  }
  msgs() {
    return this.store.feeds.flatMap((f) => f.items);
  }
  async render() {
    const alive = new Set(this.store.feeds.map((f) => f.id));
    [...this.selected].forEach((id) => {
      if (!alive.has(id)) this.selected.delete(id);
    });
    const root = this.contentEl;
    const ae = document.activeElement;
    const keep = ae?.instanceOf(HTMLInputElement) && ae.dataset.focuskey ? { key: ae.dataset.focuskey, start: ae.selectionStart ?? 0, end: ae.selectionEnd ?? 0 } : null;
    root.empty();
    root.addClass("tlt-root");
    const outer = el("div", "tlt-fm");
    const head = el("div", "tlt-fm-h");
    head.append(el("b", "", t("\u6D88\u606F\u4E2D\u5FC3")), el("span", "tlt-fm-hint", t("\u4E2A\u4EBA \xB7 \u53D1\u5E03 \xB7 \u8BA2\u9605")));
    head.appendChild(el("span", "tlt-spacer"));
    const th = el("button", "tlt-btn", this.plugin.isLight() ? "\u263E" : "\u2600");
    th.onclick = () => this.plugin.toggleTheme();
    head.appendChild(th);
    outer.appendChild(head);
    const body = el("div", "tlt-fm-body");
    body.append(this.rail(), this.center(), this.side());
    outer.appendChild(body);
    root.appendChild(outer);
    if (keep) {
      const again = root.querySelector(`[data-focuskey="${keep.key}"]`);
      if (again) {
        again.focus();
        try {
          again.setSelectionRange(keep.start, keep.end);
        } catch {
        }
      }
    }
  }
  /* ---------------- 左栏：多选筛选 ---------------- */
  railRow(f) {
    const on = this.selected.has(f.id);
    const row2 = el("div", "tlt-fr" + (on ? " on" : "") + (f.mine ? " mine" : "") + (f.personal ? " personal" : ""));
    row2.append(
      el("span", "tlt-ck" + (on ? " on" : "")),
      el("span", "tlt-fr-n", f.name),
      el("span", "tlt-fr-c", String(f.items.length))
    );
    row2.onclick = (ev) => {
      if (ev.metaKey || ev.ctrlKey) {
        if (this.selected.has(f.id)) this.selected.delete(f.id);
        else this.selected.add(f.id);
      } else if (this.selected.size === 1 && this.selected.has(f.id)) {
        this.selected.clear();
      } else {
        this.selected.clear();
        this.selected.add(f.id);
      }
      void this.render();
    };
    return row2;
  }
  rail() {
    const r = el("aside", "tlt-fm-rail");
    const personal = this.store.feeds.filter((f) => f.personal);
    const mine = this.store.feeds.filter((f) => f.mine && !f.personal);
    const subs = this.store.feeds.filter((f) => !f.mine && !f.personal);
    const pgrp = el("div", "tlt-fgrp");
    pgrp.appendChild(el("span", "", t("\u4E2A\u4EBA")));
    const addFeed = el("button", "tlt-fgrp-add");
    svgIcon(addFeed, "plus", 13);
    addFeed.title = t("\u65B0\u5EFA\u6D88\u606F\u6E90");
    addFeed.dataset.newfeed = "1";
    addFeed.onclick = (ev) => {
      ev.stopPropagation();
      this.promptNewFeed();
    };
    pgrp.appendChild(addFeed);
    r.appendChild(pgrp);
    personal.forEach((f) => r.appendChild(this.railRow(f)));
    r.appendChild(el("div", "tlt-fgrp", t("\u6211\u53D1\u5E03\u7684")));
    mine.forEach((f) => r.appendChild(this.railRow(f)));
    r.appendChild(el("div", "tlt-fgrp", t("\u6211\u8BA2\u9605\u7684")));
    subs.forEach((f) => r.appendChild(this.railRow(f)));
    if (!personal.length && !mine.length && !subs.length) r.appendChild(el("div", "tlt-empty", t("feeds/ \u91CC\u8FD8\u6CA1\u6709\u6E90")));
    const all = el("div", "tlt-fr add");
    all.append(el("span", "tlt-fr-n", this.selected.size ? t("\u5DF2\u9009 {n} \u4E2A \xB7 \u6E05\u9664", { n: this.selected.size }) : t("\u2318 \u70B9\u53EF\u591A\u9009 \xB7 \u5168\u90E8\u6E90")));
    all.onclick = () => {
      this.selected.clear();
      void this.render();
    };
    r.appendChild(all);
    return r;
  }
  /* ---------------- 中栏：新建 + 筛选 + 时间线 ---------------- */
  center() {
    const m = el("main", "tlt-fm-main");
    const items = this.visible();
    const bar = el("div", "tlt-fm-bar");
    const sb = el("div", "tlt-fm-search");
    const si = el("input");
    si.placeholder = t("\u641C\u7D22\u6D88\u606F");
    si.value = this.q;
    si.dataset.focuskey = "msgsearch";
    let composing = false;
    si.addEventListener("compositionstart", () => {
      composing = true;
    });
    si.addEventListener("compositionend", () => {
      composing = false;
      this.q = si.value.trim();
      void this.render();
    });
    si.addEventListener("input", () => {
      if (composing) return;
      this.q = si.value.trim();
      void this.render();
    });
    sb.appendChild(si);
    bar.appendChild(sb);
    const add = el("button", "tlt-btn pri lg", t("\uFF0B \u65B0\u5EFA"));
    add.onclick = () => new ComposeModal(this.app, this.store, () => this.refresh()).open();
    bar.appendChild(add);
    m.appendChild(bar);
    const t1 = el("div", "tlt-fm-tools");
    const dg = el("div", "tlt-tgrp");
    dg.appendChild(el("span", "tlt-tgrp-l", t("\u65F6\u95F4")));
    const range = el("div", "tlt-seg");
    [["all", t("\u5168\u90E8")], ["today", t("\u4ECA\u5929")], ["7", t("\u8FD1 7 \u5929")], ["30", t("\u8FD1 30 \u5929")]].forEach(([v, t3]) => {
      const b = el("button", "tlt-seg-b" + (this.range === v ? " on" : ""), t3);
      b.onclick = () => {
        this.range = v;
        void this.render();
      };
      range.appendChild(b);
    });
    dg.appendChild(range);
    t1.appendChild(dg);
    t1.appendChild(el("span", "tlt-spacer"));
    const sdg = el("div", "tlt-tgrp");
    const ssg = el("div", "tlt-seg");
    [["desc", t("\u65F6\u95F4 \u2193")], ["asc", t("\u65F6\u95F4 \u2191")]].forEach(([v, t3]) => {
      const b = el("button", "tlt-seg-b" + (this.sortDir === v ? " on" : ""), t3);
      b.dataset.msgsort = v;
      b.onclick = () => {
        this.sortDir = v;
        void this.render();
      };
      ssg.appendChild(b);
    });
    sdg.appendChild(ssg);
    t1.appendChild(sdg);
    t1.appendChild(el("span", "tlt-spacer2"));
    const today = el("button", "tlt-tlink", t("\u56DE\u5230\u4ECA\u5929"));
    today.onclick = () => this.jumpToday();
    t1.appendChild(today);
    m.appendChild(t1);
    const t2 = el("div", "tlt-fm-tools sub");
    t2.appendChild(el("span", "tlt-count", t("{n} \u6761", { n: items.length })));
    t2.appendChild(el("span", "tlt-spacer"));
    const MODES = [
      ["card", t("\u5361\u7247")],
      ["spine", t("\u6CB3\u6D41")],
      ["compact", t("\u7D27\u51D1")],
      ["bands", t("\u6309\u6E90\u5206\u5E26")],
      ["axis", t("\u53EF\u7F29\u653E\u65F6\u95F4\u8F74")],
      ["heat", t("\u6708\u5EA6\u70ED\u529B")],
      ["net", t("\u4EBA\u7269\u8109\u7EDC")]
    ];
    const cur = MODES.find(([v]) => v === this.mode) ?? MODES[0];
    const viewBtn = el("button", "tlt-btn tlt-viewbtn");
    const vIco = el("span", "tlt-viewbtn-i");
    svgIcon(vIco, "list", 13);
    const vCar = el("span", "tlt-viewbtn-c");
    svgIcon(vCar, "chev-d", 12);
    viewBtn.append(vIco, el("span", "", t(cur[1])), vCar);
    viewBtn.onclick = () => {
      popMenu(viewBtn, MODES.map(([v, label]) => ({
        label: (v === this.mode ? "\u2713 " : "   ") + t(label),
        onClick: () => {
          this.mode = v;
          void this.render();
        }
      })), "right");
    };
    t2.appendChild(viewBtn);
    m.appendChild(t2);
    if (this.mode === "heat") m.appendChild(this.heat());
    else if (this.mode === "axis") m.appendChild(this.axis(items));
    else if (this.mode === "bands") m.appendChild(this.bands(items));
    else if (this.mode === "net") m.appendChild(this.net(items));
    else m.appendChild(this.timeline(items));
    return m;
  }
  /** 时间线（卡片 / 河流 / 紧凑共用） */
  timeline(items) {
    const list = el("div", "tlt-mtl wide mode-" + this.mode);
    if (!items.length) list.appendChild(el("div", "tlt-empty", t("\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u6D88\u606F")));
    let last = "";
    items.forEach((x) => {
      const key = this.zoom === "m" ? x.date.slice(0, 7) : x.date;
      if (key !== last) {
        const d = D(x.date);
        const isToday = x.date === todayISO();
        const mk = el("div", "tlt-mday" + (isToday ? " today" : ""));
        mk.dataset.day = isToday ? "today" : x.date;
        mk.append(el(
          "span",
          "tlt-mday-n",
          this.zoom === "m" ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : `${d.getDate()}`
        ));
        if (this.zoom !== "m") mk.append(el("span", "tlt-mday-u", `${d.getMonth() + 1}`));
        if (this.zoom !== "m") mk.append(el("span", "tlt-mday-w", weekday(d.getDay())));
        if (isToday) mk.append(el("span", "tlt-mday-t", t("\u4ECA\u5929")));
        list.appendChild(mk);
        last = key;
      }
      list.appendChild(this.item(x));
    });
    return list;
  }
  /** 可缩放时间轴：横轴是日期，滚轮缩放、拖动平移、双击复位 */
  axis(items) {
    const box = el("div", "tlt-axis");
    const svg = createSvg("svg");
    svg.setAttribute("class", "tlt-axis-svg");
    svg.setAttribute("viewBox", "0 0 760 260");
    const W = 760;
    const label = el("div", "tlt-axis-hint", "");
    const redraw = () => {
      const lanes = this.axisLanes(items);
      const H = Math.max(120, 54 + lanes.length * 30);
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      setSvgMarkup(svg, this.axisBody(W, H, items));
      label.textContent = t("\u7A97\u53E3 {n} \u5929 \xB7 \u6EDA\u8F6E\u7F29\u653E \xB7 \u62D6\u52A8\u5E73\u79FB \xB7 \u53CC\u51FB\u56DE\u5230\u9ED8\u8BA4\uFF08\u524D 3 \u5929\u540E 30 \u5929\uFF09", { n: Math.round(this.tlSpan) });
    };
    redraw();
    box.appendChild(svg);
    box.appendChild(label);
    const dayOf = (clientX) => {
      const r = svg.getBoundingClientRect();
      const frac = (clientX - r.left) / r.width;
      const to = this.tlCenter + this.tlSpan / 2;
      const from = to - this.tlSpan;
      return from + frac * this.tlSpan;
    };
    box.addEventListener("wheel", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const at = dayOf(e.clientX);
      const next = Math.max(2, Math.min(400, this.tlSpan * (e.deltaY < 0 ? 0.86 : 1.16)));
      const r = svg.getBoundingClientRect();
      const frac = (e.clientX - r.left) / r.width;
      this.tlCenter = at - frac * next + next / 2;
      this.tlSpan = next;
      redraw();
    }, { passive: false });
    let drag = false, sx = 0, c0 = 0;
    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest("[data-msg]")) return;
      drag = true;
      sx = e.clientX;
      c0 = this.tlCenter;
      svg.setPointerCapture(e.pointerId);
      svg.classList.add("grabbing");
    });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const r = svg.getBoundingClientRect();
      this.tlCenter = c0 - (e.clientX - sx) / r.width * this.tlSpan;
      redraw();
    });
    const stop = () => {
      drag = false;
      svg.classList.remove("grabbing");
    };
    svg.addEventListener("pointerup", stop);
    svg.addEventListener("pointercancel", stop);
    svg.addEventListener("dblclick", () => {
      this.tlSpan = 33;
      this.tlCenter = 13.5;
      redraw();
    });
    svg.addEventListener("click", (e) => {
      const target = e.target;
      const g = target instanceof Element ? target.closest("[data-msg]") : null;
      if (!g) return;
      const m = items.find((x) => x.id === g.getAttribute("data-msg"));
      if (m) this.openMsg(m);
    });
    return box;
  }
  axisLanes(items) {
    return this.store.feeds.map((f) => ({ feed: f, items: items.filter((x) => x.feed === f.id) })).filter((l) => l.items.length);
  }
  /** 横轴时间线的 SVG：日期刻度 + 每个源一条泳道 + 今天竖线 */
  axisBody(W, H, items) {
    const left = 92, right = W - 18;
    const plotW = right - left;
    const to = this.tlCenter + this.tlSpan / 2;
    const from = to - this.tlSpan;
    const baseDay = Math.floor(+D(todayISO()) / 864e5);
    const x = (off) => left + (off - from) / this.tlSpan * plotW;
    const offsetOf = (iso2) => Math.floor(+D(iso2) / 864e5) - baseDay;
    const steps = [1, 2, 3, 7, 14, 30, 90];
    const step = steps.find((s) => this.tlSpan / s <= 12) || 90;
    let g = "";
    for (let d = Math.ceil(from / step) * step; d <= to; d += step) {
      const px = x(d);
      if (px < left - 1 || px > right + 1) continue;
      g += `<line class="tlt-axis-grid" x1="${px.toFixed(1)}" y1="34" x2="${px.toFixed(1)}" y2="${H - 10}"/>`;
      const dt = new Date((baseDay + d) * 864e5);
      const label = step >= 30 ? `${dt.getMonth() + 1}` : `${dt.getMonth() + 1}/${dt.getDate()}`;
      g += `<text class="tlt-axis-tick" x="${px.toFixed(1)}" y="24" text-anchor="middle">${label}</text>`;
    }
    const tx = x(0);
    if (tx >= left && tx <= right) {
      g += `<line class="tlt-axis-today" x1="${tx.toFixed(1)}" y1="30" x2="${tx.toFixed(1)}" y2="${H - 8}"/>`;
      g += `<text class="tlt-axis-today-l" x="${(tx + 3).toFixed(1)}" y="40">${t("\u4ECA\u5929")}</text>`;
    }
    const lanes = this.axisLanes(items);
    lanes.forEach((lane, i) => {
      const y = 52 + i * 30;
      g += `<text class="tlt-axis-lane" x="${left - 10}" y="${y + 4}" text-anchor="end">${escapeXml(lane.feed.name.slice(0, 8))}</text>`;
      g += `<line class="tlt-axis-lane-l" x1="${left}" y1="${y}" x2="${right}" y2="${y}"/>`;
      lane.items.forEach((m) => {
        const px = x(offsetOf(m.date));
        if (px < left - 6 || px > right + 6) return;
        const r = 3.2;
        g += `<g class="tlt-axis-g" data-msg="${escapeXml(m.id)}">
          <circle class="tlt-axis-hit" cx="${px.toFixed(1)}" cy="${y}" r="9"/>
          <circle class="tlt-axis-d" cx="${px.toFixed(1)}" cy="${y}" r="${r}" fill="${m.star ? "var(--tlt-acc)" : "var(--tlt-ink3)"}"/>
          <title>${escapeXml(`${m.date} ${m.title}`)}</title></g>`;
      });
    });
    if (!lanes.length) g += `<text class="tlt-axis-empty" x="${left}" y="70">${t("\u6CA1\u6709\u6D88\u606F\u5728\u8FD9\u4E2A\u7A97\u53E3\u91CC")}</text>`;
    return g;
  }
  /** 按源分带：每个消息源一条泳道，横轴＝时间 */
  bands(items) {
    const { from, to } = this.bounds();
    const a = +D(from), b = +D(to);
    const span = Math.max(864e5, b - a);
    const box = el("div", "tlt-bands");
    const axis = el("div", "tlt-band-axis");
    axis.append(el("span", "", from.slice(5)), el("span", "tlt-spacer"), el("span", "", to.slice(5)));
    box.appendChild(axis);
    const feeds = this.store.feeds.filter((f) => items.some((x) => x.feed === f.id));
    feeds.forEach((f) => {
      const row2 = el("div", "tlt-band");
      const name = el("div", "tlt-band-n");
      name.append(el("span", "tlt-band-dot"), el("span", "", f.name));
      const lane = el("div", "tlt-band-lane");
      items.filter((x) => x.feed === f.id).forEach((x) => {
        const p = el("i", "tlt-band-i");
        p.style.left = `${Math.max(0, Math.min(100, (+D(x.date) - a) / span * 100)).toFixed(2)}%`;
        p.style.background = KIND_COLOR[x.kind];
        p.title = `${x.date} \xB7 ${x.title}`;
        p.onclick = () => this.openMsg(x);
        lane.appendChild(p);
      });
      row2.append(name, lane);
      box.appendChild(row2);
    });
    if (!feeds.length) box.appendChild(el("div", "tlt-empty", t("\u8FD9\u4E2A\u8303\u56F4\u91CC\u6CA1\u6709\u6D88\u606F")));
    return box;
  }
  /** 月度热力：一个月一张格子，颜色深浅＝当天消息数 */
  heat() {
    const box = el("div", "tlt-heat");
    const all = this.msgs().filter((x) => !this.selected.size || this.selected.has(x.feed));
    const [y, mo] = this.heatMonth.split("-").map(Number);
    const head = el("div", "tlt-heat-h");
    const prev = el("button", "tlt-tlink");
    svgIcon(prev, "chev-l", 12);
    prev.onclick = () => {
      this.heatMonth = this.shiftMonth(-1);
      void this.render();
    };
    const next = el("button", "tlt-tlink");
    svgIcon(next, "chev-r", 12);
    next.onclick = () => {
      this.heatMonth = this.shiftMonth(1);
      void this.render();
    };
    head.append(
      prev,
      el("b", "", `${y}-${String(mo).padStart(2, "0")}`),
      next,
      el("span", "tlt-spacer"),
      el("span", "tlt-heat-l", t("\u5C11")),
      el("span", "tlt-heat-i lv1"),
      el("span", "tlt-heat-i lv2"),
      el("span", "tlt-heat-i lv3"),
      el("span", "tlt-heat-i lv4"),
      el("span", "tlt-heat-l", t("\u591A"))
    );
    box.appendChild(head);
    const grid = el("div", "tlt-heat-grid");
    [t("\u65E5"), t("\u4E00"), t("\u4E8C"), t("\u4E09"), t("\u56DB"), t("\u4E94"), t("\u516D")].forEach((w) => grid.appendChild(el("div", "tlt-heat-w", w)));
    const first = new Date(y, mo - 1, 1);
    const days = new Date(y, mo, 0).getDate();
    for (let i = 0; i < first.getDay(); i++) grid.appendChild(el("div", "tlt-heat-c blank"));
    const count = {};
    all.forEach((x) => {
      count[x.date] = (count[x.date] || 0) + 1;
    });
    const max = Math.max(1, ...Object.values(count));
    for (let d = 1; d <= days; d++) {
      const key = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const n = count[key] || 0;
      const lv = n === 0 ? 0 : Math.min(4, 1 + Math.floor(n / max * 3));
      const c = el("div", "tlt-heat-c" + (lv ? ` lv${lv}` : "") + (key === todayISO() ? " today" : "") + (this.heatDay === key ? " on" : ""));
      c.title = t("{k} \xB7 {n} \u6761", { k: key, n });
      c.append(el("span", "tlt-heat-d", String(d)));
      if (n) c.append(el("span", "tlt-heat-n", String(n)));
      c.onclick = () => {
        this.heatDay = key;
        void this.render();
      };
      grid.appendChild(c);
    }
    box.appendChild(grid);
    if (this.heatDay) {
      const list = el("div", "tlt-heat-day");
      list.appendChild(el("div", "tlt-count", t("{d} \u7684\u6D88\u606F", { d: this.heatDay })));
      all.filter((x) => x.date === this.heatDay).forEach((x) => {
        const row2 = el("div", "tlt-crow");
        const dot = el("span", "tlt-nd");
        dot.style.background = KIND_COLOR[x.kind];
        row2.append(dot, el("span", "tlt-crow-t", x.title));
        row2.onclick = () => this.openMsg(x);
        list.appendChild(row2);
      });
      if (!all.some((x) => x.date === this.heatDay)) list.appendChild(el("div", "tlt-empty", t("\u8FD9\u5929\u6CA1\u6709\u6D88\u606F")));
      box.appendChild(list);
    }
    return box;
  }
  /** 人物脉络：谁发的源 → 哪些源 → 多少条 */
  net(items) {
    const box = el("div", "tlt-net");
    const feeds = this.store.feeds.filter((f) => f.items.length);
    const owners = Array.from(new Set(feeds.map((f) => f.owner || t("\u6211"))));
    const W = 640, H = Math.max(240, owners.length * 64);
    const svg = createSvg("svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "tlt-net-svg");
    const oy = (i) => 34 + i * (H - 68) / Math.max(1, owners.length - 1);
    const fy = (i) => 26 + i * (H - 52) / Math.max(1, feeds.length - 1);
    let g = "";
    feeds.forEach((f, i) => {
      const oi = owners.indexOf(f.owner || t("\u6211"));
      g += `<path class="tlt-net-e" d="M150 ${oy(oi).toFixed(1)} C 260 ${oy(oi).toFixed(1)}, 300 ${fy(i).toFixed(1)}, 400 ${fy(i).toFixed(1)}"/>`;
    });
    owners.forEach((o, i) => {
      const n = feeds.filter((f) => (f.owner || t("\u6211")) === o).reduce((s, f) => s + f.items.length, 0);
      const label = o === "me" ? t("\u6211") : o;
      g += `<g class="tlt-net-g"><circle class="tlt-net-o" cx="130" cy="${oy(i).toFixed(1)}" r="${(11 + Math.min(9, n)).toFixed(1)}"/>
        <text class="tlt-net-t" x="130" y="${(oy(i) + 30).toFixed(1)}" text-anchor="middle">${escapeXml(label.slice(0, 6))}</text>
        <text class="tlt-net-n" x="130" y="${(oy(i) + 3).toFixed(1)}" text-anchor="middle">${n}</text></g>`;
    });
    feeds.forEach((f, i) => {
      const y = fy(i);
      g += `<g class="tlt-net-g" data-feed="${escapeXml(f.id)}">
        <rect class="tlt-net-hit" x="392" y="${(y - 12).toFixed(1)}" width="196" height="24"/>
        <rect class="tlt-net-f" x="400" y="${(y - 10).toFixed(1)}" width="${(56 + Math.min(96, f.items.length * 12)).toFixed(0)}" height="20" rx="10"/>
        <text class="tlt-net-t2" x="410" y="${(y + 4).toFixed(1)}">${escapeXml(f.name.slice(0, 12))}</text>
        <text class="tlt-net-n2" x="586" y="${(y + 4).toFixed(1)}">${f.items.length}</text></g>`;
    });
    setSvgMarkup(svg, g);
    svg.addEventListener("click", (ev) => {
      const target = ev.target;
      const t2 = target instanceof Element ? target.closest("[data-feed]") : null;
      if (!t2) return;
      const id = t2.getAttribute("data-feed") ?? "";
      if (this.selected.has(id)) this.selected.delete(id);
      else this.selected.add(id);
      void this.render();
    });
    box.appendChild(svg);
    box.appendChild(el("div", "tlt-hint", t("\u5706\uFF1D\u4EBA\uFF08\u6570\u5B57\u662F\u4ED6\u4EEC\u53D1\u7684\u6D88\u606F\u6570\uFF09\uFF0C\u80F6\u56CA\uFF1D\u6D88\u606F\u6E90\uFF0C\u7C97\u7EC6\u4E0D\u4EE3\u8868\u4EC0\u4E48\u3002\u70B9\u6E90\u53EF\u4EE5\u53EA\u770B\u5B83\u3002")));
    return box;
  }
  openMsg(x) {
    x.read_ = true;
    new MsgModal(this.app, this.store, x, () => this.refresh()).open();
  }
  shiftMonth(d) {
    const [y, mo] = this.heatMonth.split("-").map(Number);
    const dt = new Date(y, mo - 1 + d, 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
  }
  /** 一条消息：三种形态共用一套数据，只换外壳 */
  item(x) {
    const feed = this.store.feeds.find((f) => f.id === x.feed);
    const dot = () => {
      const d = el("span", "tlt-nd");
      d.style.background = KIND_COLOR[x.kind];
      return d;
    };
    const open = () => this.openMsg(x);
    if (this.mode === "compact") {
      const row2 = el("div", "tlt-crow" + (x.star ? " star" : "") + (x.state === "ended" ? " ended" : ""));
      row2.append(dot());
      row2.append(el("span", "tlt-crow-t", x.title));
      row2.append(el("span", "tlt-crow-s", feed ? feed.name : ""));
      row2.onclick = open;
      return row2;
    }
    if (this.mode === "spine") {
      const row2 = el("div", "tlt-srow" + (x.star ? " star" : "") + (x.state === "ended" ? " ended" : ""));
      const rail = el("div", "tlt-srail");
      rail.appendChild(dot());
      row2.appendChild(rail);
      const body = el("div", "tlt-sbody");
      const nh = el("div", "tlt-nh");
      nh.append(el("span", "tlt-nm", x.title));
      if (x.star) {
        const sk = el("span", "tlt-sk");
        svgIcon(sk, "star", 11);
        nh.appendChild(sk);
      }
      body.appendChild(nh);
      body.appendChild(el(
        "div",
        "tlt-nm2",
        [feed ? feed.name : "", x.place || "", x.who.length ? x.who.join(t("\u3001")) : "", x.until ? t("\u622A\u6B62 {d}", { d: x.until }) : "", x.state === "ended" ? t("\u5DF2\u7ED3\u675F") : ""].filter(Boolean).join("  \xB7  ")
      ));
      if (x.body) body.appendChild(el("div", "tlt-nb", x.body));
      row2.appendChild(body);
      row2.onclick = open;
      return row2;
    }
    const card = el("div", "tlt-card" + (x.star ? " star" : "") + (x.state === "ended" ? " ended" : ""));
    const top = el("div", "tlt-card-top");
    const kd = el("span", "tlt-carddot");
    kd.style.background = KIND_COLOR[x.kind];
    top.append(kd, el("span", "tlt-nm", x.title));
    if (x.star) top.appendChild(el("span", "tlt-sk", "\u2605"));
    card.appendChild(top);
    const bits = [feed ? feed.name : "", x.place || "", x.who.length ? x.who.join(t("\u3001")) : "", x.until ? t("\u622A\u6B62 {d}", { d: x.until }) : "", x.state === "ended" ? t("\u5DF2\u7ED3\u675F") : ""].filter(Boolean);
    if (bits.length) card.appendChild(el("div", "tlt-nm2", bits.join("  \xB7  ")));
    if (x.body) card.appendChild(el("div", "tlt-nb", x.body));
    card.onclick = open;
    return card;
  }
  bounds() {
    const back = this.zoom === "m" ? 60 : this.zoom === "d" ? 5 : 14;
    const fwd = this.zoom === "m" ? 120 : this.zoom === "d" ? 10 : 60;
    let from = addDays(todayISO(), -back), to = addDays(todayISO(), fwd);
    if (this.range === "today") {
      from = todayISO();
      to = todayISO();
    }
    if (this.range === "7") from = addDays(todayISO(), -7);
    if (this.range === "30") from = addDays(todayISO(), -30);
    return { from, to };
  }
  visible() {
    const { from, to } = this.bounds();
    return this.msgs().filter((x) => this.filter === "star" ? x.star : this.filter === "unread" ? !x.read_ : true).filter((x) => !this.selected.size || this.selected.has(x.feed)).filter((x) => !this.q || x.title.includes(this.q) || (x.body || "").includes(this.q) || (x.place || "").includes(this.q)).filter((x) => x.date >= from && x.date <= to).sort((a, b) => this.sortDir === "desc" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));
  }
  /** 回到今天：找得到就滚过去，找不到就把范围放宽再滚 */
  jumpToday() {
    const go = () => {
      const el2 = document.querySelector('.tlt-mtl [data-day="today"]');
      if (el2) el2.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    if (document.querySelector('.tlt-mtl [data-day="today"]')) {
      go();
      return;
    }
    this.range = "7";
    if (!this.msgs().some((x) => x.date === todayISO())) this.range = "all";
    void this.render().then(() => window.setTimeout(go, 60));
  }
  /* ---------------- 右栏：消息源管理 ---------------- */
  side() {
    const s = el("aside", "tlt-fm-side");
    const ids = Array.from(this.selected);
    if (ids.length === 1) {
      const f = this.store.feeds.find((x) => x.id === ids[0]);
      if (f) {
        const tw = el("div", "tlt-d-titlewrap");
        const tEl = el("div", "tlt-d-title", f.name);
        const pen = el("button", "tlt-rename");
        svgIcon(pen, "pen", 12);
        pen.title = f.remote ? t("\u8BBE\u7F6E\u522B\u540D\uFF08\u53EA\u6539\u4F60\u770B\u5230\u7684\u540D\u79F0\uFF09") : t("\u6539\u6E90\u540D\u79F0");
        pen.onclick = () => {
          const inp = el("input", "tlt-input");
          inp.value = f.name;
          tw.empty();
          tw.appendChild(inp);
          inp.focus();
          inp.select();
          let done = false;
          const commit = () => {
            void (async () => {
              if (done) return;
              done = true;
              const v = inp.value.trim();
              if (v && v !== f.name) {
                const r = await this.store.renameFeed(f, v);
                new Notice(r.alias ? t("\u5DF2\u8BBE\u4E3A\u4F60\u8FD9\u8FB9\u7684\u522B\u540D\u300C{n}\u300D\uFF08\u5BF9\u65B9\u7684\u6E90\u540D\u4E0D\u53D8\uFF09", { n: v }) : t("\u5DF2\u6539\u540D\u4E3A\u300C{n}\u300D", { n: v }));
              }
              await this.refresh();
            })();
          };
          let composing = false;
          inp.addEventListener("compositionstart", () => {
            composing = true;
          });
          inp.addEventListener("compositionend", () => {
            composing = false;
          });
          inp.addEventListener("keydown", (e) => {
            if (e.isComposing || composing || e.key === "Process") return;
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Escape") void this.render();
          });
          inp.addEventListener("blur", commit);
        };
        tw.append(tEl, pen);
        s.appendChild(tw);
        s.appendChild(el(
          "div",
          "tlt-d-meta",
          t("{k} \xB7 {n} \u6761", { k: f.personal ? t("\u4E2A\u4EBA\u6E90") : f.mine ? t("\u6211\u53D1\u5E03\u7684\u6E90") : t("\u6211\u8BA2\u9605\u7684\u6E90"), n: f.items.length })
        ));
        if (f.remote && f.remoteTitle) {
          s.appendChild(el("div", "tlt-d-meta", t("\u539F\u540D\uFF1A{n}{owner}", { n: f.remoteTitle, owner: f.owner ? t(" \xB7 \u6765\u81EA {o}", { o: f.owner }) : "" })));
        }
        const act = el("div", "tlt-d-act");
        if (f.personal) {
          s.appendChild(el("div", "tlt-d-body", t("\u65B0\u6D88\u606F\u9ED8\u8BA4\u8FDB\u8FD9\u91CC\uFF0C\u53EA\u6709\u81EA\u5DF1\u770B\u3002\u8981\u628A\u6574\u4EFD\u6E90\u53D1\u51FA\u53BB\uFF0C\u7528\u4E0A\u9762\u7684\u300C\u53D1\u5E03\u6D88\u606F\u6E90\u2026\u300D\u3002")));
          const n = el("button", "tlt-btn pri", t("\u65B0\u5EFA\u6D88\u606F\u5230\u8FD9\u4E2A\u6E90"));
          n.onclick = () => new ComposeModal(this.app, this.store, () => this.refresh(), f.id).open();
          act.appendChild(n);
          const pub = el("button", "tlt-btn", t("\u53D1\u5E03\u6D88\u606F\u6E90\u2026"));
          pub.title = t("\u628A\u8FD9\u91CC\u7684\u8349\u7A3F\u53D8\u6210\u4E00\u4E2A\u522B\u4EBA\u80FD\u8BA2\u9605\u7684\u6E90");
          pub.onclick = () => new PublishFeedModal(this.app, this.store, this.plugin, f, () => this.refresh()).open();
          act.appendChild(pub);
          const del = el("button", "tlt-btn danger", t("\u5220\u9664\u6D88\u606F\u6E90"));
          del.title = t("\u5220\u6389\u8FD9\u4E2A\u6E90\uFF08\u8FDB\u56DE\u6536\u7AD9\uFF0C\u53EF\u6062\u590D\uFF09\uFF1B\u91CC\u9762\u7684\u6D88\u606F\u4E00\u8D77\u8D70");
          del.onclick = () => {
            new ConfirmModal(this.app, {
              title: t("\u5220\u9664\u6D88\u606F\u6E90"),
              body: t("\u300C{n}\u300D\u91CC\u7684 {c} \u6761\u6D88\u606F\u4F1A\u4E00\u8D77\u8FDB\u56DE\u6536\u7AD9\uFF08\u53EF\u6062\u590D\uFF09\u3002", { n: f.name, c: this.store.feedItemCount(f) }),
              ok: t("\u5220\u9664")
            }, async (ok) => {
              if (!ok) return;
              const r = await this.store.removeFeed(f);
              if (!r.ok) {
                new Notice(r.reason === "mine" ? t("\u53D1\u5E03\u8FC7\u7684\u6E90\u8981\u5148\u300C\u53D6\u6D88\u53D1\u5E03\u300D\uFF0C\u56DE\u5230\u4E2A\u4EBA\u540E\u624D\u80FD\u5220") : t("\u8BA2\u9605\u6765\u7684\u6E90\u8BF7\u7528\u300C\u53D6\u6D88\u8BA2\u9605\u300D"));
                return;
              }
              this.selected.delete(f.id);
              await this.store.load();
              await this.refresh();
              new Notice(t("\u5DF2\u5220\u9664\u6D88\u606F\u6E90\u300C{n}\u300D\uFF08\u5728\u56DE\u6536\u7AD9\u91CC\uFF09", { n: f.name }));
            }).open();
          };
          act.appendChild(del);
        } else if (f.mine) {
          const hub = f.hub || this.cfg.lastHub || "";
          const pid = (this.cfg.feedIds || {})[f.id] || f.id;
          const url = hub ? `${hub}/feed?id=${encodeURIComponent(pid)}` : "";
          if (!hub) {
            s.appendChild(el("div", "tlt-hint", t("\u8FD8\u6CA1\u8BB0\u4F4F\u53D1\u5E03\u670D\u52A1\u5730\u5740\uFF1A\u5728\u300C\u53D1\u5E03\u6D88\u606F\u6E90\u2026\u300D\u91CC\u586B\u4E00\u6B21\uFF08\u6216\u5148\u624B\u52A8\u63A8\u4E00\u6B21\uFF09\uFF0C\u5730\u5740\u5C31\u4F1A\u663E\u793A\u5728\u8FD9\u91CC\u3002")));
          }
          const urow = el("div", "tlt-urrow");
          const uin = el("input", "tlt-input tlt-input-url");
          uin.readOnly = true;
          uin.value = url;
          uin.title = t("\u9009\u4E2D\u590D\u5236\uFF0C\u6216\u70B9\u53F3\u8FB9\u7684\u300C\u590D\u5236\u300D");
          const copy = el("button", "tlt-btn tiny", t("\u590D\u5236"));
          copy.onclick = () => {
            void (async () => {
              try {
                if (navigator?.clipboard?.writeText) await navigator.clipboard.writeText(url);
                else {
                  uin.select();
                }
                new Notice(t("\u8BA2\u9605\u5730\u5740\u5DF2\u590D\u5236"));
              } catch {
                uin.select();
                new Notice(t("\u590D\u5236\u5931\u8D25\uFF0C\u5DF2\u5E2E\u4F60\u9009\u4E2D\uFF0C\u6309 \u2318C \u590D\u5236"), 4e3);
              }
            })();
          };
          urow.append(uin, copy);
          s.appendChild(el("div", "tlt-d-body", t("\u628A\u8FD9\u884C\u5730\u5740\u53D1\u7ED9\u522B\u4EBA\uFF0C\u5BF9\u65B9\u5728\u300C\u8BA2\u9605\u300D\u91CC\u7C98\u8D34\u5373\u53EF")));
          s.appendChild(urow);
          const push = el("button", "tlt-btn pri", t("\u624B\u52A8\u63A8\u9001"));
          push.onclick = () => {
            void (async () => {
              try {
                const clean = await this.store.ensureCleanPublishId(f);
                if (clean.changed) new Notice(t("\u8BA2\u9605\u5730\u5740\u5DF2\u6362\u6210\u65B0\u7684\u77ED ID\uFF1A{id}", { id: clean.id }), 5e3);
                const r = await this.store.publishFeed(f, hub, clean.id);
                new Notice(t("\u5DF2\u63A8\u9001 {n} \u6761", { n: r.count }));
              } catch (e) {
                new Notice(t("\u63A8\u9001\u5931\u8D25\uFF1A") + errMsg(e));
              }
            })();
          };
          const unpub = el("button", "tlt-btn danger", t("\u53D6\u6D88\u53D1\u5E03"));
          unpub.onclick = () => {
            void (async () => {
              let serverGone = false;
              try {
                serverGone = await this.store.unpublishFeed(pid, hub);
              } catch {
              }
              if (!Store.isCleanId(pid)) {
                try {
                  await this.store.unpublishFeed(f.id, hub);
                } catch {
                }
              }
              const back = f.personal ? 0 : await this.store.demoteToPersonal(f, "\u4E2A\u4EBA");
              this.selected.delete(f.id);
              await this.refresh();
              if (back < 0) new Notice(t("\u5E76\u56DE\u4E2A\u4EBA\u5931\u8D25\uFF0C\u6E90\u6587\u4EF6\u5DF2\u4FDD\u7559\uFF0C\u7A0D\u540E\u518D\u8BD5"));
              else if (!back) new Notice(t("\u5DF2\u53D6\u6D88\u53D1\u5E03\uFF0C\u8FD9\u4E2A\u6E90\u539F\u6837\u56DE\u5230\u300C\u4E2A\u4EBA\u300D"));
              else new Notice(t("\u5DF2\u53D6\u6D88\u53D1\u5E03\uFF0C{n} \u6761\u5E76\u56DE\u300C\u4E2A\u4EBA\u300D\uFF08\u539F\u6765\u90A3\u4E2A\u4E2A\u4EBA\u6E90\u91CC\u5DF2\u6709\u5185\u5BB9\uFF09", { n: back }));
              if (!serverGone) new Notice(t("\u670D\u52A1\u7AEF\u90A3\u6761\u8FD8\u6CA1\u5220\u6389\uFF08\u670D\u52A1\u8FDE\u4E0D\u4E0A\uFF09\uFF1A\u8BA2\u9605\u8FC7\u7684\u4EBA\u6682\u65F6\u8FD8\u80FD\u62C9\u5230\u65E7\u5185\u5BB9\uFF0C\u7B49\u8FDE\u4E0A\u540E\u518D\u70B9\u4E00\u6B21\u300C\u53D6\u6D88\u53D1\u5E03\u300D\u5373\u53EF"), 7e3);
            })();
          };
          act.append(push, unpub);
        } else {
          if (f.remote) s.appendChild(el("div", "tlt-d-body", f.remote));
          const syncOne = el("button", "tlt-btn pri", t("\u7ACB\u5373\u540C\u6B65"));
          syncOne.dataset.syncnow = f.id;
          syncOne.onclick = () => {
            void (async () => {
              const btn = syncOne;
              btn.disabled = true;
              btn.setText(t("\u540C\u6B65\u4E2D\u2026"));
              try {
                const r = await this.store.syncSubscriptions(f.remote || "");
                await this.store.load();
                await this.refresh();
                new Notice(t("\u5DF2\u540C\u6B65\u300C{n}\u300D\uFF1A\u65B0\u589E {a} \xB7 \u66F4\u65B0 {b}", { n: f.name, a: r.added, b: r.updated }), 3e3);
              } catch (e) {
                btn.disabled = false;
                btn.setText(t("\u7ACB\u5373\u540C\u6B65"));
                new Notice(t("\u540C\u6B65\u5931\u8D25\uFF08\u670D\u52A1\u8FDE\u4E0D\u4E0A\uFF1F\uFF09\uFF1A{e}", { e: String(e).slice(0, 80) }), 6e3);
              }
            })();
          };
          const un = el("button", "tlt-btn danger", t("\u53D6\u6D88\u8BA2\u9605"));
          un.onclick = () => {
            void (async () => {
              try {
                await this.store.forgetSub(f.remote || "");
              } catch {
              }
              this.selected.delete(f.id);
              const gone = await this.store.trashFeedFile(f);
              await this.refresh();
              new Notice(gone ? t("\u5DF2\u53D6\u6D88\u8BA2\u9605\u300C{n}\u300D\uFF0C\u672C\u5730\u6587\u4EF6\u5DF2\u8FDB\u56DE\u6536\u7AD9", { n: f.name }) : t("\u5DF2\u53D6\u6D88\u8BA2\u9605\u300C{n}\u300D", { n: f.name }));
            })();
          };
          act.append(syncOne, un);
        }
        s.appendChild(act);
        s.appendChild(el("div", "tlt-hint", t("\u5DE6\u680F\u53EF\u591A\u9009\u6E90\u6765\u8FC7\u6EE4\u65F6\u95F4\u7EBF\uFF1B\u8FD9\u91CC\u53EA\u7BA1\u7406\u5F53\u524D\u8FD9\u4E00\u4E2A\u6E90\u3002")));
        return s;
      }
    }
    if (ids.length > 1) {
      s.appendChild(el("div", "tlt-d-title", t("\u5DF2\u9009 {n} \u4E2A\u6E90", { n: ids.length })));
      s.appendChild(el("div", "tlt-d-meta", t("\u8981\u7BA1\u7406\u67D0\u4E2A\u6E90\uFF0C\u53EA\u9009\u5B83\u4E00\u4E2A\u3002")));
      const list = el("div", "tlt-src-list");
      ids.forEach((id) => {
        const f = this.store.feeds.find((x) => x.id === id);
        if (!f) return;
        const row2 = el("div", "tlt-src-row");
        row2.append(
          el("span", "tlt-src-name", f.name),
          el("span", "tlt-src-kind", f.personal ? t("\u4E2A\u4EBA") : f.mine ? t("\u6211\u53D1\u5E03") : t("\u8BA2\u9605"))
        );
        list.appendChild(row2);
      });
      s.appendChild(list);
      return s;
    }
    return this.overviewSide(s);
  }
  overviewSide(s) {
    const unread = this.msgs().filter((x) => !x.read_).length;
    const star = this.msgs().filter((x) => x.star).length;
    s.appendChild(el("div", "tlt-d-title", t("\u6D88\u606F\u6E90\u7BA1\u7406")));
    const stats = el("div", "tlt-d-stats");
    [[String(unread), t("\u672A\u8BFB")], [String(star), t("\u91CD\u8981")], [String(this.store.feeds.length), t("\u6E90")]].forEach(([v, l]) => {
      const c = el("div", "tlt-d-stat");
      c.append(el("b", "", v), el("span", "", l));
      stats.appendChild(c);
    });
    s.appendChild(stats);
    s.appendChild(this.hubPanel());
    s.appendChild(el("div", "tlt-hint", t("\u70B9\u5DE6\u680F\u67D0\u4E2A\u6E90\uFF0C\u8FD9\u91CC\u6362\u6210\u5B83\u7684\u7BA1\u7406\u9762\u677F\uFF08\u53EF\u591A\u9009\u7B5B\u9009\u65F6\u95F4\u7EBF\uFF09\u3002")));
    return s;
  }
  hubPanel() {
    const box = el("div", "tlt-hub-side");
    const st = this.plugin.hubState();
    box.appendChild(el("div", "tlt-fgrp", t("\u670D\u52A1")));
    const row2 = (label, value) => {
      const d = el("div", "tlt-hub-row");
      d.append(el("span", "tlt-hub-l", label), el("code", "", value));
      return d;
    };
    if (this.cfg.lastHub) box.appendChild(row2(t("\u53D1\u5E03\u5230"), this.cfg.lastHub));
    box.appendChild(el(
      "div",
      "tlt-hub-note",
      t("\u81EA\u52A8\u540C\u6B65\uFF1A{a} \xB7 \u81EA\u52A8\u63A8\u9001\uFF1A{b}\uFF08\u5728\u8BBE\u7F6E\u91CC\u6539\uFF09", { a: st.syncMin ? t("\u6BCF {n} \u5206\u949F", { n: st.syncMin }) : t("off"), b: st.pushMin ? t("\u6BCF {n} \u5206\u949F", { n: st.pushMin }) : t("off") })
    ));
    const btns = el("div", "tlt-hub-btns");
    const push = el("button", "tlt-btn", t("\u63A8\u9001\u6211\u7684\u6E90"));
    push.onclick = () => new PublishModal(this.app, this.store, this.plugin, () => this.render()).open();
    const sync = el("button", "tlt-btn", t("\u540C\u6B65\u8BA2\u9605"));
    sync.onclick = () => {
      void (async () => {
        try {
          const r = await this.store.syncSubscriptions();
          const stamp = (/* @__PURE__ */ new Date()).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
          this.plugin.setHubState({ lastSync: stamp, lastResult: t("\u65B0\u589E {n} \u6761", { n: r.added }), lastError: "" });
          await this.refresh();
          new Notice(t("\u540C\u6B65\u5B8C\u6210\uFF1A\u65B0\u589E {n} \u6761", { n: r.added }));
        } catch (e) {
          new Notice(t("\u540C\u6B65\u5931\u8D25\uFF1A") + errMsg(e));
        }
      })();
    };
    btns.append(push, sync);
    box.appendChild(btns);
    const input = el("input", "tlt-input");
    input.placeholder = t("\u8BA2\u9605\u5730\u5740\uFF08\u5BF9\u65B9\u7ED9\u7684\u5B8C\u6574\u5730\u5740\uFF0C\u4F8B\u5982 http://192.168.1.10:8787/feed?id=\u2026\uFF09");
    box.appendChild(input);
    const sub = el("button", "tlt-btn", t("\u8BA2\u9605\u8FD9\u4E2A\u6E90"));
    sub.onclick = () => {
      void (async () => {
        const url = cleanFeedUrl(input.value);
        if (!url) {
          new Notice(t("\u5148\u586B\u8BA2\u9605\u5730\u5740"));
          return;
        }
        try {
          const r = await this.store.subscribeRemote(url);
          if (r.reason === "self") {
            new Notice(t("\u8FD9\u662F\u4F60\u81EA\u5DF1\u53D1\u5E03\u7684\u6E90\uFF0C\u4E0D\u9700\u8981\u8BA2\u9605"));
            return;
          }
          if (r.existed) {
            new Notice(t("\u5DF2\u7ECF\u8BA2\u9605\u8FC7\u8FD9\u4E2A\u6E90"));
            input.value = "";
            return;
          }
          input.value = "";
          await this.refresh();
          new Notice(t("\u5DF2\u8BA2\u9605\u5E76\u540C\u6B65 {n} \u6761", { n: r.count }));
        } catch (e) {
          new Notice(t("\u8BA2\u9605\u5931\u8D25\uFF1A") + errMsg(e));
        }
      })();
    };
    box.appendChild(sub);
    return box;
  }
};
var PublishFeedModal = class extends TltModal {
  constructor(app, store, plugin, from, onDone) {
    super(app);
    this.store = store;
    this.plugin = plugin;
    this.from = from;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u53D1\u5E03\u6D88\u606F\u6E90")));
    contentEl.appendChild(el(
      "div",
      "tlt-m-meta",
      t("\u628A\u300C{n}\u300D\u91CC\u7684\u8349\u7A3F\u53D8\u6210\u4E00\u4E2A\u522B\u4EBA\u80FD\u8BA2\u9605\u7684\u6E90\uFF1B\u53D1\u5E03\u540E\u5B83\u4F1A\u51FA\u73B0\u5728\u300C\u6211\u53D1\u5E03\u7684\u300D\u91CC\u3002", { n: this.from.name })
    ));
    contentEl.appendChild(el("div", "tlt-m-meta", t("\u6E90\u540D\u79F0\uFF1A{n}", { n: this.from.name })));
    const hubRow = el("div", "tlt-row");
    hubRow.appendChild(el("span", "tlt-row-l", t("\u53D1\u5E03\u670D\u52A1")));
    const hubIn = el("input", "tlt-input");
    hubIn.placeholder = t("http://192.168.1.10:8787\uFF08\u586B\u4E00\u6B21\u5C31\u8BB0\u4F4F\uFF09");
    hubIn.value = this.from.hub || this.plugin.settings.lastHub || "";
    hubRow.appendChild(hubIn);
    contentEl.appendChild(hubRow);
    const descRow = el("div", "tlt-row");
    descRow.appendChild(el("span", "tlt-row-l", t("\u8BF4\u660E")));
    const descIn = el("input", "tlt-input");
    descIn.placeholder = t("\u8FD9\u4E2A\u6E90\u53D1\u4EC0\u4E48\uFF08\u53EF\u7559\u7A7A\uFF09");
    descRow.appendChild(descIn);
    contentEl.append(descRow);
    contentEl.appendChild(el(
      "div",
      "tlt-hint",
      t("\u540D\u79F0\u53D6\u81EA\u8FD9\u4E2A\u6E90\u672C\u8EAB\uFF08\u8981\u6539\u5728\u53F3\u680F \u270E \u6539\uFF0C\u53D1\u5E03/\u53D6\u6D88\u53D1\u5E03\u90FD\u4E0D\u4F1A\u53D8\uFF09\u3002\u8BA2\u9605\u5730\u5740\u7531\u63D2\u4EF6\u81EA\u52A8\u751F\u6210\uFF0C\u4E0D\u7528\u81EA\u5DF1\u8D77 ID\u3002")
    ));
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u53D1\u5E03"));
    ok.onclick = () => {
      void (async () => {
        const name = this.from.name;
        const hub = hubIn.value.trim().replace(/\/$/, "");
        if (!hub) {
          new Notice(t("\u586B\u4E00\u4E0B\u53D1\u5E03\u670D\u52A1\u5730\u5740\uFF08\u4F8B\u5982 http://192.168.1.10:8787\uFF09"));
          hubIn.focus();
          return;
        }
        if (!await this.plugin.pingHubUrl(hub)) return;
        try {
          const r = await this.store.publishSource(this.from, {
            name,
            desc: descIn.value.trim(),
            hub
          });
          if (!r.ok) {
            new Notice(t("\u53D1\u5E03\u5931\u8D25\uFF1A\u540D\u79F0\u7A7A\u7740"));
            return;
          }
          await this.store.load();
          const feed = this.store.feeds.find((f) => f.id === r.id || f.file === r.path);
          if (!feed) throw new Error(t("\u53D1\u5E03\u540E\u6CA1\u8BFB\u56DE\u8FD9\u4E2A\u6E90"));
          await this.store.setFeedHub(feed, hub);
          const pushed = await this.store.publishFeed(feed, hub, r.id);
          const okRemote = await remoteHasFeed(hub, r.id);
          this.close();
          void this.onDone();
          new Notice(okRemote ? t("\u5DF2\u53D1\u5E03\u5E76\u63A8\u9001\u300C{name}\u300D\xB7 {n} \u6761 \xB7 \u670D\u52A1\u7AEF\u5DF2\u786E\u8BA4", { name, n: pushed.count ?? 0 }) : t("\u5DF2\u63A8\u9001\uFF0C\u4F46\u670D\u52A1\u7AEF\u6CA1\u67E5\u5230\u300C{id}\u300D\uFF0C\u8BF7\u68C0\u67E5\u670D\u52A1\u5730\u5740\uFF1A{hub}", { id: r.id, hub }), 8e3);
          new Notice(t("\u8BA2\u9605\u5730\u5740\u5DF2\u751F\u6210\uFF0C\u53EF\u5728\u53F3\u680F\u300C\u590D\u5236\u300D\u540E\u53D1\u7ED9\u522B\u4EBA\uFF1A{u}", { u: `${hub}/feed?id=${encodeURIComponent(r.id)}` }), 9e3);
        } catch (e) {
          this.close();
          void this.onDone();
          new Notice(t("\u6E90\u5DF2\u5EFA\u597D\uFF0C\u4F46\u63A8\u9001\u5931\u8D25\uFF1A{msg}\uFF08\u53EF\u5728\u53F3\u680F\u300C\u624B\u52A8\u63A8\u9001\u300D\u91CD\u8BD5\uFF09", { msg: errMsg(e) }), 8e3);
        }
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => descIn.focus(), 50);
  }
  onClose() {
    this.contentEl.empty();
  }
};
var ComposeModal = class extends TltModal {
  constructor(app, store, onDone, presetFeed) {
    super(app);
    this.store = store;
    this.onDone = onDone;
    this.presetFeed = presetFeed;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u65B0\u5EFA\u6D88\u606F")));
    contentEl.appendChild(el("div", "tlt-m-meta", t("\u53EA\u6709\u6807\u9898\u5FC5\u586B\uFF1B\u65F6\u95F4\u5730\u70B9\u4EBA\u7269\u8FD9\u4E9B\u7559\u7740\u66F4\u597D\u627E\uFF0C\u4E5F\u53EF\u4EE5\u7A7A\u7740\u3002")));
    const f = buildMsgFields(contentEl, { date: todayISO() }, this.store);
    const srcRow = el("div", "tlt-row");
    srcRow.appendChild(el("span", "tlt-row-l", t("\u6D88\u606F\u6E90")));
    const src = el("select", "tlt-input");
    const options = [
      ...this.store.feeds.filter((x) => x.personal),
      ...this.store.feeds.filter((x) => x.mine && !x.personal)
    ];
    options.forEach((x) => {
      const o = createEl("option");
      o.value = x.id;
      o.textContent = `${x.name} (${x.personal ? t("\u4E2A\u4EBA") : t("\u5DF2\u53D1\u5E03")})`;
      src.appendChild(o);
    });
    if (this.presetFeed) src.value = this.presetFeed;
    srcRow.appendChild(src);
    contentEl.appendChild(srcRow);
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u521B\u5EFA"));
    ok.onclick = () => {
      void (async () => {
        const v = f.value();
        if (!v.title) {
          new Notice(t("\u5148\u5199\u6807\u9898"));
          return;
        }
        if (!src.value) {
          new Notice(t("\u5148\u9009\u4E00\u4E2A\u6D88\u606F\u6E90"));
          return;
        }
        await this.store.addMessage(src.value, v);
        this.close();
        void this.onDone();
        new Notice(t("\u5DF2\u521B\u5EFA\u6D88\u606F"));
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
    window.setTimeout(() => f.titleEl.focus(), 50);
    f.titleEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) ok.click();
    });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var PublishModal = class extends TltModal {
  constructor(app, store, plugin, onDone) {
    super(app);
    this.store = store;
    this.plugin = plugin;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("tlt-modal");
    contentEl.appendChild(el("div", "tlt-m-title", t("\u63A8\u9001\u5230\u53D1\u5E03\u670D\u52A1")));
    contentEl.appendChild(el("div", "tlt-m-meta", t("\u4E0B\u9762\u7684 ID \u5C31\u662F\u522B\u4EBA\u8BA2\u9605\u5730\u5740\u91CC\u7684 ?id=\u3002")));
    const rows = [];
    this.store.feeds.filter((f) => f.mine && !f.personal).forEach((f) => {
      const r = el("div", "tlt-row");
      r.appendChild(el("span", "tlt-row-l", f.name.slice(0, 6)));
      const box = el("div", "tlt-row-v");
      const input = el("input", "tlt-input");
      input.value = (this.store.settings.feedIds || {})[f.id] || f.id;
      box.append(input, el("div", "tlt-hint", t("{n} \u6761", { n: f.items.length })));
      r.appendChild(box);
      contentEl.appendChild(r);
      rows.push({ feed: f, input });
    });
    if (!rows.length) contentEl.appendChild(el("div", "tlt-hint", t("\u6CA1\u6709\u53EF\u53D1\u5E03\u7684\u6E90")));
    const foot = el("div", "tlt-m-foot");
    const cancel = el("button", "tlt-btn", t("\u53D6\u6D88"));
    cancel.onclick = () => this.close();
    const ok = el("button", "tlt-btn pri", t("\u4FDD\u5B58\u5E76\u63A8\u9001"));
    ok.onclick = () => {
      void (async () => {
        const ids = {};
        rows.forEach(({ feed, input }) => {
          ids[feed.id] = input.value.trim() || feed.id;
        });
        this.store.settings.feedIds = ids;
        await this.plugin.saveSettings();
        try {
          let total = 0;
          for (const { feed, input } of rows) {
            const r = await this.store.publishFeed(feed, this.plugin.hubState().publish, input.value.trim() || feed.id);
            total += r.count || 0;
          }
          new Notice(t("\u5DF2\u63A8\u9001 {f} \u4E2A\u6E90\uFF08{n} \u6761\uFF09", { f: rows.length, n: total }));
        } catch (e) {
          new Notice(t("\u63A8\u9001\u5931\u8D25\uFF1A") + errMsg(e));
        }
        this.close();
        void this.onDone();
      })();
    };
    foot.append(cancel, ok);
    contentEl.appendChild(foot);
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/actions.ts
async function pickProject(app, store, title) {
  const files = store.projectFiles();
  if (!files.length) {
    new Notice(t("\u4EFB\u52A1\u76EE\u5F55\u91CC\u8FD8\u6CA1\u6709\u9879\u76EE\uFF0C\u5148\u7528\u300C\u65B0\u5EFA\u9879\u76EE\u300D\u5EFA\u4E00\u4E2A"));
    return null;
  }
  const items = [];
  for (const f of files) {
    const rows = await store.projectTaskLines(f);
    const undone = rows.filter((r) => !r.done).length;
    items.push({
      label: f.basename,
      hint: rows.length ? `${t("\u672A\u5B8C\u6210")} ${undone} / ${t("\u5171")} ${rows.length}` : t("\u8FD8\u6CA1\u6709\u4EFB\u52A1"),
      value: f
    });
  }
  return new Promise((resolve) => {
    new PickerModal(app, title, items, t("\u8F93\u5165\u9879\u76EE\u540D\u8FC7\u6EE4"), (v) => {
      resolve(v);
    }).open();
  });
}
function newProjectFlow(app, store, refresh) {
  new NewProjectModal(app, store, refresh).open();
}
async function newMilestoneFlow(app, store, refresh) {
  const file = await pickProject(app, store, t("\u7ED9\u54EA\u4E2A\u9879\u76EE\u52A0\u91CC\u7A0B\u7891"));
  if (!file) return;
  new PromptModal(app, t("\u65B0\u5EFA\u91CC\u7A0B\u7891"), t("\u91CC\u7A0B\u7891\u540D\uFF08\u9879\u76EE\u6587\u4EF6\u91CC\u7684 ## \u5C0F\u8282\uFF09"), async (name) => {
    const ok = await store.addMilestone(file.basename, name);
    if (!ok) {
      new Notice(t("\u6CA1\u52A0\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\uFF0C\u6216\u8005\u8FD9\u4E2A\u91CC\u7A0B\u7891\u5DF2\u7ECF\u5728\u4E86"));
      return;
    }
    await store.load();
    await refresh();
    new Notice(t("\u5DF2\u5728 {p} \u52A0\u4E86\u91CC\u7A0B\u7891\uFF1A{n}", { p: file.basename, n: name }));
  }).open();
}

// src/views/workbench.ts
var VIEW_TYPE_WORKBENCH = "tlt-workbench";
var BLK_PALETTE = ["#5B6CFF", "#4FB59A", "#8B7CF6", "#D9A05F", "#D9755C", "#7C8BA1", "#B58BC4"];
function panelIcon() {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.35");
  svg.setAttribute("stroke-linecap", "round");
  const rect = document.createElementNS(NS, "rect");
  rect.setAttribute("x", "1.7");
  rect.setAttribute("y", "2.7");
  rect.setAttribute("width", "12.6");
  rect.setAttribute("height", "10.6");
  rect.setAttribute("rx", "2.4");
  const divider = document.createElementNS(NS, "line");
  divider.setAttribute("x1", "10.4");
  divider.setAttribute("y1", "2.7");
  divider.setAttribute("x2", "10.4");
  divider.setAttribute("y2", "13.3");
  svg.append(rect, divider);
  for (const y of ["6.1", "8.6"]) {
    const tick = document.createElementNS(NS, "line");
    tick.setAttribute("x1", "11.7");
    tick.setAttribute("y1", y);
    tick.setAttribute("x2", "12.9");
    tick.setAttribute("y2", y);
    svg.appendChild(tick);
  }
  return svg;
}
var DAY_FROM = 0;
var DAY_TO = 24 * 60;
var HOUR_PX = 84;
var DAY_END_WRITE = 23 * 60 + 59;
var WEEK_FOCUS_MIN = 8 * 60 + 30;
var GUTTER = 52;
var RIGHT_PAD = 8;
var WEEK_HOUR = 64;
var HOUR_css = () => WEEK_HOUR;
function dayOfBlock(t2) {
  if (t2.plan) return t2.plan;
  if (t2.done && t2.doneAt) return t2.doneAt;
  return t2.due || "";
}
function sortLabel(k) {
  return { name: t("\u540D\u79F0"), created: t("\u521B\u5EFA\u65F6\u95F4"), due: t("\u622A\u6B62\u65F6\u95F4"), progress: t("\u5B8C\u6210\u8FDB\u5EA6"), pri: t("\u4F18\u5148\u7EA7") }[k];
}
var kindLabel = (k) => ({ ask: t("\u8981\u6C42"), event: t("\u6D3B\u52A8"), risk: t("\u98CE\u9669"), note: t("\u901A\u77E5") })[k] || k;
var KIND_COLOR2 = { ask: "#8B7CF6", event: "#4FB59A", risk: "#D98B5F", note: "#7C8BA1" };
var weekday2 = (i) => [t("\u65E5"), t("\u4E00"), t("\u4E8C"), t("\u4E09"), t("\u56DB"), t("\u4E94"), t("\u516D")][i] || "";
function isoWeek(isoDate) {
  const d = D(isoDate);
  const t2 = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t2.getUTCDay() || 7;
  t2.setUTCDate(t2.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t2.getUTCFullYear(), 0, 1));
  return Math.ceil(((t2.getTime() - yearStart.getTime()) / 864e5 + 1) / 7);
}
function weekStartOf(isoDate, start) {
  const d = D(isoDate);
  const back = (d.getDay() - start + 7) % 7;
  return addDays(isoDate, -back);
}
function weekDays(isoDate, start) {
  const first = weekStartOf(isoDate, start);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}
function monthGrid(isoDate, start) {
  const d = D(isoDate);
  const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  const gridStart = weekStartOf(first, start);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}
function dayDiff(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
}
function stateBarOf(t2) {
  const st = taskState(t2);
  if (st === "done") return null;
  const bar = el("i", "tlt-sbar " + st);
  const word = st === "todo" ? t("\u672A\u5F00\u59CB") : st === "late" ? t("\u903E\u671F") : st === "unscheduled" ? t("\u5F85\u6392\u671F") : t("\u8FDB\u884C\u4E2D");
  bar.title = word;
  return bar;
}
function stateLabel(t2) {
  const st = taskState(t2);
  return st === "todo" ? t("\u672A\u5F00\u59CB") : st === "late" ? t("\u903E\u671F") : st === "unscheduled" ? t("\u5F85\u6392\u671F") : st === "running" ? t("\u8FDB\u884C\u4E2D") : "";
}
function taskRowSplit(list) {
  const started = [], notStarted = [];
  list.forEach((t2) => (taskState(t2) === "todo" ? notStarted : started).push(t2));
  return started.length && notStarted.length ? { started, notStarted } : null;
}
var byStartThenName = (x, y) => (x.start || "9999-99-99").localeCompare(y.start || "9999-99-99") || x.title.localeCompare(y.title, "zh");
var escapeXml2 = (s) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]);
var labelWidth = (s) => Array.from(s).reduce((w, ch) => w + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 10 : 5.8), 0);
var PROJ_COLORS = ["#5B6CFF", "#F0C24B", "#27C1A3", "#B57BFF", "#F2994A", "#FF7A9C", "#5FD6B4", "#7C8BA1"];
var WorkbenchView = class _WorkbenchView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.tab = "today";
    this.viewDate = todayISO();
    /** 日历的档位：日 / 周 / 月 / 年 */
    this.calView = "d";
    this.proj = null;
    this.q = "";
    this.expanded = /* @__PURE__ */ new Set();
    this.rhythmView = "star";
    this.taskDim = "m";
    this.showArchived = false;
    /** 日历时间轴滚到哪了（按日期记）：同一天重渲要保住，换天才自动定位 */
    this.dayScroll = null;
    this.renderedDay = "";
    /** 上一屏"确实画过周视图"的日期（重渲恢复位置要用，不能用日视图的 renderedDay 顶替） */
    this.renderedWeek = "";
    /** 当前断点档位（见 measureTier） */
    this.tier = "wide";
    /** 用户在哪一档手动改过收栏（那一档就不再自动收） */
    this.manualSide = null;
    this.manualRail = null;
    /** 最后点过的里程碑：新建任务时默认落在它下面 */
    this.msSel = null;
    this.expandedSteps = /* @__PURE__ */ new Set();
    this.taskTag = null;
    /** 人员视图的时间窗口：本月 / 下个月 / 全部 */
    this.staffDim = "m";
    /** 概览面板点进来的快捷筛选（任务侧）：late 逾期 / noowner 未指派 / nodue 未排期 / urgent 紧急 */
    this.quick = null;
    /** 概览面板点进来的快捷筛选（人员侧）：busy 饱和 / idle 空闲 */
    this.staffOnly = null;
    this.starZoom = 1;
    this.scrollToMin = null;
    /** 日历里"待居中到视口 42%"的时刻（分钟）；应用一次就清掉 */
    this.focusPending = null;
    /** 「这天要做的」展开到哪一天（按日期记：换天就收回折叠） */
    this.unsMoreFor = "";
    /** 分钟级心跳：日视图里"现在"那条线要自己走，不能等切视图才刷新 */
    this.nowTimer = null;
    /** 上次心跳时认为是"今天"的那天，用来发现跨天 */
    this.nowDay = "";
    /** "定位到现在"重试次数：容器还没真实高度时不能写 scrollTop，等它稳 */
    this.focusTries = 0;
    /** 定位方式：false＝把目标时刻放到视口 42% 处（居中偏上）；true＝让目标时刻**贴着视口顶部** */
    this.focusTop = false;
    /** 消息中心浮层是否展开（纯界面状态，不落盘） */
    this.msgsOpen = false;
    /** 上一次自动居中的"视图+日期"，用来判断这次要不要重新居中 */
    this.calFocusKey = "";
    /** 周视图同一天重渲时恢复的滚动位置（上一屏还是周视图才作数） */
    this.weekScroll = null;
    /** 日历搜索跳转后要高亮的那个块（按标题找） */
    this.flashTitle = null;
    this.ideaTags = /* @__PURE__ */ new Set();
    this.starPan = { x: 0, y: 0 };
    this.ro = null;
    this.roRaf = 0;
    this.plugin = plugin;
    this.period = plugin.settings.defaultPeriod;
  }
  get store() {
    return this.plugin.store;
  }
  /**
   * 视图有可能比插件的 store 先就绪（重启恢复标签页时会撞上），
   * 所以设置统一走这里：拿不到就用默认值，渲染绝不因此抛错。
   */
  get cfg() {
    return this.plugin?.store?.settings ?? DEFAULT_SETTINGS;
  }
  /**
   * 「任务」页签角标的数量：**今天到期 + 逾期**（未完成、📅 ≤ 今天）。
   * 全局统计，不看任务页当前的筛选（角标是提醒，不是视图的一部分）。
   */
  dueBadgeCount() {
    const today = todayISO();
    return this.store.tasks.filter((t2) => t2.kind === "task" && !t2.done && !!t2.due && t2.due <= today).length;
  }
  /** 就地改「任务」页签上的角标（跨天时用：不整页重画，免得打断用户手上正在做的事） */
  refreshTabBadge() {
    const tbtn = this.contentEl.querySelector('.tlt-tab[data-tab="month"]');
    if (!tbtn) return;
    const n = this.store.settings.taskBadge === false ? 0 : this.dueBadgeCount();
    const old = tbtn.querySelector(".tlt-tabnum");
    if (n <= 0) {
      old?.remove();
      return;
    }
    const text = n > 99 ? "99+" : String(n);
    const tip = t("\u4ECA\u5929\u5230\u671F + \u903E\u671F\uFF1A{n} \u6761", { n });
    if (old) {
      old.textContent = text;
      old.title = tip;
      return;
    }
    const n2 = el("i", "tlt-tabnum", text);
    n2.title = tip;
    tbtn.appendChild(n2);
  }
  get sideOff() {
    return !!this.cfg.sideCollapsed;
  }
  /* ---------------- 断点档位（宽 / 中 / 窄 / 手机） ----------------
   * 判断依据是**这个视图容器**有多宽，不是窗口——Obsidian 自己的左右侧栏占多少，只有容器知道。
   * 每档的默认收栏策略：中档收消息栏、窄档再收左栏、手机档全收（点左上角/右上角唤出抽屉）。
   * 用户在某一档手动展开过，那一档就不再自动收（不跟人抢）。
   */
  measureTier() {
    const w = this.contentEl.clientWidth || 1200;
    const mobile = document.body.classList.contains("is-mobile");
    if (w < 620) return "phone";
    if (mobile && w < 900) return "phone";
    if (w < 840) return "narrow";
    if (w < 1120) return "mid";
    return "wide";
  }
  /** 按当前宽度决定收栏策略；返回是否有变化（渲染开头调用，避免渲染完再改引起抖动） */
  applyTier() {
    const t2 = this.measureTier();
    this.tier = t2;
    this.contentEl.dataset.tier = t2;
    const wantSideCollapsed = t2 === "phone";
    const wantRailCollapsed = t2 === "phone";
    if (this.manualSide !== t2 && !!this.cfg.sideCollapsed !== wantSideCollapsed) this.cfg.sideCollapsed = wantSideCollapsed;
    if (this.manualRail !== t2 && !!this.cfg.railCollapsed !== wantRailCollapsed) this.cfg.railCollapsed = wantRailCollapsed;
  }
  get railOff() {
    return !!this.cfg.railCollapsed;
  }
  /** 每 30 秒走一次：日视图（今天）里把"现在"那条线挪到当下的位置；跨天则整页重画 */
  startNowTicker() {
    if (this.nowTimer !== null) return;
    this.nowDay = todayISO();
    this.nowTimer = window.setInterval(() => {
      this.tickNow();
    }, 3e4);
  }
  /**
   * 跨天跟进：日历停在过去（尤其"旧的今天"）就滚到新的一天。
   *
   * 为什么单独抽出来：心跳可能根本没机会跑（电脑睡了一夜、或者当时不在日历页签上），
   * 那一次"跨天"就被吃掉了——表现就是用户报的"第二天打开 Obsidian，日历还停在昨天"。
   * 所以每次重画也查一次。
   */
  followToday(day = todayISO()) {
    const crossed = this.nowDay !== "" && day !== this.nowDay;
    this.nowDay = day;
    if (crossed && this.viewDate < day) {
      this.viewDate = day;
      return true;
    }
    return crossed;
  }
  /**
   * 心跳一次。`at` 只给测试用；正常走系统时间。
   * 只动"现在"那条线：不重画整个日历，也不会把用户正在看的滚动位置拽走。
   */
  tickNow(at) {
    const now = at ?? /* @__PURE__ */ new Date();
    const nm = now.getHours() * 60 + now.getMinutes();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const crossed = this.followToday(day);
    if (this.tab !== "today") {
      if (crossed) this.refreshTabBadge();
      return;
    }
    if (crossed) {
      void this.render();
      return;
    }
    if (this.calView !== "d" || this.viewDate !== day) return;
    const line = this.contentEl.querySelector(".tlt-now");
    if (!line) {
      void this.render();
      return;
    }
    line.style.top = `${(nm - DAY_FROM) / 60 * HOUR_PX}px`;
    const b = line.querySelector("b");
    if (b) b.setText(t("\u73B0\u5728 {t}", { t: minToHHMM(nm) }));
  }
  getViewType() {
    return VIEW_TYPE_WORKBENCH;
  }
  getDisplayText() {
    return t("\u65F6\u95F4\u7EBF\u5DE5\u4F5C\u53F0");
  }
  getIcon() {
    return "tlt-timeline";
  }
  /** 只在自己这个视图是活动叶子时生效；弹窗开着、或焦点在输入框里就交给它们自己处理 */
  guardEscape(ev) {
    if (ev.key !== "Escape") return;
    if (this.app.workspace.getActiveViewOfType(_WorkbenchView) !== this) return;
    if (document.querySelector(".modal-container")) return;
    const ae = document.activeElement;
    if (ae && this.contentEl.contains(ae) && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) {
      if (ae.instanceOf(HTMLInputElement) && ae.dataset.search === "1") {
        if (this.q) {
          this.q = "";
          ae.value = "";
          ae.blur();
          void this.render();
        } else ae.blur();
      } else ae.blur();
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    this.contentEl.querySelectorAll(".tlt-pickpop:not(.tlt-hidden)").forEach((pop) => pop.addClass("tlt-hidden"));
    ev.preventDefault();
    ev.stopPropagation();
  }
  /** 视图区域尺寸一变（插件刚装完/刚更新、叶子刚开、拖分隔条）就重算高度并补做一次定位 */
  onViewSized() {
    if (this.roRaf) return;
    this.roRaf = window.requestAnimationFrame(() => {
      this.roRaf = 0;
      try {
        this.fitCalendarHeight();
      } catch {
      }
      this.reapplyStoredScroll();
      this.applyCalendarFocus();
    });
  }
  async onOpen() {
    this.registerDomEvent(window, "keydown", (ev) => this.guardEscape(ev), true);
    this.registerDomEvent(window, "focus", () => {
      this.tickNow();
    });
    this.registerDomEvent(document, "visibilitychange", () => {
      if (!document.hidden) this.tickNow();
    });
    this.contentEl.addEventListener("click", (ev) => {
      void this.onClick(ev);
    });
    this.contentEl.addEventListener("pointerdown", (ev) => {
      if (!this.msgsOpen) return;
      const t2 = ev.target;
      if (!t2) return;
      if (t2.closest(".tlt-msgs-float") || t2.closest("[data-msgs]")) return;
      ev.preventDefault();
      ev.stopPropagation();
      void this.closeMsgs();
    }, true);
    await this.ensureData();
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.onViewSized());
      this.ro.observe(this.contentEl);
    }
    await this.render();
    this.startNowTicker();
  }
  async onClose() {
    this.ro?.disconnect();
    this.ro = null;
    if (this.nowTimer !== null) {
      window.clearInterval(this.nowTimer);
      this.nowTimer = null;
    }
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
  async ensureData(force = false) {
    const s = this.plugin?.store;
    if (!s) return;
    try {
      if (force) await s.load();
      else await s.ensureLoaded();
    } catch (e) {
      console.error(t("TLT: \u8F7D\u5165\u6570\u636E\u5931\u8D25"), e);
    }
  }
  /* ================= 渲染 ================= */
  async render() {
    this.followToday();
    const st0 = this.plugin?.store;
    if (st0?.loading && !(st0.tasks || []).length) return;
    const root = this.contentEl;
    const prevScroll = root.querySelector(".tlt-work")?.scrollTop || 0;
    const prevSide = root.querySelector(".tlt-side-scroll")?.scrollTop || 0;
    const prevGrid = root.querySelector(".tlt-daygrid");
    if (prevGrid && this.renderedDay && prevGrid.scrollTop > 4 && (prevGrid.clientHeight > 80 || prevGrid.scrollTop > 4)) {
      this.dayScroll = { day: this.renderedDay, top: prevGrid.scrollTop };
    } else if (!prevGrid) {
      this.dayScroll = null;
    }
    const prevWsc = root.querySelector(".tlt-wscroll");
    if (prevWsc && this.renderedWeek && (prevWsc.clientHeight > 80 || prevWsc.scrollTop > 4)) {
      this.weekScroll = { day: this.renderedWeek, top: prevWsc.scrollTop };
    } else if (!prevWsc) {
      this.weekScroll = null;
    }
    this.renderedWeek = "";
    const ae = document.activeElement;
    const focusKey = ae?.instanceOf(HTMLInputElement) && ae.dataset.focuskey ? { key: ae.dataset.focuskey, start: ae.selectionStart ?? 0, end: ae.selectionEnd ?? 0 } : null;
    const aliveProjects = this.store.projects();
    if (this.proj && !aliveProjects.includes(this.proj)) this.proj = null;
    if (this.msSel && !aliveProjects.includes(this.msSel.project)) this.msSel = null;
    const aliveMs = new Set(this.store.milestones().map((m) => m.name));
    [...this.expanded].forEach((k) => {
      if (!aliveMs.has(k)) this.expanded.delete(k);
    });
    this.applyTier();
    root.empty();
    root.addClass("tlt-root");
    root.dataset.tier = this.tier;
    const app = el("div", "tlt");
    app.appendChild(this.sidebar());
    app.appendChild(this.main());
    root.appendChild(app);
    if (this.msgsOpen) root.appendChild(this.msgsFloat());
    this.bindInputs(app);
    const work = app.querySelector(".tlt-work");
    if (work) work.scrollTop = prevScroll;
    const side = app.querySelector(".tlt-side-scroll");
    if (side) side.scrollTop = prevSide;
    if (focusKey) {
      const again = root.querySelector(`[data-focuskey="${focusKey.key}"]`);
      if (again) {
        again.focus();
        try {
          again.setSelectionRange(focusKey.start, focusKey.end);
        } catch {
        }
      }
    }
    const grid = root.querySelector(".tlt-daygrid");
    if (grid?.dataset.scrollTop) {
      grid.scrollTop = Number(grid.dataset.scrollTop) || 0;
      delete grid.dataset.scrollTop;
    }
    const wsc = root.querySelector(".tlt-wscroll");
    if (wsc?.dataset.scrollTop) {
      wsc.scrollTop = Number(wsc.dataset.scrollTop) || 0;
      delete wsc.dataset.scrollTop;
    }
    try {
      this.fitCalendarHeight();
    } catch (e) {
      console.error("TLT: \u65E5\u5386\u9AD8\u5EA6\u6821\u6B63\u5931\u8D25", e);
    }
    this.reapplyStoredScroll();
    window.setTimeout(() => {
      this.reapplyStoredScroll();
      this.applyCalendarFocus();
    }, 120);
  }
  /* ---------- 左栏 ---------- */
  /* ---------- 排序：项目 / 里程碑 / 任务各排各的 ---------- */
  sortCfg(scope) {
    const k = scope === "project" ? "sortProjects" : scope === "milestone" ? "sortMilestones" : "sortTasks";
    const cfg = this.cfg[k];
    if (!cfg || !cfg.by || !SORT_KEYS[scope].includes(cfg.by)) return { ...DEFAULT_SORT };
    return cfg;
  }
  /**
   * 通用排序：名称走中文比较；数字（进度、优先级）按数值；取不到值的一律排最后；
   * 打平时按名称兜底，免得同值的时候顺序乱跳。
   */
  sortBy(scope, items, nameOf, keyOf) {
    const { by, dir } = this.sortCfg(scope);
    if (by === "name") {
      return [...items].sort((x, y) => nameOf(x).localeCompare(nameOf(y), "zh") * dir);
    }
    return [...items].sort((x, y) => {
      const a = keyOf(x), b = keyOf(y);
      if (a === null && b === null) return nameOf(x).localeCompare(nameOf(y), "zh");
      if (a === null) return 1;
      if (b === null) return -1;
      const c = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
      return c !== 0 ? c * dir : nameOf(x).localeCompare(nameOf(y), "zh");
    });
  }
  /** 一组任务里最早/最晚的那个日期（项目、里程碑用它的任务推算） */
  edgeDate(list, pick, min) {
    const vals = list.map((t2) => (pick === "created" ? t2.created : t2.due) || "").filter(Boolean).sort();
    if (!vals.length) return null;
    return min ? vals[0] : vals[vals.length - 1];
  }
  /** 进度：已完成 ÷ 全部（0–100，没任务算 null＝排最后） */
  pctOf(list) {
    if (!list.length) return null;
    return Math.round(list.filter((t2) => t2.done).length / list.length * 100);
  }
  sortTasks(list) {
    const cfg = this.sortCfg("task");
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
    return this.sortBy("task", list, (t2) => t2.title, (t2) => cfg.by === "pri" ? t2.pri : cfg.by === "created" ? t2.created || null : null);
  }
  sortControl(scope) {
    const btn = el("button", "tlt-btn tiny tlt-sortbtn");
    const { by, dir } = this.sortCfg(scope);
    btn.textContent = t("\u6392\u5E8F\uFF1A{label} {dir}", { label: sortLabel(by), dir: dir === 1 ? "\u2191" : "\u2193" });
    btn.title = t("\u6392\u5E8F\uFF08\u53EA\u7BA1\u8FD9\u4E00\u680F\uFF09\uFF1A\u70B9\u5F00\u9009\u53E3\u5F84\uFF0C\u518D\u70B9\u540C\u4E00\u4E2A\u6362\u65B9\u5411");
    btn.dataset.sort = scope;
    btn.onclick = (ev) => {
      ev.stopPropagation();
      this.sortMenu(btn, scope);
    };
    return btn;
  }
  /** 排序菜单：三类东西的候选口径不一样（项目能按进度/截止，任务只能按名称/优先级/创建） */
  sortMenu(anchor, scope) {
    const { by, dir } = this.sortCfg(scope);
    const mark = (k) => by === k ? dir === 1 ? " \u2191" : " \u2193" : "";
    const items = SORT_KEYS[scope].map((k) => ({
      label: sortLabel(k) + mark(k),
      onClick: () => void this.pickSort(scope, k)
    }));
    items.push({ label: t("\u53CD\u5411\u6392\u5217"), onClick: () => void this.pickSort(scope, by, true) });
    popMenu(anchor, items, "right");
  }
  async pickSort(scope, by, flip = false) {
    const cur = this.sortCfg(scope);
    const next = by === cur.by && !flip ? { by, dir: cur.dir === 1 ? -1 : 1 } : { by, dir: flip ? cur.dir === 1 ? -1 : 1 : SORT_DEFAULT_DIR[by] };
    const k = scope === "project" ? "sortProjects" : scope === "milestone" ? "sortMilestones" : "sortTasks";
    this.cfg[k] = next;
    const p = this.plugin;
    try {
      await p.saveSettings?.();
    } catch {
    }
    await this.render();
  }
  sidebar(inDrawer = false) {
    const s = el("aside", inDrawer ? "tlt-side in-drawer" : "tlt-side");
    if (this.sideOff && !inDrawer) {
      s.addClass("off");
      const reopen = el("button", "tlt-fold-btn");
      const phone = this.tier === "phone";
      svgIcon(reopen, phone ? "menu" : "chev-r");
      reopen.title = phone ? t("\u6253\u5F00\u9879\u76EE\u4E0E\u5217\u8868") : t("\u5C55\u5F00\u9879\u76EE\u680F");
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
    folder.title = `${this.cfg.tasksFolder} \xB7 ${this.cfg.teamFolder}`;
    top.appendChild(folder);
    const fold = el("button", "tlt-fold-btn");
    svgIcon(fold, "chev-l");
    fold.title = t("\u6536\u8D77\u9879\u76EE\u680F");
    fold.onclick = () => {
      void this.setPanels({ sideCollapsed: true });
    };
    top.appendChild(fold);
    s.appendChild(top);
    const scroll = el("div", "tlt-side-scroll");
    const shead = el("div", "tlt-shead tlt-shead-proj");
    shead.appendChild(el("span", "tlt-shead-t", t("\u9879\u76EE \xB7 \u8FDB\u5EA6")));
    const acts = el("div", "tlt-shead-acts");
    const psort = el("button", "tlt-padd");
    svgIcon(psort, "updown", 13);
    psort.title = t("\u9879\u76EE\u6392\u5E8F\uFF1A\u540D\u79F0 / \u5B8C\u6210\u8FDB\u5EA6 / \u521B\u5EFA\u65F6\u95F4 / \u622A\u6B62\u65F6\u95F4");
    psort.dataset.sortproj = "1";
    psort.onclick = (ev) => {
      ev.stopPropagation();
      this.sidebarSortMenu(psort);
    };
    const padd = el("button", "tlt-padd");
    svgIcon(padd, "plus", 13);
    padd.title = t("\u65B0\u5EFA\u9879\u76EE");
    padd.dataset.newproj = "1";
    padd.onclick = () => newProjectFlow(this.app, this.store, () => this.render());
    acts.append(psort, padd);
    shead.appendChild(acts);
    scroll.appendChild(shead);
    const all = this.store.tasks;
    const projTasks = (name) => all.filter((t2) => t2.project === name);
    const projKey = (p2) => {
      const list2 = projTasks(p2);
      const by = this.sortCfg("project").by;
      if (by === "progress") return this.pctOf(list2);
      if (by === "created") return this.edgeDate(list2, "created", true);
      if (by === "due") return this.edgeDate(list2, "due", false);
      return null;
    };
    const projects = this.sortBy("project", this.store.projects(), (p2) => p2, projKey).sort((a, b) => Number(this.store.isPinned(b)) - Number(this.store.isPinned(a)));
    if (!projects.length) {
      const empty = el("div", "tlt-pempty");
      empty.appendChild(el("span", "", t("\u8FD8\u6CA1\u6709\u9879\u76EE")));
      const add = el("button", "tlt-btn tiny", t("\uFF0B \u65B0\u5EFA\u9879\u76EE"));
      add.dataset.newproj = "1";
      add.onclick = () => newProjectFlow(this.app, this.store, () => this.render());
      empty.appendChild(add);
      scroll.appendChild(empty);
    }
    projects.forEach((p) => {
      const list = all.filter((t2) => t2.project === p);
      const pct = list.length ? Math.round(list.filter((t2) => t2.done).length / list.length * 100) : 0;
      const pinned = this.store.isPinned(p);
      const card = el("div", "tlt-proj" + (this.proj === p ? " on" : "") + (pinned ? " pin" : ""));
      if (pinned) card.title = t("\u5DF2\u7F6E\u9876");
      card.dataset.proj = p;
      const row2 = el("div", "tlt-prow");
      const sw = el("span", "tlt-sw");
      sw.setCssProps({ "--tlt-sw": this.projColor(p) });
      const nameEl = el("span", "tlt-pname", p);
      const pdesc = this.store.projectDesc(p);
      if (pdesc) nameEl.title = pdesc;
      const edit = el("button", "tlt-pedit");
      svgIcon(edit, "pen", 12);
      edit.title = t("\u9879\u76EE\u4FE1\u606F\uFF08\u540D\u79F0 / \u63CF\u8FF0\uFF09");
      edit.dataset.projedit = p;
      row2.append(sw, nameEl, edit, el("span", "tlt-ppct", pct + "%"));
      const more = el("button", "tlt-pmore");
      svgIcon(more, "dots", 13);
      more.title = t("\u65B0\u5EFA\u91CC\u7A0B\u7891 / \u5F52\u6863\u9879\u76EE");
      more.dataset.projmenu = p;
      more.onclick = (ev) => {
        ev.stopPropagation();
        this.projectMenu(more, p);
      };
      row2.appendChild(more);
      card.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.projectMenu(card, p, { x: ev.clientX, y: ev.clientY });
      });
      const bar = el("div", "tlt-pbar");
      const fill = el("i");
      fill.style.width = pct + "%";
      bar.appendChild(fill);
      const meta = el("div", "tlt-pmeta", t("{a} \u9879\u672A\u5B8C\u6210 \xB7 {b} \u4E2A\u91CC\u7A0B\u7891\u4EFB\u52A1", { a: list.filter((t2) => !t2.done).length, b: list.filter((t2) => t2.milestone).length }));
      card.append(row2, bar, meta);
      if (pdesc) card.appendChild(el("div", "tlt-pdesc", pdesc));
      scroll.appendChild(card);
    });
    const archived = this.store.archivedProjects();
    if (archived.length) {
      const head = el("div", "tlt-shead tlt-shead-arch");
      const caret = el("span", "tlt-caret");
      const paintCaret = () => {
        caret.empty();
        svgIcon(caret, this.showArchived ? "chev-d" : "chev-r", 12);
      };
      paintCaret();
      head.append(caret, el("span", "", `${t("\u5DF2\u5F52\u6863")} \xB7 ${archived.length}`));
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
          const row2 = el("div", "tlt-prow");
          row2.append(el("span", "tlt-sw arch"), el("span", "tlt-pname", f.basename));
          const more = el("button", "tlt-pmore");
          svgIcon(more, "dots", 13);
          more.title = t("\u8FD8\u539F / \u6253\u5F00\u6587\u4EF6");
          more.onclick = (ev) => {
            ev.stopPropagation();
            this.archivedMenu(more, f);
          };
          row2.appendChild(more);
          const meta = el("div", "tlt-pmeta", `${this.cfg.tasksFolder.replace(/\/tasks$/, "")}/archive`);
          card.append(row2, meta);
          card.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            this.archivedMenu(card, f, { x: ev.clientX, y: ev.clientY });
          });
          card.addEventListener("click", (ev) => {
            if (ev.target.closest(".tlt-pmore")) return;
            this.openProjectFile(f);
          });
          listBox.appendChild(card);
        });
      }
    }
    const idea = this.store.ideas;
    const box = el("div", "tlt-ideabox");
    box.dataset.tab = "ideas";
    box.append(el("span", "", t("\u2726 \u968F\u624B\u8BB0")), el("b", "", String(idea.length)));
    const stale = idea.filter((i) => i.stage !== "\u5DF2\u7ACB\u9879" && (Date.now() - D(i.at).getTime()) / 864e5 > 14).length;
    if (stale) box.append(el("span", "tlt-stale", t("{n} \u6761\u5F85\u56DE\u770B", { n: stale })));
    scroll.appendChild(box);
    s.appendChild(scroll);
    const scope = this.proj ? all.filter((t2) => t2.project === this.proj) : all;
    const done = scope.filter((t2) => t2.done).length;
    const foot = el("div", "tlt-sfoot");
    const footLine = el("span", "", t("\u5B8C\u6210 {a}/{b}", { a: done, b: scope.length }));
    footLine.title = this.proj ? t("\u5F53\u524D\u9879\u76EE\u7684\u5B8C\u6210\u60C5\u51B5\uFF08\u70B9\u4FA7\u680F\u9876\u90E8\u7684\u9879\u76EE\u540D\u56DE\u5230\u5168\u90E8\uFF09") : t("\u5168\u90E8\u4EFB\u52A1\u7684\u5B8C\u6210\u60C5\u51B5");
    foot.appendChild(footLine);
    s.appendChild(foot);
    return s;
  }
  /* ---------- 主区 ---------- */
  main() {
    const m = el("main", "tlt-main");
    const top = el("div", "tlt-top");
    const mSide = el("button", "tlt-btn tlt-icobtn tlt-phone-only");
    mSide.dataset.drawer = "side";
    mSide.title = t("\u9879\u76EE\u4E0E\u5217\u8868");
    svgIcon(mSide, "menu", 15);
    top.appendChild(mSide);
    const crumbs = el("div", "tlt-crumbs");
    const who = this.proj ? el("b", "tlt-crumb-proj", this.proj) : el("b", "", t("\u5168\u90E8\u5DE5\u4F5C"));
    if (this.proj) {
      who.dataset.projclear = "1";
      who.title = t("\u53EA\u770B\u8FD9\u4E00\u4E2A\u9879\u76EE\uFF0C\u70B9\u51FB\u56DE\u5230\u5168\u90E8");
    }
    crumbs.appendChild(who);
    if (this.tier !== "phone") {
      crumbs.append(el("span", "tlt-sep", "/"), el("span", "", this.tabName()));
      if (this.proj) crumbs.appendChild(el("span", "tlt-hint2", t("\u5DF2\u6309\u9879\u76EE\u7B5B\u9009")));
    }
    top.appendChild(crumbs);
    top.appendChild(el("div", "tlt-spacer"));
    const search = el("div", "tlt-search");
    const input = el("input");
    input.placeholder = { today: t("\u641C\u7D22\u4EFB\u52A1 / \u8BB0\u5F55"), month: t("\u641C\u7D22\u4EFB\u52A1"), ms: t("\u641C\u7D22\u91CC\u7A0B\u7891"), staff: t("\u641C\u7D22\u4EBA\u5458"), ideas: t("\u641C\u7D22\u968F\u624B\u8BB0"), draw: "" }[this.tab] || t("\u641C\u7D22");
    input.value = this.q;
    input.dataset.search = "1";
    input.dataset.focuskey = "search";
    search.appendChild(input);
    if (this.tab === "today") {
      const hits = this.calSearchHits();
      if (hits.length || this.q.trim()) {
        const pop = el("div", "tlt-csearch");
        if (!hits.length) pop.appendChild(el("div", "tlt-csearch-empty", t("\u6CA1\u6709\u5339\u914D\u7684\u65E5\u7A0B")));
        hits.slice(0, 12).forEach((h) => {
          const row2 = el("div", "tlt-csearch-i");
          row2.setAttribute("role", "button");
          row2.tabIndex = 0;
          row2.dataset.calgoto = `${h.day}|${h.title}`;
          row2.append(
            el("span", "tlt-csearch-n", h.title),
            // 第一行：任务名
            el(
              "span",
              "tlt-csearch-m",
              // 第二行：日期 · 时间（灰、小）
              `${h.day.slice(5)} \xB7 ${h.st ? `${h.st}${h.en ? "\u2013" + h.en : ""}` : t("\u5168\u5929")}`
            )
          );
          pop.appendChild(row2);
        });
        if (hits.length > 12) pop.appendChild(el("div", "tlt-csearch-empty", t("\u8FD8\u6709 {n} \u6761\uFF0C\u518D\u6253\u51E0\u4E2A\u5B57\u7F29\u5C0F\u8303\u56F4", { n: hits.length - 12 })));
        search.appendChild(pop);
      }
    }
    top.appendChild(search);
    const starBtn = el("button", "tlt-btn tlt-icobtn tlt-phone-only");
    starBtn.dataset.star = "1";
    starBtn.title = t("\u661F\u56FE");
    svgIcon(starBtn, "spark", 14);
    top.appendChild(starBtn);
    const mRail = el("button", "tlt-btn tlt-icobtn tlt-msgs-entry" + (this.msgsOpen ? " on" : ""));
    mRail.dataset.msgs = "1";
    mRail.title = t("\u6D88\u606F");
    mRail.setAttribute("aria-label", t("\u6D88\u606F"));
    svgIcon(mRail, "inbox", 15);
    top.appendChild(mRail);
    const panelBtn = el("button", "tlt-btn tlt-icobtn");
    panelBtn.title = t("TLT \u6982\u89C8\u9762\u677F\uFF08\u53F3\u4FA7\u680F\uFF09");
    panelBtn.dataset.panelopen = "1";
    panelBtn.setAttribute("aria-label", t("TLT \u6982\u89C8\u9762\u677F\uFF08\u53F3\u4FA7\u680F\uFF09"));
    panelBtn.appendChild(panelIcon());
    const theme = el("button", "tlt-btn tlt-theme-btn", this.plugin.isLight() ? "\u263E" : "\u2600");
    theme.dataset.tltTheme = "1";
    theme.title = t("\u5207\u6362\u660E\u6697");
    theme.onclick = (ev) => {
      ev.stopPropagation();
      this.plugin.toggleTheme();
    };
    const add = el("button", "tlt-btn pri lg tlt-newbtn", t("\uFF0B \u65B0\u5EFA"));
    add.dataset.newtask = "1";
    top.append(panelBtn, theme, add);
    m.appendChild(top);
    const tabs = el("div", "tlt-tabs");
    const badgeN = this.store.settings.taskBadge === false ? 0 : this.dueBadgeCount();
    [["today", t("\u65E5\u5386")], ["ms", t("\u91CC\u7A0B\u7891")], ["month", t("\u4EFB\u52A1")], ["staff", t("\u4EBA\u5458")], ["ideas", t("\u968F\u624B\u8BB0")], ["draw", t("\u968F\u624B\u753B")]].forEach(([k, label]) => {
      const b = el("button", "tlt-tab" + (this.tab === k ? " on" : ""), t(label));
      b.dataset.tab = k;
      if (k === "month" && badgeN > 0) {
        const n = el("i", "tlt-tabnum", badgeN > 99 ? "99+" : String(badgeN));
        n.title = t("\u4ECA\u5929\u5230\u671F + \u903E\u671F\uFF1A{n} \u6761", { n: badgeN });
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
    if (this.tab === "staff") work.appendChild(this.paneStaff());
    if (this.tab === "ideas") work.appendChild(this.paneIdeas());
    if (this.tab === "ms") work.appendChild(this.paneMilestones());
    if (this.tab === "draw") work.appendChild(this.paneDraw());
    m.appendChild(work);
    return m;
  }
  tabName() {
    const names = { today: t("\u65E5\u5386"), month: t("\u4EFB\u52A1"), ms: t("\u91CC\u7A0B\u7891"), staff: t("\u4EBA\u5458"), ideas: t("\u968F\u624B\u8BB0"), draw: t("\u968F\u624B\u753B") };
    return names[this.tab] ? t(names[this.tab]) : "";
  }
  /* ---------- 日历 ---------- */
  /** 项目色：与侧栏色块、星图扇形保持一致 */
  projColor(name) {
    const list = this.store.projects();
    const i = list.indexOf(name);
    return PROJ_COLORS[(i < 0 ? 0 : i) % PROJ_COLORS.length];
  }
  tasksForDay(k) {
    return this.store.tasks.filter((t2) => !this.proj || t2.project === this.proj).filter((t2) => t2.due === k || t2.start && t2.due && t2.start <= k && t2.due >= k);
  }
  paneToday() {
    const p = el("div", "tlt-pane");
    const sel = this.viewDate;
    const strip = el("div", "tlt-strip");
    for (let i = -3; i <= 3; i++) {
      const k = addDays(sel, i);
      const cell = el("div", "tlt-ds" + (k === sel ? " sel" : "") + (k === todayISO() ? " today" : ""));
      cell.dataset.day = k;
      cell.append(el("span", "tlt-dw", weekday2(D(k).getDay())), el("span", "tlt-dn", String(D(k).getDate())));
      const b = el("span", "tlt-db" + (this.tasksForDay(k).length ? " on" : ""));
      cell.appendChild(b);
      strip.appendChild(cell);
    }
    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());
    p.appendChild(strip);
    const wrap = el("div", "tlt-daywrap");
    const grid = el("div", "tlt-daygrid");
    grid.dataset.slotgrid = "1";
    grid.addEventListener("scroll", () => {
      if (grid.scrollTop <= 4) return;
      this.dayScroll = { day: this.viewDate, top: grid.scrollTop };
    }, { passive: true });
    const inner = el("div", "tlt-dayinner");
    inner.style.height = `${(DAY_TO - DAY_FROM) / 60 * HOUR_PX}px`;
    for (let mnt = DAY_FROM; mnt < DAY_TO; mnt += 60) {
      const h = el("div", "tlt-hour");
      h.style.top = `${(mnt - DAY_FROM) / 60 * HOUR_PX}px`;
      h.appendChild(el("span", "", minToHHMM(mnt)));
      inner.appendChild(h);
    }
    const logs = this.logsOn(sel);
    const plans = this.store.tasks.filter((t2) => t2.st && dayOfBlock(t2) === sel).map((t2) => {
      const a = hhmmToMin(t2.st) || DAY_FROM;
      const b = hhmmToMin(t2.en) || a + 60;
      return {
        kind: "plan",
        id: t2.id,
        item: t2,
        title: t2.title,
        a,
        b,
        meta: `${t2.st}\u2013${t2.en} \xB7 ${t2.done ? t("\u5DF2\u5B8C\u6210") : t("\u8BA1\u5212")}${t2.wl ? " \xB7 " + t2.wl + "%" : ""}`,
        done: t2.done
      };
    });
    const tEvents = [];
    const recs = [];
    logs.forEach((l) => {
      const a = hhmmToMin(l.st) || DAY_FROM;
      const b = hhmmToMin(l.en) || a + 30;
      if (l.taskFile) {
        const t2 = this.store.taskForEvent(l);
        if (t2) {
          const missed = t2.done && !!t2.doneAt && t2.doneAt > l.due;
          tEvents.push({
            kind: "tevent",
            id: l.id,
            item: l,
            task: t2,
            title: l.title,
            a,
            b,
            meta: `${l.st}\u2013${l.en} \xB7 ${t2.done ? missed ? t("\u672A\u6309\u671F\u5B8C\u6210") : t("\u5DF2\u5B8C\u6210") : t("\u8BA1\u5212")}${t2.project ? " \xB7 " + t2.project : ""}`,
            done: t2.done,
            missed
          });
          return;
        }
      }
      recs.push({
        kind: "log",
        id: l.id,
        item: l,
        title: l.title,
        a,
        b,
        meta: `${l.st}\u2013${l.en} \xB7 ${t("\u8BB0\u5F55")}${l.project ? " \xB7 " + l.project : ""}`,
        done: false
      });
    });
    const all = [...plans, ...tEvents, ...recs].sort((x, y) => x.a - y.a || x.b - y.b);
    const lay = this.laneLayout(all.map((x) => ({ a: x.a, b: x.b })));
    const usedHues = /* @__PURE__ */ new Set();
    all.forEach((x, i) => {
      const { lane, lanes } = lay[i];
      const blk = el("div", `tlt-blk ${x.kind === "tevent" ? "plan tevent" : x.kind}` + (x.done ? " done" : "") + (x.kind === "tevent" && x.missed ? " missed" : ""));
      if (x.kind === "plan") blk.dataset.task = x.id;
      else blk.dataset.log = x.id;
      blk.style.top = `${(x.a - DAY_FROM) / 60 * HOUR_PX}px`;
      blk.style.height = `${Math.max(26, (x.b - x.a) / 60 * HOUR_PX)}px`;
      if (lanes > 1) {
        blk.style.left = `calc(${GUTTER}px + (100% - ${GUTTER + RIGHT_PAD}px) * ${(lane / lanes).toFixed(4)})`;
        blk.style.width = `calc((100% - ${GUTTER + RIGHT_PAD}px) / ${lanes} - 4px)`;
        blk.classList.add("tlt-blk-lane");
        if (lanes >= 3) blk.classList.add("tlt-blk-narrow");
      }
      blk.style.setProperty("--hue", this.hueFor(x.id, usedHues));
      blk.title = `${x.title}
${x.meta}`;
      const c = el("div", "tlt-blk-c");
      const hpx = (x.b - x.a) / 60 * HOUR_PX;
      if (hpx < 34) c.addClass("tlt-blk-short");
      else if (hpx < 56) c.addClass("tlt-blk-tight");
      const titleEl = el("div", "tlt-blk-t", x.title);
      const srcTask = x.kind === "tevent" && x.task ? x.task : x.item;
      const noteText = srcTask.note || "";
      if (noteText) {
        const pen = el("span", "tlt-blk-note", "\u270E");
        const day = x.kind === "tevent" ? x.item.due || "" : x.item.plan || "";
        const dayNote = day ? noteEntryText(noteText, day).trim() : "";
        pen.title = dayNote || noteGeneralText(noteText).split("\n")[0] || noteText.split("\n")[0];
        titleEl.appendChild(pen);
      }
      c.append(titleEl, el("div", "tlt-blk-m", x.meta));
      blk.appendChild(c);
      this.wireDrag(blk, c, {
        kind: x.kind,
        id: x.id,
        a: x.a,
        b: x.b,
        onMenu: (at) => this.blockMenu(x.kind, x.item, at)
      });
      inner.appendChild(blk);
    });
    if (sel === todayISO()) {
      const now = /* @__PURE__ */ new Date();
      const nm = now.getHours() * 60 + now.getMinutes();
      if (nm > DAY_FROM && nm < DAY_TO) {
        const line = el("div", "tlt-now");
        line.style.top = `${(nm - DAY_FROM) / 60 * HOUR_PX}px`;
        line.appendChild(el("b", "", t("\u73B0\u5728 {t}", { t: minToHHMM(nm) })));
        inner.appendChild(line);
      }
    }
    grid.appendChild(inner);
    wrap.appendChild(grid);
    const side = el("div", "tlt-dayside");
    const allUns = this.unscheduled(sel);
    const CAP = 10;
    const expanded = this.unsMoreFor === sel;
    const uns = expanded ? allUns : allUns.slice(0, CAP);
    const b1 = el("div", "tlt-box");
    const h1 = el("div", "tlt-box-h");
    h1.append(el("span", "", t("\u8FD9\u5929\u8981\u505A\u7684")), el("span", "tlt-hint2", t("\u70B9\u4E00\u4E0B\u6392\u8FDB\u65F6\u95F4\u8868")));
    b1.appendChild(h1);
    const st = this.store.settings;
    const me = (st.whoAmI ?? "").trim();
    const bar = el("div", "tlt-box-filters");
    [["all", t("\u5168\u90E8")], ["work", t("\u5DE5\u4F5C")], ["personal", t("\u4E2A\u4EBA")]].forEach(([k, label]) => {
      const b = el("button", "tlt-mini" + ((st.dayScope ?? "all") === k ? " on" : ""), label);
      b.dataset.dayscope = k;
      bar.appendChild(b);
    });
    if (me) {
      bar.appendChild(el("span", "tlt-box-sep"));
      const mineOn = (st.dayWho ?? "me") === "me";
      const b = el("button", "tlt-mini" + (mineOn ? " on" : ""), t("\u6211\u7684"));
      b.dataset.daywho = mineOn ? "all" : "me";
      b.title = mineOn ? t("\u53EA\u770B\u6211\u540D\u4E0B\u7684\uFF0C\u70B9\u4E00\u4E0B\u770B\u5168\u90E8") : t("\u770B\u5168\u90E8\uFF0C\u70B9\u4E00\u4E0B\u53EA\u770B\u6211\u540D\u4E0B\u7684");
      bar.appendChild(b);
    }
    if (allUns.length && allUns.length !== uns.length) {
      const hint = el("span", "tlt-box-more", t("\u5DF2\u9690\u85CF {n} \u6761", { n: allUns.length - uns.length }));
      hint.title = t("\u5171 {n} \u6761\uFF0C\u8D85\u51FA\u7684\u6298\u53E0\u8D77\u6765\u4E86", { n: allUns.length });
      bar.appendChild(hint);
    }
    b1.appendChild(bar);
    if (allUns.length) {
      const chips = el("div", "tlt-chips");
      uns.forEach((t2) => {
        const c = el("span", "tlt-chipq");
        c.dataset.sched = t2.id;
        c.textContent = `${t2.title}${t2.wl ? " \xB7 " + t2.wl + "%" : ""}`;
        const lateDays = t2.due ? -dayDiff(todayISO(), t2.due) : 0;
        if (lateDays > 0) c.appendChild(el("span", "tlt-chip-late", " \xB7 " + t("\u903E\u671F {n} \u5929", { n: lateDays })));
        c.title = `${t2.title}${stateLabel(t2) ? " \xB7 " + stateLabel(t2) : ""}`;
        const sb = stateBarOf(t2);
        if (sb) c.insertBefore(sb, c.firstChild);
        chips.appendChild(c);
      });
      b1.appendChild(chips);
      if (allUns.length > CAP) {
        const more = el("button", "tlt-box-morebtn");
        more.dataset.unsmore = "1";
        more.textContent = expanded ? t("\u6536\u8D77") : t("\u8FD8\u6709 {n} \u6761\u2026", { n: allUns.length - CAP });
        b1.appendChild(more);
      }
    } else b1.appendChild(el("div", "tlt-empty", t("\u90FD\u6392\u4E0A\u4E86")));
    side.appendChild(b1);
    const plan = plans.length + tEvents.length;
    const b2 = el("div", "tlt-box");
    b2.appendChild(el("div", "tlt-box-h", t("\u8FD9\u5929 \xB7 \u8BA1\u5212\u4E0E\u5B9E\u9645")));
    [[t("\u8BA1\u5212"), plan], [t("\u8BB0\u5F55"), logs.length]].forEach(([n, v]) => {
      const r = el("div", "tlt-sum");
      r.append(el("span", "tlt-sum-n", String(n)));
      const bar2 = el("span", "tlt-sum-b");
      const fill = el("i");
      fill.style.width = `${Math.min(100, Number(v) / 6 * 100)}%`;
      bar2.appendChild(fill);
      r.append(bar2, el("span", "tlt-sum-v", t("{n} \u6761", { n: v })));
      b2.appendChild(r);
    });
    side.appendChild(b2);
    wrap.appendChild(side);
    p.appendChild(wrap);
    const jump = this.scrollToMin;
    this.scrollToMin = null;
    const d0 = /* @__PURE__ */ new Date();
    const nowMin = d0.getHours() * 60 + d0.getMinutes();
    this.renderedDay = sel;
    if (jump !== null) {
      this.focusPending = jump;
      this.focusTop = false;
    } else if (this.dayScroll && this.dayScroll.day === sel && this.dayScroll.top > 4) {
      grid.dataset.scrollTop = String(Math.max(0, this.dayScroll.top));
      this.focusPending = null;
    } else {
      const today = sel === todayISO();
      this.focusPending = today ? nowMin : 8 * 60;
      this.focusTop = !today;
    }
    return p;
  }
  logsOn(k) {
    return this.store.logs.filter((l) => l.due === k).sort((a, b) => (hhmmToMin(a.st) || 0) - (hhmmToMin(b.st) || 0));
  }
  /**
   * 「这天要做的」候选：当天截止的 + （span 模式下）已经开展中的。
   * 过滤口径（用户在 0.9.97 定的）：
   *  · 人员：设了「我是谁」且选了「我的」→ **只认显式 owner**（未分派的不算我的）；
   *  · 归属：默认「工作 + 个人」都看（这是"我一整天"的工作台，不是纯工作台），可在框头切；
   *  · 近期：span 模式下 📅 超过「这天 + N 天」的不进来（N 默认 7，可在设置里改，0=不设）；
   * 排序：今天截止/已逾期 → 📅 近 → 优先级高 → 🛫 近。
   */
  unscheduled(k) {
    const st = this.store.settings;
    const span = st.dayTaskScope === "span";
    const me = (st.whoAmI ?? "").trim();
    const who = st.dayWho ?? "me";
    const scope = st.dayScope ?? "all";
    const days = Number(st.recentDays ?? 7);
    const limit = days > 0 ? addDays(k, days) : "";
    const inScope = (t2) => scope === "all" ? true : scope === "personal" ? isPersonal(t2) : !isPersonal(t2);
    const mineOnly = !!me && who === "me";
    const rank = (t2) => t2.due === k ? 0 : t2.due && t2.due < k ? 1 : 2;
    return this.store.tasks.filter((t2) => {
      if (t2.done) return false;
      if (t2.st && dayOfBlock(t2) === k) return false;
      if (this.store.logs.some((l) => l.due === k && l.taskFile === t2.file && l.title === t2.title)) return false;
      if (!inScope(t2)) return false;
      if (mineOnly && !t2.owners.includes(me)) return false;
      const startedByK = !!t2.start && t2.start <= k;
      const withinWindow = (d) => !limit || d <= limit;
      const dueOk = !!t2.due && t2.due <= k || span && !!t2.due && startedByK || span && !!t2.due && !!t2.start && !startedByK && withinWindow(t2.due);
      if (!dueOk) return false;
      return true;
    }).sort((a, b) => rank(a) - rank(b) || (a.due || "9999").localeCompare(b.due || "9999") || b.pri - a.pri || (a.start || "9999").localeCompare(b.start || "9999") || a.title.localeCompare(b.title));
  }
  rhythm() {
    const wrap = el("div", "tlt-rhythm");
    const days = [];
    for (let i = -3; i <= 17; i++) days.push(addDays(todayISO(), i));
    const load = (k) => this.store.tasks.filter((t2) => t2.due && t2.start ? t2.start <= k && t2.due >= k : t2.due === k).length;
    const max = Math.max(1, ...days.map(load));
    const dueN = this.store.tasks.filter((t2) => !t2.done && t2.due && t2.due >= todayISO() && t2.due <= days[days.length - 1]).length;
    const msN = this.store.milestones().filter((m) => m.tasks.some((t2) => t2.due && t2.due >= todayISO())).length;
    let busy = days[0], bn = -1;
    days.forEach((k) => {
      const n = load(k);
      if (n > bn) {
        bn = n;
        busy = k;
      }
    });
    const head = el("div", "tlt-rhythm-h");
    head.append(el("span", "tlt-rhythm-t", t("\u8282\u594F \xB7 21 \u5929")));
    head.appendChild(el("span", "tlt-rhythm-s", t("{a} \u4E2A\u5230\u671F \xB7 {b} \u4E2A\u91CC\u7A0B\u7891 \xB7 \u6700\u6324 {c}\uFF08{d} \u4EF6\uFF09", { a: dueN, b: msN, c: `${D(busy).getMonth() + 1}/${D(busy).getDate()}`, d: bn })));
    head.appendChild(el("span", "tlt-spacer"));
    const seg2 = el("div", "tlt-seg tlt-rhythm-seg");
    [["bars", t("\u6761\u5E26")], ["star", t("\u661F\u56FE")], ["lanes", t("\u6CF3\u9053")]].forEach(([k, t2]) => {
      const b = el("button", "tlt-seg-b" + (this.rhythmView === k ? " on" : ""), t2);
      b.dataset.rhythm = k;
      seg2.appendChild(b);
    });
    head.appendChild(seg2);
    wrap.appendChild(head);
    if (this.rhythmView === "star") {
      wrap.appendChild(this.starMap());
      return wrap;
    }
    if (this.rhythmView === "lanes") {
      wrap.appendChild(this.laneChart());
      return wrap;
    }
    const mini = el("div", "tlt-mini");
    days.forEach((k) => {
      const n = load(k);
      const c = el("span", "tlt-mini-cell" + (k === todayISO() ? " today" : ""));
      c.dataset.day = k;
      const i = el("i");
      i.style.height = `${n ? 6 + Math.round(n / max * 22) : 3}px`;
      i.style.opacity = String(n ? 0.35 + Math.min(0.55, n * 0.13) : 0.08);
      c.appendChild(i);
      c.title = t("{k} \xB7 {n} \u4EF6", { k, n });
      mini.appendChild(c);
    });
    wrap.appendChild(mini);
    return wrap;
  }
  /** 极坐标时间线：半径=时间，扇区=项目，连线=同一个人 */
  /**
   * 泳道图：纵轴＝项目（一条泳道一个项目），横轴＝天（一天一格）。
   * 每个任务一根小条：左端＝开始日（没写就用创建日），右端＝截止日（没写就一个小点）。
   * 颜色：进行中＝主色、逾期＝橙、已完成＝灰。点一下开任务详情。
   */
  laneChart() {
    const box = el("div", "tlt-lanes");
    const dayMs = 864e5;
    const asMs = (k) => k ? D(k).getTime() : NaN;
    const tasks = this.store.tasks.filter((t2) => t2.kind === "task" && (t2.start || t2.created || t2.due));
    const pts = [];
    tasks.forEach((t2) => [t2.start, t2.created, t2.due].forEach((k) => {
      const v = asMs(k);
      if (!Number.isNaN(v)) pts.push(v);
    }));
    if (!pts.length) {
      box.appendChild(el("div", "tlt-hint", t("\u8FD8\u6CA1\u6709\u5E26\u65E5\u671F\u7684\u4EFB\u52A1\uFF1A\u7ED9\u4EFB\u52A1\u5199\u4E0A \u{1F6EB}\uFF08\u5F00\u59CB\uFF09/ \u{1F4C5}\uFF08\u622A\u6B62\uFF09\u5C31\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\u3002")));
      return box;
    }
    const today = todayISO();
    let from = asMs(today) - 28 * dayMs;
    let to = asMs(today) + 70 * dayMs;
    const inWin = (t2) => {
      const v = [t2.start, t2.created, t2.due].map((k) => k ? D(k).getTime() : NaN).filter((n) => !Number.isNaN(n));
      return v.some((n) => n >= from && n <= to);
    };
    if (!tasks.some(inWin)) {
      const pad = 3 * dayMs;
      from = Math.min(...pts) - pad;
      to = Math.min(Math.max(...pts) + pad, from + 120 * dayMs);
    }
    const span = Math.max(1, Math.round((to - from) / dayMs));
    const pos = (v) => (v - from) / (span * dayMs) * 100;
    const byProj = /* @__PURE__ */ new Map();
    tasks.forEach((t2) => {
      const k = t2.project || t("\u672A\u5F52\u9879\u76EE");
      const arr = byProj.get(k);
      if (arr) arr.push(t2);
      else byProj.set(k, [t2]);
    });
    const rows = Array.from(byProj.entries()).sort((x, y) => y[1].length - x[1].length);
    const ticks = el("div", "tlt-lane-ticks");
    ticks.appendChild(el("span", "tlt-lane-gut"));
    const track = el("div", "tlt-lane-track");
    let cur = D(new Date(from).toISOString().slice(0, 10));
    cur = new Date(cur.getFullYear(), cur.getMonth(), 1);
    const end = new Date(to);
    while (cur.getTime() <= end.getTime()) {
      const x = pos(cur.getTime());
      if (x >= 0 && x <= 100) {
        const t2 = el("span", "tlt-lane-tick");
        t2.setCssProps({ left: `${x}%` });
        t2.textContent = `${cur.getMonth() + 1}\u6708`;
        track.appendChild(t2);
      }
      cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    }
    const nowX = pos(asMs(todayISO()));
    if (nowX >= 0 && nowX <= 100) {
      const n = el("span", "tlt-lane-today");
      n.setCssProps({ left: `${nowX}%` });
      n.title = t("\u4ECA\u5929");
      track.appendChild(n);
    }
    ticks.appendChild(track);
    box.appendChild(ticks);
    const body = el("div", "tlt-lane-body");
    rows.forEach(([proj, list]) => {
      const row2 = el("div", "tlt-lane");
      const name = el("div", "tlt-lane-n");
      name.appendChild(el("span", "tlt-lane-pn", proj));
      name.appendChild(el("span", "tlt-lane-pc", String(list.length)));
      const lane = el("div", "tlt-lane-track");
      list.slice().sort((a2, b2) => String(a2.start || a2.created || a2.due).localeCompare(String(b2.start || b2.created || b2.due))).forEach((t2) => {
        const sMs = asMs(t2.start || t2.created || t2.due);
        const eMs = asMs(t2.due);
        const a = Number.isNaN(sMs) ? Number.isNaN(eMs) ? from : eMs : sMs;
        const b = Number.isNaN(eMs) ? a : Math.max(a, eMs);
        const left = pos(a);
        const width = Math.max(0.7, pos(b + dayMs) - left);
        if (left > 100 || left + width < 0) return;
        const onlyDue = !t2.start;
        const bar = el("span", "tlt-lane-b" + (t2.done ? " done" : "") + (!t2.due && !t2.done ? " open" : "") + (onlyDue ? " dot" : "") + (t2.due && t2.due < todayISO() && !t2.done ? " late" : ""));
        bar.setCssProps({ left: `${Math.max(0, left + (onlyDue ? width / 2 : 0))}%`, width: `${Math.min(100 - Math.max(0, left), width)}%` });
        bar.dataset.task = t2.id;
        bar.title = onlyDue ? `${t2.title}
${t("\u53EA\u6709\u622A\u6B62\u65E5")}\uFF1A${t2.due}
${t("\u5199\u4E2A \u{1F6EB} \u5F00\u59CB\u65E5\u5C31\u753B\u6210\u8DE8\u5929\u7684\u6761")}` : `${t2.title}
${t2.start} \u2192 ${t2.due || t("\u65E0\u622A\u6B62")}`;
        lane.appendChild(bar);
      });
      const nowMk = el("span", "tlt-lane-today soft");
      nowMk.setCssProps({ left: `${Math.max(0, Math.min(100, nowX))}%` });
      lane.appendChild(nowMk);
      row2.append(name, lane);
      body.appendChild(row2);
    });
    box.appendChild(body);
    box.appendChild(el("div", "tlt-lane-foot", t("\u7EB5\u8F74\uFF1D\u9879\u76EE\uFF0C\u6A2A\u8F74\uFF1D\u5929\uFF1B\u5B9E\u7EBF\u957F\u6761\uFF1D\u8DE8\u5929\u4EFB\u52A1\uFF08\u{1F6EB} \u5F00\u59CB\u65E5 \u2192 \u{1F4C5} \u622A\u6B62\u65E5\uFF09\uFF0C\u5706\u70B9\uFF1D\u53EA\u5199\u4E86\u622A\u6B62\u65E5\u7684\u4EFB\u52A1\uFF1B\u70B9\u4E00\u4E0B\u5F00\u4EFB\u52A1\u8BE6\u60C5\u3002\u7A97\u53E3\uFF1D\u4ECA\u5929\u524D\u540E {a} \u5929\u3002", { a: span })));
    return box;
  }
  starMap() {
    const box = el("div", "tlt-star-box");
    const wrap = el("div", "tlt-star-wrap");
    const svg = createSvg("svg");
    svg.setAttribute("class", "tlt-star");
    svg.setAttribute("viewBox", "0 0 560 240");
    const redraw = () => {
      setSvgMarkup(svg, this.starBody(560, 240));
    };
    redraw();
    wrap.appendChild(svg);
    box.appendChild(wrap);
    const legend = el("div", "tlt-star-legend");
    const item = (mark, text) => {
      const r = el("div", "tlt-lg");
      const i = el("i", mark);
      r.append(i, el("span", "", text));
      legend.appendChild(r);
    };
    item("dot", t("\u4EFB\u52A1\uFF1A\u672A\u5B8C\u6210"));
    item("dot done", t("\u4EFB\u52A1\uFF1A\u5DF2\u5B8C\u6210"));
    item("dia", t("\u91CC\u7A0B\u7891"));
    item("line", t("\u540C\u4E00\u4E2A\u4EBA"));
    item("ring", t("\u534A\u5F84\uFF1D\u65F6\u95F4\uFF0C\u4E00\u5708 7 \u5929"));
    legend.appendChild(el("div", "tlt-lg-sec", t("\u5185\u5708\u662F\u4ECA\u5929\uFF1B\u6247\u533A\uFF1D\u9879\u76EE\uFF1B\u6EDA\u8F6E\u7F29\u653E\u3001\u62D6\u52A8\u5E73\u79FB")));
    box.appendChild(legend);
    box.addEventListener("wheel", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = this.starZoom * (e.deltaY < 0 ? 1.12 : 0.89);
      this.starZoom = Math.max(0.6, Math.min(2.6, next));
      redraw();
    }, { passive: false });
    const pts = /* @__PURE__ */ new Map();
    let pinchStart = 0, pinchZoom = 1, pinching = false;
    const dist2 = () => {
      const v = Array.from(pts.values());
      return v.length < 2 ? 0 : Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
    };
    box.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch") return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        pinching = true;
        pinchStart = dist2();
        pinchZoom = this.starZoom;
      }
    }, true);
    box.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinching && pinchStart > 8) {
        this.starZoom = Math.max(0.6, Math.min(2.6, pinchZoom * (dist2() / pinchStart)));
        redraw();
      }
    }, true);
    const endPt = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) {
        pinching = false;
        pinchStart = 0;
      }
    };
    box.addEventListener("pointerup", endPt, true);
    box.addEventListener("pointercancel", endPt, true);
    let dragging = false, sx = 0, sy = 0, px = 0, py = 0;
    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest("[data-peek],[data-mspeek]")) return;
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      px = this.starPan.x;
      py = this.starPan.y;
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      if (pinching) return;
      if (!dragging) return;
      this.starPan = { x: px + (e.clientX - sx), y: py + (e.clientY - sy) };
      redraw();
    });
    svg.addEventListener("pointerup", () => {
      dragging = false;
    });
    svg.addEventListener("pointercancel", () => {
      dragging = false;
    });
    return box;
  }
  /** 星图的 SVG 内容（随缩放/平移变化） */
  starBody(W, H) {
    const cx = W / 2 + this.starPan.x, cy = H / 2 + this.starPan.y;
    const r0 = 30 * this.starZoom, R = 76 * this.starZoom;
    const FROM = -3, TO = 21;
    const tasks = this.store.tasks.filter((t2) => t2.due);
    const projects = Array.from(new Set(tasks.map((t2) => t2.project))).sort((a, b) => Number(this.store.isPinned(b)) - Number(this.store.isPinned(a)));
    const span = 360 / Math.max(1, projects.length);
    const at = (d) => {
      const diff = Math.round((D(d).getTime() - D(todayISO()).getTime()) / 864e5);
      const f = Math.max(0, Math.min(1, (diff - FROM) / (TO - FROM)));
      return r0 + f * (R - r0);
    };
    const pos = {};
    const byP = {};
    tasks.forEach((t2) => {
      if (t2.due) (byP[t2.project] = byP[t2.project] || []).push(t2);
    });
    let body = "";
    const boxes = [];
    projects.forEach((p, i) => {
      const a0 = (-90 + i * span) * Math.PI / 180;
      const a1 = (-90 + (i + 1) * span) * Math.PI / 180;
      const rr = R + 10;
      const x0 = cx + Math.cos(a0) * rr, y0 = cy + Math.sin(a0) * rr;
      const x1 = cx + Math.cos(a1) * rr, y1 = cy + Math.sin(a1) * rr;
      const list = byP[p] || [];
      const open = list.filter((t2) => !t2.done).length;
      body += `<path class="tlt-wedge" data-proj="${escapeXml2(p)}" d="M${cx.toFixed(1)} ${cy.toFixed(1)} L${x0.toFixed(1)} ${y0.toFixed(1)} A${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z" fill="${this.projColor(p)}" opacity=".1"><title>${escapeXml2(p)} \xB7 ${t("\u672A\u5B8C\u6210")} ${open} / ${t("\u5171")} ${list.length}</title></path>`;
    });
    [0, 7, 14, 21].forEach((d) => {
      const r = r0 + d / 21 * (R - r0);
      body += `<circle class="tlt-ring" cx="${cx}" cy="${cy}" r="${r.toFixed(1)}"/>`;
      body += `<text class="tlt-rlab" x="${(cx + 3).toFixed(1)}" y="${(cy - r + 9).toFixed(1)}">${d === 0 ? t("\u4ECA\u5929") : "+" + d + " " + t("\u5929")}</text>`;
    });
    projects.forEach((p, i) => {
      const a = (-90 + i * span) * Math.PI / 180;
      body += `<line class="tlt-spoke" x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * (R + 8)).toFixed(1)}" y2="${(cy + Math.sin(a) * (R + 8)).toFixed(1)}"/>`;
    });
    const maxLen = projects.length > 12 ? 10 : projects.length > 8 ? 14 : 18;
    const labelOrder = projects.map((p, i) => i).sort((a, b) => (byP[projects[b]] || []).length - (byP[projects[a]] || []).length);
    labelOrder.forEach((i) => {
      const p = projects[i];
      const am = (-90 + (i + 0.5) * span) * Math.PI / 180;
      const anchor = Math.abs(Math.cos(am)) < 0.3 ? "middle" : Math.cos(am) > 0 ? "start" : "end";
      const chars = Array.from(p);
      const label = chars.length > maxLen ? chars.slice(0, maxLen - 1).join("") + "\u2026" : p;
      const w = labelWidth(label);
      for (const ring of [R + 16, R + 34]) {
        const lx = cx + Math.cos(am) * ring, ly = cy + Math.sin(am) * ring;
        const x0 = anchor === "end" ? lx - w : anchor === "middle" ? lx - w / 2 : lx;
        const box = { x0: x0 - 3, x1: x0 + w + 3, y0: ly - 11, y1: ly + 5 };
        if (boxes.some((b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1))) continue;
        boxes.push(box);
        body += `<text class="tlt-plab" data-proj="${escapeXml2(p)}" x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="${anchor}" fill="${this.projColor(p)}">${escapeXml2(label)}<title>${escapeXml2(p)}</title></text>`;
        break;
      }
    });
    projects.forEach((p, i) => {
      const list = (byP[p] || []).slice().sort((a, b) => (a.due || "").localeCompare(b.due || ""));
      list.forEach((t2, j) => {
        const base = -90 + i * span;
        const off = list.length > 1 ? (j / (list.length - 1) - 0.5) * span * 0.62 : 0;
        const a = (base + off) * Math.PI / 180;
        const r = at(t2.due);
        pos[t2.id] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      });
    });
    const owners = Array.from(new Set(tasks.flatMap((t2) => t2.owners)));
    owners.forEach((o) => {
      const list = tasks.filter((t2) => t2.owners.includes(o) && t2.due).sort((a, b) => (a.due || "").localeCompare(b.due || ""));
      if (list.length < 2) return;
      for (let i = 0; i < list.length - 1; i++) {
        const a = pos[list[i].id], b2 = pos[list[i + 1].id];
        if (!a || !b2) continue;
        body += `<path class="tlt-plink" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b2[0].toFixed(1)} ${b2[1].toFixed(1)}"/>`;
      }
    });
    tasks.forEach((t2) => {
      const p = pos[t2.id];
      if (!p) return;
      const r = (2.2 + Math.min(3, (t2.est || 0) * 0.4)) * Math.max(0.85, this.starZoom);
      body += `<g class="tlt-node-g" data-peek="${t2.id}">
        <circle class="tlt-hit" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(r + 7).toFixed(1)}"/>
        <circle class="tlt-node" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r.toFixed(1)}"
          fill="${t2.done ? "var(--tlt-ink4)" : "var(--tlt-acc)"}" opacity="${t2.done ? 0.45 : 0.9}"/>
        <title>${escapeXml2(t2.title)}</title></g>`;
    });
    this.store.milestones().forEach((m) => {
      const dues = m.tasks.map((t2) => t2.due).filter((d) => !!d).sort();
      if (!dues.length) return;
      const i = projects.indexOf(m.project);
      if (i < 0) return;
      const a = (-90 + i * span) * Math.PI / 180;
      const r = at(dues[dues.length - 1]);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      body += `<g class="tlt-ms-g" data-mspeek="${escapeXml2(m.project)}::${escapeXml2(m.name)}">
        <rect class="tlt-hit" x="${(x - 8).toFixed(1)}" y="${(y - 8).toFixed(1)}" width="16" height="16"/>
        <rect class="tlt-ms-dia" x="${(x - 3.2).toFixed(1)}" y="${(y - 3.2).toFixed(1)}" width="6.4" height="6.4"
          transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>
        <title>${escapeXml2(m.name)}</title></g>`;
    });
    return body;
  }
  /* ---------- 本月 ---------- */
  qChip(host) {
    if (!this.q) return;
    const chip = el("button", "tlt-qchip", t("\u641C\u7D22\uFF1A{q} \u2715", { q: this.q }));
    chip.dataset.qclear = "1";
    chip.title = t("\u6E05\u6389\u641C\u7D22\u8BCD");
    host.appendChild(chip);
  }
  paneMonth() {
    const p = el("div", "tlt-pane");
    const m = this.tasksInDim();
    const head = el("div", "tlt-pane-h tlt-task-head");
    const label = { d: t("\u4ECA\u5929"), run: t("\u5F00\u5C55\u4E2D"), w: t("\u672C\u5468"), m: t("\u672C\u6708"), q: t("\u672C\u5B63\u5EA6"), all: t("\u5168\u90E8") }[this.taskDim];
    const l1 = el("div", "tlt-th-l1");
    l1.appendChild(el("span", "tlt-th-dim", label));
    head.appendChild(l1);
    const counts = this.taskDim === "run" ? t("{a} \u903E\u671F / {b} \u8FDB\u884C\u4E2D", { a: m.late.length, b: m.todo.length + m.pending.length }) : t(
      "{a} \u903E\u671F / {b} \u8981\u505A / {c} \u5DF2\u5B8C\u6210 / {d} \u672A\u5206\u914D\u91CC\u7A0B\u7891 / {e} \u5F85\u6392\u671F / {f} \u66F4\u8FDC",
      { a: m.late.length, b: m.todo.length, c: m.done.length, d: m.orphans.length, e: m.pending.length, f: (m.later ?? []).length }
    );
    if (this.tier === "phone") {
      l1.appendChild(el("span", "tlt-th-cnt", " \xB7 " + counts));
    } else {
      const l2 = el("div", "tlt-th-l2");
      l2.appendChild(el("span", "", counts));
      head.appendChild(l2);
    }
    const inScope = this.store.tasks.filter((t2) => t2.kind === "task" && (!this.proj || t2.project === this.proj));
    const realTags = Array.from(new Set(this.store.tasks.flatMap((t2) => t2.tags || []))).filter((x) => x !== "\u5DE5\u4F5C" && x !== "\u4E2A\u4EBA");
    const scopes = ["\u5DE5\u4F5C", "\u4E2A\u4EBA"];
    if (inScope.some((t2) => t2.scope === "\u672A\u6807\u6CE8")) scopes.push("\u672A\u6807\u6CE8");
    const countOf = (v) => !v ? inScope.length : scopes.includes(v) ? inScope.filter((t2) => t2.scope === v).length : inScope.filter((t2) => (t2.tags || []).includes(v)).length;
    const tf = el("div", "tlt-seg tlt-tag-seg");
    const mkChip = (tv, label2, tip) => {
      const b = el("button", "tlt-seg-b" + (this.taskTag === tv ? " on" : ""), `${label2} ${countOf(tv)}`);
      b.dataset.tag = tv ?? "";
      if (tip) b.title = tip;
      tf.appendChild(b);
    };
    mkChip(null, t("\u5168\u90E8"));
    scopes.forEach((sc) => mkChip(
      sc,
      t(sc),
      sc === "\u5DE5\u4F5C" ? t("\u53EA\u770B\u663E\u5F0F\u5199\u4E86 [scope:: \u5DE5\u4F5C] \u7684\u4EFB\u52A1") : sc === "\u4E2A\u4EBA" ? t("\u53EA\u770B\u663E\u5F0F\u5199\u4E86 [scope:: \u4E2A\u4EBA] \u7684\u4EFB\u52A1") : t("\u8FD8\u6CA1\u6709\u5F52\u5C5E\u7684\u4EFB\u52A1\uFF08\u6CA1\u5199 [scope::]\uFF0C\u65E7\u4EFB\u52A1\u89C1 tools/backfill-scope.mjs\uFF09")
    ));
    realTags.forEach((tg) => mkChip(tg, tg));
    const l3 = el("div", "tlt-th-l3");
    l3.appendChild(tf);
    head.appendChild(l3);
    const seg2 = el("div", "tlt-seg tlt-tdim");
    [["d", t("\u4ECA\u5929")], ["run", t("\u5F00\u5C55\u4E2D")], ["w", t("\u672C\u5468")], ["m", t("\u672C\u6708")], ["q", t("\u672C\u5B63\u5EA6")], ["all", t("\u5168\u90E8")]].forEach(([k, t2]) => {
      const b2 = el("button", "tlt-seg-b" + (this.taskDim === k ? " on" : ""), t2);
      b2.dataset.dim = k;
      seg2.appendChild(b2);
    });
    const l4 = el("div", "tlt-th-l4");
    l4.appendChild(seg2);
    head.appendChild(l4);
    const l5 = el("div", "tlt-th-l5");
    l5.appendChild(this.sortControl("task"));
    head.appendChild(l5);
    p.appendChild(head);
    if (this.quick) {
      const f = el("div", "tlt-pane-h");
      const chip = el(
        "button",
        "tlt-qs-filter",
        t("\u7B5B\u9009\u4E2D\uFF1A{n}", { n: { late: t("\u903E\u671F"), noowner: t("\u672A\u6307\u6D3E"), nodue: t("\u672A\u6392\u671F"), urgent: t("\u7D27\u6025"), monthdue: t("\u672C\u6708\u5230\u671F") }[this.quick] }) + "  \xD7"
      );
      chip.dataset.qclear2 = "1";
      chip.title = t("\u70B9\u4E00\u4E0B\u53D6\u6D88\u8FD9\u4E2A\u7B5B\u9009");
      f.appendChild(chip);
      p.appendChild(f);
    }
    this.qChip(p);
    const selDesc = this.proj ? this.store.projectDesc(this.proj) : "";
    if (selDesc) p.appendChild(el("div", "tlt-pane-sub", selDesc));
    const groups = this.taskDim === "run" ? [
      ["late", t("\u5DF2\u903E\u671F"), m.late, "#E5534B"],
      ["wip", t("\u8FDB\u884C\u4E2D"), [...m.todo, ...m.pending], "#5B6CFF"]
    ] : [
      // 「逾期」是状态、不受维度限制，所以标签不带前缀；其余带「本月/本周」前缀
      ["late", t("\u903E\u671F"), m.late, "#E5534B"],
      ["todo", t("{l}\u8981\u505A", { l: label }), m.todo, "#5B6CFF"],
      ["done", t("{l}\u5DF2\u5B8C\u6210", { l: label }), m.done, "#4FB59A"],
      ["orphans", t("\u672A\u5206\u914D\u91CC\u7A0B\u7891"), m.orphans, "#E8B04B"],
      ["pending", t("\u5F85\u6392\u671F\uFF08\u672A\u5206\u914D\u65F6\u95F4\uFF09"), m.pending, "#8B7CF6"]
    ];
    if (this.taskDim !== "all") groups.push(["later", t("\u66F4\u8FDC"), m.later ?? [], "#45B7C9"]);
    const openKeys = new Set(this.store.settings.taskGroupsOpen ?? []);
    const forceOpen = !!this.quick || !!this.q;
    groups.forEach(([key, name, list, color]) => {
      const g = el("div", "tlt-mgrp");
      const open = forceOpen || openKeys.has(key);
      const h = el("div", "tlt-mgh");
      h.dataset.grpk = key;
      const chev = el("span", "tlt-mgchev");
      svgIcon(chev, "chev-r", 11);
      const dot = el("span", "tlt-dot");
      dot.style.background = color;
      h.append(chev, dot, el("span", "", name), el("span", "tlt-mgc", String(list.length)));
      const near = list.map((t2) => t2.due || "").filter(Boolean).sort()[0];
      if (near) {
        const nd = el("span", "tlt-mgnear", t("\u6700\u8FD1 {d}", { d: near.slice(5) }));
        h.appendChild(nd);
      }
      g.appendChild(h);
      const body = el("div", "tlt-mgrp-b");
      if (!open) g.addClass("shut");
      if (!list.length) body.appendChild(el("div", "tlt-empty", t("\u6CA1\u6709")));
      const shown = this.taskDim === "run" ? [...list].sort((x, y) => (x.due || "9999-99-99").localeCompare(y.due || "9999-99-99") || byStartThenName(x, y)) : this.sortTasks(list);
      const split = key === "todo" ? taskRowSplit(shown) : null;
      if (split) {
        split.started.forEach((t2) => body.appendChild(this.taskRow(t2)));
        const firstStart = split.notStarted.map((t2) => t2.start || "").filter(Boolean).sort()[0];
        body.appendChild(el(
          "div",
          "tlt-sep",
          t("\u4EE5\u4E0B {n} \u6761\u8FD8\u6CA1\u5F00\u59CB", { n: split.notStarted.length }) + (firstStart ? t("\uFF08{d} \u8D77\uFF09", { d: firstStart.slice(5) }) : "")
        ));
        split.notStarted.forEach((t2) => body.appendChild(this.taskRow(t2)));
      } else {
        shown.forEach((t2) => body.appendChild(this.taskRow(t2)));
      }
      g.appendChild(body);
      h.addEventListener("click", () => {
        const cur = new Set(this.store.settings.taskGroupsOpen ?? []);
        if (cur.has(key)) cur.delete(key);
        else cur.add(key);
        this.store.settings.taskGroupsOpen = [...cur];
        g.classList.toggle("shut");
        const p2 = this.plugin;
        void (async () => {
          try {
            await p2.saveUiState?.();
          } catch {
          }
        })();
      });
      p.appendChild(g);
    });
    return p;
  }
  /** 任务视图的维度：本周 / 本月 / 本季度 / 全部 */
  tasksInDim() {
    const all = this.store.tasks.filter((t2) => t2.kind === "task").filter((t2) => !this.proj || t2.project === this.proj).filter((t2) => !this.q || t2.title.includes(this.q) || (t2.project || "").includes(this.q) || (t2.milestone || "").includes(this.q)).filter((t2) => !this.taskTag || (["\u5DE5\u4F5C", "\u4E2A\u4EBA", "\u672A\u6807\u6CE8"].includes(this.taskTag) ? t2.scope === this.taskTag : (t2.tags || []).includes(this.taskTag))).filter((t2) => !this.quick || (this.quick === "late" ? !t2.done && !!t2.due && t2.due < todayISO() : this.quick === "noowner" ? !t2.done && !t2.owners.length : this.quick === "nodue" ? !t2.done && !t2.due : this.quick === "monthdue" ? !t2.done && !!t2.due && t2.due >= todayISO() && inPeriod(t2.due, "m") : !t2.done && (t2.pri || 1) >= 3));
    const dim = this.taskDim;
    const period = dim === "all" || dim === "run" ? "all" : dim;
    const inDim = (d) => dim === "all" ? true : dim === "d" ? d === todayISO() : !!d && inPeriod(d, period);
    const today = todayISO();
    if (dim === "run") {
      const open = all.filter((t2) => !t2.done && (t2.start || t2.due) && (!t2.start || t2.start <= today));
      return {
        late: open.filter((t2) => t2.due && t2.due < today),
        todo: open.filter((t2) => t2.due && t2.due >= today),
        done: [],
        pending: open.filter((t2) => !t2.due)
      };
    }
    const doneIn = (t2) => dim === "d" ? t2.doneAt === today || t2.due === today : inDim(t2.due);
    const noDue = all.filter((t2) => !t2.done && !t2.due);
    return {
      // 「逾期」不再受维度窗口限制：📅 过了就是逾期，哪怕是上个月的（用户 2026-11-26：
      // 未完成的活不该因为窗口而整个消失）
      late: all.filter((t2) => !t2.done && t2.due && t2.due < today),
      // 「要做」= 📅 落在当前窗口里的 + **已经开工的**（🛫 已到，哪怕 📅 在窗口之外）。
      // 用户 2026-11-26：今天新建的任务因为 📅 排到下个月，在"本月"视图里五个组一个都不沾、
      // 整个消失——已经开工的就是"现在的事"，不该被窗口挡住。还没开工、📅 又在窗口外的仍然不进（窗口挡它们）。
      todo: all.filter((t2) => !t2.done && t2.due && t2.due >= today && (inDim(t2.due) || !!t2.start && t2.start <= today)),
      done: all.filter((t2) => t2.done && doneIn(t2)),
      // 没里程碑、也没排期：最容易掉地上的那一类，单独列一张清单（不和「待排期」重复）
      orphans: noDue.filter((t2) => !t2.milestone),
      pending: noDue.filter((t2) => !!t2.milestone),
      // 「更远」：📅 在窗口之外的未来活（还没到窗口里的）。单独一组收着，默认折叠；
      // 这样"未完成的活在任何维度下都看得见"。维度=全部时天然为空，就不画这一组。
      later: dim === "all" ? [] : all.filter((t2) => !t2.done && !!t2.due && t2.due >= today && !inDim(t2.due))
    };
  }
  /**
   * 子项进度环：只有带子项的任务才画；点一下就地展开子项。
   * 环里写百分比（不再只是悬停才看得到 3/7）——环＝活干完了多少，时间轨＝日历走了多少。
   */
  stepRing(t2) {
    const total = t2.steps.length;
    const done = t2.steps.filter((x) => x.done).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    const ring = el("span", "tlt-stepring" + (t2.done ? " all" : done === total ? " ready" : ""));
    ring.dataset.steps = t2.id;
    ring.title = t("\u5B50\u9879 {a}/{b}\uFF08{p}%\uFF09\xB7 \u70B9\u4E00\u4E0B\u5C55\u5F00", { a: done, b: total, p: pct });
    const R = 10.2, C = 2 * Math.PI * R, CX = 13;
    const svg = createSvg("svg");
    svg.setAttribute("viewBox", "0 0 26 26");
    svg.setAttribute("width", "26");
    svg.setAttribute("height", "26");
    const bg = createSvg("circle");
    bg.setAttribute("class", "tlt-sr-bg");
    bg.setAttribute("cx", String(CX));
    bg.setAttribute("cy", String(CX));
    bg.setAttribute("r", String(R));
    const fg = createSvg("circle");
    fg.setAttribute("class", "tlt-sr-fg");
    fg.setAttribute("cx", String(CX));
    fg.setAttribute("cy", String(CX));
    fg.setAttribute("r", String(R));
    fg.setAttribute("stroke-dasharray", String(C));
    fg.setAttribute("stroke-dashoffset", String(Math.max(0, C * (1 - pct / 100))));
    const txt = createSvg("text");
    txt.setAttribute("class", "tlt-sr-t");
    txt.setAttribute("x", String(CX));
    txt.setAttribute("y", String(CX + 2.6));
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
  timeRail(t2) {
    const today = todayISO();
    const start = t2.start || "";
    const due = t2.due || "";
    if (!start && !due) return null;
    const DAY = 864e5;
    const days = (x, y) => Math.round((Date.parse(y) - Date.parse(x)) / DAY);
    const from = start || today;
    const box = el("span", "tlt-rail" + (t2.done ? " done" : ""));
    box.appendChild(el("span", "tlt-rail-d", start ? start.slice(5) : t("\u4ECA")));
    if (due) {
      const bar = el("span", "tlt-rail-bar");
      const a = Date.parse(from), b = Date.parse(due);
      const span = Math.max(1, b - a);
      const pct = Math.min(100, Math.max(0, Math.round((Date.parse(today) - a) / span * 100)));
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
    let text, mod = "";
    if (t2.done) {
      text = t2.doneAt ? t("\u5B8C\u6210\u4E8E {d}", { d: t2.doneAt.slice(5) }) : t("\u5DF2\u5B8C\u6210");
    } else if (due && left < 0) {
      text = t("\u903E\u671F {n} \u5929", { n: -left });
      mod = "late";
    } else if (due && left === 0) {
      text = t("\u4ECA\u5929\u5230\u671F");
      mod = "warn";
    } else if (due && hasStart && start > today) {
      text = t("{n} \u5929\u540E\u5F00\u59CB", { n: days(today, start) });
    } else if (due) {
      text = t("\u5269 {n} \u5929", { n: left });
    } else {
      text = t("\u8FDB\u884C\u4E2D \xB7 \u7B2C {n} \u5929", { n: Math.max(1, days(start, today) + 1) });
    }
    box.appendChild(el("span", "tlt-rail-s" + (mod ? " " + mod : ""), text));
    box.title = due ? t("\u5F00\u59CB {a} \xB7 \u622A\u6B62 {b} \xB7 \u4ECA\u5929\u8D70\u4E86 {p}%", { a: start || t("\uFF08\u672A\u586B\uFF0C\u6309\u4ECA\u5929\u7B97\uFF09"), b: due, p: Math.min(100, Math.max(0, Math.round((Date.parse(today) - Date.parse(from)) / Math.max(1, Date.parse(due) - Date.parse(from)) * 100))) }) : t("\u5F00\u59CB {a} \xB7 \u6CA1\u6709\u622A\u6B62", { a: start });
    return box;
  }
  stepBlock(t2) {
    const box = el("div", "tlt-steps");
    t2.steps.forEach((st, i) => {
      const row2 = el("div", "tlt-step" + (st.done ? " done" : ""));
      const cb = el("i", "tlt-scb" + (st.done ? " on" : ""));
      cb.dataset.step = `${t2.id}|${i}`;
      const txt = el("span", "tlt-step-t", st.text);
      txt.dataset.steptext = `${t2.id}|${i}`;
      txt.title = t("\u70B9\u4E00\u4E0B\u6539\u6587\u5B57");
      const del = el("button", "tlt-step-del", "\xD7");
      del.dataset.stepdel = `${t2.id}|${i}`;
      del.title = t("\u5220\u6389\u8FD9\u6761\u5B50\u9879");
      row2.append(cb, txt, del);
      box.appendChild(row2);
    });
    const add = el("input", "tlt-step-add");
    add.dataset.stepadd = t2.id;
    add.placeholder = t("\u52A0\u4E00\u6761\u5B50\u9879\uFF0C\u56DE\u8F66");
    box.appendChild(add);
    return box;
  }
  /** 项目菜单：新建里程碑 / 归档项目 / 打开文件 */
  /** 侧栏窄，排序用一个小菜单（只排项目，跟里程碑/任务互不影响） */
  sidebarSortMenu(anchor) {
    this.sortMenu(anchor, "project");
  }
  projectMenu(anchor, p, at) {
    const file = this.app.vault.getAbstractFileByPath(`${this.cfg.tasksFolder}/${p}.md`);
    popMenu(anchor, [
      { label: this.store.isPinned(p) ? t("\u53D6\u6D88\u7F6E\u9876") : t("\u7F6E\u9876\u9879\u76EE"), onClick: () => {
        void (async () => {
          await this.store.setProjectPin(p, !this.store.isPinned(p));
          await this.store.load();
          await this.render();
        })();
      } },
      { label: t("\u65B0\u5EFA\u91CC\u7A0B\u7891"), onClick: () => this.promptMilestone(p) },
      { label: t("\u5F52\u6863\u9879\u76EE"), onClick: () => {
        if (file instanceof TFile) confirmArchiveProject(this.app, this.store, file, () => this.render());
      } },
      { label: t("\u6253\u5F00\u9879\u76EE\u6587\u4EF6"), onClick: () => {
        if (!(file instanceof TFile)) return;
        const leaf = this.app.workspace.getLeaf(true);
        if (leaf && typeof leaf.openFile === "function") void leaf.openFile(file);
        else new Notice(t("\u5F53\u524D\u7A97\u53E3\u4E0D\u652F\u6301\u6253\u5F00\u6587\u4EF6"));
      } }
    ], "right", at);
  }
  /** 已归档项目：还原 / 打开文件 */
  archivedMenu(anchor, f, at) {
    popMenu(anchor, [
      { label: t("\u8FD8\u539F\u5230\u5F00\u5C55\u4E2D"), onClick: () => confirmRestoreProject(this.app, this.store, f, () => this.render()) },
      { label: t("\u6253\u5F00\u9879\u76EE\u6587\u4EF6"), onClick: () => this.openProjectFile(f) }
    ], "right", at);
  }
  openProjectFile(f) {
    const leaf = this.app.workspace.getLeaf(true);
    if (leaf && typeof leaf.openFile === "function") void leaf.openFile(f);
    else new Notice(t("\u5F53\u524D\u7A97\u53E3\u4E0D\u652F\u6301\u6253\u5F00\u6587\u4EF6"));
  }
  /** 两侧栏折叠：写进设置（重开 Obsidian 也记得），然后重画 */
  /** 窄档/手机档：收起来的栏用**抽屉**唤出（不占版面、不挤压主区） */
  openDrawer(kind) {
    const root = this.contentEl;
    root.querySelector(".tlt-shade")?.remove();
    root.querySelector(".tlt-drawer")?.remove();
    const shade = el("div", "tlt-shade");
    const panel = el("div", "tlt-drawer" + (kind === "rail" ? " right" : ""));
    const head = el("div", "tlt-drawer-h");
    head.appendChild(el("b", "", kind === "side" ? t("\u9879\u76EE\u4E0E\u5217\u8868") : t("\u6D88\u606F")));
    const x = el("button", "tlt-drawer-x");
    svgIcon(x, "close", 14);
    x.title = t("\u5173\u95ED");
    head.appendChild(x);
    panel.appendChild(head);
    const body = el("div", "tlt-drawer-b");
    body.appendChild(kind === "side" ? this.sidebar(true) : this.rail(true));
    panel.appendChild(body);
    const close = () => {
      shade.remove();
      panel.remove();
    };
    x.onclick = close;
    shade.onclick = close;
    root.append(shade, panel);
  }
  /** 手机档等：整块内容用全屏浮层看（星图这类"一屏大图"） */
  openSheet(title, build) {
    const root = this.contentEl;
    root.querySelector(".tlt-shade")?.remove();
    root.querySelector(".tlt-drawer")?.remove();
    const shade = el("div", "tlt-shade");
    const panel = el("div", "tlt-drawer sheet");
    const head = el("div", "tlt-drawer-h");
    head.appendChild(el("b", "", title));
    const x = el("button", "tlt-drawer-x");
    svgIcon(x, "close", 14);
    x.title = t("\u5173\u95ED");
    head.appendChild(x);
    panel.appendChild(head);
    const body = el("div", "tlt-drawer-b sheet-b");
    body.appendChild(build());
    panel.appendChild(body);
    const close = () => {
      shade.remove();
      panel.remove();
    };
    x.onclick = close;
    shade.onclick = close;
    root.append(shade, panel);
  }
  async setPanels(patch) {
    if (patch.sideCollapsed !== void 0) this.manualSide = this.tier;
    if (patch.railCollapsed !== void 0) this.manualRail = this.tier;
    Object.assign(this.cfg, patch);
    const p = this.plugin;
    try {
      await (p.saveUiState ?? p.saveSettings)?.();
    } catch {
    }
    await this.render();
  }
  /** 里程碑菜单：重命名 / 打开详情 / 展开收起 */
  milestoneMenu(anchor, m, at) {
    popMenu(anchor, [
      { label: t("\u7F16\u8F91\u91CC\u7A0B\u7891\u2026"), onClick: () => this.promptRenameMilestone(m) },
      { label: t("\u6253\u5F00\u8BE6\u60C5"), onClick: () => new MilestonePeekModal(this.app, this.store, m, () => {
        this.tab = "ms";
        this.proj = m.project;
        void this.render();
      }).open() },
      { label: this.expanded.has(m.name) ? t("\u6536\u8D77") : t("\u5C55\u5F00"), onClick: async () => {
        if (this.expanded.has(m.name)) this.expanded.delete(m.name);
        else this.expanded.add(m.name);
        await this.render();
      } }
    ], "right", at);
  }
  /** 里程碑详情：改名 + 删除（删除不动里面的任务，只把它们变成"不归里程碑"） */
  promptRenameMilestone(m) {
    new MilestoneModal(this.app, this.store, {
      name: m.name,
      project: m.project,
      tasks: m.tasks || [],
      onRenamed: (name) => {
        if (this.expanded.delete(m.name)) this.expanded.add(name);
      },
      onChanged: () => {
        void this.render();
      },
      onDeleted: () => {
        this.expanded.delete(m.name);
        void this.render();
      }
    }).open();
  }
  /** 面板跳转入口：切页签 / 维度（可选） */
  async focusOn(opts) {
    if (opts.tab) this.tab = opts.tab;
    if (opts.dim) this.taskDim = opts.dim;
    this.quick = opts.quick || null;
    this.staffOnly = opts.staffOnly || null;
    if (opts.proj !== void 0) {
      this.proj = opts.proj;
      this.plugin.setActiveProject(this.proj);
    }
    await this.render();
  }
  /** 新建任务：已经点了项目 / 里程碑就把它们带上（不用再手选一遍） */
  openNewTask() {
    const proj = this.proj || this.msSel?.project || void 0;
    const milestone = proj && this.msSel && this.msSel.project === proj ? this.msSel.name : void 0;
    new QuickTaskModal(this.app, this.store, () => this.refresh(), { project: proj, milestone }).open();
  }
  promptMilestone(p) {
    new PromptModal(this.app, t("\u65B0\u5EFA\u91CC\u7A0B\u7891"), t("\u91CC\u7A0B\u7891\u540D\uFF08\u9879\u76EE\u6587\u4EF6\u91CC\u7684 ## \u5C0F\u8282\uFF09"), async (name) => {
      const ok = await this.store.addMilestone(p, name);
      if (!ok) {
        new Notice(t("\u6CA1\u52A0\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\uFF0C\u6216\u8005\u8FD9\u4E2A\u91CC\u7A0B\u7891\u5DF2\u7ECF\u5728\u4E86"));
        return;
      }
      await this.store.load();
      await this.render();
      new Notice(t("\u5DF2\u5728 {p} \u52A0\u4E86\u91CC\u7A0B\u7891\uFF1A{n}", { p, n: name }), 3e3);
    }).open();
  }
  /** 任务菜单：详情 / 删除（任务不做归档，归档是项目级的） */
  taskMenu(t2, at, anchor) {
    const file = this.app.vault.getAbstractFileByPath(t2.file);
    if (!(file instanceof TFile)) return;
    popMenu(anchor ?? this.contentEl, [
      { label: t("\u6253\u5F00\u8BE6\u60C5"), onClick: () => new TaskModal(this.app, this.store, t2, () => this.render()).open() },
      { label: t("\u6807\u8BB0\u5B8C\u6210\uFF08\u8FDE\u540C\u5B50\u9879\uFF09"), onClick: () => {
        void (async () => {
          for (let i = 0; i < t2.steps.length; i++) {
            if (!t2.steps[i].done) await this.store.setStepDone(t2, i, true);
          }
          const fresh = this.findTask(t2.id);
          if (fresh && !fresh.done) await this.store.toggleTask(fresh);
          await this.refresh();
        })();
      } },
      { label: t("\u5220\u9664\u4EFB\u52A1"), danger: true, onClick: () => confirmDeleteTask(this.app, this.store, { file, line: t2.line, title: t2.title, milestone: t2.milestone, done: t2.done }, () => this.render()) }
    ], "right", at);
  }
  taskRow(t2) {
    const r = el("div", "tlt-task" + (t2.done ? " done" : ""));
    r.dataset.task = t2.id;
    const stateBar = stateBarOf(t2);
    if (stateBar) r.appendChild(stateBar);
    const cb = el("i", "tlt-cb" + (t2.done ? " on" : ""));
    cb.dataset.ck = t2.id;
    r.appendChild(cb);
    const body = el("div", "tlt-task-b");
    const title = el("div", "tlt-task-t");
    if (t2.pri >= 2) {
      const pr = el("i", "tlt-pd" + (t2.pri >= 3 ? " u" : ""));
      title.appendChild(pr);
    }
    const tx = el("span", "tlt-task-tx");
    tx.appendChild(document.createTextNode(t2.title));
    title.appendChild(tx);
    body.appendChild(title);
    const meta = el("div", "tlt-task-m");
    if (t2.milestone) meta.appendChild(el("span", "tlt-tag", t2.milestone));
    if (!t2.start && !t2.due) meta.appendChild(el("span", "", t("\u5F85\u6392\u671F")));
    if (t2.est !== void 0) meta.appendChild(el("span", "tlt-wl", `${t2.est} ${t("\u4EBA\u5929")}`));
    else if (t2.wl) meta.appendChild(el("span", "tlt-wl", `${t2.wl}%`));
    if (t2.scope === "\u4E2A\u4EBA") meta.appendChild(el("span", "tlt-tag own", t("\u4E2A\u4EBA")));
    else if (t2.scope === "\u672A\u6807\u6CE8") meta.appendChild(el("span", "tlt-tag own", t("\u672A\u6807\u6CE8")));
    (t2.tags || []).forEach((tg) => meta.appendChild(el("span", "tlt-tag", tg)));
    if (t2.owners.length) meta.appendChild(el("span", "", t2.owners.join(t("\u3001"))));
    if (t2.files.length) meta.appendChild(el("span", "", `\u25A4 ${t2.files.length}`));
    body.appendChild(meta);
    r.appendChild(body);
    const aside = el("div", "tlt-task-x");
    aside.appendChild(t2.steps.length ? this.stepRing(t2) : el("span", "tlt-ringslot"));
    const rail = this.timeRail(t2);
    if (rail) aside.appendChild(rail);
    r.appendChild(aside);
    if (this.expandedSteps.has(t2.id)) r.appendChild(this.stepBlock(t2));
    r.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.taskMenu(t2, { x: ev.clientX, y: ev.clientY }, r);
    });
    return r;
  }
  /* ---------- 人员 ---------- */
  paneStaff() {
    const p = el("div", "tlt-pane");
    const dim = this.staffDim;
    const allRows = this.store.staff.map((s) => ({
      s,
      sat: workloadBreakdown(this.store.tasks, s.name, dim, { capacity: s.capacity, days: s.days })
    }));
    const rows = !this.staffOnly ? allRows : allRows.filter((r) => r.sat.hasEst && (this.staffOnly === "busy" ? r.sat.pct >= 100 : r.sat.pct < 60));
    const over = allRows.filter((r) => r.sat.pct >= 100).length;
    const idle = allRows.filter((r) => r.sat.pct < 60).length;
    const avg = allRows.length ? Math.round(allRows.reduce((a, r) => a + r.sat.pct, 0) / allRows.length) : 0;
    const head = el("div", "tlt-pane-h");
    head.append(el("span", "", t("{n} \u4EBA \xB7 \u5E73\u5747 {a}% \xB7 {o} \u4EBA\u8D85\u8F7D \xB7 {i} \u4EBA\u504F\u95F2", { n: allRows.length, a: avg, o: over, i: idle })));
    head.appendChild(el("span", "tlt-src", this.cfg.teamFolder));
    head.appendChild(el("span", "tlt-spacer"));
    const add = el("button", "tlt-btn", t("\uFF0B \u6DFB\u52A0\u6210\u5458"));
    add.dataset.addstaff = "1";
    head.appendChild(add);
    p.appendChild(head);
    const seg2 = el("div", "tlt-seg tlt-dim-seg");
    [["m", t("\u672C\u6708")], ["nm", t("\u4E0B\u4E2A\u6708")], ["all", t("\u5168\u90E8")]].forEach(([k, label]) => {
      const b = el("button", "tlt-seg-b" + (dim === k ? " on" : ""), label);
      b.dataset.staffdim = k;
      seg2.appendChild(b);
    });
    const segRow = el("div", "tlt-pane-h");
    segRow.appendChild(seg2);
    if (this.staffOnly) {
      const chip = el("button", "tlt-qs-filter", t("\u7B5B\u9009\u4E2D\uFF1A{n}", { n: this.staffOnly === "busy" ? t("\u9971\u548C\u4EBA\u5458") : t("\u7A7A\u95F2\u4EBA\u5458") }) + "  \xD7");
      chip.dataset.qclear3 = "1";
      chip.title = t("\u70B9\u4E00\u4E0B\u53D6\u6D88\u8FD9\u4E2A\u7B5B\u9009");
      segRow.appendChild(chip);
    }
    p.appendChild(segRow);
    p.appendChild(el("div", "tlt-hint", t("\u6863\u6848\u6765\u81EA crew/<\u59D3\u540D>.md \u7684 frontmatter\u2014\u2014\u5C97\u4F4D\u3001\u4EA7\u80FD\u3001\u5728\u5C97\u5929\u6570\u90FD\u5728\u6587\u4EF6\u91CC\u6539\uFF1BTLT \u53EA\u8BFB\uFF0C\u4EFB\u52A1\u4FA7\u53EA\u8D1F\u8D23\u5206\u914D\u4E0E\u7EDF\u8BA1\u3002")));
    p.appendChild(el("div", "tlt-hint", dim === "all" ? t("\u53E3\u5F84\u300C\u5168\u90E8\u300D\uFF1A\u6240\u6709\u672A\u5B8C\u6210\u4EFB\u52A1\u90FD\u7B97\uFF0C\u5206\u6BCD\uFF1D\u4E00\u4E2A\u5B63\u5EA6\u7684\u4EA7\u80FD\uFF08\u6BCF\u4EBA {n} \u4EBA\u5929\uFF09\u3002\u540C\u4E00\u5957\u7B97\u6CD5\uFF1A\u4EFB\u52A1\u8981\u586B\u4E86\u5DE5\u4F5C\u91CF\u624D\u8FDB\u5F97\u53BB\u3002", { n: staffWindowDays("all", 5, 100) }) : t("\u767E\u5206\u6BD4\uFF1D{w}\u5185\u672A\u5B8C\u6210\u4EFB\u52A1\u7684\u4EBA\u5929 \xF7 \u8BE5\u6708\u53EF\u7528\u4EBA\u5929\u3002\u4EFB\u52A1\u8981\u540C\u65F6\u6EE1\u8DB3\uFF1A\u6D3E\u7ED9\u4E86\u8FD9\u4E2A\u4EBA\u3001\u6709\u622A\u6B62\u65E5\uFF08\u843D\u5728{w}\uFF09\u3001\u586B\u4E86\u5DE5\u4F5C\u91CF\uFF1B\u7F3A\u54EA\u6837\u5361\u7247\u4E0A\u4F1A\u5199\u51FA\u6765\u3002", { w: dim === "nm" ? t("\u4E0B\u4E2A\u6708") : t("\u672C\u6708") })));
    const grid = el("div", "tlt-staffgrid");
    rows.forEach(({ s, sat }) => {
      const card = el("div", "tlt-scard" + (sat.pct >= 100 ? " hot" : ""));
      card.dataset.staff = s.name;
      const h = el("div", "tlt-sh");
      const av = el("span", "tlt-av", s.name.slice(-2));
      av.style.background = s.color;
      const who = el("div", "tlt-who");
      who.append(el("div", "tlt-sname", s.name), el("div", "tlt-srole", `${s.role || "\u2014"}${s.days < 5 ? t(" \xB7 \u6BCF\u5468 {n} \u5929", { n: s.days }) : ""}`));
      const pct = el("span", "tlt-spct", sat.hasEst ? sat.pct + "%" : "\u2014");
      if (!sat.hasEst) pct.title = t("\u672C\u5468\u671F\u6CA1\u6709\u80FD\u7B97\u7684\u5DE5\u4F5C\u91CF\uFF08\u4EFB\u52A1\u6CA1\u622A\u6B62\u65E5\u6216\u6CA1\u586B\u5DE5\u4F5C\u91CF\uFF09");
      h.append(av, who, pct);
      card.appendChild(h);
      const bar = el("div", "tlt-sbar");
      const fill = el("i");
      fill.style.width = `${Math.min(100, sat.pct)}%`;
      if (sat.pct >= 100) fill.addClass("hot");
      else if (sat.pct < 60) fill.addClass("idle");
      bar.appendChild(fill);
      card.appendChild(bar);
      const meta = el("div", "tlt-smeta");
      meta.append(
        el("span", "", t("{n} \u9879\u4EFB\u52A1", { n: sat.mine.length })),
        el("span", "", t("\u672C\u5468\u671F {k} \u9879", { k: sat.inWin.length })),
        el("span", "", t("{a} / {b} \u4EBA\u5929", { a: sat.sum, b: sat.avail }))
      );
      card.appendChild(meta);
      const gaps = [];
      if (sat.noEst.length) gaps.push(t("{n} \u9879\u6CA1\u586B\u5DE5\u4F5C\u91CF", { n: sat.noEst.length }));
      if (dim !== "all" && sat.noDue.length) gaps.push(t("{n} \u9879\u6CA1\u6392\u671F", { n: sat.noDue.length }));
      if (sat.otherPeriod) gaps.push(t("{n} \u9879\u4E0D\u5728\u672C\u5468\u671F", { n: sat.otherPeriod }));
      if (gaps.length) card.appendChild(el("div", "tlt-sgap", gaps.join(" \xB7 ")));
      grid.appendChild(card);
    });
    p.appendChild(grid);
    if (!rows.length) p.appendChild(el("div", "tlt-empty", t("{dir} \u91CC\u8FD8\u6CA1\u6709\u4EBA\u5458\u6863\u6848", { dir: this.cfg.teamFolder })));
    return p;
  }
  /* ---------- 想法 ---------- */
  paneIdeas() {
    const p = el("div", "tlt-pane");
    const cap = el("div", "tlt-cap");
    const i = el("input");
    i.placeholder = t("\u968F\u624B\u8BB0\u4E00\u53E5\uFF0C\u524D\u9762\u53EF\u4EE5\u52A0 #\u6807\u7B7E\uFF0C\u4F8B\uFF1A#\u8BBA\u6587 #\u7075\u611F \u628A\u5E38\u7528\u811A\u672C\u6574\u7406\u6210\u5DE5\u5177");
    i.dataset.ideanew = "1";
    const plus = el("button", "tlt-btn lg", t("\uFF0B \u968F\u624B\u8BB0"));
    plus.dataset.ideanewmodal = "1";
    const sp = el("span", "tlt-plus");
    svgIcon(sp, "spark", 11);
    cap.append(sp, i, plus);
    p.appendChild(cap);
    p.appendChild(el("div", "tlt-hint", t("\u7528 # \u6253\u6807\u7B7E\uFF0C\u60F3\u6253\u51E0\u4E2A\u6253\u51E0\u4E2A\u3002\u56DE\u8F66\u6536\u5F55\uFF1B\u4E5F\u53EF\u4EE5\u70B9\u300C\uFF0B \u968F\u624B\u8BB0\u300D\u7528\u8868\u5355\u3002")));
    const prev = el("div", "tlt-idea-prev");
    prev.dataset.ideaprev = "1";
    p.appendChild(prev);
    const allTags = Array.from(new Set(this.store.ideas.flatMap((i2) => ideaFilterTags(i2))));
    const shown = this.store.ideas.filter((i2) => !this.q || i2.title.includes(this.q) || (i2.body || "").includes(this.q)).filter((i2) => !this.ideaTags.size || ideaFilterTags(i2).some((t2) => this.ideaTags.has(t2)));
    const stale = this.store.ideas.filter((x) => (Date.now() - D(x.at).getTime()) / 864e5 > 14).length;
    const meta = el("div", "tlt-ideas-meta");
    meta.append(
      el("span", "", t("{n} \u6761\u968F\u624B\u8BB0", { n: shown.length })),
      el("span", "tlt-sep-dot", "\xB7"),
      el("span", "", stale ? t("{n} \u6761\u8D85\u8FC7\u4E24\u5468\u6CA1\u52A8", { n: stale }) : t("\u6CA1\u6709\u6401\u592A\u4E45\u7684"))
    );
    p.appendChild(meta);
    if (allTags.length) {
      const tf = el("div", "tlt-tagpick");
      const all = el("button", "tlt-tagp" + (this.ideaTags.size ? "" : " on"), t("\u5168\u90E8"));
      all.dataset.itag = "";
      tf.appendChild(all);
      allTags.forEach((t2) => {
        const b = el("button", "tlt-tagp" + (this.ideaTags.has(t2) ? " on" : ""), t2);
        b.dataset.itag = t2;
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
      if (!ideaTags(it).length) h.append(el("span", "tlt-itype", t("\u672A\u6253\u6807\u7B7E")));
      c.append(h, el("div", "tlt-it", it.title));
      if (it.body) {
        const b = el("div", "tlt-ib markdown-rendered");
        void MarkdownRenderer.render(this.app, it.body, b, it.file, this).then(() => {
          b.querySelectorAll("input[type=checkbox]").forEach((cb, i2) => {
            cb.removeAttribute("disabled");
            cb.onclick = (ev) => {
              ev.preventDefault();
              void this.checkIdeaBox(it, i2);
            };
          });
        });
        c.appendChild(b);
      }
      const meta2 = el("div", "tlt-im");
      meta2.append(el("span", "", it.at));
      c.appendChild(meta2);
      grid.appendChild(c);
    });
    p.appendChild(grid);
    if (!this.store.ideas.length) p.appendChild(el("div", "tlt-empty", t("\u8FD8\u6CA1\u6709\u968F\u624B\u8BB0\u3002\u4E00\u884C\u5C31\u80FD\u8BB0\uFF0C\u6B63\u6587\u53EF\u4EE5\u6C38\u8FDC\u4E0D\u5199\u3002")));
    return p;
  }
  /** 卡片上点待办：翻转正文里第 i 个勾选并写回 */
  async checkIdeaBox(it, i) {
    const next = toggleMdCheckbox(it.body || "", i);
    if (next === it.body) return;
    it.body = next;
    await this.store.updateIdea(it);
    await this.render();
  }
  /* ---------- 里程碑 ---------- */
  /** 随手画：功能预留 */
  paneDraw() {
    const p = el("div", "tlt-pane");
    const head = el("div", "tlt-pane-h");
    head.append(el("span", "", t("\u968F\u624B\u753B \xB7 \u529F\u80FD\u9884\u7559")));
    p.appendChild(head);
    const box = el("div", "tlt-emptybox");
    box.append(
      el("div", "tlt-empty-k", t("\u968F\u624B\u753B")),
      el("div", "tlt-empty-d", t("\u5148\u5360\u4E2A\u4F4D\u7F6E\uFF1A\u968F\u624B\u8BB0\u91CC\u7684\u8349\u56FE\u3001\u767D\u677F\u3001\u622A\u56FE\u6279\u6CE8\u4F1A\u5728\u8FD9\u91CC\u3002\u8FD8\u6CA1\u6709\u5B9E\u73B0\uFF0C\u6807\u8BB0\u4E3A\u9884\u7559\u3002"))
    );
    const chips = el("div", "tlt-quick");
    [t("\u624B\u7ED8\u8349\u56FE"), t("\u601D\u7EF4\u5BFC\u56FE"), t("\u622A\u56FE\u6279\u6CE8"), t("\u4E0E\u968F\u624B\u8BB0\u4E92\u8F6C")].forEach((t2) => chips.appendChild(el("span", "tlt-chip off", t2)));
    box.appendChild(chips);
    p.appendChild(box);
    return p;
  }
  /** 一天里每块一个色相：散列取色（稳定），撞了就往下一个顺延，保证相邻/重叠的块不撞色 */
  hueFor(key, used) {
    let i = 0;
    for (let k = 0; k < key.length; k++) i = i * 31 + key.charCodeAt(k) >>> 0;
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
  laneLayout(items) {
    const res = items.map(() => ({ lane: 0, lanes: 1 }));
    const order = items.map((_, i) => i).sort((x, y) => items[x].a - items[y].a || items[x].b - items[y].b);
    let cluster = [];
    let clusterEnd = -1;
    let laneEnds = [];
    const flush = () => {
      const n = Math.max(1, laneEnds.length);
      cluster.forEach((i) => {
        res[i].lanes = n;
      });
      cluster = [];
      laneEnds = [];
      clusterEnd = -1;
    };
    for (const i of order) {
      const it = items[i];
      if (cluster.length && it.a >= clusterEnd) flush();
      let L = laneEnds.findIndex((end) => end <= it.a);
      if (L < 0) {
        L = laneEnds.length;
        laneEnds.push(it.b);
      } else laneEnds[L] = it.b;
      res[i].lane = L;
      cluster.push(i);
      clusterEnd = Math.max(clusterEnd, it.b);
    }
    if (cluster.length) flush();
    return res;
  }
  /** 某天的所有日程块：计划块（排期日优先）+ 记录块，按开始时间排 */
  blocksOn(date) {
    const plans = this.store.tasks.filter((t2) => t2.st && dayOfBlock(t2) === date).map((t2) => ({
      kind: "plan",
      item: t2,
      title: t2.title,
      a: hhmmToMin(t2.st) || 9 * 60,
      b: hhmmToMin(t2.en) || (hhmmToMin(t2.st) || 9 * 60) + 60,
      st: t2.st,
      en: t2.en,
      done: t2.done
    }));
    const tEvents = [];
    const recs = [];
    this.store.logs.filter((l) => l.due === date).forEach((l) => {
      const base = {
        item: l,
        title: l.title,
        a: hhmmToMin(l.st) || 9 * 60,
        b: hhmmToMin(l.en) || (hhmmToMin(l.st) || 9 * 60) + 60,
        st: l.st,
        en: l.en
      };
      if (!l.taskFile) {
        recs.push({ kind: "log", ...base, done: false });
        return;
      }
      const t2 = this.store.taskForEvent(l);
      if (!t2) {
        recs.push({ kind: "log", ...base, done: false });
        return;
      }
      const doneDay = t2.doneAt || "";
      tEvents.push({
        kind: "tevent",
        ...base,
        task: t2,
        done: t2.done,
        missed: t2.done && !!doneDay && doneDay > l.due
        // 完成日在这天之后 → 那天排了没做完
      });
    });
    return [...plans, ...tEvents, ...recs].sort((x, y) => x.a - y.a || x.b - y.b);
  }
  /** 一整年每天的块数（年视图热力图用；一次算好，别一天一天去扫） */
  yearCounts(year) {
    const map = /* @__PURE__ */ new Map();
    const bump = (d) => {
      if (d && d.startsWith(`${year}-`)) map.set(d, (map.get(d) || 0) + 1);
    };
    this.store.tasks.filter((t2) => t2.st).forEach((t2) => bump(dayOfBlock(t2)));
    this.store.logs.forEach((l) => bump(l.due));
    return map;
  }
  /** 打开一块日程对应的详情 */
  openBlock(b) {
    if (b.kind === "plan") new TaskModal(this.app, this.store, b.item, () => this.refresh()).open();
    else if (b.kind === "tevent" && b.task) new TaskModal(this.app, this.store, b.task, () => this.refresh()).open();
    else new LogModal(this.app, this.store, b.item, () => this.refresh()).open();
  }
  /** 日历顶部的档位切换 + 导航标签 */
  calBar() {
    const p = this.store.settings.weekStart === 0 ? 0 : 1;
    const sel = this.viewDate;
    const bar = el("div", "tlt-dbar");
    const seg2 = el("div", "tlt-seg tlt-calview");
    [["d", t("\u65E5")], ["w", t("\u5468")], ["m", t("\u6708")], ["y", t("\u5E74")]].forEach(([k, label]) => {
      const b = el("button", "tlt-seg-b" + (this.calView === k ? " on" : ""), label);
      b.dataset.calview = k;
      seg2.appendChild(b);
    });
    bar.appendChild(seg2);
    const prev = el("button", "tlt-dnav");
    svgIcon(prev, "chev-l", 13);
    prev.dataset.dnav = "-1";
    const next = el("button", "tlt-dnav");
    svgIcon(next, "chev-r", 13);
    next.dataset.dnav = "1";
    const lab = el("div", "tlt-dlabel");
    if (this.calView === "d") {
      const dl = D(sel);
      lab.append(t("{m} \u6708 {d} \u65E5", { m: dl.getMonth() + 1, d: dl.getDate() }));
      lab.createEl("em", { text: t("\u5468{w}", { w: weekday2(dl.getDay()) }) + (sel === todayISO() ? t(" \xB7 \u4ECA\u5929") : "") });
    } else if (this.calView === "w") {
      const days = weekDays(sel, p);
      const a = D(days[0]), b = D(days[6]);
      if (this.tier === "phone") {
        lab.append(t("{m} \u6708 {d} \u65E5\u2013{d2} \u65E5", { m: a.getMonth() + 1, d: a.getDate(), d2: b.getDate() }));
        lab.createEl("em", { text: t("\u7B2C {w} \u5468", { w: isoWeek(days[0]) }) });
      } else {
        lab.append(t("{y} \u5E74 {m} \u6708 {d} \u65E5", { y: a.getFullYear(), m: a.getMonth() + 1, d: a.getDate() }));
        lab.createEl("em", { text: t("\u5230 {m} \u6708 {d} \u65E5\uFF08\u7B2C {w} \u5468\uFF09", { m: b.getMonth() + 1, d: b.getDate(), w: isoWeek(days[0]) }) });
      }
    } else if (this.calView === "m") {
      const dl = D(sel);
      lab.append(t("{y} \u5E74 {m} \u6708", { y: dl.getFullYear(), m: dl.getMonth() + 1 }));
      const inMonth = monthGrid(sel, p).filter((k) => k.startsWith(`${dl.getFullYear()}-${String(dl.getMonth() + 1).padStart(2, "0")}-`));
      lab.createEl("em", { text: t("{n} \u6761\u65E5\u7A0B", { n: inMonth.reduce((n, k) => n + this.blocksOn(k).length, 0) }) });
    } else {
      const dl = D(sel);
      lab.append(t("{y} \u5E74", { y: dl.getFullYear() }));
      lab.createEl("em", { text: t("{n} \u6761\u65E5\u7A0B", { n: [...this.yearCounts(dl.getFullYear()).values()].reduce((a, b) => a + b, 0) }) });
    }
    const todayBtn = el("button", "tlt-btn", t("\u56DE\u5230\u4ECA\u5929"));
    todayBtn.dataset.today = "1";
    bar.append(prev, lab, next, todayBtn, el("span", "tlt-spacer"));
    if (this.calView === "d") {
      bar.appendChild(el("span", "tlt-dhint", t("{a} \u6761\u8BB0\u5F55 \xB7 {b} \u672A\u6392", { a: this.logsOn(sel).length, b: this.unscheduled(sel).length })));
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
  paneCalWeek() {
    const hours = (DAY_TO - DAY_FROM) / 60;
    const p = el("div", "tlt-pane");
    const start = this.store.settings.weekStart === 0 ? 0 : 1;
    const days = weekDays(this.viewDate, start);
    const HOUR = HOUR_css(), GUTTER2 = 52;
    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());
    const phone = this.tier === "phone";
    const head = el("div", "tlt-whead");
    head.appendChild(el("div", "tlt-wgut"));
    days.forEach((k) => {
      const d = D(k);
      const c = el("div", "tlt-wd" + (k === todayISO() ? " today" : "") + (phone && k === this.viewDate ? " sel" : ""));
      c.dataset.day = k;
      c.dataset.goday = "1";
      c.append(el("span", "tlt-wdw", weekday2(d.getDay())), el("span", "tlt-wdn", String(d.getDate())));
      if (phone) {
        const n = this.blocksOn(k).length;
        c.appendChild(el("span", "tlt-wdn2", n ? String(n) : ""));
      }
      head.appendChild(c);
    });
    const scroll = el("div", "tlt-wscroll");
    if (phone) scroll.appendChild(head);
    else p.appendChild(head);
    p.appendChild(scroll);
    scroll.addEventListener("scroll", () => {
      if (scroll.scrollTop <= 4) return;
      this.weekScroll = { day: this.viewDate, top: scroll.scrollTop };
    }, { passive: true });
    scroll.style.height = `${HOUR * hours + 8}px`;
    this.renderedWeek = this.viewDate;
    if (this.scrollToMin !== null) {
      this.focusPending = this.scrollToMin;
      this.focusTop = false;
    } else if (this.weekScroll && this.weekScroll.day === this.viewDate) {
      scroll.dataset.scrollTop = String(Math.max(0, this.weekScroll.top));
      this.focusPending = null;
    } else {
      this.focusPending = WEEK_FOCUS_MIN;
      this.focusTop = true;
    }
    this.scrollToMin = null;
    const inner = el("div", "tlt-winner");
    inner.style.height = `${(DAY_TO - DAY_FROM) / 60 * HOUR}px`;
    for (let mnt = DAY_FROM; mnt < DAY_TO; mnt += 60) {
      const h = el("div", "tlt-hour");
      h.style.top = `${(mnt - DAY_FROM) / 60 * HOUR}px`;
      h.appendChild(el("span", "", minToHHMM(mnt)));
      inner.appendChild(h);
    }
    const cols = el("div", "tlt-wcols");
    cols.appendChild(el("div", "tlt-wgut2"));
    inner.appendChild(cols);
    days.forEach((k) => {
      const col = el("div", "tlt-wcol" + (k === todayISO() ? " today" : ""));
      col.dataset.day = k;
      cols.appendChild(col);
      const blocks = this.blocksOn(k);
      const lay = this.laneLayout(blocks.map((x) => ({ a: x.a, b: x.b })));
      blocks.forEach((x, i) => {
        const { lane, lanes } = lay[i];
        const blk = el("div", `tlt-wblk ${x.kind}` + (x.done ? " done" : "") + (lanes > 1 ? " lane" : ""));
        blk.dataset.task = x.kind === "plan" ? x.item.id : "";
        blk.dataset.log = x.kind === "log" ? x.item.id : "";
        blk.dataset.day = k;
        blk.style.top = `${(x.a - DAY_FROM) / 60 * HOUR}px`;
        blk.style.height = `${Math.max(24, (x.b - x.a) / 60 * HOUR)}px`;
        if (lanes > 1) {
          blk.style.left = `calc((100% - 3px) * ${(lane / lanes).toFixed(4)})`;
          blk.style.width = `calc((100% - 3px) / ${lanes} - 2px)`;
        }
        blk.style.setProperty("--hue", this.hueFor(x.item.id, /* @__PURE__ */ new Set()));
        const whpx = Math.max(24, (x.b - x.a) / 60 * HOUR);
        if (whpx < 26) blk.classList.add("tlt-wblk-short");
        else if (whpx < 40) blk.classList.add("tlt-wblk-tight");
        blk.title = `${x.title}
${x.st || ""}${x.en ? "\u2013" + x.en : ""} \xB7 ${x.kind === "log" ? t("\u8BB0\u5F55") : t("\u8BA1\u5212")}`;
        blk.append(
          el("b", "tlt-wbt", x.title),
          el("span", "tlt-wbm", `${x.st || ""}${x.en ? "\u2013" + x.en : ""}`)
        );
        blk.appendChild(el("span", "tlt-wgrip"));
        this.wireWeekDrag(blk, x, k);
        col.appendChild(blk);
      });
    });
    scroll.appendChild(inner);
    p.appendChild(scroll);
    window.setTimeout(() => this.fitCalendarHeight(), 30);
    return p;
  }
  /** 周视图里拖块：上下改时间、左右换天（任务→改排期日；完成的连带把完成日挪过去；记录→换到那天的记录里） */
  wireWeekDrag(blk, x, day) {
    let mode = null;
    let moved = false;
    let y0 = 0, x0 = 0, a0 = x.a, b0 = x.b;
    let curA = x.a, curB = x.b, shiftDay = 0;
    const col = blk.parentElement;
    const colW = () => {
      const w = col ? col.getBoundingClientRect().width : 0;
      return w > 8 ? w : 120;
    };
    const dayAt = (dx) => {
      const start = this.store.settings.weekStart === 0 ? 0 : 1;
      const days = weekDays(this.viewDate, start);
      const idx = days.indexOf(day);
      const move = Math.round(dx / colW());
      return days[Math.max(0, Math.min(6, idx + move))] || day;
    };
    const onMove = (ev) => {
      if (!mode) return;
      ev.preventDefault();
      const dy = ev.clientY - y0;
      const dx = ev.clientX - x0;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      const snap = (m) => Math.round(m / 15) * 15;
      if (mode === "resize") {
        curB = Math.max(a0 + 15, Math.min(DAY_END_WRITE, snap(b0 + dy / HOUR_css() * 60)));
        blk.style.height = `${Math.max(16, (curB - a0) / 60 * HOUR_css())}px`;
        return;
      }
      curA = Math.max(DAY_FROM, Math.min(DAY_TO - 15, snap(a0 + dy / HOUR_css() * 60)));
      blk.style.top = `${(curA - DAY_FROM) / 60 * HOUR_css()}px`;
      const target = dayAt(dx);
      shiftDay = target === day ? 0 : (D(target).getTime() - D(day).getTime()) / 864e5;
      blk.classList.toggle("shifting", shiftDay !== 0);
    };
    const onUp = (ev) => {
      if (mode === "resize") {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        blk.classList.remove("dragging", "shifting");
        const wasResize = curB !== b0;
        mode = null;
        if (wasResize) {
          void (async () => {
            if (x.kind === "plan") await this.store.setField(x.item, "en", minToHHMM(curB));
            else await this.store.setLogTime(x.item, minToHHMM(curA), minToHHMM(curB));
            new Notice(t("\u5DF2\u6539\u5230 {a}\u2013{b}", { a: minToHHMM(curA), b: minToHHMM(curB) }), 2500);
            await this.refresh();
          })();
        }
        return;
      }
      if (mode && !moved) {
        mode = null;
        blk.removeClass("dragging");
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
            if (x.item.done) await this.store.setDoneAt({ ...x.item, plan: target }, target);
          }
          if (curA !== a0 || shiftDay) {
            await this.store.setField(x.item, "st", st);
            await this.store.setField(x.item, "en", en);
          }
          if (shiftDay || curA !== a0) new Notice(shiftDay ? t("\u5DF2\u632A\u5230 {d} {a}\u2013{b}", { d: addDays(day, shiftDay), a: st, b: en }) : t("\u5DF2\u6539\u5230 {a}\u2013{b}", { a: st, b: en }), 2500);
        } else {
          if (shiftDay) await this.store.moveLogToDate(x.item, addDays(day, shiftDay));
          await this.store.setLogTime(x.item, st, en);
          if (shiftDay || curA !== a0) new Notice(shiftDay ? t("\u8BB0\u5F55\u5DF2\u632A\u5230 {d}", { d: addDays(day, shiftDay) }) : t("\u5DF2\u6539\u5230 {a}\u2013{b}", { a: st, b: en }), 2500);
        }
        await this.refresh();
      })();
    };
    blk.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      mode = ev.target.classList.contains("tlt-wgrip") ? "resize" : "move";
      y0 = ev.clientY;
      x0 = ev.clientX;
      a0 = x.a;
      b0 = x.b;
      curA = x.a;
      curB = x.b;
      blk.classList.add("dragging");
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
    blk.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (moved) {
        moved = false;
        return;
      }
      this.openBlock(x);
    });
    blk.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.blockMenu(x.kind, x.item, { x: ev.clientX, y: ev.clientY });
    });
  }
  /**
   * 月视图：6×7 格，每格最多 4 行（前 3 条 + 「+N 个」）。
   * 格子里只做"看一眼密度 + 点开详情"，不给拖拽（macOS 也是切到日/周再动）。
   */
  /** 新建里程碑：当前选了项目就直接起名；没选就先问是哪个项目 */
  async newMilestone() {
    const proj = this.proj;
    if (!proj) {
      await newMilestoneFlow(this.app, this.store, () => this.render());
      return;
    }
    new PromptModal(this.app, t("\u65B0\u5EFA\u91CC\u7A0B\u7891"), t("\u91CC\u7A0B\u7891\u540D\uFF08\u9879\u76EE\u6587\u4EF6\u91CC\u7684 ## \u5C0F\u8282\uFF09"), async (name) => {
      const ok = await this.store.addMilestone(proj, name);
      if (!ok) {
        new Notice(t("\u6CA1\u52A0\u6210\uFF1A\u540D\u5B57\u7A7A\u4E86\uFF0C\u6216\u8005\u8FD9\u4E2A\u91CC\u7A0B\u7891\u5DF2\u7ECF\u5728\u4E86"));
        return;
      }
      await this.store.load();
      await this.render();
      new Notice(t("\u5DF2\u5728 {p} \u52A0\u4E86\u91CC\u7A0B\u7891\uFF1A{n}", { p: proj, n: name }));
    }).open();
  }
  paneCalMonth() {
    const p = el("div", "tlt-pane");
    const start = this.store.settings.weekStart === 0 ? 0 : 1;
    const sel = D(this.viewDate);
    const monthKey = `${sel.getFullYear()}-${String(sel.getMonth() + 1).padStart(2, "0")}`;
    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());
    const grid = el("div", "tlt-mgrid");
    const head = el("div", "tlt-mhead");
    for (let i = 0; i < 7; i++) head.appendChild(el("div", "tlt-mhd", weekday2((start + i) % 7)));
    p.appendChild(head);
    monthGrid(this.viewDate, start).forEach((k) => {
      const d = D(k);
      const cell = el("div", "tlt-mcell" + (k.startsWith(monthKey) ? "" : " out") + (k === todayISO() ? " today" : "") + (k === this.viewDate ? " sel" : ""));
      cell.dataset.day = k;
      const num = el("div", "tlt-mdnum");
      num.dataset.goday = "1";
      num.append(el("span", "", String(d.getDate())));
      const blocks = this.blocksOn(k);
      if (blocks.length) num.appendChild(el("span", "tlt-mdc", t("{n} \u6761", { n: blocks.length })));
      cell.appendChild(num);
      const list = el("div", "tlt-mlist");
      const shown = blocks.slice(0, blocks.length > 4 ? 4 : blocks.length);
      shown.forEach((b) => {
        const row2 = el("div", "tlt-mrow " + b.kind + (b.done ? " done" : ""));
        row2.style.setProperty("--hue", this.hueFor(b.item.id, /* @__PURE__ */ new Set()));
        row2.append(el("span", "tlt-mrt", b.st ? b.st : t("\u5168\u5929")), el("span", "tlt-mrn", b.title));
        row2.title = `${b.title}
${b.st || ""}${b.en ? "\u2013" + b.en : ""}`;
        row2.onclick = (ev) => {
          ev.stopPropagation();
          this.openBlock(b);
        };
        list.appendChild(row2);
      });
      if (blocks.length > 4) {
        const more = el("div", "tlt-mmore", t("+{n} \u4E2A", { n: blocks.length - shown.length }));
        more.title = blocks.slice(shown.length).map((b) => b.title).join("\n");
        more.onclick = (ev) => {
          ev.stopPropagation();
          this.viewDate = k;
          this.calView = "d";
          void this.render();
        };
        list.appendChild(more);
      }
      cell.appendChild(list);
      grid.appendChild(cell);
    });
    p.appendChild(grid);
    return p;
  }
  /**
   * 年视图：一整年铺成一张热力图——**一列一周、一行一周里的第几天**（GitHub 那种）。
   * 好处是 53 周 × 7 天只占一百来像素高，正常窗口一屏放得下，不用滚；
   * 窗口窄了才会横向滚动，那时自动把**当月**带到中间来。
   * 颜色四档：空 / 1–2 条 / 3–4 条 / 5 条以上。
   */
  paneCalYear() {
    const p = el("div", "tlt-pane");
    const year = D(this.viewDate).getFullYear();
    const start = this.store.settings.weekStart === 0 ? 0 : 1;
    const counts = this.yearCounts(year);
    const lvl = (n) => n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : 3;
    p.appendChild(this.rhythm());
    p.appendChild(this.calBar());
    const legend = el("div", "tlt-ylg");
    legend.append(
      el("span", "", t("\u6DE1\uFF1D\u6CA1\u6709\u65E5\u7A0B\uFF0C\u8D8A\u6DF1\u8D8A\u5FD9\uFF1A")),
      el("i", "tlt-ycell lg l0"),
      el("span", "tlt-ylgt", t("1\u20132 \u6761")),
      el("i", "tlt-ycell lg l1"),
      el("span", "tlt-ylgt", t("3\u20134 \u6761")),
      el("i", "tlt-ycell lg l2"),
      el("span", "tlt-ylgt", t("5 \u6761\u4EE5\u4E0A")),
      el("i", "tlt-ycell lg l3"),
      el("span", "tlt-ylgt", t("\uFF08\u70B9\u67D0\u5929\u8FDB\u90A3\u4E00\u5929\uFF09"))
    );
    p.appendChild(legend);
    const jan1 = `${year}-01-01`, dec31 = `${year}-12-31`;
    const firstDay = weekStartOf(jan1, start);
    const lastDay = addDays(weekStartOf(dec31, start), 6);
    const weeks = [];
    for (let d = firstDay; d <= lastDay; d = addDays(d, 7)) {
      weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
    }
    const scroll = el("div", "tlt-yheat-scroll");
    const heat = el("div", "tlt-yheat");
    const mrow = el("div", "tlt-yhrow tlt-yhm");
    mrow.appendChild(el("i", "tlt-yhgut"));
    const monthAt = /* @__PURE__ */ new Map();
    weeks.forEach((w, i) => {
      w.forEach((k) => {
        if (!k.startsWith(`${year}-`)) return;
        const m = Number(k.slice(5, 7));
        if (!monthAt.has(m)) monthAt.set(m, i);
      });
    });
    weeks.forEach((_, i) => {
      const m = [...monthAt.entries()].find(([, col]) => col === i)?.[0];
      mrow.appendChild(el("i", "tlt-yhmtxt", m ? t("{n} \u6708", { n: m }) : ""));
    });
    heat.appendChild(mrow);
    for (let row2 = 0; row2 < 7; row2++) {
      const r = el("div", "tlt-yhrow");
      r.appendChild(el("i", "tlt-yhgut", weekday2((start + row2) % 7)));
      weeks.forEach((w) => {
        const k = w[row2];
        const inYear = k.startsWith(`${year}-`);
        const n = counts.get(k) || 0;
        const cell = el("i", `tlt-ycell l${lvl(n)}` + (inYear ? " in" : " out") + (k === todayISO() ? " today" : ""));
        cell.dataset.day = k;
        cell.title = `${k} \xB7 ${n ? t("{n} \u6761\u65E5\u7A0B", { n }) : t("\u6CA1\u6709\u65E5\u7A0B")}`;
        r.appendChild(cell);
      });
      heat.appendChild(r);
    }
    scroll.appendChild(heat);
    p.appendChild(scroll);
    const centerOnMonth = () => {
      try {
        const box = this.contentEl.querySelector(".tlt-yheat-scroll");
        if (!box) return 0;
        const mid = `${year}-${String(D(this.viewDate).getMonth() + 1).padStart(2, "0")}-15`;
        const cur = box.querySelector(`.tlt-ycell[data-day="${mid}"]`);
        const row2 = box.querySelector(".tlt-yhrow:not(.tlt-yhm)");
        const need = row2 ? row2.scrollWidth : box.scrollWidth;
        if (!cur || need <= box.clientWidth + 4) return 0;
        const r = cur.getBoundingClientRect(), b = box.getBoundingClientRect();
        const delta = r.left + r.width / 2 - (b.left + b.width / 2);
        if (Math.abs(delta) < 2) return 0;
        box.scrollLeft = Math.max(0, box.scrollLeft + delta);
        return Math.abs(delta);
      } catch {
        return 0;
      }
    };
    window.setTimeout(() => {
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
  applyCalendarFocus() {
    const focus = this.focusPending;
    if (focus === null) return;
    const box = this.contentEl.querySelector(".tlt-daygrid") ?? this.contentEl.querySelector(".tlt-wscroll");
    if (!box) {
      if (this.focusTries++ < 20) window.setTimeout(() => this.applyCalendarFocus(), 150);
      else this.focusTries = 0;
      return;
    }
    if (box.clientHeight < 80) {
      if (this.focusTries++ < 20) window.setTimeout(() => this.applyCalendarFocus(), 150);
      else this.focusTries = 0;
      return;
    }
    this.focusTries = 0;
    const perHour = box.classList.contains("tlt-daygrid") ? HOUR_PX : HOUR_css();
    const target = Math.max(0, (focus - DAY_FROM) / 60 * perHour - (this.focusTop ? 0 : box.clientHeight * 0.42));
    if (Math.abs(box.scrollTop - target) > 2) box.scrollTop = target;
    if (target > 40 && box.scrollTop < 8) {
      if (this.focusTries++ < 24) {
        window.requestAnimationFrame(() => this.applyCalendarFocus());
        window.setTimeout(() => this.applyCalendarFocus(), 120);
      } else this.focusTries = 0;
      return;
    }
    this.focusTries = 0;
    this.focusPending = null;
  }
  /** 视图拿到/换掉真实尺寸时（Obsidian 会调）：高度重算 + 补做一次"定位到现在" */
  onResize() {
    this.fitCalendarHeight();
    this.reapplyStoredScroll();
    this.applyCalendarFocus();
  }
  fitCalendarHeight() {
    const work = this.contentEl.querySelector(".tlt-work");
    if (!work) return;
    if (work.clientHeight < 200) return;
    const sc = this.tier === "phone" ? null : this.contentEl.querySelector(".tlt-wscroll");
    if (sc) {
      const room = work.clientHeight - (sc.getBoundingClientRect().top - work.getBoundingClientRect().top) - 32;
      const box = Math.max(320, room);
      if (Math.abs(box - sc.clientHeight) > 4) sc.style.height = `${box}px`;
    }
    const day = this.tier === "phone" ? null : this.contentEl.querySelector(".tlt-daygrid");
    if (day) {
      const room = work.clientHeight - (day.getBoundingClientRect().top - work.getBoundingClientRect().top) - 32;
      const box = Math.max(420, room);
      if (Math.abs(box - day.clientHeight) > 4) day.style.height = `${box}px`;
    }
  }
  paneMilestones() {
    const p = el("div", "tlt-pane");
    const ms = this.store.milestones(this.proj || void 0).filter((m) => !this.q || m.name.includes(this.q) || (m.project || "").includes(this.q) || m.tasks.some((t2) => t2.title.includes(this.q)));
    const isDone = (m) => this.store.milestoneDone(m);
    const active = ms.filter((m) => !isDone(m));
    const finished = ms.filter(isDone);
    const head = el("div", "tlt-pane-h");
    head.append(el("span", "", t("{a} \u4E2A\u91CC\u7A0B\u7891 \xB7 {b} \u5F00\u5C55\u4E2D \xB7 {c} \u5DF2\u5B8C\u6210", { a: ms.length, b: active.length, c: finished.length })));
    head.appendChild(el("span", "tlt-spacer"));
    head.appendChild(this.sortControl("milestone"));
    const addMs = el("button", "tlt-btn", t("\uFF0B \u65B0\u5EFA\u91CC\u7A0B\u7891"));
    addMs.dataset.newms = "1";
    addMs.onclick = () => {
      void this.newMilestone();
    };
    head.appendChild(addMs);
    p.appendChild(head);
    this.qChip(p);
    const selDesc = this.proj ? this.store.projectDesc(this.proj) : "";
    if (selDesc) p.appendChild(el("div", "tlt-pane-sub", selDesc));
    if (!ms.length) p.appendChild(el("div", "tlt-empty", t("\u4EFB\u52A1\u6587\u4EF6\u91CC\u7528\u300C## \u91CC\u7A0B\u7891\u540D\u300D\u5206\u8282\uFF0C\u8FD9\u91CC\u5C31\u4F1A\u51FA\u73B0\u91CC\u7A0B\u7891\u3002")));
    const paintGroup = (group, list) => {
      if (!list.length) return;
      const gh = el("div", "tlt-ms-group");
      gh.append(el("span", "", group), el("span", "tlt-mgc", String(list.length)));
      p.appendChild(gh);
      list.forEach((m) => {
        const done = m.tasks.filter((t2) => t2.done).length;
        const pct = m.tasks.length ? Math.round(done / m.tasks.length * 100) : 0;
        const card = el("div", "tlt-ms" + (this.expanded.has(m.name) ? " open" : ""));
        card.dataset.ms = m.name;
        card.addEventListener("contextmenu", (ev) => {
          ev.preventDefault();
          this.milestoneMenu(card, m, { x: ev.clientX, y: ev.clientY });
        });
        const h = el("div", "tlt-ms-h");
        const dot = el("span", "tlt-dot");
        dot.addClass("k-ms");
        const nameEl = el("span", "tlt-ms-n", m.name);
        const edit = el("button", "tlt-ms-edit", "\u270E");
        edit.title = t("\u7F16\u8F91\u91CC\u7A0B\u7891");
        edit.onclick = (ev) => {
          ev.stopPropagation();
          this.promptRenameMilestone(m);
        };
        const doneNow = isDone(m);
        const allDone = !doneNow && this.store.milestoneTasksAllDone(m);
        const toggler = el("button", "tlt-ms-edit tlt-ms-toggle");
        svgIcon(toggler, doneNow ? "undo" : "check", 12);
        if (allDone) toggler.addClass("auto");
        toggler.dataset.msdone = `${m.project}::${m.name}`;
        toggler.title = doneNow ? t("\u6807\u8BB0\u4E3A\u8FDB\u884C\u4E2D") : t("\u6807\u4E3A\u5DF2\u5B8C\u6210");
        toggler.onclick = (ev) => {
          ev.stopPropagation();
          void (async () => {
            const openCnt = m.tasks.filter((t2) => !t2.done).length;
            const ok = await this.store.setMilestoneDone(m.project, m.name, !doneNow);
            if (!ok) {
              new Notice(t("\u6CA1\u6539\u6210\u529F\uFF1A\u6CA1\u627E\u5230\u8FD9\u4E2A\u91CC\u7A0B\u7891\u6240\u5728\u7684\u5C0F\u8282"));
              return;
            }
            await this.store.load();
            await this.render();
            if (!doneNow && openCnt) {
              new Notice(t("\u5DF2\u6807\u4E3A\u5B8C\u6210\uFF1A{n}\uFF08\u91CC\u9762\u8FD8\u6709 {m} \u6761\u4EFB\u52A1\u6CA1\u52FE\u5B8C\uFF0C\u53EA\u662F\u63D0\u9192\uFF0C\u4E0D\u6539\u5B83\u4EEC\uFF09", { n: m.name, m: openCnt }), 5e3);
            } else {
              new Notice(doneNow ? t("\u5DF2\u9000\u56DE\u8FDB\u884C\u4E2D\uFF1A{n}", { n: m.name }) : t("\u5DF2\u6807\u4E3A\u5B8C\u6210\uFF1A{n}", { n: m.name }), 2500);
            }
          })();
        };
        h.append(dot, nameEl, el("span", "tlt-ms-p", m.project));
        const bar = el("span", "tlt-pbar small");
        const fill = el("i");
        fill.style.width = pct + "%";
        bar.appendChild(fill);
        if (allDone) {
          const nudge = el("span", "tlt-ms-nudge", t("\u53EF\u6807\u5B8C\u6210"));
          h.appendChild(nudge);
        }
        const leftover = m.meta?.done ? m.tasks.filter((t2) => !t2.done).length : 0;
        if (leftover) {
          const warn = el("span", "tlt-ms-warnmark", "\u26A0");
          warn.title = t("\u624B\u52A8\u6807\u7684\u5B8C\u6210\uFF0C\u91CC\u9762\u8FD8\u6709 {n} \u6761\u4EFB\u52A1\u6CA1\u52FE\u5B8C", { n: leftover });
          h.appendChild(warn);
        }
        h.append(el("span", "tlt-spacer"), bar, el("span", "tlt-ms-c", `${done}/${m.tasks.length}`), toggler, edit);
        card.appendChild(h);
        if (this.expanded.has(m.name)) {
          const body = el("div", "tlt-ms-b");
          if (m.meta?.done && m.tasks.some((t2) => !t2.done)) {
            body.appendChild(el("div", "tlt-ms-warn", t("\u8FD9\u6761\u662F\u624B\u52A8\u6807\u7684\u5B8C\u6210\uFF0C\u91CC\u9762\u8FD8\u6709 {n} \u6761\u4EFB\u52A1\u6CA1\u52FE\u5B8C", { n: m.tasks.filter((t2) => !t2.done).length })));
          }
          this.sortTasks(m.tasks).forEach((t2) => body.appendChild(this.taskRow(t2)));
          card.appendChild(body);
        }
        p.appendChild(card);
      });
    };
    const sortMs = (list) => this.sortBy("milestone", list, (m) => m.name, (m) => {
      const by = this.sortCfg("milestone").by;
      if (by === "progress") return this.pctOf(m.tasks);
      if (by === "created") return this.edgeDate(m.tasks, "created", true);
      if (by === "due") return this.edgeDate(m.tasks, "due", false);
      return null;
    });
    paintGroup(t("\u5F00\u5C55\u4E2D"), sortMs(active));
    paintGroup(t("\u5DF2\u5B8C\u6210"), sortMs(finished));
    return p;
  }
  /* ---------- 右栏：消息 ---------- */
  /** 消息中心浮层：外壳负责定位与滑入，内容仍是 rail()（样式一点不动） */
  msgsFloat() {
    const wrap = el("div", "tlt-msgs-float");
    const r = this.rail(true);
    r.removeClass("in-drawer");
    r.addClass("in-float");
    wrap.appendChild(r);
    return wrap;
  }
  /** 关掉消息中心浮层（点 ✕ 或点工作台都会走这里） */
  async closeMsgs() {
    if (!this.msgsOpen) return;
    this.msgsOpen = false;
    await this.render();
  }
  rail(inDrawer = false) {
    const r = el("aside", inDrawer ? "tlt-msgs in-drawer" : "tlt-msgs");
    if (this.railOff && !inDrawer) {
      r.addClass("off");
      const reopen = el("button", "tlt-fold-btn");
      const phone = this.tier === "phone";
      svgIcon(reopen, phone ? "menu" : "chev-l");
      reopen.title = phone ? t("\u6253\u5F00\u6D88\u606F") : t("\u5C55\u5F00\u6D88\u606F\u680F");
      reopen.onclick = () => {
        if (phone) this.openDrawer("rail");
        else void this.setPanels({ railCollapsed: false });
      };
      r.appendChild(reopen);
      return r;
    }
    const head = el("div", "tlt-msgs-h");
    const unread = this.allMsgs().filter((m) => !m.read_ && m.state !== "ended").length;
    head.append(el("b", "", t("\u6D88\u606F")));
    const badge = el("span", "tlt-badge", String(unread));
    head.appendChild(badge);
    const expand = el("button", "tlt-expand-btn");
    expand.dataset.expand = "1";
    expand.title = t("\u5728\u72EC\u7ACB\u9875\u6253\u5F00\u6D88\u606F\u4E2D\u5FC3");
    expand.setAttribute("aria-label", t("\u5728\u72EC\u7ACB\u9875\u6253\u5F00\u6D88\u606F\u4E2D\u5FC3"));
    const exIco = el("span", "tlt-expand-i");
    svgIcon(exIco, "expand", 12);
    expand.appendChild(exIco);
    head.appendChild(expand);
    const fold = el("button", "tlt-fold-btn");
    svgIcon(fold, "close");
    fold.title = t("\u6536\u8D77\u6D88\u606F");
    fold.dataset.msgsclose = "1";
    fold.onclick = () => {
      void this.closeMsgs();
    };
    head.appendChild(fold);
    r.appendChild(head);
    const list = el("div", "tlt-mtl");
    const items = this.allMsgs().sort((a, b) => a.date.localeCompare(b.date));
    let last = "";
    items.forEach((m) => {
      if (m.date !== last) {
        const d = D(m.date);
        list.appendChild(el("div", "tlt-mday" + (m.date === todayISO() ? " today" : ""), `${d.getMonth() + 1}/${d.getDate()} \xB7 ${t("\u5468{w}", { w: weekday2(d.getDay()) })}`));
        last = m.date;
      }
      const n = el("div", "tlt-mnode" + (m.star ? " star" : "") + (m.read_ ? " read" : "") + (m.state === "ended" ? " ended" : ""));
      n.dataset.msg = m.id;
      const dot = el("span", "tlt-nd");
      dot.style.background = KIND_COLOR2[m.kind];
      n.appendChild(dot);
      const nh = el("div", "tlt-nh");
      nh.append(el("span", "tlt-nm", m.title));
      if (m.star) {
        const sk = el("span", "tlt-sk");
        svgIcon(sk, "star", 11);
        nh.appendChild(sk);
      }
      n.appendChild(nh);
      n.appendChild(el(
        "div",
        "tlt-nm2",
        `${kindLabel(m.kind)}${m.place ? " \xB7 " + m.place : ""}${m.state === "ended" ? t(" \xB7 \u5DF2\u7ED3\u675F") : ""}`
      ));
      list.appendChild(n);
    });
    if (!items.length) list.appendChild(el("div", "tlt-empty", t("\u8FD8\u6CA1\u6709\u6D88\u606F\u3002\u5728 feeds/ \u91CC\u5EFA\u4E00\u4E2A\u6E90\uFF0C\u6216\u70B9 \uFF0B \u53D1\u5E03\u4E00\u6761\u3002")));
    r.appendChild(list);
    const foot = el("div", "tlt-mfoot", t("\u6E90 {s} \xB7 \u6D88\u606F {m}", { s: this.store.feeds.length, m: items.length }));
    r.appendChild(foot);
    return r;
  }
  allMsgs() {
    return this.store.feeds.flatMap((f) => f.items);
  }
  /* ---------- 交互 ---------- */
  bindInputs(root) {
    root.querySelectorAll("[data-stepadd]").forEach((input) => {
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
          const again = this.contentEl.querySelector(`[data-stepadd="${task.id}"]`);
          if (again) {
            again.focus();
            again.setSelectionRange(again.value.length, again.value.length);
          }
        })();
      });
    });
    const search = root.querySelector("[data-search]");
    if (search) {
      let composing = false;
      search.addEventListener("compositionstart", () => {
        composing = true;
      });
      search.addEventListener("compositionend", () => {
        composing = false;
        this.q = search.value.trim();
        void this.render();
      });
      search.addEventListener("input", () => {
        if (composing) return;
        this.q = search.value.trim();
        void this.render();
      });
    }
    const ideaNew = root.querySelector("[data-ideanew]");
    const ideaPrev = root.querySelector("[data-ideaprev]");
    if (ideaNew && ideaPrev) {
      const paint = () => {
        const c = parseIdeaText(ideaNew.value.trim());
        if (!c.tags.length) {
          ideaPrev.empty();
          ideaPrev.addClass("hide");
          return;
        }
        ideaPrev.removeClass("hide");
        ideaPrev.empty();
        ideaPrev.createSpan({ cls: "tlt-pv-l", text: t("\u8BC6\u522B\u5230") });
        c.tags.forEach((tg) => {
          ideaPrev.createSpan({ cls: "tlt-pv on", text: `#${tg}` });
        });
      };
      ideaNew.addEventListener("input", paint);
      paint();
    }
    if (ideaNew) {
      ideaNew.addEventListener("keydown", (e) => {
        void (async () => {
          if (e.key !== "Enter") return;
          const v = e.target.value.trim();
          if (!v) return;
          const parsed = parseIdeaText(v);
          await this.store.addIdea({ title: parsed.title, tags: parsed.tags });
          await this.refresh();
          new Notice(t("\u5DF2\u6536\u8FDB\u60F3\u6CD5\u6C60"));
        })();
      });
    }
  }
  /** 空白处点击 → 按坐标算时间 */
  /** 周视图里点某个高度＝那天几点（15 分钟一档） */
  timeAtY(clientY) {
    const inner = this.contentEl.querySelector(".tlt-winner");
    if (!inner) return void 0;
    const top = inner.getBoundingClientRect().top;
    const raw = DAY_FROM + (clientY - top) / HOUR_css() * 60;
    const mins = Math.max(DAY_FROM, Math.min(DAY_TO - 60, floorToHalfHour(raw)));
    return minToHHMM(mins);
  }
  /** 日历搜索的命中项：按标题匹配"有时间的块"（记录 + 排过期/有时间的任务） */
  calSearchHits() {
    const q = this.q.trim();
    if (!q) return [];
    const out = [];
    for (const l of this.store.logs) {
      if (!l.due || !l.title.includes(q)) continue;
      out.push({ day: l.due, st: l.st, en: l.en, title: l.title });
    }
    for (const t2 of this.store.tasks) {
      if (t2.kind !== "task" || !t2.title.includes(q)) continue;
      const day = dayOfBlock(t2);
      if (!day || !t2.st && !t2.en) continue;
      out.push({ day, st: t2.st, en: t2.en, title: t2.title });
    }
    const today = todayISO();
    return out.sort((a, b) => Math.abs(Date.parse(a.day) - Date.parse(today)) - Math.abs(Date.parse(b.day) - Date.parse(today)));
  }
  /** 跳到某个块：切到那天的日视图、滚到它的时间，并把那个块闪两下 */
  async gotoCalendarHit(day, title) {
    const l = this.store.logs.find((x) => x.due === day && x.title === title);
    const t2 = this.store.tasks.find((x) => x.kind === "task" && x.title === title && dayOfBlock(x) === day);
    const st = l?.st || t2?.st || "";
    this.viewDate = day;
    this.calView = "d";
    this.scrollToMin = st ? hhmmToMin(st) : null;
    this.flashTitle = title;
    await this.render();
    window.setTimeout(() => {
      const blk = Array.from(this.contentEl.querySelectorAll(".tlt-blk")).find((b) => (b.querySelector(".tlt-blk-t")?.textContent ?? "").trim() === title);
      if (!blk) return;
      blk.classList.add("tlt-flash");
      window.setTimeout(() => blk.classList.remove("tlt-flash"), 1900);
    }, 60);
  }
  async onClick(ev) {
    const t2 = ev.target;
    const pick = (sel) => {
      const hit = t2.closest(sel);
      return hit && this.contentEl.contains(hit) ? hit : null;
    };
    if (pick("[data-msgs]")) {
      this.msgsOpen = !this.msgsOpen;
      await this.render();
      return;
    }
    if (pick("[data-msgsclose]")) {
      await this.closeMsgs();
      return;
    }
    if (pick("[data-star]")) {
      this.openSheet(t("\u661F\u56FE"), () => this.starMap());
      return;
    }
    const dr = pick("[data-drawer]");
    if (dr) {
      this.openDrawer(dr.dataset.drawer === "rail" ? "rail" : "side");
      return;
    }
    const calgoto = pick("[data-calgoto]");
    if (calgoto) {
      const [day2, title] = (calgoto.dataset.calgoto || "").split("|");
      await this.gotoCalendarHit(day2, title);
      return;
    }
    const tab = pick("[data-tab]");
    if (tab) {
      this.tab = tab.dataset.tab;
      await this.render();
      return;
    }
    const day = pick("[data-day]");
    if (day && !pick("[data-slotgrid]")) {
      const k = day.dataset.day ?? "";
      const wkCol = pick(".tlt-wcol[data-day]");
      const mCell = pick(".tlt-mcell[data-day]");
      if (!pick("[data-goday]") && (wkCol || mCell)) {
        const startAt = wkCol ? this.timeAtY(ev.clientY) : k === todayISO() ? minToHHMM(nowHalfHour()) : void 0;
        new QuickLogModal(this.app, this.store, k, () => {
          void this.refresh();
        }, startAt).open();
        return;
      }
      if (this.calView !== "d") this.calView = "d";
      this.viewDate = k;
      await this.render();
      return;
    }
    const more = pick("[data-unsmore]");
    if (more) {
      this.unsMoreFor = this.unsMoreFor === this.viewDate ? "" : this.viewDate;
      await this.render();
      return;
    }
    const daywho = pick("[data-daywho]");
    if (daywho) {
      this.store.settings.dayWho = daywho.dataset.daywho === "all" ? "all" : "me";
      const p = this.plugin;
      try {
        await p.saveUiState?.();
      } catch {
      }
      await this.render();
      return;
    }
    const dayscope = pick("[data-dayscope]");
    if (dayscope) {
      const v = dayscope.dataset.dayscope;
      this.store.settings.dayScope = v === "work" || v === "personal" ? v : "all";
      const p2 = this.plugin;
      try {
        await p2.saveUiState?.();
      } catch {
      }
      await this.render();
      return;
    }
    const calview = pick("[data-calview]");
    if (calview) {
      this.calView = calview.dataset.calview || "d";
      await this.render();
      return;
    }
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
      await this.render();
      return;
    }
    if (pick("[data-today]")) {
      this.viewDate = todayISO();
      await this.render();
      return;
    }
    const msCard = pick("[data-ms]");
    if (msCard && !ev.target.closest("[data-task],[data-ck]")) {
      const key = msCard.dataset.ms ?? "";
      const hit = this.store.milestones().find((m) => m.name === key);
      this.msSel = hit ? { project: hit.project, name: hit.name } : null;
      if (this.expanded.has(key)) this.expanded.delete(key);
      else this.expanded.add(key);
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
    if (tagBtn) {
      this.taskTag = tagBtn.dataset.tag || null;
      await this.render();
      return;
    }
    const staffDim = pick("[data-staffdim]");
    if (staffDim) {
      this.staffDim = staffDim.dataset.staffdim || "m";
      await this.render();
      return;
    }
    const dim = pick("[data-dim]");
    if (dim) {
      this.taskDim = dim.dataset.dim;
      await this.render();
      return;
    }
    const rv = pick("[data-rhythm]");
    if (rv) {
      this.rhythmView = rv.dataset.rhythm;
      await this.render();
      return;
    }
    const period = pick("[data-period]");
    if (period) {
      this.period = period.dataset.period;
      await this.render();
      return;
    }
    const pedit = pick("[data-projedit]");
    if (pedit) {
      const name = pedit.dataset.projedit ?? "";
      new ProjectInfoModal(this.app, this.store, name, (info) => {
        void (async () => {
          if (info?.renamed) await this.store.load();
          if (info?.renamed && this.proj === info.from) {
            this.proj = info.to;
            this.plugin.setActiveProject(this.proj);
          }
          await this.render();
        })();
      }).open();
      return;
    }
    const proj = pick("[data-proj]");
    if (proj) {
      const name = proj.dataset.proj ?? "";
      this.proj = this.proj === name ? null : name;
      this.plugin.setActiveProject(this.proj);
      await this.render();
      return;
    }
    if (pick("[data-projclear]")) {
      this.proj = null;
      this.plugin.setActiveProject(null);
      await this.render();
      return;
    }
    if (pick("[data-qclear]")) {
      this.q = "";
      await this.render();
      return;
    }
    if (pick("[data-qclear2]")) {
      this.quick = null;
      await this.render();
      return;
    }
    if (pick("[data-qclear3]")) {
      this.staffOnly = null;
      await this.render();
      return;
    }
    if (pick("[data-panelopen]")) {
      void this.plugin.togglePanel();
      return;
    }
    if (pick("[data-newtask]")) {
      this.openNewTask();
      return;
    }
    if (pick("[data-ideanewmodal]")) {
      new IdeaModal(this.app, this.store, void 0, () => this.refresh()).open();
      return;
    }
    if (pick("[data-expand]")) {
      await this.plugin.activateMessages();
      return;
    }
    const ck = pick("[data-ck]");
    if (ck) {
      ev.stopPropagation();
      const task2 = this.findTask(ck.dataset.ck ?? "");
      if (task2) {
        if (!task2.done && task2.steps.length) {
          const open = task2.steps.filter((x) => !x.done).length;
          if (open) new Notice(t("\u8FD8\u6709 {n} \u4E2A\u5B50\u9879\u6CA1\u52FE\uFF08\u8FD9\u6B21\u5148\u8BB0\u5B8C\u6210\uFF09", { n: open }), 4e3);
        }
        await this.store.toggleTask(task2);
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
    const msg = pick("[data-msg]");
    if (msg) {
      const m = this.allMsgs().find((x) => x.id === msg.dataset.msg);
      if (m) new MsgModal(this.app, this.store, m, () => this.refresh()).open();
      return;
    }
    const sched = pick("[data-sched]");
    if (sched) {
      const t3 = this.findTask(sched.dataset.sched ?? "");
      if (t3) await this.scheduleTask(t3);
      return;
    }
    const msPeek = pick("[data-mspeek]");
    if (msPeek) {
      const [proj2, name] = (msPeek.dataset.mspeek ?? "").split("::");
      const ms = this.store.milestones(proj2).find((m) => m.name === name);
      if (ms) {
        new MilestonePeekModal(this.app, this.store, ms, () => {
          this.tab = "ms";
          this.proj = proj2 || null;
          this.expanded.add(name);
          void this.render();
        }).open();
      }
      return;
    }
    const peek = pick("[data-peek]");
    if (peek) {
      const t3 = this.findTask(peek.dataset.peek ?? "");
      if (t3) new TaskPeekModal(this.app, this.store, t3, () => {
        new TaskModal(this.app, this.store, t3, () => this.refresh()).open();
      }).open();
      return;
    }
    const ring = pick("[data-steps]");
    if (ring) {
      const id = ring.dataset.steps ?? "";
      if (this.expandedSteps.has(id)) this.expandedSteps.delete(id);
      else this.expandedSteps.add(id);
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
      const mins = Math.max(DAY_FROM, Math.min(DAY_TO - 60, floorToHalfHour(DAY_FROM + y / HOUR_PX * 60)));
      new QuickLogModal(this.app, this.store, this.viewDate, () => this.refresh(), minToHHMM(mins)).open();
    }
  }
  /**
   * 日程块：拖动改时间、拖底边改结束时间、右键出菜单。
   * 时间只按 5 分钟吸附；松手才落盘（拖的过程中只动画面）。
   */
  wireDrag(blk, body, opts) {
    const grip = el("div", "tlt-blk-grip");
    grip.title = t("\u62D6\u52A8\u6539\u7ED3\u675F\u65F6\u95F4");
    blk.appendChild(grip);
    let mode = null;
    let y0 = 0, a0 = opts.a, b0 = opts.b, curA = opts.a, curB = opts.b;
    const snap = (m) => Math.round(m / 5) * 5;
    const clamp = (a, b) => {
      const A = Math.max(DAY_FROM, Math.min(DAY_TO - 15, a));
      const B = Math.max(A + 15, Math.min(DAY_END_WRITE, b));
      return { A, B };
    };
    const paint = (A, B) => {
      blk.style.top = `${(A - DAY_FROM) / 60 * HOUR_PX}px`;
      blk.style.height = `${Math.max(26, (B - A) / 60 * HOUR_PX)}px`;
      const m = body.querySelector(".tlt-blk-m");
      if (m) m.textContent = m.textContent?.replace(/^\d{2}:\d{2}[–-]\d{2}:\d{2}/, `${minToHHMM(A)}\u2013${minToHHMM(B)}`) ?? m.textContent;
    };
    blk.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.onMenu({ x: ev.clientX, y: ev.clientY });
    });
    let pressTimer = null;
    let pressAt = { x: 0, y: 0 };
    let touchPress = false;
    const beginDrag = (ev, m) => {
      mode = m;
      y0 = ev.clientY;
      a0 = curA;
      b0 = curB;
      blk.addClass("dragging");
      try {
        blk.setPointerCapture(ev.pointerId);
      } catch {
      }
    };
    blk.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const m = ev.target.classList.contains("tlt-blk-grip") ? "resize" : "move";
      if (ev.pointerType === "touch" && m === "move") {
        touchPress = true;
        pressAt = { x: ev.clientX, y: ev.clientY };
        pressTimer = window.setTimeout(() => {
          if (!touchPress) return;
          touchPress = false;
          beginDrag(ev, "move");
        }, 200);
        ev.stopPropagation();
        return;
      }
      beginDrag(ev, m);
      ev.stopPropagation();
      ev.preventDefault();
    });
    const cancelPress = () => {
      if (pressTimer !== null) {
        window.clearTimeout(pressTimer);
        pressTimer = null;
      }
      touchPress = false;
    };
    blk.addEventListener("pointermove", (ev) => {
      if (touchPress) {
        if (Math.abs(ev.clientX - pressAt.x) > 8 || Math.abs(ev.clientY - pressAt.y) > 8) cancelPress();
        return;
      }
      if (!mode) return;
      const d = snap((ev.clientY - y0) / HOUR_PX * 60);
      const r = mode === "move" ? clamp(a0 + d, a0 + d + (b0 - a0)) : clamp(a0, b0 + d);
      curA = r.A;
      curB = r.B;
      paint(curA, curB);
    });
    let dragged = false;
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
      if (moved) {
        dragged = true;
        void this.saveBlockTime(opts.kind, opts.id, curA, curB);
      }
    };
    blk.addEventListener("pointerup", finish);
    blk.addEventListener("pointercancel", finish);
  }
  /** 落盘：计划块写回任务的 [st::]/[en::]，记录块改行首的时间段 */
  async saveBlockTime(kind, id, a, b) {
    const st = minToHHMM(a), en = minToHHMM(b);
    if (kind === "plan") {
      const t2 = this.store.tasks.find((x) => x.id === id);
      if (!t2) return;
      await this.store.setField(t2, "st", st);
      await this.store.setField(t2, "en", en);
      t2.st = st;
      t2.en = en;
      new Notice(t("\u5DF2\u6539\u5230 {a}\u2013{b}", { a: st, b: en }), 2500);
    } else {
      const l = this.store.logs.find((x) => x.id === id);
      if (!l) return;
      await this.store.setLogTime(l, st, en);
      l.st = st;
      l.en = en;
      new Notice(t("\u5DF2\u6539\u5230 {a}\u2013{b}", { a: st, b: en }), 2500);
    }
  }
  /** 日程块右键菜单：编辑 / 删除（计划块是"取消排期"） */
  /**
   * 「改日期 / 时间…」：手动把一条日程挪到别的日子/时间段，不用先删再建。
   * 计划块：日期写 [plan::]（排期日），时间写 [st::]/[en::]——和拖动落盘同一套口径。
   * 记录块：日期=它记在哪一天，时间=行首那一段。
   */
  openBlockWhen(kind, item) {
    const day = kind === "plan" ? item.plan || todayISO() : item.due || todayISO();
    new BlockWhenModal(
      this.app,
      t("\u6539\u65E5\u7A0B"),
      { day, st: item.st || "09:00", en: item.en || "10:00" },
      async (d, st, en) => {
        if (kind === "plan") {
          await this.store.setField(item, "plan", d);
          await this.store.setField(item, "st", st);
          await this.store.setField(item, "en", en);
        } else {
          if (d !== item.due) await this.store.moveLogToDate(item, d);
          await this.store.setLogTime(item, st, en);
        }
        new Notice(t("\u5DF2\u6539\u5230 {d} {a}\u2013{b}", { d, a: st, b: en }), 2500);
        await this.refresh();
      }
    ).open();
  }
  /**
   * 恢复型定位：把"用户上次滚到的位置"补齐。
   * 挂载时的恢复写在 fitCalendarHeight 之前，而 fit 会改内容高度，可能把 scrollTop 清成 0；
   * 表现就是"拖动一个块，周视图就跳回 0 点"。这里在 fit 之后再压一次。
   */
  reapplyStoredScroll() {
    if (this.focusPending !== null) return;
    if (this.tab !== "today") return;
    if (this.calView === "d" && this.dayScroll && this.dayScroll.day === this.viewDate && this.dayScroll.top > 4) {
      const g = this.contentEl.querySelector(".tlt-daygrid");
      if (g && g.clientHeight > 80 && Math.abs(g.scrollTop - this.dayScroll.top) > 2) g.scrollTop = this.dayScroll.top;
    } else if (this.calView === "w" && this.weekScroll && this.weekScroll.day === this.viewDate && this.weekScroll.top > 4) {
      const w = this.contentEl.querySelector(".tlt-wscroll");
      if (w && w.clientHeight > 80 && Math.abs(w.scrollTop - this.weekScroll.top) > 2) w.scrollTop = this.weekScroll.top;
    }
  }
  blockMenu(kind, item, at) {
    const items = [];
    if (kind === "plan") {
      items.push({ label: t("\u6253\u5F00\u4EFB\u52A1"), onClick: () => new TaskModal(this.app, this.store, item, () => this.refresh()).open() });
      items.push({ label: t("\u6539\u65E5\u671F / \u65F6\u95F4\u2026"), onClick: () => this.openBlockWhen("plan", item) });
      items.push({ label: t("\u5199\u5907\u6CE8\u2026"), onClick: () => {
        const day = item.plan || todayISO();
        new NoteEntryModal(this.app, this.store, item, day, () => this.refresh()).open();
      } });
      items.push({ label: t("\u53D6\u6D88\u6392\u671F"), danger: true, onClick: () => {
        const day = item.plan || dayOfBlock(item);
        const hasNote = !!day && !!noteEntryText(item.note || "", day).trim();
        new ConfirmModal(this.app, {
          title: t("\u53D6\u6D88\u6392\u671F"),
          body: hasNote ? t("\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF1B**\u8FD9\u4E00\u5929\u7684\u5907\u6CE8**\uFF08{d}\uFF09\u4E5F\u4F1A\u4E00\u8D77\u5220\u6389\u3002", { d: day }) : t("\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF0C\u53EA\u6E05\u6389\u6392\u671F\u65E5\u4E0E\u65F6\u95F4\u6BB5\u3002"),
          ok: t("\u53D6\u6D88\u6392\u671F")
        }, async (ok) => {
          if (!ok) return;
          await this.store.setField(item, "plan", null);
          await this.store.setField(item, "st", null);
          await this.store.setField(item, "en", null);
          if (day && hasNote) await this.store.setTaskNoteEntry(item, day, "");
          new Notice(t("\u5DF2\u53D6\u6D88\u6392\u671F"), 2500);
          await this.refresh();
        }).open();
      } });
    } else if (kind === "tevent") {
      const task = this.store.tasks.find((x) => x.file === item.taskFile && x.title === item.title) ?? this.store.tasks.find((x) => x.file === item.taskFile);
      if (task) items.push({ label: t("\u6253\u5F00\u4EFB\u52A1"), onClick: () => new TaskModal(this.app, this.store, task, () => this.refresh()).open() });
      items.push({ label: t("\u6539\u65E5\u671F / \u65F6\u95F4\u2026"), onClick: () => this.openBlockWhen("tevent", item) });
      items.push({ label: t("\u5220\u9664\u8FD9\u4E2A\u65E5\u7A0B\u5757"), danger: true, onClick: () => {
        const day = item.due || this.viewDate;
        const hasNote = !!task && !!noteEntryText(task.note || "", day).trim();
        new ConfirmModal(this.app, {
          title: t("\u5220\u6389\u8FD9\u4E2A\u65E5\u7A0B\u5757"),
          body: hasNote ? t("\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF1B**\u8FD9\u4E00\u5929\u7684\u5907\u6CE8**\uFF08{d}\uFF09\u4E5F\u4F1A\u4E00\u8D77\u5220\u6389\u3002", { d: day }) : t("\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF0C\u53EA\u5220\u6389\u8FD9\u4E00\u5929\u6392\u7684\u5757\u3002"),
          ok: t("\u5220\u9664")
        }, async (ok) => {
          if (!ok) return;
          await this.store.deleteLog(item);
          if (task && hasNote) await this.store.setTaskNoteEntry(task, day, "");
          new Notice(t("\u5DF2\u5220\u6389\u8FD9\u4E2A\u65E5\u7A0B\u5757\uFF08\u4EFB\u52A1\u672C\u8EAB\u4FDD\u7559\uFF09"), 2500);
          await this.refresh();
        }).open();
      } });
    } else {
      items.push({ label: t("\u7F16\u8F91\u8BB0\u5F55"), onClick: () => new LogModal(this.app, this.store, item, () => this.refresh()).open() });
      items.push({ label: t("\u6539\u65E5\u671F / \u65F6\u95F4\u2026"), onClick: () => this.openBlockWhen("log", item) });
      items.push({ label: t("\u5220\u9664\u8FD9\u6761\u8BB0\u5F55"), danger: true, onClick: async () => {
        await this.store.deleteLog(item);
        new Notice(t("\u5DF2\u5220\u9664\u8BB0\u5F55"), 2500);
        await this.refresh();
      } });
    }
    const anchor = this.contentEl.querySelector(".tlt-daygrid") ?? this.contentEl;
    popMenu(anchor, items, "left", at);
  }
  /** 把一条任务排进当前日期的第一个空档（排完写回 [st::] [en::]） */
  async scheduleTask(t2) {
    const day = this.viewDate;
    const spans = [
      ...this.store.logs.filter((l) => l.due === day),
      ...this.store.tasks.filter((x) => x.st && !x.done && x.id !== t2.id && dayOfBlock(x) === day)
    ].map((b) => ({ a: hhmmToMin(b.st) || DAY_FROM, b: hhmmToMin(b.en) || (hhmmToMin(b.st) || DAY_FROM) + 30 })).filter((r) => r.b > r.a).sort((x, y) => x.a - y.a);
    let start = 9 * 60;
    if (day === todayISO()) start = Math.max(start, nowHalfHour());
    for (const r of spans) {
      if (start + 60 <= r.a) break;
      if (start < r.b) start = r.b;
    }
    start = floorToHalfHour(start);
    if (start + 60 > DAY_TO) {
      new Notice(t("\u8FD9\u5929\u6392\u6EE1\u4E86\uFF0C\u6362\u4E00\u5929\u8BD5\u8BD5"));
      return;
    }
    const end = Math.min(DAY_END_WRITE, start + 60);
    await this.store.addLog(day, {
      st: minToHHMM(start),
      en: minToHHMM(end),
      title: t2.title,
      project: t2.project,
      todo: t2.file
    });
    this.scrollToMin = start;
    await this.refresh();
    new Notice(t("\u5DF2\u6392\u5165 {a}\u2013{b}", { a: minToHHMM(start), b: minToHHMM(end) }));
  }
  async confirmDeleteStep(t2, index) {
    const st = t2.steps[index];
    if (!st) return;
    new ConfirmModal(this.app, {
      title: t("\u5220\u6389\u8FD9\u6761\u5B50\u9879"),
      body: `${st.text}

${t("\u53EA\u5220\u5B50\u9879\uFF0C\u4EFB\u52A1\u672C\u8EAB\u4E0D\u52A8\u3002")}`,
      ok: t("\u5220\u9664")
    }, async (ok) => {
      if (!ok) return;
      await this.store.deleteStep(t2, index);
      await this.refresh();
    }).open();
  }
  /** 点文字就地改：换成输入框，回车保存、Esc 取消 */
  editStepText(span) {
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
    const commit = (save) => {
      void (async () => {
        if (done) return;
        done = true;
        if (save && input.value !== original) await this.store.setStepText(task, idx, input.value);
        await this.refresh();
      })();
    };
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.key === "Process") return;
      if (e.key === "Enter") {
        e.preventDefault();
        commit(true);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        commit(false);
      }
    });
    input.addEventListener("blur", () => commit(true));
  }
  findTask(id) {
    return [...this.store.tasks, ...this.store.logs].find((t2) => t2.id === id);
  }
};
export {
  MessagesView,
  Store,
  TFile,
  WorkbenchView
};
