"""抓取 en.kancollewiki.net (数据与日文 wiki 同步维护) 的舰娘数据模块。

输出: tmpdata/enwiki-cache.json  断点续传缓存
      tmpdata/enwiki.json        { api_id: {jp, lv, ammo, steel, bp, cat, rep, dev, gun, air, boiler, eq:[...], to} }

用法: python tools/fetch-en-wiki.py <tmpdir> [--batch=8] [--retry-failed]
      --retry-failed 会把之前放弃的模块重新排进队列
"""
import json
import os
import subprocess
import sys
import time
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lua_table import parse_module  # noqa: E402

API = "https://en.kancollewiki.net/w/api.php"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) poi-plugin-remodel-planner/1.0"
TMP = "."
BATCH = 8


def api(params):
    params = dict(params)
    params["format"] = "json"
    params["formatversion"] = "2"
    url = API + "?" + urllib.parse.urlencode(params)
    # 用 curl 请求：部分环境的 python TLS 会被对端直接断开
    last = ""
    for attempt in range(4):
        proc = subprocess.run(
            ["curl", "-sS", "--max-time", "60", "--compressed", "-A", UA, url],
            capture_output=True,
        )
        body = proc.stdout.decode("utf-8", "replace").strip()
        if proc.returncode == 0 and body:
            try:
                return json.loads(body)
            except ValueError as exc:
                last = "bad json: %s" % exc
        else:
            last = (proc.stderr.decode("utf-8", "replace") or "empty body")[:160]
        time.sleep(1.2 + attempt)
    raise RuntimeError(last)


def list_modules():
    titles = []
    cont = {}
    while True:
        params = {
            "action": "query",
            "list": "allpages",
            "apnamespace": "828",
            "apprefix": "Data/Ship/",
            "aplimit": "500",
        }
        params.update(cont)
        data = api(params)
        for page in data["query"]["allpages"]:
            titles.append(page["title"])
        if "continue" in data:
            cont = data["continue"]
        else:
            break
    return titles


def num(v):
    if isinstance(v, bool):
        return 1 if v else 0
    if v is None:
        return 0
    if isinstance(v, (int, float)):
        return int(v)
    return 0


def store_page(page, out):
    """把一页模块里的每个形态写进 out，返回是否可用"""
    content = ((page.get("revisions") or [{}])[0] or {}).get("content")
    if not content:
        return bool(page.get("missing"))
    try:
        table = parse_module(content)
    except Exception as exc:  # noqa: BLE001
        print("  parse fail:", page.get("title"), exc)
        return True
    for form in table.values():
        if not isinstance(form, dict):
            continue
        api_id = form.get("_api_id")
        if not isinstance(api_id, int) or api_id <= 0:
            continue
        equips = []
        raw_eq = form.get("_equipment") or []
        if isinstance(raw_eq, dict):
            raw_eq = list(raw_eq.values())
        for slot in raw_eq:
            if not isinstance(slot, dict):
                continue
            name = slot.get("equipment")
            if isinstance(name, str) and name:
                equips.append(name)
        rec = {
            "jp": form.get("_japanese_name") or "",
            "lv": num(form.get("_remodel_level")),
            "ammo": num(form.get("_remodel_ammo")),
            "steel": num(form.get("_remodel_steel")),
            "bp": num(form.get("_remodel_blueprint")),
            "cat": num(form.get("_remodel_catapult")),
            "rep": num(form.get("_remodel_report")),
            "dev": num(form.get("_remodel_development_material")),
            "gun": num(form.get("_remodel_gunmat")),
            "air": num(form.get("_remodel_airmat")),
            "boiler": num(form.get("_remodel_boiler")),
            "eq": equips,
            "to": form.get("_remodel_to"),
            # 英文 wiki 把「从谁改来」记在目标形态上，缺了它就会误判「某形态没有后续」
            "from": form.get("_remodel_from"),
        }
        # 少量占位模块（名字里带 mist，如「ハルナmist」）会撞上真实形态的 api_id，
        # 不能用它覆盖真实记录
        prev = out.get(str(api_id))
        if prev and "mist" not in (prev.get("jp") or "").lower() and "mist" in (rec["jp"] or "").lower():
            continue
        out[str(api_id)] = rec
    return True


def fetch(titles, batch, out):
    """分批抓取；某批失败就拆成单页重试。返回成功处理的标题列表。"""
    done = []
    for i in range(0, len(titles), batch):
        chunk = titles[i : i + batch]
        try:
            data = api(
                {
                    "action": "query",
                    "prop": "revisions",
                    "rvprop": "content",
                    "titles": "|".join(chunk),
                    "redirects": "1",
                }
            )
        except Exception as exc:  # noqa: BLE001
            if len(chunk) > 1:
                print("  批失败(%d)，拆成单页重试：%s" % (len(chunk), exc))
                done += fetch(chunk, 1, out)
            else:
                print("  放弃:", chunk[0], exc)
            continue
        pages = data.get("query", {}).get("pages", [])
        if not pages:
            print("  空结果，拆成单页重试:", chunk[:2])
            done += fetch(chunk, 1, out) if len(chunk) > 1 else []
            continue
        for page in pages:
            if store_page(page, out):
                done.append(page["title"])
        time.sleep(0.15)
    return done


def main():
    global TMP, BATCH
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    for a in sys.argv[1:]:
        if a.startswith("--batch="):
            BATCH = int(a.split("=", 1)[1])
    TMP = args[0] if args else "."

    cache_path = os.path.join(TMP, "enwiki-cache.json")
    cache = {"done": [], "data": {}}
    if os.path.exists(cache_path):
        with open(cache_path, encoding="utf-8") as f:
            cache = json.load(f)
    if "--retry-failed" in sys.argv:
        cache["done"] = []  # 全量重试（已有 data 会被覆盖）

    out = cache["data"]
    done = set(cache["done"])
    titles = [t for t in list_modules() if t not in done]
    print("待抓取模块:", len(titles), "已有:", len(done))

    for i in range(0, len(titles), 40):
        part = titles[i : i + 40]
        got = fetch(part, BATCH, out)
        done.update(got)
        cache["done"] = sorted(done)
        cache["data"] = out
        with open(cache_path, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, separators=(",", ":"))
        print("  进度 %d/%d，形态 %d" % (min(i + 40, len(titles)), len(titles), len(out)))

    path = os.path.join(TMP, "enwiki.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)

    all_titles = list_modules()
    missing = [t for t in all_titles if t not in done]
    print("saved", path, "forms:", len(out), "modules:", len(done), "/", len(all_titles))
    if missing:
        print("仍未抓到:", len(missing))
        for t in missing[:10]:
            print("  -", t)


if __name__ == "__main__":
    main()
