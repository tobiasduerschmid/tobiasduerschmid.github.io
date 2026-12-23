// Uploads points, five numbers each: four for the shader's first attribute and
// one for the second. DRAW adds a quad for each of COUNT points from FIRST on.
export const pointStride = 5;

export function pointsOfLight(gl,values) {
  const vao=gl.createVertexArray(), buffer=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);
  for (const i of [0,1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribDivisor(i,1);
  }
  gl.bindVertexArray(null);
  return {
    count:values.length/pointStride,
    draw(first=0,count=this.count-first) {
      const row=4*pointStride;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(0,4,gl.FLOAT,false,row,first*row);
      gl.vertexAttribPointer(1,1,gl.FLOAT,false,row,first*row+16);
      gl.enable(gl.BLEND);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
}
