// Tender growth from a single pale node. The midrib, side veins and thin
// margins are shared by the cutting in the Skeptic's hand and its descendants.
import * as T from '/three/three.module.js';
import {skin,form,grow,oval,put,scatter,vec,tau} from './film-forms.mjs';
import {lots} from './draft-kit.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {nodeCentre,nodeRadii,release,entry,opening} from './film-offering.mjs';
import {currents} from './film-halocline.mjs';
import {surface} from './film-pond.mjs';
import {seaMotion} from '/js/voidbound/film-swell.mjs';
import {waterReflection} from '/js/voidbound/film-reflection.mjs';

function blade(seed,rows=42,columns=10) {
  const sweep=.37+.27*Math.cos(3.79*seed), twist=.7+Math.sin(seed)*.72;
  const leaf=skin(rows,columns,(s,t)=>{
    const r=t*2-1,roll=s*twist+.16*Math.sin(7*s+seed);
    const width=.073*(.205+.795*Math.sin(2.36*s)**.9)*(1-s**4)**.57*(1+.04*Math.cos(23*s));
    const edge=.021*Math.abs(r)**1.54+.013*r*r*Math.sin(25*s+seed);
    const x=width*r;
    return [x*Math.cos(roll)-edge*Math.sin(roll)+.062*s*Math.sin(7.8*s+seed),
      s*(1-.19*s**3),x*Math.sin(roll)+edge*Math.cos(roll)+s*s*sweep];
  });
  const shade=[],uv=leaf.attributes.uv;
  for(let j=0;j<uv.count;j++){
    const tip=uv.getX(j),r=Math.abs(2*uv.getY(j)-1);
    const f=(.61+.32*tip+.16*r**5)*(1+.11*Math.cos(5.3*seed));
    shade.push((.035+.19*tip**2)*f,(.266+.135*tip)*f,(.097-.067*tip)*f);
  }
  leaf.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  return leaf;
}
// Use the exact wave function from the pool for both passes. Even the tips
// and the rootlets are cut against the moving interface, in world metres.
function waterline(material,pool,upper) {
  const {spring,flux,brineTime,crossings}=pool.material.uniforms;
  const prepare=material.onBeforeCompile;
  const family=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>family+'-brine-'+upper;
  material.onBeforeCompile=shader=>{
    prepare(shader);
    Object.assign(shader.uniforms,{spring,flux,brineTime,crossings});
    shader.vertexShader=currents+'\nvarying float freeboard;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      vec3 pointAt=(modelMatrix*vec4(transformed,1.)).xyz;
      freeboard=pointAt.y-${surface}-internalWave(pointAt.xz).x;
      #include <project_vertex>`);
    shader.fragmentShader='varying float freeboard;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(freeboard${upper?'<':'>='}0.)discard;`).replace('#include <opaque_fragment>',`
      float filmAt=exp(-abs(freeboard)*86.);
      outgoingLight=mix(outgoingLight,vec3(.26,.45,.32),.26*filmAt);
      #include <opaque_fragment>`);
  };
}

// The red channel is relief, green is tissue density, blue is weathering
// and alpha is the surface film. Filter them together down to a distant tip.
let tissue;
function bladeTexture(){
  if(tissue)return tissue;
  const width=1024,height=192,r=lots(39417);
  const texels=new Uint8Array(width*height*4);
  const byte=n=>Math.round(255*T.MathUtils.clamp(n,0,1));
  const bell=n=>Math.exp(-n*n);
  for(let y=0;y<height;y++){
    const v=2*(y+.5)/height-1;
    for(let x=0;x<width;x++){
      const u=(x+.5)/width, i=4*(x+y*width);
      const w=v+.009*Math.sin(20*u)+.004*Math.sin(41*u+2*v),rib=Math.abs(w);
      const line=w*38+.68*Math.sin(9*u+3*w)+.24*Math.sin(27*u+5*w);
      const fibres=.36*Math.sin(line)+.25*Math.cos(line*2.36)+.18*Math.sin(line*5.36+7*u);
      const split=139*u-8.7*rib-4.3*rib*rib+1.42*Math.sin(39*u+3*w);
      const veins=bell(Math.sin(split)*5.4)*(.54+.46*Math.sin(46*u+line*.066));
      const pith=bell(rib*21),rim=bell((rib-.966)*46);
      const stain=.26*Math.sin(29*u+5*w)+.22*Math.sin(11*u-8*w)
        +.19*Math.sin(63*u+8*w+2*Math.sin(7*w))+.17*Math.sin(134*u-19*w);
      const grain=r()-.5;
      texels[i]=byte(.4+.35*pith+.19*rim+.19*fibres+.118*veins+.064*grain);
      texels[i+1]=byte(.45+.35*fibres+.26*veins+.21*stain+.18*grain);
      texels[i+2]=byte(.21+.36*stain+.13*grain+.15*rib*rib);
      texels[i+3]=byte(.59+.39*stain+.16*grain-.13*pith);
    }
  }
  // Tiny amber scars and clear beads are fixed in leaf space.
  for(let k=0;k<780;k++){
    const x0=r()*width,y0=r()*height, radius=.49+2.66*r()**4;
    const pigment=r()<.47;
    for(let y=Math.max(0,Math.floor(y0-radius*2));y<Math.min(height,y0+radius*2);y++){
      for(let x=Math.max(0,Math.floor(x0-radius*3));x<Math.min(width,x0+radius*3);x++){
        const p=4*(x+y*width),spot=bell((x-x0)/radius*.68)*bell((y-y0)/radius);
        const channel=p+(pigment?2:3);
        texels[channel]=Math.min(255,texels[channel]+Math.round(220*spot));
        texels[p]=Math.min(255,texels[p]+Math.round((pigment?22:87)*spot));
      }
    }
  }
  tissue=new T.DataTexture(texels,width,height);
  tissue.generateMipmaps=true;
  tissue.anisotropy=4;
  tissue.minFilter=T.LinearMipmapLinearFilter;
  tissue.magFilter=T.LinearFilter;
  tissue.needsUpdate=true;
  return tissue;
}

// Directional light reaching the back of a translucent blade is already
// attenuated by the neighbouring leaves' shadow maps at this point.
const throughLeaf=T.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,',`
  {
    float facingLeaf=dot(normal,directLight.direction);
    float through=saturate(.14-.81*facingLeaf);
    float forward=saturate(dot(-geometryViewDir,directLight.direction));
    float thickness=.63+.74*tissue.g+.45*scar-.54*thin;
    vec3 pigment=exp(-max(.18,thickness)*vec3(.76,.47,1.86));
    vec3 lamina=mix(diffuseColor.rgb,sqrt(diffuseColor.rgb),.29);
    float scatter=(.132+.214*forward*forward)*through*(.37+.63*smoothstep(.04,.48,u));
    reflectedLight.directDiffuse+=directLight.color*lamina*pigment*scatter;
  }
  RE_Direct( directLight,`);

function fineLeaf(){
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    color:0xcedcb8,roughness:.51,bumpMap:bladeTexture(),bumpScale:.24});
  material.onBeforeCompile=shader=>{
    const declaration='varying vec2 bladeUv; varying float leafAge;\n';
    shader.vertexShader=declaration+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bladeUv=uv;
      #ifdef USE_INSTANCING_COLOR
        leafAge=fract(dot(instanceColor,vec3(5.17,3.75,2.11)));
      #else
        leafAge=fract(5.1*length(modelMatrix[1].xyz)/length(modelMatrix[0].xyz));
      #endif
      vBumpMapUv.x=.72*uv.x+.275*leafAge;
      if(leafAge>.5)vBumpMapUv.y=1.-uv.y;`);
    shader.fragmentShader=declaration+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec4 tissue=texture2D(bumpMap,vBumpMapUv);
      float u=bladeUv.x,w=2.*bladeUv.y-1.;
      float rib=abs(w+.018*sin(17.*u+leafAge));
      float thin=.73*smoothstep(.87,1.,rib)+.86*exp(-rib*31.);
      float scar=smoothstep(.46,.94,tissue.b+.23*pow(u,4.)+.071*leafAge);
      float amber=smoothstep(.26,1.,.22*leafAge+.46*u+.43*tissue.b);
      diffuseColor.rgb*=mix(vec3(.58,.78,.98),vec3(1.92,1.02,.51),amber);
      diffuseColor.rgb*=.44+1.22*tissue.g;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.092,.026),.75*scar);
      diffuseColor.rgb+=vec3(.184,.174,.043)*thin*(.58+tissue.g);`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.194*tissue.a+.094*scar,.26,.59);`)
      .replace('#include <lights_fragment_begin>',throughLeaf)
      .replace('#include <opaque_fragment>',`
        float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight+=diffuseColor.rgb*vec3(.54,.65,.28)*(.082+thin*.22+.25*grazing*grazing);
        #include <opaque_fragment>`);
  };
  return material;
}
function sheath(covered){
  const material=new T.MeshStandardMaterial({color:0xa9b373,roughness:.59});
  material.onBeforeCompile=shader=>{
    shader.uniforms.covered=covered;
    shader.vertexShader='varying vec2 bulb;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n bulb=uv;');
    shader.fragmentShader='varying vec2 bulb; uniform vec3 covered;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      float h=bulb.y;
      float band=6.283185*bulb.x+.19*sin(6.*h);
      float grain=.6*sin(57.*band)+.4*sin(91.*band+3.*h);
      float fold=pow(.5+.5*cos(13.*band),5.);
      vec3 base=mix(vec3(.17,.087,.024),vec3(.52,.51,.25),smoothstep(.04,.41,h));
      diffuseColor.rgb=mix(base,vec3(.062,.188,.053),smoothstep(.45,.91,h+.09*fold));
      diffuseColor.rgb*=.84+.24*fold+.105*grain;
      // Occlusion from the opposing thumbs, side pads and supporting pads.
      // Each pair uncovers its part of the stalk as the fingers unfurl.
      float az=6.283185*bulb.x;
      vec3 p=vec3(abs(cos(az))*sin(3.14159*h),-cos(3.14159*h),sin(az)*sin(3.14159*h));
      vec3 a=p-vec3(.5,.25,.82), b=p-vec3(.98,-.12,-.06), c=p-vec3(.41,-.91,.16);
      vec3 pads=exp(-6.*vec3(dot(a,a),dot(b,b),dot(c,c)));
      diffuseColor.rgb*=1.-.14*covered.z-dot(pads*vec3(.36,.39,.44),covered);`);
  };
  return material;
}

// Shadow on the wet pads, evaluated in the moving node's own coordinates.
// It detaches progressively as each finger moves away, including on a seek.
export function gripShade(mesh,sprig){
  const material=mesh.material,prepare=material.onBeforeCompile;
  const local=new T.Matrix4();
  material.customProgramCacheKey=()=>'visitor-holding-a-cutting';
  material.onBeforeCompile=shader=>{
    prepare(shader);
    shader.uniforms.toNode={value:local};
    shader.uniforms.radii={value:vec(...nodeRadii)};
    shader.vertexShader='uniform mat4 toNode; varying vec3 nodeAt;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      nodeAt=(toNode*modelMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`);
    shader.fragmentShader='uniform vec3 radii; varying vec3 nodeAt;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec3 rel=nodeAt-vec3(0.,${nodeCentre},0.);
      float nearPad=max(0.,length(rel/radii)-1.);
      float bounce=exp(-nearPad*1.6);
      outgoingLight=outgoingLight*(1.-.52*exp(-6.2*nearPad))
        +vec3(.024,.049,.016)*bounce*(1.-exp(-4.*nearPad));
      #include <opaque_fragment>`);
  };
  return ()=>{
    sprig.updateMatrixWorld(true);
    local.copy(sprig.matrixWorld).invert();
  };
}

// Bend each strip around its centreline, keeping length and width. The tips
// follow later than the node. Start with the bind pose even on reverse seeks.
function flexible(part,k,rootlet=false) {
  const g=part.geometry,{position,uv}=g.attributes;
  const rest=position.array.slice(),local=part.quaternion.clone().invert();
  const axis=vec(),d=vec(),centre=vec(),last=vec(),posed=vec(),p=vec();
  position.setUsage(T.DynamicDrawUsage);
  g.attributes.normal.setUsage(T.DynamicDrawUsage);
  let columns=1;
  while(columns<uv.count&&uv.getX(columns)===uv.getX(0))columns++;
  return (t,stream)=>{
    axis.copy(stream).applyQuaternion(local);
    for(let i=0;i<position.count;i+=columns){
      const u=uv.getX(i), delay=t-.31*u-.024*k;
      centre.fromArray(rest,3*(i+Math.floor(columns/2)));
      if(!i)posed.copy(centre);
      else{
        d.subVectors(centre,last).multiply(part.scale);
        const l=d.length();
        const load=pulse(release-.29,release+.04,entry-.09,entry+.43,delay);
        const wave=.18*Math.sin(7.3*u-1.68*t+.7*k)+.12*Math.sin(.87*t+1.31*k);
        const bend=rootlet?.21*load:.58*load;
        d.addScaledVector(axis,bend*u*l);
        d.x+=wave*u*u*l;
        d.z+=.145*u*l*Math.sin(.89*t+5.1*u+.63*k);
        posed.add(d.setLength(l).divide(part.scale));
      }
      last.copy(centre);
      for(let j=i;j<i+columns;j++){
        p.fromArray(rest,3*j).sub(centre).add(posed);
        position.setXYZ(j,p.x,p.y,p.z);
      }
    }
    position.needsUpdate=true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  };
}

export function sprig(scene,pool,upper=true) {
  const root=put(scene,new T.Group());
  root.name='A cutting from home';
  const blades=[],leaf=fineLeaf(),covered={value:vec()},stalk=sheath(covered);
  const white=new T.MeshStandardMaterial({color:0x92734a,roughness:.76});
  for(const m of [leaf,white,stalk])waterline(m,pool,upper);
  for(let k=0;k<6;k++) {
    const length=[.697,.56,.61,.393,.491,.198][k];
    const bladeMesh=form(root,blade(k),leaf,[.009*Math.cos(k*2.4),.075-.004*k,.01*Math.sin(k*2.4)]);
    bladeMesh.name='Blade '+(k+1);
    bladeMesh.scale.set(.67,length,length*.81);
    // The shortest blade curls outwards, away from the bearer's cheek.
    bladeMesh.rotation.set(-.015+.053*k,2.4*k+(k===5?Math.PI:0),.19*Math.cos(k),'YXZ');
    blades.push(flexible(bladeMesh,k));
    const turn=k*tau/6;
    // The rootlets gather in the cleft between the two pads. The fine
    // ends stream in the wake of the cutting as it leaves the hand.
    const x=Math.sin(turn), z=Math.cos(turn);
    const strand=grow(root,white,[[.012*x,-.027,.012*z],[.001*z,-.069,-.004],[.002*x,-.101,-.008],
      [.01*x,-.135+.014*z,-.012+.016*z],[.021*x,-.179+.029*x+.014*z,-.022+.031*z]],
      s=>.0062*(1-.926*s));
    strand.name='Rootlet '+(k+1);
    blades.push(flexible(strand,k,true));
  }
  oval(root,stalk,[0,nodeCentre,0],nodeRadii,48).name='Stalk';
  return {root,sway(t){
    covered.value.set(1-opening(t,0),1-opening(t,1),1-opening(t,2));
    const stream=vec(.25,.1,1).applyQuaternion(root.quaternion.clone().invert());
    for(const bend of blades)bend(t,stream);
  }};
}

// A floating tuft is carried as one plant. The tip of each blade yields
// to the flow, while its root hangs down into the denser liquid.
function ribbon() {
  const shape=skin(23,6,(u,v)=>{
    // A folded base, a raised keel and a rolled margin. Twist the tip
    // past the waterline instead of tapering a flat plane.
    const w=2*v-1, narrow=.17+.83*Math.sin(Math.PI*u)**.73;
    const wide=.062*narrow*(1-.88*u**5);
    const twist=.77*Math.sin(6.7*u+.25)-.36+1.64*u**4;
    const ridge=(.009*Math.exp(-w*w*18)+.019*w*w+.009*w**4*Math.sin(21*u+2*w))*narrow;
    const h=.158*Math.sin(2.82*u)+.048*Math.sin(6.73*u)+.091*u**5;
    return [u*(1-.083*u**4),h+w*wide*Math.sin(twist)+ridge*Math.cos(twist),
      .084*Math.sin(5.4*u)+w*wide*Math.cos(twist)-ridge*Math.sin(twist)];
  });
  const shade=[],uv=shape.attributes.uv;
  for(let j=0;j<uv.count;j++){
    const u=uv.getX(j),w=Math.abs(uv.getY(j)*2-1);
    const f=(.57+.58*u)*(w<.1?1.23:1);
    shade.push(f*(.081+.134*u*u),f*(.356+.068*u),f*(.138-.098*u));
  }
  shape.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  return shape;
}

// The blades belong to the ocean on the far side. Use its exact six
// orbital displacements, including the horizontal motion since the baked
// pose. The sea's waterViews projects this same vertex into all three eyes.
function drift(root){
  return `
      float u=${root?'0.':'uv.x'}, phase=1.61*instanceMatrix[3].x+.93*instanceMatrix[3].z
        +3.37*instanceMatrix[0].z;
      transformed.z+=.174*u*u*sin(phase+6.1*u-1.67*tideTime);
      transformed.y+=u*(.073*sin(phase-1.58*tideTime+5.8*u)+.036*cos(11.*u+phase-tideTime));
      vec3 rest=(instanceMatrix*vec4(transformed,1.)).xyz;
      vec2 slope;
      float crest;
      vec3 baked=orbitAt(rest,0.,0.,slope,crest);
      transformed=orbit(rest,0.,slope,crest);
      transformed.xz+=rest.xz-baked.xz;
      transformed.y-=dot(rest.xz,rest.xz)/84000.;
      // The instance transform is already included in the wave coordinates.
      #undef USE_INSTANCING
      #include <project_vertex>`;
}

function floating(material,sky,root=false) {
  const prepare=material.onBeforeCompile;
  material.customProgramCacheKey=()=>root?'ocean-root':'ocean-ribbon';
  material.onBeforeCompile=shader=>{
    prepare(shader);
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',drift(root));
    if(root)return;
    Object.assign(shader.uniforms,sky);
    shader.fragmentShader=waterReflection+`
      uniform sampler2D starMirror;
      uniform vec2 skyScale;
      `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 bent=cross(dFdx(vViewPosition),dFdy(vViewPosition));
      normal=normalize(normal+.66*bent/max(1.e-10,length(bent)));
      float wet=1.-smoothstep(.001,.089,abs(airHeight));
      roughnessFactor=max(.23,roughnessFactor-.098*wet);`)
      .replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        vec2 skyUV=mirrorUV(ray,skyScale);
        vec2 margin=min(skyUV,1.-skyUV);
        float valid=smoothstep(.006,.08,min(margin.x,margin.y))*smoothstep(-.02,.05,ray.y);
        vec3 sky=textureLod(starMirror,skyUV,mirrorLod(starMirror,skyUV,roughnessFactor)+1.6).rgb;
        vec3 clouds=mix(vec3(.022,.062,.13),sky,valid);
        float sheen=waterFresnel(dot(normal,eye),.029,4.6)*(.56+.43*tissue.a);
        float film=exp(-abs(airHeight)*143.);
        outgoingLight*=1.-.24*wet;
        outgoingLight+=clouds*sheen*(.59+.79*wet)+film*vec3(.031,.084,.073);
        float haze=.58*smoothstep(4.,35.,length(vViewPosition));
        outgoingLight=mix(outgoingLight,vec3(.065,.151,.224),haze);
        #include <opaque_fragment>`);
  };
}

export function forest(scene,sky){
  const r=lots(31021),roots=[],leaves=[],tones=[],tufts=[];
  const moss=new T.MeshStandardMaterial({color:0x70583b,roughness:.74});
  const leaf=fineLeaf();
  if(sky){
    floating(leaf,sky);
    floating(moss,sky,true);
  }
  // Receding beds with open leads for the reflected stars. Spend most
  // detail on the near surface and leave the distant skyline clear.
  for(let i=0;i<1010;i++){
    const far=r()**1.42, z=.78-27.8*far;
    const x=.25+(r()-.42)*(4.4+far*48);
    const stream=.63*Math.sin(1.37*z+.6*x+Math.sin(.77*x))+.37*Math.sin(1.12*x-.64*z+Math.cos(z));
    if(r()>.65+.58*stream)continue;
    const under=r()<.32;
    const depth=under?.118+.23*r():.023+.073*r()**2;
    const span=.38+.76*r()**1.38+.43*far;
    const yaw=1.03*Math.sin(x*.67-z*.54)+.78*Math.sin(1.34*z)+1.7*(r()-.5);
    const start=.032*(x+8)+.29*r()+.7*far,phase=.83*x+.51*z;
    const tuft={x,z,depth,start,phase,span,fronds:[]};
    tufts.push(tuft);
    roots.push(new T.Matrix4());
    const count=4+Math.floor(4*r());
    for(let j=0;j<count;j++){
      const spread=j/(count-1)-.5;
      const length=span*(.58+.82*r())*(1-.68*spread*spread);
      tuft.fronds.push({yaw:yaw+2.63*spread+.21*(r()-.5),length,
        width:.65+.68*r(),lift:.57+1.38*r()});
      leaves.push(new T.Matrix4());
      const gold=r()**2.24,lit=(.58+.69*r())*(1-.63*depth);
      tones.push(new T.Color(.57+gold*2.32,.94-.14*gold,1.31-1.1*gold).multiplyScalar(lit));
    }
  }
  const branches=scatter(scene,new T.CylinderGeometry(.012,.002,.26,5).translate(0,-.13,0),moss,roots);
  const pieces=scatter(scene,ribbon(),leaf,leaves);
  branches.name='A billion springs';pieces.name='The returned forest';
  tones.forEach((tone,i)=>pieces.setColorAt(i,tone));
  const m=new T.Matrix4(),scale=vec();
  return time=>{
    pieces.visible=branches.visible=time>0;
    if(time<=0)return;
    let slot=0;
    for(const [i,{x,z,phase,depth,start,span,fronds}] of tufts.entries()){
      const growth=.008+.992*fade(start,start+1.06+span*.34,time);
      const age=time-start,flow=phase+age*.93;
      const a=x+(.087+.031*Math.cos(phase))*age+.073*Math.sin(flow);
      const b=z+.102*Math.sin(.74*flow)+.053*age*Math.sin(phase);
      const h=(sky?0:surface)-depth;
      m.makeRotationZ(-.31+.11*Math.cos(flow)).scale(scale.setScalar(span*growth));
      branches.setMatrixAt(i,m.setPosition(a,h,b));
      for(const frond of fronds){
        m.makeRotationY(frond.yaw+.218*Math.sin(flow+.32*frond.yaw));
        m.scale(scale.set(frond.length,frond.lift,frond.width).multiplyScalar(growth));
        pieces.setMatrixAt(slot++,m.setPosition(a,h,b));
      }
    }
    pieces.instanceMatrix.needsUpdate=branches.instanceMatrix.needsUpdate=true;
  };
}

// Receive the same refracted, reflected and direct views as the glider.
// The blades ride the waves without the swimmer's large bow wave.
export function floatingGarden(){
  const group=new T.Group(), root=put(group,new T.Group());
  root.name='The other ocean';
  const sky={},settle=forest(root,sky);
  put(group,new T.HemisphereLight(0xc8e3ff,0x165a61,.79));
  const key=put(group,new T.DirectionalLight(0xffdb9e,4.4),[-6,5.5,-12]);
  put(group,key.target,[1,0,-3]);
  put(group,new T.DirectionalLight(0x8dbff2,1.04),[2,3,2]);
  Object.assign(key.shadow.camera,{left:-8,right:8,top:5.5,bottom:-5.5,near:.1,far:28});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1536,1536);
  key.shadow.bias=-.00018;
  key.shadow.normalBias=.004;
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  function lightFrom(ocean){
    const {wave,speed,tideTime,mirror,scale}=ocean.uniforms;
    Object.assign(sky,{starMirror:mirror,skyScale:scale});
    // Share the deformation with the depth pass, otherwise the shadow
    // slips off the blade as it rides a crest.
    depth.defines={TRAINS:ocean.defines.TRAINS,MEAN_SEA_LEVEL:1};
    depth.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{wave,speed,tideTime});
      shader.vertexShader=seaMotion+shader.vertexShader.replace('#include <project_vertex>',drift(false));
    };
    const [roots,blades]=root.children;
    roots.castShadow=false;
    blades.customDepthMaterial=depth;
  }
  return {group,root,key,lightFrom,skin:()=>true,uniforms:{},
    wake:{field:'',lift:'float localLift(vec2 p,float time){return 0.;}\n'},
    dispose(){key.shadow.dispose();depth.dispose();},
    update(time){if(root.visible)settle(time);}};
}
