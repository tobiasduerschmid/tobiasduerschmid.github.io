// Keep the original sand, its grain-to-normal registration and its evolving
// ridges. Vary the spacing in metres rather than laying the same square
// under every part of the bay. The two shears are invertible and the exact
// same bed coordinate is used for geometry, shadowing and surface colour.
import * as T from '/three/three.module.js';

const bedShape=`
  vec2 currentBend(vec2 p){
    p.x+=.093*sin(1.71*p.y+.51*sin(2.96*p.y))+.145*sin(.79*p.y+.38);
    p.y+=.075*sin(2.21*p.x+.72)+.126*sin(.95*p.x-.59);
    return p;
  }
  vec2 bedPlace(vec2 p) {
    p=currentBend(p);`;

const sandShape=`
  uniform mat3 normalMatrix;
  // Each grain and its glint travel together. Bend the fine and coarse
  // strata independently so a shell doesn't recur beside the same grains.
  vec2 stratum(vec2 p){
    p.x+=.161*sin(1.35*p.y+.41*sin(2.31*p.y))+.28*sin(.812*p.y-.44);
    p.y+=.187*sin(1.54*p.x+.11)+.29*sin(.67*p.x+.37);
    return p;
  }
  vec3 sandHere() {`;

function bedMaterial(shader){
  const surface='vec2 bedPlace(vec2 p) {';
  shader.vertexShader=shader.vertexShader.replace(surface,bedShape);
  shader.fragmentShader=shader.fragmentShader
    .replace(surface,bedShape)
    .replace('vec3 sandHere() {',sandShape)
    .replace('slopeOfSand=vec3(-here.g,1.,-here.b)',`
      // Chain rule for the two shears in currentBend. The moving light
      // catches the same face as the displaced geometry at the crest.
      float dx=.093*cos(1.71*p.y+.51*sin(2.96*p.y))*(1.71+.51*2.96*cos(2.96*p.y))
                  +.145*.79*cos(.79*p.y+.38);
      float u=currentBend(p).x;
      float dy=.075*2.21*cos(2.21*u+.72)+.126*.95*cos(.95*u-.59);
      float gx=here.g+dy*here.b;
      slopeOfSand=vec3(-gx,1.,-here.b-gx*dx)`)
    .replace('mat3(viewMatrix)*slopeOfSand','normalMatrix*slopeOfSand')
    .replace('float blend=smoothstep(.35,.65,texture2D(kindMap,p*.71).b);',`
      g=stratum(g);
      g2=stratum(g2);
      float blend=smoothstep(.35,.65,texture2D(kindMap,stratum(p*.71)).b);`)
    .replace('vec4 piece=texture2D(coarseForm,c);','c=stratum(c); vec4 piece=texture2D(coarseForm,c);')
    .replace('texture2D(kindMap,p*.083)','texture2D(kindMap,stratum(p*.083))')
    .replace('texture2D(kindMap,mat2(.8,.6,-.6,.8)*p*.37)','texture2D(kindMap,stratum(mat2(.8,.6,-.6,.8)*p*.37))');
  if(!shader.fragmentShader.includes('c=stratum(c)') || !shader.vertexShader.includes('currentBend(p)')){
    throw Error('Paradise sand and height field disagree');
  }
}

// The same water parcel bends the caustics above the fish, coral and bed.
// Specialize only this set's materials, never the global Three shader chunk.
export function reefLight(scene){
  const optics=T.ShaderChunk.fog_pars_fragment.replace('float fine=netPicture(q/12.,0.,lod);',`
    q.x+=.131*sin(1.14*q.y+.48*sin(1.53*q.y))+.217*sin(.571*q.y+.29);
    q.y+=.137*sin(1.251*q.x-.39)+.328*sin(.31*q.x);
    float fine=netPicture(q/12.,0.,lod);`);
  const seen=new Set();
  scene.traverse(mesh=>{
    const m=mesh.material;
    if(!mesh.isMesh||!m?.isMeshStandardMaterial||seen.has(m))return;
    seen.add(m);
    const bed=!!mesh.geometry.attributes.wide;
    const compile=m.onBeforeCompile;
    const signature=m.customProgramCacheKey()+'/paradise-'+(bed?'bed':'light');
    m.customProgramCacheKey=()=>signature;
    m.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      if(bed)bedMaterial(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_pars_fragment>',optics);
    };
  });
}
