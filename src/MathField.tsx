import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'

const vertexSource = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = gl_VertexID == 0 ? vec2(-1.0, -1.0) : (gl_VertexID == 1 ? vec2(3.0, -1.0) : vec2(-1.0, 3.0));
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`

const initSource = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform float uAspect;
float blob(vec2 p, vec2 c, vec2 shape, float strength) {
  vec2 d = (p - c) * shape;
  return strength * exp(-dot(d, d));
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float rho = 0.055;
  rho += blob(p, vec2(-uAspect * 0.24, 0.10), vec2(4.2, 5.2), 0.48);
  rho += blob(p, vec2(uAspect * 0.23, -0.08), vec2(3.7, 4.8), 0.45);
  rho += blob(p, vec2(-uAspect * 0.40, -0.28), vec2(4.6, 5.0), 0.34);
  rho += blob(p, vec2(uAspect * 0.38, 0.30), vec2(4.0, 5.5), 0.32);
  rho += blob(p, vec2(uAspect * 0.02, 0.40), vec2(5.5, 7.0), 0.28);
  rho += 0.014 * sin(p.x * 17.0 + sin(p.y * 9.0)) * cos(p.y * 21.0 - p.x * 4.0);
  float voidAtCenter = exp(-dot(p * vec2(0.75, 1.2), p * vec2(0.75, 1.2)) * 8.0);
  rho *= 1.0 - 0.64 * voidAtCenter;
  outColor = vec4(clamp(rho, 0.015, 0.82), 0.0, 0.0, 1.0);
}`

const stepSource = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uDensity;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uDt;
uniform vec2 uMouse;
uniform float uMouseStrength;
float pressure(float rho) {
  float ratio = max(rho * 2.0, 0.0);
  float activation = 1.0 / (1.0 + exp(clamp(-40.0 * (rho - 0.5), -20.0, 20.0)));
  return 0.00065 * ratio * ratio * ratio * activation;
}
vec2 gradPhi(vec2 p) {
  vec2 ea = vec2(-uAspect * 0.44, 0.36);
  vec2 eb = vec2(uAspect * 0.44, -0.34);
  vec2 a = p - ea;
  vec2 b = p - eb;
  vec2 g = 0.018 * a / max(dot(a, a), 0.035) + 0.015 * b / max(dot(b, b), 0.035);
  vec2 m = p - uMouse;
  float r2 = dot(m, m);
  return g + uMouseStrength * m / (r2 + 0.008) * exp(-r2 * 3.2);
}
vec2 velocity(vec2 p, float rho) {
  return -gradPhi(p) * pow(max(1.0 - rho, 0.0), 2.0);
}
void main() {
  vec2 h = vec2(uTexel.x * uAspect, uTexel.y);
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float c = texture(uDensity, vUv).r;
  float l = texture(uDensity, vUv - vec2(uTexel.x, 0.0)).r;
  float r = texture(uDensity, vUv + vec2(uTexel.x, 0.0)).r;
  float d = texture(uDensity, vUv - vec2(0.0, uTexel.y)).r;
  float u = texture(uDensity, vUv + vec2(0.0, uTexel.y)).r;
  vec2 pl = p - vec2(h.x, 0.0), pr = p + vec2(h.x, 0.0);
  vec2 pd = p - vec2(0.0, h.y), pu = p + vec2(0.0, h.y);
  float rl = 0.5 * (l + c), rr = 0.5 * (c + r);
  float rd = 0.5 * (d + c), ru = 0.5 * (c + u);
  float fxr = rr * velocity(0.5 * (p + pr), rr).x - rr * (pressure(r) - pressure(c)) / h.x;
  float fxl = rl * velocity(0.5 * (pl + p), rl).x - rl * (pressure(c) - pressure(l)) / h.x;
  float fyu = ru * velocity(0.5 * (p + pu), ru).y - ru * (pressure(u) - pressure(c)) / h.y;
  float fyd = rd * velocity(0.5 * (pd + p), rd).y - rd * (pressure(c) - pressure(d)) / h.y;
  float divFlux = (fxr - fxl) / h.x + (fyu - fyd) / h.y;
  float lapRho = (l + r - 2.0 * c) / (h.x * h.x) + (d + u - 2.0 * c) / (h.y * h.y);
  float next = c + uDt * (-divFlux + 0.0015 * lapRho);
  vec2 ea = vec2(-uAspect * 0.44, 0.36), eb = vec2(uAspect * 0.44, -0.34);
  float exitSink = exp(-dot(p - ea, p - ea) * 90.0) + exp(-dot(p - eb, p - eb) * 90.0);
  next *= 1.0 - min(uDt * 0.22 * exitSink, 0.02);
  outColor = vec4(clamp(next, 0.0, 0.92), 0.0, 0.0, 1.0);
}`

const displaySource = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uDensity;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uTime;
uniform vec2 uMouse;
uniform float uMouseStrength;
uniform float uArrival;
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 gradPhi(vec2 p) {
  vec2 ea = vec2(-uAspect * 0.44, 0.36), eb = vec2(uAspect * 0.44, -0.34);
  vec2 a = p - ea, b = p - eb;
  vec2 g = 0.018 * a / max(dot(a, a), 0.035) + 0.015 * b / max(dot(b, b), 0.035);
  vec2 m = p - uMouse;
  float r2 = dot(m, m);
  return g + uMouseStrength * m / (r2 + 0.008) * exp(-r2 * 3.2);
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float rho = texture(uDensity, vUv).r;
  float l = texture(uDensity, vUv - vec2(uTexel.x, 0.0)).r;
  float r = texture(uDensity, vUv + vec2(uTexel.x, 0.0)).r;
  float d = texture(uDensity, vUv - vec2(0.0, uTexel.y)).r;
  float u = texture(uDensity, vUv + vec2(0.0, uTexel.y)).r;
  float rhoGradient = length(vec2(r - l, u - d));
  vec2 streamline = vUv;
  for (int i = 0; i < 5; i++) {
    float localRho = texture(uDensity, streamline).r;
    vec2 localP = (streamline - 0.5) * vec2(uAspect, 1.0);
    vec2 flow = -gradPhi(localP) * pow(max(1.0 - localRho, 0.0), 2.0);
    streamline -= flow / (length(flow) + 0.002) * 0.013 / vec2(uAspect, 1.0);
  }
  float phase = streamline.y * 67.0 + streamline.x * 4.5 + sin(streamline.x * 7.0 + uTime * 0.00022) * 1.3;
  float flowLine = 1.0 - smoothstep(0.0, 0.10, abs(sin(phase)));
  float contourDist = abs(fract(rho * 19.0 + 0.5) - 0.5);
  float contourWidth = max(0.013, fwidth(rho * 19.0) * 0.68);
  float contour = 1.0 - smoothstep(contourWidth, contourWidth * 2.3, contourDist);
  float pressureBand = smoothstep(0.42, 0.68, rho);
  vec2 grid = abs(fract(vUv * vec2(uAspect * 13.0, 10.0) - 0.5) - 0.5);
  float gridLine = 1.0 - smoothstep(0.006, 0.015, min(grid.x / uAspect, grid.y));

  vec2 cells = vec2(46.0, 29.0);
  vec2 cell = floor(vUv * cells), localCell = fract(vUv * cells);
  vec2 seed = vec2(hash21(cell), hash21(cell + 17.31));
  vec2 particleFlow = -gradPhi((cell / cells - 0.5) * vec2(uAspect, 1.0));
  vec2 particlePosition = fract(0.5 + (seed - 0.5) * 0.72 + particleFlow * uTime * 0.00012 + 0.5);
  float particle = 1.0 - smoothstep(0.025, 0.075, length(localCell - particlePosition));

  vec2 ea = vec2(-uAspect * 0.44, 0.36), eb = vec2(uAspect * 0.44, -0.34);
  float exitDistance = min(length(p - ea), length(p - eb));
  vec2 localVelocity = -gradPhi(p) * pow(max(1.0 - rho, 0.0), 2.0);
  float disturbance = clamp(uMouseStrength * exp(-dot(p - uMouse, p - uMouse) * 8.0) * 8.0, 0.0, 1.0);
  float coordination = 0.08 * (1.0 - disturbance) * pow(max(1.0 - rho, 0.0), 2.0);
  float congestionExcess = max(rho - 0.5, 0.0);
  float risk = 0.22 * rho + 0.014 / (exitDistance + 0.06) + 0.012 / (length(localVelocity) + 0.04)
    + 0.18 * pow(congestionExcess / 0.5, 2.0) - coordination;
  float riskField = smoothstep(0.34, 0.82, risk);
  float singularity = exp(-abs(length(p - ea) - 0.027) * 170.0) + exp(-abs(length(p - eb) - 0.027) * 170.0);
  float halos = exp(-length(p - ea) * 5.0) + exp(-length(p - eb) * 5.0);
  float centerFocus = smoothstep(0.16, 0.62, length(p * vec2(0.9, 1.5)));
  float edgeFalloff = 1.0 - smoothstep(0.67, 1.28, length(p * vec2(0.78, 1.38)));
  float focus = centerFocus * edgeFalloff;
  float livingDensity = rho * 0.11 + rhoGradient * 0.55;
  vec3 color = vec3(0.004, 0.008, 0.015);
  color += vec3(0.065, 0.15, 0.23) * livingDensity;
  color += vec3(0.13, 0.36, 0.50) * contour * (0.27 + rho * 0.48);
  color += vec3(0.09, 0.27, 0.37) * flowLine * (0.18 + rho * 0.34);
  color += vec3(0.08, 0.16, 0.29) * pressureBand * 0.19;
  color += vec3(0.055, 0.13, 0.27) * riskField * (0.17 + contour * 0.3);
  color += vec3(0.07, 0.19, 0.30) * gridLine * 0.038;
  color += vec3(0.34, 0.62, 0.78) * particle * (0.28 + rho * 0.28);
  color += vec3(0.22, 0.46, 0.64) * (singularity * 0.48 + halos * 0.16) * 0.27;
  color += vec3(0.035, 0.06, 0.085) * uArrival * (0.2 + livingDensity);
  color *= focus;
  float alpha = clamp((livingDensity * 2.8 + contour * rho * 0.38 + flowLine * 0.13 + particle * 0.28 + singularity * 0.18 + riskField * 0.1) * focus, 0.0, 0.58);
  outColor = vec4(color, alpha);
}`

function makeProgram(gl: WebGL2RenderingContext, fragmentSource: string) {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('Unable to allocate shader.')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) ?? 'Shader compilation failed.'
      gl.deleteShader(shader)
      throw new Error(message)
    }
    return shader
  }
  const vertex = compile(gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  if (!program) throw new Error('Unable to allocate shader program.')
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) ?? 'Shader linking failed.'
    gl.deleteProgram(program)
    throw new Error(message)
  }
  return program
}

type Fragment = { text: string; left: number; top: number; key: number }
type Particle = { x: number; y: number; vx: number; vy: number; life: number; radius: number }

const equationSequences = [
  ['∇²ϕ = 0', '−∇ϕ', 'v[ρ] ∝ (1 − ρ/ρmax)²'],
  ['∂ₜρ + ∇·(ρv)', 'D∇²ρ', '−∇·(ρ∇P(ρ))'],
  ['P(ρ) ∝ ρ³', 'S(ρ) = 1/(1 + e^(−a(ρ−ρcrit)))', 'ρ → ρmax'],
  ['R(x,t)', 'ρ/ρmax', '1/(|v| + ε)'],
  ['c(x,t)', 'G/Nlocal', '(1 − ρ/ρmax)ᵐ'],
]

export default function MathField({ completed }: { completed: boolean }) {
  const fieldRef = useRef<HTMLCanvasElement>(null)
  const burstRef = useRef<HTMLCanvasElement>(null)
  const completedRef = useRef(completed)
  const [fragment, setFragment] = useState<Fragment | null>(null)
  const generation = useRef(0)

  useEffect(() => { completedRef.current = completed }, [completed])

  useEffect(() => {
    let active = true
    let timer = 0
    const showSequence = () => {
      if (!active) return
      const positions = window.innerWidth <= 700
        ? [
          { left: 7 + Math.random() * 4, top: 19 + Math.random() * 8 },
          { left: 51 + Math.random() * 3, top: 28 + Math.random() * 6 },
          { left: 7 + Math.random() * 4, top: 68 + Math.random() * 6 },
          { left: 51 + Math.random() * 3, top: 76 + Math.random() * 5 },
        ]
        : [
          { left: 7 + Math.random() * 10, top: 23 + Math.random() * 17 },
          { left: 72 + Math.random() * 7, top: 26 + Math.random() * 16 },
          { left: 7 + Math.random() * 13, top: 67 + Math.random() * 8 },
          { left: 69 + Math.random() * 7, top: 66 + Math.random() * 9 },
        ]
      const position = positions[Math.floor(Math.random() * positions.length)]
      const sequence = equationSequences[Math.floor(Math.random() * equationSequences.length)]
      let step = 0
      const revealNext = () => {
        if (!active || step >= sequence.length) {
          setFragment(null)
          timer = window.setTimeout(showSequence, 10000 + Math.random() * 9000)
          return
        }
        setFragment({ text: sequence[step], ...position, key: ++generation.current })
        step += 1
        timer = window.setTimeout(revealNext, 2400 + Math.random() * 900)
      }
      revealNext()
    }
    timer = window.setTimeout(showSequence, 2500 + Math.random() * 2500)
    return () => { active = false; window.clearTimeout(timer) }
  }, [])

  useEffect(() => {
    const canvas = fieldRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power', premultipliedAlpha: false })
    if (!gl) return

    let initProgram: WebGLProgram
    let stepProgram: WebGLProgram
    let displayProgram: WebGLProgram
    try {
      initProgram = makeProgram(gl, initSource)
      stepProgram = makeProgram(gl, stepSource)
      displayProgram = makeProgram(gl, displaySource)
    } catch (error) {
      console.error('Mathematical field shader setup failed:', error)
      return
    }

    let textures: WebGLTexture[] = []
    let framebuffers: WebGLFramebuffer[] = []
    let readIndex = 0
    let frame = 0
    let previousFrame = 0
    let elapsed = 0
    let width = 0
    let height = 0
    let aspect = 1
    let simWidth = 0
    let simHeight = 0
    const floatDensity = Boolean(gl.getExtension('EXT_color_buffer_float')) && Boolean(gl.getExtension('OES_texture_float_linear'))
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mouse = { x: 0, y: 0, strength: 0, targetX: 0, targetY: 0, targetStrength: 0 }

    const onPointerMove = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      mouse.targetX = (event.clientX / Math.max(1, bounds.width) - 0.5) * aspect
      mouse.targetY = 0.5 - event.clientY / Math.max(1, bounds.height)
      mouse.targetStrength = 0.28
    }
    const onPointerLeave = () => { mouse.targetStrength = 0 }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('blur', onPointerLeave)
    document.addEventListener('pointerleave', onPointerLeave)

    const uniform = (program: WebGLProgram, name: string, value: number | number[]) => {
      const location = gl.getUniformLocation(program, name)
      if (location === null) return
      if (Array.isArray(value)) gl.uniform2f(location, value[0], value[1])
      else gl.uniform1f(location, value)
    }

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      width = bounds.width
      height = bounds.height
      aspect = width / Math.max(1, height)
      const scale = Math.min(1.05, 1320 / Math.max(1, width), 900 / Math.max(1, height), window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      simHeight = Math.min(240, Math.max(128, Math.round(height * 0.27)))
      simWidth = Math.min(480, Math.max(192, Math.round(simHeight * aspect)))
      gl.viewport(0, 0, canvas.width, canvas.height)
      textures.forEach((texture) => gl.deleteTexture(texture))
      framebuffers.forEach((buffer) => gl.deleteFramebuffer(buffer))
      textures = []
      framebuffers = []
      for (let index = 0; index < 2; index++) {
        const texture = gl.createTexture()
        const buffer = gl.createFramebuffer()
        if (!texture || !buffer) throw new Error('Unable to allocate density field.')
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D, 0, floatDensity ? gl.RGBA16F : gl.RGBA8, simWidth, simHeight, 0, gl.RGBA, floatDensity ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null)
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Density framebuffer is incomplete.')
        textures.push(texture)
        framebuffers.push(buffer)
      }
      gl.useProgram(initProgram)
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[0])
      gl.viewport(0, 0, simWidth, simHeight)
      uniform(initProgram, 'uAspect', aspect)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[1])
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      readIndex = 0
    }

    try { resize() } catch (error) {
      console.error('Mathematical field setup failed:', error)
      return
    }
    gl.disable(gl.BLEND)

    const render = (timestamp: number) => {
      const delta = previousFrame === 0 ? 16.67 : Math.min(timestamp - previousFrame, 33)
      previousFrame = timestamp
      elapsed += delta
      const smoothing = 1 - Math.exp(-delta * 0.004)
      mouse.x += (mouse.targetX - mouse.x) * smoothing
      mouse.y += (mouse.targetY - mouse.y) * smoothing
      mouse.strength += (mouse.targetStrength - mouse.strength) * smoothing
      if (!reducedMotion) {
        const writeIndex = 1 - readIndex
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[writeIndex])
        gl.viewport(0, 0, simWidth, simHeight)
        gl.useProgram(stepProgram)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, textures[readIndex])
        gl.uniform1i(gl.getUniformLocation(stepProgram, 'uDensity'), 0)
        uniform(stepProgram, 'uTexel', [1 / simWidth, 1 / simHeight])
        uniform(stepProgram, 'uAspect', aspect)
        const cellX = aspect / simWidth
        const cellY = 1 / simHeight
        const stableStep = 0.38 / (0.001 * (1 / (cellX * cellX) + 1 / (cellY * cellY)))
        uniform(stepProgram, 'uDt', Math.min(delta * 0.0002, stableStep))
        uniform(stepProgram, 'uMouse', [mouse.x, mouse.y])
        uniform(stepProgram, 'uMouseStrength', mouse.strength)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        readIndex = writeIndex
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(displayProgram)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, textures[readIndex])
      gl.uniform1i(gl.getUniformLocation(displayProgram, 'uDensity'), 0)
      uniform(displayProgram, 'uTexel', [1 / simWidth, 1 / simHeight])
      uniform(displayProgram, 'uAspect', aspect)
      uniform(displayProgram, 'uTime', elapsed)
      uniform(displayProgram, 'uMouse', [mouse.x, mouse.y])
      uniform(displayProgram, 'uMouseStrength', mouse.strength)
      uniform(displayProgram, 'uArrival', completedRef.current ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!reducedMotion) frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    const resizeObserver = new ResizeObserver(() => {
      try { resize(); previousFrame = 0; if (reducedMotion) render(performance.now()) }
      catch (error) { console.error('Mathematical field resize failed:', error) }
    })
    resizeObserver.observe(canvas)

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('blur', onPointerLeave)
      document.removeEventListener('pointerleave', onPointerLeave)
      textures.forEach((texture) => gl.deleteTexture(texture))
      framebuffers.forEach((buffer) => gl.deleteFramebuffer(buffer))
      gl.deleteProgram(initProgram)
      gl.deleteProgram(stepProgram)
      gl.deleteProgram(displayProgram)
    }
  }, [])

  useEffect(() => {
    const canvas = burstRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context || !completed) return
    const ratio = Math.min(window.devicePixelRatio || 1, 1.25)
    const width = window.innerWidth, height = window.innerHeight
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    const particles: Particle[] = Array.from({ length: 130 }, () => {
      const angle = Math.random() * Math.PI * 2, speed = 0.35 + Math.random() * 2.8
      return { x: width / 2, y: height / 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.7 + Math.random() * 0.9, radius: Math.random() * 1.5 + 0.4 }
    })
    let frame = 0
    const draw = () => {
      context.clearRect(0, 0, width, height)
      let alive = false
      for (const particle of particles) {
        if (particle.life <= 0) continue
        alive = true
        particle.x += particle.vx; particle.y += particle.vy
        particle.vx *= 0.993; particle.vy *= 0.993; particle.life -= 0.008
        context.beginPath()
        context.fillStyle = `rgba(130, 178, 210, ${Math.max(0, particle.life * 0.52)})`
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2)
        context.fill()
      }
      if (alive) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [completed])

  return (
    <div className="mathematical-universe" aria-hidden="true">
      <canvas className="math-field" ref={fieldRef} />
      <canvas className="arrival-burst" ref={burstRef} />
      <AnimatePresence mode="wait" initial={false}>
        {fragment && <motion.span key={fragment.key} className="equation-fragment" style={{ left: `${fragment.left}%`, top: `${fragment.top}%` }} initial={{ opacity: 0, y: 7, filter: 'blur(5px)', scale: 0.97 }} animate={{ opacity: 1, y: [7, 0, -3], filter: 'blur(0px)', scale: 1 }} exit={{ opacity: 0, y: -7, filter: 'blur(6px)', scale: 1.025 }} transition={{ opacity: { duration: 1.35, ease: 'easeOut' }, y: { duration: 3.2, ease: 'easeInOut' }, filter: { duration: 1.4 }, scale: { duration: 1.8, ease: 'easeOut' } }}>{fragment.text}</motion.span>}
      </AnimatePresence>
    </div>
  )
}