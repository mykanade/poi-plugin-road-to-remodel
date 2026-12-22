#!/usr/bin/env python3
"""fetch-wiki-remodel.py 的解析回归测试（由 test/run.mjs 调用；找不到 python 时跳过）。

锁住「道具进字段、其余 `名字xN` 一律进 equipCost」这条规则：
以前有装备白名单，新装备不在名单里会落进 `other`，材料汇总就静默漏掉。
"""
import importlib.util
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_mod():
    spec = importlib.util.spec_from_file_location(
        "fetch_wiki_remodel", os.path.join(ROOT, "tools", "fetch-wiki-remodel.py")
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


mod = load_mod()


def test_items_and_old_equips():
    m = mod.parse_materials(
        "高速建造材x36 开发资材x120 工厂资源x4 改装设计图x1 "
        "熟练瞭望员(★MAX)x2 22号对水上电探(★+4以上)x1"
    )
    assert m["torch"] == 36, m
    assert m["devmat"] == 120, m
    assert m["factory"] == 4, m
    assert m["blueprint"] == 1, m
    assert m["equipCost"] == [
        {"name": "熟练瞭望员(★MAX)", "n": 2},
        {"name": "22号对水上电探(★+4以上)", "n": 1},
    ], m
    assert m["other"] == [], m


def test_unknown_equips_not_in_whitelist_no_longer_dropped():
    # 2026-12 新增改造吃到的装备，旧白名单里都没有
    m = mod.parse_materials(
        "高速建造材x20 开发资材x20 工厂资源x2 "
        "潜水艇搭载电探&防水式望远镜x2 零式小型水上机(★+4以上)x1"
    )
    assert m["other"] == [], m
    assert m["equipCost"] == [
        {"name": "潜水艇搭载电探&防水式望远镜", "n": 2},
        {"name": "零式小型水上机(★+4以上)", "n": 1},
    ], m
    assert [e["name"] for e in m["equipCost"]] == [
        "潜水艇搭载电探&防水式望远镜",
        "零式小型水上机(★+4以上)",
    ]


def test_tokens_without_count_still_reported():
    m = mod.parse_materials("奇怪的没有数量 开发资材x2")
    assert m["other"] == ["奇怪的没有数量"], m
    assert m["devmat"] == 2, m
    assert m["equipCost"] == [], m


def test_builtin_new_remodel_rows_have_equip_cost():
    with open(os.path.join(ROOT, "src", "data", "remodelwiki.json"), encoding="utf-8") as f:
        ships = json.load(f)["ships"]
    # 12 月新增的四条改造：材料里的装备都要进 equipCost，不能再有 other
    expect = {
        "246": ["25mm三连装机铳(★+2以上)"],
        "354": ["22号对水上电探(★+4以上)", "12.7cm连装炮C型改二(★+4以上)"],
        "355": ["22号对水上电探(★+4以上)", "13号对空电探(★+8以上)"],
        "399": ["潜水艇搭载电探&防水式望远镜", "零式小型水上机(★+4以上)"],
    }
    for key, names in expect.items():
        row = ships.get(key)
        assert row is not None, "missing remodel row %s" % key
        assert not row.get("other"), (key, row.get("other"))
        got = [e["name"] for e in row.get("equipCost", [])]
        assert got == names, (key, got, names)


if __name__ == "__main__":
    tests = [
        test_items_and_old_equips,
        test_unknown_equips_not_in_whitelist_no_longer_dropped,
        test_tokens_without_count_still_reported,
        test_builtin_new_remodel_rows_have_equip_cost,
    ]
    for fn in tests:
        fn()
    print("fetch-wiki-remodel tests OK (%d cases)" % len(tests))
