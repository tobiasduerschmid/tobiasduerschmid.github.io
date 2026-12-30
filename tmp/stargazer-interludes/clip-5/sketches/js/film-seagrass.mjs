// Tender growth from a single pale node. The midrib, side veins and thin
// margins are shared by the cutting in the Skeptic's hand and its descendants.
import * as T from '/three/three.module.js';
import {skin,form,grow,oval,put,scatter,vec,tau} from './film-forms.mjs';
import {lots} from './draft-kit.mjs';
import {fade} from './film-architect-camera.mjs';

function blade(seed,rows=42,columns=10) {
  const sweep=.37+.27*Math.cos(3.79*seed), twist=.7+Math.sin(seed)*.72;
  const leaf=skin(rows,columns,(s,t)=>{
    const r=t*2-1,roll=s*twist+.16*Math.sin(7*s+seed);
    const width=.074*(.36+.64*Math.sin(2.36*s)**.7)*(1-s**4)**.57*(1+.04*Math.cos(23*s));
    const edge=.021*Math.abs(r)**1.54+.013*r*r*Math.sin(25*s+seed);
    const x=width*r;
    return [x*Math.cos(roll)-edge*Math.sin(roll)+.072*s*Math.sin(7.8*s+seed),
      s*(1-.19*s**3),x*Math.sin(roll)+edge*Math.cos(roll)+s*s*sweep];
  });
  const shade=[],uv=leaf.attributes.uv;
  for(let j=0;j<uv.count;j++){
    const tip=uv.getX(j),r=Math.abs(2*uv.getY(j)-1);
    const f=.65+.29*tip+.42*(r>.93)+.91*(r<.031);
    shade.push(.125*f*(.35+tip),.56*f,.128*f*(1-tip*.64));
  }
  leaf.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  return leaf;
}
function fineLeaf(clock,meadow=false){
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    color:0xb6d9b5,roughness:.47,emissive:0x102607,emissiveIntensity:meadow?.34:.13});
  material.onBeforeCompile=shader=>{
    shader.uniforms.growthClock=clock;
    shader.vertexShader='varying vec2 bladeUv; uniform float growthClock;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      bladeUv=uv;
      #ifdef USE_INSTANCING
        float t=growthClock+.69*instanceMatrix[3].x+.54*instanceMatrix[3].z;
        transformed.x+=uv.x*uv.x*(.077*sin(7.7*uv.x-t*1.6)+.089*sin(.97*t));
        transformed.z+=.064*uv.x*sin(.81*t+3.43*uv.x);
      #endif`);
    shader.fragmentShader='varying vec2 bladeUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float mid=abs(bladeUv.y*2.-1.);
      float phase=bladeUv.x*215.-mid*9.8+sin(37.*bladeUv.x);
      float vein=pow(.5+.5*sin(phase),13.)*.09;
      float flute=pow(.5+.5*sin(mid*51.3+.46*sin(phase)),4.);
      float fibers=pow(.5+.5*cos(211.*mid+1.72*sin(phase)),3.);
      diffuseColor.rgb*=.77+.28*flute+.19*fibers;
      float thin=.13*smoothstep(.89,1.,mid)+.29*exp(-62.*mid);
      diffuseColor.rgb+=vec3(.36,.68,.074)*(vein+thin);
      totalEmissiveRadiance+=diffuseColor.rgb*(.127+thin+vein);
      `);
  };
  return material;
}
// Use real moving vertices near the fingers. The blades keep the distant
// meadow's phase but now bend their normals and cast the same curved shadow
// as the visible leaf. Read from rest on every seek, even on reverse playback.
function cuttingBlade(g) {
  const {position,uv}=g.attributes;
  const rest=position.array.slice();
  position.setUsage(T.DynamicDrawUsage);
  g.attributes.normal.setUsage(T.DynamicDrawUsage);
  return t=>{
    const sway=.089*Math.sin(.97*t);
    let row=-1,dx,dz;
    for(let i=0;i<position.count;i++) {
      const u=uv.getX(i);
      if(u!==row){
        row=u;
        dx=u*u*(.077*Math.sin(7.7*u-t*1.6)+sway);
        dz=.064*u*Math.sin(.81*t+3.43*u);
      }
      position.setX(i,rest[3*i]+dx);
      position.setZ(i,rest[3*i+2]+dz);
    }
    position.needsUpdate=true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  };
}

export function sprig(scene) {
  const root=put(scene,new T.Group());
  root.name='A cutting from home';
  const blades=[],leaf=fineLeaf({value:0});
  const white=new T.MeshStandardMaterial({color:0xb1d88b,roughness:.67,emissive:0x25410f});
  for(let k=0;k<6;k++) {
    const length=[.76,.54,.67,.43,.53,.31][k];
    const bladeMesh=form(root,blade(k),leaf,[.016*Math.cos(k*2.4),.069-.009*k,.015*Math.sin(k*2.4)]);
    bladeMesh.name='Blade '+(k+1);
    blades.push(cuttingBlade(bladeMesh.geometry));
    bladeMesh.scale.set(.67,length,length*.81);
    bladeMesh.rotation.set(-.015+.053*k,2.4*k,.19*Math.cos(k),'YXZ');
    const turn=k*tau/6;
    // The rootlets gather in the cleft between the two pads. The fine
    // ends stream in the wake of the cutting as it leaves the hand.
    const x=Math.sin(turn), z=Math.cos(turn);
    grow(root,white,[[0,.041,0],[.0008*z,-.069,-.004],[.002*x,-.101,-.008],
      [.006*x,-.145,-.008+.012*z],[.014*x,-.19+.027*x,-.014+.02*z]],
      s=>.0088*(1-.88*s)).name='Rootlet '+(k+1);
  }
  oval(root,white,[0,.021,0],[.033,.089,.032],28).name='Stalk';
  return {root,sway(t){for(const bend of blades)bend(t);}};
}

export function forest(scene){
  const clock={value:0},leaves=fineLeaf(clock,true);
  const r=lots(31021),matrices=[],positions=[],tones=[];
  const moss=new T.MeshStandardMaterial({color:0x284510,emissive:0x22350a,roughness:.63});
  const rotation=new T.Quaternion();
  for(let i=0;i<494;i++){
    const a=tau*r(),offset=Math.sqrt(r()),x=10.79*offset*Math.cos(a),z=8.34*offset*Math.sin(a);
    const slope=.5+.5*Math.sin(.72*x+1.37*z+Math.sin(x));
    const height=.39+2.2*r()**1.33+.84*slope;
    const base=1.37-height;
    const radius=.021+.024*r();
    positions.push(new T.Matrix4().compose(vec(x,base+height*.29,z),new T.Quaternion(),vec(radius,.65*height,radius)));
    const n=4+Math.floor(9*r());
    for(let j=0;j<n;j++){
      const point=vec(x,base+height*.52*j/n,z);
      rotation.setFromEuler(new T.Euler(.47+.94*r(),2.4*j+r()*.45,.17*r(),'YXZ'));
      const size=(.43+.91*r())*(.41+height*.4);
      matrices.push(new T.Matrix4().compose(point,rotation,vec(.83+.83*size,size,size*.97)));
      const warmth=Math.sin(13*i+.83*z),brightness=.24+.72*(j/n)+.37*slope+.41*r();
      tones.push(new T.Color(1.2+warmth*.91,.84+.24*r(),1.51-warmth*1.2).multiplyScalar(brightness));
    }
  }
  const branches=scatter(scene,new T.CylinderGeometry(.44,.93,1,6),moss,positions);
  const pieces=scatter(scene,blade(2,14,4),leaves,matrices);
  branches.name='A billion springs';pieces.name='The returned forest';
  tones.forEach((t,i)=>pieces.setColorAt(i,t));
  const base=matrices.map(m=>m.clone());
  return time=>{
    clock.value=time;
    if(time<-.67){pieces.visible=branches.visible=false;return;}
    pieces.visible=branches.visible=true;
    const m=new T.Matrix4(),gain=vec();
    for(let i=0;i<base.length;i++){
      const key=base[i],x=key.elements[12];
      const amount=fade(.011*(x+11),1.76+.041*(x+11),time);
      m.copy(key).scale(gain.setScalar(.008+.992*amount));
      pieces.setMatrixAt(i,m);
    }
    pieces.instanceMatrix.needsUpdate=true;
  };
}
