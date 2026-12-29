// The same lanterns that served as dwellings now shelter the launch watch.
// The upper galleries carry optical relays. The lower ones supply the combs.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { metalwork } from './listeners-metalwork.mjs';
import { patched } from './reef-surface.mjs';

const turn = 2*Math.PI, bearing = turn/12;
const shell = 0, bronze = 1, fibre = 2, amber = 3, panes = 4, opal = 5;
const moving = 10, pivot = 58;
const radial = (angle,r,y) => [r*Math.cos(angle),y,r*Math.sin(angle)];

// Metres along and behind the two banks, height and width relative to the
// mould, then the level of the hull each instrument follows.
const banks = [
  [[-73,15,1,1,40],[-52,-13,.82,.72,-9],[-66,-45,.66,.94,36],
    [-103,-74,.87,.89,-29],[-108,-29,.54,.84,13],[-132,-47,.88,1.18,7],[-78,-102,.59,.74,-33]],
  [[57,6,1.05,1.04,11],[44,-24,.73,.76,42],[70,-52,.83,1,-26],
    [94,-78,.65,.83,33],[92,-25,.55,.75,-23],[122,-60,.91,1.16,20],[71,-106,.56,.69,6]],
];

// Filter the lights in the local frame of each gallery. At grazing angles
// individual rooms merge into a ribbon with the same mean brightness.
const windows = `
  float slot(float x,float halfWidth,float px){
    return clamp(.5+(halfWidth-abs(x))/max(.01,px),0.,1.);
  }
  vec3 galleryLight(vec3 p,vec3 pixel,float face) {
    float u=atan(p.z,p.x)*6.366198, v=p.y/2.2;
    vec2 px=vec2(6.366198*length(pixel.xz)/length(p.xz),pixel.y/2.2);
    vec2 cell=fract(vec2(u,v))-.5;
    float bay=floor(u), row=floor(v);
    float power=.5+.5*sin(bay*2.042035+row*2.7+yardSeed);
    float warm=.5+.5*cos(bay*.785398+row);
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
    vec3 tint=mix(vec3(.21,.76,.89),vec3(4.39,1.63,.38),smoothstep(.08,.36,warm));
    float view=smoothstep(.04,.65,face), lit=.055+.98*power;
    vec3 bulbs=vec3(.35,.81,.84)*slot(cell.y+.153,.035,px.y)*slot(abs(cell.x)-.14,.07,px.x);
    vec3 wall=(opening*room*(1.-clamp(grille,0.,1.))+.13*(glass-opening)+.28*sill)*tint;
    float lost=smoothstep(.23,.81,max(px.x,px.y));
    return view*mix((wall+bulbs)*lit,vec3(.294,.133,.058),lost);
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
    vec3 shine=copper*(spill+.25*rim+.37*glint)+ice*(.16*rim+.18*max(mirror.y,0.));
    totalEmissiveRadiance=relief*shine*(kind==${bronze}?1.:.24);
    if(kind==${shell}) diffuseColor.rgb*=vec3(.1,.44,.6);
  } else {
    diffuseColor.rgb*=.25;
    metalnessFactor=.34;
    if(kind==${fibre}) totalEmissiveRadiance=vec3(.018,.32,.37)*relief*(.41+.59*face);
    if(kind==${amber}) totalEmissiveRadiance=vec3(3.1,1.16,.21)*(.39+.86*face);
    if(kind==${panes}) totalEmissiveRadiance=galleryLight(yard.xyz,pixel,face)*relief;
    if(kind==${opal}){
      float band=yard.y-${pivot}.;
      float focus=pow(face,5.)*exp(-.62*band*band);
      float layers=.66+.19*sin(4.*band+2.*yard.z)+.15*stuffWide;
      totalEmissiveRadiance=ice*(.22+rim)+vec3(.022,.33,.29)*layers*face
        +vec3(.66,1.71,1.37)*focus+vec3(.86,1.17,1.32)*glint;
    }
  }
  totalEmissiveRadiance*=1.-.74*smoothstep(95.,202.,length(vViewPosition));
`;

function finish(body,rise) {
  return patched(body,'deep launch galleries',{
    uniforms:{yardRise:rise},
    declare:'centroid varying vec4 yard; varying float yardSeed;\n',
    vertexDeclare:'attribute float skin; attribute vec2 target; uniform float yardRise;\n',
    vertex:{beginnormal_vertex:`
      yardSeed=0.; yard=vec4(position,mod(skin,${moving}.));
      #ifdef USE_INSTANCING
        yardSeed=instanceMatrix[3].x;
        vec2 aim=normalize(target+vec2(0.,yardRise));
        mat2 tilt=mat2(aim.y,aim.x,-aim.x,aim.y);
        if(skin>=${moving}.) objectNormal.xy=tilt*objectNormal.xy;
      #endif`,begin_vertex:`
      #ifdef USE_INSTANCING
        vec2 hub=vec2(0.,${pivot}.);
        if(skin>=${moving}.) transformed.xy=hub+tilt*(position.xy-hub);
      #endif`},
    fragmentDeclare:windows,fragment:{emissivemap_fragment:surface},
  });
}

function lookoutDecks(kit,cast,{sides,near}) {
  for(const [h,r] of [[22,5.25],[44,6.6]]){
    cast(bronze,[[h-3,2.8],[h-1,r*.9],[h-.55,r*1.07],[h,r*1.07],[h+.16,r*.89]]);
    cast(panes,[[h,r*.95],[h+2.2,r],[h+4.4,r*.97]]);
    cast(bronze,[[h+4.23,r*.86],[h+4.42,r*1.09],[h+5,r*1.05],[h+6.85,r*.46]]);
    kit.strand(fibre,.16,sides,5,t=>radial(turn*t,r*1.067,h-.25),true);
    kit.strand(bronze,.13,sides,5,t=>radial(turn*t,r*1.051,h+2.22),true);
    for(let j=0;j<8;j++) {
      const angle=turn*(j+.5)/8;
      kit.strand(bronze,.20,5,5,t=>radial(angle,r*(1.03+.045*Math.sin(t*Math.PI)),h-.46+5*t));
      if(near) for(const hand of [-1,1]) {
        kit.strand(bronze,.105,6,5,t=>radial(angle+hand*t*t*.39,r*(1.045+.03*Math.sin(t*Math.PI)),h+2.1+t*2.47));
      }
    }
  }
}

function station(near) {
  const kit=metalwork(), sides=near?40:24;
  function cast(skin,profile) {
    const n=profile.length-1, at=t=>profile[Math.round(n*t)];
    kit.strand(skin,t=>at(t)[1],n,sides,t=>[0,at(t)[0],0]);
  }
  cast(shell,[[-7,8],[1,7.5],[6,4.6],[15,3.1],[21,4.3],[26,4.3],
    [31,2.4],[37,2.2],[43,3.7],[47,4.4],[50,3.9],[52,2.5],[53,.05]]);
  lookoutDecks(kit,cast,{sides,near});
  for(let j=0;j<6;j++) {
    // Bring each fibre out of the roof casting above the windows.
    const trace=(t,r)=>radial(j*turn/6+.35*t,r+5.1-2.05*Math.sin(t*Math.PI),26.6+16.4*t);
    kit.strand(bronze,.46,10,6,t=>trace(t,0));
    kit.strand(fibre,.16,10,5,t=>trace(t,.41));
    kit.strand(bronze,.51,10,6,t=>radial(j*turn/6-.22*t,6.8-3.3*Math.sin(2.46*t),2+19*t));
  }
  opticalHead(kit,near);
  return kit.geometry();
}

// Two nested bearings carry a glass eye above the lookout deck, sheltered
// by two swept horns. Each horn has a dark brass spine and a fine glass vein.
function opticalHead(kit,near) {
  const steps=near?36:20;
  for(const side of [-1,1]){
    const horn=(t,dr)=>[side*(4.4+2.8*Math.sin(4.5*t)-.63*t+dr),49+21*t,t*1.9];
    kit.strand(bronze,t=>.87-.74*t,steps,7,t=>horn(t,0));
    kit.strand(fibre,t=>.21-.10*t,steps,5,t=>horn(t,-.83+.72*t));
    kit.lens(amber,horn(1,0),[.21,.41,.21],8,4);
    kit.strand(bronze,.31,5,6,t=>[side*(4.5+2.4*t),pivot,t*.8]);
  }
  kit.hoop(bronze,[0,pivot,0],4.81,.39,steps,7);
  kit.hoop(fibre,[0,pivot,.22],4.52,.14,steps,5);
  for(const side of [-1,1]) kit.lens(amber,[side*4.81,pivot,.35],[.39,.39,.33],10,5);
  iris(kit,steps);
}

function iris(kit,steps){
  kit.lens(moving+opal,[0,pivot,0],[1.48,3.64,1.48],steps,steps/2);
  for(const side of [-1,1]){
    kit.strand(moving+bronze,.31,2,6,t=>[0,pivot+side*(3.21+t*1.65),0]);
    kit.lens(moving+bronze,[0,pivot+side*3.54,0],[.75,.61,.75],10,6);
    kit.strand(moving+bronze,.15,steps/2,6,t=>{
      const a=t*Math.PI, twist=.94*Math.cos(a), r=1.54*Math.sin(a)*side;
      return [r*Math.sin(twist),pivot-3.65*Math.cos(a),r*Math.cos(twist)];
    });
    kit.strand(moving+bronze,.12,steps/2,5,t=>[side*2.27*Math.sin(t*Math.PI),pivot-4.05*Math.cos(t*Math.PI),0]);
  }
}

function stations(places,near,{material,ground}) {
  const towers=new T.InstancedMesh(station(near),material,places.length);
  const targets=[];
  places.forEach(([x,z,height,width,level],i)=>{
    // Keep the gimbal's plane through the vessel axis. Compensate for
    // nonuniform casting scale before turning the eye towards its target.
    const matrix=new T.Matrix4().makeRotationY(-Math.atan(z/x));
    targets.push(Math.sign(x)*Math.hypot(x,z)*height/width,level-ground-pivot*height);
    matrix.scale(new T.Vector3(width,height,width)).setPosition(x,0,z);
    towers.setMatrixAt(i,matrix);
  });
  towers.geometry.setAttribute('target',new T.InstancedBufferAttribute(new Float32Array(targets),2));
  return towers;
}

// The feeds hang from insulated collars. The coloured strands ride on the
// upper surface of the cable and meet the gallery and the comb at its ends.
function conduit(kit,a,b,sag) {
  const arc=(t,rise=0)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*sag*t*(1-t)+rise,a[2]+(b[2]-a[2])*t];
  kit.strand(shell,.59,22,7,t=>arc(t));
  kit.strand(fibre,.17,22,5,t=>arc(t,.53));
  for(let i=1;i<10;i++){
    kit.lens(bronze,arc(i/10),[.85,.85,.85],8,4);
    if(i%3===2) kit.lens(amber,arc(i/10,.81),[.23,.30,.23],8,4);
  }
}

/** Stand the monitoring stations on the same ground as the launch cradle.
 * Comb bearings use the original model's axes, before the yard turns. */
export function launchYard({ground,comb},angles,body) {
  const yard=new T.Group(), kit=metalwork(), rise={value:0}, material=finish(body,rise);
  yard.position.y=ground;
  yard.rotation.y=bearing;
  yard.add(stations(banks.flatMap(bank=>bank.slice(0,2)),true,{material,ground}),
    stations(banks.flatMap(bank=>bank.slice(2)),false,{material,ground}));
  const deck=([x,z,height],level)=>[x,level*height,z];
  banks.forEach((bank,i)=>{
    const contact=radial(angles[i]+bearing,comb.radius+comb.deep+.25,comb.top-1.6-ground);
    conduit(kit,deck(bank[0],21.6),contact,5);
    for(const [a,b,level,sag] of [[0,1,43.6,7],[1,2,21.6,4],[2,3,43.6,6],[2,6,21.6,4],[3,4,21.6,4],[4,5,43.6,6]]){
      conduit(kit,deck(bank[a],level),deck(bank[b],level),sag);
    }
  });
  yard.add(new T.Mesh(kit.geometry(),material));
  return {root:yard,track(y){rise.value=y;}};
}
