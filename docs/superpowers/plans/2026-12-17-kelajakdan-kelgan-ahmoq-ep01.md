# Kelajakdan kelgan ahmoq EP01 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render a 120.0 s, 1080×1920, 30 FPS MP4 of Episode 01 with Uzbek voices, SFX and music.
**Architecture:** `scene/` (three.js models + timeline) is evaluated deterministically per frame `f` in headless
Chromium; `render.js` pulls JPEG frames from N parallel browsers; `audio/mix.py` builds the soundtrack from
voice clips placed at the timeline's cue times plus synthesized SFX/music; ffmpeg muxes.
**Tech Stack:** three.js 0.170, Playwright Chromium (SwiftShader), Python 3 + numpy, ffmpeg, ElevenLabs TTS.
**Spec:** docs/superpowers/specs/2026-12-17-kelajakdan-kelgan-ahmoq-ep01-design.md

## Global Constraints
- Duration exactly 120.000 s = 3600 frames; 1080×1920; 30 FPS; H.264 + AAC.
- Dialogue lines verbatim from the user's storyboard; Uzbek only; no subtitles/watermarks.
- One `makeAli()` and one `makeBolt()` used for every shot.

## Review Focus
- Voice clip longer than its scene slot → cue table must shift/trim so lines never overlap the next scene.
- Frame determinism: rendering frame f twice gives identical image (no Math.random / Date in scene code).
- Worker crash mid-render → render.js resumes from existing frames.
- Audio clipping after mix → peak normalised to −1 dBFS.
- Mouth flaps follow the actual voice amplitude, not a fixed loop.

### Task 1: Voices
Files: `kelajakdan-kelgan-ahmoq/ep01/audio/lines.json`, `audio/voices/*.wav`, `audio/fx_voice.sh`
- [ ] Generate 26 lines (Ali = Akmal, Bolt = Ahmad Muhammadov, future Ali = Akmal) with eleven_v4.
- [ ] Download, convert to 48 kHz wav, Bolt → robot filter, future voice → pitch down + reverb.
- [ ] Verify: `ffprobe` durations listed in lines.json; each ≤ its scene slot.

### Task 2: Models & world (`scene/characters.js`, `scene/world.js`)
- [ ] `makeAli() -> {root, rig}` and `makeBolt() -> {root, rig}`; courtyard, garden, tapchan, teapot, phone, pod.
- [ ] Verify: turnaround stills of both characters look right.

### Task 3: Timeline (`scene/timeline.js`)
- [ ] `update(t)` drives camera, rigs, FX, HUD for all 16 scenes; mouth from `envelopes.json`.
- [ ] Verify: one still per scene (contact sheet) matches storyboard.

### Task 4: Render & mux (`render.js`, `audio/mix.py`, `build.sh`)
- [ ] 3600 frames, resumable, 3 workers → ffmpeg; SFX/music synth; mix; mux.
- [ ] Verify: ffprobe 120.000 s, 3600 frames; spot-check frames; loudness.
