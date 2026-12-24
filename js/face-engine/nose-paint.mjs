import { sharedTexture } from './shared-pictures.mjs';

// A painting in a three-quarter view hides the far side of the nose. A small second
// painting shows the same nose from the front, in the light and the colours of the
// first. The shader reads it only where a turn of the head opens up hidden skin.
//
// `face.nosePaint` is { url, columns, column, area, pose }: which column of the file,
// the square of that second view it shows as [x, y, size], how far down it is used as
// `base` (nostrils look different from every side), and the pose of the head in it.

/** Binds the nose of a face to `unit` for a program. */
export function noseUniforms(gl,program,unit) {
  const [picture,area,column]=['nosePicture','noseArea','noseColumn'].map(name=>gl.getUniformLocation(program,name));
  return ({ nosePaint })=>{
    gl.uniform1i(picture,unit);
    const map=nosePaint && sharedTexture(gl,nosePaint.url);
    if (!map?.ready) return gl.uniform4f(area,0,0,0,0);
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,map.texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform4f(area,...nosePaint.area,nosePaint.base);
    gl.uniform2f(column,nosePaint.column,nosePaint.columns);
  };
}

export const noseShader=`
uniform sampler2D nosePicture;
uniform vec4 noseArea;
uniform vec2 noseColumn;
// The colour of the hidden side of the nose, and in alpha how far the picture knows it.
vec4 paintedNose(vec2 place) {
  vec2 local=(place-noseArea.xy)/max(1.,noseArea.z), uv=vec2((local.x+noseColumn.x)/max(1.,noseColumn.y),local.y);
  vec2 border=min(local,1.-local);
  vec2 dx=dFdx(uv), dy=dFdy(uv);
  float known=noseArea.z>0. ? smoothstep(.02,.12,min(border.x,border.y))*(1.-smoothstep(-14.,0.,place.y-noseArea.w)) : 0.;
  return vec4(textureGrad(nosePicture,uv,dx,dy).rgb,known);
}`;
