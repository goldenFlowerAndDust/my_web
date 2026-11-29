from __future__ import annotations

import subprocess
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
SYNC = BASE / "共享配置" / "同步" / "sync_all_subjects.py"


def say(text: str = "") -> None:
    print(text, flush=True)


def sync_summary(output: str) -> None:
    """只显示科目进度标题和最终同步总结，隐藏逐条明细。"""
    lines = output.replace("\r\n", "\n").split("\n")
    final = False
    printed = False
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("=== ") and stripped.endswith(" ==="):
            say(line)
            printed = True
        if stripped.startswith("========== 同步结果"):
            final = True
        if final:
            say(line)
            printed = True
    if not printed and output.strip():
        say(output.strip()[-2500:])


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    say("==========================================")
    say("  AI答疑 · Worker 同步")
    say("==========================================")
    say()

    if not SYNC.exists():
        say(f"[错误] 找不到同步脚本：{SYNC}")
        return 1

    result = subprocess.run(
        [sys.executable, str(SYNC), "--once"],
        cwd=str(BASE),
        text=True,
        encoding="utf-8",
        errors="replace",
        capture_output=True,
    )
    sync_summary(result.stdout or "")
    if result.stderr:
        for line in result.stderr.replace("\r\n", "\n").split("\n"):
            if line.strip() and ("Error" in line or "Traceback" in line or "错误" in line):
                say(line)

    say()
    say("==========================================")
    if result.returncode == 0:
        say("  [完成] Worker 同步完成")
    else:
        say(f"  [失败] Worker 同步返回错误码 {result.returncode}")
    say("==========================================")
    say()
    return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())
