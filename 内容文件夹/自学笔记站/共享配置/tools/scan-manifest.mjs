/* 2026-12-24 · 第二阶段扩展为四科全量（JavaScript / HTML·CSS / Python）
   只读扫描配置里的 8 个来源根，逐文件生成 manifest：
   - 文本/代码（html, htm, css, js, mjs, cjs, py, md, txt）是 candidate，黑名单 exact 除外；
   - 图片、视频及其他资源逐项 excluded + 理由（源文件保留，只是不成卡）；
   - 黑名单单独放 共享配置/黑名单.json；旧 JS 试点时批准的精确排除继续保留。
   不修改任何源文件。build.mjs 只读本 manifest 的 candidate。 */
import fs from "node:fs";
import path from "node:path";

const HERE = import.meta.dirname;
const SHARED = path.resolve(HERE, "..");
const SITE = path.resolve(SHARED, "..");
const CONTENT_ROOT = path.resolve(SITE, "..");
const CFG = JSON.parse(fs.readFileSync(path.join(SHARED, "配置.json"), "utf8"));
const BLACK = JSON.parse(fs.readFileSync(path.join(SHARED, CFG.blacklistFile || "黑名单.json"), "utf8"));
const SKIP = new Set(BLACK.globalSkipDirNames || []);
const ALLOWED = new Set((CFG.documentExtensions || []).map((x) => x.toLowerCase()));
const EXACT = BLACK.exactEntries || {};
const COLLATOR = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });

const walk = (dir, base = dir, list = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, list);
    else if (entry.isFile()) list.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return list;
};

const entries = [];
const extStat = {};
const candExtStat = {};
for (const root of CFG.roots) {
  const rootAbs = path.join(CONTENT_ROOT, root.dir);
  if (!fs.existsSync(rootAbs)) throw new Error("来源目录不存在: " + rootAbs);
  const rels = walk(rootAbs).sort((a, b) => COLLATOR.compare(a, b));
  for (const rel of rels) {
    const ext = path.posix.extname(rel).slice(1).toLowerCase();
    const source = path.posix.join(root.dir, rel);
    const displayPath = path.posix.join(root.label, rel);
    extStat[ext || "(none)"] = (extStat[ext || "(none)"] || 0) + 1;
    let status = "candidate", reason = "纳入四科全量：当前文本/代码文件";
    if (!ALLOWED.has(ext)) {
      status = "excluded";
      reason = BLACK.extensionReasons?.[ext] || BLACK.fallbackReason || "非本轮文档类型，源文件保留";
    } else if (Object.prototype.hasOwnProperty.call(EXACT, source)) {
      status = "excluded";
      reason = EXACT[source];
    }
    if (status === "candidate") candExtStat[ext] = (candExtStat[ext] || 0) + 1;
    entries.push({ source, displayPath, subject: root.subject, status, reason, ext: ext || "(none)" });
  }
}
const candidateCount = entries.filter((e) => e.status === "candidate").length;
const excludedCount = entries.length - candidateCount;
const manifest = {
  schema: 2,
  title: "第二阶段四科全量自学笔记 · 候选/黑名单 manifest",
  scope: "JavaScript / HTML·CSS / Python 的 8 个批准来源根；当前文本/代码文件全量构建，媒体和其它附件不成卡；黑名单保留。",
  generatedAt: new Date().toISOString(),
  roots: CFG.roots,
  allowedExtensions: CFG.documentExtensions,
  blacklistFile: CFG.blacklistFile,
  counts: { scanned: entries.length, candidate: candidateCount, excluded: excludedCount, byExtension: extStat, candidateByExtension: candExtStat },
  outOfScope: BLACK.outOfScope || [],
  entries,
};
fs.writeFileSync(path.join(SHARED, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ ok: true, ...manifest.counts, outFile: path.join(SHARED, "manifest.json") }, null, 2));
if (!candidateCount) process.exitCode = 1;
