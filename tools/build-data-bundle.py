"""把 src/data 下的 6 张静态数据表合成一个运行时数据包（供插件内「更新数据」下载）。

输出（默认 tools/_data/data-bundle.json，可用 --out 指定）：
  {
    "schema": 1,
    "builtAt": "2026-12-21T01:23:45Z",
    "tables": {
      "remodelwiki": { "_meta": {...}, "ships": {...} },
      "rewards": {...},
      "consistency": {...},
      "equipcn": {...},
      "names": {...},
      "devtorch": {...}
    }
  }

schema 是**运行时校验版本**：插件只接受与自己 schema 相同的包；任何结构变化
（加表、改表内字段形状）都要同时升这里与插件里的期望值，避免旧包混进新插件。

用法: python tools/build-data-bundle.py [--src src/data] [--out tools/_data/data-bundle.json]
"""
import argparse
import datetime
import json
import math
import os
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCHEMA = 1
TABLES = ("remodelwiki", "rewards", "consistency", "equipcn", "names", "devtorch")


def load_table(path, name):
    """读一张表并做最小结构检查；返回 (data, error 或 None)。"""
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        return None, "%s: 文件不存在 %s" % (name, path)
    except ValueError as exc:
        return None, "%s: JSON 解析失败 %s" % (name, exc)
    if not isinstance(data, dict):
        return None, "%s: 顶层必须是对象，实际是 %s" % (name, type(data).__name__)
    return data, None


def check_tables(tables):
    """按当前 schema 校验每张表；返回错误列表（空 = 通过）。"""
    errs = []

    rw = tables["remodelwiki"]
    meta = rw.get("_meta")
    ships = rw.get("ships")
    if not isinstance(meta, dict):
        errs.append("remodelwiki: 缺少 _meta 对象")
    if not isinstance(ships, dict) or not ships:
        errs.append("remodelwiki: ships 必须是非空对象")
    if isinstance(meta, dict) and isinstance(ships, dict):
        entries = meta.get("entries")
        if entries != len(ships):
            errs.append(
                "remodelwiki: _meta.entries=%r 与 ships 实际条数 %d 不一致"
                % (entries, len(ships))
            )
        fetched = meta.get("fetched")
        if not isinstance(fetched, str) or not fetched:
            errs.append("remodelwiki: _meta.fetched 缺失")
        else:
            try:
                datetime.datetime.strptime(fetched, "%Y-%m-%dT%H:%M:%SZ")
            except ValueError:
                errs.append("remodelwiki: _meta.fetched 格式不对: %r" % fetched)
    if isinstance(ships, dict):
        for key, row in ships.items():
            if not isinstance(row, dict):
                errs.append("remodelwiki.ships[%s]: 不是对象" % key)
                break
            if not isinstance(row.get("fromId"), int) or not isinstance(row.get("toId"), int):
                errs.append("remodelwiki.ships[%s]: fromId/toId 必须是整数" % key)
                break
            if not isinstance(row.get("level"), int):
                errs.append("remodelwiki.ships[%s]: level 必须是整数" % key)
                break
            other = row.get("other")
            if other:
                # 带数量的非道具 token 现在都归 equipCost；还出现 other 说明
                # wiki 写法变了或有没带 xN 的 token，材料汇总会漏，必须拦下
                errs.append(
                    "remodelwiki.ships[%s]: 存在未识别的材料 token %r（检查 TOKEN_MAP 或 wiki 原文）"
                    % (key, other)
                )
                break
            eq = row.get("equipCost")
            if eq is not None:
                if not isinstance(eq, list) or any(
                    not isinstance(x, dict)
                    or not isinstance(x.get("name"), str)
                    or not x.get("name")
                    or isinstance(x.get("n"), bool)
                    or not isinstance(x.get("n"), int)
                    or x.get("n") <= 0
                    for x in eq
                ):
                    errs.append("remodelwiki.ships[%s]: equipCost 必须是 {name, n} 的非空数组" % key)
                    break

    for name in ("rewards", "consistency"):
        t = tables[name]
        if any(not isinstance(v, dict) for v in t.values()):
            errs.append("%s: 每个条目的值必须是对象" % name)

    equipcn = tables["equipcn"]
    if not isinstance(equipcn.get("n"), dict) or not equipcn["n"]:
        errs.append("equipcn: 缺少非空的 n 对象")

    names = tables["names"]
    if not isinstance(names.get("eq"), dict) or not names["eq"]:
        errs.append("names: 缺少非空的 eq 对象")
    if "use" in names and not isinstance(names["use"], dict):
        errs.append("names: use 必须是对象")

    devtorch = tables["devtorch"]
    if not devtorch:
        errs.append("devtorch: 表为空")
    for key, v in devtorch.items():
        # 与插件 validateBundle 同一口径：每条必须是 [开发资材, 高速建造材] 两个有限数
        if (
            not isinstance(v, list)
            or len(v) != 2
            or any(
                isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x)
                for x in v
            )
        ):
            errs.append("devtorch[%s]: 必须是两个数字的数组" % key)
            break

    return errs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.path.join(BASE, "src", "data"), help="数据目录")
    ap.add_argument(
        "--out",
        default=os.path.join(BASE, "tools", "_data", "data-bundle.json"),
        help="输出文件",
    )
    args = ap.parse_args()

    tables = {}
    errs = []
    for name in TABLES:
        data, err = load_table(os.path.join(args.src, name + ".json"), name)
        if err:
            errs.append(err)
        else:
            tables[name] = data
    if not errs:
        errs = check_tables(tables)
    if errs:
        print("数据包校验失败：", file=sys.stderr)
        for e in errs:
            print("  - " + e, file=sys.stderr)
        sys.exit(1)

    bundle = {
        "schema": SCHEMA,
        "builtAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "tables": tables,
    }
    out_dir = os.path.dirname(os.path.abspath(args.out))
    os.makedirs(out_dir, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(bundle, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)

    rw = tables["remodelwiki"]
    print(
        "wrote %s (schema %d, builtAt %s, %d bytes)"
        % (os.path.relpath(args.out, BASE), SCHEMA, bundle["builtAt"], os.path.getsize(args.out))
    )
    print(
        "  remodelwiki %d 条 (fetched %s), rewards %d 条, consistency %d 条, "
        "equipcn %d 条, names.eq %d 条, devtorch %d 条"
        % (
            len(rw["ships"]),
            rw["_meta"]["fetched"],
            len(tables["rewards"]),
            len(tables["consistency"]),
            len(tables["equipcn"]["n"]),
            len(tables["names"]["eq"]),
            len(tables["devtorch"]),
        )
    )


if __name__ == "__main__":
    main()
