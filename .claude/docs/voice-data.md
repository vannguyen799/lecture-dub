# Voice-neutral data (phase 1 output)

Everything a TTS provider — or a human voice actor — needs, without committing to a voice.

| Where | Field | Purpose |
|---|---|---|
| `segments.json` | `start`, `end` | Mouth timing: the original speech span. Dub must fill ~85–100 % of it. |
| | `text` | What the viewer reads (subtitle); spoken unless `say` exists. |
| | `say` | Spoken form when it must differ: numbers/years ("1914–1918" → "1914 đến 1918"), abbreviations ("LHQ" → "Liên Hợp Quốc"), names needing a phonetic hint. Omit when equal to `text`. |
| | `delivery` | 0–2 cues from the fixed vocabulary: `curious questioning emphatic excited serious calm ironic amused laughing dramatic sad angry whisper`. Only where the speaker clearly does it (≈ 1 line in 5). |
| `lexicon.json` | `[{match, say, note?}]` | Pronunciation applied to every line before TTS (whole word). For names/terms recurring across the video. |
| `video.json` | `speaker` | `{name, gender, age, accent, energy, wpm, style}` — the original speaker, language-neutral. `wpm` from `pnpm dub prepare`. `style`: humour, pauses, emphasis habits, teacher/storyteller… |
| `lang.json` | `voiceBrief` | One paragraph in the target language: what a fitting dub voice sounds like — gender, age, timbre, energy, pace, warmth, what to avoid (TV/news/audiobook reading). Usable verbatim as a voice-design prompt. |

How providers use it (`cli/tts.ts`): spoken text = `say ?? text`, then `lexicon`; for ElevenLabs v3/v4 the `delivery`
cues become audio tags (`[curious] …`); VieNeu gets `[cười]` for `laughing` and `[thở dài]` for `sad`; other providers ignore them. The clip hash covers all of it, so editing any of
these fields regenerates only that line.

Never put `[tags]` or reader-only parentheses into `text`.
