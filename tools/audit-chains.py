"""体检：用中文 wiki 的完整改造图校验 buildChain 的方向判断，确认没有漏掉改造步。

校验思路与 src/util.js 的 buildChain 一致：
  · 形态深度 = 从「基础形态」出发的步数（不是 api_id 大小，金剛改 209 → 金剛改二 149 就是反例）；
  · 只往深度变大的方向走，深度不变/变小的边视为「回改」。

用法: python tools/audit-chains.py <tmpdir>
"""
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lua_table import LuaParser  # noqa: E402

TMP = sys.argv[1] if len(sys.argv) > 1 else os.path.join("..", "tmpdata")


def load_graph():
    with open(os.path.join(TMP, "shipdata.json"), encoding="utf-8") as f:
        data = json.load(f)
    text = data["query"]["pages"][0]["revisions"][0]["content"]
    table = LuaParser(text[text.index("{", text.index("d.shipDataTb")) :]).parse_table()

    graph = {}
    for key, entry in table.items():
        if not isinstance(entry, dict) or not isinstance(entry.get("ID"), int):
            continue
        rm = entry.get("改造") or {}
        nxt = rm.get("改造后")
        graph[key] = {
            "id": entry["ID"],
            "name": entry.get("日文名") or key,
            "next": nxt if isinstance(nxt, str) and nxt in table else "",
            "level": rm.get("等级") or 0,
        }
    return graph


def depths(graph):
    has_pred = {n["next"] for n in graph.values() if n["next"]}
    depth = {}
    for key in graph:
        if key in has_pred:
            continue
        cur, d = key, 0
        while cur in graph and cur not in depth:
            depth[cur] = d
            cur, d = graph[cur]["next"], d + 1
    for key in graph:
        depth.setdefault(key, 0)
    return depth


def main():
    graph = load_graph()
    depth = depths(graph)
    print("形态总数:", len(graph))

    cycles, chains, anomalies = [], {}, []
    for key in graph:
        steps, cur = [], key
        for _ in range(10):
            nxt = graph[cur]["next"]
            if not nxt:
                break
            if depth[nxt] <= depth[cur]:
                cycles.append((cur, nxt))
                break
            steps.append((cur, nxt))
            cur = nxt
        chains[key] = steps
        # 还有更深的下一步却停下了 → 说明判断规则把正常改造步砍掉了
        if graph[cur]["next"] and depth[graph[cur]["next"]] > depth[cur]:
            anomalies.append(graph[cur]["name"])

    pairs = sorted({tuple(sorted((graph[a]["name"], graph[b]["name"]))) for a, b in cycles})
    print("能继续改造的形态:", sum(1 for v in chains.values() if v), "/", len(graph))
    print("回改边:", len(cycles), "→ 去重的形态组:", len(pairs))
    print("链条被误砍:", len(anomalies), anomalies[:6])

    print("\n双向可改的形态组:")
    for a, b in pairs:
        print("  %s ⇄ %s" % (a, b))

    dist = Counter(len(v) for v in chains.values())
    print("\n链长分布:", dict(sorted(dist.items())))
    for key, steps in sorted(chains.items(), key=lambda kv: -len(kv[1]))[:6]:
        print("  最长链 %s: %s" % (graph[key]["name"], " → ".join(graph[s[1]]["name"] for s in steps)))

    jumps = [
        (k, n["next"]) for k, n in graph.items() if n["next"] and depth[n["next"]] - depth[k] > 1
    ]
    print("\n深度跳跃 >1 的边（可疑漏步）:", len(jumps))
    for cur, nxt in jumps[:10]:
        print("  ? %s(%d) → %s(%d)" % (graph[cur]["name"], depth[cur], graph[nxt]["name"], depth[nxt]))


if __name__ == "__main__":
    main()
