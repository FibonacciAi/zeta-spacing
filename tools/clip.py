import sys
from playwright.sync_api import sync_playwright
sel, w, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
url = sys.argv[4] if len(sys.argv) > 4 else 'http://localhost:8765/'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': w, 'height': 900}, device_scale_factor=1.5 if w > 500 else 2, is_mobile=w < 500, has_touch=w < 500)
    pg = ctx.new_page(); pg.goto(url); pg.wait_for_selector('body[data-ready="1"][data-gue="1"]'); pg.wait_for_timeout(1500)
    pg.locator(sel).screenshot(path=out); b.close()
