// What a Listener carries as its sign: its own ears. Tobias chose them over a fan and a listening shell ("A, the ears").
// They are a third longer than anybody's, slender and translucent, of a quiet pale gold with ribs like the rays carved in the window frame. One knows a Listener by how it holds them:
// open, and turned to what it listens to. They grow when it makes up its mind. Their form is in ear() of js/pair-face-form.mjs, their skin in readEar() of js/pair-face-skin.mjs.

/** How far the ears of ONE have grown into a Listener's, 0 to 1. */
export function growEars(one,share) {
  one.skin.moving.faceEars.value.set(share,share);
}
/** A crowd in one draw: everybody in it is a Listener from the beginning. */
export function crowdOfListeners(material) {
  material.defines={...material.defines,LISTENERS:1};
}
