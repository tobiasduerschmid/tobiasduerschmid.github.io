// Engraved nacre picks up the light as the probe passes very close to the
// dishes. The fine ridges run around the curved bowl, never across its rim.
const grain=`
  varying vec3 localShell;
  varying vec2 rim;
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
  vec3 worn(vec3 n,float amount){
    vec3 a=-dFdx(vViewPosition),b=-dFdy(vViewPosition);
    vec3 u=cross(b,n),v=cross(n,a);
    vec3 slope=u*dFdx(amount)+v*dFdy(amount);
    float signedArea=dot(a,u);
    return normalize(max(abs(signedArea),.00000004)*n-sign(signedArea)*slope);
  }
`;

const sand=`
  vec2 p=localShell.xz+localShell.y*vec2(.18,.19);
  float bed=film(p*19.)-.5;
  float patchy=film(p*76.+bed*1.83);
  float dust=film(p*321.+patchy);
  float rough=film(p*635.-.41*dust);
  float flint=smoothstep(.803,.95,dust)*(1.-smoothstep(.002,.011,length(fwidth(p))));
  float relief=.0023*bed+.00071*patchy+.00051*dust+.00023*rough;
  diffuseColor.rgb*=.73+.22*bed+.16*patchy+.38*(dust-.5)+.25*(rough-.5);
  diffuseColor.rgb+=vec3(.19,.144,.081)*flint;
`;
const glaze=`
  float turn=atan(localShell.z,localShell.x);
  float stripes=turn*49.+2.8*sin(7.*turn)-rim.x*9.;
  float rings=rim.x*443.+.81*sin(7.*turn)+1.7*rim.x*cos(23.*turn);
  float groove=pow(.5+.5*cos(stripes),4.)*(1.-smoothstep(2.4,5.8,fwidth(stripes)));
  float lines=cos(rings)*(1.-smoothstep(.7,4.2,fwidth(rings)));
  float pearly=abs(dot(normalize(vNormal),normalize(vViewPosition)));
  vec3 rainbow=.5+.5*cos(vec3(.29,2.37,4.89)+7.*pearly+1.05*groove);
  float tarnish=film(42.*localShell.xz+18.*localShell.y);
  float inner=smoothstep(.526,.67,rim.x);
  float lip=exp(-1964.*(rim.x-.486)*(rim.x-.486));
  float relief=.00135*groove+.000127*lines+.00062*tarnish;
  diffuseColor.rgb*=.86+.089*groove+.036*lines+.133*tarnish;
  diffuseColor.rgb*=mix(vec3(1.),.786+.448*rainbow,.63-.48*inner);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.337,.147,.041),.749*lip);
  diffuseColor.rgb*=1.-.45*smoothstep(.29,.87,tarnish)*inner;
`;
const oldBronze=`
  vec2 p=vec2(localShell.x+localShell.y*.49,localShell.z-.21*localShell.y);
  float salt=film(p*17.);
  float fleck=film(p*68.+salt);
  float soil=film(p*296.+fleck);
  float relief=.00143*salt+.00057*fleck+.000285*soil;
  float green=smoothstep(.45,.868,.51*salt+.37*fleck+.12*soil);
  diffuseColor.rgb=mix(diffuseColor.rgb*(.749+.292*soil),vec3(.058,.148,.098),.723*green);
`;
const surface={'Dish glaze':glaze,'Years of silt':sand,'Old ridges':oldBronze,'Veiled nacre':oldBronze};

export function patina(root){
  const painted=new Set();
  for(const prop of root.children){
    const finish=prop.material;
    const detail=surface[finish?.name];
    if(!detail||painted.has(finish))continue;
    painted.add(finish);
    finish.customProgramCacheKey=()=>finish.name+'-age';
    finish.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 localShell; varying vec2 rim;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nlocalShell=position;rim=uv;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\n'+grain)
        .replace('#include <color_fragment>','#include <color_fragment>\n'+detail)
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=worn(normal,relief);');
    };
  }
}
