import { vector } from './glass-measures.mjs';

// The gloves whose fingers bend. tools/gloves/live.py has made one, nearly open, and tells for every point to which finger it belongs and how much it goes with the joints of that finger. The graphics card bends it, as somebody holds their hand
// at this moment, see glass-fingers.mjs. It bends like a padded tube, over some length and not in a sharp corner.

/** The hand as it was made, for somebody 1.75 m tall: from the thumb on, where each finger has its three joints, and the axis around which it bends. x goes to the side of the thumb, y out of the back of the hand, z along the fingers. live.py prints this. */
const fingers = [
  { joints:[[.0204, -.0194, .0210], [.0426, -.0246, .0601], [.0538, -.0309, .0842]], axis:[.691, -.552, -.466] },
  { joints:[[.0210, -.0103, .0862], [.0273, -.0156, .1305], [.0306, -.0218, .1527]], axis:[.989, .079, -.126] },
  { joints:[[0, 0, .0864], [.0009, -.0041, .1347], [.0016, -.0107, .1643]], axis:[.998, .065, -.009] },
  { joints:[[-.0203, -.0018, .0786], [-.0252, -.0067, .1193], [-.0288, -.0156, .1512]], axis:[.988, .079, .134] },
  { joints:[[-.0381, -.0103, .0714], [-.0457, -.0154, .1002], [-.0502, -.0222, .1180]], axis:[.955, .101, .278] },
];
/** One number for a point of such a glove that has the finger and how much the point goes with its first joint, 0 to 1. It is never above 0, so that nobody takes it for something else. */
export const fingerNumber = (finger, follows) => -(finger+1+.9*follows);

/** Bends a point AT of such a glove, and the way in which it LOOKS, on the left hand (0) or the right one (1). NUMBER is a `fingerNumber`, and ALONG how far along its finger the point lies, 0 at the knuckle and 1 at the tip. */
export const bendsFingers = `
uniform vec4 fingers[10]; // of the left hand and then of the right one, from the thumb on: how far its three joints are bent and how far it is spread, in radians
const vec3 joints[15]=vec3[15](${fingers.flatMap(({ joints }) => joints).map(vector).join(',')}), hinges[5]=vec3[5](${fingers.map(({ axis }) => vector(axis)).join(',')});
vec3 aroundAxis(vec3 v,vec3 axis,float angle) { return v*cos(angle)+cross(axis,v)*sin(angle)+axis*dot(axis,v)*(1.-cos(angle)); }
void bendAt(inout vec3 at,inout vec3 looks,vec3 joint,vec3 axis,float angle) { at=joint+aroundAxis(at-joint,axis,angle); looks=aroundAxis(looks,axis,angle); }
void bendFinger(inout vec3 at,inout vec3 looks,int hand,float number,float along) {
  // The left hand is as it was made, the right one is its mirror picture.
  int finger=int(floor(-number))-1; float side=hand == 0 ? 1. : -1., first=min(fract(-number)/.9,1.), far=3.*along; vec4 bends=fingers[5*hand+finger]; at.x*=side; looks.x*=side;
  bendAt(at,looks,joints[3*finger+2],hinges[finger],bends.z*smoothstep(1.68,2.32,far));
  bendAt(at,looks,joints[3*finger+1],hinges[finger],bends.y*smoothstep(.68,1.32,far));
  bendAt(at,looks,joints[3*finger],hinges[finger],bends.x*first);
  bendAt(at,looks,joints[3*finger],vec3(0.,1.,0.),bends.w*first);
  at.x*=side; looks.x*=side;
}`;

/** The forms of a hand around the lamp, flat on the ground, along a pane and at rest, for a pose that does not say how its fingers are held: for each finger from the thumb on how far its joints are bent and how far it is spread, in degrees. */
const grips = {
  lamp:[[33, 30, 25, -10], [58, 78, 42, -6], [64, 81, 45, -1], [66, 80, 44, 5], [65, 76, 41, 11]],
  flat:[[-4, -2, 0, 4], [-4, -2, -1, -1], [-3, -2, -1, 0], [-4, 0, -1, 1], [-5, -1, -1, 0]],
  carry:[[18, 14, 8, -4], [9, 11, 6, -5], [13, 14, 7, -1], [13, 15, 7, 3], [13, 15, 7, 6]],
  rest:[[8, 6, 4, -4], [17, 21, 12, -4], [23, 26, 15, 0], [24, 27, 14, 3], [24, 27, 15, 5]],
};
/** The bends of a grip by its NAME, in radians, as a pose has them in `fingers`. */
export const bendsOf = name => grips[name].map(finger => finger.map(angle => angle*Math.PI/180));
