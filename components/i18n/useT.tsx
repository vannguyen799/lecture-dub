'use client'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { DEFAULT_UI_LANG, localize, parseUiLang, shortTitle, translate, type MsgKey, type UiLang, type Vars } from '@/lib/i18n'
import type { LocalizedText, TextVariants } from '@/lib/types'

const KEY = 'lecture-dub:ui-lang'
const listeners = new Set<() => void>()
let fallback: UiLang | null = null // used when localStorage is unavailable

function read(): UiLang {
  try {
    return parseUiLang(localStorage.getItem(KEY))
  } catch {
    return fallback ?? DEFAULT_UI_LANG
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => e.key === KEY && cb() // other tabs
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function setUiLang(lang: UiLang) {
  fallback = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {}
  listeners.forEach((f) => f())
}

/** Static HTML is rendered in the default language; the saved choice applies right after hydration. */
export const useUiLang = () => useSyncExternalStore(subscribe, read, () => DEFAULT_UI_LANG)

export function useT() {
  const lang = useUiLang()
  return useCallback((key: MsgKey, vars?: Vars) => translate(lang, key, vars), [lang])
}

/** Translated text for server components. */
export function T({ k, v }: { k: MsgKey; v?: Vars }) {
  return <>{useT()(k, v)}</>
}

/** Keeps <html lang> in step with the UI language. */
export function HtmlLang() {
  const lang = useUiLang()
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return null
}

/** A video or playlist title/description in the UI language (falls back to the base text). */
export function Loc({ text, i18n, field, short }: { text?: string; i18n?: TextVariants; field: keyof LocalizedText; short?: boolean }) {
  const s = localize(text, i18n, useUiLang(), field)
  return <>{short ? shortTitle(s) : s}</>
}
