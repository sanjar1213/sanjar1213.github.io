"""Process the chosen ElevenLabs takes into final dialogue clips + timing plan.

- trims silence, speeds lines up slightly (comedic pace), Bolt -> robot filter, future Ali -> deep + reverb
- packs cues in real time (never overlapping), writes audio/voices/<ID>.wav and audio/env.json
  env.json: {ID: {start, dur, fps, v:[mouth level per frame]}}
"""
import json, os, re, subprocess
import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), '..')
SR = 48000
SPEED = 1.05
TAKES = dict(A01='a', A02='b', A03='b', A04='a', A05='a', A06='a', A07='a', A08='a', A09='b', A10='b', A11='a', A12='b',
             A13='b', A14='a', B01='b', B02='a', B03='a', B04='b', B05='a', B06='a', B07='a', B08='a', B09='b', B10='a', B11='b', F01='b')
MIN_GAP = dict(A05=0.45, A06=0.45, A08=1.35, A09=0.4, A10=0.45, A13=0.35, A07=0.35)
K = 0.8  # min slope real/story between cues
FORCE = dict(F01=113.55)  # real start overrides


def load(path, filt=''):
    af = 'aresample=48000' + (',' + filt if filt else '')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', af, '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def trim(x, db=-42, pad=0.03):
    fr = 480
    n = len(x) // fr
    rms = np.sqrt((x[:n * fr].reshape(n, fr) ** 2).mean(1) + 1e-12)
    on = np.where(20 * np.log10(rms) > db)[0]
    a = max(0, on[0] * fr - int(pad * SR)); b = min(len(x), (on[-1] + 1) * fr + int(pad * SR))
    y = x[a:b].copy()
    f = int(0.01 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y


def robot(x):
    from scipy.signal import butter, sosfilt
    t = np.arange(len(x)) / SR
    ring = x * np.sin(2 * np.pi * 62 * t)
    y = 0.72 * x + 0.38 * ring
    d = int(0.0042 * SR); out = y.copy()
    for i in range(d, len(out)):
        out[i] += 0.42 * out[i - d]
    crushed = np.round(out * 48) / 48
    out = 0.8 * out + 0.2 * crushed
    out = sosfilt(butter(2, 140, 'hp', fs=SR, output='sos'), out)
    out = sosfilt(butter(2, 7000, 'lp', fs=SR, output='sos'), out)
    return out.astype(np.float32)


def write_wav(path, x):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', path], input=x.astype(np.float32).tobytes(), check=True)


def envelope(x, fps=30):
    hop = SR // fps
    n = int(np.ceil(len(x) / hop))
    v = np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
    v = v / (np.percentile(v, 92) + 1e-9)
    v = np.clip((v - 0.12) / 0.88, 0, 1)
    # smooth a bit and add open/close chatter
    v = np.convolve(v, [0.25, 0.5, 0.25], 'same')
    return [round(float(a), 3) for a in v]


def main():
    cues = re.findall(r"id: '(\w+)', who: '(\w+)', t: ([\d.]+)", open(os.path.join(ROOT, 'scene/cues.js')).read())
    os.makedirs(os.path.join(ROOT, 'audio/voices'), exist_ok=True)
    env = {}
    prev_end = 0
    prev_real = prev_st = 0
    warp = [[0, 0]]
    for cid, who, st in cues:
        st = float(st)
        src = os.path.join(ROOT, 'audio/raw', f'{cid}_{TAKES[cid]}.mp3')
        if who == 'bolt':
            x = load(src, f'rubberband=pitch=1.08:tempo={SPEED}')
            x = robot(trim(x))
        elif who == 'future':
            x = load(src, 'rubberband=pitch=0.78:tempo=1.0')
            x = trim(x)
            dry = x.copy()
            x = np.concatenate([x, np.zeros(int(1.4 * SR), np.float32)])
            for dl, g in ((0.06, 0.45), (0.13, 0.32), (0.21, 0.24), (0.34, 0.16), (0.52, 0.1)):
                k = int(dl * SR); x[k:k + len(dry)] += g * dry
        else:
            x = trim(load(src, f'atempo={SPEED}'))
        x = x / (np.abs(x).max() + 1e-9) * 0.89
        dur = len(x) / SR
        gap = MIN_GAP.get(cid, 0.3)
        # delay vs story time may only unwind slowly (keeps animation from being squeezed)
        start = FORCE.get(cid, max(st, prev_end + gap, prev_real + K * (st - prev_st)) if prev_end else st)
        prev_end = start + (dur if who != 'future' else dur - 1.2)
        prev_real, prev_st = start, st
        warp.append([st, round(start, 3)])
        if who == 'future':
            warp.append([117.6, round(prev_end + 0.05, 3)])
        write_wav(os.path.join(ROOT, 'audio/voices', f'{cid}.wav'), x)
        env[cid] = dict(start=round(start, 3), dur=round(dur, 3), fps=30, who=who, v=envelope(x))
        print(f'{cid} {who:6s} story {st:6.2f}  real {start:6.2f}-{start + dur:6.2f}  ({dur:.2f}s)')
    warp.append([120, 120])
    env['_warp'] = warp
    print('warp', warp)
    json.dump(env, open(os.path.join(ROOT, 'audio/env.json'), 'w'))


if __name__ == '__main__':
    main()
