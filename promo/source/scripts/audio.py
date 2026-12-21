"""Music + SFX synthesis and final mix for the Рессейлинг promo (48 kHz stereo)."""
import numpy as np, subprocess, json, sys
from scipy import signal

SR = 48000
P0, PD, T_END = 14.05, 5.40, 53.10
F_END = T_END + PD
BANNER_AT = P0 + 0.25
N = int(round(F_END * SR))
W = '/tmp/claude-0/s/256556885447/scratchpad/work/'
UP = '/root/.claude/uploads/a9dd1d6c-45ec-5bd6-92e5-db31a3e9b5ed/'
rng = np.random.default_rng(42)

def F(T):  # voice time -> final time
    return T if T < P0 else T + PD

def load(path, mono=True):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-f', 'f32le', '-ac', '1' if mono else '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).copy()
    return a if mono else a.reshape(-1, 2)

def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))

def adsr(n, a=.005, r=.05):
    e = np.ones(n); ka = max(1, int(a * SR)); kr = max(1, int(r * SR))
    e[:ka] = np.linspace(0, 1, ka); e[-kr:] *= np.linspace(1, 0, kr); return e

def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype='band', fs=SR, output='sos'); return signal.sosfilt(sos, x)
def hp(x, f, order=2):
    sos = signal.butter(order, f, btype='high', fs=SR, output='sos'); return signal.sosfilt(sos, x)
def lp(x, f, order=2):
    sos = signal.butter(order, f, btype='low', fs=SR, output='sos'); return signal.sosfilt(sos, x)

def noise(n): return rng.uniform(-1, 1, n)

def sweep_filter(x, f0, f1, q=4.0, block=256, mode='bp'):
    """time-varying bandpass/lowpass via block-wise SOS with state carry (approx)."""
    out = np.zeros_like(x); n = len(x); zi = None
    for i in range(0, n, block):
        p = i / max(1, n - 1); fc = f0 * (f1 / f0) ** p
        if mode == 'bp':
            lo, hi = fc / (1 + 1 / q), min(fc * (1 + 1 / q), SR / 2 - 100)
            sos = signal.butter(2, [lo, hi], btype='band', fs=SR, output='sos')
        else:
            sos = signal.butter(2, min(fc, SR / 2 - 100), btype='low', fs=SR, output='sos')
        if zi is None or zi.shape[0] != sos.shape[0]: zi = np.zeros((sos.shape[0], 2))
        out[i:i + block], zi = signal.sosfilt(sos, x[i:i + block], zi=zi)
    return out

def reverb_ir(sec=1.6, decay=.45, seed=1):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR
    L = r.normal(0, 1, n) * np.exp(-t / decay); R = r.normal(0, 1, n) * np.exp(-t / decay)
    L = lp(L, 6000); R = lp(R, 6000); L[:int(.01 * SR)] = 0; R[:int(.01 * SR)] = 0
    return L / np.sqrt((L ** 2).sum()), R / np.sqrt((R ** 2).sum())
IRL, IRR = reverb_ir()
def reverb(x, wet=.25):
    L = signal.fftconvolve(x, IRL)[:len(x)]; R = signal.fftconvolve(x, IRR)[:len(x)]
    return np.stack([x + wet * L, x + wet * R], 1)

def pan(x, p):  # p -1..1
    a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1)

def add(buf, x, t, gain=1.0):
    i = int(round(t * SR))
    if x.ndim == 1: x = np.stack([x, x], 1)
    if i < 0: x = x[-i:]; i = 0
    j = min(len(buf), i + len(x))
    if j > i: buf[i:j] += x[:j - i] * gain

# ---------------- instruments ----------------
def kick(vel=1.0):
    n = int(.45 * SR); t = np.arange(n) / SR
    f = 45 + 110 * np.exp(-t / .03); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t / .16) + .3 * noise(n) * np.exp(-t / .004)
    return np.tanh(1.6 * x) * vel

def b808(freq, dur, vel=1.0, glide_from=None):
    n = int(dur * SR); t = np.arange(n) / SR
    f = np.full(n, freq) if glide_from is None else freq + (glide_from - freq) * np.exp(-t / .05)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + .25 * np.sin(2 * ph)
    e = np.exp(-t / (dur * .7)); e[:int(.004 * SR)] *= np.linspace(0, 1, int(.004 * SR))
    e[-int(.02 * SR):] *= np.linspace(1, 0, int(.02 * SR))
    return np.tanh(2.2 * x * e) * .8 * vel

def clap(vel=1.0):
    n = int(.35 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for k, d in enumerate([0, .011, .022, .034]):
        i = int(d * SR); m = n - i; x[i:] += noise(m) * np.exp(-np.arange(m) / SR / (.008 if k < 3 else .12))
    x = bp(x, 900, 5200) * 1.4 + .25 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / .04)
    return x * vel

def hat(vel=1.0, open_=False):
    n = int((.25 if open_ else .06) * SR); t = np.arange(n) / SR
    x = hp(noise(n), 7500, 4) * np.exp(-t / (.08 if open_ else .014))
    return x * vel * .9

def pluck(freq, dur=.9, vel=1.0, bright=.5):
    n = int(dur * SR); p = int(SR / freq)
    buf = rng.uniform(-1, 1, p) * vel; buf = lp(buf, 2000 + 6000 * bright, 1) if p > 12 else buf
    out = np.zeros(n); b = buf.copy(); idx = 0
    for i in range(n):
        v = b[idx]; nxt = b[(idx + 1) % p]; b[idx] = .996 * .5 * (v + nxt); out[i] = v; idx = (idx + 1) % p
    out *= adsr(n, .001, .08)
    return out

def pad(freqs, dur, vel=.25, cutoff=1800):
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for f in freqs:
        for d in (-.12, 0, .12):
            ff = f * 2 ** (d / 12); x += signal.sawtooth(2 * np.pi * ff * t + rng.uniform(0, 6))
    x = lp(x / (3 * len(freqs)), cutoff, 2)
    e = adsr(n, .25, .4)
    return x * e * vel

# ---------------- SFX ----------------
def whoosh(dur=.42, f0=300, f1=4000, vel=1.0):
    n = int(dur * SR); x = noise(n); y = sweep_filter(x, f0, f1, q=2.2)
    t = np.linspace(0, 1, n); e = np.sin(np.pi * t ** .7) ** 2
    return y * e * vel * 2.2

def impact(vel=1.0, sub=True):
    n = int(1.6 * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * np.cumsum(28 + 70 * np.exp(-t / .12)) / SR) * np.exp(-t / .55) if sub else 0
    nz = lp(noise(n), 2500) * np.exp(-t / .18) * .9 + noise(n) * np.exp(-t / .012) * .5
    return np.tanh(1.4 * (s + nz)) * vel

def thump(vel=1.0):  # rubber stamp
    n = int(.4 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * np.cumsum(70 + 90 * np.exp(-t / .02)) / SR) * np.exp(-t / .09)
    x += bp(noise(n), 300, 3000) * np.exp(-t / .03) * .8
    return np.tanh(2 * x) * vel

def chaching(vel=1.0):
    out = np.zeros(int(1.3 * SR))
    for k, (d, base) in enumerate([(0, 1.0), (.11, 1.26)]):
        n = int(1.1 * SR); t = np.arange(n) / SR; x = np.zeros(n)
        for f, a, tau in [(2093, 1, .35), (2637, .7, .3), (3136, .6, .25), (4186, .5, .2), (5274, .35, .15), (1568, .4, .4)]:
            x += a * np.sin(2 * np.pi * f * base * t) * np.exp(-t / tau)
        x += hp(noise(n), 5000) * np.exp(-t / .02) * .6
        i = int(d * SR); out[i:i + n] += x[:len(out) - i] * (.7 if k == 0 else 1)
    return out * vel * .22

def coin(vel=1.0, base=1.0):
    n = int(.5 * SR); t = np.arange(n) / SR
    x = sum(a * np.sin(2 * np.pi * f * base * t) * np.exp(-t / tau) for f, a, tau in [(3520, 1, .12), (4698, .6, .08), (2637, .5, .15)])
    return x * vel * .18

def pop(vel=1.0, f0=420, f1=1100):
    n = int(.09 * SR); t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (t / t[-1]); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .03)
    x += bp(noise(n), 1000, 4000) * np.exp(-t / .006) * .4
    return x * vel * .8

def click(vel=1.0):
    n = int(.04 * SR); t = np.arange(n) / SR
    return (bp(noise(n), 2000, 7000) * np.exp(-t / .003) + .5 * np.sin(2 * np.pi * 1800 * t) * np.exp(-t / .008)) * vel

def ding(vel=1.0, f=1318.5):
    n = int(1.0 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / .35) + .4 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / .2)
    return x * vel * .25

def notif(vel=1.0):
    a = ding(1, 1046.5); b = ding(1, 1568)
    out = np.zeros(len(a) + int(.12 * SR)); out[:len(a)] += a; out[int(.12 * SR):] += b; return out * vel

def sparkle(vel=1.0, dur=.8):
    n = int(dur * SR); out = np.zeros(n)
    r = np.random.default_rng(int(vel * 1000))
    for k in range(14):
        i = int(r.uniform(0, .75) * n); f = r.uniform(2500, 6500); m = min(n - i, int(.15 * SR)); t = np.arange(m) / SR
        out[i:i + m] += np.sin(2 * np.pi * f * t) * np.exp(-t / .04) * r.uniform(.3, 1)
    return out * vel * .12

def riser(dur=1.6, vel=1.0):
    n = int(dur * SR); t = np.linspace(0, 1, n)
    x = sweep_filter(noise(n), 400, 9000, q=3) * t ** 2 * 1.6
    f = 200 * (12 ** t); x += .25 * np.sin(2 * np.pi * np.cumsum(f) / SR) * t ** 1.5
    return x * vel

def tick_roll(dur, r0=8, r1=40, vel=1.0):
    out = np.zeros(int(dur * SR) + 2000); t = 0.0
    while t < dur:
        p = t / dur; rate = r0 + (r1 - r0) * p ** 2; c = click(.5 + .5 * p) * vel * .5
        i = int(t * SR); out[i:i + len(c)] += c; t += 1 / rate
    return out

def rewind(dur=.5, vel=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 900 * np.exp(-t * 2.5) + 300 + 120 * np.sin(2 * np.pi * 18 * t)
    x = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * .3 + bp(noise(n), 800, 4000) * .3
    return lp(x, 3500) * adsr(n, .02, .1) * vel

def glitch(dur=.3, vel=1.0):
    n = int(dur * SR); x = np.zeros(n); r = np.random.default_rng(9)
    i = 0
    while i < n:
        m = int(r.uniform(.01, .05) * SR); seg = np.sign(np.sin(2 * np.pi * r.uniform(80, 1200) * np.arange(m) / SR)) * r.uniform(.3, 1)
        if r.uniform() < .5: seg = np.round(noise(m) * 4) / 4
        x[i:i + m] = seg[:n - i]; i += m + int(r.uniform(0, .02) * SR)
    return lp(x, 6000) * vel * .5

def fall(dur=1.1, vel=1.0):  # sad descending whistle
    n = int(dur * SR); t = np.arange(n) / SR
    f = 1400 * np.exp(-t * 1.6) + 120
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * adsr(n, .02, .2)
    return x * vel * .3

def slap(vel=1.0):  # tape slap
    n = int(.15 * SR); t = np.arange(n) / SR
    return (bp(noise(n), 400, 6000) * np.exp(-t / .02) + .4 * np.sin(2 * np.pi * 150 * t) * np.exp(-t / .03)) * vel

def levelup(vel=1.0):
    out = np.zeros(int(.8 * SR))
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        n = int(.35 * SR); t = np.arange(n) / SR
        x = (signal.square(2 * np.pi * f * t) * .25 + np.sin(2 * np.pi * f * t)) * np.exp(-t / .12)
        i = int(k * .055 * SR); out[i:i + n] += lp(x, 5000)
    return out * vel * .2

def rattle(dur, vel=1.0):
    out = np.zeros(int(dur * SR) + 4000); t = 0.0
    while t < dur:
        p = t / dur; c = bp(noise(int(.03 * SR)), 1500, 6000) * np.exp(-np.arange(int(.03 * SR)) / SR / .006) * (.2 + .8 * p)
        i = int(t * SR); out[i:i + len(c)] += c; t += 1 / (10 + 30 * p)
    return out * vel * .6

def engine(dur, vel=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 55 + 25 * t / dur; x = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * (1 + .3 * np.sin(2 * np.pi * 11 * t))
    return lp(x, 400) * adsr(n, .15, .3) * vel * .35

def popper(vel=1.0):  # confetti popper
    n = int(.5 * SR); t = np.arange(n) / SR
    x = noise(n) * np.exp(-t / .015) + bp(noise(n), 3000, 9000) * np.exp(-t / .15) * .3
    return x * vel * .7

# ---------------- MUSIC ----------------
BPM = 140.0; BEAT = 60 / BPM; BAR = 4 * BEAT
A2 = 110.0
def nf(semi, base=220.0): return base * 2 ** (semi / 12)
# progression Am F C G (roots in semitones from A)
PROG = [(0, [0, 3, 7]), (-4, [-4, 0, 3]), (3, [3, 7, 10]), (-2, [-2, 2, 5])]
PENTA = [0, 3, 5, 7, 10, 12, 15, 17]  # A minor pentatonic
MOTIF = [(0, 4, 1.0), (.5, 3, .8), (1, 2, .9), (1.5, 4, .7), (2, 5, 1.0), (2.75, 4, .8), (3.25, 3, .7),
         (4, 2, .9), (4.5, 1, .7), (5, 0, .9), (5.5, 2, .7), (6, 3, 1.0), (6.5, 2, .7), (7, 1, .8), (7.5, 0, .6)]

def music_section(dur, intensity=1.0, drums=True, melody=True, padv=.55, seed=0, hats_roll=True, bass=True):
    n = int(dur * SR) + SR; L = np.zeros((n, 2))
    nb = int(np.ceil(dur / BEAT))
    for b in range(nb):
        t = b * BEAT; bar = b // 4; beat_in_bar = b % 4
        root, chord = PROG[bar % 4]
        if beat_in_bar == 0:
            add(L, pan(pad([nf(c, 220) for c in chord], BAR + .3, padv), 0), t)
        if drums:
            # trap: kick on 1, and 3.75 ; clap on 3 (half time)
            if beat_in_bar == 0: add(L, kick(.8 * intensity), t)
            if beat_in_bar == 2: add(L, reverb(clap(1.0 * intensity), .18), t)
            if beat_in_bar == 1 and bar % 2 == 1: add(L, kick(.7 * intensity), t + BEAT * .75)
            if beat_in_bar == 3 and bar % 2 == 0: add(L, kick(.8 * intensity), t + BEAT * .5)
            # hats 1/8 with rolls
            for k in range(2):
                add(L, pan(hat(.35 * intensity * (1 if k == 0 else .7)), .3), t + k * BEAT / 2)
            if hats_roll and beat_in_bar == 3 and bar % 2 == 1:
                for k in range(6): add(L, pan(hat(.22 * intensity), .3), t + BEAT / 2 + k * BEAT / 12)
            if beat_in_bar == 1 and bar % 4 == 3: add(L, pan(hat(.25 * intensity, True), -.2), t + BEAT / 2)
        if bass and beat_in_bar == 0:
            add(L, b808(nf(root, 55), BEAT * 1.9, .32 * intensity), t)
            add(L, b808(nf(root, 55), BEAT * 1.2, .26 * intensity, glide_from=nf(root + 7, 55)), t + BEAT * 2.5)
    if melody:
        r = np.random.default_rng(seed)
        nbars = int(np.ceil(dur / BAR))
        for bar2 in range(0, nbars, 2):
            for (pos, deg, v) in MOTIF:
                t = bar2 * BAR + pos * BEAT
                if t >= dur: continue
                f = nf(PENTA[deg] + (12 if bar2 % 4 == 2 and deg < 3 else 0), 440)
                x = pluck(f, .7, v * 2.0, .85)
                add(L, pan(x, r.uniform(-.35, .35)), t)
    L = L[:int(dur * SR)]
    # light reverb on whole section for glue
    return L

def tape_stop(x, dur=.35):
    """pitch-down slowdown of stereo buffer start (returns dur seconds)."""
    n = int(dur * SR); rate = np.linspace(1, 0.05, n); pos = np.cumsum(rate)
    out = np.stack([np.interp(pos, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    return out * np.linspace(1, 0, n)[:, None]

def build_music():
    M = np.zeros((N + SR, 2))
    # sections in final time F
    s1 = music_section(P0 + .5, 1.0, seed=1)
    a = int(P0 * SR); M[:a] += s1[:a]
    # tape-stop at pause
    ts = tape_stop(s1[a:], .45); M[a:a + len(ts)] += ts
    # muffled pad bed during the banner
    bed = music_section(PD + .2, .5, drums=False, melody=False, padv=.12, bass=False)
    bed = np.stack([lp(bed[:, c], 700) for c in (0, 1)], 1) * .6
    b0 = int((P0 + .35) * SR); M[b0:b0 + len(bed)] += bed[:len(M) - b0] * np.linspace(0, 1, len(bed))[:, None] ** .5 * np.linspace(1, 0, len(bed))[:, None] ** .3
    # resume: intro groove light (no kick) from F(14.05) until drop at logo F(15.61)
    r0 = P0 + PD; drop1 = F(15.61)
    pre = music_section(drop1 - r0, .55, drums=False, melody=True, seed=2, bass=False)
    add(M, pre * np.linspace(.3, 1, len(pre))[:, None], r0)
    # main section from drop1 to dark (F(35.49))
    dark = F(35.49)
    s2 = music_section(dark - drop1 + .05, 1.0, seed=3)
    add(M, s2, drop1)
    # dark section: filtered, sparse, until F(38.33)
    back = F(38.33)
    s3 = music_section(back - dark, .6, drums=False, melody=False, padv=.22, bass=True)
    s3 = np.stack([lp(s3[:, c], 500) for c in (0, 1)], 1)
    add(M, s3, dark)
    # build back: F(38.33) .. drop2 F(43.80)
    drop2 = F(43.80)
    s4 = music_section(drop2 - back, .8, drums=True, melody=True, seed=4)
    fadein = np.linspace(.5, 1, len(s4))[:, None]
    add(M, s4 * fadein, back)
    # drop2 .. end
    s5 = music_section(F_END - drop2 + .1, 1.0, seed=5)
    add(M, s5, drop2)
    M = M[:N]
    M = np.stack([hp(M[:, c], 35) for c in (0, 1)], 1)
    # ending fade: last 1.2 s
    fe = int(1.0 * SR); M[-fe:] *= np.linspace(1, 0, fe)[:, None] ** 1.5
    return M

# ---------------- SFX timeline (voice time T) ----------------
def build_sfx():
    S = np.zeros((N + 2 * SR, 2))
    def at(T, x, g=1.0, p=0.0, rv=0.0):
        y = x if x.ndim == 2 else (reverb(x, rv) if rv else pan(x, p))
        add(S, y, F(T), g)
    at(0.0, whoosh(.5, 200, 3000), .5, 0)
    at(0.0, impact(.6), .45)
    at(1.38, pop(1, 380, 900), .55); at(1.38, impact(.5, sub=True), .35); at(1.4, coin(1), .6)
    at(2.78, tick_roll(.74, 10, 45), .4)
    at(2.9, riser(.62, .8), .35)
    at(3.52, chaching(1), .9); at(3.52, impact(1), .55); at(3.55, popper(1), .25)
    at(3.94, rewind(.55), .5); at(3.98, whoosh(.3, 1500, 300), .35, -.3)
    at(6.26, thump(1), .8); at(6.26, impact(.4), .25)
    at(6.74, whoosh(.35, 300, 3500), .4, .3)
    at(7.7, sparkle(1, .7), .6); at(7.72, ding(1, 1568), .35)
    at(9.3, whoosh(.5, 250, 5000), .55, -.2); at(9.7, sparkle(.9, .7), .6)
    at(10.45, whoosh(.3, 2000, 600), .25, -.5)
    at(10.62, pop(1, 350, 800), .6)
    at(12.62, whoosh(.35, 3000, 400), .35); at(12.88, coin(1, .6), .9); at(12.9, sparkle(1.1, .9), .7)
    at(13.26, thump(1.2), .9); at(13.26, impact(.8), .45)
    # pause: banner handled separately; resume whoosh
    at(14.05, whoosh(.45, 300, 4500), .35)
    at(14.30, slap(1), .28, -.4); at(14.45, slap(1), .28, .4)
    at(14.57, pop(1, 300, 750), .6)
    at(15.61, impact(1.2), .75); at(15.61, thump(1.2), .7); at(15.63, popper(1), .35)
    at(15.95, whoosh(.35, 400, 3000), .35, .5)
    at(16.77, whoosh(.4, 250, 3500), .4)
    at(17.95, thump(1), .7)
    at(18.85, whoosh(.45, 300, 4000), .45, .6)
    at(19.95, pop(1, 600, 200), .6); at(20.2, ding(1, 1046.5), .3)
    at(20.61, pop(1, 450, 1000), .45, -.2); at(20.85, pop(1, 500, 1100), .45, .2); at(20.95, pop(1, 300, 600), .5)
    at(21.3, engine(1.3), .5)
    at(22.1, pop(1, 600, 200), .6); at(22.55, ding(1, 1318.5), .4); at(22.55, coin(1), .4)
    at(22.72, whoosh(.4, 4000, 300), .4)
    at(23.73, pop(1, 380, 850), .55, -.4); at(24.35, whoosh(.25, 800, 4000), .25); at(24.69, pop(1, 450, 1000), .55, .4)
    at(25.33, notif(1), .45)
    at(25.72, chaching(1), .9); at(25.72, impact(.7), .4)
    at(26.3, whoosh(.35, 3000, 400), .35)
    for t in (26.33, 27.69, 29.21, 30.01, 32.97): at(t, whoosh(.3, 500, 5000), .3, .3)
    at(28.55, click(1), .6); at(28.6, thump(1), .8)
    for t in (30.61, 31.11, 31.61, 32.11): at(t, levelup(1), .8); at(t, popper(.6), .25)
    at(30.65, tick_roll(2.2, 6, 18), .22)
    at(33.0, riser(1.8, .8), .3)
    at(34.81, chaching(1), .9); at(34.81, impact(1), .6); at(34.84, popper(1), .4)
    at(35.49, glitch(.35), .8); at(35.49, impact(1.1), .7)
    at(35.75, glitch(.25), .6)
    at(35.9, fall(1.2), .7)
    for k in range(9): at(36.4 + k * .17, coin(.8, .8 - k * .03), .45, (k % 3 - 1) * .5)
    at(38.33, whoosh(.45, 300, 4000), .45)
    at(38.4, whoosh(.3, 600, 3500), .3, -.6); at(38.65, whoosh(.3, 600, 3500), .3, .6); at(38.8, pop(1), .45)
    at(39.85, click(1), .7); at(39.86, pop(1, 500, 1200), .5); at(39.9, coin(1), .5)
    at(40.5, whoosh(.4, 4000, 300), .4)
    at(40.72, pop(1, 300, 700), .55)
    at(41.5, rattle(2.25), .5); at(42.1, riser(1.7, 1), .4)
    at(43.80, impact(1.2), .8); at(43.80, chaching(1), .85); at(43.82, popper(1.2), .45); at(43.8, thump(1), .6)
    at(44.0, pop(1, 400, 900), .5)
    at(44.5, whoosh(.4, 3500, 300), .4); at(44.6, whoosh(.4, 300, 3500), .35)
    at(44.9, pop(1, 350, 800), .5)
    at(45.8, sparkle(.8, .6), .4); at(46.6, click(1), .6); at(46.62, ding(1, 1568), .3)
    at(47.62, whoosh(.4, 3500, 300), .4)
    at(48.1, thump(1.2), .85); at(48.1, impact(.9), .5)
    at(48.6, pop(1, 300, 700), .5)
    at(50.58, whoosh(.35, 3000, 400), .35); at(50.85, coin(1, .6), .9); at(50.85, sparkle(1.2, .9), .6)
    at(51.04, thump(1.1), .8); at(51.04, impact(1), .55); at(51.06, popper(1), .4); at(51.1, chaching(1), .6)
    at(51.95, pop(1, 400, 1000), .45)
    return S[:N]

def main():
    voice = load(UP + '87154810-aae0552e7a114c85922989fb352d6580.mp3')
    voice = voice / (np.max(np.abs(voice)) + 1e-9) * .89
    V = np.zeros(N)
    a = int(round(P0 * SR)); V[:a] = voice[:a]
    b = int(round((P0 + PD) * SR)); rest = voice[a:]; V[b:b + len(rest)] = rest[:N - b]
    # short fades at the cut to avoid clicks
    f = int(.01 * SR); V[a - f:a] *= np.linspace(1, 0, f); V[b:b + f] *= np.linspace(0, 1, f)
    ban = load(UP + 'dce0b026-140136.mp4')
    ban = ban / (np.max(np.abs(ban)) + 1e-9) * .89
    BN = np.zeros(N); c = int(round(BANNER_AT * SR)); BN[c:c + len(ban)] = ban[:N - c]
    # loudness-match banner to voice (RMS over active parts)
    def arms(x): x = x[np.abs(x) > .02]; return np.sqrt((x ** 2).mean())
    BN *= arms(V) / arms(BN) * .95
    M = build_music(); S = build_sfx()
    # ducking envelope from voice + banner
    sc = np.abs(V) + np.abs(BN)
    win = int(.05 * SR); envv = np.sqrt(np.convolve(sc ** 2, np.ones(win) / win, 'same'))
    act = np.clip(envv / .06, 0, 1)
    # smooth attack/release
    sm = np.zeros_like(act); g = 0
    atk, rel = 1 - np.exp(-1 / (.03 * SR)), 1 - np.exp(-1 / (.35 * SR))
    for i in range(0, len(act), 64):
        tgt = act[i]; k = atk if tgt > g else rel
        for _ in range(64): g += (tgt - g) * k
        sm[i:i + 64] = g
    duck = 1 - .55 * sm   # up to ~-7 dB
    music_gain = 10 ** (-17 / 20)
    mix = np.stack([V, V], 1) * 1.0 + np.stack([BN, BN], 1) + M * music_gain * duck[:, None] + S * .42 * (1 - .3 * sm)[:, None]
    # gentle bus limiter (soft clip)
    peak = np.max(np.abs(mix)); print('pre peak', peak)
    mix = np.tanh(mix / 1.1) * 1.1 if peak > 1 else mix
    out = W + 'mix_raw.wav'
    import wave
    data = (np.clip(mix, -1, 1) * 32767).astype('<i2')
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
    print('wrote', out, len(mix) / SR)

if __name__ == '__main__':
    main()
