/** 全部样式集中在这里，由 App / SettingsPanel 各自用 <style>{CSS}</style> 渲染。 */
export const CSS = `
/* ==========================================================================
   设计令牌
   - 中性色用「127 灰 + 低透明度」叠在任意底色上都成立（poi 主题可换底），
     但深色底上中灰几乎看不见，所以深/浅各给一套更锐利的量；
   - 文字层级靠 opacity 分三档：1（主体）/ .68（次要）/ .46（注释），
     不再到处散落 .42 / .36 / .26 这种随手值。
   ========================================================================== */
.rmp-root {
  position:relative; min-width:0; width:100%;
  display:flex; flex-direction:column; height:100%;
  font-size:14px; line-height:1.5;
  --line:rgba(128,128,128,.24);
  --line-2:rgba(128,128,128,.14);
  --soft:rgba(127,127,127,.10);
  --softer:rgba(127,127,127,.055);
  --raise:rgba(127,127,127,.16);
  --accent:#4c9aff; --accent-ink:#79b8ff; --accent-bg:rgba(76,154,255,.16);
  --ok:#48c78e; --warn:#ffb454; --bad:#ff7b6b; --hot:#e8794a;
  /* 材料入口按钮用绿色描边、显示范围开关用橙色描边：实色调不了透明度，按主题各备一份 */
  --ok-ink:#48c78e; --ok-line:rgba(72,199,142,.42); --ok-bg:rgba(72,199,142,.16);
  --hot-ink:#e8794a; --hot-line:rgba(232,121,74,.42); --hot-bg:rgba(232,121,74,.14);
  /* 「不需」这种排除态用的红底：--bad 是实色，没法直接调透明度，
     深浅主题各备一份（和 --accent-bg 同样的处理方式） */
  --bad-bg:rgba(255,123,107,.16);
  --shadow:0 1px 2px rgba(0,0,0,.16);
}
.rmp-root[data-theme="dark"] {
  --line:rgba(255,255,255,.14); --line-2:rgba(255,255,255,.08);
  --soft:rgba(255,255,255,.085); --softer:rgba(255,255,255,.045);
  --raise:rgba(255,255,255,.13);
}
.rmp-root[data-theme="light"] {
  --line:rgba(17,24,39,.15); --line-2:rgba(17,24,39,.085);
  --soft:rgba(17,24,39,.05); --softer:rgba(17,24,39,.028);
  --raise:rgba(17,24,39,.08);
  --accent-ink:#2f6db5; --accent-bg:rgba(76,154,255,.13);
  --ok:#2b9464; --warn:#b0730f; --bad:#d9483b; --hot:#c25a22;
  --ok-ink:#2b9464; --ok-line:rgba(43,148,100,.42); --ok-bg:rgba(43,148,100,.13);
  --hot-ink:#c25a22; --hot-line:rgba(194,90,34,.42); --hot-bg:rgba(194,90,34,.12);
  --bad-bg:rgba(217,72,59,.12);
  --shadow:0 1px 2px rgba(17,24,39,.07);
}

/* 键盘可达：焦点环统一，鼠标点击不出现 */
.rmp-chip:focus-visible, .rmp-btn:focus-visible, .rmp-step:focus-visible,
.rmp-segbtn:focus-visible, .rmp-swrow:focus-visible, .rmp-tribtn:focus-visible {
  outline:2px solid rgba(76,154,255,.7); outline-offset:1px;
}

/* ==========================================================================
   顶部工具栏
   ========================================================================== */
.rmp-toolbar { flex:0 0 auto; padding:10px 11px 9px; border-bottom:1px solid var(--line);
  background:linear-gradient(180deg, rgba(127,127,127,.07), rgba(127,127,127,0)); }
.rmp-line { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
.rmp-line + .rmp-line { margin-top:6px; }
.rmp-input { flex:1 1 118px; min-width:78px; height:28px; padding:0 9px; font:inherit; font-size:13.5px;
  color:inherit; background:var(--softer); border:1px solid var(--line); border-radius:7px; outline:none;
  transition:border-color .15s, background .15s, box-shadow .15s; }
.rmp-input::placeholder { color:currentColor; opacity:.38; }
.rmp-input:focus { border-color:rgba(76,154,255,.65); background:var(--soft);
  box-shadow:0 0 0 3px rgba(76,154,255,.12); }
.rmp-chip { display:inline-flex; align-items:center; gap:4px; flex:0 0 auto; height:20px; padding:0 8px;
  border-radius:999px; font:inherit; font-size:13px; line-height:20px; cursor:pointer; user-select:none;
  white-space:nowrap; background:var(--soft); border:1px solid transparent; color:inherit;
  opacity:.92; transition:background .15s, opacity .15s, border-color .15s, color .15s; }
.rmp-chip:hover { background:var(--raise); opacity:1; }
.rmp-chip.on { background:var(--accent-bg); border-color:rgba(76,154,255,.45);
  color:var(--accent-ink); opacity:1; }
.rmp-chip .cnt { opacity:.55; font-size:11.5px; font-variant-numeric:tabular-nums; }
.rmp-chip.on .cnt { opacity:.7; }
.rmp-sel { height:24px; padding:0 4px; font:inherit; font-size:13px; color:inherit;
  background:var(--softer); border:1px solid var(--line); border-radius:6px; cursor:pointer; outline:none;
  /* 原生下拉在深色主题下选项文字会贴近底色看不清：让控件跟随主题，
     option 由下面的深/浅两条显式给色（option 不吃 CSS 变量） */
  color-scheme:light dark; }
.rmp-sel option { color:#222; background:#fff; }
/* color-scheme:light dark 跟的是系统偏好，而 poi 主题不一定跟系统走：系统浅色 +
   poi 深色时，原生弹出层会被画成浅色。按面板自身的 data-theme 再定一次。 */
.rmp-root[data-theme="dark"] .rmp-sel { color-scheme:dark; }
.rmp-root[data-theme="dark"] .rmp-sel option { color:#eef1f6; background:#262a33; }
.rmp-label { flex:0 0 auto; font-size:11px; letter-spacing:.05em; opacity:.52; text-transform:uppercase; }
.rmp-sortgroup { display:inline-flex; align-items:center; gap:5px; margin-left:auto; }
/* 搜索框：只在有内容时出现清空按钮，不占静态宽度 */
.rmp-searchwrap { position:relative; flex:1 1 118px; min-width:78px; display:flex; }
.rmp-searchwrap .rmp-input { flex:1 1 auto; min-width:0; width:100%; }
.rmp-searchwrap .rmp-input.has-clear { padding-right:23px; }
.rmp-clear { position:absolute; right:3px; top:3px; width:18px; height:18px; padding:0;
  display:inline-flex; align-items:center; justify-content:center; font-size:11.5px;
  color:inherit; background:none; border:none; border-radius:5px; cursor:pointer; opacity:.45;
  transition:opacity .15s, background .15s; }
.rmp-clear:hover { opacity:.9; background:var(--soft); }
.rmp-clear:focus-visible { outline:2px solid rgba(76,154,255,.7); outline-offset:-1px; }
/* 系统开了「减少动态效果」时把过渡时长压到最低（状态切换本身照常发生） */
@media (prefers-reduced-motion: reduce) {
  .rmp-root *, .rmp-root *::before, .rmp-root *::after {
    transition-duration:.01ms !important; animation-duration:.01ms !important; }
}
/* 工具栏两个「打开浮层」的入口按钮：反查（蓝）和材料（绿）用同一套描边胶囊，
   配色跟筛选 chip 区分开，别让人以为它们也是开关。二者不再各占一行。 */
.rmp-entry { display:inline-flex; align-items:center; gap:4px; flex:0 0 auto; height:20px; padding:0 8px;
  font:inherit; font-size:13px; line-height:20px; background:transparent;
  border:1px solid transparent; border-radius:999px; cursor:pointer; white-space:nowrap;
  transition:background .15s, border-color .15s, color .15s; }
.rmp-entry:hover { background:var(--soft); }
.rmp-entry:focus-visible { outline:2px solid rgba(76,154,255,.7); outline-offset:1px; }
.rmp-entry svg { opacity:.9; flex:0 0 auto; }
.rmp-entry .cnt { opacity:.62; font-size:11.5px; font-variant-numeric:tabular-nums; }
.rmp-eqentry { color:var(--accent-ink); border-color:rgba(76,154,255,.42); }
.rmp-eqentry:hover { background:var(--accent-bg); border-color:rgba(76,154,255,.66); }
.rmp-matentry { color:var(--ok-ink); border-color:var(--ok-line); }
.rmp-matentry:hover { background:var(--ok-bg); border-color:var(--ok-line); }
/* 材料筛选已设条件时整颗按钮点亮：通用 .rmp-chip.on 是蓝底，这里显式写绿，
   避免同权重下被通用激活态覆盖（见 CODEBUDDY.md 第 16 条） */
.rmp-matentry.on { color:var(--ok-ink); background:var(--ok-bg); border-color:var(--ok-line); }

/* 「含已改完」是显示范围开关，不是筛选：橙色描边胶囊 + 斜眼图标，
   和蓝色筛选 chip 一眼分开。放在排序行最左边（DOM 在 .rmp-sortgroup 之前），
   排序组自带 margin-left:auto 靠右，两个控件分列两端。
   它开着时和「当前可改造」会撞成空列表，颜色不同正好提醒。 */
.rmp-viewbtn { display:inline-flex; align-items:center; gap:4px; flex:0 0 auto; height:20px; padding:0 8px;
  font:inherit; font-size:13px; line-height:20px; color:var(--hot-ink); background:transparent;
  border:1px solid var(--hot-line); border-radius:999px; cursor:pointer; white-space:nowrap;
  opacity:.9; transition:background .15s, opacity .15s; }
.rmp-viewbtn:hover { background:var(--hot-bg); opacity:1; }
.rmp-viewbtn.on { color:var(--hot-ink); background:var(--hot-bg); opacity:1; }
.rmp-viewbtn:focus-visible { outline:2px solid rgba(76,154,255,.7); outline-offset:1px; }
.rmp-viewbtn svg { opacity:.9; flex:0 0 auto; }

/* 收藏 / 隐藏是一对互斥开关：装进同一个外壳、中间只留一条分隔线，
   段内两颗按钮各自 aria-pressed。这样「点一个另一个自动灭掉」是预期行为而不是 bug。 */
.rmp-pair { display:inline-flex; align-items:center; flex:0 0 auto; border:1px solid var(--line);
  border-radius:999px; overflow:hidden; }
.rmp-pair .rmp-chip { border-radius:0; border:none; background:transparent; opacity:.75; }
.rmp-pair .rmp-chip + .rmp-chip { border-left:1px solid var(--line); }
.rmp-pair .rmp-chip:hover { background:var(--soft); }
.rmp-pair .rmp-chip.on { color:var(--accent-ink); background:var(--accent-bg); opacity:1; }

/* 清除筛选：和筛选 chip 同高但用虚线边框，表示「一键撤掉」而不是一个可切换条件。
   没有任何筛选时置灰不可点，免得点了没反应以为坏了。 */
.rmp-clearfilters { display:inline-flex; align-items:center; flex:0 0 auto; height:20px; padding:0 8px;
  font:inherit; font-size:12.5px; line-height:20px; color:inherit; background:transparent;
  border:1px dashed var(--line); border-radius:999px; cursor:pointer; opacity:.62;
  transition:opacity .15s, border-color .15s; }
.rmp-clearfilters:hover:not(:disabled) { opacity:1; border-color:var(--accent-ink); }
.rmp-clearfilters:disabled { opacity:.3; cursor:default; }
.rmp-clearfilters:focus-visible { outline:2px solid rgba(76,154,255,.7); outline-offset:1px; }
.rmp-gear { margin-left:auto; width:22px; justify-content:center; padding:0; }
.rmp-emptyhint { margin-top:7px; font-size:12.5px; opacity:.5; }

/* ==========================================================================
   材料汇总
   ========================================================================== */
/* 汇总区外壳：标题行常驻，格子可收起（资源六位数时它很高） */
.rmp-sum { flex:0 0 auto; border-bottom:1px solid var(--line); background:var(--softer); }
.rmp-sumhead { display:flex; align-items:center; gap:6px; width:100%; padding:5px 11px 4px;
  font:inherit; color:inherit; text-align:left; cursor:pointer;
  background:none; border:none; border-radius:0; }
.rmp-sumhead:hover { background:var(--soft); }
.rmp-sumhead:focus-visible { outline:2px solid rgba(76,154,255,.7); outline-offset:-2px; }
.rmp-sumtitle { font-size:11px; letter-spacing:.05em; text-transform:uppercase; opacity:.52; }
.rmp-sumbadge { font-size:11px; line-height:16px; padding:0 6px; border-radius:999px;
  color:var(--bad); background:rgba(255,123,107,.15); }
.rmp-chev { margin-left:auto; font-size:10.5px; opacity:.45; line-height:1;
  transition:transform .18s ease, opacity .15s; transform:rotate(-90deg); }
.rmp-chev.open { transform:rotate(0deg); }
.rmp-sumhead:hover .rmp-chev { opacity:.8; }
.rmp-summary { display:grid; gap:6px; padding:4px 11px 10px;
  grid-template-columns:repeat(auto-fill, minmax(94px, 1fr)); }
.rmp-mat { display:flex; flex-direction:column; gap:1px; min-width:0; padding:5px 6px 6px;
  border-radius:8px; background:var(--soft); border:1px solid transparent;
  transition:background .15s, border-color .15s; }
.rmp-mat:hover { background:var(--raise); }
.rmp-mat .n { display:inline-flex; align-items:center; gap:4px; font-size:11.5px; opacity:.66; letter-spacing:.02em; white-space:nowrap;
  overflow:hidden; text-overflow:ellipsis; }
.rmp-mat .v { display:flex; align-items:baseline; align-content:center; flex-wrap:wrap;
  gap:0 1px; flex:1 1 auto; min-width:0; margin-bottom:3px; font-size:14.5px; line-height:1.3;
  font-variant-numeric:tabular-nums; }
.rmp-mat .v b { font-weight:600; white-space:nowrap; }
/* 「/需求量」整组换行，斜杠不会孤单留在上一行末尾 */
.rmp-mat .v .o { display:inline-flex; align-items:baseline; white-space:nowrap; }
.rmp-mat .v i { font-style:normal; opacity:.28; margin:0 1px; }
.rmp-mat .v s { text-decoration:none; opacity:.6; font-size:13px; }
/* 换行导致格子变高时，进度条贴底对齐，一行里几根条不会一高一低 */
.rmp-mat .bar { display:block; margin-top:auto; height:4px; border-radius:3px; overflow:hidden;
  background:rgba(127,127,127,.18); }
/* 数字到 6 位数（300,000 / 36,640）时把列加宽、少排一列，而不是让每格折成两行：
   4 列 × 两行 每格要 90px 高，3 列 × 单行只要 54px，格数一样多时反而更省地方。
   材料名 6 个汉字起（新型炮熕兵装资材、海外舰最新技术）在 94px 窄格里会被裁掉，
   同样切到 132px 宽格；两种触发原因不同，类名分开留给测试断言。 */
.rmp-summary.wide, .rmp-summary.long { grid-template-columns:repeat(auto-fill, minmax(132px, 1fr)); }
.rmp-mat .bar i { display:block; height:100%; border-radius:3px;
  background:rgba(127,127,127,.45); transition:width .3s ease; }
.rmp-mat.unk .v b { opacity:.5; }
/* 本次规划不需要这种材料（需求 0）：整格退到背景里，只剩一个可读的「有 1,200」，
   hover 时回一点，方便确认数值 */
.rmp-mat.idle { background:transparent; border-color:transparent; }
.rmp-mat.idle .n { opacity:.38; }
.rmp-mat.idle .v { opacity:.5; }
.rmp-mat.idle .bar { opacity:.32; }
.rmp-mat.idle:hover { background:var(--softer); }
.rmp-mat.idle:hover .n { opacity:.55; }
.rmp-mat.idle:hover .v { opacity:.72; }
.rmp-mat.idle:hover .bar { opacity:.5; }
.rmp-mat.lack { border-color:rgba(255,123,107,.36); background:rgba(255,123,107,.09); }
.rmp-mat.lack .v b { color:var(--bad); }
.rmp-mat.lack .bar i { background:var(--bad); }
.rmp-mat.ok .v b { color:var(--ok); }
.rmp-mat.ok .bar i { background:var(--ok); }
/* 消耗装备（熟练瞭望员 / 电探 / 高压缶）单独一行：它们不是 useitem，
   没有「拥有数量」可比，只把 wiki 记的数量和星数要求列清楚 */
.rmp-equipsum { display:flex; flex-wrap:wrap; gap:4px 8px; padding:0 11px 10px;
  font-size:12.5px; line-height:18px; }
.rmp-equipsum .lbl { opacity:.55; letter-spacing:.04em; }
.rmp-equipsum .it { padding:0 5px; border-radius:5px; background:var(--soft);
  color:var(--hot); white-space:nowrap; }

/* ==========================================================================
   舰娘列表
   ========================================================================== */
.rmp-list { flex:1 1 auto; overflow-y:auto; padding:8px 9px 12px; }
/* 面板里所有可滚动区共用一套细滚动条：默认 17px 的灰槽在 440px 面板里太抢眼 */
.rmp-list, .rmp-setbody, .rmp-prefsbody, .rmp-eqbody, .rmp-matsbody {
  scrollbar-width:thin; scrollbar-color:rgba(127,127,127,.32) transparent; }
.rmp-list::-webkit-scrollbar, .rmp-setbody::-webkit-scrollbar,
.rmp-prefsbody::-webkit-scrollbar, .rmp-eqbody::-webkit-scrollbar,
.rmp-matsbody::-webkit-scrollbar { width:8px; }
.rmp-list::-webkit-scrollbar-thumb, .rmp-setbody::-webkit-scrollbar-thumb,
.rmp-prefsbody::-webkit-scrollbar-thumb, .rmp-eqbody::-webkit-scrollbar-thumb,
.rmp-matsbody::-webkit-scrollbar-thumb {
  background:rgba(127,127,127,.26); border-radius:4px; }
.rmp-list::-webkit-scrollbar-thumb:hover, .rmp-setbody::-webkit-scrollbar-thumb:hover,
.rmp-prefsbody::-webkit-scrollbar-thumb:hover, .rmp-eqbody::-webkit-scrollbar-thumb:hover,
.rmp-matsbody::-webkit-scrollbar-thumb:hover {
  background:rgba(127,127,127,.45); }
.rmp-row { display:flex; align-items:flex-start; gap:10px; padding:8px 10px 9px; margin-bottom:7px; border-radius:10px;
  border:1px solid var(--line); border-left-width:3px; background:var(--soft);
  box-shadow:var(--shadow); transition:background .15s, border-color .15s; }
.rmp-rowbody { flex:1 1 auto; min-width:0; }
/* 头像：横向半身立绘，右缘渐隐避免硬切；立绘文件路径由 poi 提供 */
.rmp-avatar { position:relative; flex:0 0 auto; align-self:center; overflow:hidden; border-radius:4px;
  background:rgba(0,0,0,.28); }
.rmp-avatar img { position:absolute; display:block; max-width:none;
  -webkit-mask-image:linear-gradient(to right, #000 68%, transparent 100%);
  mask-image:linear-gradient(to right, #000 68%, transparent 100%); }
.rmp-avatar-ph { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  font-size:20px; font-weight:600; color:var(--accent-ink); opacity:.55;
  background:linear-gradient(135deg, rgba(76,154,255,.12), rgba(76,154,255,.03)); }
.rmp-row:hover { background:var(--raise); }
.rmp-row.ready { border-left-color:var(--ok); }
.rmp-row.wait { border-left-color:var(--warn); }
.rmp-row.lack { border-left-color:var(--bad); }
.rmp-row.done { border-left-color:rgba(127,127,127,.4); opacity:.7; }
/* 收藏：左侧描边加一条金色内线，星标按钮点亮（置顶逻辑在 app.jsx） */
.rmp-row.fav { box-shadow:inset 2px 0 0 rgba(255,180,84,.5), var(--shadow); }
/* 不能用 .hidden：poi dark/bootstrap 主题有全局 .hidden{display:none!important}，会把整行藏掉 */
.rmp-row.rmp-hidden { border-style:dashed; }
.rmp-btn.rmp-fav { width:22px; padding:0; justify-content:center; font-size:15px; line-height:1;
  color:var(--warn); opacity:.4; }
.rmp-btn.rmp-fav:hover { opacity:1; background:rgba(255,180,84,.12); border-color:rgba(255,180,84,.4); }
/* color 必须在这里再说一遍：.rmp-btn.on 与 .rmp-btn.rmp-fav 权重相同（都是两个类），
   而它写在本文件后面，会把星字染成通用激活蓝。收藏态权重更高（三个类），补上就压得住。 */
.rmp-btn.rmp-fav.on { opacity:1; color:var(--warn);
  background:rgba(255,180,84,.16); border-color:rgba(255,180,84,.45); }
.rmp-rowhead { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
.rmp-name { font-size:16.5px; font-weight:600; letter-spacing:.01em; }
.rmp-lv { flex:0 0 auto; font-size:12.5px; line-height:19px; padding:0 5px; border-radius:5px;
  background:var(--soft); font-variant-numeric:tabular-nums; opacity:.9; }
.rmp-pill { flex:0 0 auto; font-size:11.5px; padding:0 6px; border-radius:999px; line-height:16px;
  white-space:nowrap; }
.rmp-pill.ready { background:rgba(72,199,142,.16); color:var(--ok); }
.rmp-pill.wait { background:rgba(255,180,84,.16); color:var(--warn); }
.rmp-pill.lack { background:rgba(255,123,107,.16); color:var(--bad); }
.rmp-pill.done { background:var(--soft); opacity:.8; }
.rmp-pill.type { background:transparent; border:1px solid var(--line); opacity:.72; }
/* 上锁标记：夹在舰种与状态之间，只有上锁的船才带（和游戏母港一个约定，
   没锁的船不占位）。实心填充、不透明，扫一行时能立刻看出有没有锁；
   它是静态标记不是按钮，别给 hover / 光标。 */
.rmp-lock { flex:0 0 auto; display:inline-flex; align-items:center; line-height:0;
  color:var(--warn); opacity:1; }
.rmp-grow { flex:1 1 auto; }
.rmp-btn { display:inline-flex; align-items:center; flex:0 0 auto; height:20px; padding:0 8px;
  font:inherit; font-size:13px; border-radius:6px; cursor:pointer; color:inherit; opacity:.62;
  background:transparent; border:1px solid var(--line); white-space:nowrap;
  transition:opacity .15s, background .15s, border-color .15s, color .15s; }
.rmp-btn:hover { opacity:1; background:var(--soft); }
.rmp-btn.on { opacity:1; background:var(--accent-bg); border-color:rgba(76,154,255,.5);
  color:var(--accent-ink); }
.rmp-btn.warn:hover { color:var(--bad); border-color:rgba(217,72,59,.45);
  background:rgba(217,72,59,.10); }

/* ==========================================================================
   改造步骤
   ========================================================================== */
.rmp-steps { margin:7px 0 1px 6px; padding-left:10px; border-left:1px dashed var(--line-2); }
.rmp-step { display:flex; align-items:flex-start; flex-wrap:wrap; gap:5px; padding:3px 5px;
  border-radius:6px; cursor:pointer; transition:background .12s, opacity .12s; }
.rmp-tags { display:flex; align-items:center; flex-wrap:wrap; gap:5px; flex:1 1 0; min-width:0; }
.rmp-step:hover { background:var(--soft); }
.rmp-step + .rmp-step { border-top:1px solid var(--line-2); }
.rmp-step.beyond { opacity:.42; }
.rmp-step.beyond:hover { opacity:.72; }
.rmp-step.target { background:var(--accent-bg); box-shadow:inset 2px 0 0 var(--accent); }
.rmp-arrow { opacity:.3; font-size:13px; line-height:18px; transition:opacity .12s; }
/* 悬停 / 键盘聚焦时箭头提亮一点：整行可点这件事没有按钮外观，得给个反馈 */
.rmp-step:hover .rmp-arrow, .rmp-step:focus-visible .rmp-arrow { opacity:.62; }
.rmp-to { font-size:14.5px; font-weight:600; line-height:16px; }
.rmp-final { font-size:11px; line-height:17px; padding:0 5px; border-radius:4px;
  color:var(--accent-ink); background:var(--accent-bg); opacity:.95; }
.rmp-tflag { font-size:11px; line-height:17px; padding:0 5px; border-radius:4px;
  background:var(--accent); color:#fff; }
.rmp-req { display:inline-flex; align-items:center; gap:3px; flex:0 0 auto; font-size:12.5px; padding:0 5px; border-radius:5px; line-height:16px;
  white-space:nowrap; font-variant-numeric:tabular-nums; background:var(--soft); opacity:.95; }
/* 材料图标：统一 13px 见方，object-fit 保比例；data URI 不占外链请求 */
.rmp-ico { width:13px; height:13px; object-fit:contain; display:inline-block; flex:0 0 auto; vertical-align:-2px; }
.rmp-req.hot { background:rgba(232,121,74,.14); color:var(--hot);
  box-shadow:inset 0 0 0 1px rgba(232,121,74,.26); }
.rmp-req.lv { background:var(--accent-bg); color:var(--accent-ink); font-weight:600; }
.rmp-req.cyc { background:transparent; border:1px dashed var(--line); opacity:.72; }
/* 消耗装备标签：和图纸/详报这类道具区分开，避免误以为也能看「拥有数」 */
.rmp-req.eqcost { background:rgba(126,110,200,.14); color:var(--hot);
  box-shadow:inset 0 0 0 1px rgba(126,110,200,.26); }
.rmp-req.other { background:transparent; border:1px dashed var(--line); opacity:.72; }
.rmp-gain { flex-basis:100%; display:flex; align-items:center; flex-wrap:wrap; gap:4px;
  padding:2px 0 1px 16px; font-size:12.5px; }
.rmp-gain > i { font-style:normal; font-size:11px; letter-spacing:.06em; opacity:.5;
  margin-right:1px; }
.rmp-gain .eg { font-size:12.5px; line-height:18px; padding:0 5px; border-radius:4px;
  background:var(--soft); border:1px solid var(--line-2); opacity:.9; }
/* 空态：线条图 + 主因 + 下一步。之前只有一行小字，上面是密密麻麻的工具栏，
   视觉落差太大，也看不出「该做什么」 */
.rmp-empty { padding:40px 24px; display:flex; flex-direction:column; align-items:center;
  gap:4px; text-align:center; opacity:.62; }
.rmp-emptyart { width:78px; height:78px; margin-bottom:6px; color:var(--accent-ink); opacity:.72; }
.rmp-emptytitle { font-size:14px; }
.rmp-empty .rmp-emptyhint { margin-top:1px; font-size:12.5px; opacity:.72; }

/* ==========================================================================
   隐藏操作条 / 页脚
   ========================================================================== */
/* 「只看隐藏」视图里的顶部操作条：底部隐藏窗口已并入过滤按钮，避免常驻占高 */
.rmp-hiddenbar { display:flex; align-items:center; gap:6px; margin-bottom:7px; padding:4px 7px;
  border-radius:7px; background:var(--softer); border:1px dashed var(--line); font-size:13px; }
.rmp-foot { flex:0 0 auto; display:flex; align-items:center; flex-wrap:nowrap; gap:6px;
  padding:6px 11px; font-size:11.5px; border-top:1px solid var(--line); overflow:hidden; }
/* 淡出放在子元素上而不是整条：数据过期时日期要能单独提亮，父级 opacity 会连它一起压暗 */
.rmp-foot > span { white-space:nowrap; opacity:.55; }
/* 说明文字必须能收缩，否则 nowrap 的整句会把整个面板的 min-content 撑宽。
   只在放不下时才缩（basis auto），不然它会和 .sp 平分剩余空间，把来源名推到中间去 */
.rmp-foot .src { flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; }
.rmp-foot .sp { flex:1 1 auto; }
/* 数据日期：来源名可以被省略，日期不行——它决定「这份材料表还能不能信」 */
.rmp-foot .date { flex:0 0 auto; opacity:.5; font-variant-numeric:tabular-nums; }
.rmp-foot .date.stale { opacity:.95; color:var(--warn); }
/* 页脚更新按钮：比工具栏按钮矮一点，和 11.5px 的页脚字对齐 */
.rmp-foot .rmp-footbtn { flex:0 0 auto; height:18px; padding:0 6px; font-size:11px; }
/* 状态文字可收缩：页脚是 nowrap + overflow:hidden，失败原因 / 更新日期正是最该
   看到的信息，宁可省略也不能被挤出页面；完整文字在 title 里 */
.rmp-foot .datamsg { flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; opacity:.78; }
.rmp-foot .datamsg.ok { color:var(--ok); opacity:.95; }
.rmp-foot .datamsg.bad { color:var(--bad); opacity:.95; }

/* ==========================================================================
   设置
   ========================================================================== */
.rmp-setmask { position:absolute; inset:0; z-index:20; display:flex; padding:10px;
  background:rgba(0,0,0,.32); backdrop-filter:blur(1.5px); }
.rmp-set { margin:auto; width:min(100%, 420px); max-height:100%; display:flex; flex-direction:column;
  background:var(--rmp-bg, #23262c); color:inherit; border:1px solid var(--line); border-radius:12px;
  box-shadow:0 16px 44px rgba(0,0,0,.5); overflow:hidden; }
.rmp-root[data-theme="light"] .rmp-set { background:#fff; color:#1f2328; }
.rmp-sethead { display:flex; align-items:center; gap:8px; padding:10px 12px;
  border-bottom:1px solid var(--line); font-weight:600; font-size:14.5px; }
.rmp-setbody { padding:11px 12px 13px; overflow-y:auto; }
.rmp-set .rmp-btn { opacity:.85; }
.rmp-sec { margin-bottom:12px; }
.rmp-sec + .rmp-sec { border-top:1px dashed var(--line-2); padding-top:11px; }
.rmp-sec:last-child { margin-bottom:0; }
.rmp-sech { font-size:11px; letter-spacing:.05em; text-transform:uppercase; opacity:.52;
  margin-bottom:7px; }
.rmp-setrow { display:flex; align-items:center; gap:8px; padding:4px 0; font-size:13.5px; }
.rmp-setrow .rmp-grow { min-width:0; }
.rmp-datarow { justify-content:flex-end; flex-wrap:wrap; gap:6px; }
.rmp-setmsg { margin-top:7px; padding:6px 8px; border-radius:7px; font-size:12px;
  line-height:1.6; word-break:break-word; }
.rmp-setmsg.ok { background:rgba(72,199,142,.13); border:1px solid rgba(72,199,142,.34); }
.rmp-setmsg.bad { background:rgba(255,123,107,.12); border:1px solid rgba(255,123,107,.34); }
/* 单选按钮组：替掉原生 select，四个语言一排放得下（420px 面板下每格约 90px） */
.rmp-seg { display:flex; flex:1 1 auto; gap:2px; padding:2px; min-width:0;
  background:var(--softer); border:1px solid var(--line); border-radius:8px; }
/* 等宽分段（basis:0），但 min-width:max-content 兜住文字——宁可溢出也不出现「简体…」 */
.rmp-segbtn { flex:1 1 0; min-width:max-content; height:22px; padding:0 6px; border:none; border-radius:6px;
  background:none; color:inherit; font:inherit; font-size:13px; cursor:pointer;
  white-space:nowrap; opacity:.68; transition:background .15s, color .15s, opacity .15s; }
.rmp-segbtn:hover { background:var(--soft); opacity:.95; }
.rmp-segbtn.on { background:var(--accent-bg); color:var(--accent-ink); opacity:1; font-weight:600; }
/* 开关行：整行可点，右侧是轨道 + 滑块（不用原生 checkbox） */
.rmp-swrow { display:flex; align-items:center; gap:8px; width:calc(100% + 10px); margin:0 -5px;
  padding:5px; border:none; border-radius:7px; background:none; color:inherit; font:inherit;
  font-size:13.5px; text-align:left; cursor:pointer; transition:background .15s; }
.rmp-swrow:hover { background:var(--softer); }
.rmp-swrow .rmp-grow { min-width:0; }
.rmp-sw { flex:0 0 auto; position:relative; width:26px; height:15px; border-radius:999px;
  /* 关闭态用「127 灰 .34」：深浅两套主题下都是同一档中灰，不用各配一套 */
  background:rgba(127,127,127,.4); transition:background .18s; }
.rmp-sw i { position:absolute; top:2px; left:2px; width:11px; height:11px; border-radius:50%;
  background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.3); transition:transform .18s; }
.rmp-swrow.on .rmp-sw { background:var(--accent); }
.rmp-swrow.on .rmp-sw i { transform:translateX(11px); }
.rmp-sethint { font-size:11.5px; opacity:.46; line-height:1.65; margin-top:3px; }
.rmp-ovrow { display:flex; flex-wrap:wrap; gap:6px; margin-top:7px; }
.rmp-setnote { font-size:12.5px; opacity:.66; line-height:1.7; }
.rmp-setfoot { display:flex; align-items:center; gap:6px; padding:9px 12px;
  border-top:1px solid var(--line); }

/* ==========================================================================
   材料筛选浮层
   ========================================================================== */
/* 比设置浮层宽一点：14 行「材料名 + 三态分段」同排，460px 下最长的
   「新型炮熕兵装资材」也不会把分段挤到换行 */
.rmp-mats { width:min(100%, 460px); }
.rmp-matsbody { padding:9px 12px 8px; overflow-y:auto; }
.rmp-matshint { font-size:11.5px; opacity:.5; line-height:1.7;
  padding-bottom:8px; border-bottom:1px dashed var(--line-2); margin-bottom:2px; }
.rmp-matrow { display:flex; align-items:center; gap:10px; padding:4px 0; font-size:13.5px; }
.rmp-matrow + .rmp-matrow { border-top:1px solid var(--line-2); }
.rmp-matname { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis;
  white-space:nowrap; }
/* 三态分段：轨道用 --softer，和设置页的语言选择器（.rmp-seg）同一种语言 */
.rmp-tri { flex:0 0 auto; display:flex; gap:2px; padding:2px;
  background:var(--softer); border:1px solid var(--line); border-radius:8px; }
.rmp-tribtn { min-width:46px; height:22px; padding:0 7px; border:none; border-radius:6px;
  background:none; color:inherit; font:inherit; font-size:12.5px; cursor:pointer;
  white-space:nowrap; opacity:.58;
  transition:background .15s, color .15s, opacity .15s; }
.rmp-tribtn:hover { background:var(--soft); opacity:.92; }
.rmp-tribtn.on { opacity:1; font-weight:600; background:var(--soft); }
/* 需 = 蓝（和筛选 chip 的激活态同一套），不需 = 红。
   这两个类只跟 .rmp-tribtn 搭配，不存在 .rmp-btn.on 那种同权重覆盖问题；
   换主题时改 --accent-bg / --bad-bg 即可 */
.rmp-tribtn.on.need { background:var(--accent-bg); color:var(--accent-ink); }
.rmp-tribtn.on.skip { background:var(--bad-bg); color:var(--bad); }
.rmp-mats .rmp-setfoot .rmp-grow { font-size:12.5px; opacity:.72; }

/* ==========================================================================
   收藏 / 隐藏备份
   ========================================================================== */
/* 和设置浮层同一套外壳；内容里两个 textarea 上下排，中间靠 .rmp-sec 的分隔线断开 */
.rmp-prefs { margin:auto; width:min(100%, 420px); max-height:100%; display:flex; flex-direction:column;
  background:var(--rmp-bg, #23262c); color:inherit; border:1px solid var(--line); border-radius:12px;
  box-shadow:0 16px 44px rgba(0,0,0,.5); overflow:hidden; }
.rmp-root[data-theme="light"] .rmp-prefs { background:#fff; color:#1f2328; }
.rmp-prefsbody { padding:11px 12px 13px; overflow-y:auto; }
.rmp-prefscount { display:flex; align-items:baseline; gap:8px; font-size:12.5px; opacity:.82;
  padding:0 0 9px; border-bottom:1px dashed var(--line-2); margin-bottom:11px; }
.rmp-prefsstale { margin-left:auto; font-size:11.5px; opacity:.72; }
/* 名单是机器可读的 JSON，用等宽字体；高度给两段都能看见的最小值，要看得多可以自己拉。
   注意 font:inherit 必须写在 font-size 前面——它是简写，会把字号一起重置成继承值 */
.rmp-prefsarea { display:block; width:100%; height:84px; min-height:60px; max-height:210px;
  resize:vertical; padding:7px 8px; font:inherit; font-size:11.5px; line-height:1.55;
  font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color:inherit; background:var(--softer); border:1px solid var(--line); border-radius:7px;
  outline:none; white-space:pre; overflow:auto; }
.rmp-prefsarea::placeholder { color:currentColor; opacity:.38; }
.rmp-prefsarea:focus { border-color:rgba(76,154,255,.65); background:var(--soft);
  box-shadow:0 0 0 3px rgba(76,154,255,.12); }
.rmp-prefsrow { display:flex; gap:6px; margin-top:7px; }
.rmp-prefsrow .rmp-btn { height:26px; padding:0 11px; }
.rmp-btn.primary { opacity:1; color:var(--accent-ink); background:var(--accent-bg);
  border-color:rgba(76,154,255,.45); }
.rmp-btn.primary:hover { background:rgba(76,154,255,.26); }
.rmp-btn:disabled { opacity:.38; cursor:default; }
.rmp-btn:disabled:hover { background:var(--softer); border-color:transparent; }
.rmp-prefsmsg { margin-top:10px; padding:7px 9px; border-radius:7px; font-size:12px;
  line-height:1.7; white-space:pre-line; word-break:break-word; }
.rmp-prefsmsg.ok { background:rgba(72,199,142,.13); border:1px solid rgba(72,199,142,.34); }
.rmp-prefsmsg.bad { background:rgba(255,123,107,.12); border:1px solid rgba(255,123,107,.34); }

/* ==========================================================================
   装备反查
   ========================================================================== */
/* 反查是「一整页」而不是弹窗：铺满面板高度，结果多时让它自己滚，
   否则结果少的时候面板浮在中间、上下留一大片空白 */
.rmp-eq { margin:0 auto; width:min(100%, 420px); height:100%; display:flex; flex-direction:column;
  background:var(--rmp-bg, #23262c); color:inherit; border:1px solid var(--line); border-radius:12px;
  box-shadow:0 16px 44px rgba(0,0,0,.5); overflow:hidden; }
.rmp-root[data-theme="light"] .rmp-eq { background:#fff; color:#1f2328; }
.rmp-eq .rmp-sethead { flex:0 0 auto; }
.rmp-eqsearch { flex:0 0 auto; padding:9px 12px 8px; border-bottom:1px solid var(--line-2); }
.rmp-eqsearch .rmp-input { width:100%; height:26px; }
.rmp-eqbody { flex:1 1 auto; min-height:0; overflow-y:auto; padding:8px 10px 10px; }
.rmp-eqhint { font-size:13px; line-height:1.75; opacity:.66; padding:4px 2px; }
.rmp-eqwait { color:var(--warn); opacity:.9; padding-bottom:6px; }
.rmp-egex { display:flex; flex-wrap:wrap; gap:5px; margin-top:8px; opacity:1; }
.rmp-eqcard { padding:7px 8px 8px; margin-bottom:7px; border-radius:9px;
  background:var(--softer); border:1px solid var(--line-2); }
.rmp-eqcard:last-child { margin-bottom:0; }
.rmp-eqcard.nosrc { opacity:.62; }
.rmp-eqhd { display:flex; align-items:baseline; flex-wrap:wrap; gap:5px; }
.rmp-eqname { font-size:14.5px; font-weight:600; }
.rmp-eqjp { font-size:11.5px; opacity:.46; }
.rmp-eqcnt { font-size:11px; line-height:17px; padding:0 6px; border-radius:999px;
  color:var(--accent-ink); background:var(--accent-bg); white-space:nowrap; }
.rmp-eqnone { font-size:11px; opacity:.45; white-space:nowrap; }
.rmp-src { display:flex; align-items:center; flex-wrap:wrap; gap:4px; padding:3px 0 2px;
  border-top:1px dashed var(--line-2); margin-top:5px; font-size:13.5px; }
.rmp-src:first-of-type { margin-top:4px; }
.rmp-src.off { opacity:.62; }
.rmp-srcfrom { font-weight:500; }
.rmp-srcarrow { opacity:.3; font-size:11.5px; }
.rmpsrcto { opacity:.86; }
.rmp-pill.none { opacity:.5; }
.rmp-eqmore { display:block; width:100%; margin-top:6px; padding:3px 0; font:inherit; font-size:12.5px;
  color:inherit; opacity:.55; background:none; border:none; border-radius:5px; cursor:pointer;
  border-top:1px dashed var(--line-2); }
.rmp-eqmore:hover { opacity:.9; background:var(--soft); }
.rmp-eqmore:focus-visible { outline:2px solid rgba(76,154,255,.7); outline-offset:-2px; }

/* 作为 poi 插件设置页独立渲染时：不要撑成 flex 全高，也不该有卡片底色——
   这一层拿不到 data-theme（没有背景色可测），深色卡片会让浅色主题下的文字看不见 */
.rmp-root.rmp-root-inline { height:auto; min-height:0; display:block; }
.rmp-root-inline .rmp-set { margin:0 auto; max-height:none; background:transparent;
  border:none; border-radius:0; box-shadow:none; color:inherit; }
`

/* 样式不再往 document.head 注入：poi 12 会把插件渲染到独立窗口，那个窗口会重写
   head，注入到主窗口的样式表到不了它，面板就会变成裸 HTML。CSS 由组件自己用
   <style>{CSS}</style> 渲染进所在的 DOM（见 app.jsx / settings.jsx）。 */
