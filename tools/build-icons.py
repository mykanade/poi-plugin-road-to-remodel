#!/usr/bin/env python3
"""从原始图标重建 src/icons.js（内嵌 data URI 的静态产物）。

输入：
  --png <dir>   已缩放的道具 PNG（用 tools/resize-icons.py 从 helper assets 生成）
  --svg <dir>   poi 本体 assets/svg/material/ 的 SVG（poi_mat_N.svg）
输出：
  src/icons.js

图标来源与许可：
  - 道具 PNG：poi-plugin-remodel-helper (MIT) 的 assets/*.png
  - 资源 SVG：pooi 本体 assets/svg/material/*.svg
"""
import argparse
import base64
import os
import re
from urllib.parse import quote

# 道具 PNG 文件名 -> data URI 常量名
PNGS = {
    'USEITEM_58': 'I_58', 'USEITEM_65': 'I_65', 'USEITEM_75': 'I_75',
    'USEITEM_77': 'I_77', 'USEITEM_78': 'I_78', 'USEITEM_94': 'I_94',
    'USEITEM_100': 'I_100', 'USEITEM_104': 'I_104',
    'DEVMAT': 'I_DEVMAT', 'FLAME': 'I_FLAME',
}
# poi 资源 SVG 编号 -> 常量名（2=弹 / 3=钢 / 8=改修资材）
SVGS = {2: 'I_AMMO', 3: 'I_STEEL', 8: 'I_REVMAT'}
# MATERIALS[].key -> 常量名
MAP = {
    'steel': 'I_STEEL', 'ammo': 'I_AMMO', 'devmat': 'I_DEVMAT', 'torch': 'I_FLAME',
    'revmat': 'I_REVMAT', 'overseas': 'I_100', 'blueprint': 'I_58', 'report': 'I_78',
    'catapult': 'I_65', 'gunmat': 'I_75', 'airmat': 'I_77', 'newarm': 'I_94',
    'factory': 'I_104',
}


def png_uri(path):
    raw = open(path, 'rb').read()
    return 'data:image/png;base64,' + base64.b64encode(raw).decode('ascii')


def svg_uri(path):
    s = open(path, encoding='utf-8').read()
    s = re.sub(r'>\s+<', '><', s).strip()
    return 'data:image/svg+xml;charset=utf-8,' + quote(s, safe="!~*'()")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--png', required=True, help='32x32 道具 PNG 目录')
    ap.add_argument('--svg', required=True, help='poi_mat_N.svg 目录')
    ap.add_argument('--out', default='src/icons.js')
    args = ap.parse_args()

    lines = [
        '// 图标资源：特殊道具 PNG 来自 poi-plugin-remodel-helper (MIT，assets/*.png)，',
        '// 基础资源 SVG 来自 poi 本体 (assets/svg/material/*.svg)。',
        '// 全部内嵌为 data URI——poi 独立窗口会重写 document.head，外链样式/图片不可靠。',
        '// PNG 已由 tools/resize-icons.py 压到 32x32（界面只显示 13px）。',
        '// 本文件是静态产物，勿手改；重新生成：tools/resize-icons.py + tools/build-icons.py。',
        '',
    ]
    for name, const in PNGS.items():
        lines.append(f"const {const} = '{png_uri(os.path.join(args.png, name + '.png'))}'")
    for n, const in SVGS.items():
        lines.append(f"const {const} = '{svg_uri(os.path.join(args.svg, f'poi_mat_{n}.svg'))}'")
    lines += ['', '// key 与 MATERIALS[].key 对齐；未列出的材料不显示图标（避免破图）', 'export const MAT_ICON = {']
    for key, const in MAP.items():
        lines.append(f'  {key}: {const},')
    lines += ['}']
    with open(args.out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print(f'wrote {args.out} ({os.path.getsize(args.out)} bytes)')


if __name__ == '__main__':
    main()
