import React, { useEffect, useMemo, useState } from 'react'

import { version as PKG_VERSION } from '../package.json'
import { dataSource } from './dataset'
import { useDataUpdate, useDataVersion, updateStatusText } from './dataupdate'
import { LANGS, setLang, t } from './i18n'
import { clearTargets, loadSettings, readTargets, saveSettings } from './store'
import { CSS } from './styles'
import { wikiDataMeta } from './util'

/**
 * 开关行：整行是 <button role="switch">，点哪都算，Tab 也能到，空格 / 回车都能切。
 * 之前是 <label><input type="checkbox">，原生方块在面板里跟 chip 完全是两种语言。
 */
function SwitchRow({ on, label, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`rmp-swrow ${on ? 'on' : ''}`}
      onClick={onToggle}
    >
      <span className="rmp-grow">{label}</span>
      <span className="rmp-sw" aria-hidden="true">
        <i />
      </span>
    </button>
  )
}

/**
 * 设置页。既可以作为面板内的浮层（传 onClose），也可以直接作为 poi 的 settingsClass
 * 渲染——所以它只依赖 localStorage，不依赖 redux。
 */
export function SettingsPanel({ onClose, embedded, onOpenPrefs }) {
  const [settings, setSettings] = useState(loadSettings)
  const [targetCount, setTargetCount] = useState(() => Object.keys(readTargets()).length)
  // 数据更新 / 恢复内置后 source 文案要立刻变
  const dataVer = useDataVersion()
  const dataUpdate = useDataUpdate()
  const dataSrc = useMemo(() => dataSource(), [dataVer])
  const dataDate = useMemo(
    () => wikiDataMeta(Date.now(), { fetched: dataSrc.fetched, entries: dataSrc.entries }).date,
    [dataSrc],
  )
  const dataStatus = updateStatusText(dataUpdate, t)

  // 面板内浮层按 Esc 关闭：和备份 / 装备反查两个浮层保持一致的手感。
  // 独立设置页（poi 的 settingsClass）没有 onClose，不注册。
  useEffect(() => {
    if (!onClose) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // 语言一改，本组件也要立刻用新语言渲染
  setLang(settings.lang)

  const update = (patch) => {
    const next = { ...loadSettings(), ...patch }
    setSettings(next)
    saveSettings(next)
    if (patch.lang) setLang(patch.lang)
  }

  // 语言是「四选一」，用按钮组替掉原生 select；既然是 radiogroup，方向键就得能换
  const langIdx = LANGS.findIndex((l) => l.value === settings.lang)
  const onLangKey = (ev) => {
    const step =
      ev.key === 'ArrowRight' || ev.key === 'ArrowDown'
        ? 1
        : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp'
          ? -1
          : 0
    if (!step) return
    ev.preventDefault()
    const i = (Math.max(0, langIdx) + step + LANGS.length) % LANGS.length
    update({ lang: LANGS[i].value })
    const btns = ev.currentTarget.querySelectorAll('[role="radio"]')
    if (btns[i]) btns[i].focus()
  }

  const body = (
    <>
      <div className="rmp-sethead">
        <span className="rmp-grow">{t('settings.title')}</span>
        {onClose ? (
          <button type="button" className="rmp-btn" onClick={onClose}>
            {t('settings.close')}
          </button>
        ) : null}
      </div>
      <div className="rmp-setbody">
        <div className="rmp-sec">
          <div className="rmp-sech">{t('settings.lang')}</div>
          <div className="rmp-setrow">
            <span
              className="rmp-seg"
              role="radiogroup"
              aria-label={t('settings.lang')}
              onKeyDown={onLangKey}
            >
              {LANGS.map((l, i) => {
                const on = l.value === settings.lang
                return (
                  <button
                    key={l.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on || (langIdx < 0 && i === 0) ? 0 : -1}
                    className={`rmp-segbtn ${on ? 'on' : ''}`}
                    onClick={() => update({ lang: l.value })}
                  >
                    {l.value === 'auto' ? t(l.label) : l.label}
                  </button>
                )
              })}
            </span>
          </div>
          <div className="rmp-sethint">{t('settings.langTip')}</div>
        </div>

        <div className="rmp-sec">
          <div className="rmp-sech">{t('settings.startup')}</div>
          <SwitchRow
            on={settings.showDone}
            label={t('settings.defaultDone')}
            onToggle={() => update({ showDone: !settings.showDone })}
          />
          <SwitchRow
            on={settings.includeUnlocked}
            label={t('settings.defaultUnlocked')}
            onToggle={() => update({ includeUnlocked: !settings.includeUnlocked })}
          />
          <div className="rmp-sethint">{t('settings.defaultUnlockedTip')}</div>
        </div>

        <div className="rmp-sec">
          <div className="rmp-sech">{t('settings.notifyReady')}</div>
          <SwitchRow
            on={settings.notifyReady}
            label={t('settings.notifyReady')}
            onToggle={() => update({ notifyReady: !settings.notifyReady })}
          />
          <div className="rmp-sethint">{t('settings.notifyReadyTip')}</div>
        </div>

        <div className="rmp-sec">
          <div className="rmp-sech">{t('settings.summaryScope')}</div>
          <div className="rmp-setnote">{t('settings.summaryScopeTip')}</div>
          <div className="rmp-setrow">
            <span className="rmp-grow">
              {t('settings.targets', { n: targetCount })}
            </span>
            <button
              type="button"
              className="rmp-btn"
              onClick={() => {
                clearTargets()
                setTargetCount(0)
              }}
            >
              {t('settings.clearTargets')}
            </button>
          </div>
        </div>

        {/* 只在面板内的设置里出现：解析名单要把记录对到当前母港的实例上，
            poi 的插件设置页是独立窗口，拿不到母港数据。那里只留一句说明，免得
            用户以为功能没做 */}
        {onOpenPrefs ? (
          <div className="rmp-sec">
            <div className="rmp-sech">{t('settings.prefs')}</div>
            <div className="rmp-setnote">{t('settings.prefsTip')}</div>
            <div className="rmp-setrow">
              <span className="rmp-grow" />
              <button type="button" className="rmp-btn" onClick={onOpenPrefs}>
                {t('settings.prefsOpen')}
              </button>
            </div>
          </div>
        ) : (
          <div className="rmp-sec">
            <div className="rmp-sech">{t('settings.prefs')}</div>
            <div className="rmp-setnote">{t('settings.prefsWhere')}</div>
          </div>
        )}

        <div className="rmp-sec">
          <div className="rmp-sech">{t('settings.about')}</div>
          <div className="rmp-setnote">{t('settings.aboutData')}</div>
          <div className="rmp-setrow">
            <span className="rmp-grow">
              {t('data.source', {
                src: t(dataSrc.kind === 'cache' ? 'data.sourceOnline' : 'data.sourceBuiltin'),
                d: dataDate || '—',
              })}
            </span>
          </div>
          <div className="rmp-setrow rmp-datarow">
            <button
              type="button"
              className="rmp-btn"
              onClick={dataUpdate.update}
              disabled={dataUpdate.status === 'loading'}
              title={t('data.updateTip')}
            >
              {t(dataUpdate.status === 'loading' ? 'data.updating' : 'data.update')}
            </button>
            <button
              type="button"
              className="rmp-btn"
              onClick={dataUpdate.restore}
              disabled={dataSrc.kind !== 'cache' || dataUpdate.status === 'loading'}
              title={t('data.restoreTip')}
            >
              {t('data.restore')}
            </button>
          </div>
          {dataStatus ? (
            <div className={`rmp-setmsg ${dataStatus.cls}`} title={dataStatus.title || undefined}>
              {dataStatus.text}
            </div>
          ) : null}
          <div className="rmp-sethint">{t('data.tip')}</div>
          <div className="rmp-sethint">{t('settings.version', { v: PKG_VERSION })}</div>
        </div>
      </div>
    </>
  )

  if (embedded) return <div className="rmp-set rmp-set-embedded">{body}</div>
  // 独立渲染（poi 的插件设置页）时包一层 .rmp-root，样式变量才有定义
  return (
    <div className="rmp-root rmp-root-inline">
      {/* poi 设置页是独立窗口，往 document.head 注入的样式进不去；样式跟组件走。
          embedded（面板内浮层）不用再放一份——外层 App 的根节点已经带了 */}
      <style>{CSS}</style>
      <div className="rmp-set">{body}</div>
    </div>
  )
}
