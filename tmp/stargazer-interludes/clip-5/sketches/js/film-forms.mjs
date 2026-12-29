// Small-scale construction for the grown objects in the sea. Dimensions are in metres.
import * as T from '/three/three.module.js';
import { lots } from './draft-kit.mjs';
export const tau = 2*Math.PI;
export const vec = (...xyz) => new T.Vector3(...xyz);
export function put(parent, item, xyz = [0,0,0]) {
  item.position.set(...xyz);
  parent.add(item);
  return item;
}
export function form(parent, geometry, material, xyz) {
  const mesh = put(parent, new T.Mesh(geometry, material), xyz);
  mesh.receiveShadow = true;
  mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial;
  return mesh;
}
export function oval(parent, material, centre, radii, segments = 32) {
  const egg = form(parent, new T.SphereGeometry(1, segments, segments/2), material, centre);
  egg.scale.set(...radii);
  return egg;
}
export function hoop(parent, material, { radius, gauge, at, segments = 128, sides = 12 }) {
  return form(parent, new T.TorusGeometry(radius, gauge, sides, segments), material, at);
}
export function turn(parent, material, profile, segments = 96) {
  return form(parent, new T.LatheGeometry(profile.map(([r,h]) => new T.Vector2(r,h)), segments), material);
}
/** A smooth patch. Rows run along the first parameter. Point returns an XYZ triple. */
export function skin(rows, columns, point) {
  const p = [], uv = [], index = [];
  for (let i=0; i<=rows; i++) for (let j=0; j<=columns; j++) {
    const u=i/rows, v=j/columns;
    p.push(...point(u,v));
    uv.push(u,v);
    if (i===rows || j===columns) continue;
    const a=i*(columns+1)+j, b=a+columns+1;
    index.push(a,b,a+1, b,b+1,a+1);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(p,3));
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}
/** Tapered limbs follow the centreline, including their oval joints. */
export function grow(parent, material, points, radius, { steps=36, sides=12, closed=false }={}) {
  const path = new T.CatmullRomCurve3(points.map(p=>vec(...p)),closed);
  const geometry = new T.TubeGeometry(path, steps, 1, sides, closed);
  const { position, normal } = geometry.attributes;
  for (let i=0; i<=steps; i++) {
    const t=i/steps, centre=path.getPointAt(t), r=typeof radius==='function' ? radius(t) : radius;
    for(let j=0; j<=sides; j++) {
      const k=i*(sides+1)+j;
      const p=vec().fromBufferAttribute(normal,k).multiplyScalar(r).add(centre);
      position.setXYZ(k,p.x,p.y,p.z);
    }
  }
  if(typeof radius==='function') geometry.computeVertexNormals();
  return form(parent, geometry, material);
}
export function scatter(parent, geometry, material, matrices) {
  const mesh = put(parent,new T.InstancedMesh(geometry,material,matrices.length));
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.receiveShadow = true;
  mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial;
  return mesh;
}
export function pose(xyz, rotation=[0,0,0], scale=[1,1,1]) {
  return new T.Matrix4().compose(vec(...xyz), new T.Quaternion().setFromEuler(new T.Euler(...rotation)),vec(...scale));
}
export function moteField({parent,centre,extent,count,seed=280,light,grain=.006}) {
  const rnd=lots(seed), p=[], tint=[], size=[];
  for(let i=0; i<count; i++){
    const xyz=centre.map((x,j)=>x+(rnd()-.5)*extent[j]);
    p.push(...xyz);
    tint.push(...light(...xyz).map(n=>n*(.18+.8*rnd())));
    size.push(grain*(.6+1.7*rnd()**4));
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(p,3));
  shape.setAttribute('tint',new T.Float32BufferAttribute(tint,3));
  shape.setAttribute('diameter',new T.Float32BufferAttribute(size,1));
  const material=new T.ShaderMaterial({
    uniforms:{high:{value:1080}}, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 tint; attribute float diameter; uniform float high; varying vec3 lit;
    void main(){
      vec4 q=modelViewMatrix*vec4(position,1.);
      float w=diameter*projectionMatrix[1][1]*high/max(.3,-q.z);
      gl_PointSize=clamp(w,1.65,high*.006);
      lit=tint*min(1.,w/gl_PointSize)*smoothstep(.25,1.8,-q.z);
      gl_Position=projectionMatrix*q;
    }`,
    fragmentShader:`varying vec3 lit;
    void main(){vec2 d=gl_PointCoord-.5; gl_FragColor=vec4(lit*(1.-smoothstep(.01,.25,dot(d,d))),1.);}`
  });
  const silt=put(parent,new T.Points(shape,material));
  silt.onBeforeRender=renderer=>{material.uniforms.high.value=renderer.getRenderTarget()?.height ?? 1080;};
  return silt;
}
