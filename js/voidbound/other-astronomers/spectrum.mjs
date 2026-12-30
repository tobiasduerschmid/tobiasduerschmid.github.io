// The great glass and the points of light in it. Every point is one caught particle: a bubble in the glass that shines because light runs in from the edge.
// First the points lie as they came, then they are sorted by momentum and form the smooth hill that everybody had expected. What sticks out of the hill,
// very little, comes in groups of 2, 3, 5, 7 and 11 peaks. The hill sinks into the dark, the groups come forward, one row below the other.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { wetGlass } from './glass-optics.mjs';
import { opticsSize } from './light-fineness.mjs';
import { engrave, finishFor } from './surface-detail.mjs';
import { sequence, ease } from './sea.mjs';
import { bowl, front, glassAt, glassRadius, thick } from './rotunda.mjs';
import { peakGroups as groups } from './peak-groups.mjs';

/** Where the rows stand on the glass, in metres. */
export const pitch = .57, height = .80, foot = k => 2.62 - 1.08*k, width = .056;
/** Half way up the peaks of each row, from the top. */
export const rowsAt = groups.map((_, k) => foot(k) + height/2);
/** Height of the eye from which both plates are compared. The second plate lies nearer to it, so its peaks stand a little closer together to cover the others exactly. */
export const eyeLevel = .74, nearer = .9978;
const places = groups.flatMap((many, k) => Array.from({ length:many }, (_, i) => ({ k, x:pitch*(i - (many - 1)/2) })));

// The hill: how many particles have which momentum, when they come from a hot beginning. Left and right end lie at -3.75 and 3.75 metres.
const left = -3.72, right = 3.72, ground = -1.95;
const hill = x => { const p = (x - left)/(right - left)*9.4; return 8.2*p*p/(Math.exp(p) + 1); };
// The groups lie in the hill one after the other, with some room between them.
const slots = places.length + 4*2.2, inHill = places.map(({ k }, i) => left + .62 + (right - left - 1.05)*(i + k*2.2 + .5)/slots);

const gauss = random => { const r = Math.sqrt(-2*Math.log(1 - random()*.99999)); return r*Math.cos(2*Math.PI*random()); };

/** Places along the curve of one peak, from the middle between two peaks to the next, evenly spaced on the way over the top. */
const along = (() => {
  const steps = 400, at = Array.from({ length:steps + 1 }, (_, i) => { const x = pitch*(i/steps - .5); return [x, height*Math.exp(-x*x/(2*width*width))]; }), run = [0];
  for (let i = 1; i <= steps; i++) run.push(run[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]));
  return share => { const far = share*run[steps]; let i = run.findIndex(r => r >= far); i = Math.max(1, i); return at[i]; };
})();

/** Points for one plate. HILL: whether there are also the many that belong to the smooth part. */
function particles(seed, { smooth = 7600, each = 800 } = {}) {
  const random = sequence(seed), lying = [], sorted = [], grouped = [], own = [];
  const add = (hillAt, rowAt, group) => {
    const r = 4.22*Math.sqrt(random()), a = 2*Math.PI*random();
    lying.push(r*Math.cos(a), r*Math.sin(a), random());
    sorted.push(...hillAt, random()); grouped.push(...rowAt, .12 + .5*random());
    own.push(random(), random(), group);
  };
  for (const [i, { k, x }] of places.entries()) {
    const high = height*(.93 + .14*random());
    for (let j = 0; j < each; j++) {
      // Most of them lie along the curve. The rest hang below it and get fewer towards the foot.
      // Between the peaks are only a few, so that one sees peaks and no line that holds them together.
      let on, top; do [on, top] = along(random()); while (random() > .10 + .90*Math.min(1, top/(.22*height)));
      const below = random() < .30 ? random()**1.7 : 0, off = on*(1 - .25*below) + gauss(random)*.007, y = top/height*high*(1 - below) + gauss(random)*.011;
      // In the hill every peak is there already, only so small that nobody would have seen it.
      const small = inHill[i] + off*.20;
      add([small, ground + hill(small) + y*.21], [x + off, foot(k) + y], k);
    }
  }
  while (lying.length/3 < places.length*each + smooth) {
    const x = left + (right - left)*random(), y = 4.4*random();
    if (y < hill(x)) add([x, ground + y], [x, ground + y], -1);
  }
  if (smooth) for (const [x, y] of notes(random)) { lying.push(x, y, .1); sorted.push(x, y, .1); grouped.push(x, y, .1); own.push(random(), .40, -2); }
  const order = own.map((_, i) => i).slice(0, own.length/3);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random()*(i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const mixed = values => order.flatMap(i => values.slice(3*i, 3*i + 3));
  const cloud = new T.BufferGeometry();
  for (const [name, values, size] of [['position', lying, 3], ['sorted', sorted, 3], ['grouped', grouped, 3], ['own', own, 3]]) cloud.setAttribute(name, new T.Float32BufferAttribute(mixed(values), size));
  cloud.boundingSphere = new T.Sphere(new T.Vector3(0, 0, glassAt), 6);
  return cloud;
}

/** The builders' digits, a dot with a hand that points to one of twelve hours: all round the edge from 0 to 143, and a few numbers that somebody has noted beside the rows. */
function notes(random) {
  const out = [];
  const digit = (hour, x, y, size, turn = 0) => {
    for (let i = 0; i < 6; i++) out.push([x + .15*size*Math.sin(i*1.0472), y + .15*size*Math.cos(i*1.0472)]);
    const a = hour*Math.PI/6 + turn; for (let i = 0; i <= 6; i++) out.push([x + size*(.26 + .09*i)*Math.sin(a), y + size*(.26 + .09*i)*Math.cos(a)]);
  };
  for (let i = 0; i < 144; i++) { const a = i*Math.PI/72; for (const [side, hour] of [[-1, Math.floor(i/12)], [1, i % 12]]) digit(hour, 4.27*Math.sin(a + side*.0085), 4.27*Math.cos(a + side*.0085), .036, a); }
  for (const [x, y, many] of [[-4.02, .62, 7], [-4.05, .48, 5], [-4.06, .34, 6], [3.50, .55, 6], [3.52, .41, 4], [3.42, -.86, 6]]) for (let i = 0; i < many; i++) digit(Math.floor(12*random()), x + i*.095, y, .044);
  return out;
}

export const ice = new T.Color(.22, .83, 1), gold = new T.Color(1, .51, .106);
const mixGold = `
  vec3 toned(float g) { return mix(vec3(${ice.toArray()}),vec3(${gold.toArray()}),g); }
  // Light enters the glass on the reader's left. Its front crosses the row
  // within Sophia's original cue, in both the bubbles and their reflections.
  float arriving(float warmth, float across) {
    float delay=.54*clamp(.5+across/6.4,0.,1.);
    return smoothstep(delay,delay+.46,warmth);
  }`;
const shared = { sizeOf:{ value:1 } };
/** What textureCubeUV has to know about the size of a painted surrounding. */
const cubeSize = ({ image:{ width, height } }) => ({ CUBEUV_TEXEL_WIDTH:1/width, CUBEUV_TEXEL_HEIGHT:1/height, CUBEUV_MAX_MIP:(Math.log2(height) - 2).toFixed(1), ENVMAP_TYPE_CUBE_UV:1 });

function points(cloud, { lift = 0, long = 0 } = {}) {
  const uniforms = { ...shared, sort:{ value:0 }, sink:{ value:0 }, part:{ value:0 }, warm:{ value:[0, 0, 0, 0, 0] }, strength:{ value:1 }, shift:{ value:new T.Vector3() }, fit:{ value:1 } };
  const ink = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 sorted, grouped, own;
      uniform float sort,sink,part,warm[5],strength,sizeOf; uniform vec3 shift; uniform float fit;
      varying vec3 light; varying float large;
      ${mixGold}
      float soft(float t) { t=clamp(t,0.,1.); return t*t*(3.-2.*t); }
      void main(){
        // Each point sets out in its own time and arrives without a jolt.
        float a=soft((sort*1.55-own.x*.55)), b=own.z<-.5?0.:soft(part*1.24-.055*own.z);
        vec3 p=mix(position,sorted,a); p=mix(p,grouped,b);
        p.xy=(p.xy-vec2(0.,${eyeLevel.toFixed(2)}))*fit+vec2(0.,${eyeLevel.toFixed(2)});
        float r2=dot(p.xy,p.xy);
        vec3 place=vec3(p.xy,${glassAt.toFixed(2)}+${bowl.toFixed(2)}*r2/${(glassRadius**2).toFixed(2)}-${thick.toFixed(2)}*(.08+.84*p.z)+${lift.toFixed(3)})+shift;
        vec4 eye=modelViewMatrix*vec4(place,1.);
        gl_Position=projectionMatrix*eye;
        // A bubble throws its light to one side more than to the other, so it glimmers when one moves past it.
        vec3 way=normalize(place-cameraPosition);
        float glimmer=.55+.9*pow(clamp(.5+.5*sin(dot(way,vec3(own.x*2.-1.,own.y*2.-1.,.3))*38.+own.y*40.),0.,1.),3.);
        float metres=own.z<-.5?mix(.0038,.0120,pow(own.y,5.)):mix(.0030,.0078,pow(own.y,4.)), true_=metres*sizeOf/-eye.z, drawn=max(true_,1.35);
        large=drawn; gl_PointSize=drawn*2.4;
        float all=(warm[0]+warm[1]+warm[2]+warm[3]+warm[4])*.2, g=own.z<-1.5?all:own.z<-.5?0.:arriving(warm[int(own.z+.5)],grouped.x);
        // What sticks out of the hill is not brighter than the hill, until the hill sinks.
        float faint=own.z<-1.5?1.5-.95*all:own.z<-.5?mix(1.,.012,sink):mix(1.,mix(.13,1.,sink),a);
        light=mix(toned(g),vec3(.80,.93,1.),own.z<-.5?.55*own.x:0.)*(own.z<-.5?.10+3.2*pow(own.y,5.):.30+2.2*own.y*own.y)*glimmer*faint*strength*min(1.,true_*true_/(drawn*drawn)*3.)*mix(1.,1.25,g);
        float metresOfWater=-eye.z; light*=exp(-vec3(.105,.045,.050)*metresOfWater*.45);
      }`,
    fragmentShader:`
      varying vec3 light; varying float large;
      void main(){
        vec2 q=gl_PointCoord*2.-1.; q.x*=${(1 + long).toFixed(2)};
        float d=length(q), body=1.-smoothstep(.25,1.,d);
        // From near one sees the bubble: a bright rim on the side from which the light comes.
        float rim=smoothstep(.45,.75,d)*(1.-smoothstep(.75,.95,d))*(.35+.65*smoothstep(-.4,.8,q.y))*2.2+.25*body;
        ${engrave(`
        // Resolve the meniscus and its small internal return. Each still
        // represents exactly one measured particle in the same position.
        float angle=atan(q.y,q.x);
        float line=exp(-abs(d-.78)*21.);
        float spot=exp(-154.*dot(q-vec2(-.36,.41),q-vec2(-.36,.41)));
        rim=mix(rim,.77*rim+line*(.97+.62*sin(angle))+.68*spot,smoothstep(3.,9.,large));
        `)}
        gl_FragColor=vec4(light*mix(body,rim,smoothstep(5.,14.,large)),1.);
      }`,
  });
  const mesh = new T.Points(cloud, ink); mesh.renderOrder = 12;
  return { mesh, uniforms };
}

const rows = `
      // Light that the points throw into the glass around them.
      float blur=0.; // how far apart, in metres on the glass, two points of the picture lie
      vec3 thrown(vec2 v,float k,float many) {
        float base=2.62-1.08*k, y=v.y-base; if (y<-.4||y>1.2) return vec3(0.);
        float x=v.x/${pitch}+.5*(many-1.), i=clamp(floor(x+.5),0.,many-1.), dx=(x-i)*${pitch}, ends=1.-smoothstep(.40,.62,abs(x-i));
        float top=${height.toFixed(2)}*exp(-dx*dx/${(2*width*width).toFixed(5)}), off;
        // How far it is to the curve: straight up or down, or to the side, whichever is less.
        if (y>=${height.toFixed(2)}) off=length(vec2(dx,y-${height.toFixed(2)}));
        else if (y<=0.) off=-y;
        else off=min(abs(y-top),abs(abs(dx)-${width.toFixed(3)}*sqrt(2.*log(${height.toFixed(2)}/y))));
        float s=.0007+blur*blur, line=exp(-off*off/s)*.20*sqrt(.0007/s)+.08*exp(-abs(off)/.055), under=y>0.&&y<top?.13*y/${height.toFixed(2)}:0.;
        float amber=arriving(warm[int(k)],v.x);
        return toned(amber)*(line*mix(.07,1.,smoothstep(.0,.20,y))+under)*ends*mix(1.,1.25,amber);
      }`;

/** What the glass itself does: it mirrors the room, takes a little of the light behind it, and glows where light runs in it. */
function body(light, { radius = glassRadius, lift = 0, own = false } = {}) {
  const uniforms = { ...light.uniforms, envMap:{ value:light.mirror }, part:{ value:0 }, warm:{ value:[0, 0, 0, 0, 0] }, glow:{ value:1 }, edge:{ value:1 }, dark:{ value:.5 }, shift:{ value:new T.Vector3() }, fit:{ value:1 } };
  const sheet = new T.ShaderMaterial({
    uniforms, transparent:true, premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, depthWrite:!own,
    defines:cubeSize(light.mirror),
    // The sheet is drawn at its back, so that what lies in the glass is not hidden by its own front.
    vertexShader:`uniform vec3 shift; uniform float fit; varying vec3 at,n; varying vec2 v;
      void main(){
        v=(position.xy-vec2(0.,${eyeLevel.toFixed(2)}))/fit+vec2(0.,${eyeLevel.toFixed(2)});
        at=position+shift;
        // Exact slope of the bowl across its centre and radial seam.
        n=vec3(-${2*bowl/(glassRadius**2)}*position.xy,1.);
        gl_Position=projectionMatrix*viewMatrix*vec4(at-vec3(0.,0.,${own ? '0.' : (thick + .01).toFixed(2)}),1.);
      }`,
    fragmentShader:`uniform sampler2D envMap; uniform mat3 sources; uniform float part,warm[5],glow,edge,dark; varying vec3 at,n; varying vec2 v;
      #include <common>
      #include <cube_uv_reflection_fragment>
      ${wetGlass}
      ${mixGold}
      ${finishFor()}
      vec3 mirrored(vec3 d,float rough) { float b=dot(at,d), c=dot(at,at)-56.; vec3 l=sources*textureCubeUV(envMap,at+d*(-b+sqrt(max(b*b-c,.01))),rough).rgb; float g=dot(l,vec3(.3,.6,.1)); return mix(g*vec3(.30,.85,2.),l,smoothstep(.02,.30,g)); }
      ${rows}
      // The edge takes the colour of the row that lies at its height.
      vec3 nearRow(float y) { float k=clamp((2.62+.4-y)/1.08,0.,4.), i=min(floor(k),3.), f=smoothstep(0.,1.,k-i); return toned(mix(warm[int(i)],warm[int(i)+1],f)); }
      void main(){
        vec3 d=normalize(at-cameraPosition), m=normalize(n); float r=length(v), rim=${radius.toFixed(2)}-r;
        // The points lie in the middle of the glass, the sheet is drawn at one of its sides.
        vec2 w=v+d.xy/abs(d.z)*${own ? '.049' : '-.083'};
        float f=wetReflection(dot(-d,m),1.50,.014);
        // Old hands: where the glass was wiped, it mirrors a little less clearly.
        vec3 room=mirrored(reflect(d,m),.17);
        ${engrave(`
        // Reflection at the rear surface of the bowl. Its normal changes
        // along the refracted ray, so the virtual images separate at a slant.
        vec3 ray=refract(d,m,1.333/1.50);
        float through=${own ? '.025' : thick.toFixed(4)}/max(.08,-dot(ray,m));
        vec3 inner=normalize(m-vec3(ray.xy,0.)*through*${2*bowl/(glassRadius**2)});
        vec3 returnRay=refract(reflect(ray,inner),-m,1.50/1.333);
        float polish=.18+.073*mineral(vec3(v*5.4,1.));
        if(dot(returnRay,returnRay)>.01) room=mix(room,mirrored(returnRay,polish),.36);
        `)}
        // Both maps carry just the room light so every peak is legible.
        vec3 light=room*min(f*1.5,.55)*(1.-.8*${own ? '1.' : 'dark'});
        // A thick lapis rim catches the light of the room. Its inner reflection
        // stays outside all five rows, even on the second plate.
        light+=vec3(.0008,.008,.034)*(1.-.35*v.y/4.5)*min(.3+1.6*edge,1.);
        // The bronze clamps interrupt the internal reflection at twelve
        // bearings. The second image sits just inside the polished bevel.
        float width=max(.013,fwidth(rim));
        if (rim<.65) {
          float bearing=atan(v.y,v.x);
          float arc=.5-.5*cos(12.*bearing);
          float glint=arc*arc*(.48+.52*cos(2.*bearing+.74));
          float bevel=abs(rim-.092);
          float line=exp(-bevel/width)*(.013/width);
          float reflected=exp(-abs(rim-.156-.04*d.y)*35.);
          ${engrave(`
          // Tooling just within the three polished lips.
          float turn=lineAt(775.*rim+sin(bearing*11.));
          float ribs=lineAt(144.*bearing);
          glint*=1.+.14*turn+.07*ribs;
          reflected*=1.+.43*turn;`)}
          light+=edge*(vec3(.019,.23,.46)*(.38+.55*arc)*exp(-bevel*17.)
            +nearRow(v.y)*(.24+1.9*glint)*line
            +vec3(.018,.14,.35)*glint*reflected);
        }
        light+=nearRow(v.y)*edge*(.20*exp(-rim*4.5)+.016*exp(-rim*.9)+1.1*exp(-rim*26.));
        light+=part*glow*(thrown(w,0.,2.)+thrown(w,1.,3.)+thrown(w,2.,5.)+thrown(w,3.,7.)+thrown(w,4.,11.));
        gl_FragColor=vec4(light,${own ? '.05+.25*exp(-rim*20.)' : 'dark'});
      }`,
  });
  const rings = opticsSize(40,112), around = opticsSize(144,448), shape = new T.BufferGeometry();
  const at = [], index = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= around; j++) { const r = radius*i/rings, a = 2*Math.PI*j/around, x = r*Math.cos(a), y = r*Math.sin(a); at.push(x, y, front(x, y) + lift); if (i < rings && j < around) { const p = i*(around + 1) + j; index.push(p, p + around + 1, p + 1, p + 1, p + around + 1, p + around + 2); } }
  shape.setIndex(index); shape.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  const mesh = new T.Mesh(shape, sheet); mesh.renderOrder = own ? 13 : 10; mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** The great glass. state = { sort, sink, part: from 0 to 1, warm: five numbers from 0 (ice) to 1 (gold), glow, strength, edge, dark: how little of what stands behind it one sees } */
export function greatGlass(scene, room) {
  const sheet = body(room.light), cloud = points(particles(3912)), group = new T.Group();
  group.add(sheet.mesh, cloud.mesh); scene.add(group);
  const mean = new T.Color(), warmest = new T.Color();
  return {
    group, rows:{ part:sheet.uniforms.part, warm:sheet.uniforms.warm },
    /** At 1 and 0 there are fewer points. They lie in the file without order, so any part of them shows the whole. */
    fineness(level) { cloud.mesh.geometry.setDrawRange(0, Math.round(cloud.mesh.geometry.attributes.position.count*[.45, .7, 1][level])); },
    show({ sort, sink, part, warm, glow = 1, strength = 1, edge = 1, dark = .5 }) {
      Object.assign(cloud.uniforms.sort, { value:sort }); cloud.uniforms.sink.value = sink; cloud.uniforms.part.value = part; cloud.uniforms.strength.value = strength;
      cloud.uniforms.warm.value = sheet.uniforms.warm.value = warm; sheet.uniforms.part.value = ease(.84, 1, part); sheet.uniforms.glow.value = glow; sheet.uniforms.edge.value = edge; sheet.uniforms.dark.value = dark;
      // The colour in which the glass lights the room is that of its rows, each with as much weight as it has peaks.
      const share = warm.reduce((sum, g, k) => sum + g*groups[k], 0)/28;
      mean.copy(ice).lerp(warmest.copy(gold), share);
      return { mean, share };
    },
    /** How many points of the picture one metre at one metre's distance has. */
    fit(pixels) { shared.sizeOf.value = pixels; },
  };
}

/** The plate of the other observatory: thinner, a little smaller, its points are short strokes, because that instrument catches them in another way. */
export function otherGlass(scene, room) {
  const sheet = body(room.light, { radius:4.08, lift:.022, own:true }), cloud = points(particles(77, { smooth:0, each:480 }), { lift:.02, long:1.1 }), group = new T.Group();
  const hoop = new T.Mesh(new T.TorusGeometry(4.09, .018, opticsSize(10,32), opticsSize(200,640)), room.bronze); hoop.position.z = front(4.09, 0) + .022;
  cloud.mesh.renderOrder = 14; group.add(sheet.mesh, cloud.mesh, hoop); scene.add(group);
  cloud.uniforms.sort.value = cloud.uniforms.part.value = sheet.uniforms.part.value = 1; cloud.uniforms.fit.value = sheet.uniforms.fit.value = nearer; sheet.uniforms.glow.value = .55;
  return { group, move(x, y, z) { for (const { uniforms } of [sheet, cloud]) uniforms.shift.value.set(x, y, z); hoop.position.set(x, y, front(4.09, 0) + .022 + z); }, brightness(value) { cloud.uniforms.strength.value = value; sheet.uniforms.glow.value = .55*value; sheet.uniforms.edge.value = .10*value; } };
}

/** A great ball of polished black glass lies in the hoop of the desk at the opening. In it one sees the whole golden glass once more, small and upright:
 *  every ray is thrown back to the glass, and there the rows are asked again. */
export function polished(scene, room, glass) {
  const { at, out, radius } = room.mirror, n = new T.Vector3(...out), { part, warm } = glass.rows;
  const sheet = new T.Mesh(new T.SphereGeometry(radius*.98, opticsSize(64,192), opticsSize(48,120)), new T.ShaderMaterial({
    uniforms:{ ...room.light.uniforms, part, warm, envMap:{ value:room.light.mirror } }, defines:cubeSize(room.light.mirror),
    vertexShader:'varying vec3 at,n; void main(){vec4 p=modelMatrix*vec4(position,1.);at=p.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`uniform sampler2D envMap; uniform mat3 sources; uniform float part,warm[5]; varying vec3 at,n;
      #include <common>
      #include <cube_uv_reflection_fragment>
      ${wetGlass}
      ${mixGold}
      ${rows}
      void main(){
        vec3 d=normalize(at-cameraPosition), m=normalize(n), r=reflect(d,m);
        float f=wetReflection(dot(-d,m),1.76,.041), b=dot(at,r), c=dot(at,at)-56.;
        vec3 room=sources*textureCubeUV(envMap,at+r*(-b+sqrt(max(b*b-c,.01))),.05).rgb; float g=dot(room,vec3(.3,.6,.1));
        // Where the ray meets the great glass.
        float t=(${(glassAt + .08).toFixed(2)}-at.z)/r.z; vec2 w=(at+r*t).xy; blur=clamp(.6*length(fwidth(w)),0.,.12);
        bool golden=r.z<0.&&t>0.&&dot(w,w)<${(glassRadius**2).toFixed(2)};
        vec3 light=vec3(.0006,.0032,.0095)+mix(g*vec3(.30,.85,2.),room,smoothstep(.1,1.,g))*f*(golden?.03:.7);
        if (golden) light+=part*4.*(thrown(w,0.,2.)+thrown(w,1.,3.)+thrown(w,2.,5.)+thrown(w,3.,7.)+thrown(w,4.,11.));
        gl_FragColor=vec4(light,1.);
      }`,
  }));
  sheet.position.set(...at).addScaledVector(n, .10); scene.add(sheet);
  return sheet;
}
