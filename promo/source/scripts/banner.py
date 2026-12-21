"""Chroma-key the user's banner and composite it over the paused frames."""
import numpy as np, subprocess, os, sys
from PIL import Image, ImageFilter

SC = '/tmp/claude-0/s/256556885447/scratchpad/'
SRC = '/root/.claude/uploads/a9dd1d6c-45ec-5bd6-92e5-db31a3e9b5ed/dce0b026-140136.mp4'
FPS = 60; P0 = 14.05; BANNER_AT = P0 + 0.25; BDUR = 4.95; EXIT = 0.0
W_OUT = 1080; CY = 960

# decode banner frames (30 fps, 2000x840)
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', SRC, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
bw, bh = 2000, 840
nfr = len(raw) // (bw * bh * 3)
frames = np.frombuffer(raw, np.uint8).reshape(nfr, bh, bw, 3)
print('banner frames', nfr)

def key(rgb):
    f = rgb.astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    gd = g - np.maximum(r, b)                      # greenness
    a = 1 - np.clip((gd - 40) / (150 - 40), 0, 1)  # 0 on green screen
    # despill: limit green to max(r,b) where it dominates
    g2 = np.where(gd > 0, np.maximum(r, b) + np.clip(gd, 0, None) * 0.15, g)
    out = np.stack([r, np.minimum(g, g2), b], -1)
    return out, a

scale = W_OUT / bw
oh = int(round(bh * scale))
cache = {}
def banner_rgba(i):
    if i in cache: return cache[i]
    rgb, a = key(frames[i])
    pm = rgb * a[..., None]
    pm_img = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8)).resize((W_OUT, oh), Image.LANCZOS)
    a_img = Image.fromarray((a * 255).astype(np.uint8)).resize((W_OUT, oh), Image.LANCZOS)
    A = np.asarray(a_img, np.float32) / 255
    C = np.asarray(pm_img, np.float32) / np.maximum(A[..., None], 1e-3)
    C = np.clip(C, 0, 255)
    # soft shadow from alpha
    sh = np.asarray(a_img.filter(ImageFilter.GaussianBlur(22)), np.float32) / 255
    cache[i] = (C, A, sh)
    return cache[i]

def comp(base, C, A, sh, s=1.0, op=1.0):
    """composite banner centred at (540, CY) with scale s and opacity op."""
    H, Wd = A.shape
    if s != 1.0:
        nw, nh = max(2, int(Wd * s)), max(2, int(H * s))
        C = np.asarray(Image.fromarray(C.astype(np.uint8)).resize((nw, nh), Image.LANCZOS), np.float32)
        A = np.asarray(Image.fromarray((A * 255).astype(np.uint8)).resize((nw, nh), Image.LANCZOS), np.float32) / 255
        sh = np.asarray(Image.fromarray((sh * 255).astype(np.uint8)).resize((nw, nh), Image.LANCZOS), np.float32) / 255
        H, Wd = A.shape
    x0 = 540 - Wd // 2; y0 = CY - H // 2
    out = base.astype(np.float32)
    # shadow (offset down)
    so = 26
    ys0, ys1 = max(0, y0 + so), min(1920, y0 + so + H)
    xs0, xs1 = max(0, x0), min(1080, x0 + Wd)
    shp = sh[ys0 - (y0 + so):ys1 - (y0 + so), xs0 - x0:xs1 - x0] * 0.6 * op
    out[ys0:ys1, xs0:xs1] *= (1 - shp[..., None])
    yy0, yy1 = max(0, y0), min(1920, y0 + H)
    a = A[yy0 - y0:yy1 - y0, xs0 - x0:xs1 - x0, None] * op
    out[yy0:yy1, xs0:xs1] = out[yy0:yy1, xs0:xs1] * (1 - a) + C[yy0 - y0:yy1 - y0, xs0 - x0:xs1 - x0] * a
    return np.clip(out, 0, 255).astype(np.uint8)

done = 0
f_first = int(np.floor(BANNER_AT * FPS)); f_last = int(np.ceil((BANNER_AT + BDUR + EXIT) * FPS))
for fi in range(f_first, f_last + 1):
    F = fi / FPS
    u = F - BANNER_AT
    if u < 0: continue
    src = os.path.join(SC, 'frames', f'f_{fi:05d}.png')
    dst = os.path.join(SC, 'frames_b', f'f_{fi:05d}.png')
    base = np.asarray(Image.open(src).convert('RGB'))
    if u < BDUR:
        bi = min(nfr - 1, int(np.floor(u * 30 + 1e-6)))
        C, A, sh = banner_rgba(bi)
        out = comp(base, C, A, sh)
    elif u < BDUR + EXIT:
        p = (u - BDUR) / EXIT; e = p * p * p
        C, A, sh = banner_rgba(nfr - 1)
        out = comp(base, C, A, sh, s=1 - .18 * e, op=1 - e)
    else:
        continue
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    Image.fromarray(out).save(dst, compress_level=1)
    done += 1
print('composited', done, 'frames', f_first, f_last)
