#!/usr/bin/env node
// 行内样式守卫：对齐 Obsidian 官方审核的 obsidianmd/no-static-styles-assignment
// （官方审核的版本比 npm 上 eslint-plugin-obsidianmd 0.6.0 更严：setCssProps 里
//   非 `--` 开头的 CSS 属性（哪怕值是算出来的）也判 Error——0.11.0 就是这么被打回的）。
//
// 查四类：
//   1. setCssProps({ color: … }) / setCssStyles({ color: … })：键不是 --name → 错（应写成 CSS 类 + var(--x)）
//   2. el.style.color = "red" / el.style.cssText = "…"：静态字面量赋值 → 错（清空 = "" / = null 除外）
//   3. el.style.setProperty("color", "red")：非自定义属性 + 静态值 → 错
//   4. el.setAttribute("style", "…")：静态值 → 错
//
// 用法：node tools/check-inline-styles.mjs [目录，默认 src]；有命中 → 退出码 1。
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || "src");
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs)$/.test(e.name)) files.push(p);
  }
})(root);

const isStatic = (s) => {
  const t = s.trim();
  if (t === "") return false;
  const m = /^("((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`([^`$]*)`)$/.exec(t);
  if (!m) return false;
  const body = m[2] ?? m[3] ?? m[4] ?? "";
  if (body.trim() === "") return false;          // 清空不算设样式
  if (body.trim() === "null") return false;
  return true;
};

const bad = [];
for (const f of files) {
  const rel = path.relative(process.cwd(), f);
  const lines = fs.readFileSync(f, "utf8").split("\n");
  let inBlock = false;
  lines.forEach((line, i) => {
    const tr = line.trim();
    if (inBlock) { if (tr.includes("*/")) inBlock = false; return; }
    if (tr.startsWith("/*")) { if (!tr.includes("*/")) inBlock = true; return; }
    if (tr.startsWith("//") || tr.startsWith("*")) return;
    const code = line.replace(/\/\/.*$/, "");

    // 1) setCssProps / setCssStyles 的对象键
    const m1 = /\.(setCssProps|setCssStyles)\s*\(\s*\{([\s\S]*)/.exec(code);
    if (m1) {
      // 尽量把对象体凑齐（允许跨行）
      let body = m1[2];
      let j = i + 1;
      while (!body.includes("}") && j < lines.length && j < i + 30) body += " " + lines[j++];
      body = body.slice(0, body.indexOf("}") + 1);
      // 去掉字符串里的内容，按顶层逗号切键
      for (const part of body.split(",")) {
        const k = part.trim();
        if (!k || k === "}") continue;
        const km = /^(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$-]*))\s*:/.exec(k);
        if (!km) continue;                          // 展开/计算键不动
        const key = km[1] ?? km[2] ?? km[3];
        if (!key.startsWith("--")) bad.push(`${rel}:${i + 1}  ${m1[1]} 里用了普通属性「${key}」→ 改 CSS 类 + var(--x)`);
      }
    }

    // 2) el.style.xxx = "字面量"
    const m2 = /\.style\.([A-Za-z]+)\s*=\s*(.*?);?\s*$/.exec(code);
    if (m2 && isStatic(m2[2])) bad.push(`${rel}:${i + 1}  直接写 el.style.${m2[1]} = ${m2[2].trim()} → 改 CSS 类`);

    // 3) el.style.setProperty("x", "字面量")
    const m3 = /\.style\.setProperty\s*\(\s*(["'])([^"']+)\1\s*,\s*([^)]*)\)/.exec(code);
    if (m3 && !m3[2].startsWith("--") && isStatic(m3[3])) bad.push(`${rel}:${i + 1}  style.setProperty("${m3[2]}", …) 静态赋值 → 改 CSS 类`);

    // 4) setAttribute("style", "字面量")
    const m4 = /\.setAttribute\s*\(\s*(["'])style\1\s*,\s*([^)]*)\)/.exec(code);
    if (m4 && isStatic(m4[2])) bad.push(`${rel}:${i + 1}  setAttribute("style", …) 静态赋值 → 改 CSS 类`);
  });
}

if (bad.length) {
  console.error(`✗ 行内样式检查：${bad.length} 处会被官方审核判 Error（obsidianmd/no-static-styles-assignment）`);
  for (const b of bad) console.error("  " + b);
  process.exit(1);
}
console.log(`行内样式检查通过（${files.length} 个源文件：setCssProps 只用自定义属性、无静态 style 赋值）`);
