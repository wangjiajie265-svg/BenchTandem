from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("path", type=Path, nargs="?", default=Path("dist/BenchTandem.html"))
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if args.screens and width in (1400,390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    assert "1.035" in loc("#metric").inner_text()
    loc(".case").nth(1).click()
    assert "未定" in loc("#verdict").inner_text()
    loc("#slots button").first.click()
    assert loc(".discard").count()==1
    loc("#reset").click()
    loc("#demo").click()
    loc("#size").select_option("16")
    loc("#bench").click()
    loc("#bench").click()
    page.wait_for_function("!active")
    assert page.evaluate("mode==='demo'")
    loc("#bench").click()
    page.wait_for_function("mode==='local'&&!active",timeout=25000)
    assert "一致" in loc("#status").inner_text()
    assert loc("#slots button").count()==16
    with page.expect_download() as ev:
        loc("#export").click()
    raw=json.loads(ev.value.path().read_bytes())
    assert raw["stats"]["balanced"]
    assert len(raw["rows"])==16
    with page.expect_download() as ev:
        loc("#blank").click()
    template=ev.value.path().read_text(encoding="utf8")
    assert len(template.splitlines())==17
    csv=page.evaluate("Tandem.csv(rows)")
    loc("#file").set_input_files({"name":"data.csv","mimeType":"text/csv","buffer":csv.encode()})
    page.wait_for_function("mode==='custom'")
    loc("#file").set_input_files({"name":"bad.csv","mimeType":"text/csv","buffer":b"bad"})
    page.wait_for_function("document.querySelector('#status').textContent.includes('模板')")
    loc("#help").click()
    assert loc("#manual").is_visible()
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
