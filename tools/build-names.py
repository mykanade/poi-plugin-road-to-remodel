#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 src/data/names.json：奖励编号 → 名字的兜底表。

改造奖励在游戏 API 里只给 `(类型, 编号)`，名字要靠母港的 api_start2 反查。
正常的 poi 一定有这两张表，但下面几种情况查不到：

  * poi 还没收到 api_start2（刚启动、切窗口）
  * 玩家的 api_start2 缓存比较旧，认不出新加的道具 / 装备
  * 我们自己的预览页用假数据渲染

这时界面会退化成「道具#64」这种裸编号，读不出是什么。所以这里预置一份静态表，
只在 poi 的表里查不到时才用，不会覆盖游戏里的最新名字。

数据来源：
  * 装备：KC3 的 WhoCallsTheFleet_items.nedb（id 与 api_mst_slotitem 一致）
  * 道具：中文 wiki「道具」页的道具列表模板（档名 = ItemIconNNN，编号即 api_id）

用法：
  python tools/build-names.py                 # 用 tmpdata 里已有的原始数据
  python tools/build-names.py --fetch         # 先重新抓一遍中文 wiki 道具页
  python tools/build-names.py /tmp/data --fetch   # 指定中间目录
"""

import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 中间目录：命令行第一个非 -- 参数 > DATA_TMP 环境变量 > 默认上级 tmpdata
_args = [a for a in sys.argv[1:] if not a.startswith('--')]
TMP = os.path.abspath(_args[0]) if _args else os.path.abspath(
    os.environ.get('DATA_TMP') or os.path.join(os.path.dirname(ROOT), 'tmpdata')
)
OUT = os.path.join(ROOT, 'src', 'data', 'names.json')
OUT_CN = os.path.join(ROOT, 'src', 'data', 'equipcn.json')
WCTF_ITEMS = os.path.join(TMP, 'wctf_items.nedb')
ZH_ITEM = os.path.join(TMP, 'zh-item.json')
ZH_EQUIP = os.path.join(TMP, 'zh-equip-module.json')

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'


def fetch_wiki(page, out_path):
    """抓某个页面的 wikitext 存到 out_path"""
    out = subprocess.run(
        [
            'curl', '-sS', '--max-time', '180', '--compressed', '-A', UA,
            '-G', 'https://zh.kcwiki.cn/api.php',
            '--data-urlencode', 'action=parse',
            '--data-urlencode', 'page=' + page,
            '--data-urlencode', 'prop=wikitext',
            '--data-urlencode', 'format=json',
            '--data-urlencode', 'formatversion=2',
        ],
        capture_output=True,
    )
    if out.returncode != 0 or not out.stdout:
        sys.exit('抓取失败（%s）：%s' % (page, out.stderr.decode('utf-8', 'ignore')[:200]))
    with open(out_path, 'wb') as f:
        f.write(out.stdout)
    print('fetched -> %s' % os.path.relpath(out_path, ROOT))


def fetch_zh_item():
    """重新抓中文 wiki 的「道具」页 wikitext"""
    fetch_wiki('道具', ZH_ITEM)


def fetch_zh_equip():
    """重新抓中文 wiki 的装备数据模块（id / 日文名 / 中文名）"""
    fetch_wiki('模块:舰娘装备数据改', ZH_EQUIP)


def clean(text):
    """去掉 wiki 标记，只留名字"""
    text = re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]', r'\1', text)
    text = re.sub(r'\[\[([^\]]*)\]\]', r'\1', text)
    text = re.sub(r'<[^>]+>', '', text)
    return text.strip().strip("'")


def load_equips():
    if not os.path.exists(WCTF_ITEMS):
        sys.exit('缺少 %s（先跑 tools/fetch-sources.py）' % WCTF_ITEMS)
    eq = {}
    with open(WCTF_ITEMS, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            name = (row.get('name') or {}).get('ja_jp')
            if name:
                eq[str(row['id'])] = name
    return eq


def load_useitems():
    if not os.path.exists(ZH_ITEM):
        sys.exit('缺少 %s（加 --fetch 重新抓）' % ZH_ITEM)
    with open(ZH_ITEM, encoding='utf-8') as f:
        data = json.load(f)
    text = data['parse']['wikitext']
    use = {}
    for block in re.split(r'\{\{道具列表', text)[1:]:
        m = re.search(r'档名\s*=\s*ItemIcon(\d+)', block)
        jp = re.search(r'日文名称\s*=\s*([^\n|]+)', block)
        if not (m and jp):
            continue
        use[str(int(m.group(1)))] = clean(jp.group(1))
    return use


def load_zh_equips():
    """中文 wiki 的装备数据模块 → {id: (中文名, 日文名)}

    模块是 Lua 表，每个装备一块：
        ["001"] = { ["ID"] = 1, ["日文名"] = "12cm単装砲", ["中文名"] = "12cm单装炮", ... }
    只取 id 与两个名字，其余（属性、改修消耗、装备适用…）不用。
    """
    if not os.path.exists(ZH_EQUIP):
        sys.exit('缺少 %s（加 --fetch 重新抓）' % ZH_EQUIP)
    with open(ZH_EQUIP, encoding='utf-8') as f:
        data = json.load(f)
    if 'parse' not in data:
        sys.exit('装备模块抓取失败：%s' % json.dumps(data, ensure_ascii=False)[:200])
    text = data['parse']['wikitext']
    if isinstance(text, dict):
        text = text['*']
    out = {}
    for block in re.split(r'\n\t\["\d{3}"\] = \{', text)[1:]:
        m_id = re.search(r'\["ID"\]\s*=\s*(\d+)', block)
        m_jp = re.search(r'\["日文名"\]\s*=\s*"([^"]*)"', block)
        m_cn = re.search(r'\["中文名"\]\s*=\s*"([^"]*)"', block)
        if not m_id:
            continue
        out[str(int(m_id.group(1)))] = (
            clean(m_cn.group(1)) if m_cn else '',
            clean(m_jp.group(1)) if m_jp else '',
        )
    return out


def main():
    if '--fetch' in sys.argv:
        fetch_zh_item()
        fetch_zh_equip()
    eq = load_equips()
    use = load_useitems()
    zh = load_zh_equips()

    # KC3 的表更新慢，新装备常常没有；中文 wiki 跟着游戏走，用它补空缺。
    # 只补不覆盖：两边都在时以 KC3 为准（历史显示习惯一致）。
    filled = 0
    for k, (_cn, jp) in zh.items():
        if jp and k not in eq:
            eq[k] = jp
            filled += 1

    cn = {k: v[0] for k, v in zh.items() if v[0]}
    payload = {'v': 1, 'eq': dict(sorted(eq.items(), key=lambda kv: int(kv[0]))),
               'use': dict(sorted(use.items(), key=lambda kv: int(kv[0])))}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    with open(OUT_CN, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'v': 1, 'n': dict(sorted(cn.items(), key=lambda kv: int(kv[0])))},
                  f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    size = os.path.getsize(OUT)
    size_cn = os.path.getsize(OUT_CN)
    print('eq %d (+%d 由中文 wiki 补) / use %d -> %s (%.1f KB)'
          % (len(eq), filled, len(use), os.path.relpath(OUT, ROOT), size / 1024))
    print('cn %d -> %s (%.1f KB)' % (len(cn), os.path.relpath(OUT_CN, ROOT), size_cn / 1024))
    for probe in ('43', '294', '500', '553', '589'):
        print('  eq %s = %s / %s' % (probe, eq.get(probe, '?'), cn.get(probe, '?')))
    for probe in ('64', '78', '908'):
        print('  use %s = %s' % (probe, use.get(probe, '?')))


if __name__ == '__main__':
    main()
