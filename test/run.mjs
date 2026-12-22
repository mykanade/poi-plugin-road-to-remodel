import { rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

// Python 工具脚本的解析测试：找得到 python 就跑，找不到只提示不失败
// （npm test 对只装了 Node 的环境仍可运行；CI 有 setup-python，一定会跑）
function runPythonTests() {
  const candidates = [process.env.PYTHON, 'python3', 'python'].filter(Boolean)
  for (const py of candidates) {
    const r = spawnSync(py, ['test/py_fetch_wiki_remodel.py'], { stdio: 'inherit' })
    if (r.error && r.error.code === 'ENOENT') continue
    if (r.status !== 0) {
      throw new Error(`python tests failed (${py}, exit ${r.status})`)
    }
    return
  }
  console.warn('⚠ 未找到 python，跳过 fetch-wiki-remodel 解析测试')
}

runPythonTests()

const targets = [
  { entryPoints: ['test/render.jsx'], outfile: 'test/out.cjs' },
  { entryPoints: ['test/chain.js'], outfile: 'test/chain.cjs' },
  { entryPoints: ['test/i18n.js'], outfile: 'test/i18n.cjs' },
  { entryPoints: ['test/equip.js'], outfile: 'test/equip.cjs' },
  { entryPoints: ['test/prefs.js'], outfile: 'test/prefs.cjs' },
  { entryPoints: ['test/readynotify.js'], outfile: 'test/readynotify.cjs' },
  { entryPoints: ['test/update.js'], outfile: 'test/update.cjs' },
]

for (const t of targets) {
  buildSync({
    ...t,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'transform',
    loader: { '.js': 'jsx', '.json': 'json' },
    logLevel: 'warning',
  })
}

const require = createRequire(import.meta.url)
// 跑完就删：四个 .cjs 加起来好几 MB，重新编译只要几十毫秒，没必要留在盘上
try {
  require('./chain.cjs')
  require('./i18n.cjs')
  require('./equip.cjs')
  require('./prefs.cjs')
  require('./readynotify.cjs')
  require('./out.cjs')
  // 异步流程（假传输的 Promise）在模块求值后继续跑完；放最后避免全局 mock 干扰其他测试
  require('./update.cjs')
} finally {
  for (const { outfile } of targets) rmSync(outfile, { force: true })
}
