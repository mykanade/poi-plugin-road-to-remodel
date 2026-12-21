/**
 * 插件 id 与本地存储键。
 *
 * poi 用插件目录名 / `package.json` 的 `name` 认插件，localStorage 键、独立窗口的
 * bounds 键、备份文件里的 `plugin` 字段都带着它。
 *
 * v2.2.0 把 id 从 `poi-plugin-remodel-planner` 改成了 `poi-plugin-road-to-remodel`。
 * 旧键**不删**：读新键为空时回退旧键，所以装过旧版的人换目录名升级之后，收藏 /
 * 隐藏 / 目标形态 / 语言 / 面板状态都还在；备份文件里的旧 `plugin` 字段也照收。
 */

export const PLUGIN_ID = 'poi-plugin-road-to-remodel'
/** 改名前的 id：只用于兼容读取，不要再往它下面写 */
export const LEGACY_PLUGIN_ID = 'poi-plugin-remodel-planner'

export const UI_KEY = `${PLUGIN_ID}:ui:v1`
export const LEGACY_UI_KEY = `${LEGACY_PLUGIN_ID}:ui:v1`
export const SETTINGS_KEY = `${PLUGIN_ID}:settings:v1`
export const LEGACY_SETTINGS_KEY = `${LEGACY_PLUGIN_ID}:settings:v1`
/** 运行时数据缓存：插件内「更新数据」下载的预构建数据包（整包覆盖内置表） */
export const DATA_CACHE_KEY = `${PLUGIN_ID}:data:v1`

/**
 * 读一个键，新键没有就回退旧键，返回原始字符串（解析交给调用方）。
 * 旧键读到了也不搬家：万一回退到旧版插件，那边还认旧键。
 */
export function readKey(key, legacyKey) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null
    const raw = localStorage.getItem(key)
    if (raw) return raw
    return legacyKey ? localStorage.getItem(legacyKey) : null
  } catch (e) {
    return null
  }
}
