import { dataVersion, getData } from './dataset'
import { findUpgrade, formDepths, stepOf } from './util'

/**
 * 装备反查：从「改造赠送的装备」反查「哪艘船在哪一步给」。
 *
 * 奖励表 REWARDS 是按「改造后的形态 id」存的（改完拿什么），所以要反过来用：
 * 先用母港主表建一张 toId → 前置形态 的表，再和 REWARDS 对撞。
 *
 * 中文名来自中文 wiki 的「模块:舰娘装备数据改」（tools/build-names.py 生成
 * equipcn.json 时一起产出），日文名走 KC3 那套（names.json）。搜索同时认三种：
 * 中文名、日文名、带 # 的编号（#36），并且做了汉字数字折叠——搜「91」能命中
 * 「九一式」。纯数字不按编号匹配：搜「91」要的是穿甲弹/高射装置，不该冒出
 * 恰好编号 91 的那件装备。
 */


/** 装备中文名（中文 wiki 没有收录时返回空串） */
export function equipCN(id) {
  const cn = (getData().equipcn && getData().equipcn.n) || {}
  return cn[String(id)] || ''
}

/** 装备日文名（内置表；母港数据到齐时界面应优先用母港的 api_name） */
export function equipJP(id) {
  const eq = (getData().names && getData().names.eq) || {}
  return eq[String(id)] || ''
}

/**
 * 旧字形 → 简体：只用于「搜索匹配」，显示仍用原名。
 *
 * 游戏里的装备名是日文（「九一式徹甲弾」），玩家习惯打简体（「91彻甲弹」），
 * 两边字形不同就直接搜不到了。收的是装备名里高频出现的那些字，不追求完整的
 * 简繁转换表——宁可少收几个，也不要把「発」这类日本新字体映射错。
 */
const VAR = {
  徹: '彻', 弾: '弹', 彈: '弹', 電: '电', 艦: '舰', 機: '机', 砲: '炮', 銃: '铳',
  戦: '战', 戰: '战', 増: '增', 噴: '喷', 発: '发', 發: '发', 試: '试', 製: '制',
  裝: '装', 偵: '侦', 観: '观', 觀: '观', 測: '测', 対: '对', 對: '对',
  聴: '听', 聽: '听', 響: '响', 続: '续', 續: '续', 陸: '陆', 隊: '队',
  風: '风', 雲: '云', 霧: '雾', 龍: '龙', 鳳: '凤', 鶴: '鹤', 鷹: '鹰',
  島: '岛', 陽: '阳', 時: '时', 間: '间', 備: '备', 個: '个', 撃: '击', 擊: '击',
  魚: '鱼', 號: '号', 條: '条', 変: '变', 變: '变', 連: '连', 単: '单', 單: '单',
  雙: '双', 級: '级', 図: '图', 圖: '图', 鉄: '铁', 鐵: '铁', 銅: '铜', 銀: '银',
  鉛: '铅', 薬: '药', 藥: '药', 圧: '压', 壓: '压', 気: '气', 氣: '气',
  視: '视', 長: '长', 門: '门', 動: '动', 進: '进', 補: '补', 給: '给',
  強: '强', 飛: '飞',
}
const VAR_RE = new RegExp('[' + Object.keys(VAR).join('') + ']', 'g')

/** 旧字形压成简体，让「彻甲」也能命中「徹甲」 */
function simp(s) {
  return s.replace(VAR_RE, (c) => VAR[c] || c)
}

const NUM = { 零: '0', 〇: '0', 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9' }
const NUM_RE = /[零〇一二三四五六七八九]/g

/** 全角→半角、去空格、小写：搜索两边都过一遍，避免「１２.７ｃｍ」这种输入搜不到 */
function fold(s) {
  return String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
}

/** 名字里的汉字数字换成阿拉伯数字：「九一式」→「91式」，这样搜 91 也能命中 */
function digitize(s) {
  return s.replace(NUM_RE, (c) => NUM[c])
}

let INDEX = null
let INDEX_VER = -1

function index() {
  const ver = dataVersion()
  if (INDEX && INDEX_VER === ver) return INDEX
  const data = getData()
  const cnMap = (data.equipcn && data.equipcn.n) || {}
  const jpMap = (data.names && data.names.eq) || {}
  const ids = new Set(Object.keys(cnMap).concat(Object.keys(jpMap)))
  const out = []
  for (const id of ids) {
    const cn = equipCN(id)
    const jp = equipJP(id)
    const cnF = simp(fold(cn))
    const jpF = simp(fold(jp))
    out.push({
      id: Number(id),
      cn,
      jp,
      cnF,
      jpF,
      // 汉字数字折叠只在这里算一次。searchEquip 每次按键都要扫全表，
      // 放到热路径里等于每条装备做两遍正则替换（索引有上千条）
      cnD: digitize(cnF),
      jpD: digitize(jpF),
      // 编号一条独立的匹配通道：必须输入 #36 才命中，纯数字 36 不走这里
      tag: '#' + id,
    })
  }
  out.sort((a, b) => a.id - b.id)
  INDEX = out
  INDEX_VER = ver
  return out
}

/**
 * 按名字 / 编号搜装备。只做名字这一层，返回按相关度排好的候选。
 *
 * 打分为的是让「刚输入一半」时最想看到的那件排在前面：完全相等 > 前缀 > 包含 >
 * 只匹配日文名 > 汉字数字折叠 > 带 # 的编号。要连「有没有改造来源」一起排，
 * 用 lookupEquip。
 *
 * 编号只在带 # 时匹配：搜「91」是找名字里的九一式，不该被编号恰好 91 的装备抢走。
 */
export function searchEquip(query, limit = 20) {
  const q = simp(fold(query))
  if (!q) return []
  const qd = digitize(q)
  const hits = []
  for (const e of index()) {
    let score = -1
    if (e.cnF && e.cnF === q) score = 0
    else if (e.cnF && e.cnF.startsWith(q)) score = 1
    else if (e.cnF && e.cnF.indexOf(q) >= 0) score = 2
    else if (e.jpF === q) score = 2
    else if (e.jpF && e.jpF.indexOf(q) >= 0) score = 3
    // 汉字数字再比一次：两边都折成阿拉伯数字，「91」才找得到「九一式」
    else if (e.cnD.indexOf(qd) >= 0 || e.jpD.indexOf(qd) >= 0) score = 4
    // 编号必须带 #：纯数字 91 留给上面的汉字数字折叠，不要落到 id===91 上
    else if (e.tag === q) score = 5
    if (score < 0) continue
    hits.push({ ...e, score })
  }
  hits.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score
    if (a.cn.length !== b.cn.length) return a.cn.length - b.cn.length
    return a.id - b.id
  })
  return hits.slice(0, limit)
}

/* ------------------------------------------------------------------ */
/* 来源索引：equipId → [{ 前置形态, 目标形态, 等级, 材料, 星级 }]      */
/* ------------------------------------------------------------------ */

const SOURCES = { ref: null, upg: null, ver: -1, map: {} }

function buildSources($ships, upgrades) {
  const ver = dataVersion()
  if (!$ships) {
    SOURCES.ref = null
    SOURCES.upg = null
    SOURCES.ver = ver
    SOURCES.map = {}
    return SOURCES
  }
  if (SOURCES.ref === $ships && SOURCES.upg === upgrades && SOURCES.ver === ver) return SOURCES

  // toId → 能改到它的前置形态（一次遍历，别在 REWARDS 里逐个全表搜）
  const backs = {}
  for (const k in $ships) {
    const s = $ships[k]
    if (!s) continue
    const t = Number(s.api_aftershipid) || 0
    if (!t) continue
    ;(backs[t] || (backs[t] = [])).push(s)
  }
  const depth = formDepths($ships)

  const map = {}
  const rewards = getData().rewards || {}
  for (const toKey in rewards) {
    const to = $ships[toKey]
    if (!to) continue
    const r = rewards[toKey]
    const ids = (r && r.i) || []
    if (!ids.length) continue
    for (const cur of backs[to.api_id] || []) {
      // 回改（改二重 → 改二）不算来源：主列表也不把回改当一步，两边口径要一致
      if ((depth[to.api_id] || 0) <= (depth[cur.api_id] || 0)) continue
      let level = cur.api_afterlv || 0
      if (!level) {
        const up = findUpgrade(upgrades, cur.api_id, to.api_id, 0)
        level = (up && up.api_upgrade_level) || 0
      }
      const step = stepOf(cur, to, upgrades, level)
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i]
        ;(map[id] || (map[id] = [])).push({
          fromId: cur.api_id,
          fromName: cur.api_name,
          toId: to.api_id,
          toName: to.api_name,
          level: step.level,
          star: ((r.st || [])[i]) || 0,
          steel: step.steel,
          ammo: step.ammo,
          blueprint: step.blueprint,
          report: step.report,
          catapult: step.catapult,
          gunmat: step.gunmat,
          airmat: step.airmat,
          newarm: step.newarm,
          factory: step.factory,
          revmat: step.revmat,
          equipCost: step.equipCost,
        })
      }
    }
  }
  SOURCES.ref = $ships
  SOURCES.upg = upgrades
  SOURCES.ver = ver
  SOURCES.map = map
  return SOURCES
}

/**
 * 某件装备的全部改造来源，按「现在就能改 > 差几级 > 还没这艘船」排序。
 *
 * owned 是「编成 id → 母港里那份的等级」，同一条改造线有多份副本时取最高级
 * （练到最高那份最可能去改）。
 */
export function equipSources(equipId, $ships, upgrades, owned) {
  const list = buildSources($ships, upgrades).map[equipId] || []
  return list
    .map((s) => {
      const raw = owned && owned[s.fromId]
      const lv = raw == null ? null : Number(raw)
      // 0 现在就能改 / 1 有船但等级不够 / 2 没有这艘船
      return {
        ...s,
        ownedLevel: lv,
        status: lv == null ? 2 : lv >= s.level ? 0 : 1,
        gap: lv == null ? 0 : Math.max(0, s.level - lv),
      }
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status - b.status
      if (a.status === 1 && a.gap !== b.gap) return a.gap - b.gap
      if (a.level !== b.level) return a.level - b.level
      return a.fromId - b.fromId
    })
}

/** 有改造来源的装备件数（面板空状态提示用） */
export function equipSourceTotal($ships, upgrades) {
  return Object.keys(buildSources($ships, upgrades).map).length
}

/**
 * 面板用的一次调用：搜名字 → 每件装备附上排好序的来源 → 有来源的排前面。
 *
 * 名字命中的装备远多于 20 件（搜「炮」几十条），多搜一些再按「有没有来源」重排，
 * 否则前 20 条可能全是没来源的、真正能练的反而被截掉。
 */
export function lookupEquip(query, ctx, limit = 20) {
  const { $ships, upgrades, owned } = ctx || {}
  buildSources($ships, upgrades)
  return searchEquip(query, 80)
    .map((e) => ({ ...e, sources: equipSources(e.id, $ships, upgrades, owned) }))
    .sort((a, b) => {
      if ((a.sources.length > 0) !== (b.sources.length > 0)) return a.sources.length > 0 ? -1 : 1
      if (a.score !== b.score) return a.score - b.score
      return a.id - b.id
    })
    .slice(0, limit)
}

/** 编成 id → 母港里最高等级（同一艘舰有多份时取最高，练得最高的那份最可能拿去改） */
export function ownedLevels(ownedShips) {
  const out = {}
  if (!ownedShips) return out
  for (const k in ownedShips) {
    const s = ownedShips[k]
    if (!s || !s.api_ship_id) continue
    const id = Number(s.api_ship_id)
    const lv = Number(s.api_lv) || 0
    if (out[id] == null || lv > out[id]) out[id] = lv
  }
  return out
}
