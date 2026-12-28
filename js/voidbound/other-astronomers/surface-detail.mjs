// Surface relief in object space for the recorder. Distances are metres.
// The unlit pigment, microscopic slopes and reflection lobe all follow the
// same physical mark. A mark smaller than a pixel contributes only gloss.
import { film } from './light-fineness.mjs';

export const engrave = glsl => film.ultra ? glsl : '';

// For models without texture coordinates. The relief is painted along
// each of the three principal directions in object space, never the camera.
export const organic = /* glsl */`
  vec4 grownOn(sampler2D tile, vec3 p) {
    vec3 view=cross(dFdx(p),dFdy(p));
    vec3 weight=abs(view);
    weight/=max(max(weight.x,max(weight.y,weight.z)),1e-18);
    weight*=weight;
    weight*=weight;
    return (texture2D(tile,p.xy)*weight.z+texture2D(tile,p.yz+.228)*weight.x
      +texture2D(tile,p.zx+.552)*weight.y)/max(dot(weight,vec3(1.)),1e-8);
  }
`;

const grain = /* glsl */`
  float grainAt(vec3 cell) {
    vec3 p = fract(cell*vec3(.1031,.1030,.0973));
    p += dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float mineral(vec3 p) {
    vec3 base = floor(p), t = fract(p);
    t = t*t*(3.-2.*t);
    vec3 x = vec3(1.,0.,0.), y = x.yxz, z = x.yzx;
    return mix(mix(mix(grainAt(base),grainAt(base+x),t.x),mix(grainAt(base+y),grainAt(base+x+y),t.x),t.y),
      mix(mix(grainAt(base+z),grainAt(base+x+z),t.x),mix(grainAt(base+y+z),grainAt(base+1.),t.x),t.y),t.z);
  }
  // Suppress the entire octave before a facet becomes smaller than its footprint.
  float seenAt(vec3 p) {
    return 1.-smoothstep(.27,.89,length(fwidth(p)));
  }
  float lineAt(float phase) {
    return cos(phase)*(1.-smoothstep(1.,3.12,fwidth(phase)));
  }
  vec3 raisedBy(vec3 n, vec3 viewPoint, float height, float visibility) {
    vec3 x = dFdx(viewPoint), y = dFdy(viewPoint);
    vec3 a = cross(y,n), b = cross(n,x);
    float area = dot(x,a);
    vec3 grad = (a*dFdx(height)+b*dFdy(height))*sign(area)/max(abs(area),1e-12);
    return normalize(n-visibility*grad*inversesqrt(1.+25.*dot(grad,grad)));
  }
`;

// Growth rings are diagonal on young bronze. A thin cut through the
// verdigris has a golden rim, but a pit holds damp dark oxide.
const bronze = /* glsl */`
  void metalGrain(vec3 p, vec3 eye, float bare, inout vec3 shade, inout float rough, inout vec3 n) {
    vec3 coarse = p*28.;
    float flow = dot(p,vec3(63.,196.,37.))+mineral(coarse*.32)*3.;
    float groove = dot(p,vec3(408.,1730.,307.))+sin(flow)*1.3+mineral(coarse)*4.;
    float polish = dot(p,vec3(1957.,5340.,872.))+sin(flow*1.45)*1.1;
    float lines = lineAt(groove), brush = lineAt(polish);
    float raw = mineral(p*205.);
    float pits = smoothstep(.70,.94,raw)*seenAt(p*205.);
    float rim = smoothstep(.68,1.,lines)*smoothstep(.40,.77,mineral(coarse))*seenAt(coarse);
    float metal = clamp(bare,0.,1.);
    shade *= 1.+metal*(.045*lines+.028*brush-.34*pits);
    shade += metal*rim*vec3(.028,.017,.006);
    rough = clamp(rough+metal*(.12*pits-.067*rim-.017*brush),.085,1.);
    n = raisedBy(n,eye,.000023*cos(groove),metal*(1.-smoothstep(1.,3.12,fwidth(groove))));
    n = raisedBy(n,eye,.000038*raw,metal*seenAt(p*205.));
  }
`;

// Shell plates overlap. The thin leading edge reflects a different
// colour, then absorbs a little more blue where the next plate begins.
const shell = /* glsl */`
  void pearlGrain(vec3 p, vec3 eye, inout vec3 shade, inout float rough, inout vec3 n) {
    float warp = mineral(p*12.);
    float layer = dot(p,vec3(93.,204.,-16.))+warp*5.;
    float lip = layer*4.2+sin(layer)*1.15;
    float band = lineAt(layer), fineBand = lineAt(lip);
    float front = clamp(abs(dot(n,normalize(eye))),0.,1.);
    vec3 spectral = cos(vec3(15.,19.,25.)*(front+.32*warp)+vec3(.7,.9,1.2));
    shade *= 1.+.049*band+.036*fineBand+.054*spectral*seenAt(p*12.);
    rough = clamp(rough-.034*band-.026*fineBand,.10,1.);
    n = raisedBy(n,eye,.000029*sin(lip),1.-smoothstep(1.,3.12,fwidth(lip)));
  }
`;

const rock = /* glsl */`
  void basaltGrain(vec3 p, vec3 eye, inout vec3 shade, inout float rough, inout vec3 n) {
    float coarse = mineral(p*1.8);
    float fissure = mineral(p*vec3(5.,15.,5.)+coarse*.85);
    float seam = (1.-smoothstep(.008,.041,abs(fissure-.55)))*seenAt(p*32.);
    float chips = mineral(p*40.);
    float grain = seenAt(p*40.);
    float dark = .32*seam+.21*grain*(chips-.45);
    shade *= 1.-dark;
    shade += vec3(.019,.010,.002)*grain*smoothstep(.76,.96,chips);
    rough = clamp(rough-.12*grain*chips+.08*seam,.34,1.);
    n = raisedBy(n,eye,.003*chips,grain);
    n = raisedBy(n,eye,-.0018*exp(-abs(fissure-.55)*44.),seenAt(p*32.));
  }
`;

const sand = /* glsl */`
  void shellSand(vec3 p, vec3 eye, inout vec3 shade, inout float rough, inout vec3 n) {
    vec3 q = p*253.;
    float dust = mineral(q), close = seenAt(q);
    float flake = smoothstep(.69,.96,dust)*close;
    shade *= 1.+.33*(dust-.48)*close;
    shade += vec3(.037,.030,.017)*flake;
    rough = mix(rough,.28,.76*flake);
    n = raisedBy(n,eye,.00049*dust,close);
  }
`;

const details = { bronze, nacre:shell, rock, sand };
const marks = { bronze:'metalGrain', nacre:'pearlGrain', rock:'basaltGrain', sand:'shellSand' };

/** Include a material's GLSL in the fragment program only when recording. */
export function finishFor(...names) {
  return film.ultra ? grain+names.map(name => details[name]).join('') : '';
}

/** Apply the finish after the material has set its colour, gloss and normal. */
export function finish(name, point, bare = '1.') {
  const metal = name === 'bronze' ? bare+',' : '';
  return engrave(`${marks[name]}(${point},-vViewPosition,${metal}diffuseColor.rgb,roughnessFactor,normal);`);
}
