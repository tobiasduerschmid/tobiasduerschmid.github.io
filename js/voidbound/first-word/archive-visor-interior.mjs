// From Sophia's eyes. Distort the developed depth-of-field picture before
// bloom, so a lamp reflected by the curved inner glass blooms only once.
// The gasket stays with the shell. The fine dew stays on the glass while
// a much larger warm front rises through it, then the air clears again.
export const throughVisor = `
  in vec2 at; out vec4 light;
  uniform sampler2D world;
  uniform float elapsed, turn, lift, returnTrip;
  float seed(vec2 p) {
    vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
    v+=dot(v,v.yzx+19.19);
    return fract((v.x+v.y)*v.z);
  }
  float cloud(vec2 p) {
    vec2 f=fract(p), i=floor(p); f=f*f*(3.-2.*f);
    return mix(mix(seed(i),seed(i+vec2(1,0)),f.x),
               mix(seed(i+vec2(0,1)),seed(i+1.),f.x),f.y);
  }
  float spread(float x,float r) { return exp(-x*x/(r*r)); }

  // A pair of broad reflections, picked up from the opposite side of
  // the view. The second, fainter return is from the outer glass.
  vec3 reflection(vec2 p) {
    vec2 q=.5+vec2(-.47,.46)*p+vec2(.05*lift,-.035);
    vec3 sum=texture(world,q).rgb*2.;
    for (int i=0;i<5;i++) {
      float a=float(i)*2.4;
      sum+=texture(world,q+.014*vec2(cos(a),sin(a))).rgb;
    }
    return sum/7.;
  }

  vec3 breath(vec3 colour,vec2 p,vec2 uv,vec3 gleam) {
    // The second, quieter exhalation on the climb drifts through
    // another part of the turbulent air. Dew clings to the same glass.
    bool second=returnTrip>.5 && elapsed>4.45;
    float t=second ? (elapsed-4.45)*1.07 : elapsed;
    float start=smoothstep(.35,1.75,t), gone=smoothstep(1.56,3.55,t);
    if (start<=gone || p.y>.38) return colour;
    vec2 q=vec2(1.65*p.x-.061,p.y+.87);
    vec2 wind=vec2(.067*sin(2.7*q.y+elapsed),-.155*t);
    vec2 curl=q+wind;
    float mist=.45*cloud(curl*3.1)+.29*cloud(curl*6.4+wind)+.16*cloud(curl*14.-wind)+.10*cloud(curl*32.);
    float front=q.y-(.17+.61*start+.12*gone)+.72*q.x*q.x+.42*(.51-mist);
    float wet=(1.-smoothstep(-.38,.12,front))*(start-gone)*(.5+.84*mist);
    if (second) wet*=.68;
    // Patches of clear glass, fine droplets and light scattered in them.
    vec2 glass=q+vec2(.018,.009);
    float pores=cloud(glass*54.), grain=cloud(glass*185.);
    wet*=(.34+.66*smoothstep(.03,.56,.48*cloud(glass*8.5)+.28*pores+.24*grain));
    vec3 haze=vec3(0.);
    for(int i=0;i<8;i++) {
      float a=2.4*float(i);
      vec2 offset=vec2(.57*cos(a),sin(a))*.0036*(1.+float(i));
      haze+=texture(world,uv+offset).rgb;
    }
    vec3 blue=vec3(.70,.83,1.);
    vec3 sheen=blue*(.008+.008*pores+.021*grain+.022*mist)+.18*gleam;
    return mix(colour,haze*.125,.81*wet)+wet*sheen;
  }

  // A soft rolled lip, a narrow metal seat and the black fabric at the
  // bottom of the helmet. All are much nearer than her eyes can focus.
  vec3 rim(vec2 p,float r,vec3 gleam) {
    float x=abs(p.x), a=atan(p.y,p.x);
    float warm=spread(a-1.13,.54)+.42*spread(a-2.68,.22);
    float cool=spread(x-.79,.32);
    vec3 side=vec3(1.,.64,.28)*warm+vec3(.24,.5,.95)*(.20+cool*.45);
    vec3 bounce=.041*side+.31*min(gleam,vec3(.18));
    vec3 base=vec3(.0012,.0024,.0048)*(.78+.25*sin(a*95.));
    float seal=spread(r-1.012,.010)*.26+spread(r-1.068,.016)*.31;
    float steel=spread(r-1.093,.013)+.29*spread(r-1.122,.012);
    float recess=smoothstep(.13,.69,sin(a*17.+.36));
    float seat=spread(r-1.18,.048)*(.38+.44*recess);
    float bolt=spread(r-1.16,.024)*spread(sin(a*10.+.4),.31);
    return base+bounce*(seal+steel*(1.45-.61*recess)+seat+1.6*bolt);
  }

  void main() {
    vec2 p=2.*at-1.+vec2(turn,.026*lift-.012);
    vec2 q=p*vec2(1.038,1.14);
    float r=sqrt(dot(q,q)-.47*q.x*q.x*q.y*q.y)+.048*smoothstep(.3,.96,-p.y)*spread(p.x,.49);
    vec2 uv=.5+(at-.5)*(.968+.044*dot(p,p));
    vec3 gleam=reflection(p);
    vec4 seen=texture(world,uv);
    vec2 split=.00042*r*r*p;
    vec3 c=vec3(texture(world,uv+split).r,seen.g,texture(world,uv-split).b);
    // The reflection clings to the edges as the window drifts into view.
    vec3 ghost=texture(world,.5+vec2(-.455,.432)*p+vec2(.052*lift,-.023)).rgb;
    float edge=smoothstep(.28,1.,r);
    c=c*(1.-.27*edge)+edge*(.116*gleam+.040*ghost)+.006*vec3(.19,.40,.88)*edge*edge;
    c=breath(c,p,uv,gleam);
    c+=spread(r-.966,.014)*(.093*gleam+vec3(.003,.006,.011));
    light=vec4(mix(c,rim(p,r,gleam),smoothstep(.969,1.018,r)),seen.a);
  }`;
