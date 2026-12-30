import { isRehearsal } from '../first-draws.mjs';
import { inPicture, soft } from './library-cameras.mjs';
import { ends, said, shot, spoken } from './first-word-times.mjs';
import { reading } from './library-wall-shots.mjs';
import { pictures } from './library-valley-pictures.mjs';
import { city } from './library-valley-places.mjs';
import { stone } from '../crater-shape.mjs';
import { overCrater, pictureCamera, rigged } from './reading-path.mjs';
import { drawDigit } from './reading-digits.mjs';
import { write } from './screen-writing.mjs';

// The three words that the crew looks up. The ship's screen writes a number that stands in the glass. Somewhere in the crater the monolith that carries it brightens, and a thin line brings its
// picture: a photograph of the carving, with its number in the corner and its word under it. That is what a dictionary does. Places are given on the layout of the film, 1600 by 900.

const card = { wide:320, high:200, top:532, middles:[330, 800, 1270] }, photographed = { width:960, height:600 };
const blue = '122,204,255';

/** What is looked up, and when: first its number, then the picture, then the word that somebody says, and once more when Sophia reads the sentence. */
const entries = (() => {
  const { from } = shot('13c-looked-up'), little = said('The first number'), back = said('“Comes back.”'), light = said('And the light!');
  return [
    { name:'little', written:'the little one', number:from+.05, card:little+.75, word:said('stands for the little one')+.55, again:said('The little one comes'), near:[500, 405] },
    { name:'big comes back', written:'comes back', number:ends('The first number')-.45, card:back-.42, word:back+.1, again:said('comes back to the light'), near:[930, 345] },
    { name:'light', written:'the light', number:ends('“Comes back.”')-.1, card:light-.25, word:light+.38, again:said('The little one comes back to')+2.9, near:[1290, 420] },
  ];
})();
/** Kite says that the order matters, too: when he names who, what they do, and where. As long as this line is not in the script, nothing happens. */
const order = spoken.some(({ words }) => words.includes('The order matters')) ? ['who, then', 'what they do', 'then where.'].map(part => said(part)) : [];
/** So early the photographs are made, one with each picture of the film. Then the stone with its digits fills the picture and nothing moves fast. */
const firstNeeded = entries[0].number-22;

const album = new WeakMap();
/** Photographs one of the pictures on the wall, if it is not there yet. It is painted on the sheet of the film, which is painted over right after that. */
export function photograph(stage, time) {
  if (time < firstNeeded || isRehearsal(stage.scenery.getContext('webgl2'))) return;
  const known = album.get(stage.scenery) ?? album.set(stage.scenery, new Map()).get(stage.scenery), missing = entries.filter(({ name }) => !known.has(name));
  // Whoever jumps to the cards needs all of them at once.
  for (const { name } of time < entries[0].number-1 ? missing.slice(0, 1) : missing) {
    if (!stage.paint('valley', time, { ...reading, plates:[0, .42, 1], camera:pictureCamera(5), framed:[{ on:5, picture:pictures[name], marked:.8 }] }, { glow:false })) return;
    const canvas = new OffscreenCanvas(photographed.width, photographed.height), pen = canvas.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    // Only the framed picture itself is kept, without the edges of its monolith.
    const { width, height } = stage.scenery, wide = height*canvas.width/canvas.height;
    pen.drawImage(stage.scenery, (width-wide)/2, 0, wide, height, 0, 0, canvas.width, canvas.height);
    known.set(name, canvas);
  }
}

/** The monolith whose foot stands nearest to a place of the last picture. */
const answering = (() => {
  let found;
  return () => found ??= entries.map(({ near }) => {
    const camera = rigged(overCrater), far = ({ x, y, z }) => { const [u, v] = inPicture(camera, [x, y, z]); return Math.hypot(u-near[0], v-near[1]); };
    return city.reduce((best, one) => far(one) < far(best) ? one : best);
  });
})();
/** The corners of the face that we see of a monolith, on the picture. */
const faceOf = (camera, { x, y, z, tall }) => [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([side, up]) => inPicture(camera, [x-stone.thick/2, y+up*tall, z+side*stone.wide/2]));

/** Four digits beside each other. AT is the middle of the first one. */
function drawNumber(pen, digits, [x, y], size, seen) {
  pen.save();
  pen.globalAlpha *= seen;
  pen.strokeStyle = `rgb(${blue})`;
  digits.forEach((hour, n) => drawDigit(pen, hour, [x+n*2.35*size, y], size));
  pen.restore();
}
/** The monolith far away answers: it is brighter than all others, and a line leads from it to the place of its card. */
function drawAnswer(pen, corners, [x, y], shines, comes) {
  const [cx, cy] = [0, 1].map(i => corners.reduce((sum, p) => sum+p[i], 0)/4);
  pen.save();
  pen.globalCompositeOperation = 'lighter';
  const halo = pen.createRadialGradient(cx, cy, 0, cx, cy, 58);
  halo.addColorStop(0, `rgba(${blue},${.42*shines})`);
  halo.addColorStop(1, `rgba(${blue},0)`);
  pen.fillStyle = halo;
  pen.fillRect(cx-58, cy-58, 116, 116);
  pen.fillStyle = `rgba(205,240,255,${.88*shines})`;
  pen.beginPath();
  corners.forEach(([px, py]) => pen.lineTo(px, py));
  pen.fill();
  pen.restore();
  if (comes <= 0) return;
  const foot = Math.max(corners[0][1], corners[1][1])+3;
  pen.save();
  pen.strokeStyle = `rgba(190,230,255,${.75*shines})`;
  pen.lineWidth = 1.6;
  pen.beginPath();
  pen.moveTo(cx, foot);
  pen.lineTo(cx+(x-cx)*comes, foot+(y-foot)*comes);
  pen.stroke();
  pen.restore();
}
/** A card. BRIGHT is how much its edge shines while somebody reads it, and DIMMED how far it stands back while another one is read. */
function drawCard(pen, picture, middle, seen, bright, dimmed) {
  const { wide, high, top } = card, left = middle-wide/2, y = top+10*(1-seen);
  pen.save();
  pen.globalAlpha = seen;
  pen.fillStyle = 'rgb(5,8,14)';
  pen.fillRect(left-7, y-7, wide+14, high+14);
  pen.drawImage(picture, left, y, wide, high);
  pen.fillStyle = `rgba(3,6,12,${(.52*dimmed*(1-bright)).toFixed(3)})`;
  pen.fillRect(left, y, wide, high);
  pen.strokeStyle = `rgba(${blue},${.40+.60*bright})`;
  pen.lineWidth = 1.5+2.5*bright;
  pen.strokeRect(left-7, y-7, wide+14, high+14);
  pen.restore();
}
/** When the order is explained, the cards wait in weaker light until their part of the sentence is named. */
const standsBack = time => order.length ? soft(time, order[0]-1.6, order[0]-.8) : 0;
/** The line that leads from card to card, from the left to the right, as one reads. */
function drawOrder(pen, time) {
  const y = card.top+card.high/2, edge = card.wide/2+7;
  pen.save();
  pen.strokeStyle = pen.fillStyle = `rgb(${blue})`;
  pen.lineWidth = 3;
  pen.lineCap = 'round';
  order.slice(1).forEach((second, i) => {
    const goes = soft(time, second-.35, second+.15), from = card.middles[i]+edge+14, to = card.middles[i+1]-edge-16, x = from+(to-from)*goes;
    if (!goes) return;
    pen.beginPath();
    pen.moveTo(from, y);
    pen.lineTo(x, y);
    pen.moveTo(x-11, y-9);
    pen.lineTo(x, y);
    pen.lineTo(x-11, y+9);
    pen.stroke();
  });
  pen.restore();
}
/** Draws everything that has been looked up by a TIME over the crater, as the CAMERA sees it. */
export function drawLookedUp(stage, time, camera) {
  if (time < entries[0].number) return;
  const pen = stage.foreground(1), known = album.get(stage.scenery);
  entries.forEach(({ name, written, number, card:comes, word, again }, n) => {
    const middle = card.middles[n], shows = soft(time, number, number+.35), seen = soft(time, comes, comes+.45), rests = soft(time, word+.8, word+2), reads = Math.min(1, soft(time, again-.05, again+.35)*(1-.7*standsBack(time))+(order.length ? soft(time, order[n]-.05, order[n]+.35) : 0));
    if (!shows) return;
    drawAnswer(pen, faceOf(camera, answering()[n]), [middle, card.top-8], soft(time, number+.15, comes)*(1-.35*rests+.35*reads), soft(time, comes-.42, comes+.12));
    if (seen && known?.has(name)) drawCard(pen, known.get(name), middle, seen, reads, standsBack(time));
    // The number stands where the corner of its picture will be, and stays there.
    const at = [middle-card.wide/2+16, card.top-34];
    pen.save();
    pen.globalAlpha = shows;
    pen.fillStyle = 'rgba(5,8,14,.86)';
    pen.fillRect(at[0]-25, at[1]-21, 154, 42);
    pen.restore();
    drawNumber(pen, pictures[name].number, at, 15, shows);
    write(pen, time, { words:written, at:[middle, card.top+card.high+32], from:word });
  });
  drawOrder(pen, time);
}
