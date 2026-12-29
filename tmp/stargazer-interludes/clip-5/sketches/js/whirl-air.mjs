// Light in the water of a ship whose only lamp is the star before its window. It shines along the axis, so every body and every bar throws a shadow towards us, and because
// the star is a wide disc, each shadow gets softer the longer it is. The water throws the gold forwards, so it glows round the star; to the side it throws mostly blue, so the depth is blue.
//
// How it is computed: the sun's own shadow map knows for each ray of light where it ends. It is cut into eight slabs along the way of the light, one channel each, and smoothed by its
// smaller copies. Each step along a line of sight asks each slab before it once, blurred as far as that shadow has come. A quarter of the size, then smoothed without crossing edges,
// as in light-air.mjs, whose interface this has; the lens calls it with what it calls there.
//
// Scenes whose sun has no such numbers get the light of light-air.mjs, so this can stand in its place for a whole film.
//
//   sun.userData.water = the numbers of js/whirl-scene.mjs, with SHINES (0 while the star is dark), WALL (radius of the ship), DISC and HALF (the star and its shell, in radians), FROM and LONG (metres of the
//   shadow map between which the shadows are kept)
import * as T from '/three/three.module.js';
import { air as plainAir, lampLimit } from '/js/light-air.mjs';
import { canvas, pass, still } from '/js/light-pass.mjs';

export { lampLimit };
const SLABS = 8;

/** One slab for each channel: how much of the light that comes here ends between its two borders. */
const cut = `
  precision highp sampler2DShadow;
  in vec2 at; layout(location=0) out vec4 near; layout(location=1) out vec4 far;
  uniform sampler2DShadow shadow; uniform float borders[${SLABS + 1}];
  float lit(int i) { return texture(shadow,vec3(at,borders[i])); }
  void main(){
    float a=1., b=lit(1), c=lit(2), d=lit(3), e=lit(4), f=lit(5), g=lit(6), h=lit(7), i=lit(8);
    near=vec4(a-b,b-c,c-d,d-e); far=vec4(e-f,f-g,g-h,h-i);
  }`;

const march = `
  in vec2 at; out vec4 light;
  uniform sampler2D distances, near, far;
  uniform vec3 eye, toSun, gold, blue, veil, takes; uniform mat3 toWorld; uniform vec2 opening;
  uniform mat4 toShadow; uniform vec4 lowFrom, lowDeep, highFrom, highDeep;   // where the slabs begin and how deep they are
  uniform float ahead, spread, wall, reach, clear, narrow; uniform vec2 disc; uniform vec3 near_, far_;                                   // SPREAD: how many texels a shadow widens over the whole depth of the map
  ${still}
  // What the four slabs of one picture take from the light that has come to the depth Z.
  float taken(sampler2D slabs,vec2 uv,float z,vec4 from,vec4 deep,float wide) {
    vec4 share=clamp((z-from)/deep,0.,1.), lod=log2(max((z-from-.5*deep)*wide,1.));
    return share.x*textureLod(slabs,uv,lod.x).x+share.y*textureLod(slabs,uv,lod.y).y+share.z*textureLod(slabs,uv,lod.z).z+share.w*textureLod(slabs,uv,lod.w).w;
  }
  float open(vec3 p,float wide) {
    vec3 q=(toShadow*vec4(p,1.)).xyz;
    vec2 inside=smoothstep(vec2(.5),vec2(.485),abs(q.xy-.5));
    return inside.x*inside.y*clamp(1.-taken(near,q.xy,q.z,lowFrom,lowDeep,wide)-taken(far,q.xy,q.z,highFrom,highDeep,wide),0.,1.);
  }
  void main(){
    float z=texture(distances,at).r;
    vec3 way=toWorld*vec3((at*2.-1.)*opening,-1.); float per=length(way); vec3 v=way/per;
    // The water ends at the window and at the wall of the ship.
    float a=dot(v.xz,v.xz), b=dot(eye.xz,v.xz), c=dot(eye.xz,eye.xz)-wall*wall, end=min(min(z*per,reach),(sqrt(max(b*b-a*c,0.))-b)/max(a,1e-5));
    if (v.y<0.) end=min(end,-eye.y/v.y);
    float towards=dot(v,toSun), k=1.+ahead*ahead-2.*ahead*towards, forward=(1.-ahead*ahead)/(k*sqrt(k)*12.566);
    float step_=end/float(STEPS), t=step_*still(gl_FragCoord.xy); vec3 straight=vec3(0.), round_=vec3(0.), lanes=vec3(0.);
    for (int i=0;i<STEPS;i++) {
      vec3 p=eye+v*t, left=exp(-takes*(t+max(p.y,0.)));
      straight+=left*open(p,spread); round_+=left;
      // Shafts between the bodies, and dark lanes behind them. One sees them where the wings stir up the silt; in the still eye of the whirl the water is clear. Gold where the light
      // comes in, blue where it has come a long way, and a little sharper than so wide a star would leave them.
      float r=length(p.xz), stirred=smoothstep(3.1,4.6,r)*(1.-smoothstep(6.6,9.6,r)), lit_=open(p,narrow);
      lanes+=(near_*exp(-.24*max(p.y,0.))*smoothstep(2.,5.,p.y)+far_*smoothstep(4.,18.,p.y))*lit_*lit_*stirred; t+=step_;
    }
    // The blue and the shafts keep away from the star, and from the two who hang before it.
    float before=1.-clear*smoothstep(disc.x,disc.y,towards), aside=1.-.94*smoothstep(disc.x,disc.y,towards), broad=.35+.65*smoothstep(.55,.95,towards);
    light=vec4((straight*(gold*forward+blue*before)+round_*veil*before+lanes*broad*aside)*step_,z);
  }`;

const smooth_ = `
  in vec2 at; out vec4 light; uniform sampler2D rough; uniform vec2 along;
  void main(){
    vec4 here=texture(rough,at); vec3 sum=here.rgb; float all=1.;
    for (int i=-4;i<=4;i++) {
      if (i==0) continue;
      vec4 there=texture(rough,at+along*float(i));
      float w=exp(-float(i*i)*.11-abs(there.a-here.a)/(.03*here.a+.02));
      sum+=there.rgb*w; all+=w;
    }
    light=vec4(sum/all,here.a);
  }`;

export function air(master = false) {
  const size = master ? 2048 : 1024, slabs = new T.WebGLRenderTarget(size, size, { count:2, depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const cutting = pass(cut, { shadow:null, borders:null });
  const marches = [10, 18, master ? 160 : 30].map(STEPS => pass(march, { distances:null, near:slabs.textures[0], far:slabs.textures[1], eye:null, toSun:null, gold:null, blue:null, veil:null, takes:null, toWorld:null, opening:null,
    toShadow:null, lowFrom:null, lowDeep:null, highFrom:null, highDeep:null, ahead:0, spread:1, wall:10, reach:60, clear:0, disc:null, narrow:1, near_:null, far_:null }, { STEPS }));
  const even = pass(smooth_, { rough:null, along:new T.Vector2() }), first = canvas(), second = canvas(), others = plainAir(master), copy = pass('in vec2 at; out vec4 light; uniform sampler2D from; void main(){ light=texture(from,at); }', { from:null });
  let wide = 16, high = 9;
  /** A quarter of the size of the film. The recording takes the light of this window at half the size. */
  const fit = part => { for (const target of [first, second]) target.setSize(wide >> part, high >> part); };
  const colour = (c, much) => new T.Vector3(...c).multiplyScalar(much), four = (list, from) => new T.Vector4(...list.slice(from, from + 4));
  return {
    texture:first.texture,
    resize(width, height) { wide = width; high = height; fit(2); others.resize(width, height); },
    draw(renderer, sun, level, values) {
      if (!sun?.userData.water || !sun.shadow?.map?.depthTexture) {
        fit(2);
        others.draw(renderer, sun, level, values);
        copy.draw(renderer, first, { from:others.texture });
        return;
      }
      fit(master ? 1 : 2);
      const { distances, eye, toSun, opening, toWorld, reach } = values, { water } = sun.userData, { camera, map, matrix } = sun.shadow, long = camera.far - camera.near;
      // Thin slabs at the window, where most shadows begin, deeper ones towards us.
      const borders = Array.from({ length:SLABS + 1 }, (_, i) => (water.from + water.long*(i/SLABS)**1.35)/long), from = borders.slice(0, SLABS), deep = from.map((b, i) => borders[i + 1] - b);
      cutting.draw(renderer, slabs, { shadow:map.depthTexture, borders });
      const strong = sun.intensity*water.shines;
      marches[level].draw(renderer, first, { distances, eye, toSun, opening, toWorld, reach, toShadow:matrix, takes:new T.Vector3(...water.takes), ahead:water.ahead, wall:water.wall, clear:water.clear, disc:new T.Vector2(Math.cos(water.half*1.25), Math.cos(water.half*.55)),
        gold:colour(water.goldColour, water.gold*strong), blue:colour(water.blueColour, water.blue*strong), veil:colour(water.veilColour, water.veil*water.shines),
        near_:colour(water.nearColour, water.lanes*strong), far_:colour(water.farColour, water.lanes*strong), narrow:Math.tan(water.disc*water.sharp/2)*long/(camera.right - camera.left)*size*1.4,
        lowFrom:four(from, 0), lowDeep:four(deep, 0), highFrom:four(from, 4), highDeep:four(deep, 4), spread:Math.tan(water.disc/2)*long/(camera.right - camera.left)*size*1.4 });
      even.draw(renderer, second, { rough:first.texture, along:new T.Vector2(1/first.width, 0) });
      even.draw(renderer, first, { rough:second.texture, along:new T.Vector2(0, 1/first.height) });
    },
    dispose() { for (const thing of [first, second, slabs, even, cutting, copy, others, ...marches]) thing.dispose(); },
  };
}
