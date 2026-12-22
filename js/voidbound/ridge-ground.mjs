// Eroded ledges. The first ring is a flat seat for the lamp, the sides
// flare into the turf. Share vertex normals across the eroded shoulder.
export function outcrop({point,quad,indices},[x,y,z],width,height,depth,seed) {
  const sides=36;
  const centre=[x,y,z];
  const top=point(centre,[0,-1,0],18);
  const shelves=[[0,.42],[.04,.57],[.105,.73],[.145,.81],
    [.24,.86],[.39,.95],[.45,.92],[.58,1.02],[.82,1.05],[1,1.14]];
  const rings=shelves.map(([level,radius])=>{
    const row=[];
    for (let i=0;i<sides;i++) {
      const a=2*Math.PI*i/sides;
      const crag=Math.sin(5*a+seed)+.51*Math.cos(3*a+1.7*seed);
      const chips=Math.min(1,level*20);
      const scale=radius*(1+crag*.093)+chips*.036*Math.sin(13*a+seed+level*13);
      const rise=level*(1+.21*Math.cos(4*a+seed))
        +chips*(.024*Math.sin(6*a+seed)+.014*Math.cos(13*a+seed-level*7));
      row.push([x+width*scale*Math.cos(a),y+rise*height,z+depth*scale*Math.sin(a)]);
    }
    return row;
  });
  function normal(row,i,k) {
    const above=k ? rings[k-1][i] : centre, below=(rings[k+1] ?? row)[i];
    const [u,v,w]=below.map((value,j)=>value-above[j]);
    const [r,s,t]=row[(i+1)%sides].map((value,j)=>value-row[(i+sides-1)%sides][j]);
    const n=[v*t-w*s,w*r-u*t,u*s-v*r];
    const length=Math.hypot(...n);
    return n.map(value=>value/length);
  }
  let last;
  rings.forEach((row,k)=>{
    const ids=row.map((p,i)=>point(p,normal(row,i,k),18));
    for(let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      if (last) quad(last[i],last[j],ids[j],ids[i]);
      else indices.push(top,ids[i],ids[j]);
    }
    last=ids;
  });
}

// Basalt sampled in world coordinates keeps the fractured grain continuous
// across the top and sides of each ledge, including the angular breaks.
export const rockShader = `
// Sample opposite sides of each pit in object space, so the pebble relief
// doesn't change scale as the lens moves. A coarser mip softens its shadow.
vec3 rockNormal(vec3 n,vec2 uv) {
  vec2 d=vec2(.005,0.);
  float x=texture(basalt,uv+d.xy,1.).r-texture(basalt,uv-d.xy,1.).r;
  float y=texture(basalt,uv+d.yx,1.).r-texture(basalt,uv-d.yx,1.).r;
  vec3 slope=vec3(x,y,.52*(x+y));
  return normalize(n+.8*(dot(slope,n)*n-slope));
}
vec3 rock() {
  vec3 n=normalize(facing);
  vec3 weight=pow(abs(n),vec3(4.));
  weight/=dot(weight,vec3(1.));
  vec3 p=local*.0028;
  vec3 samples=vec3(texture(basalt,p.zy).g,texture(basalt,p.xz).g,texture(basalt,p.xy).g);
  float stone=dot(samples,weight);
  vec2 uv=(local.xy+.52*local.z)*.004;
  float grit=texture(basalt,uv).r;
  n=rockNormal(n,uv);
  vec3 l=normalize(lamp-local);
  float direct=max(0.,dot(n,l))*smoothstep(-.23,.09,dot(normalize(facing),l));
  float sky=.45+.55*max(0.,dot(n,normalize(vec3(-.47,-.8,-.42))));
  float radius=length((local-lamp).xz);
  float contact=smoothstep(29.,38.,radius);
  float penumbra=smoothstep(37.,74.,radius);
  vec3 daylight=vec3(.19,.27,.4)*sky;
  vec3 glow=tungsten*illuminance(local)*(.21+direct*(.65+2.15*penumbra));
  float ground=1.-smoothstep(65.,156.,local.y-lamp.y);
  return (.053+.88*stone+.36*grit)*(daylight+glow)*mix(.23,1.,contact)*mix(.49,1.,ground);
}`;
