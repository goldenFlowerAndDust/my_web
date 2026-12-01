#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""答疑历史 v2：Worker/SCF 窗口 -> 本地 conversation + index，并做一致性比对。"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / "共享配置" / "同步"))
from sync_all_subjects import SyncRunner  # noqa: E402

SUBJECTS = ("english", "math", "code", "politics", "it")
V2 = BASE / "历史记录" / "v2"
CONVERSATIONS = V2 / "conversations"


def stamp(value=None):
    if value:
        return str(value)
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def read_doc(runner, subject):
    data = runner.api_get("/api/conversations", {"subject": subject})
    document = data.get("document") or {}
    windows = document.get("windows") or {}
    return windows if isinstance(windows, dict) else {}


def build_conversation(subject, window_id, window):
    messages = window.get("messages") if isinstance(window.get("messages"), list) else []
    pairs = []
    for index in range(0, len(messages) - 1, 2):
        user = messages[index] if isinstance(messages[index], dict) else {}
        assistant = messages[index + 1] if isinstance(messages[index + 1], dict) else {}
        if user.get("role") != "user" or assistant.get("role") != "assistant":
            continue
        question = str(user.get("content") or "").strip()
        answer = str(assistant.get("content") or "").strip()
        if not question or not answer:
            continue
        pairs.append((question, answer, assistant))
    if not pairs:
        return None

    cid = str(window_id)
    language = str(window.get("language") or ("python" if subject == "code" else subject))
    language_name = str(window.get("language_name") or "")
    mode = str(window.get("mode") or "")
    topic = str(window.get("topic") or "")
    rounds = []
    for index, (question, answer, assistant) in enumerate(pairs, 1):
        rid = str(assistant.get("round_id") or (cid + "-r-" + str(index).zfill(4)))
        rounds.append({
            "round_id": rid,
            "conversation_id": cid,
            "subject": subject,
            "language": language,
            "mode": str(assistant.get("mode") or mode),
            "topic": str(assistant.get("topic") or topic),
            "question": question,
            "answer": answer,
            "answer_html": str(assistant.get("html") or ""),
            "time": stamp(assistant.get("time")),
            "created_at": stamp(assistant.get("time")),
            "usage": assistant.get("usage") or {},
            "model": str(assistant.get("model") or ""),
            "duration_ms": int(assistant.get("duration_ms") or 0),
            "token_cost": float(assistant.get("token_cost") or 0),
        })
    return {
        "conversation_id": cid,
        "subject": subject,
        "language": language,
        "language_name": language_name,
        "mode": mode,
        "topic": topic,
        "title": str(window.get("title") or rounds[0]["question"] or "历史对话"),
        "created_at": stamp(window.get("created_at")),
        "updated_at": stamp(window.get("updated_at") or rounds[-1]["time"]),
        "round_count": len(rounds),
        "deleted": False,
        "rounds": rounds,
    }


def index_entry(conversation):
    return {
        "conversation_id": conversation["conversation_id"],
        "language": conversation["language"],
        "language_name": conversation["language_name"],
        "mode": conversation["mode"],
        "topic": conversation["topic"],
        "title": conversation["title"],
        "created_at": conversation["created_at"],
        "updated_at": conversation["updated_at"],
        "round_count": conversation["round_count"],
        "rounds": [
            {
                "round_id": r["round_id"],
                "time": r["time"],
                "mode": r["mode"],
                "topic": r["topic"],
                "question": r["question"],
            }
            for r in conversation["rounds"]
        ],
    }


def pull():
    runner = SyncRunner(BASE)
    runner.load_cloud_config(interactive=False)
    CONVERSATIONS.mkdir(parents=True, exist_ok=True)
    subjects = {}
    cloud = {}
    for subject in SUBJECTS:
        windows = read_doc(runner, subject)
        cloud[subject] = windows
        entries = []
        for window_id, window in windows.items():
            if not isinstance(window, dict):
                continue
            conversation = build_conversation(subject, window_id, window)
            if not conversation:
                continue
            target = CONVERSATIONS / (conversation["conversation_id"] + ".json")
            target.write_text(json.dumps(conversation, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            entries.append(index_entry(conversation))
        subjects[subject] = entries
    index = {"version": 2, "generated_at": stamp(), "subjects": subjects}
    (V2 / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("PULL_OK")
    for subject in SUBJECTS:
        print("%s cloud=%d local=%d" % (subject, len(cloud[subject]), len(subjects[subject])))
    return index, cloud


def load_index():
    if not (V2 / "index.json").exists():
        return {"version": 2, "subjects": {}}
    return json.loads((V2 / "index.json").read_text(encoding="utf-8-sig"))


def compare():
    runner = SyncRunner(BASE)
    runner.load_cloud_config(interactive=False)
    index = load_index()
    ok = True
    for subject in SUBJECTS:
        index = load_index()
        windows = read_doc(runner, subject)
        subjects = index.get("subjects") if isinstance(index, dict) else {}
        if not isinstance(subjects, dict):
            subjects = {}
        entries = subjects.get(subject) or []
        if not isinstance(entries, list):
            entries = []
        cloud_ids = set(windows.keys())
        local_ids = {item.get("conversation_id") for item in entries}
        if cloud_ids != local_ids:
            ok = False
            print("FAIL %s id cloud_only=%s local_only=%s" % (
                subject, sorted(cloud_ids - local_ids), sorted(local_ids - cloud_ids)))
        for item in entries:
            cid = item.get("conversation_id")
            path = CONVERSATIONS / (str(cid) + ".json")
            if not path.exists():
                ok = False
                print("FAIL %s missing_file %s" % (subject, cid))
                continue
            local = json.loads(path.read_text(encoding="utf-8-sig"))
            window = windows.get(cid) or {}
            messages = window.get("messages") or []
            cloud_rounds = len(messages) // 2
            if int(local.get("round_count") or 0) != cloud_rounds:
                ok = False
                print("FAIL %s %s round_count local=%s cloud=%s" % (
                    subject, cid, local.get("round_count"), cloud_rounds))
            if str(local.get("language") or "") != str(window.get("language") or local.get("language") or ""):
                # 兼容旧窗口没有 language 字段的情况
                if window.get("language"):
                    ok = False
                    print("FAIL %s %s language" % (subject, cid))
            if str(local.get("mode") or "") != str(window.get("mode") or ""):
                ok = False
                print("FAIL %s %s mode" % (subject, cid))
            if str(local.get("topic") or "") != str(window.get("topic") or ""):
                ok = False
                print("FAIL %s %s topic" % (subject, cid))
            local_rounds = local.get("rounds") or []
            for index, round_data in enumerate(local_rounds):
                user = messages[index * 2] if index * 2 < len(messages) else {}
                assistant = messages[index * 2 + 1] if index * 2 + 1 < len(messages) else {}
                if str(round_data.get("question") or "") != str(user.get("content") or ""):
                    ok = False
                    print("FAIL %s %s round%d question" % (subject, cid, index + 1))
                if str(round_data.get("answer") or "") != str(assistant.get("content") or ""):
                    ok = False
                    print("FAIL %s %s round%d answer" % (subject, cid, index + 1))
                local_usage = round_data.get("usage") or {}
                cloud_usage = assistant.get("usage") or {}
                if int(local_usage.get("total_tokens") or 0) != int(cloud_usage.get("total_tokens") or 0):
                    ok = False
                    print("FAIL %s %s round%d usage" % (subject, cid, index + 1))
    print("COMPARE_OK" if ok else "COMPARE_FAIL")
    return 0 if ok else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("pull", "compare", "pull-compare"))
    args = parser.parse_args()
    if args.action in ("pull", "pull-compare"):
        pull()
    if args.action in ("compare", "pull-compare"):
        return compare()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
