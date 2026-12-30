import { digits, signNumbers } from './library-valley-carving.mjs';
import { arms, box, createPencil, cut, dome, disc, glass, line, oval, ring, sign, swimmer, wave, way } from './library-valley-pencil.mjs';
import { createStore, readAs } from './library-valley-passes.mjs';
import { sceneCovers, sceneCount, sceneShapes, sceneSize } from './library-valley-scenes.mjs';

// Everything on the monoliths that does not move, drawn once into stacks: the pictures, the signs under them, and the scenes of library-valley-scenes.mjs. What is kept are the two distances of
// library-valley-carving.mjs, so the graphics card only has to look things up, and an edge is as sharp as the picture on the screen can show it.

// A picture is 4 units wide and 2.4 high, and a round one fits into the middle of it. A sign is a word, so the same thing always has the same sign.
const row = (many, step) => Array.from({ length:many }, (_, i) => [step*(i-(many-1)/2), 0]), twoRows = many => Array.from({ length:many }, (_, i) => [-1.05+.42*(i%6), i < 6 ? .32 : -.32]);
const around = (many, r, from = 0) => Array.from({ length:many }, (_, i) => [r*Math.cos(from+2*Math.PI*i/many), r*Math.sin(from+2*Math.PI*i/many)]);
const dots = (places, r) => places.map(at => disc(at, r)), lines = (points, wide = .052) => points.slice(1).map((p, i) => line(points[i], p, wide));
const rays = (many, from, to, [x, y] = [0, 0], turn = 0) => around(many, 1, turn).map(([a, b]) => line([x+from*a, y+from*b], [x+to*a, y+to*b], .052));
const water = y => wave({ y, high:.10, often:3.4, from:2*y, wide:.058 });
/** Where the dots of a counted picture stand, in the order in which one counts them. */
export const countedDots = { two:row(2, .64), three:row(3, .62), five:row(5, .60), eleven:twoRows(11), twelve:twoRows(12) };
// A light with rays over the sea, and the same sea without it.
const waterLine = wave({ y:-.98, high:.05, often:3.4, wide:.055 }), lightOverWater = [disc([0, .08], .42), ...rays(8, .58, .82, [0, .08]), waterLine];
// How the shell was built around the star: the star, a first ring, a second one, a cage, and the closed shell with its hubs.
const star = far => [disc([0, 0], .36), ...rays(8, .52, far)], turns = [.35, 1.40, 2.45], girders = (many, behind) => turns.slice(0, many).map(turn => way([0, 0], [1.08, .30], turn, .045, behind));
const closed = [disc([0, 0], 1.10), ...turns.flatMap(turn => [.30, .72].map(flat => cut(way([0, 0], [1.03, flat], turn, .030)))), ...dots(around(6, .80, .35), .10), disc([0, 0], .12)];
// A right triangle, and over each side its square.
const [a, b, c] = [[-.32, -.24], [.32, -.24], [-.32, .24]], squares = [[a, b, [.32, -.88], [-.32, -.88]], [a, c, [-.80, .24], [-.80, -.24]], [b, c, [.16, .88], [.80, .40]]];
const wheel = ([x, y], r, teeth, turn) => [ring([x, y], r, .075), disc([x, y], .10), ...around(teeth, 1, turn).map(([u, v]) => line([x+(r+.05)*u, y+(r+.05)*v], [x+(r+.15)*u, y+(r+.15)*v], .062))];
const zigzag = [-1.5, -.9, -.3, .3, .9, 1.5].map((x, i) => [x, i%2 ? .24 : -.24]), hexagon = around(6, .60, Math.PI/2), twigs = [[.62, .55], [-.62, .55], [0, .72]];
const drawn = [
  { name:'big', signs:['big'], shapes:[swimmer(.2, 0, .25, .80, 1)] },
  { name:'little', signs:['little'], shapes:[swimmer(.05, 0, .35, .42, 2)] },
  { name:'big and little', signs:['big', 'little'], shapes:[swimmer(.65, .12, .1, .66, 2), swimmer(-.95, -.3, .2, .32, .6)] },
  { name:'big turns to little', signs:['big', 'back', 'little'], shapes:[swimmer(.55, .15, 3.3, .66, 1.4), swimmer(-1.05, -.2, .2, .32, .6)] },
  { name:'light', signs:['light'], shapes:lightOverWater },
  { name:'light is back', signs:['light', 'back'], shapes:[disc([.8, 0], .44), ring([-.8, 0], .40, .055), line([-.15, 0], [.15, 0], .05)] },
  { name:'two', signs:[2], shapes:dots(countedDots.two, .24) },
  { name:'three', signs:[3], shapes:dots(countedDots.three, .24) },
  { name:'five', signs:[5], shapes:dots(countedDots.five, .23) },
  { name:'two little', signs:[2, 'little'], shapes:[swimmer(-.75, .05, .3, .36, .4), swimmer(.75, -.05, .3, .36, 2)] },
  { name:'water', signs:['water'], shapes:[water(.5), water(0), water(-.5)] },
  { name:'big under water', signs:['big', 'water'], shapes:[swimmer(.2, -.3, .2, .62, 1), water(.62)] },
  { name:'ringed world', signs:['ringed'], shapes:[disc([0, 0], .46), way([0, 0], [1.24, .32], .35, .055, .48)] },
  { name:'little in the egg', signs:['hidden', 'little'], shapes:[way([0, 0], [.90, .72], 0, .055), swimmer(.05, 0, .5, .30, 1)] },
  { name:'five monoliths', signs:['five'], shapes:row(5, .6).map(([x]) => box([x, -.05], [.17, .62])) },
  { name:'worlds around light', signs:['light', 'around'], shapes:[disc([0, 0], .30), ring([0, 0], .72, .055), ...dots(around(6, .72), .17)] },
  { name:'eleven', signs:[11], shapes:dots(countedDots.eleven, .17) },
  { name:'twelve', signs:[1, 0], shapes:dots(countedDots.twelve, .17) },
  { name:'big comes back', signs:['back'], shapes:[swimmer(-.35, -.42, 3.14, .46, 1.6), ...dots([[-1.1, .42], [-.68, .42], [-.26, .42], [.16, .42], [.917, .297], [1.04, -.001], [.916, -.298], [.62, -.42]], .085)] },
  { name:'twelve fingers', signs:[1, 0], shapes:[swimmer(0, -.30, Math.PI/2, .95, .6, 1, 0, .25)] },
  { name:'only water', signs:['water'], shapes:[waterLine] },
  { name:'light again', signs:['light', 'back'], shapes:lightOverWater },
  { name:'one dies', signs:['unread'], shapes:[swimmer(.15, -.30, -.85, .56, 2.9, .3), water(.70)] },
  { name:'one swims away', signs:['unread'], shapes:[water(-.10), water(-.72), swimmer(.35, .22, .95, .52, 1.1)] },
  { name:'one is born', signs:['unread'], shapes:[way([-.34, -.10], [.75, .60], 0, .055), swimmer(.42, .30, .62, .27, .8)] },
  // The sentence of the test: its picture shows only one of the two that its signs speak of.
  { name:'little alone', signs:['big', 'back', 'little'], shapes:[water(.72), water(-.80), swimmer(.10, -.10, .55, .42, 2.4)] },
  { name:'shell 1', round:true, signs:[1, 'around'], shapes:star(1.02) },
  { name:'shell 2', round:true, signs:[2, 'around'], shapes:[...star(.76), ...girders(1, .38)] },
  { name:'shell 3', round:true, signs:[3, 'around'], shapes:[disc([0, 0], .36), ...girders(2, .38), ...dots([[.66, .57], [-.66, -.57]], .10)] },
  { name:'shell 4', round:true, signs:[4, 'around'], shapes:[disc([0, 0], .36), ...girders(3, 0), ring([0, 0], 1.08, .055), ...dots(around(6, .74, .35), .10)] },
  { name:'shell 5', round:true, signs:[5, 'around'], shapes:closed },
  { name:'smallest parts', round:true, signs:['smallest'], shapes:[0, 1.047, 2.094].map(turn => way([0, 0], [1.06, .36], turn, .045)).concat(disc([0, 0], .17), dots([[1.06, 0], [-.53, .918], [-.35, -.70]], .095)) },
  { name:'three joined', signs:['water', 'joined'], shapes:[...dots([[-.60, -.42], [.60, -.42]], .31), disc([0, .16], .50), cut(ring([0, .16], .47, .018))] },
  { name:'six joined', round:true, signs:['joined', 6], shapes:[...lines([...hexagon, hexagon[0]], .045), ...hexagon.map(([x, y]) => line([x, y], [1.62*x, 1.62*y], .036)), ...dots(hexagon, .15), ...dots(around(6, .99, Math.PI/2), .085)] },
  { name:'chain', signs:['joined'], shapes:[...lines(zigzag, .045), ...dots(zigzag, .17)] },
  { name:'wave', signs:['wave'], shapes:[cut(line([-1.85, 0], [1.85, 0], .034)), wave({ y:0, high:.62, often:3.9, wide:.075 })] },
  { name:'triangle', round:true, signs:['corner'], shapes:[...squares.flatMap(([p, q, r, s]) => lines([p, q, r, s, p], .040)), cut(line([-.27, -.13], [-.21, -.13], .022)), cut(line([-.21, -.13], [-.21, -.19], .022))] },
  { name:'spiral', round:true, signs:['turning'], shapes:[arms([0, 0], 1.08, 1.5, .4), disc([0, 0], .17)] },
  { name:'lens', signs:['light', 'bends'], shapes:[...[.42, 0, -.42].flatMap(y => [[[-1.8, y], [-.10, y]], [[.10, .9*y], [1.25, 0]], [[1.25, 0], [1.85, -.45*y]]].map(([p, q]) => cut(line(p, q, .034)))), glass([0, 0], 1.02, .86)] },
  { name:'wheels', round:true, signs:['moves', 'turning'], shapes:[...wheel([-.62, -.05], .52, 12, 0), ...wheel([.62, .30], .33, 8, .2)] },
  { name:'hanging', signs:['hangs'], shapes:[line([-.55, .95], [.55, .95], .05), cut(line([0, .88], [-.80, -.38], .030)), cut(line([0, .88], [.80, -.38], .030)), line([0, .95], [0, -.55], .028), disc([0, -.72], .19), ring([-.88, -.56], .15, .035), ring([.88, -.56], .15, .035)] },
  { name:'colours', signs:['light', 'joined'], shapes:[cut(line([-1.85, -.28], [-.24, -.02], .034)), ...[.24, .10, -.04, -.18, -.32].map(y => cut(line([.26, -.06], [1.85, 1.9*y-.30], .024))), ...lines([[-.62, -.62], [.62, -.62], [0, .50], [-.62, -.62]], .05)] },
  { name:'grows', signs:['grows'], shapes:[cut(line([-.9, -1.05], [.9, -1.05], .034)), line([0, -1.05], [0, -.10], .06), ...twigs.map(p => line([0, -.12], p, .045)), ...twigs.flatMap(([x, y]) => [-.26, 0, .26].map(u => disc([x*1.35+u, y+.30-.5*Math.abs(u)], .085)))] },
];
/** The number in the corner of a picture, as four digits of twelve. It belongs to the picture for good: there are about 20,000 of them in the library. */
const cornerNumber = layer => { const number = (layer*4517+16607)%12**4; return [3, 2, 1, 0].map(place => Math.floor(number/12**place)%12); };
const signIds = [...Object.values(signNumbers), ...digits], layerOf = one => signIds.indexOf(typeof one === 'number' ? digits[one] : signNumbers[one]);
/** The pictures by name: their layer, their corner number, the layers of their signs, and whether they are round. The first sixteen fill the pages. */
export const pictures = Object.fromEntries(drawn.map(({ name, signs, round = false }, layer) => [name, { layer, number:cornerNumber(layer), signs:signs.map(layerOf), round }]));
export const signLayers = Object.fromEntries([...Object.keys(signNumbers).map(name => [name, layerOf(name)]), ...digits.map((_, hour) => [hour, layerOf(hour)])]);
export const pagePictures = 16;

/** The four marks in the upper left corner of a picture, in its units. */
const marks = { first:-1.74, step:.34, high:.93, size:.155 };
/** That corner, from the lower left to the upper right. */
export const cornerOf = [-1.97, marks.high-.24, marks.first+3.6*marks.step, 1.16];
/** Half the size of a picture and of a sign, in the units in which they are drawn, and how many kilometres such a unit is. */
export const pictureHalf = [2, 1.2], signHalf = [1.28, 1.28], pictureUnit = .122, roundUnit = .200, signUnit = .0652;
const pictureSize = [448, 272], signSize = [96, 96];
/** A number in the corner is cut into the stone. Its digits have a line of their own width. */
const numbered = layer => cornerNumber(layer).map((digit, n) => cut(sign(digits[digit], marks.size, [marks.first+n*marks.step, marks.high], .26)));

/** The stacks of pictures. JOBS draws them, one picture at a time; `stacks` fills up as they run. */
export function createPictures(gl, programs, tell, small) {
  const store = createStore(gl), pencil = createPencil(gl, programs, tell), stacks = {}, jobs = [];
  function stack(name, size, layers, shapesOf, { format = gl.RG8, beyond = gl.CLAMP_TO_EDGE, from, to, unit }) {
    const [width, height] = small ? size.map(v => v/2) : size;
    let picture, framebuffer;
    jobs.push(() => {
      picture = store.texture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, picture);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1+Math.floor(Math.log2(Math.max(width, height))), format, width, height, layers);
      readAs(gl, gl.TEXTURE_2D_ARRAY, { small:gl.LINEAR_MIPMAP_LINEAR, slanted:8, beyond });
      framebuffer = store.framebuffer();
    });
    for (let layer = 0; layer < layers; layer++) jobs.push(() => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, picture, 0, layer);
      pencil.begin({ width, height, from, to, unit:unit(layer) });
      pencil.draw(shapesOf(layer));
      pencil.end();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    });
    jobs.push(() => {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, picture);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      stacks[name] = [picture, gl.TEXTURE_2D_ARRAY];
    });
  }
  const over = half => ({ from:half.map(v => -v), to:half });
  stack('pictureStack', pictureSize, drawn.length, layer => [...drawn[layer].shapes, ...drawn[layer].round ? [] : numbered(layer)], { ...over(pictureHalf), unit:layer => drawn[layer].round ? roundUnit : pictureUnit });
  // A sign is only a line, so it is kept as what stands out, in one colour.
  stack('signStack', signSize, signIds.length, layer => [{ ...sign(signIds[layer]), alone:true }], { ...over(signHalf), format:gl.R8, unit:() => signUnit });
  stack('sceneStack', sceneSize, sceneCount, sceneShapes, { from:[0, 0], to:sceneCovers, beyond:gl.REPEAT, unit:() => 1 });
  return { jobs, stacks, pencil, release:store.release };
}

/** For shaders that look at the finished stacks. */
export const pictureLook = `
uniform sampler2DArray pictureStack;
uniform sampler2DArray signStack;
const ivec4 signsOf[${drawn.length}]=ivec4[](${Object.values(pictures).map(({ signs, round }) => `ivec4(${[0, 1, 2].map(i => signs[i] ?? -1)},${round ? 1 : 0})`)});
bool inCorner(vec2 q) { return all(greaterThan(q,vec2(${cornerOf.slice(0, 2).map(v => v.toFixed(3))}))) && all(lessThan(q,vec2(${cornerOf.slice(2).map(v => v.toFixed(3))}))); }
const vec2 pictureHalf=vec2(${pictureHalf.map(v => v.toFixed(3))}), signHalf=vec2(${signHalf.map(v => v.toFixed(3))});
const float pictureUnit=${pictureUnit.toFixed(4)}, roundUnit=${roundUnit.toFixed(4)}, signUnit=${signUnit.toFixed(4)};`;
