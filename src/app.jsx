import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'

import { useDataUpdate, useDataVersion, updateStatusText } from './dataupdate'
import { EmptyState } from './empty'
import { getLang, initLang, setLang, stypeLabel, t } from './i18n'
import { EquipSearch } from './equipsearch'
import { equipCN, ownedLevels } from './equips'
import { MatsPanel } from './matfilter'
import { PrefsPanel } from './prefspanel'
import { SettingsPanel } from './settings'
import {
  currentUI,
  flushUI,
  loadSettings,
  saveSettings,
  saveUI,
  subscribeSettings,
  subscribeUI,
} from './store'
import { CSS } from './styles'
import { MAT_ICON } from './icons'
import {
  FILTER_BITS,
  FILTER_KEYS,
  MATERIALS,
  STEP_FIELDS,
  buildChain,
  clampSteps,
  emptyCost,
  equipName,
  fmt,
  keyActivate,
  maskHit,
  matMask,
  sumEquipCost,
  sumSteps,
  tr,
  wikiDataMeta,
} from './util'

export { CSS }

initLang()

/* ==================== 小工具 ==================== */

/** 舰名排序用的 collator：构造一次复用，比每次比较都传 locale 现造快得多 */
const NAME_COLLATOR = new Intl.Collator('zh-Hans-CN')

const FLAG_PAIR = {
  // 「只看收藏」与「只看隐藏」互斥：两个都开只会得到「既收藏又隐藏」的空列表
  onlyFav: 'onlyHidden',
  onlyHidden: 'onlyFav',
}

const matName = (key) => t(`mat.${key}`)
const matShort = (key) => t(`matShort.${key}`)

/** 钢材 / 弹药在游戏里按「资源」记账，chip 用简称直接跟数量；其余道具才是「简称×数量」。
 *  这里把两类拆开预计算，省得每一步 chip 都循环一遍 MATERIALS 再 continue 掉前两项。 */
const CHIP_MATS = MATERIALS.filter((m) => m.key !== 'steel' && m.key !== 'ammo')

/** 一步改造的材料标签（chip 带 icon：图片走内嵌 data URI，poi 独立窗口也显示） */
function stepChips(step) {
  const chips = []
  if (step.steel) chips.push({ text: `${matShort('steel')}${fmt(step.steel)}`, cls: '', icon: 'steel' })
  if (step.ammo) chips.push({ text: `${matShort('ammo')}${fmt(step.ammo)}`, cls: '', icon: 'ammo' })
  for (const m of CHIP_MATS) {
    const v = step[m.key]
    if (!v) continue
    const hot = m.key === 'blueprint' || m.key === 'report' || m.key === 'catapult'
    chips.push({ text: `${matShort(m.key)}×${fmt(v)}`, cls: hot ? 'hot' : '', icon: m.key })
  }
  // 改造会「吃掉」的装备：熟练瞭望员 / 电探 / 高温高压缶等。它们不是道具，
  // 单独列出并带星数要求，避免和材料库存混在一起。
  // 不加「耗」前缀：这枚 chip 用 eqcost 自己的配色和汇总行的「消耗装备」标注
  // 已经说明它是被吃掉的装备，前缀只会让 chip 变长、把星数要求挤掉。
  for (const e of step.equipCost || []) {
    // 语义挪到 title 里：看得见的地方只留「名字×数量」，摸不清是什么时悬停有解释
    chips.push({ text: `${e.name}×${fmt(e.n)}`, cls: 'eqcost', tip: t('summary.equipTip') })
  }
  for (const x of step.otherCost || []) {
    chips.push({ text: `${t('step.other')}${x}`, cls: 'other' })
  }
  return chips
}

/**
 * 改造赠送装备：优先用中文 wiki 的装备 ID（走游戏内名称），缺失时用英文 wiki 的名称。
 *
 * 同时把中文名一起带出来当 tooltip——游戏里显示的是日文，搜装备时往往只知道中文，
 * 悬停能对上号比什么都快。
 */
function rewardGains(step, $equips) {
  const r = step.reward
  if (!r) return []
  if (r.n) return r.n.filter(Boolean).map((name) => ({ text: name }))
  if (!r.i) return []
  return r.i
    .map((id, i) => {
      const name = equipName(id, $equips)
      if (!name) return null
      const star = r.st ? r.st[i] : 0
      const text = star > 0 ? `${tr(name)} ★${star}` : tr(name)
      const cn = equipCN(id)
      return cn ? { text, cn } : { text }
    })
    .filter(Boolean)
}

/* ==================== 组件 ==================== */

/**
 * 一行改造步骤。
 *
 * props 刻意只收「稳定的东西」：`step` / `row` 是对象引用，`index` 是数字，
 * `onPick` 是 App 里 useCallback 过的 pickTarget——这样 React.memo 才可能命中。
 * 之前把 `onClick={() => pickTarget(row, i)}` 直接写在 map 里，每次父组件重渲染
 * 都会生成新闭包，memo 等于白加。
 *
 * `lang` 不是拿来渲染的，它是 memo 的失效键：语言是模块级变量，切了语言之后
 * step / row 的引用一个都没变，不把语言塞进 props 的话这行会一直停在旧语言。
 */
const StepLine = React.memo(function StepLine({ step, row, index, lang, $equips, last, beyond, target, onPick }) {
  const gains = rewardGains(step, $equips)
  const cls = ['rmp-step']
  if (beyond) cls.push('beyond')
  if (target) cls.push('target')
  const onClick = () => onPick(row, index)
  return (
    <div
      className={cls.join(' ')}
      onClick={onClick}
      title={t('row.targetTip')}
      role="button"
      tabIndex={0}
      aria-pressed={!!target}
      onKeyDown={keyActivate(onClick)}
    >
      <span className="rmp-arrow">→</span>
      <span className="rmp-to">{tr(step.toName)}</span>
      {/* 标签单独成组：材料多到换行时，第二行从标签起始处对齐，而不是回到箭头下面 */}
      <span className="rmp-tags">
        {last ? <span className="rmp-final">{t('step.final')}</span> : null}
        {target ? <span className="rmp-tflag">{t('step.target')}</span> : null}
        <span className="rmp-req lv">Lv.{step.level}</span>
        {stepChips(step).map((c, i) => (
          <span key={i} className={`rmp-req ${c.cls}`} title={c.tip}>
            {MAT_ICON[c.icon] ? <img className="rmp-ico" src={MAT_ICON[c.icon]} alt="" /> : null}
            {c.text}
          </span>
        ))}
        {step.rewardAlt ? (
          <span
            className="rmp-req cyc"
            title={t('step.unverifiedTip', { list: step.rewardAlt.join('、') })}
          >
            {t('step.unverified')}
          </span>
        ) : null}
      </span>
      {gains.length ? (
        <span className="rmp-gain">
          <i>{t('step.gain')}</i>
          {gains.map((g, i) => (
            <span key={i} className="eg" title={g.cn || undefined}>
              {g.text}
            </span>
          ))}
        </span>
      ) : null}
    </div>
  )
})

/**
 * 一艘船的整行。
 *
 * 单独抽出来并 memo：搜索框每敲一个字、汇总区一收一展，App 都会重渲染，但
 * 大部分行的内容一个字节都没变（`allRows` 没动，行对象还是同一个引用）。
 * 靠 memo 把这些行的子树整棵跳过，300 艘时输入明显更跟手。
 * 传进来的 `fav` / `isHidden` 是布尔值、回调都是稳定的 useCallback，浅比较够用。
 * `lang` 同理是失效键：切语言时 row 的引用不变，得靠它把这一行叫醒。
 */
const ShipRow = React.memo(function ShipRow({
  row,
  fav,
  isHidden,
  lang,
  $equips,
  shipImgMod,
  serverIp,
  marginMagics,
  onPickTarget,
  onToggleFav,
  onHide,
  onUnhide,
}) {
  // 缺料串同时给 pill 的文字和 title，只拼一次
  const lackText = row.lacks && row.lacks.length
    ? row.lacks.map((l) => `${matShort(l.key)}×${fmt(l.n)}`).join('、')
    : ''
  // 行的 hidden 标记不能叫 `hidden`：poi 的 dark / bootstrap 主题带全局
  // `.hidden { display:none !important }`，会让「只看隐藏」视图里所有行消失。
  return (
    <div className={`rmp-row ${row.status}${fav ? ' fav' : ''}${isHidden ? ' rmp-hidden' : ''}`}>
      <ShipAvatar
        masterId={row.shipId}
        shipImgMod={shipImgMod}
        serverIp={serverIp}
        marginMagics={marginMagics}
        name={tr(row.name)}
      />
      <div className="rmp-rowbody">
        <div className="rmp-rowhead">
          <span className="rmp-name">{tr(row.name)}</span>
          <span className="rmp-lv">Lv.{row.level}</span>
          <span className="rmp-pill type">{stypeLabel(row.stype, row.stypeName)}</span>
          {/* 上锁标记：和游戏母港一样，上锁的船才带一把小锁。位置固定在舰种与
              状态（差 N 级 / 缺料…）之间，扫一行时先看舰种再看它。 */}
          {row.locked ? (
            <span className="rmp-lock" title={t('row.locked')} role="img" aria-label={t('row.locked')}>
              {/* 实心锁：11px 下描边锁会糊成一个小方框，改成填充锁体 + 挖孔钥匙孔，
                  远看是一块实色，近看仍认得出是锁。 */}
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M5.1 7V5.1a2.9 2.9 0 0 1 5.8 0V7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path
                  fill="currentColor"
                  fillRule="evenodd"
                  d="M4.7 6.7h6.6a2.2 2.2 0 0 1 2.2 2.2v3.4a2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2V8.9a2.2 2.2 0 0 1 2.2-2.2ZM7.525 9.45a.475.475 0 0 1 .95 0v2.75a.475.475 0 0 1-.95 0Z"
                />
              </svg>
            </span>
          ) : null}
          {row.status === 'done' ? (
            <span className="rmp-pill done">{t('row.done')}</span>
          ) : row.status === 'wait' ? (
            <span className="rmp-pill wait">
              {t('row.lackLevel', { n: row.nextLevel - row.level })}
            </span>
          ) : row.status === 'lack' ? (
            <span className="rmp-pill lack" title={t('row.lackTip', { items: lackText })}>
              {t('row.lackMat', { items: lackText })}
            </span>
          ) : (
            <span className="rmp-pill ready">{t('row.ready')}</span>
          )}
          <span className="rmp-grow" />
          {!row.done && row.need.blueprint ? (
            <span className="rmp-req hot">{t('row.needBp', { n: row.need.blueprint })}</span>
          ) : null}
          {/* 收藏星标：★ 已收藏 / ☆ 未收藏；置顶由 favoriteSet 决定，星标只是操作入口 */}
          <button
            type="button"
            className={`rmp-btn rmp-fav ${fav ? 'on' : ''}`}
            onClick={() => onToggleFav(row.key)}
            title={fav ? t('row.unfavTip') : t('row.favTip')}
            aria-pressed={!!fav}
          >
            {fav ? '★' : '☆'}
          </button>
          {isHidden ? (
            // 「只看隐藏」视图里，原来的「隐藏」按钮变成「恢复」
            <button type="button" className="rmp-btn" onClick={() => onUnhide(row.key)} title={t('row.restoreTip')}>
              {t('row.restore')}
            </button>
          ) : (
            <button type="button" className="rmp-btn warn" onClick={() => onHide(row.key)} title={t('row.hideTip')}>
              {t('row.hide')}
            </button>
          )}
        </div>
        {row.chain.length ? (
          <div className="rmp-steps">
            {row.chain.map((step, i) => (
              <StepLine
                key={i}
                step={step}
                row={row}
                index={i}
                lang={lang}
                $equips={$equips}
                last={i === row.chain.length - 1}
                beyond={i + 1 > row.target}
                target={i + 1 === row.target && row.target < row.chain.length}
                onPick={onPickTarget}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
})

/** 面板底色是深是浅（poi 主题不一定跟系统走），用来挑对比度合适的强调色 */
function useThemeAttr() {
  const ref = useRef(null)
  const apply = useCallback(() => {
    const el = ref.current
    if (!el) return
    let node = el
    let bg = ''
    while (node) {
      const c = getComputedStyle(node).backgroundColor
      if (c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)') {
        bg = c
        break
      }
      node = node.parentElement
    }
    if (!bg && typeof document !== 'undefined') {
      bg = getComputedStyle(document.body).backgroundColor
    }
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(bg || '')
    if (!m) return
    const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255
    // 只在真的变了才写 attribute：poi 换主题会连着触发几次 MutationObserver，
    // 每次都写同一个值会白叫一次样式重算
    const theme = lum > 0.55 ? 'light' : 'dark'
    if (el.getAttribute('data-theme') !== theme) el.setAttribute('data-theme', theme)
  }, [])

  useEffect(() => {
    apply()
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined
    let raf = 0
    const schedule = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        apply()
      })
    }
    // poi 换主题时改的是 html / body 的 class 或 style，跟着重算
    const ob = new MutationObserver(schedule)
    const opts = { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] }
    ob.observe(document.documentElement, opts)
    if (document.body) ob.observe(document.body, opts)
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
    if (mq && mq.addEventListener) mq.addEventListener('change', schedule)
    return () => {
      ob.disconnect()
      if (raf) cancelAnimationFrame(raf)
      if (mq && mq.removeEventListener) mq.removeEventListener('change', schedule)
    }
  }, [apply])

  return ref
}

function useUIState() {
  const [ui, setUI] = useState(currentUI)
  useEffect(() => subscribeUI(() => setUI(currentUI())), [])
  useEffect(() => {
    const onLeave = () => flushUI()
    window.addEventListener('beforeunload', onLeave)
    return () => {
      window.removeEventListener('beforeunload', onLeave)
      flushUI()
    }
  }, [])
  // 不用函数式更新：写盘不该发生在 render 阶段
  const patch = useCallback((part) => {
    const next = { ...currentUI(), ...part }
    saveUI(next)
    setUI(next)
    return next
  }, [])
  return [ui, patch]
}

function useSettings() {
  const [settings, setSettings] = useState(loadSettings)
  useEffect(
    () =>
      subscribeSettings(() =>
        // 自己写的设置也会触发广播，值没变就别重渲染
        setSettings((prev) => {
          const next = loadSettings()
          const same =
            prev.lang === next.lang &&
            prev.showDone === next.showDone &&
            prev.includeUnlocked === next.includeUnlocked &&
            prev.notifyReady === next.notifyReady
          return same ? prev : next
        }),
      ),
    [],
  )
  const update = useCallback((part) => {
    const next = { ...loadSettings(), ...part }
    saveSettings(next)
    setSettings(next)
    return next
  }, [])
  return [settings, update]
}

function useUseitemIds($useitems) {
  return useMemo(() => {
    const map = {}
    if (!$useitems) return map
    for (const id of Object.keys($useitems)) {
      const item = $useitems[id]
      if (item && item.api_name) map[item.api_name] = Number(item.api_id || id)
    }
    return map
  }, [$useitems])
}

function ownedCountOf(mat, { resources, useitems, useitemIds }) {
  if (mat.res != null) {
    if (!resources || resources[mat.res] == null) return null
    return resources[mat.res]
  }
  if (!useitems) return null
  // 先按固定 api_id 认：中文补丁会把 $useitems[].api_name 翻成中文，
  // 只按日文名反查会整片读到「未知」。id 认不到再退回名称（含中文别名）。
  const ids = []
  if (mat.useitemId != null) ids.push(mat.useitemId)
  ids.push(useitemIds[mat.useitem])
  for (const alias of mat.aliases || []) ids.push(useitemIds[alias])
  let known = false
  for (const id of ids) {
    if (id == null) continue
    known = true
    const item = useitems[id] || useitems[String(id)]
    if (item) return item.api_count || 0
  }
  return known ? 0 : null
}

/**
 * 横向半身头像：复刻 poi 概览 / remodel-helper 的 Avatar 参数。
 * 立绘路径来自 poi 内置 views/utils/ship-img；marginMagics 的偏移值由 poi 的
 * shipavatar 插件维护（不同舰的立绘构图不同），缺失时退回 .555。
 * 模块没加载出来（本地预览 / 老版本 poi）就渲染占位，绝不抛错。
 */
function ShipAvatar({ masterId, shipImgMod, serverIp, marginMagics, name }) {
  const H = 54
  const W = Math.round(1.85 * H)
  const IMG_H = Math.round((H / 176) * 182)
  const IMG_TOP = -Math.round((H / 176) * 3)
  const offset = (marginMagics && marginMagics[masterId] && marginMagics[masterId].normal) ?? 0.555
  const src = shipImgMod && shipImgMod.getShipImgPath
    ? shipImgMod.getShipImgPath(masterId, 'remodel', false, serverIp || '203.104.209.71')
    : null
  return (
    <span className="rmp-avatar" style={{ width: W, height: H }} title={name}>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          style={{
            height: IMG_H,
            top: IMG_TOP,
            left: `${-Math.round(offset * H)}px`,
          }}
        />
      ) : (
        <span className="rmp-avatar-ph">{name ? name.slice(0, 1) : '…'}</span>
      )}
    </span>
  )
}

export function App() {
  const $ships = useSelector((s) => s.const && s.const.$ships)
  const $shipTypes = useSelector((s) => s.const && s.const.$shipTypes)
  const $shipUpgrades = useSelector((s) => s.const && s.const.$shipUpgrades)
  const $useitems = useSelector((s) => s.const && s.const.$useitems)
  const $equips = useSelector((s) => s.const && s.const.$equips)
  const ownedShips = useSelector((s) => s.info && s.info.ships)
  const useitems = useSelector((s) => s.info && s.info.useitems)
  const resources = useSelector((s) => s.info && s.info.resources)
  // 头像：poi 内置 ship-img 模块 + 服务器 IP / 立绘裁剪偏移（来自 fcd.shipavatar）
  const serverIp = useSelector((s) => s.info && s.info.server && s.info.server.ip)
  const marginMagics = useSelector((s) => s.fcd && s.fcd.shipavatar && s.fcd.shipavatar.marginMagics)
  const [shipImgMod, setShipImgMod] = useState(null)
  useEffect(() => {
    let mounted = true
    import('views/utils/ship-img')
      .then((m) => {
        if (mounted) setShipImgMod(m && (m.getShipImgPath ? m : m.default))
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  const rootRef = useThemeAttr()
  const [ui, patchUI] = useUIState()
  const [settings, updateSettings] = useSettings()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [matsOpen, setMatsOpen] = useState(false)
  const [eqOpen, setEqOpen] = useState(false)
  const [prefsOpen, setPrefsOpen] = useState(false)
  // 数据版本号：在线更新 / 恢复内置后 +1，所有依赖 wiki 表的 memo 都要跟着失效
  const dataVer = useDataVersion()
  const dataUpdate = useDataUpdate()

  // 渲染期同步语言（setLang 只是赋值，重复调用无副作用），保证本轮 t() 就是新语言
  setLang(settings.lang)
  // 当前生效语言同时当 memo 的失效键传下去：语言是模块级变量，切了语言之后
  // 行的 props 一个都没变，不显式传下去，memo 过的行会停在旧语言里
  const lang = getLang()

  const { filters, sort, hidden, favorites, targets, summaryOpen } = ui
  const useitemIds = useUseitemIds($useitems)
  // 编成 id → 最高等级：装备反查要回答「这艘船我有没有、还差几级」
  const ownedLv = useMemo(() => ownedLevels(ownedShips), [ownedShips])

  /**
   * 母港全部实例（收藏 / 隐藏的导入导出用）。
   *
   * 不能拿 allRows：它会把「已经改完、且设置里不显示已改完」的船过滤掉，
   * 而那类船同样可能被收藏或隐藏过，导出时漏掉就白备份了。
   */
  const instances = useMemo(() => {
    if (!$ships || !ownedShips) return []
    const out = []
    for (const key of Object.keys(ownedShips)) {
      const ship = ownedShips[key]
      if (!ship || !ship.api_ship_id) continue
      const master = $ships[ship.api_ship_id]
      if (!master) continue
      out.push({
        key: ship.api_id,
        masterId: master.api_id,
        name: master.api_name,
        level: ship.api_lv,
      })
    }
    return out
  }, [$ships, ownedShips])

  /**
   * 某一形态往后的改造链（只取每步的目标形态 id）。
   *
   * 备份里的目标形态存的是「要改到哪个形态」，不存步数——步数是相对当前形态算的，
   * 换存档后这艘船可能已经在别的形态上，同一个数字就不是同一个归宿了。
   * 建链只对设过目标的船现算（见 prefs.js），这里给个按需函数，不做全量缓存。
   */
  const chainFormsOf = useCallback(
    (masterId) => {
      if (!$ships || !$shipUpgrades || !masterId) return []
      return buildChain(masterId, $ships, $shipUpgrades).map((s) => s.toId)
    },
    [$ships, $shipUpgrades, dataVer],
  )

  const hiddenSet = useMemo(() => {
    const set = {}
    for (const id of hidden) set[id] = true
    return set
  }, [hidden])

  const favoriteSet = useMemo(() => {
    const set = {}
    for (const id of favorites) set[id] = true
    return set
  }, [favorites])

  /* ---------------- 拥有材料（要先算，行状态要用） ---------------- */
  const ownedCounts = useMemo(() => {
    const out = {}
    for (const m of MATERIALS) out[m.key] = ownedCountOf(m, { resources, useitems, useitemIds })
    return out
  }, [resources, useitems, useitemIds])

  /* ---------------- 基础数据 ---------------- */
  // 全量行：母港里认得出 master 的船都建，显示范围（已改完 / 未上锁）不在这里生效。
  // 返回 { rows, lockedOut }：lockedOut 是被上锁开关挡在外面的船数，只在列表空时
  // 用来解释一句「不是没数据，是这些船没上锁」，不参与任何统计口径。
  const { rows: allRows, lockedOut } = useMemo(() => {
    if (!$ships || !ownedShips) return { rows: [], lockedOut: 0 }
    const rows = []
    let lockedOutN = 0
    for (const key of Object.keys(ownedShips)) {
      const ship = ownedShips[key]
      if (!ship || !ship.api_ship_id) continue
      const master = $ships[ship.api_ship_id]
      if (!master) continue
      const chain = buildChain(master.api_id, $ships, $shipUpgrades)
      // 上锁状态来自母港实例（api_locked：1 上锁 / 0 未上锁）。字段缺失（老 poi /
      // 局部数据）记成 null 当未知，绝不能当未上锁筛掉——那会让整张列表因为读不到
      // 字段而无缘无故变空。
      const locked = ship.api_locked === 1 ? true : ship.api_locked === 0 ? false : null
      // 两个显示范围开关（已改完 / 未上锁）**不在建行阶段生效**：这里先把母港里认得
      // 出来的船全部建行，范围过滤交给 scopeRows（计数）和 visibleRows（列表）。
      // 理由：「只看隐藏」是检视视图，被隐藏的船往往正是已改完 / 没上锁的那几艘；
      // 若在建行时就滤掉，点进去只剩空列表，连行内「恢复」按钮都摸不到。
      if (locked === false && chain.length) lockedOutN += 1

      // 目标形态：只算到用户选的那一步（默认整条链）
      const target = clampSteps(targets[ship.api_id], chain.length)
      const steps = chain.slice(0, target)
      const need = sumSteps(steps)
      // 用到哪些材料（含消耗装备）：筛选用，建行时算一次，之后只是位运算
      const mask = matMask(steps)

      // 等级够但材料不够：和顶部汇总的口径保持一致
      const lacks = []
      for (const m of MATERIALS) {
        const own = ownedCounts[m.key]
        const want = need[m.key] || 0
        if (own != null && want > 0 && own < want) lacks.push({ key: m.key, n: want - own })
      }

      const done = chain.length === 0
      const levelOk = !done && ship.api_lv >= chain[0].level
      const status = done ? 'done' : !levelOk ? 'wait' : lacks.length ? 'lack' : 'ready'

      rows.push({
        key: ship.api_id,
        shipId: master.api_id,
        name: master.api_name,
        level: ship.api_lv,
        // true 上锁 / false 未上锁 / null 未知（没有 api_locked 字段）
        locked,
        stype: master.api_stype,
        stypeSort:
          ($shipTypes && $shipTypes[master.api_stype] && $shipTypes[master.api_stype].api_sortno) ||
          999,
        stypeName:
          ($shipTypes && $shipTypes[master.api_stype] && $shipTypes[master.api_stype].api_name) ||
          '？',
        chain,
        steps,
        target,
        mask,
        status,
        done,
        ready: status === 'ready',
        nextLevel: chain.length ? chain[0].level : 0,
        need,
        lacks,
      })
    }
    return { rows, lockedOut: lockedOutN }
  }, [
    $ships,
    $shipUpgrades,
    $shipTypes,
    ownedShips,
    targets,
    ownedCounts,
    dataVer,
  ])

  /**
   * 显示范围内的行：`showDone` / `includeUnlocked` 两个开关只作用在这里。
   * 所有「chip 上的数字」都拿它算，保证「数字 = 点进去能看到的条数」。
   * 另有一处例外：「只看隐藏」视图刻意不看这两个开关（见 visibleRows），
   * 所以隐藏计数用 allRows —— 否则隐藏了一艘已改完的船，chip 上有数字、
   * 点进去却是空的。
   */
  const scopeRows = useMemo(
    () =>
      allRows.filter(
        (r) =>
          (settings.showDone || !r.done) &&
          (settings.includeUnlocked || r.locked !== false),
      ),
    [allRows, settings.showDone, settings.includeUnlocked],
  )

  /**
   * 页脚「共 N 艘」：母港里的船，但要求 master 表认得出来——认不出的船
   * 列表里永远不会出现，算进总数就会和「显示」对不上。
   */
  const ownedTotal = useMemo(() => {
    if (!$ships || !ownedShips) return 0
    let n = 0
    for (const key of Object.keys(ownedShips)) {
      const ship = ownedShips[key]
      if (ship && ship.api_ship_id && $ships[ship.api_ship_id]) n += 1
    }
    return n
  }, [$ships, ownedShips])

  /* ---------------- 筛选 ---------------- */
  /**
   * 材料条件折算成两个掩码：`need` 要求的位必须全中，`skip` 要求的位必须全无。
   * 只在 filters.mats 变化时算，不跟着列表重算。
   */
  const matFilter = useMemo(() => {
    const picked = filters.mats || {}
    let need = 0
    let skip = 0
    let n = 0
    for (const key of FILTER_KEYS) {
      const v = picked[key]
      if (v === 1) {
        need |= FILTER_BITS[key]
        n += 1
      } else if (v === -1) {
        skip |= FILTER_BITS[key]
        n += 1
      }
    }
    return { need, skip, n }
  }, [filters.mats])

  // 清除按钮要不要可点：只认真正的筛选条件，settings.showDone（显示范围）不算。
  const filterActive = !!(
    (filters.query || '').trim() ||
    filters.stypes.length ||
    matFilter.n ||
    filters.onlyReady ||
    filters.onlyFav ||
    filters.onlyHidden
  )

  // 「当前可改造」按钮的计数 = 点进去后能看到的船：显示范围内的 ready 且未被隐藏。
  // 不能用页脚的 readyCount —— 那是 visibleRows 里的数，开着本筛选时会等于列表长度，
  // 数字就失去意义了。
  const readyTotal = useMemo(
    () => scopeRows.reduce((n, r) => (r.status === 'ready' && !hiddenSet[r.key] ? n + 1 : n), 0),
    [scopeRows, hiddenSet],
  )

  const visibleRows = useMemo(() => {
    const q = (filters.query || '').trim().toLowerCase()
    const stypeSet = {}
    for (const id of filters.stypes) stypeSet[id] = true
    const hasStype = filters.stypes.length > 0

    const rows = allRows.filter((row) => {
      // 隐藏优先：默认视图里隐藏的船一律不出现；「只看隐藏」时才反过来只留隐藏的。
      // 「只看收藏」视图同样不放行隐藏船——隐藏优先级高于收藏。
      if (filters.onlyHidden) {
        if (!hiddenSet[row.key]) return false
      } else if (hiddenSet[row.key]) {
        return false
      }
      // 显示范围：已改完 / 未上锁两条只在普通视图生效。「只看隐藏」是检视视图，
      // 被隐藏的船经常正好是这两类（改完清列表、没上锁的懒得看），这里必须放行；
      // 否则用户点进隐藏视图只会看到空列表，连行内的「恢复」按钮都没有。
      if (!filters.onlyHidden) {
        if (row.done && !settings.showDone) return false
        if (row.locked === false && !settings.includeUnlocked) return false
      }
      if (filters.onlyFav && !favoriteSet[row.key]) return false
      if (hasStype && !stypeSet[row.stype]) return false
      if (filters.onlyReady && row.status !== 'ready') return false
      // 材料筛选：一条位运算就够。设定目标形态的船，mask 只覆盖到目标那一步
      // （steps 已经按 target 截断），和汇总数字是同一个口径。
      if (!maskHit(row.mask, matFilter.need, matFilter.skip)) return false
      if (q) {
        const hay = `${row.name} ${tr(row.name)} ${row.stypeName}`.toLowerCase()
        if (hay.indexOf(q) < 0) return false
      }
      return true
    })

    const dir = sort.dir === 'desc' ? -1 : 1
    rows.sort((a, b) => {
      // 收藏置顶（不受升降序影响）；组内仍按下面的 done 兜底 + 当前排序规则
      const af = favoriteSet[a.key] ? 1 : 0
      const bf = favoriteSet[b.key] ? 1 : 0
      if (af !== bf) return bf - af
      if (a.done !== b.done) return a.done ? 1 : -1
      let r = 0
      switch (sort.key) {
        case 'name':
          r = NAME_COLLATOR.compare(a.name, b.name)
          break
        case 'stype':
          r = a.stypeSort - b.stypeSort || a.nextLevel - b.nextLevel
          break
        // 当前等级。历史上这个位置是「钢材合计」（存的键叫 steel），已废弃；
        // 旧存档里的 steel 由 store 的 loadUI 迁到 current
        case 'current':
          r = a.level - b.level
          break
        case 'steps':
          r = a.chain.length - b.chain.length
          break
        // 距离可改造差几级：现在就能改的（ready）置顶，其余按 nextLevel - level 升序；
        // 等级够了但缺料的（lack）差值为 0，紧跟在 ready 后面。
        // done（改造链走完）已在 switch 前统一沉底。
        case 'gap': {
          const ga = a.nextLevel - a.level
          const gb = b.nextLevel - b.level
          r =
            (a.status === 'ready' ? 0 : 1) - (b.status === 'ready' ? 0 : 1) ||
            ga - gb
          break
        }
        default:
          r = a.nextLevel - b.nextLevel
      }
      return r * dir || NAME_COLLATOR.compare(a.name, b.name)
    })
    return rows
  }, [allRows, filters, matFilter, hiddenSet, favoriteSet, sort, settings.showDone, settings.includeUnlocked])

  /* ---------------- 汇总 ---------------- */
  // 道具与「消耗装备」一次遍历算完：两者都按当前筛选结果累加，否则「总账」会漏掉
  // 青叶改侦这类只吃装备的改造。total 是自己新建的，就地累加即可，不必每行再复制一份。
  const { summary, equipSummary } = useMemo(() => {
    const total = emptyCost()
    const steps = []
    for (const row of visibleRows) {
      for (const k of STEP_FIELDS) total[k] += row.need[k] || 0
      for (const s of row.steps) steps.push(s)
    }
    return { summary: total, equipSummary: sumEquipCost(steps) }
  }, [visibleRows])

  /* ---------------- 舰种候选 ---------------- */
  // 统计显示范围内的全部船（含已隐藏）：chip 上的数字表示「这类一共有多少艘」。
  // 如果按显示中的船统计，把某舰种最后一艘隐藏掉，chip 会跟着消失，
  // 但 filters.stypes 里还选着它 → 列表空、也没有可点的取消项。
  const stypeOptions = useMemo(() => {
    const map = {}
    for (const row of scopeRows) {
      const item = map[row.stype] || {
        id: row.stype,
        name: row.stypeName,
        sort: row.stypeSort,
        count: 0,
      }
      item.count += 1
      map[row.stype] = item
    }
    return Object.keys(map)
      .map((k) => map[k])
      .sort((a, b) => a.sort - b.sort)
  }, [scopeRows])

  // 隐藏计数用 allRows（全量，含范围外）：点「隐藏」进去看到的就是这些船，
  // 数字必须和它对得上。用 scopeRows 会漏掉被隐藏的已改完 / 未上锁的船。
  const hiddenRows = useMemo(() => allRows.filter((r) => hiddenSet[r.key]), [allRows, hiddenSet])
  /**
   * 「收藏 N」的数字要和点进去看到的列表一致：只算当前还在母港、且没被隐藏的船。
   * 直接用 favorites.length 时，卖掉 / 改造掉的旧 id 会留在存档里，隐藏的收藏船
   * 又不进「只看收藏」视图，数字就会比列表多。
   */
  const favCount = useMemo(
    () => scopeRows.reduce((n, r) => (favoriteSet[r.key] && !hiddenSet[r.key] ? n + 1 : n), 0),
    [scopeRows, favoriteSet, hiddenSet],
  )

  /* ---------------- 交互 ---------------- */
  // 统一从 currentUI() 取最新值再写：这些按钮会被连点（快速收藏 / 隐藏几艘船），
  // 用 render 时闭包里的旧数组会丢掉上一次点击的结果
  const toggleStype = useCallback(
    (id) => {
      const cur = currentUI().filters
      const next =
        cur.stypes.indexOf(id) >= 0 ? cur.stypes.filter((x) => x !== id) : cur.stypes.concat([id])
      patchUI({ filters: { ...cur, stypes: next } })
    },
    [patchUI],
  )

  const toggleFlag = useCallback(
    (key) => {
      const cur = currentUI().filters
      const next = { ...cur, [key]: !cur[key] }
      // 互斥开关对（「只看收藏」/「只看隐藏」）：两个都开着只会得到自相矛盾的视图，
      // 所以点其中一个顺手把它的反面关掉
      const twin = FLAG_PAIR[key]
      if (twin) next[twin] = false
      patchUI({ filters: next })
    },
    [patchUI],
  )

  /**
   * 材料三态：0 = 不限（删键）、1 = 需、-1 = 不需。
   * 和 toggleStype / toggleFlag 一样先读 currentUI()——在浮层里连点几行时，
   * 闭包里的 filters 会是上一轮的旧对象，后者会覆盖前者。
   */
  const setMat = useCallback(
    (key, value) => {
      const cur = currentUI().filters
      const next = { ...(cur.mats || {}) }
      if (value) next[key] = value
      else delete next[key]
      patchUI({ filters: { ...cur, mats: next } })
    },
    [patchUI],
  )

  const clearMats = useCallback(() => {
    const cur = currentUI().filters
    patchUI({ filters: { ...cur, mats: {} } })
  }, [patchUI])

  /** 一键清除全部筛选条件。settings.showDone 是显示范围开关（不是筛选），刻意不动。 */
  const clearFilters = useCallback(() => {
    patchUI({
      filters: { query: '', stypes: [], mats: {}, onlyReady: false, onlyFav: false, onlyHidden: false },
    })
  }, [patchUI])

  const hideShip = useCallback(
    (key) => {
      const cur = currentUI().hidden
      if (cur.indexOf(key) >= 0) return
      patchUI({ hidden: cur.concat([key]) })
    },
    [patchUI],
  )
  const unhideShip = useCallback(
    (key) => patchUI({ hidden: currentUI().hidden.filter((x) => x !== key) }),
    [patchUI],
  )

  /** 收藏按舰娘实例 id；隐藏优先——隐藏的船仍不出现在默认视图，收藏不绕过它 */
  const toggleFav = useCallback(
    (key) => {
      const cur = currentUI().favorites
      patchUI({
        favorites: cur.indexOf(key) >= 0 ? cur.filter((x) => x !== key) : cur.concat([key]),
      })
    },
    [patchUI],
  )

  /** 点某一步：设为目标；再点同一步：恢复整条链 */
  const pickTarget = useCallback(
    (row, idx) => {
      const next = { ...currentUI().targets }
      const n = idx + 1
      if (n === row.target) delete next[row.key]
      else next[row.key] = n
      patchUI({ targets: next })
    },
    [patchUI],
  )

  // 可改造 / 缺料数：一次遍历出两个数，别在 300 行的列表上 filter 两遍
  const { readyCount, lackCount } = useMemo(() => {
    let ready = 0
    let lack = 0
    for (const r of visibleRows) {
      if (r.status === 'ready') ready += 1
      else if (r.status === 'lack') lack += 1
    }
    return { readyCount: ready, lackCount: lack }
  }, [visibleRows])
  // 母港数据到齐了没：连一艘能对上 master 的船都没有，就是还在等 api_start2
  const loaded = ownedTotal > 0
  // 页脚的「数据日期」：跟着当前生效的数据走（在线更新后要立刻变）
  const dataMeta = useMemo(() => wikiDataMeta(), [dataVer])
  const dataStatus = updateStatusText(dataUpdate, t)

  /* ---------------- 材料格子 ---------------- */
  // 「拥有 / 需求」在 4 列窄格里放不下 6 位数。是否折行由整条汇总统一决定：
  // 只要有一格放不下，全部切成两行（斜杠带需求另起一行）；否则全部单行。
  // 不能让浏览器逐格决定——同排一半两行一半单行时，单行那格下面会空一块。
  const matCells = MATERIALS.filter((m) => summary[m.key] > 0 || m.always).map((m) => {
    const owned = ownedCounts[m.key]
    const need = summary[m.key] || 0
    const ownedText = owned == null ? t('summary.unknown') : fmt(owned)
    const needText = fmt(need)
    return {
      key: m.key,
      name: matName(m.key),
      icon: MAT_ICON[m.key],
      ownedText,
      needText,
      // 本次不需要的材料（need 0）用 idle 整格淡化：既不算够也不算缺，
      // 否则它和「已满足」「未满足」长得一样，只是数字没变色，很容易误读
      cls: !need ? 'idle' : owned == null ? 'unk' : owned < need ? 'lack' : 'ok',
      // 不需要的材料（need 0）不该画成满格，否则看着像「已满足一大堆」
      pct: !need || owned == null ? 0 : Math.min(100, (owned / need) * 100),
      tip:
        owned == null
          ? t('mat.tipUnknown', { name: matName(m.key), need: needText })
          : t('mat.tip', { name: matName(m.key), owned: ownedText, need: needText }),
    }
  })
  // 「31,000」+「17,680」= 12 字符，正好填满一格；再长就整条改成宽格
  const matsWide = matCells.some((c) => c.ownedText.length + c.needText.length > 12)
  // 材料名比数字更占宽：6 个汉字起在 94px 窄格里会被裁掉（新型炮熕兵装资材、
  // 海外舰最新技术），整条切 132px 宽格。名字单独用一个类，别和数字换行的
  // wide 混在一起——测试要分别锁住这两件事。
  const matsLong = matCells.some((c) => c.name.length > 5)
  // 缺料种类数：汇总区收起时还能在标题上看到
  const lackMats = matCells.filter((c) => c.cls === 'lack').length

  return (
    <div className="rmp-root" ref={rootRef}>
      {/* 样式跟着组件走：poi 12 把插件渲染进独立窗口时会重写那个窗口的
          document.head，注入到主窗口的样式表过不去，面板会变成裸 HTML。
          写成组件树里的 <style> 后，React 会渲染到实际挂载的 DOM，tab 模式
          和独立窗口都生效（见 styles.js 末尾的注释）。 */}
      <style>{CSS}</style>
      <div className="rmp-toolbar">
        <div className="rmp-line">
          {/* 搜索框只按舰名过滤，装备反查是另一件事——入口别放框里，
              否则放大镜看着像「搜这个框」，输入装备名却什么都搜不到 */}
          <span className="rmp-searchwrap">
            <input
              className={`rmp-input${filters.query ? ' has-clear' : ''}`}
              placeholder={t('search.placeholder')}
              value={filters.query}
              onChange={(e) => patchUI({ filters: { ...filters, query: e.target.value } })}
            />
            {filters.query ? (
              <button
                type="button"
                className="rmp-clear"
                onClick={() => patchUI({ filters: { ...filters, query: '' } })}
                title={t('search.clear')}
                aria-label={t('search.clear')}
              >
                ✕
              </button>
            ) : null}
          </span>
          <button
            type="button"
            className={`rmp-btn rmp-gear ${settingsOpen ? 'on' : ''}`}
            onClick={() => setSettingsOpen(!settingsOpen)}
            title={t('label.settings')}
          >
            ⚙
          </button>
        </div>

        {/* 舰种单独占一行：chip 数量随母港舰种变动，跟搜索框挤一起会折成参差不齐的两截 */}
        <div className="rmp-line">
          <span className="rmp-label">{t('label.stype')}</span>
          {stypeOptions.map((opt) => {
            const on = filters.stypes.indexOf(opt.id) >= 0
            return (
              <button
                key={opt.id}
                type="button"
                className={`rmp-chip ${on ? 'on' : ''}`}
                onClick={() => toggleStype(opt.id)}
                aria-pressed={on}
              >
                {stypeLabel(opt.id, opt.name)}
                <span className="cnt">{opt.count}</span>
              </button>
            )
          })}
        </div>

        <div className="rmp-line">
          <span className="rmp-label">{t('label.filter')}</span>
          {/* 材料筛选只留一个入口：原来 6 个 chip 只覆盖图纸 / 详报 / 甲板三种，
              剩下 10 种材料没有入口。现在点开是 14 行三态表，数字是已设条件数 —
              否则忘了自己开着过滤、以为船少了。
              两个「打开浮层」的入口（材料 / 装备反查）并排放在这一行，都用描边胶囊，
              和后面的筛选 chip 区分开；反查原来独占第三行，跟排序挤在一起 */}
          <button
            type="button"
            className={`rmp-entry rmp-matentry ${matFilter.n ? 'on' : ''}`}
            onClick={() => setMatsOpen(true)}
            title={t('filter.matsTip')}
            aria-haspopup="dialog"
            aria-expanded={matsOpen}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2.2 4.2h11.6M4.2 8h7.6M6.2 11.8h3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {t('filter.mats')}
            {matFilter.n ? <span className="cnt">{matFilter.n}</span> : null}
          </button>
          <button
            type="button"
            className="rmp-entry rmp-eqentry"
            onClick={() => setEqOpen(true)}
            title={t('eq.openTip')}
            aria-haspopup="dialog"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.7" />
              <path d="M10.3 10.3L14 14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
            {t('eq.open')}
          </button>
          <button
            type="button"
            className={`rmp-chip ${filters.onlyReady ? 'on' : ''}`}
            onClick={() => toggleFlag('onlyReady')}
            title={t('filter.readyTip')}
            aria-pressed={filters.onlyReady}
          >
            {t('filter.ready')}
            <span className="cnt">{readyTotal}</span>
          </button>
          <span className="rmp-pair">
            <button
              type="button"
              className={`rmp-chip ${filters.onlyFav ? 'on' : ''}`}
              onClick={() => toggleFlag('onlyFav')}
              title={t('filter.favTip')}
              aria-pressed={filters.onlyFav}
            >
              {t('filter.onlyFav')}
              <span className="cnt">{favCount}</span>
            </button>
            <button
              type="button"
              className={`rmp-chip ${filters.onlyHidden ? 'on' : ''}`}
              onClick={() => toggleFlag('onlyHidden')}
              title={t('filter.hiddenTip')}
              aria-pressed={filters.onlyHidden}
            >
              {t('filter.onlyHidden')}
              <span className="cnt">{hiddenRows.length}</span>
            </button>
          </span>
          <button
            type="button"
            className="rmp-clearfilters"
            onClick={clearFilters}
            title={t('filter.clearTip')}
            disabled={!filterActive}
          >
            {t('filter.clear')}
          </button>
        </div>

        {/* 排序行：显示范围开关固定在最左，排序组靠右（margin-left:auto），两端对称 */}
        <div className="rmp-line">
          {/* 显示范围开关：改的是建行规则、会记住，不是筛选；橙色描边和蓝色筛选分开，
              放在排序行最左，不跟那排筛选 chip 挤在一起 */}
          <button
            type="button"
            className={`rmp-viewbtn ${settings.showDone ? 'on' : ''}`}
            onClick={() => updateSettings({ showDone: !settings.showDone })}
            title={t('filter.showDoneTip')}
            aria-pressed={settings.showDone}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 8s2.4-3.6 6-3.6S14 8 14 8s-2.4 3.6-6 3.6S2 8 2 8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <circle cx="8" cy="8" r="1.6" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            {t('filter.showDone')}
          </button>
          {/* 又一个显示范围开关：默认只列上锁的船（练级 / 要改的都锁着），
              点开才把没锁的一起放进来。和「含已改完」同为橙色描边、同样会记住。 */}
          <button
            type="button"
            className={`rmp-viewbtn ${settings.includeUnlocked ? 'on' : ''}`}
            onClick={() => updateSettings({ includeUnlocked: !settings.includeUnlocked })}
            title={t('filter.includeUnlockedTip')}
            aria-pressed={settings.includeUnlocked}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="3.4" y="6.8" width="9.2" height="6.7" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
              <path d="M5.8 6.8V5.2a2.2 2.2 0 0 1 4.4 0" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            {t('filter.includeUnlocked')}
          </button>
          <span className="rmp-sortgroup">
            <span className="rmp-label">{t('label.sort')}</span>
            <select
              className="rmp-sel"
              value={sort.key}
              onChange={(e) => patchUI({ sort: { ...sort, key: e.target.value } })}
            >
              {['level', 'current', 'gap', 'name', 'stype', 'steps'].map((k) => (
                <option key={k} value={k}>
                  {t(`sort.${k}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="rmp-chip"
              onClick={() =>
                patchUI({ sort: { ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' } })
              }
              aria-label={sort.dir === 'asc' ? t('sort.asc') : t('sort.desc')}
            >
              {sort.dir === 'asc' ? t('sort.asc') : t('sort.desc')}
            </button>
          </span>
        </div>
      </div>

      {/* 没读到母港数据时整块不渲染：4 个「? / 0」既不是缺料也不是够料，
          占着一整行只会让人以为材料读取失败（空态已经说明在等 api_start2） */}
      {loaded ? (
        <div className={`rmp-sum${summaryOpen ? ' open' : ''}`}>
        {/* 资源到六位数时汇总区能占掉 1/4 面板，允许收起；收起了也要能看到缺几项 */}
        <button
          type="button"
          className="rmp-sumhead"
          onClick={() => patchUI({ summaryOpen: !summaryOpen })}
          title={t('summary.scope')}
          aria-expanded={summaryOpen}
        >
          <span className="rmp-sumtitle">{t('summary.title')}</span>
          {lackMats > 0 ? (
            <span className="rmp-sumbadge">{t('summary.lack', { n: lackMats })}</span>
          ) : null}
          <span className={`rmp-chev${summaryOpen ? ' open' : ''}`}>▾</span>
        </button>
        {summaryOpen ? (
          <div className={`rmp-summary${matsWide ? ' wide' : ''}${matsLong ? ' long' : ''}`}>
            {matCells.map((c) => (
              <div key={c.key} className={`rmp-mat ${c.cls}`} title={c.tip}>
                <span className="n">
                  {c.icon ? <img className="rmp-ico" src={c.icon} alt="" /> : null}
                  {c.name}
                </span>
                <span className="v">
                  <b>{c.ownedText}</b>
                  {/* 斜杠跟着「需求量」一起换行：七位数（300,000/200,000）在窄格里
                      一行放不下，宁可折成两行也不能顶出格子 */}
                  <span className="o">
                    <i>/</i>
                    <s>{c.needText}</s>
                  </span>
                </span>
                <span className="bar">
                  <i style={{ width: `${c.pct}%` }} />
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {summaryOpen && equipSummary.length ? (
          <div className="rmp-equipsum" title={t('summary.equipTip')}>
            <span className="lbl">{t('summary.equip')}</span>
            {equipSummary.map((e) => (
              <span key={e.name} className="it">
                {e.name}×{fmt(e.n)}
              </span>
            ))}
          </div>
        ) : null}
        </div>
      ) : null}

      <div className="rmp-list">
        {/* 底部隐藏窗口已并入「只看隐藏」过滤；全部恢复放这里，不占常驻高度 */}
        {filters.onlyHidden && hiddenRows.length ? (
          <div className="rmp-hiddenbar">
            <span className="rmp-label">{t('hidden.count', { n: hiddenRows.length })}</span>
            <span className="rmp-grow" />
            <button type="button" className="rmp-btn" onClick={() => patchUI({ hidden: [] })}>
              {t('hidden.all')}
            </button>
          </div>
        ) : null}
        {!loaded ? (
          <EmptyState title={t('empty.noData')} hint={t('empty.noDataHint')} />
        ) : visibleRows.length === 0 ? (
          <EmptyState
            title={
              filters.onlyHidden
                ? t('empty.noHidden')
                : filters.onlyFav
                  ? t('empty.noFav')
                  : t('empty.noMatch')
            }
            hint={
              filters.query
                ? t('empty.eqHint')
                : !settings.includeUnlocked &&
                    lockedOut > 0 &&
                    !filters.onlyFav &&
                    !filters.onlyHidden
                  ? t('empty.unlockedHint', { n: lockedOut })
                  : null
            }
          />
        ) : (
          visibleRows.map((row) => (
            <ShipRow
              key={row.key}
              row={row}
              fav={!!favoriteSet[row.key]}
              isHidden={!!hiddenSet[row.key]}
              lang={lang}
              $equips={$equips}
              shipImgMod={shipImgMod}
              serverIp={serverIp}
              marginMagics={marginMagics}
              onPickTarget={pickTarget}
              onToggleFav={toggleFav}
              onHide={hideShip}
              onUnhide={unhideShip}
            />
          ))
        )}
      </div>

      <div className="rmp-foot">
        <span>{t('foot.total', { n: ownedTotal })}</span>
        <span>·</span>
        <span>{t('foot.shown', { n: visibleRows.length })}</span>
        <span>·</span>
        <span>{t('foot.ready', { n: readyCount })}</span>
        {lackCount ? (
          <>
            <span>·</span>
            <span>{t('foot.lack', { n: lackCount })}</span>
          </>
        ) : null}
        <span className="sp" />
        <span className="src" title={t('foot.sourceTip')}>
          {t('foot.source')}
        </span>
        {/* 数据日期：只在 meta 里确实有 fetched 时渲染；过期标黄，别让人拿着半年前的
            材料表去攒资材 */}
        {dataMeta.date ? (
          <>
            <span>·</span>
            <span
              className={`date${dataMeta.stale ? ' stale' : ''}`}
              title={t('foot.dataDateTip', { d: dataMeta.date, n: fmt(dataMeta.entries) })}
            >
              {t('foot.dataDate', { d: dataMeta.date })}
            </span>
          </>
        ) : null}
        <span>·</span>
        <button
          type="button"
          className="rmp-btn rmp-footbtn"
          onClick={dataUpdate.update}
          disabled={dataUpdate.status === 'loading'}
          title={t('data.updateTip')}
        >
          {t(dataUpdate.status === 'loading' ? 'data.updating' : 'data.update')}
        </button>
        {dataStatus ? (
          <span className={`datamsg ${dataStatus.cls}`} title={dataStatus.title || undefined}>
            {dataStatus.text}
          </span>
        ) : null}
      </div>

      {eqOpen ? (
        <EquipSearch
          $ships={$ships}
          $equips={$equips}
          $shipUpgrades={$shipUpgrades}
          owned={ownedLv}
          onClose={() => setEqOpen(false)}
        />
      ) : null}

      {settingsOpen ? (
        <div
          className="rmp-setmask"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false)
          }}
        >
          <SettingsPanel
            embedded
            onClose={() => setSettingsOpen(false)}
            onOpenPrefs={() => {
              setSettingsOpen(false)
              setPrefsOpen(true)
            }}
          />
        </div>
      ) : null}

      {matsOpen ? (
        <MatsPanel
          state={filters.mats || {}}
          hit={visibleRows.length}
          onSet={setMat}
          onClear={clearMats}
          onClose={() => setMatsOpen(false)}
        />
      ) : null}

      {prefsOpen ? (
        <PrefsPanel instances={instances} chainOf={chainFormsOf} onClose={() => setPrefsOpen(false)} />
      ) : null}
    </div>
  )
}
