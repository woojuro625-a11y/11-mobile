# 10안 track broadcast: a little foley under the song (a broadcast whoosh on each page stinger, a soft tick as each camera feed comes up,
# a two-note broadcast chime when the 완주 tag lands)
# usage: python3 sfx_b10.py <beat.js> <out_sfx.wav>
import sys, json, numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
SR = 48000; N = 30 * SR; rng = np.random.default_rng(10); out = np.zeros((N, 2))
g = json.loads(open(sys.argv[1]).read().split('=', 1)[1].rstrip(';\n ')); BT = [b for b, d in g]; DB = [b for b, d in g if d]
per = BT[1] - BT[0]
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def ev(sig, t0, g=1, pan=0):
    i = max(0, int(t0 * SR)); s = sig[:max(0, N - i)] * g; out[i:i + len(s), 0] += s * (1 - pan) * .7; out[i:i + len(s), 1] += s * (1 + pan) * .7
def whoosh(v=.4, d=.6):
    n = int(d * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    lo = bp(x, 300, 1500); hi = bp(x, 2500, 9000); k = t / d
    return (lo * (1 - k) + hi * k) * env * v
def tick(v=.25):
    n = int(.05 * SR); t = np.arange(n) / SR; return bp(rng.standard_normal(n), 2000, 8000) * np.exp(-t / .006) * v
def chime(v=.22):
    n = int(1.2 * SR); t = np.arange(n) / SR; s = np.zeros(n)
    for f, t0 in ((880, 0), (1318.5, .14)):
        u = np.clip(t - t0, 0, None); s += (np.sin(2 * np.pi * f * u) + .3 * np.sin(4 * np.pi * f * u)) * np.exp(-u / .35) * (t >= t0)
    return s * v
T1, T2, T3, T4, T5 = DB[3], DB[5], DB[7], DB[9], DB[11]
for i, t0 in enumerate((T1, T2, T3, T4, T5)): ev(whoosh(), t0 - .3, 1, -.4 + .2 * i)
for i in range(3): ev(tick(), DB[1] + per * i * .75, 1, -.3 + .3 * i)
ev(chime(), T5 + per * .8, 1, .2)
pk = np.abs(out).max(); out *= 10 ** (-17 / 20) / pk
wavfile.write(sys.argv[2], SR, (out * 32767).astype(np.int16)); print('sfx peak -17 dBFS')
