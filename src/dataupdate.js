/**
 * 在线更新数据：按钮 → 下载预构建数据包 → 校验 → 落本地缓存。
 *
 * 解析/合并全部留在 tools/ 的 Python 管线与 CI 里，插件只认打包好的单个 JSON。
 * 下载只在用户点按钮时发生；任何失败都保留现有数据，不自动覆盖。
 *
 * 下载用 Node 的 https（渲染进程里带 Node 能力），绕开浏览器 CORS；测试通过
 * `runDataUpdate({ fetchText })` 注入假传输，不联网。
 */
import { useCallback, useEffect, useRef, useState } from 'react'

import {
  MAX_BUNDLE_CHARS,
  clearCache,
  dataVersion,
  isBundleNewer,
  saveBundle,
  subscribeData,
  validateBundle,
} from './dataset'
import { wikiDataMeta } from './util'

export const DATA_URLS = [
  'https://cdn.jsdelivr.net/gh/mykanade/poi-plugin-road-to-remodel@data/dist-data.json',
  'https://raw.githubusercontent.com/mykanade/poi-plugin-road-to-remodel/data/dist-data.json',
]

/**
 * 单次请求的**空闲**超时：10 秒没有数据流动就中止，不是下载总时长上限。
 * 两个地址顺序尝试，最坏各自空闲 10 秒后给结果。
 */
export const FETCH_TIMEOUT_MS = 10000

function nodeRequire(name) {
  try {
    // eslint-disable-next-line no-undef
    if (typeof require === 'function') return require(name)
  } catch (e) {
    /* ignore */
  }
  try {
    if (typeof window !== 'undefined' && typeof window.require === 'function') {
      return window.require(name)
    }
  } catch (e) {
    /* ignore */
  }
  return null
}

/**
 * 用 Node https 拉文本：10 秒空闲超时（无数据流动才中止，流式慢下载可以超过 10 秒）、
 * 体积封顶、最多跟 3 次重定向。
 * 返回 Promise<string>；非 200、超限、超时都 reject，由上层换镜像或报错。
 */
export function httpsGetText(url, opts = {}) {
  const { timeoutMs = FETCH_TIMEOUT_MS, maxBytes = MAX_BUNDLE_CHARS, redirects = 0 } = opts
  return new Promise((resolve, reject) => {
    const https = nodeRequire('https')
    if (!https || typeof https.get !== 'function') {
      reject(new Error('当前环境不支持 https'))
      return
    }
    let settled = false
    const finish = (fn, val) => {
      if (settled) return
      settled = true
      fn(val)
    }
    let req
    try {
      req = https.get(
        url,
        { headers: { 'User-Agent': 'poi-plugin-road-to-remodel' } },
        (res) => {
          const code = res.statusCode || 0
          if (code >= 300 && code < 400 && res.headers && res.headers.location) {
            res.resume()
            if (redirects >= 3) {
              finish(reject, new Error('重定向次数过多'))
              return
            }
            let next
            try {
              next = new URL(res.headers.location, url).toString()
            } catch (e) {
              finish(reject, new Error('重定向地址无效'))
              return
            }
            httpsGetText(next, { timeoutMs, maxBytes, redirects: redirects + 1 }).then(
              (t) => finish(resolve, t),
              (e) => finish(reject, e),
            )
            return
          }
          if (code !== 200) {
            res.resume()
            finish(reject, new Error(`HTTP ${code}`))
            return
          }
          const chunks = []
          let size = 0
          res.on('data', (chunk) => {
            if (settled) return
            size += chunk.length
            if (size > maxBytes) {
              finish(reject, new Error('数据包过大'))
              try {
                req.destroy()
              } catch (e) {
                /* ignore */
              }
              return
            }
            chunks.push(chunk)
          })
          res.on('end', () => {
            if (settled) return
            try {
              finish(resolve, Buffer.concat(chunks).toString('utf8'))
            } catch (e) {
              try {
                finish(resolve, chunks.map((c) => String(c)).join(''))
              } catch (e2) {
                finish(reject, e2)
              }
            }
          })
          res.on('error', (e) => finish(reject, e))
        },
      )
      if (req && typeof req.setTimeout === 'function') {
        req.setTimeout(timeoutMs, () => {
          finish(reject, new Error('请求超时'))
          try {
            req.destroy()
          } catch (e) {
            /* ignore */
          }
        })
      }
      if (req && typeof req.on === 'function') req.on('error', (e) => finish(reject, e))
    } catch (e) {
      finish(reject, e)
    }
  })
}

/**
 * 执行一次「下载 → 校验 → 比较新旧 → 保存」。
 *
 * 返回：
 *   { status: 'updated', bundle, url }   已启用新数据
 *   { status: 'latest' }                 下载包与当前数据同版本或更旧
 *   { status: 'error', error }           全部地址失败；现有数据保持不动
 */
export async function runDataUpdate(opts = {}) {
  const fetchText = opts.fetchText || httpsGetText
  const urls = opts.urls || DATA_URLS
  let lastError = ''

  for (const url of urls) {
    let text
    try {
      text = await fetchText(url)
    } catch (e) {
      lastError = (e && e.message) || String(e)
      continue
    }
    if (typeof text !== 'string' || !text) {
      lastError = '返回内容为空'
      continue
    }
    if (text.length > MAX_BUNDLE_CHARS) {
      lastError = '数据包过大'
      continue
    }
    let bundle
    try {
      bundle = JSON.parse(text)
    } catch (e) {
      lastError = '返回内容不是有效 JSON'
      continue
    }
    const check = validateBundle(bundle)
    if (!check.ok) {
      lastError = check.errors[0] || '数据包校验失败'
      continue
    }
    if (!isBundleNewer(bundle)) return { status: 'latest' }
    const saved = saveBundle(bundle)
    if (!saved.ok) {
      lastError = saved.errors[0] || '写入缓存失败'
      break
    }
    return { status: 'updated', bundle, url }
  }

  return { status: 'error', error: lastError || '更新失败' }
}

/** 订阅数据版本号：在线数据切换 / 恢复内置后组件重新渲染，memo 依赖随之失效 */
export function useDataVersion() {
  const [ver, setVer] = useState(() => dataVersion())
  useEffect(() => subscribeData(() => setVer(dataVersion())), [])
  return ver
}

/** 数据更新按钮的状态机（idle / loading / updated / latest / error / restored） */
export function useDataUpdate() {
  const [state, setState] = useState({ status: 'idle', date: '', entries: 0, error: '' })
  const alive = useRef(true)
  const busy = useRef(false)

  useEffect(() => {
    // setup 里也要置 true：React StrictMode 开发态会先 cleanup 再重新 setup
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const update = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    if (alive.current) setState({ status: 'loading', date: '', entries: 0, error: '' })
    try {
      const res = await runDataUpdate()
      if (!alive.current) return
      if (res.status === 'updated') {
        const meta = (res.bundle.tables.remodelwiki && res.bundle.tables.remodelwiki._meta) || {}
        setState({
          status: 'updated',
          date: wikiDataMeta(Date.now(), meta).date,
          entries: meta.entries || 0,
          error: '',
        })
      } else if (res.status === 'latest') {
        setState({ status: 'latest', date: '', entries: 0, error: '' })
      } else {
        setState({ status: 'error', date: '', entries: 0, error: res.error || '' })
      }
    } catch (e) {
      if (alive.current) {
        setState({ status: 'error', date: '', entries: 0, error: (e && e.message) || '' })
      }
    } finally {
      busy.current = false
    }
  }, [])

  const restore = useCallback(() => {
    clearCache()
    if (alive.current) setState({ status: 'restored', date: '', entries: 0, error: '' })
  }, [])

  return { ...state, update, restore }
}

/** 把更新状态转成界面文案；失败时附带 tooltip 里的具体原因 */
export function updateStatusText(res, t) {
  if (!res) return null
  switch (res.status) {
    case 'updated':
      return { cls: 'ok', text: t('data.updated', { d: res.date || '?' }), title: '' }
    case 'latest':
      return { cls: 'ok', text: t('data.latest'), title: '' }
    case 'restored':
      return { cls: 'ok', text: t('data.restored'), title: '' }
    case 'error':
      return {
        cls: 'bad',
        text: t('data.failed'),
        title: t('data.failedTip', { msg: res.error || '-' }),
      }
    default:
      return null
  }
}
