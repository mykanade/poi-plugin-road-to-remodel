#!/usr/bin/env python3
"""从舰娘百科「模块:舰娘数据」生成改造材料表。

数据源：https://zh.kcwiki.cn/wiki/模块:舰娘数据
该模块的每条船记录里有一个 ["改造"] 子表：

    ["改造"] = {
        ["等级"] = 77,
        ["弹药"] = 680,
        ["钢材"] = 760,
        ["图纸"] = "高速建造材x36 开发资材x120 工厂资源x4 熟练瞭望员(★MAX)x2 ...",
        ["改造前"] = "054",
        ["改造后"] = "054b",
    }

这里的字段描述的是「本形态 → 改造后形态」这一步的消耗，正好可以按键名
`船 ID（改造前形态）` 建索引，在游戏内按 fromId/toId 直接查表。

中文模块并不完整：`改造后` 写的是图鉴号，少数形态整条记录可能缺失（Glorious(CV)
图鉴号 617 / api 1027 在 2026-12 之前就没有条目，后来已补齐），指向它的改造步骤
曾因此整条丢掉。所以这里保留两级补漏：

  1. 图鉴号在中文模块查不到时，用 WCTF 舰船表的 `no` 反查 api id——中文记录本身
     是好的，只缺目标形态的条目；
  2. 中文完全没有记录的步骤，用英文 wiki（与日文 wiki 同源维护）的消耗补，
     行上标 `"src": "en"`，界面遇到没写到的字段不会当成 0。

生成结果：src/data/remodelwiki.json
用法：python3 tools/fetch-wiki-remodel.py [--cache <json>] [--en <enwiki.json>] [--ships <wctf_ships.nedb>]
"""
import argparse
import datetime
import json
import os
import re
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lua_table import LuaParser  # noqa: E402

API = "https://zh.kcwiki.cn/api.php"
PAGE = "模块:舰娘数据"
SOURCE = "https://zh.kcwiki.cn/wiki/%E6%A8%A1%E5%9D%97:%E8%88%B0%E5%A8%98%E6%95%B0%E6%8D%AE"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "data", "remodelwiki.json")

# wiki 文本里的材料名 -> 插件内部字段
# 注意「高速建造资材」是 wiki 里偶尔出现的笔误，和高速建造材同义。
TOKEN_MAP = {
    "改装设计图": "blueprint",
    "战斗详报": "report",
    "试制甲板用弹射器": "catapult",
    "海外舰最新技术": "overseas",
    "新型火炮兵装资材": "gunmat",
    "新型炮熕兵装资材": "gunmat",
    "新型航空兵装资材": "airmat",
    "新型兵装资材": "newarm",
    "工厂资源": "factory",
    "高速建造材": "torch",
    "高速建造资材": "torch",
    "开发资材": "devmat",
    "改修资材": "revmat",
}

# 道具 / 资材以外的 `名字xN` token（没在 TOKEN_MAP 里）都视为改造时被吃掉的装备；
# 不要再加装备白名单——新装备若漏判，材料汇总会静默少算。


def fetch_wikitext(cache=None):
    if cache and os.path.exists(cache):
        with open(cache, encoding="utf-8") as f:
            raw = json.load(f)
    else:
        url = API + "?" + urllib.parse.urlencode({
            "action": "parse", "page": PAGE, "prop": "wikitext", "format": "json",
        })
        req = urllib.request.Request(url, headers={"User-Agent": "remodel-planner-data/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            raw = json.load(resp)
    # 两种缓存都认：api.php?action=parse 的原始响应，以及 fetch-sources.py
    # 统一后的 {"query":{"pages":[{"revisions":[{"content":...}]}]}} 形状。
    if "parse" in raw:
        return raw["parse"]["wikitext"]["*"]
    pages = raw["query"]["pages"]
    first = pages[0] if isinstance(pages, list) else next(iter(pages.values()))
    return first["revisions"][0]["content"]


def table_body(text, start):
    """给定 `["xxx"] = {` 的起始位置，返回完整表的文本。"""
    open_at = text.index("{", start)
    depth = 0
    i = open_at
    while i < len(text):
        c = text[i]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return text[open_at:i + 1]
        i += 1
    raise ValueError("unterminated table")


def parse_ships(text):
    """按顶层 `["编号"] = { ... }` 切船，再用 LuaParser 解析每条记录。

    记录头的缩进在 wiki 上并不统一：多数是一行制表符，但手工编辑留下的
    4 个空格也出现过（狭霧改二 `502`、朝霜改二補 `378a`）。以前这里写死
    `\\n\\t`，那两条记录被整条跳过，导致指向它们的改造步骤凭空消失
    （狭霧改 → 狭霧改二 就是这么丢的）。所以缩进一律放宽，并把跳过的
    记录报出来，别再静默丢数据。
    """
    marker = re.compile(r'\n[ \t]*\["(\d+[a-z]?)"\][ \t]*=[ \t]*\{')
    matches = list(marker.finditer(text))
    ships = []
    skipped = []
    for m in matches:
        body = table_body(text[m.start():], 0)
        try:
            data = LuaParser(body).parse_table()
        except Exception as exc:  # 语法变了要看得见，不能静默跳过
            skipped.append((m.group(1), "Lua 解析失败: %s" % str(exc)[:80]))
            continue
        sid = data.get("ID")
        if not isinstance(sid, int):
            skipped.append((m.group(1), "缺少整数 ID: %r" % (sid,)))
            continue
        ships.append({"code": m.group(1), "id": sid, "data": data})
    return ships, skipped


def parse_materials(text):
    """拆 wiki 「图纸」字段里的 `名字x数量` token。

    先查道具表 TOKEN_MAP：命中的算道具 / 资材；没命中但带 `xN` 的一律算
    「消耗的装备」（wiki 会把星数写进名字，例如 熟练瞭望员(★MAX)x2）。
    不维护装备白名单：以后新改造要吃新装备时自动识别，不会再悄悄落到
    `other` 里、被材料汇总漏掉。没带 `xN` 的异常 token 仍进 `other` 并告警。
    """
    out = {"equipCost": [], "other": []}
    if not text:
        return out
    for token in str(text).split():
        m = re.match(r"^(.+)x(\d+)$", token)
        if not m:
            out["other"].append(token)
            continue
        name, count = m.group(1), int(m.group(2))
        key = TOKEN_MAP.get(name)
        if key:
            out[key] = out.get(key, 0) + count
        else:
            out["equipCost"].append({"name": name, "n": count})
    return out


def num(v):
    return int(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0


def load_wctf(path):
    """KC3 / WhoCallsTheFleet 的舰船表（一行一条 JSON），只取三样东西。

    `no` 是图鉴号（中文 wiki 的 `改造后` 就是它）、`remodel.next` / `next_lvl`
    是游戏自己的后继与改造等级。中文模块整条形态缺失时，图鉴号是唯一还能把
    这一步认回来的线索。
    """
    out = {}
    if not path or not os.path.exists(path):
        return out
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except ValueError:
                continue
            sid = rec.get("id")
            if not isinstance(sid, int):
                continue
            rm = rec.get("remodel") or {}
            name = (rec.get("name") or {}).get("ja_jp") or ""
            out[sid] = {
                "no": rec.get("no"),
                "next": rm.get("next") if isinstance(rm.get("next"), int) else 0,
                "next_lvl": num(rm.get("next_lvl")),
                "name": name,
            }
    return out


def en_materials(en, from_id, to_id, level):
    """英文 wiki 里这一步的消耗，拿它补中文完全没有的记录。

    对照：bp 图纸 / cat 甲板 / rep 详报 / dev 开发资材 / gun 炮熕 / air 航空，
    boiler 是被吃掉的高压缶（对应中文的「消耗的装备」）。**`eq` 是改造奖励，
    不是消耗**，绝不能当 equipCost 用。

    英文 wiki 把消耗记在「目标形态」上，所以先看 to 再看 from，取等级对得上的
    那条；都对不上就退回 to（等级只影响选记录，最终等级用游戏值）。返回 None
    表示没有可用记录。
    """
    cands = [en.get(str(to_id)), en.get(str(from_id))]
    pick = None
    for rec in cands:
        if isinstance(rec, dict) and num(rec.get("lv")) == level:
            pick = rec
            break
    if pick is None and isinstance(cands[0], dict):
        pick = cands[0]
    if pick is None or num(pick.get("lv")) <= 0:
        return None
    if "mist" in (pick.get("jp") or "").lower():  # 占位模块，别当真形态
        return None
    row = {
        "steel": num(pick.get("steel")),
        "ammo": num(pick.get("ammo")),
        "blueprint": num(pick.get("bp")),
        "report": num(pick.get("rep")),
        "catapult": num(pick.get("cat")),
        "gunmat": num(pick.get("gun")),
        "airmat": num(pick.get("air")),
        "devmat": num(pick.get("dev")),
    }
    boiler = num(pick.get("boiler"))
    if boiler:
        row["equipCost"] = [{"name": "新型高温高圧缶", "n": boiler}]
    return row


def put_row(rows, row):
    """同一艘船有多条改造分支时按目标形态分别存，不能互相覆盖。"""
    key = str(row["fromId"])
    if key in rows:
        rows[key + "-" + str(row["toId"])] = row
    else:
        rows[key] = row


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", help="使用本地缓存的 api.php 响应 JSON")
    ap.add_argument("--en", help="英文 wiki 数据（enwiki.json），用于补中文缺的形态")
    ap.add_argument("--ships", help="WCTF 舰船表（wctf_ships.nedb），图鉴号 → api id")
    args = ap.parse_args()

    # 两个补漏源默认跟 --cache 同目录（refresh.sh 会显式传，单独跑时也能用）
    near = os.path.dirname(os.path.abspath(args.cache)) if args.cache else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "tmpdata"
    )
    en_path = args.en or os.path.join(near, "enwiki.json")
    ships_path = args.ships or os.path.join(near, "wctf_ships.nedb")
    en = {}
    if os.path.exists(en_path):
        with open(en_path, encoding="utf-8") as f:
            en = json.load(f)
    wctf = load_wctf(ships_path)

    text = fetch_wikitext(args.cache)
    ships, skipped = parse_ships(text)
    code_to_id = {s["code"]: s["id"] for s in ships}

    # 图鉴号 → api id：中文模块优先，缺的用 WCTF 的 no 补
    books = dict(code_to_id)
    for sid, rec in wctf.items():
        no = rec.get("no")
        if isinstance(no, int) and str(no) not in books:
            books[str(no)] = sid

    rows = {}
    unknown = {}
    unresolved = []
    by_catalog = []
    for s in ships:
        remodel = s["data"].get("改造")
        if not isinstance(remodel, dict):
            continue
        to_code = remodel.get("改造后")
        to_id = books.get(to_code) if isinstance(to_code, str) else None
        level = remodel.get("等级") or 0
        if not to_id or not isinstance(level, int) or level <= 0:
            # 有等级说明本形态确实能改，只是目标形态在模块里找不到记录
            if isinstance(level, int) and level > 0:
                unresolved.append((s["code"], s["id"], s["data"].get("日文名"), to_code, level))
            continue
        if to_code not in code_to_id:
            by_catalog.append((s["code"], s["id"], to_code, to_id))
        raw = remodel.get("图纸") or ""
        mats = parse_materials(raw)
        row = {
            "fromId": s["id"],
            "toId": to_id,
            "code": s["code"],
            "level": level,
            "steel": remodel.get("钢材") or 0,
            "ammo": remodel.get("弹药") or 0,
        }
        for key, value in mats.items():
            if key in ("equipCost", "other"):
                if value:
                    row[key] = value
            elif value:
                row[key] = value
        if raw:
            row["raw"] = raw
        put_row(rows, row)
        if mats["other"]:
            unknown.update({t: unknown.get(t, 0) + 1 for t in mats["other"]})

    def find(from_id, to_id):
        row = rows.get(str(from_id))
        if row and row.get("toId") == to_id:
            return row
        return rows.get("%d-%d" % (from_id, to_id))

    # 中文模块完全没有记录、但游戏里确实有的步骤：用英文 wiki 补
    added_en = []
    for from_id in sorted(wctf):
        rec = wctf[from_id]
        to_id, level = rec["next"], rec["next_lvl"]
        if not to_id or level <= 0 or find(from_id, to_id):
            continue
        mats = en_materials(en, from_id, to_id, level)
        if not mats:
            continue
        row = {"fromId": from_id, "toId": to_id, "level": level, "src": "en"}
        row.update(mats)
        put_row(rows, row)
        added_en.append((from_id, rec["name"], to_id, level))

    result = {
        "_meta": {
            "source": SOURCE,
            "page": PAGE,
            "fetched": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "entries": len(rows),
            "enFallback": len(added_en),
        },
        "ships": rows,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print("wrote", os.path.relpath(OUT), len(rows), "entries")
    if unknown:
        print("UNKNOWN TOKENS:", json.dumps(unknown, ensure_ascii=False))
    if skipped:
        print("WARN 跳过 %d 条记录（不进表）:" % len(skipped))
        for code, why in skipped:
            print("   - code %s: %s" % (code, why))
    if by_catalog:
        print("按图鉴号补齐 %d 条（中文模块缺目标形态条目）:" % len(by_catalog))
        for code, sid, to_code, to_id in by_catalog:
            print("   - %s(%d) → 图鉴号 %s = api %d" % (code, sid, to_code, to_id))
    if added_en:
        print("英文 wiki 补录 %d 条（中文模块没有这条记录）:" % len(added_en))
        for from_id, name, to_id, level in added_en:
            print("   - %d %s → %d lv%d" % (from_id, name, to_id, level))
    if unresolved:
        print("WARN %d 条改造找不到目标形态记录（中文、英文 wiki 都没有）:" % len(unresolved))
        for code, sid, name, to_code, level in unresolved:
            print("   - %s(%d) %s -> %r lv%d" % (code, sid, name, to_code, level))


if __name__ == "__main__":
    main()
