/**
 * 回港改造提醒。
 *
 * 出击 / 远征回到母港时，检查「全部编队中、已收藏」的舰娘，把改造链上每个
 * 等级已达标的后续形态各提醒一次——不要求真的完成上一改，所以一直不改、
 * 直接练到改二的等级时，改与改二都会各提醒一次。判断只看等级，不看材料；
 * 每艘船的每个目标形态只提醒一次（去重键存 localStorage）。
 *
 * 逻辑全部写成纯函数 / 依赖注入，入口只负责把 poi 的 store 与事件接进来，
 * 这样 test/readynotify.js 能在 node 里直接跑，不需要 poi 运行时。
 */
import { PLUGIN_ID } from './id'
import { initLang, setLang, t } from './i18n'
import { loadSettings } from './store'
import { buildChain, tr } from './util'

export const NOTIFIED_KEY = `${PLUGIN_ID}:notified:v1`

/* ---------------- 已提醒记录 ---------------- */

export function readNotified(storage) {
  const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!s) return []
  try {
    const raw = s.getItem(NOTIFIED_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
  } catch (e) {
    return []
  }
}

export function writeNotified(keys, storage) {
  const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!s) return
  try {
    s.setItem(NOTIFIED_KEY, JSON.stringify(keys))
  } catch (e) {
    /* 配额满了就放弃，最多再提醒一次 */
  }
}

/* ---------------- 触发时机 ---------------- */

/**
 * 根据一条 game.response 的 path 推进触发状态机。
 *
 * 出击：`api_req_map/start` 记下离港，回港的 `api_port/port` 才检查；
 *       开游戏首次加载也会发 port，没有离港标记就不会误报。
 * 远征：`api_mission/return_list`（领取远征）只会在回港时出现，直接检查；
 *       也接受 `api_get_member/mission`（poi 自己的远征归来检查也用它）。
 *
 * @returns {{ check: boolean, state: object }}
 */
export function nextTriggerState(path, state) {
  const out = {
    sortiePending: !!(state && state.sortiePending),
    expeditionPending: !!(state && state.expeditionPending),
  }
  if (path === '/kcsapi/api_req_map/start') out.sortiePending = true
  if (path === '/kcsapi/api_mission/start') out.expeditionPending = true

  let check = false
  if (path === '/kcsapi/api_port/port' && out.sortiePending) {
    out.sortiePending = false
    check = true
  }
  if (path === '/kcsapi/api_mission/return_list' && out.expeditionPending) {
    out.expeditionPending = false
    check = true
  }
  if (path === '/kcsapi/api_get_member/mission' && out.expeditionPending) {
    // 派远征后游戏会立刻刷新一次远征列表，这里就把它当作检查点。远征不涨级，
    // 所以「派出后检查」和「领取时检查」对等级判定是等价的；两者还共享同一个
    // 去重键，不会重复弹。没派过远征时（如 poi 刚重启）走 return_list 那条兜底。
    // 放行后清掉标记，避免同一次远征的多次列表刷新反复检查。
    out.expeditionPending = false
    check = true
  }
  return { check, state: out }
}

/* ---------------- 待提醒的船 ---------------- */

/**
 * 从一次快照里算出该提醒谁。全部参数显式传入，不读全局 store，方便测试。
 *
 * @param {object} args
 * @param {object} args.ships        info.ships（键为实例 id）
 * @param {Array}  args.fleets       info.fleets（每项含 api_ship 数组）
 * @param {object} args.$ships       const.$ships（舰娘 master）
 * @param {object} args.$upgrades    const.$shipUpgrades
 * @param {Array}  args.favorites    收藏的实例 id
 * @param {Array}  args.notified     已提醒过的 key
 * @returns {Array<{key,id,name,toName,level,now}>}
 */
export function collectReadyShips({ ships, fleets, $ships, $upgrades, favorites, notified }) {
  if (!ships || !fleets || !$ships) return []

  // 全部编队（第一～第四舰队）的船，去重；-1 是空位
  const inFleet = new Set()
  for (const fleet of fleets) {
    const list = fleet && fleet.api_ship
    if (!Array.isArray(list)) continue
    for (const id of list) if (id > 0) inFleet.add(id)
  }
  const fav = new Set(favorites || [])
  const done = new Set(notified || [])
  const out = []
  for (const id of inFleet) {
    if (!fav.has(id)) continue
    const ship = ships[id]
    if (!ship || !ship.api_ship_id) continue
    const master = $ships[ship.api_ship_id]
    if (!master) continue
    const chain = buildChain(master.api_id, $ships, $upgrades)
    if (!chain.length) continue // 已改完
    const now = Number(ship.api_lv) || 0
    // 逐形态检查，而不是只取 chain[0]：船可以一直不改、直接练到改二的等级，
    // 这时「改」和「改二」各自到级，应各提示一次。去重键是 实例id:目标形态id，
    // 所以同一个目标形态不会重复提示，不同形态互不干扰。
    for (const step of chain) {
      const needLevel = Number(step.level) || 0
      if (now < needLevel) continue // 只看等级，不看材料
      const key = `${id}:${step.toId}`
      if (done.has(key)) continue // 每个目标形态只提示一次
      out.push({
        key,
        id,
        name: tr(master.api_name),
        toName: tr(step.toName),
        level: needLevel,
        now,
      })
    }
  }
  out.sort((a, b) => a.id - b.id)
  return out
}

/** 通知正文：一条消息列出所有新达标的船 */
export function formatNotify(list) {
  const parts = list.map((s) => `${s.name} → ${s.toName}（Lv.${s.level}）`)
  return t('notify.ready', { list: parts.join('；') })
}

/* ---------------- 一次检查 ---------------- */

/**
 * 处理一条响应。返回新的触发状态；side effect（发通知、写去重键）都走 ctx 注入。
 * ctx: { trigger, snapshot(), settings, notify(msg), saveNotified(keys) }
 */
export function handleResponse(detail, ctx) {
  const path = detail && detail.path
  const next = nextTriggerState(path, ctx.trigger)
  if (!next.check) return next.state
  if (ctx.settings && ctx.settings.notifyReady === false) return next.state

  const snap = ctx.snapshot ? ctx.snapshot() : {}
  const notified = ctx.readNotified ? ctx.readNotified() : []
  const ready = collectReadyShips({
    ships: snap.ships,
    fleets: snap.fleets,
    $ships: snap.$ships,
    $upgrades: snap.$upgrades,
    favorites: snap.favorites,
    notified,
  })
  if (!ready.length) return next.state

  // 语言跟随插件设置（面板未打开时 App 不会调用 setLang，这里补上）
  initLang()
  const lang = ctx.settings && ctx.settings.lang
  if (lang && lang !== 'auto') setLang(lang)
  // 通知与去重互不牵连：通知抛错时也要把去重写下去，否则下次回港又弹一遍；
  // 反过来 localStorage 写失败（配额满）也不能把通知吞掉，用户至少要看到这一次。
  try {
    ctx.notify(formatNotify(ready))
  } catch (e) {
    /* 通知失败不影响去重 */
  }
  if (ctx.saveNotified) {
    try {
      ctx.saveNotified([...notified, ...ready.map((s) => s.key)])
    } catch (e) {
      /* 写盘失败下次可能再提醒一次，好过整个检查崩掉 */
    }
  }
  return next.state
}

/* ---------------- 事件绑定 ---------------- */

/**
 * 把检查器挂到 poi 主窗口。deps 全部可注入，缺省走 poi 全局。
 * 返回卸载函数，供 pluginWillUnload 调用。
 */
export function attachReadyNotify(deps = {}) {
  const addEventListener = deps.addEventListener || ((fn) => window.addEventListener('game.response', fn))
  const removeEventListener =
    deps.removeEventListener || ((fn) => window.removeEventListener('game.response', fn))
  const notify = deps.notify || ((msg) => window.notify(msg))
  const storage = deps.storage
  let trigger = { sortiePending: false, expeditionPending: false }

  const onResponse = (e) => {
    try {
      trigger = handleResponse(e && e.detail, {
        trigger,
        snapshot: deps.snapshot,
        settings: deps.settings ? deps.settings() : loadSettings(),
        readNotified: () => readNotified(storage),
        saveNotified: (keys) => writeNotified(keys, storage),
        notify,
      })
    } catch (err) {
      /* 提醒失败绝不能影响游戏 */
    }
  }
  addEventListener(onResponse)
  return () => removeEventListener(onResponse)
}
