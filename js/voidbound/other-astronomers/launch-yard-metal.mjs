// The shore, optical instruments and tugs share one material. Each kind of
// glass and metal has a separate finish in the same indexed casting.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { home } from './launch-channel.mjs';
import { metalwork } from './listeners-metalwork.mjs';
import { patched } from './reef-surface.mjs';

export const turn=2*Math.PI, moving=16, pivot=58;
export const shell=0, bronze=1, fibre=2, amber=3, panes=4, opal=5;
export const nacre=6, grille=7, lantern=8, foil=9, chamber=10, blade=11, current=12;
export const radial=(angle,r,y)=>[r*Math.cos(angle),y,r*Math.sin(angle)];

export function foundry(sides) {
  const kit=metalwork();
  // Depths increase along the spindle. No separate draw for flared lips,
  // seal rings, the skin of a reservoir or the rooms behind a cornice.
  function cast(skin,profile) {
    const n=profile.length-1, at=t=>profile[Math.round(n*t)];
    kit.strand(skin,t=>at(t)[1],n,sides,t=>[0,at(t)[0],0]);
  }
  function ring(skin,y,r,gauge) {
    kit.strand(skin,gauge,sides,5,t=>radial(turn*t,r,y),true);
  }
  return {...kit,cast,ring,sides};
}

// One mould per family. Keep the gimbal's plane through the vessel axis.
// Compensate for nonuniform scale before turning an eye to its target.
export function row(geometry,places,material,ground=0) {
  const mesh=new T.InstancedMesh(geometry,material,places.length);
  const targets=[];
  places.forEach(([x,z,height,width,level],i)=>{
    // Measure the tracking angle from the physical bearing of the hull,
    // independently of the offshore camera magnification.
    const east=x+home[0], north=z+home[2];
    const direction=east<0?-1:1;
    const matrix=new T.Matrix4().makeRotationY(-Math.atan2(direction*north,Math.abs(east)));
    targets.push(direction*Math.hypot(east,north)*height/width,level-ground-pivot*height);
    matrix.scale(new T.Vector3(width,height,width)).setPosition(x,0,z);
    mesh.setMatrixAt(i,matrix);
  });
  geometry.setAttribute('target',new T.InstancedBufferAttribute(new Float32Array(targets),2));
  return mesh;
}

// Filter the lights in the local frame of each gallery. At grazing angles
// individual rooms merge into a ribbon with the same mean brightness.
const windows = `
  float slot(float x,float halfWidth,float px){
    float span=max(.001,px);
    float open=min(x+.5*span,halfWidth)-max(x-.5*span,-halfWidth);
    return max(open,0.)/span;
  }
  vec3 galleryLight(vec3 p,vec3 pixel,float face) {
    float u=atan(p.z,p.x)*6.366198, v=p.y/2.2;
    vec2 px=vec2(6.366198*length(pixel.xz)/length(p.xz),pixel.y/2.2);
    vec2 cell=fract(vec2(u,v))-.5;
    float bay=floor(u), row=floor(v);
    float house=.5+.5*cos(yardSeed*1.29);
    float power=.48+.35*sin(bay*2.042035+row*2.7+yardSeed)+.17*cos(13.6*row+bay*1.1);
    power=smoothstep(.15,.71,power);
    float warm=.25+.25*cos(bay*.785398+row+.39*yardSeed)+.5*house;
    // Arch, bronze mullions, a recessed wall with a strip of ceiling
    // light, and the row of small lamps on the desk under the window.
    float width=.28+.094*warm;
    float arch=cell.y+.92*cell.x*cell.x;
    float glass=slot(cell.x,width,px.x)*slot(arch,.282,px.y);
    float opening=slot(cell.x,.91*width,px.x)*slot(arch+.012,.245,px.y);
    float sill=slot(cell.y+.32,.024,px.y)*slot(cell.x,width+.035,px.x);
    float grille=.88*slot(cell.x,.022,px.x)+.55*slot(cell.y-.102,.019,px.y);
    float lamp=slot(cell.y-.154,.047,px.y)*slot(cell.x,.20,px.x);
    float room=.17+.48*smoothstep(-.18,.22,cell.y)+.92*lamp;
    vec3 tint=mix(vec3(.083,.87,1.36),vec3(4.46,1.46,.23),smoothstep(.28,.55,warm));
    // A deeper inner wall, blinds and silhouettes in some occupied rooms.
    float back=slot(cell.x+.133*sin(row+bay),.094,px.x)*slot(cell.y+.12,.145,px.y);
    room*=1.-.76*back*smoothstep(.26,.66,power);
    float view=smoothstep(.04,.65,face), lit=.055+.98*power;
    vec3 bulbs=vec3(.35,.81,.84)*slot(cell.y+.153,.035,px.y)*slot(abs(cell.x)-.14,.07,px.x);
    vec3 wall=(opening*room*(1.-clamp(grille,0.,1.))+.13*(glass-opening)+.28*sill)*tint;
    float lost=smoothstep(.23,.81,max(px.x,px.y));
    return view*mix((wall+bulbs)*lit,mix(vec3(.039,.112,.16),vec3(.283,.146,.042),house),lost);
  }
`;

// The pressure housing is smoky glass under a cage of overlapping plates.
// Reduce the fluting to its average before a ridge is smaller than a pixel.
const industrial = `
  float ribs(float phase,float px) {
    return .5+.5*cos(phase)*(1.-smoothstep(1.1,3.4,px));
  }
  // The darker face of a pressure cell reveals a bundle of luminous
  // strands. Longitude follows the brass ribs. Filter even at the poles,
  // where both the bundles and the inlaid glass shrink below one pixel.
  vec3 cellLight(vec3 p,vec3 pixel,float front,vec3 reflected) {
    float r=max(length(p.xz),.05), h=clamp((p.y-72.)/17.83,-1.,1.);
    float u=atan(p.z,p.x)-.64*(1.+h);
    float width=length(pixel.xz)/r+.036*pixel.y;
    float per=.5+.5*cos(yardSeed*3.);
    float ripples=ribs(6.*u-max(0.,h)*1.4,width*6.);
    float web=ribs(36.*u+.32*sin(p.y*.97),width*36.)*ribs(12.*u+.42,width*12.);
    float spiral=ribs(18.*u-5.*h+.43*sin(9.*h),18.*width);
    float thread=pow(ribs(48.*u+.34*sin(p.y*1.7),48.*width),5.);
    float core=pow(front,5.)*(.59+.39*ripples)*(.24+.76*spiral);
    float flow=exp(-5.6*abs(h-.28+.15*cos(u*6.)));
    float trim=.24+.68*web+.47*thread;
    vec3 aqua=mix(vec3(.018,.24,.58),vec3(.012,.59,.52),per);
    vec3 glass=aqua*(.061+.14*trim+core*.91)+vec3(.022,.072,.145)*ripples;
    glass+=vec3(.093,1.04,.83)*trim*(.36*flow+.094*spiral);
    glass+=vec3(.25,.67,1.1)*pow(1.-front,3.3)*(.36+.61*ripples);
    // Soft, interrupted reflections of the neighbouring lights. The pale
    // strip of sky cuts across the darker flutes at an oblique angle.
    float sunward=max(0.,dot(reflected,normalize(vec3(-.53,.45,-.71))));
    float sky=pow(sunward,18.);
    float shine=ribs(12.*u+4.*h,width*12.);
    return glass+vec3(1.38,.68,.24)*sky*(.33+.76*shine);
  }
  vec3 storageLight(vec3 p,vec3 pixel,float front) {
    float r=ribs(.83*p.y+.42*p.z,.95*length(pixel));
    float pearl=ribs(4.18*p.x+1.56*p.z-.44*p.y,4.56*length(pixel));
    float sheath=.11+.24*pearl+.4*r*r;
    float core=.21+.58*pow(front,3.)+.38*pow(1.-front,3.);
    vec3 glass=mix(vec3(.026,.48,.82),vec3(.013,.82,.61),.5+.5*sin(yardSeed));
    return glass*core*sheath+vec3(.13,.63,.79)*pow(1.-front,4.);
  }
  vec3 harbourMetal(vec3 p,vec3 pixel,float rim,float glint,float grain) {
    float lip=abs(fract(.69*p.y)-.5);
    float edge=slot(lip,.044,.69*pixel.y);
    float tile=ribs(3.8*(p.x+p.z)+.4*p.y,5.4*length(pixel));
    float high=ribs(p.y*1.57,.9*length(pixel));
    vec3 cold=vec3(.036,.145,.183), gold=vec3(.67,.24,.039);
    float inlay=slot(lip,.011,.69*pixel.y);
    float verdigris=clamp(.37+grain,.03,1.);
    vec3 patina=mix(cold,gold,(.18+.42*tile)*(1.-verdigris))*(.09+.16*high+.39*rim);
    patina+=vec3(.73,.39,.11)*inlay*(.09+.34*tile);
    return patina+gold*(.19*edge*(.25+.75*tile)+.83*glint);
  }
`;

// Broad reflections of the yard lights run over the patina. The directional
// key, environment and absorption still come from the vessel's own ocean.
const surface = `
  vec3 pixel=fwidth(yard.xyz), eye=normalize(vViewPosition);
  float face=clamp(dot(normal,eye),0.,1.), rim=pow(1.-face,2.);
  vec3 mirror=transpose(mat3(viewMatrix))*reflect(-eye,normal);
  float glint=pow(max(0.,dot(mirror,normalize(vec3(-.33,.8,.44)))),12.);
  float relief=.49+.62*stuffWhat.b+.34*stuffWide;
  vec3 copper=vec3(.77,.37,.12), ice=vec3(.02,.34,.51);
  int kind=int(yard.w+.5);
  if(kind==${bronze} || kind==${shell}){
    float ledge=min(abs(yard.y-24.2),abs(yard.y-46.2));
    float spill=.32*exp(-.48*max(0.,ledge-2.2));
    vec3 shine=copper*(spill+.35*rim+.71*glint)+ice*(.18*rim+.20*max(mirror.y,0.));
    float sideLight=pow(max(0.,dot(mirror,normalize(vec3(.57,.73,-.32)))),9.);
    shine+=vec3(.82,.42,.16)*sideLight;
    totalEmissiveRadiance=relief*shine*(kind==${bronze}?1.:.24);
    if(kind==${shell}) {
      diffuseColor.rgb*=vec3(.1,.44,.6);
      totalEmissiveRadiance+=relief*harbourMetal(yard.xyz,pixel,rim,glint,1.16*(stuffWide-.5)-.64*(stuffWhat.b-.5))*.53;
    }
  } else {
    diffuseColor.rgb*=.25;
    metalnessFactor=.34;
    if(kind==${fibre}) totalEmissiveRadiance=vec3(.018,.32,.37)*relief*(.41+.59*face);
    if(kind==${amber}) totalEmissiveRadiance=vec3(3.1,1.16,.21)*(.39+.86*face);
    if(kind==${panes}) totalEmissiveRadiance=galleryLight(yard.xyz,pixel,face)*relief;
    if(kind==${nacre}){
      vec3 reflected=vec3(.38,.74,.85)*(glint+.37*rim*rim);
      totalEmissiveRadiance=(storageLight(yard.xyz,pixel,face)+reflected)*relief;
    }
    if(kind==${chamber}){
      metalnessFactor=.41;
      roughnessFactor=.16+.14*stuffWhat.r;
      totalEmissiveRadiance=cellLight(yard.xyz,pixel,face,mirror)*(.5+.48*relief);
    }
    if(kind==${blade}){
      float d=length(yard.xy), flute=ribs(2.64*d+yard.z,2.7*length(pixel));
      totalEmissiveRadiance=(vec3(.018,.26,.42)*(.16+.28*flute)
        +vec3(.28,.74,.87)*pow(1.-face,2.)+copper*glint)*relief;
    }
    if(kind==${current}) totalEmissiveRadiance=vec3(.032,.69,.94)*(.31+.76*face);
    if(kind==${grille}) totalEmissiveRadiance=harbourMetal(yard.xyz,pixel,rim,glint,1.16*(stuffWide-.5)-.64*(stuffWhat.b-.5))*relief;
    if(kind==${lantern}){
      float cuts=ribs(6.*yard.y,6.*pixel.y);
      float bars=ribs(5.*yard.x+1.5*yard.z,6.*length(pixel));
      totalEmissiveRadiance=vec3(2.26,.59,.102)*(.09+.63*face*face)*(.61+.56*cuts*bars)*relief;
    }
    if(kind==${foil}){
      float lip=ribs(9.*yard.y,9.*pixel.y);
      totalEmissiveRadiance=vec3(1.55,.58,.092)*(.22+.86*glint+.36*rim)*(.55+.55*lip)*relief;
    }
    if(kind==${opal}){
      float band=yard.y-${pivot}.;
      float focus=pow(face,5.)*exp(-.62*band*band);
      float layers=.66+.19*sin(4.*band+2.*yard.z)+.15*stuffWide;
      totalEmissiveRadiance=ice*(.22+rim)+vec3(.022,.33,.29)*layers*face
        +vec3(.66,1.71,1.37)*focus+vec3(.86,1.17,1.32)*glint;
    }
  }
  // Keep distant glazed floors visible beneath the sea's own absorption.
  float lamps=kind==${panes}||kind==${amber}||kind==${lantern}?1.:0.;
  float depth=smoothstep(90.,198.,length(vViewPosition));
  totalEmissiveRadiance*=mix(1.-.74*depth,1.+.50*depth,lamps);
  // The machine sits farther back than the landing galleries. Rivets
  // disappear before the pale beacons and turbine edges do.
  if(kind==${current}||kind==${blade}) totalEmissiveRadiance*=1.+3.2*depth;
  // Use the same ground plane for the towers, trains and spinning
  // machinery. The underside of a rotor is below its own local origin.
  #ifdef USE_FOG
    float footing=smoothstep(-14.,-.7,vWet.y-yardFloor);
    diffuseColor.rgb*=footing;
    totalEmissiveRadiance*=footing;
  #endif
`;

export function finish(body,rise,seabed) {
  return patched(body,'deep launch galleries',{
    uniforms:{yardRise:rise,yardFloor:{value:seabed}},
    declare:'centroid varying vec4 yard; varying float yardSeed;\n',
    vertexDeclare:'attribute float skin; attribute vec2 target; uniform float yardRise;\n',
    vertex:{beginnormal_vertex:`
      yardSeed=0.; yard=vec4(position,mod(skin,${moving}.));
      #ifdef USE_INSTANCING
        yardSeed=target.x==0. ? target.y : instanceMatrix[3].x;
        vec2 aim=skin>=${moving}. ? normalize(target+vec2(0.,yardRise)) : vec2(0.,1.);
        mat2 tilt=mat2(aim.y,aim.x,-aim.x,aim.y);
        if(skin>=${moving}.) objectNormal.xy=tilt*objectNormal.xy;
      #endif`,begin_vertex:`
      #ifdef USE_INSTANCING
        vec2 hub=vec2(0.,${pivot}.);
        if(skin>=${moving}.) transformed.xy=hub+tilt*(position.xy-hub);
      #endif`,worldpos_vertex:`
      #ifdef USE_INSTANCING
        // The standard bronze varies its grain with instance position.
        // Keep the same grain attached to each moving tug on every frame.
        if(target.x==0.) vStuffAt=position*length(instanceMatrix[0].xyz)+target.y;
      #endif`},
    fragmentDeclare:'uniform float yardFloor;\n'+windows+industrial,fragment:{emissivemap_fragment:surface},
  });
}
