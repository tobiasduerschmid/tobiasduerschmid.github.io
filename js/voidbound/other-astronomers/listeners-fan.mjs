// The receiver of the Listeners. The builders see with their wings, and this is the greatest wing that they ever grew: twenty-six rays on one
// joint, a web of skin between them, along every ray a row of small domes of glass that feel light. It is hollow towards the stars.
// The rays unfold in the vertex shader, so one ray and one strip of web are enough for the whole fan.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {model,picture} from './assets.mjs';
import {ease} from './sea.mjs';
import {medium} from './listeners-sea.mjs';
import {inGlass} from './recording-mirror.mjs';

const rays=26, gaps=rays-1, widest=84*Math.PI/180, pinRadius=1.36;
export const lampGold=new T.Color(1,.56,.20);
const rayScale=share=>.735+.265*Math.cos(Math.PI*share)**.8;

/** Half the distance between the outermost tips above water while the open fan rises. */
export function emergingSpan(hub){
  const rim=share=>pinRadius+11*rayScale(share);
  if(hub<=-rim(0)) return 0;
  let inner=0, outer=.5;
  for(let step=0;step<12;step++){
    const share=(inner+outer)*.5;
    if(hub+rim(share)*Math.cos(2*widest*share)>0) inner=share;
    else outer=share;
  }
  return rim(inner)*Math.sin(2*widest*inner);
}

const unfolding=`
  uniform vec3 hub;
  uniform vec3 pinOf[${rays}], wayOf[${rays}], bowOf[${rays}];
  uniform vec2 sizeOf[${rays}];   // length against the longest ray, and how far the water bends it back
  uniform float lampOf[${rays}];
  uniform float hollow;           // metres by which the tips stand in front of the joint
  uniform float flip;             // 1 for the mirror image in the water
  vec3 acrossOf(vec3 way){return normalize(vec3(way.y,-way.x,0.));}
  vec3 onRay(int i,float r){
    float t=r/11.;
    return pinOf[i]+wayOf[i]*r*sizeOf[i].x+bowOf[i]*4.*t*(1.-t)+acrossOf(wayOf[i])*sizeOf[i].y*t*t+vec3(0.,0.,hollow*t*t);
  }
  vec3 lampAt(int i){return onRay(i,11.);}
  vec4 inPicture(vec3 world){
    float level=-dot(world.xz,world.xz)/84000.;
    if(flip>.5) world.y=2.*level-world.y;
    return projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const throughLens=`
  uniform float flip;
  vec3 eyeOf(){return vec3(cameraPosition.x,cameraPosition.y*(1.-2.*flip),cameraPosition.z);}
  vec3 developed(vec3 light,vec3 world){
    // Only the part of the fan on the viewer's side can be reflected.
    // Flattening the rest into the surface would put lit tips on the seam.
    if(flip>.5&&(world.y-levelAt(world.xz))*cameraPosition.y<0.) discard;
    vec3 way=world-eyeOf();
    float far=length(way);
    if(flip<.5&&underWater()) return throughWater(light,way/far,far);
    return light;
  }`;

const bronzeShader=`
  ${medium}
  ${throughLens}
  uniform sampler2D worn;
  uniform vec3 lampLight;
  uniform float hubLight, crust, wet;
  varying vec3 at, facing, toLampA, toLampB, toLampC, fromHub;
  varying vec3 lampsOn;
  varying vec2 sheet;
  #ifdef STANDING
    varying vec3 rest, restNormal; varying vec2 shade;
    vec3 skinOf(float size){
      vec3 w=pow(abs(restNormal),vec3(5.)); w/=w.x+w.y+w.z;
      return w.x*texture2D(worn,rest.zy*size).rgb+w.y*texture2D(worn,rest.xz*size).rgb+w.z*texture2D(worn,rest.xy*size).rgb;
    }
  #endif
  float lobe(float nh,float a){float q=nh*nh*(a*a-1.)+1.;return a*a/(3.1416*q*q);}
  vec3 lamp(vec3 to,float strength,vec3 n,vec3 v,vec3 tint,vec3 skin,float rough){
    float far2=dot(to,to)+.02;
    vec3 l=to/sqrt(far2), h=normalize(l+v);
    float falls=max(dot(n,l),0.);
    return strength*lampLight/far2*falls*(skin*.318+tint*lobe(max(dot(n,h),0.),rough*rough)*.35);
  }
  void main(){
    vec3 n=normalize(facing), v=normalize(eyeOf()-at);
    #ifdef STANDING
      vec3 map=skinOf(1.1), wide=skinOf(.31);
      float free=shade.x*shade.x, pane=shade.y;
    #else
      vec3 map=texture2D(worn,sheet).rgb, wide=texture2D(worn,sheet*.23+.37).rgb;
      float free=smoothstep(1.2,3.6,length(fromHub)), pane=0.;
    #endif
    float height=map.r*.6+wide.r*.4;
    vec3 dx=dFdx(at), dy=dFdy(at), u=cross(dy,n), w=cross(n,dx);
    float det=dot(dx,u);
    n=normalize(n-clamp(sign(det)*(u*dFdx(height)+w*dFdy(height))*.012/max(abs(det),1e-9),-.7,.7));
    if(dot(n,v)<0.) n=normalize(n-1.05*dot(n,v)*v);
    float green=clamp(smoothstep(.35,.95,wide.b*.8+map.b*.55)*.85+crust,0.,1.);
    float rough=clamp(mix(map.g*.8+.12,.86,green)-.22*wet,.16,.95);
    vec3 tint=mix(vec3(.56,.30,.097)*(.55+.75*map.r),vec3(.035,.05,.04),green);
    vec3 skin=mix(vec3(.020,.011,.006),vec3(.034,.135,.116)*(.5+map.r),green);
    skin=mix(skin,vec3(.23,.20,.145)*(.45+1.1*map.r),crust*.7);
    float edge=pow(1.-max(dot(n,v),0.),5.);
    vec3 mirror_=reflect(-v,n);
    // Creases and the roots of the rays see less of the water around them.
    float open=(.30+.60*map.r)*(.10+.90*free);
    vec3 around=surroundings(at,mirror_)*open, soft=surroundings(at,n)*open*.7;
    vec3 light=skin*soft+(tint+(1.-tint)*edge*(1.-rough))*mix(around,soft,rough*.7);
    // Morning sun, already golden green after its way through the water.
    vec3 h=normalize(water.toSun+v);
    vec3 sun=sunAt(at);
    light+=sun*max(dot(n,water.toSun),0.)*(skin*.318+tint*lobe(max(dot(n,h),0.),rough*rough)*.4);
    // The sun behind it draws a bright line along every edge.
    light+=sun*vec3(1.20,.70,.22)*pow(1.-max(dot(n,v),0.),3.)*pow(max(dot(-v,water.toSun),0.),4.)*.28;
    light+=lamp(toLampA,lampsOn.x,n,v,tint,skin,rough)+lamp(toLampB,lampsOn.y,n,v,tint,skin,rough)+lamp(toLampC,lampsOn.z,n,v,tint,skin,rough);
    // The panes of the rose light the ribs that stand before them, and graze the roots of the rays.
    light+=hubLight*lampLight*pane*(skin+tint*.75)*1.38;
    float r2=dot(fromHub,fromHub);
    vec3 toPane=normalize(vec3(-fromHub.xy,sign(fromHub.z)*.55-fromHub.z));
    light+=hubLight*lampLight/(r2+.8)*(.25+.75*max(dot(n,toPane),0.))*(skin+tint*.5)*(.10+.45*free);
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

const webShader=`
  ${medium}
  ${throughLens}
  uniform sampler2D web;
  uniform vec3 lampLight;
  uniform float hubLight, watching;
  varying vec3 at, facing, toLampA, toLampB, fromHub;
  varying vec2 lampsOn, sheet;
  void main(){
    vec3 map=texture2D(web,sheet).rgb, v=normalize(eyeOf()-at), n=normalize(facing);
    if(dot(n,v)<0.) n=-n;
    float threads=map.r, skin=map.g;
    float slant=1./max(.22,abs(dot(n,v)));
    float cover=1.-(1.-threads*.96)*(1.-clamp(skin*mix(.40,1.45,watching)*slant,0.,mix(.9,.965,watching)));
    // Awake, the skin fills with fluid and closes. Its grain and its veins stand out in the light of the glass.
    float grain=mix(1.,.45+1.1*map.g*(1.25-.8*map.b),watching);
    vec3 tint=mix(vec3(.66,.48,.26)*grain,vec3(.32,.143,.054)*mix(1.,.55,watching),clamp(threads+map.b*.35-.1,0.,1.));
    // Skin so thin glows on both sides, whichever side the light falls on.
    float a2=dot(toLampA,toLampA)+.03, b2=dot(toLampB,toLampB)+.03;
    vec3 lamps=lampLight*(lampsOn.x/a2+lampsOn.y/b2)*.51*(.7+.9*(1.-map.b))+hubLight*lampLight*.075/(dot(fromHub,fromHub)*.6+.35);
    // Nacre: with the angle its light goes from old gold to deep blue.
    float shift=.5+.5*cos(6.283*(dot(n,v)*1.35+map.b*.9+at.x*.03));
    vec3 nacre=mix(vec3(1.,.68,.23),vec3(.06,.54,.98),shift);
    float through=.35*max(dot(n,water.toSun),0.)+.9*max(-dot(n,water.toSun),0.);
    float glare=pow(max(dot(-v,water.toSun),0.),6.);
    vec3 light=tint*(lamps+(surroundings(at,n)+surroundings(at,-n))*.5);
    light+=sunAt(at)*tint*vec3(1.25,.84,.42)*(through+2.6*glare)*.36*(1.-.75*threads);
    vec3 r=reflect(-v,n);
    // Thin edges take the colour of the sky. Light from each lamp also
    // follows the fibres in its own panel back towards the joint.
    float margin=1.-smoothstep(.012,.12,min(sheet.x,1.-sheet.x));
    float grazing=1.-clamp(dot(n,v),0.,1.);
    light+=nacre*(surroundings(at,r)*.70+lamps*.13)*(1.-.6*threads)*(.25+.75*grazing*grazing+.38*margin);
    // Light trapped between folds returns as a blue crescent below the
    // amber tips. Anchor it to the web so it folds up with each panel.
    float arc=sheet.y-.40+.21*(sheet.x-.5)*(sheet.x-.5);
    float pairLight=.5*(lampsOn.x+lampsOn.y);
    light+=pairLight*grain*vec3(.006,.042,.135)*exp(-72.*arc*arc)*(.26+margin+.8*threads);
    light+=pairLight*grain*lampLight*.024*exp(-130.*(arc-.36)*(arc-.36))*(.28+margin+threads);
    light+=lampLight*(lampsOn.x+lampsOn.y)*(.005+.022*sheet.y)*(.16+threads+.46*margin)*grain;
    gl_FragColor=vec4(developed(light,at),cover);
  }`;

// Only the submerged face can see the operator. Keep the near-field
// reflection out of the upside-down fan used by the sea.
const glassLight=`
  ${inGlass}
  vec3 reflectedLight(vec3 at,vec3 n,vec3 v,float scatter){
    vec3 field=surroundings(at,reflect(-v,n));
    if(flip>.5 || silver<=0.) return field;
    vec4 image=reflectionOfOperator(at,n,scatter);
    image*=smoothstep(0.,.24,levelAt(at.xz)-at.y);
    return field*(1.-image.a)+image.rgb*vec3(1.13,1.36,1.48);
  }
  float surfaceReturn(vec3 at,float cosine,float coat){
    float wet=smoothstep(-.04,.04,levelAt(at.xz)-at.y);
    return mix(mirrored(abs(cosine),1.5),wetReflection(cosine,1.5,coat),wet);
  }`;

const lampShader=`
  ${medium}
  ${throughLens}
  ${glassLight}
  varying vec3 at;
  varying float shining;
  uniform vec3 lampLight;
  void main(){
    vec3 v=normalize(eyeOf()-at), n=normalize(cross(dFdx(at),dFdy(at)));
    float core=pow(abs(dot(n,v)),1.5);
    vec3 light=lampLight*shining*(2.5+15.*core)+.01;
    light+=reflectedLight(at,n,v,.014)*surfaceReturn(at,dot(n,v),.008);
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

// The domes are eyes: dark glass that catches every light around it, with a faint glimmer of its own while the wing is awake.
// A call runs through them from the joint to the tips.
const pitShader=`
  ${medium}
  ${throughLens}
  ${glassLight}
  varying vec3 at, facing; varying float along, side;
  uniform vec3 lampLight;
  uniform float watching, call;     // CALL: metres that the wave of light has run
  void main(){
    vec3 v=normalize(eyeOf()-at), n=normalize(facing), r=reflect(-v,n);
    float edge=surfaceReturn(at,dot(n,v),.030);
    float own=fract(sin(floor(along*8.)*12.9+side*78.2)*43758.5);
    float front=(along-call)/.9, wave=exp(-front*front);
    vec3 light=reflectedLight(at,n,v,.014)*edge*2.+vec3(.004,.006,.006)
      +lampLight*(watching*(.045+.56*own*own*own)*(.4+.6*along/11.)+5.*wave)*(.35+.65*pow(max(dot(n,v),0.),2.));
    light+=sunAt(at)*pow(max(dot(r,water.toSun),0.),60.)*4.;
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

const paneShader=`
  ${medium}
  ${throughLens}
  ${glassLight}
  varying vec3 at, facing;
  varying vec2 sheet;
  uniform sampler2D worn;
  uniform vec3 lampLight, middle;
  uniform float shining, marks;
  void main(){
    vec3 v=normalize(eyeOf()-at), p=at-middle;
    float grain=texture2D(worn,p.xy*.55).r, layers=texture2D(worn,p.yx*vec2(.21,1.7)).r, r=length(p.xy);
    // Nacre is laid down in thin sheets: fine lines of growth, thicker and thinner places.
    vec3 light=marks>.5?lampLight*shining*9.:lampLight*vec3(1.,.86,.72)*shining*(.24+1.32*exp(-r*r*2.6))*(.10+.9*grain*grain+.55*layers);
    vec3 n=normalize(facing);
    // Two rings of nacre behind the face collect light from different
    // elevations. Their facets sit between the twelve bronze spokes.
    float pane=(1.-marks)*step(.99,n.z)*step(.25,p.z);
    float sector=radians(30.);
    float outer=smoothstep(.96,1.,r);
    float angle=(floor(atan(p.y,p.x)/sector)+.5)*sector-radians(mix(2.5,11.,outer));
    float tilt=mix(.338,.84,outer);
    vec3 facet=normalize(vec3(tilt*vec2(cos(angle),sin(angle)),1.));
    // The lower scales face the dark water and have a thicker backing.
    float coat=pane*smoothstep(.0,.24,levelAt(at.xz)-at.y)*mix(.08,.45,smoothstep(-.5,.5,-p.y));
    float edge=surfaceReturn(at,dot(n,v),.019);
    float extra=wetReflection(dot(n,v),1.5,.019+coat)-wetReflection(dot(n,v),1.5,.019);
    light*=1.-extra;
    light+=vec3(1.,.93,.81)*(min(.61,edge)*reflectedLight(at,n,v,.014)+extra*reflectedLight(at,facet,v,.0007));
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

const passing=`varying vec3 at, facing, toLampA, toLampB, toLampC, fromHub; varying vec3 lampsOn; varying vec2 sheet;`;
const lampsNear=`
    int before=max(i-1,0), after=min(i+1,${rays-1});
    toLampA=lampAt(i)-p; toLampB=lampAt(before)-p; toLampC=lampAt(after)-p;
    lampsOn=vec3(lampOf[i],before==i?0.:lampOf[before],after==i?0.:lampOf[after]);`;
const vertex={
  standing:`${unfolding} ${passing} attribute vec4 shade_; varying vec3 rest, restNormal; varying vec2 shade;
    void main(){
      at=position+hub; facing=restNormal=normal; rest=position; shade=shade_.xy; sheet=vec2(0.); fromHub=vec3(position.xy,position.z*1.4);
      toLampA=toLampB=toLampC=vec3(0.,40.,0.); lampsOn=vec3(0.);
      gl_Position=inPicture(at);
    }`,
  ray:`${unfolding} ${passing} attribute float ray;
    void main(){
      int i=int(ray+.5);
      float r=min(position.y,10.6), tip=position.y-r;
      vec3 way=wayOf[i], across=acrossOf(way), out_=cross(across,way);
      vec3 p=onRay(i,r)+way*tip+across*position.x+out_*position.z;
      vec3 ahead=normalize(onRay(i,min(r+.2,11.))-onRay(i,min(r+.2,11.)-.2));
      facing=normalize(across*normal.x+ahead*normal.y+out_*normal.z);
      ${lampsNear}
      fromHub=vec3(p.xy,p.z); sheet=uv*vec2(1.,.55)+ray*.37; at=p+hub;
      gl_Position=inPicture(at);
    }`,
  drop:`${unfolding} varying vec3 at; varying float shining; attribute float ray;
    void main(){
      int i=int(ray+.5);
      vec3 way=wayOf[i], across=acrossOf(way);
      at=hub+onRay(i,10.6)+way*(position.y-10.6)+across*position.x+cross(across,way)*position.z;
      shining=lampOf[i];
      gl_Position=inPicture(at);
    }`,
  pit:`${unfolding} varying vec3 at, facing; varying float along, side; attribute float ray;
    void main(){
      int i=int(ray+.5);
      vec3 way=wayOf[i], across=acrossOf(way), out_=cross(across,way);
      at=hub+onRay(i,position.y)+across*position.x+out_*position.z;
      facing=normalize(across*normal.x+way*normal.y+out_*normal.z);
      along=position.y; side=ray;
      gl_Position=inPicture(at);
    }`,
  web:`${unfolding} varying vec3 at, facing, toLampA, toLampB, fromHub; varying vec2 lampsOn, sheet;
    attribute vec3 strip; uniform float breath;   // gap, share of the way across, metres along the ray
    vec3 skinAt(int i,float s,float r){
      vec3 a=onRay(i,r), b=onRay(i+1,r);
      float natural=(.10+1.02*r/11.), apart=distance(a,b), slack=sqrt(max(0.,natural*natural-apart*apart))*.46;
      float arch=4.*s*(1.-s), alive=.035*sin(breath*.7+float(i)*1.9+r*.8)*r/11.;
      vec3 inwards=-normalize(vec3(a.x+b.x,0.,a.z+b.z+.001));
      return mix(a,b,s)+arch*(inwards*slack+vec3(0.,0.,alive));
    }
    void main(){
      int i=int(strip.x+.5);
      vec3 p=skinAt(i,strip.y,strip.z), dr=skinAt(i,strip.y,strip.z+.15)-p, ds=skinAt(i,strip.y+.06,strip.z)-p;
      facing=normalize(cross(ds,dr)+vec3(0.,0.,1e-5));
      toLampA=lampAt(i)-p; toLampB=lampAt(i+1)-p; lampsOn=vec2(lampOf[i],lampOf[i+1]);
      fromHub=p; at=p+hub;
      // Different tension in each panel shifts the little tears and veins,
      // tapering to zero where the cords are fastened to the rays.
      float u=mix(strip.y,1.-strip.y,mod(strip.x,2.)), v=strip.z/11.;
      float loose=4.*u*(1.-u)*(1.-smoothstep(.78,.93,v));
      sheet=vec2(u,v)+loose*vec2(.075*sin(strip.x*4.3+v*24.),.025*cos(strip.x*2.4+v*19.));
      gl_Position=inPicture(at);
    }`,
};

function strips(){
  const along=52, across=8, points=[], index=[];
  for(let gap=0;gap<gaps;gap++) for(let i=0;i<=along;i++) for(let j=0;j<=across;j++){
    points.push(gap,j/across,.10+10.2*i/along);
    if(i===along||j===across) continue;
    const a=points.length/3-1, b=a+across+1;
    index.push(a,a+1,b,a+1,b+1,b);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shape.setAttribute('strip',shape.attributes.position);
  shape.setIndex(index);
  return shape;
}

function repeated(shape){
  const many=new T.InstancedBufferGeometry();
  many.setIndex(shape.index);
  for(const [name,part] of Object.entries(shape.attributes)) many.setAttribute(name,part);
  many.setAttribute('ray',new T.InstancedBufferAttribute(new Float32Array(rays).map((_,i)=>i),1));
  many.instanceCount=rays;
  return many;
}

const list=make=>Array.from({length:rays},(_,i)=>make(i));

export async function createFan({state,operator}){
  const [parts,worn,web]=await Promise.all([model('listeners-fan'),picture('listeners-metal'),picture('listeners-web',{flip:false})]);
  web.wrapS=web.wrapT=T.ClampToEdgeWrapping;
  const uniforms={...state,...operator.uniforms,
    hub:{value:new T.Vector3()}, pinOf:{value:list(()=>new T.Vector3())}, wayOf:{value:list(()=>new T.Vector3())}, bowOf:{value:list(()=>new T.Vector3())},
    sizeOf:{value:list(()=>new T.Vector2())}, lampOf:{value:list(()=>1)}, lampLight:{value:lampGold.clone().multiplyScalar(2.6)},
    hubLight:{value:1}, worn:{value:worn}, web:{value:web}, breath:{value:0}, wet:{value:0}, hollow:{value:0}, call:{value:-9}, watching:{value:0},
  };
  uniforms.middle=uniforms.hub;
  for(const name of ['rose','stem','growth','rose-light','stem-light']){
    const {position,shade}=parts[name].attributes;
    parts[name].setAttribute('shade_',shade??new T.BufferAttribute(new Uint8Array(position.count*4).fill(200),4,true));
  }
  const rayShape=repeated(parts.ray), dropShape=repeated(parts.drop), pitShape=repeated(parts.pits), webShape=strips();
  const lightRay=repeated(parts['ray-light']), lightPits=repeated(parts['pits-light']);
  const light={rose:{value:1},marks:{value:0}};
  function standing(flip){
    const group=new T.Group();
    const add=(shape,vertexShader,fragmentShader,own={},options={})=>{
      const mesh=new T.Mesh(shape,new T.ShaderMaterial({uniforms:{...uniforms,flip:{value:flip},crust:{value:0},marks:{value:0},...own},vertexShader,fragmentShader,
        side:flip?T.BackSide:T.FrontSide,...options}));
      mesh.frustumCulled=false;
      group.add(mesh);
      return mesh;
    };
    const pane=vertex.standing, own={defines:{STANDING:''}};
    // The mirror image is drawn from light parts always: the ripples hide the difference. In front they serve small computers.
    const full=[[],[],[]], both=(name,rich,light,...how)=>{
      const small=add(light,...how);
      if(flip) return;
      full[name].push([add(rich,...how),small]);
    };
    both(1,parts.rose,parts['rose-light'],pane,bronzeShader,{},own);
    both(1,parts.stem,parts['stem-light'],pane,bronzeShader,{},own);
    if(!flip) group.userData.growth=add(parts.growth,pane,bronzeShader,{crust:{value:1}},own);
    add(parts.panes,pane,paneShader,{shining:light.rose});
    add(parts.marks,pane,paneShader,{shining:light.marks,marks:{value:1}});
    both(2,rayShape,lightRay,vertex.ray,bronzeShader);
    add(dropShape,vertex.drop,lampShader);
    both(2,pitShape,lightPits,vertex.pit,pitShader);
    add(webShape,vertex.web,webShader,{},{transparent:true,depthWrite:false,side:T.DoubleSide}).renderOrder=6;
    /** The rose and the stem are rich from fineness 1, the rays only at 2. */
    group.userData.fineness=level=>{
      full.forEach((pairs,least)=>{for(const [rich,light] of pairs){rich.visible=level>=least;light.visible=level<least;}});
      if(group.userData.growth) group.userData.growth.visible=level>0;
    };
    return group;
  }

  /** OPEN(i) says how far ray number i has opened, 0 to 1, at any time: the water bends a ray back while it moves. */
  function unfold({at,open,time,lamps,rose,marks,watching=0,call=-9,wet=0}){
    uniforms.hub.value.set(...at);
    uniforms.watching.value=watching;uniforms.call.value=call;
    let spread=0;
    uniforms.breath.value=time;uniforms.wet.value=wet;
    uniforms.hubLight.value=rose;light.rose.value=rose;light.marks.value=marks;
    for(let i=0;i<rays;i++){
      const share=i/(rays-1)-.5, angle=2*widest*share, k=open(i,0), late=open(i,.28);
      const around=2*Math.PI*((i+.5)/rays-.5), x=Math.sin(around), z=Math.cos(around);
      const size=rayScale(share);
      const pin=uniforms.pinOf.value[i].set(pinRadius*Math.sin(angle),pinRadius*Math.cos(angle),0);
      const shut=new T.Vector3(.34*x,12.2,.34*z).sub(pin).normalize();
      uniforms.wayOf.value[i].set(Math.sin(angle),Math.cos(angle),0).lerp(shut,1-k).normalize();
      const bud=(1-k)*.62*(1-.5*k);
      uniforms.bowOf.value[i].set(x*bud,0,z*bud);
      uniforms.sizeOf.value[i].set(size,(late-k)*3.4*Math.sin(angle));
      uniforms.lampOf.value[i]=lamps(i);
      spread+=k/rays;
    }
    uniforms.hollow.value=1.3*spread*spread;
  }
  const upright=standing(0);
  upright.userData.fineness(2);
  return {upright,mirrored:standing(1),unfold,uniforms,fineness:upright.userData.fineness,
    dispose(){for(const shape of [rayShape,dropShape,pitShape,webShape,lightRay,lightPits]) shape.dispose();}};
}

/** The rays unfold in turn, the outermost first; they pull the web and the others after them. */
export const opening=(from,to)=>(clock,i)=>{
  const inner=1-Math.abs(i/(rays-1)-.5)*2, late=.46*inner+.05*(i%2);
  const p=(clock-from)/(to-from);
  return ease(late,late+.49,p);
};
export const rayCount=rays;
