import { useEffect, useRef } from 'react';

interface GradientBackdropProps {
  /** Smoothly activates the shader (0% GPU/rAF when false & faded out). */
  active: boolean;
  /** Optional ref holding live audio energy 0..1 (zero React re-renders). */
  energyRef?: React.MutableRefObject<number>;
  /** Six hex stops from dark edge -> rich mid -> pale highlight -> dark edge. */
  colors?: [string, string, string, string, string, string];
  /** Visual surface style: 'silk' (soft lit folds) or 'ribbon' (wide flowing band). */
  variant?: 'silk' | 'ribbon';
  /** Peak opacity when active (keep subtle so UI text stays ultra-legible). */
  opacity?: number;
  className?: string;
}

const DEFAULT_COLORS: [string, string, string, string, string, string] = [
  '#0B0B0D',
  '#24110B',
  '#8A2C12',
  '#E96C2F',
  '#F5B994',
  '#0B0B0D',
];

function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return [toLinear(r), toLinear(g), toLinear(b)];
}

const VERT_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Single-pass WebGL fragment shader with true OKLab blending, Silk/Ribbon shapes,
// faint static anti-banding grain, and live audio-energy modulation.
const FRAG_SRC = `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uEnergy;
uniform float uVariant; // 0.0 = silk, 1.0 = ribbon
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;
uniform vec3 uC5;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p = rot * p * 2.02;
    amp *= 0.46;
  }
  return v;
}

// Bjorn Ottosson OKLab conversion (linear sRGB <-> OKLab)
vec3 linearToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  float l_ = pow(max(l, 0.0), 1.0 / 3.0);
  float m_ = pow(max(m, 0.0), 1.0 / 3.0);
  float s_ = pow(max(s, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  );
}

vec3 oklabToLinear(vec3 c) {
  float l_ = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m_ = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s_ = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
   -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
   -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return clamp(mix(lo, hi, step(vec3(0.0031308), c)), 0.0, 1.0);
}

vec3 paletteOklab(float t) {
  t = clamp(t, 0.0, 1.0);
  float s = t * 5.0;
  vec3 a;
  vec3 b;
  float f = fract(s);
  if (s < 1.0) { a = uC0; b = uC1; }
  else if (s < 2.0) { a = uC1; b = uC2; }
  else if (s < 3.0) { a = uC2; b = uC3; }
  else if (s < 4.0) { a = uC3; b = uC4; }
  else { a = uC4; b = uC5; }
  return oklabToLinear(mix(linearToOklab(a), linearToOklab(b), smoothstep(0.0, 1.0, f)));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float slowT = uTime * 0.42; // ~15s wave period
  float energyLift = 0.25 + uEnergy * 0.75;

  // Shape field 0..1 computed first, then modified by surface.
  float t = 0.0;
  float shade = 0.0;

  if (uVariant > 0.5) {
    // Ribbon: one wide flowing band (40% height) across a dark canvas
    float bigWave = sin(p.x * 1.9 + slowT) * (0.14 + uEnergy * 0.07);
    float fastWave = sin(p.x * 4.3 - slowT * 1.6) * (0.045 + uEnergy * 0.035);
    float warp = (fbm(p * 1.7 + vec2(slowT * 0.25, -slowT * 0.12)) - 0.5) * 0.18;
    float d = (uv.y - (0.5 + bigWave + fastWave + warp * 0.35)) / (0.24 + uEnergy * 0.05);
    float band = smoothstep(1.0, 0.0, abs(d));
    t = clamp((d * 0.5 + 0.5) * 0.85 + 0.08 * fbm(p * 3.0 + slowT * 0.2), 0.0, 1.0);
    shade = band * band * (0.65 + energyLift * 0.35);
    // Keep top/bottom text zones quiet
    float edgeMask = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.82, uv.y);
    shade *= edgeMask;
  } else {
    // Silk: loose satin folds lit from above, anchored around center-lower canvas
    vec2 q = p * 1.35 + vec2(slowT * 0.12, -slowT * 0.08);
    float n1 = fbm(q + vec2(0.0, slowT * 0.09));
    float wave = sin(p.y * 4.8 + p.x * 1.8 + n1 * (3.2 + uEnergy * 0.9) - slowT * 0.7);
    float wave2 = sin(p.y * 2.4 - p.x * 2.2 + n1 * 2.1 + slowT * 0.45);
    float h = 0.55 * wave + 0.45 * wave2;
    float hUp = 0.55 * sin((p.y + 0.025) * 4.8 + p.x * 1.8 + n1 * (3.2 + uEnergy * 0.9) - slowT * 0.7)
              + 0.45 * sin((p.y + 0.025) * 2.4 - p.x * 2.2 + n1 * 2.1 + slowT * 0.45);
    float slope = clamp((hUp - h) * 8.0, -1.0, 1.0);

    // Focus glow softly around the middle orb, dark edges behind text
    float dist = length(vec2(p.x * 0.82, (uv.y - 0.5) * 1.15));
    float radial = smoothstep(0.95, 0.14, dist);

    t = clamp(radial * (0.68 + h * 0.18 + uEnergy * 0.12), 0.0, 1.0);
    // Faint grey/satin sheen along fold crests
    shade = radial * (0.72 + slope * 0.24) * (0.62 + energyLift * 0.38);
  }

  // Static fine grain (never flickers) to eliminate dark-band stripes
  float grain = (hash21(floor(gl_FragCoord.xy)) - 0.5) * 0.022;
  vec3 lin = paletteOklab(clamp(t + grain, 0.0, 1.0));
  lin = mix(uC0, lin, clamp(shade, 0.0, 1.0));

  vec3 srgb = linearToSrgb(lin);
  gl_FragColor = vec4(srgb, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function GradientBackdrop({
  active,
  energyRef: externalEnergyRef,
  colors = DEFAULT_COLORS,
  variant = 'silk',
  opacity = 0.72,
  className = '',
}: GradientBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRef = useRef(active);
  const colorsRef = useRef(colors);
  const variantRef = useRef(variant);
  const kickRef = useRef<(() => void) | null>(null);

  activeRef.current = active;
  colorsRef.current = colors;
  variantRef.current = variant;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uEnergy = gl.getUniformLocation(prog, 'uEnergy');
    const uVariant = gl.getUniformLocation(prog, 'uVariant');
    const uCols = [0, 1, 2, 3, 4, 5].map((i) => gl.getUniformLocation(prog, `uC${i}`));

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    function resize() {
      if (!canvas || !gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    }

    let rafId = 0;
    let smoothedEnergy = 0;
    let startTime = performance.now();

    function drawFrame(now: number) {
      if (!gl || !canvas) return;
      resize();
      const elapsed = reducedMotion ? 2.4 : (now - startTime) / 1000;
      const liveEnergy = externalEnergyRef?.current ?? 0;
      smoothedEnergy += (liveEnergy - smoothedEnergy) * 0.14;

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uEnergy, smoothedEnergy);
      gl.uniform1f(uVariant, variantRef.current === 'ribbon' ? 1.0 : 0.0);

      const cs = colorsRef.current;
      for (let i = 0; i < 6; i++) {
        const [r, g, b] = hexToLinearRgb(cs[i]);
        gl.uniform3f(uCols[i], r, g, b);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function loop(now: number) {
      if (!activeRef.current || document.hidden) {
        rafId = 0;
        return;
      }
      drawFrame(now);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(loop);
      } else {
        rafId = 0;
      }
    }

    // Paint one initial frame when active; restart loop when visibility/active changes
    const kick = () => {
      if (activeRef.current && !document.hidden) {
        startTime = performance.now() - 2400;
        drawFrame(performance.now());
        if (!reducedMotion && !rafId) {
          rafId = window.requestAnimationFrame(loop);
        }
      }
    };

    const onVis = () => {
      if (!document.hidden && activeRef.current && !rafId && !reducedMotion) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);

    kickRef.current = kick;
    if (active) kick();

    return () => {
      kickRef.current = null;
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      if (rafId) window.cancelAnimationFrame(rafId);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  useEffect(() => {
    if (active) kickRef.current?.();
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-500 ease-out ${className}`}
      style={{ opacity: active ? opacity : 0 }}
    />
  );
}
