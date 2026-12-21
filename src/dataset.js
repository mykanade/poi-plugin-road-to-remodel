/**
 * 运行时数据层：六张静态数据表的统一入口。
 *
 * 默认用随插件打包的 src/data/*.json（BUILTIN）。用户点「更新数据」后，会把
 * CI 预构建的 data-bundle.json 整包写进 localStorage；之后读取缓存优先、
 * 校验不过或比内置数据旧就回退内置——整包覆盖，不做逐表合并。
 *
 * 数据包格式与 tools/build-data-bundle.py 保持一致：
 *   { schema: 1, builtAt: "2026-12-21T02:04:11Z", tables: { ...六张表 } }
 * schema 不匹配直接拒绝；以后加表或改表内字段形状，两边要一起升。
 *
 * 这里只解析、校验已经构建好的包，**不抓 wiki、不解析 Lua**：解析逻辑只留在
 * tools/ 那份 Python 管线里，别在插件里再养一份。
 */
import CONSISTENCY from './data/consistency.json'
import DEV_TORCH from './data/devtorch.json'
import EQUIPCN from './data/equipcn.json'
import NAMES from './data/names.json'
import REMODEL_WIKI from './data/remodelwiki.json'
import REWARDS from './data/rewards.json'
import { DATA_CACHE_KEY } from './id'

export const DATA_SCHEMA = 1
/** 数据包体积上限（JSON 字符数）：正常约 12 万字符，2M 足够拦住异常响应 */
export const MAX_BUNDLE_CHARS = 2 * 1024 * 1024

/** 六张表的名字，顺序与打包脚本无关 */
export const DATA_TABLES = ['remodelwiki', 'rewards', 'consistency', 'equipcn', 'names', 'devtorch']

const BUILTIN = {
  remodelwiki: REMODEL_WIKI,
  rewards: REWARDS,
  consistency: CONSISTENCY,
  equipcn: EQUIPCN,
  names: NAMES,
  devtorch: DEV_TORCH,
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const countKeys = (obj) => (isObject(obj) ? Object.keys(obj).length : 0)
const floor90 = (n) => Math.floor((Number(n) || 0) * 0.9)
const isTime = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s))

/**
 * 校验一个数据包。返回 `{ ok, errors }`；`base` 只给测试注入用（条数下限按它算）。
 *
 * 校验目标是「明显坏掉的包绝不能覆盖可用数据」：schema、时间戳、六张表齐全、
 * 条目数下限、改造行的关键字段（fromId/toId/level/steel/ammo）合法、体积上限。
 * 不逐字段校验全部道具名——那挡不住的数据错误靠 CI 里先跑一遍测试兜底。
 */
export function validateBundle(bundle, base = BUILTIN) {
  const errors = []
  const err = (msg) => {
    errors.push(msg)
  }

  if (!isObject(bundle)) {
    return { ok: false, errors: ['数据包必须是对象'] }
  }
  if (bundle.schema !== DATA_SCHEMA) {
    err(`数据包版本不匹配（需要 ${DATA_SCHEMA}，实际 ${String(bundle.schema)}）`)
  }
  if (!isTime(bundle.builtAt)) err('builtAt 不是有效时间')

  const tables = bundle.tables
  if (!isObject(tables)) {
    return { ok: false, errors: errors.concat('缺少 tables 对象') }
  }
  for (const name of DATA_TABLES) {
    if (!isObject(tables[name])) err(`缺少数据表 ${name}`)
  }
  if (errors.length) return { ok: false, errors }

  try {
    if (JSON.stringify(bundle).length > MAX_BUNDLE_CHARS) err('数据包过大')
  } catch (e) {
    err('数据包无法序列化')
  }

  /* ---- remodelwiki ---- */
  const baseRw = (base && base.remodelwiki) || REMODEL_WIKI
  const rw = tables.remodelwiki
  const meta = rw._meta
  const ships = rw.ships
  if (!isObject(meta)) err('remodelwiki 缺少 _meta')
  if (!isObject(ships)) {
    err('remodelwiki 缺少 ships')
  } else {
    const keys = Object.keys(ships)
    const baseEntries =
      (isObject(baseRw._meta) && Number(baseRw._meta.entries)) || countKeys(baseRw.ships)
    const min = Math.max(500, floor90(baseEntries))
    if (keys.length < min) err(`remodelwiki 条数过少（${keys.length} < ${min}）`)
    if (isObject(meta)) {
      if (meta.entries !== keys.length) err('remodelwiki 的 entries 与 ships 条数不一致')
      if (!isTime(meta.fetched)) err('remodelwiki 的 fetched 不是有效时间')
    }
    let badKey = ''
    for (const key of keys) {
      const row = ships[key]
      if (
        !isObject(row) ||
        !Number.isInteger(row.fromId) ||
        row.fromId < 0 ||
        row.fromId > 99999 ||
        !Number.isInteger(row.toId) ||
        row.toId <= 0 ||
        row.toId > 99999 ||
        !Number.isInteger(row.level) ||
        row.level < 0 ||
        row.level > 999 ||
        typeof row.steel !== 'number' ||
        !Number.isFinite(row.steel) ||
        row.steel < 0 ||
        row.steel > 99999 ||
        typeof row.ammo !== 'number' ||
        !Number.isFinite(row.ammo) ||
        row.ammo < 0 ||
        row.ammo > 99999
      ) {
        badKey = String(key)
        break
      }
    }
    if (badKey) err(`remodelwiki 行 ${badKey} 的字段异常`)
  }

  /* ---- rewards ---- */
  const rewards = tables.rewards
  const rKeys = Object.keys(rewards)
  if (rKeys.length < floor90(countKeys(base && base.rewards))) err('rewards 条数过少')
  for (const key of rKeys) {
    const rec = rewards[key]
    if (!isObject(rec)) {
      err(`rewards ${key} 不是对象`)
      break
    }
    if (
      rec.i !== undefined &&
      (!Array.isArray(rec.i) || !rec.i.every((x) => Number.isInteger(x) && x >= 0))
    ) {
      err(`rewards ${key} 的 i 字段异常`)
      break
    }
    if (
      rec.n !== undefined &&
      (!Array.isArray(rec.n) || !rec.n.every((x) => typeof x === 'string'))
    ) {
      err(`rewards ${key} 的 n 字段异常`)
      break
    }
    if (
      rec.st !== undefined &&
      (!Array.isArray(rec.st) || !rec.st.every((x) => typeof x === 'number' && Number.isFinite(x)))
    ) {
      err(`rewards ${key} 的 st 字段异常`)
      break
    }
  }

  /* ---- consistency（可以为空） ---- */
  for (const key of Object.keys(tables.consistency)) {
    if (!isObject(tables.consistency[key])) {
      err('consistency 条目结构异常')
      break
    }
  }

  /* ---- equipcn ---- */
  const equip = tables.equipcn
  if (!isObject(equip.n)) {
    err('equipcn 缺少 n 对象')
  } else {
    const keys = Object.keys(equip.n)
    if (keys.length < floor90(countKeys(base && base.equipcn && base.equipcn.n))) {
      err('equipcn 条数过少')
    }
    if (!keys.every((k) => typeof equip.n[k] === 'string')) err('equipcn 名称必须是字符串')
  }

  /* ---- names ---- */
  const names = tables.names
  if (!isObject(names.eq)) {
    err('names 缺少 eq 对象')
  } else {
    const keys = Object.keys(names.eq)
    if (keys.length < floor90(countKeys(base && base.names && base.names.eq))) {
      err('names.eq 条数过少')
    }
    if (!keys.every((k) => typeof names.eq[k] === 'string')) err('names.eq 名称必须是字符串')
  }
  if (names.use !== undefined) {
    if (
      !isObject(names.use) ||
      !Object.keys(names.use).every((k) => typeof names.use[k] === 'string')
    ) {
      err('names.use 结构异常')
    }
  }

  /* ---- devtorch ---- */
  const dev = tables.devtorch
  const dKeys = Object.keys(dev)
  if (dKeys.length < floor90(countKeys(base && base.devtorch))) {
    err('devtorch 条数过少')
  }
  for (const key of dKeys) {
    const v = dev[key]
    if (
      !Array.isArray(v) ||
      v.length !== 2 ||
      !v.every((x) => typeof x === 'number' && Number.isFinite(x))
    ) {
      err(`devtorch ${key} 结构异常`)
      break
    }
  }

  return { ok: errors.length === 0, errors }
}

/* ------------------------------------------------------------------ */
/* 缓存状态                                                            */
/* ------------------------------------------------------------------ */

let loaded = false
let active = null // 当前生效的在线数据包；null = 用内置表
let version = 0
let storageBound = false
const listeners = new Set()

function getStorage() {
  try {
    return typeof localStorage !== 'undefined' && localStorage ? localStorage : null
  } catch (e) {
    return null
  }
}

/**
 * 缓存状态：'usable'（校验通过且比内置新）| 'stale'（结构合法但抓取时间不晚于
 * 内置数据，例如插件升级带了更新的内置快照）| 'invalid'（损坏 / schema 不符 / 体积超限）。
 *
 * 用 `remodelwiki._meta.fetched` 而不是 `builtAt` 来比较新旧：抓取时间代表
 * wiki 数据的版本；`builtAt` 只是打包那一刻，插件新版如果已经带了同一份数据，
 * 旧缓存不该靠晚几秒的 builtAt 继续盖住内置表。
 */
function cacheStatus(bundle) {
  if (!validateBundle(bundle).ok) return 'invalid'
  const cacheFetched = Date.parse(bundle.tables.remodelwiki._meta.fetched)
  const builtinFetched = Date.parse((BUILTIN.remodelwiki._meta || {}).fetched || '')
  if (!Number.isFinite(cacheFetched)) return 'invalid'
  if (Number.isFinite(builtinFetched) && cacheFetched <= builtinFetched) return 'stale'
  return 'usable'
}

function readCache() {
  const ls = getStorage()
  if (!ls) return null
  let raw = null
  try {
    raw = ls.getItem(DATA_CACHE_KEY)
  } catch (e) {
    return null
  }
  if (!raw || raw.length > MAX_BUNDLE_CHARS) return null
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (e) {
    return null
  }
  const state = cacheStatus(parsed)
  if (state === 'usable') return parsed
  if (state === 'stale') {
    // 插件升级后内置数据已追上甚至超过缓存：这条缓存永远用不上了，留着只会让
    // 每次启动都白解析校验一遍，用户也没有入口清掉；顺手删除，回退内置表
    try {
      ls.removeItem(DATA_CACHE_KEY)
    } catch (e) {
      /* 删不掉不影响本次回退内置 */
    }
  }
  return null
}

function bump() {
  version += 1
  for (const fn of Array.from(listeners)) {
    try {
      fn(version)
    } catch (e) {
      /* 监听方出错不能影响数据切换 */
    }
  }
}

function bindStorage() {
  if (storageBound) return
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
  storageBound = true
  window.addEventListener('storage', (e) => {
    // key 为 null 是另一个窗口调了 localStorage.clear()
    if (e && e.key !== DATA_CACHE_KEY && e.key !== null && e.key !== undefined) return
    const prevAt = active ? active.builtAt || '' : null
    const next = readCache()
    const nextAt = next ? next.builtAt || '' : null
    if (prevAt === nextAt) return
    active = next
    bump()
  })
}

function ensureLoaded() {
  if (loaded) return
  loaded = true
  try {
    active = readCache()
  } catch (e) {
    active = null
  }
  bindStorage()
}

/** 当前生效的数据表（在线缓存优先，否则内置） */
export function getData() {
  ensureLoaded()
  return active ? active.tables : BUILTIN
}

/** 数据版本号：每次换数据 / 恢复内置都会 +1；memo 与索引缓存靠它失效 */
export function dataVersion() {
  ensureLoaded()
  return version
}

/** 订阅数据切换（同窗口保存 / 恢复，及其他窗口改了 localStorage 缓存） */
export function subscribeData(fn) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/**
 * 当前数据来源与日期，供设置页 / 测试展示。
 * kind: 'cache'（在线下载）| 'builtin'（随插件打包）
 */
export function dataSource() {
  ensureLoaded()
  const data = active ? active.tables : BUILTIN
  const meta = (data.remodelwiki && data.remodelwiki._meta) || {}
  return {
    kind: active ? 'cache' : 'builtin',
    builtAt: active ? active.builtAt || '' : '',
    fetched: meta.fetched || '',
    entries: meta.entries || 0,
  }
}

/** 待启用数据包的抓取时间是否比当前生效的数据新；同版本/更旧都算「已是最新」 */
export function isBundleNewer(bundle) {
  ensureLoaded()
  const cur = getData().remodelwiki
  const nextMeta = bundle && bundle.tables && bundle.tables.remodelwiki && bundle.tables.remodelwiki._meta
  const curMs = Date.parse((cur && cur._meta && cur._meta.fetched) || '')
  const nextMs = Date.parse((nextMeta && nextMeta.fetched) || '')
  return Number.isFinite(nextMs) && (!Number.isFinite(curMs) || nextMs > curMs)
}

/**
 * 校验并保存数据包，成功后整包切换并广播。
 * 校验失败 / 不比当前数据新 / 写缓存失败都返回 `{ ok:false, errors }`，当前数据保持不变。
 *
 * 「只升级不降级」在这里兜底，不只靠调用方（`runDataUpdate`）先判断：直接传一个
 * 比当前生效数据旧的包进来也不能把数据和缓存倒回去——否则重启后它仍比内置新，
 * 缓存会一直沿用这份旧包。
 */
export function saveBundle(bundle) {
  ensureLoaded()
  const res = validateBundle(bundle)
  if (!res.ok) return { ok: false, errors: res.errors }
  if (!isBundleNewer(bundle)) return { ok: false, errors: ['数据包不比当前数据新'] }
  const ls = getStorage()
  if (!ls) return { ok: false, errors: ['本地存储不可用'] }
  let text
  try {
    text = JSON.stringify(bundle)
  } catch (e) {
    return { ok: false, errors: ['数据包无法序列化'] }
  }
  try {
    ls.setItem(DATA_CACHE_KEY, text)
  } catch (e) {
    return { ok: false, errors: ['写入本地缓存失败（可能空间不足）'] }
  }
  active = bundle
  bump()
  return { ok: true, errors: [] }
}

/** 清除在线缓存，回到随插件打包的数据；没有缓存时是空操作 */
export function clearCache() {
  ensureLoaded()
  try {
    const ls = getStorage()
    if (ls) ls.removeItem(DATA_CACHE_KEY)
  } catch (e) {
    /* 清不掉也把内存态切回内置，至少本窗口立刻恢复 */
  }
  if (active) {
    active = null
    bump()
  }
}

/** 强制从 localStorage 重新读取（测试用；正常读取在首次 getData 时完成） */
export function reloadCache() {
  loaded = true
  active = readCache()
  bindStorage()
  bump()
}
