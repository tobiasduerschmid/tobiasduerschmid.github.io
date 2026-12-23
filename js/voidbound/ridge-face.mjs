import { mouth, faceMiddle } from './young-sophia.mjs';
import { lines } from './ridge-acting.mjs';

// The soft tissue of young Sophia's face: how skin that lies on bone gives way
// to the muscles under it. Both shaders read each line of the acting by its name.
export const actUniforms = `uniform struct Acting { ${lines.map(name => `float ${name};`).join(' ')} } act;`;

export function setActing(gl, pass, act) {
  pass.uniforms.act ??= lines.map(name => gl.getUniformLocation(pass.program,'act.'+name));
  lines.forEach((name,i) => gl.uniform1f(pass.uniforms.act[i],act[name]));
}

const [left,right] = [mouth[0],mouth.at(-1)].map(([x,y]) => `vec2(${x.toFixed(1)},${y.toFixed(1)})`);

export const faceVertex = `
// How far the muscles move a point of the skin, in pixels. The pull is what
// a lip has to travel until it meets the other, see young-sophia.mjs.
float pad(vec2 d,vec2 r) { d/=r; return exp(-dot(d,d)); }
vec2 muscles(vec2 at,float pull) {
  vec2 move=vec2(0.);
  float farIn=pad(at-vec2(882.,194.),vec2(23.,31.)), farOut=pad(at-vec2(842.,196.),vec2(25.,29.));
  float nearIn=pad(at-vec2(968.,195.),vec2(25.,33.)), nearOut=pad(at-vec2(1016.,196.),vec2(36.,31.));
  move.y-=farIn*act.browInFar+farOut*act.browOutFar+nearIn*act.browInNear+nearOut*act.browOutNear;
  move.x+=act.gather*(farIn-nearIn);

  // The corners of the mouth are pulled up and out along the cheekbones.
  // The cheeks bunch up above them, a moment later.
  float farCorner=pad(at-${left},vec2(25.,31.)), nearCorner=pad(at-${right},vec2(36.,37.));
  move+=farCorner*act.smileFar*vec2(-3.8,-6.4)+nearCorner*act.smileNear*vec2(6.2,-9.6);
  move+=pad(at-vec2(932.,392.),vec2(26.,28.))*act.smileNear*vec2(2.6,-3.4);
  move+=pad(at-vec2(1004.,344.),vec2(62.,50.))*act.cheekNear*vec2(1.8,-6.6);
  move+=pad(at-vec2(786.,336.),vec2(34.,46.))*act.cheekFar*vec2(-.8,-4.6);
  // The chin gives a little when the mouth widens.
  move.y+=pad(at-vec2(872.,492.),vec2(52.,26.))*.5*(act.smileFar+act.smileNear)*1.4;

  move.x+=act.nostrils*(1.5*pad(at-vec2(915.,350.),vec2(13.,16.))-1.*pad(at-vec2(838.,340.),vec2(9.,13.)));

  if (at.y>${faceMiddle}.) {
    // Closing takes both lips along, baring the teeth only the upper one.
    move.y+=pull*act.seal;
    if (pull>0.) move.y-=act.lip*pull/9.;
  }
  return move;
}
vec3 softTissue(vec3 p,float pull) {
  p.xy+=muscles(st,pull)*(1.-p.z/focal(true));
  return p+control.z*hingeTravel(localPoint,act.jaw,0.,0.);
}
// Her larynx rides up under the skin of the throat when she swallows, and
// the front of the throat bulges where it passes.
vec3 throat(vec3 p) {
  p.y-=11.*act.swallow*pad(st-vec2(912.,650.),vec2(40.,44.));
  p.x-=3.4*act.swallow*pad(st-vec2(872.,632.),vec2(34.,26.));
  return p;
}`;

// Light on what the muscles raise. The sky stands above her right side, the
// lantern below her left, so a rounding cheek turns blue above and amber below.
export const faceFragment = `
float bump(vec2 centre,vec2 r,vec2 towards) {
  vec2 d=(st-centre)/r;
  return -2.*dot(d/r,towards)*exp(-dot(d,d));
}
vec3 reliefLight(vec3 rgb) {
  if (max(act.cheekNear,act.smileNear)<.01) return rgb;
  const vec2 sky=vec2(-.45,-.8), lantern=vec2(.62,.6);
  vec2 lit=vec2(0.);
  lit+=9.*act.cheekNear*vec2(bump(vec2(1000.,338.),vec2(58.,38.),sky),bump(vec2(1000.,338.),vec2(58.,38.),lantern));
  lit+=5.*act.cheekFar*vec2(bump(vec2(792.,330.),vec2(30.,38.),sky),0.);
  // The fold between cheek and mouth deepens beside the corner.
  vec2 fold=vec2(958.,412.)-st;
  float along=dot(fold,vec2(-.36,.93)), across=dot(fold,vec2(.93,.36))+.006*along*along;
  float groove=act.smileNear*exp(-along*along/700.)*(exp(-across*across/30.)-.6*exp(-(across+9.)*(across+9.)/90.));
  vec3 blue=lit.x>0. ? vec3(.8,1.,1.3) : vec3(.9,.95,1.);
  return rgb*(1.+blue*lit.x+vec3(1.3,.8,.35)*max(0.,lit.y)-.11*groove);
}
// The rising chin also uncovers the end of the lock between throat and collar.
// The painting hides it behind the jaw. It thins out in tips of unequal length.
float lockEnd() {
  if (abs(st.x-824.)>24. || st.y>590.) return 1.;
  float brink=557.-.58*(st.x-820.), lean=st.x+.55*st.y;
  float tips=2.2*sin(1.1*lean)+1.6*sin(2.63*lean+1.3)+2.*sin(.37*lean);
  float soft=smoothstep(0.,7.,st.y-brink-3.5+tips);
  return mix(1.,soft,smoothstep(800.,812.,st.x)*(1.-smoothstep(838.,848.,st.x)));
}
// The skin that the rising chin uncovers lies in its shadow, and the larynx
// lifts a soft edge of light as it passes.
vec3 throatLight(vec3 rgb,float buried) {
  rgb*=1.-.42*smoothstep(-10.,20.,buried);
  if (act.swallow<.001) return rgb;
  float edge=bump(vec2(904.,652.-26.*act.swallow),vec2(34.,20.),vec2(.45,-.75));
  return rgb*(1.+3.4*edge*act.swallow);
}`;
