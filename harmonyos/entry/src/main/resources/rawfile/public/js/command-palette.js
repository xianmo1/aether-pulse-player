// Aether Pulse (v2.6.2) — Apple Spotlight-Style Liquid Glass Command Palette (Ctrl/Cmd + K)
// Zero external dependencies; fuzzy-searches all 25 GPU particle universes, scene presets,
// audio DSP modes, and studio tools in Chinese & English.

export function buildCommandCatalog({ presets = [], scenes = [], eqIds = [], spatialIds = [] } = {}) {
  const items = [];

  for (const p of presets) {
    items.push({
      id: `preset:${p.id}`,
      type: 'preset',
      value: p.id,
      category: '星云宇宙',
      title: `${p.name} · ${p.en || p.id}`,
      subtitle: '切换 89K+ WebGL2 实时粒子宇宙',
      keywords: `particle universe nebula ${p.id} ${p.name} ${p.en || ''}`,
      icon: '✦',
    });
  }

  for (const s of scenes) {
    const sceneTitle = s.name || s.label || s.id;
    items.push({
      id: `scene:${s.id}`,
      type: 'scene',
      value: s.id,
      category: '一键场景',
      title: sceneTitle,
      subtitle: s.desc || '一键切换视觉 + 运镜 + 声场组合场景',
      keywords: `scene preset 场景 ${s.id} ${sceneTitle} ${s.preset || ''} ${s.desc || ''}`,
      icon: '🎬',
    });
  }

  const eqNames = { flat: '原声 Flat', pop: '流行 Pop', bass: '重低音 Bass', vocal: '人声 Vocal', classical: '古典 Classical' };
  for (const id of eqIds) {
    items.push({
      id: `eq:${id}`,
      type: 'eq',
      value: id,
      category: '声场与音效',
      title: `均衡器 · ${eqNames[id] || id}`,
      subtitle: '切换 5 段参数 EQ 预设',
      keywords: `eq equalizer audio sound ${id} ${eqNames[id] || ''}`,
      icon: '🎚',
    });
  }

  const spNames = { off: '原声直通', intimate: '贴耳人声', theater: '全景剧场', nebula_hall: '星云大厅', orbit_8d: '8D 环绕' };
  for (const id of spatialIds) {
    items.push({
      id: `spatial:${id}`,
      type: 'spatial',
      value: id,
      category: '声场与音效',
      title: `空间声场 · ${spNames[id] || id}`,
      subtitle: '切换纯算法 3D / 8D 空间混响声场',
      keywords: `spatial 3d 8d reverb hall ${id} ${spNames[id] || ''}`,
      icon: '🎧',
    });
  }

  const tools = [
    { value: 'studio_video', title: '导出歌词短视频 (抖音 / B站 / 小红书)', subtitle: '打开 9:16 / 16:9 / 1:1 视觉工坊', keywords: 'video export douyin bilibili mp4 webm 导出 视频 抖音 B站', icon: '🎥' },
    { value: 'studio_card', title: '生成液态玻璃分享卡片 PNG', subtitle: '带专辑封面、金句与互动二维码', keywords: 'share card png qr 分享 卡片 二维码', icon: '🖼' },
    { value: 'lyric_syncer', title: '交互式歌词打轴工坊', subtitle: '粘贴纯文本歌词并按空格逐句打轴生成 .lrc', keywords: 'lyric sync lrc tap 歌词 打轴 时间轴', icon: '⏱' },
    { value: 'wallpaper', title: '切换壁纸 / 屏保模式 (W)', subtitle: '隐藏控制栏，全屏欣赏 89K+ 粒子与时钟', keywords: 'wallpaper screensaver clock 壁纸 屏保 时钟', icon: '🌌' },
    { value: 'zen', title: '切换沉浸模式 (Z)', subtitle: '极简隐藏顶部栏与侧边面板', keywords: 'zen focus minimal 沉浸 极简', icon: '🫧' },
    { value: 'telemetry', title: '开关实时性能 & LUFS 遥测 HUD (I)', subtitle: '显示 FPS / 粒子数 / BPM / 调性 / LUFS / dBTP', keywords: 'hud fps lufs dbfs telemetry 遥测 性能 响度', icon: '📊' },
    { value: 'insights', title: '查看本机听歌人格档案与快捷键 (?)', subtitle: '零云端统计 Top 歌手与听歌人格卡片', keywords: 'stats insights wrapped persona 统计 人格 快捷键', icon: '✨' },
    { value: 'lan_sync', title: '局域网 TLS 扫码双向同步', subtitle: '同一 Wi-Fi 下跨设备安全合并歌单与收藏', keywords: 'lan sync qr tls wifi 局域网 同步 扫码', icon: '📡' },
    { value: 'second_stage', title: '弹出双屏副舞台窗口', subtitle: '在第二块屏幕全屏呈现 89K+ 粒子（零重复出声）', keywords: 'stage dual monitor second screen 副屏 双屏 舞台', icon: '🖥' },
    { value: 'locale', title: '切换中 / 英文界面 (EN / 中文)', subtitle: '实时切换播放器双语界面', keywords: 'language english chinese i18n locale 语言 英文 中文', icon: '🌍' },
    { value: 'random_palette', title: '随机生成三色星云和声色板', subtitle: '色彩学三角 / 邻近 / 极光高对比配色', keywords: 'palette color theme random 配色 色板 随机', icon: '🎨' },
    { value: 'smart_shuffle', title: '播放队列智能打乱 (歌手打散)', subtitle: '保留当前曲目不中断并可一键撤销', keywords: 'shuffle queue random 打乱 随机 队列', icon: '🔀' },
  ];

  for (const t of tools) {
    items.push({
      id: `tool:${t.value}`,
      type: 'tool',
      value: t.value,
      category: '创作与工具',
      title: t.title,
      subtitle: t.subtitle,
      keywords: t.keywords,
      icon: t.icon,
    });
  }

  return items;
}

function subsequenceScore(needle, haystack) {
  let ni = 0;
  let consecutive = 0;
  let bonus = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) {
      ni += 1;
      consecutive += 1;
      bonus += consecutive * 2;
    } else {
      consecutive = 0;
    }
  }
  return ni === needle.length ? 20 + bonus : 0;
}

export function scoreCommandMatch(cmd, rawQuery = '') {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return 1;
  const title = String(cmd?.title || '').toLowerCase();
  const hay = `${title} ${cmd?.subtitle || ''} ${cmd?.category || ''} ${cmd?.keywords || ''}`.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  let total = 0;

  for (const tok of tokens) {
    if (title.startsWith(tok)) {
      total += 120;
    } else if (title.includes(tok)) {
      total += 85;
    } else if (hay.includes(tok)) {
      total += 55;
    } else {
      const sub = subsequenceScore(tok, hay);
      if (sub <= 0) return 0;
      total += sub;
    }
  }
  return total;
}

export function searchCommands(catalog = [], rawQuery = '', limit = 12) {
  const list = Array.isArray(catalog) ? catalog : [];
  const cap = Math.max(1, Number(limit) || 12);
  const q = String(rawQuery || '').trim();
  if (!q) return list.slice(0, cap);

  const scored = [];
  for (const cmd of list) {
    const score = scoreCommandMatch(cmd, q);
    if (score > 0) scored.push({ cmd, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, cap).map((x) => x.cmd);
}
