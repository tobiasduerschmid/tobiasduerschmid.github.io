// Inscribed with the original astronomical digits. The page genuinely ends
// in the glass. Its right half contains only inclusions and the lamplight.
import * as T from '/three/three.module.js';
import {pageOfSigns,signTable,pointsOfSign} from '/js/glass-signs.mjs';
import {sequence} from '/js/sea.mjs';
import {model} from '/js/assets.mjs';
import {put} from './film-forms.mjs';

export const plateSize=[.452,.2595,.0088];
export async function readingGlass(scene){
  const pane=put(scene,new T.Group(),[.689,1.326,.246]);
  pane.name='Reading glass';
  const glass=await model('glass-plate');
  const [w,h,d]=plateSize;
  const shape=glass.clean.clone().scale(w/.3,h/.3,d/.018);
  const holder=new T.Mesh(shape,new T.MeshPhysicalMaterial({
    color:0x638cbb,metalness:.45,roughness:.12,transparent:true,opacity:.28,depthWrite:false,
    clearcoat:1,clearcoatRoughness:.28,side:T.DoubleSide
  }));
  holder.renderOrder=1;
  pane.add(holder);
  return {pane,holder};
}

export function writing(){
  const dust=sequence(513);
  const rows=pageOfSigns(931,[-.207,-.11,.002,.108],.00805);
  const {values}=signTable();
  const data=[];
  for(let i=0;i<rows.length;i+=4){
    const [x,y,scale,digit]=rows.subarray(i,i+4);
    if(x>-.033&&y<-.091)continue;
    const glow=.64+.45*dust();
    for(let k=0;k<pointsOfSign;k++){
      const slot=4*(digit*pointsOfSign+k);
      data.push(x+values[slot]*scale,y+values[slot+1]*scale,
        .00031*dust()+.0016,glow*(.81+.32*dust()));
    }
  }
  // Two fine ruled margins, with an index mark every twelve places.
  for(let i=0;i<1280;i++){
    const x=.416*(i/1279-.5);
    for(const s of [-1,1])data.push(x,s*.1125,.0017,i%65<2?1.22:.32);
  }
  for(let i=0;i<7000;i++){
    data.push(.442*(dust()-.5),.25*(dust()-.5),.007*(dust()-.5),-.1-.61*dust()**7);
  }
  return data;
}
export function laserDots(pane){
  const buffer=new T.InterleavedBuffer(new Float32Array(writing()),4);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0));
  geo.setAttribute('glow',new T.InterleavedBufferAttribute(buffer,1,3));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{screen:{value:900},light:{value:1},time:{value:0}},
    vertexShader:`
      attribute float glow;
      uniform float screen,light,time;
      varying vec3 dye;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        float size=.00042*screen*projectionMatrix[1][1]/-p.z;
        float scintillation=sin(dot(position,vec3(127.2,14.,-9.))+.57*time);
        float hot=(.56+.43*smoothstep(-.19,.01,position.x))*(.93+.074*scintillation);
        vec3 gold=vec3(1.46,.84,.39),blue=vec3(.37,.86,1.44);
        vec3 tint=mix(gold,blue,smoothstep(-.24,-.10,position.x));
        float grain=step(glow,.0);
        gl_PointSize=clamp(size*(1.+grain*.39),1.,9.);
        float opacity=min(1.,pow(size/gl_PointSize,2.));
        dye=tint*abs(glow)*hot*opacity*light*mix(1.,.36+.26*scintillation,grain);
      }`,
    fragmentShader:`
      varying vec3 dye;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float g=dot(q,q);
        gl_FragColor=vec4(dye*(.96*exp(-4.3*g)+.07*exp(-g)),1.);
      }`
  });
  const text=put(pane,new T.Points(geo,mat));
  text.renderOrder=5;
  text.name='Last transmission • twelve digits';
  const size=new T.Vector2();
  text.onBeforeRender=r=>{mat.uniforms.screen.value=r.getRenderTarget()?.height??r.getDrawingBufferSize(size).y;};
  return (t,light=1)=>{
    mat.uniforms.time.value=t;
    mat.uniforms.light.value=light;
  };
}
