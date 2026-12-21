/**
 * 插件自带的多语言层。
 *
 * 为什么不直接用 poi 的 i18n：poi 只在插件提供 `assets/i18n/<locale>.json` 时才注册命名
 * 空间，缺任何一个 locale 文件都可能在插件加载阶段抛错（整个插件变红）。这里自己维护一份
 * 字典，缺翻译时回退中文，永远不影响插件加载；语言仍然跟随 poi 的设置（window.language）。
 */
import EN from './i18n/en-US'
import JA from './i18n/ja-JP'
import { SETTINGS_KEY, LEGACY_SETTINGS_KEY, readKey } from './id'
import { tr } from './util'

const ZH = {
  'search.placeholder': '搜索舰名…',
  'search.clear': '清空搜索',
  'label.stype': '舰种',
  // 游戏舰种表里 id 8 / 9 都叫「戦艦」（高速 / 低速），同名两颗 chip 分不清。
  // 只给显示名追加后缀；筛选 id、计数、排序全部沿用游戏值，不做合并。
  'stype.bbFast': '(高速)',
  'stype.bbSlow': '(低速)',
  'label.filter': '过滤',
  'label.sort': '排序',
  'label.settings': '设置',

  'filter.mats': '材料',
  'filter.matsTip': '按材料筛选：可以要求「需要」或「不需要」某件材料，多项同时满足',
  'filter.equipCost': '消耗装备',
  'mats.title': '材料筛选',
  'mats.hint': '每项三态：不限 / 需 / 不需。设了多项时要同时满足；「需」看的是当前形态到目标形态之间的步骤。',
  'mats.any': '不限',
  'mats.need': '需',
  'mats.skip': '不需',
  'mats.hit': '命中 {n} 行',
  'mats.clear': '清空',
  'mats.clearTip': '清掉全部材料条件',
  'mats.done': '完成',
  'filter.ready': '当前可改造',
  'filter.readyTip': '等级够、材料也够，现在就能改',
  'filter.showDone': '含已改完',
  'filter.showDoneTip': '显示范围开关：把已经改完的舰娘也列出来（会记住，不算筛选）；与「当前可改造」同时开时列表为空',
  'filter.includeUnlocked': '含未上锁',
  'filter.includeUnlockedTip': '显示范围开关：把没上锁的舰娘也列出来（默认只列上锁的；会记住，不算筛选）',
  'filter.onlyFav': '收藏',
  'filter.onlyHidden': '隐藏',
  'filter.favTip': '只看收藏的舰娘（数量在右侧）；与「隐藏」二选一',
  'filter.hiddenTip': '只看已隐藏的舰娘（数量在右侧）；与「收藏」二选一',
  'filter.clear': '清除筛选',
  'filter.clearTip': '清掉全部筛选条件（搜索 / 舰种 / 材料 / 可改造 / 收藏 / 隐藏），不影响「含已改完」「含未上锁」',

  'sort.level': '改造等级',
  'sort.name': '名称',
  'sort.stype': '舰种',
  'sort.current': '当前等级',
  'sort.gap': '距可改造',
  'sort.steps': '改造次数',
  'sort.asc': '升序 ↑',
  'sort.desc': '降序 ↓',

  'row.ready': '可改造',
  'row.lackLevel': '差 {n} 级',
  'row.lackMat': '缺 {items}',
  'row.lackTip': '等级已够，但材料不足：{items}',
  'row.done': '已达最终形态',
  'row.locked': '已上锁',
  'row.needBp': '需图纸×{n}',
  'row.hide': '隐藏',
  'row.hideTip': '在列表中隐藏这艘船',
  'row.restore': '恢复',
  'row.restoreTip': '把这艘船放回列表',
  'row.favTip': '收藏这艘船（置顶显示，组内仍按当前排序）',
  'row.unfavTip': '取消收藏',
  'row.targetTip': '点某一步设为「改到这里」，汇总只算到该步；再点一次恢复整条链',

  'step.final': '最终',
  'step.target': '目标',
  'step.gain': '获得',
  'step.unverified': '装备待核',
  'step.unverifiedTip': '中/英 wiki 数据不一致，英文 wiki 记录为：{list}',
  'step.other': '其他 ',

  'mat.steel': '钢材',
  'mat.ammo': '弹药',
  'mat.devmat': '开发资材',
  'mat.overseas': '海外舰最新技术',
  'mat.torch': '高速建造材',
  'mat.blueprint': '改装设计图',
  'mat.report': '战斗详报',
  'mat.catapult': '甲板弹射器',
  'mat.gunmat': '新型炮熕兵装资材',
  'mat.airmat': '新型航空兵装资材',
  'mat.newarm': '新型兵装资材',
  'mat.factory': '工厂资源',
  'mat.revmat': '改修资材',

  'matShort.steel': '钢',
  'matShort.ammo': '弹',
  'matShort.devmat': '开发资材',
  'matShort.torch': '高速建造材',
  'matShort.overseas': '海外技术',
  'matShort.blueprint': '图纸',
  'matShort.report': '详报',
  'matShort.catapult': '甲板',
  'matShort.gunmat': '炮熕资材',
  'matShort.airmat': '航空资材',
  'matShort.newarm': '兵装资材',
  'matShort.factory': '工厂资源',
  'matShort.revmat': '改修资材',

  'mat.tip': '{name}　拥有 {owned} / 需要 {need}',
  'mat.tipUnknown': '{name}　拥有未知 / 需要 {need}',
  'eq.open': '装备反查',
  'eq.openTip': '按装备找舰娘：搜装备名，看哪些船改完给这件',
  'eq.close': '关闭',
  'eq.ph': '装备名：中文 / 日文 / #编号',
  'eq.hint': '搜装备名，看哪些舰娘改完给这件。中文（九一式穿甲弹）、日文（九一式徹甲弾）都认，打「91」能找到名字里带九一式的装备。要按编号找请带 #，如「#15」。当前有 {n} 件装备能靠改造拿到。',
  'eq.empty': '没找到匹配的装备',
  'eq.emptyHint': '换成中文名、日文名或编号再试',
  'eq.noMaster': '母港数据还没到，暂时只显示名字；等 api_start2 同步后就能看到来源。',
  'eq.noSource': '无改造来源',
  'eq.src': '{n} 处来源',
  'eq.more': '展开其余 {n} 处',
  'eq.ready': '可改造',
  'eq.short': '差 {n} 级',
  'eq.none': '未拥有',
  'summary.title': '材料汇总',
  'summary.lack': '缺 {n} 项',
  'summary.scope': '汇总范围 = 当前筛选结果，按每艘船的目标形态累加',
  'summary.unknown': '？',
  'summary.equip': '消耗装备',
  'summary.equipTip': '这些装备在改造时会被消耗（含星数要求），不计入上面的道具库存',

  'empty.noData': '尚未读取到母港数据',
  'empty.noDataHint': '请启动 poi 并进入游戏母港后再打开本插件',
  'empty.eqHint': '想按「改造给的装备」找？用工具栏的「装备反查」。',
  'empty.unlockedHint': '另有 {n} 艘未上锁的舰娘没列出来，点「含未上锁」可以一起看',
  'empty.noMatch': '没有符合当前筛选条件的舰娘',
  'empty.noFav': '还没有收藏舰娘，点行尾的 ☆ 收藏',
  'empty.noHidden': '没有隐藏的舰娘',

  'foot.total': '共 {n} 艘',
  'foot.shown': '显示 {n}',
  'foot.ready': '可改造 {n}',
  'foot.lack': '缺料 {n}',
  'foot.source': '舰娘百科',
  'foot.sourceTip': '改造等级与材料取自舰娘百科「舰娘数据」模块；wiki 没记录时使用游戏数据兜底',
  'foot.dataDate': '数据 {d}',
  'foot.dataDateTip': '改造数据的抓取日期：{d}（共 {n} 条）。超过 120 天会标黄，届时建议刷新数据',

  'data.update': '更新数据',
  'data.updateTip': '下载最新数据包：校验通过才启用，失败会保留现有数据',
  'data.updating': '更新中…',
  'data.updated': '已更新至 {d}',
  'data.latest': '已是最新',
  'data.failed': '更新失败',
  'data.failedTip': '更新失败，已保留现有数据：{msg}',
  'data.restored': '已恢复内置数据',
  'data.restore': '恢复内置数据',
  'data.restoreTip': '清除下载的数据缓存，改用随插件打包的数据',
  'data.source': '当前数据：{src}（{d}）',
  'data.sourceBuiltin': '内置',
  'data.sourceOnline': '在线',
  'data.tip': '在线更新只在你点按钮时进行：下载预构建数据包，校验通过后整包启用；任何一步失败都会保留现有数据。',

  'hidden.count': '已隐藏 {n} 艘',
  'hidden.all': '全部恢复',

  'settings.title': '设置',
  'settings.close': '关闭',
  'settings.lang': '界面语言',
  'settings.langTip': '默认跟随 poi 的语言设置；改这里只影响本插件。',
  'settings.lang.auto': '跟随 poi',
  'settings.startup': '启动时',
  'settings.defaultDone': '显示已改完的舰娘',
  'settings.defaultUnlocked': '显示未上锁的舰娘',
  'settings.defaultUnlockedTip': '关掉时只列上锁的舰娘（默认）；打开后没上锁的也会列出来。和工具栏的「含未上锁」是同一个开关。',
  'settings.notifyReady': '回港改造提醒',
  'settings.notifyReadyTip':
    '出击 / 远征回港时，用 poi 桌面通知提醒编队里的收藏舰娘：改造链上每个已到级的形态各提醒一次（没改船、直接练到改二也会分别提醒「改」和「改二」）。只看等级，每个形态只提醒一次。',
  'notify.ready': '收藏舰可改造：{list}',
  'settings.summaryScope': '汇总口径',
  'settings.summaryScopeTip': '按每艘船选定的目标形态累加；没有选目标的船按整条链算。',
  'settings.targets': '已选目标形态 {n} 艘',
  'settings.clearTargets': '全部恢复整条链',
  'settings.prefs': '收藏 / 隐藏 / 目标形态',
  'settings.prefsTip':
    '把收藏、隐藏和目标形态备份成一段文本，换机器、重装或换存档后能导回来。记录里带图鉴 id，同名多号机按等级取最接近的一艘；目标形态按「要改到哪个形态」记，不认导出时的步数。',
  'settings.prefsOpen': '导入 / 导出…',
  'settings.prefsWhere': '这些备份要在插件面板里操作：点面板右上角的 ⚙ 打开设置，再点「导入 / 导出…」。这里读不到母港数据。',

  'prefs.title': '收藏 / 隐藏 / 目标形态备份',
  'prefs.close': '关闭',
  'prefs.count': '当前：收藏 {f} 艘 · 隐藏 {h} 艘 · 目标形态 {t} 艘',
  'prefs.stale': '另有 {n} 条已失效（船不在母港了，不导出）',
  'prefs.export': '导出',
  'prefs.exportTip': '下面是当前名单（收藏 / 隐藏 / 目标形态），复制走或存成 .json 都行。',
  'prefs.emptyList': '还没有收藏、隐藏或目标形态记录，没有可导出的内容。',
  'prefs.copy': '复制',
  'prefs.copied': '已复制到剪贴板',
  'prefs.copyFail': '复制失败，请手动全选上面的文本复制',
  'prefs.download': '下载 .json',
  'prefs.downloaded': '已开始下载',
  'prefs.dlFail': '下载失败，请改用「复制」',
  'prefs.import': '导入',
  'prefs.importTip': '把导出的 JSON 粘到下面。合并只增不减（目标形态保留本地已设的），覆盖则完全用文件里的名单替换。',
  'prefs.pastePh': '在这里粘贴导出的 JSON…',
  'prefs.merge': '合并导入',
  'prefs.replace': '覆盖导入',
  'prefs.confirmReplace': '将用导入的名单替换当前的收藏、隐藏与目标形态（共 {n} 条），确定吗？',
  'prefs.done': '已导入：收藏 {f} 艘 · 隐藏 {h} 艘 · 目标形态 {t} 艘',
  'prefs.doneFuzzy': '其中 {n} 条按图鉴 id 匹配（换存档 / 换机器的情况）',
  'prefs.doneDropped': '{n} 条目标形态已不适用（当前形态的改造链里没有那个目标）：{list}',
  'prefs.doneMissing': '{n} 条在当前母港找不到：{list}',
  'prefs.err.invalid': '这段文本不是有效的 JSON',
  'prefs.err.foreign': '这不是本插件导出的名单',
  'prefs.err.newer': '这份名单来自更新版本的插件，当前版本读不了',
  'prefs.err.empty': '文件里没有收藏、隐藏或目标形态记录',
  'prefs.err.nothingToDo': '船都找到了，但没有需要还原的内容：可能已经在目标形态上，或者那个目标形态不在当前改造链里。',
  'prefs.err.noMatch': '一艘也没对上：可能不是同一份存档，或这些船已经不在母港',

  'settings.about': '关于',
  'settings.aboutData':
    '改造等级与材料取自舰娘百科「模块:舰娘数据」；钢材 / 弹药以游戏 master 表为准（wiki 对新改造常留空），其余道具 wiki 没记录时才用游戏数据兜底。中文模块缺整个形态时，那一步的消耗用英文 wiki（与日文 wiki 同源维护）补。赠送装备与中文装备名取自中文 wiki。跑 npm run data 重建静态数据。',
  'settings.version': '版本 {v}',
}

function readLangSetting() {
  try {
    const raw = readKey(SETTINGS_KEY, LEGACY_SETTINGS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && parsed.lang) return parsed.lang
    }
  } catch (e) {
    /* ignore */
  }
  return 'auto'
}

function normalize(lang) {
  const s = String(lang || '').toLowerCase()
  if (s.indexOf('zh') === 0) return 'zh-CN'
  if (s.indexOf('ja') === 0) return 'ja-JP'
  if (s.indexOf('ko') === 0) return 'en-US'
  return 'en-US'
}

const DICTS = { 'zh-CN': ZH, 'en-US': EN, 'ja-JP': JA }

/** 供测试检查各语言键是否齐全（不要在界面里直接用） */
export const DICTS_FOR_TEST = DICTS

let current = 'zh-CN'

/** 当前生效语言（'zh-CN' / 'ja-JP' / 'en-US'） */
export function getLang() {
  return current
}

/**
 * 设置语言。传 'auto' 或空值时跟随 poi（window.language，poi 已按设置规范化为
 * zh-CN / zh-TW / ja-JP / en-US / ko-KR）。
 */
export function setLang(lang) {
  const want = !lang || lang === 'auto' ? normalize(globalLang()) : normalize(lang)
  if (want !== current) current = want
  return current
}

function globalLang() {
  try {
    if (typeof window !== 'undefined' && window.language) return window.language
    if (typeof navigator !== 'undefined' && navigator.language) return navigator.language
  } catch (e) {
    /* ignore */
  }
  return 'zh-CN'
}

/** 启动时先按「跟随 poi」初始化，App 挂载后再应用用户设置 */
export function initLang() {
  return setLang(readLangSetting())
}

/**
 * 取翻译。缺键回退中文，再缺回退键名本身，保证界面永远不出现空白。
 * 插值写 `{name}`。
 */
export function t(key, vars) {
  const dict = DICTS[current] || ZH
  let str = dict[key]
  if (str == null) str = ZH[key]
  if (str == null) return key
  if (vars) {
    for (const k in vars) {
      str = str.split(`{${k}}`).join(String(vars[k]))
    }
  }
  return str
}

/**
 * 舰种显示名。游戏 master 里 api_stype 8 / 9 都叫「戦艦」（高速 / 低速两系），
 * 直接 tr() 会得到两颗同名 chip，点上一点分不清哪个是哪个。这里只在显示层
 * 给这两个 id 追加一个短后缀；筛选 id、chip 计数、排序 sortno 全部沿用游戏值，
 * 不改 row.stypeName（搜索和 poi 原生汉化仍按原名走）。
 * 取不到舰种名时照旧返回「？」，不硬塞后缀。
 */
export function stypeLabel(stype, name) {
  const base = tr(name)
  if (!base || base === '？') return base
  if (stype === 8) return `${base} ${t('stype.bbFast')}`
  if (stype === 9) return `${base} ${t('stype.bbSlow')}`
  return base
}

export const LANGS = [
  { value: 'auto', label: 'settings.lang.auto' },
  { value: 'zh-CN', label: '简体中文' },
  { value: 'ja-JP', label: '日本語' },
  { value: 'en-US', label: 'English' },
]
