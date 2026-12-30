// What people have made for this journey: coated sheet, drawn and cast metal, steel, rubber, foam. One material for a whole net of archive-net.mjs, whose points say of which stuff they are. The sheet of the net says how much of the night a place sees, how
// much dust of this moon lies there, and how far its coat is rubbed off. The fine surface of each stuff comes from tiles that all things share.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { stuffPars } from './archive-stuff.mjs';

const real = v => Number(v).toFixed(4), vector = list => `vec4(${list.map(real).join(',')})`;
/** The dust of this moon, as it lies on things in a thin layer. */
export const dustOnThings = [.285, .266, .232];
const layers = { coat:0, brushed:1, foam:2, cast:3 };
/**
 * LOOKS says for each number of a stuff: its colour, how rough it is, how much of it is metal, which tile it has and how strongly that leans, and `under`, how much bare metal comes out where it is worn. `up` turns the tile, for bars that stand upright.
 * SHEET, SIGNS and SURFACES are the pictures of archive-net.mjs. The stuff with the number SIGN has its colours from SIGNS, and that with the number SHINES gives light. MORE is added to the light of a place, for lamps that belong to the thing itself.
 * BARE is the colour of the metal that comes out where a thing is worn. GLOW is GLSL with `vec3 glowing(int what, vec3 at, vec3 own, vec3 there, vec3 looks)`: the light that a place
 * gives itself, or gets from things that are no lamps for three.js. AT is the place in the axes of the thing and OWN its colour, THERE and LOOKS are the place and its normal in the world.
 * BRONZE is what `readStuff` of archive-stuff.mjs gives: then every stuff whose look says `bronze` is the bronze of the hall, held where the sheet says that it is worn.
 */
export function madeOf({ looks, sheet, signs = null, surfaces, sign = -1, shines = -1, around = null, uniforms = {}, more = '', bare:bareMetal = [.60, .61, .63], glow = '', bronze = null }) {
  const material = new T.MeshStandardMaterial({ roughness:1, metalness:1, envMap:around }), all = Object.keys(looks).map(Number), most = Math.max(...all)+1, of = (make, none = [0, 0, 0, 0]) => Array.from({ length:most }, (_, n) => vector(looks[n] ? make(looks[n]) : none)).join(',');
  const colours = of(({ colour, rough }) => [...colour, rough]), kinds = of(({ metal = 0, tile = 'coat', lean = 0, under = 0 }) => [metal, layers[tile], lean, under]), turned = of(({ up = false, tone = 0, wide = 1, bronze:isBronze = false }) => [+up, tone, 1/wide, +isBronze]);
  Object.assign(material.userData, { shining:{ value:new T.Color(0) } }, uniforms, { sheet:{ value:sheet }, signs:{ value:signs ?? sheet }, surfaces:{ value:surfaces } });
  material.customProgramCacheKey = () => `made ${colours}${kinds}${turned}${sign} ${shines}${more}${bareMetal}${glow}${Boolean(bronze)}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, material.userData, bronze?.uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float stuff; flat varying float vStuff; varying vec3 vOwn, vOwnWay; varying vec2 vSheet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vStuff=stuff; vOwn=position; vOwnWay=normal; vSheet=uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      ${bronze ? stuffPars+'\nStuff skin_; bool skinned;' : ''}
      flat varying float vStuff; varying vec3 vOwn, vOwnWay; varying vec2 vSheet; uniform sampler2D sheet, signs; uniform sampler2DArray surfaces; uniform vec3 shining; uniform mat3 normalMatrix;
      const vec4 madeColours[${most}]=vec4[${most}](${colours}), madeKinds[${most}]=vec4[${most}](${kinds}), madeTurned[${most}]=vec4[${most}](${turned});
      int what; vec4 kind_, turned_; vec3 lies, fine, leans; float bare;
      // The fine surface: the tile lies on the side of the thing to which it looks most, so its lines run along each bar. LEANS is how the surface climbs along the axes of the thing.
      void fineSurface() {
        vec3 p=vOwn*(turned_.z/.064), dx=dFdx(p), dy=dFdy(p), n=abs(normalize(vOwnWay)); int side=n.x>n.y&&n.x>n.z?0:n.y>n.z?1:2; vec2 q=side==0?p.zy:side==1?p.xz:p.xy, qx=side==0?dx.zy:side==1?dx.xz:dx.xy, qy=side==0?dy.zy:side==1?dy.xz:dy.xy;
        if (turned_.x>.5) { q=q.yx; qx=qx.yx; qy=qy.yx; }
        fine=textureGrad(surfaces,vec3(q+float(side)*.37,kind_.y),qx,qy).rgb; vec2 s=(fine.rg*2.-1.)*kind_.z; if (turned_.x>.5) s=s.yx;
        leans=side==0?vec3(0.,s.y,s.x):side==1?vec3(s.x,0.,s.y):vec3(s,0.);
        // No sheet and no bar is quite flat. Long flat waves run through it, and one sees them where a light glides over it.
        leans+=.0055*vec3(sin(vOwn.y*61.+vOwn.z*37.+1.),sin(vOwn.x*47.+vOwn.z*53.+2.),sin(vOwn.x*71.+vOwn.y*43.+4.))*smoothstep(.02,.2,madeColours[what].a)*step(kind_.y,1.5);
      }
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        what=int(vStuff+.5); kind_=madeKinds[what]; turned_=madeTurned[what]; lies=texture2D(sheet,vSheet).rgb; vec3 written=texture2D(signs,vSheet,.8).rgb; bool isSign=what==${sign}; if (isSign) lies=vec3(1.,.10,0.); fineSurface();
        vec3 own_=isSign?written:madeColours[what].rgb; bare=lies.b*kind_.w; float grain=.5+fine.b;
        own_*=mix(1.,grain,turned_.y); own_=mix(own_,vec3(${bareMetal.map(real).join(',')}),bare);
        // Dust does not lie like paint: it is thicker in the hollows of the surface.
        float dusty=smoothstep(.10,.95,lies.g*(1.25-.5*fine.b))*.80; diffuseColor.rgb=mix(own_,${`vec3(${dustOnThings.map(real)})`}*(.8+.4*fine.b),dusty);
        ${bronze ? 'skin_=bronze(vOwn,normalize(vOwnWay),lies.b,lies.r); skinned=turned_.w>.5; if (skinned) { diffuseColor.rgb=mix(skin_.colour,diffuseColor.rgb,dusty); leans=skin_.climb; }' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor=mix(mix(madeColours[what].a+.10*(fine.b-.5)*step(.5,kind_.y),.30+.14*fine.b,bare),.97,dusty);'+(bronze ? '\n  if (skinned) roughnessFactor=mix(skin_.rough,.97,dusty);' : ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor=mix(mix(kind_.x,1.,bare),0.,dusty);'+(bronze ? '\n  if (skinned) metalnessFactor=skin_.metal*(1.-dusty);' : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal=normalize(normal-normalMatrix*leans*(1.-.5*dusty)*(gl_FrontFacing?1.:-1.));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  if (what==${shines}) totalEmissiveRadiance+=shining*(.80+.20*fine.b);${glow ? '\n  totalEmissiveRadiance+=glowing(what,vOwn,diffuseColor.rgb,cameraPosition-inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition),inverseTransformDirection(normal,viewMatrix))*mix(1.,lies.r,.8);' : ''}`)
      // Into its corners less of the night falls, and of the light of the lamps, too, what comes from the side.
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse*=lies.r; reflectedLight.indirectSpecular*=mix(lies.r,1.,.15); reflectedLight.directDiffuse*=.45+.55*smoothstep(0.,.35,lies.r); reflectedLight.directSpecular*=.35+.65*smoothstep(0.,.35,lies.r);
        ${more ? 'reflectedLight.indirectDiffuse+=material.diffuseColor*moreLight(vOwn,normalize(vOwnWay))*(.35+.65*lies.r);' : ''}`)
      .replace('void main() {', `${more}\n${glow}\nvoid main() {`);
  };
  return material;
}
