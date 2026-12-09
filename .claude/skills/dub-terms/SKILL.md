---
name: dub-terms
description: How to build the term glossary (langs/<code>/terms.json) shown as cards beside the video every time a term is mentioned, in the original or the translation. Use when adding/editing terms or when a card shows at the wrong time.
---

# Term cards

A card appears **each time** the term is mentioned — matched in the translated segments (at the dub clip time) and in
the original cues — and stays 12 s (repeat mentions extend it). Max two cards at once, newest on top.

## What deserves a card
- Concepts the audience may not know or that the argument depends on (phép biện chứng, giai cấp tư sản, đầu sỏ…).
- People, organisations, events, books, places that are referenced, not just listed.
- Not: everyday words, things explained in the same sentence anyway, every country name.
- Usually 25–50 terms for a 1-hour lecture.

## Fields
```json
{"id":"french-revolution","label":"Cách mạng Pháp","original":"French Revolution",
 "explain":"Cuộc cách mạng 1789–1799 lật đổ chế độ quân chủ Pháp, lan tư tưởng tự do – bình đẳng ra khắp châu Âu.",
 "matchTarget":["Cách mạng Pháp"],"matchSource":["French Revolution"]}
```
- `id`: ascii kebab-case, unique.
- `label`: the form used in the translation (Vietnamese form when one exists — see `dub-translate`).
  For names kept in Latin script, the name itself.
- `original`: source-language form; shown small after the label when it differs.
- `explain`: 1–2 sentences, ≤ 180 characters, plain language, in the context of *this* lecture; don't start with the
  label ("X: …") — the title already shows it. Add dates/lifespans for people and events.
- `matchTarget` / `matchSource`: phrases matched case-insensitively as **whole words**, longest first. Include every
  variant actually used (singular/plural, short forms: "Thế chiến thứ hai", "Chiến tranh thế giới thứ hai").
  Each phrase must occur somewhere — `pnpm dub validate` warns about terms never mentioned.
- Overlapping terms: "World War I" won't match inside "World War II" (word boundary); for families like
  "biện chứng" vs "biện chứng giả", make both terms and accept that the longer one wins on its own mention.
- Avoid ambiguous short source phrases ("Ma", "capital") — better no source match than false cards.
