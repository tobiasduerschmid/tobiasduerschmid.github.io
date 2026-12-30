// Snapshot just the coefficients of each instance. Thousands of flowers
// can share three static meshes but bend at different times. Defer blending
// the vertices until a limb reaches this particular flower's swept box.
export function blend(weights,relative=false){
  const targets=Array.from(weights);
  if(!targets.every(Number.isFinite))throw Error('Invalid shape key');
  const base=relative?1:1-targets.reduce((a,b)=>a+b,0);
  const factors=[base,...targets];
  return {
    box(bounds) {
      if(bounds.length!==factors.length)throw Error('Missing shape bounds');
      const out=[0,0,0,0,0,0];
      factors.forEach((k,i)=>{
        // With negative weights the upper limit becomes the lower one.
        const shift=k<0?3:0;
        for(let d=0;d<3;d++){
          out[d]+=k*bounds[i][d+shift];
          out[d+3]+=k*bounds[i][d+3-shift];
        }
      });
      return out;
    },
    points(arrays) {
      const count=arrays[0].length;
      if(arrays.length!==factors.length||arrays.some(a=>a.length!==count))
        throw Error('Inconsistent shape keys');
      const out=new Float32Array(count);
      for(let i=0;i<count;i++){
        let x=0;
        for(let j=0;j<arrays.length;j++) x+=factors[j]*arrays[j][i];
        out[i]=x;
      }
      return out;
    }
  };
}
