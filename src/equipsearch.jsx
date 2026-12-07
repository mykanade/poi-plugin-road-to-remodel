import React, { useEffect, useMemo, useState } from 'react'

import { EmptyState } from './empty'
import { t } from './i18n'
import { equipCN, equipJP, equipSourceTotal, lookupEquip } from './equips'
import { fmt, tr } from './util'

const matShort = (key) => t(`matShort.${key}`)

/** 每件装备默认列几处来源，其余折起来（25mm连装机枪有 80+ 处，全铺开没法看） */
const SRC_HEAD = 6

/** 改这一步要过的硬门槛，只有图纸 / 详报 / 甲板值得单独标出来 */
const GATES = [
  ['blueprint', 'matShort.blueprint'],
  ['report', 'matShort.report'],
  ['catapult', 'matShort.catapult'],
]

function gatesOf(s) {
  const out = []
  for (const [key, label] of GATES) {
    if (s[key]) out.push(`${t(label)}×${fmt(s[key])}`)
  }
  return out
}

/** 名字：有中文用中文，日文名放后面当副标题（游戏里显示的是日文，方便对照） */
function useNames($equips) {
  return useMemo(() => {
    return (id) => {
      const cn = equipCN(id)
      const m = $equips && ($equips[id] || $equips[String(id)])
      const jp = tr((m && m.api_name) || equipJP(id))
      return { cn, jp, main: cn || jp }
    }
  }, [$equips])
}

function SourceLine({ s }) {
  const gates = gatesOf(s)
  const pill =
    s.status === 0
      ? { cls: 'ready', text: t('eq.ready') }
      : s.status === 1
        ? { cls: 'wait', text: t('eq.short', { n: s.gap }) }
        : { cls: 'none', text: t('eq.none') }
  return (
    <div className={`rmp-src ${s.status === 2 ? 'off' : ''}`}>
      <span className="rmp-srcfrom">{tr(s.fromName)}</span>
      <span className="rmp-srcarrow">→</span>
      <span className="rmpsrcto">{tr(s.toName)}</span>
      {s.level ? <span className="rmp-lv">Lv.{s.level}</span> : null}
      {s.star ? <span className="rmp-req">{`★${s.star}`}</span> : null}
      {gates.map((g) => (
        <span key={g} className="rmp-req hot">
          {g}
        </span>
      ))}
      <span className="rmp-grow" />
      <span className={`rmp-pill ${pill.cls}`}>{pill.text}</span>
    </div>
  )
}

function Card({ hit, names, ready }) {
  const [all, setAll] = useState(false)
  const srcs = hit.sources
  const shown = all ? srcs : srcs.slice(0, SRC_HEAD)
  const rest = srcs.length - shown.length
  const nm = names(hit.id)
  return (
    <div className={`rmp-eqcard ${srcs.length ? '' : 'nosrc'}`}>
      <div className="rmp-eqhd">
        <span className="rmp-eqname">{nm.main}</span>
        {nm.cn && nm.jp && nm.jp !== nm.cn ? <span className="rmp-eqjp">{nm.jp}</span> : null}
        <span className="rmp-grow" />
        {srcs.length ? (
          <span className="rmp-eqcnt">{t('eq.src', { n: srcs.length })}</span>
        ) : ready ? (
          <span className="rmp-eqnone">{t('eq.noSource')}</span>
        ) : null}
      </div>
      {shown.map((s, i) => (
        <SourceLine key={`${s.fromId}-${i}`} s={s} />
      ))}
      {rest > 0 ? (
        <button type="button" className="rmp-eqmore" onClick={() => setAll(true)}>
          {t('eq.more', { n: rest })}
        </button>
      ) : null}
    </div>
  )
}

/**
 * 装备反查浮层：为「为了某件装备去练某艘船」这个场景做。
 *
 * 装备名支持中文（wiki 译名）、日文（游戏内名）、带 # 的编号三种输入，汉字
 * 数字还会折叠成阿拉伯数字，所以「91」也能找到「九一式彻甲弹」；纯数字
 * 91 不会命中编号 91 的装备，按编号搜要打「#91」。
 *
 * `initialQuery` 是打开时的初始关键词（渲染测试用它验证「搜不到」那一屏），
 * 面板正常打开时不传。
 */
export function EquipSearch({ $ships, $equips, $shipUpgrades, owned, onClose, initialQuery = '' }) {
  const [q, setQ] = useState(initialQuery)
  const names = useNames($equips)

  // 母港主表没到（还没收到 api_start2）时建不出来源索引，先说清楚，别把每件装备都标成「无来源」
  const ready = !!$ships
  const total = useMemo(() => equipSourceTotal($ships, $shipUpgrades), [$ships, $shipUpgrades])
  const hits = useMemo(() => {
    const query = q.trim()
    if (!query) return []
    return lookupEquip(query, { $ships, upgrades: $shipUpgrades, owned }, 24)
  }, [q, $ships, $shipUpgrades, owned])

  // Esc：有输入先清空（大概想重来），空输入再关浮层。挂在 document 上而不是输入框上——
  // 点过结果列表之后焦点已经不在框里，原先只绑在框内的 Esc 就失效了，
  // 和设置 / 备份两个浮层的手感也对不上。
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (q) setQ('')
      else onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [q, onClose])

  return (
    <div
      className="rmp-setmask"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="rmp-eq" role="dialog" aria-label={t('eq.open')}>
        <div className="rmp-sethead">
          <span>{t('eq.open')}</span>
          <span className="rmp-grow" />
          <button type="button" className="rmp-btn" onClick={onClose} title={t('eq.close')}>
            ✕
          </button>
        </div>
        <div className="rmp-eqsearch">
          <input
            className="rmp-input"
            placeholder={t('eq.ph')}
            value={q}
            autoFocus
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="rmp-eqbody">
          {!ready ? <div className="rmp-eqhint rmp-eqwait">{t('eq.noMaster')}</div> : null}
          {!q.trim() ? (
            <div className="rmp-eqhint">
              {t('eq.hint', { n: total })}
              <div className="rmp-egex">
                {['九一式', '三式弹', '大发动艇', '91'].map((x) => (
                  <button key={x} type="button" className="rmp-chip" onClick={() => setQ(x)}>
                    {x}
                  </button>
                ))}
              </div>
            </div>
          ) : hits.length === 0 ? (
            <EmptyState title={t('eq.empty')} hint={t('eq.emptyHint')} />
          ) : (
            hits.map((h) => <Card key={h.id} hit={h} names={names} ready={ready} />)
          )}
        </div>
      </div>
    </div>
  )
}
