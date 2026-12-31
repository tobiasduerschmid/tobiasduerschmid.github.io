// The school is already turning as we come alongside the ship. From
// outside we see the same sixty swimmers and the same moment as inside.
import * as T from '/three/three.module.js';
import {film} from '/js/light-fineness.mjs';
import {patched} from '/js/reef-surface.mjs';
import {shape} from '../pair-builder.mjs';
import {ship,water} from '../whirl-scene.mjs';
import {createCrew} from '../whirl-crew.mjs';
import {whirlCourses} from '../film-whirl-courses.mjs';
import {mark} from '../film-swimmers.mjs';
import {growEars} from '../film-listener-sign.mjs';

// Distance to the viewer-facing wall in the occupied part of the hull.
// Use the cylinder first, clipping to the plane of the end window. Then
// refine near the curved glass where the bay narrows onto the frame.
// Dimensions and section profile match starship_plan.py and crossing/hull.py.
const column=/* glsl */ `
  float inWater(vec3 p,vec3 eye){
    const float nave=${ship.nave}+.105;
    float distanceToEye=length(eye);
    vec3 view=eye/max(.001,distanceToEye);
    float along=dot(p.xz,view.xz), across=max(.00001,dot(view.xz,view.xz));
    float root=sqrt(max(0.,along*along+across*(nave*nave-dot(p.xz,p.xz))));
    float span=clamp((root-along)/across,0.,min(34.,distanceToEye));
    if(view.y<-.0001)span=min(span,max(.0,p.y-.075)/-view.y);
    if(p.y+view.y*span<7.){
      for(int i=0;i<4;i++){
        vec3 q=p+span*view;
        float u=clamp(1.-q.y/7.,0.,1.), slope=(4.4/7.)*pow(u,1.2);
        float radius=nave-(7./2.2)*slope*u;
        float r=length(q.xz), approach=dot(q.xz,view.xz)/max(r,.001)-slope*view.y;
        span=max(.0,span-max(.0,r-radius)/max(.05,approach));
      }
    }
    return span;
  }
`;

// Lift the warm light through the thin wings, with the denser body and
// blue organs between them. The red component goes first in deep water.
const submerged = /* glsl */ `
  {
    vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
    float depth=max(0.,world.y);
    float through=inWater(world,cameraPosition-world);
    vec3 incoming=exp(-(depth+through)*vec3(${water.takes.join(',')}));
    vec3 down=mat3(viewMatrix)*vec3(0.,-1.,.035);
    float broadside=abs(dot(normal,down));
    float wing=smoothstep(.16,.37,abs(vRest.x))*(1.-step(.634,vSkin.x))*step(vRest.z,.95);
    vec3 gold=vec3(1.,.511,.105)*(.74+2.02*broadside);
    vec3 fibre=mix(skin.through,sqrt(skin.through),.35);
    vec3 flare=gold*(.074+.93*fibre)*wing;
    vec3 deepWater=vec3(.004,.034,.083)*(1.-exp(-.041*depth));
    vec3 raised=vec3(.12,.19,.29)*gl_FragColor.rgb;
    vec3 marks=.51*min(totalEmissiveRadiance,vec3(2.5));
    // The thin lip of the wing and the wet shoulders catch a little of
    // the gold key. Use each swimmer's actual warmer or cooler pigment,
    // so neighbours in silhouette remain distinct as they pass.
    float contour=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.4);
    float key=max(0.,dot(normal,down));
    vec3 glaze=mix(vec3(.021,.119,.231),vec3(.363,.193,.082),own.w);
    vec3 edge=glaze*contour*(.26+.74*key)*(1.-.64*wing);
    gl_FragColor.rgb=(raised+marks+flare+edge)*incoming+deepWater;
  }
`;

function porthole(material) {
  // Long sight lines at the edge of the cylinder keep their sky reflection.
  // Near the axis we look straight through the water and into the whirl.
  material.side=T.DoubleSide;
  material.forceSinglePass=false;
  material.fragmentShader=column+'#define main glassShell\n'+material.fragmentShader+`
    #undef main
    void main(){
      // Three reverses winding for the first of the two glass passes.
      #ifdef FLIP_SIDED
        // The far wall and the sail behind it pass through the entire
        // water column. Depth testing keeps that veil off nearer swimmers.
        float path=inWater(place,cameraPosition-place);
        float occupied=1.-smoothstep(35.,70.,local.y);
        gl_FragColor=vec4(.003,.037,.096,occupied*(1.-exp(-.016*path)));
      #else
        glassShell();
        float direct=abs(dot(normalize(face),normalize(cameraPosition-place)));
        float clear=smoothstep(.15,.99,direct)*(1.-smoothstep(29.,67.,local.y));
        // Let the near reflection fall away before the lens pierces the
        // pane, so the near clip plane never cuts a hard hole in the glass.
        gl_FragColor.a*=(1.-.25*clear)*smoothstep(.12,3.6,length(cameraPosition-place));
        gl_FragColor.rgb*=1.-vec3(.53,.35,.12)*clear;
      #endif
    }
  `;
}

// Only the glow on the surrounding skin needs a small map in the long
// shot. Downsample each swimmer's own pattern. Keep the full cabin maps
// untouched. Reuse a single 2D context while preparing this set.
export function reflectedGlow(members){
  const width=film.ultra?256:128;
  const source=members[0].builder.skin.look.lampLight.value.image;
  const height=Math.round(width*source.height/source.width);
  const tile=new OffscreenCanvas(width,height);
  const pen=tile.getContext('2d',{willReadFrequently:true});
  pen.imageSmoothingQuality='high';
  for(const {builder} of members){
    const {lampLight}=builder.skin.look;
    const original=lampLight.value;
    pen.drawImage(original.image,0,0,width,height);
    const pixels=pen.getImageData(0,0,width,height).data;
    const map=new T.DataTexture(new Uint8Array(pixels.buffer),width,height);
    map.minFilter=original.minFilter;
    map.magFilter=original.magFilter;
    map.generateMipmaps=original.generateMipmaps;
    map.anisotropy=original.anisotropy;
    map.needsUpdate=true;
    lampLight.value=map;
    builder.mesh.material.addEventListener('dispose',()=>map.dispose());
  }
}

export function behindGlass(scene,camera){
  const placeholders=scene.getObjectByName('far1');
  const crew=createCrew();
  // The very same strokes as inside, so that nobody jumps as we pass through the glass.
  crew.follow(whirlCourses({members:crew.members}));
  if(placeholders.count!==crew.members.length)throw Error('The crossing and the whirl disagree on the number aboard');
  placeholders.visible=false;
  porthole(scene.getObjectByName('Pressure hull').material);
  // The exported hull has no armature. Use the weighted, lower-resolution
  // body here with enough room in its bounds for both shoulders and tail.
  // This set owns the copy. Its geometry and materials retire with the set.
  // The coarser silhouette merges the folded upper arm into the wing.
  const distant=shape.near0.clone();
  distant.boundingSphere=new T.Sphere(new T.Vector3(0,0,.75),2.3);
  crew.root.name='Listeners inside the pressure hull';
  scene.add(crew.root);
  reflectedGlow(crew.members);
  for(const [i,{builder}] of crew.members.entries()){
    const {mesh}=builder;
    mesh.name='Listener '+(i+1);
    mesh.geometry=distant;
    mesh.castShadow=mesh.receiveShadow=false;
    mark(mesh.material,'listeners',.64,1.15);
    growEars(builder,1);
    patched(mesh.material,'amber in the pressure hull',{fragmentDeclare:column,fragment:{opaque_fragment:submerged}});
  }
  return (time,arrival=348.32)=>{
    const {root}=crew;
    // The whole occupied cabin spans only a few pixels at the star.
    root.visible=camera.position.lengthSq()<4600*4600;
    if(!root.visible)return;
    crew.update({seconds:time-arrival,eye:camera.position,fineness:0});
    for(const {builder} of crew.members)builder.mesh.geometry=distant;
  };
}
