import React, { useEffect, useMemo, useState } from 'react'

import { t } from './i18n'
import { buildPrefs, matchPrefs, readPrefsJSON } from './prefs'
import { applyPrefs, readPrefsState } from './store'

/** 剪贴板：Electron 里 navigator.clipboard 有时要用户手势/权限，退回 execCommand */
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) {
    /* 落到下面的兜底 */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand && document.execCommand('copy')
    document.body.removeChild(ta)
    return !!ok
  } catch (e) {
    return false
  }
}

/** 下载 .json；独立窗口里万一没接下载器，至少复制还可用 */
function downloadJSON(text, name) {
  try {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return true
  } catch (e) {
    return false
  }
}

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/**
 * 收藏 / 隐藏 / 目标形态的备份浮层：上半导出、下半导入，一个面板看全，不用来回切。
 *
 * 名单里存的是「实例 id + 图鉴 id + 等级」，所以既能同机恢复（实例 id 精确命中），
 * 也能换机器 / 换存档（按图鉴 id 找，多号机取等级最接近的）。目标形态额外存
 * 「目标舰娘 id」，导入时在当前改造链里重新定位是第几步，不依赖导出时的步数。
 */
export function PrefsPanel({ instances, chainOf, onClose }) {
  const [state, setState] = useState(readPrefsState)
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState(null)

  const built = useMemo(() => buildPrefs(state, instances, chainOf), [state, instances, chainOf])
  const text = useMemo(() => JSON.stringify(built.data, null, 2), [built])
  // 导出框按内容行数自适应（84–210px）：名单只有两艘时不该留一大片空，
  // 有三四十艘时也不该只露出五行还要用手拖
  const exportHeight = useMemo(() => {
    const rows = text.split('\n').length
    return Math.min(210, Math.max(84, rows * 18 + 16))
  }, [text])
  // 一次遍历出三个计数：名单可能有几十条，没必要 filter 三遍
  const counts = useMemo(() => {
    let f = 0
    let h = 0
    let t = 0
    for (const x of built.data.ships) {
      if (x.f) f += 1
      if (x.h) h += 1
      if (x.s) t += 1
    }
    return { f, h, t, n: built.data.ships.length }
  }, [built])

  // Esc：有粘贴内容先清掉（大概想重来），没有就关浮层——和装备反查一致
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (paste) setPaste('')
      else onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [paste, onClose])

  const doCopy = async () => {
    const ok = await copyText(text)
    setMsg({ ok, text: ok ? t('prefs.copied') : t('prefs.copyFail') })
  }
  const doDownload = () => {
    const ok = downloadJSON(text, `remodel-prefs-${stamp()}.json`)
    setMsg({ ok, text: ok ? t('prefs.downloaded') : t('prefs.dlFail') })
  }

  const doImport = (mode) => {
    const parsed = readPrefsJSON(paste)
    if (parsed.error) {
      setMsg({ ok: false, text: t(`prefs.err.${parsed.error}`) })
      return
    }
    const hit = matchPrefs(parsed.data, instances, chainOf)
    const targetCount = Object.keys(hit.targets || {}).length
    if (!hit.hidden.length && !hit.favorites.length && !targetCount) {
      // 船找到了却没有可还原的内容（已经在目标形态上 / 目标不在链里）和「一艘没找到」
      // 是两回事，提示不能一样，否则玩家会以为备份坏了
      setMsg({ ok: false, text: t(hit.matched ? 'prefs.err.nothingToDo' : 'prefs.err.noMatch') })
      return
    }
    if (mode === 'replace') {
      const n = hit.hidden.length + hit.favorites.length + targetCount
      const ok = typeof window === 'undefined' || !window.confirm || window.confirm(t('prefs.confirmReplace', { n }))
      if (!ok) return
    }
    applyPrefs(hit, mode)
    // 名单变了，导出框和计数要跟着刷新（否则导完还显示旧的）
    setState(readPrefsState())
    const lines = [
      t('prefs.done', { f: hit.favorites.length, h: hit.hidden.length, t: targetCount }),
      hit.fuzzy ? t('prefs.doneFuzzy', { n: hit.fuzzy }) : '',
      hit.dropped.length
        ? t('prefs.doneDropped', {
            n: hit.dropped.length,
            list: hit.dropped.slice(0, 6).join('、') + (hit.dropped.length > 6 ? '…' : ''),
          })
        : '',
      hit.missing.length
        ? t('prefs.doneMissing', {
            n: hit.missing.length,
            list: hit.missing.slice(0, 8).join('、') + (hit.missing.length > 8 ? '…' : ''),
          })
        : '',
    ].filter(Boolean)
    setMsg({ ok: true, text: lines.join('\n') })
  }

  return (
    <div
      className="rmp-setmask"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="rmp-prefs" role="dialog" aria-label={t('prefs.title')}>
        <div className="rmp-sethead">
          <span className="rmp-grow">{t('prefs.title')}</span>
          <button
            type="button"
            className="rmp-btn"
            onClick={onClose}
            title={t('prefs.close')}
            aria-label={t('prefs.close')}
          >
            ✕
          </button>
        </div>

        <div className="rmp-prefsbody">
          <div className="rmp-prefscount">
            {t('prefs.count', { f: counts.f, h: counts.h, t: counts.t })}
            {built.stale.favorites || built.stale.hidden || built.stale.targets ? (
              <span className="rmp-prefsstale">
                {t('prefs.stale', {
                  n: built.stale.favorites + built.stale.hidden + built.stale.targets,
                })}
              </span>
            ) : null}
          </div>

          <div className="rmp-sec">
            <div className="rmp-sech">{t('prefs.export')}</div>
            <div className="rmp-setnote">{t('prefs.exportTip')}</div>
            <textarea
              className="rmp-prefsarea"
              readOnly
              value={text}
              spellCheck={false}
              aria-label={t('prefs.export')}
              style={{ height: `${exportHeight}px` }}
            />
            {counts.n === 0 ? <div className="rmp-sethint">{t('prefs.emptyList')}</div> : null}
            <div className="rmp-prefsrow">
              <button type="button" className="rmp-btn primary" disabled={!counts.n} onClick={doCopy}>
                {t('prefs.copy')}
              </button>
              <button type="button" className="rmp-btn" disabled={!counts.n} onClick={doDownload}>
                {t('prefs.download')}
              </button>
            </div>
          </div>

          <div className="rmp-sec">
            <div className="rmp-sech">{t('prefs.import')}</div>
            <div className="rmp-setnote">{t('prefs.importTip')}</div>
            <textarea
              className="rmp-prefsarea"
              placeholder={t('prefs.pastePh')}
              value={paste}
              spellCheck={false}
              aria-label={t('prefs.import')}
              onChange={(e) => {
                setPaste(e.target.value)
                if (msg) setMsg(null)
              }}
            />
            <div className="rmp-prefsrow">
              <button
                type="button"
                className="rmp-btn primary"
                disabled={!paste.trim()}
                onClick={() => doImport('merge')}
              >
                {t('prefs.merge')}
              </button>
              <button
                type="button"
                className="rmp-btn warn"
                disabled={!paste.trim()}
                onClick={() => doImport('replace')}
              >
                {t('prefs.replace')}
              </button>
            </div>
          </div>

          {msg ? (
            <div className={`rmp-prefsmsg ${msg.ok ? 'ok' : 'bad'}`}>
              {msg.text.split('\n').map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
