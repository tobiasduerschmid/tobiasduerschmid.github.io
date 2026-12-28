// Resolved stars and H II regions, down to the youngest knots. The
// indices are permanent addresses in 3D, even on another quality tier.
// gl_PointCoord is only the telescope's point spread function.
export const population = `
  uniform float pixels, gain, interval, sweep;
  uniform mat4 travel;
  out vec2 stretch;
  out vec3 light;
  out float cloud;
  vec3 draw(uint index){
    uvec3 v=index*uvec3(747796405u,2891336453u,3812015801u)+uvec3(12345u,375159u,675729u);
    v=(v^(v>>16u))*2246822519u;
    v=(v^(v>>13u))*3266489917u;
    return vec3(v^(v>>16u))*(1./4294967296.);
  }

  // Blue stars appear in associations. Each association has its own
  // subclusters and each star has an independent 3D offset within one.
  vec3 nursery(uint id,vec3 fine,out float lit){
    vec3 site=draw((id>>6u)+15844u);
    vec3 complex=draw((id>>6u)+83724u);
    vec3 group=draw((id>>3u)+350231u);
    float r=ring?.47+.105*(site.x+site.y-1.):.07+.9*site.x;
    r+=.023*(group.x-.5);
    float line=winding(r)+floor(site.y*arms)*2.*pi/arms;
    if(site.z>.781) line+=spur(r)/arms;
    line+=(.156*(group.y-.5)+.54*(complex.y-.5))*(irregular?1.55:1.);
    float theta=ring?site.z*2.*pi:line+shear(line+shear(line,r),r);
    float age=elapsed(r);
    float time=epoch-7.;
    float life=(.72+.19*cos(1.36*time+site.y*71.))*(.31+2.28*pow(complex.x,3.));
    // The hottest stars are short lived. Their association crosses the
    // density wave and disperses over a fraction of an orbit.
    float born=age+.52*(site.z-.5)+.19*(group.z-.5);
    lit=life*smoothstep(-.21,1.1,born)*supply*(1.-smoothstep(.68,.98,r));
    lit*=smoothstep(barred?.145:.072,barred?.263:.196,r);
    float delay=(orbitalRate(r)-.24)*(.009+.115*group.x);
    theta-=delay;
    vec2 centre=turn(theta)*vec2(r,0.);
    vec3 p=vec3(centre,midplane(centre,r));
    p.z+=(.019+.013*r)*(complex.z+group.z-1.);
    float spread=.004+.037*group.y*group.y;
    p+=fine*spread*vec3(1.,1.,.72);
    p.xy=turn(pattern(length(p.xy)))*p.xy;
    return p;
  }

  // Old field stars continue to orbit through the pattern, at a radius
  // dependent rate, in a thicker disc and an oblate central population.
  vec3 fieldStar(vec3 a,vec3 b,vec3 fine,out float lit){
    float r=.96*a.x, rate=orbitalRate(r);
    float theta=2.*pi*a.y+seed-rate*(epoch-7.);
    vec3 p=vec3(r*cos(theta),r*sin(theta),(.047+.053*r)*fine.z);
    if(a.z<.28){
      p=vec3(fine.xy,.71*fine.z)*(.062+.23*b.x);
      r=length(p.xy);
      p.xy=turn(-orbitalRate(r)*(epoch-7.))*p.xy;
    }
    lit=.71*core*smoothstep(.11,1.84,elapsed(r))*(1.-smoothstep(.46,.97,r));
    return p;
  }

  // A star on the far side is reddened by the gas between it and the
  // eye. Estimate its optical depth at the closest part of the disc.
  vec3 screenLight(vec3 p,vec3 eye){
    vec3 direction=normalize(eye-p);
    float z=direction.z;
    float t=clamp(-p.z*z/(z*z+.003),0.,min(.54,length(eye-p)));
    vec3 q=p+direction*t;
    float r=length(q.xy);
    vec2 ground=turn(-pattern(r))*q.xy;
    float side=gasDepth(p.z-midplane(ground,r),r,elapsed(r))*z;
    float cover=1.-smoothstep(-.86,.91,side);
    vec2 crest=ridges(ground,r,0.);
    float depth=dusty*cover*(.068+1.22*crest.y+.32*crest.x)*exp(-1.3*r)/sqrt(.011+z*z);
    return exp(-vec3(.61,.99,1.65)*depth);
  }

  void main(){
    uint id=uint(gl_VertexID)+uint(gl_InstanceID)*8192u;
    vec3 a=draw(id+930821u), b=draw(id+1873021u);
    vec3 fine=draw(id+3308179u)+draw(id+6792021u)-1.;
    bool young=b.z>(ring?.71:.22);
    float lit;
    vec3 p;
    if(young) p=nursery(id,fine,lit);
    else p=fieldStar(a,b,fine,lit);
    vec4 v=modelViewMatrix*vec4(p,1.);
    float depth=-v.z/length(modelMatrix[0].xyz);
    vec3 eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    float brilliant=pow(draw(id+7703981u).x,13.);
    vec3 tint=young?mix(vec3(.32,.66,1.68),vec3(1.23,1.69,2.21),a.z):
      mix(vec3(1.56,.76,.31),vec3(1.13,1.03,.94),b.y);
    float radius=(.00048+.00074*brilliant)*(.66+.88*b.x);
    cloud=young && a.x>.961 ? 1. : 0.;
    if(cloud>0.){
      radius*=10.8;
      lit*=.045;
      tint=mix(vec3(2.08,.15,.39),vec3(.36,.82,1.67),b.y*b.y);
    }
    float apparent=min(50.,radius*pixels/max(.001,depth));
    float width=clamp(3.*apparent,2.95,mix(15.,80.,cloud));
    float flux=min(1.7,3.*apparent/width);
    light=tint*screenLight(p,eye)*brightness*gain*lit*(.34+2.6*brilliant)*flux*flux;
    light*=smoothstep(.012,.18,depth);
    gl_Position=projectionMatrix*v;
    stretch=vec2(0.);
    #ifndef FORMING
      if(interval>0. && depth>.012){
        vec3 next=(travel*modelMatrix*vec4(turn(sweep)*p.xy,p.z,1.)).xyz;
        vec2 path=pixels*(next.xy/max(-next.z,.001)-v.xy/max(-v.z,.001));
        // gl_PointCoord starts at the upper left. Preserve the energy
        // while suppressing extremely close, fast foreground flashes.
        float amount=length(path);
        float fraction=min(1.,72./max(.001,amount));
        stretch=vec2(path.x,-path.y)*fraction/width;
        light*=fraction;
      }
    #endif
    gl_PointSize=width*(1.+length(stretch));
  }`;

export const pointSpread = `
  in vec3 light;
  in float cloud;
  in vec2 stretch;
  out vec4 color;
  // Normalised integral of the optical profile over one shutter step.
  // The error function lets adjacent samples join even when the image
  // moves dozens of pixels between them during the arm crossing.
  float erf(float z){
    float x=min(abs(z),8.);
    float a=1.+x*(.278393+x*(.230389+x*(.000972+.078108*x)));
    return sign(z)*(1.-1./(a*a*a*a));
  }
  float trace(float k,float x,float y,float halfPath){
    float s=sqrt(k);
    return exp(-k*y*y)*.44311346*(erf(s*(x+halfPath))-erf(s*(x-halfPath)))/(s*halfPath);
  }
  void main(){
    float len=length(stretch);
    vec2 p=(gl_PointCoord*2.-1.)*(1.+len);
    float r2=dot(p,p);
    float skirt=exp(-5.*r2);
    float core=1.56*exp(-20.*r2);
    if(len>.025){
      vec2 axis=stretch/len;
      float x=dot(p,axis),y=dot(p,vec2(-axis.y,axis.x));
      float a=smoothstep(.025,.081,len);
      skirt=mix(skirt,trace(5.,x,y,len),a);
      core=mix(core,1.56*trace(20.,x,y,len),a);
    }
    color=vec4(light*mix(.29*skirt+core,skirt,cloud),0.);
  }`;
