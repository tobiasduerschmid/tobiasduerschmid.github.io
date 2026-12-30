// The dense green root is almost opaque to the amber pearl light.
// The gold travels furthest at the outer foil and the tips of a raised hand.
const transmitted=`
  float amber=smoothstep(1.44,2.36,directLight.color.r/max(.001,directLight.color.g));
  float hand=step(.634,vSkin.x);
  float incidence=1.-saturate(abs(dot(plain,geometryViewDir)));
  float edge=incidence*incidence;
  float fringe=smoothstep(.33,.88,abs(vRest.x));
  float thin=fringe*(.45+.43*smoothstep(-.64,.42,vRest.x));
  vec3 throughPearl=skin.through;
  throughPearl*=mix(1.,mix(.065+thin+.34*edge,.55+.78*edge,hand),amber);
  float rim=amber*edge*smoothstep(-.15,.75,ahead);
  reflectedLight.directDiffuse+=directLight.color*rim*(.021+.045*hand);
  reflectedLight.directDiffuse+=directLight.color*(throughPearl*comes*`;

// The pale beds return a cool wash into the undersides without flattening the backs.
const petalBounce=`
  #include <lights_fragment_end>
  float surfaceUp=inverseTransformDirection(normal,viewMatrix).y;
  float edgeOn=1.-saturate(abs(dot(geometryViewDir,normal)));
  float bed=clamp(.44-.39*surfaceUp,0.,1.)*(.43+.57*edgeOn)*skin.open;
  reflectedLight.indirectDiffuse+=bed*vec3(.52,.77,.99)*(skin.colour*.81+vec3(.004,.008,.013));
  #if NUM_DIR_LIGHTS > 0
    // Green light through the shallows returns from the pale sand. Let it
    // rake the fins and hands, fading with the sun before the evening meal.
    vec3 noon=directionalLights[0].color;
    float clearWater=smoothstep(3.,9.,noon.g);
    float fingers=step(.634,vSkin.x);
    float thinFin=smoothstep(.23,.79,abs(vRest.x));
    float gardenLight=clearWater*skin.open*(.21+.49*thinFin+.34*fingers);
    vec3 bounced=noon*vec3(.0076,.0066,.0043)*gardenLight;
    reflectedLight.indirectDiffuse+=bounced*(.62+.55*edgeOn-.31*surfaceUp);
  #endif
`;

export function backlight(one){
  const material=one.mesh.material, surface=material.onBeforeCompile;
  const base=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>base+'-pearl';
  material.onBeforeCompile=shader=>{
    surface(shader);
    shader.fragmentShader=shader.fragmentShader.replaceAll(
      'reflectedLight.directDiffuse += directLight.color*(skin.through*comes*',transmitted)
      .replace('#include <lights_fragment_end>',petalBounce);
  };
}
