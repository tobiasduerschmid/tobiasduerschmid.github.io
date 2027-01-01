// Light returned from cloth, coated webbing and buckles. Positions used to
// sample the yarns stay at the original cut while the sleeve follows the hand.
import * as T from '/three/three.module.js';
import {crewLights,emitters,sourceCount} from './film-crew-light.mjs';
import {castContact,contactUniforms} from './film-crew-contact.mjs';

import {defaultLibrary} from './crew/library.mjs';

// One request and one GPU texture per fabric tile, shared by the cast.
// A failed request leaves no cache entry, so a later visit can retry it.
const textiles=new Map();

function address(assets,file){
  return file?new URL(file,assets.fabric).href:assets.fabric;
}

export function fabric(assets=defaultLibrary,file){
  const url=address(assets,file);
  let record=textiles.get(url);
  if(!record){
    const ready=new T.TextureLoader().loadAsync(url).then(tile=>{
      tile.colorSpace=T.NoColorSpace;
      tile.wrapS=tile.wrapT=T.RepeatWrapping;
      tile.anisotropy=file?8:4;
      return tile;
    });
    record={ready,users:0};
    textiles.set(url,record);
    ready.catch(()=>{if(textiles.get(url)===record)textiles.delete(url);});
  }
  record.users++;
  return record.ready;
}

export function releaseFabric(ready,assets=defaultLibrary,file){
  const url=address(assets,file);
  const record=textiles.get(url);
  if(!record||record.ready!==ready||--record.users)return;
  textiles.delete(url);
  ready.then(tile=>tile.dispose(),()=>{});
}

const vertexShader=`
  #ifdef BULLION
    varying vec2 braid;
  #endif
  attribute float contact;
  attribute vec3 cut;
  uniform vec3 neckPivot,chinTip;
  varying vec3 throatWorld,jawWorld;
  varying float clothLight;
  varying vec3 point,rest,facing,localCut;
  void main() {
    throatWorld=(modelMatrix*vec4(neckPivot,1.)).xyz;
    jawWorld=(modelMatrix*vec4(chinTip,1.)).xyz;
    clothLight=contact;
    rest=cut;
    #ifdef BULLION
      braid=uv;
    #endif
    localCut=position;
    facing=mat3(modelMatrix)*normal;
    vec4 p=modelMatrix*vec4(position,1.);
    point=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;

const fragmentShader=`
  #ifdef BULLION
    varying vec2 braid;
  #endif
  varying vec3 point,rest,facing,localCut;
  varying float clothLight;
  varying vec3 throatWorld,jawWorld;
  ${castContact}
  uniform sampler2D twill,yarnMap;
  uniform float repeatCount,contrast,relief,sheen;
  uniform vec3 draft,threadDye;
  uniform vec3 dye,lamp;
  uniform float warmth,metal,rough,wear,fibre,web,nap,knit,roll,washed,gilt,wool,coated,seal;
  uniform float brass;
  uniform vec3 cutNeck;
  const vec3 warm=vec3(1.,.578,.326);
  ${emitters}
  // Project the moving neck and lower jaw onto each finite emitter. Only
  // shadow the fixture it obscures. The opposite shoulder still gets its rim.
  float transmission(vec3 delta,float radius,Ray ray){
    float along=dot(delta,ray.direction);
    float distance=length(delta-ray.direction*along);
    float width=max(.006,ray.span*max(.0,along)*.82);
    float uncovered=smoothstep(radius-width,radius+width,distance);
    return mix(1.,.093+.907*uncovered,smoothstep(.004,radius*.73,along));
  }
  float lobe(vec3 n,vec3 l,vec3 v,float spread){
    return pow(max(0.,dot(n,normalize(l+v))),spread);
  }
  // Front, side and top panels share the same cut for both repeat lengths.
  // Blend the projections to avoid a seam along an elbow or a folded edge.
  vec3 projection(vec3 p){
    vec3 a=abs(cross(dFdx(p),dFdy(p)));
    a/=max(1.e-16,a.x+a.y+a.z);
    a*=a;
    a*=a;
    return a/max(1.e-12,a.x+a.y+a.z);
  }
  vec3 clothSample(sampler2D field,vec3 p,vec3 a){
    return a.z*texture2D(field,p.xy).rgb+a.x*texture2D(field,-p.zy).rgb
          +a.y*texture2D(field,vec2(p.x,-p.z)).rgb;
  }
  // Resolve the direction of a row of yarn from the cut in the posed
  // cloth. A collapsed projection (an edge on view) has no directional glint.
  vec3 filament(vec3 a){
    vec3 row=vec3(a.y+a.z,a.x,0.);
    vec3 t=dFdx(point)*dot(dFdy(rest),row)-dFdy(point)*dot(dFdx(rest),row);
    return t/max(length(t),1.e-11);
  }
  vec3 bump(vec3 n,float height){
    vec3 dx=dFdx(point),dy=dFdy(point),X=cross(dy,n),Y=cross(n,dx);
    float area=dot(dx,X);
    return normalize(n-sign(area)*(dFdx(height)*X+dFdy(height)*Y)/max(1.e-11,abs(area)));
  }
  // The polish runs lengthwise on the stock. Narrow scoring dies away
  // first with distance, leaving the cloudy wear between the grooves.
  float brushedFinish(vec2 track){
    vec2 brush=vec2(track.x+.3*track.y,track.y-.3*track.x);
    vec3 grain=texture2D(twill,brush*vec2(3.4,19.3)).rgb;
    return .64*(grain.g-.5)+.47*(grain.r-.5)-.28*(grain.b-.21);
  }
  // Directional puckering alongside the seam. Store the marks on the
  // original cut so the gathered areas follow the collar and sleeves.
  float plait(float distance,float width){
    float run=distance/width;
    float trough=1.27*run-1.03;
    return exp(-run*run)-.57*exp(-trough*trough);
  }
  float gatheredYoke(vec2 p,float offset){
    float spread=smoothstep(11.,31.,p.x)*(1.-smoothstep(74.,118.,p.x));
    float curve=p.y+.27*p.x+.0027*(p.x-61.)*(p.x-61.)+offset;
    float plate=smoothstep(1.,21.,p.y);
    float fan=.72*plait(curve-33.,3.2)+plait(curve-43.,4.8);
    fan+=.87*plait(curve-.10*p.x-52.,5.6);
    return plate*spread*fan*(1.-smoothstep(62.,92.,p.y));
  }
  float twillDarts(vec2 p,float offset){
    float crest=p.x+.41*p.y+offset;
    float set=smoothstep(-15.,23.,p.y)*(1.-smoothstep(58.,116.,p.y));
    float seam=.54*plait(crest-159.,4.2)+plait(crest+.006*p.y*p.y-182.,5.7);
    float side=smoothstep(35.,58.,p.x)*(1.-smoothstep(85.,133.,p.x));
    float tuck=p.x-1.47*p.y+offset;
    return set*seam+.68*side*(plait(tuck-46.,4.4)+.64*plait(tuck-28.,4.3));
  }
  // Stitch paths match the twin felled seams cut in cast_finish.py.
  float shoulderStitch(vec3 p){
    float x=abs(p.x);
    float hem=smoothstep(.065,.105,x)*(1.-smoothstep(.154,.178,x));
    hem*=smoothstep(-.082,-.039,p.y);
    // Return the rolled yoke to the flat pattern. The staggered yarn
    // and the two actual grooves then lift over the shoulder together.
    float set=smoothstep(.061,.106,x)*(1.-smoothstep(.144,.188,x));
    float bend=.415*set;
    float across=(-p.z-.022)*cos(bend)-(p.y+.053-.00285*set)*sin(bend);
    float along=-across*(1.-.036*set)-.022+.006*cos(x*38.)-.021;
    float puckering=.62+.28*sin(846.*x+.3*sin(132.*x))+.1*cos(1523.*x);
    float groove=(abs(along)-.003)*769.;
    return hem*puckering*exp(-groove*groove);
  }
  float gather(vec3 p,float drift){
    vec2 cloth=vec2(abs(p.x),-p.y);
    float offset=3.2*sin(.046*p.x-.028*p.y)+.9*sin(.16*p.y)+5.3*drift;
    float wrinkle=coated*gatheredYoke(cloth,offset)+washed*twillDarts(cloth,offset);
    return wrinkle*smoothstep(-3.,42.,p.z);
  }
  #ifdef FLIGHT
    uniform float facingCloth,undershirt;
    // The pilot's harness is a heavy basket weave. A pair of threads
    // passes over, then under the next pair, following the loaded strap.
    // Attenuate each run independently as it approaches pixel pitch.
    float threadWave(float phase){
      return cos(phase)*(1.-smoothstep(1.4,3.45,fwidth(phase)));
    }
    float basket(vec3 mm,float neps){
      vec2 warp=vec2(abs(mm.x)+.058*mm.y,mm.y-.4*mm.z-.148*abs(mm.x));
      warp*=vec2(6.11,4.34);
      float run=threadWave(warp.x*.5)*threadWave(warp.y*.5);
      float weft=threadWave(warp.y+.49*run+.69*neps);
      float pair=threadWave(warp.x-.66*run+.36*neps);
      return .235*weft+.19*pair+.158*run;
    }
  #endif
  void main(){
    vec3 N=normalize(facing)*(gl_FrontFacing?1.:-1.);
    vec3 V=normalize(cameraPosition-point);
    float ao=clamp(clothLight,.0,1.);
    float strap=web*(1.-knit);
    vec3 sides=projection(rest);
    vec3 grains=clothSample(twill,rest/.176,sides);
    // See cast_yarn.py. A single mipmapped channel describes the height
    // and exposed dye of the crest. Its average tends to .5 at a distance.
    float crown=0.;
    if(repeatCount>0.){
      vec3 pattern=rest*repeatCount;
      float footprint=max(length(dFdx(pattern)),length(dFdy(pattern)));
      // As a pixel spans several yarns the tinted crests average out,
      // leaving the slower dye variation on the underlying cloth.
      float resolved=1.-smoothstep(.014,.064,footprint);
      crown=(dot(clothSample(yarnMap,pattern,sides),draft)-.5)*resolved;
    }
    vec3 strand=filament(sides);
    // A second, much slower pass follows the scored diagonal marks on the
    // pressure suits. It survives when the fine yarns fall below a pixel.
    vec2 track=vec2(rest.x-.19*rest.y+.35*rest.z,rest.y+.48*rest.x+.7*rest.z);
    vec3 weather=texture2D(twill,track*vec2(1.7,3.1)).rgb;
    // The broad wear pattern comes from low-passed dye. Enlarging the
    // fine red relief here would put a second coarse weave over every panel.
    vec2 broadCut=vec2(.78*track.x+.63*track.y,.63*track.x-.78*track.y);
    weather.r=textureLod(twill,broadCut*vec2(2.11,2.5),3.6).g;
    float scars=smoothstep(.23,.70,weather.b-.21*(grains.g-.5));
    float ribs=0.;
    float brush=metal>0.?brushedFinish(track):0.;
    float pressure=1.-smoothstep(.36,.97,ao);
    float fold=washed+coated>0.?gather((rest-cutNeck)*1000.,weather.r-.5):0.;
    #ifdef DRESS_WOOL
      // Shallow diagonal pulls below the sewn ends of the shoulder boards.
      vec3 mm=(rest-cutNeck)*1000.;
      float x=abs(mm.x),drop=-mm.y;
      float pull=drop+.46*x+4.*sin(.036*mm.x)+3.*(weather.r-.5);
      float fall=smoothstep(48.,113.,x)*(1.-smoothstep(179.,228.,x));
      fall*=smoothstep(24.,65.,mm.z)*smoothstep(9.,38.,drop);
      fold+=fall*(.61*plait(pull-116.,8.)+.38*plait(pull-.16*x-120.,11.));
    #endif
    float seam=washed*(1.-roll)*shoulderStitch(vec3(rest.x,rest.y-cutNeck.y,rest.z));
    #ifdef MASTER
      float span=max(length(dFdx(rest)),length(dFdy(rest)));
      vec3 detail=texture2D(twill,rest.xy*vec2(8.79,13.34)+rest.zz*vec2(-3.7,8.1)).rgb;
      grains.r+=.45*(detail.r-.5);
      grains.g+=.41*(detail.g-.5);
      grains.b+=.37*(detail.b-.209);
      ribs=web*(1.-smoothstep(.0003,.00114,span))*.18*
        cos((rest.y-.61*rest.z)*5236.);
      // Barleycorn weave in the dress wool. Let the two warp threads
      // exchange places across the diagonal, fading before pixel pitch.
      vec2 weave=vec2(rest.x-.82*rest.z,rest.y+.56*rest.z);
      vec2 threadPair=vec2(weave.x+.13*weave.y,weave.y-.23*weave.x);
      threadPair*=vec2(3536.,3014.);
      float pile=cos(threadPair.x+.81*sin(threadPair.y)+.61*weather.r)
                 +.74*cos(threadPair.y+grains.r);
      ribs+=wool*.153*(1.-smoothstep(.00027,.00096,span))*pile;
    #endif
    #ifdef FLIGHT
      vec3 suit=(rest-vec3(0.,cutNeck.y,0.))*1000.;
      float tube=undershirt*(1.-smoothstep(24.,38.,abs(suit.x)));
      ribs+=web*basket(suit,weather.g-.5);
      ribs+=tube*.224*threadWave(5.13*(suit.x+.26*suit.z)+weather.r);
      // Wax wears off in light, irregular streaks around the lip and
      // the shoulder keeper. Leave the broad shell a deep petrol blue.
      float buff=coated*smoothstep(-52.,4.,suit.y);
      vec2 scuff=vec2(abs(suit.x)-.25*suit.z,suit.y-.36*abs(suit.x));
      float streaks=texture2D(twill,scuff*vec2(.00261,.00924)).g;
      float worn=buff*smoothstep(.65,.93,.51*streaks+.38*weather.g+.29*grains.b);
      float collar=coated*(1.-smoothstep(78.,113.,abs(suit.x)))*smoothstep(-76.,-28.,suit.y);
      float flex=collar*(.52+.48*smoothstep(-43.,12.,suit.y));
      worn+=flex*smoothstep(.56,.85,.58*weather.g+.35*grains.b+.37*grains.g);
    #endif
    // Narrow rib-welt knit. The ribs follow the arc of the neck opening.
    float thread=8200.*(rest.x+.12*rest.z);
    float stitches=knit*(1.-smoothstep(1.1,4.2,fwidth(thread)));
    ribs+=.18*stitches*cos(thread+.21*weather.r);
    float high=grains.r-.5+ribs+.39*(weather.r-.5),dyeField=grains.g-.5;
    high*=(1.+.31*nap)*(1.-.52*washed-.32*knit);
    if(repeatCount>0.)high*=.83+.17*wool;
    dyeField*=1.-.43*washed-.41*knit;
    float chips=smoothstep(.34,.83,grains.b-.22*dyeField);
    float patina=wear*(chips+.43*smoothstep(.18,.5,-dyeField)+.83*scars);
    #ifdef FLIGHT
      patina*=1.-.36*facingCloth-.44*coated;
      patina+=.33*facingCloth*smoothstep(.38,.94,grains.b+weather.b-.63);
    #endif
    // The high ridges of worn pressure canvas polish under the harness.
    // The valleys retain the dark, matte original impregnation.
    float ridge=smoothstep(.44,.87,weather.r+.39*high+.26*weather.g);
    float glaze=coated*ridge*(1.-.56*clamp(patina,0.,1.));
    float height=(.00023+.00022*fibre+.00011*nap+.00006*roll)*(fibre*high+.63*dyeField-.52*patina);
    #ifdef FLIGHT
      height*=1.-.31*coated-.25*facingCloth;
      height+=.00008*worn;
    #endif
    height+=(.0015+.0012*coated)*fold-.00048*seam+relief*crown;
    if(metal>0.)height=.000044*brush+.000071*dyeField-.000098*patina;
    // Gilt is thin sheet over a former: worn, a little dented, never flat.
    height+=brass*(.00034*(weather.r-.5)+.00016*(weather.g-.5));
    #ifdef GOLD_THREAD
      // Gold wire wound around a textile core. Filter the turns as the
      // camera pulls back so the braid keeps its colour without sparkling.
      #ifdef BULLION
        vec2 mm=braid*vec2(14.,29.);
        float chevron=abs(mm.x-7.);
        float phase=6.283*(mm.y+.58*chevron)/1.34;
        float border=min(7.-chevron,14.5-abs(mm.y-14.5));
        float selvedge=1.-smoothstep(1.25,1.65,border);
        float bound=1.-smoothstep(.17,.61,abs(border-1.6));
        // Small couching stitches fasten the outside turns to the board.
        float tack=2.85*mm.y;
        bound+=selvedge*(.28+.26*cos(tack)*(1.-smoothstep(1.6,3.4,fwidth(tack))));
      #else
        float phase=7200.*(abs(rest.x)-.78*rest.y+.56*rest.z);
        float selvedge=0.,bound=0.;
      #endif
      float winding=cos(phase+.83*grains.g)*(1.-smoothstep(1.65,3.55,fwidth(phase)));
      height=.000061*winding+.00011*brush+.00012*dyeField-.00012*bound;
    #endif
    vec3 micro=bump(N,height);
    vec3 diffuseN=normalize(N+.65*(micro-N));
    float angle=max(0.,dot(N,V));
    float edge=1.-clamp(angle,0.,1.);
    float fuzz=edge*edge*edge*(.007+.011*nap+.014*roll)*fibre;
    float occlusion=mix(.16+.082*knit,1.,pow(ao,1.35-.48*knit));
    occlusion*=1.-pressure*(.05*washed+.25*coated+.29*strap+.04*wool+.12*metal);
    occlusion*=1.-.33*seam;
    vec3 warmthFloor=vec3(.21,.182,.163);
    vec3 cabin=mix(warmthFloor,vec3(.31,.364,.411),.5+.5*N.y);
    // The pale fibres exposed by laundering scatter the blue cabin return
    // into the shadow of the fold. Keep the actual seams and hollows dark.
    // The flat indigo panels trap some of the key beneath their
    // exposed warp. Pale weft threads scatter the room light into it.
    float denim=washed*(1.-roll)*step(.01,repeatCount);
    float lift=.67*washed+.94*knit+.55*roll+.35*denim;
    vec3 room=cabin+vec3(.34,.52,.74)*lift*(.73+.27*N.y);
    vec3 diffuse=room*ambient;
    vec3 specular=cabin*ambient*(.0037+fuzz);
    vec3 soil=mix(dye*.116,vec3(.009,.007,.006),.25);
    vec3 pigment=mix(dye,soil,min(.94,patina));
    // Wear lightens the tops of the threads. The underlying denim
    // and grey jersey remain darker than the pale skin at the neckline.
    pigment*=1.+washed*(.241+.123*grains.g)-.14*knit;
    // A pressed dress wool is even in tone: its weave shows, not blotches of pile.
    pigment*=max(.14,1.+(.86*high+.54*dyeField)*(.79*fibre+.21)*(1.-.5*wool));
    pigment*=1.+.28*fold;
    if(metal>0.)pigment*=1.+.69*brush;
    #ifdef GOLD_THREAD
      pigment*=max(.18,1.+.43*winding+.12*selvedge-.64*bound+.34*high);
    #endif
    pigment+=wear*max(.0,dyeField-.195)*vec3(.039,.026,.018)*fibre;
    pigment+=coated*vec3(.024,.017,.009)*smoothstep(.40,.91,.64*glaze+.46*weather.g+.21*high);
    #ifdef FLIGHT
      pigment+=worn*vec3(.081,.046,.018);
      pigment*=1.+.11*buff+.58*tube+.22*web;
      pigment*=max(.22,1.+1.13*web*ribs);
    #endif
    // A visible fraction of a row carries dye even after its microscopic
    // ply geometry fades. A soft shoulder prevents blown-out individual ends.
    float exposed=.5*tanh(crown*5.12);
    pigment*=threadDye*max(.12,1.+contrast*exposed);
    // The rubbed top of the graphite ring is smoother than its underside.
    float polish=seal*smoothstep(.07,.76,N.y);
    float graphite=.184*seal-.064*polish+.073*seal*(weather.r-.5);
    float gloss=clamp(rough*rough*(1.-.34*brass)+.066*patina+.062*dyeField-.21*glaze+graphite+.054*brush+.052*gilt,.035,.94);
    float nv=max(.035,dot(micro,V));
    vec3 reflectance=mix(vec3(.042-.034*fibre+.014*glaze),pigment,metal);
    // Account for the finite radius of each fixture. The coat’s tiny
    // yarns scatter highlights towards the grazing side of the sleeve.
    vec3 throatPoint=throatWorld+.28*(jawWorld-throatWorld);
    vec3 headPoint=throatWorld+.43*(jawWorld-throatWorld)+vec3(0.,.076,0.);
    float radius=clamp(.42*length(jawWorld-throatWorld),.048,.070);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,point);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec3 L=ray.direction;
      float body=transmission(throatPoint-point,radius,ray);
      float jaw=transmission(headPoint-point,radius*1.37,ray);
      ray.energy*=min(body,jaw);
      float d=dot(diffuseN,L);
      float wrap=.28*ray.span+.042*fibre;
      float mean=max(0.,(d+wrap)/(1.+wrap));
      float skim=max(0.,dot(N,L));
      float crest=.21*fibre*(1.-skim);
      diffuse+=ray.energy*mean*(.734+crest)*(1.-.29*denim);
      vec3 H=normalize(V+L);
      float nh=max(0.,dot(micro,H));
      float lh=max(0.,dot(L,H));
      float nl=max(.0,dot(micro,L));
      float a=clamp(gloss+.34*ray.span,.067,1.);
      float a2=a*a;
      float b=1.+nh*nh*(a2-1.);
      float distribution=a2/max(.0001,b*b);
      float shadow=1./((nv*(2.-a)+a)*(nl*(2.-a)+a));
      float rim=pow(1.-clamp(lh,0.,1.),5.);
      vec3 fresnel=mix(reflectance,vec3(.71),rim);
      vec3 reflection=fresnel*distribution*shadow*nl*(.79-.39*fibre);
      reflection*=1.-.84*seal-.05*brass;
      float lint=(fuzz+(.019+.014*nap+.023*roll)*rim*fibre)*(.048+1.24*mean);
      lint+=.011*glaze*edge*mean;
      // Fibres on top of a thread pick up the grazes across its axis.
      float crossLight=max(0.,1.-abs(dot(strand,H)));
      lint+=sheen*crossLight*crossLight*crossLight*mean*(.026+.122*edge*edge)
            *(.96+1.61*crown)*dot(strand,strand);
      float warp=pow(max(0.,1.-abs(dot(micro,ray.direction))),3.);
      lint+=fibre*(.0024+.003*roll)*warp*mean;
      float load=1.-.61*strap-.34*coated-.26*washed-.14*denim;
      specular+=ray.energy*(reflection+lint)*load;
    }
    // Light returning from warm skin catches the inside of a collar or
    // ribbed neckband, even when the lamp itself grazes the shoulder.
    Ray practicalLight=illuminate(${sourceCount},point);
    float throat=length(localCut-neckPivot);
    float nearSkin=1.-smoothstep(.066,.14,throat);
    float returnLight=nearSkin*(.011+.101*knit+.052*roll)*(.45+.55*ao);
    vec3 bounced=practicalLight.energy*vec3(1.,.767,.488)*returnLight;
    diffuse+=bounced*2.76;
    #ifdef FLIGHT
      // The polished shoulders return a little blue light under the
      // raised collar. The dark jersey scatters it just above the zip.
      diffuse+=ambient*vec3(.69,.88,1.)*(1.42*collar+.39*tube+.17*facingCloth);
      specular+=ambient*flex*vec3(.017,.026,.036)*(.7+1.36*high+.9*worn);
    #endif
    specular+=bounced*(.019+.048*max(0.,high));
    vec3 toPage=normalize(pagePosition-point);
    float ice=pow(max(.0,dot(diffuseN,toPage)),1.59);
    diffuse+=page*ice*.72;
    specular+=page*lobe(micro,toPage,V,77.)*(.007+.21*metal);
    // Fine brass reflects a sliver of the window and the ceiling strips.
    vec3 sky=reflect(-V,micro);
    float strip=exp(-pow(abs(sky.y-.33)*11.,2.))+.36*exp(-pow(abs(sky.y+.32)*16.,2.));
    // The epaulettes have a brushed face between polished gilded edges.
    // Their broad reflection follows the upward-facing crown of each plate.
    float broad=gilt*(.008+.047*smoothstep(-.05,.66,N.y))*
                 (1.+.91*(weather.r-.5)+.74*dyeField+.65*brush);
    vec3 cabinTint=mix(vec3(.78,.89,1.),vec3(1.,.91,.77),brass);
    specular+=metal*ambient*pigment*(.18-.12*brass+.41*strip+broad)*cabinTint;
    #ifdef FLIGHT
      // Brushed nickel catches the wide overhead return around the
      // retainers. Keep the narrower, darker edges of the rolled frame.
      float flats=smoothstep(.25,.82,dot(N,V));
      specular+=metal*ambient*pigment*(.27+.37*flats)*vec3(.91,.98,1.);
    #endif
    float visible=mix(sqrt(occlusion),occlusion,.62);
    vec3 colour=pigment*diffuse*(1.-metal*(.82+.13*brass))*occlusion+specular*visible;
    colour*=chinShade(localCut);
    gl_FragColor=vec4(max(vec3(.0),colour),1.);
  }`;

const stains={'Fired canvas':.87,'Flight twill':.62,Linen:.54,'Midnight wool':.09,
  'Shipboard twill':.19,'Denim fold':.24,Shirt:.08,'Jersey rib':.08};


export function finish(part,master,light,tile,key,skin,yarn){
  const dye=new T.Color(...part.colour);
  // The tunic's double seams are sewn in its own midnight thread, a shade above the wool.
  if(key==='captain'&&part.name==='Double topstitch')dye.multiplyScalar(.5);
  const braid=key==='captain'&&['Gilt edging','Brass','Brushed brass'].includes(part.name);
  const rank=braid&&part.name==='Gilt edging';
  const roughness=braid?(rank ? .67 : .56):part.roughness;
  const metallic=braid?(rank ? .36 : .52):part.metallic;
  if(braid)dye.setRGB(.394,.209,.069);
  if(!light)return new T.MeshStandardMaterial({
    color:dye,roughness,metalness:metallic,side:T.DoubleSide
  });
  const cloth=roughness>.7;
  const weave=yarn&&part.yarn;
  const draft=new T.Vector3();
  if(weave)draft.setComponent(weave.channel,1);
  const sources=crewLights(light).uniforms;
  const defines=master?{MASTER:1}:{};
  if(braid)defines.GOLD_THREAD=1;
  if(key==='captain'&&part.name==='Midnight wool')defines.DRESS_WOOL=1;
  if(key==='malik')defines.FLIGHT=1;
  return new T.ShaderMaterial({
    name:part.name,vertexShader,fragmentShader,side:T.DoubleSide,
    defines,
    uniforms:{...sources,...contactUniforms(key,skin),dye:{value:dye},
      gilt:{value:part.name==='Gilt edging'?1:part.name==='Gold braid' ? .53 : 0},
      brass:{value:['Gilt edging','Gold braid','Brass','Brushed brass'].includes(part.name)?1:0},
      cutNeck:contactUniforms(key).neckPivot,
      seal:{value:part.name==='Graphite lip'?1:0},
      facingCloth:{value:part.name==='Linen'?1:0},
      undershirt:{value:part.name==='Seal'?1:0},
      wool:{value:part.name==='Midnight wool'?1:0},
      coated:{value:['Fired canvas','Flight twill','Flight piping','Sail'].includes(part.name)?1:0},
      knit:{value:part.name==='Jersey rib'?1:part.name==='Shirt' ? .64:0},
      washed:{value:['Shipboard twill','Denim fold','Thread'].includes(part.name)?1:0},
      roll:{value:part.name==='Denim fold'?1:part.name==='Thread' ? .8:0},
      metal:{value:metallic},rough:{value:roughness},twill:{value:tile},
      yarnMap:{value:yarn??tile},draft:{value:draft},
      repeatCount:{value:weave?1/weave.repeat:0},
      contrast:{value:weave?.contrast??0},relief:{value:weave?.height??0},sheen:{value:weave?.sheen??0},
      threadDye:{value:new T.Color(...(weave?.dye??[1,1,1]))},
      wear:{value:stains[part.name]??(metallic ? .19 : .26)},
      web:{value:['Webbing','Harness','Flight webbing','Jersey rib'].includes(part.name)?1:0},
      // The Captain's tunic is a firm worsted, shorn close: little nap to catch the light.
      nap:{value:part.name==='Midnight wool' ? .3 : ['Shipboard twill','Denim fold'].includes(part.name) ? .56 : 0},
      fibre:{value:cloth ? 1. : metallic ? .17 : .48}}
  });
}
