// Native and real-time portrait checks share the exact same light positions,
// colours, acting control weights and ocular convergence for each camera.
import {Color} from '/three/three.module.js';
import {portraitStudio} from '/js/film-cabin-light.mjs';
import {restingExpression,portraitGaze,portraitStance} from '/js/crew/portraits.mjs';
import {followLids,restPose} from '/js/crew/acting.mjs';

const [key,view]=process.argv.slice(2);
if(!['front','turn'].includes(view))throw Error('Choose a measured portrait camera');
const {ambient,directors}=portraitStudio(view);
const pose=followLids(restPose({...restingExpression(key,view),...portraitGaze(key,view)}));
const panels=directors.map(({tint,...fixture})=>({...fixture,rgb:new Color(tint).toArray()}));
process.stdout.write(JSON.stringify({ambient,panels,pose,stance:portraitStance(key,view)}));
