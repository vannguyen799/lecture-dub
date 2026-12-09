---
name: dub-new-video
description: End-to-end workflow to add a new lecture video to lecture-dub — ingest captions, translate, board text, terms, voice, validate, preview. Use when the user gives a new video link to dub or asks to add a language/voice to an existing video.
---

# Add a new video

Work in this order; each step has its own skill with the detailed rules. Ask the user only for real decisions
(target language, voice budget, self-host or YouTube); decide the rest and list the choices in the final report.

1. **Ingest** — `pnpm dub ingest <youtube-url> --slug <kebab-slug> --lang vi`
   - Needs `YTDLP_BIN`, and `YTDLP_COOKIES` when YouTube bot-blocks the server (it does on the dev VPS).
   - Produces `video.json`, `words.json`, `source.json` and seed `langs/<lang>/segments.json` (text empty).
   - Read `source.json`, collect recurring ASR errors (names, foreign terms) into `fixes.json` as `[regex, replacement]`,
     re-run ingest (it only rewrites `source.json` once segments exist). Fix `src` in segments the same way.
   - Set a Vietnamese `title`/`description` in `video.json` (keep the original title in parentheses).
2. **Look at the video** — download it (yt-dlp, same cookies) to a scratch dir *outside the repo*, extract frames every
   ~5–15 s (`ffmpeg -vf fps=1/10`) around board/slide activity. You need them for the board panel and for context.
3. **Translate** `segments.json` → `dub-translate`. Split/merge segments at the speaker's pauses while translating;
   keep ids unique and ascending by start. Large videos: fan out by time range to sub-agents with the skill file as
   brief, then review consistency (names, terms, pronouns) yourself.
4. **Board panel** `board.json` → `dub-board`.
5. **Terms** `terms.json` → `dub-terms`.
6. **Voice** → `dub-voice`: pick/sample, create `voices/<id>.json`, set `lang.json.defaultVoice`, run
   `pnpm dub tts <slug> <lang> <voiceId>`. Check the summary: many sped-up clips or a max tempo at 1.3 means lines
   are too long for their slot — shorten those lines and re-run (only changed lines are regenerated).
7. **Validate** — `pnpm dub validate <slug>` → 0 errors.
8. **Preview** — `pnpm build`, serve `out/` with a Range-capable server (`npx http-server out -p 3211`), screenshot
   desktop + phone at moments with board text and term cards, show them to the user. YouTube blocks headless
   browsers from the VPS: for screenshots use `?video=<local-or-R2-url>` with the downloaded file symlinked into `out/`.
9. **Self-host (optional)** — upload the original mp4 to R2 and add `{type:"url", url}` as a second source. Presigned
   URLs expire (≤ 7 days); prefer a public bucket/custom domain URL for anything committed.
10. Commit content + `public/media` clips (not the video, not `.cache`).
