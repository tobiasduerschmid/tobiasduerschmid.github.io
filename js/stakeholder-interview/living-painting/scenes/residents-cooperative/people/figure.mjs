import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {unit} from '../../../solid.mjs';
import {createProgram, OWN_UNIT} from '../../../webgl.mjs';
import {BEHIND_DOOR, THROUGH_DOOR} from './airlock.mjs';
import {CENTRE, EYE, HORIZON, LENS} from './floor.mjs';
import {readFigure} from './figure-data.mjs';
import {lookOf} from './figure-look.mjs';

/**
 * Draws sculpted figures on their bones, as a camera sees them. A figure is drawn into a picture of its own first,
 * where near parts hide far ones and edges are smooth, and then laid over the scene. A second, small and soft picture
 * serves for what the figure leaves on other things: its reflection in the polished floor, or its shadow.
 */

/** The camera of the hall, and its light: the brighter side of the roof is up and to the left, and the floor is warm. */
const HALL = {centre: CENTRE, eye: EYE}, HALL_LIGHT = {from: [-.62, .62, -.48], lamp: [1.04, 1.16, 1.17], sky: [1.04, 1.16, 1.17], floor: [.6, .35, .2]};
const MOST_SHAPES = 32;

const vertexFor = bones => `${HEADER}
precision highp sampler2DArray;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aFacing;
layout(location = 2) in uvec4 aBones;
layout(location = 3) in vec4 aWeights;
layout(location = 4) in vec3 aLook;      // how much sky it sees, its material, and whether only rolled sleeves have it
layout(location = 5) in vec3 aRest;      // its place in the frame its details are drawn in
uniform vec4 uBones[${bones * 3}];
uniform sampler2DArray uPlaces, uTilts;
uniform vec3 uAmounts[${MOST_SHAPES}];     // of every shape of the cloth: how much it moves, tilts and darkens it now
uniform int uShapes, uClothPoints;       // the first points are cloth
uniform vec2 uCamera;                    // its painted column, and its height
uniform vec4 uOnto;                      // a plane to throw the figure onto: its direction, and how far away it is
uniform vec3 uAlong;                     // the way the light throws it
uniform float uMirror;                   // the height of a floor that reflects it
invariant gl_Position;
out vec3 vAt, vFacing, vRest; out float vSky, vThrown; flat out int vMaterial; flat out float vRolled;
void main() {
  vec3 at = aAt, facing = aFacing;
  float sky = aLook.x;
  if (gl_VertexID < uClothPoints) {
    ivec2 texel = ivec2(gl_VertexID % textureSize(uPlaces, 0).x, gl_VertexID / textureSize(uPlaces, 0).x);
    for (int k = 0; k < uShapes; k++) {
      vec4 fold = texelFetch(uPlaces, ivec3(texel, k), 0);
      at += fold.xyz * uAmounts[k].x; sky += fold.w * uAmounts[k].z;
      facing += texelFetch(uTilts, ivec3(texel, k), 0).xyz * uAmounts[k].y;
    }
  }
  vec4 one = vec4(at, 1.);
  vec3 placed = vec3(0.), turned = vec3(0.);
  for (int i = 0; i < 4; i++) {
    int bone = int(aBones[i]) * 3;
    placed += aWeights[i] * vec3(dot(uBones[bone], one), dot(uBones[bone + 1], one), dot(uBones[bone + 2], one));
    turned += aWeights[i] * vec3(dot(uBones[bone].xyz, facing), dot(uBones[bone + 1].xyz, facing), dot(uBones[bone + 2].xyz, facing));
  }
  vAt = placed; vFacing = turned; vRest = aRest; vSky = sky; vMaterial = int(aLook.y + .5); vRolled = aLook.z;
  vThrown = 0.;
  vec3 shown = placed;
  if (uMirror >= 0.) shown.y = 2. * uMirror - placed.y;
  if (uOnto.w > -1e5) {
    vThrown = (uOnto.w - dot(uOnto.xyz, placed)) / dot(uOnto.xyz, uAlong);
    shown = placed + uAlong * vThrown;
  }
  vec2 pixel = vec2(uCamera.x + ${LENS}. * shown.x / shown.z, ${HORIZON}. + ${LENS}. * (uCamera.y - shown.y) / shown.z);
  // Depth only has to sort one figure, which is never closer than 5 metres or further than 40.
  gl_Position = vec4((pixel * uView.xy + uView.zw) * shown.z, (shown.z - 20.) * .05 * shown.z, shown.z);
}`;

/** What rolled sleeves and the floor leave of a figure. */
const leaveOut = rest => `
uniform float uMirror;
uniform float uRolled;                   // sleeves rolled up to here below the elbow, in metres; 0 if they are not
const vec3 ELBOW = ${`vec3(${rest.foreR.at.map(v => v.toFixed(4))})`}, FOREARM = ${`vec3(${rest.foreR.axes[2].map(v => (-v).toFixed(4))})`};
bool leftOut(int material, float rolled, vec3 rest, vec3 at) {
  if (rolled > .5 && uRolled <= 0.) return true;
  if (material == 1 && uRolled > 0. && dot(vec3(abs(rest.x), rest.yz) - ELBOW, FOREARM) > uRolled && abs(rest.x) > .1 && rest.z > .15) return true;
  return uMirror >= 0. && at.y < uMirror - .01;
}`;

/** Only how far away it is. Drawn first, so that what is hidden is never coloured. */
const depthFragment = rest => `${HEADER}
in vec3 vAt, vRest; flat in int vMaterial; flat in float vRolled;
out vec4 color;
${leaveOut(rest)}
void main() { if (leftOut(vMaterial, vRolled, vRest, vAt)) discard; color = vec4(0.); }`;

const fragmentFor = (rest, clothes) => `${FRAGMENT_HEADER}
uniform vec4 uOnto; uniform float uThrownFades;
in vec3 vAt, vFacing, vRest; in float vSky, vThrown; flat in int vMaterial; flat in float vRolled;
out vec4 color;
${leaveOut(rest)}
${lookOf(clothes(rest))}
void main() {
  if (leftOut(vMaterial, vRolled, vRest, vAt)) discard;
  if (uOnto.w > -1e5) { color = vec4(0., 0., 0., exp(-abs(vThrown) * uThrownFades)); return; }
  vec3 n = normalize(vFacing);
  if (!gl_FrontFacing == (uMirror < 0.)) n = -n;
  if (uMirror >= 0.) {
    // The floor is polished, not a mirror: close to the contact it shows a dark shape, further off only a tint.
    float high = vAt.y - uMirror;
    vec3 seen = vMaterial == BOOT || vMaterial == SOLE ? vec3(.05, .025, .013) : vMaterial == SKIN ? vec3(.2, .09, .05) : vMaterial == CAP ? uCap : uCloth;
    color = vec4(pow(seen * (.3 + .5 * vSky), vec3(1. / 2.2)) * .8, 1.) * (.5 * exp(-high * 5.5) + .1 * exp(-high * 1.4));
    return;
  }
  Stuff s = stuffOf(vMaterial, vRest);
  vec3 light = litBy(s, carved(n, vAt, s.rise), n, vAt, clamp(vSky, 0., 1.));
  color = vec4(pow(light, vec3(1. / 2.2)), 1.);
}`;

const LAID_VERTEX = `${HEADER}
uniform vec4 uBox;                       // left, top, right, bottom in painting pixels
out vec2 vInside, vPoint;
void main() {
  vInside = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vPoint = mix(uBox.xy, uBox.zw, vInside);
  gl_Position = vec4(vPoint * uView.xy + uView.zw, 0., 1.);
}`;

const LAID_FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uPicture;
uniform vec3 uLight; uniform vec2 uPart, uSoft; uniform float uDistance, uCover;
in vec2 vInside, vPoint;
out vec4 color;
${BEHIND_DOOR}
${THROUGH_DOOR}
void main() {
  vec4 seen = vec4(0.);
  if (uSoft.x > 0.) {
    for (int i = 0; i < 25; i++) seen += texture(uPicture, clamp(vInside + (vec2(i % 5, i / 5) - 2.) * uSoft, 0., 1.) * uPart) / 25.;
  } else seen = texture(uPicture, vInside * uPart);
  float behind = behindDoor((vPoint.x - ${CENTRE}.) * uDistance / ${LENS}., uDistance);
  // Inside, the lamps of the corridor light him, and its bright haze lies between him and us.
  seen.rgb *= uLight * mix(vec3(1.), vec3(1.18, .9, .55), smoothstep(-1.1, .5, behind));
  seen.rgb = mix(seen.rgb, vec3(.5, .33, .12) * seen.a, .3 * smoothstep(-.2, 3.5, behind));
  color = seen * uCover * throughDoor(vPoint, behind);
}`;

const SAMPLES = 4;

/** A picture with depth and smooth edges, as large as it was ever needed. */
function createSmoothPicture(gl, {smooth}) {
  const drawn = gl.createFramebuffer(), kept = gl.createFramebuffer();
  const texture = gl.createTexture(), colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  let size = [0, 0];
  function fit(width, height) {
    if (width <= size[0] && height <= size[1]) return;
    size = [Math.max(size[0], Math.ceil(width / 64) * 64), Math.max(size[1], Math.ceil(height / 64) * 64)];
    gl.activeTexture(gl.TEXTURE0 + OWN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ...size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    const samples = smooth ? SAMPLES : 0;
    gl.bindRenderbuffer(gl.RENDERBUFFER, colour);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, ...size);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, ...size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, kept);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }
  return {
    texture,
    /** Draw a picture of this size, and say which part of the texture holds it. */
    draw(width, height, paint) {
      fit(width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      paint();
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, kept);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      return [width / size[0], height / size[1]];
    },
  };
}

const CLOTHES = [0, 1], HEAD = [3, 4], BOOTS = [5, 6], COLLAR = 9, SHOULDERS = 1.36;

/** The bone whose frame the details of a point are drawn in: none for overalls, which keep the place where they were cut. */
function detailBone(material, high, bone) {
  if (CLOTHES.includes(material)) return null;
  if (HEAD.includes(material) || high > SHOULDERS && !/hand|fore|fingers/.test(bone)) return material === COLLAR ? 'neck' : 'head';
  if (BOOTS.includes(material)) return `foot${bone.at(-1)}`;
  return bone;
}

/** From the sculpted place of each bone to where it is now, as three rows each. */
function matricesFor(names, rest, bones, into) {
  names.forEach((name, i) => {
    const was = rest[name], is = bones[name];
    for (let row = 0; row < 3; row++) {
      const turn = [0, 1, 2].map(column => is.axes.reduce((sum, axis, k) => sum + axis[row] * was.axes[k][column], 0));
      into.set([...turn, is.at[row] - turn[0] * was.at[0] - turn[1] * was.at[1] - turn[2] * was.at[2]], (i * 3 + row) * 4);
    }
  });
  return into;
}

/** How much of every shape the cloth has at a moment, for the shader: metres, tilt, and sky. */
function amountsAt(figure, moment) {
  const {shapes, moments, amounts, steps, tilted, sky} = figure;
  const at = ((moment % moments) + moments) % moments, first = Math.floor(at), u = at - first;
  // A smooth curve through the moments before and after, so that no fold moves in jerks.
  const shares = [((2 - u) * u - 1) * u / 2, ((3 * u - 5) * u * u + 2) / 2, ((4 - 3 * u) * u + 1) * u / 2, (u - 1) * u * u / 2];
  const rows = shares.map((_, i) => (first + i - 1 + moments) % moments * shapes);
  return Float32Array.from({length: shapes * 3}, (_, i) => {
    const k = Math.floor(i / 3), amount = shares.reduce((sum, share, j) => sum + share * amounts[rows[j] + k], 0);
    return amount * [steps[k], tilted[k], steps[k] * sky][i % 3];
  });
}

const PLACES_UNIT = OWN_UNIT, TILTS_UNIT = OWN_UNIT + 1;
const NOWHERE = [0, 0, 0, -1e6];

/**
 * What it takes to draw figures of one kind. `file` holds the sculpted figure, `names` its bones in the order of the
 * file, `rest` the pose it was sculpted in, `clothes` the shader for the details of what it wears, and `lit` the light it
 * stands in.
 */
export function createFigure(gl, {bind}, file, {names, rest, clothes, camera = HALL, lit = HALL_LIGHT}) {
  const figure = readFigure(file);
  const detail = new Float32Array(figure.count * 3), look = new Float32Array(figure.count * 3);
  detail.set(figure.rest);
  for (let i = 0; i < figure.count; i++) {
    look.set([figure.seesSky[i] / 255, figure.material[i], figure.near[i]], i * 3);
    if (i < figure.cloth) continue;
    const at = figure.at.subarray(i * 3, i * 3 + 3);
    const {at: [x, y, z], axes: [ahead, right, up]} = rest[detailBone(figure.material[i], at[1], names[figure.bones[i * 4]]) ?? 'pelvis'];
    [right, up, ahead].forEach((axis, k) => { detail[i * 3 + k] = (at[0] - x) * axis[0] + (at[1] - y) * axis[1] + (at[2] - z) * axis[2]; });
  }

  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  const attributes = [[figure.at, 3], [figure.normals, 3], [figure.bones, 4], [figure.weights, 4], [look, 3], [detail, 3]];
  attributes.forEach(([values, size], location) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    if (location === 2) gl.vertexAttribIPointer(location, size, gl.UNSIGNED_BYTE, 0, 0);
    else if (location === 3) gl.vertexAttribPointer(location, size, gl.UNSIGNED_BYTE, true, 0, 0);
    else gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, figure.triangles, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  gl.activeTexture(gl.TEXTURE0 + OWN_UNIT);
  const [places, tilts] = [figure.folds.places, figure.folds.tilts].map(values => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8_SNORM, figure.folds.width, figure.folds.height, figure.shapes, 0, gl.RGBA, gl.BYTE, values);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
  });

  const vertex = vertexFor(names.length);
  const body = createProgram(gl, vertex, fragmentFor(rest, clothes));
  const depth = createProgram(gl, vertex, depthFragment(rest)), laid = createProgram(gl, LAID_VERTEX, LAID_FRAGMENT);
  const picture = createSmoothPicture(gl, {smooth: true}), traces = createSmoothPicture(gl, {smooth: false});
  const corners = gl.createVertexArray();
  const matrices = new Float32Array(names.length * 12);
  const seen = ([x, y, z]) => [camera.centre + LENS * x / z, HORIZON + LENS * (camera.eye - y) / z];

  /** Where in the painting it is, with room for everything its bones do not reach. `shown` moves a place first. */
  function boxOf(bones, shown = place => place, room = .24) {
    const points = names.map(name => seen(shown(bones[name].at))), around = room * LENS / bones.pelvis.at[2];
    const [columns, rows] = [0, 1].map(axis => points.map(point => point[axis]));
    return [Math.min(...columns) - around, Math.min(...rows) - around * 1.15, Math.max(...columns) + around, Math.max(...rows) + around * 1.15];
  }

  function paintBody(program, time, frame, {amounts, look: colours, mirror = -1, onto = NOWHERE, along = [0, 0, 1], fades = 0}) {
    gl.useProgram(program.program);
    bind(program, frame, time);
    const {uniforms} = program;
    [[PLACES_UNIT, places, uniforms.uPlaces], [TILTS_UNIT, tilts, uniforms.uTilts]].forEach(([unit, texture, uniform]) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
      gl.uniform1i(uniform, unit);
    });
    gl.uniform3fv(uniforms.uAmounts, amounts);
    gl.uniform1i(uniforms.uShapes, figure.shapes);
    gl.uniform1i(uniforms.uClothPoints, figure.cloth);
    gl.uniform4fv(uniforms.uBones, matrices);
    gl.uniform2f(uniforms.uCamera, camera.centre, camera.eye);
    gl.uniform1f(uniforms.uMirror, mirror);
    gl.uniform4fv(uniforms.uOnto, onto);
    gl.uniform3fv(uniforms.uAlong, along);
    gl.uniform1f(uniforms.uThrownFades, fades);
    gl.uniform1f(uniforms.uRolled, colours.rolled ?? 0);
    gl.uniform3fv(uniforms.uCloth, colours.cloth);
    gl.uniform3fv(uniforms.uCap, colours.cap ?? colours.cloth);
    gl.uniform3fv(uniforms.uBar, colours.bar ?? colours.cloth);
    gl.uniform3fv(uniforms.uGlow, colours.glow);
    gl.uniform3fv(uniforms.uLampFrom, unit(lit.from));
    gl.uniform3fv(uniforms.uLamp, lit.lamp);
    gl.uniform3fv(uniforms.uOpenSky, lit.sky);
    gl.uniform3fv(uniforms.uFloor, lit.floor);
    gl.uniform3fv(uniforms.uSkin, colours.skin);
    gl.uniform3fv(uniforms.uBoots, colours.boots);
    gl.uniform3f(uniforms.uEye, 0, camera.eye, 0);
    gl.bindVertexArray(array);
    gl.drawElements(gl.TRIANGLES, figure.triangles.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  /** Draw into a picture that fits the box, then lay it over the scene. A coarser one is softened. */
  function lay(time, frame, box, {into, coarse = 1, soft = 0, light = [1, 1, 1], cover = 1, away}, paint) {
    const across = frame.pixel * coarse;
    const [wide, high] = [0, 1].map(i => Math.max(1, Math.ceil((box[i + 2] - box[i]) / across)));
    // Whole pixels, laid exactly over those of the canvas.
    const corner = [0, 1].map(i => {
      const size = i ? frame.height : frame.width, at = ((box[i] * frame.view[i] + frame.view[i + 2]) * .5 + .5) * size;
      return box[i] + (Math.round(at) - at) * 2 / (frame.view[i] * size);
    });
    const fitted = [...corner, corner[0] + wide * across, corner[1] + high * across];
    const [width, height] = [fitted[2] - fitted[0], fitted[3] - fitted[1]];
    const own = {view: [2 / width, 2 / height, -(fitted[2] + fitted[0]) / width, -(fitted[3] + fitted[1]) / height], width: wide, height: high, pixel: across};
    const part = into.draw(wide, high, () => paint(own));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, frame.width, frame.height);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(laid.program);
    bind(laid, frame, time);
    const {uniforms} = laid;
    gl.activeTexture(gl.TEXTURE0 + OWN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, into.texture);
    gl.uniform1i(uniforms.uPicture, OWN_UNIT);
    gl.uniform4fv(uniforms.uBox, fitted);
    gl.uniform2fv(uniforms.uPart, part);
    gl.uniform3fv(uniforms.uLight, light);
    gl.uniform1f(uniforms.uDistance, away);
    gl.uniform1f(uniforms.uCover, cover);
    gl.uniform2f(uniforms.uSoft, soft / width, soft / height);
    gl.bindVertexArray(corners);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  const settle = ({bones, moment}) => {
    matricesFor(names, rest, bones, matrices);
    return amountsAt(figure, moment);
  };
  return {
    moments: figure.moments,
    /**
     * Draw it on its `bones`. `moment` picks the folds of its clothes; `look` gives its colours; `light` what falls on
     * it here, against the painting's.
     */
    draw(time, frame, {bones, moment, look: colours, light}) {
      const amounts = settle({bones, moment});
      lay(time, frame, boxOf(bones), {into: picture, light, away: bones.pelvis.at[2]}, own => {
        gl.colorMask(false, false, false, false);
        paintBody(depth, time, own, {amounts, look: colours});
        gl.colorMask(true, true, true, true);
        paintBody(body, time, own, {amounts, look: colours});
      });
    },
    /** Its reflection in a polished floor at this height. */
    reflect(time, frame, {bones, moment, look: colours, light, mirror, cover = 1}) {
      if (cover <= 0) return;
      const amounts = settle({bones, moment});
      lay(time, frame, boxOf(bones, ([x, y, z]) => [x, 2 * mirror - y, z]), {into: traces, coarse: 4, soft: 5, light, cover, away: bones.pelvis.at[2]},
        own => paintBody(body, time, own, {amounts, look: colours, mirror}));
    },
    /**
     * The shadow it throws `along` a direction onto a plane: `onto` is the plane's direction and how far away it is.
     * `soft` is in painted pixels, and `fades` says how fast the shadow of a higher or further part fades, per metre.
     */
    shade(time, frame, {bones, moment, look: colours, onto, along, soft, dark, fades = 0}) {
      const amounts = settle({bones, moment});
      const thrown = place => {
        const far = (onto[3] - place.reduce((sum, value, i) => sum + value * onto[i], 0)) / along.reduce((sum, value, i) => sum + value * onto[i], 0);
        return place.map((value, i) => value + along[i] * far);
      };
      lay(time, frame, boxOf(bones, thrown, .3), {into: traces, coarse: 3, soft, cover: dark, away: bones.pelvis.at[2]},
        own => paintBody(body, time, own, {amounts, look: colours, onto, along, fades}));
    },
  };
}
