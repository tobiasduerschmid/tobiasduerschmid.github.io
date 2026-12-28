// One plate of the archive: clear glass with polished faces and fire-polished edges, 300 by 300 by 18 millimetres, and the points of light that are written in it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { circleOfConfusion, fresnel, inAir, seenThroughGlass } from './glass-optics.mjs';
import { pointsOfSign, signTable } from './glass-signs.mjs';
import { filmCurve } from './lens.mjs';

const plateSize = { wide:.300, high:.300, thick:.018 };

/** How much of the lamp a point in the glass sees, past a hand that is held before it. */
const seesLamp = `
uniform sampler2D shade; uniform mat4 toLamp;
float seesLamp(vec3 p) { vec4 q=toLamp*(modelMatrix*vec4(p,1.)); return textureLod(shade,q.xy/q.w*.5+.5,2.6).r; }`;

/** Rays that go through a plate: bent where they enter, thrown back inside at its narrow sides until they find a way out, and greener the longer they have been in it. */
const paneVertex = `
varying vec3 here,faces; void main(){ here=position; faces=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const paneFragment = operator => `
varying vec3 here,faces;
uniform vec3 eye,halfOf,mist,rim,lampFrom,lampLight; uniform float ior,worn; uniform vec4 sheet; uniform vec3 sheetLight;
uniform sampler2D behind,touched; uniform samplerCube around; uniform mat4 toScreen,modelMatrix; uniform vec2 screen; uniform float beyond,clear,fine; uniform vec4 fields; uniform vec3 fieldLight;
${seesLamp} ${circleOfConfusion} ${operator?.inGlass ?? fresnel}
vec3 outWorld(vec3 d) { return normalize((modelMatrix*vec4(d,0.)).xyz); }
/** What stands behind the glass, seen from Q in the direction D, as unsharp as this lens sees it. Beside the picture there is only what the room has reflected into the lens before. */
vec3 room(vec3 q,vec3 d,float share) {
  vec3 w=outWorld(d), far=textureLod(around,w,1.5).rgb;
  vec4 p=toScreen*(modelMatrix*vec4(q+d*beyond,1.)); vec2 at=p.xy/max(p.w,1e-4)*.5+.5;
  vec2 rand=smoothstep(vec2(0.),vec2(.06),min(at,1.-at)); float in_=p.w > .02 ? rand.x*rand.y : 0.;
  if (in_ <= 0.) return far;
  // A small computer reads a smaller picture at four places, where a large one looks at eleven. The same is enough for light of which only a small SHARE is left.
  if (fine < .5 || share < .12) {
    float r0=min(abs(confusion(p.w)),screen.y*.05), small=min(6.,log2(1.+r0*.8)); vec2 o=r0*.5/screen;
    return mix(far,.25*(textureLod(behind,at+o*vec2(.9,.35),small)+textureLod(behind,at+o*vec2(-.35,.9),small)+textureLod(behind,at+o*vec2(-.9,-.35),small)+textureLod(behind,at+o*vec2(.35,-.9),small)).rgb,in_);
  }
  float r=min(abs(confusion(p.w)),screen.y*.05), lod=max(0.,log2(r*.62)); vec2 g=r/screen; vec3 sum=vec3(0.);
  sum+=textureLod(behind,at,lod).rgb; sum+=textureLod(behind,at+g*vec2(.62,.0),lod).rgb; sum+=textureLod(behind,at+g*vec2(.19,.59),lod).rgb; sum+=textureLod(behind,at+g*vec2(-.50,.36),lod).rgb;
  sum+=textureLod(behind,at+g*vec2(-.50,-.36),lod).rgb; sum+=textureLod(behind,at+g*vec2(.19,-.59),lod).rgb;
  sum+=textureLod(behind,at+g*vec2(.76,.55),lod).rgb; sum+=textureLod(behind,at+g*vec2(-.29,.89),lod).rgb; sum+=textureLod(behind,at+g*vec2(-.94,0.),lod).rgb; sum+=textureLod(behind,at+g*vec2(-.29,-.89),lod).rgb; sum+=textureLod(behind,at+g*vec2(.76,-.55),lod).rgb;
  return mix(far,sum/11.,in_);
}
/** The lamp is near, so its light gets weaker across the plate. */
float fades(vec3 p) { vec3 d=lampFrom-p; return dot(lampFrom,lampFrom)/max(.01,dot(d,d)); }
vec3 mirror(vec3 d,float blur) { vec3 w=outWorld(d); return textureLod(around,w,blur).rgb; }
/** One stretch of the way inside. P and D move on to the next wall; LEFT is what is still under way. */
void stretch(inout vec3 p,inout vec3 d,inout vec3 left,inout vec3 light) {
  vec3 to=(halfOf-sign(d)*p)/(abs(d)+1e-6);
  float far=min(to.x,min(to.y,to.z)); vec3 n=vec3(to.x<=far ? sign(d.x) : 0.,to.y<=far && to.x>far ? sign(d.y) : 0.,to.z<=far && to.x>far && to.y>far ? sign(d.z) : 0.), q=p+d*far;
  // The sheet of light shows only where dust in the glass meets it, a little.
  float a=p.z-sheet.x-dot(sheet.yz,p.xy), b=q.z-sheet.x-dot(sheet.yz,q.xy), cross_=a*b < 0. ? 1. : exp(-min(a*a,b*b)/(sheet.w*sheet.w));
  // Two square places are full of points too small to see. There the lamp shows as a trace of light, and so does the shadow of a hand.
  vec3 at_=p+d*far*.5; vec2 in_=smoothstep(vec2(fields.z+.0015),vec2(fields.z-.0015),vec2(abs(abs(at_.x)-fields.x),abs(at_.y-fields.y)));
  float lamp=(seesLamp(p+d*far*.17)+seesLamp(at_)+seesLamp(p+d*far*.83))/3.;
  light+=left*(lamp*far*fades(at_)*(mist+fieldLight*in_.x*in_.y)+sheetLight*.010*cross_*sheet.w/(abs(a-b)/max(far,1e-5)*.0012+.0002)*.12);
  left*=exp(-far*vec3(5.6,1.9,.75));
  // Fire-polished sides are not quite clear: light that runs along in the glass comes out there.
  float side=abs(n.z) < .5 ? 1. : 0., line=exp(-b*b/(sheet.w*sheet.w*1.6));
  float along=q.x*61.+q.y*53., uneven=.62+.38*sin(along)*sin(along*.37+q.z*300.);
  light+=left*side*uneven*(rim*(.55+.45*sin(q.z*900.+along))+sheetLight*vec3(.34,.70,1.)*line*(n.x > .5 ? .95 : n.x < -.5 ? .55 : .34));
  vec3 bent=refract(d,-n,ior); float c=abs(dot(d,n)), back=dot(bent,bent) < .5 ? 1. : mirrored(abs(dot(bent,n)),ior);
  if (back < .999) light+=left*(1.-back)*room(q,bent,left.g*(1.-back));
  left*=back; d=reflect(d,n); p=q-n*1e-6;
}
void main() {
  vec3 d=normalize(here-eye), n=normalize(faces); float face=smoothstep(.985,.999,abs(n.z));
  vec4 skin=texture2D(touched,here.xy/(2.*halfOf.xy)*.98+.5);
  n=normalize(n+vec3((skin.g-.5)*.010*face,(skin.a-.5)*.010*face,0.));
  float c=max(.001,-dot(d,n)), back=mirrored(c,ior), smear=skin.g*worn;
  vec3 reflected=mirror(reflect(d,n),.6+4.*smear*face);
  vec3 light=back*reflected, left=vec3(1.-back), p=clamp(here,-halfOf,halfOf), way=refract(d,n,1./ior);
  ${operator ? `
  // The virtual image is twice as far away as the writing. Project the
  // physical aperture onto it, then include the scattering of the worn face.
  if (silver>0.) {
    vec3 at=(modelMatrix*vec4(here,1.)).xyz, m=outWorld(n);
    float path=max(.01,distance(cameraPosition,at));
    float spread=opening*abs(2.*path/max(.01,focus)-1.)/path;
    // The polished writing layer returns a little extra light. Only the
    // front face replaces the reflected room. The marks keep their contrast.
    float coverage=face, backing=.014, scatter=.004+.008*smear+spread;
    if (fields.w>0.) {
      // The field lens is decentered towards the lower rim. Its convex
      // reflective layer leaves the transmitted points undistorted.
      vec2 offset=here.xy-fields.xy;
      coverage*=1.-smoothstep(.88,1.,max(abs(offset.x),abs(offset.y))/fields.z);
      // A polished layer under the worn face. Keep the surface marks on
      // the glass, out of the magnified outline of the lens.
      m=outWorld(normalize(faces)+vec3((offset+vec2(.16,.41)*fields.z)*fields.w,0.));
      scatter=.002+min(.006,.085*spread/(1.+path*fields.w));
      backing=.055;
    }
    vec4 image=reflectionOfOperator(at,m,scatter,fields.w>0.);
    if (fields.w>0.) image.rgb*=vec3(.88,1.36,1.68);
    float amount=wetReflection(c,ior*1.333,backing);
    light+=coverage*(amount*image.rgb-back*reflected*image.a);
  }` : ''}
  stretch(p,way,left,light); if (fine > .5 && left.g > .01) { stretch(p,way,left,light); if (fine > 1.5 && left.g > .01) { stretch(p,way,left,light); if (left.g > .01) stretch(p,way,left,light); } }
  // Dust and fingers have left something on the face, and it shows where a lamp grazes it.
  vec3 toLamp=normalize(lampFrom-here); float graze=max(0.,dot(toLamp,n))*.7+.10;
  light+=lampLight*seesLamp(here)*worn*face*graze*(skin.r*.9+skin.g*.060+skin.b*.35)/max(.02,dot(lampFrom-here,lampFrom-here));
  light+=sheetLight*face*worn*(skin.r*.10+skin.g*.004);
  gl_FragColor=vec4(light*clear,0.);
}`;

/** What every point does: it answers the sheet of light and the lamp in the edge, and opens into a disc where the lens does not see it sharply. */
const sparkVertex = `
${seesLamp} ${seenThroughGlass} ${circleOfConfusion}
uniform vec4 sheet; uniform vec3 sheetLight,flood,ink,lampGlow; uniform vec2 screen; uniform float speck,twinkle,nearest,murk,dense; uniform sampler2D behindDepth; uniform vec2 planes;
varying vec3 shine; varying vec3 disc; varying vec2 lid;
const vec4 nowhere=vec4(2.,2.,2.,1.);
float chance(vec3 p) { p=fract(p*vec3(.1031,.1030,.0973)*7919.); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
// Keep the focus test and the final projection on the same refracted ray.
vec4 through(vec3 p,float side,float face,out vec3 way,out vec3 d) {
  way=meetsFace(p,eye);
  float t2=way.z*way.z, c=1./sqrt(1.+t2), inside=sqrt(1.-t2*c*c/(ior*ior)), far=(abs(eye.z)-face)/c+(face-side*p.z)/(ior*inside);
  d=vec3((way.xy-eye.xy)/max(1e-7,length(way.xy-eye.xy))*way.z*c,-side*c);
  return viewMatrix*modelMatrix*vec4(eye+d*far,1.);
}
void spark(vec3 p,float power,vec2 corner) {
  float side=eye.z < 0. ? -1. : 1., face=min(halfOf.z,abs(eye.z)-1e-6);
  gl_Position=nowhere;
  if (side*p.z > face-1e-5) return;
  float from_=(p.z-sheet.x-dot(sheet.yz,p.xy))/sheet.w; vec3 lit=dense*(sheetLight*exp(-from_*from_)+flood+lampGlow*seesLamp(p))*ink*power;
  if (max(lit.r,max(lit.g,lit.b)) < .002) return;
  vec3 way,d;
  vec4 seen=through(p,side,face,way,d);
  if (min(halfOf.x-abs(way.x),halfOf.y-abs(way.y)) < .0012) return;
  float z=-seen.z; if (z < nearest) return;
  vec4 at=projectionMatrix*seen; vec2 flat_=at.xy/at.w;
  // A finger or a clamp before the glass hides it. In the glass it is a picture that hangs before the point.
  vec4 door=face < halfOf.z ? at : projectionMatrix*viewMatrix*modelMatrix*vec4(way.xy,side*face,1.); float solid=textureLod(behindDepth,door.xy/door.w*.5+.5,0.).r; if (door.w > 0. && solid < door.z/door.w*.5+.5-2e-5) return;
  float own=max(.62,speck*pixels/z), wide=min(abs(confusion(z)),screen.y*.16), r=sqrt(own*own+wide*wide), unit=2.*speck*pixels/z;
  #ifndef ROUND_BOKEH
  // Each point is a tiny ellipsoid that lies its own way. It flashes when the light, the point and the eye agree.
  float seed=chance(p*1e4+3.);
  float turn=.5+.5*sin(dot(d,vec3(31.,27.,19.)*(seed-.5)*2.)+seed*43.), glint=mix(1.,.34+2.9*turn*turn*turn*turn,twinkle);
  lit*=glint*(.55+.9*fract(seed*71.));
  #endif
  // What comes right before the lens fades, so that nothing ends all at once.
  shine=lit*unit*unit/(r*r)*exp(-z*murk)*smoothstep(1.5,7.,z/nearest);
  if (max(shine.r,max(shine.g,shine.b)) < .0004) return;
  float extent=r+1.;
  #ifdef ROUND_BOKEH
  extent+=.12*r;
  #endif
  disc=vec3(corner*extent,r); lid=flat_*r*.62;
  at.xy+=disc.xy/screen*2.*at.w; gl_Position=at;
}`;
const sparkFragment = `
varying vec3 shine; varying vec3 disc; varying vec2 lid;
void main() {
  float l=length(disc.xy), r=disc.z;
  #ifdef ROUND_BOKEH
  // Soften the pupil's edge progressively. The outer rays lose a little
  // light on their way through the barrel, without cutting a second outline.
  float blur=smoothstep(1.,4.,r);
  float a=1.-smoothstep(r-.75-.31*r*blur,r+.75+.12*r*blur,l);
  a*=1.-blur*(.12+.24*smoothstep(.25*r,1.25*r,length(disc.xy+.32*lid)));
  #else
  float soft=.75+.05*r, a=1.-smoothstep(r-soft,r+.75,l);
  // The barrel of the lens cuts the discs towards the corners of the picture, and its glass is a little brighter at their edge.
  a*=1.-smoothstep(r*1.12-soft,r*1.12+.75,length(disc.xy+lid)); a*=1.+.45*smoothstep(4.,12.,r)*(smoothstep(.55,.97,l/r)-.35);
  #endif
  gl_FragColor=vec4(shine*a,1.);
}`;
const corners = `vec2 corner=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;`;
const signVertex = `
attribute vec4 sign; uniform sampler2D table; uniform float depth;
${sparkVertex}
void main(){
  ${corners}
  int point=gl_VertexID>>2;
  vec4 q=texelFetch(table,ivec2(point,int(sign.w)),0);
  vec3 p=vec3(sign.xy+q.xy*sign.z,depth);
  float power=1.;
  #ifdef ROUND_BOKEH
  // Transfer an unresolved digit's light to a single disc at its centre.
  // Every point uses the same depth, so a focus pull never splits the disc.
  vec3 centre=vec3(sign.xy+q.zw*sign.z,depth), way,d;
  float face=min(halfOf.z,abs(eye.z)-1e-6);
  float z=-through(centre,eye.z < 0. ? -1. : 1.,face,way,d).z;
  float radius=abs(confusion(z)), size=sign.z*pixels/max(z,nearest);
  // Let a stroke keep its direction while the lens still resolves it.
  float blend=smoothstep(.08,.66,radius/size)*smoothstep(.8,2.4,radius);
  float merged=smoothstep(.68,1.,blend);
  if (merged>=1. && point!=0) { gl_Position=nowhere; return; }
  p=mix(p,centre,blend);
  // Undo thinning compensation for the one quad shared by all quality levels.
  power=mix(1.,point==0 ? ${pointsOfSign}.0/dense : 0.,merged);
  #endif
  spark(p,power,corner);
}`;
const cloudVertex = `
attribute vec4 spot; uniform float metre,strong; uniform vec3 offset;
${sparkVertex}
void main(){ ${corners} spark(offset+spot.xyz*metre,spot.w*strong,corner); }`;

/** A photograph in the glass: its light is made of rows of points, so fine that from a step away one sees a picture. */
const photoVertex = `
${seenThroughGlass} uniform float depth; varying vec2 at,spot;
void main() {
  vec3 p=vec3(position.xy,depth), way=meetsFace(p,eye); float side=eye.z < 0. ? -1. : 1., c=1./sqrt(1.+way.z*way.z), inside=sqrt(1.-way.z*way.z*c*c/(ior*ior)), far=(abs(eye.z)-halfOf.z)/c+(halfOf.z-side*p.z)/(ior*inside);
  vec3 d=vec3((way.xy-eye.xy)/max(1e-7,length(way.xy-eye.xy))*way.z*c,-side*c); at=uv; spot=position.xy; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(eye+d*far,1.);
}`;
const photoFragment = `
varying vec2 at,spot; uniform sampler2D photo,behindDepth; uniform vec3 flood; uniform vec2 screen; uniform float pitch; ${filmCurve}
void main() {
  if (textureLod(behindDepth,gl_FragCoord.xy/screen,0.).r < gl_FragCoord.z-4e-4) { gl_FragColor=vec4(0.); return; }
  vec2 cell=spot/pitch, q=fract(cell)-.5; float fine=max(length(dFdx(cell)),length(dFdy(cell))), seen=smoothstep(.45,.18,fine), point=smoothstep(.44,.20,length(q))*3.1;
  vec2 rim=smoothstep(vec2(0.),vec2(.012,.02),min(at,1.-at));
  gl_FragColor=vec4(undeveloped(texture2D(photo,at).rgb)*flood*mix(1.,point,seen)*rim.x*rim.y,1.);
}`;

/** Rectangles for MANY points; their corners are told apart by their numbers alone. */
function squares(many) {
  const shape = new T.InstancedBufferGeometry(), index = new Uint16Array(many*6);
  for (let i = 0; i < many; i++) index.set([0, 1, 2, 2, 1, 3].map(k => 4*i+k), 6*i);
  shape.setIndex(new T.BufferAttribute(index, 1));
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array(many*12), 3));
  return shape;
}

let table;
function theTable() {
  if (!table) {
    const { rows, values } = signTable();
    table = new T.DataTexture(values, pointsOfSign, rows, T.RGBAFormat, T.FloatType);
    table.needsUpdate = true;
  }
  return table;
}
let white;
/** For a plate before which nobody holds a hand. */
function unshaded() {
  if (!white) { white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; }
  return white;
}
const own = values => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }]));

/**
 * A plate with everything that is written in it. LENS is the macro lens that takes the picture, SHAPE the model of the glass, TOUCHED what hands and time have left on it, and AROUND the room as it is reflected.
 * It has a place in two scenes: `pane` belongs to the glass, `sparks` to the points.
 */
export function createPlate({ lens, shape, touched, around, size = plateSize, ior = inAir/(lens.medium ?? 1) }) {
  const halfOf = new T.Vector3(size.wide/2, size.high/2, size.thick/2);
  const shared = { ...lens.uniforms, ...own({ eye:new T.Vector3(), halfOf, ior, sheet:new T.Vector4(0, 0, 0, .0004), sheetLight:new T.Color(0, 0, 0), nearest:.0004, shade:unshaded(), toLamp:new T.Matrix4() }) };
  const pane = new T.Mesh(shape, new T.ShaderMaterial({ vertexShader:paneVertex, fragmentShader:paneFragment(lens.operator), uniforms:{ ...shared, ...lens.operator?.uniforms, touched:{ value:touched }, around:{ value:around },
    ...own({ mist:new T.Color(0, 0, 0), rim:new T.Color(0, 0, 0), lampFrom:new T.Vector3(0, 1, 1), lampLight:new T.Color(0, 0, 0), worn:1, beyond:.4, clear:1, fields:new T.Vector4(0, 0, 0, 0), fieldLight:new T.Color(0, 0, 0) }) } }));
  const sparks = new T.Group(), look = pane.material.uniforms;
  function add(shape, vertexShader, fragmentShader, { ink = [1, 1, 1], speck = .00003, twinkle = 1, ...more }) {
    const uniforms = { ...shared, ...own({ flood:new T.Color(0, 0, 0), lampGlow:new T.Color(0, 0, 0), ink:new T.Color(...ink), speck, twinkle, murk:0, dense:1 }), ...own(more) };
    const mesh = new T.Mesh(shape, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent:true, depthTest:false, depthWrite:false, blending:T.AdditiveBlending }));
    mesh.frustumCulled = false;
    sparks.add(mesh);
    return mesh;
  }
  /** A page of signs in one layer, DEPTH metres before the middle of the glass. */
  function write(signs, depth, { roundBokeh = false, ...options } = {}) {
    const shape = squares(pointsOfSign);
    shape.setAttribute('sign', new T.InstancedBufferAttribute(signs, 4));
    shape.instanceCount = signs.length/4;
    const page = add(shape, signVertex, sparkFragment, { table:theTable(), depth, ...options });
    if (roundBokeh) page.material.defines.ROUND_BOKEH = 1;
    return page;
  }
  /** Any points: three numbers for the place of each, in units of METRE, and one for its strength in units of 1/STRONG. */
  function draw(spots, options = {}) {
    const shape = squares(1);
    shape.setAttribute('spot', spots);
    shape.instanceCount = spots.count;
    return add(shape, cloudVertex, sparkFragment, { metre:1, strong:1, offset:new T.Vector3(), ...options });
  }
  /** A PHOTO between the points: the middle [x, y] and the size [wide, high] of its place, and its DEPTH. */
  function hang(photo, [x, y], [wide, high], depth = 0, options = {}) {
    return add(new T.PlaneGeometry(wide, high, 24, 16).translate(x, y, 0), photoVertex, photoFragment, { photo, depth, pitch:.0011, ...options });
  }
  /** For smaller computers only a SHARE of the points of each digit and of each drawing is drawn, and those shine more. */
  function thin(share) {
    if (sparks.userData.share === share) return;
    sparks.userData.share = share;
    for (const { geometry, material } of sparks.children) {
      if (!material.uniforms.dense) continue;
      material.uniforms.dense.value = .35+.65/share;
      if (geometry.attributes.sign) geometry.setDrawRange(0, 6*Math.round(pointsOfSign*share)); else geometry.instanceCount = Math.round(geometry.attributes.spot.count*share);
    }
  }
  const inverse = new T.Matrix4();
  /** Lets a shadow (glass-mirror.mjs) fall into the glass. */
  function shadeBy(shadow) { shared.shade.value = shadow.picture; shared.toLamp.value = shadow.toLamp; }
  /** Puts the glass and its points at the same place. The camera has to be where it takes the picture from. */
  function stand(matrix, camera) {
    for (const part of [pane, sparks]) { part.matrixAutoUpdate = false; part.matrix.copy(matrix); part.updateMatrixWorld(true); }
    camera.updateMatrixWorld();
    shared.eye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(matrix).invert());
  }
  return { pane, sparks, look, write, draw, hang, shadeBy, thin, stand };
}
