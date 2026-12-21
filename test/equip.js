/* 装备反查：中文 / 日文 / 编号三种搜索，以及「来源」的排序与回改过滤 */
import assert from 'node:assert'

import {
  equipCN,
  equipSourceTotal,
  equipSources,
  lookupEquip,
  ownedLevels,
  searchEquip,
} from '../src/equips'
import { formDepths } from '../src/util'
import REWARDS from '../src/data/rewards.json'
import FULL from './ships-full.json'

/* ---------- 1. 名字与编号 ---------- */

const name36 = equipCN(36)
assert.ok(
  name36 === '九一式穿甲弹' || name36 === '九一式彻甲弹',
  '36 号的中文名应来自中文 wiki（中文 wiki 用过「穿甲弹 / 彻甲弹」两种写法）：' + name36,
)
assert.strictEqual(equipCN(99999), '', '没收录的编号返回空串，不能抛错')

assert.strictEqual(searchEquip('九一')[0].id, 36, '中文前缀应命中九一式')
assert.ok(searchEquip('甲弹').some((e) => e.id === 36), '中文包含匹配')
assert.ok(searchEquip(name36).some((e) => e.id === 36), '用当前中文全名应命中自身')

// 汉字数字折叠：搜 91 也要能找到「九一式」
assert.ok(searchEquip('91').some((e) => e.id === 36), '91 → 九一')
assert.ok(searchEquip('91式').some((e) => e.id === 36), '91式 → 九一式')

// 日文名（游戏内名称）
assert.ok(searchEquip('徹甲').some((e) => e.id === 36), '日文名也要能搜')
// 旧字形压简体：玩家打「彻甲」，装备名写的是「徹甲弾」
assert.ok(searchEquip('彻甲').some((e) => e.id === 36), '简体输入要能命中日文旧字形')
assert.ok(searchEquip('舰战').some((e) => e.id === 20), '舰战 → 艦戦')
assert.ok(searchEquip('連装炮').some((e) => e.id === 2), '繁体输入也要能命中')

// 全角 / 大小写归一
assert.ok(searchEquip('１２.７ｃｍ').some((e) => e.id === 2), '全角字符要能归一')
assert.ok(searchEquip('12.7CM').some((e) => e.id === 2), '大小写不敏感')

// 编号：必须带 #，纯数字不当编号（否则搜「91」会被编号 91 的装备抢走）
assert.strictEqual(searchEquip('#36')[0].id, 36, '#编号')
assert.strictEqual(searchEquip('#91')[0].id, 91, '#编号 91 命中 12.7cm连装高角炮')
assert.ok(!searchEquip('36').some((e) => e.id === 36), '纯数字 36 不该命中编号 36')
assert.ok(!searchEquip('91').some((e) => e.id === 91), '纯数字 91 不该命中编号 91')
// 搜「91」要的是名字里的九一式：穿甲弹 + 高射装置，而不是编号 91
assert.ok(searchEquip('91').some((e) => e.id === 36), '91 → 九一式穿甲弹')
assert.ok(searchEquip('91').some((e) => e.id === 120), '91 → 91式高射装置')

// 空查询不出候选，交给面板显示提示
assert.deepStrictEqual(searchEquip(''), [])
assert.deepStrictEqual(searchEquip('   '), [])
assert.deepStrictEqual(searchEquip('这装备不存在'), [])

// 三式弹 / 三式弹改 / 三式弹改二：短名不能把长名挤到后面
const san = searchEquip('三式弹')
assert.deepStrictEqual(
  san.slice(0, 3).map((e) => e.id),
  [35, 317, 483],
  '同分时短名在前，且改 / 改二跟在后面',
)

/* ---------- 2. 来源：谁改完给这件 ---------- */

// 25mm三连装机枪（40）：島風 → 島風改、武蔵 → 武蔵改
const $ships = {
  50: { api_id: 50, api_name: '島風', api_afterlv: 20, api_aftershipid: '229' },
  229: { api_id: 229, api_name: '島風改', api_aftershipid: '0' },
  143: { api_id: 143, api_name: '武蔵', api_afterlv: 40, api_aftershipid: '148' },
  148: { api_id: 148, api_name: '武蔵改', api_aftershipid: '0' },
}

const plain = equipSources(40, $ships, null, {})
assert.strictEqual(plain.length, 2, '两舰都应列为来源：' + JSON.stringify(plain.map((s) => s.fromName)))
assert.deepStrictEqual(plain.map((s) => s.fromId), [50, 143], '都没这艘船时按需求等级升序')
assert.deepStrictEqual(plain.map((s) => s.status), [2, 2])
assert.strictEqual(plain[0].level, 20, '等级来自改造前形态的 api_afterlv')
assert.strictEqual(plain[0].toName, '島風改')

// 有船但差 5 级：排在「没有这艘船」之前
const short = equipSources(40, $ships, null, { 50: 15 })
assert.strictEqual(short[0].fromId, 50)
assert.strictEqual(short[0].status, 1)
assert.strictEqual(short[0].gap, 5)
assert.strictEqual(short[0].ownedLevel, 15)
assert.strictEqual(short[1].status, 2)

// 等级够了：排最前，gap 归零
const ready = equipSources(40, $ships, null, { 50: 25, 143: 45 })
assert.deepStrictEqual(ready.map((s) => s.status), [0, 0])
assert.deepStrictEqual(ready.map((s) => s.gap), [0, 0])

// 母港同一条改造线有多份：取最高级
assert.deepStrictEqual(
  ownedLevels({
    '-1': { api_ship_id: 50, api_lv: 10 },
    '-2': { api_ship_id: 50, api_lv: 33 },
    '-3': { api_ship_id: 143, api_lv: 5 },
  }),
  { 50: 33, 143: 5 },
)

/* ---------- 3. 真实母港主表 ---------- */

const depth = formDepths(FULL)
// 夹具只收了 867 个形态（游戏里约 1800），目标形态不在夹具里的奖励自然建不出来源，
// 所以这里只要求「绝大多数」建得出来
const total = equipSourceTotal(FULL, null)
assert.ok(total > 200, '真实主表里应有 200 件以上装备能靠改造拿到，实际 ' + total)

const real = equipSources(40, FULL, null, {})
assert.ok(real.some((s) => s.fromId === 50 && s.toId === 229), '島風 → 島風改 应在真实数据里')
assert.ok(
  real.every((s) => (depth[s.toId] || 0) > (depth[s.fromId] || 0)),
  '来源只能是进阶方向：回改（改二重 → 改二）不算',
)

// 找一条真正的回改边（改二重 → 改二这种），确认它没被当成来源
let backEdge = null
for (const k in FULL) {
  const s = FULL[k]
  const to = Number(s.api_aftershipid) || 0
  if (!to || !FULL[to]) continue
  if ((depth[to] || 0) <= (depth[s.api_id] || 0)) {
    backEdge = { from: s.api_id, to }
    break
  }
}
assert.ok(backEdge, '夹具里应该存在回改边（否则这条断言形同虚设）')
const backEquips = (REWARDS[backEdge.to] && REWARDS[backEdge.to].i) || []
if (backEquips.length) {
  for (const id of backEquips) {
    const list = equipSources(id, FULL, null, {})
    assert.ok(
      !list.some((s) => s.fromId === backEdge.from && s.toId === backEdge.to),
      '回改边 ' + backEdge.from + ' → ' + backEdge.to + ' 不能出现在装备 ' + id + ' 的来源里',
    )
  }
}

/* ---------- 4. 面板入口：有来源的排前面 ---------- */

const hits = lookupEquip('连装机枪', { $ships: FULL, owned: {} }, 10)
assert.ok(hits.length > 0, '「连装机枪」应有候选')
assert.ok(hits[0].sources.length > 0, '有改造来源的要排在最前')
let seenNoSrc = false
for (const h of hits) {
  if (!h.sources.length) seenNoSrc = true
  else assert.ok(!seenNoSrc, '有来源的不能排在没来源的后面')
}
assert.ok(hits[0].cn.indexOf('连装机枪') >= 0, '首条应是名字命中的那件')
