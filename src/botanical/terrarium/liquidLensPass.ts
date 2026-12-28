import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Custom Post-Processing Optical Transition Pass inspired by LiquidLensProgram:
 * - At rest (uProg <= 0.0005): 1:1 tack-sharp pass-through with zero blur or distortion.
 * - During active vessel / containment optical transitions (0 < uProg < 1):
 *   Applies radial convex barrel warp, 5-tap directional optical blur along vec2(0.7, 0.3),
 *   and a 4-point concave Spark SDF wavefront specular glint!
 */
export function createOpticalLiquidLensPass(): {
  pass: ShaderPass;
  triggerPulse: (durationSec?: number) => void;
  update: (dt: number, dpr: number) => void;
} {
  const shader = {
    uniforms: {
      tDiffuse: { value: null },
      uProg: { value: 0.0 },
      uDpr: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uProg;
      uniform float uDpr;
      varying vec2 vUv;

      float sdConcaveSpark(vec2 p, float radius, float power) {
        if (radius <= 1e-4) return length(p);
        vec2 q = abs(p) / max(radius, 1e-4);
        return (pow(max(q.x, 1e-5), power) + pow(max(q.y, 1e-5), power) - 1.0) * radius;
      }

      vec3 sample5Tap(sampler2D tex, vec2 uv, vec2 stepVec) {
        return texture2D(tex, clamp(uv - stepVec * 2.0, 0.001, 0.999)).rgb * 0.10
             + texture2D(tex, clamp(uv - stepVec * 1.0, 0.001, 0.999)).rgb * 0.22
             + texture2D(tex, clamp(uv,                 0.001, 0.999)).rgb * 0.36
             + texture2D(tex, clamp(uv + stepVec * 1.0, 0.001, 0.999)).rgb * 0.22
             + texture2D(tex, clamp(uv + stepVec * 2.0, 0.001, 0.999)).rgb * 0.10;
      }

      void main() {
        // 1:1 tack-sharp rest bypass
        if (uProg <= 0.0005 || uProg >= 0.9995) {
          gl_FragColor = texture2D(tDiffuse, vUv);
          return;
        }

        float envelope = sin(uProg * 3.14159265);
        vec2 delta = vUv - 0.5;
        vec2 warpedUv = 0.5 + delta * (1.0 - 0.16 * envelope * exp(-dot(delta, delta) * 3.5));

        vec2 blurStep = vec2(0.7, 0.3) * (0.0085 * envelope);
        vec3 col = sample5Tap(tDiffuse, warpedUv, blurStep);

        // Diagonal optical wavefront sweeping across the conservatory lens
        float diag = vUv.x * 0.7 + (1.0 - vUv.y) * 0.3;
        float front = mix(-0.20, 1.20, uProg);
        float baseMix = smoothstep(front + 0.20, front - 0.20, diag);

        vec2 cellUV = fract(gl_FragCoord.xy / (14.0 * uDpr)) - 0.5;
        float sparkRadius = 1.52 * pow(max(baseMix, 0.0), 0.78);
        float sdMicro = sdConcaveSpark(cellUV, sparkRadius, 0.65);

        float waveActivity = 4.0 * baseMix * (1.0 - baseMix) * envelope;
        float edgeGlint = exp(-abs(sdMicro) / 0.085) * waveActivity;

        // Warm crown-glass brass/verdigris optical crest glint
        vec3 glintTint = mix(vec3(0.56, 0.88, 0.84), vec3(1.0, 0.97, 0.88), clamp(edgeGlint * 1.15, 0.0, 1.0));
        float glintAmt = clamp(edgeGlint * 0.42 + waveActivity * 0.06, 0.0, 0.52);
        col = mix(col, glintTint, glintAmt);

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  };

  const pass = new ShaderPass(shader);

  let active = false;
  let elapsed = 0;
  let duration = 0.44;

  function triggerPulse(durationSec = 0.44): void {
    duration = Math.max(0.15, durationSec);
    elapsed = 0.001;
    active = true;
    pass.uniforms.uProg.value = 0.001;
  }

  function update(dt: number, dpr: number): void {
    pass.uniforms.uDpr.value = dpr;
    if (!active) return;
    elapsed += dt;
    const raw = Math.min(1.0, elapsed / duration);
    // expo.out optical curve
    const eased = raw >= 1.0 ? 1.0 : 1.0 - Math.pow(2.0, -10.0 * raw);
    if (raw >= 1.0) {
      active = false;
      pass.uniforms.uProg.value = 0.0;
    } else {
      pass.uniforms.uProg.value = eased;
    }
  }

  return { pass, triggerPulse, update };
}
