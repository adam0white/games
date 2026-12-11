import { theatre } from './theatre.js';

// The paper layers have already been projected and convolved with the
// aperture. Both their shadows and the weave must now bend together.
const paper = theatre(true);
let gl, target, scene, program, texture, vertices, time, air;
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
      float fold = 26.0 * uv.x + 4.0 * uv.y - time * 2.0;
      float wave = sin(fold) + 0.32 * sin(2.0 * fold + uv.y * 8.0 + time);
      float pull = air * sin(uv.y * 3.14159);
      vec2 point = uv + pull * vec2(0.0027 * wave, 0.0018 * cos(fold + uv.y));
      vec3 rgb = texture2D(screen, point).rgb;
      gl_FragColor = vec4(rgb * (1.0 + pull * (0.068 * cos(fold) + 0.021 * wave)), 1.);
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
}
export function resize() {
  paper.resize(target.clientWidth, target.clientHeight);
  target.width = scene.width;
  target.height = scene.height;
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
}
export function dispose() {
  paper.dispose();
  if (gl) {
    if (texture) gl.deleteTexture(texture);
    if (vertices) gl.deleteBuffer(vertices);
    if (program) gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  target = scene = gl = texture = vertices = program = null;
}
