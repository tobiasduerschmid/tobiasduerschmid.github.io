// Gold-coated aluminium on a polymer carrier. A small change in the film's
// normal moves the reflected disc of their star across a whole quadrant.
export const sailFilm=/* glsl */`
  varying vec3 along,across;
  uniform float newFoil, leaving, catchLight;

  float tape(float d,float spacing,float width,float pixel){
    float x=spacing*abs(fract(d/spacing+.5)-.5);
    float blur=max(.012,pixel*.72);
    return (1.-smoothstep(max(.0,width-blur),width+blur,x))*
           min(1.,width/max(width,blur))*resolved(pixel/spacing);
  }
  float crumple(vec2 q,float pixel){
    mat2 m=mat2(1.68,.91,-.91,1.68);
    float f=.96*(grain(q)-.5);
    q=m*q+1.8; f+=.69*(grain(q)-.5)*resolved(.14*pixel);
    q=m*q+3.1; f+=.53*(grain(q)-.5)*resolved(.26*pixel);
    q=m*q+.7; f+=.38*(grain(q)-.5)*resolved(.51*pixel);
    return f;
  }
  void main(){
    vec2 q=local.xz, p=abs(q);
    float pixel=max(.001,max(length(dFdx(q)),length(dFdy(q))));
    float block=step(0.,q.x)+2.*step(0.,q.y);
    vec2 uv=mix(p,p.yx,mod(block,2.));
    uv=mix(uv,mat2(.818,.575,-.575,.818)*uv,newFoil);
    float diagonal=dot(uv,vec2(.707107)),turn=dot(uv,vec2(-.707107,.707107));
    // Random tilt between rolls. Crinkles are longest from the nearest
    // point held by the hardware and decay away from the corner.
    vec2 pin=uv.x>uv.y?vec2(2180.,0.):vec2(0.,2180.);
    if(diagonal<700.) pin=vec2(34.);
    float radius=max(3.,length(uv-pin));
    float pressure=exp(-.0036*radius);
    vec2 incline=normalize(uv-pin+.016);
    float fan=atan(incline.y,incline.x);
    float span=fan*radius;
    vec2 curved=vec2(span*.054,radius*.017);
    float pack=crumple(uv*vec2(.051,.0054)+vec2(5.,8.)*block,pixel*.15);
    float ridges=crumple(curved,pixel*.22)*pressure;
    float broad=crumple((uv+350.*block)*.006,pixel*.056);
    float fine=crumple(uv*.086,pixel*.51)*resolved(pixel*.041);
    float grit=(grain(uv*.32)-.5)*resolved(pixel*.19);
    float strip=floor(uv.x/37.);
    float joint=hash21(vec2(strip,block))-.5;
    float crease=.024*sin(uv.x*.49+4.54*broad+pack*1.6)*resolved(pixel*.10);
    // Isolated gathers fanning from the clamp, oblique to the tape.
    float ears=fan*20.7+1.1*grain(vec2(fan*4.5,2.1))+radius*.0016;
    float scoring=pow(abs(cos(ears)),74.)*pressure*resolved(pixel*40./radius);
    float gathered=.094*scoring*sin(ears*41.);
    float fineCrease=.025*sin(uv.y*1.65+13.*pack+5.2*grit)*resolved(pixel*.26);
    float tapeJoint=.018*joint*resolved(pixel*.028);
    float tx=.146*pack+.165*ridges+.067*fine+crease+tapeJoint+gathered;
    float tz=.081*broad+.089*ridges-.047*fine+fineCrease-gathered;
    vec3 n=normalize(face+along*tx*sign(q.x)+across*tz*sign(q.y));
    vec3 v=normalize(cameraPosition-place),l=normalize(sun-place);
    if(dot(v,n)<0.)n=-n;
    vec3 ray=reflect(-v,n);
    float toward=abs(dot(n,v)),warm=smoothstep(-.045,.045,dot(n,l));
    float incidence=abs(dot(l,n)),rim=pow(1.-toward,3.);
    float solar=dot(ray,l),disc=smoothstep(.935,.995,solar);
    vec3 sky=min(vec3(3.),textureCube(surroundings,ray,2.6).rgb);
    float seam=tape(uv.x+.24*pack+.63*broad,6.8,.097,pixel)
          *(.53+.44*grain(uv*.049)) + tape(uv.y+.33*broad,44.,.096,pixel);
    float tab=tape(uv.x+.42*broad,37.,.206,pixel);
    float fold=clamp(.48+pack*.32+fine*.47+.17*joint+.38*ridges+grit*.13,0.,1.);
    // The light is raked across the film. Bright and dark returns meet
    // sharply where a tiny wrinkle turns the sheet through a grazing angle.
    float sheet=dot(ray,normalize(vec3(.29,.68,.57)))+.045*broad-.15*fold;
    float glimmer=abs(sheet+.047*(block-1.)+.05*(joint-.5));
    float horizon=.13+.87*smoothstep(.21,.82,glimmer);
    float thin=exp(-34.*abs(glimmer-.44));
    float flash=exp(-14.*abs(glimmer-.61));
    float brushed=.41+.71*fold+.20*broad+.11*newFoil;
    float rollGlint=.5+.5*cos(.93+uv.y*.0084+1.15*pack+.4*broad);
    float stripGlint=.5+.5*sin(uv.x*1.46+pack*3.81+turn*.16+4.*broad);
    float narrow=pow(stripGlint,17.)*resolved(pixel*.3);
    float white=.012+pow(horizon,2.)*.223+flash*.43+thin*.166+rim*.076+.048*rollGlint;
    white*=.79+.36*rollGlint+.33*narrow+.22*joint;
    vec3 steel=mix(vec3(.29,.37,.48),vec3(.79,.84,.9),fold);
    // The gold layer absorbs blue most strongly on the broad faces.
    // Let glancing light return closer to the colour of the star, and
    // keep the dark sky reflection separate from the metal.
    vec3 metal=mix(vec3(.71,.274,.016),vec3(1.52,.816,.068),fold);
    float polish=pow(max(0.,flash),3.)+pow(max(0.,thin),3.);
    vec3 back=mix(steel,metal,.27)*(.054+.84*white)+vec3(.019,.027,.046)*rim;
    vec3 goldFace=metal*(.018+1.46*white)+vec3(1.78,1.12,.224)*polish;
    goldFace+=vec3(1.,.86,.61)*.27*narrow*fold*smoothstep(.28,.87,grain(uv*.043));
    vec3 base=mix(back,goldFace,warm)*brushed+sky*(.16+.39*rim);
    float gild=warm*(.23*pow(max(0.,solar),9.)+1.59*disc)*brushed;
    float scatter=(.005+.029*warm+.13*thin+.024*narrow)*brushed*incidence;
    scatter+=.074*(1.-warm)*rollGlint*rollGlint*flash;
    vec3 gold=mix(vec3(1.18,.598,.042),vec3(1.,.76,.385),rim);
    vec3 colour=base+gold*(gild+scatter);
    colour*=1.-.61*seam-.53*tab;
    colour+=gold*(seam*.042+tab*.041)+vec3(.89,.79,.64)*scoring*.16;
    float farAway=smoothstep(20000.,124000.,length(cameraPosition-place));
    float glint=.014+.137*incidence+.33*pow(max(0.,solar),15.);
    vec3 distant=mix(vec3(.48,.61,.81),gold,.12+.78*warm)*glint*(.33+.67*toward);
    vec3 original=mix(colour,distant,farAway);
    if(leaving>.0){
      // A grazing reflection follows the outer hem and the high points
      // of the folds. The shaded face still catches light from the fleet.
      float cut=clamp((p.x+p.y-63.8)/2111.6,0.,1.);
      float elbow=clamp((p.x-6.4)/2108.,0.,1.);
      float edge=abs(p.x+p.y-2175.4+140.*elbow*(1.-elbow));
      edge=min(edge,abs(min(p.x,p.y)-6.4-38.4*cut*(1.-cut)));
      float border=1.-smoothstep(1.,5.+.81*pixel,edge);
      float kick=border*(.19+.81*fold)+.32*thin+.67*polish;
      vec3 bronze=mix(vec3(.79,.26,.016),vec3(1.42,.775,.064),fold);
      colour=bronze*(.094+1.98*white)*brushed+vec3(1.1,.65,.112)*(.55*kick+.048);
      colour+=vec3(1.,.746,.342)*(1.16*kick+.48*scoring)*(.08+.92*rollGlint);
      colour*=1.-.52*seam-.42*tab;
      float glancing=pow(1.-abs(toward-.51),6.);
      float crosslight=dot(along,normalize(vec3(.35,.4,-.73)))*sign(q.x);
      float angle=.5+.5*dot(across,vec3(.45,.3,.77))*sign(q.y);
      float panel=.44+.43*angle+.20*crosslight;
      distant=vec3(1.,.392,.035)*(.39+.56*brushed+1.23*glancing)*panel;
      float brand=.42*polish+.37*rollGlint+.48*glancing;
      distant+=vec3(1.,.635,.16)*(brand+.38*catchLight*(.31+brand));
      distant+=vec3(1.,.474,.055)*catchLight*(.55+1.43*glancing);
      distant*=1.-.6*seam-.48*tab;
      farAway=smoothstep(6700.,152000.,length(cameraPosition-place));
    }
    gl_FragColor=vec4(max(vec3(0.),mix(original,mix(colour,distant,farAway),leaving)),1.);
  }
`;
