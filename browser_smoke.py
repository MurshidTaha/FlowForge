import json, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
received=[]
class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path!='/webhook':
            self.send_error(404);return
        received.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(201);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"accepted":true}')
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root/'site')))
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True)
    page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    url=f'http://127.0.0.1:{server.server_port}'
    page.goto(url);page.get_by_text('No steps yet.',exact=False).wait_for()
    page.get_by_role('button',name='JSON input',exact=True).click()
    page.locator('#inspector input[type=file]').set_input_files({'name':'inventory.csv','mimeType':'text/csv','buffer':b'name,quantity\nCable,2\nKeyboard,20\n'})
    page.get_by_label('JSON input',exact=True).wait_for()
    page.wait_for_function("document.querySelector('#inspector textarea').value.includes('Cable')")
    page.get_by_role('button',name='Filter rows',exact=True).click()
    page.get_by_label('Field or path').fill('quantity');page.get_by_label('Field or path').press('Tab')
    page.get_by_label('Operator',exact=True).select_option('lt');page.get_by_label('Compare against').fill('10');page.get_by_label('Compare against').press('Tab')
    page.get_by_role('button',name='CSV output',exact=True).click()
    page.get_by_label('Output filename').fill('low-stock.csv');page.get_by_label('Output filename').press('Tab')
    page.get_by_role('button',name='Run workflow').click();page.locator('#output pre').wait_for();assert 'Cable' in page.locator('#output pre').inner_text();assert 'Keyboard' not in page.locator('#output pre').inner_text()
    with page.expect_download() as download:page.get_by_role('button',name='Download CSV').click()
    assert download.value.suggested_filename=='low-stock.csv'
    page.get_by_role('button',name='+ New',exact=True).click();page.get_by_role('button',name='JSON input',exact=True).click();page.get_by_label('JSON input',exact=True).fill('{"message":"Synthetic workflow"}');page.get_by_label('JSON input',exact=True).press('Tab')
    page.get_by_role('button',name='HTTP request',exact=True).click();page.get_by_label('URL',exact=True).fill(url+'/webhook');page.get_by_label('URL',exact=True).press('Tab');page.get_by_label('Method',exact=True).select_option('POST');page.get_by_label('Request body',exact=True).select_option('input');page.get_by_role('button',name='Run workflow').click();page.get_by_text('HTTP 201',exact=False).wait_for();assert received==[{'message':'Synthetic workflow'}]
    page.screenshot(path=str(root/'docs'/'workflow.png'),full_page=True)
    page.get_by_role('button',name='Setup instructions').click();page.get_by_text('Run your workflow outside the browser').wait_for();page.get_by_role('button',name='Close',exact=True).click()
    page.reload();page.get_by_text('HTTP request',exact=False).first.wait_for();assert page.locator('.step').count()==2
    page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors, errors;print('FlowForge passed: custom CSV workflow, real HTTP POST, export, persistence, runner instructions and mobile layout.');browser.close()
finally:
  server.shutdown();server.server_close()
