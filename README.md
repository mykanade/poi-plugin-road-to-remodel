# poi-plugin-road-to-remodel

English | [中文](README.zh-CN.md)

A [poi](https://github.com/poooi/poi) (v11 / v12) plugin that lists the remodel chain of every ship in your base — next levels, required materials, and how much you still lack — in one panel. Works in the sidebar or in a standalone window; the UI ships in Chinese, Japanese and English and follows poi's light / dark theme.

## Features

- One card per ship: name, level, ship type, lock marker, status (ready / N levels short / missing materials with exact counts / final form) and the full remodel chain.
- Material totals for whatever is currently filtered, checked live against your stock; steel and ammo are always shown. Collapse the header if you don't need it.
- **Target form**: click any step to plan up to that form — totals, filters and material conditions follow the truncated chain. Click it again to go back to the whole chain.
- Filter by the 14 material kinds (each `any / need / don't need`), by remodel-ready only, ship type, favorites or hidden only, and by name.
- Display scope: locked, unfinished, visible ships by default; two toggles (remembered, not filters) bring finished and unlocked ships back in. The **hidden** view ignores both toggles, so anything you hid is always listed there with full detail and a per-row **Restore** button (plus restore-all).
- Sort by remodel level, current level, levels to go, name, ship type or number of steps; ascending / descending. Favorites stay pinned on top.
- **Equipment lookup**: find equipment by Chinese name, Japanese name or `#id`, then see which ships grant it on remodel and whether you already own it.
- Favorite / hide ships, and back up favorites, hidden flags and target forms as portable JSON.
- Keyboard friendly: overlays close with Esc; steps, toggles and stars are reachable with Tab / Enter / Space.

## Install

**From npm (easiest, and how you upgrade later).** In poi go to Settings → Plugins, find the *Install directly from npm* field, type

```
poi-plugin-road-to-remodel
```

and press Install, then restart poi. The package lives on npm, so poi resolves it to the current `latest`. The equivalent command line is `cd %APPDATA%\poi\plugins-extra && npm install poi-plugin-road-to-remodel`.

The plugin is **not** in poi's built-in plugin list — that list is a fixed set of official plugins shipped with poi, so no `poi-plugin-*` package from npm shows up there. You have to type the name; it must start with `poi-plugin-`.

**From a tarball (offline).**

1. Download `poi-plugin-road-to-remodel-*.tar.gz` from the [releases page](https://github.com/mykanade/poi-plugin-road-to-remodel/releases) and unpack it.
2. Put the whole `poi-plugin-road-to-remodel/` folder into
   `%APPDATA%\poi\plugins-extra\node_modules\poi-plugin-road-to-remodel\`
3. Restart poi — the plugin appears in the plugin bar as “Remodel Planner” (改造计划).

The entry point must stay `index.es`: poi 12 loads `.js` as ESM and then can't see the exported `reactClass`. Don't put `react` / `react-dom` / `react-redux` / `redux` inside the plugin folder — a second React copy crashes hooks.

Upgrading is just installing again (or overwriting the folder); settings, favorites, hidden flags and target forms live in the browser's localStorage. To uninstall, delete the folder and the `poi-plugin-road-to-remodel:ui:v1` / `:settings:v1` keys if you want a clean slate.

## Data

Remodel chains, levels, steel and ammo come from the game's own `api_start2` (`api_mst_ship`); steel / ammo prefer the game values and fall back to the wiki only when the game value is 0. Item materials (blueprint, action report, catapult, gun / aircraft / armament materials, new technology, factory resources, devmats, buckets, consumed equipment) come from the Chinese KanColle wiki module `模块:舰娘数据`, with the English wiki filling in forms the Chinese module is missing. Everything is baked into `index.es` at build time — the panel makes no network requests.

## Limitations

- Downgrade remodels (Yamato Kai Ni ⇄ Kai Ni Ju, Yūbari Kai Ni ⇄ Kai Ni Toku, …) are neither listed nor counted.
- Equipment lookup covers remodel rewards only, not development or improvement results.
- Ship names stay Japanese — this plugin does not translate them (use a translation plugin for that).

## Development

```bash
npm ci
npm run build   # index.es / index.es.map
npm test        # remodel chain, prefs, i18n, equipment lookup, render smoke
npm run data    # refresh wiki data (needs Python + network)
```

UI notes in detail, the data pipeline and the full FAQ are in the Chinese README: [README.zh-CN.md](README.zh-CN.md).

## License

[MIT](LICENSE) © 2026 mykanade
