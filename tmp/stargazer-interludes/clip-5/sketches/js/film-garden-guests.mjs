// The people of the garden: gardeners by day, guests at the last meal in the evening.
// Who is where and looks at what stands in film-garden-places.mjs.
import {vec} from './film-forms.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {crown} from './film-glances.mjs';
import {atSupper} from './film-garden-company.mjs';
import {actor} from './film-garden-acting.mjs';
import {circle,dayFocus,eveningFocus,eveningLooks,skeptic,supper} from './film-garden-places.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {families,joy} from './film-garden-joy.mjs';
import {ahead,feels,size,table} from './film-garden-ascent.mjs';
import {circling,feeding} from './film-garden-supper.mjs';
import {gardeners,tending} from './film-garden-tending.mjs';

const {sin}=Math;

/** The one who stayed. The arms lie along the body while it sets out. Then they reach for the light, now the one and now the other. */
function host(one){
  const {place,act}=actor(one,{size,stations:skeptic,looks:eveningLooks.skeptic});
  return {place,
    act(t,places){
      const sees=fade(490.2,492,t),joy=pulse(494,495.4,498.4,499.8,t),swims=fade(499.6,500.7,t);
      const wave=.5+.5*sin(2.05*t),still=1-swims;
      // Towards its friends: both arms go out, and each one stretches when the other rests. In the end the near one
      // sinks and only the far one still reaches, so that nothing stands before the face.
      const longs=fade(508,510.2,t),eager=fade(510.5,519,t),stretch=k=>.84+.06*sin((1.5+.4*eager)*(t-508)+k);
      act(t,places,{look:.05+.13*sees*still,spread:.88-.24*longs,energy:.07*joy+.55*swims,
        left:.03*swims+longs*stretch(0)+still*(.36+.42*sees-.52*joy*wave),
        right:longs*stretch(2.6)*(1-.97*fade(517.9,519.6,t))+still*(.30+.10*sees+joy*(.52*wave-.16)),palm:.6*sees*still},feels(t));
      one.shine({strength:1.24+.32*sees+.46*swims,screen:1080,ripple:t>500.3?t-500.3:-1});
    }
  };
}

/** GARDEN: the root of the set. LIBRARY: its flowers; without them there are no gardeners. */
export async function guests(parent,live,library){
  const cast=await atSupper(parent), {friend,guestsAtTable,distant}=cast;
  // In preview only the foreground guests intercept the three moving beams.
  if(live)for(const cluster of distant)cluster.castShadow=false;
  const pairs=[...circle.guests,supper.parent.guest,supper.child.guest];
  const scenes=[feeding(cast.guests,parent,guestsAtTable),circling(guestsAtTable),joy(guestsAtTable,new Set(pairs)),host(friend)];
  const crowds=distant.map((cluster,i)=>families(cluster,300+40*i));
  const work=library?tending(cast.guests,parent,guestsAtTable,library):()=>undefined;
  // The first of the three lights comes from there.
  const places={light:vec(4.2,17,-12.5),left:vec(-4.1,3.6,-5.4),right:vec(2.4,3.4,-4.7),circle:vec(...circle.round),skeptic:vec(),above:vec(),us:table};
  for(const scene of scenes)Object.assign(places,scene.places);
  const guest=index=>guestsAtTable[index];
  const [one,other]=circle.guests.map(guest);
  const beings={lifter:guest(gardeners.lifter),parent:guest(supper.parent.guest),child:guest(supper.child.guest),one,other,skeptic:friend};
  const show=({number,time:t})=>{
    const feast=number===43||number===44, day=number===35;
    cast.guests.visible=feast||day;
    friend.root.visible=feast;
    for(const cluster of distant)cluster.visible=feast;
    scenes[0].show(feast);
    work(day,t);
    if(!feast)return;
    for(const crowd of crowds)crowd(t);
    // Everybody is in place before anybody looks at anybody.
    for(const scene of scenes)scene.place(t);
    places.skeptic.copy(crown(friend));
    places.above.copy(ahead(t));
    for(const scene of scenes)scene.act(t,places);
    return friend.root.position;
  };
  /** Call it when everybody and the lens are in place for this picture. */
  show.focus=(camera,{number,time:t})=>{
    const rows=number===44?eveningFocus:number===35&&library?dayFocus:null;
    if(rows)camera.userData.focus=faceFocus(camera,rows,t,beings);
  };
  return show;
}
