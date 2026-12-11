/**
 * 批量拉取视频（换设备/重装时用）
 *
 * 用法：
 *   node 拉取视频.mjs --root "E:\新设备\内容文件夹"            # 还原到指定目录
 *   node 拉取视频.mjs --root ... --dry-run                    # 只报要做的事
 *   node 拉取视频.mjs --root ... --only frontend              # 只拉路径含该子串的
 *   node 拉取视频.mjs --root ... --限制 3                      # 只拉前 N 个（测试用）
 *
 * 规则（计划书 v1）：
 *   - 清单里的路径一律相对「内容文件夹」，不写盘符 → 换设备任意盘都能还原
 *   - 根目录校验：目录里已有内容但 3 条「已知路径」缺 2 条以上 → 退出码 2，不建空目录硬跑
 *   - 已存在且 sha256 一致 → 跳过（增量）；大小对但 hash 不对 → 重下
 *   - 错误分三档：404 / sha256 不符 / 网络或权限（重试 3 次）
 *   - 跑完写 拉取报告.md，有失败则退出码 1
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d
}
const DRY = args.includes('--dry-run')

const SELF_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(opt('root', path.join(SELF_DIR, '..')))
const MANIFEST_DIR = path.resolve(opt('清单', SELF_DIR))
const ONLY = opt('only', '')
const LIMIT = Number(opt('限制', 0)) || 0
const CONC = Number(opt('并发', 3))

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha256Buf = (b) => crypto.createHash('sha256').update(b).digest('hex')

// ---- 读清单 ----
const index = readJson(path.join(MANIFEST_DIR, 'index.json'))
const entries = []
for (const s of index.分片) {
  const p = path.join(MANIFEST_DIR, s.文件)
  const buf = fs.readFileSync(p)
  // 2026-12-11：git 在 Windows 上把 JSON 检出成 CRLF，清单 sha256 按 LF 算 → 先归一
  const norm = Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
  if (s.sha256 && sha256Buf(norm) !== s.sha256) {
    console.error(`分片被改过或截断：${s.文件}（sha256 不符）`)
    process.exit(3)
  }
  for (const e of JSON.parse(buf.toString('utf8')).条目) entries.push(e)
}
console.error(`清单 ${entries.length} 条`)

// ---- 根校验 ----
const known = index.已知路径 || []
const found = known.filter((k) => fs.existsSync(path.join(ROOT, k)))
const topLevel = new Set(entries.map((e) => e.路径.split('/')[0]).filter((s) => s && !s.includes('.')))
let items = []
let hasContent = false
if (fs.existsSync(ROOT)) {
  items = fs.readdirSync(ROOT)
  hasContent = items.length > 0
}
// 允许：空目录 / 已知路径命中 / 里面只有清单里出现过的顶层目录（部分还原后继续）
const onlyExpectedTop = items.every((n) => topLevel.has(n) || n === '拉取报告.md')
// 2026-12-11：仓库根里本来就有很多普通目录（node.js、专升本…），不能一律判成「根不对」
const looksLikeRepoRoot = fs.existsSync(path.join(ROOT, '视频清单', 'index.json'))
const freshish = looksLikeRepoRoot || !hasContent || (onlyExpectedTop && found.length === 0)
if (hasContent && known.length >= 2 && found.length <= known.length - 2 && !freshish && !looksLikeRepoRoot) {
  console.error(`根不对：${ROOT} 里已有内容，但已知路径只找到 ${found.length}/${known.length} 条，且里面有清单外的条目。`)
  console.error('没有创建任何文件。请确认 --root 指向「内容文件夹」。')
  process.exit(2)
}
if (!hasContent) console.error('目标目录是空的，按清单新建（首次还原）')
else console.error(`目标目录已有内容，已知路径 ${found.length}/${known.length} 通过${freshish ? '（部分还原，继续）' : ''}`)

// ---- 待办 ----
let todo = entries.filter((e) => e.地址 && e.状态 !== '缺失')
if (ONLY) todo = todo.filter((e) => e.路径.includes(ONLY))
if (LIMIT) todo = todo.slice(0, LIMIT)

const report = {
  清单条目: entries.length,
  本次处理: todo.length,
  下载: 0,
  跳过: 0,
  失败404: [],
  失败校验: [],
  失败网络: [],
  dryRun: DRY,
}

async function fetchWithRetry(url, bytes = 0, tries = 3) {
  let lastErr
  // 超时按体积算：最少 2 分钟，每 MB 给 5 秒，最多 15 分钟
  const timeoutMs = Math.min(15 * 60 * 1000, Math.max(120000, Math.ceil(bytes / 1048576) * 5000 + 60000))
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'dsh-agent' }, signal: AbortSignal.timeout(timeoutMs) })
      if (r.status === 404) return { status: 404 }
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return { status: r.status, buf: Buffer.from(await r.arrayBuffer()) }
    } catch (e) {
      lastErr = e
      if (i < tries) await new Promise((res) => setTimeout(res, 1500 * i))
    }
  }
  return { error: lastErr }
}

async function one(e) {
  const rel = e.路径.normalize('NFC')
  if (rel.split('/').includes('..')) { report.失败网络.push({ 路径: rel, 原因: '路径非法' }); return }
  const dest = path.join(ROOT, rel.split('/').join(path.sep))
  if (fs.existsSync(dest)) {
    const buf = fs.readFileSync(dest)
    if (sha256Buf(buf) === e.sha256) { report.跳过++; return }
  }
  if (DRY) { report.下载++; return }
  const res = await fetchWithRetry(e.地址, e.大小)
  if (res.status === 404) { report.失败404.push({ 路径: rel, 地址: e.地址 }); return }
  if (res.error) { report.失败网络.push({ 路径: rel, 原因: String(res.error.message || res.error) }); return }
  const got = sha256Buf(res.buf)
  if (got !== e.sha256) { report.失败校验.push({ 路径: rel, 期望: e.sha256, 实际: got }); return }
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, res.buf)
  report.下载++
}

async function worker() {
  while (todo.length) await one(todo.shift())
}
await Promise.all(Array.from({ length: CONC }, worker))

// ---- 报告 ----
const lines = [
  '# 视频拉取报告',
  '',
  `- 时间：${new Date().toLocaleString('zh-CN')}`,
  `- 目标根目录：${ROOT}`,
  `- 清单条目：${report.清单条目}，本次处理：${report.本次处理}`,
  `- 下载：${report.下载}，跳过（已存在且一致）：${report.跳过}`,
  `- 失败：404 ${report.失败404.length}，校验不符 ${report.失败校验.length}，网络/权限 ${report.失败网络.length}`,
  DRY ? '- **dry-run，没有写任何文件**' : '',
]
for (const [title, list] of [['404（附件被删或 tag 没了）', report.失败404], ['sha256 不符', report.失败校验], ['网络/权限', report.失败网络]]) {
  if (!list.length) continue
  lines.push('', `## ${title}`, '')
  for (const it of list) lines.push(`- ${it.路径}${it.原因 ? '：' + it.原因 : ''}`)
}
if (!DRY) {
  const rp = path.join(ROOT, '拉取报告.md')
  fs.writeFileSync(rp, lines.join('\n'), 'utf8')
  console.error('报告：' + rp)
}
console.log(JSON.stringify({
  本次处理: report.本次处理, 下载: report.下载, 跳过: report.跳过,
  失败: report.失败404.length + report.失败校验.length + report.失败网络.length,
  dryRun: DRY,
}, null, 2))
process.exit(report.失败404.length + report.失败校验.length + report.失败网络.length ? 1 : 0)
