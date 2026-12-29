// The city uses the bronze of the lantern, wet on the seaward side and
// rubbed bright where galleries meet the buttresses. The council's lamp,
// two harbour lights and open water are its broad sources of light.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { optics, water } from './water-optics.mjs';
import { film } from './light-fineness.mjs';
import { tower, gallery, lantern, route, cabin } from './gathering-windows.mjs';
import { landings, shells } from './gathering-towers.mjs';

const passing=/* glsl */`
  varying vec3 world, outward;
  varying vec2 castUV, barrel;
  varying vec4 panel, casting;
`;

// The night council is drawn at the origin. On the way to the port the
// same districts stand on separate shelves, facing the shipping channel.
const project = /* glsl */`
    #ifdef HARBOUR
      world=(modelMatrix*vec4(world,1.)).xyz;
      outward=transpose(mat3(viewMatrix))*normalMatrix*outward;
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);`;

// The footprint gives the centre at the seabed. The upper decks bend
// sideways with the current, so each normal also follows that bend.
const houseVertex=/* glsl */`
  ${passing}
  attribute vec4 foot, shape;
  void main(){
    float h=position.y, radius=shape.x, rise=foot.z-foot.w;
    vec2 turn=vec2(cos(shape.z),sin(shape.z));
    mat2 rotation=mat2(turn,vec2(-turn.y,turn.x));
    barrel=rotation*position.xz;
    vec2 p=foot.xy+vec2(shape.y*h*h,0.)+radius*barrel;
    world=vec3(p.x,foot.w+rise*h,p.y);
    vec2 n=rotation*normal.xz;
    outward=vec3(n.x,(normal.y*radius-2.*n.x*shape.y*h)/rise,n.y);
    float address=floor(shape.z*63.);
    panel=vec4(uv.x,h,h*rise,uv.y);
    casting=vec4(radius,shape.w,address,length(position.xz));
    // An integer number of tiles closes the seam at the back of a casting.
    castUV=vec2(uv.x*max(1.,floor(3.927*radius+.5)),h*rise*.625)+address*vec2(.127,.171);
    ${project}
  }`;

const routeVertex=/* glsl */`
  ${passing}
  attribute vec4 start, bend, end, side, trim;
  void main(){
    float t=position.x;
    vec4 a=mix(start,bend,t), b=mix(bend,end,t), p=mix(a,b,t);
    vec3 way=normalize(b.xyz-a.xyz);
    vec3 radial=side.xyz*position.y+cross(side.xyz,way)*position.z;
    float gauge=normal.x+normal.z*side.w;
    gauge*=1.-.92*step(.001,side.w)*smoothstep(.966,1.,t);
    float radius=p.w*gauge;
    float slope=(2.*(b.w-a.w)*gauge+p.w*(normal.y+uv.y*side.w))/max(.001,2.*distance(a.xyz,b.xyz));
    outward=radial-way*slope;
    world=p.xyz+radius*radial;
    panel=vec4(uv.x,t,t*trim.x,trim.y-side.w);
    casting=vec4(radius,trim.z,trim.w,normal.x);
    barrel=vec2(0.);
    castUV=vec2(uv.x,panel.z*.625)+trim.w*vec2(.071,.031);
    ${project}
  }`;

const carriageVertex=/* glsl */`
  ${passing}
  attribute vec4 start, bend, end, ride, arc, arcEnd;
  uniform float seconds;
  // Invert travelled distance on eight equal-length sections. Match the
  // speeds at the joins so the carriages keep their pitch through a bend.
  float derivative(float t){
    return .0625*arcEnd.w/length(mix(bend.xyz-start.xyz,end.xyz-bend.xyz,t));
  }
  float parameter(float u){
    float section=min(7.,floor(8.*u)), f=u*8.-section;
    vec4 lo=u<.5?vec4(0.,arc.xyz):vec4(arc.w,arcEnd.xyz);
    vec4 hi=u<.5?arc:vec4(arcEnd.xyz,1.);
    int i=int(mod(section,4.));
    float slope=mix(derivative(lo[i]),-derivative(hi[i]),f);
    return mix(lo[i],hi[i],smoothstep(0.,1.,f))+f*(1.-f)*slope;
  }
  void main(){
    float centre=ride.x+ride.y*seconds;
    float t=parameter(clamp(centre+(position.x-.5)*ride.z,0.,1.));
    vec4 a=mix(start,bend,t), b=mix(bend,end,t), p=mix(a,b,t);
    vec3 way=normalize(b.xyz-a.xyz);
    vec3 side=normalize(vec3(way.z,0.,-way.x)), down=cross(side,way);
    // Follow the rail around a bend with the car hanging below the stays.
    // At a terminus the whole car disappears inside the landing.
    float dock=smoothstep(0.,.02,min(t,1.-t));
    world=p.xyz+down*(p.w+.355)+dock*.292*(side*position.y+down*position.z);
    outward=normal.y*side+normal.z*down+way*(normal.x*.292/(arcEnd.w*ride.z));
    float head=.5+(position.x-.5)*sign(ride.y);
    panel=vec4(head,-normal.z,ride.w,uv.y);
    barrel=vec2(0.);
    casting=vec4(.292,.75,0.,1.);
    castUV=vec2(uv.x,position.x);
    ${project}
  }`;

const evening=/* glsl */`
  ${passing}
  uniform sampler2D toneMap;
  #ifdef CLOSE
    uniform sampler2D reliefMap;
  #endif
  uniform vec3 west,east,cold,copper,levels;

  // An address stays the same throughout a camera move. Thresholding
  // an interpolated float directly made whole floors blink in and out.
  float address(){return floor(casting.z+.5);}
  float noiseOf(vec2 cell){
    vec3 q=fract(cell.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
  // Integrate a slot over the footprint of the pixel. For a repeating
  // grille, fall back to the average transmission below one pixel.
  float slit(float x,float width,float pixel){
    float halfPixel=max(.00005,.5*pixel);
    float near=max(-width,x-halfPixel), far=min(width,x+halfPixel);
    return clamp((far-near)/(.00001+2.*halfPixel),0.,1.);
  }
  float grille(float u,float width,float pixel){
    return mix(slit(fract(u)-.5,width,pixel),2.*width,smoothstep(.46,1.,pixel));
  }

  // A broad highlight is the reflection of a whole bank of lights. Only
  // polished corners resolve the sharper centre of the reflection.
  vec3 bank(vec3 delta,vec3 power,vec3 n,vec3 reflected,float polish){
    float d2=dot(delta,delta);
    vec3 ray=delta*inversesqrt(max(d2,.001));
    float facing=max(0.,dot(n,ray)), glint=max(dot(ray,reflected),0.);
    float wide=glint*glint*glint*glint;
    float sheen=pow(glint,7.+45.*polish*polish);
    return power*(facing/(d2+144.))*(.024+.076*wide+.267*polish*sheen);
  }

  vec3 seaBronze(vec3 view,vec3 n,vec3 patina,float edge,float tint){
    float oxide=smoothstep(.07,.92,patina.g)*(1.-edge);
    float polish=clamp(.51+.45*edge-.32*patina.r+.27*patina.b-.19*oxide,.16,.94);
    vec3 alloy=mix(vec3(.49,.292,.146),vec3(.112,.248,.352),.15+.76*tint);
    alloy=mix(alloy,vec3(.087,.246,.229),oxide);
    alloy=mix(alloy,vec3(.78,.49,.189),edge*(.89-.44*tint));
    alloy*=.70+.69*polish;
    float rim=1.-clamp(dot(n,view),0.,1.);
    vec3 coat=mix(alloy,vec3(.74,.86,.97),rim*rim*rim*.75);
    vec3 r=reflect(-view,n);
    float sky=smoothstep(-.71,.9,r.y);
    vec3 sea=mix(vec3(.004,.009,.025),vec3(.062,.172,.344),sky);
    // Last light from the open water falls across the left edge. The
    // blue and copper banks in front use the same positions as the wings.
    vec3 away=normalize(vec3(-.52,.67,-.53));
    float back=max(0.,dot(n,away));
    float flare=pow(max(dot(r,away),0.),6.+21.*polish);
    sea+=vec3(.076,.27,.49)*(back*.55+flare);
    // Above the shelter of the houses the shafts also catch the broad
    // cool opening to the west. The last warm light lies lower in the east.
    float high=smoothstep(1.,31.,world.y);
    float bright=pow(max(0.,dot(r,normalize(vec3(-.77,.32,.53)))),4.+14.*polish);
    float sunset=pow(max(0.,dot(r,normalize(vec3(.85,.20,.37)))),4.+8.*polish);
    sea+=(.14+.86*high)*(vec3(.25,.51,.82)*bright+vec3(.61,.31,.15)*sunset);
    vec3 shore=bank(west-world,cold,n,r,polish)+bank(east-world,copper,n,r,polish);
    float shade=1.-smoothstep(.32,.68,abs(world.y)/max(length(world),.001));
    shore+=bank(-world,vec3(1448.,740.,198.),n,r,polish)*shade;
    return coat*(shore+sea*(.19+.59*polish))+.23*alloy*vec3(.009,.036,.054);
  }
`;

function finish(interior){
  return /* glsl */`
    ${evening}
    #ifdef HARBOUR
      ${optics}
    #endif
    void main(){
      vec3 eye=cameraPosition-world;
      float d=length(eye);
      vec3 view=eye/d, n=normalize(outward);
      vec3 right=vec3(-n.z,0.,n.x)*inversesqrt(max(.000001,dot(n.xz,n.xz)));
      vec3 up=cross(right,n);
      vec3 patina=texture2D(toneMap,castUV).rgb;
      #ifdef CLOSE
        vec2 hammer=texture2D(reliefMap,castUV).xy-.5;
        n=normalize(n+1.75*(hammer.x*right+hammer.y*up));
      #endif
      float front=clamp(dot(n,view),0.,1.);
      float tint=casting.y;
      vec3 amber=vec3(1.,.464,.135), ice=vec3(.09,.57,1.);
      vec3 light=mix(amber,ice,tint);
      float access=1., rubbed=0.;
      vec3 glow=vec3(0.);
      {
        ${interior}
      }
      vec3 metal=seaBronze(view,n,patina,clamp(rubbed,0.,1.),tint);
      #ifdef HARBOUR
        vec3 mist=between(water.surface-cameraPosition.y,-view,d);
        vec3 transmittance=exp(-mix(water.clear,lampTakes(),.87)*d);
        float above=smoothstep(-171.,-132.,world.y);
        gl_FragColor=vec4(mist+above*transmittance*(metal*access*2.6+glow*3.25),1.);
      #else
      // The most distant lights merge with the blue water below them.
      // Keep the falloff continuous across the six rows of houses.
      vec3 pass=exp(-vec3(.019,.015,.0135)*max(0.,d-42.));
      float high=smoothstep(-.24,.46,world.y/d);
      vec3 horizon=mix(vec3(.001,.009,.032),vec3(.014,.046,.115),high);
      vec3 water=horizon*(1.-pass)*.91;
      gl_FragColor=vec4(water+(metal*access+glow*.72)*pass,1.);
      #endif
    }`;
}

export function cityMetal(banks,{harbour=false}={}){
  const [left,right]=banks.children;
  const intensity=lamp=>lamp.color.clone().multiplyScalar(lamp.intensity);
  const uniforms={
    ...(harbour && {water:{value:water}}),
    west:{value:left.position},east:{value:right.position},
    cold:{value:intensity(left)},copper:{value:intensity(right)},
    toneMap:{value:null},reliefMap:{value:null},
  };
  const maps={repeat:1/1.6};
  const ready=Promise.all([picture('lantern-metal-tone',maps),picture('lantern-metal-relief',maps)])
    .then(([tone,relief])=>{uniforms.toneMap.value=tone;uniforms.reliefMap.value=relief;});
  function material(interior,vertexShader=houseVertex,local={}){
    return new T.ShaderMaterial({
      uniforms:{...uniforms,...local},defines:{...(film.ultra && {CLOSE:1}),...(harbour && {HARBOUR:1})},
      vertexShader,fragmentShader:finish(interior),
    });
  }
  return {
    ready,tower:shells.map(profile=>material(tower,houseVertex,{
      levels:{value:new T.Vector3(...landings(profile).map(([h])=>h))},
    })),
    gallery:material(gallery),
    lantern:material(lantern),route:material(route,routeVertex),
    train:material(cabin,carriageVertex,{seconds:{value:0}}),
  };
}
