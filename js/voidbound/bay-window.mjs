import { orbitPictures } from './orbit-plates.mjs';
import { orbitView } from './planet.mjs';
import { bridgeExposure } from './scene-sun.mjs';
import { bayPainter, gate } from './bay-room.mjs';
import { lens } from './receiver-rig.mjs';

// What the window of the engine bay shows: the planet of the first orbit, as
// on the bridge at the same time, seen from the side that its star lights. In
// the time of a shot only the light of the star changes, so two pictures are
// enough: in full light and at the deepest point of a dim. They are a little
// larger than the glass, because the ship drifts. On a small device they are
// coarse, elsewhere as fine as the film.
export const windowArea = { left:16, top:-14, right:486, bottom:530 };

const windowShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
uniform vec2 resolution;
uniform sampler2D chart;
uniform sampler2D basalt;
uniform sampler2D clouds;
uniform sampler2D nebula;
uniform sampler2D cyclone;
uniform sampler2D forms;
uniform sampler2D crust;
uniform sampler2D relief;
uniform float count;
uniform bool compact;
const float time=${bridgeExposure.toFixed(2)};
${orbitView}
const vec2 picture=vec2(${gate.map(v => v+'.').join(',')});
vec3 across(vec2 p) { return vec3(p.x-.5*picture.x,.5*picture.y-p.y,${lens}.); }
void main() {
  vec2 p=origin+vec2(gl_FragCoord.x,-gl_FragCoord.y)*unit;
  // The middle of the glass looks to starboard, off the bow, and a little
  // above the horizon, which stands aslant in this window.
  const float bearing=.95, height=.15, slant=-.46;
  vec3 middle=normalize(across(vec2(252.,232.))), side=normalize(cross(vec3(0.,1.,0.),middle));
  vec3 eye=normalize(across(p));
  vec3 seen=vec3(dot(eye,side),dot(eye,cross(middle,side)),dot(eye,middle));
  seen.xy=turn(slant)*seen.xy;
  vec3 ahead=vec3(sin(bearing)*cos(height),sin(height),cos(bearing)*cos(height));
  vec3 right=normalize(cross(vec3(0.,1.,0.),ahead));
  vec3 space=outsideShip(normalize(seen.x*right+seen.y*cross(ahead,right)+seen.z*ahead));
  // The pane holds a faint picture of the room behind us.
  vec3 pane=texture(chart,vec2(980.-1.02*p.x,picture.y-60.-.94*p.y)/picture).rgb;
  color=vec4(.94*space+.1*pane*vec3(.7,.9,1.),1.);
}`;

const coarse=2.6;
/** The size of a texel of these pictures, for a film whose pixels are PIXEL wide. */
export const windowUnit = (pixel,compact) => compact ? Math.max(coarse,pixel) : pixel;

// Returns a painter for each COUNT, which is how far the star has dimmed, from
// 0 to 1, and for each UNIT, the size of a texel. The stars and clouds are
// those of a film whose pixels are as large.
export function windowPainter(gl,compile,compact) {
  const names=['basalt','clouds','nebula','cyclone',...orbitPictures];
  const { background, bind }=bayPainter(gl,compile,windowShader,
    textures => Object.fromEntries(names.map(name => [name,textures.get(name === 'nebula' ? 'space' : name)])));
  return (count,unit) => ({ background, bind:textures => {
    gl.uniform2f(gl.getUniformLocation(background.program,'resolution'),gate[0]/unit,gate[1]/unit);
    for (const name of ['count','fallen']) gl.uniform1f(gl.getUniformLocation(background.program,name),count);
    gl.uniform1i(gl.getUniformLocation(background.program,'compact'),compact ? 1 : 0);
    bind(textures);
  } });
}
