import { App } from './app'
import { attachReadyNotify } from './readynotify'
import { SettingsPanel } from './settings'
import { currentUI } from './store'
import { PLUGIN_ID, LEGACY_PLUGIN_ID } from './id'

/** poi 插件栏入口 */
export const reactClass = App

/** poi 的「插件设置」页会渲染这个组件（只依赖 localStorage，不依赖 redux） */
export const settingsClass = SettingsPanel

/**
 * poi 12 在 poiPlugin.windowMode 为 true 时默认把插件放进独立窗口（用户仍可在
 * 插件菜单切回面板）。窗口默认 800×700 太小，字号跟着小；poi 把窗口尺寸记在
 * config 的 `plugin.<id>.bounds`，这里只在从未记录过时给一个更大的默认值，
 * 用户之后手动调整的尺寸不会被覆盖。
 */
let detachReadyNotify = null

/**
 * 回港改造提醒：监听母港响应，出击 / 远征回港时若编队里有收藏的船达到改造
 * 等级，用 poi 自带桌面通知提醒一次。快照从主窗口 store 现取——这里在主窗口
 * 执行，拿得到 const.$ships / info.ships / info.fleets；收藏从 localStorage 读。
 */
function startReadyNotify() {
  try {
    // eslint-disable-next-line global-require
    const { getStore } = require('views/create-store')
    const snapshot = () => ({
      ships: getStore('info.ships'),
      fleets: getStore('info.fleets'),
      $ships: getStore('const.$ships'),
      $upgrades: getStore('const.$shipUpgrades'),
      // 收藏键是实例 id；备份导入走同一份 localStorage，窗口之间共享。
      // 用 currentUI 而非 loadUI：面板刚点收藏时写入有 300ms 防抖，这期间回港
      // 若只读 localStorage 会漏掉刚收藏的船。
      favorites: currentUI().favorites,
    })
    // 插件重载时 pluginDidLoad 可能再跑一次；先卸掉旧监听，避免重复提醒
    if (detachReadyNotify) detachReadyNotify()
    detachReadyNotify = attachReadyNotify({ snapshot })
  } catch (e) {
    // 独立于 poi 运行（本地预览 / 老版 poi 没有 create-store）时不影响加载
  }
}

export function pluginDidLoad() {
  try {
    // eslint-disable-next-line global-require
    const { config } = require('views/env')
    const key = `plugin.${PLUGIN_ID}.bounds`
    if (config && typeof config.get === 'function' && config.get(key) == null) {
      // 改名前的尺寸记在旧键上：搬过来，别让老用户觉得窗口突然变小了
      const legacy = config.get(`plugin.${LEGACY_PLUGIN_ID}.bounds`)
      config.set(key, legacy || { width: 1100, height: 860 })
    }
  } catch (e) {
    // 独立于 poi 运行（本地预览 / 老版 poi）时不影响加载
  }
  startReadyNotify()
}

export function pluginWillUnload() {
  if (detachReadyNotify) detachReadyNotify()
  detachReadyNotify = null
}
