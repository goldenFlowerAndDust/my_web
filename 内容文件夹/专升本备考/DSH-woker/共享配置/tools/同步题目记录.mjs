// 同步题目记录 → DSH-woker（只读源目录，机械复制，不改内容）
//
// 用法：
//   node 共享配置/tools/同步题目记录.mjs            # 预演，只打印要做什么
//   node 共享配置/tools/同步题目记录.mjs --write    # 真写：复制 md + 图，改写图片路径
//
// 规则：
//   - 源目录固定：D:\大肥鱼\MyDSH\大肥鱼\开拓者\专升本\题目记录\<年>\<月>\<日>\*.md
//   - md 必须有 frontmatter 的 area / category（且 category 在分类词表里）
//   - 目标：DSH-woker\<area>\<category>\<同名>.md
//   - md 里引用的图片（相对路径）复制到 <目标分类>\assets\<原文件名>，并把引用改成 assets/<原文件名>
//   - 目标已存在且内容一致 → 跳过；内容不同 → 覆盖（源为最新）

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const SRC = 'D:/大肥鱼/MyDSH/大肥鱼/开拓者/专升本/题目记录'
const DST = 'D:/GitHub/my_web/内容文件夹/专升本备考/DSH-woker'
const LEDGER = path.join(SRC, '_处理记录.md')
const write = process.argv.includes('--write')

const AREAS = ['数学', '英语', '信息技术', '政治']
const CATEGORIES = new Set([
  '三角函数', '极限', '导数与微分', '连续', '不定积分', '定积分', '微分方程', '向量与空间', '公式速查',
  '语法', '后缀', '词根', '构词', '词汇辨析', '阅读', '作文', '翻译',
])

const walk = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(abs, out)
    else if (/\.md$/i.test(entry.name) && entry.name !== '_处理记录.md') out.push(abs)
  }
  return out
}

const parseFrontmatter = (raw) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!m) return { meta: {}, body: raw }
  const meta = {}
  for (const line of m[1].split(/\r?\n/)) {
    const mm = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line.trim())
    if (mm) meta[mm[1].toLowerCase()] = mm[2].replace(/^["']|["']$/g, '').trim()
  }
  return { meta, body: raw.slice(m[0].length) }
}

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12)

const files = walk(SRC)
const plan = []
const problems = []

for (const full of files) {
  const rel = path.relative(SRC, full).split(path.sep).join('/')
  const raw = fs.readFileSync(full, 'utf8')
  const { meta } = parseFrontmatter(raw)
  const area = meta.area || ''
  const category = meta.category || ''

  if (!AREAS.includes(area)) { problems.push(`${rel}：area 缺失或不在词表（${area || '空'}）`); continue }
  if (!CATEGORIES.has(category)) { problems.push(`${rel}：category 缺失或不在词表（${category || '空'}）`); continue }

  const targetDir = path.join(DST, area, category)
  const targetMd = path.join(targetDir, path.basename(full))
  const assetDir = path.join(targetDir, 'assets')

  let body = raw
  const images = [...raw.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)]
  const copied = []
  for (const m of images) {
    const ref = m[2].trim()
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(ref)) continue
    const srcImg = path.resolve(path.dirname(full), decodeURIComponent(ref))
    if (!fs.existsSync(srcImg)) { problems.push(`${rel}：图片不存在 ${ref}`); continue }
    const name = path.basename(srcImg)
    copied.push({ from: srcImg, to: path.join(assetDir, name), name })
  }

  const unchanged = fs.existsSync(targetMd) && sha(fs.readFileSync(targetMd, 'utf8')) === sha(raw)
  plan.push({ rel, area, category, targetMd, copied, unchanged })
}

console.log(`源目录：${SRC}`)
console.log(`扫描到 ${files.length} 份 md，可处理 ${plan.length} 份，问题 ${problems.length} 条\n`)

for (const item of plan) {
  console.log(`[${item.unchanged ? '跳过' : write ? '写入' : '计划'}] ${item.rel}`)
  console.log(`    → ${path.relative(DST, item.targetMd).split(path.sep).join('/')}`)
  for (const img of item.copied) console.log(`    + 图 ${img.name}`)
}

if (problems.length) {
  console.log('\n问题：')
  for (const p of problems) console.log('  - ' + p)
}

if (!write) {
  console.log('\n这是预演；确认无误后加 --write 执行。')
  process.exit(problems.length ? 1 : 0)
}

let done = 0
const figBundles = []
const ledgerLines = []
for (const item of plan) {
  if (item.unchanged) continue
  fs.mkdirSync(path.dirname(item.targetMd), { recursive: true })
  let content = fs.readFileSync(path.join(SRC, item.rel), 'utf8')
  for (const img of item.copied) {
    fs.mkdirSync(path.dirname(img.to), { recursive: true })
    fs.copyFileSync(img.from, img.to)
    content = content.split(`(${img.name})`).join(`(assets/${img.name})`)
    content = content.split(`(${encodeURIComponent(img.name)})`).join(`(assets/${img.name})`)
  }
  fs.writeFileSync(item.targetMd, content, 'utf8')
  done += 1

  /* 当日画图副本：<题目记录>\<年>\<月>\<日>\画图\<文件名>.svg + 清单 */
  const srcFull = path.join(SRC, item.rel)
  const dayDir = path.dirname(srcFull)
  const figDir = path.join(dayDir, "画图")
  const svgs = item.copied.filter((img) => /\.svg$/i.test(img.name))
  if (svgs.length) {
    fs.mkdirSync(figDir, { recursive: true })
    for (const img of svgs) {
      fs.copyFileSync(img.from, path.join(figDir, img.name))
    }
    figBundles.push({
      dayDir,
      rows: svgs.map((img) => "| " + img.name + " | " + fs.statSync(img.from).size + " B | " + item.rel + " |"),
    })
  }
  ledgerLines.push(`| ${item.rel} | ${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${path.relative(DST, item.targetMd).split(path.sep).join('/')} | 同步 ${item.copied.length} 张图 |`)
}

/* 每个日期目录写一份画图清单 */
const seenDays = new Set()
for (const b of figBundles) {
  if (seenDays.has(b.dayDir)) continue
  seenDays.add(b.dayDir)
  const all = figBundles.filter((x) => x.dayDir === b.dayDir).flatMap((x) => x.rows)
  const md = [
    "# 当日画图副本",
    "",
    "> 本目录由同步脚本自动生成：当前日期的 SVG 副本，便于回看与归档。",
    "> 真源仍在同日期目录的 assets\\ 下，这里只是当天副本。",
    "",
    "| 文件 | 大小 | 被哪篇 md 引用 |",
    "|---|---|---|",
    ...all,
    "",
  ].join("\n")
  fs.writeFileSync(path.join(b.dayDir, "画图", "清单.md"), md, "utf8")
}

if (ledgerLines.length) {
  const header = fs.existsSync(LEDGER) ? '' : '# 题目记录 · 处理台账\n\n| 源文件 | 处理时间 | 目标笔记 | 备注 |\n|---|---|---|---|\n'
  fs.appendFileSync(LEDGER, header + ledgerLines.join('\n') + '\n', 'utf8')
}

console.log(`\n完成：写入 ${done} 篇，台账已更新 ${ledgerLines.length} 行。`)
process.exit(0)
