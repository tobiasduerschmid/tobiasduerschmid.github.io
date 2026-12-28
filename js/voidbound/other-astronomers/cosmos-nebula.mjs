// Radiative transfer through a spiral. Integrate from the eye, including
// when it is inside an arm. A ray at grazing incidence traverses different
// clouds and different star populations than a ray from above the pole.
export const bounds = `
  out vec3 to,from;
  void main(){
    from=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    to=position-from;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;

export const volume = `
  in vec3 to,from;
  out vec4 color;
  uniform float pixel,clipAt;
  uniform int steps;
  const float outer=1.06, top=.42;

  // A warm, nearly spherical bulge, a cooler old disc and an elongated
  // bar. All three have nonzero vertical velocities and different heights.
  vec3 older(vec3 p,float r){
    float scale=.048+.039*r;
    float thick=exp(-4.78*r-abs(p.z)/scale);
    float bulge=length(p*vec3(1.,ring?.96:1.09,ring?1.2:1.57));
    float centre=exp(-16.7*bulge);
    float nucleus=1./(1.+sq(46.*bulge));
    float bar=barred?exp(-sq(p.x/.187)-sq(p.y/.033)-sq(p.z/.026)):0.;
    float light=core*(1.84*thick+6.2*centre+10.4*bar+25.*nucleus*nucleus);
    return mix(vec3(2.28,1.51,.76),vec3(.93,.77,.72),smoothstep(.046,.39,r))*light;
  }

  void cloud(vec3 point,float footprint,out vec3 source,out float extinction){
    float r=length(point.xy);
    float age=elapsed(r);
    vec3 p=point;
    p.xy=turn(-pattern(r))*p.xy;
    float z=p.z-midplane(p.xy,r);
    float h=gasDepth(z,r,age);
    float settled=smoothstep(-.28,1.80,age);
    source=older(vec3(p.xy,z),r)*settled;
    extinction=0.;
    if(abs(h)>6. || age < -1.21) return;

    // The noise supplies only three-dimensional turbulence. Stretch the
    // eddies along the shear, from broad lanes down to resolved filaments.
    vec3 field=vec3(turn(-.48*winding(r))*p.xy,z*2.4);
    float lod=log2(max(.001,80.*footprint));
    vec2 coast=textureLod(fog,field*.54+seed,lod-.84).rg-.5;
    vec2 mass=textureLod(fog,field*1.67+seed,lod+.74).rg-.5;
    vec2 eddy=textureLod(fog,field*6.14+.37*seed,lod+2.62).rg-.5;
    vec2 thread=textureLod(fog,field*18.2+.038*mass.r,lod+4.19).rg-.5;
    float shift=.53*coast.g+.66*mass.g+.26*eddy.r+.10*thread.g;
    vec2 armsAt=ridges(p.xy,r,shift);
    float belt=1.-smoothstep(.73,1.05,r);
    float edge=smoothstep(-1.20,.64,age+shift*.67);
    float group=.66*coast.r+.71*mass.r+.52*eddy.g+.53*thread.r;
    float knots=exp2(3.61*group-.52);
    float cold=exp2(3.08*(.62*coast.g+.8*mass.g-eddy.r*.56+thread.g*.61)-.32);
    float young=exp(-sq(.55*h-.51*shift))*(.058+armsAt.x);
    float hydrogen=exp(-sq(h+eddy.r))*(.025+armsAt.x);
    float glow=supply*edge*belt*exp(-2.29*r);
    float clusters=young*knots*(.31+.69*settled);
    float ionised=hydrogen*smoothstep(.24,.76,group+.34*eddy.g)*knots;
    source+=glow*(clusters*vec3(5.3,10.1,21.4)+ionised*vec3(29.,3.8,7.1));
    // Cooler gas along the leading edges, with extinction appreciably
    // stronger in blue. The colour behind a lane comes through reddened.
    float vein=exp(-sq(h-.54*mass.r)*1.52);
    float lane=.076+1.18*armsAt.y+.24*armsAt.x;
    if(barred) lane+=.52*exp(-sq((p.y+.20*p.x)/.012)-sq(p.x/.24));
    extinction=91.*dusty*edge*belt*lane*cold*vein*exp(-1.41*r);
  }

  void main(){
    vec3 d=normalize(to);
    // Clip to the surrounding box even when the eye enters or crosses
    // the midplane. Suppress the singularity on axial rays.
    vec3 inv=1./mix(d,vec3(1e-7),lessThan(abs(d),vec3(1e-7)));
    vec3 extent=vec3(outer,outer,top);
    vec3 a=(-extent-from)*inv, b=(extent-from)*inv;
    vec3 low=min(a,b), high=max(a,b);
    float first=max(clipAt,max(low.x,max(low.y,low.z)));
    float last=min(high.x,min(high.y,high.z));
    if(last<=first) discard;
    // Spend more steps near the disc. Keep a nonzero step in the middle
    // for oblique paths along the disc and for the edge-on neighbour.
    float mid=clamp(-from.z/(abs(d.z)<1e-6?1e-6:d.z),first,last);
    float slope=smoothstep(.02,.43,abs(d.z));
    float pivot=mix(.5*(last+first),mid,slope);
    float bend=.90*slope;
    vec3 light=vec3(0.), through=vec3(1.);
    float start=first;
    for(int i=1;i<=steps;i++){
      float u=float(i)*2./float(steps)-1.;
      float stop=mix(pivot,u<0.?first:last,mix(abs(u),u*u,bend));
      float s=stop-start, t=.5*(start+stop);
      vec3 p=from+d*t;
      if(dot(p.xy,p.xy)<1.124){
        float limit=(1.-smoothstep(.89,outer,length(p.xy)))*(1.-smoothstep(.29,top,abs(p.z)));
        vec3 source;
        float dust;
        cloud(p,max(pixel*t,.19*s),source,dust);
        vec3 dim=exp(-dust*s*limit*vec3(.60,1.,1.54));
        light+=through*source*(s*limit*.5)*(1.+dim);
        through*=dim;
      }
      start=stop;
    }
    float opacity=1.-dot(through,vec3(.23,.65,.12));
    color=vec4(light*brightness,opacity*min(1.,brightness));
  }`;
