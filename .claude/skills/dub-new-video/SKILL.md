---
name: dub-new-video
description: End-to-end workflow to add a lecture video (or a whole YouTube playlist) to lecture-dub, in two phases — phase 1 analyse/translate (voice-neutral data), phase 2 generate a voice on request. Use when the user gives a video/playlist to dub, asks to process the next video, or asks for a voice.
---

# Adding videos — two phases

**Phase 1 (always): analyse & translate.** Produces voice-neutral data from which *any* voice can be generated later.
**Phase 2 (only when the user asks for a voice):** pick/design a voice and run TTS → `dub-voice`.
Never spend TTS credits in phase 1.

Process playlists **one video at a time**, in the order the user asked (Game Theory: #9 → #29, then #1–#7), and commit each
video when its phase 1 passes validation. Ask the user only for real decisions; list minor choices in the report.

## 0. Ingest
- Playlist: `pnpm dub ingest-playlist <url> --slug <pl> --prefix <pl> [--skip <dupYtId>]` → `content/playlists/<pl>.json`
  + every video ingested (captions only). Single video: `pnpm dub ingest <url> --slug <slug> --lang vi`.
- Needs `YTDLP_BIN`, and `YTDLP_COOKIES` when YouTube bot-blocks the server (it does on the dev VPS).
- The playlist page shows each video's status: *Phụ đề gốc* → *Đã dịch* (phase 1 done) → *Lồng tiếng* (phase 2).

## Phase 1 for one video
1. `pnpm dub prepare <slug>` — downloads a 480p work copy to `~/dubwork/<slug>/` (outside the repo), makes contact
   sheets (3×3 frames, one per 10 s, timestamped) and prints wpm + pause stats. Look at **every** sheet: it is how you
   learn what is on the board/slides and what the speaker does.
2. **ASR fixes** — read `source.json`; put recurring misrecognitions (names, terms) into `fixes.json`, re-run
   `pnpm dub ingest <ytId> --slug <slug>` (only rewrites `source.json` once segments exist), fix `src` in segments too.
3. **Metadata** — `video.json`: Vietnamese `title` with the original in parentheses, 1–2 sentence `description`,
   `i18n.en` = `{ title, description }` in English for the English UI (the original YouTube title and first line of
   its description, which `ingest` puts in `title`/`description` before you translate them), `speaker` profile (see `.claude/docs/voice-data.md`). `lang.json`: `voiceBrief`.
4. **Segments** → `dub-translate`: re-split at real pauses, translate to the syllable budget, add `say` / `delivery`
   where useful, `lexicon.json` for recurring names. Large videos: split by time range across sub-agents with the skill
   as brief, then unify names/terms/pronouns yourself.
5. **Board** `board.json` → `dub-board` (board markup — drawn diagram, not plain lines).
6. **Terms** `terms.json` → `dub-terms`.
7. **Chapters** `chapters.json` — 6–12 chapters `{start, title}` at real topic changes (first at 0), short Vietnamese
   titles (≤ 50 chars).
8. `pnpm dub validate <slug>` → 0 errors, 0 warnings (fillers excepted).
9. Preview: `pnpm build`, serve `out/` with a Range-capable server (`npx http-server out -p 3211`), screenshot desktop +
   phone at moments with board and term cards, show the user. YouTube blocks headless browsers on the VPS → use
   `?video=/test.mp4` with the work copy symlinked into `out/`.
10. Commit the video's content, then `pnpm dub clean <slug>`.

## Phase 2 (on request)
→ `dub-voice`. Works for any finished phase-1 video; several voices per language can coexist.
