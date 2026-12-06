#!/usr/bin/env python3
"""Оригинальная музыка и звуки «Порох и Знамёна».

Всё синтезируется с нуля (numpy): флейты-фифы, медь, лютня, струнные,
полковые барабаны, литавры. Мелодии написаны для игры, ни одна не взята из чужих произведений.

  python3 tools/audio/gen.py out_dir      -> *.wav
  затем ffmpeg кодирует в OGG (см. build.sh)
"""
import math
import os
import sys

import numpy as np

SR = 32000
rng = np.random.default_rng(1648)

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def hz(name):
    n = NOTE[name[0]]
    i = 1
    while i < len(name) and name[i] in '#b':
        n += 1 if name[i] == '#' else -1
        i += 1
    octv = int(name[i:])
    midi = 12 * (octv + 1) + n
    return 440.0 * 2 ** ((midi - 69) / 12)


def midi_of(name):
    return int(round(69 + 12 * math.log2(hz(name) / 440.0)))


def name_of(m):
    names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
    return names[m % 12] + str(m // 12 - 1)


def parse(score):
    """'D5:1 F#5:.5 r:1 | ...' -> [(note|None, beats)]"""
    out = []
    for tok in score.replace('|', ' ').split():
        n, d = tok.split(':')
        out.append((None if n == 'r' else n, float(d)))
    return out


# ------------------------------------------------------------------ фильтры

def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if lo:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4)
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(X * g, len(x))


def env_adsr(n, a, r, sustain_decay=0.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4))
    if sustain_decay:
        e *= np.exp(-t * sustain_decay)
    rn = min(n, int(r * SR))
    if rn > 0:
        e[-rn:] *= np.linspace(1, 0, rn) ** 1.5
    return e


# ------------------------------------------------------------------ инструменты

def fife(f, dur, vel=1.0, vib=True):
    n = int(dur * SR)
    t = np.arange(n) / SR
    v = 1 + (0.0045 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.12) * 6, 0, 1) if vib else 0)
    ph = 2 * np.pi * np.cumsum(f * v) / SR
    s = np.sin(ph) + 0.33 * np.sin(2 * ph + 0.3) + 0.12 * np.sin(3 * ph) + 0.04 * np.sin(4 * ph)
    breath = fft_filter(rng.standard_normal(n), lo=f * 1.5, hi=f * 4) * 0.06
    e = env_adsr(n, 0.025, min(0.07, dur * 0.3), 0.25)
    chiff = np.exp(-t * 60) * 0.4 * fft_filter(rng.standard_normal(n), lo=2000)
    return (s + breath + chiff) * e * vel * 0.32


def brass(f, dur, vel=1.0, bright=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    v = 1 + 0.003 * np.sin(2 * np.pi * 5.0 * t) * np.clip((t - 0.2) * 4, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * v) / SR
    # яркость нарастает при атаке, как у натуральной трубы
    br = np.clip(t / 0.06, 0, 1) * bright
    s = np.zeros(n)
    k = 1
    while k * f < 7000 and k <= 16:
        amp = (1.0 / k) * np.exp(-(k - 1) * (1.15 - 0.5 * br))
        s += amp * np.sin(k * ph)
        k += 1
    e = env_adsr(n, 0.04, min(0.09, dur * 0.3), 0.15)
    return s * e * vel * 0.3


def lute(f, dur, vel=1.0):
    n = int((dur + 0.6) * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for k in range(1, 12):
        if k * f > 9000:
            break
        amp = (1.0 / k ** 1.2) * (1 if k % 5 else 0.3)
        s += amp * np.sin(2 * np.pi * k * f * t * (1 + 0.0004 * k)) * np.exp(-t * (1.8 + 0.9 * k))
    pluck = np.exp(-t * 300) * fft_filter(rng.standard_normal(n), lo=1500) * 0.3
    e = np.minimum(1, t / 0.003)
    return (s + pluck) * e * vel * 0.22


def strings(f, dur, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for det in (-0.004, 0.0, 0.0045):
        v = 1 + det + 0.002 * np.sin(2 * np.pi * (5.2 + det * 200) * t)
        ph = 2 * np.pi * np.cumsum(f * v) / SR + rng.uniform(0, 6)
        for k in range(1, 9):
            s += (1.0 / k) * np.sin(k * ph) * np.exp(-(k - 1) * 0.35)
    e = env_adsr(n, 0.25, min(0.35, dur * 0.4))
    return s * e * vel * 0.07


def snare(vel=1.0, dur=0.25):
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = fft_filter(rng.standard_normal(n), lo=900, hi=7000) * np.exp(-t * 22)
    body = (np.sin(2 * np.pi * 185 * t) + 0.5 * np.sin(2 * np.pi * 330 * t)) * np.exp(-t * 30)
    return (nz * 0.55 + body * 0.45) * vel * 0.55


def bassdrum(vel=1.0, dur=0.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 52 + 60 * np.exp(-t * 25)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
    thump = fft_filter(rng.standard_normal(n), hi=300) * np.exp(-t * 30) * 0.5
    return (s + thump) * vel * 0.8


def timpani(f, vel=1.0, dur=1.4):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for ratio, a, d in ((1, 1, 2.2), (1.5, 0.5, 3), (1.98, 0.35, 4), (2.44, 0.2, 5)):
        s += a * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t * d)
    hit = fft_filter(rng.standard_normal(n), hi=900) * np.exp(-t * 35) * 0.6
    return (s + hit) * vel * 0.55


def cymbal(vel=1.0, dur=2.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = fft_filter(rng.standard_normal(n), lo=4000) * np.exp(-t * 1.8)
    return s * vel * 0.18


def framedrum(vel=1.0):
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 140 * t) * np.exp(-t * 14) + fft_filter(rng.standard_normal(n), lo=200, hi=2000) * np.exp(-t * 25) * 0.4
    return s * vel * 0.35


# ------------------------------------------------------------------ сборка

class Track:
    def __init__(self, seconds):
        self.buf = np.zeros(int(seconds * SR) + SR * 4)

    def add(self, at, sig, gain=1.0, human=0.006):
        i = int((at + rng.uniform(-human, human)) * SR)
        i = max(0, i)
        j = min(len(self.buf), i + len(sig))
        self.buf[i:j] += sig[:j - i] * gain


def reverb(x, wet=0.2, rt=1.4):
    n = int(rt * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t * 6.9 / rt)
    ir = fft_filter(ir, hi=5000)
    ir[:int(0.012 * SR)] = 0
    ir /= np.sqrt(np.sum(ir ** 2))
    L = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(ir, L), L)
    out = np.zeros(L)
    out[:len(x)] = x
    return out + wet * y


def finish(buf, length_s, loop, peak=0.89):
    y = reverb(buf, 0.22)
    n = int(length_s * SR)
    if loop:
        out = y[:n].copy()
        tail = y[n:]
        out[:len(tail)] += tail[:n]  # хвост цикла заходит в начало: шов не слышен
    else:
        # убираем тишину в конце
        out = y
        nz = np.nonzero(np.abs(out) > 1e-3)[0]
        out = out[:nz[-1] + SR // 10] if len(nz) else out
    out = np.tanh(out / np.max(np.abs(out)) * 1.3) / np.tanh(1.3) * peak
    if not loop:
        f = min(len(out), int(0.05 * SR))
        out[-f:] *= np.linspace(1, 0, f)
    return out


CHORDS = {
    'D': ['D', 'F#', 'A'], 'G': ['G', 'B', 'D'], 'A': ['A', 'C#', 'E'], 'A7': ['A', 'C#', 'G'],
    'Em': ['E', 'G', 'B'], 'Bm': ['B', 'D', 'F#'], 'C': ['C', 'E', 'G'],
    'Dm': ['D', 'F', 'A'], 'Gm': ['G', 'Bb', 'D'], 'Bb': ['Bb', 'D', 'F'], 'F': ['F', 'A', 'C'],
    'Am': ['A', 'C', 'E'],
}


def chord_notes(ch, octv):
    return [hz(p + str(octv)) if NOTE[p[0]] >= NOTE[CHORDS[ch][0][0]] else hz(p + str(octv + 1)) for p in CHORDS[ch]]


def third_below(note, scale):
    m = midi_of(note)
    pcs = [NOTE[s[0]] + (1 if '#' in s else -1 if len(s) > 1 and s[1] == 'b' else 0) for s in scale]
    pcs = [p % 12 for p in pcs]
    # ступень вниз на две позиции гаммы
    cand = m - 1
    steps = 0
    while steps < 2:
        if cand % 12 in pcs:
            steps += 1
            if steps == 2:
                break
        cand -= 1
    return name_of(cand)


def play_line(tr, start, beat, notes, inst, gain=1.0, octave=0, legato=0.92, accent_every=None):
    t = start
    for i, (n, d) in enumerate(notes):
        if n is not None:
            f = hz(n) * 2 ** octave
            vel = rng.uniform(0.85, 1.0)
            tr.add(t, inst(f, d * beat * legato, vel), gain)
        t += d * beat
    return t


def total(notes):
    return sum(d for _, d in notes)


# ------------------------------------------------------------------ 1. Марш «Знамёна» (меню)

MARCH_A = parse("""
D5:1 D5:.5 F#5:.5 A5:1 A5:1 | B5:1 A5:.5 G5:.5 F#5:1 D5:1 | E5:1 F#5:.5 G5:.5 A5:1 F#5:1 | E5:2 r:1 A4:1 |
D5:1 D5:.5 F#5:.5 A5:1 D6:1 | C#6:1 B5:.5 A5:.5 B5:1 G5:1 | F#5:1 E5:.5 F#5:.5 G5:.5 F#5:.5 E5:1 | D5:3 r:1
""")
MARCH_A_CH = ['D', 'D', 'G', 'G', 'D', 'D', 'A', 'A', 'D', 'D', 'A', 'G', 'D', 'A', 'D', 'D']
MARCH_B = parse("""
A5:1.5 G5:.5 F#5:1 E5:1 | F#5:1.5 E5:.5 D5:1 C#5:1 | D5:.5 E5:.5 F#5:.5 G5:.5 A5:1 B5:1 | A5:3 r:1 |
B5:1.5 A5:.5 G5:1 B5:1 | A5:1.5 G5:.5 F#5:1 A5:1 | G5:1 E5:1 C#5:1 E5:1 | D5:3 r:1
""")
MARCH_B_CH = ['A', 'A', 'D', 'A', 'D', 'G', 'A', 'A', 'G', 'G', 'D', 'D', 'A', 'A', 'D', 'D']
DMAJ = ['D', 'E', 'F#', 'G', 'A', 'B', 'C#']


SN = 0.42


def march_drums(tr, t0, bars, beat, roll_end=True):
    for b in range(bars):
        tb = t0 + b * 4 * beat
        for k in range(4):
            acc = 1.0 if k in (0, 2) else 0.7
            tr.add(tb + k * beat, snare(acc), SN)
            if k == 1 or k == 3:
                tr.add(tb + (k + 0.5) * beat, snare(0.45), SN)
            # форшлаг-«дробь» перед сильной долей
            if k == 3:
                tr.add(tb + (k + 0.75) * beat, snare(0.35), SN)
                tr.add(tb + (k + 0.875) * beat, snare(0.4), SN)
        tr.add(tb, bassdrum(1.0), 1.0)
        tr.add(tb + 2 * beat, bassdrum(0.8), 1.0)
        if roll_end and b == bars - 1:
            for i in range(16):
                tr.add(tb + 2 * beat + i * beat / 8, snare(0.3 + 0.04 * i), SN)


def march_band(tr, t0, beat, chords, bars):
    """бас «ум-па»: тоника на 1, квинта на 3, аккорды меди на 2 и 4"""
    for b in range(bars):
        for h in range(2):
            ch = chords[b * 2 + h]
            root = CHORDS[ch][0]
            tb = t0 + (b * 4 + h * 2) * beat
            bn = hz(root + '2') if NOTE[root[0]] >= 2 else hz(root + '3')
            tr.add(tb, brass(bn * (1 if h == 0 else 1.5 if NOTE[root[0]] < 5 else 0.75), beat * 0.8, 0.9, 0.6), 0.9)
            for f in chord_notes(ch, 4):
                tr.add(tb + beat, brass(f, beat * 0.45, 0.6, 0.5), 0.35)


def make_march():
    bpm = 112
    beat = 60 / bpm
    form = [('A', 1), ('A', 2), ('B', 1), ('A', 3)]
    bars = 2 + 8 * len(form)
    tr = Track(bars * 4 * beat)
    march_drums(tr, 0, 2, beat)
    t = 2 * 4 * beat
    for sec, var in form:
        mel, ch = (MARCH_A, MARCH_A_CH) if sec == 'A' else (MARCH_B, MARCH_B_CH)
        play_line(tr, t, beat, mel, fife, 1.0)
        play_line(tr, t, beat, mel, fife, 0.6, octave=0, legato=0.9) if var == 3 else None
        if var >= 2 or sec == 'B':
            harm = [(third_below(n, DMAJ) if n else None, d) for n, d in mel]
            play_line(tr, t, beat, harm, fife, 0.6)
        if var == 3 or sec == 'B':
            play_line(tr, t, beat, mel, brass, 0.45, octave=-1)
        march_drums(tr, t, 8, beat, roll_end=(sec == 'A' and var == 3))
        march_band(tr, t, beat, ch, 8)
        if var == 3:
            tr.add(t, cymbal(0.8))
        t += 8 * 4 * beat
    return finish(tr.buf, bars * 4 * beat, loop=True)


# ------------------------------------------------------------------ 2. «Сеча» (бой)

BAT_A = parse("""
D5:1.5 D5:.5 F5:1 A5:1 | G5:1 F5:.5 E5:.5 D5:2 | A4:1 C5:.5 D5:.5 E5:1 F5:1 | E5:3 r:1 |
D5:1.5 D5:.5 F5:1 A5:1 | Bb5:1 A5:.5 G5:.5 A5:2 | F5:1 E5:.5 D5:.5 C#5:1 E5:1 | D5:3 r:1
""")
BAT_A_CH = ['Dm', 'Dm', 'Gm', 'Dm', 'Am', 'Am', 'A', 'A', 'Dm', 'Dm', 'Gm', 'F', 'Dm', 'A', 'Dm', 'Dm']
BAT_B = parse("""
F5:1 F5:.5 G5:.5 A5:1 C6:1 | Bb5:1.5 A5:.5 G5:2 | G5:1 G5:.5 A5:.5 Bb5:1 D6:1 | C6:1.5 Bb5:.5 A5:2 |
Bb5:1 A5:1 G5:1 F5:1 | E5:1 F5:1 G5:2 | A5:1 G5:.5 F5:.5 E5:1 C#5:1 | D5:3 r:1
""")
BAT_B_CH = ['F', 'F', 'Gm', 'Gm', 'Gm', 'Gm', 'F', 'F', 'Gm', 'Dm', 'A', 'A', 'Dm', 'A', 'Dm', 'Dm']


def battle_drums(tr, t0, bars, beat, intensity=1.0):
    for b in range(bars):
        tb = t0 + b * 4 * beat
        for k in range(16):
            acc = 1.0 if k % 4 == 0 else 0.55 if k % 2 == 0 else 0.3
            if k in (14, 15) and b % 2 == 1:
                acc = 0.8
            tr.add(tb + k * beat / 4, snare(acc * intensity, 0.18), SN * 0.8, human=0.003)
        tr.add(tb, bassdrum(1.0), 1.0)
        tr.add(tb + 1.5 * beat, bassdrum(0.6), 1.0)
        tr.add(tb + 2 * beat, bassdrum(0.9), 1.0)


def battle_low(tr, t0, beat, chords, bars):
    for b in range(bars):
        for h in range(2):
            ch = chords[b * 2 + h]
            root = CHORDS[ch][0]
            rf = hz(root + '2')
            if rf > 90:
                rf /= 2
            tb = t0 + (b * 4 + h * 2) * beat
            tr.add(tb, timpani(rf * 2, 0.9), 0.8)
            tr.add(tb + beat, timpani(rf * 2, 0.5), 0.8)
            # ostinato струнных восьмыми
            for i in range(4):
                f = rf * 2 * (1 if i % 2 == 0 else 1.5)
                tr.add(tb + i * beat / 2, strings(f, beat * 0.45, 1.0), 2.2)
            for f in chord_notes(ch, 3):
                tr.add(tb, strings(f, beat * 1.9, 0.8), 1.4)


def make_battle():
    bpm = 138
    beat = 60 / bpm
    form = [('A', 1), ('B', 1), ('A', 2), ('B', 2)]
    bars = 2 + 8 * len(form)
    tr = Track(bars * 4 * beat)
    battle_drums(tr, 0, 2, beat, 0.8)
    for i in range(8):
        tr.add(i * beat, timpani(hz('D3'), 0.5 + i * 0.06), 0.8)
    t = 2 * 4 * beat
    DMIN = ['D', 'E', 'F', 'G', 'A', 'Bb', 'C#']
    for sec, var in form:
        mel, ch = (BAT_A, BAT_A_CH) if sec == 'A' else (BAT_B, BAT_B_CH)
        play_line(tr, t, beat, mel, lambda f, d, v: brass(f, d, v, 1.0), 1.0, octave=-1)
        play_line(tr, t, beat, mel, fife, 0.7 if var == 2 else 0.35)
        if var == 2:
            harm = [(third_below(n, DMIN) if n else None, d) for n, d in mel]
            play_line(tr, t, beat, harm, lambda f, d, v: brass(f, d, v, 0.8), 0.7, octave=-1)
        battle_drums(tr, t, 8, beat)
        battle_low(tr, t, beat, ch, 8)
        tr.add(t, cymbal(1.0))
        t += 8 * 4 * beat
    return finish(tr.buf, bars * 4 * beat, loop=True)


# ------------------------------------------------------------------ 3. «Мирная долина» (стройка, хозяйство)

PEACE = parse("""
G5:2 A5:1 | B5:1.5 A5:.5 G5:1 | A5:2 B5:1 | D5:3 |
E5:2 F#5:1 | G5:1.5 F#5:.5 E5:1 | D5:1 E5:1 F#5:1 | G5:3 |
B5:2 C6:1 | D6:1.5 C6:.5 B5:1 | A5:2 B5:1 | G5:1 E5:2 |
C5:1 E5:1 G5:1 | B5:1.5 A5:.5 G5:1 | F#5:2 A5:1 | G5:3
""")
PEACE_CH = ['G', 'G', 'D', 'D', 'C', 'C', 'D', 'G', 'G', 'G', 'D', 'Em', 'C', 'G', 'D', 'G']


def lute_bar(tr, t0, beat, ch, vel=1.0):
    root = CHORDS[ch][0]
    r = hz(root + '3')
    if r > 180:
        r /= 2
    tones = chord_notes(ch, 4)
    pattern = [r, tones[0] * 0.5 * 1.5 if False else r * 1.5, tones[0], tones[1], tones[0], r * 1.5]
    for i, f in enumerate(pattern):
        tr.add(t0 + i * beat / 2, lute(f, beat * 0.5, vel * (1 if i == 0 else 0.75)), 1.0)


def make_peace():
    bpm = 96
    beat = 60 / bpm
    bars = 4 + 16 * 2 + 2
    tr = Track(bars * 3 * beat)
    t = 0.0
    for b in range(4):
        lute_bar(tr, t, beat, ['G', 'C', 'D', 'G'][b])
        t += 3 * beat
    for rep in range(2):
        play_line(tr, t, beat, PEACE, fife, 0.75 if rep == 0 else 0.6, octave=-1 if rep == 0 else 0)
        if rep == 1:
            GM = ['G', 'A', 'B', 'C', 'D', 'E', 'F#']
            play_line(tr, t, beat, [(third_below(n, GM) if n else None, d) for n, d in PEACE], fife, 0.4)
        for b, ch in enumerate(PEACE_CH):
            tb = t + b * 3 * beat
            lute_bar(tr, tb, beat, ch, 0.9)
            for f in chord_notes(ch, 3):
                tr.add(tb, strings(f, 3 * beat * 0.98, 0.6), 1.0)
            if rep == 1:
                tr.add(tb, framedrum(0.8))
                tr.add(tb + 2 * beat, framedrum(0.4))
        t += 16 * 3 * beat
    for b in range(2):
        lute_bar(tr, t, beat, ['C', 'D'][b])
        t += 3 * beat
    return finish(tr.buf, bars * 3 * beat, loop=True)


# ------------------------------------------------------------------ 4. Победа / поражение

def make_victory():
    beat = 60 / 100
    tr = Track(8)
    for i in range(12):
        tr.add(i * beat / 6, snare(0.3 + i * 0.05))
    t = 2 * beat
    fan = parse("D5:.5 D5:.25 D5:.25 F#5:.5 A5:.5 | D6:1.5 A5:.5 | B5:.5 C#6:.5 D6:2")
    play_line(tr, t, beat, fan, lambda f, d, v: brass(f, d, v, 1.0), 1.0, octave=-1)
    play_line(tr, t, beat, fan, fife, 0.6)
    harm = [(third_below(n, DMAJ) if n else None, d) for n, d in fan]
    play_line(tr, t, beat, harm, brass, 0.6, octave=-1)
    end = t + total(fan) * beat - 2 * beat
    tr.add(end, cymbal(1.0, 3.0))
    tr.add(end, timpani(hz('D2') * 2, 1.0, 2.0))
    tr.add(t, timpani(hz('A2'), 0.8))
    for f in chord_notes('D', 3):
        tr.add(end, strings(f, 2.4, 1.0), 2.0)
    tr.add(end, bassdrum(1.0))
    return finish(tr.buf, 0, loop=False)


def make_defeat():
    beat = 60 / 60
    tr = Track(9)
    for i, v in enumerate([0.9, 0.5, 0.7, 0.4]):
        tr.add(i * beat, bassdrum(v, 1.0))
        tr.add(i * beat, snare(v * 0.4))
    mel = parse("A4:1 G4:.5 F4:.5 E4:1 D4:2")
    play_line(tr, 1 * beat, beat, mel, lambda f, d, v: brass(f, d, v, 0.6), 0.9)
    for f in chord_notes('Dm', 3):
        tr.add(4 * beat, strings(f * 0.5, 3.0, 1.0), 2.0)
    tr.add(4 * beat, timpani(hz('D2'), 0.9, 2.5))
    return finish(tr.buf, 0, loop=False)


# ------------------------------------------------------------------ звуки (эффекты)

def sfx_build(k):
    """удар молотка / топора по бревну"""
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    f = [420, 360, 480][k]
    s = (np.sin(2 * np.pi * f * t) * 0.7 + np.sin(2 * np.pi * f * 2.3 * t) * 0.3) * np.exp(-t * 32)
    s += fft_filter(rng.standard_normal(n), lo=600, hi=4000) * np.exp(-t * 60) * 0.7
    return s


def sfx_chop(k):
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    s = fft_filter(rng.standard_normal(n), lo=300, hi=2500) * np.exp(-t * 35)
    s += np.sin(2 * np.pi * (200 + 30 * k) * t) * np.exp(-t * 20) * 0.6
    return s


def sfx_pick(k):
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for ratio, a in ((1, 1), (2.76, 0.5), (5.4, 0.3)):
        s += a * np.sin(2 * np.pi * (1300 + 150 * k) * ratio * t) * np.exp(-t * (25 + ratio * 10))
    s += fft_filter(rng.standard_normal(n), lo=2000) * np.exp(-t * 80) * 0.6
    return s * 0.7


def sfx_train(k):
    """дробь барабана: новый отряд готов"""
    tr = Track(1.2)
    for i in range(7):
        tr.add(i * 0.045, snare(0.4 + i * 0.06), human=0.002)
    tr.add(0.34, snare(1.0))
    tr.add(0.34, bassdrum(0.8))
    return tr.buf[:int(1.0 * SR)]


def sfx_alarm(k):
    """сигнальный рожок: нас атакуют"""
    tr = Track(1.6)
    tr.add(0.0, brass(hz('A4'), 0.18, 1.0, 1.0), human=0)
    tr.add(0.2, brass(hz('A4'), 0.18, 1.0, 1.0), human=0)
    tr.add(0.4, brass(hz('D5'), 0.6, 1.0, 1.0), human=0)
    return tr.buf[:int(1.2 * SR)]


def sfx_collapse(k):
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    s = fft_filter(rng.standard_normal(n), hi=700) * np.exp(-t * 2.6)
    for i in range(14):
        at = int(rng.uniform(0.05, 1.0) * SR)
        m = min(n - at, int(0.12 * SR))
        tt = np.arange(m) / SR
        s[at:at + m] += fft_filter(rng.standard_normal(m), lo=300, hi=3000) * np.exp(-tt * 40) * rng.uniform(0.3, 0.8)
    return s


def sfx_horse(k):
    """топот кавалерии (короткая серия копыт)"""
    n = int(0.5 * SR)
    s = np.zeros(n)
    for i, at in enumerate([0, 0.09, 0.22, 0.31]):
        m = int(0.08 * SR)
        tt = np.arange(m) / SR
        a = int(at * SR)
        s[a:a + m] += (np.sin(2 * np.pi * (170 + 20 * k) * tt) * np.exp(-tt * 45) + fft_filter(rng.standard_normal(m), lo=400, hi=2500) * np.exp(-tt * 70) * 0.5)
    return s


SFX = {
    'build': (sfx_build, 3), 'chop': (sfx_chop, 2), 'pick': (sfx_pick, 2), 'train': (sfx_train, 1),
    'alarm': (sfx_alarm, 1), 'collapse': (sfx_collapse, 1),
}


def write_wav(path, x):
    import wave
    x = np.clip(x, -1, 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())


def norm(x, peak=0.9):
    return x / np.max(np.abs(x)) * peak


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    only = sys.argv[2:]
    music = {'m_menu': make_march, 'm_battle': make_battle, 'm_peace': make_peace, 'm_win': make_victory, 'm_lose': make_defeat}
    for name, fn in music.items():
        if only and name not in only:
            continue
        x = fn()
        write_wav(os.path.join(out, name + '.wav'), x)
        print(name, round(len(x) / SR, 1), 's')
    for name, (fn, nv) in SFX.items():
        if only and name not in only:
            continue
        for k in range(nv):
            write_wav(os.path.join(out, 's_%s%d.wav' % (name, k)), norm(fn(k)))
