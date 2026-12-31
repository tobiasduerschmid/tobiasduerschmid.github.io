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
    uniform vec3 upperRim[7],lowerRim[7],mouthEnds[2];
    uniform sampler2D lipColour;
    uniform float lipActivity;
    // The relaxed notch stays attached to its tissue. When the cheeks
    // pull or the jaw opens, follow the seam into the moving commissure.
    float lipContact(float spread,out float corner){
      vec3 pt=1000.*((posed-mouthOrigin)*headBasis);
      float x=pt.x;
      int k=0;
      for(int i=1;i<6;i++)if(x>.5*(upperRim[i].x+lowerRim[i].x))k=i;
      vec3 a=upperRim[k],b=lowerRim[k];
      vec3 c=upperRim[k+1],d=lowerRim[k+1];
      float left=.5*(a.x+b.x),right=.5*(c.x+d.x);
      float t=clamp((x-left)/max(.25,right-left),0.,1.);
      float gap=max(0.,mix(a.y-b.y,c.y-d.y,t));
      float y=1000.*(local.y-jaw.y)-29.7;
      float notch=exp(-.35*y*y)*smoothstep(.016,.021,spread);
      float beyond=max(left-x,x-right);
      float relaxed=gap*(1.-smoothstep(0.,5.,beyond));
      vec3 tip=x<.5*(upperRim[3].x+lowerRim[3].x)?mouthEnds[0]:mouthEnds[1];
      float reach=clamp(beyond/max(.25,max(left-tip.x,tip.x-right)),0.,1.);
      float opening=gap*(1.-reach);
      float seam=mix(mix(.5*(a.y+b.y),.5*(c.y+d.y),t),tip.y,reach);
      float h=pt.y-seam;
      float pocket=(1.-smoothstep(1.,7.,length(pt.xz-tip.xz)))*exp(-.48*h*h);
      corner=mix(notch,pocket*(1.-smoothstep(1.,5.,opening)),lipActivity);
      return 1.-smoothstep(0.,4.,mix(relaxed,opening,lipActivity));
    }
    struct Lip{float red;float wet;float seal;};
    Lip lipSurface(Chart place,inout vec3 tone){
      // The local 1024 x 512 tile occupies [1536,2560) x [2112,2624)
      // of the 4096 chart. Detail stays attached even as the mouth opens.
      vec2 scale=vec2(4.,8.);
      vec2 uv=(place.at-vec2(.375,.359375))*scale;
      vec2 edge=min(uv,1.-uv);
      if(min(edge.x,edge.y)<=0.)return Lip(0.,0.,0.);
      vec4 sampleLip=textureGrad(lipColour,uv,place.dx*scale,place.dy*scale);
      float fade=smoothstep(.01,.14,min(edge.x*1.5,edge.y));
      tone=mix(tone,sampleLip.rgb,fade);
      float red=clamp(2.*sampleLip.a-1.01,0.,1.);
      if(red<=0.)return Lip(0.,0.,0.);
      float inner=clamp(-masks.a,0.,1.);
      float lower=1.-smoothstep(.407,.418,place.at.y);
      float body=red*(1.-smoothstep(.50,.85,inner));
      float spread=abs(local.x-jaw.x);
      float side=smoothstep(.007,.019,spread);
      tone*=mix(vec3(1.),vec3(1.016,.962,.979),body);
      tone*=mix(vec3(1.),vec3(.798,1.192,1.056),body*side);
      // Keep the relief and blood variation of the high-resolution scan.
      // Sample the same area of the chart in close and distant shots.
      float footprint=4096.*max(length(place.dx),length(place.dy));
      vec3 relief=sampleLip.rgb-textureLod(lipColour,uv,log2(max(16.,footprint))).rgb;
      tone+=.71*body*relief*smoothstep(.42,.97,body);
      float notch;
      float touch=lipContact(spread,notch);
      tone=max(vec3(.0001),tone)*(1.+.113*body*(1.-touch));
      float humid=mix(.93,1.,lower)+(1.-lower)*.14*smoothstep(.03,.34,inner);
      float wet=body*min(1.,humid)*(1.-smoothstep(.009,.019,spread));
      wet*=clamp(1.+.5*dot(relief,vec3(.5,.4,.1)),.63,1.);

      // Contact releases when the lips part. The lower roll turns out
      // into the light before the rest of the fold opens.
      float fold=1.-smoothstep(.08,.62,masks.g);
      float seal=body*fold*mix(.05,.93,touch);
      float core=1.-smoothstep(.001,.012,spread);
      seal*=1.-.87*core*lower*(1.-smoothstep(.37,.5,inner));
      seal+=.54*body*notch*(1.-seal);
      return Lip(body,wet,seal);
    }

    float lipRelief(Lip lip,Chart place,float lod,inout vec2 lean,inout vec2 pores,inout vec3 tone){
      if(lip.red<=0.)return 0.;
      // The lip's vertical furrows are resolved by the 4096 map.
      // Keep low and high frequencies separate as the lens pulls back.
      lean*=mix(vec2(1.),vec2(1.6,1.26),lip.wet);
      pores*=1.+2.*lip.wet;
      #ifdef SKIN_RELIEF
        vec2 broad=reliefTilt*(textureLod(skinPores,place.at,max(2.7,lod)).rg-.5);
        lean+=.39*lip.wet*(lean-broad);
      #endif
      float rolled=smoothstep(.41,.422,place.at.y)+1.-smoothstep(.395,.41,place.at.y);
      lean.y+=.065*lip.wet*rolled;
      // The small raised border follows the Cupid's bow in the chart.
      float philtrum=smoothstep(.423,.44,place.at.y)*(1.-smoothstep(.006,.015,abs(local.x-jaw.x)));
      float edge=4.*lip.red*(1.-lip.red)*philtrum;
      float ridge=edge*(lip.red-.5)*4.;
      lean+=ridge*vec2(-.06*sign(local.x-jaw.x),.236);
      tone*=1.+.1*edge;
      return edge;
    }

    Gloss moistLip(Gloss dry,Lip lip,float slant){
      // A thin liquid film fills the smallest grooves. Its footprint
      // broadens at grazing angles under the same lamps as the skin.
      float w=lip.wet;
      float spread=dry.spread*(1.-.91*w)+w*.026*slant;
      return Gloss(mix(dry.rough,.145,w),mix(dry.straight,.029,w),spread);
    }
    void acrossLips(Lip lip,float slant,vec3 returned,inout vec3 diffuse,inout vec3 spec){
      diffuse*=1.-vec3(.70,.84,.86)*lip.seal;
      spec*=1.-.96*lip.seal;
      spec/=1.+lip.wet*(.18+9.*slant)*luminance(spec);
      if(!SHOW_BODY)return;
      // Light travels farther through the red tissue near a tangent.
      diffuse=mix(diffuse,returned*(1.-.07*lip.seal),.53*lip.red*slant);
      float corner=(1.-smoothstep(.50,.98,masks.g))*smoothstep(.014,.022,abs(local.x-jaw.x));
      diffuse*=1.-.29*lip.red*corner;
    }
  #endif
`;
