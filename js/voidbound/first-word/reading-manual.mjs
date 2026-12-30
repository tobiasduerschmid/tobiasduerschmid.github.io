import { soft } from './library-cameras.mjs';
import { lazily } from './library-swimming.mjs';
import { ends, said, spoken } from './first-word-times.mjs';
import { addDigit, drawDigit } from './reading-digits.mjs';

// What Kite has made of sixty-six megabytes of digits, as the ship's screen shows it in shot 14b: pages that go by, and then one drawing that the builders made. It says how one reads their glass
// without a word: light comes in at an angle, bends where it enters the glass, and meets one mark in one of the layers. And it says where the glass is: under the ground, where no monolith stands. Then the
// sheet goes, and the drawing comes to lie on that very place in the crater.
// Places are given on the layout of the film, 1600 by 900. The lowest part stays free for the captions.

const sheet = { left:250, top:64, wide:1100, high:668 }, line = '178,222,255', gold = '255,214,128', ground = 262;
/** The plate from the side, before and after it has sunk, and its seven layers. */
const plate = { left:440, right:1160, top:350, high:150, sinks:70, first:16, apart:20, layers:7, read:4 };
// Light bends as in real glass: what comes in at 52 degrees goes on at 32.7. It comes from the right, as it does later from Sophia's lamp at the door itself, see glass-door.mjs.
const ray = { enters:800, from:128, outside:Math.tan(52*Math.PI/180), inside:Math.tan(32.7*Math.PI/180) };
/** The monoliths on the ground. In the middle, over the plate, there is room where none stands. */
const stones = [292, 334, 376, 418, 1158, 1200, 1242, 1284].map((x, i) => ({ x, high:[46, 58, 50, 62, 54, 60, 47, 56][i] })), empty = { from:440, to:1160 };

const cues = lazily(() => {
  const pages = said('decoded all'), manual = said('It’s a manual'), explains = said('It explains how'), larger = said('a much larger'), glass = said('glass plates'), light = said('what kind of light'), deep = said('how deep the layers'), under = said('Under the surface'), left = said('Where they left one');
  return { pages, manual, explains, larger, glass, light, deep, layers:ends('how deep the layers'), under, left, gone:ends('Where they left one')+.75 };
});

/** A number from 0 to 1 that belongs to a place on a page. */
const chance = (a, b, c) => { const x = Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453; return x-Math.floor(x); };
/** One page of decoded digits: lines in paragraphs, some of them short. The digits shine in so many LEVELS, and all of one level are drawn at once. */
function drawPage(pen, page) {
  const columns = 27, rows = 15, across = 36, down = 38, left = sheet.left+82, top = sheet.top+68, size = 14, levels = Array.from({ length:6 }, () => ({ dots:new Path2D(), hands:new Path2D() }));
  for (let row = 0; row < rows; row++) {
    if (chance(page, row, 1) < .13) continue;
    const many = chance(page, row, 2) < .25 ? Math.round(columns*(.25+.6*chance(page, row, 3))) : columns;
    for (let n = 0; n < many; n++) {
      const { dots, hands } = levels[Math.floor(levels.length*chance(page+n, row, 5)**2)];
      addDigit(dots, hands, Math.floor(12*chance(page*37+n, row, 7)), [left+n*across, top+row*down], size);
    }
  }
  pen.lineWidth = .24*size;
  pen.lineCap = 'round';
  levels.forEach(({ dots, hands }, n) => {
    pen.fillStyle = pen.strokeStyle = colour(line, .30+.55*(n+.5)/levels.length);
    pen.fill(dots);
    pen.stroke(hands);
  });
}
/** The page that has been drawn last, because it stands for several pictures: { page, fine, canvas }. */
let drawnPage;
function pageOf(page, fine) {
  if (drawnPage?.page === page && drawnPage.fine === fine) return drawnPage.canvas;
  const canvas = drawnPage?.canvas ?? new OffscreenCanvas(1, 1), pen = canvas.getContext('2d');
  [canvas.width, canvas.height] = [sheet.wide, sheet.high].map(v => Math.ceil(v*fine));
  pen.scale(fine, fine);
  pen.translate(-sheet.left, -sheet.top);
  drawPage(pen, page);
  drawnPage = { page, fine, canvas };
  return canvas;
}
/** The pages go by, and each stands still for a quarter of a second. The last one is the manual, and it makes room for what it speaks of. */
function drawPages(pen, time, { pages, manual, explains }) {
  const seen = 1-soft(time, explains-.1, explains+.7);
  if (!seen) return;
  pen.save();
  pen.globalAlpha *= seen;
  pen.drawImage(pageOf(Math.floor((Math.min(time, manual)-pages)/.25), Math.round(100*pen.getTransform().a)/100), sheet.left, sheet.top, sheet.wide, sheet.high);
  pen.restore();
}
/** How far a line that a chisel has cut strays from a straight one, at a place on the layout. */
const strays = (x, y) => [1.1*Math.sin(.043*y+.011*x)+.5*Math.sin(.17*y+1), 1.1*Math.sin(.039*x+.013*y+2)+.6*Math.sin(.151*x)];
/** Draws so much of a way through POINTS, from its beginning: SHARE from 0 to 1. Like the lines in the stone it is not quite straight, and its lower edge lies in shade. */
function drawWay(pen, points, share) {
  if (share <= 0) return;
  const parts = points.slice(1).map(([x, y], i) => Math.hypot(x-points[i][0], y-points[i][1])), path = new Path2D(), to = ([x, y]) => { const [dx, dy] = strays(x, y); return [x+dx, y+dy]; };
  let left = share*parts.reduce((sum, part) => sum+part, 0);
  path.moveTo(...to(points[0]));
  parts.forEach((long, i) => {
    const go = Math.min(1, left/long), [a, b] = [points[i], points[i+1]], steps = Math.max(1, Math.ceil(go*long/14));
    if (left > 0) for (let n = 1; n <= steps; n++) path.lineTo(...to(a.map((v, k) => v+(b[k]-v)*go*n/steps)));
    left -= long;
  });
  // The way follows the lean and the depth of the ground, but the line itself is equally wide everywhere.
  const { a, b, c, d, e, f } = pen.getTransform(), long = Math.hypot(a, b), way = new Path2D();
  way.addPath(path, new DOMMatrix([a/long, b/long, c/long, d/long, e/long, f/long]));
  pen.save();
  pen.setTransform(long, 0, 0, long, 0, 0);
  pen.save();
  pen.translate(.35*pen.lineWidth, .55*pen.lineWidth);
  pen.globalAlpha *= .7;
  pen.strokeStyle = 'rgb(2,5,12)';
  pen.stroke(way);
  pen.restore();
  pen.stroke(way);
  pen.restore();
}
const colour = (rgb, strong) => `rgba(${rgb},${strong.toFixed(3)})`;

function drawPlate(pen, time, { larger, glass, deep, layers, left:lands }, sunk) {
  const { left, right, high, first, apart, read } = plate, top = plate.top+sunk, there = soft(time, larger-.1, larger+2.0);
  pen.fillStyle = `rgba(70,150,235,${(.16*there).toFixed(3)})`;
  pen.fillRect(left, top, right-left, high);
  pen.strokeStyle = colour(line, .95);
  pen.lineWidth = 5;
  drawWay(pen, [[left, top], [right, top], [right, top+high], [left, top+high], [left, top]], there);
  // The layers: at first one only sees that there are some. With Mara's words they are counted from above.
  for (let n = 0; n < plate.layers; n++) {
    const y = top+first+n*apart, counted = soft(time, deep+(layers-.7-deep)*n/plate.layers-.1, deep+(layers-.7-deep)*n/plate.layers+.3), chosen = n === read ? soft(time, layers-.75, layers-.3) : 0;
    pen.strokeStyle = colour(line, .30*soft(time, glass-.1+.10*n, glass+.5+.10*n)+.35*counted+.35*chosen);
    pen.lineWidth = 2+2*chosen;
    drawWay(pen, [[left+3, y], [right-3, y]], soft(time, glass-.1+.10*n, glass+.8+.10*n));
    pen.strokeStyle = colour(n === read && chosen ? gold : line, (.55+.45*chosen)*counted*(1-soft(time, lands-.25, lands+.2)));
    if (counted) drawDigit(pen, n+1, [left-(n%2 ? 54 : 28), y], 13);
  }
}
function drawRay(pen, time, { light, layers, left }, sunk) {
  const top = plate.top+sunk, depth = plate.first+plate.read*plate.apart, from = [ray.enters+ray.outside*(top-ray.from), ray.from], enters = [ray.enters, top], meets = [ray.enters-ray.inside*depth, top+depth];
  const stays = 1-soft(time, left-.2, left+.4), shines = stays*soft(time, light-.1, light+.35), goes = soft(time, light+.2, light+1.5), found = soft(time, layers-.75, layers-.3);
  if (!shines) return;
  pen.save();
  pen.globalAlpha *= stays;
  // Where it comes from stands their own sign for light.
  pen.strokeStyle = colour(gold, shines);
  pen.lineWidth = 5;
  pen.beginPath();
  pen.arc(...from, 12, 0, 2*Math.PI);
  pen.stroke();
  for (let i = 0; i < 8; i++) { const a = i*Math.PI/4; pen.beginPath(); pen.moveTo(from[0]+20*Math.cos(a), from[1]+20*Math.sin(a)); pen.lineTo(from[0]+29*Math.cos(a), from[1]+29*Math.sin(a)); pen.stroke(); }
  const way = Math.hypot(enters[0]-from[0], enters[1]-from[1]), begins = from.map((v, i) => v+(enters[i]-v)*34/way);
  pen.lineWidth = 6;
  drawWay(pen, [begins, enters, meets], goes);
  // It meets one mark, in one layer, and beside the mark stands which layer that is.
  pen.fillStyle = colour(gold, found);
  pen.beginPath();
  pen.arc(...meets, 9, 0, 2*Math.PI);
  pen.fill();
  if (found) drawDigit(pen, plate.read+1, [meets[0]-36, meets[1]-1], 15);
  pen.restore();
}
function drawGround(pen, time, { explains, under, left }) {
  const still = 1-soft(time, left-.1, left+.5);
  pen.strokeStyle = colour(line, .95*still);
  pen.lineWidth = 5;
  if (still) drawWay(pen, [[sheet.left+36, ground], [sheet.left+sheet.wide-36, ground]], soft(time, explains+.5, explains+1.9));
  // In the crater itself stand the real ones.
  stones.forEach(({ x, high }, n) => {
    const there = soft(time, under+.05*n, under+.5+.05*n)*still;
    pen.strokeStyle = colour(line, .95*Math.min(1, 4*there));
    pen.lineWidth = 4;
    drawWay(pen, [[x-11, ground-3], [x-11, ground-high], [x+11, ground-high], [x+11, ground-3]], there);
  });
  // The one place where nothing stands is marked on the ground, right over the plate.
  const marked = soft(time, left-.35, left+.25), middle = (empty.from+empty.to)/2, half = (empty.to-empty.from)/2*marked;
  pen.strokeStyle = colour(gold, marked);
  pen.lineWidth = 8+6*soft(time, left, left+.75);
  if (marked) drawWay(pen, [[middle-half, ground], [middle+half, ground]], 1);
}
/**
 * Draws what the screen shows at a TIME of the film. In the end the drawing lies in the empty place of the crater. The third argument says where, as one sees that through the window: the two ends of its ground, and where the plate under the first end ends. Before Kite speaks of what he has decoded, and after his last word about it, that is nothing.
 */
export function drawManual(pen, time, [from, to, deep] = [[720, 600], [980, 600], [720, 700]]) {
  const at = cues(), seen = soft(time, at.pages-.3, at.pages+.1)*(1-soft(time, at.gone, at.gone+.5));
  if (!seen) return;
  const lands = soft(time, at.left-.25, at.left+.75), sunk = plate.sinks*soft(time, at.under, at.under+1.5), wide = empty.to-empty.from, high = plate.top+plate.sinks+plate.high-ground;
  // The drawing's own ground goes to the line FROM - TO, and its depth along the ground towards us. In between, it is on the way there.
  const along = to.map((v, i) => (v-from[i])/wide), down = deep.map((v, i) => (v-from[i])/high), [a, b, c, d] = [[1, along[0]], [0, along[1]], [0, down[0]], [1, down[1]]].map(([flat, lies]) => flat+(lies-flat)*lands), goesTo = [empty.from, ground].map((v, i) => v+(from[i]-v)*lands);
  pen.save();
  pen.globalAlpha *= seen;
  pen.lineCap = pen.lineJoin = 'round';
  pen.fillStyle = colour('4,8,16', .80*(1-soft(time, at.left-.25, at.left+.35)));
  pen.beginPath();
  pen.roundRect(sheet.left, sheet.top, sheet.wide, sheet.high, 10);
  pen.fill();
  drawPages(pen, time, at);
  pen.transform(a, b, c, d, goesTo[0]-a*empty.from-c*ground, goesTo[1]-b*empty.from-d*ground);
  // Seen through the ground the plate only glimmers.
  pen.save();
  pen.globalAlpha *= 1-.45*lands;
  drawPlate(pen, time, at, sunk);
  pen.restore();
  drawGround(pen, time, at);
  drawRay(pen, time, at, sunk);
  pen.restore();
}

// --- The picture that Sophia sends ---------------------------------------------------------------------------------------------
// In the last burst a photograph of the first glass plate comes over the radio, line by line from above, until the breaker trips. What has come by then is the bright edge of the glass, and under it the
// uppermost piece of a drawing: too little to tell what it is, and that stays so until clip 4.

/** Where it stands on the layout, how high one line of it is, how many lines it would have, and how many have come when it stops, the last one only in part. */
const photo = { left:1150, top:92, wide:352, high:264, line:4, comes:27.6, margin:14 };
/** The words may still be missing in the script. Then nothing is drawn. */
const sending = lazily(() => {
  const has = part => spoken.some(({ words }) => words.includes(part));
  if (!has('sending you a picture') || !has('The breaker tripped')) return undefined;
  const stops = said('The breaker tripped')-.6;
  return { from:said('sending you a picture'), stops, gone:stops+.7 };
});
/** The photograph as far as anybody will see it: her lamp shines along the edge of the glass, and cut lines catch some of that light. */
const plateInLight = lazily(() => {
  const canvas = new OffscreenCanvas(photo.wide, photo.high), pen = canvas.getContext('2d'), edge = x => 34+.055*x;
  pen.fillStyle = 'rgb(3,5,9)';
  pen.fillRect(0, 0, photo.wide, photo.high);
  const glass = pen.createLinearGradient(0, 30, 0, 190);
  glass.addColorStop(0, 'rgb(20,38,52)');
  glass.addColorStop(1, 'rgb(6,11,17)');
  pen.fillStyle = glass;
  pen.beginPath();
  [[34, edge(34)], [326, edge(326)], [318, photo.high], [28, photo.high]].forEach(at => pen.lineTo(...at));
  pen.fill();
  const shine = pen.createLinearGradient(34, 0, 326, 0);
  [[0, .35], [.30, 1], [.55, .75], [1, .22]].forEach(([at, strong]) => shine.addColorStop(at, `rgba(222,246,255,${strong})`));
  pen.strokeStyle = shine;
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(34, edge(34));
  pen.lineTo(326, edge(326));
  pen.stroke();
  // The upper ends of three lines of a drawing.
  pen.strokeStyle = 'rgba(168,214,240,.86)';
  pen.lineWidth = 4;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.ellipse(150, 176, 74, 92, .12, 1.18*Math.PI, 1.80*Math.PI);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(236, 96);
  pen.lineTo(258, 150);
  pen.moveTo(284, 84);
  pen.lineTo(276, 150);
  pen.stroke();
  return canvas;
});
/** Draws the picture that comes over the radio at a TIME of the film. It draws nothing before its first and after its last moment, so one can call it at any time. */
export function drawSentPicture(pen, time) {
  const at = sending();
  if (!at || time < at.from || time > at.gone+.12) return;
  const { left, top, wide, high, line:row, comes, margin } = photo, so_far = comes*Math.min(1, (time-at.from)/(at.stops-at.from)), whole = Math.floor(so_far), begun = so_far-whole, picture = plateInLight();
  pen.save();
  pen.globalAlpha *= soft(time, at.from, at.from+.25)*(1-soft(time, at.gone, at.gone+.12));
  pen.fillStyle = 'rgba(4,8,16,.84)';
  pen.beginPath();
  pen.roundRect(left-margin, top-margin, wide+2*margin, high+2*margin, 8);
  pen.fill();
  pen.imageSmoothingEnabled = false;
  if (whole) pen.drawImage(picture, 0, 0, wide, whole*row, left, top, wide, whole*row);
  if (begun > 0) pen.drawImage(picture, 0, whole*row, Math.max(1, wide*begun), row, left, top+whole*row, Math.max(1, wide*begun), row);
  // What has not come yet is an empty frame.
  pen.strokeStyle = colour(line, .38);
  pen.lineWidth = 1.5;
  pen.strokeRect(left-.5, top-.5, wide+1, high+1);
  pen.restore();
}
