# zeta-spacing

Real Riemann zeta zeros against random-matrix eigenvalues and random points. The Montgomery–Dyson connection, with the data in front of you.

Live: https://fibonacciai.github.io/zeta-spacing/

- **Real data.** Andrew Odlyzko's published tables: the first 100,000 zeros (accurate to 3×10⁻⁹) and three blocks of 10,000 zeros after number 10¹², 10²¹ and 10²². 130,000 zeros in all. <https://www-users.cse.umn.edu/~odlyzko/zeta_tables/index.html>
- **Unfolded** by the local density log(t/2π)/2π (smooth count θ(t)/π + 1 for the first table), so the average gap is 1.
- **GUE sampled in your browser** with the Dumitriu–Edelman tridiagonal model (exact GUE eigenvalue law), implicit QL, semicircle unfolding.
- **Views:** gap histogram vs Wigner surmise (32/π²)s²e^(−4s²/π) vs Poisson e^(−s); pair correlation vs Montgomery's 1 − (sin πu/πu)²; a scrolling number-line you can listen to.
- This is evidence, not a proof of the Riemann Hypothesis.

## Run it

Static site, no build. `python3 -m http.server` and open `localhost:8000`.

## Rebuild and test

```
python3 tools/build_data.py     # downloads Odlyzko's tables into raw/ and packs data/*.bin
python3 tools/verify_mpmath.py  # spot-check 35 zeros against mpmath.zetazero
node tools/test_core.mjs        # decode, unfolding, GUE sampler, statistics
python3 tools/e2e.py            # Playwright checks at 1280 and 390 px
```

## Credits

H. L. Montgomery, *The pair correlation of zeros of the zeta function* (1973). F. Dyson, who recognized the formula over tea in 1972. A. M. Odlyzko, *On the distribution of spacings between zeros of the zeta function* (1987) and the zero tables. Z. Rudnick and P. Sarnak (1996). Fonts: Bricolage Grotesque and Newsreader (SIL OFL), via Fontsource.

Code is MIT.
