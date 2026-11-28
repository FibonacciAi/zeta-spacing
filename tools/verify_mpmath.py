import mpmath as mp, numpy as np, time
mp.mp.dps = 20
z = [float(x) for x in open('raw/zeros1.txt').read().split()]
worst = 0
for n in list(range(1, 31)) + [100, 500, 1000, 2500, 5000]:
    t = time.time(); v = float(mp.zetazero(n).imag); worst = max(worst, abs(v - z[n-1]))
    print(n, v, z[n-1], f'{time.time()-t:.1f}s', flush=True)
print('max abs diff vs Odlyzko', worst)
