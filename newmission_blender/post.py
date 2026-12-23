# 렌더 뒤 손질: 밝은 곳의 빛 번짐, 가장자리 어둡게, 필름 입자
import sys, numpy as np
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(np.float32) / 255
lum = a.max(axis=2, keepdims=True); hi = np.clip((lum - 0.82) / 0.18, 0, 1) * a
h = Image.fromarray((hi * 255).astype(np.uint8)); w = im.size[0]
bloom = sum(np.asarray(h.filter(ImageFilter.GaussianBlur(w * r))).astype(np.float32) / 255 * k for r, k in ((0.004, 0.5), (0.015, 0.45), (0.05, 0.35)))
out = 1 - (1 - a) * (1 - np.clip(bloom, 0, 1))
H, W = out.shape[:2]; y, x = np.mgrid[0:H, 0:W]; r2 = ((x / W - 0.5) ** 2 + ((y / H - 0.5) * H / W) ** 2) * 4
out *= (1 - 0.3 * np.clip((r2 - 0.25) / 1.0, 0, 1))[..., None]
rs = np.random.RandomState(1); g = rs.normal(0, 0.012, (H, W, 1)).astype(np.float32); out = out + g * (1 - out.mean(axis=2, keepdims=True) * 0.6)
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(dst, quality=95)
