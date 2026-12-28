// How the things of the reef take light. Corners, undersides and the foot of everything were measured with rays
// in Blender (the attribute "light": open sky, light from above, lamplight, and one number that each maker uses for himself).
// Here that measure dims the scattered light, which no lamp of a scene could do.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** What every surface of the reef shares: the day that fades, the seconds that move the swell, and how near its relief is read from three sides (0 on a small computer). */
export const shared = { seconds:{ value:0 }, day:{ value:1 }, relief_:{ value:1 } };

const insert = (code, places) => Object.entries(places).reduce((text, [mark, added]) => {
  const line = '#include <' + mark + '>';
  if (!text.includes(line)) throw Error('The shader has no ' + mark);
  return text.replace(line, line + '\n' + added);
}, code);

/** Adds GLSL to a standard material: DECLARE, and lines after the named parts of the vertex and the fragment shader. */
export function patched(material, name, { uniforms = {}, declare = '', vertexDeclare = '', vertex = {}, fragmentDeclare = '', fragment = {} }) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ' ' + name;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = declare + vertexDeclare + insert(shader.vertexShader, vertex);
    shader.fragmentShader = declare + fragmentDeclare + insert(shader.fragmentShader, fragment);
  };
  return material;
}

/** The measured light of the attribute "light". Lamplight has the colour LAMP (linear) and is as strong as the expression GLOW says. */
export function measured(material, { glow = '0.', lamp = [1,.60,.26] } = {}) {
  return patched(material, 'measured ' + glow + lamp, {
    // Thin edges can cover an MSAA sample without covering the pixel
    // centre. Read the baked light from inside the triangle in that case.
    declare:'centroid varying vec4 openness;\n', vertexDeclare:'attribute vec4 light;\n',
    vertex:{ begin_vertex:'openness=light;' },
    // Across a very thin cord the directions of both sides can cancel out. Such a point would be no number at all, and the lens would spread it as a black spot.
    fragment:{ normal_fragment_begin:'if(dot(vNormal,vNormal)<1e-6) normal=vec3(0.,0.,1.);',
      opaque_fragment:'if(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb))) gl_FragColor.rgb=vec3(0.); gl_FragColor.rgb=clamp(gl_FragColor.rgb,vec3(0.),vec3(80.));',
      lights_fragment_begin:`
      float daylightHere=mix(openness.r*openness.r,openness.g,.65);
      irradiance*=daylightHere;
      irradiance+=vec3(${lamp.map(v => v.toFixed(3)).join()})*openness.b*(${glow});`, lights_fragment_maps:`
      #if defined(USE_ENVMAP) && defined(RE_IndirectDiffuse)
        iblIrradiance*=daylightHere;
      #endif
      #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
        radiance*=mix(.15,1.,openness.r)*openness.r;
      #endif` },
  });
}

/** Lets MESH, the plainest of several degrees of detail, throw the shadows of all of them. In the picture it stands for only a part of its copies:
 *  set mesh.userData.shown for the picture and mesh.userData.all for the shadows. The others need castShadow = false. */
export function castsForAll(mesh) {
  mesh.userData.shown = mesh.userData.all = 0;
  mesh.onBeforeShadow = () => { mesh.count = mesh.userData.all; };
  mesh.onAfterShadow = () => { mesh.count = mesh.userData.shown; };
}

/** Three views of a picture that repeats, from the side, from above and from the front, mixed by where the surface faces. */
export const threeWays = `
  // The slope lies in the plane of each view. xyz is what it adds to the normal in the world, w the height.
  // Farther away only the view that fits best is read, which nobody can tell from there. AFAR is set before the first call.
  uniform float relief_;
  bool afar=false;
  vec4 relief(sampler2D map,vec3 p,vec3 n,vec3 w){
    vec3 dx=dFdx(p),dy=dFdy(p);
    if(afar){
      if(w.x>w.y&&w.x>w.z){vec3 a=textureGrad(map,p.zy,dx.zy,dy.zy).rgb;vec2 u=1.-2.*a.rg;return vec4(-vec3(0.,u.y,u.x),a.b);}
      if(w.y>w.z){vec3 b=textureGrad(map,p.xz,dx.xz,dy.xz).rgb;vec2 v=1.-2.*b.rg;return vec4(-vec3(v.x,0.,v.y),b.b);}
      vec3 c=textureGrad(map,p.xy,dx.xy,dy.xy).rgb;vec2 q=1.-2.*c.rg;return vec4(-vec3(q.x,q.y,0.),c.b);
    }
    vec3 a=textureGrad(map,p.zy,dx.zy,dy.zy).rgb,b=textureGrad(map,p.xz,dx.xz,dy.xz).rgb,c=textureGrad(map,p.xy,dx.xy,dy.xy).rgb;
    vec2 u=1.-2.*a.rg,v=1.-2.*b.rg,q=1.-2.*c.rg;
    return vec4(-(vec3(0.,u.y,u.x)*w.x+vec3(v.x,0.,v.y)*w.y+vec3(q.x,q.y,0.)*w.z),a.b*w.x+b.b*w.y+c.b*w.z);
  }
  vec3 facing(vec3 n){vec3 w=pow(abs(n),vec3(5.));return w/(w.x+w.y+w.z);}
`;
