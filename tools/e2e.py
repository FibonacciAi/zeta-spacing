import sys, json
from playwright.sync_api import sync_playwright
url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
tag = sys.argv[2] if len(sys.argv) > 2 else 'dev'
res = []
def check(name, ok, info=''):
    res.append((name, bool(ok), info)); print('PASS' if ok else 'FAIL', name, info)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    for name, w, h in [('desktop', 1280, 900), ('phone', 390, 844)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 500 else 2, is_mobile=w < 500, has_touch=w < 500)
        pg = ctx.new_page(); logs = []
        pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
        pg.on('requestfailed', lambda r: logs.append(('reqfail', r.url)))
        pg.on('response', lambda r: logs.append(('http', r.status, r.url)) if r.status >= 400 else None)
        pg.goto(url); pg.wait_for_selector('body[data-ready="1"][data-gue="1"]', timeout=30000)
        check(f'{name}: loads, charts + GUE sample drawn', True)
        check(f'{name}: no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), str(pg.evaluate('document.documentElement.scrollWidth')))
        check(f'{name}: og:image meta', pg.get_attribute('meta[property="og:image"]', 'content').endswith('og.png'))
        bars = pg.locator('#histSvg rect').count(); check(f'{name}: 30 histogram bars', bars == 30, str(bars))
        # slider to min
        sl = pg.locator('#nSlider'); sl.focus(); pg.keyboard.press('Home'); pg.wait_for_timeout(800)
        check(f'{name}: slider min = 100 zeros', pg.inner_text('#nOut') == '100', pg.inner_text('#nOut'))
        v100 = pg.inner_text('#verdict'); print('  ', v100)
        pg.keyboard.press('End'); pg.wait_for_selector('body[data-gue="1"]'); pg.wait_for_timeout(1500)
        check(f'{name}: slider max = 100,000', pg.inner_text('#nOut') == '100,000', pg.inner_text('#nOut'))
        print('  ', pg.inner_text('#verdict')); print('  ', pg.inner_text('#nWhere'))
        # dataset switch
        pg.click('#setSeg button[data-set="e21"]'); pg.wait_for_timeout(1500)
        check(f'{name}: switch to 10^21 clamps to 10,000', pg.inner_text('#nOut') == '10,000', pg.inner_text('#nOut'))
        print('  ', pg.inner_text('#nWhere'), '|', pg.inner_text('#caveat'))
        # toggles
        pg.uncheck('#tGue', force=True); pg.uncheck('#tPoi', force=True); pg.uncheck('#tThy', force=True) if False else None
        pg.evaluate("document.querySelector('#tGue').click()") if False else None
        n_green = pg.locator('#histSvg circle[fill="#0b8a69"]').count()
        check(f'{name}: matrix toggle hides sample', n_green == 0, str(n_green))
        pg.check('#tGue', force=True); pg.wait_for_timeout(300)
        check(f'{name}: matrix toggle shows sample', pg.locator('#histSvg circle[fill="#0b8a69"]').count() == 30)
        # resample changes GUE
        before = pg.inner_html('#cmpBody'); pg.click('#resample'); pg.wait_for_selector('body[data-gue="1"]'); pg.wait_for_timeout(1500)
        check(f'{name}: resample changes numbers', pg.inner_html('#cmpBody') != before)
        # hover readout
        pg.locator('#histSvg').scroll_into_view_if_needed(); box = pg.locator('#histSvg').bounding_box(); pg.mouse.move(box['x'] + box['width'] * 0.35, box['y'] + box['height'] * 0.5)
        check(f'{name}: hover readout', 'Gap' in pg.inner_text('#hover1'), pg.inner_text('#hover1'))
        # listen
        pg.evaluate('window.scrollTo(0,0)'); pg.click('#listenBtn'); pg.wait_for_timeout(1500)
        check(f'{name}: listen on, row picker shown', pg.locator('#listenRows').is_visible())
        pg.click('#listenRows button[data-row="2"]'); pg.wait_for_timeout(500)
        pg.screenshot(path=f'/workspace/zeta-spacing-shots/{tag}-{name}-listen.png')
        pg.click('#driftBtn'); check(f'{name}: pause toggles', pg.inner_text('#driftBtn') == 'Play')
        errs = [l for l in logs if l[0] in ('error', 'pageerror', 'reqfail', 'http')]
        check(f'{name}: no console errors / failed requests', not errs, str(logs))
        ctx.close()
    b.close()
print(sum(1 for r in res if r[1]), '/', len(res), 'passed')
sys.exit(0 if all(r[1] for r in res) else 1)
