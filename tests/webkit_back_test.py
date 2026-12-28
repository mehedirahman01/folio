"""Swiping back in WebKitGTK, which shares Safari's engine. It passes over steps that no tap led to, so every step here begins with a real one.
No substitute for an iPhone: the swipe itself is not covered. Run under xvfb-run -a, needs what webkit_test.py needs."""
import glob, os, time
from selenium import webdriver
from selenium.webdriver.common.actions.action_builder import ActionBuilder
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service

o = Options(); o.binary_location = glob.glob('/usr/lib/*/webkit2gtk*/MiniBrowser')[0]; o.add_argument('--automation')
d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver')); d.set_script_timeout(60); d.set_window_size(400, 860); js = d.execute_script
def at(what, *expected):
    end = time.time() + 40; now = None
    while time.time() < end:
        try: now = js("return [current,folder,!screen.hidden,document.querySelectorAll('dialog[open]').length,history.state?.layer]")
        except Exception as e: now = str(e)[:80]
        if now == list(expected): time.sleep(.7); return
        time.sleep(.3)
    raise AssertionError((what, now, expected))
def go(code): a = ActionBuilder(d); a.pointer_action.move_to_location(200, 8).click(); a.perform(); js(code)
try:
    d.get(os.environ['FOLIO_URL'] + '/workspace/'); time.sleep(3); d.refresh(); at('start', 'home', '', False, 0, 0)
    d.execute_async_script("const cb=arguments[0];storeFile('Work/a.txt',new Blob(['x']),true).then(refresh).then(()=>cb(1))")
    go("show('library')"); at('files', 'library', '', False, 0, 1); go("folder='Work';render()"); at('folder', 'library', 'Work', False, 0, 2); go('fileSheet(state.files[0])'); at('panel', 'library', 'Work', False, 1, 3)
    d.back(); at('back from the panel', 'library', 'Work', False, 0, 2); d.back(); at('back from the folder', 'library', '', False, 0, 1); d.back(); at('back from Files', 'home', '', False, 0, 0); print('ok  panel, folder, page')
    go("show('tools')"); at('tools', 'tools', '', False, 0, 1); go("openTool('compare-pdfs','Compare PDFs')"); at('a tool with a page of its own', 'tools', '', True, 0, 2); time.sleep(3); d.back(); at('back from the tool', 'tools', '', False, 0, 1); d.back(); at('back from Tools', 'home', '', False, 0, 0); print('ok  a tool with a page of its own')
    print('PASS')
finally: d.quit()
