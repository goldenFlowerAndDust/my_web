# -*- coding: utf-8 -*-
"""
词素自动归档核心模块。

功能：
1. 调用 DeepSeek API 分析一个英文单词的构词方式；
2. 后缀/前缀词写入 专升本英语核心词汇通关.html 的对应词族；
3. 词根/复合词/原子词写入 词素/ 下对应页面；
4. 同步写入 复习清单/data.json，新词标记为第二天的“额外新增”（不占每日 20 个新词）。

API Key 读取顺序：
- 环境变量 DEEPSEEK_API_KEY
- 专升本备考/共享配置/数据/API.txt（推荐，英语/数学共用）
- 词素工具/API.txt（旧位置，兼容）
- 用户目录 .word_archiver_api_key（备用）
- 兼容旧位置：词素工具/api_key.txt
"""

from __future__ import annotations

import html
import json
import os
import re
import shutil
import threading
import time
import urllib.error
import urllib.request
import difflib
import gzip
try:
    import requests
except ImportError:  # 兼容没装 requests 的环境，退回 urllib
    requests = None
# 2026-11-24 校园网下 TLS1.3 握手会超时，强制用 TLS1.2（Node 侧不受影响）
_SSL_CTX = None


def _ssl_context():
    global _SSL_CTX
    if _SSL_CTX is None:
        import ssl
        try:
            ctx = ssl.create_default_context()
            ctx.maximum_version = ssl.TLSVersion.TLSv1_2
            _SSL_CTX = ctx
        except Exception:
            _SSL_CTX = ssl.create_default_context()
    return _SSL_CTX


def _post_paced(url: str, headers: dict[str, str], body: bytes, chunk: int = 500, delay: float = 0.02) -> str:
    """校园网会丢掉一次性写入的大请求体；分小块+间隔发送才不会被掐。

    2026-11-24 实测：一次写 2.7KB 必被远端断开，500B/20ms 分片则正常。
    """
    import socket
    import ssl
    from urllib.parse import urlsplit

    parts = urlsplit(url)
    host = parts.hostname or ''
    port = parts.port or 443
    path = parts.path or '/'
    if parts.query:
        path += '?' + parts.query

    ctx = _ssl_context()
    raw_sock = socket.create_connection((host, port), timeout=60)
    sock = ctx.wrap_socket(raw_sock, server_hostname=host)
    try:
        head = (
            'POST %s HTTP/1.1\r\nHost: %s\r\n' % (path, host)
            + ''.join('%s: %s\r\n' % (k, v) for k, v in headers.items())
            + 'Content-Length: %d\r\nConnection: close\r\n\r\n' % len(body)
        ).encode('utf-8')
        data = head + body
        for i in range(0, len(data), chunk):
            sock.sendall(data[i:i + chunk])
            if delay:
                time.sleep(delay)
        buf = b''
        while True:
            part2 = sock.recv(8192)
            if not part2:
                break
            buf += part2
    finally:
        sock.close()

    text = buf.decode('utf-8', errors='replace')
    if not text:
        raise ArchiveError('DeepSeek API 没有返回内容（连接被掐断）。')
    status_line, _, rest = text.partition('\r\n')
    try:
        status = int(status_line.split()[1])
    except (IndexError, ValueError) as exc:
        raise ArchiveError('DeepSeek API 响应异常：%s' % text[:200]) from exc
    header_blob, _, body_text = rest.partition('\r\n\r\n')
    if 'transfer-encoding: chunked' in header_blob.lower():
        body_text = _dechunk(body_text)
    if status >= 400:
        raise ArchiveError('DeepSeek API 返回 HTTP %s：%s' % (status, body_text[:500]))
    return body_text

try:
    from 网络代理 import configure as _configure_proxy
except ImportError:
    _configure_proxy = None
if _configure_proxy:
    _configure_proxy()

from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

CONTENT_ROOT = Path(__file__).resolve().parents[4]
BASE = CONTENT_ROOT / "专升本备考" / "备考专升本英语"
TOOL_DIR = Path(__file__).resolve().parent
FISH_WORD_ADDED_BY = os.environ.get("FISH_WORD_ADDED_BY", "").strip()
FISH_WORD_SOURCE = os.environ.get("FISH_WORD_SOURCE", "").strip()
WORD_PAGE = BASE / "专升本英语核心词汇通关.html"
DATA_JSON = BASE / "复习清单" / "data.json"
CI_DIR = BASE / "词素"
LOG_FILE = TOOL_DIR / "归档日志.jsonl"
BACKUP_DIR = TOOL_DIR / "backups"
REVIEW_BACKUP_DIR = TOOL_DIR / "review_backups"
REVIEW_ARCHIVE_DIR = BASE / "复习清单" / "归档"
API_TXT = TOOL_DIR / "API.txt"
SHARED_KEY_FILE = Path(__file__).resolve().parents[3] / "共享配置" / "数据" / "API.txt"
HOME_KEY_FILE = Path.home() / ".word_archiver_api_key"
API_KEY_FILE = TOOL_DIR / "api_key.txt"  # 兼容旧位置

API_URL = os.environ.get("DEEPSEEK_API_URL", "https://api.deepseek.com/chat/completions")
MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-chat")
DAILY_NEW = 20
POS_ZH = {
    "n.": "名词", "v.": "动词", "vt.": "及物动词", "vi.": "不及物动词",
    "adj.": "形容词", "adv.": "副词", "pron.": "代词", "prep.": "介词",
    "conj.": "连词", "num.": "数词", "art.": "冠词", "interj.": "感叹词",
    "aux.": "助动词", "modal": "情态动词", "phrase": "短语",
}


def normalize_pos(value: object) -> str:
    text = str(value or "").strip().lower().replace("，", "/").replace(",", "/")
    text = re.sub(r"\s+", "", text).strip(".")
    if text in {"int", "intj", "interj", "interjection"}:
        return "interj."
    if text in {"phr", "phrase"}:
        return "phrase"
    if text in {"n", "v", "vt", "vi", "adj", "adv", "pron", "prep", "conj", "num", "art", "aux"}:
        return text + "."
    return text


def pos_zh(value: str) -> str:
    return POS_ZH.get(normalize_pos(value), "其他")


WRITE_LOCK = threading.Lock()

TYPE_LABELS = {
    "suffix": "后缀派生词",
    "prefix": "前缀派生词",
    "root_family": "词根族 / 词根本体-变体",
    "compound": "复合词",
    "atom": "原子词",
}

FOLDER_BY_TYPE = {
    "derived": "词根-本体-变体【派生词】",
    "root_family": "词根族",
    "compound": "复合词",
    "atom": "原子词",
}

SYSTEM_PROMPT = r"""你是一位严谨的英语构词法老师，服务对象是中国专升本英语学习者。
分析且只分析一个英文单词，输出一个 JSON 对象，不要输出 Markdown、解释文字或代码块。

分类规则（必须按真实构词判断，不能只看结尾字母）：
1. suffix：一个能产的派生后缀明确适用，去掉后缀后能得到真实词根/基础词，且词义能由构词解释。
   例如 helpful = help + -ful；happiness = happy + -ness（注意 y→i）。
   反例：corner、flower、mother 不能因为结尾是 -er 就当作 agent suffix。
2. prefix：一个明确的前缀适用，例如 unhappy = un- + happy；rewrite = re- + write。
3. root_family：这个词最适合通过词根族/词根本体与变体来记；root 可以是自由词根（如 law）
   或黏着词根（如 intellig-）。请给出 root、root_meaning_zh、root_is_free、related（同族词）。
4. compound：由两个或以上自由语素复合而成，如 sunflower = sun + flower；请给出 components。
5. atom：不能可靠拆分的原子词，如 book、water、corner；不要硬拆。

其他要求：
- word 必须与输入完全一致（小写）。
- meaning_zh 用简洁中文概括全部释义；senses 1–6 条，**每条必须包含 pos、zh、example、example_zh**，可选 collocation / collocation_zh。
- 必须覆盖该词常见词性，不能漏掉明显的 n. / v. / adj.；像 mean 这种有名词、动词、形容词用法的，三个词性都要出现。
- pos 用标准缩写：n. / v. / adj. / adv. / prep. / pron. / conj. / num. / art. / int. / aux. / phr.；同一个词的多个词性要拆成多条 sense，不要把词性只写在 note 末尾。
- 每个 sense 的 example 必须是一个自然、简短、能体现该词性和该义项的英文例句；example_zh 是准确中文翻译。
- note 只写构词/拼写/易混点，不要重复词性。
- level 只能是：小学、初中、高中、专升本、超纲。
- related 只放真实存在的同族词，0–6 条，每条包含 word、meaning_zh、pos、example、example_zh、note。
- 同族词的 example 也必须能体现它的词性和该释义；不要为空。
- plural 字段必须判断单复数：has_plural 表示是否存在复数；is_plural 表示输入词本身是否复数；singular/plural 写原词和复数；same_form 表示单复数同形；same_meaning 表示复数含义是否与原词相同。不可数名词、形容词、动词等没有复数时 has_plural=false。
- 对没有把握的拆分要选择 atom 或 root_family，不要编造词根。
- 输出 JSON 字段：
{
  "word": "helpful",
  "meaning_zh": "有帮助的；有益的",
  "pos": "adj.",
  "level": "小学",
  "plural": {
    "has_plural": false,
    "is_plural": false,
    "singular": "helpful",
    "plural": "",
    "same_form": false,
    "same_meaning": true
  },
  "morphology": {
    "type": "suffix",
    "affix": "ful",
    "root": "help",
    "root_meaning_zh": "帮助；有助于",
    "root_is_free": true,
    "explanation": "help（帮助）+ -ful（充满……的）",
    "components": []
  },
  "senses": [
    {"pos": "adj.", "zh": "有帮助的；有益的", "example": "She gave me some helpful advice.", "example_zh": "她给了我一些有用的建议。", "collocation": "helpful advice", "collocation_zh": "有用的建议"},
    {"pos": "adj.", "zh": "乐于助人的", "example": "He is a helpful teacher.", "example_zh": "他是一位乐于助人的老师。", "collocation": "a helpful teacher", "collocation_zh": "乐于助人的老师"}
  ],
  "example": "She gave me some helpful advice.",
  "example_zh": "她给了我一些有用的建议。",
  "note": "help + -ful；-ful 常表示“充满……的”。",
  "related": [
    {"word": "helpfully", "meaning_zh": "有帮助地", "pos": "adv.", "example": "She helpfully pointed out the error.", "example_zh": "她好心地指出了错误。", "note": "helpful + -ly"}
  ]
}"""


class ArchiveError(Exception):
    """可展示给用户的归档错误。"""


# ---------------------------------------------------------------------------
# 基础工具
# ---------------------------------------------------------------------------

def read_api_key() -> str:
    key = (os.environ.get("DEEPSEEK_API_KEY") or "").strip()
    if key:
        return key
    for path in (SHARED_KEY_FILE, API_TXT, HOME_KEY_FILE, API_KEY_FILE):
        if path.exists():
            key = path.read_text(encoding="utf-8").strip()
            if key:
                return key
    raise ArchiveError(
        "未配置 API Key：请写入 专升本备考/共享配置/数据/API.txt，"
        "或设置 DEEPSEEK_API_KEY。"
    )


def normalize_word(raw: str) -> str:
    word = (raw or "").strip().lower()
    if not re.fullmatch(r"[a-z][a-z'-]{0,48}", word):
        raise ArchiveError("请输入单个英文单词（只允许字母、连字符和撇号，最长 49 字符）。")
    if word.endswith("'s"):
        word = word[:-2]
    return word


# ---------------------------------------------------------------------------
# 本地单词检查：错词不写库，并给出近似正确拼写
# ---------------------------------------------------------------------------

_WORD_SET: frozenset[str] | None = None


def _load_word_set() -> frozenset[str]:
    global _WORD_SET
    if _WORD_SET is not None:
        return _WORD_SET
    path = TOOL_DIR / "english_words.json.gz"
    try:
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            raw = json.load(fh)
        _WORD_SET = frozenset(str(k).strip().lower() for k in raw if k)
    except (OSError, ValueError, gzip.BadGzipFile):
        _WORD_SET = frozenset()
    return _WORD_SET


def _base_forms(word: str) -> list[str]:
    bases = [word]
    for suffix in ("s", "es", "ed", "ing", "ly", "er", "est"):
        if word.endswith(suffix) and len(word) > len(suffix) + 2:
            base = word[: -len(suffix)]
            bases.append(base)
            if base.endswith("i"):
                bases.append(base[:-1] + "y")
            if len(base) > 2 and base[-1] == base[-2]:
                bases.append(base[:-1])
    return list(dict.fromkeys(bases))


def check_spelling(word: str) -> tuple[bool, list[str]]:
    """返回 (是否像正确英文词, 近似建议)。词典缺失时不拦截。"""
    words = _load_word_set()
    if not words:
        return True, []
    lowered = word.strip().lower()
    if lowered in words:
        return True, []

    # 连字符/撇号词：每一段都是已知词才通过。
    if "-" in lowered or "'" in lowered:
        parts = [p for p in re.split(r"[-']", lowered) if p]
        if parts and all(p in words for p in parts):
            return True, []

    # 允许常见屈折变化；不把 improt 这类词误放进去。
    if any(base in words for base in _base_forms(lowered)):
        return True, []

    suggestions = difflib.get_close_matches(lowered, list(words), n=3, cutoff=0.72)
    return False, suggestions


def spelling_error(word: str, suggestions: list[str]) -> ArchiveError:
    hint = ""
    if suggestions:
        hint = "；你是不是想输入：" + " / ".join(suggestions)
    return ArchiveError(
        "「%s」不像常见英文单词，疑似拼写错误%s。为避免污染词库，未写入。"
        % (word, hint)
    )


def esc(value: Any) -> str:
    return html.escape(str(value if value is not None else ""), quote=False)


def esc_attr(value: Any) -> str:
    return html.escape(str(value if value is not None else ""), quote=True)


def strip_affix(value: str) -> str:
    return (value or "").strip().strip("-").strip().lower()


def safe_component(value: str, fallback: str = "word") -> str:
    value = (value or "").strip()
    value = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", value)
    value = value.strip(" .-")
    return value or fallback


def today_str() -> str:
    return date.today().isoformat()


def add_days(date_str: str, days: int) -> str:
    return (date.fromisoformat(date_str) + timedelta(days=days)).isoformat()


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write_text_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="\n")
    os.replace(tmp, path)


def append_log(record: dict[str, Any]) -> None:
    LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
    entry = {
        "time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        **record,
    }
    if FISH_WORD_ADDED_BY:
        entry["addedBy"] = FISH_WORD_ADDED_BY
    if FISH_WORD_SOURCE:
        entry["source"] = FISH_WORD_SOURCE
    # 添加日志自动带出词性，避免每个归档分支重复拼字段。
    if "pos" not in entry and entry.get("word") and "," not in str(entry.get("word")):
        try:
            data = load_data()
            category, item = find_data_item(data, str(entry.get("word")))
            if item:
                entry["pos"] = str(item.get("pos") or "")
                entry["pos_zh"] = str(item.get("pos_zh") or "")
                senses = item.get("senses") or []
                if senses and isinstance(senses[0], dict):
                    entry["sense"] = str(senses[0].get("zh") or " ")
        except (OSError, ValueError, ArchiveError):
            pass
    with LOG_FILE.open("a", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(entry, ensure_ascii=False) + "\n")

    # 同步刷新“添加日志/”按天归档；归档失败不能影响主流程。
    try:
        from archive_added_logs import refresh as refresh_added_logs
        refresh_added_logs()
    except Exception:
        pass


def backup_paths(paths: list[Path]) -> str:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    target = BACKUP_DIR / stamp
    target.mkdir(parents=True, exist_ok=True)
    for path in paths:
        if not path.exists():
            continue
        try:
            rel = path.relative_to(BASE)
        except ValueError:
            rel = Path(path.name)
        dest = target / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, dest)
    try:
        return str(target.relative_to(BASE))
    except ValueError:
        # 迁移后备份目录在 AI答疑/英语答疑/engine 下，不再位于 BASE 内。
        return str(target.relative_to(TOOL_DIR))


# ---------------------------------------------------------------------------
# DeepSeek API
# ---------------------------------------------------------------------------

def _extract_json_object(content: str) -> dict[str, Any]:
    text = (content or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end < start:
        raise ArchiveError("API 没有返回 JSON 对象，请重试。")
    try:
        obj = json.loads(text[start:end + 1])
    except json.JSONDecodeError as exc:
        raise ArchiveError("API 返回的 JSON 无法解析：%s" % exc) from exc
    if not isinstance(obj, dict):
        raise ArchiveError("API 返回的不是 JSON 对象。")
    return obj


def call_deepseek(word: str, hint: str = "") -> dict[str, Any]:
    key = read_api_key()
    user_payload = {"word": word}
    if hint.strip():
        user_payload["meaning_hint"] = hint.strip()

    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
        ],
        "temperature": 0.15,
        "max_tokens": 2200,
        "response_format": {"type": "json_object"},
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "dafiyu-word-archiver/1.0",
        },
        method="POST",
    )
    last_error = None
    raw = ""
    try:
        raw = _post_paced(API_URL, {
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "dafiyu-word-archiver/1.0",
            "Accept-Encoding": "identity",
        }, json.dumps(payload, ensure_ascii=False).encode("utf-8"))
        last_error = None
    except Exception as _paced_exc:  # 分片也失败时退回原路径
        last_error = _paced_exc
        raw = ""
    if raw:
        pass
    elif requests is not None:
        # 2026-11-24：校园网/杀软环境下 urllib 的 TLS1.2 会被远端直接断开，
        # requests 走系统 TLS 栈正常；优先用它。
        for attempt in range(3):
            try:
                resp = requests.post(
                    API_URL,
                    headers={
                        "Authorization": "Bearer " + key,
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "dafiyu-word-archiver/1.0",
                    },
                    json=payload,
                    timeout=90,
                )
                if resp.status_code >= 400:
                    raise ArchiveError(
                        "DeepSeek API 返回 HTTP %s：%s" % (resp.status_code, resp.text[:500])
                    )
                raw = resp.text
                last_error = None
                break
            except ArchiveError:
                raise
            except requests.RequestException as exc:
                last_error = exc
                if attempt < 2:
                    time.sleep(0.8 + attempt * 0.5)
        if last_error is not None:
            raise ArchiveError("无法连接 DeepSeek API：%s" % last_error) from last_error
    else:
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=90, context=_ssl_context()) as resp:
                    raw = resp.read().decode("utf-8", errors="replace")
                last_error = None
                break
            except urllib.error.HTTPError as exc:
                detail = exc.read().decode("utf-8", errors="replace")[:500]
                raise ArchiveError("DeepSeek API 返回 HTTP %s：%s" % (exc.code, detail)) from exc
            except (urllib.error.URLError, TimeoutError) as exc:
                last_error = exc
                if attempt < 2:
                    time.sleep(0.8 + attempt * 0.5)
        if last_error is not None:
            if isinstance(last_error, TimeoutError):
                raise ArchiveError("DeepSeek API 请求超时，请稍后重试。") from last_error
            raise ArchiveError("无法连接 DeepSeek API：%s" % last_error.reason) from last_error

    try:
        data = json.loads(raw)
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise ArchiveError("DeepSeek API 响应格式异常：%s" % raw[:300]) from exc

    return _extract_json_object(content)


def _normalize_type(raw: str) -> str:
    value = str(raw or "").strip().lower().replace("-", "_")
    aliases = {
        "root": "root_family",
        "root_family": "root_family",
        "rootfamily": "root_family",
        "derived": "root_family",
        "derivation": "root_family",
        "compound": "compound",
        "atom": "atom",
        "atomic": "atom",
        "simple": "atom",
        "suffix": "suffix",
        "prefix": "prefix",
    }
    return aliases.get(value, "")


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() not in {"false", "0", "no", "否", ""}
    return bool(value)


def _normalize_plural_info(raw: Any, word: str) -> dict[str, Any]:
    data = raw if isinstance(raw, dict) else {}
    singular = ""
    plural = ""
    for key in ("singular", "base", "singular_word"):
        value = normalize_word(str(data.get(key) or "")) if str(data.get(key) or "").strip() else ""
        if value:
            singular = value
            break
    for key in ("plural", "plural_word", "plural_form"):
        value = normalize_word(str(data.get(key) or "")) if str(data.get(key) or "").strip() else ""
        if value:
            plural = value
            break
    same_form = _as_bool(data.get("same_form", False))
    same_meaning = _as_bool(data.get("same_meaning", False))
    has_plural = _as_bool(data.get("has_plural", bool(plural or same_form)))
    is_plural = _as_bool(data.get("is_plural", bool(plural and word == plural and singular and singular != plural)))
    if same_form:
        singular = singular or word
        plural = plural or word
        has_plural = True
        is_plural = False
    if not singular:
        singular = word
    if has_plural and not plural:
        plural = word if same_form else ""
    return {
        "has_plural": bool(has_plural and plural),
        "is_plural": is_plural,
        "singular": singular,
        "plural": plural,
        "same_form": same_form,
        "same_meaning": same_meaning,
    }


def validate_analysis(raw: dict[str, Any], expected_word: str) -> dict[str, Any]:
    word = normalize_word(str(raw.get("word") or expected_word))
    if word != expected_word:
        # 以用户输入为准，但保留 API 的词义分析；避免 API 改写单词
        word = expected_word

    meaning = str(raw.get("meaning_zh") or "").strip()
    if not meaning:
        raise ArchiveError("API 没有返回中文释义。")

    pos = str(raw.get("pos") or "").strip() or "word"
    level = str(raw.get("level") or "").strip() or "专升本"
    if level not in {"小学", "初中", "高中", "专升本", "超纲"}:
        level = "专升本"

    morph = raw.get("morphology") or {}
    if not isinstance(morph, dict):
        raise ArchiveError("API 返回的 morphology 不是对象。")
    mtype = _normalize_type(morph.get("type"))
    if not mtype:
        raise ArchiveError("API 没有给出可识别的构词类型。")

    affix = strip_affix(str(morph.get("affix") or ""))
    root = str(morph.get("root") or "").strip().strip("-")
    root_zh = str(morph.get("root_meaning_zh") or "").strip()
    root_free = _as_bool(morph.get("root_is_free", True))
    explanation = str(morph.get("explanation") or "").strip()
    components = morph.get("components") or []
    if not isinstance(components, list):
        components = []
    components = [str(x).strip() for x in components if str(x).strip()]

    if mtype in {"suffix", "prefix"}:
        if not affix or not re.fullmatch(r"[a-z]{1,10}", affix):
            raise ArchiveError("API 给出的词缀不合法。")
        plural_suffix = False
        if mtype == "suffix" and not word.endswith(affix):
            # requirements = requirement + -ment + 复数 -s，仍归入 -ment 词族。
            if word.endswith(affix + "s"):
                plural_suffix = True
            elif word.endswith(affix + "es"):
                plural_suffix = True
            else:
                raise ArchiveError("API 把 %s 判为后缀 -%s，但单词不以该后缀结尾。" % (word, affix))
        if mtype == "prefix" and not word.startswith(affix):
            raise ArchiveError("API 把 %s 判为前缀 %s-，但单词不以该前缀开头。" % (word, affix))
        if not root:
            if mtype == "suffix":
                cut = len(affix) + (1 if plural_suffix else 0)
                root = word[:-cut]
            else:
                root = word[len(affix):]
        if not root:
            raise ArchiveError("API 没有给出词根/基础词。")
        if not root_zh:
            root_zh = meaning
    elif mtype == "root_family":
        if not root:
            raise ArchiveError("API 判为词根族，但没有给出词根。")
        if not root_zh:
            root_zh = meaning
    elif mtype == "compound":
        if len(components) < 2:
            raise ArchiveError("API 判为复合词，但没有给出至少两个构词成分。")
        root = root or " + ".join(components)
        root_zh = root_zh or meaning
    elif mtype == "atom":
        root = root or word
        root_zh = root_zh or meaning

    senses_raw = raw.get("senses") or []
    senses: list[dict[str, str]] = []
    if isinstance(senses_raw, list):
        for item in senses_raw[:6]:
            if isinstance(item, str):
                zh = item.strip()
                if zh:
                    senses.append({
                        "pos": normalize_pos(pos),
                        "pos_zh": pos_zh(pos),
                        "zh": zh,
                        "example": "",
                        "example_zh": "",
                        "collocation": "",
                        "collocation_zh": "",
                    })
            elif isinstance(item, dict):
                zh = str(item.get("zh") or "").strip()
                if not zh:
                    continue
                sense_pos = normalize_pos(item.get("pos") or pos)
                senses.append({
                    "pos": sense_pos,
                    "pos_zh": pos_zh(sense_pos),
                    "zh": zh,
                    "example": str(item.get("example") or "").strip(),
                    "example_zh": str(item.get("example_zh") or "").strip(),
                    "collocation": str(item.get("collocation") or "").strip(),
                    "collocation_zh": str(item.get("collocation_zh") or "").strip(),
                })
    if not senses:
        senses = [{
            "pos": normalize_pos(pos),
            "pos_zh": pos_zh(pos),
            "zh": meaning,
            "example": "",
            "example_zh": "",
            "collocation": "",
            "collocation_zh": "",
        }]

    sense_positions: list[str] = []
    for sense in senses:
        sense_pos = normalize_pos(sense.get("pos") or "")
        if sense_pos and sense_pos not in sense_positions:
            sense_positions.append(sense_pos)
    if sense_positions:
        pos = " / ".join(sense_positions)

    example = str(raw.get("example") or "").strip()
    example_zh = str(raw.get("example_zh") or "").strip()
    if not example or not example_zh:
        raise ArchiveError("API 没有返回完整的英文例句和中文翻译。")

    note = str(raw.get("note") or "").strip() or explanation or "自动收录"

    related_raw = raw.get("related") or []
    related: list[dict[str, str]] = []
    if isinstance(related_raw, list):
        for item in related_raw[:6]:
            if not isinstance(item, dict):
                continue
            try:
                rw = normalize_word(str(item.get("word") or ""))
            except ArchiveError:
                continue
            if not rw or rw == word:
                continue
            related.append({
                "word": rw,
                "meaning_zh": str(item.get("meaning_zh") or "").strip(),
                "pos": str(item.get("pos") or "").strip(),
                "example": str(item.get("example") or "").strip(),
                "example_zh": str(item.get("example_zh") or "").strip(),
                "note": str(item.get("note") or "").strip(),
            })

    if mtype in {"suffix", "prefix"}:
        target_kind = "core"
        target_category = "核心词汇通关"
        target_folder = ""
        target_label = "核心词汇通关 · %s %s" % (
            "-" + affix if mtype == "suffix" else affix + "-",
            "后缀" if mtype == "suffix" else "前缀",
        )
    elif mtype == "root_family":
        if root_free:
            target_kind = "derived"
            target_folder = FOLDER_BY_TYPE["derived"]
            target_label = "词素 / 词根-本体-变体【派生词】"
        else:
            target_kind = "root_family"
            target_folder = FOLDER_BY_TYPE["root_family"]
            target_label = "词素 / 词根族"
        target_category = "词素/" + target_folder
    elif mtype == "compound":
        target_kind = "compound"
        target_folder = FOLDER_BY_TYPE["compound"]
        target_category = "词素/" + target_folder
        target_label = "词素 / 复合词"
    else:
        target_kind = "atom"
        target_folder = FOLDER_BY_TYPE["atom"]
        target_category = "词素/" + target_folder
        target_label = "词素 / 原子词"

    return {
        "word": word,
        "meaning_zh": meaning,
        "pos": pos,
        "pos_zh": " / ".join(dict.fromkeys(pos_zh(S["pos"]) for S in senses)),
        "level": level,
        "morphology": {
            "type": mtype,
            "affix": affix,
            "root": root,
            "root_meaning_zh": root_zh,
            "root_is_free": root_free,
            "explanation": explanation or ("%s = %s + %s" % (word, root, affix)),
            "components": components,
        },
        "senses": senses,
        "example": example,
        "example_zh": example_zh,
        "note": note,
        "related": related,
        "plural": _normalize_plural_info(raw.get("plural"), word),
        "target": {
            "kind": target_kind,
            "category": target_category,
            "folder": target_folder,
            "label": target_label,
        },
        "raw_type": mtype,
    }


def analyze_word(word: str, hint: str = "") -> dict[str, Any]:
    word = normalize_word(word)
    if not word:
        raise ArchiveError("请输入英文单词。")
    raw = call_deepseek(word, hint)
    analysis = validate_analysis(raw, word)
    # 模型偶尔会把请求词回成库里的近形词（例如 port → improt），
    # 页面路径和 data.json 必须跟随用户实际请求的词，不能跟着模型的错词走。
    if str(analysis.get("word") or "").strip().lower() != word:
        analysis["word"] = word
    return analysis


# ---------------------------------------------------------------------------
# 单词页面写入
# ---------------------------------------------------------------------------

def _pos_summary(analysis: dict[str, Any]) -> str:
    values: list[str] = []
    for sense in analysis.get("senses", []):
        pos = str(sense.get("pos") or "").strip()
        if pos and pos not in values:
            values.append(pos)
    return " / ".join(values) or str(analysis.get("pos") or "").strip()


def _group_senses_by_pos(analysis: dict[str, Any]) -> list[tuple[str, list[dict[str, str]]]]:
    """按词性分组，保持 AI 输出顺序；同词性合并到一组。"""
    fallback = str(analysis.get("pos") or "").strip()
    groups: list[tuple[str, list[dict[str, str]]]] = []
    by_pos: dict[str, list[dict[str, str]]] = {}
    for sense in analysis.get("senses", []):
        pos = str(sense.get("pos") or fallback or "其他").strip()
        if pos not in by_pos:
            by_pos[pos] = []
            groups.append((pos, by_pos[pos]))
        by_pos[pos].append(sense)
    if not groups:
        groups.append((fallback or "其他", [{
            "zh": analysis.get("meaning_zh", ""),
            "example": analysis.get("example", ""),
            "example_zh": analysis.get("example_zh", ""),
            "collocation": "",
            "collocation_zh": "",
        }]))
    return groups


def _sense_items_html(analysis: dict[str, Any]) -> str:
    controls = "①②③④⑤⑥"
    groups = _group_senses_by_pos(analysis)
    group_rows = []
    number = 0
    for pos, senses in groups:
        sense_rows = []
        for sense in senses:
            if number >= len(controls):
                break
            colloc = ""
            if sense.get("collocation"):
                colloc = ' <span class="colloc"><code class="en">%s</code><span class="zh">%s</span></span>' % (
                    esc(sense["collocation"]), esc(sense.get("collocation_zh", ""))
                )
            example = str(sense.get("example") or analysis.get("example") or "").strip()
            example_zh = str(sense.get("example_zh") or analysis.get("example_zh") or "").strip()
            example_html = ""
            if example:
                example_html += (
                    '                        <p class="sense_example"><span class="example_label">例</span><code class="en">%s</code></p>\n'
                    % esc(example)
                )
            if example_zh:
                example_html += (
                    '                        <p class="sense_example_zh"><span class="zh">%s</span></p>\n'
                    % esc(example_zh)
                )
            sense_rows.append(
                '                    <li class="sense_item">\n'
                '                        <div class="sense_main"><span class="sense_no">%s</span><span class="zh">%s</span>%s</div>\n'
                '%s'
                '                    </li>'
                % (controls[number], esc(sense["zh"]), colloc, example_html)
            )
            number += 1
        if sense_rows:
            group_rows.append(
                '                <li class="pos_group">\n'
                '                    <span class="pos_tag">%s</span>\n'
                '                    <ul class="pos_meanings">\n%s\n'
                '                    </ul>\n'
                '                </li>'
                % (esc(pos), "\n".join(sense_rows))
            )
    return "\n".join(group_rows)


def word_card_html(analysis: dict[str, Any]) -> str:
    w = analysis
    morph = w["morphology"]
    word = w["word"]
    note = w.get("note") or morph.get("explanation", "")
    return f'''            <li class="word_item word-card" id="word-{esc_attr(word)}" data-word="{esc_attr(word)}">
                <div class="word_line">
                    <code class="en">{esc(morph["root"])}(<span class="zh">{esc(morph["root_meaning_zh"])}</span>)</code>
                    <span class="arrow" aria-hidden="true">——&gt;</span>
                    <span class="word_pos">{esc(_pos_summary(w))}</span>
                    <code class="en">{esc(word)}(<span class="zh">{esc(w["meaning_zh"])}</span>)</code>
                    <span class="word_level">{esc(w["level"])}</span>
                </div>
                <div class="answer">
                    <ul class="sense_list">
{_sense_items_html(w)}
                    </ul>
                    <p class="note">{esc(note)}</p>
                </div>
            </li>'''


def _insert_into_group(page: str, suffix: str, card: str) -> tuple[str, bool] | None:
    pattern = re.compile(
        r'<article\b[^>]*data-suffix="' + re.escape(suffix) + r'"[^>]*>.*?</article>',
        re.S,
    )
    match = pattern.search(page)
    if not match:
        return None
    block = match.group(0)
    open_idx = block.find('<ol class="word_div">')
    close_idx = block.rfind("</ol>")
    if open_idx < 0 or close_idx < 0:
        raise ArchiveError("目标词族缺少 word_div 列表，无法插入。")
    new_block = block[:close_idx] + card + "\n" + block[close_idx:]
    return page[:match.start()] + new_block + page[match.end():], False


def _new_group_html(analysis: dict[str, Any]) -> str:
    w = analysis
    morph = w["morphology"]
    affix = morph["affix"]
    is_suffix = morph["type"] == "suffix"
    label = ("-" + affix) if is_suffix else (affix + "-")
    title = "%s %s自动收录" % (label, "后缀" if is_suffix else "前缀")
    return f'''        <article class="word_group" data-suffix="{esc_attr(affix)}" id="group_{esc_attr(affix)}" data-auto="1">
            <div class="group_head">
                <div class="group_title">
                    <span class="suffix_badge suffix_auto">{esc(label)}</span>
                    <div>
                        <h2>{esc(title)}</h2>
                        <p class="group_sub">API 自动补充：{esc(w["word"])}</p>
                    </div>
                </div>
                <span class="group_count">1 个词</span>
            </div>
            <div class="group_tips">
                <p><strong>构词提示</strong>{esc(morph["explanation"])}</p>
            </div>
            <ol class="word_div">
{word_card_html(w)}
            </ol>
        </article>'''

def _insert_new_group(page: str, analysis: dict[str, Any]) -> str:
    footer_idx = page.find("<!-- ================= 页脚")
    if footer_idx < 0:
        raise ArchiveError("单词页找不到页脚标记，无法追加新词族。")
    section_close = page.rfind("</section>", 0, footer_idx)
    if section_close < 0:
        raise ArchiveError("单词页找不到词族区域结尾，无法追加新词族。")
    group = _new_group_html(analysis)
    return page[:section_close] + group + "\n\n    " + page[section_close:]


def _ensure_auto_badge_css(page: str) -> str:
    if ".suffix_auto" in page:
        return page
    style_close = page.find("</style>")
    if style_close < 0:
        return page
    css = """
        .suffix_auto {
            background: linear-gradient(135deg, #6C3483 0%, #B7950B 100%);
        }
"""
    return page[:style_close] + css + page[style_close:]


def insert_into_word_page(analysis: dict[str, Any]) -> dict[str, Any]:
    word = analysis["word"]
    morph = analysis["morphology"]
    if morph["type"] not in {"suffix", "prefix"}:
        raise ArchiveError("只有后缀/前缀词才写入核心词汇页。")
    affix = morph["affix"]
    if not WORD_PAGE.exists():
        raise ArchiveError("找不到 专升本英语核心词汇通关.html。")
    page = read_text(WORD_PAGE)
    if re.search(r'data-word="' + re.escape(word) + r'"', page):
        raise ArchiveError("核心词汇页中已经有 %s，未重复写入。" % word)

    card = word_card_html(analysis)
    inserted = _insert_into_group(page, affix, card)
    if inserted:
        new_page, _ = inserted
        group_created = False
        target = "核心词汇通关 · -%s" % affix if morph["type"] == "suffix" else "核心词汇通关 · %s-" % affix
    else:
        new_page = _insert_new_group(page, analysis)
        new_page = _ensure_auto_badge_css(new_page)
        group_created = True
        target = "核心词汇通关 · 新词族 %s%s" % (
            "-" if morph["type"] == "suffix" else "",
            affix if morph["type"] == "suffix" else "-",
        )
    write_text_atomic(WORD_PAGE, new_page)
    return {
        "target": target,
        "group_created": group_created,
        "file": str(WORD_PAGE.relative_to(BASE)),
        "anchor": "word-" + word,
    }


# ---------------------------------------------------------------------------
# 词素页面
# ---------------------------------------------------------------------------

def _ci_page_path(analysis: dict[str, Any]) -> tuple[Path, str]:
    target = analysis["target"]
    kind = target["kind"]
    word = analysis["word"]
    morph = analysis["morphology"]
    root = safe_component(morph.get("root") or word, word)
    if kind == "derived":
        title = "本体-%s、以及它的变体" % root
        filename = "本体-%s、以及它的变体.html" % root
    elif kind == "root_family":
        title = "%s- 词根族" % root
        filename = "词根族：%s-.html" % root
    elif kind == "compound":
        title = "复合词：%s" % word
        filename = "复合词：%s.html" % word
    else:
        title = "原子词：%s" % word
        filename = "原子词：%s.html" % word
    folder = CI_DIR / target["folder"]
    return folder / safe_component(filename, word + ".html"), title


def _ci_card_html(analysis: dict[str, Any], is_main: bool) -> str:
    w = analysis
    morph = w["morphology"]
    word = w["word"]
    anchor = (' id="word-%s" data-word="%s"' % (esc_attr(word), esc_attr(word))) if is_main else ""
    classes = "word-card" if is_main else ""
    class_attr = (' class="%s"' % classes) if classes else ""
    note = str(morph.get("explanation", "") or w.get("note", "")).strip()
    pos = _pos_summary(w)
    pos_html = '<span class="pos_tag">%s</span>' % esc(pos) if pos else ""
    level_html = '<span class="level_tag">%s</span>' % esc(w.get("level", "")) if w.get("level") else ""
    return f'''            <li{class_attr}{anchor}>
                <div class="ci_word_head">
                    <code class="en">{esc(word)}</code>{pos_html}{level_html}
                </div>
                <ul class="sense_list pos_sense_list">
{_sense_items_html(w)}
                </ul>
                <p class="note">{esc(note)}</p>
            </li>'''


def _related_cards_html(analysis: dict[str, Any]) -> str:
    rows = []
    for item in analysis.get("related", []):
        pos = str(item.get("pos") or "").strip()
        pos_html = '<span class="pos_tag">%s</span>' % esc(pos) if pos else ""
        note = str(item.get("note") or "").strip()
        example = str(item.get("example") or "").strip()
        example_zh = str(item.get("example_zh") or "").strip()
        example_html = ""
        if example:
            example_html += '<p class="related_example"><code class="en">%s</code></p>' % esc(example)
        if example_zh:
            example_html += '<p class="related_example_zh"><span class="zh">%s</span></p>' % esc(example_zh)
        rows.append(f'''            <li class="related-card">
                <div class="ci_word_head">
                    <code class="en">{esc(item["word"])}</code>{pos_html}
                    <span class="zh">{esc(item.get("meaning_zh", ""))}</span>
                    <span class="level_tag">{esc(analysis.get("level", ""))}</span>
                </div>
                {example_html}
                <span class="note">{esc(note)}</span>
            </li>''')
    return "\n".join(rows)


def _ci_page_html(analysis: dict[str, Any], title: str, body_cards: str) -> str:
    w = analysis
    morph = w["morphology"]
    kind_note = {
        "derived": "词根-本体-变体：先抓本体，再扩展到派生词。",
        "root_family": "词根不能独立成词时，整族一起记。",
        "compound": "复合词：拆成自由语素理解，再合起来记。",
        "atom": "原子词：不可再分，直接整体记忆。",
    }.get(w["target"]["kind"], "")
    extra = ""
    if morph.get("components"):
        extra = '<p class="note">构词成分：%s</p>' % esc(" + ".join(morph["components"]))
    return f'''<!DOCTYPE html>
<html lang="zh">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{esc(title)}</title>
    <link rel="stylesheet" href="../../../../frontend——前端/JavaScript/JavaScript通用样式表.css">
    <link rel="stylesheet" href="../../单词独有样式表.css">
    <style>
        /* 让自动生成的词素页默认隐藏中文，点击词条或按钮再显示 */
        .hide-zh .zh, .hide-zh .note {{ opacity: 0 !important; visibility: hidden !important; }}
        .hide-zh .zh.show-zh, .hide-zh .note.show-note {{ opacity: 1 !important; visibility: visible !important; }}
    </style>
</head>
<body>
<main>
    <header>
        <h1>{esc(title)}</h1>
    </header>
    <section id="section_1">
        <p class="note">{esc(kind_note)}</p>
        <p class="note">{esc(morph.get("explanation", ""))}</p>
        {extra}
        <ol class="word_div">
{body_cards}
        </ol>
    </section>
    <section id="section_2"></section>
</main>
<script src="../../显示或隐藏.js"></script>
</body>
</html>
'''


def insert_into_ci(analysis: dict[str, Any]) -> dict[str, Any]:
    target = analysis["target"]
    if target["kind"] == "core":
        raise ArchiveError("后缀/前缀词应写入核心词汇页。")
    path, title = _ci_page_path(analysis)
    path.parent.mkdir(parents=True, exist_ok=True)
    main_card = _ci_card_html(analysis, True)
    related = _related_cards_html(analysis)
    created = not path.exists()

    if created:
        cards = main_card
        if related:
            cards += "\n" + related
        page = _ci_page_html(analysis, title, cards)
    else:
        page = read_text(path)
        if re.search(r'data-word="' + re.escape(analysis["word"]) + r'"', page):
            raise ArchiveError("%s 中已经有 %s，未重复写入。" % (path.name, analysis["word"]))
        open_idx = page.find('<ol class="word_div">')
        if open_idx < 0:
            # 在 section_1 末尾补一个列表
            section_close = page.find("</section>")
            if section_close < 0:
                raise ArchiveError("词素页面缺少 section，无法插入。")
            page = page[:section_close] + '\n        <ol class="word_div">\n' + main_card + "\n        </ol>\n    " + page[section_close:]
        else:
            close_idx = page.find("</ol>", open_idx)
            if close_idx < 0:
                raise ArchiveError("词素页面 word_div 未闭合。")
            page = page[:close_idx] + main_card + "\n" + page[close_idx:]

    write_text_atomic(path, page)
    return {
        "target": target["label"],
        "file": str(path.relative_to(BASE)),
        "created": created,
        "anchor": "word-" + analysis["word"],
    }


# ---------------------------------------------------------------------------
# 复习数据 / 日程
# ---------------------------------------------------------------------------

def _standalone_page_path(analysis: dict[str, Any]) -> Path:
    word = safe_component(analysis["word"], "word")
    if analysis.get("target", {}).get("kind") == "atom":
        return CI_DIR / "原子词" / ("原子词：" + word + ".html")
    return CI_DIR / "生词收录" / (word + ".html")


def insert_standalone_word_page(analysis: dict[str, Any]) -> dict[str, Any]:
    """每个通过生词器新增的词都有一张独立的词素 HTML 卡片。"""
    path = _standalone_page_path(analysis)
    path.parent.mkdir(parents=True, exist_ok=True)
    word = analysis["word"]
    if path.exists():
        page = read_text(path)
        if re.search(r'data-word="' + re.escape(word) + r'"', page):
            raise ArchiveError("%s 中已经有 %s，未重复写入。" % (path.name, word))
    is_atom = analysis.get("target", {}).get("kind") == "atom"
    title = ("原子词：%s" if is_atom else "单词：%s") % word
    cards = _ci_card_html(analysis, True)
    related = _related_cards_html(analysis)
    if related:
        cards += "\n" + related
    page = _ci_page_html(analysis, title, cards)
    write_text_atomic(path, page)
    return {
        "target": "词素 · 原子词" if is_atom else "词素 · 生词收录",
        "file": str(path.relative_to(BASE)),
        "created": True,
        "anchor": "word-" + word,
    }


def _core_word_card_html(page: str, word: str) -> str:
    start = page.find('id="word-' + word + '"')
    if start < 0:
        return ""
    start = page.rfind("<li", 0, start)
    if start < 0:
        return ""
    depth = 0
    for match in re.finditer(r"<li\b|</li>", page[start:]):
        if match.group(0).startswith("<li"):
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                return page[start:start + match.end()]
    return ""


def ensure_standalone_for_core_word(word: str) -> bool:
    """已有核心页词条补一张独立词素页面；不重新调用 AI。"""
    if not WORD_PAGE.exists():
        return False
    path = CI_DIR / "生词收录" / (safe_component(word, "word") + ".html")
    page = read_text(WORD_PAGE)
    card = _core_word_card_html(page, word)
    changed = False
    if not path.exists():
        if not card:
            return False
        path.parent.mkdir(parents=True, exist_ok=True)
        shell = f'''<!DOCTYPE html>
<html lang="zh">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>单词：{esc(word)}</title>
    <link rel="stylesheet" href="../../../../frontend——前端/JavaScript/JavaScript通用样式表.css">
    <link rel="stylesheet" href="../../单词独有样式表.css">
</head>
<body>
<main>
    <header><h1>单词：{esc(word)}</h1></header>
    <section id="section_1">
        <ol class="word_div">
{card}
        </ol>
    </section>
</main>
<script src="../../显示或隐藏.js"></script>
</body>
</html>
'''
        write_text_atomic(path, shell)
        changed = True
    data = load_data()
    target_path = "../" + str(path.relative_to(BASE)).replace("\\", "/") + "#word-" + word
    for items in data.values():
        if not isinstance(items, list):
            continue
        for item in items:
            if isinstance(item, dict) and item.get("word") == word and item.get("path") != target_path:
                item["path"] = target_path
                changed = True
    if changed:
        write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    return changed


def repair_missing_standalone() -> dict[str, Any]:
    """扫描 data.json，为只有核心页路径的词补独立词素页。"""
    data = load_data()
    repaired: list[dict[str, str]] = []
    skipped: list[str] = []
    for category, items in data.items():
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            word = str(item.get("word") or item.get("name") or "").strip()
            if not word:
                continue
            current = str(item.get("path") or "")
            expected = "词素/生词收录/" + word + ".html"
            normalized = current.replace("\\", "/")
            if expected in normalized:
                continue
            # 只修复仍指向核心词汇页的旧路径；已有其他词素页的词不强行搬动。
            if "专升本英语核心词汇通关.html" not in normalized and normalized:
                continue
            if ensure_standalone_for_core_word(word):
                repaired.append({"word": word, "category": category})
            else:
                skipped.append(word)
    return {
        "ok": True,
        "repaired": repaired,
        "skipped": skipped,
        "repaired_count": len(repaired),
        "skipped_count": len(skipped),
    }


def load_data() -> dict[str, Any]:
    if not DATA_JSON.exists():
        raise ArchiveError("找不到 复习清单/data.json。")
    try:
        data = json.loads(read_text(DATA_JSON))
    except json.JSONDecodeError as exc:
        raise ArchiveError("data.json 不是合法 JSON：%s" % exc) from exc
    if not isinstance(data, dict):
        raise ArchiveError("data.json 顶层不是对象。")
    return data


def all_names(data: dict[str, Any]) -> set[str]:
    names = set()
    for arr in data.values():
        if isinstance(arr, list):
            for item in arr:
                if isinstance(item, dict) and item.get("name"):
                    names.add(str(item["name"]))
    return names


def next_schedule_date(data: dict[str, Any]) -> str:
    counts: dict[str, int] = {}
    for arr in data.values():
        if not isinstance(arr, list):
            continue
        for item in arr:
            if not isinstance(item, dict):
                continue
            if item.get("kind") != "word":
                continue
            if item.get("extra"):
                continue
            d = item.get("created")
            if isinstance(d, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
                counts[d] = counts.get(d, 0) + 1
    d = date.today()
    for _ in range(3650):
        ds = d.isoformat()
        if counts.get(ds, 0) < DAILY_NEW:
            return ds
        d += timedelta(days=1)
    raise ArchiveError("无法找到可用的新词日程。")


def build_data_item(
    analysis: dict[str, Any],
    target: dict[str, Any],
    created: str,
    *,
    extra: bool = False,
    extra_date: str = "",
    source: str = "",
) -> dict[str, Any]:
    w = analysis
    morph = w["morphology"]
    item = {
        "name": w["word"],
        "path": "../" + target["file"].replace("\\", "/") + "#word-" + w["word"],
        "category": w["target"]["category"],
        "level": 0,
        "nextDate": extra_date or created,
        "lastReviewed": None,
        "created": created,
        "modified": created,
        "kind": "word",
        "word": w["word"],
        "zh": w["meaning_zh"],
        "root": morph.get("root", ""),
        "rootZh": morph.get("root_meaning_zh", ""),
        "suffix": morph.get("affix", "") if morph["type"] in {"suffix", "prefix"} else "",
        "suffixLabel": (("-" + morph["affix"]) if morph["type"] == "suffix" else (morph["affix"] + "-")) if morph["type"] in {"suffix", "prefix"} else "",
        "pos": _pos_summary(w),
        "pos_zh": " / ".join(dict.fromkeys(pos_zh(s.get("pos")) for s in w.get("senses", []))),
        "levelTag": w["level"],
        "sense": w["senses"][0]["zh"] if w["senses"] else w["meaning_zh"],
        "senses": [dict(s) for s in w.get("senses", [])],
        "anchor": "word-" + w["word"],
        "batch": "自动补充",
    }
    if extra:
        item["extra"] = True
        item["extraDate"] = extra_date or created
        item["source"] = FISH_WORD_SOURCE or source or "generator"
        if FISH_WORD_ADDED_BY:
            item["addedBy"] = FISH_WORD_ADDED_BY
    return item


def append_data_item(
    analysis: dict[str, Any],
    target: dict[str, Any],
    *,
    extra: bool = True,
    source: str = "generator",
) -> dict[str, Any]:
    data = load_data()
    if analysis["word"] in all_names(data):
        raise ArchiveError("data.json 中已经有 %s，未重复写入。" % analysis["word"])
    today = date.today().isoformat()
    extra_date = (date.today() + timedelta(days=1)).isoformat() if extra else ""
    item = build_data_item(
        analysis,
        target,
        today,
        extra=extra,
        extra_date=extra_date,
        source=source,
    )
    category = analysis["target"]["category"]
    data.setdefault(category, [])
    if not isinstance(data[category], list):
        raise ArchiveError("data.json 的分类 %s 不是列表。" % category)
    data[category].append(item)
    write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    return {"item": item, "category": category, "schedule": item["nextDate"]}


# ---------------------------------------------------------------------------
# 复习打卡：浏览器直接写回 data.json
# ---------------------------------------------------------------------------

def backup_review_data() -> None:
    """每次复习同步前留一份可回滚备份；每天再留一份日备份。"""
    if not DATA_JSON.exists():
        raise ArchiveError("找不到 复习清单/data.json。")
    rolling = DATA_JSON.with_name("data.json.bak")
    shutil.copy2(DATA_JSON, rolling)
    REVIEW_BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    daily = REVIEW_BACKUP_DIR / ("data-" + date.today().isoformat() + ".json")
    if not daily.exists():
        shutil.copy2(DATA_JSON, daily)


def write_review_daily_archive(day: str | None = None) -> Path:
    """把当天已复习的词写成一份完整快照；同一天再次写入时整份覆盖。"""
    target_day = day or today_str()
    data = load_data()
    entries: list[dict[str, Any]] = []
    for category, items in data.items():
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            if item.get("kind") != "word":
                continue
            if str(item.get("lastReviewed") or "") != target_day:
                continue
            entries.append({
                "name": item.get("name") or item.get("word") or "",
                "category": category,
                "level": clamp_int(item.get("level")),
                "nextDate": str(item.get("nextDate") or ""),
                "lastReviewed": target_day,
            })
    if not entries:
        return REVIEW_ARCHIVE_DIR / (target_day + ".json")
    entries.sort(key=lambda item: str(item.get("name") or ""))
    payload = {
        "date": target_day,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "count": len(entries),
        "entries": entries,
    }
    REVIEW_ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    target = REVIEW_ARCHIVE_DIR / (target_day + ".json")
    temp = target.with_suffix(target.suffix + ".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temp, target)
    return target


def apply_review_updates(updates: list[dict[str, Any]]) -> dict[str, Any]:
    """把复习清单的 level/nextDate/lastReviewed 写回 data.json。

    只允许更新已存在的词条，不接受新增/删除；所有字段先校验，再统一写盘。
    """
    if not isinstance(updates, list) or not updates:
        raise ArchiveError("没有需要同步的复习记录。")
    if len(updates) > 200:
        raise ArchiveError("一次最多同步 200 条复习记录。")

    today = today_str()
    with WRITE_LOCK:
        data = load_data()
        prepared: list[tuple[str, dict[str, Any], int, str, str | None]] = []
        errors: list[str] = []

        for raw in updates:
            if not isinstance(raw, dict):
                errors.append("记录格式不正确")
                continue
            name = str(raw.get("name") or "").strip()
            category, item = find_data_item(data, name)
            if not item:
                errors.append("%s 不在 data.json 中" % (name or "(空)"))
                continue
            level = clamp_int(raw.get("level"), -1)
            if level < 0 or level > 7:
                errors.append("%s 的 level 不合法" % name)
                continue
            next_date = str(raw.get("nextDate") or "").strip()
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", next_date):
                errors.append("%s 的 nextDate 不合法" % name)
                continue
            last_raw = raw.get("lastReviewed")
            last_reviewed = str(last_raw).strip() if last_raw else None
            if last_reviewed and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", last_reviewed):
                errors.append("%s 的 lastReviewed 不合法" % name)
                continue
            prepared.append((category, item, level, next_date, last_reviewed))

        if errors:
            raise ArchiveError("；".join(errors[:8]))

        changed = [
            row for row in prepared
            if (
                row[1].get("level") != row[2]
                or str(row[1].get("nextDate") or "") != row[3]
                or (str(row[1].get("lastReviewed") or "") or None) != row[4]
            )
        ]
        if not changed:
            return {"ok": True, "count": 0, "updated": [], "unchanged": len(prepared)}

        backup_review_data()
        updated: list[dict[str, Any]] = []
        for category, item, level, next_date, last_reviewed in changed:
            item["level"] = level
            item["nextDate"] = next_date
            item["lastReviewed"] = last_reviewed
            item["modified"] = today
            updated.append({
                "name": item.get("name"),
                "category": category,
                "level": level,
                "nextDate": next_date,
                "lastReviewed": last_reviewed,
            })

        write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        write_review_daily_archive(today)
        append_log({
            "word": ",".join(str(x.get("name") or "") for x in updated)[:300],
            "type": "review-sync",
            "target": "data.json",
            "file": "复习清单/data.json",
            "schedule": today,
            "status": "ok",
        })
        return {"ok": True, "count": len(updated), "updated": updated}


# ---------------------------------------------------------------------------
# 总入口
# ---------------------------------------------------------------------------

def find_existing_word(word: str) -> str:
    """在核心词页和所有词素页里找是否已有该词。"""
    # 核心词页只看真正的卡片 data-word，避免把例句/词根里的同形词误判为已收录
    core_pattern = re.compile(r'data-word="' + re.escape(word) + r'"')
    if WORD_PAGE.exists() and core_pattern.search(read_text(WORD_PAGE)):
        return "专升本英语核心词汇通关.html"
    # 词素页只认真正的卡片锚点，不能把页面正文里的同形词（例如 import 页里的
    # root=port）当成“port 已收录”，否则 port 会被误判成 html_only 并触发 repair。
    ci_pattern = re.compile(r'data-word="' + re.escape(word) + r'"')
    if CI_DIR.exists():
        for path in CI_DIR.rglob("*.html"):
            try:
                text = read_text(path)
                if ci_pattern.search(text):
                    return str(path.relative_to(BASE))
                # 兼容早期没有 data-word 的页面：只认文件名本身就是该词。
                stem = path.stem.strip().lower()
                for prefix in ("原子词：", "复合词："):
                    if stem.startswith(prefix):
                        stem = stem[len(prefix):].strip()
                        break
                if re.fullmatch(r"[a-z][a-z'-]{0,48}", stem) and stem == word:
                    return str(path.relative_to(BASE))
            except OSError:
                continue
    return ""


def find_data_item(data: dict[str, Any], word: str) -> tuple[str, dict[str, Any] | None]:
    for category, arr in data.items():
        if not isinstance(arr, list):
            continue
        for item in arr:
            if isinstance(item, dict) and str(item.get("name") or "") == word:
                return category, item
    return "", None


def infer_category_from_page(page_file: str) -> str:
    if page_file == "专升本英语核心词汇通关.html":
        return "核心词汇通关"
    parts = Path(page_file).parts
    if len(parts) >= 2 and parts[0] == "词素":
        return "词素/" + parts[1]
    return "词素"


def parse_word_meaning_from_page(page_file: str, word: str) -> str:
    path = BASE / page_file
    if not path.exists():
        return ""
    text = read_text(path)
    pattern = re.compile(
        r'<code class="en">\s*' + re.escape(word) + r'\s*</code>\s*'
        r'\(\s*<span class="zh">(.*?)</span>',
        re.S
    )
    match = pattern.search(text)
    if not match:
        # 核心词页的卡片格式：word(<span class="zh">...</span>)
        pattern = re.compile(
            r'<code class="en">\s*' + re.escape(word) + r'\s*\(\s*'
            r'<span class="zh">(.*?)</span>',
            re.S
        )
        match = pattern.search(text)
    if match:
        raw = match.group(1)
        raw = re.sub(r'<span class="note">.*?</span>', '', raw, flags=re.S)
        raw = re.sub(r"<[^>]+>", "", raw)
        raw = re.sub(r"\[[^\]]*\]", "", raw)
        return raw.strip()
    return ""


def _data_page_relative(item: dict[str, Any]) -> str:
    path_text = str(item.get("path") or "").split("#")[0]
    return path_text[3:] if path_text.startswith("../") else path_text


def _page_contains_word(relative: str, word: str) -> bool:
    if not relative:
        return False
    page = BASE / relative
    if not page.exists() or not page.is_file():
        return False
    try:
        text = page.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return False
    return bool(re.search(
        r'(?:data-word="' + re.escape(word) + r'"|'
        r'id="word-' + re.escape(word) + r'"|'
        r'<code class="en">' + re.escape(word) + r'(?:</code>|\s*\())',
        text,
    ))


def check_word(word: str) -> dict[str, Any]:
    word = normalize_word(word)
    data = load_data()
    category, item = find_data_item(data, word)
    page_file = find_existing_word(word)
    if not item:
        ok_spelling, suggestions = check_spelling(word)
        if not ok_spelling:
            return {
                "ok": True,
                "exists": False,
                "state": "invalid",
                "recommended": "none",
                "word": word,
                "data_category": "",
                "data_item": None,
                "data_path": "",
                "data_path_ok": False,
                "page_file": "",
                "has_html": False,
                "has_json": False,
                "suggestions": suggestions,
                "message": spelling_error(word, suggestions).args[0],
            }
    data_path = _data_page_relative(item or {})
    path_ok = bool(item and _page_contains_word(data_path, word))
    has_html = bool(page_file)
    has_json = bool(item)

    if has_html and has_json and path_ok:
        state = "ok"
        recommended = "overwrite"
        message = "HTML 和 data.json 都正常；可覆盖原内容，复习进度保留。"
    elif has_html and not has_json:
        state = "html_only"
        recommended = "repair"
        message = "HTML 存在，但 data.json 中没有这个词条；需要修复并重建记录。"
    elif has_json and not has_html:
        state = "json_only"
        recommended = "repair"
        message = "data.json 存在，但找不到对应 HTML；需要修复并重建页面。"
    elif has_json and not path_ok:
        state = "broken"
        recommended = "repair"
        message = "data.json 路径失效或指向的页面不含这个词；需要修复。"
    else:
        state = "none"
        recommended = "direct"
        message = "data.json 中没有这个词，也没有对应 HTML；可直接导入。"

    return {
        "ok": True,
        "exists": state == "ok",
        "state": state,
        "recommended": recommended,
        "word": word,
        "data_category": category,
        "data_item": item,
        "data_path": data_path,
        "data_path_ok": path_ok,
        "page_file": page_file,
        "has_html": has_html,
        "has_json": has_json,
        "message": message,
    }


def audit_word_json() -> dict[str, Any]:
    """删除 data.json 中“找不到对应 HTML 或页面不含该词”的失效记录。"""
    data = load_data()
    removed: list[dict[str, str]] = []
    for category, arr in list(data.items()):
        if not isinstance(arr, list):
            continue
        kept = []
        for item in arr:
            if not isinstance(item, dict) or item.get("kind") != "word":
                kept.append(item)
                continue
            word = str(item.get("name") or "").strip()
            rel = _data_page_relative(item)
            if word and _page_contains_word(rel, word):
                kept.append(item)
            else:
                removed.append({
                    "word": word,
                    "category": category,
                    "path": rel,
                })
        data[category] = kept

    if removed:
        backup_paths([DATA_JSON])
        write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        append_log({
            "word": ",".join(item["word"] for item in removed)[:300],
            "type": "json-audit",
            "target": "复习清单/data.json",
            "file": "复习清单/data.json",
            "schedule": today_str(),
            "status": "ok",
        })
    return {
        "ok": True,
        "count": len(removed),
        "removed": removed,
        "message": "已清理 %d 条失效 JSON 记录。" % len(removed) if removed else "data.json 没有发现失效记录。",
    }


def prioritize_existing(word: str, page_file: str) -> dict[str, Any]:
    """已录入的词不新建页面，只更新 data.json：下次复习优先插队。"""
    today = today_str()
    data = load_data()
    category, item = find_data_item(data, word)
    if not item and not page_file:
        raise ArchiveError("未找到已录入的词：%s" % word)

    backup = backup_paths([DATA_JSON])

    if item:
        old = {
            "category": category,
            "level": item.get("level", 0),
            "nextDate": item.get("nextDate"),
        }
        item["nextDate"] = today
        item["priority"] = today
        item["modified"] = today
        if (category == "核心词汇通关" or category.startswith("词素/")
                or item.get("word") or item.get("kind") == "word"):
            item["kind"] = item.get("kind") or "word"
        data[category][data[category].index(item)] = item
        write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        mode = "new" if clamp_int(item.get("level")) == 0 else "review"
        append_log({
            "word": word,
            "type": "existing-priority",
            "target": category,
            "file": "复习清单/data.json",
            "schedule": today,
            "status": "ok",
        })
        return {
            "ok": True,
            "exists": True,
            "word": word,
            "message": "已录入，未新建页面；已插队到下一次复习清单。",
            "existing": {
                "data_category": category,
                "data_item": item,
                "page_file": page_file,
                "previous": old,
            },
            "review": {"schedule": today, "mode": mode},
            "backup": backup,
        }

    # 页面里已有，但 data.json 没有：补一条词级复习记录，不新建页面
    category = infer_category_from_page(page_file)
    page_path = BASE / page_file
    anchor = ""
    if page_path.exists() and ('id="word-' + word + '"') in read_text(page_path):
        anchor = "#word-" + word
    meaning = parse_word_meaning_from_page(page_file, word)
    new_item = {
        "name": word,
        "path": "../" + page_file.replace("\\", "/") + anchor,
        "category": category,
        "level": 0,
        "nextDate": today,
        "lastReviewed": None,
        "created": today,
        "modified": today,
        "kind": "word",
        "word": word,
        "zh": meaning,
        "root": "",
        "rootZh": "",
        "suffix": "",
        "suffixLabel": "",
        "pos": "",
        "levelTag": "",
        "sense": meaning,
        "anchor": anchor.lstrip("#"),
        "batch": "优先复习",
        "priority": today,
    }
    data.setdefault(category, [])
    if not isinstance(data[category], list):
        raise ArchiveError("data.json 的分类 %s 不是列表。" % category)
    data[category].append(new_item)
    write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    append_log({
        "word": word,
        "type": "existing-priority",
        "target": category,
        "file": "复习清单/data.json",
        "schedule": today,
        "status": "ok",
    })
    return {
        "ok": True,
        "exists": True,
        "word": word,
        "message": "页面里已录入，未新建页面；已补入复习清单并插队。",
        "existing": {
            "data_category": category,
            "data_item": new_item,
            "page_file": page_file,
            "previous": None,
        },
        "review": {"schedule": today, "mode": "new"},
        "backup": backup,
    }


def clamp_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def rebuild_in_new_category(
    word: str,
    hint: str,
    analysis: dict[str, Any],
    old_category: str,
    item: dict[str, Any],
    page_file: str,
) -> dict[str, Any]:
    """分类改变时：备份、删除旧词素页、按新分类重建并迁移 data.json。"""
    path_text = str(item.get("path") or "").split("#")[0]
    relative = path_text[3:] if path_text.startswith("../") else (path_text or page_file)
    old_page = BASE / relative
    backup_files = [DATA_JSON, WORD_PAGE]
    if old_page.exists():
        backup_files.insert(0, old_page)
    backup = backup_paths(backup_files)

    target = analysis["target"]
    if target.get("kind") == "core":
        location = insert_into_word_page(analysis)
        location.setdefault("file", "专升本英语核心词汇通关.html")
        location.setdefault("target", target["category"])
    else:
        location = insert_into_ci(analysis)

    data = load_data()
    old_list = data.get(old_category)
    if isinstance(old_list, list):
        data[old_category] = [
            row for row in old_list
            if not (isinstance(row, dict) and str(row.get("name") or "") == word)
        ]
    new_category = target["category"]
    new_list = data.get(new_category)
    if not isinstance(new_list, list):
        new_list = []
        data[new_category] = new_list

    created = str(item.get("created") or today_str())
    new_item = build_data_item(
        analysis,
        location,
        created,
        extra=bool(item.get("extra", True)),
        extra_date=str(item.get("extraDate") or ""),
        source=str(item.get("source") or "overwrite"),
    )
    for key in ("level", "nextDate", "lastReviewed", "created", "extra", "extraDate", "source", "priority"):
        if key in item:
            new_item[key] = item[key]
    new_list.append(new_item)
    write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")

    if old_page.exists() and old_page.resolve() != WORD_PAGE.resolve():
        new_page = BASE / str(location.get("file") or "")
        if not new_page.exists() or new_page.resolve() != old_page.resolve():
            try:
                old_page.unlink()
            except OSError:
                pass

    append_log({
        "word": word,
        "type": "overwrite",
        "target": new_category,
        "file": location["file"],
        "schedule": new_item.get("nextDate", ""),
        "status": "ok",
    })
    return {
        "ok": True,
        "exists": False,
        "overwritten": True,
        "moved": True,
        "word": word,
        "analysis": analysis,
        "location": location,
        "data": {
            "item": new_item,
            "category": new_category,
            "schedule": new_item.get("nextDate", ""),
        },
        "backup": backup,
        "summary": "%s 分类已从 %s 改为 %s；旧词素页已备份并删除，复习进度保留。" % (
            word, old_category, new_category
        ),
    }


def repair_word(word: str, hint: str = "") -> dict[str, Any]:
    """删除该词所有旧 data.json 记录，按新分析重建 HTML + JSON，进入额外新增。"""
    word = normalize_word(word)
    ok_spelling, suggestions = check_spelling(word)
    if not ok_spelling:
        raise spelling_error(word, suggestions)
    analysis = analyze_word(word, hint)
    target = analysis["target"]
    new_category = target["category"]

    old_page = find_existing_word(word)
    old_page_path = BASE / old_page if old_page else None
    data = load_data()
    old_paths: list[Path] = []
    original_created = ""
    for category, arr in list(data.items()):
        if not isinstance(arr, list):
            continue
        kept = []
        for item in arr:
            if isinstance(item, dict) and str(item.get("name") or "") == word:
                rel = _data_page_relative(item)
                if rel:
                    old_paths.append(BASE / rel)
                created_value = str(item.get("created") or "")
                if re.fullmatch(r"\d{4}-\d{2}-\d{2}", created_value):
                    if not original_created or created_value < original_created:
                        original_created = created_value
            else:
                kept.append(item)
        data[category] = kept

    backup_files = [DATA_JSON, WORD_PAGE]
    for path in old_paths:
        if path.exists():
            backup_files.append(path)
    if old_page_path and old_page_path.exists():
        backup_files.append(old_page_path)
    backup = backup_paths(backup_files)

    # 2026-12-08 知微修：重建前必须先把旧页挪开。
    # 原因：insert_into_ci / insert_standalone_word_page 只看磁盘上页面是否存在，
    # 存在且里面已有 data-word 就直接 raise（repair 必然 400）。
    # 备份已在上面做过，这里改成「改名挪开」而不是直接删，失败可原样挪回。
    _moved: list[tuple[Path, Path]] = []
    for _p in list(old_paths) + ([old_page_path] if old_page_path else []):
        try:
            if _p and _p.exists():
                _aside = _p.with_name(_p.name + ".repair-bak")
                if _aside.exists():
                    _aside.unlink()
                _p.rename(_aside)
                _moved.append((_p, _aside))
        except OSError:
            pass

    try:
        if target.get("kind") == "core":
            location = insert_into_word_page(analysis)
            location.setdefault("file", "专升本英语核心词汇通关.html")
            location.setdefault("target", new_category)
        else:
            location = insert_into_ci(analysis)
    except Exception:
        # 重建失败：把挪开的旧页原样挪回，避免「页面消失」
        for _p, _aside in _moved:
            try:
                if not _p.exists() and _aside.exists():
                    _aside.rename(_p)
            except OSError:
                pass
        raise
    else:
        for _p, _aside in _moved:
            try:
                if _aside.exists():
                    _aside.unlink()
            except OSError:
                pass

    new_item = build_data_item(
        analysis,
        location,
        original_created or today_str(),
        extra=True,
        extra_date=(date.today() + timedelta(days=1)).isoformat(),
        source="repair",
    )
    target_list = data.get(new_category)
    if not isinstance(target_list, list):
        target_list = []
        data[new_category] = target_list
    target_list.append(new_item)
    write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")

    # 只删除不再被其他词引用的词素页，避免误删共享词根页。
    if old_page_path and old_page_path.exists():
        old_rel = str(old_page_path.relative_to(BASE)).replace("\\", "/")
        refs = []
        for arr in data.values():
            if not isinstance(arr, list):
                continue
            for item in arr:
                if isinstance(item, dict) and _data_page_relative(item).replace("\\", "/") == old_rel:
                    refs.append(item.get("name"))
        new_page = BASE / str(location.get("file") or "")
        if not refs and old_page_path.resolve() != new_page.resolve():
            try:
                old_page_path.unlink()
            except OSError:
                pass

    append_log({
        "word": word,
        "type": "repair",
        "target": new_category,
        "file": location["file"],
        "schedule": new_item.get("nextDate", ""),
        "status": "ok",
    })
    return {
        "ok": True,
        "exists": False,
        "repaired": True,
        "word": word,
        "analysis": analysis,
        "location": location,
        "data": {
            "item": new_item,
            "category": new_category,
            "schedule": new_item.get("nextDate", ""),
        },
        "backup": backup,
        "summary": "%s 已修复：旧 JSON 记录清理，HTML + JSON 重建，进入额外新增。" % word,
    }


def overwrite_existing_word(
    word: str,
    hint: str,
    data_before: dict[str, Any],
    category: str,
    item: dict[str, Any] | None,
    page_file: str,
) -> dict[str, Any]:
    """重新分析并覆盖已录入的词，保留 level/nextDate 等复习进度。

    目前只覆盖“词素/”下的一词一页（原子词、词根族、复合词）。
    核心词汇通关页是共享页面，不在这里整页覆盖。
    """
    if category and not category.startswith("词素"):
        raise ArchiveError("核心词汇页是共享页面，暂不支持整页覆盖；请先备份后手动处理。")

    path_text = str((item or {}).get("path") or "").split("#")[0]
    if path_text.startswith("../"):
        relative = path_text[3:]
    elif path_text:
        relative = path_text
    else:
        relative = page_file
    existing_page = BASE / relative
    if not existing_page.exists():
        raise ArchiveError("找不到原单词页面，无法覆盖：%s" % relative)

    analysis = analyze_word(word, hint)
    new_category = analysis["target"]["category"]
    if item and new_category != category:
        return rebuild_in_new_category(word, hint, analysis, category, item, page_file)
    if not item and new_category != category:
        pseudo_item = {
            "path": "../" + relative,
            "created": today_str(),
            "extra": True,
            "extraDate": (date.today() + timedelta(days=1)).isoformat(),
        }
        return rebuild_in_new_category(word, hint, analysis, category, pseudo_item, page_file)
    if not new_category.startswith("词素"):
        raise ArchiveError("新分析不属于词素页，暂不覆盖共享核心词汇页。")
    category = new_category

    ci_page, title = _ci_page_path(analysis)
    if ci_page.resolve() != existing_page.resolve():
        # 文件名算法变了也不强行换路径，继续写原路径。
        pass

    backup = backup_paths([existing_page, DATA_JSON])
    body_cards = _ci_card_html(analysis, True)
    related = _related_cards_html(analysis)
    if related:
        body_cards += "\n" + related
    page_html = _ci_page_html(analysis, title, body_cards)
    write_text_atomic(existing_page, page_html)

    location = {
        "file": str(existing_page.relative_to(BASE)),
        "anchor": "word-" + word,
        "target": new_category,
    }
    if item:
        created = str(item.get("created") or today_str())
        extra = bool(item.get("extra", True))
        extra_date = str(item.get("extraDate") or "")
    else:
        created = today_str()
        extra = True
        extra_date = (date.today() + timedelta(days=1)).isoformat()
    new_item = build_data_item(
        analysis,
        location,
        created,
        extra=extra,
        extra_date=extra_date,
        source=str((item or {}).get("source") or "overwrite"),
    )
    if item:
        for key in ("level", "nextDate", "lastReviewed", "created", "extra", "extraDate", "source", "priority"):
            if key in item:
                new_item[key] = item[key]

    data = load_data()
    target_list = data.get(category)
    if not isinstance(target_list, list):
        target_list = []
        data[category] = target_list
    replaced = False
    for idx, current in enumerate(target_list):
        if isinstance(current, dict) and str(current.get("name") or "") == word:
            target_list[idx] = new_item
            replaced = True
            break
    if not replaced:
        target_list.append(new_item)
    write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")

    append_log({
        "word": word,
        "type": "overwrite",
        "target": new_category,
        "file": location["file"],
        "schedule": new_item.get("nextDate", ""),
        "status": "ok",
    })
    return {
        "ok": True,
        "exists": False,
        "overwritten": True,
        "word": word,
        "analysis": analysis,
        "location": location,
        "data": {
            "item": new_item,
            "category": category,
            "schedule": new_item.get("nextDate", ""),
        },
        "backup": backup,
        "summary": "%s 已重新分析并覆盖；复习进度保留，下次复习 %s" % (
            word,
            new_item.get("nextDate", "未安排"),
        ),
    }


def archive_word(word: str, hint: str = "", overwrite: bool = False, repair: bool = False) -> dict[str, Any]:
    with WRITE_LOCK:
        word = normalize_word(word)
        if repair:
            return repair_word(word, hint)
        page_file = find_existing_word(word)
        data_before = load_data()
        category, item = find_data_item(data_before, word)

        # 2026-12-08 知微修：页面已存在时不做拼写校验。
        # 页面能存在说明之前已经收录过（复数 bags/salts/soups 就是这种：页面在、库没记），
        # 再拿词典校验一次会直接把复数判成错词，永远补不进去。
        if not item and not page_file:
            ok_spelling, suggestions = check_spelling(word)
            if not ok_spelling:
                raise spelling_error(word, suggestions)

        if page_file or item:
            if not overwrite:
                if page_file and "专升本英语核心词汇通关.html" in page_file:
                    try:
                        ensure_standalone_for_core_word(word)
                    except (ArchiveError, OSError, ValueError):
                        pass
                needs_repair = bool(page_file and not item)
                if needs_repair:
                    # 2026-12-08 知微修：页面在、库里没记录 → 只补写 data.json，不重建、不删任何页面。
                    _analysis = analyze_word(word, hint)
                    _dedicated = _standalone_page_path(_analysis)
                    if _dedicated.exists():
                        _rel = str(_dedicated.relative_to(BASE))
                    else:
                        _rel = page_file
                    _loc = {
                        "target": "词素 · 原子词" if _analysis.get("target", {}).get("kind") == "atom" else "词素 · 生词收录",
                        "file": _rel.replace("\\", "/"),
                        "created": False,
                        "anchor": "word-" + word,
                    }
                    _data_result = append_data_item(_analysis, _loc, extra=True, source="repair")
                    append_log({
                        "word": word,
                        "type": "repair",
                        "target": _loc["target"],
                        "file": _loc["file"],
                        "schedule": _data_result.get("schedule", ""),
                        "status": "repaired",
                    })
                    return {
                        "ok": True,
                        "exists": True,
                        "needs_repair": False,
                        "repaired": True,
                        "word": word,
                        "message": "页面已存在，已补写 data.json 记录（没有重建任何页面）。",
                        "data": _data_result,
                        "page_file": page_file,
                    }
                return {
                    "ok": True,
                    "exists": True,
                    "needs_repair": needs_repair,
                    "word": word,
                    "message": (
                        "页面已存在，但 data.json 里没有对应记录；请用生成器的“覆盖已有 HTML”修复。"
                        if needs_repair else
                        "已录入：不会重复创建，也不会插队；需要复习时请在复习清单或全部词条中查看。"
                    ),
                    "data": {
                        "category": category,
                        "item": item,
                        "schedule": (item or {}).get("nextDate", ""),
                    },
                    "page_file": page_file,
                }
            return overwrite_existing_word(word, hint, data_before, category, item, page_file)

        analysis = analyze_word(word, hint)
        target = analysis["target"]

        standalone_path = _standalone_page_path(analysis)
        files_to_backup = [WORD_PAGE, DATA_JSON, standalone_path]
        backup = backup_paths(files_to_backup)

        # 词素 HTML 是首选，所有新词都必须先有自己的独立页面。
        location = insert_standalone_word_page(analysis)
        core_location = None
        if target["kind"] == "core":
            # 可前后缀记忆的词，再额外写入核心词汇通关页。
            core_location = insert_into_word_page(analysis)
        data_result = append_data_item(analysis, location, extra=True, source="generator")

        target_label = location["target"]
        if core_location:
            target_label += " + " + core_location["target"]
        result = {
            "ok": True,
            "exists": False,
            "word": word,
            "analysis": analysis,
            "location": location,
            "core_location": core_location,
            "data": data_result,
            "backup": backup,
            "summary": "%s → %s；额外新增 %s" % (word, target_label, data_result["schedule"]),
        }
        append_log({
            "word": word,
            "type": analysis["morphology"]["type"],
            "target": target_label,
            "file": location["file"],
            "schedule": data_result["schedule"],
            "status": "ok",
        })
        return result


def _link_plural_pair(base_word: str, plural_word: str, same_meaning: bool, same_form: bool) -> None:
    """在 data.json 里给原词和复数互相加链接；同义复数用 alias，不占复习。"""
    data = load_data()
    base_category, base_item = find_data_item(data, base_word)
    plural_category, plural_item = find_data_item(data, plural_word)
    if not base_item or not plural_item:
        return
    base_path = str(base_item.get("path") or "")
    plural_path = str(plural_item.get("path") or "")
    base_item["hasPlural"] = True
    base_item["pluralName"] = plural_word
    base_item["pluralPath"] = plural_path
    base_item["pluralSameMeaning"] = bool(same_meaning)
    plural_item["base"] = base_word
    plural_item["basePath"] = base_path
    plural_item["isPlural"] = True
    plural_item["pluralSameMeaning"] = bool(same_meaning)
    if same_form:
        base_item["sameForm"] = True
        base_item["pluralName"] = base_word
        base_item["pluralPath"] = base_path
        write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        return
    if same_meaning:
        plural_item["kind"] = "alias"
    else:
        plural_item["kind"] = "word"
    if plural_category != "复数" and isinstance(data.get(plural_category), list):
        try:
            data[plural_category].remove(plural_item)
        except ValueError:
            pass
        data.setdefault("复数", [])
        if not isinstance(data["复数"], list):
            data["复数"] = []
        data["复数"].append(plural_item)
    write_text_atomic(DATA_JSON, json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def archive_word_pair(word: str, hint: str = "") -> dict[str, Any]:
    """生成器新增单词时，连同 AI 判断出的单复数另一形式一起录入。"""
    primary = archive_word(word, hint)
    if not primary.get("ok") or primary.get("exists"):
        return primary
    analysis = primary.get("analysis") or {}
    info = analysis.get("plural") or {}
    if not info.get("has_plural") or not info.get("plural"):
        return primary
    singular = str(info.get("singular") or word)
    plural = str(info.get("plural") or "")
    if not singular or not plural:
        return primary
    same_form = bool(info.get("same_form")) or singular == plural
    same_meaning = bool(info.get("same_meaning"))
    if same_form:
        _link_plural_pair(singular, plural, True, True)
        primary["plural_pair"] = {"singular": singular, "plural": plural, "same_form": True}
        return primary

    counterpart = plural if word == singular else singular
    if counterpart == word:
        return primary
    try:
        secondary = archive_word(counterpart, hint)
        # 页面已存在但 data.json 缺记录时，archive_word 只返回 needs_repair。
        # 通过复数联动触发时，顺手补数据，并补一条真正的“新增”日志。
        if secondary.get("needs_repair"):
            repaired = archive_word(counterpart, hint, repair=True)
            analysis2 = repaired.get("analysis") or {}
            data2 = repaired.get("data") or {}
            append_log({
                "word": counterpart,
                "type": analysis2.get("morphology", {}).get("type") or "atom",
                "target": data2.get("category") or repaired.get("target") or "单复数联动",
                "file": data2.get("file") or repaired.get("file") or "",
                "schedule": data2.get("schedule") or "",
                "status": "ok",
                "source": "plural-link",
            })
            secondary = repaired
        _link_plural_pair(singular, plural, same_meaning, False)
        primary["plural_pair"] = {
            "singular": singular,
            "plural": plural,
            "same_meaning": same_meaning,
            "counterpart": counterpart,
            "secondary": secondary,
        }
    except (ArchiveError, OSError, ValueError) as exc:
        primary["pair_warning"] = "复数形式 %s 录入失败：%s" % (counterpart, exc)
    return primary


def analyze_only(word: str, hint: str = "") -> dict[str, Any]:
    analysis = analyze_word(word, hint)
    return {"ok": True, "analysis": analysis}


# ---------------------------------------------------------------------------
# 供服务器读取的简单状态
# ---------------------------------------------------------------------------

def health() -> dict[str, Any]:
    configured = bool((os.environ.get("DEEPSEEK_API_KEY") or "").strip())
    if not configured:
        configured = any(p.exists() and p.read_text(encoding="utf-8").strip()
                         for p in (SHARED_KEY_FILE, API_TXT, HOME_KEY_FILE, API_KEY_FILE))
    return {
        "ok": True,
        "word_page": WORD_PAGE.exists(),
        "data_json": DATA_JSON.exists(),
        "api_key": configured,
        "model": MODEL,
        "base": str(BASE),
    }
