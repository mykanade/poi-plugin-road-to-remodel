import { build } from 'esbuild'

const watch = process.argv.includes('--watch')

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['src/index.jsx'],
  // 产物故意不叫 index.js：poi 12 按扩展名选加载方式，.js 走 import()（ESM 语义），
  // 拿到的命名空间里 reactClass 在 default 上，插件会「列表里有、插件栏没图标」；
  // .es / .jsx / .ts 走 require() + babel hook，顶层 reactClass 能直接读到，
  // 而且 react 与 poi 主程序共用同一实例。内容仍是 CJS。
  outfile: 'index.es',
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'chrome110',
  jsx: 'transform',
  // 装备名和界面文案含中文 / 日文，按 UTF-8 输出；ascii 转义会把 \uXXXX 撑成两倍体积
  charset: 'utf8',
  loader: { '.js': 'jsx', '.json': 'json' },
  // sourcemap 一并打进 npm 包（package.json 的 files 里有 index.es.map），线上报错能对回源码
  sourcemap: true,
  // minify 只压缩逻辑部分，静态数据仍可读；调试靠 index.es.map
  minify: true,
  logLevel: 'info',
  // poi 运行时会提供这些模块，不要打包进来
  external: [
    'react',
    'react-dom',
    'react-redux',
    'redux',
    'reselect',
    'prop-types',
    'electron',
    'views/*',
    'i18next',
    'react-i18next',
  ],
}

if (watch) {
  const { context } = await import('esbuild')
  const ctx = await context(options)
  await ctx.watch()
  console.log('watching...')
} else {
  await build(options)
}
