"""Renders THERMAL-9's interface sounds from scratch (numpy + ffmpeg). No recordings or sample packs are used,
so nothing here needs a licence.

    python3 tools/ui-sounds/make.py            # the set in the game -> public/assets/sounds/ui/
    python3 tools/ui-sounds/make.py glass DIR  # the brighter alternative, for comparing by ear

Every sound is built from the same four parts, so the set belongs together: a tick (filtered noise, 1-4 ms),
a body (sine that drops in pitch, the "weight" of the key), a few short-lived resonances, and air (soft noise).
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
rng = np.random.default_rng(9)
TAU = 2 * np.pi


def buf(sec):
    return np.zeros(int(SR * sec))


def add(dst, src, at=0.0, amp=1.0):
    i = int(at * SR)
    n = min(len(src), len(dst) - i)
    dst[i : i + n] += src[:n] * amp
    return dst


def band(x, lo, hi, order=2):
    """zero-phase band filter with gentle slopes"""
    n = len(x) + 4096
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1e-3)
    g = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[: len(x)]


def attack(x, sec):
    n = max(2, int(sec * SR))
    x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def tick(lo, hi, decay, sec=0.03):
    t = np.arange(int(SR * sec)) / SR
    x = band(rng.standard_normal(len(t)), lo, hi) * np.exp(-t / decay)
    return attack(x / np.abs(x).max(), 0.0003)


def body(f0, f1, drop, decay, sec=None):
    t = np.arange(int(SR * (sec or decay * 7))) / SR
    f = f1 + (f0 - f1) * np.exp(-t / drop)
    return attack(np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / decay), 0.0008)


def ring(modes, sec, soft=0.001):
    """resonances: (Hz, decay s, level)"""
    t = np.arange(int(SR * sec)) / SR
    x = sum(a * np.sin(TAU * f * t + i) * np.exp(-t / d) for i, (f, d, a) in enumerate(modes))
    return attack(x, soft)


def air(lo, hi, rise, fall, sec):
    t = np.arange(int(SR * sec)) / SR
    env = np.where(t < rise, (t / rise) ** 2, np.exp(-(t - rise) / fall))
    x = band(rng.standard_normal(len(t)), lo, hi)
    return x / np.abs(x).max() * env


def tone(f, sec, rise, fall, bright=0.3):
    """soft, slightly wide note: two detuned voices, upper partials die first. Stereo."""
    t = np.arange(int(SR * sec)) / SR
    out = []
    for cents in (-4, 4):
        ff = f * 2 ** (cents / 1200)
        x = sum(bright ** (k - 1) / k * np.sin(TAU * ff * k * t) * np.exp(-t * (k - 1) / fall) for k in range(1, 7))
        out.append(x * np.where(t < rise, np.sin(t / rise * np.pi / 2) ** 2, np.exp(-np.maximum(0, t - rise) / fall)))
    return np.array(out)


def room(x, sec, wet, dark=5000):
    """dry sound + short stereo space"""
    x = np.atleast_2d(x)
    if len(x) == 1:
        x = np.repeat(x, 2, 0)
    t = np.arange(int(SR * sec)) / SR
    n = x.shape[1] + len(t)
    out = np.zeros((2, x.shape[1]))
    for c in range(2):
        ir = band(rng.standard_normal(len(t)), 250, dark) * np.exp(-t / (sec / 5))
        ir[: int(0.008 * SR)] = 0
        ir /= np.sqrt((ir**2).sum())
        out[c] = x[c] + wet * np.fft.irfft(np.fft.rfft(x[c], n) * np.fft.rfft(ir, n), n)[: x.shape[1]]
    return out


def mix(sec, *parts):
    """stereo mix of (sound, start, level)"""
    out = np.zeros((2, int(SR * sec)))
    for snd, at, amp in parts:
        s = np.atleast_2d(snd)
        for c in range(2):
            add(out[c], s[c % len(s)], at, amp)
    return out


# ---------------------------------------------------------------- buttons (mono, short)

def buttons(glass):
    s = {}
    # resonances of the key: a damped polymer key, or a thin glass plate
    def key(f, sec=0.08, level=1.0):
        m = [(f * r, d, a * level) for r, d, a in (
            ((1, 0.022, 0.5), (2.76, 0.014, 0.32), (5.4, 0.007, 0.16)) if glass else ((1, 0.011, 0.45), (2.31, 0.006, 0.18))
        )]
        return ring(m, sec)
    base = 1480 if glass else 880
    hi = 9000 if glass else 5200

    for i, k in enumerate((1.0, 1.07), 1):
        x = buf(0.045)
        add(x, body(420 * k, 260 * k, 0.004, 0.006), 0, 0.7)
        add(x, tick(1500, hi * 0.7, 0.0015), 0, 0.35)
        s[f'press_{i}'] = x
    for i, k in enumerate((1.0, 1.05, 0.95), 1):
        x = buf(0.11)
        add(x, body(470 * k, 230 * k, 0.006, 0.013), 0, 0.5 if glass else 0.75)
        add(x, tick(1800, hi, 0.0025), 0, 0.6)
        add(x, key(base * k), 0.001, 0.9)
        s[f'tap_{i}'] = x
    for i, k in enumerate((1.0, 1.06), 1):
        x = buf(0.08)
        add(x, body(560 * k, 330 * k, 0.004, 0.009), 0, 0.6)
        add(x, tick(2500, hi * 1.2, 0.0014), 0, 0.45)
        add(x, key(base * 1.5 * k), 0.001, 0.6)
        s[f'tab_{i}'] = x

    # confirm: press, then a heavier latch, then air letting go
    x = buf(0.42)
    add(x, tick(1800, hi, 0.002), 0, 0.4)
    add(x, body(300, 190, 0.005, 0.012), 0, 0.5)
    add(x, body(290, 112, 0.014, 0.036), 0.052, 0.85)
    add(x, tick(1200, hi, 0.004), 0.052, 0.7)
    add(x, key(base * 0.75, 0.15), 0.053, 1.0)
    add(x, ring([(293.7, 0.08, 0.26), (440, 0.07, 0.24), (880, 0.05, 0.08)] + ([(1174.7, 0.09, 0.16)] if glass else []), 0.36, 0.006), 0.054, 1.0)
    add(x, air(2500, 9000, 0.03, 0.06, 0.36), 0.055, 0.2)
    s['go'] = x

    # back: the same key heard from behind, falling
    x = buf(0.15)
    add(x, body(400, 175, 0.018, 0.02), 0, 0.8)
    add(x, tick(900, hi * 0.5, 0.0025), 0, 0.4)
    add(x, key(base * 0.68), 0.001, 0.8)
    s['back'] = x

    # locked: two damped thuds, the second lower
    x = buf(0.26)
    for at, f, a in ((0, 215, 0.85), (0.092, 180, 1.0)):
        add(x, body(f * 1.35, f, 0.008, 0.026), at, a)
        add(x, ring([(f * 2.02, 0.022, 0.5), (f * 3.1, 0.016, 0.35)], 0.12), at, a)
        add(x, tick(300, 1500, 0.004), at, 0.35 * a)
    s['deny'] = band(x, 60, 1800)

    x = buf(0.03)
    add(x, tick(2200, hi, 0.0012), 0, 0.6)
    add(x, body(900, 700, 0.002, 0.003), 0, 0.5)
    s['notch'] = x
    # pointer passing over a button: only a breath of the tab sound
    x = buf(0.05)
    add(x, body(760, 620, 0.004, 0.006), 0, 0.8)
    add(x, tick(1500, 4200, 0.0015), 0, 0.2)
    s['hover'] = attack(x, 0.002)
    return s


# ---------------------------------------------------------------- stingers (stereo)

def stingers(glass):
    s = {}
    D3, A3, D4, E4, A4, D5, E5, A5 = 146.83, 220.0, 293.66, 329.63, 440.0, 587.33, 659.26, 880.0
    b = 0.42 if glass else 0.26
    up = 2 if glass else 1

    # bought / upgraded: latch, then an open fifth settling
    m = mix(1.3,
        (body(220, 90, 0.016, 0.05), 0, 0.55), (tick(1500, 7000, 0.003), 0, 0.35),
        (air(1800, 8000, 0.09, 0.12, 0.6), 0.0, 0.12),
        (tone(D4 * up, 1.1, 0.012, 0.2, b), 0.05, 0.42), (tone(A4 * up, 1.1, 0.012, 0.26, b), 0.13, 0.42),
        (tone(D3, 1.1, 0.03, 0.22, b), 0.05, 0.3))
    s['upgrade'] = room(m, 0.9, 0.28)

    # big reward: deeper hit, the fifth opens into a wide chord with some shimmer
    m = mix(2.4,
        (air(900, 7000, 0.09, 0.05, 0.4), 0.0, 0.22),
        (body(170, 46, 0.03, 0.16), 0.09, 1.0), (tick(900, 7000, 0.005), 0.09, 0.4),
        (tone(D3, 2.0, 0.02, 0.5, b), 0.09, 0.42), (tone(A3, 2.0, 0.02, 0.5, b), 0.09, 0.32),
        (tone(D4 * up, 2.0, 0.015, 0.42, b), 0.09, 0.34), (tone(E4 * up, 1.9, 0.015, 0.42, b), 0.19, 0.32),
        (tone(A4 * up, 1.8, 0.015, 0.5, b), 0.29, 0.36), (tone(D5 if not glass else A5, 1.7, 0.02, 0.45, b), 0.41, 0.2),
        (air(5000, 12000, 0.35, 0.3, 1.6), 0.19, 0.05))
    s['merge'] = room(m, 1.5, 0.4)
    if glass:
        return s

    # a one-of-a-kind gun: steel laid on a table in the dark, air rising as the light goes over it, the slide, the chord
    steel = lambda f, sec=0.9: ring([(f, 0.2, 0.5), (f * 2.76, 0.13, 0.3), (f * 5.4, 0.07, 0.16), (f * 8.9, 0.03, 0.08)], sec, 0.001)
    m = mix(4.4,
        (body(95, 40, 0.05, 0.3), 0.12, 0.9), (steel(410), 0.13, 0.3), (tick(300, 4000, 0.01), 0.12, 0.45),
        (air(400, 5000, 0.62, 0.1, 1.0), 0.75, 0.3), (tone(D3, 3.0, 0.5, 0.9, 0.3), 0.7, 0.3),
        (tick(1400, 9000, 0.006), 1.30, 0.6), (steel(980, 0.4), 1.30, 0.16), (tick(900, 7000, 0.009), 1.44, 0.9), (body(210, 70, 0.02, 0.09), 1.44, 0.8), (steel(640, 0.6), 1.44, 0.24),
        (body(120, 38, 0.05, 0.4), 1.5, 0.9), (tone(D3, 2.8, 0.02, 0.9, b), 1.5, 0.42), (tone(A3, 2.8, 0.02, 0.9, b), 1.5, 0.32),
        (tone(D4, 2.7, 0.03, 0.8, b), 1.52, 0.32), (tone(A4, 2.5, 0.05, 0.8, b), 1.6, 0.2), (tone(D5, 2.4, 0.08, 0.7, b), 1.7, 0.1))
    s['gun'] = room(m, 2.2, 0.5, 4200)

    # the day begins: sub hit and two low swells, the second a semitone tenser, like a distant klaxon through concrete
    def swell(f, sec, rise, fall):
        t = np.arange(int(SR * sec)) / SR
        out = []
        for cents in (-7, 7):
            ff = f * 2 ** (cents / 1200)
            x = np.zeros(len(t))
            env = np.where(t < rise, np.sin(t / rise * np.pi / 2) ** 2, np.exp(-np.maximum(0, t - rise) / fall))
            for k in range(1, 15):  # brass-like: the louder it is, the more partials open up
                x += np.sin(TAU * ff * k * t + k) / k * np.clip(env * 9 - k * 0.55, 0, 1) * env
            out.append(x)
        return np.array(out)
    m = mix(3.0,
        (body(120, 42, 0.05, 0.2), 0, 0.8), (tick(500, 5000, 0.006), 0, 0.35),
        (swell(73.42, 1.2, 0.12, 0.22), 0.02, 0.45), (swell(146.83, 1.2, 0.12, 0.22), 0.02, 0.45), (swell(220.0, 1.2, 0.14, 0.2), 0.02, 0.3),
        (body(120, 42, 0.05, 0.25), 0.72, 0.8), (tick(500, 5000, 0.006), 0.72, 0.35),
        (swell(73.42, 2.2, 0.14, 0.45), 0.74, 0.5), (swell(146.83, 2.2, 0.14, 0.42), 0.74, 0.5), (swell(233.08, 2.2, 0.18, 0.42), 0.74, 0.35),
        (air(600, 4000, 0.6, 0.12, 1.2), 0.05, 0.1))
    s['start'] = room(m, 1.8, 0.45, 3200)

    # lost: one heavy hit, the chord sinks a semitone and goes dark
    def sink(f, sec, fall):
        t = np.arange(int(SR * sec)) / SR
        ff = f * 2 ** (-1 / 12 * np.clip((t - 0.7) / 1.4, 0, 1))
        env = np.minimum(1, t / 0.05) * np.exp(-t / fall)
        return np.array([sum(np.sin(TAU * k * np.cumsum(ff * d) / SR) / k**1.5 * np.exp(-t * (k - 1) * 0.9) for k in range(1, 9)) * env for d in (0.997, 1.003)])
    m = mix(4.6,
        (body(110, 36, 0.07, 0.35), 0, 0.8), (tick(300, 3000, 0.012, 0.09), 0, 0.4),
        (sink(73.42, 4.4, 1.2), 0.03, 0.4), (sink(146.83, 4.4, 1.1), 0.03, 0.42), (sink(220.0, 4.4, 1.0), 0.03, 0.3), (sink(349.23, 4.2, 0.9), 0.06, 0.24),
        (air(200, 1800, 0.05, 0.9, 4.0), 0.02, 0.12))
    s['lost'] = room(m, 2.4, 0.5, 2200)
    return s


def write(path, x):
    x = np.atleast_2d(x)
    x = np.array([band(c, 28, 16000) for c in x])
    n = int(SR * min(0.4, x.shape[1] / SR * 0.3))
    x[:, -n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    x *= 10 ** (-1.5 / 20) / np.abs(x).max()
    pcm = (x.T * 32767).round().astype('<i2').tobytes()
    codec = ['-c:a', 'libmp3lame', '-b:a', '160k'] if path.suffix == '.mp3' else ['-c:a', 'pcm_s16le']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-map_metadata', '-1', *codec, str(path)], input=pcm, check=True)


if __name__ == '__main__':
    glass = len(sys.argv) > 1 and sys.argv[1] == 'glass'
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / 'public/assets/sounds/ui'
    out.mkdir(parents=True, exist_ok=True)
    for name, x in buttons(glass).items():
        write(out / f'key_{name}.wav', x)
    for name, x in stingers(glass).items():
        write(out / f'sting_{name}.mp3', x)
