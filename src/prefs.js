/**
 * 母港偏好的导入导出：收藏 / 隐藏 / 目标形态（纯逻辑，不碰 DOM、不碰 localStorage）。
 *
 * 为什么要带 masterId 而不是只存实例 id：`api_id` 是**母港实例编号**，换机器、
 * 重装、甚至改造后都可能变；只导实例 id 的话换个存档就全部对不上。所以每条记录
 * 同时带 `m`（舰娘图鉴 id）与 `lv`（导出的等级），导入时优先按实例 id 精确命中，
 * 命中不了再按图鉴 id 找、多号机按等级最接近的那艘认。
 *
 * 目标形态为什么存「目标舰娘 id」而不是「第几步」：步数是相对**当前形态**算的，
 * 换存档后这艘船可能已经在别的形态上，同一个数字指向的就不是同一个归宿。所以主字段
 * 是 `t`（要改到的那个形态的 api_id），导入时在当前改造链里找它落在第几步；`s`
 * （第几步）只写给「链算不出来」的场合兜底。查不到 `t` 时宁可丢掉这个目标，
 * 也不要拿 `s` 乱指——那会把玩家精心设的目标指到另一个形态上。
 *
 * 导出格式（v2）：
 *   {
 *     "plugin": "poi-plugin-road-to-remodel",
 *     "kind": "port-prefs",
 *     "v": 2,
 *     "exportedAt": "2026-11-30 08:41:00",
 *     "ships": [{ "i": 123, "m": 149, "n": "金剛改二", "lv": 92, "f": 1, "h": 0, "t": 150, "s": 1 }]
 *   }
 *   f = 收藏，h = 隐藏（0/1）；t = 目标形态 api_id，s = 第几步。
 *   没设过目标的船不写 t / s，文件保持和 v1 一样短。
 *
 * v1（kind = "favorites-and-hidden"）只认 f / h，仍然能导入，别把老备份弄丢。
 * 改名前的插件 id 是 `poi-plugin-remodel-planner`，那时导出的文件 `plugin` 字段
 * 就是旧名——`LEGACY_PLUGINS` 继续接受，别因为改名把人家的备份判成「不是本插件的」。
 */

import { PLUGIN_ID, LEGACY_PLUGIN_ID } from './id'

export const PREFS_PLUGIN = PLUGIN_ID
/** 改名前的 plugin 字段，导入时照收 */
export const LEGACY_PLUGINS = [LEGACY_PLUGIN_ID]
export const PREFS_KIND = 'port-prefs'
/** 老版本的 kind：只有收藏与隐藏，读进来时按「没有目标形态」处理 */
export const LEGACY_KINDS = ['favorites-and-hidden']
export const PREFS_VERSION = 2

const num = (v) => {
  if (v == null || v === '') return 0
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

const uniqNums = (list) => {
  const out = []
  const seen = new Set()
  for (const raw of list || []) {
    const n = num(raw)
    if (!n || seen.has(n)) continue
    seen.add(n)
    out.push(n)
  }
  return out
}

/** 本地时间（不用 toISOString：那是 UTC，导出的时间戳会和玩家看到的差好几小时） */
function localStamp(d) {
  const p = (n) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
    `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
  )
}

/**
 * 生成导出文件。
 *
 * @param {{hidden?: any[], favorites?: any[], targets?: object}} ui
 * @param {Array<{key:any, masterId:any, name:string, level:any}>} instances 当前母港全部舰娘
 * @param {(masterId:any) => number[]} [chainOf] 从该形态出发的改造链（每步的**目标形态 id**）。
 *   只有设过目标的船才会调用它——链要现算，几百艘船全跑一遍是白费。
 * @returns {{data: object, stale: {favorites: number, hidden: number, targets: number}}}
 *   stale 是存档里那些「船已经不在了」的旧记录（卖掉 / 改造掉了），只报数、不写进文件。
 */
export function buildPrefs(ui, instances, chainOf) {
  const byKey = new Map()
  for (const x of instances || []) {
    const k = num(x.key)
    if (k) byKey.set(k, x)
  }

  // 同一艘船可能既收藏又隐藏还设了目标，合成一条记录
  const marks = new Map()
  const stale = { favorites: 0, hidden: 0, targets: 0 }
  const mark = (list, field) => {
    for (const raw of list || []) {
      const k = num(raw)
      if (!k) continue
      if (!byKey.has(k)) {
        stale[field] += 1
        continue
      }
      const m = marks.get(k) || { f: 0, h: 0 }
      m[field === 'favorites' ? 'f' : 'h'] = 1
      marks.set(k, m)
    }
  }
  mark(ui && ui.favorites, 'favorites')
  mark(ui && ui.hidden, 'hidden')

  const targets = (ui && ui.targets) || {}
  for (const raw of Object.keys(targets)) {
    const k = num(raw)
    const step = num(targets[raw])
    if (!k || step < 1) continue
    if (!byKey.has(k)) {
      stale.targets += 1
      continue
    }
    const x = byKey.get(k)
    const chain = chainOf ? chainOf(x.masterId) || [] : []
    const form = num(chain[step - 1])
    const m = marks.get(k) || { f: 0, h: 0 }
    m.s = step
    // 链还没算出来（母港数据没到齐）时只留步数，导入端会按 s 兜底
    if (form) m.t = form
    marks.set(k, m)
  }

  const ships = []
  for (const [k, m] of marks) {
    const x = byKey.get(k)
    const rec = {
      i: k,
      m: num(x.masterId),
      n: String(x.name || ''),
      lv: num(x.level),
      f: m.f || 0,
      h: m.h || 0,
    }
    if (m.s) {
      rec.s = m.s
      if (m.t) rec.t = m.t
    }
    ships.push(rec)
  }
  // 按图鉴 id 排，文件读起来稳定；同型多号机按等级排
  ships.sort((a, b) => a.m - b.m || a.lv - b.lv || a.i - b.i)

  return {
    data: {
      plugin: PREFS_PLUGIN,
      kind: PREFS_KIND,
      v: PREFS_VERSION,
      exportedAt: localStamp(new Date()),
      ships,
    },
    stale,
  }
}

const hasSomething = (x) => num(x.f) || num(x.h) || num(x.t) || num(x.s)

/**
 * 解析用户粘贴 / 打开的文本。
 * @returns {{data?: object, error?: 'invalid'|'foreign'|'newer'|'empty'}}
 */
export function readPrefsJSON(text) {
  let raw
  try {
    raw = JSON.parse(String(text || '').trim())
  } catch (e) {
    return { error: 'invalid' }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'invalid' }
  if (raw.plugin !== PREFS_PLUGIN && LEGACY_PLUGINS.indexOf(raw.plugin) < 0) return { error: 'foreign' }
  if (raw.kind !== PREFS_KIND && LEGACY_KINDS.indexOf(raw.kind) < 0) return { error: 'foreign' }
  const v = num(raw.v)
  if (v > PREFS_VERSION) return { error: 'newer' }
  if (!Array.isArray(raw.ships)) return { error: 'invalid' }
  const ships = raw.ships.filter((x) => x && typeof x === 'object' && hasSomething(x))
  if (!ships.length) return { error: 'empty' }
  return { data: { ...raw, ships } }
}

/**
 * 把一条记录的目标形态换成「当前改造链里的第几步」。
 * @returns {number|null} 0 = 没设目标，正数 = 步数，null = 这个目标已经不适用
 */
function targetStep(rec, inst, chainOf) {
  const t = num(rec.t)
  const s = num(rec.s)
  if (!t && !s) return 0
  const masterId = num(inst.masterId)

  if (t) {
    // 已经在目标形态上：目标没有意义，按「整条链」处理
    if (t === masterId) return 0
    const chain = chainOf ? chainOf(masterId) || [] : []
    const idx = chain.indexOf(t)
    // 链里没有这个形态（改过了 / 回改了 / 数据太旧）→ 别拿步数瞎指
    return idx >= 0 ? idx + 1 : null
  }

  // 老格式（或导出时链没算出来）只有步数：按步数还原，超长就截到链尾
  const chain = chainOf ? chainOf(masterId) || [] : []
  if (!chain.length) return s > 0 ? s : 0
  return Math.min(s, chain.length)
}

/**
 * 把文件里的记录对到当前母港的实例上。
 * @param {(masterId:any) => number[]} [chainOf] 见 buildPrefs
 */
export function matchPrefs(data, instances, chainOf) {
  const byKey = new Map()
  const byMaster = new Map()
  for (const x of instances || []) {
    const k = num(x.key)
    if (!k) continue
    byKey.set(k, x)
    const m = num(x.masterId)
    let list = byMaster.get(m)
    if (!list) byMaster.set(m, (list = []))
    list.push(x)
  }

  const hidden = new Set()
  const favorites = new Set()
  const targets = {}
  const missing = []
  const dropped = []
  let exact = 0
  let fuzzy = 0
  let matched = 0

  for (const r of (data && data.ships) || []) {
    let hit = null
    const i = num(r.i)
    const key = i && byKey.get(i)
    if (key) {
      hit = key
      exact += 1
    } else {
      const cands = byMaster.get(num(r.m))
      if (cands && cands.length) {
        if (cands.length === 1) {
          hit = cands[0]
        } else {
          // 多号机：取等级最接近导出版本的那一艘
          const lv = num(r.lv)
          hit = cands.reduce((a, b) =>
            Math.abs(num(b.level) - lv) < Math.abs(num(a.level) - lv) ? b : a,
          )
        }
        fuzzy += 1
      }
    }
    const label = String(r.n || '').trim() || (num(r.m) ? `#${num(r.m)}` : '?')
    if (!hit) {
      missing.push(label)
      continue
    }
    matched += 1
    const k = num(hit.key)
    if (num(r.h)) hidden.add(k)
    if (num(r.f)) favorites.add(k)
    const step = targetStep(r, hit, chainOf)
    if (step === null) dropped.push(label)
    else if (step > 0) targets[k] = step
  }

  return {
    hidden: [...hidden],
    favorites: [...favorites],
    targets,
    matched,
    exact,
    fuzzy,
    missing,
    dropped,
  }
}

/**
 * 合并模式：收藏 / 隐藏取并集（只增不减）；目标形态**保留本地已有的**，
 * 只补本地没设过的。目标是「一个选择」不是「一份清单」，被导入覆盖等于悄悄改主意。
 */
export function mergePrefs(current, incoming) {
  const targets = { ...((current && current.targets) || {}) }
  const inc = (incoming && incoming.targets) || {}
  for (const raw of Object.keys(inc)) {
    const k = num(raw)
    const v = num(inc[raw])
    if (!k || v < 1) continue
    if (num(targets[k]) < 1) targets[k] = v
  }
  return {
    hidden: uniqNums([...((current && current.hidden) || []), ...((incoming && incoming.hidden) || [])]),
    favorites: uniqNums([
      ...((current && current.favorites) || []),
      ...((incoming && incoming.favorites) || []),
    ]),
    targets,
  }
}

/** 覆盖模式：以导入的为准（包括「文件里没设目标 = 恢复整条链」） */
export function replacePrefs(incoming) {
  const targets = {}
  const inc = (incoming && incoming.targets) || {}
  for (const raw of Object.keys(inc)) {
    const k = num(raw)
    const v = num(inc[raw])
    if (k && v > 0) targets[k] = v
  }
  return {
    hidden: uniqNums(incoming && incoming.hidden),
    favorites: uniqNums(incoming && incoming.favorites),
    targets,
  }
}
