---
name: dub-voice
description: Phase 2 — choosing and generating dub voices on request (lively speaker, not TV/audiobook, matching the original speaker's energy and mouth timing) with ElevenLabs or free providers, from the voice-neutral phase-1 data. Use when the user asks for a voice for a video/playlist, picking a voice, creating voices/<id>.json, or running pnpm dub tts.
---

# Dub voices (phase 2 — only on request)

Input is the phase-1 data (`.claude/docs/voice-data.md`): `video.json.speaker`, `lang.json.voiceBrief`, segment timing,
`say`, `delivery`, `lexicon.json`. Start from the `voiceBrief` — it is the prompt for voice search/design/cloning.
Before a paid run, tell the user the character count (`python3 -c` over `say ?? text`) and the provider's cost; get an OK
for anything beyond a few sample lines. Playlists: same voice id across all videos so viewers keep one voice.

A language can have several voices (`langs/<code>/voices/<id>.json`); the viewer picks one, `lang.json.defaultVoice`
is the default. Clips are generated per segment and placed at the segment start (`lib/fit.ts`), sped up ≤ 1.3×
if they would run into the next line.

## Picking a voice
- Match the original speaker: gender, age range, energy, pace. Lecturers are conversational and emphatic —
  **avoid voices labelled narration/news/audiobook/meditation**; prefer "conversational", "expressive", "storytelling
  with energy", "social media".
- Shortlist 3–5: `pnpm dub voices --lang vi --search "<keyword>"`. Sample each on the same 3 lines from this video
  (a question, an emphatic claim, a joke/irony): `pnpm dub sample elevenlabs <voiceId> "…" --model eleven_v3`.
  Show the samples to the user (send_file) before generating a full track — a full hour is ~40–60k characters.
- Prefer the strongest model that supports the language: `eleven_v3` (and newer v4 when available) for vi.
  `eleven_multilingual_v2` rejects `language_code: vi`. Voice Design / cloning need extra key permissions; cloning
  someone's real voice needs their consent.
- Free default: VieNeu-TTS v3 Turbo (`provider: "vieneu"`, `voiceRef` = preset name, e.g. `"Hải Đăng"` (male, Bắc,
  natural; fits slots best) or `"Adam bựa"` (livelier, ~8% longer); settings `{"temperature":0.8}`). Offline on CPU,
  Apache-2.0, ~2–3× slower than realtime here → run `pnpm dub tts` with nohup in the background (cache keeps progress if
  it dies). Needs `VIENEU_PYTHON` (default `~/dubwork/tts/vieneu-venv/bin/python`, `pip install vieneu`). Delivery:
  only `laughing` → `[cười]`, `sad` → `[thở dài]`.
- Other free: Edge neural voices (`provider: "edge"`, e.g. `vi-VN-NamMinhNeural`; flaky from some IPs, retries built
  in; settings like `{"rate":"+8%"}`), Piper offline models (`provider: "piper"`, `voiceRef` = .onnx path). Flatter
  delivery — label them clearly in `name`.

## Voice file
```json
{"id":"trung-caha","name":"Trung Caha (ElevenLabs v3)","provider":"elevenlabs","voiceRef":"ueSxRO0nLF1bj93J2hVt",
 "model":"eleven_v3","settings":{"stability":0.5,"similarity_boost":0.75},"gain":1,"notes":"…","clips":[]}
```
- `stability` 0.3–0.5 = more expressive (v3 "Creative/Natural"); higher = flatter, TV-like. `style`/`speed` optional.
- Changing `voiceRef`, `model`, `settings` or a line's text changes its hash → that clip is regenerated. For an
  experiment, make a **new voice id** rather than editing the existing one.
- `gain` balances loudness between voices in the player (1 = as generated).

## Generating
- `pnpm dub tts <slug> <lang> <voiceId>` (cached; only new/changed lines hit the API). `--ids 3,7` limits API calls to
  those segments; `--force --ids …` re-rolls a bad take.
- Read the summary: `N sped up (max X)`. Max 1.3 = some line overruns → shorten that line (dub-translate).
  Clips far shorter than their slot → the dub finishes while the mouth still moves → write fuller lines.
- Listen to a few clips (questions, emphasis, names). Mispronounced names: respell phonetically in that line only.
- Expressiveness: comes from segment `delivery` cues (mapped to v3/v4 audio tags automatically) and punctuation
  (`…`, `—`, `!`, `?`). Re-roll flat takes with `--force --ids`.
- Clips are encoded mono 64 kb/s mp3 into `public/media/…`; old unused files are removed automatically.

## Rendering in CI (free VieNeu voices)
- Add `"render": "ci"` to a voice file with `provider: "vieneu"` (other providers are refused: CI never runs paid TTS).
  On every push that touches `content/videos/**`, `.github/workflows/dub-render.yml` runs `pnpm dub ci-plan`, then one
  job per marked voice runs `pnpm dub tts <slug> <lang> <voice> --changed` and commits the clips + voice json back to the
  same branch (on `main` it then starts the Pages deploy). `--changed` = lines whose committed clip is missing or stale.
- Marking an existing voice renders nothing by itself; only new/edited lines do. A brand-new marked voice renders every
  line: ~2–3× the lecture length, max ~5.5 h per job (re-run a timed-out job — saved raw takes let it resume).
- Check locally what CI would do: `pnpm dub ci-plan`. Manual run: Actions → Render dub voices → Run workflow.
