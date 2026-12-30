import * as T from '../../vendor/three/0.185.1/three.module.min.js';

// How light falls on the new suit. It is the light of three.js, but every light also counts for the fuzz of the cloth, with its shadow: fine hairs that stand off the weave catch what comes from behind, softly and only where the cloth turns away from us.
// And the cloth is white: where a light goes along a fold, the lit flank throws a part of it on the dark one. That counts most where a lamp is near.

const everyLight = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const spotShade = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ],';
const soft = T.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight );
  directLight.color*=inShade();
  // The first of these is the wall that the star lights. The others sit in the lamps.
  if (UNROLLED_LOOP_INDEX == 0) directLight.color*=ownShade(-vViewPosition,directLight.direction,.35);`).replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', `getSpotLightInfo( spotLight, geometryPosition, directLight );
  #if ! defined( USE_SHADOWMAP ) || ( UNROLLED_LOOP_INDEX >= NUM_SPOT_LIGHT_SHADOWS )
    directLight.color*=ownShade(-vViewPosition,directLight.direction,.30);
  #endif`).replace(spotShade, `
  // A dimmed work lamp cannot bounce a full-strength second light off a
  // fold. Apply the same exposure to the unshadowed cloth contribution.
  whole=directLight.color;
  #if defined( LAMPS_ON_THEM ) && UNROLLED_LOOP_INDEX > 0
    whole*=LAMPS_ON_THEM;
  #endif
  ${spotShade}`).replaceAll(everyLight, `
  facing_=normalize(mix(geometryNormal,broad_,woven*max(mix(.26,.36,nearLamp)*(1.-smoothstep(.15,.85,abs(dot(broad_,directLight.direction)))),.62*quiet())));
  ${everyLight.replace('geometryNormal,', 'facing_,')}
  reflectedLight.directDiffuse+=max(whole-directLight.color,0.)*(mix(mix(.035,.22,nearLamp),.16,quiet())*woven*smoothstep(-.30,.45,dot(broad_,directLight.direction)))*BRDF_Lambert(material.diffuseColor);
  // What the hall and the rest of the suit throw back comes from the other side.
  reflectedLight.directDiffuse+=max(whole,directLight.color)*(.11*quiet()*woven*(.5-.5*dot(broad_,directLight.direction)))*BRDF_Lambert(material.diffuseColor);
  whole=vec3(0.);
  fuzz+=directLight.color*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),2.5)*smoothstep(-.35,.35,dot(geometryNormal,directLight.direction))*(.70*pow(max(-dot(geometryViewDir,directLight.direction),0.),1.5));`);
/** The same, and the surfaces that shine, see archive-shine.mjs, find the folds as soft as the other lights do. */
export const clothLight = `${soft}
  geometryNormal=normalize(mix(geometryNormal,broad_,.62*woven*quiet()));`;
