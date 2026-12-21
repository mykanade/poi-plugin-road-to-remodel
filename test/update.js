/* 运行时数据层与在线更新：校验、缓存回退、版本失效、下载失败不改现有数据 */
import assert from 'node:assert'

import {
  DATA_SCHEMA,
  MAX_BUNDLE_CHARS,
  clearCache,
  dataSource,
  dataVersion,
  getData,
  reloadCache,
  saveBundle,
  subscribeData,
  validateBundle,
} from '../src/dataset'
import { DATA_URLS, runDataUpdate, updateStatusText } from '../src/dataupdate'
import { equipCN, equipSources, searchEquip } from '../src/equips'
import { DATA_CACHE_KEY } from '../src/id'
import { stepOf, wikiDataMeta } from '../src/util'

/* 假 localStorage + 只收 storage 事件的假 window。
   放到最后运行，不影响其他测试；dataset 模块只在首次取数据时才碰 localStorage。 */
const mem = new Map()
global.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => {
    mem.set(k, String(v))
  },
  removeItem: (k) => {
    mem.delete(k)
  },
  clear: () => {
    mem.clear()
  },
}
const storageHandlers = []
global.window = {
  addEventListener: (type, fn) => {
    if (type === 'storage') storageHandlers.push(fn)
  },
}

const clone = (v) => JSON.parse(JSON.stringify(v))

clearCache()
const BASE = clone(getData())
const BASE_FETCHED = BASE.remodelwiki._meta.fetched

/* 测试包的时间戳必须晚于内置数据的 fetched——CI 刚刷完数据时内置 fetched 就是
   「刚刚」，写死 2026-12 的日期会变成比内置旧、被判 latest。所以统一相对内置时间往后推。 */
const DAY_MS = 86400000
function afterBase(days) {
  return new Date(Date.parse(BASE_FETCHED) + days * DAY_MS).toISOString().replace(/\.\d{3}Z$/, 'Z')
}
const T1 = afterBase(1)
const T2 = afterBase(2)
const T3 = afterBase(3)
const T4 = afterBase(4)

function makeBundle(mutate, fetched = T1, builtAt = T1) {
  const tables = clone(BASE)
  const bundle = { schema: DATA_SCHEMA, builtAt, tables }
  tables.remodelwiki._meta.fetched = fetched
  tables.remodelwiki._meta.entries = Object.keys(tables.remodelwiki.ships).length
  if (mutate) mutate(bundle)
  return bundle
}

function addTestShip(bundle) {
  const rw = bundle.tables.remodelwiki
  rw.ships['7777'] = { fromId: 7777, toId: 8888, level: 99, steel: 123, ammo: 456 }
  rw._meta.entries = Object.keys(rw.ships).length
  bundle.tables.equipcn.n['999999'] = '测试装备'
  bundle.tables.names.eq['999999'] = 'テスト装備'
  bundle.tables.rewards['8888'] = { i: [999999] }
}

function reset() {
  mem.clear()
  clearCache()
}

/* ---------------- 1. 校验函数 ---------------- */

assert.strictEqual(validateBundle(makeBundle()).ok, true, '合法数据包应通过')

const reject = (label, mutate, fetched, builtAt) => {
  const b = makeBundle(mutate, fetched, builtAt)
  const r = validateBundle(b)
  assert.strictEqual(r.ok, false, label + ' 应被拒绝')
  assert.ok(r.errors.length > 0, label + ' 应给出错误信息')
}

reject('schema 不符', (b) => (b.schema = 2))
reject('builtAt 无效', null, undefined, 'not-a-time')
reject('缺表', (b) => delete b.tables.devtorch)
reject('ships 条数过少', (b) => {
  const rw = b.tables.remodelwiki
  const keys = Object.keys(rw.ships).slice(0, 10)
  const ships = {}
  for (const k of keys) ships[k] = rw.ships[k]
  rw.ships = ships
  rw._meta.entries = 10
}, T1)
reject('entries 与条数不一致', (b) => (b.tables.remodelwiki._meta.entries = 1))
reject('行字段越界', (b) => {
  b.tables.remodelwiki.ships[Object.keys(b.tables.remodelwiki.ships)[0]].steel = -1
})
reject('行等级非整数', (b) => {
  b.tables.remodelwiki.ships[Object.keys(b.tables.remodelwiki.ships)[0]].level = 'x'
})
reject('rewards 过少', (b) => {
  const keys = Object.keys(b.tables.rewards).slice(0, 5)
  const out = {}
  for (const k of keys) out[k] = b.tables.rewards[k]
  b.tables.rewards = out
})
reject('rewards 条目结构错', (b) => {
  const k = Object.keys(b.tables.rewards)[0]
  b.tables.rewards[k] = { i: ['x'] }
})
reject('equipcn 过少', (b) => {
  const keys = Object.keys(b.tables.equipcn.n).slice(0, 5)
  const n = {}
  for (const k of keys) n[k] = b.tables.equipcn.n[k]
  b.tables.equipcn.n = n
})
reject('names.eq 过少', (b) => {
  const keys = Object.keys(b.tables.names.eq).slice(0, 5)
  const eq = {}
  for (const k of keys) eq[k] = b.tables.names.eq[k]
  b.tables.names.eq = eq
})
reject('names.eq 名称非字符串', (b) => {
  b.tables.names.eq[Object.keys(b.tables.names.eq)[0]] = 123
})
reject('names.use 结构异常', (b) => {
  b.tables.names.use = []
})
reject('devtorch 过少', (b) => {
  const keys = Object.keys(b.tables.devtorch).slice(0, 2)
  const out = {}
  for (const k of keys) out[k] = b.tables.devtorch[k]
  b.tables.devtorch = out
})
reject('devtorch 条目不是两项数字', (b) => {
  b.tables.devtorch[Object.keys(b.tables.devtorch)[0]] = [1]
})
reject('数据包过大', (b) => {
  b.tables.remodelwiki._meta.extra = 'x'.repeat(MAX_BUNDLE_CHARS + 10)
})

/* ---------------- 2. 缓存：保存 / 回退 / 损坏 / 恢复内置 ---------------- */

reset()
assert.strictEqual(dataSource().kind, 'builtin', '初始没有缓存时用内置数据')
assert.strictEqual(mem.has(DATA_CACHE_KEY), false)

let bumpCount = 0
const unsub = subscribeData(() => {
  bumpCount += 1
})
const v0 = dataVersion()

const b1 = makeBundle(addTestShip)
b1.tables.remodelwiki._meta.fetched = T2
b1.builtAt = T2
assert.strictEqual(saveBundle(b1).ok, true)
assert.strictEqual(dataSource().kind, 'cache')
assert.strictEqual(dataSource().builtAt, T2)
assert.strictEqual(getData().remodelwiki.ships['7777'].level, 99)
assert.ok(dataVersion() > v0, '换数据后版本号必须增加')
assert.ok(bumpCount >= 1, '订阅方应收到通知')
assert.strictEqual(equipCN(999999), '测试装备', '装备名取当前数据')
assert.ok(searchEquip('测试装备').some((e) => e.id === 999999), '搜索索引应随数据版本重建')

// 数据日期与 wikiDataMeta 跟着当前数据走
const d = new Date(T2)
const expectDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
assert.strictEqual(wikiDataMeta().date, expectDate)
assert.strictEqual(wikiDataMeta().entries, Object.keys(getData().remodelwiki.ships).length)

// 新增行能参与 stepOf：等级走 wiki，钢/弹游戏为 0 时才回退 wiki
const step = stepOf(
  { api_id: 7777, api_name: '测试甲', api_stype: 1, api_afterlv: 0, api_afterfuel: 0, api_afterbull: 0 },
  { api_id: 8888, api_name: '测试乙', api_stype: 1 },
  [],
  0,
)
assert.strictEqual(step.level, 99)
assert.strictEqual(step.steel, 123)
assert.strictEqual(step.ammo, 456)

// 来源索引（equipSources）也要随数据版本失效
const fakeShips = {
  7777: { api_id: 7777, api_name: '测试甲', api_stype: 1, api_aftershipid: '8888', api_afterlv: 50, api_afterfuel: 100, api_afterbull: 100 },
  8888: { api_id: 8888, api_name: '测试乙', api_stype: 1, api_aftershipid: '0', api_afterlv: 0 },
}
assert.strictEqual(equipSources(999999, fakeShips, []).length, 1)
const b2 = clone(b1)
b2.tables.rewards['8888'] = { i: [888888] }
b2.tables.remodelwiki._meta.fetched = T3
b2.builtAt = T3
assert.strictEqual(saveBundle(b2).ok, true)
assert.strictEqual(equipSources(999999, fakeShips, []).length, 0, '旧装备来源不应残留')
assert.strictEqual(equipSources(888888, fakeShips, []).length, 1, '新装备来源要生效')

// 「只升级不降级」在 saveBundle 兜底：比当前生效数据旧的包必须拒绝，数据与缓存都不动
{
  const verBefore = dataVersion()
  const rawBefore = mem.get(DATA_CACHE_KEY)
  const old = clone(b1) // fetched 比当前生效的 b2 旧一天（T2 < T3）
  old.tables.rewards['8888'] = { i: [999999] }
  const down = saveBundle(old)
  assert.strictEqual(down.ok, false, '比当前数据旧的数据包必须被拒绝')
  assert.ok(down.errors.length > 0)
  assert.strictEqual(dataSource().builtAt, T3, '拒绝后仍用当前数据')
  assert.strictEqual(dataVersion(), verBefore, '拒绝不触发版本变化')
  assert.strictEqual(mem.get(DATA_CACHE_KEY), rawBefore, '拒绝不写缓存')
}

// 恢复内置：缓存清掉、数据回内置、版本号再涨
const beforeClear = dataVersion()
clearCache()
assert.strictEqual(dataSource().kind, 'builtin')
assert.strictEqual(getData().remodelwiki.ships['7777'], undefined)
assert.strictEqual(equipCN(999999), '')
assert.ok(!searchEquip('测试装备').some((e) => e.id === 999999), '恢复内置后搜索也不该命中')
assert.ok(dataVersion() > beforeClear)
assert.strictEqual(mem.has(DATA_CACHE_KEY), false)
unsub()

/* ---- 载入缓存时的拒绝条件：坏 JSON / schema 不符 / 比内置旧 ---- */
reset()
mem.set(DATA_CACHE_KEY, '{oops')
reloadCache()
assert.strictEqual(dataSource().kind, 'builtin', '损坏的缓存应回退内置')

reset()
{
  const wrong = makeBundle(addTestShip)
  wrong.schema = 99
  mem.set(DATA_CACHE_KEY, JSON.stringify(wrong))
  reloadCache()
  assert.strictEqual(dataSource().kind, 'builtin', 'schema 不符的缓存应被忽略')
}

reset()
{
  const stale = makeBundle(addTestShip, '2000-01-01T00:00:00Z', '2000-01-01T00:00:05Z')
  mem.set(DATA_CACHE_KEY, JSON.stringify(stale))
  reloadCache()
  assert.strictEqual(dataSource().kind, 'builtin', '比内置数据旧的缓存应被忽略')
  assert.strictEqual(mem.has(DATA_CACHE_KEY), false, '比内置旧的缓存应被顺手清掉，别每次启动白解析')
}

/* ---- 另一个窗口改了 localStorage 缓存：本窗口通过 storage 事件同步 ---- */
reset()
{
  const newer = makeBundle((b) => {
    addTestShip(b)
    b.tables.remodelwiki.ships['6666'] = { fromId: 6666, toId: 7777, level: 88, steel: 10, ammo: 20 }
    b.tables.remodelwiki._meta.entries = Object.keys(b.tables.remodelwiki.ships).length
  })
  newer.tables.remodelwiki._meta.fetched = T4
  newer.builtAt = T4
  mem.set(DATA_CACHE_KEY, JSON.stringify(newer))
  assert.ok(storageHandlers.length > 0, '应已绑定 storage 事件')
  const before = dataVersion()
  for (const fn of storageHandlers) fn({ key: DATA_CACHE_KEY })
  assert.strictEqual(dataSource().kind, 'cache')
  assert.strictEqual(dataSource().builtAt, T4)
  assert.ok(getData().remodelwiki.ships['6666'], '另一窗口写入的数据应在本窗口生效')
  assert.ok(dataVersion() > before)
}

/* ---- 状态文案映射：四种结果 + 未操作 ---------------- */
{
  // 迷你词典：确认每条结果用了正确的文案 key，并按真实模板回填插值
  const TPL = {
    'data.updated': 'updated {d}',
    'data.latest': 'latest',
    'data.restored': 'restored',
    'data.failed': 'failed',
    'data.failedTip': 'failedTip {msg}',
  }
  const fakeT = (key, vars = {}) =>
    (TPL[key] || key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
  assert.strictEqual(updateStatusText({ status: 'idle' }, fakeT), null, '未操作不显示状态')
  assert.deepStrictEqual(updateStatusText({ status: 'updated', date: '2026-12-21' }, fakeT), {
    cls: 'ok',
    text: 'updated 2026-12-21',
    title: '',
  })
  assert.deepStrictEqual(updateStatusText({ status: 'latest' }, fakeT), {
    cls: 'ok',
    text: 'latest',
    title: '',
  })
  assert.deepStrictEqual(updateStatusText({ status: 'restored' }, fakeT), {
    cls: 'ok',
    text: 'restored',
    title: '',
  })
  assert.deepStrictEqual(updateStatusText({ status: 'error', error: '请求超时' }, fakeT), {
    cls: 'bad',
    text: 'failed',
    title: 'failedTip 请求超时',
  })
}

/* ---------------- 3. 在线更新流程（注入假传输，不联网） ---------------- */

async function downloadTests() {
  // 主源失败 → 用备用源；成功后落缓存并触发版本更新
  reset()
  const fresh = makeBundle(addTestShip)
  const calls = []
  let notified = 0
  const off = subscribeData(() => {
    notified += 1
  })
  const beforeVer = dataVersion()
  const res = await runDataUpdate({
    fetchText: async (url) => {
      calls.push(url)
      if (calls.length === 1) throw new Error('主源 502')
      return JSON.stringify(fresh)
    },
  })
  assert.strictEqual(res.status, 'updated')
  assert.strictEqual(calls.length, 2, '主源失败后应尝试备用源')
  assert.strictEqual(calls[0], DATA_URLS[0])
  assert.strictEqual(calls[1], DATA_URLS[1])
  assert.strictEqual(dataSource().kind, 'cache')
  assert.ok(getData().remodelwiki.ships['7777'])
  assert.ok(dataVersion() > beforeVer)
  assert.ok(notified >= 1)
  off()

  // 再次更新拿到同版本 → latest，不重复写缓存
  let n2 = 0
  const res2 = await runDataUpdate({
    fetchText: async () => {
      n2 += 1
      return JSON.stringify(fresh)
    },
  })
  assert.strictEqual(res2.status, 'latest')
  assert.strictEqual(n2, 1, '判定已是最新后不再试备用源')

  // 坏了：JSON 解析失败 / schema 不符 → error，现有缓存原样保留
  const beforeRaw = mem.get(DATA_CACHE_KEY)
  const beforeBuiltAt = dataSource().builtAt
  let i = 0
  const res3 = await runDataUpdate({
    fetchText: async () => {
      i += 1
      return i === 1 ? 'not-json' : JSON.stringify({ schema: 99, builtAt: 'x', tables: {} })
    },
  })
  assert.strictEqual(res3.status, 'error')
  assert.strictEqual(dataSource().builtAt, beforeBuiltAt, '失败不能动现有数据')
  assert.strictEqual(mem.get(DATA_CACHE_KEY), beforeRaw, '失败不能改缓存内容')
  assert.ok(getData().remodelwiki.ships['7777'])

  // 网络全断 → error，同样保留现有数据
  const res4 = await runDataUpdate({
    fetchText: async () => {
      throw new Error('网络不可达')
    },
  })
  assert.strictEqual(res4.status, 'error')
  assert.ok(res4.error.indexOf('网络不可达') >= 0)
  assert.strictEqual(dataSource().builtAt, beforeBuiltAt)

  // 恢复内置数据
  clearCache()
  assert.strictEqual(dataSource().kind, 'builtin')
  assert.strictEqual(getData().remodelwiki.ships['7777'], undefined)
  assert.strictEqual(mem.has(DATA_CACHE_KEY), false)

  console.log('update tests OK')
}

downloadTests().catch((e) => {
  console.error(e)
  process.exit(1)
})
