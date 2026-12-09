---
name: dub-board
description: How to redraw what the lecturer writes/shows on screen (whiteboard, slides, maps, quotes) as translated text in the board panel (langs/<code>/board.json). Use when creating or fixing board text for a video.
---

# Board panel: re-expressing on-screen content as text

The panel sits next to the video ("CHỮ TRÊN BẢNG"). It is a **translated, readable redraw** of what is on the board
at that moment — not a transcript of speech and not a summary of the lecture.

## Gathering
- Extract frames (`ffmpeg -i video.mp4 -vf fps=1/5 -q:v 3 f_%05d.jpg`), read them in order, note when writing starts,
  grows, is erased, or a slide/map changes. Use the speech (`source.json`) to decipher handwriting and abbreviations.
- One entry per visible state: `{start, end, lines}`. Boards grow — when the lecturer adds a line, make a new entry that
  repeats the previous lines plus the new one (same wording, same order), so the panel "writes along".
- Start an entry when the item appears (± 1 s), end when erased/changed. No overlaps; gaps are fine (panel shows "—").

## Writing the lines
- Max **8 lines**, max **≈ 34 characters** per line; continuation lines indented with 3 spaces.
- Translate into the target language using the glossary rule: established Vietnamese forms only
  ("giai cấp vô sản", "Cách mạng Pháp", "Tuyên ngôn Cộng sản") — no "english — nghĩa" pairs. If the board shows an
  English keyword that the lecturer is *teaching as a word*, write it as `keyword — nghĩa` (exception, not default).
- Keep the board's structure and symbols: arrows `→ ↓ ↳`, `=`, `✗`/`✓`, numbering `1) 2)`, `+`, `vs`.
  Diagrams become structured lines: `A = B`, `A → B → C`, indented children.
- Abbreviations only if obvious to every reader (TQ, Mỹ, LHQ ok; not "CM", "NH", "TS").
- **Slides / documents / quotes**: title line, then the key points the lecturer uses (≤ 7), shortened but faithful.
  Mark quotes: `Tuyên ngôn (trích):` then the quote condensed.
- **Maps / charts**: a title with place/time, then a legend of what the colours/marks mean and what the lecturer points
  at (`● trung tâm bùng nổ cách mạng`, `○ Vương quốc Anh`).
- **Tables / numbers**: keep the exact figures and units (`17,3 tr (37,6%)`), Vietnamese number formatting.
- Names: same forms as the translation and `terms.json`.
- If nothing meaningful is on the board (lecturer just talking), no entry.

## Check
- `pnpm dub validate` (board sorted), then screenshot a few board moments next to the frame to compare.
