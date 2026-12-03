import REWARDS from './data/rewards.json'
import CONSISTENCY from './data/consistency.json'
import DEV_TORCH from './data/devtorch.json'
import NAMES from './data/names.json'
import WIKI_REMODEL from './data/remodelwiki.json'

export { REWARDS, DEV_TORCH, CONSISTENCY, NAMES, WIKI_REMODEL }

/** 材料定义：res = info.resources 下标（poi 的 resources 顺序：
 *  0 燃料 / 1 弹药 / 2 钢材 / 3 铝 / 4 高速建造材 / 5 高速修复材 / 6 开发资材 / 7 改修资材）；
 *  useitemId = 道具的固定 api_id，优先按 id 认；useitem / aliases 是按 api_name 反查的兜底。
 *  注意：中文补丁（poi-plugin-kancolle-chs）会把 api_name 改成中文，只认日文名会全部读到「未知」。 */
export const MATERIALS = [
  { key: 'steel', name: '钢材', res: 2, always: true },
  { key: 'ammo', name: '弹药', res: 1, always: true },
  { key: 'devmat', name: '开发资材', res: 6, always: true },
  { key: 'torch', name: '高速建造材', res: 4, always: true },
  {
    key: 'overseas', name: '海外舰最新技术', useitem: '海外艦最新技術', useitemId: 100,
    aliases: ['海外舰最新技术', '海外艦最新技術'],
  },
  {
    key: 'blueprint', name: '改装设计图', useitem: '改装設計図', useitemId: 58,
    aliases: ['改装设计图'],
  },
  {
    key: 'report', name: '战斗详报', useitem: '戦闘詳報', useitemId: 78,
    aliases: ['战斗详报'],
  },
  {
    key: 'catapult', name: '甲板弹射器', useitem: '試製甲板カタパルト', useitemId: 65,
    aliases: ['试制甲板弹射器'],
  },
  {
    key: 'gunmat', name: '新型炮熕兵装资材', useitem: '新型砲熕兵装資材', useitemId: 75,
    aliases: ['新型炮熕兵装资材', '新型火炮兵装资材'],
  },
  {
    key: 'airmat', name: '新型航空兵装资材', useitem: '新型航空兵装資材', useitemId: 77,
    aliases: ['新型航空兵装资材'],
  },
  {
    key: 'newarm', name: '新型兵装资材', useitem: '新型兵装資材', useitemId: 94,
    aliases: ['新型兵装资材', '新型兵装資材'],
  },
  {
    key: 'factory', name: '工厂资源', useitem: '工廠資源', useitemId: 104,
    aliases: ['工厂资源', '工廠資源'],
  },
  // 改修资材在 poi 的 resources[7] 里，和 useitem id 4 是同一份库存。
  { key: 'revmat', name: '改修资材', res: 7, always: false },
]


export const STEP_FIELDS = MATERIALS.map((m) => m.key)

/**
 * 材料筛选的可选项：MATERIALS 的 13 种 + 「消耗装备」。
 *
 * 消耗装备（equipCost：熟练瞭望员★MAX、21 号电探★+4 之类）不算道具库存，
 * 所以不在 MATERIALS 里，但玩家筛「哪些改造要吃装备」同样关心，补成第 14 项。
 *
 * 位下标 = 数组下标，**只能往后追加，不要重排**：用户 localStorage 里存的是
 * 键名（blueprint 这种），重排本身不会错，但 FILTER_BITS 一旦跟着变，
 * 同一行数据的 mask 与选择器的位就对不上了。
 */
export const EQUIP_COST_KEY = 'equipCost'
export const FILTER_KEYS = STEP_FIELDS.concat([EQUIP_COST_KEY])

/** 材料键 → 位 */
export const FILTER_BITS = FILTER_KEYS.reduce((map, key, i) => {
  map[key] = 1 << i
  return map
}, {})

/**
 * 一条改造链用到哪些材料：用到位就置 1。
 *
 * 筛选时不再逐行 × 逐材料地扫 steps（300 艘 × 14 项 × 每链几步），
 * 建行时算一次 mask，之后筛选只是两次位运算。
 */
export function matMask(steps) {
  let mask = 0
  for (const s of steps) {
    for (const key of STEP_FIELDS) if (s[key] > 0) mask |= FILTER_BITS[key]
    if (s.equipCost && s.equipCost.length) mask |= FILTER_BITS[EQUIP_COST_KEY]
  }
  return mask
}

/** 材料筛选判定：`need` 里的位必须全中，`skip` 里的位必须全无 */
export function maskHit(mask, need, skip) {
  return (mask & need) === need && (mask & skip) === 0
}

/** 舰名翻译（装了 poi-plugin-translator 之类的插件时用译文，否则回退原名） */
export function tr(name) {
  if (!name) return ''
  try {
    const resources = window.i18n && window.i18n.resources
    if (resources && typeof resources.__ === 'function') {
      const translated = resources.__(name)
      if (translated) return translated
    }
  } catch (e) {
    /* ignore */
  }
  return name
}

/** 数字分组：复用同一个 formatter。面板一次渲染要格式化上千个数字，
 *  每次都 toLocaleString('en-US') 会反复查 locale 数据，300 艘时能看出差别 */
const NUM_FMT = new Intl.NumberFormat('en-US')

export function fmt(n) {
  if (!n) return '0'
  return NUM_FMT.format(Number(n))
}

/** 数据过期线：wiki 大约每季大更一次，超过这个天数就在页脚标黄提醒刷数据 */
const DATA_STALE_DAYS = 120

/**
 * 页脚显示的「数据日期」：把 `remodelwiki._meta.fetched`（构建时写入的 UTC 时间戳）
 * 换成本地日期，并算出距今天数。
 *
 * 只用于展示，不参与任何等级 / 材料计算——材料永远以 wiki 记录为准，跟日期无关。
 * 第二个参数只为测试注入 `_meta`，生产代码别传。
 */
export function wikiDataMeta(now = Date.now(), meta = (WIKI_REMODEL && WIKI_REMODEL._meta) || {}) {
  const at = meta && meta.fetched ? new Date(meta.fetched) : null
  const entries = (meta && meta.entries) || 0
  if (!at || Number.isNaN(at.getTime())) return { date: '', entries, days: 0, stale: false }
  const p2 = (n) => String(n).padStart(2, '0')
  const date = `${at.getFullYear()}-${p2(at.getMonth() + 1)}-${p2(at.getDate())}`
  // 时间戳在未来（改过系统时间 / 时区跳变）时按 0 天算，不要出现负数
  const days = Math.max(0, Math.floor((now - at.getTime()) / 86400000))
  return { date, entries, days, stale: days > DATA_STALE_DAYS }
}

/**
 * 在 api_mst_shipupgrade 中查找某条改造线所需特殊材料。
 * 该表字段：api_current_ship_id(改造前) / api_id(改造后) /
 * api_drawing_count(设计图) / api_catapult_count(甲板) / api_report_count(详报) /
 * api_arms_mat_count(炮熕) / api_aviation_mat_count(航空) / api_boiler_count(高压缶) /
 * api_tech_count(海外艦最新技術！名字像开发资材但不是，见 useitem id 100)。
 *
 * 注意：这张表**不记录**开发资材、高速建造材、工厂资源，也不记录任何装备前置条件
 * （如青叶改侦要熟练瞭望员★MAX / 21号对空电探★+4）。那些只能靠 wiki 等外部数据。
 */
/**
 * 按「改造前 id」给升级表建索引。findUpgrade 在 buildChain 里对每艘船的每一步、
 * 装备反查里对每件奖励都要调用，原实现每次都遍历整张表（上千条）；
 * 升级表在母港数据到齐后是同一份引用，按引用缓存一次即可。
 */
let UPGRADE_INDEX = { ref: null, map: null }

function upgradesByFrom(upgrades) {
  if (!upgrades || !upgrades.length) return null
  if (UPGRADE_INDEX.ref === upgrades) return UPGRADE_INDEX.map
  // Map 而非普通对象：保留键的原始类型，和原来的 `u.api_current_ship_id !== fromId`
  // 严格比较口径一致（字符串 "50" 与数字 50 不该混为一谈）
  const map = new Map()
  for (const u of upgrades) {
    if (!u || u.api_current_ship_id == null) continue
    const k = u.api_current_ship_id
    let list = map.get(k)
    if (!list) map.set(k, (list = []))
    list.push(u)
  }
  UPGRADE_INDEX = { ref: upgrades, map }
  return map
}

export function findUpgrade(upgrades, fromId, toId, level) {
  const byFrom = upgradesByFrom(upgrades)
  if (!byFrom) return null
  const cands = byFrom.get(fromId)
  if (!cands) return null
  let hit = null
  for (let i = 0; i < cands.length; i++) {
    const u = cands[i]
    if (toId && u.api_id !== toId) continue
    // 给了等级就优先取等级正好吻合的那条；都不吻合时退回第一个候选
    if (level && u.api_upgrade_level === level) return u
    if (!hit) hit = u
  }
  return hit
}

/** 兜底：按钢材消耗推算开发资材（水母/特殊舰用表，其它走阈值公式） */
function fallbackDevmat(steel, blueprint) {
  if (blueprint > 0) return 0
  if (!steel || steel < 4500) return 0
  if (steel < 5500) return 10
  if (steel < 6500) return 15
  return 20
}

function devtorchOf(shipId) {
  const v = DEV_TORCH[shipId]
  return v ? { devmat: v[0] || 0, torch: v[1] || 0 } : { devmat: 0, torch: 0 }
}

/**
 * 形态深度：从「基础形态」（没有任何形态能改到它）出发需要走几步。
 *
 * 注意不能用 api_id 大小判断先后——金剛改是 209、金剛改二是 149，改二的编号反而更小。
 * 深度才是可靠的「谁更晚」判据：改二重只在改二之后出现，深度必然更大。
 * 有环时第一次赋值即止，后续回边不会改写已有深度。
 */
let DEPTH_CACHE = { ref: null, map: {} }

export function formDepths($ships) {
  if (!$ships) return {}
  if (DEPTH_CACHE.ref === $ships) return DEPTH_CACHE.map

  const hasPred = {}
  for (const k in $ships) {
    const s = $ships[k]
    if (!s) continue
    const t = Number(s.api_aftershipid) || 0
    if (t) hasPred[t] = true
  }

  const depth = {}
  const assign = (start) => {
    let cur = start
    let d = 0
    while (cur && depth[cur] === undefined) {
      const node = $ships[cur]
      if (!node) break
      depth[cur] = d
      const next = Number(node.api_aftershipid) || 0
      if (!next || !$ships[next]) break
      cur = next
      d += 1
    }
  }

  // 从基础形态出发（绝大多数形态都在这里被赋值）
  for (const k in $ships) {
    const s = $ships[k]
    if (s && !hasPred[s.api_id]) assign(s.api_id)
  }
  // 兜底：只属于环、够不到基础形态的（正常数据里没有，防止深度全 0 把整条链判成回改）
  for (const k in $ships) {
    const s = $ships[k]
    if (s && depth[s.api_id] === undefined) assign(s.api_id)
  }

  DEPTH_CACHE = { ref: $ships, map: depth }
  return depth
}

/** 从改造表里找后继（api_aftershipid 缺失时兜底），取深度最大的一个。
 *  走的是 `upgradesByFrom` 建好的索引：这一步在「母港数据缺 aftershipid」的形态上
 *  每艘船都会跑一次，没必要每次都把上千条升级表从头扫到尾。 */
function upgradeTargets(upgrades, fromId, depth) {
  const out = []
  const byFrom = upgradesByFrom(upgrades)
  const cands = byFrom ? byFrom.get(fromId) : null
  if (!cands) return out
  for (let i = 0; i < cands.length; i++) {
    const u = cands[i]
    if (u && u.api_id !== fromId) out.push(u)
  }
  out.sort((a, b) => (depth[b.api_id] || 0) - (depth[a.api_id] || 0))
  return out
}

/**
 * 一条改造步骤的全部字段：等级、四项材料、赠送装备。
 *
 * 抽出来是为了让「主列表的改造链」和「装备反查」用同一套口径——反查要给
 * 每件装备列出「哪艘船在哪一步给」，如果那边自己再算一遍，迟早会和链上不一致。
 */
export function stepOf(cur, to, upgrades, level, useWiki = true) {
  const up = findUpgrade(upgrades, cur.api_id, to.api_id, level)
  const steel = cur.api_afterfuel || 0
  const ammo = cur.api_afterbull || 0
  const blueprint = up ? up.api_drawing_count || 0 : 0
  const extra = devtorchOf(cur.api_id)
  // 下面这一整套是「wiki 没记录时的兜底」：api_tech_count 是海外舰最新技术
  // (useitem 100)，不是开发资材；开发资材只能靠旧兜底表 + 钢材阈值公式。
  const devmat = extra.devmat || fallbackDevmat(steel, blueprint)
  // 高温高压缶 / 装甲材在游戏里属于「被吃掉的装备」，不是道具栏里的 useitem，
  // 单独放进 equipCost，避免出现「拥有 ?」。
  const equipCost = []
  if (up && up.api_boiler_count) {
    equipCost.push({ name: '新型高温高圧缶', n: up.api_boiler_count })
  }
  if (up && up.api_armor_mat_count) {
    equipCost.push({ name: '新型装甲材', n: up.api_armor_mat_count })
  }
  const step = {
    fromId: cur.api_id,
    fromName: cur.api_name,
    toId: to.api_id,
    toName: to.api_name,
    fromStype: cur.api_stype,
    toStype: to.api_stype,
    level,
    steel,
    ammo,
    devmat,
    torch: extra.torch,
    blueprint,
    overseas: up ? up.api_tech_count || 0 : 0,
    report: up ? up.api_report_count || 0 : 0,
    catapult: up ? up.api_catapult_count || 0 : 0,
    gunmat: up ? up.api_arms_mat_count || 0 : 0,
    airmat: up ? up.api_aviation_mat_count || 0 : 0,
    newarm: 0,
    factory: 0,
    revmat: 0,
    equipCost,
    otherCost: [],
    reward: REWARDS[to.api_id] || null,
  }

  // 道具类材料（图纸 / 详报 / 工厂资源 / 开发资材 / 消耗装备…）以舰娘百科
  // 「模块:舰娘数据」为准：游戏表里根本没有这些字段，只能靠 wiki。
  // 多分支形态先用 `fromId-toId` 精确键，普通情况用 `fromId` 键。
  const table = WIKI_REMODEL.ships || {}
  const wiki = table[`${cur.api_id}-${to.api_id}`] || table[cur.api_id]
  if (useWiki && wiki && wiki.toId === to.api_id) {
    // `src === 'en'` 是中文模块整条记录缺失、用英文 wiki 补的步骤。英文表只记了
    // 图纸 / 详报 / 甲板 / 炮熕 / 航空 / 开发资材这几项，没记海外舰最新技术、新型
    // 兵装资材之类——这些「没写」不能当成「不要」，否则会把游戏表里的值抹成 0。
    const partial = wiki.src === 'en'
    for (const key of STEP_FIELDS) {
      if (partial && wiki[key] === undefined) continue
      if (key === 'steel' || key === 'ammo') {
        // 钢材 / 弹药反过来：以游戏表为准。api_afterfuel / api_afterbull 是官方
        // 写死在 master 里的消耗值，客户端自己改造时就用它算账，不会有人工誊抄错误；
        // wiki 这两列反而经常对新改造留空（写 0）。所以游戏给了正数就用游戏的，
        // 游戏为 0（进游戏前没读到 $ships、或该形态无改造数据）才回退 wiki。
        step[key] = Number(step[key]) || Number(wiki[key]) || 0
      } else {
        // 其它道具写 0 就是「不要」，必须覆盖掉 game 表和阈值公式的估算。
        step[key] = Number(wiki[key]) || 0
      }
    }
    step.level = Number(wiki.level) || level
    if (!partial) {
      step.equipCost = (wiki.equipCost || []).map((e) => ({ name: e.name, n: Number(e.n) || 0 }))
    } else if (wiki.equipCost) {
      // 英文补录的消耗装备与游戏表合并：游戏已经给了高压缶 / 装甲材就留着，只补新名字
      for (const e of wiki.equipCost) {
        const n = Number(e.n) || 0
        if (n && !step.equipCost.some((x) => x.name === e.name)) step.equipCost.push({ name: e.name, n })
      }
    }
    step.otherCost = (wiki.other || []).slice()
    step.wikiCode = wiki.code || ''
  }
  return step
}

/**
 * 从某个形态出发，走出完整的改造链。
 *
 * api_aftershipid 只给出唯一后继，而一部分舰娘可以来回改（大和改二 ⇄ 大和改二重、
 * 夕張改二 ⇄ 改二特 ⇄ 改二丁、榛名改二 ⇄ 改二乙 ⇄ 改二丙 …）。这些「回改」步骤有两个问题：
 *  1. 会让链条绕圈、把同一艘船的消耗算两遍；
 *  2. 回改目标其实是更早的形态，不该提醒玩家去改。
 * 因此只在「进阶」方向（形态深度变大）上前进，回改的一步既不展示也不计入汇总；
 * 最后一步若还能改回去，用 reversible 标记出来给界面提示。
 */
export function buildChain(fromId, $ships, upgrades, maxSteps = 6, useWiki = true) {
  const steps = []
  const seen = { [fromId]: true }
  const depth = formDepths($ships)
  let cur = $ships[fromId]
  let guard = 0
  while (cur && guard < maxSteps) {
    guard += 1

    let toId = Number(cur.api_aftershipid) || 0
    let level = cur.api_afterlv || 0
    if (!toId) {
      // 官方改造表里还有记录、但母港数据没给后继（个别改裝形态会这样）
      const cands = upgradeTargets(upgrades, cur.api_id, depth)
      if (!cands.length) break
      toId = cands[0].api_id
      level = level || cands[0].api_upgrade_level || 0
    }
    const to = $ships[toId]
    if (!to) break
    // 已走过（环），或目标形态比当前更早（深度不变/更小）→ 回改步骤，到此为止
    if (seen[toId] || (depth[toId] || 0) <= (depth[cur.api_id] || 0)) break

    steps.push({
      ...stepOf(cur, to, upgrades, level, useWiki),
      rewardAlt: (CONSISTENCY[toId] && CONSISTENCY[toId].eq) || null,
    })

    seen[toId] = true
    cur = to
  }

  // 最后一形态若还能改回上一形态，标出来（不计入汇总，仅界面提示）
  if (steps.length) {
    const last = steps[steps.length - 1]
    const back = Number(($ships[last.toId] || {}).api_aftershipid) || 0
    if (back && seen[back]) last.reversible = true
  }
  return steps
}

export function emptyCost() {
  const c = {}
  for (const k of STEP_FIELDS) c[k] = 0
  return c
}

export function sumSteps(steps) {
  const c = emptyCost()
  for (const s of steps) {
    for (const k of STEP_FIELDS) c[k] += s[k] || 0
  }
  return c
}

/** 消耗装备按名字汇总（星数要求写在名字里，同名同星才合并） */
export function sumEquipCost(steps) {
  const map = {}
  for (const s of steps) {
    for (const e of s.equipCost || []) map[e.name] = (map[e.name] || 0) + (e.n || 0)
  }
  return Object.keys(map)
    .map((name) => ({ name, n: map[name] }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'zh-Hans-CN'))
}

/**
 * 给「整块内容可点」的区域补键盘可达：这些区域里有嵌套按钮或长文本，
 * 不能直接换成 <button>，所以用 role="button" + 这个 keydown 兜住 Enter / Space。
 */
export function keyActivate(fn) {
  return (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault()
      fn(e)
    }
  }
}

/** 目标形态的步数限制：1..len；非法值当整条链 */
export function clampSteps(n, len) {
  const v = Math.round(Number(n))
  if (!v || v < 1) return len
  return v > len ? len : v
}

/**
 * 装备名：优先母港的 api_start2（永远是最新的），查不到再退回内置兜底表。
 * 兜底表覆盖到 2021 年前后的装备，用于 poi 还没收到 api_start2、或母港缓存太旧的情况。
 */
export function equipName(id, $equips) {
  const e = $equips && $equips[id]
  return (e && e.api_name) || NAMES.eq[id] || ''
}
