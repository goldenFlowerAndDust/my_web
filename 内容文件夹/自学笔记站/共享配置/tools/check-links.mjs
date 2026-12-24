/* 2026-12-24 · 二期 JS 试点 · 只读路径检查器
   - 检查生成数据：77 docs / tree coverage / sourceUrl round-trip / no query。
   - 检查原 HTML 真实引用：mask pre/code/script/style/textarea/template；分类真断链/占位/外链。
   - 白名单只决定 doc；旧页的共享 CSS/JS/素材在仓库内存在就合法。
   - 动态：记录 loadContent/onclick/data-base-url 以及 fetch 候选（JS 试点应为0个 loadContent）。
   - 输出 JSON stdout；不改任何源文件。 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const HERE = import.meta.dirname;
const SHARED = path.resolve(HERE, "..");
const SITE = path.resolve(SHARED, "..");
const CONTENT_ROOT = path.resolve(SITE, "..");
const DATA = JSON.parse(fs.readFileSync(path.join(SITE, "html", "data.json"), "utf8"));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(SHARED, "manifest.json"), "utf8"));
const MANIFEST_CANDIDATES = MANIFEST.entries.filter((e) => e.status === "candidate").map((e) => e.source).sort();

const result = {
  ok: true, date: new Date().toISOString(), contentRoot: CONTENT_ROOT,
  counts: { docs: DATA.docs.length, manifestCandidates: MANIFEST_CANDIDATES.length, treeCovered: 0, treeUnique: 0, byKind: {} },
  errors: [], broken: [], placeholders: [], external: [], dynamic: { loadContent: [], fetchCandidates: [] },
  attrStats: { total: 0, localChecked: 0, external: 0, placeholders: 0 },
  css: { files: 0, references: 0, missing: [] },
  docsChecks: {},
};

function fail(message) { result.ok = false; result.errors.push(message); }
function walkEntries(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkEntries(p)); else out.push(p);
  }
  return out;
}
const allFiles = walkEntries(CONTENT_ROOT);
const lowerIndex = new Map();
for (const f of allFiles) lowerIndex.set(f.toLowerCase(), f);
const existsCaseSensitive = (p) => {
  // Windows existsSync is case-insensitive; ensure the exact case is present on disk.
  const parts = path.relative(CONTENT_ROOT, p).split(path.sep);
  let cur = CONTENT_ROOT;
  for (const part of parts) {
    let names;
    try { names = fs.readdirSync(cur); } catch { return false; }
    if (!names.includes(part)) return false;
    cur = path.join(cur, part);
  }
  return fs.existsSync(cur);
};
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, name) => {
  const n = name.toLowerCase();
  if (n.startsWith("#x")) return String.fromCodePoint(parseInt(n.slice(2), 16));
  if (n.startsWith("#")) return String.fromCodePoint(parseInt(n.slice(1), 10));
  return { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " }[n] ?? all;
});
const maskBlocks = (html) => html
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
  .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
  .replace(/<textarea\b[\s\S]*?<\/textarea>/gi, " ")
  .replace(/<template\b[\s\S]*?<\/template>/gi, " ")
  .replace(/<pre\b[\s\S]*?<\/pre>/gi, " ")
  .replace(/<code\b[\s\S]*?<\/code>/gi, " ");

const addRef = (pageAbs, rawValue, attr) => {
  if (rawValue == null) return;
  const raw = decode(String(rawValue)).trim();
  if (!raw) return;
  if (/^(data|javascript|mailto|tel|blob):/i.test(raw) || raw.startsWith("#")) {
    result.attrStats.placeholders++; result.placeholders.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw: raw.slice(0, 120) }); return;
  }
  if (/^(https?:)?\/\//i.test(raw)) {
    result.attrStats.external++; result.attrStats.total++; result.external.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw }); return;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    result.attrStats.placeholders++; result.placeholders.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw: raw.slice(0, 120) }); return;
  }
  result.attrStats.total++;
  const clean = raw.split("#")[0].split("?")[0];
  if (!clean.trim()) { result.attrStats.placeholders++; result.placeholders.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw }); return; }
  let decoded;
  try { decoded = decodeURIComponent(clean); } catch { decoded = clean; }
  if (decoded.startsWith("/")) {
    // Root-absolute paths are not expected in this static pilot; record rather than silently normalizing.
    result.placeholders.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw, note: "root-absolute skipped" });
    return;
  }
  const target = path.resolve(path.dirname(pageAbs), decoded.replace(/\//g, path.sep));
  result.attrStats.localChecked++;
  if (!target.startsWith(CONTENT_ROOT + path.sep) && target !== CONTENT_ROOT) {
    result.broken.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw, reason: "outside repository" }); return;
  }
  if (target === pageAbs) { result.attrStats.placeholders++; result.placeholders.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw, note: "self link" }); return; }
  if (!fs.existsSync(target) || !existsCaseSensitive(target)) {
    result.broken.push({ page: path.relative(CONTENT_ROOT, pageAbs), attr, raw, target: path.relative(CONTENT_ROOT, target) });
  }
};

/* --- data/doc contract --- */
const covered = [];
(function walk(node) { covered.push(...(node.docs || [])); (node.folders || []).forEach(walk); })(DATA.tree);
result.counts.treeCovered = covered.length;
result.counts.treeUnique = new Set(covered).size;
if (DATA.docs.length !== MANIFEST_CANDIDATES.length) fail(`docs ${DATA.docs.length} != candidates ${MANIFEST_CANDIDATES.length}`);
if (covered.length !== DATA.docs.length || new Set(covered).size !== DATA.docs.length) fail("tree coverage mismatch");
const coveredSorted = [...covered].sort((a, b) => a - b);
if (coveredSorted.some((v, i) => v !== i)) fail("tree docs do not cover 0..N-1");
if (DATA.docs.map((d) => d.source).sort().join("|") !== MANIFEST_CANDIDATES.join("|")) fail("data.docs set differs from manifest candidates");
if (new Set(DATA.docs.map((d) => d.id)).size !== DATA.docs.length) fail("duplicate doc ids");
let badUrl = 0;
for (const doc of DATA.docs) {
  let decodedUrl = "";
  try { decodedUrl = decodeURIComponent(doc.sourceUrl); } catch { fail("sourceUrl bad encoding: " + doc.sourceUrl); }
  const http = path.resolve(path.dirname(path.join(SITE, "html", "index.html")), decodedUrl);
  if (!fs.existsSync(http)) fail("sourceUrl missing: " + doc.sourceUrl);
  if (doc.sourceUrl.includes("?") || doc.sourceUrl.includes("#")) fail("sourceUrl has query/hash: " + doc.sourceUrl);
  // Verify sourceUrl resolves precisely to the source file (via the same encoded-relative logic).
  if (http !== path.join(CONTENT_ROOT, doc.source)) fail("sourceUrl does not resolve to source: " + doc.source);
  const actual = fs.readFileSync(path.join(CONTENT_ROOT, doc.source));
  if (crypto.createHash("sha256").update(actual).digest("hex") !== doc.sha256) fail("sha256 field differs from source: " + doc.source);
}
result.docsChecks = { total: DATA.docs.length, sourceUrlAllResolve: !result.errors.some((e) => e.startsWith("sourceUrl")) };
for (const d of DATA.docs) result.counts.byKind[d.kind] = (result.counts.byKind[d.kind] || 0) + 1;

/* --- real HTML references --- */
const cssTargets = new Set(DATA.docs.filter((d) => d.kind === "css").map((d) => path.join(CONTENT_ROOT, d.source)));
for (const doc of DATA.docs) {
  if (doc.kind !== "html") continue;
  const pageAbs = path.join(CONTENT_ROOT, doc.source);
  const html = fs.readFileSync(pageAbs, "utf8").replace(/^\uFEFF/, "");
  const masked = maskBlocks(html);
  for (const m of masked.matchAll(/\b(href|src|poster|srcset|data-srcset|data-local|style)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
    const attr = m[1].toLowerCase(), value = m[2] ?? m[3] ?? m[4] ?? "";
    if (attr === "srcset" || attr === "data-srcset") {
      for (const item of value.split(",")) addRef(pageAbs, item.trim().split(/\s+/)[0], attr);
    } else if (attr === "style") {
      for (const um of value.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) addRef(pageAbs, um[2], "style url");
    } else {
      addRef(pageAbs, value, attr);
      if ((attr === "href") && /\.css(?:\?|#|$)/i.test(value.trim())) {
        try { const u = decode(value.trim()).split("#")[0].split("?")[0]; const t = path.resolve(path.dirname(pageAbs), u.replace(/\//g, path.sep)); if (fs.existsSync(t)) cssTargets.add(t); } catch { /* ignore */ }
      }
    }
  }
  // dynamic references that simple href/src regex would miss
  // 动态调用可能在 onclick 属性，也可能在内联 <script> 里；masked 只用于静态 href/src，动态清单读原文。
  const loadMatches = [...html.matchAll(/loadContent\s*\(/gi)];
  if (loadMatches.length) result.dynamic.loadContent.push({ page: path.relative(CONTENT_ROOT, pageAbs), count: loadMatches.length, baseUrl: /data-base-url/i.test(html) });
  const dynMatches = [...html.matchAll(/\b(fetch\s*\(|XMLHttpRequest|new\s+WebSocket|EventSource)\b/gi)];
  if (dynMatches.length) result.dynamic.fetchCandidates.push({ page: path.relative(CONTENT_ROOT, pageAbs), names: [...new Set(dynMatches.map((m) => m[1]))] });
  if (/<base\b[^>]*href\s*=/i.test(masked)) result.errors.push("base href present (checker needs base-aware resolution): " + doc.source);
}

/* --- local CSS url()/@import references --- */
for (const f of cssTargets) {
  result.css.files++;
  let s; try { s = fs.readFileSync(f, "utf8"); } catch { continue; }
  s = s.replace(/\/\*[\s\S]*?\*\//g, " ");
  for (const m of s.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)|@import\s+(?:url\(\s*)?(['"]?)([^'"\s;]+)/gi)) {
    const raw = (m[2] ?? m[4] ?? "").trim(); if (!raw) continue;
    result.css.references++;
    if (/^(data:|https?:|\/\/|#)/i.test(raw)) continue;
    const clean = decode(raw).split("#")[0].split("?")[0];
    let dec; try { dec = decodeURIComponent(clean); } catch { dec = clean; }
    const target = path.resolve(path.dirname(f), dec.replace(/\//g, path.sep));
    if (target.startsWith(CONTENT_ROOT + path.sep) && (!fs.existsSync(target) || !existsCaseSensitive(target))) result.css.missing.push({ file: path.relative(CONTENT_ROOT, f), raw });
  }
}

result.dynamic.summary = {
  loadContentPages: result.dynamic.loadContent.length,
  loadContentCalls: result.dynamic.loadContent.reduce((sum, x) => sum + x.count, 0),
  fetchCandidatePages: result.dynamic.fetchCandidates.length,
};
result.brokenSummary = { count: result.broken.length, targets: [...new Set(result.broken.map((b) => b.target || b.raw))] };
/* 旧真断链只报告不修：exit 0 仅表示 data/errors 无问题，broken 列表仍必须单看。 */
result.ok = result.errors.length === 0 && result.docsChecks.sourceUrlAllResolve;
console.log(JSON.stringify(result, null, 2));
process.exitCode = result.ok ? 0 : 1;
