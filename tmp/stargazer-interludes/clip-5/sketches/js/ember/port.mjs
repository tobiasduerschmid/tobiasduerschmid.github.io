// From outside the ship we can see a little way past the sill. Align
// the sets at the window frame itself rather than estimating its offset.
import * as T from '/three/three.module.js';
import {shipGrain,finishCabin,season} from '../film-ship-finish.mjs';
import {contact} from '../film-port-shade.mjs';
import {windowSky} from '../film-port-sky.mjs';
import {cradle} from '../film-homecoming-model.mjs';
import {model} from '/js/assets.mjs';
import {dress} from '../film-portrait.mjs';
import {fade} from '../film-architect-camera.mjs';
import {scatter} from './scatter.mjs';

function glazing(glass,texture,origin) {
  // The outside face picks up a trace of the star field and light
  // redirected inside the laminate. The warmest part is nearest the lamp.
  glass.material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{laminate:{value:texture},portOrigin:{value:new T.Vector3().fromArray(origin)},reflectionGain:{value:1}},
    vertexShader:`
      varying vec3 mark,axis,eye,sight;
      void main() {
        mark=position;
        sight=transpose(mat3(modelMatrix))*(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);
        vec4 v=modelViewMatrix*vec4(position,1.);
        axis=normalMatrix*normal;
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:windowSky+`
      uniform sampler2D laminate;
      uniform float reflectionGain;
      uniform vec3 portOrigin;
      varying vec3 mark,axis,eye,sight;
      void main(){
        float facing=abs(dot(normalize(axis),normalize(eye)));
        float sheen=pow(1.-min(1.,facing),4.);
        vec2 pane=mark.xy-portOrigin.xy;
        vec2 angle=sight.xy/max(.1,abs(sight.z));
        vec2 lampAt=pane+vec2(.3,.384);
        vec3 finish=texture2D(laminate,pane*.72).rgb;
        vec3 micro=texture2D(laminate,pane*1.643).rgb;
        float lightCone=length((lampAt-.185*angle)*vec2(1.12,1.48));
        float lamp=exp(-lightCone*3.47);
        float backing=exp(-18.*length((lampAt-.209*angle)*vec2(2.2,.85)));
        float stripe=1.-smoothstep(.397,.453,abs(pane.y-.12*pane.x));
        float scuff=finish.b+.248*micro.b;
        float wash=.877+.19*finish.r+.056*micro.g;
        float doublet=.039*backing+.031*scuff;
        vec3 reflected=normalize(sight*vec3(-1.,-1.,1.));
        vec3 night=starlight(reflected);
        vec3 sky=vec3(.051,.084,.152)*(.59+.28*pane.y+.26*stripe);
        vec3 light=sky+.47*night+vec3(1.85,.724,.147)*(lamp+doublet);
        gl_FragColor=vec4(light*wash,reflectionGain*(.103+.36*sheen+.062*lamp+.041*scuff));
      }`
  });
}

function sightline(material,port) {
  const view=new T.Matrix3().setFromMatrix4(port.frame).transpose();
  material.onBeforeCompile=shader=>{
    shader.uniforms.windowView={value:view};
    shader.uniforms.centre={value:port.anchor};
    shader.vertexShader='varying vec3 offsetFromGlass;uniform mat3 windowView;uniform vec3 centre;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        offsetFromGlass=windowView*((modelMatrix*vec4(transformed,1.)).xyz-centre);
        #include <project_vertex>`);
    shader.fragmentShader='varying vec3 offsetFromGlass;uniform mat3 windowView;uniform vec3 centre;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec3 eyeLocal=windowView*(cameraPosition-centre);
        vec2 pGlass=mix(eyeLocal.xy,offsetFromGlass.xy,eyeLocal.z/(eyeLocal.z-offsetFromGlass.z));
        vec2 corner=max(abs(pGlass)-vec2(.949,.411),.0);
        if(offsetFromGlass.z<.02 || dot(corner,corner)>.042)discard;
      `).replace('#include <opaque_fragment>',`
        // Very soft return from the illuminated sill onto the back of the seat.
        vec3 toSill=vec3(-.3,-.535,.228)-offsetFromGlass;
        float falloff=1./(.38+dot(toSill,toSill));
        float side=1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight+=vec3(.75,.332,.103)*(.016+diffuseColor.rgb)*falloff*(.019+.093*side*side);
        #include <opaque_fragment>`);
  };
}

export async function throughWindow(scene,port,renderer) {
  const room=scene.getObjectByName('Lounge in the pressure hull');
  const glass=room.getObjectByName('Laminated window');
  const proxies=room.children.filter(item=>item.isMesh&&item!==glass);
  const backing=room.children.find(p=>p.geometry?.type==='BoxGeometry');
  const lamp=room.children.find(p=>p.isPointLight);
  const furnishings=new T.Group();
  const [cabin,annex]=await Promise.all([model('film-lounge'),model('film-annex')]);
  dress(furnishings,cabin);
  dress(furnishings,annex);
  for(const obj of [...furnishings.children]){
    if(!['04','06','08','10','11','12','13','14','15'].includes(obj.name.slice(0,2)))obj.removeFromParent();
  }
  furnishings.position.fromArray(cabin.about.origins['05 • Window']).negate();
  // Keep cabin cladding behind the window, even at the oblique second angle.
  furnishings.traverse(part=>{
    if(!part.isMesh)return;
    if(part.material.emissiveIntensity&&part.material.emissive.getHex()){
      part.material=part.material.clone();
      part.material.emissiveIntensity*=.214;
    }
    sightline(part.material,port);
  });
  room.add(furnishings);
  const texture=await shipGrain();
  finishCabin(furnishings,texture);
  const frame=new T.Group();
  frame.name='Pressure collar';
  const shutters=await cradle('shutters');
  const fittings=new T.Group();
  fittings.name='Starboard • open shutters';
  for(const {name,color,rough,metal,geometry} of shutters.parts){
    const material=new T.MeshStandardMaterial({name,color,roughness:rough,metalness:metal,transparent:true});
    season(material,texture);
    fittings.add(new T.Mesh(geometry,material));
  }
  frame.add(fittings);
  const depth=contact(renderer,frame,port);
  room.add(frame);
  glazing(glass,texture,cabin.about.origins['05 • Window']);
  lamp.intensity=2.14;
  // Far wall behind the real lounge now stops the light, several metres
  // behind the lamp. Only a faint warm return comes off the panelling.
  backing.position.set(0,0,3.112);
  backing.scale.set(3.4,3.5,2.92);
  backing.material.color.setHex(0x192333);
  backing.material.emissive.setHex(0x925429);
  backing.material.emissiveIntensity=.146;
  const air=scatter(room,1,'Light against the laminated pane');
  const tint=new T.Color(1,.429,.096);
  // scatter() already advances the halo on the eye ray, keeping its centre
  // aligned to the filament under oblique views of the glass.
  const point=lamp.position;
  function show(t,occupied=false){
    // As the lens crosses the laminate, its outer face and the recessed
    // collar come into view. There is only ever one lamp behind the glass.
    for(const item of proxies)item.visible=!occupied;
    glass.material.uniforms.reflectionGain.value=occupied?fade(.71,2.44,t):1;
    const reveal=occupied?fade(.03,.57,t):1;
    fittings.visible=reveal>0;
    for(const {material} of fittings.children)material.opacity=reveal;
    const near=1-fade(1.33,2.97,t);
    air.set(0,point,.63,tint,.434*near);
    air.show(!occupied&&near>0);
    furnishings.visible=!occupied&&t<4.87;
  }
  return {show,dispose(){depth.dispose();}};
}
