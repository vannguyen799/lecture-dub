# lecture-dub

Static Next.js player for dubbed lectures: the video (YouTube embed or self-hosted file), per-line dub voice clips,
bilingual subtitles, a board-text panel and term cards. **No database** — all content is JSON in `content/`,
edited by agents through this repo; dub audio is static files in `public/media/`.

## Rules

- Content is data: change JSON under `content/` and regenerate audio with the CLI; never hand-edit `clips` in voice files.
- Run `pnpm dub validate` after every content change; it must report 0 errors. Fix warnings unless they are known fillers.
- Paid TTS: `pnpm dub tts` regenerates only changed lines (hash cache in `.cache/tts`). Use `--ids` for targeted runs;
  never `--force` a whole voice without the user's OK.
- Secrets (`ELEVEN_API_KEY`, cookies) live in `.env` only — never commit them or paste them into content.
- Video files are not committed. Self-hosted video goes to R2/elsewhere and is referenced by URL in `video.json`.
- Tests: `pnpm test` (vitest, pure `lib/` helpers) and `pnpm typecheck`; on this VPS run them targeted (`/vt:test`).
- UI changes: build (`pnpm build` → `out/`), screenshot with Playwright, show the user the images.

## Reference

| Topic | File |
|---|---|
| Content model, folder layout, field meanings | `.claude/docs/content-model.md` |
| Player architecture (sync, dub engine, prefs) | `.claude/docs/player.md` |
| Adding a new video end to end | `.claude/skills/dub-new-video/SKILL.md` |
| Translation rules (style, length, names, ASR fixes) | `.claude/skills/dub-translate/SKILL.md` |
| Term glossary cards | `.claude/skills/dub-terms/SKILL.md` |
| Redrawing on-screen/board content as panel text | `.claude/skills/dub-board/SKILL.md` |
| Choosing and generating dub voices | `.claude/skills/dub-voice/SKILL.md` |
| CLI usage | `pnpm dub` (prints help); source in `cli/` |
