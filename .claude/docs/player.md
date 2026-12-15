# Player

- `app/v/[slug]/page.tsx` loads the whole `VideoBundle` at build time (static export) and renders `components/player/Player.tsx`.
- `sources.ts` wraps YouTube IFrame API / `<video>` behind one `MediaSource` interface (time, play/pause/seek, volume, mute).
  The YouTube player runs with `fs:0`; fullscreen is our own (stage element) so panels and subtitles stay visible.
- Clock: one `requestAnimationFrame` loop reads `currentTime`, drives `DubEngine.tick`, background music play/pause and
  React state (`t` updates when it moves ≥ 50 ms).
- `dubEngine.ts`: two `<audio>` slots alternate — the active clip plays, the next one preloads. Drift > 0.3 s → seek.
  Playback rate follows the video.
- Original audio: video volume/mute (default muted 15 %), runs in parallel with the dub.
- Term cards (`lib/timeline.ts`): every mention in the translation (at clip time) or the original cues opens/extends a
  card (`hold` 12 s, merge 20 s); max 2 visible, newest first.
- Preferences (language, voice per language, volumes, music, toggles) persist in `localStorage` (`lecture-dub:prefs`).
- Site UI language (EN | VI in the page header, `lecture-dub:ui-lang`, default en; strings in `lib/i18n.ts`) also picks
  the default dub language (`pickDubLang`): UI vi → vi dub when the video has one, otherwise the original audio with
  original subtitles ("Original (English), no dub"). A dub language picked in settings is kept while the UI language
  stays the one it was picked under; switching the UI language follows the new language again.
- Resume: the position per video is saved in `localStorage` (`lecture-dub:resume`, `lib/resume.ts`) every 3 s when it
  moved and on page hide; on load the player seeks there (back to the start of the spoken line), `?t=` wins. First 10 s
  and last 30 s / 3 % are not kept. YouTube seeks before the first play are held in `sources.ts` and applied on play.
- Controls bar: icons only; settings (language, voice, volumes, music, toggles, source) and chapters open as popups
  from the gear / list icons (close on outside click or Esc). Chapter boundaries are ticks on the seek bar.
- No voice for the language → original audio plays at full volume, settings show "Chưa có"; no translation →
  the original cue is shown as the main subtitle and a "Chưa dịch" badge appears.
- Playlist: `bundle.playlist` (first playlist containing the video) → prev/next buttons, episode list under the
  player, auto-advance on end (`?autoplay=1`, toggle in settings). Pages: `/p/<playlist>/`, `/v/<video>/`.
- Board panel: `Board.tsx` renders the board markup (`lib/board.ts`); unchanged lines keep their React key so only new
  lines animate ("write in").
- Keys: Space/K play, ←/→ 5 s, F fullscreen, M mute original, Esc closes popups.
