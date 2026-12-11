from http.server import ThreadingHTTPServer, CGIHTTPRequestHandler
import json
import mimetypes
import os
import re
import subprocess
import sys
import uuid
from datetime import datetime
from pathlib import Path

# 2026-12-11：脚本在 _本地工具\ 里，仓库根是上一层
ROOT = Path(__file__).resolve().parent
if ROOT.name == '_本地工具':
    ROOT = ROOT.parent
# 2026-12-11：不管从哪双击/哪个工作目录启动，服务目录都锚定到仓库根
os.chdir(ROOT)
AI_ROOT = ROOT / "内容文件夹" / "AI答疑"
TOOL_DIR = AI_ROOT / "英语答疑" / "engine" / "词素工具"
IMPORTER = TOOL_DIR / "import_pending_words.py"
QUEUE_DIR = ROOT / "内容文件夹" / "专升本备考" / "备考专升本英语" / "鱼生词器-队列"
ERROR_LOG = ROOT / "内容文件夹" / "专升本备考" / "备考专升本英语" / "鱼生词器-错误日志.log"
WORD_RE = re.compile(r"^[A-Za-z][A-Za-z'’\- ]{0,40}$")


def write_error(payload):
    ERROR_LOG.parent.mkdir(parents=True, exist_ok=True)
    record = {"time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"), **payload}
    with ERROR_LOG.open("a", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(record, ensure_ascii=False) + "\n")


class SmartHandler(CGIHTTPRequestHandler):
    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.path.split("?")[0] == "/api/fish-word":
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.end_headers()
            return
        self.send_error(404)

    def do_POST(self):
        path = self.path.split("?")[0]
        if path != "/api/fish-word":
            self.send_error(404)
            return

        # 本地边界：只接受本机请求，不做 LAN/公网写入接口。
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            write_error({"event": "reject_non_local", "client": self.client_address[0]})
            self._json(403, {"ok": False, "error": "只允许本机访问。"})
            return

        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 20000:
                raise ValueError("请求体大小不正确。")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("请求体必须是 JSON 对象。")
            word = str(payload.get("word") or "").strip()
            zh = str(payload.get("zh") or "").strip()
            if not WORD_RE.fullmatch(word):
                raise ValueError("英文单词格式不正确。")
            if not zh or len(zh) > 200:
                raise ValueError("中文释义为空或过长。")
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            write_error({"event": "bad_request", "error": str(exc)})
            self._json(400, {"ok": False, "error": str(exc)})
            return

        QUEUE_DIR.mkdir(parents=True, exist_ok=True)
        queue_file = QUEUE_DIR / ("fish-word-%s.json" % uuid.uuid4().hex)
        queue_file.write_text(json.dumps([{
            "word": word,
            "meaning_zh": zh,
            "source": "fish-local",
            "added_by": "鱼",
            "created_at": datetime.now().isoformat(timespec="seconds"),
        }], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        env = os.environ.copy()
        env["FISH_WORD_ADDED_BY"] = "鱼"
        env["FISH_WORD_SOURCE"] = "fish-local"
        env["PYTHONIOENCODING"] = "utf-8"
        try:
            proc = subprocess.run(
                [sys.executable, str(IMPORTER), str(queue_file), "--write"],
                cwd=str(TOOL_DIR),
                env=env,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=180,
            )
            output = (proc.stdout or "") + (proc.stderr or "")
            already = "已存在 1" in output
            ok = proc.returncode == 0 and ("新写入 1" in output or already)
            if not ok:
                write_error({
                    "event": "import_failed",
                    "word": word,
                    "returncode": proc.returncode,
                    "output": output[-4000:],
                    "queue_file": str(queue_file),
                })
                self._json(500, {
                    "ok": False,
                    "error": "本地归档失败，详见 鱼生词器-错误日志.log",
                    "output": output[-1200:],
                })
                return
            if already:
                write_error({"event": "already_exists", "word": word, "output": output[-1000:]})
            self._json(200, {
                "ok": True,
                "word": word,
                "already_exists": already,
                "message": "已存在，未重复写入。" if already else "已写入本地，明天进入复习队列。",
            })
        except subprocess.TimeoutExpired:
            write_error({"event": "timeout", "word": word, "queue_file": str(queue_file)})
            self._json(504, {"ok": False, "error": "本地归档超时，详见错误日志。"})
        except Exception as exc:
            write_error({"event": "server_error", "word": word, "error": str(exc), "queue_file": str(queue_file)})
            self._json(500, {"ok": False, "error": str(exc)})

    def end_headers(self):
        path = self.path.split('?')[0]
        if path == '' or path == '/':
            content_type = 'text/html; charset=utf-8'
        else:
            content_type, _ = mimetypes.guess_type(path)
            if not content_type:
                content_type = 'text/plain'
            if content_type.startswith('text/'):
                content_type += '; charset=utf-8'
        self.send_header('Content-Type', content_type)
        super().end_headers()


if __name__ == "__main__":
    server = ThreadingHTTPServer(('0.0.0.0', 8000), SmartHandler)
    print("服务器已启动：http://localhost:8000")
    print("手机或局域网访问：http://你的IP:8000")
    print("本地生词器 API：POST http://127.0.0.1:8000/api/fish-word")
    server.serve_forever()
