"""把中文 wiki（模块:舰娘数据）与英文 wiki（跟随日文 wiki 维护）的数据合并，
产出插件使用的静态数据：

  src/data/rewards.json     改造后赠送装备（优先中文 wiki 的装备 ID，缺失时用英文 wiki 的名称）
  src/data/consistency.json 两个数据源不一致的舰船，运行时会打标记
  src/data/devtorch.json    开发资材 / 高速建造材（游戏本体数据缺失时兜底）
  tools/data-report.txt     详细对照报告

用法: python tools/merge-data.py
"""
import json
import os
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(BASE, "src", "data")
TMP = os.path.join(os.path.dirname(BASE), "tmpdata")


def load(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default if default is not None else {}


def main():
    MID = os.path.join(BASE, "tools", "_data")
    cn_rewards = load(os.path.join(MID, "cn-rewards.json"))
    en = load(os.path.join(TMP, "enwiki.json"))

    rewards = {}
    consistency = {}
    report = []
    stats = {"cn": 0, "en_only": 0, "diff_eq": 0}

    all_ids = set(int(k) for k in cn_rewards) | set(int(k) for k in en)

    for sid in sorted(all_ids):
        cn_items = cn_rewards.get(str(sid)) or []
        en_rec = en.get(str(sid)) or {}
        en_eq = en_rec.get("eq") or []

        if cn_items:
            ids = [it[0] for it in cn_items]
            stars = [it[1] if len(it) > 1 else 0 for it in cn_items]
            rec = {"i": ids}
            if any(stars):
                rec["st"] = stars
            rewards[str(sid)] = rec
            stats["cn"] += 1
        elif en_eq:
            rewards[str(sid)] = {"n": en_eq}
            stats["en_only"] += 1

        flags = []
        # 装备数量对不上 → 至少有一边没更新
        if cn_items and en_eq and len(cn_items) != len(en_eq):
            flags.append("eq")
            stats["diff_eq"] += 1
            cn_desc = ["%s%s" % (it[0], "★%d" % it[1] if len(it) > 1 and it[1] else "") for it in cn_items]
            report.append(
                "装备数不同 %s(%s): 中文=%d %s | 英文=%d %s"
                % (en_rec.get("jp") or sid, sid, len(cn_items), cn_desc, len(en_eq), en_eq)
            )

        if flags:
            # 记录英文 wiki 的装备名单，供界面上的「装备待核」提示使用
            consistency[str(sid)] = {"eq": en_eq}

    with open(os.path.join(DATA, "rewards.json"), "w", encoding="utf-8") as f:
        json.dump(rewards, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    with open(os.path.join(DATA, "consistency.json"), "w", encoding="utf-8") as f:
        json.dump(consistency, f, separators=(",", ":"), sort_keys=True)

    report_path = os.path.join(BASE, "tools", "data-report.txt")
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("中文 wiki: %d 条装备数据；仅英文 wiki 有: %d 条\n" % (stats["cn"], stats["en_only"]))
        f.write("装备数不一致: %d 条\n" % stats["diff_eq"])
        f.write("=" * 60 + "\n")
        f.write("\n".join(report) + "\n")

    print(json.dumps(stats, ensure_ascii=False, indent=2))
    print("rewards:", len(rewards), "consistency flags:", len(consistency))
    print("report ->", report_path)


if __name__ == "__main__":
    main()
