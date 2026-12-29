// What the rough film shows as a flat drawing: the last plate half full, the clear glass, the seven years of a flower, what is left of thirteen, the cicadas on Earth, the ship at night
// with one lit window, and the rock that hit it.
import * as T from '/three/three.module.js';
import { ease, lots, mix, write } from './draft-kit.mjs';

const W = 1280, H = 720;

export async function createFlat() {
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, .1, 10), sheet = Object.assign(document.createElement('canvas'), { width:W, height:H }), pen = sheet.getContext('2d'), map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  scene.add(new T.Mesh(new T.PlaneGeometry(16, 9), new T.MeshBasicMaterial({ map }))); camera.position.z = 5;
  scene.userData.look = { shade:0, bloom:.35, vignette:.6, grain:.5, warmth:0 };
  const lot = lots(41), stars = Array.from({ length:520 }, () => [lot(), lot(), .5 + 1.4*lot()**4, .25 + .75*lot()]), marks = Array.from({ length:4200 }, () => lot());
  const glow = (x, y, r, colour, share) => { const g = pen.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, colour.replace('A', share)); g.addColorStop(1, colour.replace('A', 0)); pen.fillStyle = g; pen.fillRect(x - r, y - r, 2*r, 2*r); };
  const line = (points, close) => { pen.beginPath(); points.forEach(([a, b], i) => i ? pen.lineTo(a, b) : pen.moveTo(a, b)); if (close) pen.closePath(); };
  const sky = (drift, strong = 1) => stars.forEach(([x, y, r, light]) => { pen.fillStyle = `rgba(220,230,255,${light*strong})`; pen.fillRect(((x + drift) % 1)*W, y*H, r, r); });

  /** A plate of glass: its edges catch the light. WRITTEN is how much of it is full of marks. */
  function plate({ written = 0, edge = 1, grow = 1, lit = 1, gold = 0 }) {
    const w = 980*grow, h = 551*grow, x = (W - w)/2, y = (H - h)/2, pitch = 15*grow, rows = Math.floor(h/pitch) - 3, across = Math.floor(w/(9*grow)) - 6;
    const sheen = pen.createLinearGradient(x, y, x + w, y + h);
    for (const [at, share] of [[0, .10], [.45, .02], [.52, .09], [.60, .02], [1, .06]]) sheen.addColorStop(at, `rgba(130,180,230,${share*lit})`);
    pen.fillStyle = sheen; pen.fillRect(x, y, w, h);
    pen.fillStyle = `rgba(255,214,140,${.85*lit})`;
    for (let i = 0; i < Math.floor(rows*across*written); i++) { const row = Math.floor(i/across), a = marks[(i*7) % marks.length]; if (a < .16) continue; const px = x + 24*grow + (i % across)*9*grow, py = y + 24*grow + row*pitch; pen.fillRect(px, py + (a > .6 ? 3*grow : 0), (a > .8 ? 5 : 2.4)*grow, (a > .45 && a < .75 ? 7 : 2.6)*grow); }
    pen.lineWidth = 2.4; pen.strokeStyle = `rgba(150,205,255,${.75*edge})`; pen.strokeRect(x, y, w, h);
    pen.lineWidth = 1.2; pen.strokeStyle = `rgba(200,230,255,${.35*edge})`; pen.strokeRect(x + 6, y + 6, w - 12, h - 12);
    if (gold) { pen.lineWidth = 4; pen.strokeStyle = `rgba(255,190,90,${gold})`; line([[x + w, y + h*.12], [x + w, y + h*.88]]); pen.stroke(); glow(x + w, y + h/2, 170, 'rgba(255,170,70,A)', .22*gold); }
  }
  // --- The years of the flowers ---
  const yearX = n => 92 + 91.5*(n - 1), bed = 566, primes = [2, 3, 5, 7, 11, 13];
  function fish(x, y, size, colour, share, flap) {
    if (share <= .01) return;
    pen.save(); pen.globalAlpha = share; pen.translate(x, y); pen.scale(size, size); pen.fillStyle = colour; pen.beginPath(); pen.ellipse(0, 0, 26, 14, 0, 0, 7); pen.fill(); pen.beginPath(); pen.moveTo(-20, 0); pen.lineTo(-42, -13 + 5*flap); pen.lineTo(-42, 13 + 5*flap); pen.closePath(); pen.fill(); pen.fillStyle = '#071322'; pen.beginPath(); pen.arc(14, -4, 3.4, 0, 7); pen.fill(); pen.restore();
  }
  /** OPEN 0 to 1; GONE: eaten, only the stalk is left; GLOWS: it is one of those that are left. */
  function flower(x, open, gone = 0, glows = 0, size = 1) {
    pen.save(); pen.translate(x, bed); pen.strokeStyle = '#3d8f5c'; pen.lineWidth = 5; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(0, 0); pen.quadraticCurveTo(-5, -22, 0, -44*(1 - .35*gone)); pen.stroke(); pen.beginPath(); pen.moveTo(0, -12); pen.quadraticCurveTo(15, -18, 20, -31); pen.stroke();
    pen.translate(0, -46); if (glows) glow(0, -8, 74*glows, 'rgba(255,240,200,A)', .8*glows);
    pen.globalAlpha = 1 - gone; pen.scale(size*(1 - .5*gone), size*(1 - .5*gone));
    for (let i = 0; i < 7; i++) { const a = mix(.09, .46, open)*(i - 3); pen.save(); pen.rotate(a); pen.fillStyle = i % 2 ? '#fff6ee' : '#ffdccb'; pen.beginPath(); pen.ellipse(0, mix(-15, -21, open), mix(4.2, 8.5, open), mix(16, 21, open), 0, 0, 7); pen.fill(); pen.restore(); }
    pen.restore();
  }
  function sea() {
    const water = pen.createLinearGradient(0, 0, 0, H); water.addColorStop(0, '#0b2f52'); water.addColorStop(.7, '#07213c'); water.addColorStop(1, '#041322'); pen.fillStyle = water; pen.fillRect(0, 0, W, H);
    pen.fillStyle = '#8a7552'; pen.beginPath(); pen.moveTo(0, H); for (let x = 0; x <= W; x += 16) pen.lineTo(x, bed + 5*Math.sin(x*.05) + 2); pen.lineTo(W, H); pen.fill(); pen.fillStyle = 'rgba(4,14,26,.45)'; pen.fillRect(0, bed + 40, W, H);
  }
  const numbers = lit => { for (let n = 1; n <= 13; n++) write(pen, String(n), yearX(n), bed + 34, lit(n) ? 32 : 24, lit(n) ? '#fff3c4' : '#b9c7d8'); };

  const views = {
    'half full':({ seconds:s }) => plate({ written:.5, grow:1.02 + .012*s }),
    clear:({ seconds:s }) => plate({ written:.5, grow:1.10 - .012*s, lit:mix(.9, .5, ease(0, 3, s)), edge:.9 }),
    ship({ seconds:s }) {
      for (const [a, b, r, c, share] of [[420, 430, 620, 'rgba(70,60,150,A)', .55], [860, 300, 560, 'rgba(120,70,140,A)', .42], [240, 250, 420, 'rgba(40,80,170,A)', .40], [1000, 520, 420, 'rgba(60,70,160,A)', .40]]) glow(a, b, r, c, share);
      sky(.004*s); const x = 120 + 5*s, y = 392, moved = points => points.map(([a, b]) => [x + a, y + b]); glow(1130, 150, 260, 'rgba(255,150,50,A)', .28); glow(1130, 150, 46, 'rgba(255,214,130,A)', .95);
      // A long dark hull with two arches, and a little light of the star on its back.
      const hull = [[0, 0], [70, -26], [240, -34], [300, -58], [470, -62], [540, -40], [760, -34], [860, -52], [960, -30], [1010, -6], [960, 20], [760, 34], [480, 44], [250, 34], [80, 22]];
      pen.fillStyle = '#05070c'; line(moved(hull), true); pen.fill();
      pen.lineWidth = 15; pen.strokeStyle = '#05070c'; for (const a of [330, 620]) { pen.beginPath(); pen.ellipse(x + a, y - 14, 52, 118, 0, 0, 7); pen.stroke(); }
      pen.strokeStyle = 'rgba(255,190,110,.55)'; pen.lineWidth = 2; line(moved(hull.slice(1, 10))); pen.stroke(); for (const a of [330, 620]) { pen.beginPath(); pen.ellipse(x + a, y - 14, 59, 125, 0, -1.9, -.4); pen.stroke(); }
      pen.fillStyle = 'rgba(70,90,120,.5)'; for (let i = 0; i < 26; i++) pen.fillRect(x + 130 + 30*i, y - 6 + 4*Math.sin(i), 7, 3);
      glow(x + 846, y - 26, 110, 'rgba(255,170,70,A)', .55); pen.fillStyle = '#ffe2a6'; pen.fillRect(x + 835, y - 32, 22, 11);
    },
    /** One flower for every year. Whoever comes by every second and whoever comes by every third year meet in the sixth. In the seventh there is nobody. */
    years({ time, seconds:s, cues }) {
      // Higher than the others, because the captions have two rows here.
      sea(); pen.drawImage(sheet, 0, 660, W, 60, 0, 620, W, 100); pen.translate(0, -44); sea(); const at = n => 178 + 154*(n - 1), last = ease(cues.seventh, cues.seventh + .9, time), full = ease(cues.three + .4, cues.three + .8, time)*(1 - .75*last), eaten = ease(cues.eat - .1, cues.eat + .8, time), opens = ease(.3, 1.3, s), light = (x, colour, share) => { const g = pen.createLinearGradient(0, 120, 0, bed + 50); g.addColorStop(0, `rgba(${colour},0)`); g.addColorStop(.5, `rgba(${colour},${.20*share})`); g.addColorStop(1, `rgba(${colour},${.30*share})`); pen.fillStyle = g; pen.fillRect(x - 72, 120, 144, bed - 70); };
      light(at(6), '255,120,110', full); light(at(7), '255,244,200', last);
      for (let n = 1; n <= 7; n++) flower(at(n), n === 6 ? opens : n === 7 ? last : 0, n === 6 ? eaten : 0, n === 7 ? 1.3*last : 0, n === 7 ? 1.2 + .7*last : n === 6 ? 1.7 : 1.15);
      [[2, '#8fd3ff', 400, 1.35, 'two'], [3, '#ffd36b', 270, 1.7, 'three']].forEach(([every, colour, y, size, cue], lane) => {
        const from = cues[cue] - .1; for (let n = every; n <= 6; n += every) { const k = n/every, on = ease(from + .12*k, from + .12*k + .4, time), down = n === 6 ? ease(cues.eat - .35, cues.eat + .35, time)*(1 - ease(cues.eat + .5, cues.eat + 1.2, time)) : 0; fish(at(n) - 70*(1 - on) + 4*Math.sin(time*2.2 + n + lane) + down*(lane - .5)*70, mix(y, bed - 96, down) + 4*Math.cos(time*1.7 + n), size, colour, on*mix(n === 6 ? 1 : .75, n === 6 ? 1 : .40, full), Math.sin(time*9 + n)); }
        write(pen, `every ${every} years`, 104, y + 2, 24, colour, ease(from, from + .4, time));
      });
      for (let n = 1; n <= 7; n++) { const lit = n === 6 && full > .5 || n === 7 && last > .5; write(pen, String(n), at(n), bed + 36, lit ? 40 : 30, lit ? '#fff3c4' : '#b9c7d8'); }
      if (last > .3) write(pen, 'nobody', at(7), 330, 32, '#fff3c4', last);
    },
    /** What is left when everything else gets eaten: the fish go on by twos and threes, and only the primes stay. */
    sieve({ time, seconds:s, cues }) {
      sea(); const from = cues.left - .5, end = cues.eaten + .5, at = n => n < 2 ? from : mix(from, end, (n - 2)/10), left = ease(cues.eaten + .1, cues.eaten + 1.1, time);
      for (let n = 1; n <= 13; n++) { const prime = primes.includes(n), gone = prime ? 0 : ease(at(n) - .05, at(n) + .3, time); flower(yearX(n), ease(.2, .9, s), n === 1 ? ease(from - .4, from, time) : gone, prime ? left : 0, prime ? 1 + .35*left : .95); }
      [[2, '#8fd3ff', .9], [3, '#ffd36b', 1.0]].forEach(([every, colour, size], k) => {
        const reached = mix(2, 12, Math.min(1, Math.max(0, (time - from)/(end - from)))), step = Math.max(1, reached/every), i = Math.floor(step), t = step - i, x = mix(yearX(Math.min(12, i*every)), yearX(Math.min(12, (i + 1)*every)), t*t*(3 - 2*t));
        for (let n = every*2; n <= 12; n += every) if (time > at(n)) { pen.strokeStyle = colour; pen.globalAlpha = .5*(1 - .7*left); pen.lineWidth = 3; pen.setLineDash([3, 9]); pen.beginPath(); pen.moveTo(yearX(n - every), bed - 74 - 26*k); pen.quadraticCurveTo((yearX(n) + yearX(n - every))/2, bed - 200 - 90*k, yearX(n), bed - 74 - 26*k); pen.stroke(); pen.setLineDash([]); pen.globalAlpha = 1; }
        fish(x, bed - 74 - 26*k - (60 + 34*k)*Math.sin(Math.PI*t), size, colour, ease(.4, 1.0, s)*(1 - left), Math.sin(time*11));
      });
      numbers(n => primes.includes(n) && left > .4);
    },
    /** The same trick on Earth: cicadas on a tree in the evening. */
    cicadas({ time, seconds:s, duration }) {
      const sky = pen.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#2b2a56'); sky.addColorStop(.55, '#b4574a'); sky.addColorStop(.8, '#f6b25e'); sky.addColorStop(1, '#5a3a24'); pen.fillStyle = sky; pen.fillRect(0, 0, W, H); glow(330, 520, 330, 'rgba(255,220,140,A)', .8); pen.fillStyle = '#ffe9b0'; pen.beginPath(); pen.arc(330, 520, 58, 0, 7); pen.fill();
      pen.fillStyle = '#1a120d'; for (let k = 0; k < 3; k++) { pen.beginPath(); pen.moveTo(0, H); for (let x = 0; x <= W; x += 20) pen.lineTo(x, 570 + 44*k - 22*Math.sin(x*.006 + k*2)); pen.lineTo(W, H); pen.fill(); }
      const zoom = 1 + .05*s/duration; pen.save(); pen.translate(860, 330); pen.scale(zoom, zoom); pen.translate(-860, -330); pen.fillStyle = '#4a3020'; pen.beginPath(); pen.moveTo(760, H + 20); pen.quadraticCurveTo(800, 360, 790, -20); pen.lineTo(1010, -20); pen.quadraticCurveTo(990, 360, 1050, H + 20); pen.fill(); pen.lineWidth = 46; pen.strokeStyle = '#4a3020'; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(820, 250); pen.quadraticCurveTo(620, 190, 470, 70); pen.stroke();
      const cicada = (x, y, a, z, i) => { const buzz = .05*Math.sin(time*46 + i); pen.save(); pen.translate(x, y); pen.rotate(a); pen.scale(z, z); for (const side of [-1, 1]) { pen.save(); pen.rotate(side*(.22 + buzz)); pen.fillStyle = 'rgba(255,224,170,.60)'; pen.strokeStyle = 'rgba(255,200,120,.95)'; pen.lineWidth = 1.6; pen.beginPath(); pen.ellipse(side*13, 26, 13, 50, side*-.10, 0, 7); pen.fill(); pen.stroke(); pen.restore(); } pen.fillStyle = '#120a06'; pen.beginPath(); pen.ellipse(0, 12, 14, 38, 0, 0, 7); pen.fill(); pen.beginPath(); pen.ellipse(0, -26, 19, 14, 0, 0, 7); pen.fill(); pen.fillStyle = '#ff5b3a'; for (const side of [-1, 1]) { pen.beginPath(); pen.arc(side*17, -30, 6, 0, 7); pen.fill(); } pen.restore(); };
      [[846, 420, .1, 1.5], [930, 250, -.15, 1.35], [905, 560, .05, 1.45], [650, 176, -1.15, 1.2], [975, 430, .2, 1.15], [850, 130, .1, 1.1]].forEach(([x, y, a, z], i) => cicada(x, y, a, z, i)); pen.restore();
      write(pen, 'Earth: every 13 or 17 years', 330, 96, 32, '#ffe9c4', ease(.5, 1.2, s));
    },
    /** The first day: a black rock hits the ship, and its two marks. */
    rock({ time, seconds:s, cues }) {
      for (const [a, b, r, c, share] of [[420, 230, 620, 'rgba(70,60,150,A)', .5], [900, 520, 560, 'rgba(120,70,140,A)', .38], [240, 550, 420, 'rgba(40,80,170,A)', .35]]) glow(a, b, r, c, share); sky(.004*s);
      const hit = cues.hit + .55, since = time - hit, shake = since > 0 ? 13*Math.exp(-3.2*since)*Math.sin(since*46) : 0, x = 170 + 4*s + .5*shake, y = 420 + shake, moved = points => points.map(([a, b]) => [x + a, y + b]);
      glow(110, 110, 240, 'rgba(255,150,50,A)', .35); glow(110, 110, 44, 'rgba(255,214,130,A)', .95);
      const hull = [[0, 0], [70, -26], [240, -34], [300, -58], [470, -62], [540, -40], [760, -34], [860, -52], [960, -30], [1010, -6], [960, 20], [760, 34], [480, 44], [250, 34], [80, 22]];
      pen.lineWidth = 15; pen.strokeStyle = '#39404e'; for (const a of [330, 620]) { pen.beginPath(); pen.ellipse(x + a, y - 14, 52, 118, 0, 0, 7); pen.stroke(); }
      const steel = pen.createLinearGradient(0, y - 60, 0, y + 44); steel.addColorStop(0, '#8c8f98'); steel.addColorStop(1, '#23262f'); pen.fillStyle = steel; line(moved(hull), true); pen.fill();
      // The antenna: a mast with a dish.
      pen.strokeStyle = '#9aa0ac'; pen.lineWidth = 5; line(moved([[790, -40], [800, -104]])); pen.stroke(); pen.beginPath(); pen.arc(x + 806, y - 116, 27, .35, 2.75); pen.stroke();
      pen.fillStyle = '#ffd894'; for (let i = 0; i < 20; i++) pen.fillRect(x + 150 + 34*i, y - 6 + 4*Math.sin(i), 8, 4); pen.fillStyle = '#5f6675'; pen.fillRect(x - 6, y - 17, 52, 34);
      // The rock: the same black, sharp-edged stuff.
      const flies = Math.min(1, Math.max(0, 1 + since/1.5)), place = [x + 128, y - 22], rx = mix(1330, place[0], flies**1.1), ry = mix(-60, place[1], flies**1.1), turn = since < 0 ? time*2.6 : 0, stone = [[-46, 6], [-22, -20], [16, -24], [48, -4], [26, 17], [-14, 22]], size = since < 0 ? 1 : .42;
      if (time > hit - 1.5) {
        if (since < 0) { pen.save(); pen.translate(rx, ry); pen.rotate(-.33); const tail = pen.createLinearGradient(0, 0, 230, 0); tail.addColorStop(0, 'rgba(190,200,230,.35)'); tail.addColorStop(1, 'rgba(190,200,230,0)'); pen.fillStyle = tail; pen.beginPath(); pen.moveTo(0, -22); pen.lineTo(240, 0); pen.lineTo(0, 22); pen.fill(); pen.restore(); }
        pen.save(); pen.translate(rx, ry); pen.rotate(turn - .6); pen.scale(size, size); pen.fillStyle = '#030305'; line(stone, true); pen.fill(); pen.strokeStyle = 'rgba(255,196,120,.95)'; pen.lineWidth = 3; line(stone.slice(0, 4)); pen.stroke(); pen.strokeStyle = 'rgba(130,166,230,.8)'; line(stone.slice(3)); pen.stroke(); pen.restore();
      }
      if (since > 0 && since < 1.6) { glow(...place, 230*Math.exp(-1.6*since), 'rgba(255,214,150,A)', Math.exp(-2.4*since)); for (let i = 0; i < 26; i++) { const a = 6.28*marks[i], v = (120 + 260*marks[i + 40])*(1 - Math.exp(-1.7*since)); pen.fillStyle = `rgba(255,${180 + 60*marks[i + 9]},120,${Math.max(0, 1 - since/1.5)})`; pen.fillRect(place[0] + v*Math.cos(a), place[1] + v*Math.sin(a), 5, 5); } }
      for (const [cue, at, name, up] of [['drive', [30, 0], 'jump drive', 92], ['antenna', [806, -108], 'antenna', -74]]) { const on = ease(cues[cue] - .1, cues[cue] + .3, time); if (on <= 0) continue; pen.strokeStyle = `rgba(255,84,66,${on})`; pen.lineWidth = 6; pen.beginPath(); pen.arc(x + at[0], y + at[1], mix(90, 50, on), 0, 7); pen.stroke(); write(pen, name, x + at[0] + (cue === 'drive' ? 30 : 0), y + at[1] + up, 32, '#ff9a86', on); }
    },
  };
  return { scene, camera, update(frame) {
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.fillStyle = '#020409'; pen.fillRect(0, 0, W, H);
    views[frame.view](frame); map.needsUpdate = true;
  } };
}
