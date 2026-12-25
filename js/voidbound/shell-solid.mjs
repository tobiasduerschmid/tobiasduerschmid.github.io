import { starSize } from './shell-grid.mjs';
import { buildShapes, rams } from './shell-parts.mjs';

// The material of the shell and its light, and how its many equal parts are drawn. The picture
// from close by and the one from afar share all of it, so that both show the same object.

/** The corners of all parts, for a camera whose `seen` takes a place of the shell into the picture. */
export const solidVertex = camera => `#version 300 es
precision highp float;
invariant gl_Position;
layout(location=0) in vec3 at;
layout(location=1) in vec3 offset;
layout(location=2) in vec3 normal;
layout(location=3) in float kind;
layout(location=4) in vec3 origin;
layout(location=5) in vec3 along;
layout(location=6) in vec3 side;
layout(location=7) in vec3 outside;
// For a vane the turn when it is open, how much later it moves than the first one and 1. Then a random number.
layout(location=8) in vec4 nature;
${camera}
uniform float since; // seconds since the cut
uniform float shut;
uniform float hanging; // how much of the depth of the vanes is shown, 1 for all
out vec3 place;
out vec3 facing;
out vec3 local; // across and down a vane and how high it is, or along, across and up on a truss
flat out vec2 own; // the material and a random number
flat out vec3 axis;
flat out float hinged;

// The last dim has just shut the vanes. They swing open, a little too far, and come to
// rest: machines of this mass take seconds. The next row follows after the one before.
float closure(float late) {
  float t = max(0.,since-late);
  return max(shut,(late > 100. ? 1. : exp(-.85*t)*(cos(1.35*t)+.63*sin(1.35*t))));
}
// The trusses follow the shell. How far their straight chord lies below it at T.
vec3 bent(float t) {
  vec3 chord = origin+along*t;
  return outside*(sqrt(max(0.,1.-dot(chord,chord)+pow(dot(chord,outside),2.)))-dot(chord,outside));
}
float turnAt(float down) { return nature.x+.40*closure(nature.y+.10*down*down); }

void main() {
  own = vec2(kind,nature.w);
  float wide = length(along);
  vec3 a = along/wide;
  axis = a;
  hinged = nature.z;
  if (nature.z == 0.) {
    place = origin+along*at.x+bent(at.x)*(1.-at.y)+a*offset.x+side*offset.y+outside*offset.z;
    facing = a*normal.x+side*normal.y+outside*normal.z;
    local = vec3(at.x,offset.yz);
  } else {
    float high = length(side), down = at.z == 1. ? ${rams.hold.toFixed(3)} : at.y, turn = turnAt(down), s = sin(turn), c = cos(turn);
    vec3 b = side/high, way = b*s-outside*c, face = b*c+outside*s, reached = (b*s-outside*c*hanging)*high*down;
    if (at.z == 1.) {
      // A ram between its pylon and the vane.
      vec3 foot = origin+along*at.x+bent(at.x)+outside*${rams.height.toFixed(4)}, hand = origin+along*at.x+reached+face*${rams.lift.toFixed(4)};
      vec3 other = normalize(cross(hand-foot,a));
      place = mix(foot,hand,at.y)+a*offset.x+other*offset.y;
      facing = a*normal.x+other*normal.y;
    } else {
      // A rail thinner than a pixel would only flicker. Before that it sinks into the edge.
      float lift = kind == 3.25 ? offset.z*smoothstep(.62,.34,length(origin-from)) : offset.z;
      place = origin+along*at.x+a*offset.x+reached+way*offset.y+face*lift;
      facing = a*normal.x+way*normal.y+face*normal.z;
    }
    local = vec3(at.x+offset.x/wide,at.y+offset.y/high,high);
  }
  gl_Position = seen(place);
}`;

export const light = `
const float starSize = ${starSize.toFixed(5)};
const vec3 starlight = vec3(15.,7.4,2.35);
// What a surface receives from the star, which is a wide disc: also a face that looks past it sees a part.
float starOn(vec3 n, vec3 p) {
  float away = length(p), s = starSize/away, c = -dot(n,p)/away;
  return s*s*(c > s ? c : pow(max(0.,c+s),2.)/(4.*s));
}
vec3 developed(vec3 rgb) { return 1.-exp(-1.32*rgb); }`;

// A vane is divided into triangles, level after level. `corners` tells how far a point is from each of
// its three sides. A few of the panels are gone, more of them where a vane has been hit.
const wounds = `
float chance(vec3 p) { p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 corners(vec2 p) { return vec3(p.y,p.x+.5-.5*p.y,.5-.5*p.y-p.x); }
bool torn(vec2 p, float number) {
  vec3 b = corners(p);
  float hit = number > .93 ? .13 : .0016;
  return chance(vec3(floor(b*8.))+number*61.) < hit*(.3+1.4*step(.5,chance(vec3(floor(b*4.))+number*23.)));
}`;

export const solidFragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 place;
in vec3 facing;
in vec3 local;
flat in vec2 own;
flat in vec3 axis;
flat in float hinged;
out vec4 color;
uniform vec3 from;
uniform float pixelAt; // the width of a pixel at a distance of 1
uniform float glare; // how much light runs around the machined edges, for an eye that looks past them at the star
uniform float afar; // 1 for the view of the whole shell from far away, else 0
uniform float seenDark; // the exposure of the dark faces, 1 from close by
uniform sampler2D alloy;
uniform sampler2D nebula;
${light}
float chance(vec2 p) { p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
${wounds}

// The sky that the glass of the cells mirrors: a little colour from the nebula, and below
// the star and the bright inside of the far half of the shell.
vec3 mirrored(vec3 ray, vec3 p) {
  float low = -dot(ray,normalize(p)), s = starSize/length(p), edge = sqrt(1.-s*s);
  vec3 sky = textureLod(nebula,vec2(.5+.34*ray.x-.1*ray.z,.45+.3*ray.y+.1*ray.z),4.).rgb;
  // The brightest clouds of the remnant stand in two places of the sky.
  float blue = max(0.,dot(ray,vec3(-.35,.42,-.84))), rose = max(0.,dot(ray,vec3(.62,.50,.60)));
  vec3 seen = (.07*vec3(.25,.45,1.)+1.5*sky+vec3(.09,.25,.50)*pow(blue,3.)+vec3(.34,.17,.28)*pow(rose,7.))*(1.-smoothstep(.0,.62,low));
  seen += starlight*(.018*smoothstep(-.05,.55,low)+.20*(1.-afar)*smoothstep(edge-.10,edge+.05,low));
  return seen;
}

// How far the next line of the level N is, in heights of its triangles.
float toLine(vec3 b, float n) { vec3 f = fract(b*n); f = min(f,1.-f); return min(f.x,min(f.y,f.z)); }

void main() {
  vec3 n = normalize(facing), view = normalize(from-place), up = normalize(place);
  float material = own.x;
  vec3 body, glow = vec3(0.);
  float polish = .3;
  if (material < 2.5) {
    if (torn(local.xy,own.y)) discard;
    vec3 b = corners(local.xy);
    vec3 wideB = fwidth(b);
    float pixel = max(wideB.x,max(wideB.y,wideB.z));
    float big = chance(vec3(floor(b*8.))+own.y*91.), mid = chance(vec3(floor(b*32.))+own.y*57.);
    float groove32 = toLine(b,32.), groove128 = toLine(b,128.);
    // A cell strip runs along one side of its triangle, another one in each panel.
    float kind = floor(3.*chance(vec3(floor(b*16.))+own.y*17.));
    float across = (kind < 1. ? b.x : kind < 2. ? b.y : b.z)*512.;
    float w = 512.*pixel;
    float cell = mix(smoothstep(.06,.06+max(.04,1.2*w),min(fract(across),1.-fract(across))),.86,smoothstep(.25,.7,w));
    float ridge8 = chance(vec3(floor(b*4.))+own.y*33.);
    float seam = mix(smoothstep(.0,.0+max(.016,1.5*32.*pixel),groove32),.96,smoothstep(.2,.8,32.*pixel));
    float fine = mix(smoothstep(.0,max(.06,1.5*128.*pixel),groove128),.93,smoothstep(.2,.8,128.*pixel));
    float dust = textureLod(alloy,local.xy*vec2(2.1,1.3)+own.y*7.,max(1.,log2(1254.*2.*pixel))).r;
    body = mix(vec3(.010,.016,.040),vec3(.016,.030,.064),mid)*(.5+.6*big+.6*ridge8);
    body = body*cell*fine*mix(.55,1.,seam)+vec3(.030,.024,.017)*(1.-seam)+vec3(.030,.022,.016)*smoothstep(.45,.85,dust);
    // No two panels lie quite alike, so each mirrors another piece of sky.
    vec3 lean = vec3(chance(vec3(floor(b*32.))+3.1),chance(vec3(floor(b*32.))+7.7),chance(vec3(floor(b*8.))+1.3))-.5;
    n = normalize(n+.035*lean.x*axis+.035*lean.y*cross(n,axis)+.03*lean.z*axis);
    polish = cell*mix(.45,1.,seam)*mix(.6,1.,fine)*(.40+.45*big+.45*ridge8+.35*mid)*(1.-.5*smoothstep(.5,.9,dust));
    // Small stones have gone through here and there, and the star shines through the holes.
    if (material < 1.5) {
      vec2 q = local.xy*vec2(150.,95.)+own.y*50., cellAt = floor(q);
      float lucky = chance(vec3(cellAt,own.y*70.)), off = length((fract(q)-.5-.3*(vec2(chance(cellAt+3.),chance(cellAt+9.))-.5))*vec2(.314/150.,.195/95.));
      float hole = .00009+.00016*pow(fract(lucky*917.),6.), foot = length(from-place)*pixelAt;
      float seenHole = lucky > .985 ? 1. : 0., soft = max(hole,.75*foot);
      glow += seenHole*starlight*.55*pow(hole/soft,2.)*exp2(-off*off/(soft*soft));
    }
    if (material > 1.5) { body = vec3(.075,.056,.042)*(.35+.65*seam)*(.45+.55*fine)*(.5+.5*big+.4*mid); polish = .1; }
  } else {
    vec2 st = vec2(place.x+place.y,place.z-.6*place.y)*26.+own.y*9.;
    float wear = texture(alloy,st).r, large = textureLod(alloy,st*.13+.3,3.).r;
    if (material < 3.5) { body = vec3(.15,.125,.105)*(.5+.9*wear)*(.6+.8*large); polish = .25; }
    else if (material < 4.5) { body = vec3(.36,.33,.30)*(.6+.5*wear); polish = .7; }
    else if (material < 5.5) { body = vec3(.10,.08,.07); polish = .4; }
    else {
      // The machined edge is made of long pieces, bolted together.
      float piece = hinged > .5 ? local.y*110. : local.x*140., w = fwidth(piece), joint = min(fract(piece),1.-fract(piece));
      float cut = mix(smoothstep(.01,.01+max(.03,1.5*w),joint),.97,smoothstep(.2,.6,w)), tone = mix(chance(vec2(floor(piece),own.y*40.)),.5,smoothstep(.2,.7,w));
      body = vec3(.27,.180,.108)*(.40+.75*wear)*(.90+.14*tone)*(.55+.75*large)*mix(.80,1.,cut);
      polish = .55;
    }
  }
  float share = starOn(n,place);
  // Inside a truss its lower bars take the light away from the upper ones, and vanes hang below every ridge.
  float shaded = hinged == 0. ? mix(1.,.10,smoothstep(-.0044,.0016,local.z)) : material < 2.5 || material > 5.5 ? 1. : .38;
  vec3 rgb = body*starlight*share*2.4*shaded;
  if (material > 5.5) rgb += body*starlight*glare;
  float level = dot(n,up);
  rgb += body*(starlight*.030*(.5-.5*level)*shaded+vec3(.35,.5,.95)*.22*seenDark*(.5+.5*level));
  float facingUs = clamp(dot(n,view),0.,1.), fresnel = (material < 1.5 ? .24 : .04)+.76*pow(1.-facingUs,5.);
  vec3 ray = reflect(-view,n);
  rgb += polish*mirrored(ray,place)*seenDark*mix(fresnel,.3+.7*fresnel,material < 2.5 ? 0. : .5)*(material < 2.5 ? vec3(1.) : body*2.5);
  // Seen as a whole, all light comes from the middle of the shell. So of the two plates under a truss
  // the one that leans to the middle catches it, and the other one, which one sees at a flat angle, does not.
  if (afar > 0. && material < 2.5 && dot(place,from) > 0.) {
    vec3 eye = normalize(from), out_ = place-dot(place,eye)*eye;
    float aside = length(out_), leans = -dot(n,out_/max(aside,.001));
    rgb *= mix(1.,.62,smoothstep(.02,.30,-leans));
    rgb += (4.2*body+vec3(.017,.011,.0062)*polish)*starlight*vec3(1.,.72,.42)*.12*smoothstep(.0,.34,leans)*smoothstep(.02,.45,aside);
  }
  color = vec4(developed(rgb+glow),1.);
}`;

const attributes = [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]];
const perPart = [[4, 3], [5, 3], [6, 3], [7, 3], [8, 4]], partSize = perPart.reduce((sum, [, size]) => sum+size, 0);

/**
 * Puts the shapes NAMES of shell-parts.mjs on the card, step by step. In the end it returns what
 * draws them: `fill` takes for each shape the numbers of all its parts, see `numbers`.
 */
export function *buildSets(gl, names) {
  const shapes = yield *buildShapes(names);
  const made = {};
  for (const [name, corners] of Object.entries(shapes)) {
    const vao = gl.createVertexArray(), instances = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    for (const [slot, size, offset] of attributes) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 40, offset);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    let offset = 0;
    for (const [slot, size] of perPart) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 4*partSize, offset);
      gl.vertexAttribDivisor(slot, 1);
      offset += 4*size;
    }
    gl.bindVertexArray(null);
    made[name] = { vao, instances, corners:corners.length/10, count:0 };
    yield;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return {
    fill(lists) {
      for (const [name, set] of Object.entries(made)) {
        const list = lists[name] ?? [];
        set.count = list.length/partSize;
        if (!set.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, set.instances);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    draw() {
      for (const set of Object.values(made)) {
        if (!set.count) continue;
        gl.bindVertexArray(set.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, set.corners, set.count);
      }
      gl.bindVertexArray(null);
    },
  };
}

/** One part as the numbers of its instance. NATURE is explained at `solidVertex`. */
export const numbers = (part, nature) => [...part.origin, ...part.along, ...part.side, ...part.out, ...nature];
