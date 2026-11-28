import sys, asyncio
from playwright.sync_api import sync_playwright
url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
tag = sys.argv[2] if len(sys.argv) > 2 else 'dev'
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, w, h in [('desktop', 1280, 900), ('phone', 390, 844)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 500 else 1, is_mobile=w < 500, has_touch=w < 500)
        pg = ctx.new_page(); logs = []
        pg.on('console', lambda m: logs.append((m.type, m.text)) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
        pg.on('requestfailed', lambda r: logs.append(('reqfail', r.url)))
        pg.goto(url); pg.wait_for_selector('body[data-ready="1"][data-gue="1"]', timeout=30000); pg.wait_for_timeout(1800)
        pg.screenshot(path=f'/workspace/zeta-spacing-shots/{tag}-{name}-top.png')
        pg.screenshot(path=f'/workspace/zeta-spacing-shots/{tag}-{name}-full.png', full_page=True)
        print(name, logs)
        ctx.close()
    b.close()
