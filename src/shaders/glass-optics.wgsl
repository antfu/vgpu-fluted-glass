// Pure optical helper functions for fluted / reeded glass refraction and SDF masking.

const PI: f32 = 3.14159265359;

export struct FluteSample {
  normalX: f32,
  groove: f32,
  ridgeMask: f32,
  t: f32,
}

export fn rotate2d(v: vec2f, angle: f32) -> vec2f {
  let c = cos(angle);
  let s = sin(angle);
  return vec2f(v.x * c - v.y * s, v.x * s + v.y * c);
}

// Signed distance to an axis-aligned rounded rectangle centered at origin.
export fn sdRoundedBox(p: vec2f, halfSize: vec2f, radius: f32) -> f32 {
  let r = min(radius, min(halfSize.x, halfSize.y));
  let q = abs(p) - halfSize + vec2f(r);
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

// Evaluate one flute cross-section at periodic coordinate `fluteCoord`.
// profile: 0 = cylinder (reeded), 1 = sine wave, 2 = prism (v-groove), 3 = convex magnifying
export fn evaluateFlute(fluteCoord: f32, profile: f32, curvature: f32, aaWidth: f32) -> FluteSample {
  let cell = fract(fluteCoord);
  let t = cell * 2.0 - 1.0; // [-1, 1] across a single flute
  let absT = abs(t);

  // Smooth anti-aliased seam attenuation so high frequencies don't shimmer.
  let seamAA = 1.0 - smoothstep(1.0 - clamp(aaWidth * 1.5, 0.01, 0.35), 1.0, absT);

  var nx: f32 = 0.0;
  var groove: f32 = 0.0;

  if (profile < 0.5) {
    // 0: Classic reeded / cylindrical fluted glass.
    // Smooth power curve across the cylinder with gentle edge steepening.
    let shaped = sign(t) * pow(max(absT, 1e-4), mix(1.35, 0.65, clamp(curvature, 0.0, 1.0)));
    let cylBoost = 1.0 / sqrt(max(0.22, 1.0 - 0.68 * curvature * absT * absT));
    nx = clamp(shaped * mix(1.0, cylBoost * 0.72, 0.45), -1.35, 1.35) * seamAA;
    groove = smoothstep(0.58, 1.0, absT);
  } else if (profile < 1.5) {
    // 1: Soft sinusoidal ripple glass.
    let shaped = sin(t * PI * mix(0.85, 1.15, clamp(curvature, 0.0, 1.0)));
    nx = shaped;
    groove = smoothstep(0.55, 1.0, abs(cos(t * PI * 0.5 - PI * 0.5)));
  } else if (profile < 2.5) {
    // 2: Sharp prism / faceted sawtooth glass.
    let ramp = (cell - 0.5) * 2.0;
    let stepped = mix(ramp, sign(t) * mix(0.65, 1.15, curvature), 0.35);
    nx = stepped * seamAA;
    groove = smoothstep(0.72, 1.0, absT);
  } else {
    // 3: Magnifying convex reed (inverted lateral refraction).
    let shaped = -sign(t) * pow(max(absT, 1e-4), mix(1.2, 0.7, clamp(curvature, 0.0, 1.0)));
    nx = shaped * seamAA;
    groove = smoothstep(0.6, 1.0, absT);
  }

  let ridgeMask = 1.0 - absT;
  return FluteSample(nx, groove, ridgeMask, t);
}
