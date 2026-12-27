// Zero-Dependency Ephemeral Self-Signed X.509 v3 TLS Certificate Generator for LAN Sync (v2.3.0)
// Uses Node.js native ECDSA P-256 (prime256v1) + RFC 5280 ASN.1 DER encoding — no external openssl CLI required.
import crypto from 'node:crypto';

function encodeDerLength(len) {
  if (len < 0x80) return Buffer.from([len]);
  const bytes = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag, content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
  return Buffer.concat([Buffer.from([tag]), encodeDerLength(buf.length), buf]);
}

function derSequence(items) {
  return derTag(0x30, Buffer.concat(items));
}

function derSet(items) {
  return derTag(0x31, Buffer.concat(items));
}

function derInteger(bufOrNum) {
  let buf = typeof bufOrNum === 'number'
    ? Buffer.from(bufOrNum.toString(16).padStart(2, '0').replace(/^(.(..)*)$/, '0$1'), 'hex')
    : Buffer.from(bufOrNum);
  if (!buf.length) buf = Buffer.from([0x00]);
  while (buf.length > 1 && buf[0] === 0x00 && (buf[1] & 0x80) === 0) {
    buf = buf.subarray(1);
  }
  if (buf[0] & 0x80) {
    buf = Buffer.concat([Buffer.from([0x00]), buf]);
  }
  return derTag(0x02, buf);
}

function derBitString(buf) {
  return derTag(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
}

function derOctetString(buf) {
  return derTag(0x04, buf);
}

function derOid(oidStr) {
  const parts = oidStr.split('.').map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let val = parts[i];
    const enc = [val & 0x7f];
    val >>= 7;
    while (val > 0) {
      enc.unshift((val & 0x7f) | 0x80);
      val >>= 7;
    }
    out.push(...enc);
  }
  return derTag(0x06, Buffer.from(out));
}

function derUtf8String(str) {
  return derTag(0x0c, Buffer.from(String(str), 'utf8'));
}

function derUtcTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const fullYear = date.getUTCFullYear();
  const mm = pad(date.getUTCMonth() + 1);
  const dd = pad(date.getUTCDate());
  const hh = pad(date.getUTCHours());
  const mi = pad(date.getUTCMinutes());
  const ss = pad(date.getUTCSeconds());
  // RFC 5280: years >= 2050 MUST use GeneralizedTime (0x18), < 2050 use UTCTime (0x17)
  if (fullYear >= 2050) {
    return derTag(0x18, Buffer.from(`${fullYear}${mm}${dd}${hh}${mi}${ss}Z`, 'ascii'));
  }
  const yy = pad(fullYear % 100);
  return derTag(0x17, Buffer.from(`${yy}${mm}${dd}${hh}${mi}${ss}Z`, 'ascii'));
}

function derContextExplicit(tagNum, inner) {
  return derTag(0xa0 | tagNum, inner);
}

function derNameCN(commonName) {
  return derSequence([
    derSet([
      derSequence([
        derOid('2.5.4.3'), // commonName
        derUtf8String(commonName),
      ]),
    ]),
  ]);
}

function encodeSanExtension(ips = []) {
  const generalNames = [
    derTag(0x82, Buffer.from('localhost', 'ascii')), // dNSName
  ];
  const seen = new Set();
  for (const rawIp of ['127.0.0.1', ...ips]) {
    const ip = String(rawIp || '').trim();
    if (seen.has(ip)) continue;
    const octets = ip.split('.').map((x) => Number(x));
    if (octets.length === 4 && octets.every((o) => Number.isInteger(o) && o >= 0 && o <= 255)) {
      seen.add(ip);
      generalNames.push(derTag(0x87, Buffer.from(octets))); // iPAddress
    }
  }
  return derSequence([
    derOid('2.5.29.17'), // subjectAltName
    derOctetString(derSequence(generalNames)),
  ]);
}

function derToPem(derBuf, label) {
  const b64 = derBuf.toString('base64');
  const lines = b64.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

export function normalizeFingerprint(fp = '') {
  return String(fp || '').replace(/[^a-f0-9]/gi, '').toUpperCase();
}

export function verifyCertificateFingerprint(certDerOrPem, expectedFingerprint) {
  const expected = normalizeFingerprint(expectedFingerprint);
  if (expected.length !== 64) return false;
  try {
    const x509 = new crypto.X509Certificate(certDerOrPem);
    const actual = normalizeFingerprint(x509.fingerprint256);
    if (actual.length !== 64) return false;
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

export function generateEphemeralLanTlsCert({
  ips = ['127.0.0.1'],
  commonName = 'Aether Pulse LAN Sync',
  validityHours = 24,
} = {}) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });

  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

  // Positive 12-byte random serial number
  const serialBytes = crypto.randomBytes(12);
  serialBytes[0] &= 0x7f;
  if (serialBytes[0] === 0) serialBytes[0] = 1;

  const now = new Date(Date.now() - 60 * 1000);
  const expires = new Date(Date.now() + Math.max(1, Number(validityHours) || 24) * 3600 * 1000);

  // ecdsa-with-SHA256 (1.2.840.10045.4.3.2)
  const sigAlg = derSequence([derOid('1.2.840.10045.4.3.2')]);
  const issuerSubject = derNameCN(commonName);
  const validity = derSequence([derUtcTime(now), derUtcTime(expires)]);
  const extensions = derContextExplicit(3, derSequence([encodeSanExtension(ips)]));

  const tbsCertificate = derSequence([
    derContextExplicit(0, derInteger(2)), // X.509 v3
    derInteger(serialBytes),
    sigAlg,
    issuerSubject,
    validity,
    issuerSubject,
    spkiDer,
    extensions,
  ]);

  const signature = crypto.sign('sha256', tbsCertificate, privateKey);
  const certDer = derSequence([
    tbsCertificate,
    sigAlg,
    derBitString(signature),
  ]);
  const certPem = derToPem(certDer, 'CERTIFICATE');
  const x509 = new crypto.X509Certificate(certPem);
  const fingerprint256 = x509.fingerprint256;
  const fingerprintHex = normalizeFingerprint(fingerprint256);

  return {
    key: keyPem,
    cert: certPem,
    fingerprint256,
    fingerprintHex,
    validTo: x509.validTo,
  };
}
