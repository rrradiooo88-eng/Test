# Poly Haven에서 모델(gltf)·질감·조명 배경을 내려받는다.  python fetch_asset.py model 이름 2k | hdri 이름 2k | tex 이름 2k
import sys, os, json, urllib.request
kind, name, res = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else '2k')
UA = {'User-Agent': 'asset-fetch/1.0'}
def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(path, 'wb') as f: f.write(r.read())
d = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + name, headers=UA), timeout=60))
base = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets', name)
if kind == 'model':
    g = d['gltf'][res]['gltf']; get(g['url'], os.path.join(base, name + '.gltf'))
    for p, v in g.get('include', {}).items(): get(v['url'], os.path.join(base, p))
elif kind == 'hdri':
    get(d['hdri'][res]['hdr']['url'], os.path.join(base, name + '.hdr'))
else:
    for m in ('Diffuse', 'nor_gl', 'Rough', 'Displacement', 'arm', 'AO'):
        if m in d and res in d[m]:
            f = d[m][res].get('jpg') or d[m][res].get('png'); get(f['url'], os.path.join(base, m + os.path.splitext(f['url'])[1]))
print('OK', name, sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(base) for f in fs) // 1024, 'KB')
