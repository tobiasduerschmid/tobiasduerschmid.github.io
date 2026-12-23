import { living } from './night-air.mjs';
// Where the finished pictures of the sky and the valley lie in the painting,
// in units of 1672 x 941 from the upper left, and how a shot looks at them.
export const gate = [1672,941];
export const areas = {
  sky:[0,0,1672,550], land:[-116,400,1788,800],
  // The close lens sees a small part, out of focus.
  farSky:[540,340,1190,550], farLand:[500,400,1210,760],
};
export const closeUnit = .5;
export const nightPlates = [...Object.keys(areas),'worn'];

const corner = name => `vec2(${areas[name].slice(0,2).map(v=>v.toFixed(1)).join(',')})`;

// Both blocks belong after the camera of discovery.mjs, whose lenses and clock
// they use. SKY and LAND are the pictures for the current lens. A texel of the wide
// sky is a pixel of the film, so its stars stay as sharp as they were drawn.
export const skyView = `
uniform sampler2D sky;
vec2 wideUnit(float across) { return vec2(${gate[0]}./across,${gate[1]}.*16./(9.*across)); }

vec3 skyBehind(vec2 screen,float phase) {
  vec2 p=vec2(screen.x,1.-screen.y)*gate, size=vec2(textureSize(sky,0));
  if (phase>0.) {
    // The longer lens is aimed higher in the valley. Register its
    // horizon at infinity using the same pan and focal length as the set.
    vec2 r=(p-aim)/closeLens();
    vec2 q=centre+(r-valleyShift)/valleyLens;
    return texture(sky,(q-${corner('farSky')})/(${closeUnit}*size)).rgb;
  }
  vec4 seen=texture(sky,p/(wideUnit(size.x)*size));
  // The air moves the light of each star a little, in its own time. Behind a
  // star that has a beat the sky is dark, so it may share the factor.
  float tremble=seen.a>.05 ? 1.+.07*${living(air => `sin(${air}*(.9+seen.a)+seen.a*61.)`)} : 1.;
  return seen.rgb*tremble;
}`;

export const landView = `
uniform sampler2D land;
vec4 ground(vec2 q,float phase) {
  vec2 size=vec2(textureSize(land,0));
  if (phase>0.) return texture(land,(q-${corner('farLand')})/(${closeUnit}*size));
  float across=size.x*${gate[0]}./${areas.land[2]-areas.land[0]}.;
  return texture(land,(q-${corner('land')})/(wideUnit(across)*size));
}`;
