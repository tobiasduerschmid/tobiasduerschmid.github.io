// What a suit is made of, as GLSL for glass-suit-shaders.mjs: heavy cloth with seams, painted shells that have been knocked about, rubber, metal, and everywhere the dust of this moon.
import { helmet, lockedAt, visor } from './glass-suit-shape.mjs';
import { real, vector } from './glass-measures.mjs';

export const materials = `
struct Material { vec3 colour; float gloss, tight; vec2 slope; };
float line(float x,float from,float to) { float e=max(.0004,.7*fwidth(x)); return smoothstep(from-e,from+e,x)-smoothstep(to-e,to+e,x); }
// A seam, OFF metres from it and ALONG metres down it: the cloth is drawn together, and a row of stitches runs on both sides. In xy the slopes across and along, in z how dark it is, in w the thread.
vec4 seam(float off,float along) {
  float e=fwidth(along)*.8, near_=exp(-off*off/.000045), row=abs(abs(off)-.0052), stitch=smoothstep(.0011+fwidth(off)*.6,.0002,row)*smoothstep(.5+e/.0052,.5-e/.0052,abs(fract(along/.0052)-.5)*1.55);
  float puckers=sin(along*520.+3.*sin(along*37.))*exp(-abs(off)/.010)*smoothstep(.006,.002,e);
  return vec4(-sign(off)*.26*exp(-pow((abs(off)-.0022)/.0016,2.)),.10*puckers,(.45*exp(-off*off/.0000012)+.05*near_)*smoothstep(.0040,.0010,fwidth(off)),.7*stitch*smoothstep(.0030,.0010,max(e,fwidth(off))));
}
void sew(inout Material m,vec4 s,bool turned) { m.slope+=turned ? s.yx : s.xy; m.colour=mix(m.colour*(1.-s.z),m.colour*1.25+.03,s.w*.8); }
// The outer cloth. On a limb, CLOTH is [metres around it, metres down it].
void clothOf(inout Material m,vec2 cloth_,bool sleeve,bool leg,vec4 grime) {
  // A strong thread runs through the weave every few millimetres, both ways.
  vec2 weave=cloth_/.0058, wide=fwidth(weave), shown=1.-smoothstep(.16,.42,wide), ridge=(1.-smoothstep(vec2(.07),vec2(.16)+wide,abs(fract(weave)-.5)))*shown;
  m.colour*=1.+.022*(max(ridge.x,ridge.y)-.25*shown.x); m.slope+=.012*ridge*sign(fract(weave)-.5);
  if (!sleeve) return;
  float s=local.x, turns=abs(abs(local.y)-1.571), round_=local.z;
  sew(m,seam((turns-.02)*round_,s),false);
  float ring=leg ? ${real(lockedAt.leg+.020)} : ${real(lockedAt.arm+.020)}, end_=leg ? .790 : .505; vec2 band=leg ? vec2(.150,.184) : vec2(.094,.120);
  if (s > ring) { sew(m,seam(s-ring-.012,cloth_.x),true); sew(m,seam(s-end_,cloth_.x),true); }
  // The band in the colour of its owner is sewn on.
  m.colour=mix(m.colour,owner*(.8+.4*grime.a),line(s,band.x,band.y));
  sew(m,seam(s-band.x-.0040,cloth_.x)*vec4(.4,.6,.35,1.),true); sew(m,seam(s-band.y+.0040,cloth_.x)*vec4(.4,.6,.35,1.),true);
}
// A crease in thick cloth, OFF metres from its bottom: dark in it, and round and lighter on both sides of it.
void crease(inout Material m,float off,float deep) {
  float in_=exp(-off*off/.0000022), beside=exp(-off*off/.000026)-in_; m.colour*=1.+deep*(.16*beside-.62*in_); m.slope.y+=deep*.75*sign(off)*(exp(-pow((abs(off)-.0026)/.0021,2.))-.35*exp(-pow((abs(off)-.0075)/.0030,2.)));
}
// Paint on a hard shell: thin joints between its parts, screws beside them, chips along edges, and scratches.
void shellOf(inout Material m,vec4 rock,float joint,float along) {
  float gap=line(abs(joint),-1.,.0009), screw=length(vec2(abs(joint)-.0085,(fract(along/.046)-.5)*.046)), e=fwidth(joint);
  float head=smoothstep(.0031+e,.0031-e,screw), chip=smoothstep(.45,.75,rock.b)*smoothstep(.020,.004,abs(joint)+.010*(1.-rock.a));
  m.colour=mix(m.colour,vec3(.16,.165,.17),max(chip,.8*head)); m.colour*=(1.-.80*gap)*(1.-.35*smoothstep(.0052,.0034,screw)*(1.-head));
  m.colour*=1.-.10*smoothstep(.55,.95,rock.a); m.gloss*=.6+.9*rock.a;
}
Material materialOf(vec2 cloth_,vec4 grime,vec4 rock) {
  float what=kind.x; bool sleeve=kind.y >= firstSleeve, leg=kind.y >= firstLeg, onChest=kind.y == 1.;
  Material m=Material(vec3(.50,.51,.51),.14,18.,vec2(0.));
  if (what == isCloth) { m.colour=vec3(.52,.525,.52); m.gloss=.02; m.tight=6.; clothOf(m,cloth_,sleeve,leg,grime); }
  if (what == isShell) {
    m.gloss=.22; m.tight=30.;
    if (onChest) { shellOf(m,rock,abs(local.y-.330) < .20 ? local.z+.020 : 9.,local.y); shellOf(m,rock,local.y-.236,local.x+local.z); m.colour=mix(m.colour,owner,line(local.y,.360,.378)*step(.02,local.z)*step(.112,abs(local.x))); }
    else shellOf(m,rock,sleeve ? 9. : local.y+.066,atan(local.x,local.z)*.16);
  }
  if (what == isHelmet) { m.gloss=.30; m.tight=46.; shellOf(m,rock,9.,0.); }
  if (what == isMetal) { m=Material(vec3(.115,.120,.128)*(.7+.7*rock.a),.62,38.,vec2(0.)); m.colour=mix(m.colour,vec3(.34,.35,.36),smoothstep(.62,.9,rock.a)*.6+.5*rock.b); }
  if (what == isPack) { m.colour=vec3(.42,.43,.435); shellOf(m,rock,local.y-.398,local.x); m.colour=mix(m.colour,owner,smoothstep(-.262,-.268,local.z)*line(local.y,.425,.448)); }
  if (what == isBoot) { m.colour=vec3(.33,.335,.335); m.gloss=.03; clothOf(m,local.xy*vec2(1.,1.)+local.zz*vec2(.7,.2),false,false,grime); }
  if (what == isSole || what == isTip) {
    m=Material(what == isTip ? vec3(.125,.132,.140) : vec3(.050,.052,.055),what == isTip ? .012 : .08,7.,vec2(0.));
    // Ribs across the sole, as its prints have them. The fingertips are dull.
    if (what == isSole) { float rib=sin((local.z+.16*abs(local.x))*182.), wide=fwidth(local.z*182.), under=step(local.y,-.086); m.colour*=1.-.62*under*smoothstep(.1,-.4,rib)*(1.-smoothstep(1.,2.6,wide)); }
  }
  if (what == isGlove) {
    float inside_=smoothstep(.004,-.010,local.y+.004), wavy=local.z+.0035*sin(local.x*95.+1.)+.004*(grime.r-.5);
    m.colour=mix(vec3(.31,.315,.315),vec3(.21,.215,.222),inside_); m.gloss=.02; m.tight=7.; clothOf(m,local.xz+local.yy*vec2(.8,.3),false,false,grime);
    // The cloth has kept every grip: it is creased across the joints of the fingers, and around the ball of the thumb. Small studs of rubber inside keep things from slipping.
    crease(m,wavy-.0125,.7); crease(m,wavy-.052-.35*abs(local.x),.8); crease(m,wavy-.081,.8); crease(m,wavy-.112,1.); crease(m,wavy-.119,.6); crease(m,wavy-.1425,1.); crease(m,wavy-.150,.55); crease(m,wavy-.166,.6);
    vec2 stud=local.xz/.0062, wide=fwidth(stud); float knob=length(fract(stud+vec2(0.,.5*mod(floor(stud.x),2.)))-.5), seen=inside_*step(.016,local.z)*(1.-smoothstep(.25,.6,max(wide.x,wide.y))); m.colour*=1.-.42*seen*smoothstep(.30+wide.x,.30-wide.x,knob);
    // A seam runs down each side of the fingers and around the palm.
    if (local.z > .088) sew(m,seam(abs(fract(abs(local.x)/.0243+.0)-.5)*.0243-.0105,local.z)*vec4(.7,1.,.7,.8),false); else sew(m,seam(abs(local.x)-.034,local.z)*vec4(.7,1.,.7,.8),false); }
  if (what == isPad) { vec2 net=(sleeve ? cloth_ : local.xz)/.0072; net=vec2(net.x+net.y,net.x-net.y); vec2 wide=fwidth(net), lines=1.-smoothstep(vec2(.05),vec2(.14)+wide,abs(fract(net)-.5)); m=Material(vec3(.150,.156,.165)*(1.+.35*max(lines.x,lines.y)*(1.-smoothstep(.2,.5,max(wide.x,wide.y)))),.09,12.,vec2(0.)); }
  if (what == isStrap) { float thread=(onChest || !sleeve ? local.x : cloth_.x)/.0024, wide=fwidth(thread); m=Material(vec3(.115,.120,.128)*(1.+.16*sin(thread*6.283)*(1.-smoothstep(.2,.5,wide))),.05,10.,vec2(0.)); }
  if (what == isPanel) m=Material(vec3(.085,.088,.094)*(.8+.5*rock.a),.34,40.,vec2(0.));
  if (what == isLamp) {
    m=Material(vec3(.060,.063,.068)*(.75+.6*rock.a),.50,34.,vec2(0.)); m.colour=mix(m.colour,vec3(.30,.31,.32),.7*rock.b+.5*smoothstep(.75,.95,rock.a));
    // The handle is knurled, so that a glove holds it.
    float grip=step(-.068,local.z)*step(local.z,.0445)*step(.0170,length(local.xy)), a=atan(local.y,local.x)*7.64; vec2 net=vec2(a+local.z/.0024*.5,a-local.z/.0024*.5), wide=fwidth(local.zz/.0048), cut=abs(fract(net)-.5)-.25;
    m.slope+=grip*.9*sign(fract(net)-.5).yx*smoothstep(.02,.12,abs(cut))*(1.-smoothstep(.2,.6,wide.x)); m.colour*=1.-.25*grip;
  }
  if (what == isRing) m=Material(vec3(.045),.10,20.,vec2(0.));
  // Dust sticks to whatever has touched the ground, and lies in the folds. What sticks out has been rubbed clean.
  float low=smoothstep(.50,.02,place.y), touched=(what == isBoot || what == isSole ? .85 : what == isPad ? .55 : what == isGlove || what == isTip ? .60 : .50*low)+(leg ? .25 : 0.);
  float dusty_=clamp(touched*smoothstep(.30,.60,grime.a+.30*low)+(1.-kind.w)*.35*step(what,1.5),0.,.92); m.colour=mix(m.colour,vec3(.215,.212,.205)*(.8+.4*grime.r),.72*dusty_); m.gloss*=1.-.8*dusty_;
  m.colour*=.80+.36*grime.a;
  return m;
}`;

export const visorOf = `
// Where on the helmet we are: in x how far from the middle of the visor, 1 at its edge, and in y how far from the hinge.
vec2 onHelmet() {
  vec3 d=normalize((local-${vector(helmet.middle)})/${vector(helmet.radii)}); float a=atan(d.x,d.z)/${real(visor.wide)}, e=(asin(clamp(d.y,-1.,1.))-(${real(visor.tilt)}))/${real(visor.tall)};
  return vec2(sqrt(length(vec2(a*a,e*e))),length(vec2(d.z+.02,d.y)));
}`;
