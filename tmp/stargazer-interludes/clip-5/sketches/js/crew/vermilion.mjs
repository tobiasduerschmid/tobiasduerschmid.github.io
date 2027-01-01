// Colour and wet reflection of the vermilion, and contact between its
// moving margins. The teeth already measure both rims in head-space mm.
// Short shadows on the vermilion. The coarse room shadow has a normal
// bias comparable to lip thickness. A source below the tangent to the
// near cheek cannot reach a wet surface inside the corner.
export const lipHorizon=`
  #ifdef LIP_FILM
    uniform vec4 mouthBanks[2];
    uniform vec3 mouthOrigin;
    float pastCheek(vec3 direction,float radius){
      float red=smoothstep(.07,.74,masks.b);
      if(red==0.)return 1.;
      vec3 ray=direction*mat3(modelMatrix)*headBasis;
      vec3 pt=1000.*((posed-mouthOrigin)*headBasis);
      vec4 bank=ray.x<0.?mouthBanks[0]:mouthBanks[1];
      if(bank.w==0.)return 1.;
      vec3 border=bank.xyz-pt;
      float run=abs(border.x),lateral=abs(ray.x);
      float distance=max(1.,length(border.xz));
      float above=(run*ray.z-lateral*border.z)/distance;
      float width=max(.018,radius);
      float clear=smoothstep(-width,width,above);
      float rise=abs(ray.y*run-border.y*lateral);
      float meet=1.-smoothstep(9.*lateral,20.*lateral+width*distance,rise);
      return 1.-red*bank.w*meet*(1.-clear);
    }
  #endif
`;

export const vermilion=`
  #ifdef LIP_FILM
  // The displaced surface resolves the grooves over the exposure.
  // The preview integrates them over the pixel footprint.
  #ifdef DERMAL_SURFACE
    const vec4 upperRollTone=vec4(0.002012,0.015346,-0.022095,0.27057);
    const vec4 contactOcclusion=vec4(0.237808,0.548782,0.632174,0.097928);
    const vec4 padPigment=vec4(-0.005921,-0.027716,0.787186,0.119888);
    const vec4 lipFlankTint=vec4(-0.021593,0.030913,-0.035457,0.061153);
    const vec4 lipDepthTint=vec4(-0.022589,0.012528,0.00445,0.010293);
    const vec4 lipGrazing=vec4(-0.015992,-0.06025,-0.045363,-0.044323);
    const vec4 furrowRelief=vec4(-0.095803,0.034337,0.170547,0.170491);
    const vec4 turningLip=vec4(0.006644,-0.066641,-0.0528,0.057078);
    const vec4 lipPath=vec4(0.007563,-0.009338,0.072931,-0.01006);
    const vec4 edgeTint=vec4(0.467177,0.05,0.301524,-0.047134);
    const vec4 contactTint=vec4(0.503908,0.149107,0.038786,0.024);
    const vec4 lipCore=vec4(0.018754,-0.02417,-0.00704,-0.059736);
    const vec4 filmPath=vec4(-0.008214,-0.008418,-0.013923,-0.001904);
  #else
    const vec4 upperRollTone=vec4(0.002065,0.015527,-0.022683,0.270884); // Upper lip, side and centre, pigment relief, height at the bow
    const vec4 contactOcclusion=vec4(0.238018,0.54826,0.631455,0.098722); // Corner, pinched fold, exposed surface and flank
    const vec4 padPigment=vec4(-0.00246,-0.028959,0.79263,0.119612); // Body, lower roll, upper grazing light and corner
    const vec4 lipFlankTint=vec4(-0.021802,0.03628,-0.037254,0.029294); // Flank, centre, upper grazing colour and lower film
    const vec4 lipDepthTint=vec4(-0.020619,0.012087,0.005919,0.009586); // Red in the centre and outer pad, green and blue shift
    const vec4 lipGrazing=vec4(-0.027356,-0.04725,-0.040394,-0.047395); // Red, yellow, film and lower margin at a grazing angle
    const vec4 furrowRelief=vec4(-0.09788,0.076858,0.156898,0.004306); // Slope and pigment along the roll, facing and at grazing
    const vec4 turningLip=vec4(0.006764,-0.064441,-0.050054,0.056002); // Pigment change on exposure, RGB and lower roll
    const vec4 lipPath=vec4(0.008389,-0.007473,0.072163,-0.008972); // Lateral and oblique absorption, colour and reflection
    const vec4 edgeTint=vec4(0.462006,0.05,0.277924,-0.050919); // Colour in the upper and lower contact, sheen on the fold
    const vec4 contactTint=vec4(0.492097,0.146339,0.03732,0.024214); // Upper and lower return, flank colour and value
    const vec4 lipCore=vec4(0.028749,-0.031906,-0.026019,-0.036748); // Red and green in the upper and lower pad
    const vec4 filmPath=vec4(-0.016779,-0.036653,-0.004661,-0.001833); // Short path through upper and lower film, reflection and grazing tint
  #endif

    uniform vec3 upperRim[7],lowerRim[7],mouthEnds[2];
    uniform sampler2D lipColour;
    uniform float lipActivity;

    // The master displaces the wet rim and averages its glints over
    // the exposure. Preserve the same colour and contrast on the relief.
    #ifdef DERMAL_SURFACE
      const float upperLipRed=.093922;
      const float flankReflection=.519219;
      const float grazingRed=.013403;
      const float grazingGold=-.014212;
      const float grazingFurrow=.465565;
      const float grazingGrain=.247887;
      const float lipHorizonLight=.071149;
    #else
      const float upperLipRed=.091522;
      const float flankReflection=.530219;
      const float grazingRed=.002973;
      const float grazingGold=-.001112;
      const float grazingFurrow=.345565;
      const float grazingGrain=.282887;
      const float lipHorizonLight=.070749;
    #endif

    // The relaxed notch stays attached to its tissue. When the cheeks
    // pull or the jaw opens, follow the seam into the moving commissure.
    float lipContact(out float corner,out float shade,out float rollOver,out float recessLip){
      vec3 pt=1000.*((posed-mouthOrigin)*headBasis);
      float x=pt.x;
      int k=0;
      for(int i=1;i<6;i++)if(x>.5*(upperRim[i].x+lowerRim[i].x))k=i;
      vec3 a=upperRim[k],b=lowerRim[k];
      vec3 c=upperRim[k+1],d=lowerRim[k+1];
      float left=.5*(a.x+b.x),right=.5*(c.x+d.x);
      float t=clamp((x-left)/max(.25,right-left),0.,1.);
      float gap=max(0.,mix(a.y-b.y,c.y-d.y,t));
      float beyond=max(left-x,x-right);
      vec3 tip=x<.5*(upperRim[3].x+lowerRim[3].x)?mouthEnds[0]:mouthEnds[1];
      float reach=clamp(beyond/max(.25,max(left-tip.x,tip.x-right)),0.,1.);
      float opening=gap*(1.-reach);
      float seam=mix(mix(.5*(a.y+b.y),.5*(c.y+d.y),t),tip.y,reach);
      float h=pt.y-seam;
      float toRim=abs(abs(h)-.5*opening);
      float opposed=1.-smoothstep(.09,1.73,toRim);
      recessLip=mix(opposed,1.,1.-smoothstep(.08,.55,masks.g));
      float pocket=(1.-smoothstep(1.,7.,length(pt.xz-tip.xz)))*exp(-.48*h*h);
      vec3 diff=pt-tip;
      float width=1.-smoothstep(0.,7.,opening);
      float depth=diff.z*.48;
      float angle=sign(tip.x)*diff.x;
      // Crease and rounded pad share a moving origin. Side light reaches
      // under the lip as its corner opens, releasing the soft shadow.
      float band=angle*angle+1.24*depth*depth;
      float arc=mix(diff.y,h,smoothstep(.2,3.,-angle))-.025*angle;
      float strength=.41+.59*width;
      shade=strength*(.2*exp(-.206*band-.69*arc*arc)+.10*exp(-.065*band-.056*diff.y*diff.y));
      float r=angle+.29;
      float rise=mix(diff.y-.30*min(angle,0.),h,smoothstep(.6,3.9,-angle))+.20+.10*angle;
      float cone=r*r+.128*diff.z*diff.z+1.8*rise*rise;
      float hollow=exp(-.32*cone);
      float rim=exp(-.126*cone);
      float engage=(.43+(1.-.43)*width);
      shade+=engage*(.858372*hollow+.160907*rim);
      float ledge=diff.y+.09*angle+1.85;
      float below=exp(-.08*r*r-.178*ledge*ledge-.025*diff.z*diff.z);
      shade+=engage*.12*below;
      // Wet tissue ends before the outer cheek. Roll the border around
      // the two lips where they narrow instead of drawing it to a point.
      float landing=smoothstep(-7.3,1.2,angle);
      float inside=smoothstep(.56,1.9424,abs(rise));
      float returnToCheek=landing*inside*exp(-.029*band-.034*diff.y*diff.y);
      rollOver=(.43*returnToCheek+.17*landing)*smoothstep(.24,.92,masks.g);
      float seamShade=exp(-1.45*h*h-.075*band);
      shade+=strength*(.29008*seamShade+.169772*returnToCheek);
      float breadth=1.-smoothstep(.16,2.51,abs(h));
      float pinched=width*breadth;
      shade*=mix(contactOcclusion.x,contactOcclusion.y,pinched);
      corner=pocket*(1.-smoothstep(1.,5.,opening));
      return 1.-smoothstep(0.,4.,opening);
    }

    struct Lip{float red;float wet;float seal;float shade;float lower;float part;};

    // The pigment falls off across the edge and into the moving cheek.
    // Return the fraction that has left the wet surface.
    float lipTint(float red,float inner,float spread,float body,float lower,float touch,
                  float rollOver,vec3 relief,inout vec3 tone){
      float sides=smoothstep(.009,.019,spread);
      float seamSide=smoothstep(.014,.023,spread);
      float recess=1.-smoothstep(.42,.95,masks.g);
      float part=1.-touch;

      float plate=1.-smoothstep(.08,.81,inner);
      float endShadow=smoothstep(.39,.94,masks.g);
      float amount=body*plate;
      tone*=1.+amount*mix(vec3(upperLipRed,.076516,-.000418),vec3(.100287,-.015824,.000029),lower);
      tone*=1.+amount*sides*mix(vec3(.029231,.040122,.017362),vec3(.041862,.058297,.003711),lower);
      tone*=1.+amount*seamSide*vec3(-.000696,-.046807,-.095965);
      tone*=1.+amount*.029792*(1.-lower);
      float end=smoothstep(.010,.022,spread);
      float veil=1.-smoothstep(.09,.83,inner);
      float verge=end*veil*red*(1.-smoothstep(.78,1.,red));
      float returnSkin=end*veil*body*mix(.02429,-.007996,lower);
      float erase=clamp(.213*verge+returnSkin*smoothstep(.18,.85,masks.g),0.,.93);
      tone=mix(tone,midTone*vec3(1.,.97,.93),erase);
      float blush=veil*body*smoothstep(.009,.018,spread);
      tone*=1.+blush*mix(-.045899,.086409,lower)*vec3(.74,-.32,-.42);
      tone*=1.+body*part*mix(vec3(-.030586,.059321,.042472),vec3(-.048586,.100681,.047506),lower);
      tone*=1.+body*sides*recess*vec3(.17538,.137219,.057089);
      tone+=body*relief*(.220319+.060683*lower-.299531*sides);
      float soften=seamSide*mix(.075041,.080027,lower);
      tone=mix(tone,midTone,clamp(soften*amount*endShadow,0.,1.));
      // Mix out the red as it turns onto the last part of the cheek.
      float lipFlank=smoothstep(.0135,.0215,spread)*veil;
      float lowerEdge=lipFlank*lower*(1.-smoothstep(.09,.88,red))*red;
      float taper=smoothstep(.006,.018,spread)*smoothstep(.06,.53,red)*(1.-smoothstep(.66,.99,red));
      tone=mix(tone,midTone*vec3(1.,.88,.82),clamp(.852316*lowerEdge+.156926*taper*veil,0.,.74));
      tone*=1.+(.166*body*lipFlank+.209656*taper*veil)*vec3(.37,-.48,-.23);
      float shoulder=lower*smoothstep(.008,.0195,spread)*smoothstep(.08,.67,red);
      float rollUnder=shoulder*smoothstep(.19,.83,masks.g);
      float cheekReturn=veil*clamp(rollOver*smoothstep(.02,.65,red)+.158514*rollUnder,0.,.82);
      tone=mix(tone,midTone*vec3(1.,.85,.79),cheekReturn);
      tone*=1.+shoulder*vec3(.9,.18,-.16)*.01089;
      float halfRoll=lower*smoothstep(.004,.011,spread)*(1.-smoothstep(.012,.020,spread));
      tone*=1.+halfRoll*body*.000008;
      tone*=exp(body*part*(turningLip.xyz+lower*turningLip.w));
      return cheekReturn;
    }

    float wetMargin(vec2 uv,float footprint,float spread,float red,float body,float lower,
                      float inner,float part,vec3 relief,inout vec3 tone){
      // Two pads of tissue separated by a moist crease.
      vec3 neighborhood=textureLod(lipColour,uv,log2(max(6.,footprint))).rgb;
      vec3 filmBand=neighborhood-textureLod(lipColour,uv,log2(max(31.,footprint))).rgb;
      float groove=clamp(22.*dot(filmBand,vec3(.61,.3,.09)),-1.,1.);

      float middle=1.-smoothstep(.0005,.0036,spread);
      float ball=exp(-.075*pow(max(0.,abs(spread*1000.-7.82)),2.));
      float thin=smoothstep(.0035,.009,spread);
      float exposed=(1.-smoothstep(.15,.6,inner))*lower;
      float split=(.382235+.205082*part)*middle;
      float bead=(.113117+.080268*part)*ball;
      float rolls=.5+.5*cos((spread*1000.-6.2)*.57);
      tone*=1.+body*groove*.006353;
      // Break up the return as the vertical furrows of the lower pad open.
      tone+=body*part*lower*relief*.156244;
      tone*=1.+body*part*lower*groove*.189499;
      float humid=mix(.93,1.,lower)+(1.-lower)*.14*smoothstep(.03,.34,inner);
      float upperEdge=smoothstep(.68,.94,red);
      float wet=body*mix(mix(1.,upperEdge,.982),1.,lower)*min(1.,humid+mix(.049,0.,lower))*(1.-smoothstep(.009+2.1914*.001,.019+2.734059*.001,spread));
      wet=clamp(wet*clamp(1.+(.5-2.)*dot(relief,vec3(.5,.4,.1)),.58,1.22),0.,1.);

      wet=clamp(wet*(1.+exposed*(bead-split)),0.,1.);
      tone*=1.-body*exposed*middle*.113958;
      tone*=1.-body*exposed*part*thin*.06792;
      wet*=clamp(1.+.076688*groove-.073517*lower*(1.-rolls)-.069135*abs(groove),.3,1.);
      // A narrow median cleft divides the lower pads. Smaller furrows
      // travel with the tissue and become more pronounced as it rolls.
      float mid=spread*1000.+.286049;
      float roll=spread*1000.-7.352629;
      float central=exp(-.5*mid*mid/(.494591*.494591));
      float outerDry=exp(-.5*roll*roll/(.26*.26));
      float ridgeWet=.86-.14*groove;
      float drying=central*mix(.24578,.0715,part)+outerDry*mix(.155,.554569,part);
      wet*=clamp(1.-drying*lower*ridgeWet,0.,1.);
      return wet;
    }

    Lip lipSurface(Chart place,inout vec3 tone){
      // The local 1024 x 512 tile occupies [1536,2560) x [2112,2624)
      // of the 4096 chart. Detail stays attached even as the mouth opens.
      vec2 scale=vec2(4.,8.);
      vec2 uv=(place.at-vec2(.375,.359375))*scale;
      vec2 edge=min(uv,1.-uv);
      if(min(edge.x,edge.y)<=0.)return Lip(0.,0.,0.,0.,0.,0.);
      vec4 sampleLip=textureGrad(lipColour,uv,place.dx*scale,place.dy*scale);
      float fade=smoothstep(.01,.14,min(edge.x*1.5,edge.y));
      tone=mix(tone,sampleLip.rgb,fade);
      float red=clamp(2.*sampleLip.a-1.01,0.,1.);
      // Where the new bow is lower, continue the skin of the
      // philtrum past the previous vermilion. Preserve pore colour.
      float rise=uv.y;
      float crown=(1.-smoothstep(.048,.19,abs(uv.x-.50)))*smoothstep(.712,.784,rise)*(1.-smoothstep(.8,.893,rise));
      float skin=crown*(1.-smoothstep(.0,.81,red));
      if(skin>.0){
        vec3 clear=textureLod(lipColour,uv+vec2(0.,.072),3.4).rgb;
        vec3 exposed=textureLod(lipColour,uv,2.3).rgb;
        vec3 tint=clamp(log((clear+.006)/(exposed+.006)),vec3(-.078),vec3(.29));
        tone*=exp(skin*0.93*tint);
      }
      float fringe=4.*red*(1.-red)*crown;
      tone*=exp(-0.275*fringe*vec3(.17,.05,.012));
      float spread=abs(local.x-jaw.x);
      float notch,shadow,rollOver,recessLip;
      float touch=lipContact(notch,shadow,rollOver,recessLip);
      shadow*=fade;
      if(red<=0.)return Lip(0.,0.,0.,shadow,0.,1.-touch);
      float inner=clamp(-masks.a,0.,1.);
      float lower=1.-smoothstep(.407,.418,place.at.y);
      float body=red*(1.-smoothstep(.50,.85,inner));
      float side=smoothstep(.007,.019,spread);
      tone*=mix(vec3(1.),vec3(1.016,.962,.979),body);
      // At the turned edge, more of the return has traversed the
      // vascular layer. Retain that tint up to the contact line.
      float opposed=1.-smoothstep(.28,.83,masks.g);
      float tucked=side*mix(edgeTint.x,edgeTint.y,lower)*opposed;
      tone*=mix(vec3(1.),vec3(.798,1.192,1.056),body*(side-tucked));
      // Keep the relief and blood variation of the high-resolution scan.
      // Sample the same area of the chart in close and distant shots.
      float footprint=4096.*max(length(place.dx),length(place.dy));
      vec3 relief=sampleLip.rgb-textureLod(lipColour,uv,log2(max(16.,footprint))).rgb;
      tone+=.71*body*relief*smoothstep(.42,.97,body);
      float padArea=(1.-lower)*body;
      float exposure=1.-smoothstep(.09,.64,inner);
      float awayEven=smoothstep(.010,.023,spread);
      float depthTint=mix(lipDepthTint.x,lipDepthTint.y,awayEven);
      tone*=exp(exposure*body*vec3(depthTint,lipDepthTint.z,lipDepthTint.w));
      float flank=smoothstep(.005,.018,spread);
      float tint=body*(lipFlankTint.x*flank+lipFlankTint.y*(1.-flank));
      tone*=exp(tint*vec3(1.,.03,-.25));
      float bulb=1.-smoothstep(.003,.014,spread);
      float held=padArea;
      tone*=exp(held*mix(upperRollTone.x,upperRollTone.y,bulb));
      tone*=exp(body*vec3(1.,.54,.48)*(padPigment.x+padPigment.y*lower));
      tone+=held*relief*upperRollTone.z;

      tone=max(vec3(.0001),tone)*(1.+.113*body*(1.-touch));
      float cheekReturn=lipTint(red,inner,spread,body,lower,touch,rollOver,relief,tone);
      float part=1.-touch;
      float wet=wetMargin(uv,footprint,spread,red,body,lower,inner,part,relief,tone);
      // Contact releases when the lips part. The lower roll turns out
      // into the light before the rest of the fold opens.
      float fold=1.-smoothstep(.08,.62,masks.g);
      float seal=body*fold*mix(.05,.93,touch)*(1.+mix(.22193,.195606,lower));
      float core=1.-smoothstep(.001,.012,spread);
      seal*=1.-.87*core*lower*(1.-smoothstep(.37,.5,inner));
      seal+=.528332*body*notch*(1.-seal);
      seal*=1.-part*.181032;
      seal*=1.-cheekReturn*.6;
      float crest=smoothstep(.003,.015,spread);
      seal*=1.-contactOcclusion.z*(1.-recessLip);
      seal*=1.-contactOcclusion.w*crest;
      wet*=1.-cheekReturn*.93;
      return Lip(body,wet,min(seal,1.),shadow,lower,part);
    }

    vec3 lipVisibility(Lip lip,float blocked){
      float outwards=smoothstep(.012,.022,abs(local.x-jaw.x));
      float shadow=blocked*(.2+.8*smoothstep(.13,.48,blocked));
      float bank=mix(-.283194,.010991,outwards)*(1.-.828615*lip.part);
      float facing=mix(1.,.88-restNormal.y*.4,.557446);
      return exp(-vec3(.91,1.05,1.16)*shadow*bank*facing);
    }

    // At a turn the thin lower roll still sees light through its neighbour.
    // The closed seam, dry margin and the inner mouth stay in shadow.
    void lowerReturn(Lip lip,Chart c,vec3 view,float inside,float slant,float pitch,
                     vec3 tone,vec3 sky,vec3 dome,vec3 spec,inout vec3 diffuse){
      if(!SHOW_BODY||lip.lower*lip.red<=0.)return;
      float along=local.x-jaw.x;
      float arc=abs(along)*1000.;
      float ends=smoothstep(5.7,11.,arc)*(1.-smoothstep(17.5,22.5,arc));
      float low=lip.lower*smoothstep(.035,.56,lip.red)*(1.-smoothstep(.04,.57,inside));
      float angle=-sign(along)*dot(view,normalize(mat3(modelMatrix)*headBasis[0]));
      float gap=upperRim[3].y-lowerRim[3].y;
      float outer=smoothstep(.14,.34,angle)*smoothstep(6.,11.,arc);
      float closed=.91*outer*(1.-smoothstep(.2,.58,lip.seal));
      float tissue=ends*low*smoothstep(.04,.28,angle)*mix(closed,1.,smoothstep(.55,4.35,gap));
      float crease=smoothstep(.28,.83,slant)*smoothstep(6.,10.,arc)*(1.-smoothstep(.16,.65,lip.seal));
      float shadedEdge=.06*crease*low*ends;
      tissue=max(tissue,shadedEdge);
      if(tissue<=0.)return;
      vec2 pad=c.at-vec2(sign(along)*.026,.006);
      vec4 neighbour=lightAt(pad,4.2,pitch);
      vec3 carry=neighbour.rgb/max(.25,neighbour.a)+sky;
      float light=smoothstep(.17,.76,luminance(carry));
      vec3 transport=tone*mix(dome,carry,.93);
      float soft=1.-.81*smoothstep(.01,.20,luminance(spec));
      vec3 fromWithin=max(vec3(0.),transport-.48*diffuse);
      float flow=.42+.29*light;
      vec3 attenuation=vec3(1.,1.16,1.41);
      diffuse+=tissue*attenuation*soft*(flow*fromWithin+.24*diffuse);
    }

    void wetFurrows(Lip lip,Chart place,float lod,float cosine,vec2 broad,
                    inout vec2 lean,inout vec2 pores,inout vec3 tone){
      // Integrate the wet furrows over the pixel's footprint. Their slope
      // along the roll stays legible at a grazing angle, where fine
      // pigment variation along the viewing ray is filtered away.
      float incline=1.-smoothstep(.25,.86,cosine);
      float margin=lip.red*(1.-.75*lip.part);
      vec2 weights=vec2(1.-incline,incline)*margin;
      lean+=dot(vec2(-.140148+furrowRelief.x,grazingFurrow+furrowRelief.y),weights)*(lean-broad);
      pores*=1.+dot(vec2(-.210578,-.202958),weights);
      vec2 uv=(place.at-vec2(.375,.359375))*vec2(4.,8.);
      vec3 lipMid=textureLod(lipColour,uv,max(3.4,lod)).rgb;
      vec3 grain=textureLod(lipColour,uv,lod).rgb-lipMid;
      tone+=dot(vec2(.265088+furrowRelief.z,grazingGrain+furrowRelief.w),weights)*grain;
    }

    float lipRelief(Lip lip,Chart place,float cosine,float lod,inout vec2 lean,inout vec2 pores,inout vec3 tone){
      if(lip.red<=0.)return 0.;
      // The lip's vertical furrows are resolved by the 4096 map.
      // Keep low and high frequencies separate as the lens pulls back.
      lean*=mix(vec2(1.),vec2(1.409951,1.395038),lip.wet);
      pores*=1.+(.886967)*lip.wet;
      #ifdef SKIN_RELIEF
        vec2 broad=reliefTilt*(textureLod(skinPores,place.at,max(2.7,lod)).rg-.5);
        lean+=.39*lip.wet*(lean-broad);

        wetFurrows(lip,place,lod,cosine,broad,lean,pores,tone);
      #endif
      lean.x*=1.+.114502*lip.wet*lip.lower*lip.part;
      lean.y-=.005288*lip.wet*lip.lower*lip.part;
      float rolled=smoothstep(.41,.422,place.at.y)+1.-smoothstep(.395,.41,place.at.y);
      lean.y+=.046235*lip.wet*rolled;
      float xLip=abs(local.x-jaw.x);
      float pad=smoothstep(.002,.009,xLip);
      lean.y+=lip.wet*lip.lower*pad*(-.178422+.22949*lip.part);
      lean.x+=lip.wet*lip.lower*pad*sign(local.x-jaw.x)*(-.110339+.125215*lip.part);
      lean.y+=lip.wet*mix(.038721,.21722,lip.lower);
      lean.x+=lip.wet*sign(local.x-jaw.x)*.035793*smoothstep(.003,.015,abs(local.x-jaw.x));
      tone*=1.-lip.red*.009;
      // The small raised border follows the Cupid's bow in the chart.
      float philtrum=smoothstep(.423,.44,place.at.y)*(1.-smoothstep(.006,.015,abs(local.x-jaw.x)));
      float edge=4.*lip.red*(1.-lip.red)*philtrum;
      float ridge=edge*(lip.red-.5)*4.;
      lean+=ridge*mix(upperRollTone.w,0.19,lipActivity)*vec2(-.06*sign(local.x-jaw.x),.236);
      return 0.22*edge;
    }

    Gloss moistLip(Gloss dry,Lip lip,float slant){
      // A thin liquid film fills the smallest grooves. Its footprint
      // broadens at grazing angles under the same lamps as the skin.
      float w=clamp(lip.wet*(1.+lip.part*.061028),0.,1.);
      float spread=dry.spread*(1.-(.938818)*w)+w*.021734*slant;

      // The wet film thins into vertical creases at the sides of the lower roll.
      float side=abs(local.x-jaw.x);
      float shoulder=lip.lower*w*smoothstep(.007,.014,side);
      spread+=shoulder*(.000512+.002921*slant);
      return Gloss(mix(dry.rough,.145474,w),mix(dry.straight,.031213,w),spread);
    }

    // The moving lower lip rolls over two tissue pads. The thin film
    // breaks at the midline and in each pad's lateral furrow.
    void wetHighlights(Lip lip,inout vec3 diffuse,inout vec3 spec){
      float arc=abs(local.x-jaw.x);
      float stop=1.-smoothstep(.012,.018,arc);
      float under=lip.red*lip.lower*lip.part;
      float fillet=smoothstep(.0002,.002,abs(arc-.0056));
      float turn=exp(-.5*pow(abs(arc-.008)*489.,2.));
      spec*=1.+lip.wet*lip.lower*(turn*mix(-.286168,.477797,lip.part)-(1.-fillet)*mix(-.155798,.171914,lip.part));
      diffuse*=1.+under*vec3(.011482,.011733,-.016882);
      spec*=1.-under*.116878*stop;
      float pool=lip.lower*lip.wet*(1.-smoothstep(.0005,.0037,arc));
      float flank=lip.lower*lip.wet*smoothstep(.003,.008,arc);
      spec*=max(.03,1.+(flankReflection+lip.part*.145238)*flank+(.072204+lip.part*.107204)*pool);
      // Small furrows and crests follow the same tissue through speech.
      float line=exp(-.5*pow(abs(arc-.0045)*820.,2.));
      float flow=exp(-.5*pow(abs(arc-.010)*490.,2.));
      float film=lip.lower*lip.wet*lip.part;
      float shine=.041132-.273012*line+.193007*flow;
      spec*=max(.001,1.+shine*film);
      spec*=1.-lip.wet*(1.-lip.lower)*.226221;
      float distance=1000.*(local.x-jaw.x);
      float cleft=exp(-.5*pow(abs((distance+.283146)/.54),2.));
      float lateral=exp(-.5*pow(abs((abs(distance)-7.457862)/.72),2.));
      spec*=max(.02,1.-lip.wet*lip.lower*(cleft*.309469+lateral*.244209));
      spec*=exp(-lip.shade*1.45);
      // The wet underside looks into the mouth. The portion of the
      // environment visible from there is bounded by the opposing lip.
      float inset=lip.red*(1.-lip.lower)*(1.-lip.part);
      spec*=1.-.72*inset*(1.-smoothstep(.16,.74,masks.g));
      float adjacent=smoothstep(.006,.014,arc);
      spec*=1.+film*(.047715+.119639*adjacent);
    }

    void acrossLips(Lip lip,float slant,float incidence,vec3 returned,inout vec3 diffuse,inout vec3 spec){
      diffuse*=1.-vec3(.7,.86,.89)*lip.seal;
      spec*=1.-.96*lip.seal;
      spec/=1.+lip.wet*(.18+(4.916097)*slant)*luminance(spec);
      if(!SHOW_BODY)return;
      // Light travels farther through the red tissue near a tangent.
      // A short path through the moist film is less absorbing than
      // one grazing the grooves at the outer edge. The lower roll has
      // a wetter surface and returns a little more light from within.
      float shortPath=smoothstep(.865,.998,incidence);
      float escape=mix(filmPath.x,filmPath.y,lip.lower);
      float facing=lip.red*(1.-lip.seal)*shortPath;
      diffuse*=exp(escape*facing*vec3(.93,1.,1.12));
      spec*=1.+filmPath.z*shortPath*lip.wet;
      diffuse*=exp(filmPath.w*lip.red*slant*vec3(.95,1.,1.11));
      float cornerRoll=smoothstep(.004,.016,abs(local.x-jaw.x));
      float band=lip.red*(1.-lip.part)*(1.-lip.seal);
      // The rolled edge receives broad light through the red tissue.
      // Absorption is stronger in the denser middle of the upper pad.
      float edge=mix(contactTint.x,contactTint.y,lip.lower)*mix(.72+.28*cornerRoll,cornerRoll,lip.lower);
      vec3 transmitted=returned*mix(vec3(.645509,.777698,.909451),vec3(.94,.71,.61),edge);
      diffuse=mix(diffuse,transmitted*(1.-.07*lip.seal),min(1.,1.056782*lip.red*slant*mix(padPigment.z,1.,lip.lower)));
      vec3 blood=mix(vec3(.78,-.64,-.81),vec3(.82,-.48,-.55),lip.lower);
      float rollOver=band*cornerRoll*(1.-smoothstep(.73,1.,slant));
      diffuse*=exp(rollOver*(blood*contactTint.z+contactTint.w));
      vec2 rollTint=mix(lipCore.xy,lipCore.zw,lip.lower);
      diffuse*=exp(band*(1.-cornerRoll)*vec3(rollTint.x,rollTint.y,.56*rollTint.y));
      float steep=slant*lip.red;
      float filmDepth=steep*smoothstep(.21,.86,slant);
      diffuse*=exp(filmDepth*vec3(-.38,.49,.59)*edgeTint.z);
      diffuse*=exp(filmDepth*edgeTint.w);
      float rollingSide=smoothstep(.009,.02,abs(local.x-jaw.x));
      diffuse*=exp(lip.red*(lipPath.x*rollingSide+slant*lipPath.y)*vec3(.94,1.,1.15));
      diffuse*=exp(lip.red*rollingSide*slant*vec3(.87,.11,-.21)*lipPath.z);
      spec*=1.+lip.wet*slant*lipPath.w;
      spec*=1.-(.532558+lipGrazing.z)*steep;
      diffuse*=1.-(.161249+lipGrazing.w)*lip.red*lip.lower*slant;
      float rolled=lip.red*(1.-smoothstep(.001,.013,abs(local.x-jaw.x)))*lip.lower;
      diffuse*=1.-rolled*(.000024+.060693*slant);
      diffuse*=1.+lip.red*vec3(.4,1.,1.)*.009;
      float corner=(1.-smoothstep(.50,.98,masks.g))*smoothstep(.014,.022,abs(local.x-jaw.x));
      diffuse*=1.-padPigment.w*lip.red*corner;
      float outer=smoothstep(.009,.019,abs(local.x-jaw.x));
      float away=smoothstep(.38,.96,1.-masks.g);
      diffuse*=1.+steep*(outer*vec3(.128559,.072857,.332482)+away*.076234);
      diffuse*=1.+steep*lip.lower*vec3(.101843,-.066151,.051853);
      // Scatter into small grooves and onto the sides of the roll.
      diffuse=mix(diffuse,transmitted,lip.red*outer*.108127);
      diffuse+=lip.red*lip.part*.057017*returned;
      spec*=1.+lip.part*lip.wet*.103409;
      diffuse*=exp(-lip.shade*vec3(.90,1.04,1.1));
      float takeBack=lip.red*(1.-lip.lower)*slant;
      diffuse*=exp(lipFlankTint.z*takeBack*vec3(.43,-.13,-.46));
      float catchLip=lip.red*lip.lower*(1.-lip.seal);
      spec*=1.+lipFlankTint.w*catchLip;
      float centre=1.-smoothstep(.001,.013,abs(local.x-jaw.x));
      spec*=max(.0,1.+lip.red*slant*mix(-.18,.108381,centre));
      diffuse*=1.+lip.red*slant*mix(-.021806,-.228088,centre);
      wetHighlights(lip,diffuse,spec);
      float pole=abs(local.x-jaw.x);
      diffuse*=exp(steep*vec3(.8,-.2,-.14)*(grazingRed+lipGrazing.x));
      diffuse*=exp(steep*vec3(.07,.09,-.76)*(grazingGold+lipGrazing.y));
      // A trace of moisture on the bow picks up the same lamps.
      diffuse*=1.-(lip.red*lip.lower)*.015883;
      float bow=lip.red*(1.-lip.lower)*(1.-smoothstep(.002,.009,pole));
      spec*=1.+.16*bow;
      spec*=1.-lip.red*(1.-lip.lower)*.21826;
      float wetReturn=lip.wet*(1.-.85*lip.part);
      spec*=1.+wetReturn*mix(.019584,.006188,slant);
      float end=smoothstep(.007,.014,abs(local.x-jaw.x))*lip.lower*lip.wet;
      spec*=exp(-end*(-.000065+.32*slant));
    }
  #endif
`;
