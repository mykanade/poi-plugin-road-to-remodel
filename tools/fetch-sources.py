#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""下载「不常变」的基础数据源，供 extract-*.py 使用。

  * 中文 wiki「模块:舰娘数据」→ shipdata.json     （舰名、改造图、初期装备）
  * KC3改 RemodelDb.js       → RemodelDb.js      （开发资材 / 高速建造材的兜底表）
  * WCTF 舰船 / 装备表       → wctf_ships.nedb / wctf_items.nedb（图鉴号 → api id、装备名兜底）

用法: python tools/fetch-sources.py [tmpdir]
"""

import json
import os
import subprocess
import sys
import time
import urllib.parse

CN_API = "https://zh.kcwiki.cn/api.php"
KC3_REPO = "KC3Kai/KC3Kai"
# raw.githubusercontent.com 在部分网络下会被拦，依次尝试直连 → ghproxy → jsDelivr
KC3_MIRRORS = [
    "https://raw.githubusercontent.com/%s/master/" % KC3_REPO,
    "https://ghproxy.net/https://raw.githubusercontent.com/%s/master/" % KC3_REPO,
    "https://cdn.jsdelivr.net/gh/%s@master/" % KC3_REPO,
]

# 中文 wiki 的模块名带命名空间前缀，URL 编码后交给 api.php
CN_PAGES = [("模块:舰娘数据", "shipdata.json")]

KC3_FILES = [
    ("src/library/modules/RemodelDb.js", "RemodelDb.js"),
]

# WhoCallsTheFleet 的成品数据（app-db）。中文模块缺整条形态时靠图鉴号认回 api id，
# 装备名兜底也用它；CI 是干净目录，必须自己下载，不能指望 tmpdata 里已有。
WCTF_REPO = "TeamFleet/WhoCallsTheFleet"
WCTF_MIRRORS = [
    "https://raw.githubusercontent.com/%s/master/app-db/" % WCTF_REPO,
    "https://ghproxy.net/https://raw.githubusercontent.com/%s/master/app-db/" % WCTF_REPO,
    "https://cdn.jsdelivr.net/gh/%s@master/app-db/" % WCTF_REPO,
]
WCTF_FILES = [
    ("ships.nedb", "wctf_ships.nedb"),
    ("items.nedb", "wctf_items.nedb"),
]


def fetch(urls, path, label, expect_json=False, attempts=2):
    """逐个镜像试，下载到 .part 再改名：中途失败不会把已有文件截断成 0 字节"""
    if isinstance(urls, str):
        urls = [urls]
    print("fetch", label)
    part = path + ".part"
    last = ""
    for attempt in range(attempts):
        for url in urls:
            proc = subprocess.run(
                ["curl", "-sS", "--max-time", "180", "-o", part, url],
                capture_output=True,
            )
            if proc.returncode == 0 and os.path.exists(part) and os.path.getsize(part) >= 64:
                head = open(part, "rb").read(64)
                # 404 / 反代错误页也会以 64 字节以上落盘，粗筛一下
                if head.lstrip()[:1] in (b"{", b"<", b"c", b"!", b"/", b"#"):  # JSON / JS / JS 注释
                    os.replace(part, path)
                    break
                last = "内容不像目标文件：%r" % head[:40]
            else:
                last = (proc.stderr.decode("utf-8", "replace") or "文件过小").strip()[:160]
            time.sleep(0.8)
        else:
            continue
        break
    else:
        raise SystemExit("下载失败：%s（%s）" % (label, last or path))

    if expect_json:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if "query" not in data and "parse" not in data:
            raise SystemExit("接口返回异常：%s → %s" % (label, json.dumps(data, ensure_ascii=False)[:200]))
        return data
    return None


def main():
    base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    tmp = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(base, "..", "tmpdata"))
    os.makedirs(tmp, exist_ok=True)

    for page, filename in CN_PAGES:
        path = os.path.join(tmp, filename)
        # api.php 的 titles 参数带命名空间，用 GET 拼查询串（curl 自动处理中文）
        url = "%s?action=query&titles=%s&prop=revisions&rvprop=content&rvslots=main&format=json" % (
            CN_API,
            urllib.parse.quote(page),
        )
        data = fetch(url, path, "中文 wiki / " + page, expect_json=True)
        pages = data["query"]["pages"]
        # 没带 formatversion=2 时 pages 是按 pageid 键的对象
        first = next(iter(pages.values())) if isinstance(pages, dict) else pages[0]
        if first.get("missing"):
            raise SystemExit("中文 wiki 页面不存在（可能改名了）：" + page)
        rev = first["revisions"][0]
        # 不同版本的 MediaWiki：老接口放 revisions[0]["*"]，新的放 slots.main.content
        text = (
            rev.get("content")
            or rev.get("*")
            or (rev.get("slots") or {}).get("main", {}).get("content", "")
        )
        if not text:
            raise SystemExit("返回里没有正文：%s（检查 rvslots 参数）" % page)
        print("  %s  %d 字符" % (filename, len(text)))
        # 统一成 extract-data.py / audit-chains.py 认识的形状：pages[0].revisions[0].content
        with open(path, "w", encoding="utf-8") as f:
            json.dump(
                {"query": {"pages": [{"title": page, "revisions": [{"content": text}]}]}},
                f,
                ensure_ascii=False,
            )

    for name, filename in KC3_FILES:
        fetch([m + name for m in KC3_MIRRORS], os.path.join(tmp, filename), "KC3改 / " + name)

    for name, filename in WCTF_FILES:
        fetch([m + name for m in WCTF_MIRRORS], os.path.join(tmp, filename), "WCTF / " + name)

    print("done ->", tmp)


if __name__ == "__main__":
    main()
