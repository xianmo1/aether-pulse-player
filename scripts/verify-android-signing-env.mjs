import fs from 'node:fs';

export const REQUIRED_ANDROID_SIGNING_SECRETS = [
  'ANDROID_KEYSTORE_BASE64',
  'ANDROID_KEYSTORE_PASS',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASS',
];

export function validateAndroidSigningEnv(env = process.env) {
  const missing = [];
  for (const key of REQUIRED_ANDROID_SIGNING_SECRETS) {
    const val = String(env?.[key] || '').trim();
    if (!val) missing.push(key);
  }
  if (missing.length > 0) {
    return {
      ok: false,
      missing,
      error: `Missing required Android signing secret(s): ${missing.join(', ')}. Configure them in GitHub Repository Settings -> Secrets and variables -> Actions.`,
    };
  }
  const b64 = String(env.ANDROID_KEYSTORE_BASE64 || '').replace(/\s+/g, '');
  let decoded;
  try {
    decoded = Buffer.from(b64, 'base64');
  } catch {
    return { ok: false, missing: [], error: 'ANDROID_KEYSTORE_BASE64 is not valid base64.' };
  }
  if (!decoded || decoded.length < 128) {
    return {
      ok: false,
      missing: [],
      error: `ANDROID_KEYSTORE_BASE64 decoded payload is too small (${decoded?.length || 0} bytes) to be a valid PKCS12/JKS keystore.`,
    };
  }
  return { ok: true, missing: [], decodedBytes: decoded };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const outPath = process.argv[2] || '';
  const res = validateAndroidSigningEnv(process.env);
  if (!res.ok) {
    console.error(`::error::${res.error}`);
    console.error(res.error);
    process.exit(1);
  }
  if (outPath) {
    fs.writeFileSync(outPath, res.decodedBytes, { mode: 0o600 });
    console.log(`Decoded Android release keystore (${res.decodedBytes.length} bytes) -> ${outPath}`);
  } else {
    console.log(`Android signing secrets validated (${res.decodedBytes.length} bytes keystore).`);
  }
}
