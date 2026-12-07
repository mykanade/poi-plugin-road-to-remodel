/* 回港改造提醒：触发时机、逐级到级、只看等级、只提示一次、全部编队、开关与文案 */
import assert from 'node:assert'

import {
  attachReadyNotify,
  collectReadyShips,
  formatNotify,
  handleResponse,
  nextTriggerState,
  readNotified,
  writeNotified,
} from '../src/readynotify'

/* 用 wiki 里没有的假 id，确保 stepOf 取游戏 master 的 api_afterlv，不受 wiki 覆盖 */
const $ships = {
  8801: { api_id: 8801, api_name: '测试丸', api_stype: 2, api_afterlv: 30, api_aftershipid: '8802', api_afterfuel: 100, api_afterbull: 100 },
  8802: { api_id: 8802, api_name: '测试丸改', api_stype: 2, api_afterlv: 60, api_aftershipid: '8803', api_afterfuel: 200, api_afterbull: 200 },
  8803: { api_id: 8803, api_name: '测试丸改二', api_stype: 2, api_afterlv: 0, api_aftershipid: '0' },
  8901: { api_id: 8901, api_name: '另一艘', api_stype: 3, api_afterlv: 25, api_aftershipid: '8902', api_afterfuel: 100, api_afterbull: 100 },
  8902: { api_id: 8902, api_name: '另一艘改', api_stype: 3, api_afterlv: 0, api_aftershipid: '0' },
}
const $upgrades = []

/** 母港实例：101 到级、102 没到级、103 已改完、104 收藏但不在编队、105 到级但没收藏 */
const ships = {
  101: { api_id: 101, api_ship_id: 8801, api_lv: 35 },
  102: { api_id: 102, api_ship_id: 8801, api_lv: 20 },
  103: { api_id: 103, api_ship_id: 8803, api_lv: 99 },
  104: { api_id: 104, api_ship_id: 8901, api_lv: 30 },
  105: { api_id: 105, api_ship_id: 8901, api_lv: 28 },
}
// 全部编队：一队 101/102，二队 103/105；104 不在任何编队
const fleets = [
  { api_ship: [101, 102, -1] },
  { api_ship: [103, 105, -1, -1, -1, -1] },
]
const favorites = [101, 102, 103, 104]

/* ---------- 触发时机 ---------- */
assert.deepStrictEqual(
  nextTriggerState('/kcsapi/api_port/port', { sortiePending: false, expeditionPending: false }),
  { check: false, state: { sortiePending: false, expeditionPending: false } },
  '开游戏首次加载的 port 不该触发',
)
const afterStart = nextTriggerState('/kcsapi/api_req_map/start', { sortiePending: false, expeditionPending: false })
assert.deepStrictEqual(afterStart.state, { sortiePending: true, expeditionPending: false })
const afterBack = nextTriggerState('/kcsapi/api_port/port', afterStart.state)
assert.strictEqual(afterBack.check, true, '出击后的 port 应触发')
assert.strictEqual(afterBack.state.sortiePending, false, '触发后清掉离港标记，避免重复')
assert.strictEqual(
  nextTriggerState('/kcsapi/api_port/port', afterBack.state).check,
  false,
  '同一次出击的第二次 port 不该再触发',
)

const afterExpStart = nextTriggerState('/kcsapi/api_mission/start', { sortiePending: false, expeditionPending: false })
assert.strictEqual(
  nextTriggerState('/kcsapi/api_get_member/mission', afterExpStart.state).check,
  true,
  '远征派出后的远征列表刷新算回港',
)
assert.strictEqual(
  nextTriggerState('/kcsapi/api_mission/return_list', { expeditionPending: true }).check,
  true,
  '领取远征也触发（poi 重启后没有 start 标记时靠它兜底）',
)
assert.strictEqual(
  nextTriggerState('/kcsapi/api_mission/return_list', { expeditionPending: false }).check,
  false,
  '没派过远征时领取列表不该触发',
)

/* ---------- 只看等级 / 只收藏 / 全部编队 / 只提示一次 ---------- */
const snap = () => ({ ships, fleets, $ships, $upgrades, favorites })
const first = collectReadyShips({ ...snap(), notified: [] })
assert.deepStrictEqual(first.map((x) => x.id), [101], '只有 101 收藏 + 在编队 + 等级够')
assert.strictEqual(first[0].key, '101:8802', '去重键 = 实例 id : 目标形态 id')
assert.strictEqual(first[0].level, 30, '记录的等级是改造要求，不是当前等级')
assert.strictEqual(first[0].now, 35)
assert.strictEqual(
  collectReadyShips({ ...snap(), notified: ['101:8802'] }).length,
  0,
  '已提示过的船不再提示',
)
// 材料缺失不影响判断：给 101 加上巨额材料需求也照样提示（只看等级）
const withNeedyWiki = {
  ...snap(),
  notified: [],
  $upgrades: [{ api_current_ship_id: 8801, api_id: 8802, api_drawing_count: 99, api_report_count: 99, api_upgrade_level: 30 }],
}
assert.deepStrictEqual(collectReadyShips(withNeedyWiki).map((x) => x.id), [101], '材料再多也只看等级')
// 第二舰队的船一样会被检查
assert.deepStrictEqual(
  collectReadyShips({
    ships: { ...ships, 103: { api_id: 103, api_ship_id: 8801, api_lv: 40 } },
    fleets,
    $ships,
    $upgrades,
    favorites,
    notified: [],
  }).map((x) => x.id),
  [101, 103],
  '全部编队：二队的船也要检查',
)

/* ---------- 逐级到级：不改船也能收到后续形态的提醒 ---------- */
// 101 一直在 8801（没改成 8802），但已经练到 65 级：改（Lv.30）与改二（Lv.60）各一条
const highLv = { ...ships, 101: { api_id: 101, api_ship_id: 8801, api_lv: 65 } }
const stepped = collectReadyShips({ ...snap(), ships: highLv, notified: [] })
assert.deepStrictEqual(
  stepped.filter((x) => x.id === 101).map((x) => x.key),
  ['101:8802', '101:8803'],
  '一直不改、直接练到改二等级：改与改二都要各提示一次',
)
assert.deepStrictEqual(
  stepped.filter((x) => x.id === 101).map((x) => x.toName),
  ['测试丸改', '测试丸改二'],
  '两条提醒分别指向改与改二',
)
assert.deepStrictEqual(stepped.filter((x) => x.id === 101).map((x) => x.level), [30, 60])
// 只提示过「改」：再回港仍要提示「改二」
assert.deepStrictEqual(
  collectReadyShips({ ...snap(), ships: highLv, notified: ['101:8802'] })
    .filter((x) => x.id === 101)
    .map((x) => x.key),
  ['101:8803'],
  '改提示过不影响改二再提示一次',
)
// 两个形态都提示过：彻底安静
assert.deepStrictEqual(
  collectReadyShips({ ...snap(), ships: highLv, notified: ['101:8802', '101:8803'] })
    .filter((x) => x.id === 101)
    .map((x) => x.key),
  [],
  '同一形态不重复提示',
)
// 只到改的等级（45 级）：只提示改，不能提前剧透改二
assert.deepStrictEqual(
  collectReadyShips({
    ...snap(),
    ships: { ...ships, 101: { api_id: 101, api_ship_id: 8801, api_lv: 45 } },
    notified: [],
  })
    .filter((x) => x.id === 101)
    .map((x) => x.key),
  ['101:8802'],
  '没到改二的等级就不提示改二',
)

/* ---------- 通知与去重落盘 ---------- */
const makeStorage = () => {
  const storage = new Map()
  return {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, v),
  }
}
const isolated = makeStorage()
writeNotified(['101:8802'], isolated)
assert.deepStrictEqual(readNotified(isolated), ['101:8802'])

const fakeStorage = makeStorage()
const messages = []
let state = { sortiePending: false, expeditionPending: false }
state = handleResponse({ path: '/kcsapi/api_req_map/start' }, {
  trigger: state,
  snapshot: snap,
  settings: { lang: 'zh-CN', notifyReady: true },
  readNotified: () => [],
  saveNotified: (keys) => writeNotified(keys, fakeStorage),
  notify: (msg) => messages.push(msg),
})
assert.strictEqual(messages.length, 0, '出击开始不提示')
state = handleResponse({ path: '/kcsapi/api_port/port' }, {
  trigger: state,
  snapshot: snap,
  settings: { lang: 'zh-CN', notifyReady: true },
  readNotified: () => readNotified(fakeStorage),
  saveNotified: (keys) => writeNotified(keys, fakeStorage),
  notify: (msg) => messages.push(msg),
})
assert.strictEqual(messages.length, 1, '回港提示一次')
assert.ok(messages[0].includes('测试丸 → 测试丸改'), `通知正文应含舰名与形态：${messages[0]}`)
assert.deepStrictEqual(readNotified(fakeStorage), ['101:8802'], '提示后写入去重键')

// 关掉开关：不再提示，也不推进状态到「已通知」
const offMsgs = []
handleResponse({ path: '/kcsapi/api_mission/start' }, {
  trigger: { sortiePending: false, expeditionPending: false },
  snapshot: snap,
  settings: { lang: 'zh-CN', notifyReady: false },
  readNotified: () => [],
  notify: (m) => offMsgs.push(m),
})
assert.strictEqual(
  handleResponse({ path: '/kcsapi/api_mission/return_list' }, {
    trigger: { sortiePending: false, expeditionPending: true },
    snapshot: snap,
    settings: { lang: 'zh-CN', notifyReady: false },
    readNotified: () => [],
    notify: (m) => offMsgs.push(m),
  }).expeditionPending,
  false,
)
assert.strictEqual(offMsgs.length, 0, '开关关掉时不发通知')

// 文案：多艘船 / 同一艘船的多个形态都用分号连接
const text = formatNotify([
  { name: 'A', toName: 'A改', level: 30 },
  { name: 'A', toName: 'A改二', level: 60 },
  { name: 'B', toName: 'B改二', level: 60 },
])
assert.ok(
  text.includes('A → A改（Lv.30）') && text.includes('A → A改二（Lv.60）') && text.includes('B → B改二'),
  '文案列出所有达标的船与形态',
)

// 端到端：65 级没改船也能一条通知里列出两级，并写入两个去重键
const jumpStorage = makeStorage()
const jumpMsgs = []
let jumpState = { sortiePending: false, expeditionPending: false }
const jumpCtx = {
  trigger: jumpState,
  snapshot: () => ({ ...snap(), ships: highLv }),
  settings: { lang: 'zh-CN', notifyReady: true },
  readNotified: () => readNotified(jumpStorage),
  saveNotified: (keys) => writeNotified(keys, jumpStorage),
  notify: (msg) => jumpMsgs.push(msg),
}
jumpState = handleResponse({ path: '/kcsapi/api_req_map/start' }, jumpCtx)
jumpCtx.trigger = jumpState
jumpState = handleResponse({ path: '/kcsapi/api_port/port' }, jumpCtx)
assert.strictEqual(jumpMsgs.length, 1, '一次回港合成一条桌面通知')
assert.ok(jumpMsgs[0].includes('测试丸 → 测试丸改（Lv.30）'), '通知含改')
assert.ok(jumpMsgs[0].includes('测试丸 → 测试丸改二（Lv.60）'), '通知含改二')
assert.deepStrictEqual(readNotified(jumpStorage).sort(), ['101:8802', '101:8803'], '两个形态各自落盘去重键')

/* ---------- 通知失败仍写去重（P3 回归） ---------- */
const errStorage = makeStorage()
const errMsgs = []
let errState = { sortiePending: false, expeditionPending: false }
const errCtx = {
  trigger: errState,
  snapshot: snap,
  settings: { lang: 'zh-CN', notifyReady: true },
  readNotified: () => readNotified(errStorage),
  saveNotified: (keys) => writeNotified(keys, errStorage),
  notify: () => { throw new Error('notify unavailable') },
}
errState = handleResponse({ path: '/kcsapi/api_req_map/start' }, errCtx)
errCtx.trigger = errState
handleResponse({ path: '/kcsapi/api_port/port' }, errCtx)
assert.strictEqual(errMsgs.length, 0)
assert.deepStrictEqual(readNotified(errStorage), ['101:8802'], '通知抛错也要落盘去重键，避免下次回港重复弹')

/* ---------- attachReadyNotify：绑定、卸载、结束状态只通知一次（P5 回归） ---------- */
let listener = null
const attachedMsgs = []
const attachStorage = makeStorage()
const detach = attachReadyNotify({
  addEventListener: (fn) => { listener = fn },
  removeEventListener: () => { listener = null },
  snapshot: snap,
  settings: () => ({ lang: 'zh-CN', notifyReady: true }),
  storage: attachStorage,
  notify: (m) => attachedMsgs.push(m),
})
assert.strictEqual(typeof listener, 'function', 'attach 后应有事件监听器')
listener({ detail: { path: '/kcsapi/api_req_map/start' } })
assert.strictEqual(attachedMsgs.length, 0)
listener({ detail: { path: '/kcsapi/api_port/port' } })
assert.strictEqual(attachedMsgs.length, 1, '回港经 attachReadyNotify 发一次通知')
listener({ detail: { path: '/kcsapi/api_port/port' } })
assert.strictEqual(attachedMsgs.length, 1, '同一次出击的重复 port 不再通知')
detach()
assert.strictEqual(listener, null, '卸载后监听器被移除')

console.log('readynotify tests OK')
