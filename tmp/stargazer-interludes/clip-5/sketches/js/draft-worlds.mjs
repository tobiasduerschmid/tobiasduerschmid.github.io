// What the Architects see in their rings, painted flat: a small universe of stars, a calm warm sea, a whole green world.
//   const world = painted();  world.show('stars', seconds, { pull, burn, fog, warm });  world.map is its texture, painted in 640 x 640, the ring is the circle in it
import * as T from '/three/three.module.js';
import { lots, mix } from './draft-kit.mjs';

const N = 640, C = N/2, fine = 1.75, clamp = v => Math.min(1, Math.max(0, v)), colour = (a, b, t) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join()})`;
const lot = lots(33), specks = Array.from({ length:520 }, () => ({ a:6.283*lot(), r:18 + 300*lot()**.75, big:.8 + 2.6*lot()**4, late:lot(), hue:lot() }));

const stills = Object.fromEntries(await Promise.all(['tide', 'gravity', 'origin'].map(async name => { const image = new Image(); image.src = `/assets/stills/${name}.jpg`; await image.decode(); return [name, image]; })));

export function painted() {
  const sheet = Object.assign(document.createElement('canvas'), { width:N*fine, height:N*fine }), pen = sheet.getContext('2d'), map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  const glow = (x, y, r, rgb, share) => { if (r <= 0 || share <= 0) return; const g = pen.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${share})`); g.addColorStop(.4, `rgba(${rgb},${share*.35})`); g.addColorStop(1, `rgba(${rgb},0)`); pen.fillStyle = g; pen.fillRect(x - r, y - r, 2*r, 2*r); };
  const worlds = {
    /** PULL: gravity, 0 to 1, where everything falls into one point. BURN: how bright the stars are. FOG: gas that has not become a star. */
    stars(t, { pull = 0, burn = 1, fog = .3, red = 0 }) {
      pen.fillStyle = '#01020a'; pen.fillRect(0, 0, N, N); pen.globalCompositeOperation = 'lighter';
      const falls = pull**1.6;
      for (let i = 0; i < 9; i++) { const a = i*2.4 + t*.07, r = (70 + 26*i)*(1 - falls); glow(C + r*Math.cos(a), C + r*.7*Math.sin(a), 150*(1 - .8*falls), red ? i % 2 ? '220,90,50' : '190,50,70' : i % 2 ? '60,90,190' : '110,70,170', fog*.34); }
      for (const { a, r, big, late, hue } of specks) { const far = r*(1 - clamp(falls*1.5 - .5*late)), turn = a + t*(.10 + 14/(r + 40)) + 2.6*falls, x = C + far*Math.cos(turn), y = C + far*.78*Math.sin(turn), light = burn*(.55 + .45*Math.sin(t*2 + 40*late)); if (light > .02) { pen.fillStyle = hue < .5 ? `rgba(255,226,170,${light})` : `rgba(170,205,255,${light})`; pen.beginPath(); pen.arc(x, y, big*1.7, 0, 7); pen.fill(); if (big > 1.9) glow(x, y, big*7, hue < .5 ? '255,200,120' : '130,180,255', .5*light); } }
      glow(C, C, mix(90, 210, falls)*(1 - clamp((pull - .93)*16)), '255,214,150', burn*(.30 + .7*falls));
      pen.globalCompositeOperation = 'source-over';
    },
    /** Only water, from ice to a warm sea. */
    water(t, { warm = 0 }) { const g = pen.createLinearGradient(0, 0, 0, N); g.addColorStop(0, colour([196, 226, 246], [120, 226, 206], warm)); g.addColorStop(1, colour([40, 80, 130], [8, 110, 120], warm)); pen.fillStyle = g; pen.fillRect(0, 0, N, N); pen.lineWidth = 5; for (let j = 0; j < 17; j++) { pen.strokeStyle = `rgba(255,255,255,${.34 - .012*j})`; pen.beginPath(); for (let x = 0; x <= N; x += 12) pen.lineTo(x, 30 + 37*j + (3 + 13*warm)*Math.sin(x*.022 + t*(.3 + 1.7*warm) + j*1.3)); pen.stroke(); } },
    /** Stars that burn for a very long time, and a calm sea. WARM: from ice to a warm sea. */
    sea(t, { warm = 1 }) {
      const sky = pen.createLinearGradient(0, 0, 0, 390), sea = pen.createLinearGradient(0, 380, 0, N);
      sky.addColorStop(0, colour([6, 14, 40], [30, 30, 78], warm)); sky.addColorStop(.65, colour([20, 44, 84], [196, 112, 96], warm)); sky.addColorStop(1, colour([70, 110, 150], [255, 206, 138], warm));
      sea.addColorStop(0, colour([90, 130, 160], [255, 196, 124], warm)); sea.addColorStop(.16, colour([40, 78, 112], [70, 176, 168], warm)); sea.addColorStop(1, colour([8, 24, 48], [6, 74, 96], warm));
      pen.fillStyle = sky; pen.fillRect(0, 0, N, 390); pen.fillStyle = sea; pen.fillRect(0, 382, N, N - 382);
      for (let i = 0; i < 40; i++) { const { a, r, late } = specks[i]; pen.fillStyle = `rgba(255,246,226,${.5*late})`; pen.fillRect(C + r*Math.cos(a), 30 + 180*late, 2, 2); }
      const rgb = colour([190, 214, 240], [255, 226, 160], warm).slice(4, -1); pen.globalCompositeOperation = 'lighter'; glow(C, 292, 300, rgb, .55); pen.globalCompositeOperation = 'source-over'; pen.fillStyle = `rgb(${colour([226, 236, 250], [255, 244, 212], warm).slice(4, -1)})`; pen.beginPath(); pen.arc(C, 292, 74, 0, 7); pen.fill();
      for (const [far, tint] of [[0, [92, 66, 92]], [1, [58, 62, 84]]]) { pen.fillStyle = colour([40, 66, 96], tint, warm); pen.beginPath(); pen.moveTo(0, 386); for (let x = 0; x <= N; x += 16) pen.lineTo(x, 384 - (far ? 26 : 44)*Math.max(0, Math.sin(x*.012 + 2.1*far + 1) - .45) - 1); pen.lineTo(N, 386); pen.fill(); }
      for (let i = 0; i < 150; i++) { const u = specks[i].late, y = 390 + 246*u*u, wide = 8 + 60*u, x = C + (specks[i].hue - .5)*(90 + 330*u) + 10*Math.sin(t*.9 + i); pen.strokeStyle = `rgba(${rgb},${(.20 + .55*Math.max(0, Math.sin(t*1.3 + i*1.9)))*(1 - .5*u)})`; pen.lineWidth = 1 + 3*u; pen.beginPath(); pen.moveTo(x - wide/2, y); pen.lineTo(x + wide/2, y); pen.stroke(); }
    },
    /** What they found perfect, one picture after the other: STAGE 0 ocean worlds, 1 clear water down to the bottom, 2 a gentle star low over the sea, 3 a night full of stars. */
    paradise(t, { stage }) {
      const share = k => clamp(1 - Math.abs(stage - k)), scenes = [ocean, clear, evening, night]; pen.fillStyle = '#04122a'; pen.fillRect(0, 0, N, N);
      scenes.forEach((paint, k) => { const a = k < stage ? (stage - k < 1 ? 1 : 0) : share(k); if (a > .01) { pen.save(); pen.globalAlpha = a; paint(t, a); pen.restore(); } });
    },
    /** A whole green world that came from a little seagrass: meadows to the horizon, forests of tall grass, seeds in the light. */
    green(t) {
      const sky = pen.createLinearGradient(0, 0, 0, 420); sky.addColorStop(0, '#0c4a3a'); sky.addColorStop(.6, '#5fc487'); sky.addColorStop(1, '#eaffc0'); pen.fillStyle = sky; pen.fillRect(0, 0, N, N);
      pen.globalCompositeOperation = 'lighter'; glow(C + 40, 250, 300, '240,255,190', .55); pen.globalCompositeOperation = 'source-over';
      const hill = (i, x) => 290 + 52*i + (30 - 2*i)*Math.sin(x*.0085*(1 + .25*i) + 1.9*i) + 9*Math.sin(x*.031 + i);
      for (let i = 0; i < 7; i++) {
        const near = i/6, tint = colour([150, 222, 150], [6, 58, 30], near**.8), tall = 16 + 120*near**1.5;
        pen.fillStyle = tint; pen.beginPath(); pen.moveTo(0, N); for (let x = 0; x <= N; x += 12) pen.lineTo(x, hill(i, x)); pen.lineTo(N, N); pen.fill();
        pen.lineCap = 'round';
        for (let k = 0; k < 74; k++) { const own = specks[(k*7 + i*61) % 520], x = N*((k + own.late)/74), y = hill(i, x) + 4, high = tall*(.5 + own.hue)*(k % 9 ? 1 : 2.1), lean = high*(.20*Math.sin(t*1.1 + x*.02 + i) + .12); pen.strokeStyle = colour([176, 236, 150], [18, 104, 48], clamp(near + .3*own.late - .15)); pen.lineWidth = 1 + 6*near*(k % 9 ? .6 : 1.2); pen.beginPath(); pen.moveTo(x, y); pen.quadraticCurveTo(x + lean*.2, y - high*.6, x + lean, y - high); pen.stroke(); }
      }
      pen.globalCompositeOperation = 'lighter'; for (let i = 0; i < 60; i++) { const { a, r, late } = specks[200 + i]; glow(C + r*1.05*Math.cos(a + t*.05), (C + r*Math.sin(a) - t*12*(1 + late) + 8*N) % N, 5 + 8*late, '236,255,170', .5); } pen.globalCompositeOperation = 'source-over';
    },
  };
  // Layers of paradise. Each covers the whole picture, SHARE comes in with globalAlpha.
  const shade = (stops, from = 0, to = N) => { const g = pen.createLinearGradient(0, from, 0, to); for (const [at, tint] of stops) g.addColorStop(at, tint); return g; }, light = (x, y, r, rgb, a) => { pen.globalCompositeOperation = 'lighter'; glow(x, y, r, rgb, a); pen.globalCompositeOperation = 'source-over'; };
  function ocean(t) {
    pen.fillStyle = '#081634'; pen.fillRect(0, 0, N, N); for (const { a, r, big, hue, late } of specks.slice(0, 300)) { pen.fillStyle = hue < .5 ? 'rgba(255,240,214,.8)' : 'rgba(200,222,255,.8)'; pen.fillRect(C + 1.25*r*Math.cos(a), C + 1.25*r*Math.sin(a), big*.8, big*.8 + late*.3); } light(560, 120, 250, '255,220,150', .9);
    for (const [x, y, r, d] of [[250, 390, 168, 1], [492, 250, 74, 1.6], [430, 520, 48, 2.1], [130, 150, 58, 1.3], [330, 118, 32, 2.6]]) { const px = x + 5*d*Math.sin(t*.25), g = pen.createRadialGradient(px + r*.42, y - r*.42, r*.1, px, y, r); g.addColorStop(0, '#d8fff4'); g.addColorStop(.28, '#5fdccb'); g.addColorStop(.72, '#1583a6'); g.addColorStop(1, '#0a2c56'); pen.fillStyle = g; pen.beginPath(); pen.arc(px, y, r, 0, 7); pen.fill(); pen.save(); pen.clip(); pen.filter = `blur(${r*.07*fine}px)`; pen.strokeStyle = 'rgba(255,255,255,.55)'; pen.lineCap = 'round'; for (let k = 0; k < 6; k++) { pen.lineWidth = r*(.05 + .03*(k % 3)); pen.beginPath(); pen.ellipse(px - r*.3 + (k*37 + t*4*d) % r, y - r*.7 + k*r*.29, r*(.35 + .1*(k % 2)), r*.07, -.15, .2, 2.7); pen.stroke(); } pen.filter = 'none'; pen.restore(); light(px + r*.5, y - r*.5, r*.9, '190,255,240', .28); }
  }
  function clear(t) {
    // The sand of clip 4, deep under the clearest water; light goes down to the bottom.
    pen.fillStyle = shade([[0, '#c9fff2'], [.30, '#55dcd2'], [.62, '#1ea9bb'], [1, '#0f7f9a']]); pen.fillRect(0, 0, N, N); const a = pen.globalAlpha; pen.globalAlpha = .85*a; pen.drawImage(stills.tide, 160, 250, 960, 470, -60 + 6*Math.sin(t*.2), 330, 760, 350); pen.globalAlpha = a; pen.globalCompositeOperation = 'soft-light'; pen.fillStyle = '#28e0d0'; pen.fillRect(0, 300, N, N); pen.globalCompositeOperation = 'source-over'; pen.fillStyle = shade([[0, 'rgba(64,214,208,1)'], [.55, 'rgba(48,196,200,.55)'], [1, 'rgba(30,170,190,.10)']], 300, 560); pen.fillRect(0, 300, N, 300);
    pen.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const x = 40 + 70*i + 26*Math.sin(t*.35 + i*2), w = 16 + 22*((i*5) % 4)/3, g = shade([[0, `rgba(230,255,244,${.34 + .14*Math.sin(t*.6 + i*1.7)})`], [1, 'rgba(200,255,240,0)']], 0, 600); pen.fillStyle = g; pen.beginPath(); pen.moveTo(x, -10); pen.lineTo(x + w, -10); pen.lineTo(x + w*2.6 - 120, 620); pen.lineTo(x - 130, 620); pen.fill(); }
    pen.strokeStyle = 'rgba(235,255,240,.13)'; pen.lineWidth = 5; for (let j = 0; j < 9; j++) { pen.beginPath(); for (let x = 0; x <= N; x += 10) pen.lineTo(x, 430 + 22*j + 8*Math.sin(x*.035 + t*.9 + j*2.1) + 5*Math.sin(x*.08 - t*.6 + j)); pen.stroke(); } pen.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 26; i++) { const { late, hue } = specks[i + 40], x = (late*900 + t*(16 + 9*hue)) % 760 - 60, y = 190 + 150*hue + 9*Math.sin(t*1.3 + i), k = 5 + 5*late; pen.fillStyle = i % 3 ? 'rgba(255,214,120,.95)' : 'rgba(255,140,110,.95)'; pen.beginPath(); pen.ellipse(x, y, k*1.5, k*.65, 0, 0, 7); pen.fill(); pen.beginPath(); pen.moveTo(x - k*1.2, y); pen.lineTo(x - k*2.4, y - k*.7); pen.lineTo(x - k*2.4, y + k*.7); pen.fill(); }
  }
  function waters(t, rgb, much, wide) { for (let i = 0; i < 210; i++) { const u = specks[i].late, y = 384 + 256*u**1.7, w = 6 + 74*u, x = C + (specks[i].hue - .5)*(wide + 420*u) + 9*Math.sin(t*.8 + i); pen.strokeStyle = `rgba(${rgb},${much*(.22 + .6*Math.max(0, Math.sin(t*1.2 + i*1.9)))*(1 - .4*u)})`; pen.lineWidth = .9 + 2.6*u; pen.beginPath(); pen.moveTo(x - w/2, y); pen.lineTo(x + w/2, y); pen.stroke(); } }
  function evening(t) {
    pen.fillStyle = shade([[0, '#27386f'], [.42, '#7c5c96'], [.78, '#d9835f'], [1, '#f3b264']], 0, 384); pen.fillRect(0, 0, N, 386); pen.fillStyle = shade([[0, '#f2b468'], [.12, '#5fb9a6'], [.45, '#2fa7a8'], [1, '#0d6480']], 384, N); pen.fillRect(0, 384, N, N);
    for (const { a, r, late } of specks.slice(60, 130)) { pen.fillStyle = `rgba(255,244,222,${.7*late})`; pen.fillRect(C + 1.3*r*Math.cos(a), 160*late, 1.8, 1.8); } const g = pen.createRadialGradient(118, 96, 4, 104, 110, 46); g.addColorStop(0, '#d9fff2'); g.addColorStop(.6, '#5cbfc4'); g.addColorStop(1, 'rgba(60,110,150,.75)'); pen.fillStyle = g; pen.beginPath(); pen.arc(104, 110, 44, 0, 7); pen.fill();
    pen.strokeStyle = 'rgba(255,220,190,.30)'; pen.lineCap = 'round'; for (let i = 0; i < 7; i++) { pen.lineWidth = 5 + 3*(i % 3); pen.beginPath(); pen.moveTo(30 + 80*i + 3*t, 232 + 17*((i*3) % 5)); pen.lineTo(150 + 88*i + 3*t, 230 + 17*((i*3) % 5)); pen.stroke(); }
    light(C + 30, 316, 300, '255,170,84', .42); const disc = pen.createRadialGradient(C + 30, 316, 0, C + 30, 316, 92); disc.addColorStop(0, '#fffbe6'); disc.addColorStop(.80, '#ffe9b0'); disc.addColorStop(.90, 'rgba(255,214,140,.95)'); disc.addColorStop(1, 'rgba(255,206,130,0)'); pen.fillStyle = disc; pen.beginPath(); pen.arc(C + 30, 316, 92, 0, 7); pen.fill(); pen.fillStyle = 'rgba(255,222,158,.55)'; pen.fillRect(0, 380, N, 5); waters(t, '255,240,196', 1.15, 130);
  }
  function night(t) {
    pen.fillStyle = '#081640'; pen.fillRect(0, 0, N, N); const a = pen.globalAlpha, sky_ = (flip, share) => { pen.save(); pen.beginPath(); pen.rect(0, flip ? 384 : 0, N, flip ? N - 384 : 385); pen.clip(); if (flip) { pen.translate(0, 768); pen.scale(1, -1); } pen.globalCompositeOperation = 'lighter'; pen.globalAlpha = a*share; pen.translate(C + 30, 150); pen.rotate(-.42 + .014*(t - 200)); const breathes = 1.06 + .04*Math.sin(t*.25); pen.scale(breathes, breathes); pen.drawImage(stills.gravity, -760, -290, 1520, 855); pen.restore(); pen.save(); pen.globalCompositeOperation = 'lighter'; pen.globalAlpha = a*share; for (const { a:q, r, big, late, hue } of specks) { const drift = q + .022*(t - 200)*(.6 + .8*late), x = C + 1.5*r*Math.cos(drift), y0 = 200 + 1.05*r*Math.sin(drift); if (y0 > 380 || y0 < 0) continue; const y = flip ? 768 - y0 : y0; pen.fillStyle = hue < .4 ? 'rgba(255,228,180,.95)' : 'rgba(214,230,255,.95)'; if (flip) pen.fillRect(x - 5 + 4*Math.sin(t*1.4 + y*.2), y, 10, 1.6); else { pen.beginPath(); pen.arc(x, y, big*(.75 + .2*Math.sin(t*2 + 30*late)), 0, 7); pen.fill(); if (big > 1.6) glow(x, y, big*9, hue < .4 ? '255,214,150' : '160,195,255', .55); } } pen.restore(); };
    sky_(false, .46); sky_(true, .30); pen.fillStyle = 'rgba(20,70,130,.35)'; pen.fillRect(0, 384, N, N); light(C, 384, 420, '150,185,255', .16); pen.globalCompositeOperation = 'lighter'; for (let k = 0; k < 5; k++) { pen.strokeStyle = `rgba(170,205,255,${.10 + .05*Math.sin(t*.7 + k*2)})`; pen.lineWidth = 5 + 4*k; pen.beginPath(); for (let x = 0; x <= N; x += 12) pen.lineTo(x, 404 + 11*k*k + 14*k + (2 + 2.4*k)*Math.sin(x*(.030 - .004*k) - t*(.9 + .12*k) + k*1.9)); pen.stroke(); } pen.globalCompositeOperation = 'source-over'; waters(t*1.3, '215,232,255', 1.35, 420);
  }
  return { map, canvas:sheet, show(kind, seconds, state = {}) { pen.setTransform(fine, 0, 0, fine, 0, 0); pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; worlds[kind](seconds, state); map.needsUpdate = true; } };
}
