// The nasal vestibule follows the actor's own alar width and depth. Use
// visibility measured in the neutral head for its opening, independent of
// which side the viewer sees and of the painted shadow in each portrait.
export const cartilage=`
  struct Ala { float base; float interior; float depth; };
  Ala nostrils(){
    vec3 d=1000.*(local-nose);
    float width=max(10.,abs(ala.x));
    float x=abs(d.x)/width;
    float depth=-d.z/max(10.,abs(ala.z));
    float zone=(1.-smoothstep(.973,1.32,x))*smoothstep(.025,.28,depth);
    zone*=1.-smoothstep(1.26,1.54,depth);
    zone*=smoothstep(-17.,-10.8,d.y)*(1.-smoothstep(1.1,8.9,d.y));
    float aperture=zone*smoothstep(.043,.156,x)*(1.-smoothstep(.801,.989,x));
    float turn=1.-smoothstep(-.41,.17,restNormal.z);
    float inside=aperture*(1.-smoothstep(.098,.709,masks.g));
    float folded=turn*aperture*(1.-smoothstep(.489,.855,masks.g));
    float wall=max(inside,folded*.194);
    float recess=smoothstep(-.24,.355,restNormal.y);
    // Above the vestibular sill the cavity sees very little of the
    // environment. Its rounded floor sees the light reflected off
    // the upper lip, even in a three-quarter view of the aperture.
    float level=-d.y/width;
    float floorLight=smoothstep(.303,.489,level)*smoothstep(-.041,.714,restNormal.y);
    floorLight*=smoothstep(.164,.661,depth);
    float cave=aperture*(1.-smoothstep(.201,.699,masks.g))*(.92+.08*recess);
    wall*=1.-.84*floorLight;
    cave*=1.-.904*floorLight;
    return Ala(zone,wall,cave);
  }
  // Recover the actual colour of the floor and wing. The small shadows
  // baked into both portraits otherwise appear as a second dark arch
  // inside the real one. Keep the surface variation in the outside skin.
  vec3 alarSkin(Ala wing,vec3 pigment,vec3 ground){
    float ratio=luminance(pigment)/max(.005,luminance(midTone));
    float shade=1.-smoothstep(.223,.843,ratio);
    vec3 reflected=mix(ground,midTone,.92);
    reflected*=mix(vec3(.973,.927,.888),vec3(.56,.371,.248),wing.interior);
    // Preserve facial hair just under the base of the septum.
    float base=smoothstep(-10.9,-5.7,(local.y-nose.y)*1000.);
    float recovery=max(wing.interior,wing.base*base);
    vec3 corrected=mix(pigment,reflected,.902*recovery*shade);
    return corrected*mix(vec3(1.),vec3(.681,.472,.38),wing.interior);
  }
  vec3 vestibule(Ala wing,vec3 radiance){
    // Ambient return through the rim is warm. Occlusion increases towards
    // the posterior wall and suppresses specular transmission altogether.
    // Light also comes through the thin wing: red at the rim, fading inwards.
    vec3 scatter=midTone*ambient*mix(vec3(.72,.33,.21),vec3(.423,.225,.16),wing.depth);
    radiance+=scatter*.847*wing.interior*(1.-.65*wing.depth);
    return mix(radiance,min(radiance,scatter*.52),.774*max(wing.depth,wing.interior*.449));
  }
  #ifdef SKIN_DETAIL
  // The thin rim returns some warm light. The enclosed walls lose more
  // incident light than the floor that faces the upper lip. Both use the
  // solid angle blocked by the fitted head, carried by the skin chart.
  vec3 inRecess(Ala wing,vec3 radiance,float blocked,vec3 incident){
    if(blocked<=0.)return radiance;
    float lining=max(wing.depth,wing.interior);
    float wall=smoothstep(.152,.522,blocked);
    float slope=smoothstep(.18,.90,abs(restNormal.y));
    float edge=blocked*smoothstep(.035,.19,blocked);
    float passage=wall*(.94+.98*lining)+mix(.46,1.12,slope)*edge;
    float sill=smoothstep(-.15,.86,restNormal.y);
    float loss=(passage+.39*lining)*(1.-.46*sill);
    loss*=mix(.81,1.,smoothstep(0.,.37,luminance(incident)));
    vec3 visibility=exp(-loss*vec3(.754,1.,1.114));
    vec3 returned=vec3(.50,.17,.072)*midTone*.013*ambient;
    return mix(min(radiance,returned),radiance,visibility);
  }
  #endif
`;
