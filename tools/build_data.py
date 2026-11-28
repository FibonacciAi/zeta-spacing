"""Pack Odlyzko's published zeta-zero tables into compact binaries.
Format: Uint32 little-endian deltas of ordinates rounded to 1e-8; first ordinate/offset in manifest.json.
"""
import json, re, numpy as np, pathlib, urllib.request
raw = pathlib.Path('raw'); out = pathlib.Path('data'); S = 10**8
raw.mkdir(exist_ok=True)
for n, f in [(1,'zeros1'),(3,'zeros3'),(4,'zeros4'),(5,'zeros5')]:
    if not (raw/f'{f}.txt').exists():
        urllib.request.urlretrieve(f'https://www-users.cse.umn.edu/~odlyzko/zeta_tables/{f}', raw/f'{f}.txt')
sets = {}
def pack(name, vals):
    iv = np.round(np.array(vals) * S).astype(np.int64)
    d = np.diff(iv)
    assert d.min() > 0 and d.max() < 2**32, (d.min(), d.max())
    d.astype('<u4').tofile(out / f'{name}.bin')
    return dict(first=float(iv[0]) / S, n=len(vals))
z1 = [float(x) for x in (raw/'zeros1.txt').read_text().split()]
assert len(z1) == 100000
sets['first'] = dict(pack('first', z1), kind='absolute', label='Zeros 1 to 100,000', file='first.bin',
    source='Odlyzko, first 100,000 zeros, accurate to 3e-9', url='https://www-users.cse.umn.edu/~odlyzko/zeta_tables/zeros1')
for key, f, base, lab, k in [('e12','zeros3.txt','267653395647','Zeros near number 10^12','10^12'),
                             ('e21','zeros4.txt','144176897509546973000','Zeros near number 10^21','10^21'),
                             ('e22','zeros5.txt','1370919909931995300000','Zeros near number 10^22','10^22')]:
    txt = (raw/f).read_text().split('\n')
    vals = [float(l) for l in txt if re.fullmatch(r'\s*\d+\.\d+\s*', l)]
    assert len(vals) == 10000, len(vals)
    sets[key] = dict(pack(key, vals), kind='offset', base=base, label=lab, file=f'{key}.bin', k=k,
        source=f'Odlyzko, zeros number {k}+1 through {k}+10^4', url=f'https://www-users.cse.umn.edu/~odlyzko/zeta_tables/{f[:-4]}')
json.dump(sets, open(out/'manifest.json','w'), indent=1)
print(json.dumps(sets, indent=1))
