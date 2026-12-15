'use client'
import { UI_LANGS, UI_LANG_NAMES } from '@/lib/i18n'
import { setUiLang, useT, useUiLang } from './useT'

export default function LangSwitch() {
  const lang = useUiLang()
  const t = useT()
  return (
    <div className="lang-switch" role="group" aria-label={t('site.uiLanguage')}>
      {UI_LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} title={UI_LANG_NAMES[l]} onClick={() => setUiLang(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
