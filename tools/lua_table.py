"""极简 Lua 表解析器（只处理 kcwiki / kancollewiki 数据模块用到的语法）。"""
import re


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
                j = self.s.find("\n", self.i)
                self.i = self.n if j < 0 else j + 1
            elif self.s.startswith("--[[" , self.i):
                j = self.s.find("]]", self.i)
                self.i = self.n if j < 0 else j + 2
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
        if self.i >= self.n:
            raise ValueError("eof")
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
        items = []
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
                if self.s[self.i] == "]":
                    self.i += 1
                self.skip_ws()
                if self.i < self.n and self.s[self.i] == "=":
                    self.i += 1
                    items.append((key, self.parse_value()))
                else:
                    items.append((key, True))
            else:
                m = re.match(r"[A-Za-z_][A-Za-z0-9_]*\s*=", self.s[self.i:])
                if m:
                    key = m.group(0)[:-1].strip()
                    self.i += m.end()
                    items.append((key, self.parse_value()))
                else:
                    items.append((None, self.parse_value()))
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


def parse_module(text):
    """剥掉模块开头的 return / local 声明，解析第一张大表。"""
    start = text.find("{", text.find("return"))
    if start < 0:
        start = text.find("{")
    return LuaParser(text[start:]).parse_table()
