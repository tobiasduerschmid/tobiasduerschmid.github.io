// The shell is stretched between two moving ribs. The skin, its cords and
// both reflections sample the same surface in metres, including while folded.
import { engrave, finishFor } from './surface-detail.mjs';
import { medium } from './listeners-sea.mjs';

export const webSurface = /* glsl */`
  uniform float breath;
  vec3 skinAt(int i,float s,float r){
    vec3 a=onRay(i,r), b=onRay(i+1,r);
    float y=r/11., gap=distance(a,b), span=.10+1.02*y;
    // Let each fold run out of slack with zero velocity and acceleration.
    // A square-root sag would snap the cord just as the ribs stretch taut.
    float stretch=gap/span, loose=max(0.,1.-stretch*stretch);
    float slack=.46*span*loose*loose*loose;
    vec3 inward=-vec3(a.x+b.x,0.,a.z+b.z);
    inward*=inversesqrt(dot(inward,inward)+.0001);
    float arch=4.*s*(1.-s), phase=float(i)*1.93;
    float wind=sin(breath*.7+phase+r*.8);
    float open=smoothstep(.42,.98,stretch);
    // A vaulted ridge flanked by two shallow flutes. The cords pinch
    // the skin at the seven places where the ribs have grown thicker.
    float knot=sin(2.0943951*r);
    float billow=(.091+.036*knot*knot+.019*wind)*arch;
    float flutes=.033*arch*cos(12.56637*s+.48*sin(phase+.72*r));
    float crest=open*gap*(billow+flutes)*smoothstep(.4,2.7,r);
    return mix(a,b,s)+inward*(arch*slack)+vec3(0.,0.,crest+.029*arch*y*wind);
  }`;

// The two layers of the membrane have different grain. The faint inner
// layer shows through small tears. It ends at the scalloped outer cord.
export function membrane(throughLens) {
  return /* glsl */`
    ${medium}
    ${finishFor()}
    ${throughLens}
    uniform sampler2D web;
    uniform vec3 lampLight;
    uniform float hubLight, watching;
    varying vec3 at, facing, toLampA, toLampB, fromHub, fold;
    varying vec2 lampsOn, sheet;

    float vein(float distance_,float width){
      float pixel=max(.0001,fwidth(distance_));
      return (1.-smoothstep(width-.52*pixel,width+.52*pixel,abs(distance_)))*min(1.,2.*width/pixel);
    }
    float pool(float t){return exp(-t*t);}

    void main(){
      vec3 map=texture2D(web,sheet).rgb;
      vec3 v=normalize(eyeOf()-at), n=normalize(facing);
      if(dot(n,v)<0.) n=-n;
      float x=fold.x*2.-1., y=fold.y, phase=fold.z*1.93;
      float arch=1.-x*x, height=y+.028*arch;
      float rim=1.-smoothstep(.925,.929,height);
      float margin=1.-smoothstep(.0,.28,1.-abs(x));
      vec2 reverse=vec2(.17+.66*(1.-sheet.x),.22+.56*sheet.y+.068*sin(phase));
      vec3 lining=texture2D(web,reverse).rgb;
      float threads=map.r, skin=max(map.g,.66*lining.g*rim);
      // Lines of growth follow each valve, rising from the bronze pin.
      float sway=sin(phase+y*9.);
      float shell=y+.087*x*x+.011*sway+.014*(map.b-.5);
      float iris=length(vec2(x*(1.17+.17*sway),(shell-.505)*6.8));
      float calyx=shell-.584+.038*abs(x);
      float seam=shell-.773-.026*arch;
      float band=pool(4.6*(shell-.505));
      float inner=pool(iris*1.45);
      float stem=vein(x-.048*sway,.024)*smoothstep(.27,.54,y)*(1.-smoothstep(.74,.90,y));
      float ribs=vein(iris-.724,.020)+.52*vein(iris-.88,.015);
      float hook=vein(calyx,.004)+.42*vein(calyx-.016,.0022);
      float lace=vein(seam,.0033)+.36*vein(seam-.011,.0016);
      float tip=vein(height-.918,.0026);
      float growth=0.;
      ${engrave(`
      float along=shell*427.+1.1*sin(y*87.+x*3.)+3.*map.b;
      float warp=sheet.x*337.+sin(y*32.+sheet.x*12.)+2.*map.g;
      growth=lineAt(along);
      skin*=1.+.055*growth+.062*lineAt(warp)+.073*lineAt(4.7*warp+map.g);
      n=raisedBy(n,at,.00019*sin(warp),1.-smoothstep(.8,3.,fwidth(warp)));
      n=raisedBy(n,at,.0013*threads+.0018*lace+.0014*ribs,1.-smoothstep(.016,.09,fwidth(y)));
      `)}
      float front=clamp(dot(n,v),0.,1.), slant=1./max(.24,front);
      float density=clamp(skin*mix(.38,1.36,watching)*slant,0.,mix(.90,.958,watching));
      float cover=1.-(1.-max(threads*.94,tip*.82))*(1.-density);
      float grain=mix(.85,.48+skin*(1.15-.52*map.b)+.17*lining.g,watching);
      // Blue nacre in the thick roots splits the light along the ridges.
      // At the thin rim only the amber of the neighbouring lamps remains.
      float turn=.5+.5*cos(8.6*front+2.5*map.b+14.*shell+.34*sway);
      vec3 pearl=mix(vec3(.116,.34,1.),vec3(.05,.89,.91),turn);
      vec3 honey=mix(vec3(1.,.365,.082),vec3(1.,.777,.34),turn);
      vec3 shellTint=mix(vec3(.78,.419,.13),vec3(.124,.22,.40),band);
      vec3 tint=mix(shellTint*grain,vec3(.26,.12,.043),threads*.64);
      vec3 mirror_=reflect(-v,n);
      float sidelight=clamp(.54+dot(n,vec3(-.65,.14,.075)),0.,1.);
      float west=pow(max(0.,dot(mirror_,vec3(-.823,.170,.542))),12.);
      float east=pow(max(0.,dot(mirror_,vec3(.82,.20,.536))),14.);
      float shadow=mix(.53,1.,smoothstep(.012,.225,fold.x))*(1.-.28*margin);
      float a2=dot(toLampA,toLampA)+.03, b2=dot(toLampB,toLampB)+.03;
      float pairLight=.5*(lampsOn.x+lampsOn.y);
      float side=(.48+.97*sidelight)*shadow;
      vec3 lamps=lampLight*(lampsOn.x/a2+lampsOn.y/b2)*.48*(1.25-.54*map.b)*side;
      lamps+=hubLight*lampLight*.096/(dot(fromHub,fromHub)*.6+.35);
      vec3 light=tint*(lamps+(surroundings(at,n)+surroundings(at,-n))*.46);
      float sun=dot(n,water.toSun);
      float glare=pow(max(dot(-v,water.toSun),0.),6.);
      light+=sunAt(at)*tint*vec3(1.25,.84,.42)*(.35*max(sun,0.)+.90*max(-sun,0.)+2.6*glare)*.36*(1.-.75*threads);
      light+=surroundings(at,mirror_)*(.18+.47*(1.-front)+.27*margin);
      float warm=pool(6.*(shell-.78));
      float glow=.35+.65*grain;
      vec3 blue=pearl*(.042*band+.136*inner+.115*ribs+.092*hook+.12*band*threads);
      blue+=vec3(.035,.024,.142)*pool(12.*(shell-.397))*(.29+threads+margin);
      vec3 gold=honey*(.31*lace+.36*tip+.097*hook+.042*stem+.13*warm*threads);
      gold+=lampLight*(.008+.032*y)*(.22+threads+.31*margin);
      light+=pairLight*glow*((blue+gold)*shadow+east*pearl*.127+west*vec3(.285,.127,.055));
      light+=pairLight*growth*band*pearl*.005;
      if(cover<.004) discard;
      gl_FragColor=vec4(developed(light,at),cover);
    }`;
}
