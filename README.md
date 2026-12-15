# Lecture Dub

Watch lectures with a **dub and bilingual subtitles in your own language**. The video plays as usual, while a dub voice
reads each line in time with the speaker, and a side panel redraws what's on the board in the target language.

Any language can be added: each lecture can carry several translations, and each translation several voices.

**Watch online:** https://vannguyen799.github.io/lecture-dub/

## What's available

**Game Theory** by Prof. Jiang Xueqin (Predictive History): 29 lectures, currently translated and dubbed into
Vietnamese.

## What you get

- **Dub voice:** a voice reads each translated line, timed to the speaker. You can turn the original audio down or
  off, and add background music.
- **Bilingual subtitles:** the translation with the original line under it, in a strip below the video so nothing is
  covered.
- **Board panel:** what the lecturer writes on the board or slides, redrawn in the target language as simple diagrams
  and tables.
- **Term cards:** short explanations that pop up whenever a key term comes up.
- **Chapters and playlists:** jump between sections of a lecture, see which lectures are translated or dubbed, and let
  the next one play on its own.
- **Site language:** switch the interface between English and Vietnamese in the page header. Lecture titles and the
  default dub language follow your choice.
- **Pick up where you left off:** each lecture remembers where you stopped and starts there next time.
- **Works anywhere:** on a phone, in full screen, with your settings remembered in the browser.

Keyboard: `Space` or `K` to play or pause, `←` `→` to skip 5 seconds, `F` for full screen, `M` to mute the original
audio.

## How a lecture gets dubbed

Each lecture goes through two passes, for each target language:

1. **Translate.** The original subtitles are cleaned up, split where the speaker pauses, and translated so each line
   fits the time the speaker takes. The board content, term cards and chapters are written in the same pass. Nothing
   here depends on a particular voice.
2. **Voice.** A voice is picked to suit the speaker, and the dub audio is generated line by line. When a line is
   edited later, only that line is generated again.

All content lives as plain files in this repo; there is no database or backend. The site is a static web page.

## Run it locally

```bash
pnpm install
pnpm dev      # opens on http://localhost:3210
```

For the content tools, data layout and contributor rules, see [`AGENTS.md`](AGENTS.md).

## Copyright

The original videos belong to their authors and play through YouTube's embedded player. This repo only holds the
translations, subtitles, notes and dub audio, made for learning.
