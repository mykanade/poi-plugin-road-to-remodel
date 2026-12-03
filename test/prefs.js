/* 母港偏好备份的逻辑测试：导出格式、换存档后的匹配、目标形态定位、坏数据、合并覆盖 */
import assert from 'node:assert'

import { buildPrefs, matchPrefs, mergePrefs, readPrefsJSON, replacePrefs } from '../src/prefs'

/** 当前母港：4 艘（吹雪 20 级、大和改 70 / 90 级的多号机、金剛改二） */
const instances = [
  { key: 101, masterId: 9, name: '吹雪', level: 20 },
  { key: 102, masterId: 136, name: '大和改', level: 70 },
  { key: 103, masterId: 136, name: '大和改', level: 90 },
  { key: 104, masterId: 149, name: '金剛改二', level: 92 },
]

/** 改造链（只给「每步的目标形态 id」，和 app.jsx 传给备份浮层的形状一致） */
const CHAINS = {
  9: [201, 426], // 吹雪 → 吹雪改 → 吹雪改二
  201: [426], // 吹雪改 → 吹雪改二
  136: [911, 916], // 大和改 → 大和改二 → 大和改二重
  911: [916],
  149: [150],
}
const chainOf = (masterId) => CHAINS[masterId] || []

/* ---------- 导出：合并同一艘船的三个标记，失效 id 只报数 ---------- */
const built = buildPrefs(
  {
    favorites: [101, 103, 999],
    hidden: [103, 104],
    targets: { 101: 2, 102: 1, 103: 2, 999: 1 },
  },
  instances,
  chainOf,
)
const ships = built.data.ships
assert.strictEqual(built.data.plugin, 'poi-plugin-road-to-remodel')
assert.strictEqual(built.data.kind, 'port-prefs')
assert.strictEqual(built.data.v, 2)
assert.strictEqual(ships.length, 4, '101 / 102 / 103 / 104 四条，999 是失效记录')
assert.deepStrictEqual(built.stale, { favorites: 1, hidden: 0, targets: 1 })

const s101 = ships.find((x) => x.i === 101)
assert.strictEqual(s101.f, 1)
assert.strictEqual(s101.t, 426, '吹雪第 2 步的目标是吹雪改二')
assert.strictEqual(s101.s, 2)
const s103 = ships.find((x) => x.i === 103)
assert.deepStrictEqual(
  s103,
  { i: 103, m: 136, n: '大和改', lv: 90, f: 1, h: 1, t: 916, s: 2 },
  '既收藏又隐藏又设了目标，仍只占一条',
)
// 只设了目标、既没收藏也没隐藏的船也必须出现在备份里
const s102 = ships.find((x) => x.i === 102)
assert.deepStrictEqual(s102, { i: 102, m: 136, n: '大和改', lv: 70, f: 0, h: 0, t: 911, s: 1 })
// 没设目标的船不该白写 s / t 两个键
const s104 = ships.find((x) => x.i === 104)
assert.deepStrictEqual(s104, { i: 104, m: 149, n: '金剛改二', lv: 92, f: 0, h: 1 })

/* ---------- 同一存档：按实例 id 精确命中 ---------- */
const text = JSON.stringify(built.data)
const parsed = readPrefsJSON(text)
assert.ok(parsed.data, '导出的 JSON 应能读回')
const same = matchPrefs(parsed.data, instances, chainOf)
assert.deepStrictEqual(same.favorites.sort(), [101, 103])
assert.deepStrictEqual(same.hidden.sort(), [103, 104])
assert.deepStrictEqual(same.targets, { 101: 2, 102: 1, 103: 2 })
assert.deepStrictEqual(same.dropped, [])
assert.strictEqual(same.exact, 4, '四条都靠实例 id 命中')
assert.strictEqual(same.fuzzy, 0)
assert.deepStrictEqual(same.missing, [])

/* ---------- 换存档：实例 id 全变，按图鉴 id 找 ---------- */
const otherSave = [
  { key: 501, masterId: 9, name: '吹雪', level: 1 },
  { key: 502, masterId: 136, name: '大和改', level: 88 },
  { key: 503, masterId: 149, name: '金剛改二', level: 99 },
]
const moved = matchPrefs(parsed.data, otherSave, chainOf)
assert.deepStrictEqual(moved.favorites.sort(), [501, 502], '吹雪 + 大和改（等级 88 更接近 90）')
assert.deepStrictEqual(moved.hidden.sort(), [502, 503])
assert.strictEqual(moved.exact, 0)
assert.strictEqual(moved.fuzzy, 4)
assert.deepStrictEqual(
  moved.targets,
  { 501: 2, 502: 2 },
  '目标形态在同一形态上按「第几步」重算：吹雪改二仍第 2 步，大和改二重仍是第 2 步',
)

/* ---------- 多号机：取等级最接近导出版本的那艘，而不是第一艘 ---------- */
const twoCopies = [
  { key: 601, masterId: 136, name: '大和改', level: 30 },
  { key: 602, masterId: 136, name: '大和改', level: 91 },
]
const pick = matchPrefs({ ships: [{ m: 136, n: '大和改', lv: 90, f: 1, h: 0 }] }, twoCopies)
assert.deepStrictEqual(pick.favorites, [602], '应挑 91 级那艘，不是第一艘')

/* ---------- 目标形态：认「哪个形态」，不认导出时的步数 ---------- */
// 导出时这艘船在吹雪改（第 1 步 → 吹雪改二），导入时它已经在别的形态上：
// 只要链里还有那个目标，就应定位到它现在所在形态的第几步
const targetOnly = readPrefsJSON(
  JSON.stringify({
    plugin: 'poi-plugin-road-to-remodel',
    kind: 'port-prefs',
    v: 2,
    ships: [{ i: 1, m: 201, n: '吹雪改', lv: 80, f: 0, h: 0, t: 426, s: 1 }],
  }),
).data
const relocated = matchPrefs(targetOnly, [{ key: 1, masterId: 201, name: '吹雪改', level: 80 }], chainOf)
assert.deepStrictEqual(relocated.targets, { 1: 1 }, '吹雪改 → 吹雪改二是第 1 步')

// 已经在目标形态上：目标无意义，既不算导入也不算失效
const already = matchPrefs(targetOnly, [{ key: 1, masterId: 426, name: '吹雪改二', level: 99 }], chainOf)
assert.deepStrictEqual(already.targets, {})
assert.deepStrictEqual(already.dropped, [])
assert.strictEqual(already.matched, 1, '船找到了，只是没东西可还原——界面要能区分这种和「一艘没找到」')

// 链里没有那个目标（改过 / 回改 / 数据太旧）：丢掉并报出来，绝不拿步数乱指
const droppedData = {
  ships: [{ i: 1, m: 9, n: '吹雪', lv: 80, f: 0, h: 0, t: 999, s: 2 }],
}
const dropped = matchPrefs(droppedData, [{ key: 1, masterId: 9, name: '吹雪', level: 80 }], chainOf)
assert.deepStrictEqual(dropped.targets, {})
assert.deepStrictEqual(dropped.dropped, ['吹雪'])

// 导出时链还没算出来（母港数据没到齐）→ 只留步数，导入端按步数兜底并截到链尾
const noChainExport = buildPrefs({ targets: { 101: 5 } }, instances)
const s = noChainExport.data.ships.find((x) => x.i === 101)
assert.strictEqual(s.s, 5)
assert.strictEqual(s.t, undefined, '算不出目标形态时不能瞎写一个')
const byStep = matchPrefs(readPrefsJSON(JSON.stringify(noChainExport.data)).data, instances, chainOf)
assert.deepStrictEqual(byStep.targets, { 101: 2 }, '步数超出链长时截到链尾（吹雪只有 2 步）')

/* ---------- 老格式（v1，只有收藏与隐藏）仍然能导入 ---------- */
const v1 = readPrefsJSON(
  JSON.stringify({
    plugin: 'poi-plugin-road-to-remodel',
    kind: 'favorites-and-hidden',
    v: 1,
    ships: [{ m: 9, n: '吹雪', lv: 20, f: 1, h: 0 }],
  }),
)
assert.ok(v1.data, '不能把老备份当外来文件')
const v1hit = matchPrefs(v1.data, instances, chainOf)
assert.deepStrictEqual(v1hit.favorites, [101])
assert.deepStrictEqual(v1hit.targets, {})

/* ---------- 改名前的 plugin 字段（旧 id）仍然认 ---------- */
// v2.2.0 把插件 id 从 poi-plugin-remodel-planner 改成 poi-plugin-road-to-remodel，
// 改名之前导出的备份不能被判成「不是本插件的文件」
const oldId = readPrefsJSON(
  JSON.stringify({
    plugin: 'poi-plugin-remodel-planner',
    kind: 'port-prefs',
    v: 2,
    ships: [{ i: 101, m: 201, n: '吹雪改', lv: 80, f: 1, h: 0, t: 426, s: 2 }],
  }),
)
assert.ok(oldId.data, '改名前的备份要能读进来')
const oldHit = matchPrefs(oldId.data, instances, chainOf)
assert.deepStrictEqual(oldHit.favorites, [101])
assert.deepStrictEqual(oldHit.targets, { 101: 2 })

/* ---------- 找不到的舰娘进 missing，不静默丢掉 ---------- */
const gone = matchPrefs(
  { ships: [{ m: 136, n: '大和改', lv: 90, f: 1 }, { m: 999, n: '不存在', f: 1 }] },
  [{ key: 701, masterId: 9, name: '吹雪', level: 5 }],
)
assert.deepStrictEqual(gone.missing.sort(), ['不存在', '大和改'])
assert.deepStrictEqual(gone.hidden, [])

/* ---------- 坏数据：每种错误给不同的码，界面才能说清楚 ---------- */
assert.strictEqual(readPrefsJSON('not json').error, 'invalid')
assert.strictEqual(readPrefsJSON('[]').error, 'invalid')
assert.strictEqual(readPrefsJSON('{"plugin":"other","kind":"x"}').error, 'foreign')
assert.strictEqual(
  readPrefsJSON(JSON.stringify({ plugin: 'poi-plugin-road-to-remodel', kind: 'x', v: 1, ships: [] })).error,
  'foreign',
  'kind 不认识就是别人的文件',
)
assert.strictEqual(
  readPrefsJSON(JSON.stringify({ plugin: 'poi-plugin-road-to-remodel', kind: 'port-prefs', v: 99, ships: [] })).error,
  'newer',
)
assert.strictEqual(
  readPrefsJSON(
    JSON.stringify({ plugin: 'poi-plugin-road-to-remodel', kind: 'port-prefs', v: 2, ships: [{ m: 9, f: 0, h: 0 }] }),
  ).error,
  'empty',
  '没有 f / h / t / s 的记录等于空文件',
)
assert.strictEqual(
  readPrefsJSON(
    JSON.stringify({ plugin: 'poi-plugin-road-to-remodel', kind: 'port-prefs', v: 2, ships: [{ m: 9, t: 426 }] }),
  ).error,
  undefined,
  '只设了目标形态的记录也是有效记录',
)

/* ---------- 合并 / 覆盖 ---------- */
assert.deepStrictEqual(
  mergePrefs(
    { hidden: [1, 2], favorites: [3], targets: { 5: 2 } },
    { hidden: [2, 4], favorites: [3, 5], targets: { 5: 1, 6: 2 } },
  ),
  { hidden: [1, 2, 4], favorites: [3, 5], targets: { 5: 2, 6: 2 } },
  '合并是并集且去重；目标形态保留本地已设的，只补新的',
)
assert.deepStrictEqual(
  replacePrefs({ hidden: ['7', 7], favorites: [8], targets: { 5: '1', 6: 0 } }),
  { hidden: [7], favorites: [8], targets: { 5: 1 } },
  '覆盖去重、把字符串 id 归一成数字，步数 0 的目标直接丢掉',
)
assert.deepStrictEqual(
  replacePrefs({ hidden: [], favorites: [] }),
  { hidden: [], favorites: [], targets: {} },
  '文件里没写目标形态 = 恢复整条链',
)

console.log('prefs tests OK')
