#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 rewards.json 里「只有英文名、没有装备 ID」的条目解析成 ID。

少数舰娘的中文 wiki 条目缺失（例如 Glorious(CV) 的图鉴号 617 整条没写），
merge-data.py 会退回英文 wiki 的记录，但英文 wiki 只给装备名。名对不上 ID 就没法
按游戏内名称显示。这里用英文 wiki 的装备模块（Module:Data/Equipment/<name>）把
`_id` 取回来——它和游戏本体的 api_mst_slotitem 同源。

用法: python tools/resolve-reward-names.py [tmpdir]
"""

import json
import os
import re
import subprocess
import sys
import time
import urllib.parse

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REWARDS = os.path.join(BASE, "src", "data", "rewards.json")
API = "https://en.kancollewiki.net/w/api.php"


def module_text(name, cache, tmp):
    if name in cache and cache[name]:
        return cache[name]
    title = "Module:Data/Equipment/" + name.replace(" ", "_")
    url = "%s?action=parse&page=%s&prop=wikitext&format=json" % (API, urllib.parse.quote(title))
    text = ""
    # 英文 wiki 偶尔会超时，空结果不写缓存，重试几次
    for attempt in range(3):
        proc = subprocess.run(["curl", "-sS", "--max-time", "45", url], capture_output=True)
        if proc.returncode == 0:
            try:
                data = json.loads(proc.stdout.decode("utf-8", "replace"))
                text = (data.get("parse") or {}).get("wikitext", {}).get("*", "")
            except ValueError:
                text = ""
        if text:
            break
        time.sleep(1 + attempt)
    if text:
        cache[name] = text
        with open(os.path.join(tmp, "eqname-cache.json"), "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, indent=0, sort_keys=True)
    return text


def main():
    tmp = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(BASE, "..", "tmpdata"))
    cache_path = os.path.join(tmp, "eqname-cache.json")
    cache = {}
    if os.path.exists(cache_path):
        with open(cache_path, encoding="utf-8") as f:
            cache = json.load(f)

    with open(REWARDS, encoding="utf-8") as f:
        rewards = json.load(f)

    pending = [(k, v) for k, v in rewards.items() if v.get("n")]
    print("待解析形态:", len(pending))
    fixed = 0
    for sid, rec in pending:
        ids = []
        for name in rec["n"]:
            if not name:
                continue
            text = module_text(name, cache, tmp)
            m = re.search(r"_id\s*=\s*(\d+)", text or "")
            ids.append(int(m.group(1)) if m else 0)
        if all(ids):
            rewards[sid] = {"i": ids}
            fixed += 1
            print("  %s: %s → %s" % (sid, rec["n"], ids))
        else:
            print("  %s: 仍有名字解析不出 ID（%s），保留原名" % (sid, rec["n"]))

    if fixed:
        with open(REWARDS, "w", encoding="utf-8") as f:
            json.dump(rewards, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print("解析成功 %d / %d，rewards.json 已更新" % (fixed, len(pending)))


if __name__ == "__main__":
    main()
