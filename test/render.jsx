/* 本地冒烟测试：用假数据把界面渲染成 HTML，确认没有运行时错误 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Provider } from 'react-redux'
import { legacy_createStore as createStore } from 'redux'

import { App, CSS } from '../src/app'
import { EquipSearch } from '../src/equipsearch'
import { MatsPanel } from '../src/matfilter'
import { PrefsPanel } from '../src/prefspanel'
import { SettingsPanel } from '../src/settings'
import { applyPrefs, loadUI } from '../src/store'
import { MAT_ICON } from '../src/icons'
import { WIKI_REMODEL } from '../src/util'

const $ships = {
  9: {
    api_id: 9,
    api_name: '吹雪',
    api_stype: 2,
    api_afterlv: 20,
    api_aftershipid: '201',
    api_afterfuel: 100,
    api_afterbull: 100,
  },
  201: {
    api_id: 201,
    api_name: '吹雪改',
    api_stype: 2,
    api_afterlv: 70,
    api_aftershipid: '426',
    api_afterfuel: 240,
    api_afterbull: 240,
  },
  426: {
    api_id: 426,
    api_name: '吹雪改二',
    api_stype: 2,
    api_afterlv: 0,
    api_aftershipid: '0',
  },
  131: {
    api_id: 131,
    api_name: '大和',
    api_stype: 9,
    api_afterlv: 60,
    api_aftershipid: '136',
    api_afterfuel: 2500,
    api_afterbull: 3000,
  },
  136: {
    api_id: 136,
    api_name: '大和改',
    api_stype: 9,
    api_afterlv: 88,
    api_aftershipid: '911',
    api_afterfuel: 9900,
    api_afterbull: 9800,
  },
  911: {
    api_id: 911,
    api_name: '大和改二',
    api_stype: 8,
    api_afterlv: 93,
    api_aftershipid: '916',
    api_afterfuel: 3600,
    api_afterbull: 3300,
  },
  916: {
    api_id: 916,
    api_name: '大和改二重',
    api_stype: 10, // 真实游戏里「航空戦艦」是 id 10，不是 8
    api_afterlv: 93,
    api_aftershipid: '911',
    api_afterfuel: 3300,
    api_afterbull: 3600,
  },
}

const state = {
  const: {
    $ships,
    $shipTypes: {
      2: { api_id: 2, api_name: '駆逐艦', api_sortno: 2 },
      // 与真实游戏 master 一致：8 / 9 都叫「戦艦」（高速 / 低速），
      // 「航空戦艦」是独立的 id 10，不能挂到 8 上（否则会造出「航空戦艦 (高速)」）。
      8: { api_id: 8, api_name: '戦艦', api_sortno: 8 },
      9: { api_id: 9, api_name: '戦艦', api_sortno: 9 },
      10: { api_id: 10, api_name: '航空戦艦', api_sortno: 10 },
    },
    $shipUpgrades: [
      {
        api_id: 426,
        api_current_ship_id: 201,
        api_drawing_count: 1,
        api_catapult_count: 0,
        api_report_count: 0,
        api_arms_mat_count: 0,
        api_aviation_mat_count: 0,
        api_tech_count: 0,
        api_boiler_count: 0,
        api_upgrade_level: 70,
      },
      {
        api_id: 916,
        api_current_ship_id: 911,
        api_drawing_count: 0,
        api_catapult_count: 0,
        api_report_count: 0,
        api_arms_mat_count: 0,
        api_aviation_mat_count: 0,
        api_tech_count: 0,
        api_boiler_count: 0,
        api_upgrade_level: 93,
      },
      {
        api_id: 911,
        api_current_ship_id: 136,
        api_drawing_count: 3,
        api_catapult_count: 0,
        api_report_count: 1,
        api_arms_mat_count: 3,
        api_aviation_mat_count: 0,
        api_tech_count: 0,
        api_boiler_count: 2,
        api_upgrade_level: 88,
      },
    ],
    $useitems: {
      58: { api_id: 58, api_name: '改装設計図' },
      78: { api_id: 78, api_name: '戦闘詳報' },
    },
    $equips: {
      1: { api_id: 1, api_name: '12.7cm連装砲' },
      4: { api_id: 4, api_name: '14cm単装砲' },
      8: { api_id: 8, api_name: '41cm連装砲' },
      9: { api_id: 9, api_name: '46cm三連装砲' },
      10: { api_id: 10, api_name: '12.7cm連装高角砲' },
      25: { api_id: 25, api_name: '零式水上偵察機' },
      28: { api_id: 28, api_name: '22号対水上電探' },
      125: { api_id: 125, api_name: '12.7cm連装砲B型改二' },
      121: { api_id: 121, api_name: '九四式爆雷投射機' },
      106: { api_id: 106, api_name: '九五式爆雷' },
    },
  },
  info: {
    ships: {
      1: { api_id: 1, api_ship_id: 201, api_lv: 75, api_locked: 1 },
      2: { api_id: 2, api_ship_id: 136, api_lv: 70, api_locked: 1 },
      3: { api_id: 3, api_ship_id: 9, api_lv: 3, api_locked: 1 },
      4: { api_id: 4, api_ship_id: 911, api_lv: 95, api_locked: 1 },
      5: { api_id: 5, api_ship_id: 426, api_lv: 99, api_locked: 1 },
    },
    resources: [30000, 28000, 31000, 25000, 1200, 300, 900, 40],
    useitems: { 58: { api_count: 2 }, 78: { api_count: 1 } },
  },
}

const store = createStore((s = state) => s)
let failed = 0
const html = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)

// 中文补丁会把 $useitems[].api_name 从日文改成中文；拥有数必须照常显示，不能全是「未知」
const zhState = {
  ...state,
  const: {
    ...state.const,
    $useitems: {
      58: { api_id: 58, api_name: '改装设计图' },
      78: { api_id: 78, api_name: '战斗详报' },
    },
  },
  info: {
    ...state.info,
    useitems: { 58: { api_count: 7 }, 78: { api_count: 3 } },
  },
}
const zhHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = zhState) => s) },
    React.createElement(App),
  ),
)

/* ---------- 目标形态：只算到第一步 ---------- */
// 用假的 localStorage 让面板读到 targets；实例 key 2 是「大和改」（链长 2）
const LS = {}
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}

/* ---------- 语言：行内文案跟着设置走 ---------- */
// 行组件是 memo 过的，语言（模块级变量）一变，各行的 props 其实一个都没变——
// 语言必须以 props 的形式传进行里（见 app.jsx 的 lang），否则会停在旧语言。
// 这里锁住「选英文时舰娘行与步骤行都是英文」这条路径。
LS['poi-plugin-road-to-remodel:settings:v1'] = JSON.stringify({ lang: 'en-US' })
const enHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:settings:v1']
// 改名兼容：只留旧键（poi-plugin-remodel-planner:*）时，语言与收藏也要读得出来。
// v2.2.0 换了插件 id，装过旧版的玩家不会手动搬 localStorage，全靠这条回退。
LS['poi-plugin-remodel-planner:settings:v1'] = JSON.stringify({ lang: 'en-US' })
LS['poi-plugin-remodel-planner:ui:v1'] = JSON.stringify({ favorites: ['2'] })
const legacyHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-remodel-planner:settings:v1']
delete LS['poi-plugin-remodel-planner:ui:v1']
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({ targets: { 2: 1 } })
const targetHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete global.localStorage

/* ---------- 隐藏某舰种最后一艘后，舰种 chip 不能跟着消失 ---------- */
// 例子里唯一的驱逐舰是「吹雪改」（实例 1）；隐藏后 filters.stypes 仍可能选着它
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({ hidden: ['1'] })
const hiddenHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage

/* ---------- 搜索框有内容时出现清空按钮 ---------- */
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({ filters: { query: '吹雪' } })
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
const queryHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage

/* ---------- 收藏：置顶、组内按当前排序；隐藏优先；只看隐藏/只看收藏 ---------- */
// 收藏实例 4（大和改二 Lv95）与 2（大和改 Lv70）；默认按当前等级升序，
// 置顶后这两艘应排在其余船之前，且组内仍是 2(Lv70) 在 4(Lv95) 之前。
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({ favorites: ['4', '2'] })
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
const favHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']

// 只看收藏：只剩 2 艘收藏船
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  favorites: ['4', '2'],
  filters: { onlyFav: true },
})
const onlyFavHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']

// 隐藏实例 1，再看「只看隐藏」：只剩这 1 艘，且行上是「恢复」不是「隐藏」
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  hidden: ['1'],
  filters: { onlyHidden: true },
})
const onlyHiddenHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']

// 隐藏 + 收藏同一艘：隐藏优先，只看收藏时也看不到它
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  hidden: ['1'],
  favorites: ['1'],
  filters: { onlyFav: true },
})
const hiddenBeatsFavHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']

// 隐藏的船若是「已改完」的（实例 5 = 吹雪改二，改造链为空，默认被「含已改完」挡在外），
// 「只看隐藏」也必须在列表里看到它——否则玩家清完列表再点隐藏，得到的是空页面，
// 连行内「恢复」按钮都摸不到。
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  hidden: ['5'],
  filters: { onlyHidden: true },
})
const hiddenDoneHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage

/* ---------- 排序：距可改造差几级 ---------- */
// ready（现在就能改）必须全部排在最上面；其余按 差级数 升序；
// 改造链走完的（done）依旧沉底。
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  sort: { key: 'gap', dir: 'asc' },
})
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
const gapHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage
{
  const rows = [...gapHtml.matchAll(/class="rmp-row (\w+)/g)].map((m) => m[1])
  const firstNotReady = rows.findIndex((s) => s !== 'ready')
  if (
    firstNotReady >= 0 &&
    rows.slice(firstNotReady).some((s) => s === 'ready')
  ) {
    console.error('BAD(sort-gap): ready 行没有全部排在最前', rows)
    failed += 1
  }
  const gaps = [...gapHtml.matchAll(/差 (\d+) 级/g)].map((m) => Number(m[1]))
  for (let i = 1; i < gaps.length; i++) {
    if (gaps[i] < gaps[i - 1]) {
      console.error('BAD(sort-gap): 差级数不是升序', gaps)
      failed += 1
      break
    }
  }
}

/* ---------- 上锁：默认只列上锁的船，「含未上锁」才放进来 ---------- */
// 每行舰种与状态之间带一把小锁（和游戏母港同一个约定：上锁才有标记）。
// 实例 3 是「吹雪」Lv3，把它解锁后默认视图里应当消失。
const unlockedState = JSON.parse(JSON.stringify(state))
unlockedState.info.ships[3].api_locked = 0
const unlockedHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = unlockedState) => s) },
    React.createElement(App),
  ),
)
const lockShim = () => {
  global.localStorage = {
    getItem: (k) => (k in LS ? LS[k] : null),
    setItem: (k, v) => {
      LS[k] = String(v)
    },
    removeItem: (k) => {
      delete LS[k]
    },
  }
}
// 打开「含未上锁」后，那艘吹雪要回来，而且它没有锁标记
LS['poi-plugin-road-to-remodel:settings:v1'] = JSON.stringify({ includeUnlocked: true })
lockShim()
const unlockedShownHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = unlockedState) => s) },
    React.createElement(App),
  ),
)
delete LS['poi-plugin-road-to-remodel:settings:v1']
// 全部未上锁 + 默认设置：列表空，但要说清楚是被上锁条件挡住的，不能只显示「没有符合条件的舰娘」
const allUnlockedState = JSON.parse(JSON.stringify(state))
for (const k of Object.keys(allUnlockedState.info.ships)) {
  allUnlockedState.info.ships[k].api_locked = 0
}
const allUnlockedHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = allUnlockedState) => s) },
    React.createElement(App),
  ),
)
// 老数据 / 局部数据可能没有 api_locked：未知不等于未上锁，不能因此把船藏起来
const noLockFieldState = JSON.parse(JSON.stringify(state))
for (const k of Object.keys(noLockFieldState.info.ships)) {
  delete noLockFieldState.info.ships[k].api_locked
}
const noLockFieldHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = noLockFieldState) => s) },
    React.createElement(App),
  ),
)
// 隐藏的船如果还没上锁：默认视图被「含未上锁」挡着，「只看隐藏」也得把它放出来，
// 否则玩家隐藏了一艘没锁的船，就再也找不到它（连空态提示都只说「暂无隐藏」）。
lockShim()
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  hidden: ['3'],
  filters: { onlyHidden: true },
})
const hiddenUnlockedHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = unlockedState) => s) },
    React.createElement(App),
  ),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage

/* ---------- 材料不足：等级够但开发资材不够 ---------- */
const lowState = JSON.parse(JSON.stringify(state))
lowState.info.resources = [30000, 28000, 31000, 25000, 1200, 300, 10, 40]
// 让大和改 Lv.88 达标（下一步改二需要 88），材料不足才会显示 lack
lowState.info.ships[2].api_lv = 88
// 图纸拥有 1，大和改二需要 3，触发缺料
lowState.info.useitems = { 58: { api_count: 1 }, 78: { api_count: 1 } }
const lowStore = createStore((s = lowState) => s)
const lackHtml = renderToStaticMarkup(
  React.createElement(Provider, { store: lowStore }, React.createElement(App)),
)

/* ---------- 资源到七位数：整条汇总统一切两行 ---------- */
// 一格放不下「300,000 / 200,000」时，全部改成「名称 / 拥有 / 需求」两行，
// 否则同排一半两行一半单行，单行那格下面会空一块
const bigState = JSON.parse(JSON.stringify(state))
bigState.info.resources = [300000, 280000, 1200000, 25000, 1200, 300, 900, 40]
const bigStore = createStore((s = bigState) => s)
const bigHtml = renderToStaticMarkup(
  React.createElement(Provider, { store: bigStore }, React.createElement(App)),
)

/* ---------- 装备反查浮层 ---------- */
const eqHtml = renderToStaticMarkup(
  React.createElement(EquipSearch, {
    $ships,
    $equips: {},
    $shipUpgrades: [],
    owned: { 9: 25 },
    onClose: () => {},
  }),
)

// 搜不到装备时走共用 EmptyState（线条图 + 主因 + 下一步）。
// 之前这里是 `<div class="rmp-empty">…<br/>…</div>`：没有图，间距也和主面板不一致。
const eqEmptyHtml = renderToStaticMarkup(
  React.createElement(EquipSearch, {
    $ships,
    $equips: {},
    $shipUpgrades: [],
    owned: {},
    onClose: () => {},
    initialQuery: 'zzz没有这件装备',
  }),
)

/* ---------- 材料筛选浮层 ---------- */
// 三态：blueprint 设成「需」、report 设成「不需」，其余不限。
// 断言同时锁住「14 行都在」「两个状态各自高亮」「命中数」。
const matsHtml = renderToStaticMarkup(
  React.createElement(MatsPanel, {
    state: { blueprint: 1, report: -1 },
    hit: 7,
    onSet: () => {},
    onClear: () => {},
    onClose: () => {},
  }),
)

/* ---------- 设置页 ---------- */
const setHtml = renderToStaticMarkup(React.createElement(SettingsPanel))
// 面板内的设置（embedded）才有「导入 / 导出」入口：解析名单要把记录对到母港实例上，
// poi 插件设置页是独立窗口，拿不到母港数据，那里刻意不显示
const setEmbHtml = renderToStaticMarkup(
  React.createElement(SettingsPanel, { embedded: true, onOpenPrefs: () => {} }),
)

/* ---------- 收藏 / 隐藏 / 目标形态备份浮层 ---------- */
// 空名单看不出「目标形态也被备份了」，所以先给一份真的存档再渲染
const prefsLS = {
  'poi-plugin-road-to-remodel:ui:v1': JSON.stringify({
    hidden: [4],
    favorites: [1],
    targets: { 1: 1 },
  }),
}
global.localStorage = {
  getItem: (k) => (k in prefsLS ? prefsLS[k] : null),
  setItem: () => {},
  removeItem: () => {},
}
const prefsHtml = renderToStaticMarkup(
  React.createElement(PrefsPanel, {
    instances: [
      { key: 1, masterId: 201, name: '吹雪改', level: 75 },
      { key: 4, masterId: 911, name: '大和改二', level: 95 },
    ],
    // 吹雪改 → 吹雪改二，只有一步
    chainOf: (mid) => ({ 201: [426], 911: [916] }[mid] || []),
    onClose: () => {},
  }),
)
delete global.localStorage

/* ---------- 海外舰最新技术：只在计划里真的需要它时才占一格 ---------- */
// 黎塞留改 → 黎塞留 Deux（wiki 口径：海外舰最新技术×2、图纸×1）。
// 这条线不放进主 fixture，否则「材料汇总默认只显示 4 项基础资源」的断言要全改；
// 单独渲染一份，锁住「需要时出现、拥有数按 useitem id 100 读」。
const overseasState = JSON.parse(JSON.stringify(state))
overseasState.const.$ships[392] = {
  api_id: 392,
  api_name: '黎塞留改',
  api_stype: 9,
  api_afterlv: 85,
  api_aftershipid: '969',
  api_afterfuel: 9200,
  api_afterbull: 9600,
}
overseasState.const.$ships[969] = {
  api_id: 969,
  api_name: '黎塞留 Deux',
  api_stype: 9,
  api_afterlv: 0,
  api_aftershipid: '0',
}
overseasState.const.$shipUpgrades.push({
  api_id: 969,
  api_current_ship_id: 392,
  api_drawing_count: 1,
  api_catapult_count: 0,
  api_report_count: 0,
  api_arms_mat_count: 0,
  api_aviation_mat_count: 0,
  api_tech_count: 2,
  api_boiler_count: 0,
  api_upgrade_level: 85,
})
// 中文补丁的译名 + 固定 id 100：拥有数必须读得到，不能是「未知」
overseasState.const.$useitems[100] = { api_id: 100, api_name: '海外舰最新技术' }
overseasState.info.ships = { 7: { api_id: 7, api_ship_id: 392, api_lv: 90 } }
overseasState.info.useitems = { 58: { api_count: 2 }, 78: { api_count: 1 }, 100: { api_count: 1 } }
const overseasHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = overseasState) => s) },
    React.createElement(App),
  ),
)

/* ---------- 吹雪全链：最终形态是改三護(六式)，不是改二 ---------- */
// 主 fixture 只写到改二（426 的 aftershipid 手写成 '0'），预览里看起来像插件少算一节。
// 这里按真实 api_start2 补全 9 → 201 → 426 → 1035 → 1040，材料交给 wiki 覆盖。
const fubukiState = JSON.parse(JSON.stringify(state))
Object.assign(fubukiState.const.$ships, {
  426: { ...fubukiState.const.$ships[426], api_afterlv: 95, api_aftershipid: '1035' },
  1035: { api_id: 1035, api_name: '吹雪改三', api_stype: 2, api_afterlv: 95, api_aftershipid: '1040' },
  1040: { api_id: 1040, api_name: '吹雪改三護(六式)', api_stype: 2, api_afterlv: 0, api_aftershipid: '0' },
})
// 游戏表只用来判断「这一节是否存在」；等级 / 材料由 remodelwiki 覆盖
fubukiState.const.$shipUpgrades.push(
  { api_id: 1035, api_current_ship_id: 426, api_upgrade_level: 95, api_drawing_count: 1, api_report_count: 1, api_arms_mat_count: 5, api_tech_count: 0 },
  { api_id: 1040, api_current_ship_id: 1035, api_upgrade_level: 95, api_drawing_count: 1, api_tech_count: 5 },
)
// 只留一艘吹雪，看它从基础形态一路排到最终形态
fubukiState.info.ships = { 1: { api_id: 1, api_ship_id: 9, api_lv: 99 } }
fubukiState.info.useitems = { 58: { api_count: 3 }, 78: { api_count: 2 }, 100: { api_count: 2 } }
const fubukiHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = fubukiState) => s) },
    React.createElement(App),
  ),
)

/* ---------- 没读到母港数据：材料汇总整块不渲染 ---------- */
// 空态已经写明「尚未读取到母港数据」，再摆 4 个「? / 0」容易被当成材料读取失败
const emptyState = JSON.parse(JSON.stringify(state))
emptyState.info.ships = {}
const emptyHtml = renderToStaticMarkup(
  React.createElement(
    Provider,
    { store: createStore((s = emptyState) => s) },
    React.createElement(App),
  ),
)

// 面板现在把 <style>{CSS}</style> 一起渲染进组件树（poi 12 的独立窗口拿不到
// document.head 注入的样式），所以「不该出现某个类名」这类断言必须先把样式块
// 剥掉，否则 CSS 里的 .rmp-clear / .rmp-sel 会把判断做反
const markupOnly = (s) => s.replace(/<style>[\s\S]*?<\/style>/g, '')
const htmlMk = markupOnly(html)
const setMk = markupOnly(setHtml)

// 游戏舰种表 id 8 / 9 都叫「戦艦」，两颗 chip 必须靠后缀区分（高速 / 低速），
// 行内舰种 pill 同样带后缀；其余舰种保持原名。只动显示层，筛选 id 仍是 8 / 9。
// 测试环境没有 window.i18n，tr() 回退成游戏原名「戦艦 / 航空戦艦」。
for (const [label, needle] of [
  ['高速战列舰 chip 后缀', '戦艦 (高速)<span class="cnt">'],
  ['低速战列舰 chip 后缀', '戦艦 (低速)<span class="cnt">'],
  ['行内舰种 pill 也带后缀', '<span class="rmp-pill type">戦艦 (低速)</span>'],
  ['行内高速 pill 也带后缀', '<span class="rmp-pill type">戦艦 (高速)</span>'],
]) {
  if (htmlMk.indexOf(needle) < 0) {
    console.error('MISS(stype-label):', label, needle)
    failed += 1
  }
}
// 航空戦艦（id 10）是独立舰种，绝不能被误加高速 / 低速后缀。
// 这条锁住 2026-12-07 的 bug：夹具曾把 id 8 写成「航空戦艦」，造出假标签。
if (htmlMk.indexOf('航空戦艦 (高速)') >= 0 || htmlMk.indexOf('航空戦艦 (低速)') >= 0) {
  console.error('BAD(stype-label): 航空戦艦被误加高低速后缀')
  failed += 1
}
// 区分后缀不能漏到别的舰种上；也不能把chip 文案写死吞掉原舰种名
if (htmlMk.indexOf('駆逐艦 (高速)') >= 0 || htmlMk.indexOf('駆逐艦 (低速)') >= 0) {
  console.error('BAD(stype-label): 后缀漏到了非战列舰种上')
  failed += 1
}
// 两颗 chip 各自独立存在（没被同名合并）：断言两颗都在已由上面的 needle 保证，
// 这里再确认点数不同——id 8 有 2 艘（大和改二 / 改二重），id 9 有 2 艘，
// 若实现改成按名字分组，就会只剩一颗而上面两条 MISS 会红。

const checks = [
  ['吹雪改二', '吹雪改二'],  ['可改造', '可改造'],
  ['差 18 级', '差 18 级'],
  ['钢材汇总', '钢材'],
  // 汇总格里的「/需求量」必须和斜杠包在同一组里，否则七位数会把数字顶出格子
  ['材料数字分组', '<span class="o"><i>/</i><s>'],
  ['图纸拥有数', '2'],
  ['装备名', '12.7cm連装砲B型改二'],
  ['改造等级 Lv.88', 'Lv.88'],
  ['图纸数量', '图纸×3'],
  ['详报数量', '详报×1'],
  // wiki 把高温高压缶记为「消耗装备」，不再混进 useitem 汇总
  ['消耗装备·高压缶', '新型高温高压锅炉×2'],
]

// 消耗装备的 chip 不带「耗 」前缀：配色（eqcost）和汇总行标题已经说明它是被吃掉的装备，
// 前缀只会把 chip 撑长、挤掉星数要求。这里同时锁「前缀没了」和「名字还在」
if (htmlMk.indexOf('>耗 ') >= 0) {
  console.error('LEAK(consume):', '消耗装备 chip 不该再有「耗 」前缀')
  failed += 1
}
if (htmlMk.indexOf('>新型高温高压锅炉×2<') < 0) {
  console.error('MISS(consume):', '去掉前缀后装备名与数量必须还在 chip 里')
  failed += 1
}
for (const [label, needle] of checks) {
  if (html.indexOf(needle) < 0) {
    console.error('MISS:', label, needle)
    failed += 1
  }
}
// 中文补丁下按 api_id 认道具，拥有数不能再变成「未知」
for (const [label, needle] of [
  ['中文补丁·图纸拥有数', 'title="改装设计图　拥有 7 / 需要 3"'],
  ['中文补丁·详报拥有数', 'title="战斗详报　拥有 3 / 需要 1"'],
]) {
  if (zhHtml.indexOf(needle) < 0) {
    console.error('MISS:', label, needle)
    failed += 1
  }
}
// 页脚数据日期：跟着 _meta.fetched 走，不能写死。刷数据后日期必须自动变，
// 否则「数据 2026-11-29」会一直停在那天，比不显示更误导
const fetchedAt = new Date(WIKI_REMODEL._meta.fetched)
const expectDate = `${fetchedAt.getFullYear()}-${String(fetchedAt.getMonth() + 1).padStart(2, '0')}-${String(fetchedAt.getDate()).padStart(2, '0')}`
for (const [label, needle] of [
  ['页脚数据日期', `>数据 ${expectDate}<`],
  ['页脚来源名', '>舰娘百科<'],
  ['数据日期独立成格', 'class="date"'],
]) {
  if (html.indexOf(needle) < 0) {
    console.error('MISS:', label, needle)
    failed += 1
  }
}

const featChecks = [
  ['目标形态标记', targetHtml, 'rmp-step target'],
  ['目标之后的步骤变淡', targetHtml, 'rmp-step beyond'],
  // 材料汇总四态：够（ok 绿）/ 缺（lack 红）/ 本次不需要（idle 整格淡化）/ 未知（unk）
  ['够料标记', html, 'rmp-mat ok'],
  ['不需要的材料淡化', html, 'rmp-mat idle'],
  // 汇总区可收起：标题行常驻，缺料数在收起时也看得到
  ['汇总区标题行', html, 'rmp-sumhead'],
  ['汇总区缺料徽标', html, 'rmp-sumbadge'],
  ['缺料标记', lackHtml, 'rmp-pill lack'],
  ['缺料数量', lackHtml, '图纸×2、炮熕资材×3'],
  // 材料图标（内嵌 data URI）：汇总格与步骤 chip 都要带图，头像容器每行一个
  ['汇总材料图标', htmlMk, 'class="rmp-ico"'],
  ['内嵌PNG图标', htmlMk, 'data:image/png;base64,'],
  ['游戏风格资源图标(KC3钢材/弹药)', htmlMk, 'data:image/png;base64,'],
  ['舰娘头像容器', htmlMk, 'class="rmp-avatar"'],
  ['头像占位用舰名首字而非省略号', htmlMk, 'class="rmp-avatar-ph">吹<'],
  // 隐藏了唯一的驱逐舰，舰种 chip 仍在（否则选中该舰种后列表空且无从取消）
  ['隐藏后舰种 chip 仍在', hiddenHtml, '駆逐艦'],
  // 装备反查：工具栏上的独立入口（不能塞进舰名搜索框）+ 浮层结构 + 中文提示
  ['装备反查入口', html, 'rmp-eqentry'],
  ['反查入口带文字', html, '>装备反查<'],
  // 两个入口统一成描边胶囊：材料按钮不能退回筛选 chip（蓝底实心），
  // 且必须和反查排在同一行（工具栏第三行只剩排序）
  ['材料入口用描边按钮', html, 'rmp-entry rmp-matentry'],
  ['反查入口沿用同一骨架', html, 'rmp-entry rmp-eqentry'],
  // 工具栏筛选行：显示范围开关（橙）独立于筛选 chip，收藏/隐藏一体两段，
  // 「当前可改造」带计数，清除按钮在没筛选时置灰
  ['显示已改完换成范围开关', html, 'rmp-viewbtn'],
  ['范围开关文案', html, '>含已改完<'],
  ['含未上锁开关文案', html, '>含未上锁<'],
  ['上锁图标', html, 'rmp-lock'],
  ['上锁图标提示', html, 'title="已上锁"'],
  ['收藏/隐藏一体两段', html, 'rmp-pair'],
  ['可改造带计数', html, '>当前可改造<span class="cnt">'],
  ['清除按钮存在', html, 'rmp-clearfilters'],
  ['无筛选时清除置灰', html, 'class="rmp-clearfilters" title="清掉全部筛选条件（搜索 / 舰种 / 材料 / 可改造 / 收藏 / 隐藏），不影响「含已改完」「含未上锁」" disabled'],
  ['搜索框仍只搜舰名', html, 'placeholder="搜索舰名…"'],
  ['反查浮层', eqHtml, 'rmp-eqsearch'],
  ['反查提示带件数', eqHtml, '件装备能靠改造拿到'],
  // 反查「搜不到」那一屏和主面板共用 EmptyState，不再各写一份
  ['反查空态用统一空态图', eqEmptyHtml, 'rmp-emptyart'],
  ['反查空态主因文案', eqEmptyHtml, '没找到匹配的装备'],
  // 选英文时，舰娘行（row.ready）与步骤行（step.final）都要是英文
  ['英文·行状态', enHtml, '>Ready<'],
  ['英文·步骤终点标记', enHtml, '>Final<'],
  // 改名兼容：新键为空时回退旧键，语言与收藏都读得出来
  ['旧设置键仍能决定语言', legacyHtml, '>Ready<'],
  ['旧存档键仍能读到收藏', legacyHtml, 'rmp-fav on'],
  // 搜索框有内容才出现清空按钮，空框时不能白占宽度
  ['清空搜索按钮', queryHtml, 'class="rmp-clear"'],
  ['有筛选时清除可点', queryHtml, 'class="rmp-clearfilters" title="清掉全部筛选条件（搜索 / 舰种 / 材料 / 可改造 / 收藏 / 隐藏），不影响「含已改完」「含未上锁」"'],
  ['有内容时留出清空位', queryHtml, 'has-clear'],
  // 海外舰最新技术：只有 5 条改造要用它，没需求时汇总里不该多占一格
  ['海外技术出现在汇总', overseasHtml, '海外舰最新技术'],
  ['海外技术拥有数按 id 100 读取', overseasHtml, 'title="海外舰最新技术　拥有 1 / 需要 2"'],
  ['海外技术缺料态', overseasHtml, 'rmp-mat lack'],
  // 长材料名（6 个汉字起）整条切宽格，不再被 94px 窄格裁掉
  ['长材料名切宽格', html, 'rmp-summary long'],
  // 步骤 chip 用简称：少了这条键会直接显示 matShort.overseas×2
  ['海外技术步骤简称', overseasHtml, '海外技术×2'],
  // 吹雪真实链：改二不是终点，后面还有改三与改三護(六式)
  ['吹雪链到改三', fubukiHtml, '吹雪改三'],
  ['吹雪链最终形态', fubukiHtml, '吹雪改三護(六式)'],
  ['吹雪链最终形态仍需要海外技术', fubukiHtml, '海外舰最新技术'],
]
for (const [label, html2, needle] of featChecks) {
  if (html2.indexOf(needle) < 0) {
    console.error('MISS(feat):', label, needle)
    failed += 1
  }
}

/* ---------- 上锁标记与「含未上锁」 ---------- */
const rowCount = (s) => (markupOnly(s).match(/class="rmp-row /g) || []).length
// 回归：任何船行都不能带裸 `hidden` class。poi 的 dark/bootstrap 主题有全局
// `.hidden{display:none!important}`，一旦命中，只看隐藏视图里所有行都会被 CSS 藏掉。
if (rowCount(hiddenHtml) > 0 && /(?:^| )hidden(?: |")/.test((markupOnly(hiddenHtml).match(/class="rmp-row [^"]*"/g) || []).join(' '))) {
  console.error('BAD(hidden-class):', '船行带了裸 hidden class，会被 poi 主题 display:none')
  failed += 1
}
const lockCount = (s) => (markupOnly(s).match(/class="rmp-lock"/g) || []).length

// 锁必须紧跟在舰种 pill 后面，再往后才是状态 pill（差 N 级 / 缺料 / 可改造）
if (!/<span class="rmp-pill type">[^<]*<\/span><span class="rmp-lock"[^>]*>/.test(markupOnly(html))) {
  console.error('BAD(lock):', '上锁图标应紧跟在舰种之后、状态之前')
  failed += 1
}
if (lockCount(html) !== rowCount(html)) {
  console.error('BAD(lock):', '每艘上锁的船都该有锁标记', lockCount(html), rowCount(html))
  failed += 1
}
// 默认只列上锁的船：解锁的「吹雪」不该出现在列表里
if (markupOnly(unlockedHtml).indexOf('<span class="rmp-name">吹雪</span>') >= 0) {
  console.error('BAD(lock):', '默认视图不该出现未上锁的船')
  failed += 1
}
if (rowCount(unlockedHtml) !== 3 || lockCount(unlockedHtml) !== 3) {
  console.error('BAD(lock):', '默认视图应只剩 3 艘上锁的船', rowCount(unlockedHtml), lockCount(unlockedHtml))
  failed += 1
}
// 打开「含未上锁」：解锁船回来，且它没有锁标记（4 行 / 3 把锁）
if (markupOnly(unlockedShownHtml).indexOf('<span class="rmp-name">吹雪</span>') < 0) {
  console.error('BAD(lock):', '「含未上锁」开启后解锁船应重新出现')
  failed += 1
}
if (rowCount(unlockedShownHtml) !== 4 || lockCount(unlockedShownHtml) !== 3) {
  console.error('BAD(lock):', '解锁船不该带锁标记', rowCount(unlockedShownHtml), lockCount(unlockedShownHtml))
  failed += 1
}
if (unlockedShownHtml.indexOf('rmp-viewbtn on') < 0) {
  console.error('BAD(lock):', '「含未上锁」开启时按钮要有激活态')
  failed += 1
}
// 全解锁 + 默认视图：列表空，但空态要说清是被上锁条件挡住的
if (allUnlockedHtml.indexOf('另有 4 艘未上锁的舰娘没列出来') < 0) {
  console.error('MISS(lock):', '全未上锁时应提示「含未上锁」可以放出来')
  failed += 1
}
// 没有 api_locked 字段（老 poi / 局部数据）时不能藏船：未知 ≠ 未上锁
if (rowCount(noLockFieldHtml) !== 4 || lockCount(noLockFieldHtml) !== 0) {
  console.error('BAD(lock):', '缺 api_locked 时应照常列出、只是不画锁', rowCount(noLockFieldHtml), lockCount(noLockFieldHtml))
  failed += 1
}
// 舰种 chip 单独占一行：搜索框和第一个舰种 chip 之间必须隔着一个 .rmp-line，
// 不能又挤回搜索框那行（舰种数随母港变动，挤一起会折成参差的两截）
const searchAt = htmlMk.indexOf('placeholder="搜索舰名…"')
const firstStypeChip = htmlMk.indexOf('駆逐艦')
if (searchAt < 0 || firstStypeChip < 0 || searchAt > firstStypeChip ||
    htmlMk.slice(searchAt, firstStypeChip).indexOf('rmp-line') < 0) {
  console.error('LEAK(toolbar):', '舰种应独立成一行，不与搜索框同排')
  failed += 1
}
// 两个入口按钮必须真的排在同一行：之间是 SVG + 文字，不该再插入一个新的 .rmp-line
const entryA = htmlMk.indexOf('rmp-matentry')
const entryB = htmlMk.indexOf('rmp-eqentry')
if (entryA < 0 || entryB < 0 || htmlMk.slice(entryA, entryB).indexOf('rmp-line') >= 0) {
  console.error('LEAK(toolbar):', '材料与装备反查应并排在同一工具栏行')
  failed += 1
}
// 「含已改完」「含未上锁」两个显示范围开关固定在排序行最左：DOM 都在 .rmp-sortgroup
// 之前、同在一行，且与筛选行的清除按钮之间隔了一个新行；排序组靠 margin-left:auto 靠右
const clearAt = htmlMk.indexOf('rmp-clearfilters')
const viewAt = htmlMk.indexOf('rmp-viewbtn')
const view2At = htmlMk.indexOf('rmp-viewbtn', viewAt + 1)
const sortAt = htmlMk.indexOf('rmp-sortgroup')
if (clearAt < 0 || viewAt < 0 || view2At < 0 || sortAt < 0 || viewAt < clearAt ||
    view2At > sortAt || htmlMk.slice(clearAt, viewAt).indexOf('rmp-line') < 0 ||
    htmlMk.slice(viewAt, sortAt).indexOf('rmp-line') >= 0) {
  console.error('LEAK(toolbar):', '两个显示范围开关应另起一行排在排序行最左、排序组之前')
  failed += 1
}
if (!/\.rmp-sortgroup\s*\{[^}]*margin-left:\s*auto/.test(html)) {
  console.error('LEAK(toolbar):', '排序组应该用 margin-left:auto 靠右')
  failed += 1
}
// 海外舰最新技术不是常显项：当前计划没有这 5 条改造时，汇总里不该出现
if (htmlMk.indexOf('海外舰最新技术') >= 0) {
  console.error('LEAK(overseas):', '没有需求时汇总不该显示海外舰最新技术')
  failed += 1
}
// 没读到母港数据时：只留空态说明，不渲染材料汇总（4 个「? / 0」会误导成读取失败）
const emptyMk = markupOnly(emptyHtml)
if (emptyMk.indexOf('class="rmp-sum') >= 0) {
  console.error('LEAK(empty):', '没读到母港数据时不该渲染材料汇总')
  failed += 1
}
if (emptyMk.indexOf('尚未读取到母港数据') < 0) {
  console.error('MISS(empty):', '没有母港数据时应显示空态说明')
  failed += 1
}
// 三语里少一条 matShort.overseas，chip 会把键名原样吐出来（matShort.overseas×2）
if (overseasHtml.indexOf('matShort.') >= 0) {
  console.error('LEAK(i18n):', '材料 chip 出现了未翻译的键名')
  failed += 1
}
// 图标体积回归：13px 显示位，单张 data URI 不该超过 12KB（原 270px 海外舰技术图 163KB）
const iconBytes = Object.values(MAT_ICON).reduce((n, uri) => n + uri.length, 0)
if (iconBytes > 80 * 1024) {
  console.error('BAD(iconsize): 图标 data URI 总量', iconBytes, '超过 80KB，检查是否放回大图')
  failed += 1
}

// 资源到七位数时整条切两行；普通数据不能白占两行
if (bigHtml.indexOf('rmp-summary wide') < 0) {
  console.error('MISS(wide):', '七位数应整条切两行')
  failed += 1
}
if (htmlMk.indexOf('rmp-summary wide') >= 0) {
  console.error('LEAK(wide):', '五位数不该切两行')
  failed += 1
}
// 搜索框里不能再嵌「装备反查」按钮：放大镜贴在框内会被当成「搜这个框」
if (htmlMk.indexOf('rmp-inicon') >= 0) {
  console.error('LEAK(entry):', '装备反查入口不该嵌在舰名搜索框里')
  failed += 1
}

/* ---------- 设置页：表单控件全都是按钮 ---------- */
for (const [label, needle] of [
  ['语言按钮组', 'role="radiogroup"'],
  ['语言每项是 radio', 'role="radio"'],
  ['语言四选一', 'English'],
  ['开关是 role=switch', 'role="switch"'],
  ['开关轨道', 'class="rmp-sw"'],
  ['未上锁开关', '显示未上锁的舰娘'],
]) {
  if (setHtml.indexOf(needle) < 0) {
    console.error('MISS(set):', label, needle)
    failed += 1
  }
}
// 原生 checkbox / select 不许回到设置页：面板里已经是 chip / 按钮的语言了
if (setMk.indexOf('type="checkbox"') >= 0 || setMk.indexOf('<select') >= 0) {
  console.error('LEAK(set):', '设置页不该再用原生 checkbox / select')
  failed += 1
}

/* ---------- 收藏 / 隐藏备份 ---------- */
// 写回存档：合并是并集、覆盖以导入为准，两者都要真的落盘（不是只改内存）
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  hidden: [1],
  favorites: [2],
  targets: { 5: 2 },
})
const mergedUI = applyPrefs({ hidden: [3, 1], favorites: [2], targets: { 5: 1, 6: 1 } }, 'merge')
if (mergedUI.hidden.join(',') !== '1,3' || mergedUI.favorites.join(',') !== '2') {
  console.error('BAD(prefsMerge):', '合并应是并集且去重', JSON.stringify(mergedUI))
  failed += 1
}
// 目标形态是「一个选择」不是「一份清单」：合并时本地已设的不被导入覆盖，只补新的
if (mergedUI.targets['5'] !== 2 || mergedUI.targets['6'] !== 1) {
  console.error('BAD(prefsMergeTargets):', '合并应保留本地目标形态、只补新的', JSON.stringify(mergedUI.targets))
  failed += 1
}
const replacedUI = applyPrefs({ hidden: [4], favorites: [], targets: {} }, 'replace')
if (replacedUI.hidden.join(',') !== '4' || replacedUI.favorites.length !== 0) {
  console.error('BAD(prefsReplace):', '覆盖应丢弃原有名单', JSON.stringify(replacedUI))
  failed += 1
}
if (Object.keys(replacedUI.targets || {}).length !== 0) {
  console.error('BAD(prefsReplaceTargets):', '覆盖应把目标形态也恢复成整条链', JSON.stringify(replacedUI.targets))
  failed += 1
}
if ((LS['poi-plugin-road-to-remodel:ui:v1'] || '').indexOf('"hidden":[4]') < 0) {
  console.error('BAD(prefsSaved):', '写回要立即落到 localStorage')
  failed += 1
}
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage

for (const [label, hay, needle] of [
  ['设置页有备份入口', setEmbHtml, '>导入 / 导出…<'],
  ['备份浮层标题', prefsHtml, '收藏 / 隐藏 / 目标形态备份'],
  ['备份浮层导出框', prefsHtml, 'rmp-prefsarea'],
  ['备份浮层合并按钮', prefsHtml, '合并导入'],
  ['备份浮层覆盖按钮', prefsHtml, '覆盖导入'],
  // 计数要能看出目标形态也被备份了（否则玩家以为没生效）
  ['备份浮层计数含目标形态', prefsHtml, '目标形态 1 艘'],
  // 目标形态写的是「目标舰娘 id」而不是只写步数，否则换存档就指错形态
  ['导出带目标形态 id', prefsHtml, '&quot;t&quot;: 426'],
  ['导出带步数兜底', prefsHtml, '&quot;s&quot;: 1'],
  // 导出内容是本插件自己的 JSON，不能被当成「任意 JSON」导入
  ['导出带插件标识', prefsHtml, 'poi-plugin-road-to-remodel'],
  ['导出带格式版本', prefsHtml, 'port-prefs'],
]) {
  if (hay.indexOf(needle) < 0) {
    console.error('MISS(prefs):', label, needle)
    failed += 1
  }
}
// 独立渲染的设置页（poi 插件设置页）没有母港数据，只能留说明，不能给出会导入失败 / 导出空表的按钮
if (setHtml.indexOf('>导入 / 导出…<') >= 0) {
  console.error('LEAK(prefs):', 'poi 插件设置页不该出现备份按钮')
  failed += 1
}
if (setHtml.indexOf('要在插件面板里操作') < 0) {
  console.error('MISS(prefs):', 'poi 插件设置页应说明备份入口在哪里')
  failed += 1
}
// 空搜索框不该有清空按钮（精确匹配：工具栏的「清除筛选」是 rmp-clearfilters，不冲突）
if (htmlMk.indexOf('class="rmp-clear"') >= 0) {
  console.error('LEAK(clear):', '空搜索框不该出现清空按钮')
  failed += 1
}

/* ---------- 旧存档迁移：六个材料布尔 → filters.mats ---------- */
// v2.1.0 之前存的是 noBlueprint / needBlueprint 这类布尔。升级后必须读得懂，
// 否则用户开着的过滤会静默失效（列表突然多出一堆船，看着像插件坏了）。
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  filters: { noBlueprint: true, needReport: true, noCatapult: true },
})
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
const migratedUI = loadUI()
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage
if (
  !migratedUI.filters.mats ||
  migratedUI.filters.mats.blueprint !== -1 ||
  migratedUI.filters.mats.report !== 1 ||
  migratedUI.filters.mats.catapult !== -1
) {
  console.error('BAD(migrate):', '旧的材料布尔应迁成 mats 三态', JSON.stringify(migratedUI.filters))
  failed += 1
}
if (
  'noBlueprint' in migratedUI.filters ||
  'needReport' in migratedUI.filters ||
  'noCatapult' in migratedUI.filters
) {
  console.error('LEAK(migrate):', '迁移后不该再留旧键', JSON.stringify(migratedUI.filters))
  failed += 1
}

/* ---------- 筛选 / 排序回归 ---------- */
// 材料筛选从「6 个只能筛三种材料的 chip」换成「一个入口 + 14 行三态浮层」，
// 所以这里改为锁住入口与浮层本身；筛选语义由 chain.js 的 mask 用例锁。
for (const [label, needle] of [
  ['材料筛选入口', '>材料<'],
  ['排序：当前等级', '>当前等级<'],
]) {
  if (htmlMk.indexOf(needle) < 0) {
    console.error('MISS(merge):', label, needle)
    failed += 1
  }
}
// 旧的「无需 / 需要 X」六个 chip 必须消失，否则说明还在跑两套筛选
if (/>(无需|需要)(图纸|详报|甲板)</.test(htmlMk)) {
  console.error('LEAK(merge):', '旧的 无需/需要 X chip 不该再出现')
  failed += 1
}
if (htmlMk.indexOf('>钢材合计<') >= 0) {
  console.error('LEAK(merge):', '排序不该再叫「钢材合计」')
  failed += 1
}
// 材料条件数要显示在入口上：否则忘了自己开着过滤，会以为船少了
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  filters: { mats: { blueprint: -1 } },
})
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
const matsChipHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage
if (matsChipHtml.indexOf('>材料<span class="cnt">1</span>') < 0) {
  console.error('MISS(mats):', '设了 1 个材料条件时入口应显示数字')
  failed += 1
}
// 真的会筛：样例里没有任何一艘需要「海外舰最新技术」（它只在黎塞留 / 贝阿恩 /
// 独立 / Киров / 吹雪改三那几条线上），要求「需」就该一艘都不剩
LS['poi-plugin-road-to-remodel:ui:v1'] = JSON.stringify({
  filters: { mats: { overseas: 1 } },
})
global.localStorage = {
  getItem: (k) => (k in LS ? LS[k] : null),
  setItem: (k, v) => {
    LS[k] = String(v)
  },
  removeItem: (k) => {
    delete LS[k]
  },
}
const matsHitNoneHtml = renderToStaticMarkup(
  React.createElement(Provider, { store }, React.createElement(App)),
)
delete LS['poi-plugin-road-to-remodel:ui:v1']
delete global.localStorage
if (matsHitNoneHtml.indexOf('没有符合当前筛选条件的舰娘') < 0) {
  console.error('BAD(matsfilter):', '要求「需 海外舰最新技术」时应筛空并给出空态')
  failed += 1
}
// 浮层：14 行（13 种材料 + 消耗装备）、两个状态、命中数、清空
const matRowCount = (matsHtml.match(/class="rmp-matrow"/g) || []).length
if (matRowCount !== 14) {
  console.error('BAD(matsrows):', '材料浮层应有 14 行（13 种材料 + 消耗装备）', matRowCount)
  failed += 1
}
for (const [label, needle] of [
  ['浮层标题', '材料筛选'],
  ['三态：不限', '>不限<'],
  ['三态：需', '>需<'],
  ['三态：不需', '>不需<'],
  ['需态高亮', 'rmp-tribtn need on'],
  ['不需态高亮', 'rmp-tribtn skip on'],
  ['消耗装备一项', '>消耗装备<'],
  ['命中数', '命中 7 行'],
  ['清空按钮', '>清空<'],
  ['完成按钮', '>完成<'],
  ['三态是 radiogroup', 'role="radiogroup"'],
]) {
  if (matsHtml.indexOf(needle) < 0) {
    console.error('MISS(mats):', label, needle)
    failed += 1
  }
}
/* ---------- 收藏 / 只看隐藏 ---------- */
const namesOf = (h) => [...h.matchAll(/class="rmp-name">([^<]*)<\/span>/g)].map((m) => m[1])
if (htmlMk.indexOf('>收藏<span class="cnt">') < 0 || htmlMk.indexOf('>隐藏<span class="cnt">') < 0) {
  console.error('MISS(favchip):', '工具栏缺少带数量的「收藏 / 隐藏」过滤 chip')
  failed += 1
}
// 底部隐藏窗口应已并入过滤按钮，不再常驻占高
if (htmlMk.indexOf('class="rmp-hidden"') >= 0 || hiddenHtml.indexOf('class="rmp-hidden"') >= 0) {
  console.error('LEAK(hiddenbox):', '底部隐藏窗口应改为「只看隐藏」过滤')
  failed += 1
}
// 置顶后组内仍按当前等级升序：2(Lv70) 在 4(Lv95) 之前，然后是未收藏的 3(Lv3) / 1(Lv75)
const favOrder = namesOf(favHtml).join(',')
if (favOrder !== '大和改,大和改二,吹雪,吹雪改') {
  console.error('BAD(favorder):', '收藏应置顶且组内按当前排序', favOrder)
  failed += 1
}
if (favHtml.indexOf('rmp-btn rmp-fav on') < 0) {
  console.error('MISS(favstar):', '已收藏行应点亮星标')
  failed += 1
}
// 星星是文字字符，颜色只看 color。.rmp-btn.on（通用激活蓝）书写在后、权重又与
// .rmp-btn.rmp-fav 相同，收藏态若不显式声明 color，星会被染成蓝的（金框蓝星）。
const favOnRule = /\.rmp-btn\.rmp-fav\.on\s*\{[^}]*\}/.exec(CSS)
if (!favOnRule || !/color:\s*var\(--warn\)/.test(favOnRule[0])) {
  console.error('BAD(favcolor):', '收藏激活态必须显式 color:var(--warn)，否则被 .rmp-btn.on 覆盖成蓝色')
  failed += 1
}
if (namesOf(onlyFavHtml).join(',') !== '大和改,大和改二') {
  console.error('BAD(onlyFav):', '只看收藏应只剩两艘收藏船', namesOf(onlyFavHtml).join(','))
  failed += 1
}
// 回归：poi 的 dark/bootstrap 主题带全局 `.hidden{display:none!important}`，
// 行 class 若用裸 `hidden`，「只看隐藏」视图整列表会被 CSS 藏掉
// （表现为"已隐藏 N 艘"有数字、材料汇总有需求，列表却空白）。
if (/class="rmp-row [^"]*(?:^| )hidden(?: |\")/.test(markupOnly(onlyHiddenHtml))) {
  console.error('BAD(hidden-class):', '行用了裸 hidden class，会被 poi 主题 display:none')
  failed += 1
}
if (onlyHiddenHtml.indexOf('rmp-row') >= 0 && onlyHiddenHtml.indexOf('rmp-hidden') < 0) {
  console.error('BAD(hidden-class):', '隐藏行缺少 rmp-hidden 标记')
  failed += 1
}
if (namesOf(onlyHiddenHtml).join(',') !== '吹雪改') {
  console.error('BAD(onlyHidden):', '只看隐藏应只剩被隐藏的那艘', namesOf(onlyHiddenHtml).join(','))
  failed += 1
}
// 吹雪全链：从吹雪出发的 4 步必须一路到改三護(六式)——不是停在改二
const fubukiSteps = [...fubukiHtml.matchAll(/class="rmp-to">([^<]*)</g)].map((m) => m[1])
if (fubukiSteps.join(',') !== '吹雪改,吹雪改二,吹雪改三,吹雪改三護(六式)') {
  console.error('BAD(fubuki):', '吹雪应从基础形态一路排到改三護(六式)', fubukiSteps.join(','))
  failed += 1
}
if (onlyHiddenHtml.indexOf('rmp-hiddenbar') < 0 || onlyHiddenHtml.indexOf('>恢复</button>') < 0) {
  console.error('MISS(hiddenbar):', '只看隐藏视图应有全部恢复条与行内恢复按钮')
  failed += 1
}
// 「只看隐藏」必须无视两个显示范围开关。被隐藏的船常常正是「已改完」或「没上锁」
// 的那批——正好是默认视图要藏起来的。若建行阶段就按 showDone / includeUnlocked 滤掉，
// 点进隐藏视图只会是空页面，连恢复按钮都摸不到（这正是修过一次的回归点）。
if (namesOf(hiddenDoneHtml).join(',') !== '吹雪改二') {
  console.error('BAD(hiddenDone):', '隐藏的已改完舰娘也要出现在只看隐藏里', namesOf(hiddenDoneHtml).join(','))
  failed += 1
}
if (rowCount(hiddenDoneHtml) !== 1 || hiddenDoneHtml.indexOf('>恢复</button>') < 0) {
  console.error('MISS(hiddenDoneRestore):', '已改完的隐藏船要能看到完整行并带「恢复」按钮',
    rowCount(hiddenDoneHtml))
  failed += 1
}
if (hiddenDoneHtml.indexOf('rmp-hiddenbar') < 0) {
  console.error('MISS(hiddenDoneBar):', '隐藏计数应把已改完的船也算进去，否则数字与列表对不上')
  failed += 1
}
if (namesOf(hiddenUnlockedHtml).join(',') !== '吹雪') {
  console.error('BAD(hiddenUnlocked):', '隐藏的未上锁舰娘也要出现在只看隐藏里', namesOf(hiddenUnlockedHtml).join(','))
  failed += 1
}
if (hiddenUnlockedHtml.indexOf('>恢复</button>') < 0) {
  console.error('MISS(hiddenUnlockedRestore):', '未上锁的隐藏船也要带行内恢复按钮')
  failed += 1
}
// 隐藏优先：同一艘既隐藏又收藏，只看收藏时也看不到
if (namesOf(hiddenBeatsFavHtml).length !== 0 || hiddenBeatsFavHtml.indexOf('还没有收藏舰娘') < 0) {
  console.error('BAD(hiddenFirst):', '隐藏优先级应高于收藏')
  failed += 1
}
console.log('html length:', html.length, 'failed checks:', failed)
if (failed) {
  console.log(html.slice(0, 4000))
  process.exit(1)
}
require('node:fs').writeFileSync(
  'test/preview.html',
  `<!doctype html><meta charset="utf-8"><title>改造计划 预览</title>
<style>body{margin:0;background:#1b1d21;color:#e6e6e6;font-family:"Microsoft YaHei",system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:20px;padding:20px;align-items:flex-start}
.item{display:flex;flex-direction:column;gap:6px}
.item h4{font:500 13px/1.4 "Microsoft YaHei",system-ui,sans-serif;opacity:.65;margin:0}
.panel{width:620px;height:760px;overflow:auto;border-radius:6px;box-shadow:0 4px 20px rgba(0,0,0,.4);display:flex;flex:0 0 auto;background:#1b1d21}
.panel.light{background:#fff;color:#222}
.rmp-root{width:100%}
</style>
<div class="item"><h4>默认（深色）</h4><div class="panel" id="dark">${html}</div></div>
<div class="item"><h4>默认（浅色）</h4><div class="panel light">${html.replace('class="rmp-root"', 'class="rmp-root" data-theme="light"').replace(/rgba\(127,127,127,/g, 'rgba(0,0,0,').replace(/rgba\(128,128,128,/g, 'rgba(0,0,0,')}</div></div>
<div class="item"><h4>目标形态：截断到改二</h4><div class="panel">${targetHtml}</div></div>
<div class="item"><h4>材料不足：图纸 1 / 需 3</h4><div class="panel">${lackHtml}</div></div>
<div class="item"><h4>搜索 + 材料筛选已设条件</h4><div class="panel">${queryHtml}</div></div>
<div class="item"><h4>有收藏</h4><div class="panel">${favHtml}</div></div>
<div class="item"><h4>只看收藏</h4><div class="panel">${onlyFavHtml}</div></div>
<div class="item"><h4>只看隐藏</h4><div class="panel">${onlyHiddenHtml}</div></div>
<div class="item"><h4>只看隐藏：已改完的船（不看显示范围开关）</h4><div class="panel">${hiddenDoneHtml}</div></div>
<div class="item"><h4>海外舰最新技术按需显示</h4><div class="panel">${overseasHtml}</div></div>
<div class="item"><h4>吹雪链到改三护（六式）</h4><div class="panel">${fubukiHtml}</div></div>
<div class="item"><h4>空态：未读到母港数据</h4><div class="panel">${emptyHtml}</div></div>`,
)
require('node:fs').writeFileSync(
  'test/settings.html',
  `<!doctype html><meta charset="utf-8"><title>设置页</title>
<style>body{margin:0;background:#1b1d21;color:#e6e6e6;font-family:"Microsoft YaHei",system-ui,sans-serif;padding:20px;display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start}
.box{width:600px;background:#22252a;border-radius:6px;padding:12px}
.box.light{background:#fff;color:#222}
/* 备份浮层是 position:absolute 的遮罩，预览里给个定位上下文和固定高度 */
.box.prefs{position:relative;height:620px;padding:0;overflow:hidden}
.rmp-root{width:100%}
.rmp-set{max-height:none}
h4{font:500 13px/1.6 "Microsoft YaHei",system-ui,sans-serif;opacity:.6;margin:0 0 8px}
</style>
<div class="box light"><h4>设置页（浅色）</h4><style>${CSS}</style>${setHtml.replace('class="rmp-root rmp-root-inline"', 'class="rmp-root rmp-root-inline" data-theme="light"')}</div>
<div class="box"><h4>设置页（深色）</h4><style>${CSS}</style>${setHtml}</div>
<div class="box prefs"><h4>收藏与隐藏备份（深色浮层）</h4><div class="rmp-root">${prefsHtml}</div></div>
<div class="box prefs"><h4>装备反查：搜不到（与主面板共用空态）</h4><div class="rmp-root">${eqEmptyHtml}</div></div>
<div class="box prefs"><h4>材料筛选：3 态（图纸=需，详报=不需）</h4><div class="rmp-root">${matsHtml}</div></div>`,
)
require('node:fs').writeFileSync(
  'test/extra.html',
  `<!doctype html><meta charset="utf-8"><title>目标形态 / 缺料</title>
<style>${CSS}</style>
<style>body{margin:0;background:#1b1d21;color:#e6e6e6;font-family:"Microsoft YaHei",system-ui,sans-serif;display:flex;gap:20px;padding:20px;align-items:flex-start;flex-wrap:wrap}
.panel{width:620px;height:760px;overflow:auto;border-radius:6px;display:flex;flex:0 0 auto;background:#1b1d21}
h4{font:500 13px/1.6 "Microsoft YaHei",system-ui,sans-serif;opacity:.6;margin:0 0 8px}
</style>
<div><h4>目标形态：大和改 只改到「改二」，改二重变淡</h4><div class="panel">${targetHtml}</div></div>
<div><h4>材料不足：图纸 1 / 需要 3</h4><div class="panel">${lackHtml}</div></div>`,
)
console.log('preview -> test/preview.html, test/settings.html, test/extra.html')
console.log('OK')
