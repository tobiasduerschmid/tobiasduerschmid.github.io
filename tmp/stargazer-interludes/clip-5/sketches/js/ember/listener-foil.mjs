// Metal deposited on four thin polymer quadrants. The creases are fixed
// in the film. The reflected light moves with the sail and the camera.
import {patched} from '/js/reef-surface.mjs';

const folds = /* glsl */ `
  float foilRidge(float phase, float spread) {
    float area=max(.001,fwidth(phase)), w=spread+.47*area;
    float d=fract(phase+.5)-.5;
    return exp(-d*d/(w*w))*(spread/w)*(1.-smoothstep(.22,.81,area));
  }

  float thread(float d,float radius,float pixel){
    return clamp(.5+(radius-abs(d))/pixel,0.,min(1.,2.*radius/pixel));
  }

  // Invert on_sheet in tools/sets/crossing/canopy.py. The midpoint of a
  // long edge is relieved by 9.6 m, the outer border by 35 m. Measure the
  // distance to all four seams, including the small one above the drum.
  float distanceToHem(vec2 p) {
    float sum=p.x+p.y;
    float r=clamp((sum-63.8)/2111.6,0.,1.);
    float bow=6.4+38.4*r*(1.-r);
    float t=clamp((p.y-bow)/max(1.,sum-2.*bow),0.,1.);
    float f=4.*t*(1.-t);
    float here=63.8+2111.6*r-f*(7.+28.*r*r)+76.8*r*(1.-r);
    r=clamp(r+(sum-here)/(2188.4-(153.6+56.*f)*r),0.,1.);
    bow=6.4+38.4*r*(1.-r);
    t=clamp((p.y-bow)/max(1.,sum-2.*bow),0.,1.);
    f=4.*t*(1.-t);
    float outer=(2175.4-35.*f-sum)*.707107;
    float inner=(sum-63.8+7.*f)*.707107;
    return min(p.y-bow,min(outer,inner));
  }

  // Tension runs out of each of the two cleats at the tip and out from
  // the clipped inner corner by the reel. Lift a narrow fold on one side
  // and turn the other side toward the colder sky.
  float loadFan(vec2 p,float block,float sag){
    vec2 corner=p-vec2(2169.,6.4), foot=p-vec2(57.4,6.4);
    vec2 toPin=p.x>1113. ? corner : foot;
    float span=max(.01,length(toPin)), sector=atan(toPin.y,abs(toPin.x)+.001);
    float phase=(28.*sector+.010*span+block)*.159155;
    float rib=foilRidge(phase+.023*sag,.056)-.69*foilRidge(phase-.141,.094);
    float pull=foilRidge(3.*phase+.056*sin(sector*16.)+.08*sag,.026);
    float fade=1.-smoothstep(621.,931.,span);
    return (rib+.19*pull)*fade*exp(-span/246.);
  }

  void main(){
    bareMembrane();
    vec2 p=abs(local.xz);
    vec2 s=p.x>p.y?p:p.yx;
    vec2 sheet=local.x*local.z<0. ? p:p.yx;
    float pixel=max(.002,max(length(dFdx(local.xz)),length(dFdy(local.xz))));
    vec3 eye=normalize(cameraPosition-place), star=normalize(sun-place);
    vec3 n=normalize(face);
    vec3 leaf=dot(n,eye)<0. ? -n:n;
    float lit=smoothstep(-.13,.26,dot(leaf,star));
    float grazing=pow(1.-clamp(abs(dot(n,eye)),0.,1.),2.);
    float range=length(cameraPosition-place);
    float block=sign(local.x)*2.+sign(local.z);

    // Short pressure ridges from folded storage, independent of the
    // visible welds. They fall away before they resolve into a grid.
    float u=.7071*(sheet.x+sheet.y), v=.7071*(sheet.x-sheet.y);
    float sag=grain(vec2(u*.0058+block,v*.00116))-.5;
    float bend=grain(vec2(.0068*u,.0043*v)+block);
    float fold=u/16.8+.42*sag+.061*sin(v*.0071+block);
    float spine=foilRidge(fold,.026), returning=foilRidge(fold-.091,.047);
    float fan=loadFan(s,block,sag);
    float fine=1.-smoothstep(2.,18.,pixel);
    float front=smoothstep(.36,.93,dot(star,reflect(-eye,leaf)));
    float ripple=(.072+.49*bend)*(spine-.57*returning)+.52*fan;
    float strength=(.23+.67*lit+.38*grazing)*(.51+.68*front);
    vec3 honey=vec3(1.,.567,.173), sky=vec3(.27,.5,.83);
    vec3 light=mix(sky,honey,.18+.76*lit);
    vec3 metal=gl_FragColor.rgb;
    metal*=1.+.29*ripple*strength;
    metal+=light*.37*max(0.,ripple)*strength;
    float rake=sin(2.62*sag+.0041*v+block+2.29*dot(eye,along)+.72*bend);
    metal*=1.+(.162+.072*fine)*rake;
    metal+=honey*(.028+.048*rake*rake)*lit*(.58+.5*front);

    // Mechanical stress and a few brush marks just beside the raised
    // binding. These follow the eighteen actual battens in each leaf.
    float hem=distanceToHem(s), pitch=2098./19.;
    float batten=floor((sheet.y-16.8)/pitch+.5);
    float joined=step(.5,batten)*step(batten,18.5)*step(16.8,sheet.x)
       *step(sheet.x,16.8+2098.-pitch*batten);
    float line=sheet.y-16.8-pitch*batten;
    float pin=exp(-.022*min(length(s-vec2(2169.,6.4)),length(s-vec2(57.4,6.4))));
    float collar=thread(hem,3.4+3.6*pin,pixel);
    float seam=thread(hem-2.12,.24,pixel);
    float strip=thread(line,1.09,pixel)*joined;
    float pressure=thread(abs(line)-1.11,.19,pixel)*joined;
    float glint=.45+.55*smoothstep(-.25,1.,rake);
    float wear=grain(vec2(.071*sheet.x,3.5*line)+block);
    float scuff=thread(line-.77-.058*sag,.065,pixel)*joined*(.12+.88*wear);
    metal*=1.-.16*strip-.32*collar;
    metal+=vec3(1.,.796,.473)*glint*(.74*seam+.48*pressure+.65*scuff+.043*collar);

    // Sparse highlights let the thin silhouettes read against the star.
    float far=smoothstep(5300.,28100.,range);
    float slit=1.-smoothstep(.0,max(2.,.65*pixel),s.y);
    float beamMark=slit*min(1.,60./pixel);
    float trim=(1.-smoothstep(2.,5.+.77*pixel,abs(hem)))*min(1.,104./pixel);
    metal*=1.-.70*far*beamMark;
    metal+=far*honey*(.066+.22*smoothstep(.34,1.,rake))*trim*(.62+.38*lit);
    gl_FragColor=vec4(max(metal,vec3(.0)),1.);
  }
`;

export function coatFoil(material){
  const base=material.fragmentShader;
  material.fragmentShader='#define main bareMembrane\n'+base+'\n#undef main\n'+folds;
}

// Bearing flanges touch each boom at paired rings. Leave a polished
// band on the carbon composite just outside each bearing.
// Use the part coordinates so these marks stay fixed as the spars extend.
const bearingWear = /* glsl */ `
  {
    vec2 span=abs(sparAt.xz);
    float along=max(span.x,span.y), transverse=min(span.x,span.y);
    float width=max(.001,fwidth(along));
    vec3 inner=abs(along-vec3(25.,36.,58.3));
    vec4 outer=abs(along-vec4(2164.,2171.,2174.,2177.4));
    float nearHub=min(min(inner.x,inner.y),inner.z);
    float nearTip=min(min(outer.x,outer.y),min(outer.z,outer.w));
    float joint=min(nearHub,nearTip);
    float reach=1.-smoothstep(1.29,1.98+width,joint);
    float atEdge=1.-smoothstep(.028,.113+.55*width,abs(joint-1.16));
    float balance=sin(5.8*transverse+2.4*sparAt.y);
    float turning=cos(88.*joint+.81*balance)*(1.-smoothstep(.01,.055,width));
    float rubbed=atEdge*min(1.,.16/width)*(.72+.17*balance+.11*turning);
    roughnessFactor=clamp(roughnessFactor+.051*reach-.13*rubbed,.14,.49);
    diffuseColor.rgb*=1.+reach*(.071*balance+.033*turning)+.24*rubbed;
  }
`;

export function finishSpars(scene){
  for(const name of ['Four lenticular booms','Flanges and bearings','Post, pivots and corner cleats']){
    const part=scene.getObjectByName(name);
    // These alloys also occur on the cabin. Preserve the original lamp
    // uniform and keep the wear local to the three deployment meshes.
    const source=part.material;
    part.material=source.clone();
    part.material.onBeforeCompile=source.onBeforeCompile;
    part.material.userData.hem=source.userData.hem;
    patched(part.material,'brushed bearing',{
      declare:'varying vec3 sparAt;\n',vertex:{begin_vertex:'sparAt=position;'},
      fragment:{roughnessmap_fragment:bearingWear}
    });
  }
}
