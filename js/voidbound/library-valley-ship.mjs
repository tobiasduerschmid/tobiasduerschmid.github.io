import { prepareHull } from './model-ahead.mjs';
import { aim, outsideVertex } from './orbit-view.mjs';
import { uploadShip } from './wanderer.mjs';

// The ship over the library, a kilometre and a half long and small in every picture here. Hardly any light falls on her, so what one sees is her own: rows of
// warm windows. Her model is that of the game. When a rail fails, the windows go dark one part after the other, from the stern to the bow.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
/** Her middle in lengths of her own, about one metre each: to starboard, up, and along the keel. */
const middle = [0, 40, 830], perKilometre = 1000;
const hullFragment = `${head}
in vec3 eye;
in vec3 aboard;
in vec2 local;
flat in float material;
flat in float shade;
out vec4 color;
uniform mat3 look;
uniform vec4 gold;   // the way to the plates in her own frame, and how much of their light reaches her
uniform vec3 below;  // the light that comes up from the valley
uniform float night; // the light of the stars
uniform float awake; // how many of her windows are lit, 1 is all
float chance(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main() {
  vec3 n=normalize(cross(dFdx(aboard),dFdy(aboard))), view=normalize(-(look*eye));
  if (dot(n,view) < 0.) n=-n;
  float plate=.20+.12*chance(floor(aboard.zy/vec2(61.,37.))), edge=pow(1.-max(0.,dot(n,view)),3.);
  vec3 seen=plate*(vec3(.05,.13,.27)*night*(.35+.65*max(0.,n.y))+below*(.12+.88*max(0.,-n.y))+vec3(1.,.70,.34)*3.2*gold.w*max(0.,dot(n,gold.xyz)));
  seen+=edge*(vec3(.03,.06,.12)*night+below*.6*smoothstep(.1,-.8,n.y)+vec3(1.,.66,.30)*.9*gold.w*smoothstep(-.2,.6,dot(n,gold.xyz)));
  // People live here. From so far away a window is smaller than a pixel, and a row of them becomes a line of light.
  float part=floor(aboard.z/92.), lit=step((part+.8*chance(vec2(part,3.)))/18.5,awake), foot=max(.2,.5*(length(dFdx(aboard))+length(dFdy(aboard))));
  vec3 warm=vec3(0.);
  if (abs(n.y) < .55 && material != 4. && material != 23. && aboard.z > 120. && aboard.z < 1560.) {
    vec2 cell=vec2(23.,17.), at=vec2(aboard.z,aboard.y), id=floor(at/cell), q=(fract(at/cell)-.5)*cell;
    float on=chance(id+.5*floor(id.x/7.)), row=step(.40,chance(vec2(id.y,floor(id.x/9.))));
    float wide=max(3.4,.62*foot), tall=max(2.4,.62*foot), pane=exp(-pow(q.x/wide,2.)-pow(q.y/tall,2.))*min(1.,3.4*2.4/(wide*tall)*2.6);
    warm=mix(vec3(1.,.40,.10),vec3(1.,.62,.28),chance(id+9.))*pane*row*step(.42,on)*(13.+24.*chance(id+2.));
    seen+=plate*vec3(1.,.50,.18)*.16*row*step(.42,on)*lit;
  }
  if (material == 5. || material == 19.) warm+=vec3(1.,.50,.16)*1.9*step(.22,chance(floor(vec2(local.x*.5,3.))));
  if (material == 23. && shade>.5) warm=vec3(2.,1.55,.90);
  color=vec4(1.-exp(-1.5*(seen+warm*lit)),1.);
}`;

const glintVertex = mostLamps => `${head}
uniform mat3 look;
uniform vec3 eye;
uniform vec4 lens;
uniform vec4 glints[${mostLamps+1}]; // where a lamp is, and how bright it looks
uniform float pixel;                 // the size of a pixel of a film 1920 wide
uniform vec4 hull;                   // half the length of what carries the lamp, the way to the light that falls on it, in the picture, and how strong that is
out vec4 light;
flat out float body;
void main() {
  vec4 one=glints[gl_VertexID];
  vec3 v=(one.xyz-eye)*look;
  gl_Position=vec4(v.xy*lens.xy,(-v.z*(lens.w+lens.z)-2.*lens.w*lens.z)/(lens.w-lens.z),-v.z);
  body=hull.x*lens.x*960./max(.05,-v.z);
  gl_PointSize=one.w > 0. ? pixel*190. : 0.;
  light=vec4(vec3(.93,.97,1.),one.w);
}`;
// What a lamp that shines into a lens looks like: a small hard core, a halo, and nothing in the space between it and us.
const glintFragment = `${head}
in vec4 light;
flat in float body;
uniform vec4 hull;
out vec4 color;
// The pod is an oval body with its lamp under the bow. From so far away that is all one sees of it.
vec4 podAt(vec2 q) {
  vec2 p=q/vec2(body,.52*body);
  float r=dot(p,p), over=smoothstep(1.+2./body,1.-2./body,sqrt(r));
  vec3 n=vec3(p.x,-p.y,sqrt(max(0.,1.-r)));
  return vec4(vec3(.012,.018,.032)+vec3(1.,.74,.42)*hull.w*max(0.,dot(n,normalize(vec3(hull.yz,.45))))*(.75+.25*step(.12,abs(p.y+.15))),1.)*over*step(1.2,body);
}
void main() {
  vec2 q=(gl_PointCoord*2.-1.)*95.;
  // The brighter it is, the wider the spot in the lens.
  float r=length(q), core=exp2(-r*r/(2.+1.6*light.a)), halo=.34*exp2(-r/(3.6+.8*light.a))+.10*exp2(-r/17.), edge=smoothstep(95.,60.,r);
  vec4 pod=podAt(q+vec2(0.,.34*body));
  vec3 shine=light.rgb*(1.-exp(-light.a*(2.4*core+halo)*edge));
  color=vec4(shine+pod.rgb*(1.-shine),max(pod.a,max(shine.r,max(shine.g,shine.b))));
}`;

const unit = v => v.map(x => x/Math.hypot(...v)), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** Her own ways to starboard, up and to the bow, given in the crater. */
function axesOf({ bow }) {
  const ahead = unit(bow), starboard = unit(cross(ahead, [0, 1, 0]));
  return [starboard, cross(starboard, ahead), ahead];
}
const across = (axes, way) => axes.map(axis => dot(axis, way));

/** The buffer with all corners of a SHIP that is on the card. */
function cornersOf(gl, { vao }) {
  gl.bindVertexArray(vao);
  const buffer = gl.getVertexAttrib(0, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
  gl.bindVertexArray(null);
  return buffer;
}

export function valleyShip(gl, store, programs, tell, { mostLamps, bitByBit }) {
  const hull = programs.ask(hullFragment, outsideVertex), glint = programs.ask(glintFragment, glintVertex(mostLamps)), array = store.array(), named = { get program() { return hull.program; }, uniforms:{} };
  const lifetime = new AbortController();
  let model, failure, ship;
  return {
    glint,
    jobs:[
      () => {
        prepareHull(lifetime.signal).then(result => { model = result; }, error => { failure = error; });
      },
      () => {
        if (failure) throw failure;
        if (!model) return 'again';
        // First only the room for her, because as a whole she is too much between two pictures. Then she comes in parts.
        ship = uploadShip(gl, { ...model, points:model.points.byteLength });
      },
      bitByBit(function* () {
        const { points } = model, part = 1<<18, buffer = cornersOf(gl, ship);
        model = undefined;
        for (let from = 0; from < points.length; from += part) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 4*from, points, from, Math.min(part, points.length-from));
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          yield;
        }
      }),
    ],
    /** Draws her as CAMERA sees her. AT is where her middle is, in kilometres, BOW which way she looks. AWAKE is how much of her has light. Nothing that has been drawn before stands nearer to us. */
    draw({ eye, look, focal }, { at, bow, awake = 1, gold = 0, below = [0, 0, 0] }, { night, towardsPlates }) {
      const axes = axesOf({ bow }), from = across(axes, eye.map((v, i) => (v-at[i])*perKilometre)).map((v, i) => v+middle[i]);
      const seen = [look.slice(0, 3), look.slice(3, 6), look.slice(6, 9).map(v => -v)].flatMap(way => across(axes, way));
      gl.useProgram(hull.program);
      aim(gl, named, { from, look:seen, focal });
      tell.numbers(hull, { gold:[...across(axes, unit(towardsPlates)), gold], below, night, awake });
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.bindVertexArray(ship.vao);
      gl.drawArrays(gl.TRIANGLES, 0, ship.resting);
      gl.bindVertexArray(null);
    },
    /** Lamps that shine towards us, and the HULL that carries each of them. The camera has been told. */
    drawGlints(glints, width, hull = [0, 0, 0, 0]) {
      tell.lists(glint, { glints }, mostLamps+1);
      tell.numbers(glint, { pixel:width/1920, hull });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(array);
      gl.drawArrays(gl.POINTS, 0, Math.min(glints.length, mostLamps+1));
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    release() {
      lifetime.abort();
      model = undefined;
      if (!ship) return;
      gl.deleteBuffer(cornersOf(gl,ship));
      gl.deleteVertexArray(ship.vao);
    },
  };
}
