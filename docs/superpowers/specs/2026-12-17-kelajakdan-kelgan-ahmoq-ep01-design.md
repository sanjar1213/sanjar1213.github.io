# Kelajakdan kelgan ahmoq — Episode 01 "Kutilmagan mehmon" — design

## Intent
A finished, postable 120 s vertical (1080×1920, 30 FPS) animated sci‑fi comedy episode for Instagram Reels,
in Uzbek, following the user's 16‑scene storyboard exactly. First of a five‑part series, so Ali, Bolt and the
courtyard must be reusable and look identical every time.

## Approaches considered
1. **Stylized real‑time 3D, built in code (chosen by the user).** Characters, courtyard and effects modelled
   procedurally in three.js, animated on a timeline, rendered frame‑by‑frame in headless Chromium, encoded with
   ffmpeg. Fully consistent characters, every camera move controlled; look is "toy figure" 3D, not Pixar.
2. Prompt pack for an AI video generator (Veo/Kling/Sora). More cinematic, but the user generates it and
   character consistency between clips is weak.
3. 2D motion‑graphic slideshow — rejected: the brief explicitly forbids static slideshow scenes.

## Goals
- All 16 scenes at the storyboard's timecodes; the exact Uzbek lines; real camera motion in every shot.
- Ali: short black hair, brown eyes, white T‑shirt, black trousers, white sneakers. Bolt: ~120 cm silver robot,
  big blue LED eyes, antenna, short arms, glowing blue chest reactor. One model each, reused in every shot.
- Uzbek courtyard: supa/tapchan seating, trees, garden with tomatoes, choynak + piyolalar, smartphone, warm afternoon.
- Audio: Ali and Bolt voiced in Uzbek (ElevenLabs), Bolt run through a robotic filter; synthesized SFX, music bed,
  ambience. Future‑Ali voice = Ali's voice, deeper with reverb.
- On‑screen text only where the storyboard asks: title card, phone countdown "00:10", phone message,
  "2-QISMDA DAVOM ETADI...". No subtitles, no watermark.

## Non‑goals
Photoreal or Pixar‑grade rendering; lip‑sync phonemes (mouth flaps driven by the voice track's loudness instead).

## Constraints
No GPU/Blender: software WebGL (~0.3 s/frame measured, ≈20–40 min per full render). Network allows npm,
ElevenLabs connector, *.googleapis.com.

## Builder's calls
Voices: Ali = "Akmal – Reels & Shorts" (young, uz); Bolt = a second uz male voice + robot filter.
Title card overlays the first seconds of Scene 01 so the 120 s stays exact.
Project lives in `kelajakdan-kelgan-ahmoq/ep01/` in this repo; the MP4 is delivered to the user.
