// What the parts of the hall are made of: cast and riveted bronze that has been under gas for ages, nacre, dark blue enamel, and here and there cloth and rope. How open a place is to the light, how much it was rubbed and the tone of the cast come from the sheet of its part; the rest is worked out
// here, so that no two members look the same: a dark brown metal, nearly black where dirt could gather, with a warm glint only on the edges that hands and wings have rubbed, brown runs below its joints, and in very few corners a breath of green.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from '../other-astronomers/assets.mjs';
import { stuffPars } from './archive-stuff.mjs';

const declares = 'varying vec2 vSheet; varying vec3 vPart; varying float vChance, vBroad; varying vec4 vTurn, vField; flat varying vec4 vOwn;\n';
const surface = near => stuffPars+`
${near ? 'uniform mediump sampler2DArray kitForm, kitSkin;' : ''}
uniform sampler2D ages; ${near ? 'uniform float pixelWide; float kitDent; vec3 kitClimb;' : ''} float kitOpen, kitRough, kitMetal, kitEdge, kitCloud; vec3 kitLook, kitNormal; int kitKind;
vec3 turnedBy(vec4 q,vec3 v) { return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
vec3 surfaceOf() {
  kitKind=int(vOwn.a*255.+.5); kitOpen=vOwn.r; float rubbed=vOwn.g, tone=.5, spread=0.; kitLook=vec3(0.);
  ${near ? `float layer=vOwn.b*255.; vec3 at=vec3(vSheet,layer < 254.5 ? layer : 0.); vec4 form=texture(kitForm,at); vec2 skin=texture(kitSkin,at).rg;
  // Where many directions fall into one pixel, their mean is short, and the place is as dull as they are different. So nothing glitters as it moves.
  if (layer < 254.5) { kitOpen=form.a; rubbed=skin.r; tone=skin.g; kitLook=form.rgb*2.-1.; float whole=clamp(length(kitLook),.2,1.); spread=(1.-whole)/whole; }` : ''}
${near ? `  // Rope and cloth are woven, which one sees only from near.
  kitDent=0.; kitClimb=vec3(0.); if (kitKind == 4) { float close_=1.-smoothstep(.0006,.0021,pixelWide*distance(vHallAt,cameraPosition)), weave=sin(vPart.x*2990.)*sin(vPart.y*2990.)*close_; tone+=.27*weave; kitDent=(weave+.35*sin(vPart.x*1495.)*close_)*.00022; }` : ''}
  // How old it looks here: slow changes over metres, and spots of a hand's width.
  vec2 p=vHallAt.xz+vHallAt.y*vec2(.62,.71); float slow=textureLod(ages,p*.043,3.).g, spots=texture2D(ages,p*.41,1.).g, grain=tone; tone=clamp(.5+(tone-.5)*1.1+(slow-.45)*.8+(vChance-.5)*.75,0.,1.);
  kitCloud=grain;
  kitEdge=${near ? 'layer < 254.5 ? smoothstep(.30,.62,rubbed) : 0.' : '.7*(1.-smoothstep(.010,.030,vBroad))'};
  vec3 colour=vec3(.105,.058,.029), up=inverseTransformDirection(normalize(vNormal),viewMatrix); kitRough=.55; kitMetal=1.;
  if (kitKind == 0) {
    // The bronze is that of the whole archive, see archive-stuff.mjs. Each member was cast by itself, so each is a little darker or lighter than its neighbour.
    vec4 q=normalize(vTurn); vec3 place=turnedBy(q,vPart)+vChance*vec3(7.3,0.,3.1);
    ${near ? 'Stuff s=bronze(place,dot(kitLook,kitLook) > .01 ? normalize(turnedBy(q,kitLook)) : up,smoothstep(.34,.92,rubbed),kitOpen);' : 'Stuff s=bronzeFar(place,up,rubbed,kitOpen);'}
    // Where nobody has touched it a calm brown lies over its spots, so that from some metres away it stays metal and does not turn into bark, and its edges are bare.
    s=calmBronze(s,rubbed,kitOpen,mix(.62,1.18,clamp(.5+(slow-.45)*.8+(vChance-.5)*.75,0.,1.))); colour=s.colour; kitRough=s.rough; kitMetal=s.metal;${near ? ' kitClimb=s.climb;' : ''}
  }
  // On whatever looks up lies the dust of ages, thinner where the gas has moved it.
  float dust=smoothstep(.50,.88,up.y)*(.55+.45*smoothstep(.30,.65,spots)); colour=mix(colour,vec3(.105,.088,.070)*(.6+.8*grain),dust); kitRough=mix(kitRough,.95,dust); kitMetal*=1.-dust;
  if (kitKind == 1) { colour=mix(vec3(.55,.55,.57),vec3(.78,.68,.60),tone)*mix(.4,1.,kitOpen); kitRough=.22; kitMetal=0.; }
  if (kitKind == 2) { colour=vec3(.010,.011,.015); kitRough=.8; kitMetal=0.; }
  if (kitKind == 4) { colour=mix(vec3(.062,.050,.040),vec3(.150,.125,.098),clamp(tone+.5*(spots-.45),0.,1.))*mix(.35,1.,kitOpen); kitRough=.94; kitMetal=0.; }
  if (kitKind == 5) { colour=vec3(.030,.052,.060); kitRough=.10; kitMetal=0.; }
  // The enamel is blue glass on hammered metal, so what it mirrors is blue, too. It is cloudy, with hairline cracks, and chipped at its edges, where the bronze shows. A field has its own history: gone dull, mended with a sheet of bronze, or anything from sooty to clean, see historyOf in archive-hall-plan.mjs.
  if (kitKind == 3) {
    float chipped=smoothstep(.62,.78,rubbed+.7*(grain-.5)), field=step(1e-4,vField.w), dull=field*step(vChance,.10), mended=field*step(.93,vChance);
    vec3 blue=mix(vec3(.010,.024,.135),vec3(.040,.095,.430),clamp(grain*1.25-.12+(spots-.45)*.5,0.,1.))*mix(.30,1.,kitOpen); blue=mix(blue*mix(1.,mix(.22,1.65,smoothstep(.10,.93,vChance)),field),vec3(.034,.039,.058),dull);
    colour=mix(blue,colour,max(chipped,mended)); kitRough=mix(mix(${near ? '.40,.62' : '.70,.85'},clamp(spots*.7+(1.-grain)*.5,0.,1.)),.5,chipped); kitRough=mix(kitRough,.85,dull); kitMetal=mix(mix(.66,.1,dull),1.,max(chipped,mended));
    ${near ? '' : '// Enamel that is no field lies deep behind other things, and from far away it is nearly black.\n    if (vField.w <= 0.) colour*=.17;'}
  }
  kitRough=sqrt(min(kitRough*kitRough+.55*spread,1.)); return colour${near ? '' : '*vOwn.b*4.'};
}
// How much light gets here from the way TO it, as seen by the camera. Into a corner it falls only if it comes from where the corner is open, and into a field only past the ribs and hoops that stand around it.
float shadeFrom(vec3 to) {
  float falls=saturate(dot(kitNormal,to)), here=saturate(falls+2.*kitOpen*kitOpen-1.+.18);
  if (vField.w > 0.) {
    vec4 q=vTurn; vec3 way=turnedBy(vec4(-q.xyz,q.w),inverseTransformDirection(to,viewMatrix)); float up_=.27-vPart.z; vec2 past=vField.xy+way.xy/max(way.z,.12)*up_, left=vField.zw-abs(past), soft_=vec2(.05+.10*up_);
    here*=mix(.10,1.,smoothstep(-soft_.x,soft_.x,left.x)*smoothstep(-soft_.y,soft_.y,left.y))*smoothstep(.02,.20,way.z);
  }
  return here;
}`;
/** What lies in a corner gets less of the light that comes from everywhere, because its neighbours stand before it. */
const inCorners = `
  { float faces=saturate(dot(geometryNormal,geometryViewDir)), mirrored_=saturate(pow(faces+kitOpen,exp2(-16.*material.roughness-1.))-1.+kitOpen), sees=mix(.35,1.,kitOpen), under=1.;
    // The ribs around a field stand before it for the light from everywhere, too.
    if (vField.w > 0.) { vec2 left=vField.zw-abs(vField.xy); under=mix(.35,1.,smoothstep(0.,.42,min(left.x,left.y))); }
    reflectedLight.directDiffuse*=sees; reflectedLight.directSpecular*=sees; reflectedLight.indirectDiffuse*=kitOpen*under; reflectedLight.indirectSpecular*=mirrored_*under; }`;

/**
 * The two materials of a KIT, { near, far }, for inHall with `laid` in archive-hall-light.mjs. Whoever uses them otherwise has to set vTurn, how a part is turned, vChance, a number from 0 to 1, and vHallAt, where a corner is in the world.
 * With its shadows the near one reads 16 pictures, which is all that a card must offer: whoever adds one has to take one out.
 */
export async function castMaterials(kit) {
  const ages = await picture('stuff-bronze-kind');
  return Object.fromEntries([['near', true], ['far', false]].map(([name, near]) => {
    const material = new T.MeshStandardMaterial({ roughness:1, metalness:1 });
    material.customProgramCacheKey = () => 'cast '+name;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { ages:{ value:ages } }, kit.stuff.uniforms, near && { kitForm:{ value:kit.form }, kitSkin:{ value:kit.skin } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n'+declares+(near ? 'attribute vec2 sheetAt; ' : '')+'attribute vec4 own;').replace('#include <uv_vertex>', `#include <uv_vertex>\n  vPart=position; vOwn=own; vField=vec4(0.); vBroad=0.; vSheet=${near ? 'sheetAt' : 'vec2(0.)'};`);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', surface(near)+'\nvoid main() {').replace('#include <common>', '#include <common>\n'+declares)
        .replace('#include <map_fragment>', 'diffuseColor.rgb=surfaceOf();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kitRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kitMetal;')
        // Far away a bar is one flat side, where near by it has round edges that always mirror something. So there its sides look a little towards us.
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${near ? '  if (dot(kitLook,kitLook) > .01) normal=normalize((viewMatrix*vec4(turnedBy(normalize(vTurn),kitLook),0.)).xyz);' : '  if (kitKind != 3) normal=normalize(normal+.45*normalize(vViewPosition));'}\n${near ? `  if (kitDent != 0.) {
    // The dents of that skin, as three.js does it for its bump maps.
    vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), a=cross(sy,normal), b=cross(normal,sx); float det=dot(sx,a); normal=normalize(abs(det)*normal-sign(det)*(dFdx(kitDent)*a+dFdy(kitDent)*b)); }\n` : ''}${near ? '  if (dot(kitClimb,kitClimb) > 0.) normal=stuffNormal(normal,kitClimb,mat3(viewMatrix));\n' : ''}  kitNormal=normal;`)
        .replace('#include <aomap_fragment>', inCorners);
    };
    return [name, material];
  }));
}
