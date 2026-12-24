import { orbitDawn } from './scene-sun.mjs';
import { passageLighting } from './passage.mjs';

// Project in the same eye space that the actual camera looks through.
// The depth pass and the color pass execute the same vertex shader. A
// rotation, even during the jump, cannot leave the shadows on the old side.
export const sunlight = `
uniform bool depthOnly;
flat out vec3 lightRay;
out vec3 shadowPosition;
void illuminate(vec3 relative, vec3 source) {
  lightRay = normalize(source);
  vec3 across = normalize(cross(lightRay,vec3(0,1,0)));
  vec3 up = cross(across,lightRay);
  shadowPosition = vec3(dot(across,relative),dot(up,relative),-dot(lightRay,relative))
                 / vec3(924.,602.,924.);
  if (depthOnly) gl_Position = vec4(shadowPosition,1.);
}`;

// The near hemisphere sees skylight, the underside sees the planet or the
// illuminated dock floor. Keep all light directions fixed to the hull frame.
export const environmentLight = `
${orbitDawn}
struct Illumination {
  vec3 key;
  vec3 sky;
  vec3 ground;
};

${passageLighting}
Illumination surroundings(float flight, float shot, float t, float bow) {
  if (flight < .5) {
    return Illumination(vec3(4.43,3.46,2.35)*takeoff.sunlight,
                        vec3(.54,.626,.79)*mix(.6,1.,takeoff.dockLamps), vec3(.75,.34,.13)*takeoff.dockLamps);
  }
  if (shot == 2.) {
    return passageIllumination(t,bow);
  }
  if (shot == 3.) {
    return Illumination(vec3(1.91,.93,.4), vec3(.25,.24,.42), vec3(.08,.47,.62));
  }
  // Low gold from the star behind its plates, hardly any light from the night sky, and
  // from below the green of the sea.
  if (shot == 4.) {
    return Illumination(vec3(3.65,1.90,.60), vec3(.13,.16,.27), vec3(.08,.50,.36));
  }
  float morning = shot == 0. ? mix(.7,1.,dawn(t))*takeoff.sunrise : 1.;
  return Illumination(vec3(2.49,1.52,.67)*morning,
                      mix(vec3(.3,.34,.42),vec3(.56,.578,.649),takeoff.earthglow),
                      mix(vec3(.12,.06,.03),vec3(.088,.32,.59),takeoff.earthglow));
}

// The low Sun is behind the bow. The sunlit planet is a broad warm
// reflector below that end of the ship. The limb stays blue away from
// sunrise. The specular response follows the eye, even through the turn.
vec3 earthshine(vec3 ray,vec3 normal,vec3 sun,float width) {
  vec3 sunrise = normalize(sun-vec3(0.,.17,0.));
  vec3 ocean = normalize(vec3(sun.x,-.91,-.32));
  float reflection = pow(max(0.,dot(ray,sunrise)),7.+13.*(1.-width));
  float amber = max(0.,dot(normal,normalize(sunrise+ocean)));
  float blue = max(0.,dot(normal,ocean));
  return vec3(1.,.57,.22)*(.26*amber+1.16*reflection)+vec3(.088,.27,.49)*blue;
}

// The curved metal catches a narrow reflection of the bright atmospheric
// limb. The reflected ray changes as the camera rounds the engine cluster.
vec3 reflectedHorizon(Illumination light, vec3 ray, float roughness) {
  float horizon = (ray.y+.24-.12*ray.x)/(.04+.19*roughness);
  float band = 1./(1.+horizon*horizon);
  return mix(light.sky*.19,light.ground*.56,smoothstep(.02,.62,-ray.y))
       + light.ground*band;
}`;

const fragment = `#version 300 es
precision highp float;
void main() {}`;

export function solarShadow(gl, compile, vao, count, vertex, width = 2048, height = width) {
  const pass = compile(gl,fragment,vertex);
  if (!pass) throw new Error('Sunlight program unavailable');
  const depth = shadowTarget(gl,width,height);
  return {
    image: depth.image,
    pass,
    // The ground works out its whole light from this map. That has to happen
    // while the map holds everything that shades the ground, but not yet the ground.
    render(castSurroundings,lightAndCastGround,drawn = count) {
      depth.render(() => {
        castSurroundings?.();
        gl.useProgram(pass.program);
        // Not before the first use, or it would wait for the compiler.
        gl.uniform1i(pass.uniforms.depthOnly ??= gl.getUniformLocation(pass.program,'depthOnly'),1);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES,0,drawn);
        lightAndCastGround?.(depth.image);
      });
    }
  };
}

export function shadowTarget(gl,...wanted) {
  // The smallest cards hold textures of 2048 by 2048.
  const fit = Math.min(1,gl.getParameter(gl.MAX_TEXTURE_SIZE)/Math.max(...wanted));
  const [width,height] = wanted.map(size => Math.floor(size*fit));
  const image = gl.createTexture();
  const buffer = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,width,height);
  for (const property of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(gl.TEXTURE_2D,property,gl.LINEAR);
  }
  for (const property of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D,property,gl.CLAMP_TO_EDGE);
  }
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,image,0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,null);
  return {
    image,
    render(draw) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
      gl.viewport(0,0,width,height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.35,1.7);
      draw();
      gl.bindVertexArray(null);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    }
  };
}
