import {archive} from '../film-archive.mjs';
import {look} from '../draft-kit.mjs';
import {track} from '../film-architect-camera.mjs';
import {vec} from '../film-forms.mjs';

// One macro move, interrupted by the last recording. The interruption
// returns us to the exact same lens and focus. Then focus crosses the cut
// edge of the writing into empty glass. No change to the inscription.
const marks=track([
  [0, .453,.081,.342,-.037,.009,-.119,30.43,.263,-.051],
  [.34,.417,.065,.398,-.012,.007,-.088,30.19,.277,-.043],
  [.76,.332,.047,.462,.023,.002,-.038,29.86,.213,-.022],
  [1,.307,.041,.478,.039,.001,-.019,29.73,.193,-.017],
  [1.23,.301,.039,.48,.043,.001,-.012,29.68,.194,-.016],
  [1.73,.258,.031,.474,.062,-.002,.048,28.95,.256,-.009],
  [2,.241,.028,.471,.07,-.003,.076,28.64,.286,-.006]
]);
function read(camera,pane,frame) {
  const [x,y,z,a,b,focus,fov,aperture,roll]=marks((frame.number===42?0:1)+frame.progress);
  const world=(x,y,z)=>pane.localToWorld(vec(x,y,z));
  const eye=world(x,y,z),aim=world(a,b,.0015);
  look(camera,eye.toArray(),aim.toArray(),{fov,aperture,roll,
    focus:eye.distanceTo(world(focus,0,.0015))});
}

export async function plate(tools) {
  const set=await archive(tools,read);
  const {scene,update}=set;
  const pane=scene.getObjectByName('Reading glass');
  const glass=pane.children.find(o=>o.material?.uniforms?.reflection).material;
  const engraving=scene.getObjectByName('Last transmission • twelve digits').material;
  // A polish along the bevel, with dispersion confined to the return
  // from the lamp. Scratches turn with the glass as the camera moves.
  glass.fragmentShader=glass.fragmentShader.replace('tint+=ghost*(fresnel+.030)',`
    float grazing=1.-facing;
    float wear=.34+.63*abrasions.g+.25*finger;
    float edgeGlow=exp(-max(.0,edge)*161.);
    float split=smoothstep(.009,.064,mark.x);
    vec2 dispersion=vec2(.0027,-.0015)*(.54+grazing);
    ghost.r=mix(ghost.r,textureLod(reflection,ray+dispersion,blur+.12).r,split*.49);
    ghost.b=mix(ghost.b,textureLod(reflection,ray-dispersion,blur+.19).b,split*.46);
    tint+=gold*(.64+.36*wear)*edgeGlow*(.044+.34*grazing)*hot;
    tint+=vec3(.07,.169,.274)*(.18+.22*wear)*grazing*grazing;
    tint+=ghost*(fresnel+.043)`);
  set.update=frame=>{
    // The glass resumes at the same angle and scintillation after the recording.
    update({...frame,time:frame.number===42 ? frame.seconds-frame.duration : frame.seconds});
    engraving.uniforms.light.value=1.231;
    Object.assign(scene.userData.look,{exposure:1.246,bloom:.93,clarity:.77,grain:.47});
  };
  return set;
}
