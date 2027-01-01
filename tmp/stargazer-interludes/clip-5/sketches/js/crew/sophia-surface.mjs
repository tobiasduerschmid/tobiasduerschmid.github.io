// Registered surface of the fitted face. The two halves of the detail atlas
// carry pigment bands and a height gradient in the same rest-pose chart.
// A single sampler keeps the displaced master within the player's 16 units.
export const skinDetail=`
#ifdef SKIN_DETAIL
  uniform sampler2D skinDetailAtlas;
  // The displaced surface resolves the grooves over the exposure.
  // The preview integrates them over the pixel footprint.
  #ifdef DERMAL_SURFACE
    const vec4 nasalTransport=vec4(0.879212,0.339349,1.056158,0.701318);
    const vec4 skinMark=vec4(0.963791,1.269749,0.286566,0.358186);
    const vec4 dermalGrainResponse=vec4(0.345709,0.977917,1.567134,0.0831);
    const vec4 crestOil=vec4(0.940783,1.110371,1.051964,0.280488);
    const vec4 pigmentContrast=vec4(0.269432,0.149831,-0.018316,0.07813);
    const vec4 poreLight=vec4(0.00554,0.047188,0.014106,0.037511);
    const vec4 cheekFinish=vec4(0.316823,0.215673,0.241036,0.571775);
    const vec4 pigmentShift=vec4(0.007646,0.011354,-0.000382,0.036081);
    const vec4 alarReturn=vec4(-0.159946,0.282261,-0.106176,0.068708);
    const vec4 coarsePigment=vec4(0.085716,0.012265,0.043252,0.036683);
    const vec4 middlePigment=vec4(0.02202,-0.00985,0.044269,0.025678);
    const vec4 padFlush=vec4(0.008761,-0.036529,-0.0266,-0.016933);
    const vec4 lateralFinish=vec4(-0.008003,0.007842,-0.000868,0.004574);
    const vec4 apexReturn=vec4(0.150643,0.007879,0.064223,0.108014);
  #else
    const vec4 nasalTransport=vec4(0.865177,0.343281,1.070979,0.686316); // Alar crease pigment, return, light through the tip and occlusion
    const vec4 skinMark=vec4(0.948441,1.265314,0.286419,0.357967); // Capillary colour, melanin, pore coverage and relief
    const vec4 dermalGrainResponse=vec4(0.364309,0.947889,1.586621,0.068075); // Pore slope, fine detail, clefts and variation of oil
    const vec4 crestOil=vec4(0.939797,1.110371,1.01197,0.28002); // Raised cheek, nose tip, local pigment and grain
    const vec4 pigmentContrast=vec4(0.270212,0.468782,-0.025872,0.030286); // Two pigment bands on nose and cheek
    const vec4 poreLight=vec4(0.005217,0.047544,0.015761,0.034296); // Direct light and relief on nose and cheek
    const vec4 cheekFinish=vec4(0.324222,0.190386,0.240435,0.558889); // Nose and cheek slopes, sheen and grain
    const vec4 pigmentShift=vec4(0.006706,0.012478,-0.001651,0.039224); // Red and yellow shifts on nose and cheek
    const vec4 alarReturn=vec4(-0.165558,0.278993,-0.103359,0.069874); // Nostril floor, side wall, septum and rim
    const vec4 coarsePigment=vec4(0.081933,-0.006358,0.025753,0.038193); // Broad pigment at inner cheek, outer cheek, folds and nose
    const vec4 middlePigment=vec4(0.014145,-0.038627,0.035565,0.026736); // Intermediate pigment in those four areas
    const vec4 padFlush=vec4(0.010696,-0.03675,-0.029115,-0.017578); // Flush on covered, exposed, steep and raised skin
    const vec4 lateralFinish=vec4(-0.008186,0.009093,-0.000532,0.005561); // Roughness and intensity on outer cheek and nose
    const vec4 apexReturn=vec4(0.164504,0.024957,0.062214,0.105055); // Tip and rim scattering, lower plane and occluded tissue
  #endif


  struct SkinSite{
    vec4 region; // nose, cheek, chin, orbit
    vec2 finish;
    vec4 grain;
    vec4 furrow;
    float quietSkin,stain;
    float reliefBand;
    float spotBand;
    float lateral;
    float tip;
    float bridge;
    float dorsum;
    float underside;
    float malar;
    float medial;
    float upward;
    float lower;
    float outer;
    vec4 contour;
  };

  // Restrict the residuals to sizes the lens resolves. No light or
  // reflections from the painting are projected back onto the character.
  vec3 pigmentBand(Chart c,float a,float b){
    float pitch=max(length(c.dx),length(c.dy))*2048.;
    if(pitch>=b)return vec3(0.);
    vec3 small=textureLod(skinColour,c.at,log2(max(pitch,a))).rgb;
    vec3 large=textureLod(skinColour,c.at,log2(b)).rgb;
    return log((small+.01)/(large+.01));
  }

  SkinSite skinSite(Chart c,vec4 fine,float red){
    SkinSite s;
    vec3 response=textureGrad(skinSurface,c.at,c.dx,c.dy).rgb;
    s.finish=response.rg;
    float side=response.b*255.-128.;
    s.region=clamp(vec4(side/127.,fine.r,-side/128.,fine.b),0.,1.);
    s.region*=(1.-smoothstep(0.,.15,red))/max(1.,dot(s.region,vec4(1.)));
    float nasal=s.region.x,cheek=s.region.y;

    // Rectangle in the full 4096 chart, with the texture v axis upwards.
    vec2 scale=vec2(4096./2816.,4096./2240.);
    vec2 uv=(c.at-vec2(640.,1024.)/4096.)*scale;
    vec2 edge=smoothstep(vec2(.004),vec2(.031),min(uv,1.-uv));
    float fade=edge.x*edge.y;
    vec2 halfPage=vec2(1.,.5);
    vec2 at=clamp(uv,0.,1.)*halfPage;
    vec2 dx=scale*halfPage*c.dx,dy=scale*halfPage*c.dy;
    vec4 grain=textureGrad(skinDetailAtlas,at+vec2(0.,.5),.75*dx,.75*dy);
    s.stain=fade*(255.*grain.a-220.)/295.;
    s.grain=vec4(.001*(255.*grain.rg-128.),grain.b,fade);
    s.quietSkin=grain.b;
    s.reliefBand=clamp(luminance(pigmentBand(c,17.,46.)),-.082,.095);
    s.spotBand=clamp(luminance(pigmentBand(c,19.,52.)),-.13,.116);
    vec4 pores=textureGrad(skinDetailAtlas,at,1.28*dx,1.28*dy);
    s.furrow=vec4((pores.rgb*255.-128.)/127.,clamp((pores.a*255.-128.)/127.,0.,1.))*fade;

    // A slope can face the bridge or turn under the wing. Use the rest
    // normal so the film turns with the head instead of following the lens.
    s.lateral=abs(c.at.x-.5);
    s.dorsum=(1.-smoothstep(.27,.85,abs(restNormal.x)))*smoothstep(-.45,.22,restNormal.y);
    vec2 apex=(c.at-vec2(.5,.536))/vec2(.035,.023);
    vec2 ridge=(c.at-vec2(.50,.575))/vec2(.031,.062);
    s.tip=nasal*(1.-smoothstep(.65,1.27,length(apex)))*s.dorsum;
    s.bridge=exp(-dot(ridge,ridge))*smoothstep(-.25,.36,restNormal.y)*nasal*s.dorsum;
    s.underside=nasal*(1.-smoothstep(-.63,-.01,restNormal.y));
    s.malar=cheek*smoothstep(.01,.53,restNormal.y);
    s.medial=cheek*(1.-smoothstep(.087,.178,s.lateral));
    s.upward=smoothstep(.21,.89,restNormal.z)*smoothstep(-.09,.38,restNormal.y);
    s.lower=cheek*(1.-smoothstep(.435,.555,c.at.y));
    s.outer=cheek*smoothstep(.075,.16,s.lateral);
    s.contour=vec4(s.medial*smoothstep(.464,.572,c.at.y),cheek*(1.-s.quietSkin),
                   cheek*(1.-smoothstep(-.23,.28,restNormal.y)),s.lower);
    return s;
  }

  float cheekPadWeight(SkinSite s){
    return s.region.y*(1.-smoothstep(.088,.161,s.lateral));
  }

  vec3 surfacePigment(Chart c,SkinSite s,vec3 tone){
    float nasal=s.region.x,cheek=s.region.y,quiet=s.quietSkin;
    float side=nasal*(1.-s.dorsum),under=nasal*(1.-smoothstep(-.34,.32,restNormal.y));
    float fine=dot(s.region,mix(vec4(.025,.210916,0.,.22),vec4(.22,.047774,0.,.31),quiet))*(1.-.25*side);
    float mid=dot(s.region,mix(vec4(-.11741,-.66515,0.,.25),vec4(.793244,.707518,0.,.67),quiet))-.215*s.underside-.055*s.malar;
    mid=mid*(1.-.45*side)-.55853*under;
    vec3 pigment=vec3(.032,.005,-.155)*((1.+.53*(quiet-.5))*dot(s.region,vec4(.79,.46151,0.,.73)));
    pigment+=vec3(.004,-.013,-.016)*nasal;
    pigment*=max(0.,1.-.655*s.underside-.10*s.region.z*(1.-smoothstep(-.63,-.01,restNormal.y)));
    pigment+=cheek*mix(vec3(.014,.002,.055),vec3(.008,.002,.002),quiet);

    vec4 areas=vec4(s.contour.y,s.outer,s.lower,cheek*quiet);
    float spots=clamp(dot(pigmentBand(c,8.,29.),vec3(.21,.57,.22)),-.065,.064);
    float albedo=clamp(luminance(pigmentBand(c,11.,60.)),-.18,.076);
    float relief=s.reliefBand,spotTone=s.spotBand;
    float mark=cheek*smoothstep(.045,.097,-s.grain.y);
    vec4 contrast=vec4(-.055,0.,.814351,-1.232094);
    float localContrast=contrast.x*mark*s.grain.y+dot(contrast.zw,areas.xw)*relief;
    pigment+=vec3(.78,1.,1.13)*(localContrast+albedo*dot(vec4(-.00838,-.063162,0.,.313655),areas)+.2*under*spots);
    pigment+=vec3(.88,-.11,-.11)*dot(vec4(-.004,-.00785,-.006,.00246),areas);
    pigment-=vec3(.85,1.,1.14)*cheek*(.009*quiet+.014);
    vec4 cover=vec4(cheek,cheekPadWeight(s),s.outer*smoothstep(.464,.572,c.at.y),cheek*quiet);
    pigment+=vec3(.89,1.,1.15)*(spotTone*dot(vec4(-.053575,.300003,-.344531,-.087728),cover)+dot(vec4(.239933,.095697,-.047103,-.133779),s.contour)*s.grain.y+dot(vec4(-.003173,.005948,-.043021,-.007539),s.contour));
    pigment+=vec3(.85,-.17,-.15)*dot(vec4(.00288,-.005992,-.008005,-.001882),s.contour);
    float coarse=dot(coarsePigment,vec4(s.medial,s.outer,s.contour.y,nasal))*spotTone;
    float fineBand=dot(middlePigment,vec4(s.medial,s.outer,s.contour.y,nasal))*relief;
    return tone*exp(s.grain.a*(vec3(fine*s.grain.x+mid*s.grain.y+coarse+fineBand)+pigment));
  }

  // Replace part of the tiling pore field with registered furrows. Remove
  // the variance of the displaced tile before adding unresolved slopes.
  float surfaceSlope(Chart c,SkinSite s,float tileLoss,inout vec2 lean,
                     inout vec2 pores,inout float finer,inout vec3 tone){
    vec2 plateau=reliefTilt*(textureLod(skinPores,c.at,4.).rg-.5);
    lean+=dot(vec4(.92,.848563,1.,1.1)-1.,s.region)*(lean-plateau);
    float side=s.region.x*(1.-s.dorsum);
    float face=s.region.y*(1.-smoothstep(.45,.96,abs(restNormal.x)))*smoothstep(.30,.8,restNormal.z);
    float inner=face*(1.-smoothstep(.14,.22,s.lateral));
    float fraction=clamp(dot(s.region,vec4(.858,.48279,0.,.54))+.75*s.furrow.a,0.,1.);
    fraction*=(1.-.606384*side)*(1.+.04138*inner)*(1.-.066771*s.contour.y);
    float tile=mix(1.,mix(.53,dermalGrainResponse.x,s.region.y),fraction);
    float roll=dot(s.region.xy,cheekFinish.xy);
    lean+=roll*(plateau-lean);
    float scale=mix(.412,dermalGrainResponse.y,s.region.y)*fraction*max(0.,1.+dot(s.region,vec4(.083,.009,0.,0.)));
    float pitch=max(length(c.dx),length(c.dy))*4096.;
    float lost=1.-1./(1.+pow(pitch/6.,2.2));
    finer=max(0.,finer-(1.-tile*tile)*tileLoss+scale*scale*.0056*lost*.885541);
    float gain=1.+dot(s.region,vec4(1.02,1.022271,1.,1.)-1.);
    pores=(pores*tile+.42*s.furrow.rg*scale)*gain;
    finer=max(.0001,finer*gain*gain);
    tone*=exp(vec3(.97,-.13,-.1)*(.002*s.region.y)+vec3(.018,.003,-.062)*s.furrow.a);
    return fraction*clamp(s.furrow.b,-1.,1.)*max(0.,1.+dot(s.region,vec4(.14,.042,0.,0.)));
  }

  // The oil map modulates two different properties. The tight reflection
  // grows on the bridge and tip. Keep the wings and cheeks more diffuse.
  vec2 surfaceFilm(Chart c,SkinSite s,float cleft,inout float spread,inout vec3 lobes){
    float noseArea=s.region.x,cheek=s.region.y;
    float upper=noseArea*smoothstep(-.24,.24,restNormal.y)*(1.-smoothstep(.27,.85,abs(restNormal.x)));
    float outer=cheek*(1.-smoothstep(.41,.95,restNormal.z));
    float inner=cheek*(1.-smoothstep(.096,.185,s.lateral));
    float crest=cheek*smoothstep(.01,.47,restNormal.y)*smoothstep(.48,.81,restNormal.z);
    float side=noseArea*(1.-s.dorsum);
    float oil=clamp((255.*textureGrad(skinPores,c.at,c.dx,c.dy).b-128.)/58.,-1.7,1.7);
    vec2 base=s.finish*max(vec2(.1),1.+vec2(dot(vec4(1.03,1.014172,1.,1.)-1.,s.region),dot(vec4(1.09,.902691,1.,.945)-1.,s.region)));
    vec2 relief=vec2(-dot(s.region,vec4(.05,.039,0.,.057)),dot(s.region,vec4(.11,.082,0.,.066)))*oil;
    vec4 apex=vec4(.34793,.51764,.02356,-.04011);
    relief+=vec2(-apex.x,.022)*crestOil.y*s.tip+apex.zw*inner;
    relief+=vec2(-.205,.09)*s.bridge+vec2(.02,-.045)*s.underside;
    relief+=vec2(.51892,.05444)*side+vec2(-.015,.01)*upper;
    relief+=vec2(.08+lateralFinish.x,-.08+lateralFinish.y)*outer+vec2(-.12,.24)*crestOil.x*crest;
    relief+=lateralFinish.zw*noseArea;
    float grain=clamp(s.furrow.b,-.67,.47);
    float enamel=s.region.y*(.35+.65*s.upward);
    relief+=vec2(-.36,.72)*grain*enamel*cheekFinish.w;
    relief+=vec2(-.08,.33)*enamel*cheekFinish.z;
    relief+=vec2(-.17321,.13727)*mix(.74,dermalGrainResponse.z,s.region.y)*cleft;
    spread*=exp(-apex.y*s.tip-.34*s.bridge+.07*s.underside-.11486*side);
    lobes=mix(lobes,vec3(.80,1.10,.50),clamp(dot(s.region,vec4(.66,.140571,0.,0.)),0.,1.));
    lobes.z=clamp(lobes.z+.06*s.underside,.05,1.);
    vec2 film=base*exp(relief);
    film.y=min(film.y,1.65);
    return film;
  }

  // We gather only light already available to the skin, with a shorter
  // diffusion distance through the folded wall of the nostril.
  float alarFold(Ala wing){
    vec3 d=1000.*(local-nose);
    float height=smoothstep(-10.,-4.,d.y)*(1.-smoothstep(8.,15.,d.y));
    float flank=smoothstep(.49,.97,abs(d.x)/max(10.,abs(ala.x)));
    float depth=-d.z/max(10.,abs(ala.z));
    return height*flank*smoothstep(.39,.93,depth)*(1.-smoothstep(1.39,1.84,depth))*(1.-max(wing.interior,wing.depth));
  }

  vec3 alarPigment(Chart c,Ala wing,vec3 tone){
    float place=alarFold(wing);
    if(place<.001)return tone;
    vec3 coarse=textureLod(skinColour,c.at,4.75).rgb;
    vec3 skin=textureLod(skinColour,c.at,1.76).rgb;
    vec3 variation=clamp(log((coarse+.016)/(skin+.016)),-.10,.34);
    float crease=max(0.,luminance(variation));
    return tone*exp(place*nasalTransport.x*(.54*variation+.46*crease));
  }

  void foldedWing(SkinSite s,Ala wing,vec3 through,vec3 tone,vec3 dome,
                  float mirrored,inout vec3 diffuse,inout vec3 spec){
    float underside=1.-smoothstep(-.46,.19,restNormal.y);
    float inside=max(wing.depth,wing.interior);
    float rim=wing.base*(1.-inside);
    float lateral=smoothstep(.06,.94,abs(restNormal.x));
    float thick=smoothstep(.20,.74,restNormal.z);
    float travel=mix(1.,smoothstep(.03,1.,masks.g),.22)*rim*(.66*underside+.30*lateral);
    vec3 amount=clamp(travel*vec3(1.,.86,.81),0.,.84);
    if(SHOW_BODY){
      diffuse=mix(diffuse,(1.-mirrored)*tone*mix(through,dome,.50),amount);
      float cushion=rim*smoothstep(.34,.91,masks.g);
      float fold=mix(underside,inside,.66)*wing.base*lateral*thick;
      diffuse*=exp(-vec3(.92,1.,1.06)*(.04*cushion*underside-.05*rim*thick+.09*fold));
      float thin=clamp((.1+underside)*wing.base*(1.-wing.depth),0.,1.);
      diffuse+=tone*vec3(.91,.58,.37)*thin*(.08*dome);
    }
    spec*=exp(-.51*s.region.x*underside);
  }

  // A red transmission lobe is already present in the incident light
  // where a lamp shines through the thin wall. Do not count it twice.
  float secondPath(vec3 incoming){
    float transmitted=1.-incoming.g/max(.04,incoming.r);
    return 1.-smoothstep(.33,.54,transmitted);
  }

  // Some of the light entering the hollow between cheek and nose has
  // already crossed the adjacent skin. Estimate this short second path
  // from the narrow and broad illumination footprints in the head chart.
  void alarBounce(Ala wing,vec3 tone,vec3 through,vec3 dome,vec3 incident,vec3 sky,inout vec3 diffuse){
    if(!SHOW_BODY)return;
    vec3 d=1000.*(local-nose);
    float x=abs(d.x)/max(10.,abs(ala.x));
    float depth=-d.z/max(10.,abs(ala.z));
    float extent=(1.-smoothstep(1.01,1.68,x))*(1.-smoothstep(1.31,2.06,depth));
    extent*=smoothstep(-25.,-13.,d.y)*(1.-smoothstep(6.,21.,d.y));
    extent*=1.-max(wing.depth,wing.interior);
    extent*=secondPath(incident);
    if(extent<=0.)return;

    vec3 neighbour=mix(through,dome,.55);
    float direct=clamp(1.-sky.r/max(.08,incident.r),0.,1.);
    float shade=1.-smoothstep(.29,.79,direct);
    float side=smoothstep(.26,.9,x)*smoothstep(.67,1.45,depth);
    float covered=clamp(1.-incident.r/max(.08,neighbour.r),0.,1.);
    float cool=1.-smoothstep(.05,.47,1.-incident.b/max(.08,incident.r));
    float slope=1.-smoothstep(-.51,.25,restNormal.y);

    float dark=1.-smoothstep(.26,.73,luminance(incident));
    vec3 ratio=clamp(neighbour/max(incident,.06),.55,2.1);
    vec3 reflected=ratio*mix(tone,midTone,.84);
    vec3 tint=reflected-vec3(luminance(reflected));

    float amber=smoothstep(.11,.59,1.-neighbour.b/max(.08,neighbour.r));
    float shadow=smoothstep(.14,.50,covered)*dark;
    float indirect=dark*amber;
    float base=shadow*amber;
    float wall=side*indirect;
    float lower=slope*indirect;
    float pocket=(.48+.52*side)*smoothstep(1.2,1.6,depth)*smoothstep(-12.,-4.,d.y);
    float floorSkin=smoothstep(4.,14.,-d.y);
    float outerSkin=smoothstep(.14,.73,x);
    // The upward side of the wing and its lit outer edge lose different amounts of blue.
    float wingLight=dark*outerSkin*(1.-side)*wing.base;
    float guarded=1.-smoothstep(.17,.48,covered);
    float apex=1.-smoothstep(.08,.43,depth);
    float rim=outerSkin*smoothstep(.07,.47,depth);
    float litWing=smoothstep(.26,.64,1.-incident.b/max(.08,incident.r))*rim;
    float alarEdge=litWing*guarded*smoothstep(.18,.55,incident.r);

    // Colour and intensity of the second pass in log space, fitted
    // across all the portrait views.
    // Apply to the diffuse component only. Keep the wet reflection and
    // the measured visibility inside the nostril independent.
    float bounce=.12*covered+.04*cool+.006*pocket+.04*wall+.04*floorSkin*indirect+.02*wingLight;
    vec3 shift=vec3(.02324,.01696,-.00281)*covered
              +vec3(.0411,.03164,-.04426)*cool
              +vec3(.00152,.02012,.00056)*shade
              +vec3(.00192,.00356,-.01105)
              +vec3(.03798,.02336,-.00178)*pocket
              +vec3(.3891,.27999,.09234)*wall
              +vec3(-.0054,.00571,-.02774)*lower
              +vec3(.05372,.05585,.03899)*base
              +vec3(.10488,.04385,-.04159)*base*outerSkin
              +vec3(.07932,.04561,-.03095)*floorSkin*indirect
              +vec3(.10214,.042,-.07482)*wingLight
              +vec3(.133,.12119,.01109)*dark*amber*apex
              +vec3(-.1253,-.04815,.0405)*alarEdge
              +vec3(.13148,.07959,-.006)*shadow*floorSkin;
    diffuse*=exp(extent*(bounce*tint+shift));
    float wallShade=alarFold(wing)*(1.-smoothstep(.36,.91,direct))*(.57+.43*covered);
    vec3 returned=tone*mix(through,dome,.43)*vec3(1.,.69,.49);
    diffuse+=nasalTransport.y*wallShade*max(vec3(0.),returned-.55*diffuse);

    // Scattered light from the exposed tip and the upper lip reaches
    // the soft lower plane. Stop at the nostril lining, and keep the
    // incident light on the bridge as the brightest part of the return.
    float bulb=extent*apex*smoothstep(.12,.75,restNormal.z);
    float under=bulb*smoothstep(.01,.64,-restNormal.y);
    float ledge=extent*rim*(1.-side)*(1.-wing.interior);
    vec3 spill=max(vec3(0.),through-incident);
    diffuse+=tone*vec3(1.,.61,.38)*spill*(apexReturn.x*bulb+apexReturn.y*ledge);
    diffuse*=exp(vec3(.92,.47,.18)*under*(apexReturn.z*dark+apexReturn.w*covered));
  }

  float cavityDepth(float recess){
    return clamp((1.-recess)*(255./128.),0.,1.);
  }

  float noseWeight(){
    return smoothstep(-.019,-.016,local.y-nose.y);
  }

  // Resolve the difference between the direct surface normal and the
  // broad, scattered light. Keep the shadow side redder than the dome.
  void tissueLight(Chart c,SkinSite s,vec3 tone,vec3 entered,vec3 incident,vec3 through,
                   vec3 dome,vec3 shallow,float pitch,float cosine,inout vec3 diffuse){
    if(!SHOW_BODY)return;
    vec3 direct=lightAt(c.at,.24,pitch).rgb;
    float red=clamp((entered.r-direct.r)/max(.12,incident.r),-.30,.4);
    float scatter=clamp((dome.r-incident.r)/max(.12,incident.r),-.42,.82);
    float cheek=s.region.y,nasal=s.region.x;
    float saturation=cheek*dot(vec4(.131703,-.028,-.002961,0.),vec4(red,scatter,1.-clamp(cosine,.025,1.),1.));
    vec4 beds=vec4(s.outer,s.contour.y,s.lower,cheek*s.quietSkin);
    vec4 drainage=vec4(smoothstep(.06,.19,s.lateral),smoothstep(.40,.59,c.at.y),
                       smoothstep(.026,.19,s.lateral)*smoothstep(.48,.62,c.at.y),s.quietSkin);
    vec4 cheekShape=vec4(s.medial,cheek*s.upward,s.contour.z,cheek*smoothstep(.05,.6,restNormal.y));
    vec4 bridge=nasal*vec4(1.-smoothstep(.023,.058,s.lateral),smoothstep(.028,.051,s.lateral),
                           s.upward,1.-smoothstep(-.34,.32,restNormal.y));
    float flush=cheek*dot(vec4(.014,.010219,-.03959,-.0029),drainage)+dot(vec4(.003,.012,-.00844,.00179),cheekShape);
    diffuse*=exp(vec3(.75,-.16,-.17)*saturation+vec3(.8,-.22,-.22)*flush);
    diffuse*=exp(vec3(.04,.16,-.76)*(dot(vec4(.00747,-.02225,.01254,-.00492),cheekShape)+dot(vec4(.00747,-.024284,.00961,-.00673),bridge))
                +vec3(.96,1.,1.03)*(dot(vec4(.007,-.022,.016,-.013),bridge)+dot(vec4(-.01297,.01834,.01763,.00943),beds)));
    diffuse+=tone*vec3(.39,.88,1.)*clamp(shallow,-.38*incident,.5*incident)
                     *(.03*nasal+.04*(s.region.w+.44*s.furrow.a));
    float flow=dot(vec4(.03444,.002498,-.039475,-.006495),vec4(cheekPadWeight(s),s.contour.yzw));
    vec3 spread=clamp((through-incident)/max(vec3(.12),incident),-.27,.56);
    diffuse*=exp(spread*vec3(1.,.82,.77)*flow*smoothstep(.1,.45,masks.g));
    diffuse*=exp(-.00552*cheekShape.y*vec3(.8,1.,1.05));
  }

  // Skin on the exposed ala receives both the key and the diffuse return
  // from the rest of the face. The two paths have different colour loss.
  void nasalReturn(float nasal,float edge,float exposed,float covered,
                   float side,float warm,float facing,vec3 incident,inout vec3 diffuse){
    float amber=clamp(1.-incident.b/max(.12,incident.r),0.,1.);
    vec4 wall=nasal*vec4(exposed,facing,warm,facing*amber);
    vec4 ridge=nasal*vec4(covered,1.-side,side*facing,exposed*edge);
    float red=dot(vec4(.096486,.000447,-.484651,-.481839),wall)+dot(vec4(-.016523,.004943,-.002382,-.174507),ridge);
    float gold=dot(vec4(-.181473,.015567,.027219,-.216083),wall)+dot(vec4(.007414,.040872,-.114969,0.),ridge);
    float dim=1.-smoothstep(.27,.75,luminance(incident));
    float dusk=smoothstep(.16,.45,amber)*dim;
    float fade=smoothstep(.22,.80,abs(restNormal.x));
    vec3 d=1000.*(local-nose);
    float apex=1.-smoothstep(.07,.46,-d.z/max(10.,abs(ala.z)));
    float strength=clamp(dusk*dot(vec4(.166,-.457,.47,.78),vec4(1.,fade,smoothstep(-.51,.25,restNormal.y),apex)),0.,1.);
    strength*=secondPath(incident)*(1.-smoothstep(.58,.94,side)*smoothstep(.35,.72,amber));
    // A return through the tissue cannot cancel the colour of the skin.
    // Limit its chromatic shift in proportion to the pigment still visible
    // after scattering. Keep the measured intensity of the exposed wing.
    vec3 shift=mix(1.,nasalTransport.z,smoothstep(.40,.65,amber))*(1.-strength)*(vec3(.70,-.26,-.24)*red+vec3(.07,.08,-.91)*gold);
    vec3 pigment=diffuse/max(incident,vec3(.05));
    float blush=log(max(1.,pigment.r/max(.035,pigment.g)));
    float cooling=max(0.,shift.g-shift.r);
    float demand=cooling-0.2*blush;
    float excess=smoothstep(.0,0.39,demand);
    float recover=0.94*excess*smoothstep(0.47,0.652,amber);
    vec3 current=diffuse*exp(shift);
    diffuse*=exp(shift*(1.-recover));
    if(recover>.0)diffuse*=mix(1.,luminance(current)/max(.0001,luminance(diffuse)),.95);
  }

  // Light comes out through a shorter column of tissue at a steep
  // turn, and over a wider area on the cheek than at the nasal rim.
  void skinReturn(Chart c,SkinSite s,vec3 incident,vec3 sky,vec3 through,
                   float pitch,float cosine,inout vec3 diffuse){
    float cheek=s.region.y;
    if(cheek+s.region.x<.00001||!SHOW_BODY)return;
    float direct=clamp(1.-sky.r/max(.08,incident.r),0.,1.);
    float edge=1.-smoothstep(.13,.91,cosine);
    float exposed=smoothstep(.68,.94,direct);
    float covered=1.-smoothstep(.19,.74,direct);
    float side=1.-smoothstep(.24,.91,restNormal.z);
    float warm=smoothstep(.8,2.,incident.r);
    float facing=smoothstep(.36,.74,direct);
    if(s.region.x>.0)
      nasalReturn(s.region.x,edge,exposed,covered,side,warm,facing,incident,diffuse);
    if(cheek<.00001)return;
    float steep=smoothstep(.52,.84,abs(restNormal.x));
    vec3 entry=cheek*vec3(exposed*edge,exposed,edge);
    vec3 path=cheek*vec3(facing*side,warm,facing*edge);
    vec3 depth=cheek*vec3(facing,edge,steep);
    float scatter=dot(vec3(-.046945,.018372,-.021122),entry)+dot(vec3(-.034679,-.040607,.060607),path);
    float red=dot(vec2(-.038066,.007995),entry.xy)+.029825*path.z;
    float blue=dot(vec3(-.044713,-.016953,-.010422),depth);
    float absorption=dot(vec3(-.003292,-.031108,.02303),depth);

    vec4 wide=lightAt(c.at,11.,pitch);
    vec3 pad=wide.rgb/max(.35,wide.a)+sky;
    vec3 energy=max(vec3(.095),incident);
    vec3 shallow=clamp((through-incident)/energy,-.40,.66);
    vec3 deep=clamp((pad-incident)/max(vec3(.12),incident),-.31,.50);
    float top=smoothstep(-.1,.32,restNormal.y)*smoothstep(.2,.93,restNormal.z);
    vec4 mask=cheek*vec4(covered,1.-covered,top,(1.-edge)*covered);
    // Match the broad contrast on the displaced surface. The same
    // 11 mm neighbourhood is sampled at different points on its slopes.
    #ifdef DERMAL_SURFACE
      const float rollResponse=-0.030032;
    #else
      const float rollResponse=-0.014032;
    #endif
    vec3 roll=cheek*vec3(covered,1.-side,edge);
    diffuse*=exp(-vec3(.94,-.18,-.52)*scatter-vec3(.79,-.22,-.19)*red
                +vec3(.05,.14,-.82)*blue+vec3(.99,1.,1.07)*absorption
                +shallow*dot(vec4(.115927,.152016,-.179384,-.150296),mask)+deep*dot(vec3(-.040951,rollResponse,-.095788),roll));
    float grain=s.reliefBand,spotTone=s.spotBand;
    float modulation=dot(vec4(-.114081,-.019872,-.31195,.42527),mask)*grain+dot(vec2(-.021402,.061985),roll.xy)*spotTone;
    diffuse*=exp(vec3(.9,1.,1.06)*modulation);
    vec4 flowWeight=vec4(covered*cheek,exposed*cheek,steep*cheek,cheek*top);
    diffuse*=exp(vec3(.81,-.19,-.17)*dot(flowWeight,padFlush));
  }

  // Foreshortened ridges screen one another. Unresolved cheek fuzz catches
  // a small share of grazing light, even away from the specular peak.
  void surfaceShelter(SkinSite s,Ala wing,float cleft,float cavity,float cosine,
                      vec3 incident,vec3 sky,inout vec3 diffuse,inout vec3 spec){
    vec2 furrow=vec2(min(0.,cleft),max(0.,cleft));
    diffuse*=exp(vec3(.81,1.,1.04)*dot(vec2(.111,.121516),furrow));
    spec*=exp(dot(vec2(.43,.41714),furrow));
    float nasal=s.region.x,cheek=s.region.y;
    float rise=smoothstep(-.15,.17,restNormal.y);
    diffuse*=exp(nasal*mix(.058,.016,rise));
    vec3 d=1000.*(local-nose);
    float center=1.-smoothstep(.17,.97,abs(d.x)/max(10.,abs(ala.x)));
    float baseFold=smoothstep(1.1,6.9,-d.y)*(1.-smoothstep(9.,13.,-d.y));
    float lateral=smoothstep(.10,.67,abs(d.x)/max(10.,abs(ala.x)));
    vec3 floor=vec3(.90,.45,.22)*alarReturn.x;
    vec3 sideWall=vec3(.62,.27,.14)*alarReturn.y;
    vec3 septum=vec3(.76,.71,.53)*alarReturn.z;
    float unlit=1.-smoothstep(.3,.83,luminance(incident));
    diffuse*=exp(wing.base*(1.-wing.interior)*baseFold*(lateral*floor+center*septum));
    diffuse*=exp(alarFold(wing)*unlit*sideWall);
    float tipRise=(1.-center)*wing.base*max(0.,restNormal.z);
    diffuse*=exp(alarReturn.w*tipRise*vec3(.84,.31,.17));

    float nv=clamp(cosine,.08,1.);
    float depth=min(4.,1./nv-1.);
    float grazing=1.-smoothstep(.12,.56,nv);
    float cover=1.-smoothstep(.25,.84,cosine);
    float screened=cheek*(.17*depth+.042631*grazing)+nasal*dot(vec2(.61883,.518),vec2(depth,grazing));
    float pad=cheekPadWeight(s);
    vec4 shape=vec4(pad*cover,s.contour.z,s.upward*pad,cheek*smoothstep(.07,.47,restNormal.y));
    spec*=exp(dot(vec4(-.08782,.032209,-.097717,-.001429),shape)-screened);

    float under=smoothstep(.08,.90,-restNormal.y);
    float occluded=cavity*max(0.,1.-.69*max(wing.depth,wing.interior));
    diffuse*=exp(-vec3(.75,1.,1.08)*occluded*(.36-.12*under));
    float edge=1.-smoothstep(.07,.63,restNormal.z);
    float canopy=(1.-smoothstep(.45,.89,abs(restNormal.x)))*smoothstep(.34,.72,restNormal.z);
    spec*=exp(nasal*dot(vec4(-.108,-.089373,-.07,-.19),vec4(edge,under,canopy,grazing))-.56*occluded);

    float nap=cheek*pow(1.-clamp(cosine,.025,1.),2.);
    float brushed=nap*(1.+.66*clamp((127.*s.furrow.r+.5)*(3./255.),-.8,.8));
    if(SHOW_FILM)spec+=.055*brushed*mix(sky,incident,.29);
    diffuse*=exp(-vec3(1.,.96,.96)*.054*nap);
    vec4 nasalShape=vec4(s.tip,s.bridge,wing.base*(1.-smoothstep(.10,.81,masks.g)),nasal*(1.-s.dorsum));
    diffuse*=exp(dot(vec4(-.03246,.09745,-.103,-.07),nasalShape)*vec3(.9,1.,1.03));
    spec*=exp(.29*s.tip+.18*s.bridge);
  }

  vec3 noseVisibility(Ala wing,vec3 radiance,float recess,vec3 incident){
    float blocked=cavityDepth(recess)*noseWeight();
    float weight=mix(.74,.69,smoothstep(.075,.6,blocked));
    weight-=.15*smoothstep(-.15,.66,-restNormal.y);
    weight+=.04*smoothstep(.1,.73,luminance(incident));
    vec3 reflected=inRecess(wing,radiance,blocked*(1.-nasalTransport.w*alarFold(wing)),incident);
    radiance=mix(radiance,reflected,clamp(weight,0.,1.));
    float rim=wing.base*(1.-smoothstep(-.77,.37,restNormal.y));
    float underside=.5+.5*smoothstep(-.82,.12,restNormal.y);
    float shade=max(wing.depth,wing.interior)*(.18*underside+.10*rim);
    return radiance*exp(-mix(vec3(1.),vec3(.9,1.12,1.3),.68)*shade);
  }
#endif
`;

export const portraitPigment=`      SkinSite site=skinSite(place,fine,lip.red);
      float bowSkin=(1.-smoothstep(.026,.064,abs(place.at.x-.5)))*smoothstep(.421,.444,place.at.y)*(1.-smoothstep(.46,.483,place.at.y));
      site.grain.xy*=1.-bowSkin;
      tone=surfacePigment(place,site,tone);
      float cheeks=site.region.y;
      float nosePatch=site.region.x;
      vec2 skinZones=vec2(nosePatch,cheeks);
      float subgrain=luminance(pigmentBand(place,1.,5.));
      float midskin=luminance(pigmentBand(place,5.,17.));
      float soften=subgrain*dot(skinZones,pigmentContrast.xy)+midskin*dot(skinZones,pigmentContrast.zw);
      float pigmentMark=smoothstep(.04,.15,-site.stain);
      tone*=exp(vec3(.87,1.,1.09)*clamp(-soften,-.07,.065)*(1.-pigmentMark));
      tone*=exp(vec3(.91,-.06,-.11)*dot(skinZones,pigmentShift.xy)+vec3(.11,.07,-.89)*dot(skinZones,pigmentShift.zw));
      float stain=site.stain;
      float rouge=clamp(stain,-.086,.09);
      float marks=min(0.,stain+.045);
      float clearZone=clamp(cheeks+.16*site.region.x+.37*site.region.z+.11*site.region.w,0.,1.);
      tone*=exp(clearZone*(rouge*vec3(.76,-.35,-.47)*skinMark.x+marks*vec3(.45,1.,1.21)*skinMark.y));`;

export const skinCompression=`          vec3 activeSites=foldGain*shares;
          float muscle=clamp(dot(activeSites,vec3(1.)),0.,1.);
          float soft=clamp(dot(site.region,vec4(.72,1.,.52,.76)),0.,1.);
          float drive=clamp(lipActivity,0.,1.);
          float engaged=max(smoothstep(0.,.33,muscle),drive);

          float resolve=1.-smoothstep(.28,.66,footprint);
          float activity=soft*resolve*engaged*site.grain.a;
          float coverage=1.-smoothstep(.13,.71,abs(stain)*7.);
          float variation=mix(1.,.15+1.33*coverage,skinMark.z);
          // Edge stretch in the two material axes, independent of view.
          vec3 dryX=dFdx(local),dryY=dFdy(local);
          vec2 bindLength=vec2(length(dryX*place.dy.y-dryY*place.dx.y),
                               length(dryY*place.dx.x-dryX*place.dy.x));
          vec2 moved=vec2(length(X*place.dy.y-Y*place.dx.y),
                          length(Y*place.dx.x-X*place.dy.x));
          vec2 strain=clamp((bindLength-moved)/max(bindLength,vec2(1.e-10)),-.28,.28);
          // A narrow fold catches light across the direction of compression.
          // Keep pigment stable as the mouth opens and closes.
          vec2 relief=clamp(0.88*strain,-.21,.32);
          float response=activity*skinMark.w*variation;
          pores*=1.+response*relief;
          finer*=1.+response*dot(relief,vec2(.74));`;

export const cheekAndNoseFilm=`        // Hair, the nose and the turning cheek leave parts of the face
        // lit mostly by the room. Small folds there receive a broad source.
        float directShare=luminance(entered)/max(.0001,luminance(incident));
        float shade=1.-smoothstep(.16,.74,directShare);
        float flush=activity*cheeks;
        float darkSkin=shade*flush*(1.-pigmentMark);
        float mottling=.28*subgrain+.24*midskin+.16*site.grain.y+.015*site.furrow.b;
        tone*=exp(-vec3(.82,1.,1.06)*darkSkin*clamp(mottling,-.12,.11));
        // A few distinct warm spots survive the return from the cheek.
        float pigment=1.3*marks+.23*clamp(stain,-.062,.08);
        tone*=exp(flush*(pigment*vec3(.61,1.,1.15)+0.07*shade*vec3(.44,.14,-.21)));
        float crest=activity*site.malar*(1.-shade);
        surface*=exp(crest*vec2(-.32,.86)*(0.19+0.64*site.furrow.b));
        float dryness=max(0.,site.region.x-site.tip-site.bridge)*activity;
        float wax=activity*max(site.tip,site.bridge);
        surface*=exp(vec2(.24,-.18)*dryness*0.92);
        float oil=clamp(crestOil.z*site.grain.y+crestOil.w*site.furrow.b,-.34,.32);
        surface*=exp(vec2(-.64,1.)*oil*activity*.18+vec2(.087,-.12)*0.31*wax);`;

export const poreScatter=`      #ifdef OWN_RIG
        if(SHOW_BODY)diffuse+=tone*(1.-mirrored)*clamp(shallow,-.24*incident,.34*incident)*vec3(.54,.86,1.)*(activity*.052);
      #endif
      if(SHOW_BODY){
        float phase=site.furrow.b;
        vec3 directFoil=clamp(shallow,-.43*incident,.46*incident);
        diffuse+=tone*(1.-mirrored)*directFoil*vec3(.57,.88,1.)*dot(skinZones,poreLight.xy);
        diffuse*=exp(phase*vec3(.93,1.,1.03)*dot(skinZones,poreLight.zw));
      }`;
