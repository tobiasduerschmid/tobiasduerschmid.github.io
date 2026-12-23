// Pictures that never change, painted once at the size of the film. A frame
// then costs one look at the finished picture. Each call paints one part, and
// the previous size stays in use until the new one is complete.
//
// PLAN lists the pictures for a film of a width and height: name, painter,
// the place of the upper left corner, texels, and units per texel. A painter
// has a full-screen pass, BACKGROUND, and may add DETAILS on top. Both read
// the small picture CHART. BIND may add other textures to the pass.
export function paintedPlates(gl,chart,plan,pixelsAtOnce) {
  const framebuffer=gl.createFramebuffer();
  let shown, next, work=[];

  function prepare({name,painter,corner,size,unit,blur}) {
    const image=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,...size);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    function aim({program}) {
      gl.useProgram(program);
      gl.uniform2f(gl.getUniformLocation(program,'origin'),...corner);
      gl.uniform2f(gl.getUniformLocation(program,'unit'),...unit);
      gl.uniform2f(gl.getUniformLocation(program,'size'),...size);
      gl.uniform1i(gl.getUniformLocation(program,'chart'),0);
    }
    return { name, painter, image, size, blur, aim };
  }

  function parts(plate) {
    const [width,height]=plate.size, {painter}=plate;
    const rows=Math.max(8,Math.floor(pixelsAtOnce/width));
    const jobs=[];
    for (let y=0;y<height;y+=rows) jobs.push(textures=>{
      plate.aim(painter.background);
      painter.bind?.(textures);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0,y,width,rows);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disable(gl.SCISSOR_TEST);
    });
    if (painter.details) jobs.push(()=>painter.details(plate));
    return jobs.map(paint=>textures=>{
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,plate.image,0);
      gl.viewport(0,0,width,height);
      paint(textures);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    });
  }

  function discard(set) {
    if (set) for (const {image} of set.plates) gl.deleteTexture(image);
  }

  return {
    get unfinished() { return work.length>0; },
    // Paints one part. True once TEXTURES has a picture to show.
    advance(textures) {
      const {drawingBufferWidth:width,drawingBufferHeight:height}=gl;
      if (width!==(next ?? shown)?.width) {
        discard(next);
        next={ width, plates:plan(width,height).map(prepare) };
        work=next.plates.flatMap(parts);
      }
      if (work.length) {
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D,textures.get(chart));
        work.shift()(textures);
        gl.viewport(0,0,width,height);
        if (!work.length) {
          discard(shown);
          shown=next;
          next=undefined;
          for (const {name,image} of shown.plates) textures.set(name,image);
        }
      }
      return Boolean(shown);
    },
    // Another shot needs the memory. The picture is painted again if the
    // viewer comes back.
    release(textures) {
      for (const {name} of shown?.plates ?? []) textures.delete(name);
      discard(shown);
      discard(next);
      shown=next=undefined;
      work=[];
    },
  };
}
