#!/usr/bin/env bash
# 一条命令重建插件里的静态数据（会联网，全部可重复跑）
#
# 用法：
#   bash tools/refresh.sh              # 全量：基础数据 → 合并 → 体检 → 打包 → 测试 → 构建
#   bash tools/refresh.sh ships        # 只刷舰娘 / 改造 / 赠送装备（中文 wiki 模块 + KC3 / WCTF 辅助表）
#   bash tools/refresh.sh en           # 只补英文 wiki（350 个模块，很慢，支持断点续传）
#   bash tools/refresh.sh ci           # 定时任务用：先抓英文 wiki 再跑全量（不依赖旧缓存）
#   bash tools/refresh.sh all --no-build
#
# 环境变量：
#   PYTHON=py       指定解释器（默认 python）
#   DATA_TMP=...    中间文件目录（默认上级目录的 tmpdata）
set -euo pipefail
cd "$(dirname "$0")/.."

PY="${PYTHON:-python}"
TMP="${DATA_TMP:-../tmpdata}"
SCOPE="${1:-all}"
shift || true

NO_BUILD=0
for arg in "$@"; do
  case "$arg" in
    --no-build) NO_BUILD=1 ;;
    *) echo "未知参数：$arg" >&2; exit 2 ;;
  esac
done

step() { printf '\n\033[36m== %s\033[0m\n' "$1"; }
need() { command -v "$1" >/dev/null 2>&1 || { echo "缺少命令：$1" >&2; exit 1; }; }

need "$PY"
need curl

run() {
  step "$1"
  shift
  "$@"
}

assets() {
  run "下载基础数据（中文 wiki 模块 / KC3 辅助表）" "$PY" tools/fetch-sources.py "$TMP"
  # 第二个参数是产物目录：devtorch.json 要落到插件里，不是中间目录
  run "提取改造消耗与赠送装备" "$PY" tools/extract-data.py "$TMP" src/data
  # 改造材料以舰娘百科「模块:舰娘数据」为唯一权威来源（含工厂资源 / 消耗装备）；
  # 中文缺整个形态时，脚本会先用 WCTF 图鉴号认回 api id，再无记录才用英文 wiki 补
  run "生成舰娘百科改造材料表" "$PY" tools/fetch-wiki-remodel.py --cache "$TMP/shipdata.json" \
    --en "$TMP/enwiki.json" --ships "$TMP/wctf_ships.nedb"
}

merge() {
  run "合并中英 wiki 数据" "$PY" tools/merge-data.py
  run "把缺失的装备名解析成装备 ID" "$PY" tools/resolve-reward-names.py "$TMP"
  run "生成奖励名称兜底表（日文 + 中文）" "$PY" tools/build-names.py "$TMP" --fetch
}

audit() {
  run "改造图体检" "$PY" tools/audit-chains.py "$TMP"
  run "数据源体检（断链 / 覆盖差）" "$PY" tools/audit-sources.py "$TMP"
}

finish() {
  # 合成运行时数据包（供插件内更新按钮下载；产物在 tools/_data/ 下，不进仓库）
  run "打包运行时数据" "$PY" tools/build-data-bundle.py
  run "跑测试" npm test --silent
  if [ "$NO_BUILD" -eq 0 ]; then
    run "构建 index.es" npm run build --silent
    ls -lh index.es
  fi
}

case "$SCOPE" in
  all)    assets; merge; audit; finish ;;
  ships)  assets; merge; audit; finish ;;
  en)
    run "抓取英文 wiki 舰娘模块（断点续传，可反复执行）" "$PY" tools/fetch-en-wiki.py "$TMP"
    merge; finish
    ;;
  ci)
    run "抓取英文 wiki 舰娘模块（断点续传，可反复执行）" "$PY" tools/fetch-en-wiki.py "$TMP"
    assets; merge; audit; finish
    ;;
  *)
    echo "用法：bash tools/refresh.sh [all|ships|en|ci] [--no-build]" >&2
    exit 2
    ;;
esac

printf '\n\033[32m完成。\033[0m数据目录：%s\n' "$TMP"
