import { describe, expect, it } from 'vitest'
import { DEFAULT_UI_LANG, localize, MESSAGES, ORIGINAL_DUB, parseUiLang, pickDubLang, shortTitle, translate, UI_LANGS } from '@/lib/i18n'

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

describe('content in the UI language', () => {
  const i18n = { en: { title: 'Game Theory #1: The Dating Game' } }
  it('picks the variant for the UI language, else the base text', () => {
    expect(localize('Trò chơi hẹn hò', i18n, 'en', 'title')).toBe('Game Theory #1: The Dating Game')
    expect(localize('Trò chơi hẹn hò', i18n, 'vi', 'title')).toBe('Trò chơi hẹn hò')
    expect(localize('Mô tả', i18n, 'en', 'description')).toBe('Mô tả')
  })

  it('dubs in the UI language when the video has it, else plays the original', () => {
    expect(pickDubLang(['vi'], 'vi')).toBe('vi')
    expect(pickDubLang(['vi'], 'en')).toBe(ORIGINAL_DUB)
    expect(pickDubLang([], 'vi')).toBe(ORIGINAL_DUB)
  })

  it("keeps the viewer's own pick while the UI language is unchanged", () => {
    expect(pickDubLang(['vi'], 'en', { lang: 'vi', ui: 'en' })).toBe('vi')
    expect(pickDubLang(['vi'], 'vi', { lang: ORIGINAL_DUB, ui: 'vi' })).toBe(ORIGINAL_DUB)
    // switching the UI language follows the new language again
    expect(pickDubLang(['vi'], 'vi', { lang: ORIGINAL_DUB, ui: 'en' })).toBe('vi')
    // a pick that this video doesn't have falls back to the UI rule
    expect(pickDubLang(['vi'], 'en', { lang: 'fr', ui: 'en' })).toBe(ORIGINAL_DUB)
  })
})

describe('shortTitle', () => {
  it('drops a series prefix with a lesson number', () => {
    expect(shortTitle("Game Theory #7: America's Game")).toBe("America's Game")
    expect(shortTitle('Game Theory #7: Trò chơi của nước Mỹ (America’s Game)')).toBe('Trò chơi của nước Mỹ (America’s Game)')
  })
  it('keeps titles without a numbered prefix', () => {
    expect(shortTitle('A lecture: on time')).toBe('A lecture: on time')
    expect(shortTitle(undefined)).toBeUndefined()
  })
})
