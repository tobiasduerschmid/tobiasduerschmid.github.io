// A tail is carried along by its base. Sample each swimmer's earlier
// bearings and transverse slip in the water, before projecting either sea.
import * as T from '/three/three.module.js';

const rate=12;
const stride=7; // centre, unit vector pointing aft, half-span

// Integrate changes in tangent, not displacements of the tip. The wave
// already in the skin rides on the bent centreline. The slope starts at
// zero where the narrow tail leaves the mantle.
const trailing=`
vec3 trailingTangent(float along, float bend, vec4 load, float reach) {
  float u=clamp(along/reach,0.,1.);
  vec2 drift=mix(2.*u*load.xy,load.zw, u*u);
  vec3 rest=vec3(bend*(.92+along),0.,1.);
  return normalize(rest+vec3(drift,0.))-normalize(rest);
}
vec3 followWater(vec3 p, float bend, vec4 load) {
  float l=p.z-.72;
  float reach=2.06*build.y*(1.-.36*child);
  return l*(.27777778*trailingTangent(.11270167*l,bend,load,reach)
           +.44444444*trailingTangent(.5*l,bend,load,reach)
           +.27777778*trailingTangent(.88729833*l,bend,load,reach));
}
`;

function attach(mesh){
  const count=mesh.isInstancedMesh?mesh.count:1;
  const directions=Array.from({length:count},()=>new T.Vector4(0,0,0,0));
  const slot=mesh.isInstancedMesh?'gl_InstanceID':'0';
  const flex='vec3 flex(vec3 p) {';
  const anchor='if (laid.x + laid.y > 0.)';
  const adapt=source=>{
    if(!source.includes(flex)||!source.includes(anchor))throw Error('Unexpected swimmer skin');
    return source.replace(flex,`uniform vec4 tailDirections[${count}];\n`+trailing+flex)
      .replace(anchor,`if (p.z>.72 && abs(p.x)<.16)
        q += followWater(p,bend,tailDirections[${slot}])*(1.-smoothstep(.09,.16,abs(p.x)));
      `+anchor);
  };
  const uniforms={tailDirections:{value:directions}};
  for(const mat of [mesh.material,mesh.customDepthMaterial,mesh.customDistanceMaterial]){
    const before=mat.onBeforeCompile, key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-tail-'+count+'-'+slot;
    mat.onBeforeCompile=function(shader,renderer){
      before.call(this,shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=adapt(shader.vertexShader);
    };
    mat.needsUpdate=true;
  }
  // Points of bioluminescence must follow the same curve as the skin.
  if(!mesh.isInstancedMesh){
    const lamps=mesh.parent.children.find(o=>o.name==='lamps')?.material;
    if(lamps){
      Object.assign(lamps.uniforms,uniforms);
      lamps.vertexShader=adapt(lamps.vertexShader);
      lamps.needsUpdate=true;
    }
  }
  return directions;
}

const axis=new T.Vector3(),old=new T.Vector3(),slip=new T.Vector3();
function delayed(a,b,later,i,now,scale,strength,out){
  const k=i*stride;
  if(a[k+6]<.05||b[k+6]<.05)return out.set(0,0);
  old.fromArray(a,k+3).lerp(axis.fromArray(b,k+3),later);
  slip.fromArray(a,k).lerp(axis.fromArray(b,k),later).sub(axis.setFromMatrixPosition(now));
  // Flow down the body straightens it. Sideways motion keeps the end
  // of the tail in the water the swimmer just displaced.
  old.addScaledVector(slip,.46/scale);
  const x=old.dot(axis.setFromMatrixColumn(now,0))/scale;
  const y=old.dot(axis.setFromMatrixColumn(now,1))/scale;
  const along=Math.max(0,old.dot(axis.setFromMatrixColumn(now,2))/scale);
  const gain=strength/Math.hypot(.58,.42*along,.87*x,.87*y);
  return out.set(x*gain,y*gain);
}

// The fleet is reparented at the crossing. Measure everything relative
// to its parent, keeping the same coordinates on both sides of the glass.
// The pilot has an independent course in these coordinates.
export function withCurrent(root,pose,pilot){
  const rows=[];
  function register(mesh,lead=false){
    const loads=attach(mesh);
    loads.forEach((load,slot)=>rows.push({mesh,load,slot,lead}));
  }
  root.traverse(mesh=>{
    if(mesh.geometry?.attributes.held&&mesh.geometry.attributes.bones)register(mesh);
  });
  if(pilot)register(pilot.mesh,true);
  const local=new T.Matrix4(),m=new T.Matrix4(),pilotMatrix=new T.Matrix4();
  const middle=new T.Vector2(),tip=new T.Vector2();
  function matrices(t,visit){
    pose(t);
    root.updateWorldMatrix(true,true);
    if(root.parent)local.copy(root.parent.matrixWorld).invert();
    else local.identity();
    if(pilot){
      const {place,turn}=pilot.course(t);
      pilotMatrix.compose(axis.fromArray(place),turn,pilot.mesh.parent.scale);
    }
    rows.forEach((row,i)=>{
      const {mesh,slot,lead}=row;
      if(lead)m.copy(pilotMatrix);
      else {
        if(mesh.isInstancedMesh)mesh.getMatrixAt(slot,m);
        else m.identity();
        m.premultiply(mesh.matrixWorld).premultiply(local);
      }
      visit(row,i,m.getMaxScaleOnAxis());
    });
  }
  const cache=new Map();
  function sample(frame){
    if(cache.has(frame))return cache.get(frame);
    const data=new Float32Array(rows.length*stride);
    matrices(frame/rate,(_,i,size)=>{
      const k=i*stride;
      axis.setFromMatrixPosition(m).toArray(data,k);
      axis.setFromMatrixColumn(m,2).normalize().toArray(data,k+3);
      data[k+6]=size;
    });
    cache.set(frame,data);
    return data;
  }
  return time=>{
    const end=Math.floor(time*rate),start=end-7;
    for(const key of cache.keys())if(key<start||key>end)cache.delete(key);
    for(let n=start;n<=end;n++)sample(n);
    // Pose the exact requested moment last. No dependence on the order
    // of playback, frame rate or the previous reflection pass.
    matrices(time,({load,lead},i,size)=>{
      if(size<.05){load.set(0,0,0,0);return;}
      const length=T.MathUtils.clamp(Math.sqrt(size),.66,1.19);
      const mid=time*rate-1.86*length,far=time*rate-5.6*length;
      const a=Math.floor(mid),b=Math.floor(far);
      delayed(cache.get(a),cache.get(a+1),mid-a,i,m,size,lead?.91:.54,middle);
      delayed(cache.get(b),cache.get(b+1),far-b,i,m,size,lead?1.18:.78,tip);
      load.set(middle.x,middle.y,tip.x,tip.y);
    });
  };
}
