#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""三源体检：中文 wiki / 英文 wiki / KC3（WhoCallsTheFleet 母港数据）。

插件运行时的改造图来自游戏本体（$ships.api_aftershipid + $shipUpgrades），不依赖任何
wiki；wiki 只提供舰名与赠送装备。所以这里只检查「数据源自身的完整性」，方便发现
wiki 漏写、断链、落后：

  1. 断链：中文 wiki 某形态的「改造后」指向的图鉴号在模块里不存在
     （Glorious 1022 → 617 就是这样）。这类链接会用 WCTF 的图鉴号认回 api id，
     认不回来的才是真断链；
  2. 形态覆盖差：某个形态只在其中一个源里出现；
  3. 后继判定不一致：中文 wiki 说有后续、英文 wiki 说没有（或反之）。

注意：日文 wiki（wikiwiki.jp）有 Cloudflare 人机校验，脚本抓不到，因此不参与比对；
英文 wiki 与日文 wiki 同源维护，可信度等价。

用法: python tools/audit-sources.py [tmpdir]
输出: tools/source-report.txt（同时打印摘要）
"""

import json
import os
import re
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(BASE, "tools"))
from lua_table import LuaParser  # noqa: E402


def load_cn(tmp):
    path = os.path.join(tmp, "shipdata.json")
    if not os.path.exists(path):
        return {}, {}
    with open(path, encoding="utf-8") as f:
        text = json.load(f)["query"]["pages"][0]["revisions"][0]["content"]
    table = LuaParser(text[text.index("{", text.index("d.shipDataTb")) :]).parse_table()
    book2id, edges, names = {}, {}, {}
    for book, entry in table.items():
        if not isinstance(entry, dict) or not isinstance(entry.get("ID"), int):
            continue
        sid = entry["ID"]
        book2id[book] = sid
        names[sid] = entry.get("日文名") or ""
        rm = entry.get("改造") or {}
        to = rm.get("改造后")
        if isinstance(to, str):
            edges[sid] = to  # 图鉴号，稍后再解析成 ID
        elif isinstance(to, int) and to > 0:
            edges[sid] = to
    dangling, graph = [], {}
    for sid, to in edges.items():
        if isinstance(to, int):
            graph[sid] = to
        elif to in book2id:
            graph[sid] = book2id[to]
        else:
            dangling.append((sid, names.get(sid, ""), to))
    return graph, {"book2id": book2id, "names": names, "dangling": dangling}


def load_en(tmp):
    path = os.path.join(tmp, "enwiki.json")
    if not os.path.exists(path):
        return {}, {}, []
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    names = {}
    for sid, rec in data.items():
        try:
            names[int(sid)] = rec.get("jp") or ""
        except ValueError:
            continue
    # 英文 wiki 把「从谁改来」写在目标形态的 _remodel_from 上，名字要翻回 id
    name2id = {}
    for i, n in names.items():
        if n:
            name2id.setdefault(n, i)
    graph = {}
    for sid, rec in data.items():
        try:
            i = int(sid)
        except ValueError:
            continue
        to = rec.get("to")
        if to and to is not False:
            graph[i] = to  # 英文 wiki 给的是模块名，只用于判断「有没有后续」
        frm = rec.get("from")
        if isinstance(frm, str) and frm:
            j = name2id.get(frm)
            if j and j != i:
                graph.setdefault(j, i)
    placeholders = [i for i, n in names.items() if "mist" in n.lower()]
    return graph, names, placeholders


def load_wctf(tmp):
    path = os.path.join(tmp, "wctf_ships.nedb")
    if not os.path.exists(path):
        return {}, {}, {}
    graph, names, books = {}, {}, {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            sid = rec.get("id")
            if not isinstance(sid, int):
                continue
            names[sid] = (rec.get("name") or {}).get("ja_jp") or ""
            if rec.get("no") is not None:
                books[str(rec["no"])] = sid
            rm = rec.get("remodel") or {}
            if rm.get("next"):
                graph[sid] = rm["next"]
    return graph, names, books


def audit_equip_names(out):
    """改造奖励里的装备名覆盖：日文名（names.json）与中文名（equipcn.json）。

    这两个表是「奖励显示」和「装备反查」的全部依据，缺一条就会退化成「装备#编号」
    或者搜不到中文名，所以单独体检一次。
    """
    rpath = os.path.join(BASE, "src", "data", "rewards.json")
    npath = os.path.join(BASE, "src", "data", "names.json")
    cpath = os.path.join(BASE, "src", "data", "equipcn.json")
    if not os.path.exists(rpath):
        return
    rewards = json.load(open(rpath, encoding="utf-8"))
    names = (json.load(open(npath, encoding="utf-8")) if os.path.exists(npath) else {}).get("eq") or {}
    cn = (json.load(open(cpath, encoding="utf-8")) if os.path.exists(cpath) else {}).get("n") or {}

    used = set()
    for rec in rewards.values():
        for eid in rec.get("i") or []:
            used.add(str(eid))
    miss_jp = sorted((e for e in used if e not in names), key=int)
    miss_cn = sorted((e for e in used if e not in cn), key=int)

    out.append("")
    out.append("【奖励装备名】改造奖励涉及 %d 件装备；日文名缺 %d 件，中文名缺 %d 件"
               % (len(used), len(miss_jp), len(miss_cn)))
    out.append("  日文名 = KC3 表 + 中文 wiki 的「日文名」补缺；中文名只来自中文 wiki 的装备模块。")
    if miss_jp:
        out.append("  ⚠ 缺日文名（会显示成「装备#编号」）：" + ", ".join(miss_jp[:20]))
    if miss_cn:
        out.append("  ⚠ 缺中文名（中文搜索搜不到）：" + ", ".join(miss_cn[:20]))


def main():
    tmp = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(BASE, "..", "tmpdata"))
    cn, cn_meta = load_cn(tmp)
    en, en_names, en_placeholders = load_en(tmp)
    wctf, wctf_names, wctf_books = load_wctf(tmp)

    out = []
    out.append("数据源体检（%s）" % os.path.basename(tmp))
    out.append("=" * 62)
    out.append("中文 wiki 形态 %d 个，记录后继 %d 条" % (len(cn_meta.get("names") or {}), len(cn)))
    out.append("英文 wiki 形态 %d 个，记录后继 %d 条" % (len(en_names), len(en)))
    if wctf:
        out.append("KC3/WCTF 形态 %d 个，记录后继 %d 条" % (len(wctf_names), len(wctf)))
    out.append("")

    dangling = cn_meta.get("dangling") or []
    # 中文模块缺的是「目标形态那一条记录」，图鉴号本身在游戏里是存在的。
    # 用 WCTF 的 no 把它认回 api id，这一步的消耗就能照常从中文记录里读出来
    # （Glorious 1022 → 617 就是这么补的，617 = api 1027）。
    fixed, still_dangling = [], []
    for sid, name, book in dangling:
        if str(book) in wctf_books:
            fixed.append((sid, name, book, wctf_books[str(book)]))
            cn.setdefault(sid, wctf_books[str(book)])
        else:
            still_dangling.append((sid, name, book))
    out.append("【断链】中文 wiki「改造后」指向的图鉴号不存在：%d 处" % len(still_dangling))
    for sid, name, book in still_dangling:
        out.append("  %s(%s) → 图鉴号 %s 没有条目" % (name, sid, book))
    if fixed:
        out.append("  已由 WCTF 图鉴号认回 %d 处（中文记录本身在，只缺目标形态条目）：" % len(fixed))
        for sid, name, book, tid in fixed:
            out.append("    %s(%s) → 图鉴号 %s = api %d" % (name, sid, book, tid))
    out.append("")

    # 英文 wiki 补录进材料表的部分：中文模块完全没有这条记录，消耗只能信英文
    wpath = os.path.join(BASE, "src", "data", "remodelwiki.json")
    if os.path.exists(wpath):
        rows = json.load(open(wpath, encoding="utf-8")).get("ships") or {}
        en_rows = [r for r in rows.values() if r.get("src") == "en"]
        out.append("【英文补录】材料表里来自英文 wiki 的步骤：%d 条" % len(en_rows))
        for r in en_rows:
            out.append(
                "  %s(%s) → %s(%s) lv%s"
                % (
                    en_names.get(r.get("fromId"), ""),
                    r.get("fromId"),
                    en_names.get(r.get("toId"), ""),
                    r.get("toId"),
                    r.get("level"),
                )
            )
        if en_rows:
            out.append("  这些步骤中文模块没有记录，等级 / 钢弹仍以游戏表为准，道具栏为英文 wiki 的 0。")
        out.append("")

    def diff(name, a, b):
        only_a = sorted(set(a) - set(b))
        only_b = sorted(set(b) - set(a))
        out.append("【覆盖】%s 独有 %d 个，%s 独有 %d 个" % (name, len(only_a), name.split(" vs ")[-1], len(only_b)))
        if only_a:
            out.append("  仅前者：" + ", ".join("%s(%s)" % (a_n.get(i, ""), i) for i in only_a[:12]))
        if only_b:
            out.append("  仅后者：" + ", ".join("%s(%s)" % (b_n.get(i, ""), i) for i in only_b[:12]))
        out.append("")

    if cn_meta.get("names") and en_names:
        only_cn = sorted(set(cn_meta["names"]) - set(en_names))
        only_en = sorted(set(en_names) - set(cn_meta["names"]))
        out.append("【覆盖】中文 wiki 有、英文 wiki 没有：%d 个" % len(only_cn))
        if only_cn:
            out.append("  " + ", ".join("%s(%s)" % (cn_meta["names"][i], i) for i in only_cn[:12]))
        out.append("【覆盖】英文 wiki 有、中文 wiki 没有：%d 个" % len(only_en))
        if only_en:
            out.append("  " + ", ".join("%s(%s)" % (en_names[i], i) for i in only_en[:12]))
        out.append("")

    if wctf:
        only_cn = sorted(set(cn_meta.get("names") or {}) - set(wctf_names))
        only_w = sorted(set(wctf_names) - set(cn_meta.get("names") or {}))
        out.append("【覆盖】中文 wiki 有、KC3/WCTF 没有：%d 个" % len(only_cn))
        if only_cn:
            out.append("  " + ", ".join("%s(%s)" % (cn_meta["names"][i], i) for i in only_cn[:12]))
        out.append("【覆盖】KC3/WCTF 有、中文 wiki 没有：%d 个" % len(only_w))
        if only_w:
            out.append("  " + ", ".join("%s(%s)" % (wctf_names[i], i) for i in only_w[:12]))
        out.append("")

    # 后继判定差异：中文 wiki 有边、英文 wiki 说没有
    if en_names:
        cn_has_en_not = [i for i in cn if i in en_names and i not in en]
        en_has_cn_not = [i for i in en if i in cn_meta.get("names", {}) and i not in cn]
        out.append("【后继】中文 wiki 有、英文 wiki 无：%d 个" % len(cn_has_en_not))
        if cn_has_en_not:
            out.append(
                "  "
                + ", ".join(
                    "%s(%s)→%s" % (cn_meta["names"][i], i, cn[i]) for i in cn_has_en_not[:12]
                )
            )
        out.append("【后继】英文 wiki 有、中文 wiki 无：%d 个" % len(en_has_cn_not))
        if en_has_cn_not:
            out.append("  " + ", ".join("%s(%s)" % (en_names[i], i) for i in en_has_cn_not[:12]))
        out.append("")
        out.append(
            "说明：英文 wiki 的 `_remodel_to` 会把「可来回切换的形态」也算一条边（如赤城改二 ⇄ 改二戊），\n"
            "所以「英文有、中文无」里相当一部分是回改边，不等于中文漏写；反过来「中文有、英文无」才更可疑。"
        )

    if en_placeholders:
        out.append("")
        out.append("【占位】英文 wiki 里名字含 mist 的占位形态：%d 个" % len(en_placeholders))
        out.append("  " + ", ".join("%s(%s)" % (en_names[i], i) for i in en_placeholders))
        out.append(
            "  这类记录会占用真实形态的 api_id（八丈 584 / G.Garibaldi 590 就是这样被顶掉的），\n"
            "  已在新版 fetch-en-wiki.py 里加了「不用占位覆盖真实记录」的规则，重跑 en 抓取即可修复。"
        )

    audit_equip_names(out)

    report = "\n".join(out)
    path = os.path.join(BASE, "tools", "source-report.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(report + "\n")
    print(report)
    print("\nreport ->", path)


if __name__ == "__main__":
    main()
