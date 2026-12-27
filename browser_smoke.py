import subprocess,sys,time
from pathlib import Path
from playwright.sync_api import sync_playwright
import httpx

root=Path(__file__).resolve().parent
port=8877
server=subprocess.Popen([sys.executable,"-m","http.server",str(port),"--bind","127.0.0.1","--directory",str(root/"site")],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for _ in range(100):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/").status_code==200: break
        except httpx.HTTPError: time.sleep(.1)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",headless=True)
        page=browser.new_page(viewport={"width":1440,"height":900})
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}/")
        page.locator(".node-card").first.wait_for()
        assert page.locator(".node-card").count()==7
        page.get_by_role("button",name="Inventory reorder list").click()
        node=page.locator('.node-card[data-id="b"]')
        before=node.bounding_box()
        page.mouse.move(before["x"]+40,before["y"]+25)
        page.mouse.down()
        page.mouse.move(before["x"]+75,before["y"]+70,steps=6)
        page.mouse.up()
        after=node.bounding_box()
        assert after["y"]>before["y"]+20
        page.get_by_label("Compare against").fill("10")
        page.get_by_label("Compare against").press("Tab")
        page.get_by_role("button",name="Run workflow").click()
        page.locator(".output pre").wait_for()
        assert "Docking stations" in page.locator(".output pre").inner_text()
        assert "Keyboards" not in page.locator(".output pre").inner_text()
        with page.expect_download() as download:
            page.get_by_role("button",name="Download CSV").click()
        assert download.value.suggested_filename=="reorder.csv"
        page.get_by_role("button",name="Service incident report").click()
        page.get_by_role("button",name="Run workflow").click()
        page.wait_for_function("document.getElementById('run-summary').textContent.startsWith('Completed')",timeout=30000)
        assert page.locator(".node-card.success").count()>=5
        (root/"docs").mkdir(exist_ok=True)
        page.screenshot(path=str(root/"docs"/"workflow.png"),full_page=True)
        page.reload()
        page.locator(".node-card").first.wait_for()
        assert page.get_by_role("button",name="Inventory reorder list").count()==1
        assert not errors,errors
        print("Browser passed: inventory export, live DevPulse API, branching, persistence and no JS errors.")
        browser.close()
finally:
    server.terminate();server.wait(timeout=10)
