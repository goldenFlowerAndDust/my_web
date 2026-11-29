#!/usr/bin/env python3
"""删除超过 30 天未继续提问的答疑历史；归档完全不动。

用法：
    python cleanup_history.py --apply
    python cleanup_history.py --dry-run
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

BASE = Path(r"D:\GitHub\my_web\内容文件夹\AI答疑")
HISTORY = BASE / "历史记录"
CONVERSATIONS = HISTORY / "对话"
CODE_HISTORY = BASE / "编程语言AI" / "history"
BUILDER = BASE / "共享配置" / "历史归档" / "生成历史索引.py"
VERSION_FILE = HISTORY / "历史版本.json"


def parse_time(value) -> datetime | None:
    text = str(value or "").strip()
    if not text:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(text[:len(fmt)], fmt)
        except ValueError:
            continue
    return None


def last_activity(window: dict) -> datetime | None:
    return parse_time(window.get("updated_at")) or parse_time(window.get("created_at"))


def clean_conversations(cutoff: datetime, apply: bool) -> dict:
    removed = 0
    kept = 0
    files = 0
    if not CONVERSATIONS.exists():
        return {"removed": 0, "kept": 0, "files": 0}
    for path in CONVERSATIONS.glob("*.json"):
        try:
            doc = json.loads(path.read_text(encoding="utf-8-sig"))
        except (OSError, ValueError):
            continue
        windows = doc.get("windows")
        if not isinstance(windows, dict):
            continue
        saved = {}
        for window_id, window in windows.items():
            if not isinstance(window, dict):
                continue
            when = last_activity(window)
            if when is None or when >= cutoff:
                saved[window_id] = window
                kept += 1
            else:
                removed += 1
        if apply and len(saved) != len(windows):
            doc["windows"] = saved
            doc["updated_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            path.write_text(
                json.dumps(doc, ensure_ascii=False, indent=1) + "\n",
                encoding="utf-8",
            )
            files += 1
    return {"removed": removed, "kept": kept, "files": files}


def clean_code_history(cutoff: datetime, apply: bool) -> dict:
    removed = 0
    kept = 0
    records = []
    if not CODE_HISTORY.exists():
        return {"removed": 0, "kept": 0, "files": 0}
    for path in sorted(CODE_HISTORY.rglob("*.jsonl")):
        lines = []
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(item, dict):
                continue
            when = parse_time(item.get("time")) or parse_time(item.get("date"))
            if when is None or when >= cutoff:
                lines.append(json.dumps(item, ensure_ascii=False))
                kept += 1
            else:
                removed += 1
        if apply and len(lines) != len(path.read_text(encoding="utf-8-sig").splitlines()):
            path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
    if apply:
        for path in sorted(CODE_HISTORY.rglob("*.jsonl")):
            for line in path.read_text(encoding="utf-8-sig").splitlines():
                try:
                    item = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if isinstance(item, dict):
                    records.append(item)
        seen = set()
        unique = []
        for item in sorted(records, key=lambda row: str(row.get("time") or ""), reverse=True):
            key = (item.get("language"), item.get("time"), item.get("question"))
            if key in seen:
                continue
            seen.add(key)
            unique.append(item)
        payload = {
            "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "count": len(unique),
            "records": unique[:2000],
        }
        (CODE_HISTORY / "index.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=1) + "\n",
            encoding="utf-8",
        )
    return {"removed": removed, "kept": kept}


def rebuild_months() -> None:
    subprocess.run([sys.executable, str(BUILDER)], cwd=str(BUILDER.parent), check=True)


def bump_version(dry_run: bool, removed: int, cutoff: datetime) -> None:
    if dry_run or removed <= 0:
        return
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    payload = {
        "version": f"cleanup-{stamp}",
        "clearedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "reason": "30-day-cleanup",
        "cutoff": cutoff.strftime("%Y-%m-%d %H:%M:%S"),
        "removed": removed,
    }
    VERSION_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    apply = bool(args.apply) and not bool(args.dry_run)
    cutoff = datetime.now() - timedelta(days=30)
    conversations = clean_conversations(cutoff, apply)
    code = clean_code_history(cutoff, apply)
    removed = conversations["removed"] + code["removed"]
    if apply:
        rebuild_months()
        bump_version(False, removed, cutoff)
    print(json.dumps({
        "ok": True,
        "mode": "apply" if apply else "dry-run",
        "cutoff": cutoff.strftime("%Y-%m-%d %H:%M:%S"),
        "conversations": conversations,
        "code": code,
        "removed": removed,
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
