// Entry point shared by shots. The scene supplies the light, camera, action,
// and dialogue. The performer owns its identity, geometry and materials.
export {performer,part} from '../film-actor.mjs';
export {library,defaultLibrary} from './library.mjs';
export {performance,speech,readPose,blinkAt,followLids} from './acting.mjs';
export {neck,articulate,lookAtPoint} from './anatomy.mjs';
export {looking,addTorso} from './gaze.mjs';
export {ensemble} from './direction.mjs';
export {bodyTrack} from './motion.mjs';
export {restingExpression,portraitGaze} from './portraits.mjs';
