import type { LocalizedText, TextVariants } from './types'

// UI strings (site chrome, player controls). Lecture content (subtitles, board, terms) is data in content/, not here.
// Static export: no proxy/locale routes, so the UI language is chosen on the client and saved in localStorage.

export const UI_LANGS = ['en', 'vi'] as const
export type UiLang = (typeof UI_LANGS)[number]
export const DEFAULT_UI_LANG: UiLang = 'en'
export const UI_LANG_NAMES: Record<UiLang, string> = { en: 'English', vi: 'Tiếng Việt' }

/** A plain template, or plural forms picked by `n` (Intl.PluralRules). `{name}` placeholders are filled from vars. */
export type Message = string | { one: string; other: string }
export type Vars = Record<string, string | number>

const en = {
  'site.playlists': 'Playlists',
  'site.singleVideos': 'Single videos',
  'site.lessonsDone': { one: '{n} lesson · {done} translated', other: '{n} lessons · {done} translated' },
  'site.empty': 'No videos yet. See AGENTS.md → adding a new video.',
  'site.uiLanguage': 'Interface language',
  'site.allLessons': 'All lessons',
  'status.ingested': 'Original subtitles',
  'status.translated': 'Translated',
  'status.voiced': 'Dubbed',

  'player.loading': 'Loading video…',
  'player.board': 'On the board',
  'player.terms': 'Terms',
  'player.prev': 'Previous lesson',
  'player.prevTitle': 'Previous: {title}',
  'player.next': 'Next lesson',
  'player.nextTitle': 'Next: {title}',
  'player.play': 'Play',
  'player.pause': 'Pause',
  'player.back10': 'Back 10 seconds',
  'player.fwd10': 'Forward 10 seconds',
  'player.seek': 'Seek bar',
  'player.chapters': 'Chapters',
  'player.settings': 'Settings',
  'player.fullscreen': 'Fullscreen',
  'player.exitFullscreen': 'Exit fullscreen',
  'player.tapForDub': 'Tap to turn on the dub sound',
  'player.volumeLockedDub': 'iPhone/iPad only allows on or off here: unmuted, the original plays at full volume under the dub.',
  'player.dubLanguage': 'Dub language',
  'player.originalDub': 'Original ({lang}), no dub',
  'player.voice': 'Dub voice',
  'player.noVoice': 'None yet — playing original audio',
  'player.dubVolume': 'Dub volume',
  'player.original': 'Original audio',
  'player.originalVolume': 'Original audio volume',
  'player.unmute': 'Unmute',
  'player.mute': 'Mute',
  'player.music': 'Background music',
  'player.musicNone': 'None',
  'player.musicVolume': 'Music volume',
  'player.originalSubs': 'Original subtitles',
  'player.sidePanel': 'Board & terms',
  'player.autoNext': 'Autoplay next lesson',
  'player.source': 'Video source',
  'player.sourceBackup': 'Backup',
  'player.sourceFailed': '{from} failed ({why}) — switched to {to}',
  'player.failLoad': 'could not load',
  'player.failCode': 'code {code}',
  'player.notTranslated': 'Not translated yet — showing original subtitles',
  'player.notVoiced': 'Not dubbed yet',
} satisfies Record<string, Message>

export type MsgKey = keyof typeof en

const vi: Record<MsgKey, Message> = {
  'site.playlists': 'Playlist',
  'site.singleVideos': 'Video lẻ',
  'site.lessonsDone': '{n} bài · {done} đã dịch',
  'site.empty': 'Chưa có video. Xem AGENTS.md → quy trình thêm video mới.',
  'site.uiLanguage': 'Ngôn ngữ giao diện',
  'site.allLessons': 'Tất cả bài giảng',
  'status.ingested': 'Phụ đề gốc',
  'status.translated': 'Đã dịch',
  'status.voiced': 'Lồng tiếng',

  'player.loading': 'Đang tải video…',
  'player.board': 'Trên bảng',
  'player.terms': 'Thuật ngữ',
  'player.prev': 'Bài trước',
  'player.prevTitle': 'Bài trước: {title}',
  'player.next': 'Bài sau',
  'player.nextTitle': 'Bài sau: {title}',
  'player.play': 'Phát',
  'player.pause': 'Tạm dừng',
  'player.back10': 'Lùi 10 giây',
  'player.fwd10': 'Tới 10 giây',
  'player.seek': 'Thanh thời gian',
  'player.chapters': 'Các chương',
  'player.settings': 'Cài đặt',
  'player.fullscreen': 'Toàn màn hình',
  'player.exitFullscreen': 'Thoát toàn màn hình',
  'player.tapForDub': 'Chạm để bật tiếng lồng',
  'player.volumeLockedDub': 'iPhone/iPad chỉ cho bật hoặc tắt: khi bật, tiếng gốc phát to bằng tiếng lồng.',
  'player.dubLanguage': 'Ngôn ngữ lồng tiếng',
  'player.originalDub': 'Gốc ({lang}), không lồng tiếng',
  'player.voice': 'Giọng lồng',
  'player.noVoice': 'Chưa có — đang phát tiếng gốc',
  'player.dubVolume': 'Âm lượng giọng lồng',
  'player.original': 'Tiếng gốc',
  'player.originalVolume': 'Âm lượng tiếng gốc',
  'player.unmute': 'Bật',
  'player.mute': 'Tắt',
  'player.music': 'Nhạc nền',
  'player.musicNone': 'Không',
  'player.musicVolume': 'Âm lượng nhạc nền',
  'player.originalSubs': 'Phụ đề gốc',
  'player.sidePanel': 'Bảng & thuật ngữ',
  'player.autoNext': 'Tự phát bài tiếp',
  'player.source': 'Nguồn video',
  'player.sourceBackup': 'Dự phòng',
  'player.sourceFailed': '{from} lỗi ({why}) — đã chuyển sang {to}',
  'player.failLoad': 'không tải được',
  'player.failCode': 'mã {code}',
  'player.notTranslated': 'Chưa dịch — đang hiện phụ đề gốc',
  'player.notVoiced': 'Chưa lồng tiếng',
}

export const MESSAGES: Record<UiLang, Record<MsgKey, Message>> = { en, vi }

export const isUiLang = (x: unknown): x is UiLang => typeof x === 'string' && (UI_LANGS as readonly string[]).includes(x)

/** Saved value → UI language; anything unknown falls back to the default (English). */
export const parseUiLang = (saved: string | null | undefined): UiLang => (isUiLang(saved) ? saved : DEFAULT_UI_LANG)

export function translate(lang: UiLang, key: MsgKey, vars: Vars = {}): string {
  const msg = MESSAGES[lang][key] ?? MESSAGES[DEFAULT_UI_LANG][key]
  const tpl = typeof msg === 'string' ? msg : msg[new Intl.PluralRules(lang).select(Number(vars.n)) === 'one' ? 'one' : 'other']
  return tpl.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m))
}

/** Title or description for the UI language: `i18n[ui]` when present, else the base text (written in defaultLang). */
export const localize = (base: string | undefined, i18n: TextVariants | undefined, ui: string, field: keyof LocalizedText) =>
  i18n?.[ui]?.[field] ?? base

/** Dub-language value meaning "no dub: original audio and subtitles". */
export const ORIGINAL_DUB = ''

/** A dub language the viewer picked in the player, remembered with the UI language it was picked under. */
export interface DubChoice {
  lang: string
  ui: string
}

/**
 * Dub language to play: the viewer's own pick while the UI stays in the language it was made under, otherwise the
 * UI language when the video has a translation in it, otherwise the original audio.
 */
export function pickDubLang(available: string[], ui: string, chosen?: DubChoice | null): string {
  if (chosen && chosen.ui === ui && (chosen.lang === ORIGINAL_DUB || available.includes(chosen.lang))) return chosen.lang
  return available.includes(ui) ? ui : ORIGINAL_DUB
}

/** A list title without its series prefix ("Game Theory #7: America's Game" → "America's Game"); the list shows the number. */
export function shortTitle(title: string | undefined): string | undefined {
  const m = title?.match(/^[^#:]{1,60}#\s?\d+\s*[:.\-–—]\s*(.+)$/)
  return m ? m[1] : title
}
