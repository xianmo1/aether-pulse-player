// Aether Pulse Opt-In Crash Diagnostics (Strictly OFF by default — Zero silent background telemetry)
// Captures sanitized error summaries locally and only opens a pre-filled GitHub Issue when the user clicks report.

const ISSUE_BASE = 'https://github.com/xianmo1/aether-pulse-player/issues/new';
const MAX_REPORTS = 10;

export function sanitizeCrashText(raw = '') {
  return String(raw || '')
    // Redact both Windows backslash (C:\Users\name) and Chromium/ESM forward-slash (file:///C:/Users/name) paths
    .replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s:]+/gi, '<USER_HOME>')
    .replace(/\/Users\/[^/\s:]+/g, '<USER_HOME>')
    .replace(/\/home\/[^/\s:]+/g, '<USER_HOME>')
    .replace(
      /(MUSIC_U|qm_keyst|qqmusic_key|p_skey|skey|p_uin|KugooID|kg_mid|kg_dfid|accesskey|token|cookie|sessionId|x-aether-session)=[^;\s&"']+/gi,
      '$1=<REDACTED>'
    )
    .replace(
      /"(MUSIC_U|qm_keyst|qqmusic_key|p_skey|skey|p_uin|KugooID|token|cookie|sessionId)"\s*:\s*"[^"]*"/gi,
      '"$1":"<REDACTED>"'
    )
    .replace(/Authorization:\s*[^\r\n]+/gi, 'Authorization: <REDACTED>')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer <REDACTED>')
    .replace(/\/sync\/[a-f0-9]{32}/gi, '/sync/<REDACTED>')
    .replace(/([?&]fp=)[a-f0-9]{32,128}/gi, '$1<REDACTED>')
    .slice(0, 1200);
}

export function buildCrashIssueUrl(report = {}) {
  const version = String(report.version || '1.7.0');
  const platform = String(report.platform || 'unknown');
  const msg = sanitizeCrashText(report.message || 'Unhandled runtime error').slice(0, 90);
  const title = `[Bug] v${version} (${platform}): ${msg}`;
  const body = [
    '### 运行环境（自动附带，已脱敏）',
    `- 软件版本：v${version}`,
    `- 平台环境：${platform}`,
    `- 发生时间：${report.at || new Date().toISOString()}`,
    '',
    '### 错误摘要',
    '```text',
    sanitizeCrashText(report.message || ''),
    report.stack ? sanitizeCrashText(report.stack).slice(0, 600) : '',
    '```',
    '',
    '### 复现步骤（请补充）',
    '1. ',
  ]
    .filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '')
    .join('\n');

  const qs = new URLSearchParams({ title, body });
  return `${ISSUE_BASE}?${qs.toString()}`;
}

export function createCrashDiagnostics({ getVersion = () => '1.7.0', getPlatform = () => 'web', onReportRecorded } = {}) {
  let enabled = false;
  const reports = [];

  function setEnabled(flag) {
    enabled = Boolean(flag);
    return enabled;
  }

  function recordError(type, errOrMessage) {
    if (!enabled) return null;
    const msg =
      typeof errOrMessage === 'string'
        ? errOrMessage
        : errOrMessage?.message || String(errOrMessage || 'Unknown error');
    const stack = typeof errOrMessage === 'object' && errOrMessage?.stack ? String(errOrMessage.stack) : '';
    const entry = {
      at: new Date().toISOString(),
      version: String(getVersion?.() || '1.7.0'),
      platform: String(getPlatform?.() || 'web'),
      type: String(type || 'error'),
      message: sanitizeCrashText(msg).slice(0, 260),
      stack: sanitizeCrashText(stack).slice(0, 800),
    };
    reports.unshift(entry);
    if (reports.length > MAX_REPORTS) reports.length = MAX_REPORTS;
    onReportRecorded?.(entry, [...reports]);
    return entry;
  }

  let listenersInstalled = false;
  function installGlobalListeners() {
    if (typeof window === 'undefined' || listenersInstalled) return;
    listenersInstalled = true;
    window.addEventListener('error', (ev) => {
      recordError('error', ev.error || ev.message || 'Window error');
    });
    window.addEventListener('unhandledrejection', (ev) => {
      recordError('unhandledrejection', ev.reason || 'Unhandled promise rejection');
    });
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    recordError,
    getReports: () => [...reports],
    clearReports: () => { reports.length = 0; },
    buildLatestIssueUrl: () => buildCrashIssueUrl(reports[0] || { version: getVersion(), platform: getPlatform(), message: '手动诊断反馈' }),
    installGlobalListeners,
  };
}
