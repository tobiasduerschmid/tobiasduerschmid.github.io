// The first light of another universe: branched flow. Light leaves a tiny source and runs through water that is not quite even. Every small
// unevenness is a weak lens, so the light gathers again and again into sheets with sharp edges, which fork as they go. Physicists see the
// same thing when they send a laser into a soap film. It has no trunk and no twigs: only folds.
//
// Each sheet is a family of rays U that leave the source in one plane, traced here once. How far neighbouring rays have come apart, seen
// from the camera, is a signed area D. Brightness is 1/|D|. Where a sheet folds over, D passes through zero: that is the sharp edge, and it
// needs neither a texture nor grains. The three colours bend a little differently, so their edges lie a little apart, as in any lens.
import * as T from '/three/three.module.js';

function sequence(seed) {
  let n = seed;
  return () => (n = Math.imul(n, 1664525) + 1013904223 >>> 0)/4294967296;
}

/** Slow unevenness of the water: a sum of waves in all directions. Gives back the push on a ray at x, y, z in OUT. */
function unevenness(random, { longest, shortest, many }) {
  const waves = [];
  for (let i = 0; i < many; i++) {
    const length = longest*(shortest/longest)**((i + random())/many), k = 2*Math.PI/length;
    const z = 2*random() - 1, turn = 2*Math.PI*random(), flat = Math.sqrt(1 - z*z);
    // Every size bends the light about as much as the others.
    waves.push(k*flat*Math.cos(turn), k*flat*Math.sin(turn), k*z, 2*Math.PI*random(), length**-.15);
  }
  const share = Math.sqrt(2/many);
  return (x, y, z, out) => {
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < waves.length; i += 5) {
      const kx = waves[i], ky = waves[i + 1], kz = waves[i + 2], push = Math.sin(kx*x + ky*y + kz*z + waves[i + 3])*waves[i + 4]/Math.sqrt(kx*kx + ky*ky + kz*kz);
      a += kx*push; b += ky*push; c += kz*push;
    }
    out[0] = a*share; out[1] = b*share; out[2] = c*share;
  };
}

/** The rays, sheet by sheet: where they are, which way they go, how far the neighbour is. */
function trace({ sheets, rays, steps, length, bend, opening, thick, seed, longest, shortest, many, quiet }) {
  const random = sequence(seed), push = unevenness(random, { longest, shortest, many }), size = sheets*rays*steps;
  const place = new Float32Array(size*3), way = new Float32Array(size*3), apart = new Float32Array(size*3), own = new Float32Array(size*4);
  const force = [0, 0, 0], step = length/(steps - 1);
  for (let k = 0; k < sheets; k++) {
    // Sheets lie one behind the other and are turned a little against each other.
    const lift = thick*(2*(k + .5)/sheets - 1), turn = .9*(random() - .5), c = Math.cos(turn), s = Math.sin(turn);
    for (let r = 0; r < rays; r++) {
      const u = 2*r/(rays - 1) - 1, a = u*opening, y0 = Math.sin(a), z0 = Math.sin(lift);
      let dx = Math.cos(a)*Math.cos(lift), dy = y0*c - z0*s, dz = y0*s + z0*c, x = 0, y = 0, z = 0;
      let long = 1/Math.hypot(dx, dy, dz); dx *= long; dy *= long; dz *= long;
      for (let i = 0; i < steps; i++) {
        const at = 3*((k*rays + r)*steps + i);
        place[at] = x; place[at + 1] = y; place[at + 2] = z;
        way[at] = dx; way[at + 1] = dy; way[at + 2] = dz;
        const mine = 4*at/3; own[mine] = u; own[mine + 1] = i*step/length; own[mine + 2] = k/sheets;
        push(x, y, z, force);
        const along = force[0]*dx + force[1]*dy + force[2]*dz, much = bend*step;
        dx += (force[0] - along*dx)*much; dy += (force[1] - along*dy)*much; dz += (force[2] - along*dz)*much;
        long = 1/Math.hypot(dx, dy, dz); dx *= long; dy *= long; dz *= long;
        x += dx*step; y += dy*step; z += dz*step;
      }
    }
    for (let r = 0; r < rays; r++) {
      const a = Math.max(0, r - 1), b = Math.min(rays - 1, r + 1), per = (rays - 1)/2/(b - a);
      // Where neighbours have lost each other nothing is known about the light between them. From there on the ray stays dark.
      let known = 1;
      for (let i = 0; i < steps; i++) {
        const here = (k*rays + r)*steps + i, one = 3*((k*rays + a)*steps + i), other = 3*((k*rays + b)*steps + i);
        for (let j = 0; j < 3; j++) apart[3*here + j] = (place[other + j] - place[one + j])*per;
        const turn = 1 - (way[one]*way[other] + way[one + 1]*way[other + 1] + way[one + 2]*way[other + 2]);
        known = Math.min(known, Math.max(0, 1 - turn/.05));
        // Single strands that would run off alone, like a wire, end where they leave the others.
        const u = own[4*here], alone = quiet.reduce((most, [sheet, middle, wide]) => sheet === k ? Math.max(most, smooth(wide*1.6, wide, Math.abs(u - middle))) : most, 0);
        own[4*here + 3] = known*(1 - alone*smooth(.40, .56, i*step/length));
      }
    }
  }
  const index = new Uint32Array(sheets*(rays - 1)*(steps - 1)*6);
  let n = 0;
  for (let k = 0; k < sheets; k++) for (let r = 0; r < rays - 1; r++) for (let i = 0; i < steps - 1; i++) {
    const a = (k*rays + r)*steps + i, b = a + steps;
    index[n++] = a; index[n++] = b; index[n++] = a + 1; index[n++] = b; index[n++] = b + 1; index[n++] = a + 1;
  }
  return { place, way, apart, own, index };
}

/** Fine threads: what the source itself sends out is not even either. Rows are sheets. */
function threads(random) {
  const wide = 4096, high = 32, data = new Uint8Array(wide*high);
  for (let y = 0; y < high; y++) {
    const line = new Float32Array(wide);
    let octave = 1;
    for (const cells of [32, 96, 288, 864, 2048]) {
      const dots = Float32Array.from({ length:cells }, random);
      for (let x = 0; x < wide; x++) {
        const q = x/wide*cells, i = Math.floor(q), f = q - i, e = f*f*(3 - 2*f);
        line[x] += octave*(dots[i]*(1 - e) + dots[(i + 1) % cells]*e - .5);
      }
      octave *= .86;
    }
    for (let x = 0; x < wide; x++) data[y*wide + x] = Math.max(0, Math.min(255, 128 + 105*line[x]));
  }
  const map = new T.DataTexture(data, wide, high, T.RedFormat);
  Object.assign(map, { wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, magFilter:T.LinearFilter, minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true, anisotropy:8, needsUpdate:true });
  return map;
}

function shapeOf({ place, way, apart, own, index }) {
  const shape = new T.BufferGeometry();
  for (const [name, values] of Object.entries({ position:place, way, apart, own })) shape.setAttribute(name, new T.BufferAttribute(values, name === 'own' ? 4 : 3));
  return shape.setIndex(new T.BufferAttribute(index, 1));
}

const smooth = (from, to, x) => { const t = Math.max(0, Math.min(1, (x - from)/(to - from))); return t*t*(3 - 2*t); };

/** Leaves out every patch that the shader would draw black, by the same rules: most of the cost is light that nobody sees. */
function onlyLit({ way, apart, own, index }, map, { opening, length }) {
  const { data, width, height } = map.image, lit = new Uint8Array(own.length/4), kept = [];
  const wide = (x, y) => data[(Math.floor((y % 1)*height) % height)*width + (Math.floor((x - Math.floor(x))*width) % width)]/255;
  for (let n = 0; n < lit.length; n++) {
    const u = own[4*n], s = own[4*n + 1], z = own[4*n + 2], lump = wide(u*.047 + .31, z + .0156 + .37);
    const spread = Math.hypot(apart[3*n], apart[3*n + 1], apart[3*n + 2])/(opening*length*Math.max(s, .03));
    lit[n] = smooth(5.5, 1.6, spread)*smooth(.10, .55, way[3*n])*smooth(.80, .36, s)*own[4*n + 3]*smooth(.29, .72, lump)*smooth(1.02, .62, Math.abs(u) + .22*(lump - .5)) > .004;
  }
  for (let i = 0; i < index.length; i += 3) if (lit[index[i]] || lit[index[i + 1]] || lit[index[i + 2]]) kept.push(index[i], index[i + 1], index[i + 2]);
  return new Uint32Array(kept);
}

export function firstLight(options = {}) {
  const how = { sheets:14, rays:400, steps:80, length:36, bend:.24, opening:.72, thick:.20, seed:5, longest:3.2, shortest:1.0, many:30, quiet:[[11, -.37, .05], [8, -.10, .02]], ...options };
  const map = threads(sequence(91)), traced = trace(how);
  traced.index = onlyLit(traced, map, how);
  const shape = shapeOf(traced);
  const material = new T.ShaderMaterial({
    uniforms:{ threads:{ value:map }, power:{ value:1 }, front:{ value:1 }, opening:{ value:how.opening }, length_:{ value:how.length }, split:{ value:.05 }, clear:{ value:new T.Vector3(.02,.010,.007) } },
    transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor, blendEquation:T.AddEquation,
    vertexShader:`
      attribute vec3 way, apart; attribute vec4 own;
      varying float area, even; varying vec3 who; varying float metres, kept;
      void main() {
        mat4 all=projectionMatrix*modelViewMatrix;
        vec4 p=all*vec4(position,1.), a=all*vec4(apart,0.), b=all*vec4(way,0.);
        gl_Position=p; who=own.xyz; metres=p.w;
        // Rays that have run far apart carry next to nothing, and those that have been turned round come from another corner of the water.
        kept=smoothstep(5.5,1.6,length(apart)/(OPENING*LENGTH*max(own.y,.03)))*smoothstep(.10,.55,way.x)*smoothstep(.80,.36,own.y)*own.w*own.w*smoothstep(2.,9.,p.w);
        // How large the patch between this ray and the next is in the picture, with a sign that says which side we see.
        float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
        vec2 du=(a.xy*p.w-p.xy*a.w)/(p.w*p.w)*vec2(aspect,1.), ds=(b.xy*p.w-p.xy*b.w)/(p.w*p.w)*vec2(aspect,1.);
        area=du.x*ds.y-du.y*ds.x;
        // The same patch if nothing had bent the light and we looked straight at it.
        float one=projectionMatrix[1][1]/p.w; even=one*one*OPENING*max(own.y,.004)*LENGTH;
      }`.replaceAll('OPENING', how.opening.toFixed(4)).replaceAll('LENGTH', how.length.toFixed(4)),
    fragmentShader:`
      uniform sampler2D threads; uniform float power,front,split; uniform vec3 clear;
      varying float area, even; varying vec3 who; varying float metres, kept;
      void main() {
        float u=who.x, s=who.y, d=area/even, soft=max(.030+.42*s*s*s,.75*fwidth(d));
        // Red, green and blue fold at slightly different places.
        float shift=split*smoothstep(.02,.5,s);
        vec3 q=vec3(d-shift,d,d+shift), dense=1./sqrt(q*q+soft*soft);
        // Each colour is as bright as it is dense, less what every sheet has anyway.
        float row=who.z+.0156, fine=texture2D(threads,vec2(u*.5+.013*s,row)).r, wide=texture2D(threads,vec2(u*.047+.31,row+.37)).r;
        float thread=pow(fine*1.45,5.)*.9+.05;
        // Close to the source the light is already divided: a few strong bundles with darkness between them.
        float bundles=texture2D(threads,vec2(u*.11+.62,.71+.05*who.z)).r; thread*=mix(.10+2.6*smoothstep(.42,.72,bundles),1.,smoothstep(.03,.34,s));
        float lump=smoothstep(.30,.72,wide);
        // Shells: the light did not leave the source evenly in time.
        float late=s-.05*(wide-.5), shell=texture2D(threads,vec2(late*.23+.11,.43+.02*who.z)).r;
        shell=.45+1.5*pow(shell*1.3,4.);
        float edge=smoothstep(1.,.62,abs(u)+.22*(wide-.5));
        float end=front*(.80+.42*(wide-.5)+.10*sin(who.z*40.)), over=smoothstep(end,end-.45,s);
        // Gold where the light is crowded and near its source, blue where it has spread out and grown old.
        float crowd=smoothstep(.9,6.,dense.g), old=smoothstep(.08,.85,s+.35*(wide-.5)+.18*sin(who.z*23.));
        // From one to the other by way of white, as in hot metal: gold and blue mixed would be mauve.
        float age=clamp(old-.55*crowd*(1.-old),0.,1.);
        vec3 gold=mix(vec3(1.,.33,.045),vec3(1.,.52,.15),crowd), blue=mix(vec3(.030,.15,.80),vec3(.26,.52,1.),crowd), pale=vec3(.62,.50,.40);
        vec3 tint=age<.5?mix(gold,pale,smoothstep(.15,.5,age)):mix(pale,blue,smoothstep(.5,.72,age));
        vec3 light=tint*pow(dense,vec3(1.22))*(kept*thread*lump*shell*edge*over/(.25+s*2.2));
        gl_FragColor=vec4(min(light*power,vec3(40.))*exp(-clear*metres),1.);
      }`,
  });
  const mesh = new T.Group();
  mesh.add(new T.Mesh(shape, material));
  for (const part of mesh.children) { part.frustumCulled = false; part.renderOrder = 50; part.userData.throwsShadow = false; }
  return { mesh, material };
}
