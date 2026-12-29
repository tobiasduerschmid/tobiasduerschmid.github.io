import { uniformLocation } from './shader-program.mjs';
import { createCathedral } from './cathedral.mjs';
import { cross, plus, scaled, unit } from './cathedral-shape.mjs';
import { isRehearsal } from './first-draws.mjs';
import { sheetReach, shellPicture } from './shell-picture.mjs';

// The star in the shell of cathedral.mjs as the ball in the window of the bridge. It is the picture that planet.mjs reads.
// It shows the whole ball with the star in it. shell-picture.mjs reads it, and nobody else should have to know how it lies there.
// The ball is drawn again only while the mirrors move. The gas of the star always moves, so its face is laid on anew each time.
// The picture is read at every size with the mean of what is under a pixel.

export { sheetReach };
const distance = 4.6;

// What stands in the mirrors: the sky around the ship, the red gas, the stars, and a trace of the Milky Way.
const shader = `
uniform sampler2D nebula;
uniform float eyes, behind;
// How the picture is turned in the window, see shell() in planet.mjs.
vec2 inWindow(vec2 v) { return mat2(${Math.cos(.51).toFixed(5)},${Math.sin(.51).toFixed(5)},${(-Math.sin(.51)).toFixed(5)},${Math.cos(.51).toFixed(5)})*v; }
float points(vec2 at, float cells, float share, float wide) {
  vec2 cell = floor(at*cells); vec3 own = fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973)); own += dot(own,own.yxz+33.33); own = fract((own.xxy+own.yzz)*own.zyx);
  float d = length((fract(at*cells)-.2-.6*own.xy)/cells)/wide;
  return step(1.-share,own.z)*(.35+.65*own.x)*exp(-d*d);
}
/** WAY is to the right, up and ahead of us. A ball mirrors nearly all directions, each at the place that looks halfway between it and us. */
vec3 skyAll(vec3 way, float blur) {
  vec2 side = inWindow(way.xy), at = way.z > .9 ? side : normalize(vec3(side,1.0001-way.z)).xy;
  vec3 gas = textureLod(nebula,.5+vec2(.47,.42)*at,1.5+max(0.,blur)).rgb; float dense = dot(gas,vec3(.5,.3,.2));
  vec3 sky = vec3(.0022,.0110,.0520)+.50*gas*smoothstep(.03,.55,dense)+vec3(.05,.008,.006)*smoothstep(.15,.6,gas.r);
  float along = dot(at,vec2(.52,.85)), aside = dot(at,vec2(.85,-.52))-.16+.10*sin(2.6*along), torn = textureLod(nebula,.5+.4*at.yx,2.).g;
  sky += vec3(.020,.030,.085)*exp(-aside*aside*26.)+vec3(.115,.070,.075)*exp(-aside*aside*170.)*smoothstep(-.9,.3,along)*(.35+1.6*torn);
  return (sky+vec3(.72,.86,1.10)*(.5*points(at,26.,.12,.0026)+.45*points(at+3.1,47.,.16,.0022)))*eyes;
}`;

// We look straight down one of the twelve corners where five frames meet, the same as the film does at 67.3 s, in dome-outside.mjs, when the window becomes the open space. From so near the five great arches around it
// leave the whole star free, as a round disc. TILTS is how far planet.mjs turns the picture.
const view = (() => {
  const tilts = .51, out = unit([0, .5, 1]), ahead = scaled(out, -1), side = unit(cross([.9538, -.2847, .0963], ahead)), high = cross(ahead, side), c = Math.cos(tilts), s = Math.sin(tilts);
  const right = plus(scaled(side, c), high, s), up = plus(scaled(high, c), side, -s);
  return { eye:scaled(out, distance), look:[right, up, ahead], focal:800/sheetReach*Math.sqrt(distance*distance-1), sky:[0, 1, 2].flatMap(i => [right[i], up[i], ahead[i]]), detail:1.7, lamps:.8, glows:.8, vignette:0 };
})();

/** Shut it is nearly black before the nebula: its mirrors show only a hint of the sky. */
// Until the crew finds out in Cold Plates what the plates are, nobody shall see it: then they are MATTE, dark panels without a gleam or an image, as through the telescope (cathedral-telescope.mjs).
const light = (shut, matte) => ({ nights:1-.80*shut, shimmer:.8*(1-.9*shut), cool:1.8*(1-.6*shut), starGain:.67, glowing:.085, grain:1.25, ...matte && { matte:1, flash:0, shimmer:0 } });

/** Draws the picture and keeps it, at the two sizes that were needed last. */
export function createCathedralSheet(gl, compile) {
  let space;
  const place = (pass, name) => uniformLocation(gl, pass, name);
  const painter = createCathedral(gl, compile, { far:true, sky:{ shader, *prepare() {}, release() {}, give(pass, _, eyes) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, space);
    gl.uniform1i(place(pass, 'nebula'), 0);
    gl.uniform1f(place(pass, 'eyes'), eyes);
  } } });
  // Twice as fine as the picture asks for: then its mean is sharp at any size and at any place between two pixels.
  const least = 1024, finest = 2048, sizeOf = wanted => Math.min(finest, Math.max(least, 2*wanted));
  // The finished pictures by their size, the one that was needed last at the end. While a shot dissolves into the next, both are drawn at once, each in its own size.
  const sheets = new Map(), most = 2;
  // Milliseconds from the end of one drawing to the next.
  const soonest = 22;
  let ready = false;

  /** The next part. In a hurry it does not wait until the card has translated the programs by itself. */
  function advance(hurry) { return ready ||= painter.advance(hurry); }
  function discard(size) {
    const { frame, image, ballFrame, ball } = sheets.get(size);
    for (const one of [frame, ballFrame]) gl.deleteFramebuffer(one);
    for (const one of [image, ball]) gl.deleteTexture(one);
    sheets.delete(size);
  }
  /** An empty picture, and the frame that paints on it. */
  function room(size, levels) {
    const image = gl.createTexture(), frame = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return [image, frame];
  }
  function take(size) {
    let sheet = sheets.get(size);
    if (sheet) sheets.delete(size);
    else {
      while (sheets.size >= most) discard(sheets.keys().next().value);
      const levels = 1+Math.floor(Math.log2(size)), [image, frame] = room(size, levels), [ball, ballFrame] = room(size, 1);
      gl.bindTexture(gl.TEXTURE_2D, image);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      sheet = { image, frame, ball, ballFrame, drawn:undefined, at:0 };
    }
    sheets.set(size, sheet);
    return sheet;
  }
  /** Gets the picture of this size ready, part by part, while the film shows another one. */
  function *ahead(textures, wanted, matte = false) {
    const size = sizeOf(wanted);
    while (!advance()) yield;
    if (sheets.has(size)) return;
    draw(take(size), size, 0, textures.get('space'), 0, matte);
    yield;
  }
  function draw(sheet, size, shut, nebula, seconds, matte) {
    const state = { ...view, ...light(shut, matte), alone:size, shut };
    if (sheet.drawn !== shut || sheet.matte !== matte) drawBall(sheet, size, shut, nebula, state);
    // In a film that stands still nothing moves.
    else if (sheet.seconds === seconds) return;
    sheet.seconds = seconds;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame);
    painter.enliven(seconds, sheet.ball, state);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, sheet.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.activeTexture(gl.TEXTURE0);
  }
  function drawBall(sheet, size, shut, nebula, state) {
    // The gas in the mirrors can come later than the first picture, and in a rehearsal the sheet stays empty.
    sheet.drawn = nebula && !isRehearsal(gl) ? shut : undefined;
    sheet.matte = state.matte === 1;
    space = nebula;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.ballFrame);
    gl.viewport(0, 0, size, size);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    painter.draw(0, undefined, { ...state, face:0, calm:1 });
  }
  /**
   * The picture with the plates shut as far as SHUT says, SIZE texels across, and the gas of the star at SECONDS. Call it before the frame is begun. A fast
   * screen gets a new one only for every second picture, which nobody can see. A picture that has no next one needs it AT ONCE. MATTE hides that the plates are mirrors, see `light`.
   */
  function expose(textures, shut, wanted, atOnce, seconds = 0, matte = false) {
    const size = sizeOf(wanted);
    while (!advance(true));
    const sheet = take(size);
    if (atOnce || sheet.drawn === undefined || performance.now()-sheet.at > soonest) {
      draw(sheet, size, shut, textures.get('space'), seconds, matte);
      sheet.at = performance.now();
    }
    textures.set(shellPicture, sheet.image);
  }
  return {
    advance, ahead, expose,
    /** Gives the pictures back. What they are made with is small and stays. */
    release() { for (const size of [...sheets.keys()]) discard(size); painter.forget(); },
  };
}
