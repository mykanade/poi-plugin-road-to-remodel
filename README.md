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
- **Reminder on return to port**: after a sortie or expedition, a poi desktop notification tells you about every remodel form a favorited ship in any fleet now has the level for — even if you skipped the earlier remodel (a ship trained straight to Kai Ni level is reminded about both Kai and Kai Ni). Level only (materials ignored); once per ship and target form. Turn it off in the plugin settings. The panel does not need to be open.
- **Equipment lookup**: find equipment by Chinese name, Japanese name or `#id`, then see which ships grant it on remodel and whether you already own it.
- Favorite / hide ships, and back up favorites, hidden flags and target forms as portable JSON.
- **Update data in place**: the footer's **Update data** button (also under Settings → About) downloads a prebuilt data bundle, validates it, and enables it without waiting for a plugin release. Failures keep the current data; **Restore built-in data** clears the downloaded cache. Data source and date are shown in Settings → About.
- Keyboard friendly: overlays close with Esc; steps, toggles and stars are reachable with Tab / Enter / Space.

## Install

**From npm (recommended).** In poi, go to Settings → Plugins, type `poi-plugin-road-to-remodel` into the *Install directly from npm* field, press Install and restart poi. It is not in poi's built-in plugin list, so you have to type the name yourself.

**From a tarball (offline).** Download `poi-plugin-road-to-remodel-*.tar.gz` from the [releases page](https://github.com/mykanade/poi-plugin-road-to-remodel/releases), unpack it, put the `poi-plugin-road-to-remodel/` folder into `%APPDATA%\poi\plugins-extra\node_modules\poi-plugin-road-to-remodel\`, and restart poi.

Keep the entry point as `index.es` (don't rename it to `index.js`), and don't put `react` / `react-dom` / `react-redux` / `redux` inside the plugin folder — otherwise the plugin won't show up in the plugin bar.

## Data

Remodel chains, levels, steel and ammo come from the game's own `api_start2` (`api_mst_ship`); steel / ammo prefer the game values and fall back to the wiki only when the game value is 0. Item materials (blueprint, action report, catapult, gun / aircraft / armament materials, new technology, factory resources, devmats, buckets, consumed equipment) come from the Chinese KanColle wiki module `模块:舰娘数据`, with the English wiki filling in forms the Chinese module is missing. Everything is baked into `index.es` at build time; the panel only reaches the network when you click **Update data**, which downloads a prebuilt bundle (jsDelivr primary, raw.githubusercontent fallback) for the six static tables.

A GitHub Actions workflow (`.github/workflows/data.yml`) rebuilds and validates the bundle every week and publishes it as `dist-data.json` on the orphan `data` branch. The plugin only downloads and validates that file — Lua parsing stays in the Python pipeline under `tools/`. Updates only refresh the wiki-derived tables; changed plugin logic still requires a new release.

## Limitations

- Downgrade remodels (Yamato Kai Ni ⇄ Kai Ni Ju, Yūbari Kai Ni ⇄ Kai Ni Toku, …) are neither listed nor counted.
- Equipment lookup covers remodel rewards only, not development or improvement results.
- Ship names stay Japanese — this plugin does not translate them (use a translation plugin for that).
- Online data updates refresh the wiki-derived tables only and are manual (no background polling). A bundle must pass validation — matching schema, valid rows, entry counts at least 90% of built-in (and at least 500 forms), under 2 MB — or it is rejected and current data is kept.
- jsDelivr is the primary download host and caches branch content for a while, so right after a rebuild it may briefly serve the previous bundle and report “Already up to date”; the raw.githubusercontent fallback is slower on some networks. The 10-second request timeout is an idle timeout (no data flowing), not a cap on total download time.

## Development

```bash
npm ci
npm run build   # index.es / index.es.map
npm test        # remodel chain, prefs, i18n, equipment lookup, data layer/update, render smoke
npm run data    # refresh wiki data (needs Python + network; also packs the runtime bundle)
```

Detailed UI notes and the data pipeline are in the Chinese README: [README.zh-CN.md](README.zh-CN.md).

## License

[MIT](LICENSE) © 2026 mykanade
