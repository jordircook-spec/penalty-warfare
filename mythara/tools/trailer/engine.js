/** A small camera for the game's own pictures. Each is stood back up into three dimensions from how far away its points are,
 *  relit from the way they face, and filmed with a moving camera, sparks, haze, glow and a lens that is not quite perfect. */
const V = `#version 300 es
precision highp float;
uniform sampler2D uZ; uniform ivec2 uGrid; uniform vec2 uTan; uniform vec2 uNF; uniform mat4 uModel, uCam; uniform float uFlat, uMid;
out vec2 vUv; out vec3 vP; out float vZ; out vec3 vW;
float dist(vec2 uv) { ivec2 s = textureSize(uZ, 0); vec4 t = texelFetch(uZ, ivec2(clamp(uv, 0., 1.) * vec2(s - 1) + .5), 0); return uNF.x + (t.r * 65280. + t.g * 255.) / 65535. * (uNF.y - uNF.x); }
void main() {
  int q = gl_VertexID / 6, k = gl_VertexID % 6;
  ivec2 c = ivec2(q % uGrid.x, q / uGrid.x) + ivec2(k == 1 || k == 2 || k == 4 ? 1 : 0, k == 2 || k == 4 || k == 5 ? 1 : 0);
  vec2 uv = vec2(c) / vec2(uGrid); if (uFlat <= 0.) uv = uv * 1.4 - .2; // the picture goes on past its own edges, so a camera that leans never sees where it stops
  float z = dist(uv);
  if (uFlat <= 0.) { // a nearer thing claims the whole cell at its edge, and the fragments then find its true outline
    vec2 g = 1. / vec2(uGrid); float m = z;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) m = min(m, dist(uv + vec2(x, y) * g));
    if (m < z * .93) z = m;
  }
  vZ = z;
  vec2 p = vec2(uv.x * 2. - 1., 1. - uv.y * 2.) * uTan;
  vec3 P = uFlat > 0. ? vec3(p * uMid, (uMid - z) * uFlat) : vec3(p * z, -z);
  vUv = uv; vP = P; vec4 w = uModel * vec4(P, 1.); vW = w.xyz; gl_Position = uCam * w;
}`
const F = `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vP; in float vZ; in vec3 vW; out vec4 o;
uniform sampler2D uC, uZ, uN; uniform vec2 uNF; uniform float uCut, uFig, uAlpha, uGlow, uRim, uSat, uDark; uniform vec3 uTint, uAdd, uRimC, uGlowC;
uniform vec4 uL[4]; uniform vec3 uLC[4]; uniform vec4 uFog; uniform float uFogAt; uniform mat3 uTurn; uniform vec3 uEye; uniform vec4 uOnly;
float dist(vec2 uv) { ivec2 s = textureSize(uZ, 0); vec4 t = texelFetch(uZ, ivec2(clamp(uv, 0., 1.) * vec2(s - 1) + .5), 0); return uNF.x + (t.r * 65280. + t.g * 255.) / 65535. * (uNF.y - uNF.x); }
void main() {
  vec4 c = texture(uC, vUv);
  if (uCut > 0.) { float t = dist(vUv); if (t > vZ * (1. + uCut) || t < vZ * (1. - uCut * 1.6)) discard; }
  vec4 nn = texture(uN, vUv); vec3 n = nn.rgb * 2. - 1.; float has = step(.3, length(n));
  if (uFig > 0.) { c.a *= smoothstep(.3, .75, length(n)); if (c.a < .01) discard; } else c.a = 1.;
  n = uTurn * n;
  vec3 b = c.rgb * c.rgb; float g = dot(b, vec3(.3, .6, .1)); b = mix(vec3(g), b, uSat);
  vec3 l = uTint;
  for (int i = 0; i < 4; i++) { vec3 d = uL[i].xyz - vW; float r = length(d); l += uLC[i] * mix(.6, max(dot(n, d / r) * .8 + .2, 0.), has) / (1. + r * r / (uL[i].w * uL[i].w)); }
  vec3 x = b * l + uAdd * b;
  float e = nn.a; 
  float ge = smoothstep(.05, .6, e); vec3 hot = max(mix(vec3(g), c.rgb * c.rgb, 1.7), 0.); if (uOnly.w > 0.) hot *= smoothstep(uOnly.w, uOnly.w * .8, length(vW.xy - uOnly.xy));
  x = mix(x, hot * uGlowC * uGlow, ge * step(.001, uGlow));
  if (uRim > 0.) { float f = pow(1. - clamp(dot(n, normalize(uEye - vW)), 0., 1.), 2.5) * has; x += uRimC * uRim * f * c.a; }
  x *= 1. - uDark * (1. - ge * step(.001, uGlow));
  float f = 1. - exp(-max(0., length(uEye - vW) - uFogAt) * uFog.a); x = mix(x, uFog.rgb, uFig > 0. ? f * .6 : f);
  o = vec4(x * uAlpha * c.a, uAlpha * c.a);
}`
const PV = `#version 300 es
precision highp float;
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat4 uCam; uniform float uH; out vec4 vC;
void main() { gl_Position = uCam * vec4(aP.xyz, 1.); gl_PointSize = clamp(aP.w * uH / max(gl_Position.w, .05), 1., 260.); vC = aC; }`
const PF = `#version 300 es
precision highp float; in vec4 vC; out vec4 o;
void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); float a = vC.a < 0. ? smoothstep(1., 0., r) * .5 : exp(-r * r * 5.) + smoothstep(.22, .0, r) * 1.5; if (r > 1.) discard; o = vec4(vC.rgb * a * abs(vC.a), 0.); }`
const Q = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`
const DOWN = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; uniform float uCutoff; out vec4 o;
void main() { vec3 c = vec3(0.); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += texture(uT, uv + (vec2(x, y) * 2. - 1.) * uPx).rgb; c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(uCutoff, uCutoff + .7, l), 1.); }`
const BLUR = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; out vec4 o;
void main() { vec3 c = texture(uT, uv).rgb * .2; float w = .2; for (int i = 1; i < 7; i++) { float k = exp(-float(i * i) / 14.) * .2; c += (texture(uT, uv + uPx * float(i) * 1.5).rgb + texture(uT, uv - uPx * float(i) * 1.5).rgb) * k; w += 2. * k; } o = vec4(c / w, 1.); }`
const POST = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uT, uB; uniform vec2 uPx; uniform float uBloom, uAb, uVig, uGrain, uTime, uExp, uZoom, uFade, uWarp; uniform vec4 uFlash; uniform vec3 uGrade; out vec4 o;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 at(vec2 p) { return texture(uT, p).rgb; }
void main() {
  vec2 q = uv - .5, d = q * (1. + uWarp * dot(q, q)); vec2 p = d + .5;
  vec3 c;
  if (uZoom > 0.) { c = vec3(0.); for (int i = 0; i < 8; i++) c += at(.5 + d * (1. - uZoom * float(i) / 8.)); c /= 8.; }
  else {
    // soften stair-steps along edges
    vec3 m = at(p), a = at(p + vec2(uPx.x, 0.)), b = at(p - vec2(uPx.x, 0.)), e = at(p + vec2(0., uPx.y)), f = at(p - vec2(0., uPx.y));
    vec3 k = vec3(.3, .6, .1); float lm = dot(m, k), lo = min(min(dot(a, k), dot(b, k)), min(dot(e, k), dot(f, k))), hi = max(max(dot(a, k), dot(b, k)), max(dot(e, k), dot(f, k)));
    float w = clamp((hi - lo) / (max(hi, lm) + .05) - .25, 0., 1.); c = mix(m, (m * 2. + a + b + e + f) / 6., w);
  }
  float s = uAb * dot(q, q) * 4.; if (s > .0001) { c.r = at(p + q * s).r; c.b = at(p - q * s).b; }
  c += texture(uB, p).rgb * uBloom;
  c *= uExp * uGrade; c *= mix(1., smoothstep(1.05, .25, length(q * vec2(1., 1.) * 1.15)), uVig);
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = sqrt(clamp(c, 0., 1.));
  c += (h(uv * vec2(917., 631.) + fract(uTime * 7.13)) - .5) * uGrain; c = mix(c, uFlash.rgb, uFlash.a); o = vec4(c * uFade, 1.);
}`

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s } return o }
export const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])
export const size = (s) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1])
export const spin = (a, ax) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array(ax === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : ax === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }
export const chain = (...m) => m.reduce(mul)

export class Film {
  constructor(canvas, base, kind) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' })
    gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float')
    gl.getExtension('OES_texture_float_linear')
    this.base = base; this.kind = kind; this.W = canvas.width; this.H = canvas.height; this.t = 0; this.pics = {}
    this.p = { mesh: this.prog(V, F), dots: this.prog(PV, PF), down: this.prog(Q, DOWN), blur: this.prog(Q, BLUR), post: this.prog(Q, POST) }
    this.none = gl.createVertexArray()
    this.main = this.target(this.W, this.H, true); this.b1 = this.target(this.W >> 2, this.H >> 2); this.b2 = this.target(this.W >> 2, this.H >> 2)
    this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf)
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null)
  }
  prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x) } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n) } return { p, u } }
  target(w, h, deep) { const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); this.how(gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (deep) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r) } return { t, f, w, h } }
  how(f) { const gl = this.gl; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v) }
  async tex(url, near) { const gl = this.gl, r = await fetch(url); if (!r.ok) return null; const i = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); this.how(near ? gl.NEAREST : gl.LINEAR); return t }
  /** loads a picture and everything known about it. kind/name, or just a scene's name */
  async load(k) { if (this.pics[k]) return; const f = k.includes('/') ? k : `${this.kind}/${k}`, b = `${this.base}/${f}`, m = await (await fetch(`${b}.json`)).json(); const scene = /^(wide|tall)\//.test(f); const [c, z, n, bc, bz] = await Promise.all([this.tex(`${b}.png`), this.tex(`${b}.z.png`, 1), this.tex(`${b}.n.png`), scene ? this.tex(`${b}.back.jpg`) : null, scene ? this.tex(`${b}.back.z.png`, 1) : null]); const big = Math.max(m.w, m.h), k2 = Math.tan(m.fov / 2); this.pics[k] = { ...m, c, z, n, bc, bz, scene, tan: [k2 * m.w / big, k2 * m.h / big] } }

  begin(cam = {}) {
    const gl = this.gl, { x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, zoom = 1, near = .05, far = 400 } = cam, a = this.W / this.H
    // the view is matched to the picture's own, with a little spare all round so the edges stay out of shot
    const p = cam.tan ?? [Math.tan(.5), Math.tan(.5) / a], tx = p[0] / zoom, ty = p[1] / zoom
    const s = Math.min(1, (tx / ty) / a), fx = tx / ty > a ? ty * a : tx, fy = tx / ty > a ? ty : tx / a; void s
    const pr = new Float32Array([1 / fx, 0, 0, 0, 0, 1 / fy, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0])
    this.eye = [x, y, z]; this.cam = chain(pr, spin(-roll, 'z'), spin(-pitch, 'x'), spin(-yaw, 'y'), move(-x, -y, -z)); this.fy = fy
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.main.f); gl.viewport(0, 0, this.W, this.H); gl.clearColor(...(cam.clear ?? [0, 0, 0]), 1); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }
  tanOf(k) { return this.pics[k].tan }
  mesh(k, o = {}) {
    const gl = this.gl, m = this.pics[k], { p, u } = this.p.mesh
    if (!m) throw new Error(`no picture ${k}`)
    gl.useProgram(p); gl.bindVertexArray(this.none); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const model = o.model ?? move(0, 0, 0), grid = o.grid ?? (m.scene ? [Math.round(m.w / 3.4), Math.round(m.h / 3.4)] : [140, 140])
    gl.uniform2i(u.uGrid, ...grid); gl.uniform2fv(u.uTan, m.tan); gl.uniform2f(u.uNF, m.near, m.far); gl.uniformMatrix4fv(u.uModel, false, model); gl.uniformMatrix4fv(u.uCam, false, this.cam)
    gl.uniform1f(u.uFlat, m.scene ? 0 : o.deep ?? 1); gl.uniform1f(u.uMid, (m.near + m.far) / 2); gl.uniform1f(u.uFig, m.scene ? 0 : 1); gl.uniform1f(u.uAlpha, o.alpha ?? 1)
    gl.uniform1f(u.uGlow, o.glow ?? 0); gl.uniform3fv(u.uGlowC, o.glowC ?? [1, 1, 1]); gl.uniform1f(u.uRim, o.rim ?? 0); gl.uniform3fv(u.uRimC, o.rimC ?? [1, 1, 1]); gl.uniform1f(u.uSat, o.sat ?? 1); gl.uniform1f(u.uDark, o.dark ?? 0); gl.uniform4fv(u.uOnly, o.only ?? [0, 0, 0, 0])
    gl.uniform3fv(u.uTint, o.tint ?? [1, 1, 1]); gl.uniform3fv(u.uAdd, o.add ?? [0, 0, 0]); gl.uniform4fv(u.uFog, o.fog ?? [0, 0, 0, 0]); gl.uniform1f(u.uFogAt, o.fogAt ?? 0); gl.uniform3fv(u.uEye, this.eye)
    const s = Math.hypot(model[0], model[1], model[2]); gl.uniformMatrix3fv(u.uTurn, false, [model[0], model[1], model[2], model[4], model[5], model[6], model[8], model[9], model[10]].map((x) => x / s))
    const L = o.lamps ?? []; gl.uniform4fv(u.uL, Array.from({ length: 4 }, (_, i) => L[i] ? [...L[i].at, L[i].r ?? 4] : [0, 0, 0, 1]).flat()); gl.uniform3fv(u.uLC, Array.from({ length: 4 }, (_, i) => L[i] ? L[i].c : [0, 0, 0]).flat())
    gl.uniform1i(u.uC, 0); gl.uniform1i(u.uZ, 1); gl.uniform1i(u.uN, 2)
    const go = (c, z, cut) => { [c, z, m.n].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t) }); gl.uniform1f(u.uCut, cut); gl.drawArrays(gl.TRIANGLES, 0, grid[0] * grid[1] * 6) }
    if (m.scene) { go(m.bc, m.bz, 0); go(m.c, m.z, .06) } else { if (o.ghost) gl.depthMask(false); go(m.c, m.z, 0); gl.depthMask(true) }
  }
  /** list of [x, y, z, size, r, g, b, strength]; a strength below nought is a soft puff */
  dots(list, through) {
    const gl = this.gl, { p, u } = this.p.dots
    if (!list.length) return
    gl.useProgram(p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.DYNAMIC_DRAW)
    if (through) gl.disable(gl.DEPTH_TEST); else gl.enable(gl.DEPTH_TEST)
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.uniformMatrix4fv(u.uCam, false, this.cam); gl.uniform1f(u.uH, this.H / this.fy); gl.drawArrays(gl.POINTS, 0, list.length); gl.depthMask(true)
  }
  end(o = {}) {
    const gl = this.gl; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.none)
    const pass = (P, from, to, set) => { gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : this.W, to ? to.h : this.H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform1i(P.u.uT, 0); set(P.u); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    pass(this.p.down, this.main, this.b1, (u) => { gl.uniform2f(u.uPx, 1 / this.W, 1 / this.H); gl.uniform1f(u.uCutoff, o.cutoff ?? .55) })
    pass(this.p.blur, this.b1, this.b2, (u) => gl.uniform2f(u.uPx, 1 / this.b1.w, 0)); pass(this.p.blur, this.b2, this.b1, (u) => gl.uniform2f(u.uPx, 0, 1 / this.b1.h))
    pass(this.p.blur, this.b1, this.b2, (u) => gl.uniform2f(u.uPx, 2.6 / this.b1.w, 0)); pass(this.p.blur, this.b2, this.b1, (u) => gl.uniform2f(u.uPx, 0, 2.6 / this.b1.h))
    pass(this.p.post, this.main, null, (u) => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b1.t); gl.uniform1i(u.uB, 1); gl.uniform2f(u.uPx, 1 / this.W, 1 / this.H); gl.uniform1f(u.uBloom, o.bloom ?? .7); gl.uniform1f(u.uAb, o.ab ?? .004); gl.uniform1f(u.uVig, o.vig ?? .8); gl.uniform1f(u.uGrain, o.grain ?? .045); gl.uniform1f(u.uTime, this.t); gl.uniform1f(u.uExp, o.exp ?? 1); gl.uniform1f(u.uZoom, o.zoom ?? 0); gl.uniform1f(u.uFade, o.fade ?? 1); gl.uniform1f(u.uWarp, o.warp ?? 0); gl.uniform4fv(u.uFlash, o.flash ?? [1, 1, 1, 0]); gl.uniform3fv(u.uGrade, o.grade ?? [1, 1, 1]) })
  }
}
