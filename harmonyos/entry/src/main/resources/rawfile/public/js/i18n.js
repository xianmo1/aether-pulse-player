// Zero-Dependency Bilingual Internationalization Engine (zh-CN / en) for Player & Website (v2.3.1)

export const LOCALE_STORAGE_KEY = 'aether_ui_locale';
export const SUPPORTED_LOCALES = Object.freeze(['zh-CN', 'en']);

export const I18N_DICT = Object.freeze({
  'zh-CN': Object.freeze({
    // Top bar & Search
    'nav.searchPlaceholder': '搜索全网 / 开放无损源 / 网易云 / QQ / 酷狗...',
    'nav.searchBtn': '搜索',
    'nav.fxBtn': '✦ 视觉',
    'nav.landscapeBtn': '⛶ 横屏',
    'nav.libraryBtn': '音乐库',
    'nav.accountsBtn': '三平台账号',
    'nav.pipBtn': '桌面悬浮词',
    'nav.studioBtn': '✦ 创作分享',
    'nav.wallpaperBtn': '壁纸模式',
    'nav.stageWindowBtn': '副屏舞台',
    'nav.insightsBtn': '? 统计',
    'nav.zenBtn': '沉浸',
    'nav.localeBtn': 'EN',
    'nav.localeTitle': 'Switch UI Language to English',
    'nav.cmdPaletteTitle': '快速命令面板：一键直达 25 种粒子宇宙、音效与工坊 (Ctrl+K / ⌘K)',
    // Platform Chips
    'pf.all': '全网',
    'pf.free': '开放源',
    'pf.netease': '网易云',
    'pf.qq': 'QQ',
    'pf.kugou': '酷狗',
    // Cover Actions
    'cover.crossMatch': '⇄ 换源',
    'cover.album': '💿 专辑',
    'cover.collect': '＋ 收藏',
    'cover.share': '🎬 分享',
    'cover.burst': '✦ 律动',
    // Drawer Tabs
    'tab.search': '搜索',
    'tab.albums': '专辑',
    'tab.playlists': '歌单',
    'tab.custom': '我的',
    'tab.charts': '榜单',
    'tab.queue': '队列',
    // Queue & Lyric Studio Tools (v2.9.6)
    'queue.smartShuffle': '智能打乱',
    'queue.djSort': '🎛 DJ 编排',
    'queue.audit': '🩺 体检',
    'queue.dedupe': '去重',
    'queue.undo': '↩ 撤销',
    'queue.copyMd': '📋 复制清单',
    'queue.saveCustom': '存为我的歌单',
    'queue.searchPlaceholder': '筛选队列（支持歌名/歌手、pf:qq/ncm/local/free、<4m、-live）...',
    'lyric.jumpChorus': '跳至副歌',
    'lyric.pinBookmark': '📌 标亮点',
    'lyric.exportLrc': '导出 LRC',
    'lyric.exportSrt': '导出 SRT',
    'lyric.syncStudio': '⏱ 歌词打轴',
    // Scene Presets
    'scene.nebula_cinema': '深空影院',
    'scene.cyber_terrain': '赛博山脉',
    'scene.cover_gallery': '封面画廊',
    'scene.zen_sakura': '琉璃花禅',
    'scene.eco_focus': '极简省电',
    // 25 GPU Particle Universes
    'preset.supernova': '液态环',
    'preset.galaxy': '丝绸系',
    'preset.dna': '双螺旋',
    'preset.quantum': '极光海',
    'preset.portal': '折跃流',
    'preset.blackhole': '引力镜',
    'preset.phoenix': '流光翼',
    'preset.sakura': '琉璃雨',
    'preset.covercloud': '封面点阵',
    'preset.terrain': '声波地形',
    'preset.tesseract': '量子魔方',
    'preset.jellyfish': '深海星母',
    'preset.lotus': '星海莲台',
    'preset.lorenz': '混沌蝶影',
    'preset.torusknot': '莫比乌斯环',
    'preset.saturn': '星环土星',
    'preset.aurora_curtain': '极光幕布',
    'preset.hourglass': '星沙漏斗',
    'preset.harp': '星弦竖琴',
    'preset.astrolabe': '星象浑天仪',
    'preset.crystal_tree': '琉璃生命树',
    'preset.coral_reef': '琉璃珊瑚海',
    'preset.flux_torus': '量子磁通环',
    'preset.glass_fountain': '琉璃光瀑',
    'preset.star_mandala': '九曜星曼陀罗',
    // Quality Popover
    'quality.title': '选择播放音质（自动向下兼容）',
    'quality.jymaster': '超清母带 / 环绕',
    'quality.hires': 'Hi-Res 臻品解析',
    'quality.lossless': 'SQ 无损品质',
    'quality.exhigh': 'HQ 极高音质',
    'quality.standard': '标准流畅',
    // Website 2.0
    'web.navCruise': '粒子巡游',
    'web.navWall': '作品墙',
    'web.navDownload': '下载',
    'web.navChangelog': '日志与 FAQ',
    'web.bringHome': '把这个带回家',
    'web.playWave': '唤醒声浪',
    'web.localeBtn': 'EN',
  }),
  en: Object.freeze({
    // Top bar & Search
    'nav.searchPlaceholder': 'Search All / Open Lossless / NetEase / QQ / KuGou...',
    'nav.searchBtn': 'Search',
    'nav.fxBtn': '✦ Visuals',
    'nav.landscapeBtn': '⛶ Cinema',
    'nav.libraryBtn': 'Library',
    'nav.accountsBtn': 'Accounts',
    'nav.pipBtn': 'Floating Lyrics',
    'nav.studioBtn': '✦ Studio',
    'nav.wallpaperBtn': 'Wallpaper',
    'nav.stageWindowBtn': '2nd Stage',
    'nav.insightsBtn': '? Stats',
    'nav.zenBtn': 'Zen',
    'nav.localeBtn': '中文',
    'nav.localeTitle': '切换界面语言为简体中文',
    'nav.cmdPaletteTitle': 'Quick Command Palette: jump to all 25 GPU universes, audio DSP & tools (Ctrl+K / ⌘K)',
    // Platform Chips
    'pf.all': 'All',
    'pf.free': 'Open',
    'pf.netease': 'NetEase',
    'pf.qq': 'QQ',
    'pf.kugou': 'KuGou',
    // Cover Actions
    'cover.crossMatch': '⇄ Match',
    'cover.album': '💿 Album',
    'cover.collect': '＋ Save',
    'cover.share': '🎬 Share',
    'cover.burst': '✦ Pulse',
    // Drawer Tabs
    'tab.search': 'Search',
    'tab.albums': 'Albums',
    'tab.playlists': 'Playlists',
    'tab.custom': 'My Music',
    'tab.charts': 'Charts',
    'tab.queue': 'Queue',
    // Queue & Lyric Studio Tools (v2.9.6)
    'queue.smartShuffle': 'Smart Shuffle',
    'queue.djSort': '🎛 DJ Flow',
    'queue.audit': '🩺 Audit',
    'queue.dedupe': 'Dedupe',
    'queue.undo': '↩ Undo',
    'queue.copyMd': '📋 Copy MD',
    'queue.saveCustom': 'Save Playlist',
    'queue.searchPlaceholder': 'Filter queue (title/artist, pf:qq/ncm/local/free, <4m, -live)...',
    'lyric.jumpChorus': 'Chorus',
    'lyric.pinBookmark': '📌 Hot-Cue',
    'lyric.exportLrc': 'Export LRC',
    'lyric.exportSrt': 'Export SRT',
    'lyric.syncStudio': '⏱ Lyric Sync',
    // Scene Presets
    'scene.nebula_cinema': 'Deep Cinema',
    'scene.cyber_terrain': 'Cyber Ridge',
    'scene.cover_gallery': 'Cover Gallery',
    'scene.zen_sakura': 'Glass Sakura',
    'scene.eco_focus': 'Eco Focus',
    // 25 GPU Particle Universes
    'preset.supernova': 'Liquid Ring',
    'preset.galaxy': 'Silk Galaxy',
    'preset.dna': 'Double Helix',
    'preset.quantum': 'Aurora Sea',
    'preset.portal': 'Warp Stream',
    'preset.blackhole': 'Gravity Lens',
    'preset.phoenix': 'Prism Wings',
    'preset.sakura': 'Glass Rain',
    'preset.covercloud': 'Cover Cloud',
    'preset.terrain': 'Wave Terrain',
    'preset.tesseract': '4D Hypercube',
    'preset.jellyfish': 'Deep Jellyfish',
    'preset.lotus': 'Starlight Lotus',
    'preset.lorenz': 'Lorenz Chaos',
    'preset.torusknot': 'Mobius Knot',
    'preset.saturn': 'Ringed Saturn',
    'preset.aurora_curtain': 'Aurora Curtain',
    'preset.hourglass': 'Star Hourglass',
    'preset.harp': 'Wave Harp',
    'preset.astrolabe': 'Astrolabe',
    'preset.crystal_tree': 'Crystal Tree',
    'preset.coral_reef': 'Coral Reef',
    'preset.flux_torus': 'Flux Torus',
    'preset.glass_fountain': 'Glass Fountain',
    'preset.star_mandala': 'Star Mandala',
    // Quality Popover
    'quality.title': 'Playback Quality (Auto Fallback)',
    'quality.jymaster': 'Ultra Master / Spatial',
    'quality.hires': 'Hi-Res Studio',
    'quality.lossless': 'SQ Lossless',
    'quality.exhigh': 'HQ Extreme',
    'quality.standard': 'Standard',
    // Website 2.0
    'web.navCruise': 'Universes',
    'web.navWall': 'Showcase',
    'web.navDownload': 'Download',
    'web.navChangelog': 'Changelog & FAQ',
    'web.bringHome': 'Get Aether Pulse',
    'web.playWave': 'Wake Audio',
    'web.localeBtn': '中文',
  }),
});

export function normalizeLocale(raw = '') {
  const s = String(raw || '').trim().toLowerCase();
  if (s.startsWith('en')) return 'en';
  return 'zh-CN';
}

export function detectInitialLocale({ stored = '', navigatorLang = '' } = {}) {
  if (stored && (stored === 'en' || stored === 'zh-CN' || stored.toLowerCase().startsWith('en') || stored.toLowerCase().startsWith('zh'))) {
    return normalizeLocale(stored);
  }
  if (navigatorLang && String(navigatorLang).toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'zh-CN';
}

export function t(key, locale = 'zh-CN') {
  const loc = normalizeLocale(locale);
  const table = I18N_DICT[loc] || I18N_DICT['zh-CN'];
  return table[key] ?? I18N_DICT['zh-CN'][key] ?? key;
}

export function applyPlayerI18n(doc, locale = 'zh-CN') {
  if (!doc) return normalizeLocale(locale);
  const loc = normalizeLocale(locale);
  if (doc.documentElement) doc.documentElement.lang = loc;

  const setText = (id, key) => {
    const el = doc.getElementById?.(id);
    if (el) el.textContent = t(key, loc);
  };

  const searchInput = doc.getElementById?.('searchInput');
  if (searchInput) searchInput.placeholder = t('nav.searchPlaceholder', loc);
  const searchSubmit = doc.querySelector?.('#searchForm button[type="submit"]');
  if (searchSubmit) searchSubmit.textContent = t('nav.searchBtn', loc);

  setText('btnMobileFx', 'nav.fxBtn');
  setText('btnLandscapeMode', 'nav.landscapeBtn');
  setText('accountBtnLabel', 'nav.accountsBtn');
  setText('btnPipLyrics', 'nav.pipBtn');
  setText('btnOpenStudio', 'nav.studioBtn');
  setText('btnWallpaperMode', 'nav.wallpaperBtn');
  setText('btnOpenStageWindow', 'nav.stageWindowBtn');
  setText('btnInsightsModal', 'nav.insightsBtn');
  setText('btnZenMode', 'nav.zenBtn');
  setText('btnLocaleToggle', 'nav.localeBtn');
  const locBtn = doc.getElementById?.('btnLocaleToggle');
  if (locBtn) locBtn.title = t('nav.localeTitle', loc);
  const cmdBtn = doc.getElementById?.('btnCommandPalette');
  if (cmdBtn) cmdBtn.title = t('nav.cmdPaletteTitle', loc);

  const drawerBtn = doc.getElementById?.('btnDrawerToggle');
  if (drawerBtn) {
    const dot = drawerBtn.querySelector?.('.dot-cyan');
    drawerBtn.textContent = '';
    if (dot) drawerBtn.appendChild(dot);
    drawerBtn.appendChild(doc.createTextNode(t('nav.libraryBtn', loc)));
  }

  setText('btnCrossMatch', 'cover.crossMatch');
  setText('btnOpenCurrentAlbum', 'cover.album');
  setText('btnAddCurrentToCustom', 'cover.collect');
  setText('btnStageStudio', 'cover.share');
  setText('btnBurstNow', 'cover.burst');

  setText('btnSmartShuffleQueue', 'queue.smartShuffle');
  setText('btnDjSortQueue', 'queue.djSort');
  setText('btnAuditQueue', 'queue.audit');
  setText('btnDedupeQueue', 'queue.dedupe');
  setText('btnUndoQueue', 'queue.undo');
  setText('btnCopyQueueMd', 'queue.copyMd');
  setText('btnQueueToCustom', 'queue.saveCustom');
  const queueSearch = doc.getElementById?.('queueSearchInput');
  if (queueSearch) queueSearch.placeholder = t('queue.searchPlaceholder', loc);

  setText('btnJumpChorus', 'lyric.jumpChorus');
  setText('btnPinBookmark', 'lyric.pinBookmark');
  setText('btnExportLrc', 'lyric.exportLrc');
  setText('btnExportSrt', 'lyric.exportSrt');
  setText('btnOpenLyricSyncer', 'lyric.syncStudio');

  doc.querySelectorAll?.('#searchPlatformSwitch [data-platform]').forEach((b) => {
    const k = `pf.${b.dataset.platform}`;
    if (I18N_DICT['zh-CN'][k]) b.textContent = t(k, loc);
  });
  doc.querySelectorAll?.('#drawerTabs [data-tab]').forEach((b) => {
    const k = `tab.${b.dataset.tab}`;
    if (I18N_DICT['zh-CN'][k]) b.textContent = t(k, loc);
  });
  doc.querySelectorAll?.('#scenePresetPills [data-scene]').forEach((b) => {
    const k = `scene.${b.dataset.scene}`;
    if (I18N_DICT['zh-CN'][k]) b.textContent = t(k, loc);
  });
  doc.querySelectorAll?.('#presetPills [data-preset]').forEach((b) => {
    const k = `preset.${b.dataset.preset}`;
    if (I18N_DICT['zh-CN'][k]) b.textContent = t(k, loc);
  });

  const qTitle = doc.querySelector?.('#qualityMenu .q-menu-title');
  if (qTitle) qTitle.textContent = t('quality.title', loc);
  doc.querySelectorAll?.('#qualityMenu [data-quality]').forEach((b) => {
    const k = `quality.${b.dataset.quality}`;
    const nameEl = b.querySelector?.('.q-name');
    if (nameEl && I18N_DICT['zh-CN'][k]) nameEl.textContent = t(k, loc);
  });

  return loc;
}

export function applyWebsiteI18n(doc, locale = 'zh-CN') {
  if (!doc) return normalizeLocale(locale);
  const loc = normalizeLocale(locale);
  if (doc.documentElement) doc.documentElement.lang = loc;
  const map = [
    ['.nav-links a[href="#scrollCruise"]', 'web.navCruise'],
    ['.nav-links a[href="#videoWall"]', 'web.navWall'],
    ['.nav-links a[href="#download"]', 'web.navDownload'],
    ['.nav-links a[href="#changelog"]', 'web.navChangelog'],
    ['#navBringHomeBtn', 'web.bringHome'],
    ['#btnWebLocale', 'web.localeBtn'],
  ];
  for (const [sel, key] of map) {
    const el = doc.querySelector?.(sel);
    if (el) el.textContent = t(key, loc);
  }
  return loc;
}
