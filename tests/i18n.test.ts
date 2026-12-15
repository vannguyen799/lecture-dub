import { describe, expect, it } from 'vitest'
import { DEFAULT_UI_LANG, MESSAGES, parseUiLang, translate, UI_LANGS } from '@/lib/i18n'

describe('i18n', () => {
  it('defaults to English for missing or unknown saved values', () => {
    expect(DEFAULT_UI_LANG).toBe('en')
    expect(parseUiLang(null)).toBe('en')
    expect(parseUiLang('fr')).toBe('en')
    expect(parseUiLang('vi')).toBe('vi')
  })

  it('has every key in every language', () => {
    const keys = Object.keys(MESSAGES.en).sort()
    for (const l of UI_LANGS) expect(Object.keys(MESSAGES[l]).sort()).toEqual(keys)
  })

  it('fills placeholders and picks plural forms', () => {
    expect(translate('en', 'site.lessonsDone', { n: 1, done: 0 })).toBe('1 lesson · 0 translated')
    expect(translate('en', 'site.lessonsDone', { n: 29, done: 7 })).toBe('29 lessons · 7 translated')
    expect(translate('vi', 'site.lessonsDone', { n: 29, done: 7 })).toBe('29 bài · 7 đã dịch')
    expect(translate('vi', 'player.sourceFailed', { from: 'YouTube', why: 'mã 150', to: 'R2' })).toBe(
      'YouTube lỗi (mã 150) — đã chuyển sang R2',
    )
    expect(translate('en', 'player.prevTitle')).toBe('Previous: {title}')
  })
})
