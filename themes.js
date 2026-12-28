// Theme palettes ported exactly from Android BookSwitch:
// FlagshipLogic.THEME_CYCLE / themeLabel / MIAMI_SUNSET + MainActivity.theme().
// Quick button cycles THEME_CYCLE in tap order (silent, seamless); the four
// specialist themes (gold, awdible, smarty, neon) are Settings-only on
// Android, so here they live in the Grown-ups picker, not the cycle.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchThemes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DEFAULT_THEME = 'maggiemoo';
  const THEME_VERSION = '11'; // v11: Maggie Moo Special becomes default once
  const THEME_CYCLE = ["maggiemoo", "cosmic", "tangerine", "burnt", "amberfade", "miami", "miamisunset", "obsidian", "pink", "rosegold", "crimson", "wine", "violet", "ultraviolet", "lavender", "ocean", "royal", "lagoon", "teal", "emerald", "forest", "mint", "lime", "sunset", "oled", "original", "paper", "cream"];
  const SPECIALIST = ['gold', 'awdible', 'smarty', 'neon'];
  const THEMES = {
  maggiemoo:{label:"Maggie Moo Special",bg:'#f6e3f4',card:'#fff8fc',ink:'#3d214f',mut:'#6a4a7d',acc:'#a61e7a',line:'#d9a441',gradient:["#e9d5ff", "#fbcfe8", "#fde68a", "#f6e3f4"]},
  cosmic:{label:"Black & Cosmic Orange",bg:'#000000',card:'#161616',ink:'#ffffff',mut:'#b5b5b5',acc:'#ff6b00',line:'#2e2e2e'},
  tangerine:{label:"Black & Tangerine",bg:'#000000',card:'#161310',ink:'#ffffff',mut:'#bdb4aa',acc:'#ff8f00',line:'#33291d'},
  burnt:{label:"Black & Burnt Orange",bg:'#0a0503',card:'#1c100a',ink:'#fff3ec',mut:'#c4a696',acc:'#f4511e',line:'#382016'},
  amberfade:{label:"Black & Amber Fade",bg:'#090700',card:'#1a1508',ink:'#fff8e7',mut:'#c9b98f',acc:'#ffab00',line:'#332a14'},
  miami:{label:"Miami 80s Vice",bg:'#071826',card:'#0e2a3f',ink:'#fff5fa',mut:'#a8d8e8',acc:'#ff71ce',line:'#1d4a63'},
  miamisunset:{label:"Miami Vice Sunset",bg:'#1b0533',card:'rgba(42,10,74,0.80)',ink:'#ffffff',mut:'#ffd6f2',acc:'#ff2e88',line:'#00e5ff',gradient:["#12002e", "#3b0a6d", "#8e1e9e", "#ff2e88", "#ff7a18", "#ffc53d", "#2a0a4a"]},
  obsidian:{label:"Obsidian Amber",bg:'#0e0f13',card:'#171920',ink:'#f4f5f7',mut:'#9ba1b0',acc:'#f5a623',line:'#222530'},
  pink:{label:"Switch Pink",bg:'#000000',card:'#17171b',ink:'#ffffff',mut:'#b8b8c0',acc:'#ff2d78',line:'#2c2c33'},
  rosegold:{label:"Rose Gold Noir",bg:'#120a0c',card:'#241418',ink:'#fff1f0',mut:'#c8a6a0',acc:'#e8a598',line:'#3a242a'},
  crimson:{label:"Midnight Crimson",bg:'#0d0508',card:'#1d0e14',ink:'#f7eef1',mut:'#b99aa6',acc:'#ff3355',line:'#33202a'},
  wine:{label:"Burgundy Wine",bg:'#140409',card:'#260a14',ink:'#ffeff3',mut:'#c29aa8',acc:'#c21847',line:'#3d1624'},
  violet:{label:"Violet Night",bg:'#0b0614',card:'#1b1030',ink:'#f3eeff',mut:'#b3a6d6',acc:'#8b5cf6',line:'#2e2050'},
  ultraviolet:{label:"Ultraviolet",bg:'#05001a',card:'#140538',ink:'#f0eaff',mut:'#a99bd8',acc:'#7c4dff',line:'#2a1660'},
  lavender:{label:"Lavender Dusk",bg:'#14101f',card:'#241c38',ink:'#f6f1ff',mut:'#bfb3d9',acc:'#b388ff',line:'#382c55'},
  ocean:{label:"Ocean Drive Blue",bg:'#04121f',card:'#0a2438',ink:'#edf7ff',mut:'#9dbfd9',acc:'#2196f3',line:'#173a55'},
  royal:{label:"Royal Sapphire",bg:'#030a24',card:'#0a183f',ink:'#f0f4ff',mut:'#a3b4e0',acc:'#4169e1',line:'#1b2c63'},
  lagoon:{label:"Lagoon Teal",bg:'#02181a',card:'#083034',ink:'#effffd',mut:'#93c4c2',acc:'#00bfa6',line:'#134a4e'},
  teal:{label:"Deep Teal",bg:'#031312',card:'#0a2624',ink:'#edfaf8',mut:'#97bdb8',acc:'#009688',line:'#173d3a'},
  emerald:{label:"Emerald Slate",bg:'#04100c',card:'#0e2019',ink:'#edf7f1',mut:'#9db8aa',acc:'#00c853',line:'#1e3329'},
  forest:{label:"Forest Night",bg:'#051008',card:'#102417',ink:'#f0f7ee',mut:'#a4bfa2',acc:'#43a047',line:'#1e3a28'},
  mint:{label:"Mint Noir",bg:'#061210',card:'#10241f',ink:'#f2fffa',mut:'#a6c9bc',acc:'#4ade9e',line:'#1d3d33'},
  lime:{label:"Lime Punch",bg:'#0a1002',card:'#1a2408',ink:'#f8ffe9',mut:'#bcc79b',acc:'#aeea00',line:'#2e3d12'},
  sunset:{label:"Sunset Coral",bg:'#170806',card:'#2b1410',ink:'#fff3ee',mut:'#d1aca0',acc:'#ff7043',line:'#47241b'},
  oled:{label:"Pure OLED Black",bg:'#000000',card:'#0a0a0a',ink:'#ffffff',mut:'#9e9e9e',acc:'#ffffff',line:'#262626'},
  original:{label:"Switch Original",bg:'#160a1e',card:'#2a1538',ink:'#ffffff',mut:'#c9b8d9',acc:'#ff4d7d',line:'#2c2c33'},
  paper:{label:"Paper",bg:'#f6f1e7',card:'#ffffff',ink:'#201a15',mut:'#6b6257',acc:'#b23a48',line:'#e3d9c8'},
  cream:{label:"Cream & Cocoa",bg:'#fbf3e4',card:'#ffffff',ink:'#2b1d12',mut:'#7a6a58',acc:'#b45f06',line:'#e8dcc4'},
  gold:{label:"Tile Gold",bg:'#0a0a0a',card:'#1c1a12',ink:'#ffffff',mut:'#cfc4a5',acc:'#ffc400',line:'#2c2c33'},
  awdible:{label:"Aw-dible Amber",bg:'#0f1b24',card:'#1b2e3b',ink:'#ffffff',mut:'#b9cbd6',acc:'#f7991c',line:'#2c2c33'},
  smarty:{label:"Smartypants Slate",bg:'#101418',card:'#1e262e',ink:'#f2f5f7',mut:'#a9b7c2',acc:'#35c4b5',line:'#2c2c33'},
  neon:{label:"Tile Neon",bg:'#050505',card:'#141414',ink:'#ffffff',mut:'#bdbdbd',acc:'#00e5ff',line:'#2c2c33'}
  };
  const ALL = THEME_CYCLE.concat(SPECIALIST);
  function isTheme(t) { return Object.prototype.hasOwnProperty.call(THEMES, t); }
  function themeLabel(t) { return isTheme(t) ? THEMES[t].label : THEMES[DEFAULT_THEME].label; }
  // Android FlagshipLogic.nextTheme semantics: unknown/specialist -> default (now Maggie Moo).
  function nextTheme(cur) {
    const i = THEME_CYCLE.indexOf(cur);
    return i >= 0 ? THEME_CYCLE[(i + 1) % THEME_CYCLE.length] : DEFAULT_THEME;
  }
  function rgb(c) {
    if (c[0] === '#') { const n = parseInt(c.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    const m = c.match(/[\d.]+/g).map(Number); return m.slice(0, 3);
  }
  function hex(v) { return '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x)))
    .toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, f) { const x = rgb(a), y = rgb(b);
    return hex(x.map((v, i) => v + (y[i] - v) * f)); }
  function alpha(c, a) { const v = rgb(c); return `rgba(${v[0]},${v[1]},${v[2]},${a})`; }
  function lum(c) { const v = rgb(c).map(x => { x /= 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function contrast(a, b) { const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // CSS variables for a theme. Core six are the Android palette verbatim;
  // the rest are derived so every surface recolours with no hard-coded ink.
  function varsFor(t) {
    const p = THEMES[isTheme(t) ? t : DEFAULT_THEME];
    const light = lum(p.bg) > 0.35;
    return {
      '--bg': p.bg, '--card': p.card, '--text': p.ink, '--mut': p.mut,
      '--acc': p.acc, '--line': p.line,
      '--card2': mix(p.card, p.ink, 0.07),
      '--input-bg': mix(p.bg, p.ink, light ? 0.03 : 0.05),
      '--header-bg': alpha(p.bg, 0.92),
      '--acc-soft': alpha(p.acc, 0.16),
      '--acc-text': light ? mix(p.acc, '#000000', 0.18) : mix(p.acc, p.ink, 0.28),
      '--on-acc': contrast(p.acc, '#000000') >= contrast(p.acc, '#ffffff')
        ? '#000000' : '#ffffff',
      '--bg-grad': p.gradient
        ? 'linear-gradient(180deg,' + p.gradient.join(',') + ')' : 'none'
    };
  }
  function current(storage) {
    try { const st = storage || localStorage;
      // One-time v11 migration: existing installs (which auto-saved the old
      // cosmic default) switch to Maggie Moo Special once; after that any
      // theme Maggie picks is kept.
      if (st.getItem('theme_v') !== THEME_VERSION) {
        try { st.setItem('theme_v', THEME_VERSION); } catch (e) {}
        return DEFAULT_THEME;
      }
      const t = st.getItem('theme');
      return isTheme(t) ? t : DEFAULT_THEME; } catch (e) { return DEFAULT_THEME; }
  }
  // Apply in place: CSS variables only, no re-render, scroll/state preserved.
  function apply(t, doc, storage) {
    const name = isTheme(t) ? t : DEFAULT_THEME;
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (d && d.documentElement) {
      const vars = varsFor(name), style = d.documentElement.style;
      for (const k in vars) style.setProperty(k, vars[k]);
      d.documentElement.dataset.theme = name;
      const meta = d.querySelector && d.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', THEMES[name].bg);
    }
    try { const st = storage || localStorage; st.setItem('theme', name); st.setItem('theme_v', THEME_VERSION); } catch (e) {}
    return name;
  }
  function cycle(doc, storage) {
    return apply(nextTheme(current(storage)), doc, storage);
  }
  // No-flash: themes.js loads in <head> before the stylesheet, so the
  // saved palette is on <html> before first paint.
  if (typeof document !== 'undefined' && typeof localStorage !== 'undefined')
    apply(current());
  return { DEFAULT_THEME, THEME_VERSION, THEME_CYCLE, SPECIALIST, ALL, THEMES, isTheme,
    themeLabel, nextTheme, varsFor, current, apply, cycle, contrast };
});
