// What the parts of the two suits are made of, and what carries them. tools/pack.py numbers the kinds in this order.
const names = ['torso', 'cap', 'arm', 'leg', 'webbing', 'dark', 'steel', 'worn', 'box', 'panel', 'rubber', 'hose', 'buckle', 'collar', 'button', 'mark', 'glass', 'dial', 'red', 'amber', 'green', 'thread', 'elastic', 'finger', 'palm', 'waist', 'pad', 'sole', 'cover', 'piping', 'mirror'];
export const stuff = Object.fromEntries(names.map((name, i) => [name, i]));
/**
 * What carries a point: the bones of glass-suit-kinds.mjs, the four limbs from 8 on, the cloth of the two shoulders, and then the frames that archive-suit-frames.mjs works out for every pose: the ring at the neck, which tips with the helmet, and
 * the bearings of the shoulders and of the legs. The cloth of the hips goes over into that of the legs as it does at the shoulders. The frame for the plates on the back is there twice, folded and open, and one sees one of them.
 */
export const carriers = { hips:0, chest:1, leftHand:3, rightHand:4, leftFoot:5, rightFoot:6, leftArm:8, rightArm:9, leftLeg:10, rightLeg:11, leftShoulder:12, rightShoulder:13, neckRing:14, leftBearing:15, rightBearing:16, leftThigh:17, rightThigh:18, leftHip:19, rightHip:20, folded:21, opened:22 };
/** So many frames are worked out, and the first of them is that of the ring at the neck. */
export const frames = 5;
/** The numbers above for a shader. */
export const suitNumbers = `const float ${names.map((name, i) => `of${name[0].toUpperCase()}${name.slice(1)}=${i}.`).join(', ')};`;
