# Bande-annonce : images rendues par le jeu lui-même (caméra scriptée), audio rendu hors ligne par le moteur
# sonore du jeu (OfflineAudioContext), cartons titres en EB Garamond. Usage : python3 tests/trailer.py [--test]
import sys, os, math, json, base64, time, subprocess, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw, ImageFont
import browser as B  # noqa : réutilise serve/open_page (le module ne lance rien à l'import, voir garde)

FPS = 24
W, H = 960, 540
TEST = '--test' in sys.argv
OUT = os.path.join(B.ROOT, 'captures', 'trailer')
FONT = os.path.join(B.ROOT, 'tests', 'fonts', 'eb-garamond-latin-400-normal.woff')
FONTI = os.path.join(B.ROOT, 'tests', 'fonts', 'eb-garamond-latin-400-italic.woff')
pi = math.pi
ease = lambda t: t * t * (3 - 2 * t)
lerp = lambda a, b, t: a + (b - a) * t

def card(lines, big=False):
    im = Image.new('RGB', (W, H), (3, 3, 4)); d = ImageDraw.Draw(im)
    if big:
        f = ImageFont.truetype(FONT, 170); txt = 'Chut'
        bb = d.textbbox((0, 0), txt + '.', font=f); x = (W - (bb[2] - bb[0])) / 2; y = H / 2 - 150
        d.text((x, y), txt, font=f, fill=(239, 230, 210)); tw = d.textlength(txt, font=f)
        d.text((x + tw, y), '.', font=f, fill=(179, 38, 30))
        f2 = ImageFont.truetype(FONTI, 30)
        for i, l in enumerate(lines):
            w = d.textlength(l, font=f2); d.text(((W - w) / 2, H / 2 + 70 + i * 40), l, font=f2, fill=(160, 150, 132))
        return im
    f = ImageFont.truetype(FONTI, 44)
    for i, l in enumerate(lines):
        w = d.textlength(l, font=f); d.text(((W - w) / 2, H / 2 - 30 * len(lines) + i * 58), l, font=f, fill=(222, 212, 190))
    return im

# Plans : (type, durée, données). Les fonctions de pose reçoivent u ∈ [0,1].
SHOTS = [
    ('game', 5.0, dict(name='hall', torch=0, flags={}, pose=lambda u: (57, lerp(51, 57.5, ease(u)), pi + 0.05 * math.sin(u * 3), 0.1), ai=(70, 46.5, 0), agit=0.1)),
    ('card', 2.5, ['Bibliothèque municipale Delorme', '23 h 47']),
    ('game', 4.5, dict(name='reveil', torch=0, flags={}, pose=lambda u: (23.4, 62.8, 1.5 + 0.15 * u, lerp(-0.45, -0.25, u)), ai=(70, 46.5, 0), agit=0.1)),
    ('card', 2.0, ['Les portes sont verrouillées.']),
    ('game', 5.0, dict(name='magasins', torch=1, flags={'door1': 1}, pose=lambda u: (lerp(62, 52, u), 25 + 0.04 * math.sin(u * 40), pi / 2 + 0.06 * math.sin(u * 5), 0.02 + 0.015 * math.sin(u * 40)), ai=(84, 3, 0), agit=0.1, walk=True)),
    ('card', 2.0, ['Il ne voit rien.']),
    ('game', 5.5, dict(name='apparition', torch=1, flags={'door1': 1}, pose=lambda u: (52, 25, pi / 2 + 0.03 * math.sin(u * 7), 0.06), ai=lambda u: (lerp(35, 42.5, u), 25, pi / 2 + pi), agit=0.3)),
    ('card', 2.0, ['Il entend tout.']),
    ('game', 3.0, dict(name='livre', torch=1, flags={'door1': 1}, pose=lambda u: (63.2, lerp(44.2, 43.3, ease(u)), 0.05, -0.08), ai=(84, 3, 0), agit=0.1)),
    ('game', 4.0, dict(name='reserve', torch=1, flags={'door1': 1, 'door2': 1}, pose=lambda u: (lerp(24.5, 21, u), 13, pi / 2 - 0.25 + 0.4 * u, -0.05), ai=(84, 3, 0), agit=0.1, walk=True)),
    ('game', 3.5, dict(name='poursuite', torch=1, flags={'door1': 1}, pose=lambda u: (44, 25, pi / 2 + 0.05 * math.sin(u * 30), 0.12), ai=lambda u: (lerp(24, 42.6, u ** 1.3), 25, pi / 2 + pi), agit=1, shake=True)),
    ('black', 0.6, None),
    ('title', 4.4, ['Il ne voit rien. Il entend tout.', 'Ne courez jamais.']),
]
if TEST: SHOTS = [(t, min(d, 0.5), x) for t, d, x in SHOTS]

AUDIO_JS = r"""
async (spec) => {
  const A = window.__chut.audio.constructor; const a = new A();
  const sr = 44100, dur = spec.dur;
  a.ctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr); a._build(a.ctx); a.ok = true;
  a.setVolumes({ master: 0.9, music: 0.9, sfx: 0.9 });
  const ev = spec.events; let k = 0; const dt = 0.05;
  for (let t = dt; t < dur - 0.01; t += dt) {
    const T = Math.round(t / dt) * dt;
    a.ctx.suspend(T).then(() => {
      const s = spec.state(T);
      a.update(dt, s);
      while (k < ev.length && ev[k][0] <= T) { const [, name, arg] = ev[k++]; if (name === 'step') a.step(arg, 'walk'); else if (name === 'stinger') a.stinger(arg); else if (name === 'whisper') a.whisper(); else if (name === 'creak') a.creak(null, null, arg); else if (name === 'heart') a.heart(arg); else a.sfx(name); }
      a.ctx.resume();
    });
  }
  const buf = await a.ctx.startRendering();
  // WAV 16 bits
  const n = buf.length, ch = 2, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); ws(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const L = buf.getChannelData(0), R = buf.getChannelData(1); let peak = 0, sum = 0;
  for (let i = 0; i < n; i++) { for (const [c, d] of [[0, L], [1, R]]) { const v = Math.max(-1, Math.min(1, d[i])); peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; out.setInt16(44 + (i * ch + c) * 2, v * 32767, true); } }
  let bin = ''; const u8 = new Uint8Array(out.buffer); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return { wav: btoa(bin), peak, rms: Math.sqrt(sum / (n * 2)) };
}
"""

def main():
    if os.path.exists(OUT): shutil.rmtree(OUT)
    os.makedirs(OUT)
    # Chronologie
    t0 = 0; timeline = []
    for kind, dur, data in SHOTS: timeline.append((t0, kind, dur, data)); t0 += dur
    total = t0
    srv = B.serve(); time.sleep(0.8)
    try:
        with B.sync_playwright() as p:
            b, page, errs = B.open_page(p, W, H)
            page.evaluate(B.MANUAL + " window.__chut.start(false); document.getElementById('fade').style.opacity=0; document.getElementById('hud').classList.remove('on');")
            page.evaluate(f"window.__chut.setSize({W},{H})")
            fi = 0
            for (start, kind, dur, data) in timeline:
                n = int(round(dur * FPS))
                if kind in ('card', 'black', 'title'):
                    im = card(data, big=(kind == 'title')) if kind != 'black' else Image.new('RGB', (W, H), (0, 0, 0))
                    for i in range(n):
                        u = i / max(1, n - 1); a = min(1, u * 4, (1 - u) * 4) if kind == 'card' else (min(1, u * 3) if kind == 'title' else 0)
                        Image.blend(Image.new('RGB', (W, H), (0, 0, 0)), im, a).save(os.path.join(OUT, f'f{fi:05d}.jpg'), quality=92); fi += 1
                    continue
                d = data
                page.evaluate(f"(() => {{ const g = window.__chut.game; g.st.flags = Object.assign({{}}, {json.dumps(d['flags'])}); g.st.flags.torch = 1; g.st.flags.torchOff = {0 if d['torch'] else 1}; g.ai.state = 'dormant'; window.__chut.ui.forceAgit = {d['agit']}; }})()")
                for i in range(n):
                    u = i / max(1, n - 1)
                    x, z, yaw, pitch = d['pose'](u)
                    ai = d['ai'](u) if callable(d['ai']) else d['ai']
                    shake = 'window.__chut.ui.shake = 0.5 + u*0.6;' if d.get('shake') else ''
                    js = f"""(() => {{ const c = window.__chut, g = c.game; Object.assign(g.st.player, {{x:{x}, z:{z}, yaw:{yaw}, pitch:{pitch}}});
                        g.ai.x = {ai[0]}; g.ai.z = {ai[1]}; g.ai.yaw = {ai[2]}; {shake.replace('u*', str(u) + '*')}
                        g.moving = {str(bool(d.get('walk'))).lower()}; c.advance(1/{FPS}, {{mx:0,mz:0,dyaw:0,dpitch:0}});
                        Object.assign(g.st.player, {{x:{x}, z:{z}, yaw:{yaw}, pitch:{pitch}}}); g.ai.x = {ai[0]}; g.ai.z = {ai[1]}; g.ai.yaw = {ai[2]};
                        c.render(); return document.getElementById('c').toDataURL('image/jpeg', 0.92); }})()"""
                    if i == 0:  # amorcer l'état (inertie de la lampe, peur)
                        for _ in range(6): page.evaluate(js)
                    data_url = page.evaluate(js)
                    open(os.path.join(OUT, f'f{fi:05d}.jpg'), 'wb').write(base64.b64decode(data_url.split(',')[1])); fi += 1
                print('plan', d['name'], 'ok', fi, flush=True)
            # Audio
            ev = []
            def at(name): return next(s for s in timeline if s[3] and isinstance(s[3], dict) and s[3]['name'] == name)
            for (start, kind, dur, data) in timeline:
                if kind == 'card': ev.append([start + 0.05, 'stinger', 0.35])
                if kind == 'title': ev.append([start + 0.1, 'bell', 0])
            s = at('hall'); ev += [[s[0] + 1.5 + k * 0.62, 'step', 'marbre'] for k in range(5)]
            s = at('magasins'); ev += [[s[0] + 0.2 + k * 0.55, 'step', 'bois'] for k in range(9)] + [[s[0] + 2.5, 'creak', 0.3]]
            s = at('apparition'); ev += [[s[0] + 1.2, 'whisper', 0], [s[0] + 3.5, 'whisper', 0], [s[0] + 4.2, 'heart', 0.5], [s[0] + 5.0, 'heart', 0.6]]
            s = at('livre'); ev += [[s[0] + 2.2, 'page', 0]]
            s = at('reserve'); ev += [[s[0] + 0.3 + k * 0.6, 'step', 'pierre'] for k in range(6)]
            s = at('poursuite'); ev += [[s[0] + 0.05, 'stinger', 1.1], [s[0] + 1.0, 'heart', 0.9], [s[0] + 1.6, 'heart', 1.0], [s[0] + 2.2, 'heart', 1.0], [s[0] + 3.3, 'bookFall', 0]]
            ev.sort(key=lambda e: e[0])
            segs = [[st, st + du, dd['name'] if isinstance(dd, dict) else kind] for st, kind, du, dd in timeline]
            state_js = "(T) => { const segs = " + json.dumps(segs) + """; const s = segs.find(x => T >= x[0] && T < x[1]) || segs[segs.length-1]; const u = (T - s[0]) / (s[1]-s[0]);
               const n = s[2]; const app = n === 'apparition', ch = n === 'poursuite';
               return { px: 52, pz: 25, yaw: Math.PI/2, lx: app ? 35 + 7.5*u : ch ? 24 + 18.6*Math.pow(u,1.3) : 200, lz: 25, ldist: app ? 15 : ch ? 20 - 18*u : 99, agit: ch ? 1 : 0.3, danger: app ? 0.3 + 0.3*u : ch ? 1 : n === 'title' ? 0 : 0.1, chase: ch, zone: n === 'hall' ? 'hall' : n === 'reserve' ? 'reserve' : 'magasins', inMenu: n === 'title' || n === 'black', lecteurAudible: app || ch }; }"""
            res = page.evaluate(f"(async () => {{ const spec = {{ dur: {total}, events: {json.dumps(ev)}, state: {state_js} }}; return await ({AUDIO_JS})(spec); }})()")
            open(os.path.join(OUT, 'audio.wav'), 'wb').write(base64.b64decode(res['wav']))
            print('audio peak', round(res['peak'], 3), 'rms', round(res['rms'], 4), flush=True)
            print('errors:', [e for e in errs if 'ReadPixels' not in e][:10])
            b.close()
    finally:
        srv.terminate()
    dst = os.path.join(B.ROOT, 'captures', 'CHUT_bande-annonce.mp4' if not TEST else 'trailer_test.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(OUT, 'f%05d.jpg'), '-i', os.path.join(OUT, 'audio.wav'),
                    '-vf', 'scale=1280:720:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', dst], check=True)
    print('vidéo :', dst)

if __name__ == '__main__':
    main()
