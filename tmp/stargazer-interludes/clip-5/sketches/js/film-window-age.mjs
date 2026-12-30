// Deposits collect against the sheltered lip and lie in the direction
// of the current. Their positions stay fixed in the local frame of the prop.
import * as T from '/three/three.module.js';
import {lots} from './draft-kit.mjs';
import {centre,copperLine} from './film-window-chasing.mjs';
import {pose,scatter,tau} from './film-forms.mjs';

export function crust(root) {
  const random=lots(27465);
  const pieces=[];
  const up=[];
  const colours=[];
  const palette=[0x7f8370,0xaa9062,0x766752,0x5d8078,0xb8b49d];
  const [x0,y0,z0]=centre;
  for(const side of [-1,1]){
    for(let i=0;i<11;i++){
      const anchor=-.774+1.526*(i+random()*.67)/11;
      const span=.041+.093*random();
      const count=13+Math.floor(31*random());
      for(let j=0;j<count;j++){
        const f=random(), dx=anchor+span*(f-.5),x=x0+dx;
        const rise=.192-.035*random()**2*(1-f);
        const y=y0+.0049*dx+.0037*Math.cos(4*dx)+side*rise;
        const z=z0+copperLine(x)+.0175-.017*rise*rise;
        const r=(.0019+.0091*random()**1.55)*(1.31-.96*f);
        pieces.push(pose([x,y,z-.22*r],[.23*(random()-.5),.14*x,tau*random()],
          [r*1.5,r,.35*r+.0014]));
        colours.push(new T.Color(palette[Math.floor(random()*palette.length)]));
      }
    }
  }
  const mineral=new T.MeshStandardMaterial({roughness:.81,metalness:.09});
  const chips=scatter(root,new T.IcosahedronGeometry(1,1),mineral,pieces);
  colours.forEach((c,i)=>chips.setColorAt(i,c));
  chips.name='Mineral deposits behind the lip';
  // Only a few faceted grains stand proud enough to catch the moving beam.
  for(let i=0;i<96;i++){
    const x=x0+1.64*(random()-.5),r=.0016+.005*random()**2;
    const y=y0+.0049*(x-x0)+.0037*Math.cos(4*(x-x0))+.256;
    up.push(pose([x,y,z0+copperLine(x)-.027+.029*random()],
      [random()-.5,tau*random(),.61*(random()-.5)],[.62*r,1.48*r,r]));
  }
  const salt=new T.MeshStandardMaterial({color:0x958b6a,roughness:.53,metalness:.26,flatShading:true});
  scatter(root,new T.CylinderGeometry(.29,1,1.7,5),salt,up).name='Grains on the high edge';
}

// The probe's broad reflection is interrupted by old mineral veins.
// Work in metres on a cylinder so the stain crosses a join in the pane.
const sediment=`
  float siltHash(vec2 id){
    vec3 r=fract(id.xyx*vec3(.1061,.1087,.0919));
    r+=dot(r,r.zxy+27.47);
    return fract((r.x+r.y)*r.z);
  }
  float wornGlass(vec2 p){
    vec2 tile=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    float a=mix(siltHash(tile),siltHash(tile+vec2(1.,0.)),u.x);
    float b=mix(siltHash(tile+vec2(0.,1.)),siltHash(tile+vec2(1.)),u.x);
    return mix(a,b,u.y);
  }
`;

export function markGlass(shader){
  shader.fragmentShader=sediment+shader.fragmentShader
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 shellPoint=vec2(7.08*atan(across.x,across.z),across.y);
      float stain=wornGlass(shellPoint*3.79);
      vec2 channel=shellPoint*vec2(3.44,19.72);
      float stria=wornGlass(channel+1.81*stain);
      float grit=wornGlass(shellPoint*92.7+stria*1.37);
      float scaleLoss=1.-smoothstep(.61,1.7,length(fwidth(shellPoint))*171.);
      float sedimentMix=.58*stain+.33*stria+.18*grit;
      float rime=smoothstep(.56,.83,sedimentMix);
      float pits=scaleLoss*smoothstep(.62,.85,wornGlass(shellPoint*172.1+stain));
      diffuseColor.rgb*=.65+.41*stain+.43*grit+.29*stria;
      diffuseColor.rgb+=vec3(.024,.039,.032)*rime+vec3(.021,.015,.007)*pits*(.1+.9*rime);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.527+.27*rime+.115*stria+.17*pits,.48,.93);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 arch=normalize(mat3(viewMatrix)*vec3(across.x,.0,across.z));
      vec3 axis=mat3(viewMatrix)*vec3(.0,1.,.0);
      vec3 scratch=axis*(grit-.5)+cross(arch,axis)*(stria-.5);
      normal=normalize(.36*normal+.64*arch+.105*scratch);
    `);
}
