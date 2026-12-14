# Tests navigateur (Playwright + Chrome headless, rendu WebGL logiciel SwiftShader).
# Usage : python3 tests/browser.py smoke|shots|bot|perf
import sys, json, time, os, subprocess, base64
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THREE = os.path.join(ROOT, 'node_modules/three')
OUT = os.path.join(ROOT, 'captures')
os.makedirs(OUT, exist_ok=True)

def serve():
    return subprocess.Popen([sys.executable, '-m', 'http.server', '8123', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def route(page):
    def jsd(r):
        u = r.request.url.split('three@0.169.0/')[1]
        p = os.path.join(THREE, u)
        r.fulfill(path=p, headers={'content-type': 'application/javascript'})
    page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/**', jsd)
    css = open(os.path.join(ROOT, 'tests/fonts/fonts.css')).read().replace('url(/', 'url(http://127.0.0.1:8123/')
    page.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body=css, headers={'content-type': 'text/css'}))
    page.route('https://fonts.gstatic.com/**', lambda r: r.abort())

def open_page(p, w=960, h=540, q=None):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    page = b.new_page(viewport={'width': w, 'height': h})
    errs = []
    page.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    route(page)
    if q: page.add_init_script(f"try{{localStorage.setItem('chut.settings', JSON.stringify({{q:'{q}', calibrated:1}}))}}catch(e){{}}")
    page.goto('http://127.0.0.1:8123/index.html')
    page.wait_for_function('window.__chut && window.__chut.ready', timeout=180000)
    return b, page, errs

def shot(page, name):
    data = page.evaluate("(() => { window.__chut.render(); return document.getElementById('c').toDataURL('image/jpeg', 0.9); })()")
    open(os.path.join(OUT, name + '.jpg'), 'wb').write(base64.b64decode(data.split(',')[1]))

MANUAL = "window.__chut.manualMode = true; window.__chut.autoDocs = true;"

def pose(page, x, z, yaw, pitch=0, flags=None, torch=True, ai=None, settle=0.6):
    js = f"""(() => {{ const c = window.__chut, g = c.game; Object.assign(g.st.flags, {json.dumps(flags or {})});
      g.st.flags.torch = {1 if torch else 0}; g.st.flags.torchOff = {0 if torch else 1};
      Object.assign(g.st.player, {{x:{x}, z:{z}, yaw:{yaw}, pitch:{pitch}}});
      {'' if ai is None else f"g.ai.state='dormant'; g.ai.x={ai[0]}; g.ai.z={ai[1]}; g.ai.yaw={ai[2]};"}
      for (let i=0;i<{int(settle*30)};i++) c.advance(1/30, {{mx:0,mz:0,dyaw:0,dpitch:0}});
    }})()"""
    page.evaluate(js)

if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'smoke'
    srv = serve(); time.sleep(0.8)
    try:
        with sync_playwright() as p:
            b, page, errs = open_page(p, q=os.environ.get('Q'))
            if mode == 'smoke':
                page.evaluate(MANUAL)
                for i in range(30): page.evaluate('window.__chut.advance(1/30)')
                shot(page, 'title')
                page.screenshot(path=os.path.join(OUT, 'title_ui.png'))
                print('errors:', errs)
            elif mode == 'shots':
                page.evaluate(MANUAL + " window.__chut.start(false); document.getElementById('fade').style.opacity=0;")
                page.evaluate("document.getElementById('hud').classList.remove('on')")
                import math
                P = [
                  ('01_reveil', 23, 63, math.pi/2, -0.35, {}, False, None),
                  ('02_lecture_lampe', 22.5, 58, math.pi*0.85, -0.1, {}, True, None),
                  ('03_hall', 34, 60, -math.pi/2*0.9, 0.12, {}, True, None),
                  ('04_hall_sortie', 57, 56, math.pi, 0.15, {}, False, None),
                  ('05_magasins', 57, 46, 0, 0.0, {'door1':1}, True, None),
                  ('06_allee_lecteur', 30, 25, -math.pi/2, 0.05, {'door1':1}, True, (38, 25, math.pi/2)),
                  ('07_lecteur_proche', 50, 25, -math.pi/2, 0.15, {'door1':1}, True, (53.5, 25, math.pi/2)),
                  ('07b_lecteur_face', 50.8, 25, -math.pi/2, 0.42, {'door1':1}, True, (53.0, 25, math.pi/2)),
                  ('08_livre_enigme', 35, 35, 0, -0.1, {'door1':1}, True, None),
                  ('09_lutrin', 33, 13, math.pi/2, -0.25, {'door1':1}, True, None),
                  ('10_reserve', 24, 13, math.pi/2, 0.0, {'door1':1,'door2':1}, True, None),
                  ('11_registre', 13, 21, math.pi*0.9, -0.3, {'door1':1,'door2':1}, True, None),
                ]
                for name, x, z, yaw, pitch, fl, torch, ai in P:
                    pose(page, x, z, yaw, pitch, fl, torch, ai)
                    shot(page, name)
                    print(name, page.evaluate("JSON.stringify({s: window.__chut.ui.state, f: window.__chut.post.uniforms.uFlash.value, r: window.__chut.post.uniforms.uRed.value, p: window.__chut.game.st.player, ai:[window.__chut.game.ai.state, window.__chut.game.ai.x, window.__chut.game.ai.z], d: window.__chut.game.st.deaths})"))
                print('errors:', errs[:20])
            elif mode == 'ui':
                page.evaluate("document.getElementById('fade').style.transition='none'; document.getElementById('fade').style.opacity=0")
                for i in range(20): page.evaluate('window.__chut.render()')
                page.screenshot(path=os.path.join(OUT, 'ui_title.png'))
                page.evaluate("localStorage.removeItem('chut.settings')")
                page.evaluate("window.__chut.manualMode = true; window.__chut.autoDocs = true;")
                page.evaluate("document.getElementById('title').classList.remove('on'); document.getElementById('calib').classList.add('on')")
                time.sleep(0.3); page.screenshot(path=os.path.join(OUT, 'ui_calib.png'))
                page.evaluate("document.getElementById('calib').classList.remove('on'); window.__chut.start(false); document.getElementById('fade').style.transition='none'; document.getElementById('fade').style.opacity=0")
                for i in range(60): page.evaluate('window.__chut.advance(1/30)')
                pose(page, 23, 63, 1.62, -0.42, {}, False)
                page.evaluate("window.__chut.render()"); time.sleep(0.3)
                page.screenshot(path=os.path.join(OUT, 'ui_hud.png'))
                page.evaluate("window.__chut.openDoc('lettre')"); time.sleep(0.4)
                page.screenshot(path=os.path.join(OUT, 'ui_doc_lettre.png'))
                page.evaluate("window.__chut.closeDoc(); window.__chut.openDoc('journal')"); time.sleep(0.4)
                page.screenshot(path=os.path.join(OUT, 'ui_doc_journal.png'))
                page.evaluate("window.__chut.closeDoc(); document.getElementById('pause').classList.add('on')"); time.sleep(0.3)
                page.screenshot(path=os.path.join(OUT, 'ui_pause.png'))
                page.evaluate("document.getElementById('pause').classList.remove('on'); document.getElementById('options').classList.add('on')"); time.sleep(0.3)
                page.screenshot(path=os.path.join(OUT, 'ui_options.png'))
                page.evaluate("document.getElementById('options').classList.remove('on'); window.__chut.game.st.time = 1234; window.__chut.game.st.pages = 3; window.__chut.game.st.inv.push('cle_portail'); window.__chut.game.st.flags.desherbe = 1;")
                page.evaluate("(() => { const g = window.__chut.game; g.st.player.x = 57; g.st.player.z = 64.5; g.st.player.yaw = Math.PI; window.__chut.advance(1/30, {use:true}); })()")
                time.sleep(0.5); page.screenshot(path=os.path.join(OUT, 'ui_ending.png'))
                print('errors:', [e for e in errs if 'ReadPixels' not in e])
            elif mode == 'nan':
                print(page.evaluate("""(() => { const out=[]; window.__chut.world.scene.traverse(o => { const g=o.geometry; if(!g||!g.attributes||!g.attributes.position) return; const a=g.attributes.position.array; for(let i=0;i<a.length;i++) if(isNaN(a[i])) { out.push(o.type+' n='+a.length+' mat='+(o.material&&o.material.type)+' pos='+o.position.toArray().map(v=>v.toFixed(1))); break; } }); return out; })()"""))
            elif mode == 'perf':
                page.evaluate(MANUAL + " window.__chut.start(false);")
                pose(page, 57, 46, 0, 0, {'door1':1})
                t0 = time.time()
                for i in range(10): page.evaluate('window.__chut.render()')
                print('ms/frame (SwiftShader, 960x540):', (time.time()-t0)/10*1000)
                info = page.evaluate("(() => { const r = window.__chut.world; const i = document.getElementById('c').getContext('webgl2'); return 0; })()")
                calls = page.evaluate("(() => { window.__chut.render(); return 0 })()")
                print('errors:', errs)
            elif mode == 'bot':
                plan = sys.argv[2] if len(sys.argv) > 2 else 'B'
                page.evaluate(MANUAL + " window.__chut.start(false);")
                page.evaluate(f"window.__bot = window.__chut.makeBot('{plan}')")
                res = page.evaluate("""(() => { const c = window.__chut; let t = 0, frames = 0; const log = [];
                   while (t < 1800 && c.ui.state !== 'ending') {
                     if (c.ui.state === 'doc') c.closeDoc();
                     if (c.ui.state === 'dying') { c.advance(1/30); t += 1/30; continue; }
                     const inp = c.botInput(window.__bot, 1/30); c.advance(1/30, inp); t += 1/30; frames++;
                   }
                   return { ending: c.game.st.ending, t: Math.round(c.game.st.time), deaths: c.game.st.deaths, log: window.__bot.log, ui: c.ui.state }; })()""")
                print(json.dumps(res, ensure_ascii=False))
                print('errors:', errs[:20])
            b.close()
    finally:
        srv.terminate()
