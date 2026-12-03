"""从 kcwiki 模块:舰娘数据 (Lua) 和 KC3改 RemodelDb.js 提取插件所需静态数据。

用法: python tools/extract-data.py <tmpdir> <outdir>
"""
import json
import os
import re
import sys

TMP = sys.argv[1] if len(sys.argv) > 1 else "."
OUT = sys.argv[2] if len(sys.argv) > 2 else "."
MID = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_data")


# ----------------------------- 简易 Lua 表解析 -----------------------------
class LuaParser:
    def __init__(self, text):
        self.s = text
        self.i = 0
        self.n = len(text)

    def skip_ws(self):
        while self.i < self.n:
            c = self.s[self.i]
            if c in " \t\r\n":
                self.i += 1
            elif self.s.startswith("--", self.i):
                # 单行注释
                j = self.s.find("\n", self.i)
                self.i = self.n if j < 0 else j + 1
            else:
                break

    def parse_string(self):
        quote = self.s[self.i]
        self.i += 1
        buf = []
        while self.i < self.n:
            c = self.s[self.i]
            if c == "\\":
                nxt = self.s[self.i + 1]
                buf.append({"n": "\n", "t": "\t", "r": "\r"}.get(nxt, nxt))
                self.i += 2
                continue
            if c == quote:
                self.i += 1
                break
            buf.append(c)
            self.i += 1
        return "".join(buf)

    def parse_value(self):
        self.skip_ws()
        c = self.s[self.i]
        if c == "{":
            return self.parse_table()
        if c in "\"'":
            return self.parse_string()
        m = re.match(r"-?\d+(\.\d+)?", self.s[self.i:])
        if m:
            self.i += m.end()
            num = m.group(0)
            return float(num) if "." in num else int(num)
        m = re.match(r"[A-Za-z_][A-Za-z0-9_]*", self.s[self.i:])
        if m:
            self.i += m.end()
            word = m.group(0)
            return {"true": True, "false": False, "nil": None}.get(word, word)
        raise ValueError("unexpected %r at %d" % (c, self.i))

    def parse_table(self):
        assert self.s[self.i] == "{"
        self.i += 1
        items = []  # (key or None, value)
        while True:
            self.skip_ws()
            if self.i >= self.n:
                raise ValueError("unterminated table")
            if self.s[self.i] == "}":
                self.i += 1
                break
            if self.s[self.i] == ",":
                self.i += 1
                continue
            if self.s[self.i] == "[":
                self.i += 1
                key = self.parse_value()
                self.skip_ws()
                assert self.s[self.i] == "]"
                self.i += 1
                self.skip_ws()
                assert self.s[self.i] == "="
                self.i += 1
                items.append((key, self.parse_value()))
            else:
                m = re.match(r"[A-Za-z_][A-Za-z0-9_]*\s*=", self.s[self.i:])
                if m:
                    key = m.group(0)[:-1].strip()
                    self.i += m.end()
                    items.append((key, self.parse_value()))
                else:
                    items.append((None, self.parse_value()))
        # 判断数组还是字典
        if items and all(k is None for k, _ in items):
            return [v for _, v in items]
        out = {}
        idx = 1
        for k, v in items:
            if k is None:
                out[idx] = v
                idx += 1
            else:
                out[k] = v
        return out


def load_ship_module():
    with open(os.path.join(TMP, "shipdata.json"), encoding="utf-8") as f:
        data = json.load(f)
    text = data["query"]["pages"][0]["revisions"][0]["content"]
    start = text.index("d.shipDataTb")
    start = text.index("{", start)
    parser = LuaParser(text[start:])
    return parser.parse_table()


def equip_items(equips):
    """初期装备里既有整数 id，也有 {id, star} 表（自带改修星数），统一成 [[id, star], ...]"""
    items = []
    for e in equips:
        if isinstance(e, int) and not isinstance(e, bool):
            if e > 0:
                items.append([e, 0])
        elif isinstance(e, dict):
            eid = e.get("id")
            if isinstance(eid, int) and eid > 0:
                items.append([eid, num(e.get("star"))])
    return items


def build_rewards(ship_tb):
    """{api_id: [[装备 id, 星数], ...]} + 改造消耗（供中英对照用）"""
    rewards = {}
    reqs = {}
    for _, entry in ship_tb.items():
        if not isinstance(entry, dict):
            continue
        sid = entry.get("ID")
        if not isinstance(sid, int):
            continue
        equips = ((entry.get("装备") or {}).get("初期装备") or [])
        items = equip_items(equips if isinstance(equips, list) else [])
        if items:
            rewards[sid] = items
        rm = entry.get("改造") or {}
        if isinstance(rm, dict) and rm.get("等级"):
            reqs[sid] = {
                "jp": entry.get("日文名"),
                "lv": num(rm.get("等级")),
                "ammo": num(rm.get("弹药")),
                "steel": num(rm.get("钢材")),
                "to": rm.get("改造后"),
            }
    return rewards, reqs


def num(v):
    return int(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0


def extract_switch_map(js, fn_name):
    """从 KC3 的 calcXxx 里的 switch 提取 {ship_id: value}"""
    m = re.search(r"%s:\s*function" % fn_name, js)
    if not m:
        raise ValueError("function %s not found" % fn_name)
    body = js[m.end():]
    nxt = re.search(r"\n\s{8}\w+:\s*function", body)
    if nxt:
        body = body[: nxt.start()]
    out = {}
    pending = []
    for line in body.split("\n"):
        mc = re.match(r"\s*case\s+(\d+)\s*:", line)
        if mc:
            pending.append(int(mc.group(1)))
            continue
        mr = re.match(r"\s*return\s+(\d+)\s*;", line)
        if mr and pending:
            for pid in pending:
                out[pid] = int(mr.group(1))
            pending = []
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(MID, exist_ok=True)
    ship_tb = load_ship_module()
    rewards, reqs = build_rewards(ship_tb)
    with open(os.path.join(MID, "cn-rewards.json"), "w", encoding="utf-8") as f:
        json.dump(rewards, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    with open(os.path.join(MID, "cn-reqs.json"), "w", encoding="utf-8") as f:
        json.dump(reqs, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print("ships parsed:", len(ship_tb), "rewards:", len(rewards), "reqs:", len(reqs))

    with open(os.path.join(TMP, "RemodelDb.js"), encoding="utf-8") as f:
        js = f.read()
    devmat = extract_switch_map(js, "calcDevMat")
    torch = extract_switch_map(js, "calcTorch")
    devtorch = {}
    for sid in set(devmat) | set(torch):
        devtorch[sid] = [devmat.get(sid, 0), torch.get(sid, 0)]
    with open(os.path.join(OUT, "devtorch.json"), "w", encoding="utf-8") as f:
        json.dump(devtorch, f, separators=(",", ":"), sort_keys=True)
    print("devmat:", len(devmat), "torch:", len(torch))


if __name__ == "__main__":
    main()
