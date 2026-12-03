import { App } from './app'
import { SettingsPanel } from './settings'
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
}
