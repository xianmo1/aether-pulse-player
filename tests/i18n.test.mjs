import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LOCALES,
  I18N_DICT,
  normalizeLocale,
  detectInitialLocale,
  t,
  applyPlayerI18n,
  applyWebsiteI18n,
} from '../public/js/i18n.js';

describe('i18n (v2.3.1) bilingual zh-CN / en interface localization', () => {
  it('maintains 100% key parity and non-empty translations across zh-CN and en', () => {
    assert.deepEqual(SUPPORTED_LOCALES, ['zh-CN', 'en']);
    const zhKeys = Object.keys(I18N_DICT['zh-CN']).sort();
    const enKeys = Object.keys(I18N_DICT.en).sort();
    assert.deepEqual(enKeys, zhKeys);
    assert.ok(zhKeys.length >= 45);
    for (const key of zhKeys) {
      assert.ok(I18N_DICT['zh-CN'][key].trim().length > 0, `empty zh-CN key: ${key}`);
      assert.ok(I18N_DICT.en[key].trim().length > 0, `empty en key: ${key}`);
    }
  });

  it('normalizes and detects initial locale cleanly with fallback to zh-CN', () => {
    assert.equal(normalizeLocale('en-US'), 'en');
    assert.equal(normalizeLocale('EN'), 'en');
    assert.equal(normalizeLocale('zh-CN'), 'zh-CN');
    assert.equal(normalizeLocale('ja-JP'), 'zh-CN');
    assert.equal(detectInitialLocale({ stored: 'en', navigatorLang: 'zh-CN' }), 'en');
    assert.equal(detectInitialLocale({ stored: '', navigatorLang: 'en-GB' }), 'en');
    assert.equal(detectInitialLocale({ stored: '', navigatorLang: 'zh-CN' }), 'zh-CN');
    assert.equal(t('preset.astrolabe', 'en'), 'Astrolabe');
    assert.equal(t('preset.astrolabe', 'zh-CN'), '星象浑天仪');
    assert.equal(t('unknown.key', 'en'), 'unknown.key');
  });

  it('applies bilingual labels onto mock player and website documents cleanly', () => {
    const elements = new Map([
      ['searchInput', { placeholder: '' }],
      ['btnZenMode', { textContent: '' }],
      ['btnLocaleToggle', { textContent: '', title: '' }],
      ['btnBurstNow', { textContent: '' }],
      ['navBringHomeBtn', { textContent: '' }],
      ['btnWebLocale', { textContent: '' }],
    ]);
    const mockDoc = {
      documentElement: { lang: 'zh-CN' },
      getElementById: (id) => elements.get(id) || null,
      querySelector: (sel) => {
        if (sel === '#navBringHomeBtn') return elements.get('navBringHomeBtn');
        if (sel === '#btnWebLocale') return elements.get('btnWebLocale');
        return null;
      },
      querySelectorAll: () => [],
      createTextNode: (txt) => txt,
    };

    applyPlayerI18n(mockDoc, 'en');
    assert.equal(mockDoc.documentElement.lang, 'en');
    assert.equal(elements.get('btnZenMode').textContent, 'Zen');
    assert.equal(elements.get('btnLocaleToggle').textContent, '中文');
    assert.match(elements.get('searchInput').placeholder, /Search All/);

    applyWebsiteI18n(mockDoc, 'en');
    assert.equal(elements.get('navBringHomeBtn').textContent, 'Get Aether Pulse');
    assert.equal(elements.get('btnWebLocale').textContent, '中文');
  });
});
