"""Full soundtrack for EP01: synthesized SFX + ambience + music (dutar/doira feel) + dialogue.

Everything is authored in STORY time (the animation's clock) and mapped to real time with the
warp stored in audio/env.json, so sounds land on the same frames as the picture.
Output: audio/mix.wav (48 kHz stereo, exactly 120.000 s).
"""
import json, os, subprocess
import numpy as np
from scipy.signal import lfilter, butter, sosfilt

ROOT = os.path.join(os.path.dirname(__file__), '..')
SR = 48000
DUR = 120.0
N = int(DUR * SR)
rng = np.random.default_rng(7)
ENV = json.load(open(os.path.join(ROOT, 'audio/env.json')))
WARP = np.array(ENV['_warp'], float)


def R(story):  # story time -> real seconds
    return float(np.interp(story, WARP[:, 0], WARP[:, 1]))


L = np.zeros(N); Rch = np.zeros(N)  # stereo bus for SFX/ambience
MUS = np.zeros((2, N))
VOX = np.zeros(N)


def put(buf_l, buf_r, x, t_real, gain=1.0, pan=0.0):
    i = int(round(t_real * SR))
    if i >= N: return
    if i < 0: x = x[-i:]; i = 0
    x = x[:N - i] * gain
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf_l[i:i + len(x)] += x * gl * 1.414 / 2 * 1.414
    buf_r[i:i + len(x)] += x * gr * 1.414 / 2 * 1.414


def sfx(x, story_t, gain=1.0, pan=0.0):
    put(L, Rch, x, R(story_t), gain, pan)


def M(*xs):  # sum arrays of different lengths
    out = np.zeros(max(len(x) for x in xs))
    for x in xs: out[:len(x)] += x
    return out


def T(d): return np.arange(int(d * SR)) / SR
def env_exp(d, k): return np.exp(-T(d) * k)
def noise(d): return rng.standard_normal(int(d * SR))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'bp', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'lp', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'hp', fs=SR, output='sos'), x)
def fade(x, a=0.005, b=0.02):
    x = x.copy(); na, nb = int(a * SR), int(b * SR)
    if na: x[:na] *= np.linspace(0, 1, na)
    if nb: x[-nb:] *= np.linspace(1, 0, nb)
    return x
def sweep(d, f0, f1, curve='exp'):
    t = T(d); k = t / d
    f = f0 * (f1 / f0) ** k if curve == 'exp' else f0 + (f1 - f0) * k
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


# ───────── SFX library ─────────
def whoosh(d=0.6, lo=300, hi=3000, rise=True):
    x = noise(d); t = T(d) / d
    e = np.sin(np.pi * t) ** 2 if rise else np.exp(-t * 4)
    return fade(bp(x, lo, hi) * e)


def boom(d=2.5, f=55, crack=1.0):
    t = T(d)
    body = np.sin(2 * np.pi * (f * t - 20 * (1 - np.exp(-t * 8)) / 8)) * np.exp(-t * 2.2)
    rumble = lp(noise(d), 180, 4) * np.exp(-t * 1.4) * 3
    c = hp(noise(d), 1500) * np.exp(-t * 18) * crack
    return fade(body + rumble + c, 0.001, 0.3)


def clang(d=1.2, f=420):
    t = T(d); x = sum(np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * (3 + r * 2)) / (1 + r) for r in (1, 2.76, 5.4, 8.93))
    return fade(x + hp(noise(d), 2000) * np.exp(-t * 40) * 0.5, 0.0005)


def clink(f=2600, d=0.25): return clang(d, f) * 0.5


def glass_break(d=1.2):
    x = np.zeros(int(d * SR))
    for _ in range(26):
        s = clink(rng.uniform(2500, 6500), rng.uniform(0.08, 0.3)) * rng.uniform(0.2, 0.8)
        i = int(rng.uniform(0, 0.35) ** 1.5 * SR); x[i:i + len(s)] += s[:len(x) - i]
    x += hp(noise(d), 3000) * np.exp(-T(d) * 10) * 0.6
    return fade(x, 0.0005)


def splat(d=0.3):
    t = T(d)
    return fade(lp(noise(d), 900) * np.exp(-t * 22) * 2 + np.sin(2 * np.pi * 90 * t) * np.exp(-t * 30), 0.001)


def hiss(d=1.0, amt=1.0): return fade(hp(noise(d), 2500) * amt, 0.05, 0.2)


def servo(d=0.6, f0=300, f1=700):
    s = sweep(d, f0, f1, 'lin'); s = np.sign(s) * 0.3 + s * 0.4
    return fade(bp(s, 200, 3000) * (0.8 + 0.2 * np.sin(2 * np.pi * 37 * T(d))), 0.02, 0.05)


def step_metal(f=180): return clang(0.25, f) * 0.6 + lp(noise(0.25), 400) * env_exp(0.25, 30) * 0.8


def beep(f=1200, d=0.12, sq=False):
    s = np.sin(2 * np.pi * f * T(d))
    if sq: s = np.sign(s) * 0.5
    return fade(s, 0.003, 0.02)


def laser(d=1.8):
    t = T(d); f = 900 + 400 * np.sin(2 * np.pi * 6 * t)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.6 + np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * 0.3
    return fade(s * (0.7 + 0.3 * np.sin(2 * np.pi * 21 * t)), 0.05, 0.1)


def shimmer(d=6.0):
    t = T(d); x = np.zeros(len(t))
    for k, f in enumerate((1318, 1760, 2093, 2637, 3136)):
        x += np.sin(2 * np.pi * f * t + k) * (0.5 + 0.5 * np.sin(2 * np.pi * (0.7 + k * 0.31) * t + k)) / 5
    return fade(x, 0.4, 0.8)


def alarm(d=6.0):
    t = T(d); f = np.where((t * 2.5) % 1 < 0.5, 880, 660)
    s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.25
    return fade(lp(s, 3500), 0.01, 0.1)


def buzz(d=1.6):
    t = T(d); gate = (np.sin(2 * np.pi * 9 * t) > -0.2).astype(float)
    return fade(lp(np.sign(np.sin(2 * np.pi * 150 * t)) * 0.4 + noise(d) * 0.1, 900) * gate, 0.01, 0.05)


def glitch(d=1.6):
    x = np.zeros(int(d * SR)); i = 0
    while i < len(x):
        n = int(rng.uniform(0.02, 0.09) * SR); seg = rng.integers(4)
        tt = np.arange(n) / SR
        s = [np.sign(np.sin(2 * np.pi * rng.uniform(200, 2000) * tt)) * 0.3, noise(n / SR) * 0.25, np.zeros(n), np.sin(2 * np.pi * rng.uniform(800, 3000) * tt) * 0.3][seg]
        x[i:i + n] = s[:len(x) - i]; i += n
    return fade(x)


def powerdown(d=1.6):
    s = sweep(d, 220, 30); t = T(d)
    return fade(np.sign(s) * 0.3 * np.exp(-t * 1.2) + boom(d, 40, 0.2) * 0.6, 0.001, 0.3)


def drone(d, f=55, bright=0.4):
    t = T(d); x = np.zeros(len(t))
    for r, a in ((1, 1), (1.5, 0.5), (2, 0.4), (3.01, 0.2 * bright), (4.02, 0.1 * bright)):
        x += a * np.sin(2 * np.pi * f * r * t + 0.3 * np.sin(2 * np.pi * 0.13 * r * t))
    return x / 2.2


def hit(d=3.0, f=41):
    return fade(boom(d, f, 0.5) * 0.8 + drone(d, f * 2, 1.0) * np.exp(-T(d) * 1.2) * 0.5 + lp(noise(d), 2500) * np.exp(-T(d) * 6) * 0.4, 0.001, 0.4)


def bird(d=0.35):
    t = T(d); f0 = rng.uniform(2500, 4200)
    f = f0 + 900 * np.sin(2 * np.pi * rng.uniform(8, 18) * t)
    return fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) ** 2, 0.005, 0.02)


def ratchet(d=0.7):
    x = np.zeros(int(d * SR)); n = 0
    for k in range(int(d * 28)):
        c = clink(rng.uniform(1600, 2200), 0.04) * 0.6; i = int(k / 28 * SR); x[i:i + len(c)] += c[:len(x) - i]
    return x


def boing(d=0.9):
    t = T(d); f = 180 + 120 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 3)
    return fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3), 0.003)


def typing_blip(): return beep(rng.uniform(1700, 2100), 0.035) * 0.5


# ───────── ambience ─────────
def ambience():
    t_night = R(92.0)
    nb = int(t_night * SR)
    wind = lp(noise(DUR), 500, 2) * 0.06
    wind_l = wind.copy(); wind_r = np.roll(wind, 900)
    mask = np.ones(N); mask[nb:] = np.linspace(1, 0, N - nb) ** 8
    L[:] += wind_l * mask; Rch[:] += wind_r * mask
    # birds by day
    t = 0.5
    while t < t_night - 0.5:
        if not (14.5 < t < 22):  # birds go quiet after the crash
            for k in range(rng.integers(1, 4)):
                put(L, Rch, bird(rng.uniform(0.15, 0.4)), t + k * 0.18, rng.uniform(0.03, 0.08), rng.uniform(-0.8, 0.8))
        t += rng.uniform(1.0, 3.2)
    # crickets at night
    tt = np.arange(N - nb) / SR
    chirp = np.sin(2 * np.pi * 4600 * tt) * (np.sin(2 * np.pi * 28 * tt) > 0.3) * (np.sin(2 * np.pi * 0.9 * tt) > -0.1)
    ramp = np.clip((tt - 0.6) / 2.0, 0, 1)
    L[nb:] += chirp * 0.018 * ramp; Rch[nb:] += np.roll(chirp, 2400) * 0.014 * ramp
    # village distance: faint rooster once, dog bark-like thump
    put(L, Rch, bird(0.6) * 0.5, R(11.5), 0.05, 0.7)


# ───────── events (story time) ─────────
def events():
    sfx(sweep(2.55, 300, 1400) * np.linspace(0.05, 0.4, int(2.55 * SR)) * 0.5, 0.0, 0.5, -0.3)  # falling whistle
    sfx(whoosh(1.2, 500, 5000), 1.45, 0.5, -0.4)
    sfx(boom(2.0, 70, 1.2), 2.62, 0.7, -0.5); sfx(clang(1.5, 310), 2.62, 0.5, -0.5)
    for i, tt in enumerate((2.9, 3.25, 3.5, 3.68, 3.8)): sfx(clang(0.35, 820 - i * 40), tt, 0.25 / (1 + i * 0.3), -0.3)  # tin can
    sfx(whoosh(0.5, 200, 2500), 6.75, 0.5); sfx(hit(2.5, 55), 7.0, 0.6)  # title slam
    sfx(lp(noise(0.5), 1200) * np.sin(np.linspace(0, np.pi, int(0.5 * SR))) * 0.25, 8.7, 0.5, 0.2)  # slurp
    sfx(sweep(1.3, 2400, 500) * np.linspace(0.1, 1, int(1.3 * SR)) * 0.35, 14.15, 0.6, -0.5)  # incoming whistle
    sfx(whoosh(0.9, 150, 4000), 14.6, 0.8, -0.5)
    sfx(boom(4.0, 45, 1.5), 15.42, 1.0, -0.4); sfx(hit(3.5, 36), 15.42, 0.5)
    for k in range(40): sfx(lp(noise(0.05), 2500) * env_exp(0.05, 60), 15.6 + rng.uniform(0, 3.0), rng.uniform(0.05, 0.2), rng.uniform(-0.9, 0.9))  # debris
    sfx(glass_break(), 16.36, 0.55, 0.3); sfx(lp(noise(0.12), 700) * env_exp(0.12, 25), 16.45, 0.5, 0.2)  # phone thud
    for k in range(10): sfx(splat(), rng.uniform(16.2, 18.8), rng.uniform(0.2, 0.45), rng.uniform(-0.9, 0.9))
    sfx(whoosh(0.5, 800, 3000), 20.15, 0.3); sfx(splat(0.4), 20.6, 0.9); sfx(boing(0.6), 20.62, 0.25)
    for k, tt in enumerate(np.arange(22.0, 27.0, 1.1)): sfx(hiss(0.7, 0.5), tt, 0.1 + k * 0.02, -0.5)
    for tt in (23.2, 24.6, 25.7, 26.4): sfx(M(lp(noise(0.08), 600) * env_exp(0.08, 30), clang(0.2, 140) * 0.4), tt, 0.35, -0.5)  # knocks
    sfx(M(boom(1.2, 90, 0.3) * 0.5, hiss(1.8, 0.45)), 27.0, 0.6, -0.5); sfx(clang(1.2, 260), 27.05, 0.4, -0.5)
    sfx(servo(1.2, 250, 650), 28.2, 0.35, -0.4)
    for k, f in enumerate((880, 1320, 1760)): sfx(beep(f, 0.09), 29.15 + k * 0.11, 0.25, -0.4)
    sfx(servo(0.3, 500, 900), 29.5, 0.25, -0.3); sfx(servo(0.3, 900, 500), 29.9, 0.25, -0.3)
    sfx(servo(0.4, 300, 800), 30.4, 0.3, -0.3); sfx(step_metal(150) * 1.5, 30.95, 0.6, -0.2)
    for tt in np.arange(31.2, 32.8, 0.33): sfx(step_metal(rng.uniform(170, 230)), tt, 0.35, -0.1)
    sfx(servo(0.5, 400, 600), 32.95, 0.2)
    sfx(servo(0.3, 600, 400), 35.0, 0.2)
    sfx(laser(1.9), 36.2, 0.3, -0.1)
    sfx(shimmer(6.0), 44.0, 0.35); sfx(sweep(0.6, 400, 1600) * 0.3, 43.9, 0.4)
    sfx(M(clang(0.6, 95), boom(0.8, 60, 0.1) * 0.5), 50.4, 0.5); sfx(clang(0.6, 95), 50.7, 0.35)  # spotlights on
    b4 = R(54.0)  # head spin handled in real time below
    sfx(boing(0.9), 54.6, 0.35)
    for tt in np.arange(57.5, 58.9, 0.35): sfx(step_metal(200), tt, 0.3)
    sfx(servo(0.4, 300, 500), 59.2, 0.25)
    for k in range(6): sfx(beep(1500 + k * 120, 0.06), 60.0 + k * 0.26, 0.15)
    sfx(alarm(6.0), 64.6, 0.18, 0.1); sfx(hit(2.0, 49), 64.5, 0.35)
    sfx(whoosh(0.45, 600, 3500), 70.95, 0.4)
    for tt in np.arange(71.8, 78.6, 0.19): sfx(step_metal(rng.uniform(200, 280)) * 0.7, tt, 0.3, float(np.sin(tt * 3.1)) * 0.7)
    sfx(glitch(1.6) + buzz(1.6) * 0.6, 78.25, 0.35, 0.2)
    sfx(whoosh(0.4, 500, 3000), 79.9, 0.35); sfx(lp(noise(0.15), 1500) * env_exp(0.15, 20) + clink(1800, 0.15), 80.35, 0.5, 0.3)
    for tt in np.arange(80.4, 85.0, 1.2): sfx(buzz(0.5), tt, 0.25, 0.3)
    for k in range(11):  # countdown ticks + heartbeat
        tt = 85.0 + k * 0.7
        sfx(beep(1000 if k < 10 else 600, 0.09, True), tt, 0.25, 0.2)
        sfx(boom(0.35, 55, 0.0) * 0.8, tt + 0.05, 0.35); sfx(boom(0.3, 55, 0.0) * 0.5, tt + 0.27, 0.25)
    sfx(powerdown(1.6), 92.0, 0.8)
    sfx(drone(8.0, 36, 0.3) * np.linspace(0, 1, int(8 * SR)) ** 2, 92.6, 0.4)
    sfx(sweep(1.6, 80, 600) * np.linspace(0, 1, int(1.6 * SR)) * 0.4 + whoosh(1.6, 100, 2000), 93.0, 0.6, -0.1)
    for k in range(24): sfx(typing_blip(), 100.4 + k * 0.045 * 3, 0.5, 0.2)
    sfx(whoosh(1.6, 100, 3500, True), 111.8, 0.7); sfx(boom(2.0, 48, 0.4), 112.05, 0.5)
    sfx(hit(4.0, 33), 113.0, 0.55)
    sfx(drone(4.5, 49, 1.0) * np.linspace(0, 1, int(4.5 * SR)) ** 1.5, 113.4, 0.25)
    sfx(M(hit(1.0, 55) * 0.3, beep(140, 0.6, True) * 0.5, sweep(0.6, 300, 90) * 0.4), 117.75, 0.8)  # red eyes
    sfx(hit(4.0, 41), 118.75, 0.6)  # end card


def head_spin():
    # ratchet over the wrong-way head turn (around the end of B04) – in real time
    c = ENV['B04']; e = c['start'] + c['dur']
    put(L, Rch, ratchet(0.75), e - 0.5, 0.35, 0.0)


def portal_hum():
    a, b = R(94.0), DUR
    t = np.arange(int((b - a) * SR)) / SR
    x = drone(b - a, 73.4, 0.8) * 0.5 + bp(noise(b - a), 300, 900) * 0.08
    x *= np.clip(t / 1.5, 0, 1) * (1 + 0.6 * np.clip((t - (R(112.0) - a)) / 1.4, 0, 1))
    stop = R(118.4) - a; x[int(stop * SR):] *= 0  # hard cut with the picture
    put(L, Rch, x, a, 0.35, -0.1)


# ───────── music ─────────
SCALE = np.array([0, 1, 4, 5, 7, 8, 10, 12, 13, 16])  # D hijaz-like flavour
def midi(n): return 440 * 2 ** ((n - 69) / 12)


def pluck(f, d=1.0, bright=0.6):
    Lp = max(2, int(SR / f)); n = int(d * SR)
    x = np.zeros(n); x[:Lp] = rng.uniform(-1, 1, Lp)
    x[:Lp] = lp(x[:Lp], 2000 + 6000 * bright)
    g = 0.996
    a = np.zeros(Lp + 2); a[0] = 1; a[Lp] = -g / 2; a[Lp + 1] = -g / 2
    y = lfilter([1], a, x)
    return fade(y / (np.abs(y).max() + 1e-9), 0.001, 0.05)


def dum(): t = T(0.4); return np.sin(2 * np.pi * (70 * t + 40 * (1 - np.exp(-t * 30)) / 30)) * np.exp(-t * 9) + lp(noise(0.4), 300) * np.exp(-t * 25) * 0.5
def tak(): t = T(0.15); return bp(noise(0.15), 1500, 6000) * np.exp(-t * 45) * 0.7 + np.sin(2 * np.pi * 900 * t) * np.exp(-t * 40) * 0.2


DUM, TAK = dum(), tak()


def mput(x, t_real, gain, pan=0.0):
    put(MUS[0], MUS[1], x, t_real, gain, pan)


def groove(s0, s1, bpm, pattern, gain, root=50, density=0.7, octave=0, seed=1):
    """doira pattern + dutar-ish melody between story times s0..s1 (placed in real time)."""
    r = np.random.default_rng(seed)
    a, b = R(s0), R(s1); beat = 60 / bpm
    t = a; step = 0; deg = 0
    while t < b - 0.05:
        p = pattern[step % len(pattern)]
        if p == 'D': mput(DUM, t, gain * 0.9)
        if p == 'T': mput(TAK, t, gain * 0.6, 0.3)
        if p == 't': mput(TAK, t, gain * 0.35, -0.3)
        if step % 2 == 0 and r.random() < density:
            deg = int(np.clip(deg + r.choice([-2, -1, -1, 0, 1, 1, 2]), 0, len(SCALE) - 1))
            f = midi(root + 12 + 12 * octave + SCALE[deg])
            mput(pluck(f, 0.9), t, gain * 0.55, -0.2)
            if r.random() < 0.3: mput(pluck(f * 1.5, 0.6), t + beat / 4, gain * 0.25, 0.2)
        if step % 8 == 0: mput(pluck(midi(root), 1.6, 0.3), t, gain * 0.45, 0.0)  # drone string
        t += beat / 2; step += 1


def pad(s0, s1, notes, gain, bright=0.3, swell=True):
    a, b = R(s0), R(s1); d = b - a; t = T(d)
    x = sum(drone(d, midi(n), bright) for n in notes) / len(notes)
    e = np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / 1.0)
    if swell: e *= (0.6 + 0.4 * t / d)
    mput(fade(x * e), a, gain)


def music():
    groove(0.0, 2.55, 96, ['D', '', 't', '', 'T', '', 't', ''], 0.0)  # (silent: hook is SFX-led)
    groove(3.6, 14.2, 100, ['D', '', 't', 'T', '', 't', 'T', ''], 0.55, density=0.6, seed=2)
    pad(15.6, 31.0, [38, 45, 51], 0.32, 0.2)
    groove(31.0, 50.3, 92, ['D', '', '', 't', 'T', '', 't', ''], 0.42, density=0.45, seed=3, octave=0)
    pad(50.3, 54.4, [50, 57, 62, 66], 0.5, 1.0)  # heroic chord
    groove(54.6, 64.4, 104, ['D', 't', '', 'T', '', 't', 'T', 't'], 0.4, density=0.5, seed=4)
    pad(64.4, 71.0, [38, 44, 51], 0.4, 0.6)
    groove(71.0, 78.6, 150, ['D', 't', 'T', 't', 'D', 't', 'T', 'T'], 0.55, density=0.9, seed=5, octave=1)
    pad(78.2, 92.0, [38, 39, 45], 0.35, 0.4)
    pad(93.0, 112.0, [33, 40, 46], 0.38, 0.2)
    pad(112.0, 118.4, [33, 34, 40, 46], 0.5, 0.8)


def voices():
    for cid, e in ENV.items():
        if cid.startswith('_'): continue
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(ROOT, 'audio/voices', f'{cid}.wav'), '-f', 'f64le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float64)
        i = int(e['start'] * SR); x = x[:N - i]
        VOX[i:i + len(x)] += x * (0.95 if e['who'] != 'future' else 1.0)


def main():
    ambience(); events(); head_spin(); portal_hum(); music(); voices()
    # duck music + ambience under dialogue
    v = np.abs(VOX); k = int(0.25 * SR)
    env = np.convolve(v, np.ones(k) / k, 'same'); env = np.clip(env / 0.06, 0, 1)
    duck = 1 - 0.55 * lfilter([0.0005], [1, -0.9995], env)
    duck_sfx = 1 - 0.3 * lfilter([0.0005], [1, -0.9995], env)
    out = np.stack([L * duck_sfx + MUS[0] * duck * 0.9 + VOX, Rch * duck_sfx + MUS[1] * duck * 0.9 + VOX])
    # silence after the cut to black except the end-card hit (already placed)
    cut = int(R(118.4) * SR); hitstart = int(R(118.75) * SR)
    out[:, cut:hitstart] *= np.linspace(1, 0, hitstart - cut) ** 4
    # soft limiter + normalize to -1 dBFS
    out = np.tanh(out / np.percentile(np.abs(out), 99.9) * 0.9)
    out = out / np.abs(out).max() * 10 ** (-1 / 20)
    out = out[:, :N]
    pcm = (out.T * 32767).astype('<i2').tobytes()
    dst = os.path.join(ROOT, 'audio/mix.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', dst], input=pcm, check=True)
    print('wrote', dst, out.shape[1] / SR, 's')


if __name__ == '__main__':
    main()
