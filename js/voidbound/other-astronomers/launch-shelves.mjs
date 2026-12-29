// In the distance the builders follow the contour of two rising reefs.
// Keep their lights well behind the tide works. Each district is one
// indexed drawing, including the express lanes running between its spires.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { optics, water } from './water-optics.mjs';
import { coast, inShot } from './launch-channel.mjs';

const turn=2*Math.PI;
const cliff=0, apartments=1, crown=2, transit=3, beacon=4, truss=5;

// Both the rooms and the lights on the rails get smaller than a pixel at
// the start of the shot. Filter them over that footprint before the bloom.
const vertexShader=/* glsl */`
  attribute vec2 surface;
  varying vec2 kind, place;
  varying vec3 world, facing;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    facing=mat3(modelMatrix)*normal;
    kind=surface;
    place=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const fragmentShader=/* glsl */`
  ${optics}
  uniform float seconds;
  varying vec2 kind, place;
  varying vec3 world, facing;

  float slot(float x,float extent,float width) {
    float u=abs(fract(x)-.5);
    float cover=clamp((extent-u)/max(width,.005)+.5,0.,1.);
    return mix(cover,2.*extent,smoothstep(.33,1.11,width));
  }
  float lit(vec2 cell) {
    vec3 v=fract(cell.xyx*vec3(.1171,.1592,.1963));
    v+=dot(v,v.zyx+24.72);
    return fract((v.x+v.y)*v.z);
  }
  void main(){
    vec3 path=world-cameraPosition;
    float range=length(path);
    vec3 ray=path/range, n=normalize(facing);
    vec2 wide=fwidth(place);
    float height=smoothstep(-171.,-46.,world.y);
    float crest=pow(1.-abs(clamp(dot(ray,n),-1.,1.)),2.);
    float daylight=.22+.78*max(0.,dot(n,normalize(vec3(-.8,.65,-.62))));
    vec3 brass=vec3(1.,.42,.115), lagoon=vec3(.032,.63,1.);
    vec3 windows=mix(brass,lagoon,kind.y);
    vec3 surface=vec3(.016,.082,.177)*(.21+.79*daylight)*(.23+height)+vec3(.10,.145,.21)*crest;
    vec3 mirror=reflect(ray,n);
    float shine=pow(max(0.,dot(mirror,normalize(vec3(-.4,.25,-.76)))),18.);
    float jade=pow(max(0.,dot(mirror,normalize(vec3(.62,.27,-.39)))),9.);
    float grain=lit(floor(2.2*place))-.5;
    float near=1.-smoothstep(.28,.85,max(wide.x,wide.y));
    surface+=(brass*shine*.28+lagoon*jade*.13)*height;
    surface*=1.+.17*grain*near;
    vec3 glow=vec3(0.);
    int material=int(kind.x+.5);
    if(material==${apartments}){
      // Arched gallery windows set back behind patinated brass ribs.
      vec2 cell=fract(place)-.5;
      float arch=.137*pow(clamp((cell.y-.106)*5.,0.,1.),2.)*near;
      float u=slot(place.x,.315-arch,wide.x), v=slot(place.y,.306,wide.y);
      float sash=slot(place.x,.028,wide.x)+slot(place.y-.11,.020,wide.y);
      float rib=slot(place.x+.5,.053,wide.x);
      float rooms=u*v*(1.-.57*min(1.,sash));
      float address=lit(floor(place)+floor(kind.y*57.));
      float occupied=mix(.54,smoothstep(.14,.91,address),near);
      float belt=slot((place.y+.5)/5.,.026,wide.y*.2);
      vec3 lamp=mix(windows,vec3(1.,.88,.52),.23*occupied);
      float eave=slot(place.y+.39,.035,wide.y);
      surface*=1.-.68*eave;
      surface+=brass*daylight*(.084+.23*shine)*rib;
      glow=lamp*rooms*(.028+occupied*1.07)*(1.+.52*cell.y*near)+mix(lagoon,brass,kind.y)*belt*.25;
    }else if(material==${crown}){
      float rib=slot(place.x,.075,wide.x);
      float lens=sin(3.14159*place.y);
      float shade=.23+.46*lens+.31*daylight;
      float flutes=slot(place.y*16.,.096,wide.y*16.);
      surface+=brass*rib*(.11+.19*daylight);
      glow=mix(lagoon,windows,.51)*shade*(.32+.48*crest+.15*jade)*(1.-.83*rib)*(1.-.39*flutes);
      glow+=brass*.59*slot(place.y*3.,.019,wide.y*3.);
    }else if(material==${transit}){
      // The lead light and four full cars run in opposite directions
      // on the two tiers. The track itself remains much darker.
      float route=place.x-(kind.y-.5)*seconds*35.;
      float d=mod(route,93.)-6.;
      float cars=1.-smoothstep(5.,6.,abs(d));
      float forward=mix(-1.,1.,kind.y);
      float engine=exp(-pow(abs(d-5.*forward),2.)*.63);
      float rail=slot(place.y*2.,.11,wide.y*2.);
      glow=lagoon*(.32*rail+.028)+windows*(cars*(.4+1.45*slot(route*.5,.39,wide.x*.5))+4.7*engine);
    }else if(material==${truss}){
      float lamps=slot(place.x,.088,wide.x);
      float edge=slot(place.y*2.,.092,wide.y*2.);
      float brace=slot(place.x*2.+place.y, .075, wide.x*2.+wide.y);
      glow=vec3(.14,.31,.38)*.33+windows*(.31*edge+.97*lamps)+brass*brace*.19;
    }else if(material==${beacon}){
      glow=windows*3.6;
    }else{
      float shelf=slot(place.y,.058,wide.y);
      float vents=slot(place.x,.28,wide.x);
      surface*=.51+.40*daylight;
      glow=mix(brass,lagoon,.67)*(.115*vents+.041)*shelf;
    }
    vec3 mist=between(water.surface-cameraPosition.y,ray,range);
    vec3 pass=exp(-range*mix(vec3(.0064,.0055,.0052),lampTakes(),.047));
    vec3 body=surface+glow*(.61+.65*height)*(1.+1.2*smoothstep(325.,565.,range));
    gl_FragColor=vec4(mist+body*pass*smoothstep(-172.,-142.,world.y),1.);
  }`;

function district(hand, random) {
  const positions=[], uv=[], finishes=[], index=[];
  // A strip may wrap round a tower, rise up a cliff or run along a viaduct.
  function strip(material,tint,columns,rows,point){
    const base=positions.length/3, stride=columns+1;
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++){
      const [x,y,z,u,v]=point(i/columns,j/rows);
      positions.push(x,y,z);
      uv.push(u,v);
      finishes.push(material,tint);
      if(i&&j){
        const k=base+j*stride+i;
        index.push(k-stride-1,k-1,k, k-stride-1,k,k-stride);
      }
    }
  }

  // Kilometres of dark channel separate the working port from these homes.
  // Express coordinates here in the same compressed view as the far shore.
  const far=inShot(coast);
  const reef=(x,layer)=>{
    const bend=hand*.8+.023*x+layer*.39;
    const height=5+Math.min(50,(x-43)*.183)+7*Math.sin(bend)+3*Math.sin(bend*2.84);
    const z=-far-13+Math.min(104,.00123*(x-143)**2)-layer*51+12*Math.sin(bend);
    return [hand*x,height+layer*10,z];
  };

  function spire([x,base,z],rise,r,tint){
    const drift=hand*r*(random()-.34), twist=random()*.12;
    const lantern=rise*(.19+.18*random()), top=base+rise-lantern;
    const rooms=Math.max(5,Math.round((rise-lantern+8)/2.45));
    const sections=Math.max(10,Math.round(r*3.3));
    function lathe(material,colour,levels,n,m){
      strip(material,colour,28,levels.length-1,(u,t)=>{
        const [h,width]=levels[Math.round(t*(levels.length-1))], a=turn*(u+twist*(h-base)/rise);
        return [x+drift*(h-base)/rise+width*r*Math.cos(a),h,z+width*r*Math.sin(a),n*u,m*(h-levels[0][0])/(levels.at(-1)[0]-levels[0][0])];
      });
    }
    lathe(apartments,tint,[[base-8,1.23],[base+2,.90],[top-.58*(top-base),.69],[top-.22*(top-base),.97],[top-1,1.02],[top,.78]],sections,rooms);
    const tip=top+lantern;
    // The hollow pressure domes of the port alternate with observatory
    // spindles and shorter lanterns hanging below open ribs.
    const profile=tint>.45
      ? [[0,.78],[.14,1.04],[.39,.93],[.74,.43],[1,.045]]
      : tint>.14
      ? [[0,.62],[.15,.9],[.48,1.18],[.62,1.15],[.82,.78],[1,.045]]
      : [[0,.88],[.24,.88],[.29,.61],[.38,.17],[1,.055]];
    lathe(crown,tint,profile.map(([h,r])=>[top+h*lantern,r]),8,1);
    if(r>4.7) lathe(beacon,tint,[[tip-.38,.032],[tip,.105],[tip+.58,.008]],1,1);
  }

  // The elevated line hangs inside an open pair of arches like the
  // brass mullions of the observatory, at the scale of a whole valley.
  function viaduct(start,end,rise,tier) {
    const point=(u,v,rail)=>{
      const x=start+(end-start)*u, [a,h,z]=reef(x,0);
      const opening=4*u*(1-u);
      const bed=h+6+tier+opening*5;
      return [a,bed+opening*rise*rail+v,z+18+7*opening];
    };
    const length=end-start;
    for(const [rail,skin] of [[0,transit],[.96,truss],[1,truss]]){
      strip(skin,hand>0?1:0,78,1,(u,v)=>{
        const [x,h,z]=point(u,2.14*v,rail);
        return [x,h,z,skin===transit?u*length:Math.round(length*.28)*u,v];
      });
    }
    const legs=Math.round(length/9);
    for(let i=1;i<legs;i++){
      strip(truss,.88,1,5,(u,v)=>{
        const s=(i+.18*(u-.5)+.43*v*v*(i<legs/2?1:-1))/legs;
        const [x,h,z]=point(s,1.5,v*.96);
        return [x,h,z,u*.21,v];
      });
    }
  }
  if(hand>0){
    viaduct(91,228,62,11);
    viaduct(227,382,54,11);
  }else{
    viaduct(69,166,37,2);
    viaduct(165,329,75,2);
  }
  for(let layer=0;layer<3;layer++){
    const begin=49+layer*17, span=430;
    strip(cliff,.5,185,11,(u,v)=>{
      const x=begin+u*span, [a,h,z]=reef(x,layer);
      const cut=3*Math.sin(.172*x+v*7)+1.72*Math.sin(.47*x-4*v);
      return [a,-23+(23+h)*v+cut,z+9+10*(1-v)+cut,x*.32,v*8+.53*Math.sin(.051*x)];
    });
    const count=layer===0?26:38;
    for(let i=0;i<count;i++){
      const x=begin+(i+.31+.41*random())*span/count;
      const site=reef(x,layer);
      site[2]+=8*(random()-.5);
      const ridge=Math.sin(x*.039-.43*hand+layer*1.6)**4;
      const group=Math.sin(x*.082+hand)**4;
      const peak=16+random()*23+23*ridge+28*group+layer*10;
      const rise=Math.min(153-site[1],peak*Math.min(1,.26+.0185*(x-46)));
      const r=(layer===0?3.6:2.3)+random()*2.4;
      spire(site,rise,r,random()**1.43);
    }
    for(let tier=0;tier<2;tier++){
      const handOfLine=(tier+layer+Number(hand===1))%2;
      strip(transit,handOfLine,196,1,(u,v)=>{
        const x=begin+u*span, [a,h,z]=reef(x,layer);
        const deck=h-3+tier*12.5+4*Math.sin(x*.04+tier)+1.67*v;
        return [a,deck,z+11+2*Math.sin(x*.036+tier),x+layer*32+hand*19,v];
      });
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('surface',new T.Float32BufferAttribute(finishes,2));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function reefDistricts(root) {
  const seconds={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{water:{value:water},seconds},
    vertexShader,fragmentShader,side:T.DoubleSide,
  });
  const random=sequence(7501);
  for(const hand of [-1,1]) root.add(new T.Mesh(district(hand,random),material));
  return time=>{seconds.value=time;};
}
