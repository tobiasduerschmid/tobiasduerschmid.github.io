// Each ribbon carries a continuous growth tangent. The two lobes of reflected
// light are shifted on either side of the fibre, with a softer through-light
// at grazing angles. All directions follow the set and the physical camera.
import * as T from '/three/three.module.js';

const polish={sophia:1,mara:.86,malik:.64,captain:.79};

export function keratin(light,origin,key){
  const center=new T.Vector3(origin[0]+.25,origin[2]+.27,-origin[1]-.25);
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{
      lamp:{value:light.lamp},power:{value:light.power},center:{value:center},
      polish:{value:polish[key]}
    },
    vertexShader:`
      attribute vec3 fibre, dye;
      attribute vec4 lustre;
      varying vec3 P,N,F,ink,radial;
      varying vec4 detail;
      uniform vec3 center;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        P=p.xyz;
        N=mat3(modelMatrix)*normal;
        F=mat3(modelMatrix)*fibre;
        ink=dye;
        radial=mat3(modelMatrix)*((position-center)*vec3(1.1,.91,.95));
        detail=lustre;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 P,N,F,ink,radial;
      varying vec4 detail;
      uniform vec3 lamp;
      uniform float power,polish;

      float gaussian(float x,float sharpness){
        return exp(-x*x*sharpness);
      }

      vec3 reflection(vec3 n,vec3 V,vec3 f,vec3 light,float shine,float shift){
        vec3 H=normalize(V+light);
        float nl=max(.0,.29+.71*dot(n,light));
        float angle=dot(f,H)-shift;
        float narrow=gaussian(angle-.048,224.);
        float wide=gaussian(angle+.085,58.);
        float facing=smoothstep(-.08,.99,dot(n,H));
        float wrap=1.-abs(dot(f,light))*.58;
        vec3 spec=.066*narrow+(.016+ink*.34)*wide;
        return ink*wrap*nl+shine*facing*facing*spec;
      }

      float glint(vec3 n,vec3 R,vec3 V,vec3 f,vec3 light,float shift,float rim){
        // Broad backscatter with a second, sharper lobe on the bent fibres.
        // Deflection varies along each strand, breaking up a continuous rim.
        vec3 H=normalize(V+light);
        float angle=dot(f,H)-shift;
        float grazing=dot(R,V)-shift*1.83;
        float main=gaussian(angle-.03,153.);
        float wrap=gaussian(angle+.12,8.);
        float lightSide=smoothstep(.18,.88,dot(R,light));
        float facing=.23+.77*smoothstep(.04,1.,abs(dot(n,H)));
        float core=gaussian(grazing-rim,189.);
        float edge=gaussian(grazing-rim*.58,22.);
        return lightSide*facing*(core*(.16+1.03*wrap)+edge*(.022+.189*wrap+1.84*main));
      }

      void main(){
        vec3 V=normalize(cameraPosition-P);
        vec3 n=normalize(N);
        if(dot(n,V)<0.)n=-n;
        vec3 f=normalize(F);
        vec3 L=lamp-P;
        vec3 R=normalize(radial);
        float along=detail.w;
        float gloss=.043+2.8*pow(detail.x,5.1);
        float shift=(detail.y-.5)*.142+.014*sin(21.*along+11.*detail.x);
        float response=2.*detail.z*polish;
        float shine=gloss*response*(.35+.65*smoothstep(.0,.18,along));
        vec3 amber=normalize(vec3(.94,.32,-.37));
        vec3 bay=normalize(vec3(-.94,.36,-.32));
        vec3 key=normalize(vec3(.65,.55,.73));
        vec3 fill=normalize(vec3(-.63,.65,.49));
        vec3 warm=vec3(1.,.51,.27)*power*.58/(.39+7.*dot(L,L));
        vec3 light=ink*vec3(.21,.22,.26);
        light+=reflection(n,V,f,key,shine,shift)*vec3(.48,.46,.47);
        light+=reflection(n,V,f,normalize(L),shine,shift)*warm;
        light+=reflection(n,V,f,fill,shine,shift)*vec3(.28,.31,.39);
        light+=shine*power*vec3(1.,.328,.064)*glint(n,R,V,f,amber,shift,.208);
        light+=shine*vec3(.006,.65,.92)*glint(n,R,V,f,bay,shift,.303);
        // Loose hairs are thin enough for transmission to dominate their colour.
        float loose=smoothstep(.73,.87,detail.z);
        float edge=smoothstep(.043,.095,abs(radial.x));
        float across=1.-abs(dot(f,V));
        float scatter=loose*edge*(.26+.74*gloss)*(.13+.86*across)*(.24+.76*abs(dot(V,n)));
        vec3 sides=mix(vec3(.004,.29,.47),vec3(.65,.228,.04)*power,step(0.,radial.x));
        light+=sides*scatter;
        gl_FragColor=vec4(light,1.);
      }`
  });
}
