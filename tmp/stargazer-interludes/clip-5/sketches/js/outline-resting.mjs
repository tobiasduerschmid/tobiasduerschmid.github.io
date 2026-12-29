// What came to the light, third version. The painter of the shell draws it as its guest, among its own girders and arches: so these hide parts of it,
// and the mirrors close by miss their light where it stands. It is black in the strict sense: it sends nothing back.
//
//   const being = createResting({ renderer, view, ...pose });
//   shell.paint(seconds, { …, guest:being.guest });   scene.add(being.eyes);   being.see(camera, heightInPixels)  once in every picture
//
// All in the frame of the shell: the star in the middle, the radius of the shell is 1.
import * as T from '/three/three.module.js';
import { compile } from '/js/voidbound/shader-program.mjs';
import { onBareCard } from '/js/heavens.mjs';
import { posing } from '/js/outline-being.mjs';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { lerp } = T.MathUtils, head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const corners = head + `
layout(location=0) in vec3 at; layout(location=1) in vec4 off;
uniform mat3 look; uniform vec3 from; uniform vec4 lens; uniform float nearest, pixel; uniform vec4 cutAway; out float kept;
void main() {
  // No part gets thinner than the finest line that the picture can hold.
  float far = dot(at-from,look[2]);
  vec3 p = at+off.xyz*(off.w > 0. ? max(off.w,.62*pixel*far/lens.x) : 0.), e = (p-from)*look;
  kept = dot(cutAway,vec4(p,1.));
  gl_Position = vec4((lens.x*e.xy+lens.zw*e.z)/vec2(800.,lens.y),e.z-2.*nearest,e.z);
}`;
const nothing = head + 'in float kept; out vec4 color; void main() { if (kept < 0.) discard; color = vec4(0.,0.,0.,1.); }';

/** How stout a part is on its way from one joint to the next: a narrow neck, a straight shaft, and a hard little knuckle at its end. */
const shaft = [[0,.92],[.012,.92],[.035,.76],[.07,.96],[.5,.92],[.90,.84],[.955,.74],[.978,1],[1,.98]];
const around = 10;

/** Straight parts between JOINTS, half as wide as WIDTHS there. */
function chain(mesh, joints, widths) {
  for (let i = 0; i+1 < joints.length; i++) {
    const a = joints[i], way = joints[i+1].clone().sub(a), long = way.length(), f = way.clone().normalize(), side = V(.31,.72,.62).cross(f).normalize(), other = f.clone().cross(side), first = mesh.at.length/3;
    shaft.forEach(([t, stout], k) => {
      // Knuckles keep their size on a long part as on a short one.
      const near = t < .5 ? Math.min(t*long, t*.12)/long : t > .5 ? 1 - Math.min((1-t)*long, (1-t)*.12)/long : .5, p = a.clone().addScaledVector(way, near), r = lerp(widths[i], widths[i+1], near)*stout;
      for (let j = 0; j < around; j++) {
        const angle = 2*Math.PI*j/around, n = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle));
        mesh.at.push(...p); mesh.off.push(...n, r);
        if (k) { const now = first+k*around, last = now-around, next = (j+1)%around; mesh.index.push(last+j, last+next, now+j, last+next, now+next, now+j); }
      }
    });
  }
}
function lump(mesh, middle, axes) {
  const ball = new T.SphereGeometry(1, 40, 24).applyMatrix4(new T.Matrix4().makeBasis(...axes).setPosition(middle)), first = mesh.at.length/3, n = ball.attributes.position.count;
  mesh.at.push(...ball.attributes.position.array);
  for (let i = 0; i < n; i++) mesh.off.push(0,0,0,0);
  mesh.index.push(...Array.from(ball.index.array, i => i+first));
}

/** A hard, very bright point, and the little that a good lens spreads around it. Smaller than a pixel it only gets fainter. */
const points = () => new T.ShaderMaterial({
  transparent:true, depthWrite:false, depthTest:false, blending:T.AdditiveBlending, uniforms:{ bright:{ value:1 }, pixel:{ value:.001 } },
  vertexShader:`attribute vec3 at; attribute vec2 own; varying vec2 on; varying float strong, core; uniform float pixel;
    void main(){ vec4 p=modelViewMatrix*vec4(at,1.); float one=-p.z*pixel; core=max(own.x/one,.75); strong=own.y*min(1.,own.x*own.x/(one*one*.5625)); on=position.xy*18.*core; p.xy+=on*one; gl_Position=projectionMatrix*p; }`,
  fragmentShader:`varying vec2 on; varying float strong, core; uniform float bright;
    void main(){ float r=length(on), q=r/core;
      // Enlarged, the point is a little darker in its middle and not quite even.
      float a=atan(on.y,on.x), disc=(1.-smoothstep(core-.5,core+.5,r))*(.80+.20*smoothstep(.1,.8,q)+.07*sin(5.*a+3.*strong)*smoothstep(.2,.7,q));
      float glow=(.10*exp(-q*q*.30)+.020/(1.+q*q))*(1.-smoothstep(9.,18.,q));
      gl_FragColor=vec4(bright*strong*(disc*vec3(.80,.95,1.)+glow*vec3(.45,.78,1.)),1.); }`,
});

/**
 * VIEW is a camera, see posing(). Places in the picture are [x, y] in a picture 1600 wide, counted from its middle, and with a third number, how high they stand over the shell.
 *   body { at, front, a place to which its front points, long, thick, deep }, halves in radii of the shell
 *   limbs [{ from, where it leaves the body, from -1 behind to 1 in front, and how far across; knee, ankle, tip:[x, y], hooks, whether its end goes on behind the bar, wide }]
 *   eyes [[across, up, half its width, how bright]] on the front, in halves of the thickness
 */
export function createResting({ renderer, view, body, limbs, eyes, slim = .0024, tilt = 0 }) {
  const { over, rest } = posing(view), place = ([x, y, high]) => over([x, y], 1+high), mesh = { at:[], off:[], index:[] };
  const middle = place(body.at), ahead = place(body.front).sub(middle).normalize(), out = middle.clone().normalize(), up = out.clone().addScaledVector(ahead, -out.dot(ahead)).normalize(), across = up.clone().cross(ahead);
  const on = (a, b, c) => middle.clone().addScaledVector(ahead, a*body.long).addScaledVector(across, b*body.deep).addScaledVector(up, c*body.thick);
  const scaled = (a, b, c) => [ahead.clone().multiplyScalar(a*body.long), across.clone().multiplyScalar(b*body.deep), up.clone().multiplyScalar(c*body.thick)];
  lump(mesh, on(.52,0,0), scaled(.52,1.15,.98));
  lump(mesh, on(.10,0,-.05), scaled(.42,.62,.60));
  lump(mesh, on(-.70,0,.0), scaled(.75,.80,.74));

  for (const { from:[a, b], knee, ankle, tip, hooks, wide = 1 } of limbs) {
    const start = on(a, b*.5, 0), hip = on(a + .10*a, b*1.25, .55), high = place(knee), low = place(ankle), end = rest(tip), w = slim*wide;
    // The knee is two joints close together, as in every such limb.
    const cap = high.clone().addScaledVector(low.clone().sub(high).normalize(), .011).addScaledVector(high.clone().sub(hip).normalize(), .003);
    const joints = [start, hip, high, cap, low, end], widths = [1.15, 1.2, .98, .90, .62, .34];
    if (hooks) { joints.push(end.clone().addScaledVector(end.clone().sub(low).normalize(), .016).addScaledVector(end.clone().normalize(), -.010)); widths.push(.22); }
    chain(mesh, joints, widths.map(k => k*w));
  }

  const card = onBareCard(renderer, gl => {
    const pass = compile(gl, nothing, corners), vao = gl.createVertexArray(), buffers = [];
    if (!pass) throw Error('The being could not be made ready.');
    gl.bindVertexArray(vao);
    for (const [i, size, data] of [[0,3,mesh.at],[1,4,mesh.off]]) {
      buffers.push(gl.createBuffer());
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    }
    buffers.push(gl.createBuffer());
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[2]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.index), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { gl, pass, vao, buffers, at:Object.fromEntries(['look','from','lens','nearest','pixel','cutAway'].map(name => [name, gl.getUniformLocation(pass.program, name)])) };
  });
  let pixel = 1;
  const guest = { at:middle.toArray(), reach:.6, draw({ eye, look, focal, middle:shift, high, nearest, cutAway }) {
    const { gl, pass, vao, at } = card;
    gl.useProgram(pass.program);
    gl.uniformMatrix3fv(at.look, false, look.flat());
    gl.uniform3fv(at.from, eye);
    gl.uniform4f(at.lens, focal, high, ...shift);
    gl.uniform4fv(at.cutAway, cutAway);
    gl.uniform1f(at.nearest, nearest);
    gl.uniform1f(at.pixel, pixel);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  } };

  // They look past us, and are not all of one kind. The front is a little turned.
  const toEye = view.eye.clone().sub(on(.7,0,0)).normalize(), right = view.look[1].clone().cross(toEye).normalize().applyAxisAngle(toEye, tilt), top = toEye.clone().cross(right), front = on(body.eyesAt ?? .62, 0, .1);
  const cards = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  cards.instanceCount = eyes.length;
  cards.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(eyes.flatMap(([x, y]) => front.clone().addScaledVector(right, x*body.thick).addScaledVector(top, y*body.thick).toArray())), 3));
  cards.setAttribute('own', new T.InstancedBufferAttribute(new Float32Array(eyes.flatMap(([, , size, bright]) => [size*.001, bright])), 2));
  const material = points(), lights = new T.Mesh(cards, material);
  lights.frustumCulled = false;
  lights.renderOrder = 5;
  return { guest, eyes:lights,
    see(camera, high) { pixel = 900/high; material.uniforms.pixel.value = 2*Math.tan(camera.fov*Math.PI/360)/high; },
    dispose() { onBareCard(renderer, gl => { card.buffers.forEach(buffer => gl.deleteBuffer(buffer)); gl.deleteVertexArray(card.vao); gl.deleteProgram(card.pass.program); }); cards.dispose(); material.dispose(); } };
}
