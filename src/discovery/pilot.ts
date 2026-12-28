// The pilot uses the same vertex program, depth buffer and projection as
// the chassis. Only the vertex layout and the joint palette change.
export const pilotKey = 'mesa-crew';
const meshes = new WeakMap<ArrayBuffer, ReturnType<typeof upload>>();

function upload(gl: WebGL2RenderingContext, data: ArrayBuffer) {
  const [, vertices, count, joints, frames, rate] = new Uint16Array(data, 0, 6);
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 12, vertices * 14), gl.STATIC_DRAW);
  const attributes = (index: number, size: number, type: number, norm: boolean, offset: number) => {
    gl.vertexAttribPointer(index, size, type, norm, 14, offset);
    gl.enableVertexAttribArray(index);
  };
  attributes(0, 3, gl.SHORT, false, 0);
  attributes(1, 3, gl.BYTE, true, 6);
  attributes(2, 1, gl.UNSIGNED_BYTE, false, 9);
  attributes(5, 3, gl.UNSIGNED_BYTE, true, 10);
  const index = 12 + vertices * 14;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data, index, count), gl.STATIC_DRAW);
  const keys = new Int16Array(data, index + count * 2);
  const pose = new Float32Array(joints * 16);
  for (let j = 0; j < joints; j++) pose[16 * j + 15] = 1;
  return { vao, count, frames, rate, keys, pose, stride: joints * 12 };
}

export function drawPilot(gl: WebGL2RenderingContext, uniform: WebGLUniformLocation, data: ArrayBuffer, time: number) {
  let mesh = meshes.get(data);
  if (!mesh || !gl.isVertexArray(mesh.vao)) {
    mesh = upload(gl, data);
    meshes.set(data, mesh);
  }
  const { vao, count, frames, rate, keys, pose, stride } = mesh;
  const frame = time * rate % frames;
  const a = Math.floor(frame) * stride, b = (a + stride) % keys.length, t = frame % 1;
  for (let i = 0; i < stride; i++) {
    pose[i + Math.floor(i / 3)] = (keys[a + i] * (1 - t) + keys[b + i] * t) / 4096;
  }
  gl.bindVertexArray(vao);
  gl.uniformMatrix4fv(uniform, false, pose);
  gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
}
