// Only the Listeners breaking the night surface carry an air/water film.
// The same moving skeleton drives the skin, droplets and their reflection.
import * as T from '/three/three.module.js';
import {waterline} from '../film-waterline.mjs';
import {swimming} from '../pair-stroke.mjs';
import {patched} from '/js/reef-surface.mjs';
import {lots} from '../draft-kit.mjs';

// The wet edge follows the articulated wing and actual swell in both
// cameras. Thin films tighten the specular return just above the water.
function wetSkin(material) {
  patched(material,'night sea',{
    fragment:{
      clearcoat_normal_fragment_maps:`
        float wet=smoothstep(-.004,.032,airHeight);
        float clinging=exp(-19.*max(.0,airHeight));
        roughnessFactor=max(.24,roughnessFactor*(.923-.16*wet)-.058*clinging);
        skin.reflection+=vec3(.004,.011,.016)*wet;`,
      opaque_fragment:`
        float blur=max(.001,fwidth(airHeight));
        float height=airHeight+.0027*(texture2D(fine,vSkin*4.3).z-.51);
        float edge=1.-smoothstep(.0016,.0056+blur,abs(height-.0038));
        float hold=1.-smoothstep(.006,.024,abs(height));
        vec3 rim=mix(vec3(.031,.24,.36),vec3(.48,.31,.123),smoothstep(.02,.88,normal.x));
        gl_FragColor.rgb*=1.-.31*hold;
        gl_FragColor.rgb+=rim*edge*min(1.,.0053/blur)*(.41+.34*wet);`
    }
  });
}

function seats(body) {
  const {position,normal,bones,held,uv}=body.geometry.attributes;
  const rng=lots(14327), anchors=[], directions=[], joints=[], weights=[], radius=[];
  // The dense skin provides physical attachment sites. Use a spatial sieve
  // so a seam or a denser set of knuckles never turns into a string of pearls.
  const taken=new Set();
  for(let i=0;i<position.count;i++){
    const limb=uv.getX(i)>.634;
    if(limb&&position.getX(i)<0)continue;
    if(!limb&&(normal.getY(i)<.12||position.getZ(i)>.64))continue;
    if(rng()>(limb ? .015 : .035))continue;
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const scale=limb?73:28;
    const cell=Math.floor(x*scale)+256*Math.floor(y*scale)+65536*Math.floor(z*scale);
    if(taken.has(cell))continue;
    taken.add(cell);
    anchors.push(x,y,z);
    directions.push(normal.getX(i),normal.getY(i),normal.getZ(i));
    for(let j=0;j<4;j++){
      joints.push(bones.getComponent(i,j));
      weights.push(held.getComponent(i,j));
    }
    radius.push((limb ? .00067 : .00083)+(limb ? .00156 : .00278)*rng()**3);
  }
  const sphere=new T.SphereGeometry(1,7,5);
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(sphere.index);
  geo.setAttribute('position',sphere.attributes.position);
  const attribute=(name,values,n)=>geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),n));
  attribute('rootAt',anchors,3);
  attribute('outer',directions,3);
  attribute('rootJoints',joints,4);
  attribute('rootWeights',weights,4);
  attribute('radius',radius,1);
  geo.instanceCount=radius.length;
  return geo;
}

function beads(actor,trains,uniforms) {
  const body=actor.getObjectByName('Swimmer');
  const skeleton=actor.getObjectByName('lamps').material.uniforms;
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{...uniforms,...skeleton},
    defines:{BRACED_WRISTS:1,TRAINS:trains},
    vertexShader:`
      #define bones rootJoints
      #define held rootWeights
      ${swimming}
      #undef held
      #undef bones
      ${waterline}
      attribute vec3 rootAt,outer;
      attribute float radius;
      varying vec3 towards,shineNormal;
      void main() {
        vec3 root,up;
        pose(rootAt,outer,root,up);
        vec3 base=(modelMatrix*vec4(root,1.)).xyz;
        vec3 n=normalize(mat3(modelMatrix)*up);
        float high=aboveSea(base);
        float size=radius*length(modelMatrix[0].xyz)*smoothstep(.001,.021,high);
        vec3 sphere=position;
        // Surface tension flattens the bead. The larger beads stretch
        // downhill in the tangent plane. Apply the inverse to the normal.
        vec3 downhill=vec3(0.,-1.,0.)+n*n.y;
        float stretch=.51*smoothstep(.0009,.0033,radius);
        vec3 sag=stretch*downhill*dot(downhill,sphere);
        vec3 surface=base+size*(sphere+sag+n*(.12-.38*dot(sphere,n)));
        towards=cameraPosition-surface;
        shineNormal=sphere+n*.613*dot(sphere,n)-sag/(1.+stretch*dot(downhill,downhill));
        gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
      }`,
    fragmentShader:`
      varying vec3 towards,shineNormal;
      void main(){
        vec3 n=normalize(shineNormal), v=normalize(towards);
        vec3 light=reflect(-v,n);
        float rim=pow(1.-clamp(dot(n,v),0.,1.),2.3);
        float silver=pow(max(0.,dot(light,normalize(vec3(.48,1.,.37)))),27.);
        float amber=pow(max(0.,dot(light,normalize(vec3(-.58,.32,-.91)))),15.);
        float sky=smoothstep(.07,.98,light.y);
        vec3 glint=vec3(.085,.242,.34)*rim+vec3(.67,.91,1.3)*silver+vec3(1.83,.83,.22)*amber;
        glint+=vec3(.024,.081,.12)*sky;
        gl_FragColor=vec4(glint,min(1.,.11+.56*rim+1.2*(silver+amber)+.25*sky));
      }`
  });
  const drops=new T.Mesh(seats(body),material);
  drops.name='Beads on the raised hand and wings';
  drops.frustumCulled=false;
  drops.renderOrder=1;
  // Keep the instanced coating out of the stand-alone geometry transfer.
  // Its unscaled source sphere is one metre in radius.
  drops.userData.onStage=()=>null;
  actor.add(drops);
}

export function shore(scene){
  const swimmers=scene.getObjectByName('Listening at the surface');
  const {defines:{TRAINS},uniforms:{wave,speed,tideTime}}=scene.getObjectByName('Sea of Paradise').material;
  const sea={wave,speed,tideTime};
  for(const actor of swimmers.children)wetSkin(actor.getObjectByName('Swimmer').material);
  beads(swimmers.children[0],TRAINS,sea);
}
