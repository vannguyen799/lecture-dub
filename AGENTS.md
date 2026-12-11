# lecture-dub

Static Next.js player for dubbed lectures: the video (YouTube embed or self-hosted file), per-line dub voice clips,
bilingual subtitles, a board-text panel and term cards. **No database** — all content is JSON in `content/`,
edited by agents through this repo; dub audio is static files in `public/media/`.

## Rules

- Content is data: change JSON under `content/` and regenerate audio with the CLI; never hand-edit `clips` in voice files.
- Run `pnpm dub validate` after every content change; it must report 0 errors. Fix warnings unless they are known fillers.
- Two phases: phase 1 (translate/analyse) never calls TTS; phase 2 (voice) only when the user asks.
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
| Player architecture (sync, dub engine, prefs, playlist, popups) | `.claude/docs/player.md` |
| Voice-neutral phase-1 data (`say`, `delivery`, speaker, voice brief, lexicon) | `.claude/docs/voice-data.md` |
| Adding videos / playlists (phase 1 analyse, phase 2 voice) | `.claude/skills/dub-new-video/SKILL.md` |
| Translation rules (style, length, names, ASR fixes) | `.claude/skills/dub-translate/SKILL.md` |
| Term glossary cards | `.claude/skills/dub-terms/SKILL.md` |
| Board panel markup (drawn diagram) from on-screen content | `.claude/skills/dub-board/SKILL.md` |
| Choosing and generating dub voices | `.claude/skills/dub-voice/SKILL.md` |
| CLI usage | `pnpm dub` (prints help); source in `cli/` |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
