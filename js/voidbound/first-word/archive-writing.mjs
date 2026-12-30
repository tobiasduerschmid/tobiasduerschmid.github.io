// The writing in the plates, which is also what their light writes on whatever is behind them. Its sign has exactly the form in which it is carved on the monoliths, see signLine of library-valley-carving.mjs. The numbers are those of clip 4, see glass-signs.mjs: twelve digits in groups of
// four, the groups in columns, blocks of lines with gaps between them. A page is a square whose middle is the origin and whose side is .30, as the plates have it in metres.
import { record } from './glass-measures.mjs';
import { pageOfSigns, pointsOfSign, signTable } from '../other-astronomers/glass-signs.mjs';
import { sequence } from '../other-astronomers/sea.mjs';

const wide = .30, ends = .142, degrees = Math.PI/180;
/** So wide is the line of a sign, where the sign itself reaches from -1 to 1, and so large its ball. */
const line = .15, ball = .205;
/** The signs that stand over a page. Each draws itself around the middle of PEN, with up as minus. */
const signs = {
  'comes back':pen => {
    pen.beginPath(); pen.moveTo(-.55, -.42); pen.lineTo(.25, -.42); pen.arc(.25, 0, .42, -90*degrees, 90*degrees); pen.lineTo(-.42, .42); pen.stroke();
    pen.beginPath(); pen.arc(-.60, .42, ball, 0, 7); pen.fill();
  },
};
/** Draws the sign NAME at X, Y; from its middle to its edge it is SIZE long. */
function drawSign(pen, name, x, y, size) {
  pen.save();
  pen.translate(x, y); pen.scale(size, size);
  Object.assign(pen, { lineWidth:line, lineCap:'round', lineJoin:'round' });
  signs[name](pen);
  pen.restore();
}

/** The page of the plate that she takes: a heading, HEAD high, whose middle is AT over the middle of the page, and numbers whose lines are HIGH. */
export const herWriting = { heading:['comes back'], head:.052, at:record.heading, high:.0056, seed:900 };
/** Give each record its own digits. The same id travels from the
 * shelf to the carrier to the padded slot in the return case. */
export const writingFor = (id, original) => id === original ? herWriting :
  { ...herWriting, heading:[], seed:[311, 523, 747][id%3]+Math.floor(id/3)*997 };

// The narrow strip of reflected sky crosses the top edges on either
// side of the cut. Both meshes use metres along the rim, in the same sense.
export const rimReflection = `uniform float acrossRims;
  vec3 passesOver(float x) {
    float d=abs(x-.60*(acrossRims-.07));
    return vec3(1.,.74,.34)*(.94*exp(-138.*d)+.27*exp(-32.*d));
  }`;

/** The numbers of a page on one of its seven layers, four values for each digit: its place, how long its hand is, and to which of twelve hours it points. Where the heading stands there are none. */
export function numbersOf({ heading, head, at, high, seed }, layer = 0) {
  const beside = heading.length*head*.75;
  return pageOfSigns(seed+131*layer, [-ends, -ends, ends, ends], high*(1+.125*(layer%3)), [[-beside, at-.62*head, beside, at+.62*head]]);
}
/** Writes a page into the square of SIDE pixels whose upper left corner is the origin of PEN, as light and shade know it: its heading and the numbers of its first layer. With MIRRORED it reads from the back. The numbers can be FAINT beside the heading. */
export function writePage(pen, side, writing, mirrored = false, faint = 1) {
  const { heading, head, at } = writing, numbers = numbersOf(writing), each = side/wide;
  pen.save();
  // Everything is told to the pen in pixels: WebKit leaves out lines that are far shorter than one unit, also when they are enlarged.
  pen.translate(side/2, side/2); pen.scale(mirrored ? -1 : 1, 1);
  heading.forEach((name, i) => drawSign(pen, name, each*(i-(heading.length-1)/2)*head*1.6, -each*at, each*head/1.1));
  pen.lineCap = 'round';
  pen.globalAlpha = faint;
  for (let i = 0; i < numbers.length; i += 4) {
    const [x, y, long] = numbers.subarray(i, i+3).map(v => v*each), turn = numbers[i+3]*30*degrees;
    pen.lineWidth = .12*long;
    pen.beginPath(); pen.arc(x, -y, .15*long, 0, 7); pen.fill();
    pen.beginPath(); pen.moveTo(x, -y); pen.lineTo(x+.82*long*Math.sin(turn), -y-.82*long*Math.cos(turn)); pen.stroke();
  }
  pen.restore();
}
/** The middle of its heading, to the right and up. */
export const headingOf = ({ at }) => [0, at];

/** One layer of a plate as a laser has written it, point by point: places to the right and up, all x turned round when it shall be read from its back. */
export function pointsOf(writing, layer, mirrored) {
  const numbers = numbersOf(writing, layer), { values } = signTable(), out = new Float32Array(numbers.length/4*pointsOfSign*2), turned = mirrored ? -1 : 1;
  for (let i = 0, k = 0; i < numbers.length; i += 4) for (let n = 0; n < pointsOfSign; n++) {
    const from = 4*(numbers[i+3]*pointsOfSign+n);
    out[k++] = turned*(numbers[i]+numbers[i+2]*values[from]); out[k++] = numbers[i+1]+numbers[i+2]*values[from+1];
  }
  return out;
}
/** "Comes back", drawn as the builders of clip 4 draw into glass: fine lines side by side along its way, and between them a dust of points. */
export function pointsOfHeading({ head, at }, mirrored) {
  const random = sequence(17), size = head/1.1, out = [], turned = mirrored ? -1 : 1, put = (x, y) => out.push(turned*size*x, at+size*y), bent = .42*Math.PI, long = .8+bent+.67;
  /** A place on the way of the sign, so far along it and so far beside it. */
  const place = (l, off) => l < .8 ? [-.55+l, .42+off] : l < .8+bent ? [.25+(.42+off)*Math.sin((l-.8)/.42), (.42+off)*Math.cos((l-.8)/.42)] : [.25-(l-.8-bent), -.42-off];
  const every = .0045;
  for (const off of [-1, -.62, 0, .62, 1]) for (let l = 0; l < long; l += every) put(...place(l+every*.4*random(), off*line/2));
  for (let i = 0; i < 900; i++) put(...place(long*random(), (random()-.5)*line));
  for (const [r, step] of [[1, .024], [.82, .03], [.42, .06]]) for (let a = 0; a < 2*Math.PI; a += step) put(-.60+ball*r*Math.sin(a), -.42+ball*r*Math.cos(a));
  for (let i = 0; i < 360; i++) { const r = ball*Math.sqrt(random()), a = 7*random(); put(-.60+r*Math.sin(a), -.42+r*Math.cos(a)); }
  return new Float32Array(out);
}
