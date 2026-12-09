---
name: dub-translate
description: Rules for translating lecture segments into a spoken dub script (Vietnamese by default) — accuracy, natural spoken style, length vs. mouth timing, names and terms, ASR noise. Use when writing or revising langs/<code>/segments.json.
---

# Translating segments for dubbing

The `text` of a segment is **read aloud by TTS** and shown as the main subtitle. Write for the ear.

## Meaning and style
- Accurate first: keep the argument, numbers, dates, hedges ("I think", "maybe") and the speaker's jokes/irony.
- Natural spoken Vietnamese of a lively lecturer — not TV news, not an audiobook. Short clauses, direct address.
- Speaker = "tôi"; audience = "các bạn" / inclusive "chúng ta". Never "em", "anh", "mình" for the lecturer.
- Rhetorical questions stay questions ("Vì sao vậy?"). Keep emphasis words ("thực ra", "chính là", "rất").
- Drop pure fillers ("uh", "you know", repeated starts). A segment that is only filler ("Okay?") gets empty `text`.
- Fix ASR noise from context (misheard names/terms) — also add the pattern to `fixes.json`.

## Length = timing (most important for lip/mouth sync)
- Vietnamese TTS speaks fast: a literal translation lasts only ~60–65 % of the English. The dub then ends while the
  speaker's mouth is still moving. Aim for **≈ 85–100 % of the original duration**:
  roughly **4.5–5 Vietnamese syllables per second** of the segment's `end − start`.
- Too short → add natural connectives/rephrase fuller (không độn chữ vô nghĩa). Too long → condense.
- After `pnpm dub tts`, lines needing tempo > 1.15 are too long; lines whose clip is < 70 % of the slot are too short.
- Split long segments at the speaker's real pauses (look at `words.json` gaps > 0.5 s) so each line starts with the mouth.

## Names and terms (glossary rule)
- If a term/name has an **established form in the target language, use only that form** — no English in parentheses
  (TTS reads it; the term card shows the original). Examples (vi): Cách mạng Pháp, Chiến tranh thế giới thứ hai
  (or "Thế chiến thứ hai" when short on time), Liên Xô, Liên Hợp Quốc, Cách mạng Văn hóa, Cách mạng Tháng Mười,
  Tuyên ngôn Cộng sản, Tư bản luận, Ngân hàng Anh, Hồng quân, Khủng bố Đỏ, giai cấp vô sản / tư sản, phép biện chứng,
  giới tinh hoa, lý thuyết trò chơi, Mao Trạch Đông, Tưởng Giới Thạch, Chu Nguyên Chương, Sa hoàng, Phố Wall.
- Keep in Latin script only what Vietnamese readers actually use: Marx, Engels, Lenin, Napoleon, Hollywood,
  Romanov, Bolshevik, modern people's names. Don't invent phonetic spellings (no "Ăng-ghen" style unless very common).
- Use one form consistently across the video; record it in `terms.json` `matchTarget`.
- Numbers: write as digits for years/dates ("năm 1848"), words where TTS might misread (ranges "1914–1918" → "1914 đến 1918").

## Voice-neutral extras (see `.claude/docs/voice-data.md`)
- `say`: only when the spoken form differs from the subtitle (numbers, ranges, abbreviations, tricky names).
- `delivery`: 0–2 cues from the fixed list where the speaker clearly changes tone (question, irony, joke, emphasis).
  Never write `[tags]` into `text`; TTS adds them from `delivery` when the provider supports them.
- Recurring pronunciations → `lexicon.json` instead of repeating `say` on every line.

## Checklist before TTS
- No English term left that has a common Vietnamese form (grep the glossary's `original`s).
- Pronouns consistent, names consistent with `terms.json`.
- No parentheses or slashes meant for readers only, no `[tags]` in `text`.
