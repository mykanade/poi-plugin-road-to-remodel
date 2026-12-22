/* 改造链逻辑测试：重点验证「可来回改」的舰娘只算进阶方向，回改步骤不计入 */
import assert from 'node:assert'

import WIKI from '../src/data/remodelwiki.json'

import {
  FILTER_BITS,
  FILTER_KEYS,
  buildChain,
  clampSteps,
  maskHit,
  matMask,
  sumEquipCost,
  sumSteps,
  stepOf,
  wikiDataMeta,
} from '../src/util'

const $ships = {
  131: { api_id: 131, api_name: '大和', api_stype: 9, api_afterlv: 60, api_aftershipid: '136', api_afterfuel: 2500, api_afterbull: 3000 },
  136: { api_id: 136, api_name: '大和改', api_stype: 9, api_afterlv: 88, api_aftershipid: '911', api_afterfuel: 9900, api_afterbull: 9800 },
  911: { api_id: 911, api_name: '大和改二', api_stype: 8, api_afterlv: 93, api_aftershipid: '916', api_afterfuel: 3600, api_afterbull: 3300 },
  916: { api_id: 916, api_name: '大和改二重', api_stype: 8, api_afterlv: 93, api_aftershipid: '911', api_afterfuel: 3300, api_afterbull: 3600 },

  622: { api_id: 622, api_name: '夕張改二', api_stype: 3, api_afterlv: 86, api_aftershipid: '623', api_afterfuel: 1000, api_afterbull: 1000 },
  623: { api_id: 623, api_name: '夕張改二特', api_stype: 3, api_afterlv: 88, api_aftershipid: '624', api_afterfuel: 2000, api_afterbull: 2000 },
  624: { api_id: 624, api_name: '夕張改二丁', api_stype: 3, api_afterlv: 88, api_aftershipid: '622', api_afterfuel: 3000, api_afterbull: 3000 },

  // api_id 小的反而是后出的形态：金剛改 209 → 金剛改二 149
  209: { api_id: 209, api_name: '金剛改', api_stype: 9, api_afterlv: 75, api_aftershipid: '149', api_afterfuel: 2400, api_afterbull: 2400 },
  149: { api_id: 149, api_name: '金剛改二', api_stype: 9, api_afterlv: 75, api_aftershipid: '592', api_afterfuel: 3000, api_afterbull: 3000 },
  592: { api_id: 592, api_name: '金剛改二丙', api_stype: 9, api_afterlv: 90, api_aftershipid: '0', api_afterfuel: 4500, api_afterbull: 4500 },

  201: { api_id: 201, api_name: '吹雪改', api_stype: 2, api_afterlv: 70, api_aftershipid: '426', api_afterfuel: 240, api_afterbull: 240 },
  426: { api_id: 426, api_name: '吹雪改二', api_stype: 2, api_afterlv: 0, api_aftershipid: '0' },
}

const upgrades = [
  { api_current_ship_id: 136, api_id: 911, api_drawing_count: 3, api_report_count: 1, api_arms_mat_count: 3, api_boiler_count: 2, api_upgrade_level: 88 },
  { api_current_ship_id: 911, api_id: 916, api_drawing_count: 0, api_upgrade_level: 93 },
  { api_current_ship_id: 916, api_id: 911, api_drawing_count: 0, api_upgrade_level: 93 },
  { api_current_ship_id: 201, api_id: 426, api_drawing_count: 1, api_upgrade_level: 70 },
]

const ids = (chain) => chain.map((s) => s.toId)
// 这组夹具用的是手造的假船，关掉 wiki 覆盖，专门验证改造链遍历逻辑本身。
const build = (id) => buildChain(id, $ships, upgrades, 6, false)

// 1. 大和改 → 改二 → 改二重，回改（916→911）不出现
const c136 = build(136, $ships, upgrades)
assert.deepStrictEqual(ids(c136), [911, 916], '大和改的链应为 改二 → 改二重')
assert.ok(!c136.some((s) => s.fromId === 916), '不能出现 改二重 → 改二 的回改步骤')
assert.strictEqual(c136[c136.length - 1].reversible, true, '终点应标记可回改')
assert.strictEqual(c136[0].reversible, undefined, '非终点不标记')

// 2. 已是大和改二：只算 改二 → 改二重 这一步
const c911 = build(911, $ships, upgrades)
assert.deepStrictEqual(ids(c911), [916], '大和改二只应剩一步')
assert.strictEqual(c911[0].level, 93)
assert.strictEqual(c911[0].steel, 3600)
assert.strictEqual(c911[0].ammo, 3300)

// 3. 已是大和改二重：最终形态，没有待改造步骤
assert.deepStrictEqual(build(916, $ships, upgrades), [], '改二重不该被要求改回改二')

// 4. 夕張三形态环：623 → 624 累计，624 → 622 不出现
const c622 = build(622, $ships, upgrades)
assert.deepStrictEqual(ids(c622), [623, 624], '夕張应走完 特 → 丁')
assert.strictEqual(c622[c622.length - 1].reversible, true)
const c624 = build(624, $ships, upgrades)
assert.deepStrictEqual(ids(c624), [], '夕張改二丁不该被要求改回改二')

// 5. 汇总只包含进阶步骤的消耗
const cost = sumSteps(c136)
assert.strictEqual(cost.steel, 9900 + 3600, '钢材应只含 改→改二 与 改二→改二重')
assert.strictEqual(cost.ammo, 9800 + 3300)
assert.strictEqual(cost.blueprint, 3)
assert.strictEqual(cost.report, 1)
// 高温高压缶是「被吃掉的装备」，不再混进 useitem 汇总
assert.deepStrictEqual(c136[0].equipCost, [{ name: '新型高温高圧缶', n: 2 }])
assert.strictEqual(cost.boiler, undefined)

// 6. api_id 变小的正常改造步不能被误判成回改
assert.deepStrictEqual(ids(build(209, $ships, upgrades)), [149, 592], '金剛改应继续改二 → 改二丙')

// 7. 普通单线不受影响
assert.deepStrictEqual(ids(build(201, $ships, upgrades)), [426])
assert.deepStrictEqual(ids(build(426, $ships, upgrades)), [])

// 17. 目标形态：截断到第 n 步后，汇总只算到那一步
assert.strictEqual(clampSteps(undefined, 2), 2, '没设目标 = 整条链')
assert.strictEqual(clampSteps(9, 2), 2, '超过链长按整条链')
assert.strictEqual(clampSteps(0, 2), 2)
assert.strictEqual(clampSteps(1, 2), 1)
const onlyFirst = sumSteps(c136.slice(0, clampSteps(1, c136.length)))
assert.strictEqual(onlyFirst.steel, 9900, '只改一步时不该算改二重的钢材')
assert.strictEqual(onlyFirst.blueprint, 3)
assert.strictEqual(cost.steel, 9900 + 3600, '整条链仍然是两步之和')

// 9. api_tech_count 是「海外艦最新技術」(useitem 100)，不是开发资材。
//    用真实数据锁住：Richelieu改 → Deux 官方 tech=2 / 图纸=1，而 devtorch.json
//    里 392 = [30, 120]，正是 wiki 的真实消耗（开发资材30 / 高速建造材120）。
//    旧代码让 api_tech_count 抢先命中，把 30 盖成了 2。
const richelieuFrom = { api_id: 392, api_name: '黎塞留改', api_stype: 9, api_afterfuel: 9200, api_afterbull: 9600 }
const richelieuTo = { api_id: 969, api_name: '黎塞留 Deux', api_stype: 9 }
const richelieuUp = [{ api_current_ship_id: 392, api_id: 969, api_tech_count: 2, api_drawing_count: 1, api_upgrade_level: 85 }]
const richelieuStep = stepOf(richelieuFrom, richelieuTo, richelieuUp, 85)
assert.strictEqual(richelieuStep.overseas, 2, 'api_tech_count 应归到海外舰最新技术')
assert.strictEqual(richelieuStep.devmat, 30, '开发资材应取 devtorch 兜底表的 30，不被 api_tech_count 顶掉')
assert.strictEqual(richelieuStep.torch, 120, '高速建造材同样取兜底表')
assert.ok(!(richelieuStep.devmat === 2), '开发资材绝不能等于 api_tech_count')
// 汇总里也要单独带上这一列
assert.strictEqual(sumSteps([richelieuStep]).overseas, 2)

// 10. 道具类材料以舰娘百科「模块:舰娘数据」为准：wiki 有记录时按 wiki 走。
//     青叶改 → 青叶改侦：旧接口/devtorch 兜底表完全没有工厂资源和消耗装备。
const aoba = stepOf(
  { api_id: 264, api_name: '青葉改', api_stype: 5 },
  { api_id: 753, api_name: '青葉改偵', api_stype: 5 },
  [], 77,
)
assert.strictEqual(aoba.level, 77)
assert.strictEqual(aoba.steel, 760)
assert.strictEqual(aoba.ammo, 680)
assert.strictEqual(aoba.devmat, 120, 'wiki 的开发资材应盖掉旧兜底表的 60')
assert.strictEqual(aoba.torch, 36)
assert.strictEqual(aoba.factory, 4, '工厂资源必须来自 wiki')
assert.deepStrictEqual(aoba.equipCost, [
  { name: '熟练瞭望员(★MAX)', n: 2 },
  { name: '21号对空电探(★+4以上)', n: 1 },
], '装备是消耗品，不是前置条件')
assert.strictEqual(sumSteps([aoba]).factory, 4)

// 11. 钢材 / 弹药反过来以游戏表为准：api_afterfuel / api_afterbull 是官方
//     写进 master 的消耗值，wiki 这两列常对新改造留空或誊错。
//     同一个 wiki 条目，给游戏值就压过 wiki；游戏为 0 才回退 wiki（上面 aoba 已覆盖）。
const aobaGame = stepOf(
  { api_id: 264, api_name: '青葉改', api_stype: 5, api_afterfuel: 5000, api_afterbull: 4800 },
  { api_id: 753, api_name: '青葉改偵', api_stype: 5 },
  [], 77,
)
assert.strictEqual(aobaGame.steel, 5000, '钢材应取游戏 api_afterfuel，不采信 wiki 的 760')
assert.strictEqual(aobaGame.ammo, 4800, '弹药应取游戏 api_afterbull')
assert.strictEqual(aobaGame.devmat, 120, '其它道具仍以 wiki 为准')
assert.strictEqual(aobaGame.equipCost.length, 2, '消耗装备仍来自 wiki')
assert.strictEqual(sumSteps([aobaGame]).steel, 5000)

// 游戏值是字符串时（旧接口偶尔如此）也要按数字处理，不能拼成字符串
const aobaStr = stepOf(
  { api_id: 264, api_name: '青葉改', api_stype: 5, api_afterfuel: '4200', api_afterbull: '3600' },
  { api_id: 753, api_name: '青葉改偵', api_stype: 5 },
  [], 77,
)
assert.strictEqual(aobaStr.steel, 4200, '字符串形式的游戏值同样生效')
assert.strictEqual(sumSteps([aobaStr]).ammo, 3600)

// 凉波改二 → 凉波改二补：高速建造材 48 / 开发资材 36 / 工厂资源 2
const suzunami = stepOf(
  { api_id: 1034, api_name: '涼波改二', api_stype: 2 },
  { api_id: 745, api_name: '涼波改二補', api_stype: 2 },
  [], 92,
)
assert.strictEqual(suzunami.level, 92)
assert.strictEqual(suzunami.torch, 48)
assert.strictEqual(suzunami.devmat, 36)
assert.strictEqual(suzunami.factory, 2)

/* 材料筛选：一条链用到哪些材料折成位掩码，筛选时只做两次位运算。
   以前是逐行 × 逐材料调 needsNone()，而且只有图纸 / 详报 / 甲板三种能筛。 */
// 14 项 = MATERIALS 的 13 种 + 消耗装备，位下标互不相同
assert.strictEqual(FILTER_KEYS.length, 14)
assert.strictEqual(new Set(Object.values(FILTER_BITS)).size, 14, '每一位必须唯一')

const maskSteps = [
  { blueprint: 1, steel: 760, ammo: 680, equipCost: [] },
  // 第二步只有道具；equipCost 非空才算「吃装备」
  { devmat: 280, report: 1, equipCost: [{ name: '熟练瞭望员★MAX', n: 2 }] },
]
const mask = matMask(maskSteps)
assert.ok(mask & FILTER_BITS.blueprint, '用到图纸')
assert.ok(mask & FILTER_BITS.report, '用到详报')
assert.ok(mask & FILTER_BITS.devmat, '用到开发资材')
assert.ok(mask & FILTER_BITS.steel, '用到钢材')
assert.ok(mask & FILTER_BITS.equipCost, '吃掉装备也要算一项')
assert.ok(!(mask & FILTER_BITS.torch), '没用高速建造材')
assert.ok(!(mask & FILTER_BITS.overseas), '没用海外舰最新技术')
// 空链（已改完 / 没有后续形态）什么都不要求
assert.strictEqual(matMask([]), 0)

// 判定：need 全中、skip 全避开
const needBP = FILTER_BITS.blueprint
const skipTorch = FILTER_BITS.torch
assert.strictEqual(maskHit(mask, needBP, 0), true, '需要图纸 → 命中')
assert.strictEqual(maskHit(mask, needBP | FILTER_BITS.torch, 0), false, '同时需要图纸和建造材 → 不命中')
assert.strictEqual(maskHit(mask, 0, skipTorch), true, '不需要建造材 → 命中')
assert.strictEqual(maskHit(mask, 0, FILTER_BITS.report), false, '不需要详报，但它用到了 → 不命中')
// 需 + 不需混用：要图纸、不要建造材（两条件同时成立）
assert.strictEqual(maskHit(mask, needBP, skipTorch), true)
assert.strictEqual(maskHit(mask, needBP, FILTER_BITS.blueprint), false, '既需又不需同一项 → 不可能命中')
// 不设任何条件时全部放行
assert.strictEqual(maskHit(0, 0, 0), true)

/* 页脚数据日期：把 _meta.fetched 换成本地日期，并给出过期标记。
   日期是给人判断「这份材料表多旧」的，算错一天就等于说错话，所以按本地时区取日期部分。 */
const meta1 = wikiDataMeta(Date.parse('2026-12-01T00:00:00Z'), {
  fetched: '2026-11-29T13:31:05Z',
  entries: 557,
})
assert.strictEqual(meta1.date, '2026-11-29')
assert.strictEqual(meta1.entries, 557)
assert.strictEqual(meta1.stale, false, '才过两天不该标过期')
// 120 天以内都不算过期，超过才标黄
assert.strictEqual(
  wikiDataMeta(Date.parse('2027-03-29T13:31:05Z'), { fetched: '2026-11-29T13:31:05Z' }).stale,
  false,
)
assert.strictEqual(
  wikiDataMeta(Date.parse('2027-04-01T00:00:00Z'), { fetched: '2026-11-29T13:31:05Z' }).stale,
  true,
)
// 系统时间被往回调时不出现负数天数
assert.strictEqual(
  wikiDataMeta(Date.parse('2026-01-01T00:00:00Z'), { fetched: '2026-11-29T13:31:05Z' }).days,
  0,
)
// 没有 _meta / 时间戳坏掉时返回空字符串，页脚只隐藏日期，不显示 "Invalid Date"
assert.strictEqual(wikiDataMeta(Date.now(), {}).date, '')
assert.strictEqual(wikiDataMeta(Date.now(), { fetched: 'oops' }).date, '')

/* 数据表哨兵：wiki 模块的记录头缩进不统一（多数是制表符，狭霧改二 `502`、
   朝霜改二補 `378a` 是 4 个空格）。抓取脚本曾把缩进写死成 `\n\t`，这两条
   记录被整条跳过，于是「狭霧改 → 狭霧改二」在表里凭空消失，界面上既不显示
   等级也不显示材料。这里是回归哨兵：只要这两条再次消失，说明解析又只认
   制表符了。 */
const sagiri = WIKI.ships['391']
assert.ok(sagiri, '狭霧改（391）必须有改造记录：记录头是 4 个空格缩进，别只认制表符')
assert.strictEqual(sagiri.toId, 902)
assert.strictEqual(sagiri.level, 84)
assert.strictEqual(sagiri.ammo, 480)
assert.strictEqual(sagiri.steel, 330)
assert.strictEqual(sagiri.torch, 38)
assert.strictEqual(sagiri.devmat, 20)
assert.strictEqual(sagiri.factory, 2)
assert.strictEqual(sagiri.report, 1)
const asashimo = WIKI.ships['578']
assert.ok(asashimo, '朝霜改二（578）同理：目标形态 `378a` 也是空格缩进')
assert.strictEqual(asashimo.toId, 744)
assert.strictEqual(asashimo.factory, 2)

/* 目标形态整条缺记录：Glorious 的「改造后」写的是图鉴号 617，而中文模块里曾没有
   `["617"]` 这条记录（api 1027 = Glorious(CV)）。以前这一步整条被丢掉，界面上
   只剩等级和钢弹。两级补漏要一直盯住：
     1. 中文记录本身在时，617 靠 WCTF 图鉴号认回 api 1027 就能用；
     2. 中文完全没有的步骤（1027 → 741）才用英文 wiki 补，等级仍取游戏值。
   中文模块 2026-12-19 补齐后，这几条转由中文提供（不再带 src: 'en'）。
   所以这里只锁指向和等级，不把「来源是中文记录还是英文兜底」写死——
   补录只该改变来源，不能改变改造走向。 */
const glorious = WIKI.ships['1022']
assert.ok(glorious, 'Glorious 基础形态必须有记录：目标形态 617 在中文模块里曾经没有条目，别再整条扔掉')
assert.strictEqual(glorious.toId, 1027)
assert.strictEqual(glorious.level, 10)
assert.strictEqual(glorious.steel, 650)
assert.strictEqual(glorious.ammo, 650)
assert.notStrictEqual(glorious.src, 'en', '这条的中文记录是好的，不该被英文 wiki 覆盖')
const gloriousKai = WIKI.ships['1027']
assert.ok(gloriousKai, 'Glorious → Glorious改（1027 → 741）不能丢：中文缺记录时由英文 wiki 兜底')
assert.strictEqual(gloriousKai.toId, 741)
assert.strictEqual(gloriousKai.level, 50, '等级以游戏表为准，不用英文 wiki 的 65')
assert.ok(
  gloriousKai.src === undefined || gloriousKai.src === 'en',
  '来源只可能是中文记录（无 src）或英文兜底（src= en）',
)

/* 中文 wiki 没有这一条时，材料全部回退到游戏表 / 阈值兜底，不能被空 wiki 抹成 0。
   用不在 wiki 表里的假 ID，避免随 wiki 快照内容变化而漂移。 */
const gameOnlyShips = {
  9901: { api_id: 9901, api_name: '测试甲', api_stype: 8, api_afterlv: 50, api_aftershipid: '9902', api_afterfuel: 650, api_afterbull: 650 },
  9902: { api_id: 9902, api_name: '测试乙', api_stype: 8, api_afterlv: 0, api_aftershipid: '0' },
}
const gameOnlyUpgrades = [
  { api_current_ship_id: 9901, api_id: 9902, api_drawing_count: 0, api_tech_count: 1, api_report_count: 2, api_upgrade_level: 50 },
]
const gameOnlyStep = stepOf(gameOnlyShips[9901], gameOnlyShips[9902], gameOnlyUpgrades, 50)
assert.strictEqual(gameOnlyStep.level, 50)
assert.strictEqual(gameOnlyStep.steel, 650, '钢弹仍以游戏表为准')
assert.strictEqual(gameOnlyStep.blueprint, 0)
assert.strictEqual(gameOnlyStep.overseas, 1, '游戏表记了海外舰最新技术 1，不能被抹掉')
assert.strictEqual(gameOnlyStep.report, 2, '游戏表记了详报 2，不能被抹掉')
assert.deepStrictEqual(gameOnlyStep.equipCost, [], '没有消耗装备时不凭空造出一条')

/* 真实 Glorious 全链：中文 wiki 的 612 / 617 / 617b / 612b 四条记录都没有
   `图纸` 键——这是「这一步不需要任何特殊道具」的正常写法，不是数据缺失。
   查证：游戏 api_mst_shipupgrade 没有 1022 / 1027 / 741 / 740 的任何行；
   日文 wiki 与英文 wiki 也都只写弹药 650 / 钢材 650（CV ⇄ BC 转换同样
   只是 650 / 650）。所以除钢弹外全部为 0、没有消耗装备才是正确结果，
   不要为了「补齐材料」去回退游戏表或硬塞图纸 / 开发资材。

   Glorious 形态：1022(BC) → 1027(CV) lv10 → 741(改 CV) lv50 → 740(改 BC)
   lv65；740 ⇄ 741 是回改，链走到 740 就停（不再把 741 算第二遍）。 */
const gloChainShips = {
  1022: { api_id: 1022, api_name: 'Glorious', api_stype: 8, api_afterlv: 10, api_aftershipid: '1027', api_afterfuel: 650, api_afterbull: 650 },
  1027: { api_id: 1027, api_name: 'Glorious', api_stype: 11, api_afterlv: 50, api_aftershipid: '741', api_afterfuel: 650, api_afterbull: 650 },
  741: { api_id: 741, api_name: 'Glorious改', api_stype: 11, api_afterlv: 65, api_aftershipid: '740', api_afterfuel: 650, api_afterbull: 650 },
  740: { api_id: 740, api_name: 'Glorious改', api_stype: 8, api_afterlv: 65, api_aftershipid: '741', api_afterfuel: 650, api_afterbull: 650 },
}
const gloChain = buildChain(1022, gloChainShips, [], 6)
assert.deepStrictEqual(
  gloChain.map((s) => [s.fromId, s.toId, s.level]),
  [
    [1022, 1027, 10],
    [1027, 741, 50],
    [741, 740, 65],
  ],
  'Glorious 三步进阶链不能丢步，也不能把 740 ⇄ 741 的回改算进去',
)
for (const step of gloChain) {
  assert.strictEqual(step.steel, 650, `Glorious ${step.fromId}→${step.toId} 钢材 650`)
  assert.strictEqual(step.ammo, 650, `Glorious ${step.fromId}→${step.toId} 弹药 650`)
  assert.strictEqual(step.blueprint, 0)
  assert.strictEqual(step.report, 0)
  assert.strictEqual(step.overseas, 0)
  assert.strictEqual(step.catapult, 0)
  assert.strictEqual(step.gunmat, 0)
  assert.strictEqual(step.airmat, 0)
  assert.strictEqual(step.devmat, 0)
  assert.strictEqual(step.torch, 0)
  assert.strictEqual(step.factory, 0)
  assert.deepStrictEqual(step.equipCost, [], 'Glorious 没有消耗装备，不凭空造一条')
}

/* 带假游戏行的单步回归：英文兜底补录的行带显式 0 字段，同样不能造出消耗装备。 */
const gloShips = {
  1027: { api_id: 1027, api_name: 'Glorious', api_stype: 11, api_afterlv: 50, api_aftershipid: '741', api_afterfuel: 650, api_afterbull: 650 },
  741: { api_id: 741, api_name: 'Glorious改', api_stype: 11, api_afterlv: 0, api_aftershipid: '0' },
}
const gloUpgrades = [
  { api_current_ship_id: 1027, api_id: 741, api_drawing_count: 0, api_tech_count: 1, api_upgrade_level: 50 },
]
const gloStep = stepOf(gloShips[1027], gloShips[741], gloUpgrades, 50)
assert.strictEqual(gloStep.level, 50)
assert.strictEqual(gloStep.steel, 650, '钢弹以游戏表为准')
assert.strictEqual(gloStep.ammo, 650, '钢弹以游戏表为准')
assert.strictEqual(gloStep.blueprint, 0)
assert.deepStrictEqual(gloStep.equipCost, [], '没有消耗装备时不凭空造出一条')

/* 2026-12 新增改造吃的新装备（旧白名单之外）必须进 equipCost 并汇入总表，
   不能落进 other 被材料汇总漏掉。399 伊58改 → 754 伊58改，wiki 行在
   src/data/remodelwiki.json。 */
const newCostShips = {
  399: { api_id: 399, api_name: '伊58改', api_stype: 13, api_afterlv: 84, api_aftershipid: '754', api_afterfuel: 480, api_afterbull: 380 },
  754: { api_id: 754, api_name: '伊58改', api_stype: 13, api_afterlv: 0, api_aftershipid: '0' },
}
const i58Step = stepOf(newCostShips[399], newCostShips[754], [], 84)
assert.deepStrictEqual(
  i58Step.equipCost.map((e) => [e.name, e.n]),
  [
    ['潜水艇搭载电探&防水式望远镜', 2],
    ['零式小型水上机(★+4以上)', 1],
  ],
  '399→754 的装备消耗要走 equipCost',
)
assert.deepStrictEqual(
  sumEquipCost([i58Step]).map((e) => [e.name, e.n]),
  [
    ['潜水艇搭载电探&防水式望远镜', 2],
    ['零式小型水上机(★+4以上)', 1],
  ],
  '装备消耗要进汇总',
)

const s246 = { api_id: 246, api_name: '五月雨改', api_stype: 2, api_afterlv: 57, api_aftershipid: '757', api_afterfuel: 170, api_afterbull: 270 }
const s757 = { api_id: 757, api_name: '五月雨改二', api_stype: 2, api_afterlv: 0, api_aftershipid: '0' }
const s246Step = stepOf(s246, s757, [], 57)
assert.deepStrictEqual(s246Step.equipCost, [{ name: '25mm三连装机铳(★+2以上)', n: 3 }], '246→757 的 25mm 三连装要进 equipCost')

console.log('chain tests OK')
