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
- Keys: Space/K play, ←/→ 5 s, F fullscreen, M mute original.
