/**
 * 本地持久化：面板状态（筛选 / 排序 / 隐藏 / 收藏 / 目标形态）与插件设置。
 *
 * 写盘是防抖的（搜索框每敲一个字都写一次 localStorage 会白白卡渲染），
 * 但「设置页里清空目标形态」这类外部改动走立即写 + 广播，避免两个界面读到旧值。
 */
import { mergePrefs, replacePrefs } from './prefs'
import { UI_KEY, LEGACY_UI_KEY, SETTINGS_KEY, LEGACY_SETTINGS_KEY, readKey } from './id'

const DEFAULT_UI = {
  filters: {
    query: '',
    stypes: [],
    // 材料筛选：{ 材料键: 1（需）| -1（不需） }，缺键 = 不限。
    // 三态是同一维度的三个值，所以「需要图纸 + 不需要详报」天然成立，
    // 不会再出现旧版「无需 X / 需要 X」两个独立布尔打架、要靠互斥表维护的情况。
    mats: {},
    onlyReady: false,
    // 「只看收藏」与「只看隐藏」互斥，点一个会关掉另一个（见 app.jsx 的 toggleFlag）
    onlyFav: false,
    onlyHidden: false,
    // 注意：「是否显示已改完的船」已挪到 settings.showDone，
    // 这里不再保留同名键，免得让人以为改它有用。
    // 老存档里的 filters.showDone 只被 loadSettings 的迁移代码读一次。
  },
  sort: { key: 'level', dir: 'asc' },
  hidden: [],
  // 收藏的舰娘实例 id（ship.api_id），与 hidden 同一套键；收藏置顶但不影响 done 兜底
  favorites: [],
  // 每艘船的目标形态（走到第几步），键是舰娘实例 id，值是步数；没有条目 = 整条链
  targets: {},
  // 材料汇总区是否展开（资源多时它很高，允许收起；缺料数在收起时仍显示在标题上）
  summaryOpen: true,
}

const DEFAULT_SETTINGS = {
  lang: 'auto',
  showDone: false,
  // 显示范围：默认只看上锁的舰娘（练级队 / 要改的船一般都会上锁，
  // 未上锁的多是刚捞到的狗粮），点「含未上锁」才连没锁的一起列。
  // 和 showDone 一样属于「建行规则」，不是筛选，所以存 settings 而不是 filters。
  includeUnlocked: false,
  // 回港改造提醒：出击 / 远征回港时用 poi 桌面通知提醒收藏的船到改造等级。
  // 默认开；老存档没有这个键时也按开处理（新功能不该让老用户以为坏了）。
  notifyReady: true,
}

function hasStorage() {
  try {
    return typeof localStorage !== 'undefined' && !!localStorage
  } catch (e) {
    return false
  }
}

function readJSON(key, legacyKey) {
  const raw = readKey(key, legacyKey)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch (e) {
    return null
  }
}

/* ---------------- UI 状态 ---------------- */

let pending = null
let timer = null
const uiSubs = new Set()
const settingsSubs = new Set()

export function loadUI() {
  const parsed = readJSON(UI_KEY, LEGACY_UI_KEY) || {}
  const filters = { ...DEFAULT_UI.filters, ...(parsed.filters || {}) }
  // 老存档里的 filters.showDone 已经搬到 settings，读到就丢掉，别再写回去
  delete filters.showDone
  // v2.1.0 起材料筛选改成三态的 filters.mats（1 需 / -1 不需）。
  // 旧版的六个布尔（无需 / 需要 图纸、详报、甲板）在这里就地迁移一次，
  // 迁完不再写回旧键；「需要」后写，两个都开着时以「需要」为准。
  const LEGACY_MAT_FLAGS = [
    ['noBlueprint', 'blueprint', -1],
    ['noReport', 'report', -1],
    ['noCatapult', 'catapult', -1],
    ['needBlueprint', 'blueprint', 1],
    ['needReport', 'report', 1],
    ['needCatapult', 'catapult', 1],
  ]
  const mats = filters.mats && typeof filters.mats === 'object' ? { ...filters.mats } : {}
  for (const [flag, key, val] of LEGACY_MAT_FLAGS) {
    if (filters[flag]) mats[key] = val
    delete filters[flag]
  }
  filters.mats = mats
  const sort = { ...DEFAULT_UI.sort, ...(parsed.sort || {}) }
  // 'steel'（钢材合计）已改成「当前等级」，键也换成 current；旧存档读到就迁过去
  if (sort.key === 'steel') sort.key = 'current'
  return {
    filters,
    sort,
    hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
    favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    targets: parsed.targets && typeof parsed.targets === 'object' ? parsed.targets : {},
    summaryOpen: parsed.summaryOpen !== false,
  }
}

/** 立即落盘悬挂中的改动 */
export function flushUI() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (pending == null) return
  const value = pending
  pending = null
  if (!hasStorage()) return
  try {
    localStorage.setItem(UI_KEY, JSON.stringify(value))
  } catch (e) {
    /* 配额满了就放弃这次写入，界面仍然可用 */
  }
}

/** 防抖写盘（默认 300ms）；`now` 走立即写 */
export function saveUI(next, now) {
  // 外部读到的永远是最新值，不受防抖影响
  pending = next
  if (now) {
    flushUI()
    return
  }
  if (timer) return
  timer = setTimeout(flushUI, 300)
}

/** 当前值：优先取还没落盘的改动 */
export function currentUI() {
  return pending || loadUI()
}

export function subscribeUI(fn) {
  uiSubs.add(fn)
  return () => uiSubs.delete(fn)
}

/** 通知面板「外部改了 ui」（设置页清空了目标形态…） */
function emitUI() {
  for (const fn of uiSubs) {
    try {
      fn()
    } catch (e) {
      /* ignore */
    }
  }
}

/* ---------------- 设置 ---------------- */

export function loadSettings() {
  const parsed = readJSON(SETTINGS_KEY, LEGACY_SETTINGS_KEY) || {}
  // 老版本的「显示已改完」存在 ui.filters 里，第一次升级时继承过来
  let showDone = !!parsed.showDone
  if (parsed.showDone === undefined) {
    const legacy = readJSON(UI_KEY, LEGACY_UI_KEY)
    if (legacy && legacy.filters && legacy.filters.showDone) showDone = true
  }
  return {
    lang: typeof parsed.lang === 'string' ? parsed.lang : DEFAULT_SETTINGS.lang,
    showDone,
    // 老存档里没有这个键 → false（只看上锁的），不需要迁移
    includeUnlocked: !!parsed.includeUnlocked,
    // 只有显式关掉才是关；老存档没有键 → 默认开
    notifyReady: parsed.notifyReady !== false,
  }
}

export function saveSettings(next) {
  if (!hasStorage()) return
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
  } catch (e) {
    /* ignore */
  }
  for (const fn of settingsSubs) {
    try {
      fn()
    } catch (e) {
      /* ignore */
    }
  }
}

export function subscribeSettings(fn) {
  settingsSubs.add(fn)
  return () => settingsSubs.delete(fn)
}

/* ---------------- 目标形态 ---------------- */

/** 已选目标形态的船数（设置页显示用） */
export function readTargets() {
  return currentUI().targets || {}
}

/** 设置页里清空目标形态：立即写盘并广播，面板会重新读 */
export function clearTargets() {
  const ui = currentUI()
  saveUI({ ...ui, targets: {} }, true)
  emitUI()
}

/* ---------------- 收藏 / 隐藏备份 ---------------- */

/** 导入导出用的当前名单（实例 id 数组 + 实例 id → 步数 的目标形态） */
export function readPrefsState() {
  const ui = currentUI()
  return { hidden: ui.hidden || [], favorites: ui.favorites || [], targets: ui.targets || {} }
}

/**
 * 把导入结果写回。`merge` 取并集（只增不减，目标形态保留本地已有的），
 * `replace` 以导入的为准。立即落盘并广播——导完就要在列表里看到效果，
 * 不能等 300ms 防抖。
 */
export function applyPrefs(match, mode) {
  const ui = currentUI()
  const incoming = { hidden: match.hidden, favorites: match.favorites, targets: match.targets }
  const next = mode === 'replace' ? replacePrefs(incoming) : mergePrefs(ui, incoming)
  const merged = {
    ...ui,
    hidden: next.hidden,
    favorites: next.favorites,
    targets: next.targets,
  }
  saveUI(merged, true)
  emitUI()
  return merged
}
