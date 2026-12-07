#!/usr/bin/env python3
"""把 helper 的道具 PNG 缩到 32x32，减小 v1.14.0 内嵌图标体积。

不依赖 Pillow：PNG 都是 8-bit RGBA 非隔行（colortype=6），
自己 zlib 解压 + 解 filter + 双线性采样 + filter 0 重新编码即可。

用法：
  python tools/resize-icons.py <输入目录> <输出目录> [目标像素=32]
输入目录里的 *.png 会被缩放，其它文件忽略。
"""
import os
import struct
import sys
import zlib

BPP = 4  # RGBA


def paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def decode_png(path):
    data = open(path, 'rb').read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    pos = 8
    idat = b''
    w = h = None
    while pos < len(data):
        length = struct.unpack('>I', data[pos:pos + 4])[0]
        typ = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if typ == b'IHDR':
            w, h, bits, color, comp, filt, interlace = struct.unpack('>IIBBBBB', chunk)
            assert bits == 8 and color == 6 and interlace == 0, 'only 8-bit RGBA non-interlaced'
        elif typ == b'IDAT':
            idat += chunk
        elif typ == b'IEND':
            break
    raw = zlib.decompress(idat)
    stride = w * BPP
    rows = []
    prev = bytearray(stride)
    off = 0
    for _ in range(h):
        f = raw[off]
        off += 1
        cur = bytearray(raw[off:off + stride])
        off += stride
        if f == 1:  # Sub
            for i in range(BPP, stride):
                cur[i] = (cur[i] + cur[i - BPP]) & 0xFF
        elif f == 2:  # Up
            for i in range(stride):
                cur[i] = (cur[i] + prev[i]) & 0xFF
        elif f == 3:  # Average
            for i in range(stride):
                a = cur[i - BPP] if i >= BPP else 0
                cur[i] = (cur[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif f == 4:  # Paeth
            for i in range(stride):
                a = cur[i - BPP] if i >= BPP else 0
                c = prev[i - BPP] if i >= BPP else 0
                cur[i] = (cur[i] + paeth(a, prev[i], c)) & 0xFF
        elif f != 0:
            raise ValueError('bad filter %d' % f)
        rows.append(cur)
        prev = cur
    return w, h, rows


def bilinear(rows, w, h, tw, th):
    """源像素中心对齐到目标像素中心，做面积近似（对 75→32 / 270→32 足够好）。"""
    out = []
    xscale = w / tw
    yscale = h / th
    for ty in range(th):
        sy = (ty + 0.5) * yscale - 0.5
        y0 = max(0, min(h - 1, int(sy)))
        y1 = max(0, min(h - 1, y0 + 1))
        fy = sy - y0
        row = bytearray(tw * BPP)
        for tx in range(tw):
            sx = (tx + 0.5) * xscale - 0.5
            x0 = max(0, min(w - 1, int(sx)))
            x1 = max(0, min(w - 1, x0 + 1))
            fx = sx - x0
            for c in range(BPP):
                p00 = rows[y0][x0 * BPP + c]
                p10 = rows[y0][x1 * BPP + c]
                p01 = rows[y1][x0 * BPP + c]
                p11 = rows[y1][x1 * BPP + c]
                v = (p00 * (1 - fx) + p10 * fx) * (1 - fy) + (p01 * (1 - fx) + p11 * fx) * fy
                row[tx * BPP + c] = int(v + 0.5)
        out.append(row)
    return out


def encode_png(w, h, rows):
    raw = bytearray()
    for row in rows:
        raw.append(0)  # filter type 0 (None)
        raw.extend(row)
    def chunk(typ, payload):
        return (struct.pack('>I', len(payload)) + typ + payload
                + struct.pack('>I', zlib.crc32(typ + payload) & 0xFFFFFFFF))
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
            + chunk(b'IEND', b''))


def main():
    src, dst = sys.argv[1], sys.argv[2]
    size = int(sys.argv[3]) if len(sys.argv) > 3 else 32
    os.makedirs(dst, exist_ok=True)
    total_before = total_after = 0
    for name in sorted(os.listdir(src)):
        if not name.lower().endswith('.png'):
            continue
        w, h, rows = decode_png(os.path.join(src, name))
        small = bilinear(rows, w, h, size, size)
        out = encode_png(size, size, small)
        open(os.path.join(dst, name), 'wb').write(out)
        before = os.path.getsize(os.path.join(src, name))
        total_before += before
        total_after += len(out)
        print(f'{name:22s} {w}x{h}-> {size}x{size}  {before//1024:4d}KB -> {len(out)//1024:3d}KB')
    print(f'TOTAL {total_before//1024}KB -> {total_after//1024}KB')


if __name__ == '__main__':
    main()
