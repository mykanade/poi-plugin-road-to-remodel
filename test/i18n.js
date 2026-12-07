/** 多语言完整性：三种语言的键必须一一对应，插值占位符也要一致（{n} 写成 {m} 会静默失效） */
import assert from 'node:assert'

import { DICTS_FOR_TEST as DICTS, getLang, setLang, stypeLabel, t } from '../src/i18n'

const ZH = DICTS['zh-CN']
const LANGS = ['en-US', 'ja-JP']
const tokens = (str) => (String(str).match(/\{[a-zA-Z]+\}/g) || []).sort().join(',')

for (const lang of LANGS) {
  const dict = DICTS[lang]
  const missing = Object.keys(ZH).filter((k) => dict[k] == null)
  const extra = Object.keys(dict).filter((k) => ZH[k] == null)
  assert.deepStrictEqual(missing, [], `${lang} 缺少 ${missing.length} 个键：${missing.slice(0, 8).join(', ')}`)
  assert.deepStrictEqual(extra, [], `${lang} 多出 ${extra.length} 个键：${extra.slice(0, 8).join(', ')}`)
  const bad = Object.keys(ZH).filter((k) => tokens(ZH[k]) !== tokens(dict[k]))
  assert.deepStrictEqual(bad, [], `${lang} 的占位符和中文不一致：${bad.slice(0, 8).join(', ')}`)
}

// 切换语言后 t() 立即生效，未知键回退中文再回退键名
setLang('zh-CN')
assert.strictEqual(t('row.ready'), '可改造')
assert.strictEqual(t('row.lackLevel', { n: 7 }), '差 7 级')
setLang('ja-JP')
assert.strictEqual(getLang(), 'ja-JP')
assert.strictEqual(t('row.ready'), '改装可能')
setLang('en-US')
assert.strictEqual(t('row.lackLevel', { n: 7 }), '7 lv. left')
assert.strictEqual(t('no.such.key'), 'no.such.key')

// 舰种显示名：游戏 id 8 / 9 都叫「戦艦」，只在显示层加后缀，其余舰种原样。
// 后缀跟随插件语言；没有 window.i18n 的测试环境里 tr() 回退成游戏原名「戦艦」。
setLang('zh-CN')
assert.strictEqual(stypeLabel(8, '戦艦'), '戦艦 (高速)')
assert.strictEqual(stypeLabel(9, '戦艦'), '戦艦 (低速)')
assert.strictEqual(stypeLabel(2, '駆逐艦'), '駆逐艦', '其余舰种不加后缀')
assert.strictEqual(stypeLabel(8, '？'), '？', '取不到舰种名时不硬塞后缀')
setLang('en-US')
assert.strictEqual(stypeLabel(8, '戦艦'), '戦艦 (Fast)')
assert.strictEqual(stypeLabel(9, '戦艦'), '戦艦 (Slow)')
setLang('ja-JP')
assert.strictEqual(stypeLabel(8, '戦艦'), '戦艦 (高速)')
assert.strictEqual(stypeLabel(9, '戦艦'), '戦艦 (低速)')
setLang('zh-CN')

console.log('i18n tests OK')
