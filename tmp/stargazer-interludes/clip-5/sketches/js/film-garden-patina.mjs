// Engraved nacre picks up the light as the probe passes very close to the
// dishes. The fine ridges run around the curved bowl, never across its rim.
import { reliefNormal } from './film-garden-skin.mjs';

const shellCoordinates=`
  varying vec3 localShell;
  varying vec2 rim;
  varying float shellSeed;
`;
const storedShell=`
  #include <begin_vertex>
  localShell=position;
  rim=uv;
  #ifdef USE_INSTANCING
    shellSeed=fract(dot(instanceMatrix[3].xz,vec2(.76,.313)));
  #else
    shellSeed=.5;
  #endif
`;
const grain=`
  ${shellCoordinates}
  ${reliefNormal}
  uniform float burial;
  float grit(vec2 p){
    vec3 u=fract(p.xyx*vec3(.213,.197,.292));
    u+=dot(u,u.zxy+17.8);
    return fract((u.x+u.z)*u.y);
  }
  float film(vec2 p){
    vec2 cell=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(grit(cell),grit(cell+vec2(1,0)),f.x),
      mix(grit(cell+vec2(0,1)),grit(cell+1.),f.x),f.y);
  }
`;

const sand=`
  vec2 p=localShell.xz+localShell.y*vec2(.18,.19)+shellSeed*vec2(7.3,.94);
  float bed=film(p*19.)-.5;
  float patchy=film(p*76.+bed*1.83);
  float dust=film(p*321.+patchy);
  float rough=film(p*635.-.41*dust);
  float flint=smoothstep(.803,.95,dust)*(1.-smoothstep(.002,.011,length(fwidth(p))));
  float relief=.0023*bed+.00071*patchy+.00051*dust+.00023*rough;
  float closeGrains=1.-smoothstep(.002,.009,length(fwidth(p)));
  // The mound in a scallop uses the bowl's own coordinates. Table sediment
  // uses the whole garden, with the crescent nine metres from the origin.
  if(dot(localShell.xz,localShell.xz)<.09){
    vec2 bowl=localShell.xz/vec2(1.06,.84);
    float radius=length(bowl);
    float bank=smoothstep(.117,.198,radius);
    float run=dot(bowl,vec2(.49+shellSeed,.93-shellSeed));
    float fold=cos(67.*run+4.1*bed+2.71*shellSeed);
    float dune=.28*bed+.085*fold+.092*patchy;
    float core=smoothstep(.037,.17,radius);
    // A current has pulled a shallow curved hollow through each deposit.
    // Turn its centre and bias the bank independently in each shell.
    vec2 displaced=bowl-.052*vec2(sin(9.*shellSeed),cos(12.*shellSeed));
    float arc=length(displaced)+.015*bed+.006*patchy-.094-.023*shellSeed;
    float trough=exp(-770.*arc*arc);
    float crest=exp(-1560.*(arc-.042)*(arc-.042));
    float raised=.57+.43*sin(27.*run+3.*shellSeed+.99*bed);
    vec3 chalk=mix(vec3(.384,.281,.171),vec3(.52,.46,.322),.36+.57*shellSeed);
    diffuseColor.rgb=mix(chalk,diffuseColor.rgb,.08+.11*core);
    diffuseColor.rgb*=(.89+dune+raised*(.22*crest-.33*trough))*(1.-.53*bank);
    relief+=.00073*fold+.00132*dune+raised*(.0031*crest-.0047*trough);
  }
  diffuseColor.rgb*=.73+.22*bed+.16*patchy+(.38*(dust-.5)+.25*(rough-.5))*closeGrains;
  diffuseColor.rgb+=vec3(.19,.144,.081)*flint;
  float roughening=-.21*flint;
`;
const glaze=`
  float turn=atan(localShell.z,localShell.x);
  float stripes=turn*49.+2.8*sin(7.*turn)-rim.x*9.;
  float rings=rim.x*443.+.81*sin(7.*turn)+1.7*rim.x*cos(23.*turn);
  float groove=pow(.5+.5*cos(stripes),4.)*(1.-smoothstep(2.4,5.8,fwidth(stripes)));
  float lines=cos(rings)*(1.-smoothstep(.7,4.2,fwidth(rings)));
  float pearly=abs(dot(normalize(vNormal),normalize(vViewPosition)));
  vec3 rainbow=.5+.5*cos(vec3(.29,2.37,4.89)+7.*pearly+1.05*groove);
  vec2 shellUV=localShell.xz+shellSeed*vec2(2.7,3.41);
  float tarnish=film(42.*shellUV+18.*localShell.y);
  float inner=smoothstep(.526,.67,rim.x);
  float lip=exp(-1964.*(rim.x-.486)*(rim.x-.486));
  // Silt follows the seven hollows in the scalloped lip. The outer ridge is
  // still polished. The same profile picks up the lamp as at the last meal.
  float hollow=.5-.5*cos(7.*turn+.32);
  float deposit=film(129.*shellUV+1.35*tarnish);
  float drift=smoothstep(.42,.77,.47*hollow+.28*tarnish+.25*deposit);
  float powder=burial*drift*smoothstep(.48,.64,rim.x)*smoothstep(.085,.15,length(localShell.xz));
  float relief=.00123*pow(.5+.5*cos(stripes),4.)+.000107*cos(rings)+.00052*tarnish+
    .00114*powder+.00034*deposit;
  diffuseColor.rgb*=.86+.089*groove+.036*lines+.133*tarnish;
  diffuseColor.rgb*=mix(vec3(1.),.786+.448*rainbow,.63-.48*inner);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.337,.147,.041),.749*lip);
  diffuseColor.rgb*=1.-(.07+.38*burial)*smoothstep(.29,.87,tarnish)*inner;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.279,.186)*(.55+.6*deposit),.76*powder);
  float recess=inner*burial*(1.-smoothstep(.071,.162,localShell.y));
  diffuseColor.rgb*=1.-recess*(.32+.12*hollow);
  float roughening=.56*powder+.08*tarnish-.044*lip;
`;
const oldBronze=`
  vec2 p=vec2(localShell.x+localShell.y*.49,localShell.z-.21*localShell.y);
  float salt=film(p*17.);
  float fleck=film(p*68.+salt);
  float soil=film(p*296.+fleck);
  float relief=.00143*salt+.00057*fleck+.000285*soil;
  float green=smoothstep(.45,.868,.51*salt+.37*fleck+.12*soil);
  diffuseColor.rgb=mix(diffuseColor.rgb*(.749+.292*soil),vec3(.058,.148,.098),.723*green);
  float roughening=.21*green;
`;
const lacquer=`
  // Tide marks survive where the silt has slipped off the old table.
  vec2 flow=localShell.xz+vec2(.0,.037*localShell.x*localShell.x);
  float fleck=film(flow*22.);
  float grain=film(flow*vec2(51.,186.)+fleck);
  float scuff=film(flow*vec2(18.,96.)+1.6*grain);
  float spread=burial*smoothstep(.59,.62,localShell.y)*(.46+.31*fleck+.18*scuff);
  diffuseColor.rgb*=.81+.21*fleck+.23*grain;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.336,.29,.214)*(.55+.62*grain),spread);
  float relief=.00058*fleck+.00032*grain+.00035*scuff;
  float roughening=.14*scuff+.34*spread;
`;
const nacre=`
  float age=film(localShell.xz*36.+localShell.y*24.+shellSeed*7.);
  float grain=film(149.*localShell.xy+localShell.z*71.+.73*age);
  float ridge=localShell.y*159.+age*1.86+.77*grain;
  float dust=smoothstep(.72,.994,localShell.y+.064*(age-.5));
  vec3 faded=mix(vec3(.049,.085,.073),vec3(.239,.164,.069),.49*age+.22*grain);
  diffuseColor.rgb=mix(diffuseColor.rgb,faded,.53+.22*cos(ridge));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.211,.181,.127),dust*(.37+.48*grain));
  float relief=.00048*age+.00017*cos(ridge)+.00019*grain;
  float roughening=.15*age+.13*dust;
`;
const surface={'Dish glaze':glaze,'Years of silt':sand,'Old ridges':oldBronze,
  'Veiled nacre':nacre,'Teal lacquer':lacquer};

export function patina(root){
  const painted=new Set();
  const buried=root.children.some(part=>part.material?.name==='Years of silt');
  for(const prop of root.children){
    const finish=prop.material;
    const detail=surface[finish?.name];
    if(!detail||painted.has(finish))continue;
    painted.add(finish);
    finish.customProgramCacheKey=()=>finish.name+'-age';
    finish.onBeforeCompile=shader=>{
      shader.uniforms.burial={value:buried?1:0};
      shader.vertexShader=shellCoordinates+shader.vertexShader.replace('#include <begin_vertex>',storedShell);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\n'+grain)
        .replace('#include <color_fragment>','#include <color_fragment>\n'+detail)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          normal=worn(normal,-vViewPosition,relief);
          roughnessFactor=clamp(roughnessFactor+roughening,.15,1.);`);
    };
  }
}
