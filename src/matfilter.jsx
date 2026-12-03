import React, { useEffect } from 'react'

import { t } from './i18n'
import { EQUIP_COST_KEY, FILTER_KEYS } from './util'

/**
 * 材料筛选浮层。
 *
 * 工具栏从 6 个 chip（只能筛图纸 / 详报 / 甲板）换成一个入口 + 这张表，
 * 覆盖 13 种材料加「消耗装备」。每行三态，取值存 filters.mats：
 * 缺键 = 不限，1 = 需，-1 = 不需——同一维度的三个值，所以
 * 「要图纸、不要详报」这种组合是天然成立的，不需要互斥表。
 *
 * 做成三个显式分段而不是「点一下循环」：直接点哪个就是哪个，
 * 也能一眼看全三个选项；键盘上就是一组 radio（方向键不接管，
 * Tab 逐格走，和设置页的语言选择器手感一致）。
 */
const STATE_VALUES = [0, 1, -1]
const STATE_KEYS = ['mats.any', 'mats.need', 'mats.skip']
const STATE_CLS = ['', 'need', 'skip']

function matLabel(key) {
  return key === EQUIP_COST_KEY ? t('filter.equipCost') : t(`mat.${key}`)
}

function TriRow({ matKey, value, onSet }) {
  const name = matLabel(matKey)
  return (
    <div className="rmp-matrow">
      <span className="rmp-matname" title={name}>
        {name}
      </span>
      <span className="rmp-tri" role="radiogroup" aria-label={name}>
        {STATE_VALUES.map((v, i) => {
          const on = (value || 0) === v
          const cls = ['rmp-tribtn']
          if (STATE_CLS[i]) cls.push(STATE_CLS[i])
          if (on) cls.push('on')
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              className={cls.join(' ')}
              onClick={() => onSet(matKey, v)}
            >
              {t(STATE_KEYS[i])}
            </button>
          )
        })}
      </span>
    </div>
  )
}

export function MatsPanel({ state, hit, onSet, onClear, onClose }) {
  // Esc 关闭：和设置 / 备份 / 装备反查三个浮层一致。
  // Esc 只关浮层、不清条件——条件清空有专门的按钮，误触代价不一样。
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const picked = state || {}
  const count = FILTER_KEYS.reduce((n, k) => (picked[k] ? n + 1 : n), 0)

  return (
    <div
      className="rmp-setmask"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="rmp-set rmp-mats" role="dialog" aria-label={t('mats.title')}>
        <div className="rmp-sethead">
          <span className="rmp-grow">{t('mats.title')}</span>
          <button type="button" className="rmp-btn" onClick={onClose}>
            {t('mats.done')}
          </button>
        </div>
        <div className="rmp-matsbody">
          <div className="rmp-matshint">{t('mats.hint')}</div>
          {FILTER_KEYS.map((key) => (
            <TriRow key={key} matKey={key} value={picked[key]} onSet={onSet} />
          ))}
        </div>
        <div className="rmp-setfoot">
          <span className="rmp-grow">{t('mats.hit', { n: hit })}</span>
          <button
            type="button"
            className="rmp-btn"
            onClick={onClear}
            disabled={count === 0}
            title={t('mats.clearTip')}
          >
            {t('mats.clear')}
          </button>
        </div>
      </div>
    </div>
  )
}
