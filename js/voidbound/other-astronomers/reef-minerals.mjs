// Millimetres to metres of surface relief. The three projections meet along
// a bevel with a common world-space slope. Each texture stores XY slope,
// mineral fraction and height. Coarse grains still affect roughness when
// the smaller features have disappeared into their mip level.
import { masterTexture } from './assets.mjs';

const geology = /* glsl */`
  uniform highp sampler2D jointMap;
  void cleft(vec3 p, vec3 n, vec3 w, out vec3 relief_, out vec2 rock) {
    vec4 east=texture2D(jointMap,p.zy+.142), top=texture2D(jointMap,p.xz+.391);
    vec4 north=texture2D(jointMap,p.xy);
    vec2 x=east.xy*2.-1., y=top.xy*2.-1., z=north.xy*2.-1.;
    vec3 d=vec3(0.,x.yx)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z,0.)*w.z;
    relief_=d-n*dot(d,n);
    rock=east.ba*w.x+top.ba*w.y+north.ba*w.z;
  }

  void mineralFace(vec3 p, vec3 n, vec3 w, float life, float patches,
                   inout vec3 dye, inout vec3 tilt, inout float finish_) {
    vec3 ledge, pits;
    vec2 coarse, small;
    // Warp the cooling joints gently. Cross them with vesicle bands at
    // a different pitch so neighbouring columns do not show a tiled repeat.
    vec3 q=p+vec3(.19,.07,-.15)*sin(p.y*.63+.51*p.z+.7*p.x);
    cleft(q*vec3(.29,.245,.29),n,w,ledge,coarse);
    cleft(.91*p+.08*sin(p.zxy*1.6),n,w,pits,small);
    float broken=1.-smoothstep(.08,.46,coarse.y);
    float bright=smoothstep(.58,.91,coarse.x+.14*(small.x-.5));
    float fleck=smoothstep(.64,.99,small.x);
    float wash=clamp(.24+.86*coarse.x+.62*small.x,.36,1.53);
    vec3 crystal=mix(vec3(.25,.18,.107),vec3(.14,.26,.25),smoothstep(.34,.64,patches));
    vec3 bare=wash*(dye+vec3(.022,.029,.038));
    bare*=mix(1.,.48,broken);
    bare+=crystal*(.41*bright+.26*fleck);
    // Lighter mineral makes the edge visible even in indirect underwater light.
    float cover=.42*life;
    dye=mix(bare,dye,cover);
    tilt=tilt*.74+(ledge*1.12+.75*pits)*(1.-cover);
    finish_=clamp(finish_-.12-.29*bright-.19*fleck+.19*broken,.32,.98);
  }
`;

const tideMarks = /* glsl */`
  uniform highp sampler2D bedMap;
  void shoal(vec3 p, float bank, float dust, inout vec3 dye, inout vec3 tilt, inout float polish) {
    // The two currents cross at different scales. Use the chain rule to put
    // slopes from each wave train back into the horizontal plane.
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 q=turn*p.xz;
    vec4 drifts=texture2D(bedMap,q*.265+.064*sin(q.yx*.69)+.088*sin(p.xz*.44));
    vec4 scraps=texture2D(bedMap,p.xz*.69+.011*sin(q.yx*1.4));
    float calcareous=smoothstep(.56,.82,scraps.b);
    float dune=(drifts.a-.49)*(.71+.29*sin(q.y+q.x*.55)), grade=drifts.b-.45;
    float bare=smoothstep(.36,.59,.63*drifts.b+.37*scraps.b);
    vec3 lime=mix(vec3(.42,.49,.49),vec3(.67,.48,.27),bank);
    vec3 grains=dye*(1.+grade*.74+dune*.55+(scraps.b-.5)*.6);
    grains=mix(grains,lime,.19*bare+.32*calcareous);
    vec2 tangent=transpose(turn)*(drifts.rg*2.-1.)*.93+(scraps.rg*2.-1.)*.91;
    dye=mix(dye,grains,dust);
    tilt+=dust*vec3(tangent.x,0.,tangent.y);
    polish-=dust*(.07+.35*calcareous);
  }
`;

export async function seabed(sandy) {
  const [rock,sand] = await Promise.all([masterTexture('basalt-fracture'),sandy && masterTexture('shell-sand')]);
  if (!rock) return {};
  return {
    uniforms:{ jointMap:{ value:rock }, ...sandy && { bedMap:{ value:sand } } },
    declaration:geology+(sandy ? tideMarks : ''),
    basalt:'mineralFace(p,n,w,living,patches,color,slope,rough);',
    drift:'shoal(p,bank,bed,color,slope,rough);',
  };
}
