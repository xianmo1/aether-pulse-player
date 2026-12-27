// Shared resilient JSON response parser for upstream music providers (NetEase / QQ / KuGou / KuWo / Audius)
// Prevents cryptic `SyntaxError: Unexpected token '<'` crashes when upstream CDNs/WAFs return HTML or empty bodies.

export async function parseJsonResponseSafe(res, providerLabel = 'Upstream') {
  const status = Number(res?.status || 0);
  let text = '';
  try {
    text = await res.text();
  } catch (err) {
    throw new Error(`${providerLabel} 响应体读取失败 (HTTP ${status}): ${err?.message || err}`);
  }
  const trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error(`${providerLabel} 返回空响应 (HTTP ${status})`);
  }
  // Unwrap simple JSONP callback wrappers like `callback({...})` or `MusicJsonCallback({...})`
  let jsonCandidate = trimmed;
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    const jsonpMatch = trimmed.match(/^[A-Za-z_$][\w$.]*\s*\(([\s\S]*)\)\s*;?$/);
    if (jsonpMatch) {
      jsonCandidate = jsonpMatch[1].trim();
    }
  }
  try {
    return JSON.parse(jsonCandidate);
  } catch {
    const isHtml = /^<!doctype|^<html|^<head|^<body/i.test(trimmed);
    const reason = isHtml ? '上游返回网页验证/错误页' : '上游返回非 JSON 数据';
    throw new Error(`${providerLabel} ${reason} (HTTP ${status})`);
  }
}
