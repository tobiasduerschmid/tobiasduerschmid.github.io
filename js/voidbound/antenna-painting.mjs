import { hole, wide } from './antenna-shape.mjs';
import { chance, mix } from './antenna-mesh.mjs';
import { write } from './handwriting.mjs';

// What the people at home painted into the bowl of the main antenna before she left: Earth,
// COME HOME SAFE, and around it the greetings of children. The canvas holds only the paint.
// Where it is clear, the white skin shows. Lengths are those of the bowl, y up.

/** The length that the painting covers. */
export const covers = 27.6;
const tau = 2*Math.PI;
const colours = { sea:['#14507f','#1b6299','#0f4470','#2673ab','#195a8d'], land:['#3f8742','#578f3a','#2f7540','#7d9440'], sand:['#b99a55','#c4a566'],
  cloud:'#e9eef0', red:'#b9261c', coral:'#d8502f', sun:'#e0a11d', teal:'#16877f', plum:'#7a3a86', navy:'#1d2d5e', leaf:'#3f8a3a', pink:'#cc4a7c' };

// Continents about the Atlantic, as they look from above it: [longitude, latitude] in degrees.
const land = {
  northAmerica:[[-168,66],[-150,71],[-125,70],[-95,69],[-82,73],[-80,62],[-93,59],[-82,53],[-78,58],[-65,59],[-56,52],[-66,45],[-75,37],[-81,30],[-83,29],[-97,28],[-97,20],[-88,20],[-84,11],[-79,8],[-92,15],[-105,20],[-114,30],[-122,37],[-125,48],[-138,59],[-155,58]],
  greenland:[[-55,82],[-25,83],[-20,72],[-42,60],[-53,67],[-60,76]],
  southAmerica:[[-79,8],[-62,10],[-50,1],[-35,-6],[-40,-20],[-52,-33],[-62,-40],[-68,-53],[-74,-48],[-71,-20],[-81,-5]],
  africa:[[-6,35],[10,37],[32,31],[43,12],[51,11],[40,-6],[35,-22],[20,-34],[12,-17],[9,3],[-8,5],[-17,15],[-13,27]],
  europe:[[-9,37],[-9,43],[-1,46],[-4,48],[5,53],[9,57],[6,60],[14,67],[26,71],[42,67],[60,68],[62,45],[40,42],[28,37],[22,38],[15,41],[4,43],[-1,37]],
  britain:[[-5,50],[1,52],[-3,58],[-6,56]], iceland:[[-23,65],[-14,65],[-17,67],[-22,66.5]],
};
const earthAt = [0,-.25], earthWide = 6.35;
// The globe as it hangs there, with its middle over the Atlantic.
const middleLongitude = -38*tau/360, middleLatitude = 24*tau/360;
function onGlobe([longitude, latitude]) {
  const l = longitude*tau/360-middleLongitude, b = latitude*tau/360, x = Math.cos(b)*Math.sin(l);
  const y = Math.cos(middleLatitude)*Math.sin(b)-Math.sin(middleLatitude)*Math.cos(b)*Math.cos(l);
  const z = Math.sin(middleLatitude)*Math.sin(b)+Math.cos(middleLatitude)*Math.cos(b)*Math.cos(l), out = z < 0 ? 1/Math.hypot(x, y) : 1;
  return [earthAt[0]+earthWide*x*out, earthAt[1]+earthWide*y*out];
}

// Capitals for a broad brush, a unit high, as strokes that somebody paints from left to right.
const capitals = {
  C:[.80, [[.74,.80],[.52,1.0],[.16,.86],[.05,.48],[.18,.10],[.52,-.01],[.76,.17]]],
  O:[.86, [[.44,1.0],[.12,.84],[.05,.46],[.18,.08],[.46,-.01],[.74,.16],[.81,.54],[.70,.90],[.40,1.01]]],
  M:[.98, [[.06,0],[.12,.52],[.16,1.0]], [[.16,1.0],[.34,.62],[.49,.28]], [[.49,.28],[.66,.66],[.82,1.0]], [[.82,1.0],[.86,.5],[.92,0]]],
  E:[.72, [[.10,1.0],[.08,.5],[.10,0]], [[.10,.98],[.38,1.0],[.66,.97]], [[.10,.52],[.34,.53],[.56,.51]], [[.10,.03],[.38,.0],[.68,.03]]],
  H:[.84, [[.10,1.0],[.08,.5],[.09,0]], [[.75,1.01],[.74,.5],[.77,0]], [[.10,.50],[.42,.53],[.74,.50]]],
  S:[.72, [[.65,.84],[.44,1.01],[.14,.90],[.13,.64],[.38,.51],[.63,.36],[.60,.10],[.32,-.02],[.06,.13]]],
  A:[.84, [[.05,0],[.24,.5],[.42,1.0]], [[.42,1.0],[.60,.5],[.79,0]], [[.17,.33],[.42,.35],[.68,.33]]],
  F:[.70, [[.10,1.0],[.09,.5],[.10,0]], [[.10,.98],[.38,1.0],[.66,.97]], [[.10,.50],[.32,.52],[.54,.50]]],
  ' ':[.42],
};

// A smooth way of the pen through some points.
function through(ctx, points, closed) {
  const n = points.length, at = i => closed ? points[(i+n)%n] : points[Math.max(0, Math.min(n-1, i))];
  ctx.moveTo(...at(0));
  for (let i=0; i<(closed ? n : n-1); i++) {
    const [a, b, c, d] = [at(i-1), at(i), at(i+1), at(i+2)];
    ctx.bezierCurveTo(b[0]+(c[0]-a[0])/6, b[1]+(c[1]-a[1])/6, c[0]-(d[0]-b[0])/6, c[1]-(d[1]-b[1])/6, c[0], c[1]);
  }
}

// A stroke of a broad brush: its bristles run side by side, some of them short of paint.
function brush(ctx, points, breadth, colour, seed, dry = .35) {
  const bristles = Math.max(5, Math.round(breadth*26));
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  for (let k=0; k<bristles; k++) {
    const off = (k/(bristles-1)-.5)*breadth, own = chance(seed+k*3.1), shift = [off*.72+.03*(own-.5), -off*.7];
    ctx.globalAlpha = own < dry ? .25+.5*own/dry : .93;
    ctx.lineWidth = breadth/bristles*(1.7+1.4*chance(seed+k));
    // Dry bristles let go before the stroke ends.
    ctx.setLineDash(own < dry ? [breadth*(1.2+5*own/dry), breadth*(.05+.25*own), breadth*9, breadth*.2] : []);
    ctx.beginPath();
    through(ctx, points.map(([x, y]) => [x+shift[0], y+shift[1]]));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function earth(ctx) {
  ctx.save();
  ctx.beginPath();
  // Nobody paints a perfect circle.
  through(ctx, Array.from({ length:40 }, (_, k) => { const a = k*tau/40, r = earthWide*(1+.012*Math.sin(3*a+1)+.010*(chance(k+3)-.5)); return [earthAt[0]+r*Math.cos(a),
    earthAt[1]+r*Math.sin(a)]; }), true);
  ctx.clip();
  ctx.fillStyle = colours.sea[0];
  ctx.fillRect(-8, -8, 16, 16);
  // The sea in broad curved strokes, darker towards one side so that it looks round.
  for (let k=0; k<150; k++) {
    const y = earthAt[1]+earthWide*(1-2*((k*.618)%1)), x = earthAt[0]+earthWide*(2*chance(k+40)-1)*.8, long = 1.3+2.2*chance(k+41), sag = -.05*(y-earthAt[1]);
    const shade = Math.min(4, Math.max(0, Math.floor(2.2+1.9*(-x/earthWide+y/earthWide)*.7+2*(chance(k+42)-.5))));
    ctx.globalAlpha = .75;
    ctx.lineCap = 'round';
    ctx.strokeStyle = colours.sea[[2,0,4,1,3][shade]];
    ctx.lineWidth = .22+.3*chance(k+43);
    ctx.beginPath();
    through(ctx, [[x-long, y-sag*long], [x, y+sag*.4], [x+long, y-sag*long]]);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const [i, outline] of Object.values(land).entries()) {
    const points = outline.map(onGlobe);
    ctx.save();
    ctx.beginPath();
    through(ctx, points, true);
    ctx.fillStyle = i === 1 ? colours.cloud : colours.land[0];
    ctx.fill();
    ctx.clip();
    if (i !== 1) for (let k=0; k<46; k++) {
      const [x, y] = points[k%points.length], u = mix(x, points[0][0], chance(k+i*50)), v = mix(y, points[(k*7)%points.length][1], chance(k+i*50+9));
      ctx.strokeStyle = i === 3 && v > .2 ? colours.sand[k%2] : colours.land[k%4];
      ctx.globalAlpha = .7;
      ctx.lineWidth = .14+.2*chance(k+7);
      ctx.beginPath();
      through(ctx, [[u-.7,v-.2],[u,v+.1*chance(k)],[u+.7,v+.25]]);
      ctx.stroke();
    }
    ctx.restore();
    // The coast, once more with a thin brush.
    ctx.strokeStyle = '#123a55';
    ctx.globalAlpha = .55;
    ctx.lineWidth = .07;
    ctx.beginPath();
    through(ctx, points, true);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const [k, marks] of [[[-5.6,3.2],[-3.6,4.1],[-1.6,3.7],[.4,4.4]],[[-2.4,5.3],[-.4,5.7],[1.9,5.2]],[[-6.1,-.6],[-4.6,.1],[-3.2,-.3]],[[-4.9,-3.2],[-3.0,-3.9],[-1.0,-3.6]],[[3.0,3.6],[4.4,3.1],[5.6,3.3]],[[-.8,-5.7],[1.1,-5.5],[2.7,-5.9]]].entries()) {
    brush(ctx, marks, .42, colours.cloud, k*31, .6);
    brush(ctx, marks.map(([x, y]) => [x+.5, y-.36]), .25, colours.cloud, k*31+9, .7);
  }
  ctx.restore();
}

function heading(ctx) {
  const words = 'COME HOME SAFE', high = 2.35, low = 7.55, gap = .25, long = [...words].reduce((sum, c) => sum+capitals[c][0]+gap, -gap);
  const sweep = 141*tau/360, perUnit = sweep/long;
  let at = 0;
  for (const [i, letter] of [...words].entries()) {
    const [advance, ...strokes] = capitals[letter], a = sweep/2-(at+advance/2)*perUnit+tau/4, tall = high*(1+.09*(chance(i+61)-.5));
    ctx.save();
    ctx.translate(low*Math.cos(a), low*Math.sin(a));
    ctx.rotate(a-tau/4+.09*(chance(i+71)-.5));
    ctx.translate(0, .22*(chance(i+81)-.5));
    const across = perUnit*(low+high*.45);
    for (const [k, points] of strokes.entries()) brush(ctx, points.map(([x, y]) => [(x-advance/2)*across, y*tall]), .50, colours.red, i*17+k*5, .22);
    ctx.restore();
    at += advance+gap;
  }
}

/** Handwriting from (X, Y) on, LONG in all, turned by TURN. */
function note(ctx, words, x, y, long, turn, colour, thick = 2.5) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(1, -1);
  ctx.strokeStyle = colour;
  write(ctx, words, 0, 0, long, thick);
  ctx.restore();
}

function heart(ctx, x, y, size, turn, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -.95);
  ctx.bezierCurveTo(-1.5, .1, -1.0, 1.1, -.45, .92);
  ctx.bezierCurveTo(-.15, .84, 0, .6, .02, .42);
  ctx.bezierCurveTo(.1, .75, .4, 1.0, .72, .84);
  ctx.bezierCurveTo(1.3, .5, .9, -.2, 0, -.95);
  ctx.fillStyle = colour;
  ctx.globalAlpha = .93;
  ctx.fill();
  ctx.restore();
}

function star(ctx, x, y, size, turn, colour) {
  // Drawn in one go, the way that children learn it.
  const tips = [0,2,4,1,3,0].map(k => { const a = turn+tau/4+k*tau/5; return [x+size*Math.cos(a)*(1+.1*chance(k+x)), y+size*Math.sin(a)]; });
  ctx.strokeStyle = colour;
  ctx.lineWidth = .15;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const tip of tips) ctx.lineTo(...tip);
  ctx.stroke();
}

// A hand pressed on the metal: the paint is thin in the hollow of the palm and at the joints.
function hand(ctx, x, y, size, turn, colour, side = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(size*side, size);
  ctx.strokeStyle = ctx.fillStyle = colour;
  ctx.lineCap = 'round';
  ctx.globalAlpha = .94;
  ctx.beginPath();
  through(ctx, [[-.42,-.5],[-.5,0],[-.42,.36],[0,.44],[.40,.34],[.46,-.05],[.34,-.52],[0,-.62]], true);
  ctx.fill();
  for (const [a, from, to, thick] of [[.42,.52,1.12,.21],[.14,.55,1.38,.22],[-.10,.55,1.42,.23],[-.35,.52,1.26,.22]]) {
    const [s, c] = [-Math.sin(a), Math.cos(a)];
    for (const [f, t] of [[0,.36],[.45,.66],[.76,1]]) {
      ctx.lineWidth = thick*(1-.12*t);
      ctx.beginPath();
      ctx.moveTo(s*mix(from, to, f), c*mix(from, to, f));
      ctx.lineTo(s*mix(from, to, t), c*mix(from, to, t));
      ctx.stroke();
    }
  }
  ctx.lineWidth = .27;
  ctx.beginPath();
  ctx.moveTo(.36, -.2);
  ctx.quadraticCurveTo(.62, -.05, .82, .30);
  ctx.stroke();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = .5;
  ctx.beginPath();
  ctx.ellipse(-.02, -.06, .2, .13, .5, 0, tau);
  ctx.fill();
  ctx.lineWidth = .035;
  for (const line of [[[-.36,.12],[0,.06],[.3,.2]],[[-.4,-.12],[-.05,-.1],[.2,-.4]]]) {
    ctx.beginPath();
    through(ctx, line);
    ctx.stroke();
  }
  for (let k=0; k<60; k++) ctx.fillRect(1.1*chance(k)-.5, 1.9*chance(k+99)-.6, .05*chance(k+7), .05*chance(k+8));
  ctx.restore();
}

function greetings(ctx) {
  const c = colours;
  // To the left and below, where hands could reach best.
  note(ctx, 'say hi', -11.6, -2.6, 3.7, -.10, c.navy);
  note(ctx, 'to the star!', -11.4, -4.35, 4.9, -.16, c.navy);
  note(ctx, 'we count', -4.6, -8.7, 5.1, .05, c.plum);
  note(ctx, 'with you', -3.7, -10.7, 5.0, .10, c.plum);
  note(ctx, 'Amara', -11.7, 3.5, 2.9, .95, c.teal);
  note(ctx, 'Noah', -7.7, 9.2, 2.4, .62, c.coral);
  note(ctx, 'Yuki', -1.0, 11.0, 2.3, .03, c.navy);
  note(ctx, 'Tom', 5.2, 10.5, 2.0, -.45, c.leaf);
  note(ctx, 'Lena', 9.3, 7.6, 2.3, -.92, c.plum);
  note(ctx, 'Ravi', 8.6, 1.3, 2.4, .10, c.coral);
  hand(ctx, -9.4, .5, 1.12, .35, c.coral);
  hand(ctx, -7.9, -7.0, 1.0, -.35, c.sun, -1);
  hand(ctx, 3.6, -8.7, 1.1, -.2, c.teal, -1);
  hand(ctx, 11.3, 2.9, .92, -.9, c.leaf);
  hand(ctx, 6.5, -10.0, .85, -.6, c.pink);
  heart(ctx, -6.0, -9.9, .55, .25, c.red);
  heart(ctx, 2.0, 11.6, .5, -.1, c.pink);
  heart(ctx, 9.4, -.8, .52, -.35, c.red);
  heart(ctx, -11.2, 1.9, .34, .3, c.pink);
  heart(ctx, 1.6, -11.7, .38, .1, c.coral);
  star(ctx, -9.2, 7.6, .62, .2, c.sun);
  star(ctx, -3.6, 11.4, .5, -.2, c.coral);
  star(ctx, 7.7, 9.6, .5, .3, c.sun);
  star(ctx, 11.8, 5.2, .45, .1, c.navy);
  star(ctx, -9.6, -6.6, .42, .5, c.teal);
  star(ctx, 1.5, -9.2, .46, .1, c.sun);
  star(ctx, 8.0, -7.9, .5, .4, c.navy);
}

// Twelve years of dust and the blow itself: scratches, pinholes, and chips that flew off near the tear.
function wear(ctx) {
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  for (let k=0; k<210; k++) {
    const a = tau*chance(k+900), r = 13*Math.sqrt(chance(k+901)), way = chance(k+902) < .5 ? a+.4 : tau*chance(k+903), long = .3+2.6*chance(k+904)**3;
    const x = r*Math.cos(a), y = r*Math.sin(a);
    ctx.globalAlpha = .25+.6*chance(k+905);
    ctx.lineWidth = .010+.022*chance(k+906);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x+.5*long*Math.cos(way)+.1*chance(k), y+.5*long*Math.sin(way), x+long*Math.cos(way), y+long*Math.sin(way));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let k=0; k<900; k++) {
    // Most of the chips lie close to the tear.
    const near = k < 560, a = tau*chance(k+2000), r = near ? 5+2.6*chance(k+2001)**2.2 : 13*Math.sqrt(chance(k+2001)), size = (near ? .13 : .045)*(.25+chance(k+2002)**2);
    const x = (near ? hole[0] : 0)+r*Math.cos(a), y = (near ? hole[1] : 0)+r*Math.sin(a);
    ctx.beginPath();
    for (let j=0; j<7; j++) { const b = j*tau/7, q = size*(.45+chance(k*7+j)); ctx.lineTo(x+q*1.5*Math.cos(b), y+q*Math.sin(b)); }
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

export function drawPainting(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), scale = size/covers;
  ctx.setTransform(scale, 0, 0, -scale, size/2, size/2);
  ctx.beginPath();
  ctx.arc(0, 0, wide, 0, tau);
  ctx.clip();
  earth(ctx);
  heading(ctx);
  greetings(ctx);
  wear(ctx);
  return canvas;
}

/** The painting as a picture for the graphics card, in linear light and with its paint already weighed by how thick it is. */
export function paintingTexture(gl, size) {
  const canvas = drawPainting(Math.min(size, gl.getParameter(gl.MAX_TEXTURE_SIZE))), image = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  // The bowl is seen at a slant. Without this the writing would blur in one direction.
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  canvas.width = canvas.height = 1;
  return image;
}
