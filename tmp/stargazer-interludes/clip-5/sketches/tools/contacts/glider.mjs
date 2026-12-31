// Read the fins, eyes and body of each glider in its actual swimming
// pose. Both the hero and the schools use the same material animation.
import * as T from '/three/three.module.js';
import {components} from '../sets/pose.mjs';
import {feedback} from './feedback.mjs';
import {topology,surface,visit} from './surface.mjs';

const rigs=new WeakMap(), resting=new WeakMap();
const flank=name=>/^(?:Mantle|Scales)\b/.test(name);
export const isGlider=mesh=>mesh.material.defines?.RIB_COUNT!=null;

function rest(g){
  if(!resting.has(g))resting.set(g,surface(topology(g.index.array),components(g.attributes.position)));
  return resting.get(g);
}

// The rods start inside the mantle. Find the sewn edge on the actual
// rest surfaces once, including the row where the pectoral fin pivots.
// Keep those faces in all tests except against their own attachment.
export function finParts(mesh){
  const g=mesh.geometry, sheet=rest(g);
  if(!Number(mesh.material.defines.RIB_COUNT))return [{
    part:'trunk',flank:flank(mesh.name),shape:sheet.shape
  }];
  const part=mesh.name.replace(/ rods$/,''), seam=[], tip=[];
  const {faces}=sheet.shape, joined=new Set();
  for(const other of mesh.parent.children){
    if(!flank(other.name))continue;
    visit(sheet,rest(other.geometry),(_,face)=>{
      for(let i=face;i<face+3;i++)joined.add(faces[i]);
    });
  }
  const hinge=v=>joined.has(v)||g.attributes.uv.getY(v)===0;
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2];
    const patch=hinge(a)||hinge(b)||hinge(c)?seam:tip;
    patch.push(a,b,c);
  }
  if(!tip.length)throw Error('Fin has no free surface on '+mesh.name);
  const parts=[{part,shape:topology(tip)}];
  if(seam.length)parts.push({part,seam:true,shape:topology(seam)});
  return parts;
}

function prepare(mesh){
  const {geometry,material}=mesh;
  const state={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader,vertexShader:`
    void main(){
      vec3 objectNormal=vec3(0.,1.,0.);
      #include <beginnormal_vertex>
      #include <begin_vertex>
      place=transformed;
      gl_Position=vec4(place,1.);
    }
    // lighting only
    #include <project_vertex>`};
  material.onBeforeCompile(state);
  const prefix=['#define varying out','in vec3 position; out vec3 place; const vec2 uv=vec2(0.);'];
  if(mesh.isInstancedMesh)prefix.push('#define USE_INSTANCING');
  for(const field of ['PECTORAL','OPERCULUM'])if(material.defines[field])prefix.push('#define '+field);
  const source=prefix.join('\n')+'\n'+state.vertexShader.split('// lighting only')[0].replace('#include <beginnormal_vertex>','');
  const {gl,use,location,read}=feedback(geometry,source);
  const controls=['phase','flex','fold'].map(name=>[location(name),state.uniforms[name]]);
  const parts=finParts(mesh),stride=geometry.attributes.position.count*3;
  return ()=>{
    use();
    for(const [loc,item] of controls)if(loc)gl.uniform1f(loc,item.value);
    const all=read(mesh.isInstancedMesh?mesh.count:1);
    return id=>({parts,positions:all.subarray(id*stride,(id+1)*stride)});
  };
}

export function gliders(mesh){
  if(!rigs.has(mesh))rigs.set(mesh,prepare(mesh));
  return rigs.get(mesh)();
}
