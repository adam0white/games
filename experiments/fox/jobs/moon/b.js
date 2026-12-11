import { theatre } from './theatre.js';

// The paper layers have already been projected and convolved with the
// aperture. Both their shadows and the weave must now bend together.
const paper = theatre(true);
let gl, target, scene, room, foreground, program, texture, vertices, time, air;
function shader(type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    throw Error();
  }
  gl.attachShader(program, s);
  gl.deleteShader(s);
}
export function init(canvas) {
  target = canvas;
  gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return false;
  program = gl.createProgram();
  shader(gl.VERTEX_SHADER, `
    attribute vec2 pos;
    varying mediump vec2 uv;
    void main() {
      uv = pos * vec2(0.5, -0.5) + 0.5;
      gl_Position = vec4(pos, 0., 1.);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying mediump vec2 uv;
    uniform sampler2D screen;
    uniform float time, air;
    void main() {
      // Fixed hems, bowed warp threads. Use the same displaced sample
      // for cloth, projected silhouettes and the chalk sewn onto it.
      float fold = 21.0 * uv.x + 3.8 * uv.y - time * 3.0;
      float fine = fold * 2.0 + 5.0 * uv.y + time;
      float wave = sin(fold) + 0.32 * sin(fine);
      float seams = smoothstep(0.07, 0.27, uv.y) * (1.0 - smoothstep(0.68, 0.86, uv.y));
      float pull = air * seams * sin(uv.x * 3.14159);
      vec2 point = uv + pull * vec2(0.0072 * wave, 0.0049 * cos(fold + uv.y));
      vec3 rgb = texture2D(screen, point).rgb;
      float slope = 0.135 * cos(fold) + 0.067 * cos(fine);
      gl_FragColor = vec4(rgb * (1.0 + pull * slope), 1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);
  vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'pos');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  time = gl.getUniformLocation(program, 'time');
  air = gl.getUniformLocation(program, 'air');
  texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  scene = document.createElement('canvas');
  paper.init(scene);
  // Everything on the room side stays in focus and still when the
  // cloth bows. Do not put the candle or the child through the shader.
  room = document.createElement('canvas');
  foreground = room.getContext('2d');
  if (!foreground) return false;
  room.style.pointerEvents = 'none';
  canvas.after(room);
}
export function resize() {
  paper.resize(target.clientWidth, target.clientHeight);
  target.width = room.width = scene.width;
  target.height = room.height = scene.height;
  gl.viewport(0, 0, target.width, target.height);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
}
export function draw(state, t) {
  if (gl.isContextLost()) return false;
  const breeze = paper.draw(state, t);
  gl.uniform1f(time, t % (Math.PI * 20));
  gl.uniform1f(air, breeze);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, scene);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  foreground.setTransform(1, 0, 0, 1, 0, 0);
  foreground.clearRect(0, 0, room.width, room.height);
  paper.foreground(foreground);
}
export function dispose() {
  paper.dispose();
  if (gl) {
    if (texture) gl.deleteTexture(texture);
    if (vertices) gl.deleteBuffer(vertices);
    if (program) gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  room?.remove();
  room = foreground = target = scene = gl = texture = vertices = program = null;
}
