import { sharedTexture } from './shared-pictures.mjs';

// What a portrait with open eyes and shut lips does not show: the teeth, and the lid and
// the lashes of a shut eye. One picture has their relief from a painted face, without its
// colour, so everybody keeps the tone of their own skin. 512 x 384 texels, 4 to a unit.
//
// Teeth: eight cells of 48 texels in a row from the right to the left of the speaker,
// 72 high, first the upper row, then the lower one. The bite is 12 texels below the edge
// of each row. Red is the light on the tooth (half is plain), green how far it covers the
// mouth behind it, blue the gum.
// Lids: the near eye, then the far one, 256 wide for 1.25 times the opening to each side,
// the edge of the lid 120 texels from the top. Red is the skin of the lid, green the lashes.

/** Binds the picture to `unit` for a program. */
export function partsUniforms(gl,program,unit) {
  const [picture,ready]=['faceParts','partsReady'].map(name=>gl.getUniformLocation(program,name));
  return url=>{
    gl.uniform1i(picture,unit);
    const map=url && sharedTexture(gl,url);
    gl.uniform1i(ready,map?.ready ?? false);
    if (!map?.ready) return;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,map.texture);
    gl.activeTexture(gl.TEXTURE0);
  };
}

export const partsShader=`
uniform sampler2D faceParts;
uniform bool partsReady;
// across runs along the row in teeth from the midline, height from the bite into the gum in
// units, pixel is the size of a pixel.
vec3 toothMap(float across, float height, bool upper, float pixel) {
  vec2 at=vec2(clamp(48.*(4.+across),1.,383.),clamp(12.+4.*height,1.,71.)+(upper ? 0. : 72.));
  vec3 map=textureLod(faceParts,at/vec2(512.,384.),clamp(log2(max(1.,4.*pixel)),0.,2.)).rgb;
  return vec3(2.*map.r,12.+4.*height<1. ? 0. : map.g,map.b);
}
// along runs from -1 to 1 between the corners as the picture shows them, down from the
// edge of the lid towards the cheek.
vec2 lidMap(bool far, float along, float down, float pixel) {
  vec2 at=vec2(clamp((along/1.25*.5+.5)*256.,2.,254.)+(far ? 256. : 0.),160.+clamp(120.+4.*down,2.,166.));
  vec2 map=textureLod(faceParts,at/vec2(512.,384.),clamp(log2(max(1.,4.*pixel)),0.,2.)).rg;
  return vec2(2.*map.r,map.g);
}`;
