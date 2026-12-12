#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
svg-kit —— 手写 SVG 插图工具（只用 Python 标准库）

为什么有它：指南是给「人和对话」看的，这个脚本是给「手」用的——
建骨架、查规范、截图自查，三件事不用每次手敲。

用法（在 DSH-woker 目录下）：
  python 共享配置/tools/svg-kit.py palette
  python 共享配置/tools/svg-kit.py new 数学/极限/assets/11-切线.svg --w 780 --h 500 --title "切线示意"
  python 共享配置/tools/svg-kit.py check 数学/极限/assets/11-切线.svg
  python 共享配置/tools/svg-kit.py check 数学/极限/assets/11-切线.svg --keep 共享配置/AI-screenshot/2026/12/12/11-切线.png

check 会做：XML 能否解析 / 必要属性 / 禁用标签 / 文件大小 / 用 Chrome（没有就 Edge）截图到临时目录。
退出码：0 通过，1 有问题（会把问题逐条打印）。
"""

import argparse
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

PALETTE = {
    "INK": "#1f2a44",
    "MUT": "#6b7896",
    "AX": "#9aa6c4",
    "BLUE": "#425fe8",
    "ORANGE": "#d97706",
    "GREEN": "#0f9d58",
    "PURPLE": "#7b4df5",
    "RED": "#dc2626",
    "BORDER": "#dfe6f5",
    "LIGHT": "#eef3ff",
    "WHITE": "#ffffff",
}

FONT = "Microsoft YaHei, Segoe UI, Arial, sans-serif"
BANNED = ("style", "script", "foreignObject")
MAX_BYTES = 15 * 1024

SKELETON = """<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" font-family="{font}">
  <title>{title}</title>
  <rect x="0.5" y="0.5" width="{w1}" height="{h1}" rx="16" fill="{WHITE}" stroke="{BORDER}"/>
  <text x="24" y="34" font-size="15" fill="{MUT}" font-weight="700">{title}</text>
  <!-- 图形区：y 轴向下，数学坐标 (x,y) → (cx + x*s, cy - y*s) -->
  {{first_shape}}
  <!-- 底部说明条：从 y = h-60 起，两到三行，不要压图形 -->
  <text x="24" y="{note_y}" font-size="13" fill="{MUT}">一句话结论写这里。</text>
</svg>
"""


def cmd_palette(_args):
    print("颜色（语义固定，跨图保持一致）：")
    for name, value in PALETTE.items():
        print(f"  {name:<7} {value}")
    print(f"\n字体：{FONT}")
    print("字号：标题 15 / 正文标注 14–16 / 刻度 12；线宽：主体 2.4–2.8 / 辅助 1.4–1.8")


def cmd_new(args):
    target = pathlib.Path(args.path)
    if target.suffix.lower() != ".svg":
        sys.exit("路径必须以 .svg 结尾")
    if target.exists() and not args.force:
        sys.exit(f"文件已存在，加 --force 覆盖：{target}")
    target.parent.mkdir(parents=True, exist_ok=True)

    w, h = args.w, args.h
    title = args.title or target.stem
    first = (
        f'<line x1="40" y1="{h - 120}" x2="{w - 40}" y2="{h - 120}" '
        f'stroke="{PALETTE["AX"]}" stroke-width="1.6"/>'
    )
    content = SKELETON.format(
        w=w,
        h=h,
        w1=w - 1,
        h1=h - 1,
        font=FONT,
        title=title,
        note_y=h - 60,
        first_shape=first,
        **PALETTE,
    )
    target.write_text(content, encoding="utf-8")
    print(f"已生成骨架：{target}  ({w}×{h}, {len(content.encode('utf-8'))} B)")
    print("下一步：把 first_shape 换成你的图形，再跑 check。")


def find_browser():
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    found = shutil.which("chrome") or shutil.which("msedge")
    return found


def svg_size(root):
    def num(value):
        m = re.match(r"\s*([\d.]+)", str(value or ""))
        return float(m.group(1)) if m else None

    w = num(root.get("width"))
    h = num(root.get("height"))
    if w and h:
        return int(round(w)), int(round(h))
    vb = (root.get("viewBox") or "").split()
    if len(vb) == 4:
        return int(round(float(vb[2]))), int(round(float(vb[3])))
    return None


def cmd_check(args):
    path = pathlib.Path(args.path)
    problems = []

    if not path.exists():
        sys.exit(f"文件不存在：{path}")
    raw = path.read_text(encoding="utf-8")
    size = len(raw.encode("utf-8"))

    if size > MAX_BYTES:
        problems.append(f"文件 {size} B，超过 15 KB")

    try:
        root = ET.fromstring(raw)
    except Exception as exc:  # noqa: BLE001
        sys.exit(f"XML 解析失败：{exc}")

    if not root.tag.endswith("svg"):
        problems.append("根元素不是 <svg>")
    if not root.tag.startswith("{http://www.w3.org/2000/svg}"):
        problems.append("缺少 xmlns")
    dims = svg_size(root)
    if not dims:
        problems.append("缺少 width/height 或 viewBox")
    if root.find(".//{http://www.w3.org/2000/svg}title") is None and root.find(".//title") is None:
        problems.append("缺少 <title>（悬停提示与读屏都需要）")

    for tag in BANNED:
        if re.search(rf"<{tag}\b", raw):
            problems.append(f"出现禁用标签 <{tag}>")

    if "xlink:href" in raw:
        problems.append("出现 xlink:href 外链")

    print(f"文件      {path}")
    print(f"大小      {size} B (上限 {MAX_BYTES} B)")
    if dims:
        print(f"尺寸      {dims[0]} × {dims[1]}")

    browser = find_browser()
    if not browser:
        problems.append("找不到 Chrome/Edge，无法截图自查")
    elif dims:
        out = pathlib.Path(args.keep) if args.keep else pathlib.Path(
            tempfile.gettempdir()
        ) / (path.stem + ".png")
        out.parent.mkdir(parents=True, exist_ok=True)
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            f"--user-data-dir={tempfile.gettempdir()}\\svg-kit-profile",
            f"--window-size={dims[0]},{dims[1]}",
            f"--screenshot={out}",
            pathlib.Path(path).resolve().as_uri(),
        ]
        try:
            subprocess.run(cmd, check=True, capture_output=True, timeout=60)
            print(f"截图      {out}  ({out.stat().st_size} B)")
            print("下一步    用 read_image 看这张 PNG，检查标签不压线、不出界")
        except Exception as exc:  # noqa: BLE001
            problems.append(f"截图失败：{exc}")

    if not problems and args.ledger:
        import datetime as _dt
        mtime = _dt.datetime.fromtimestamp(path.stat().st_mtime)
        record = {
            "file": path.name,
            "bytes": size,
            "sha256": hashlib.sha256(raw.encode("utf-8")).hexdigest(),
            "hash8": hashlib.sha256(raw.encode("utf-8")).hexdigest()[:8],
            "checked_at": _dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
            "mtime": mtime.strftime("%Y-%m-%d %H:%M"),
            "date": mtime.strftime("%Y-%m-%d"),
            "size": list(dims) if dims else None,
        }
        ledger_path = pathlib.Path(args.ledger)
        ledger_path.parent.mkdir(parents=True, exist_ok=True)
        data = {}
        if ledger_path.exists():
            try:
                data = json.loads(ledger_path.read_text(encoding="utf-8"))
            except Exception:
                data = {}
        data[record["file"]] = record
        ledger_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"台账      {ledger_path}（{record['sha256']}）")

    if problems:
        print("\n问题：")
        for item in problems:
            print(f"  - {item}")
        sys.exit(1)
    print("\n通过：结构、大小、禁用标签、<title>、截图都 OK")


def main():
    parser = argparse.ArgumentParser(description="手写 SVG 插图工具")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_palette = sub.add_parser("palette", help="打印配色与字号规范")
    p_palette.set_defaults(func=cmd_palette)

    p_new = sub.add_parser("new", help="生成 SVG 骨架")
    p_new.add_argument("path", help="目标 .svg 路径（放在 <科目>/<细分类>/assets/ 下）")
    p_new.add_argument("--w", type=int, default=780)
    p_new.add_argument("--h", type=int, default=500)
    p_new.add_argument("--title", default="")
    p_new.add_argument("--force", action="store_true")
    p_new.set_defaults(func=cmd_new)

    p_check = sub.add_parser("check", help="检查规范并截图自查")
    p_check.add_argument("path")
    p_check.add_argument("--keep", default="", help="截图另存为这个路径（默认放临时目录）")
    p_check.add_argument("--ledger", default="", help="通过后把记录写入这个 JSON 清单（如 画图/清单.json）")
    p_check.set_defaults(func=cmd_check)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
