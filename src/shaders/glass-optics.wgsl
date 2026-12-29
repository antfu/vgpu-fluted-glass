// Pure optical helper functions for fluted, hammered Voronoi, and pyramid-grid glass refraction.

const PI: f32 = 3.14159265359;

export struct GlassSurfaceSample {
  normal: vec2f,
  groove: f32,
  ridgeMask: f32,
  edgeFactor: f32,
  catchlight: f32,
}

export fn rotate2d(v: vec2f, angle: f32) -> vec2f {
  let c = cos(angle);
  let s = sin(angle);
  return vec2f(v.x * c - v.y * s, v.x * s + v.y * c);
}

// Signed distance to a rounded rectangle with iOS-style continuous superellipse corners.
// Uses a gentle superellipse p-norm (p = 3.2) inside the corner quadrant while preserving exact
// Euclidean distance outside the corner so bevels and drop shadows remain smooth and C1-continuous.
export fn sdRoundedBox(p: vec2f, halfSize: vec2f, radius: f32) -> f32 {
  let minHalf = min(halfSize.x, halfSize.y);
  let r = min(radius, minHalf);
  let q = abs(p) - halfSize + vec2f(r);
  let outer = max(q, vec2f(0.0));
  // Keep full capsules circular; apply continuous superellipse corners to rounded rectangles.
  let rectFactor = smoothstep(0.98, 0.72, r / max(minHalf, 1e-4));
  let l2 = length(outer);
  let lp = pow(pow(outer.x, 3.2) + pow(outer.y, 3.2) + 1e-12, 1.0 / 3.2);
  let cornerDist = mix(l2, lp, rectFactor * 0.65);
  return cornerDist + min(max(q.x, q.y), 0.0) - r;
}

// Smooth C-infinity bevel height field inside a rounded rectangle:
// - When cornerRadius >= bevelBand, uses the exact rounded-box SDF (zero medial-axis inside the bevel).
// - When cornerRadius < bevelBand, smoothly blends with a separable product height field h = hx * hy
//   so small-radius corners form a perfectly smooth pillowed dome with zero 45-degree miter or star artifact.
export fn evaluateRoundedBoxBevel(
  p: vec2f,
  halfSize: vec2f,
  radius: f32,
  bevelBand: f32,
  sdf: f32,
  ior: f32,
  curvature: f32,
) -> vec4f {
  // Returns vec4f(grad.x, grad.y, snellBend, height).
  let eps = 0.0025;
  let r = min(radius, min(halfSize.x, halfSize.y));
  let b = max(bevelBand, 1e-4);

  // Helper: 1D squircle height for distance `d` inside an edge.
  let dx = clamp((halfSize.x - abs(p.x)) / b, 0.001, 1.0);
  let dy = clamp((halfSize.y - abs(p.y)) / b, 0.001, 1.0);
  let sx = evaluateSquircleSnellBevel(dx * b, b, ior, curvature);
  let sy = evaluateSquircleSnellBevel(dy * b, b, ior, curvature);

  // Separable C-infinity corner dome height h = hx * hy and its exact analytical outward gradient.
  let hProd = sx.height * sy.height;
  let gxProd = sign(p.x) * sx.slope * sy.height;
  let gyProd = sign(p.y) * sy.slope * sx.height;
  let gProdLen = length(vec2f(gxProd, gyProd));
  let dirProd = select(vec2f(0.0), vec2f(gxProd, gyProd) / max(gProdLen, 1e-5), gProdLen > 1e-5);

  // Exact SDF squircle bevel (perfect whenever corner radius >= bevelBand).
  let gxSdf = sdRoundedBox(p + vec2f(eps, 0.0), halfSize, r) - sdRoundedBox(p - vec2f(eps, 0.0), halfSize, r);
  let gySdf = sdRoundedBox(p + vec2f(0.0, eps), halfSize, r) - sdRoundedBox(p - vec2f(0.0, eps), halfSize, r);
  let dirSdf = normalize(vec2f(gxSdf, gySdf) + vec2f(1e-5, 0.0));
  let sSdf = evaluateSquircleSnellBevel(max(-sdf, 0.0), b, ior, curvature);

  // Blend smoothly from separable dome (sharp corners) to exact SDF (large rounded corners / pills).
  let useSdf = smoothstep(b * 0.45, b * 1.05, r);
  let grad = normalize(mix(dirProd, dirSdf, useSdf) + vec2f(1e-5, 0.0));

  // Snell deviation for separable slope magnitude.
  let invHyp = inverseSqrt(1.0 + gProdLen * gProdLen);
  let sinT = gProdLen * invHyp;
  let cosT = invHyp;
  let sinR = clamp(sinT / max(ior, 1.01), -0.999, 0.999);
  let cosR = sqrt(max(1.0 - sinR * sinR, 1e-5));
  let bendProdRaw = (sinT * cosR - cosT * sinR) / max(cosT * cosR + sinT * sinR, 1e-4);
  let maxBend = sqrt(max(ior * ior - 1.0, 0.05));
  let snellProd = clamp(bendProdRaw / maxBend, 0.0, 1.0) * (0.35 + 0.65 * hProd);

  let snell = mix(snellProd, sSdf.snellBend, useSdf);
  let height = mix(hProd, sSdf.height, useSdf);
  return vec4f(grad.x, grad.y, snell, height);
}

export struct SquircleBevel {
  height: f32,
  slope: f32,
  snellBend: f32,
  rimFactor: f32,
}

// Evaluate Apple-style convex squircle height field h(x) = (1 - (1 - x)^4)^(1/4) with
// C1 interior fade and exact self-bounding Snell's law deviation at refractive index `ior`.
export fn evaluateSquircleSnellBevel(distInside: f32, bevelWidth: f32, ior: f32, curvature: f32) -> SquircleBevel {
  if (bevelWidth <= 1e-5 || distInside >= bevelWidth) {
    return SquircleBevel(1.0, 0.0, 0.0, 0.0);
  }
  let x = clamp(distInside / bevelWidth, 0.001, 1.0);
  let u = 1.0 - x;
  let u2 = u * u;
  let u3 = u2 * u;
  let u4 = u2 * u2;

  // Convex squircle height profile (blend p=2 circular arc <-> p=4 Apple squircle via curvature).
  let hSquircle = pow(max(1.0 - u4, 1e-5), 0.25);
  let hCircle = sqrt(max(1.0 - u2, 1e-5));
  let h = mix(hCircle, hSquircle, 0.45 + 0.55 * clamp(curvature, 0.0, 1.0));

  // Analytical slope dh/dx, C1-faded over the inner quarter of the bevel so there is no kink ring.
  let rawSlopeSquircle = u3 / max(hSquircle * hSquircle * hSquircle, 0.08);
  let rawSlopeCircle = u / max(hCircle, 0.12);
  let rawSlope = mix(rawSlopeCircle, rawSlopeSquircle, 0.45 + 0.55 * clamp(curvature, 0.0, 1.0));
  let c1Fade = smoothstep(1.0, 0.72, x);
  let slope = rawSlope * c1Fade * mix(0.65, 1.25, clamp(curvature, 0.0, 1.0));

  // Exact Snell deviation tan(theta - theta') using the tangent-difference identity (self-bounding!).
  let invHyp = inverseSqrt(1.0 + slope * slope);
  let sinT = slope * invHyp;
  let cosT = invHyp;
  let sinR = clamp(sinT / max(ior, 1.01), -0.999, 0.999);
  let cosR = sqrt(max(1.0 - sinR * sinR, 1e-5));
  let bendRaw = (sinT * cosR - cosT * sinR) / max(cosT * cosR + sinT * sinR, 1e-4);

  // Normalize by max theoretical rim bend sqrt(ior^2 - 1) so refraction strength stays predictable.
  let maxBend = sqrt(max(ior * ior - 1.0, 0.05));
  let snellBend = clamp(bendRaw / maxBend, 0.0, 1.0) * (0.35 + 0.65 * h);
  let rimFactor = (1.0 - x) * c1Fade;
  return SquircleBevel(h, slope, snellBend, rimFactor);
}

fn hash22(p: vec2f) -> vec2f {
  let p3 = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973));
  let d = dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * (p3.zy + d));
}

fn hash21(p: vec2f) -> f32 {
  let p3 = fract(vec3f(p.xyx) * 0.1031);
  let d = dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * (p3.z + d));
}

fn valueNoise2d(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn microGrainNormal(p: vec2f) -> vec2f {
  let eps = 0.08;
  let n0 = valueNoise2d(p);
  let nx = valueNoise2d(p + vec2f(eps, 0.0)) - n0;
  let ny = valueNoise2d(p + vec2f(0.0, eps)) - n0;
  return vec2f(nx, ny);
}

// 1D fluted / reeded cross-section profiles (0..3).
fn evaluateFlute1d(fluteCoord: f32, profile: f32, curvature: f32, aaWidth: f32) -> GlassSurfaceSample {
  let cell = fract(fluteCoord);
  let t = cell * 2.0 - 1.0; // [-1, 1] across a single flute
  let absT = abs(t);
  let seamAA = 1.0 - smoothstep(1.0 - clamp(aaWidth * 1.5, 0.01, 0.35), 1.0, absT);

  var nx: f32 = 0.0;
  var groove: f32 = 0.0;

  if (profile < 0.5) {
    // 0: Classic reeded / cylindrical fluted glass.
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

  let shoulderCatch = smoothstep(0.68, 0.95, t) * (1.0 - smoothstep(0.95, 1.0, t));
  return GlassSurfaceSample(vec2f(nx, 0.0), groove, 1.0 - absT, absT, shoulderCatch);
}

// 4: Hammered / cellular Voronoi architectural glass (concave hammered facets + crisp ridges + subtle micro-grain).
fn evaluateHammered(gridCoord: vec2f, curvature: f32, aaWidth: f32) -> GlassSurfaceSample {
  let n = floor(gridCoord);
  let f = fract(gridCoord);

  // Pass 1: find nearest Voronoi cell center (jitter 0.72 produces natural pentagon/hexagon cells).
  var bestDist2: f32 = 8.0;
  var bestOffset = vec2f(0.0);
  var bestVec = vec2f(0.0);
  var bestId = vec2f(0.0);

  for (var y: i32 = -1; y <= 1; y++) {
    for (var x: i32 = -1; x <= 1; x++) {
      let g = vec2f(f32(x), f32(y));
      let id = n + g;
      let o = 0.14 + 0.72 * hash22(id);
      let r = g + o - f;
      let d2 = dot(r, r);
      if (d2 < bestDist2) {
        bestDist2 = d2;
        bestOffset = g;
        bestVec = r;
        bestId = id;
      }
    }
  }

  // Pass 2: exact straight-bisector distance to the polygonal cell border.
  var borderDist: f32 = 8.0;
  var borderDir = vec2f(0.0);
  for (var y: i32 = -1; y <= 1; y++) {
    for (var x: i32 = -1; x <= 1; x++) {
      let g = bestOffset + vec2f(f32(x), f32(y));
      let o = 0.14 + 0.72 * hash22(n + g);
      let r = g + o - f;
      let diff = r - bestVec;
      let diffLen2 = dot(diff, diff);
      if (diffLen2 > 1e-4) {
        let dir = diff * inverseSqrt(diffLen2);
        let d = dot(0.5 * (bestVec + r), dir);
        if (d < borderDist) {
          borderDist = d;
          borderDir = dir;
        }
      }
    }
  }

  let aa = clamp(aaWidth * 1.4, 0.015, 0.16);
  let edgeMask = 1.0 - smoothstep(0.0, 0.11 + aa, borderDist);
  let crispSeam = 1.0 - smoothstep(0.0, 0.045 + aa, borderDist);

  // Concave spherical dimple inside each hammered facet + subtle per-cell random facet tilt + rolled-glass grain.
  let fromCenter = -bestVec; // points outward from cell center
  let rLen = length(fromCenter);
  let rDir = select(vec2f(0.0), fromCenter / max(rLen, 1e-4), rLen > 1e-4);
  let dimpleSlope = pow(clamp(rLen * 1.65, 0.0, 1.35), mix(1.45, 0.75, clamp(curvature, 0.0, 1.0)));
  let facetTilt = (hash22(bestId + vec2f(17.3, 41.7)) - vec2f(0.5)) * 0.42;
  let grain = microGrainNormal(gridCoord * 6.5 + bestId * 3.1) * 0.34;
  let ridgeKick = borderDir * edgeMask * (0.55 + 0.45 * curvature);

  let normal2d = clamp(
    rDir * dimpleSlope * (0.85 + 0.75 * curvature) + facetTilt + grain + ridgeKick,
    vec2f(-1.45),
    vec2f(1.45),
  );

  let groove = clamp(crispSeam * 0.85 + smoothstep(0.28, 0.62, rLen) * 0.35, 0.0, 1.0);
  let catchlight = edgeMask * (1.0 - crispSeam * 0.45);
  let edgeFactor = clamp(1.0 - borderDist * 1.9, 0.0, 1.0);
  return GlassSurfaceSample(normal2d, groove, 1.0 - edgeFactor, edgeFactor, catchlight);
}

// 5: Square 4-facet pyramid / checker diamond architectural glass (crisp X-ridges + 4-way optical split).
fn evaluatePyramidGrid(gridCoord: vec2f, curvature: f32, aaWidth: f32) -> GlassSurfaceSample {
  let c = fract(gridCoord) * 2.0 - vec2f(1.0); // [-1, 1]^2 inside each square pyramid
  let ax = abs(c.x);
  let ay = abs(c.y);

  let aa = clamp(aaWidth * 1.8, 0.015, 0.18);

  // Diagonal X-ridge divides each square into 4 crisp triangular facets (+X, -X, +Y, -Y).
  let diagDiff = ax - ay;
  let isHoriz = smoothstep(-aa, aa, diagDiff);

  // Subtle face dish/crown controlled by `curvature` (0 = crisp flat crystal pyramid, 1 = plump cushioned pyramid).
  let dishX = mix(1.0, 0.65 + 0.65 * pow(max(ax, 1e-4), 0.75), clamp(curvature, 0.0, 1.0));
  let dishY = mix(1.0, 0.65 + 0.65 * pow(max(ay, 1e-4), 0.75), clamp(curvature, 0.0, 1.0));
  let horizNormal = vec2f(sign(c.x) * dishX, c.y * 0.16 * curvature);
  let vertNormal = vec2f(c.x * 0.16 * curvature, sign(c.y) * dishY);

  // Distance to the square tile border and to the internal X diagonal creases.
  let borderDist = 1.0 - max(ax, ay);
  let diagDist = abs(diagDiff);
  let borderSeam = 1.0 - smoothstep(0.0, 0.08 + aa, borderDist);
  let diagRidge = 1.0 - smoothstep(0.0, 0.065 + aa, diagDist);
  let seamAtten = 1.0 - 0.35 * borderSeam;

  let normal2d = mix(vertNormal, horizNormal, isHoriz) * (0.9 + 0.45 * curvature) * seamAtten;

  // Deep valley shadow at tile borders + crisp specular catch along the 4 diagonal pyramid hips.
  let groove = clamp(borderSeam * 0.92 + diagRidge * 0.32, 0.0, 1.0);
  let catchlight = clamp(diagRidge * 0.85 + borderSeam * 0.45, 0.0, 1.0);
  let edgeFactor = max(ax, ay);
  return GlassSurfaceSample(normal2d, groove, 1.0 - edgeFactor, edgeFactor, catchlight);
}

// Unified glass surface evaluator across 1D flutes (0..3) and 2D cellular/pyramid glass (4..5).
export fn evaluateGlassSurface(
  gridCoord: vec2f,
  profile: f32,
  curvature: f32,
  aaWidth: f32,
) -> GlassSurfaceSample {
  if (profile < 3.5) {
    return evaluateFlute1d(gridCoord.x, profile, curvature, aaWidth);
  }
  if (profile < 4.5) {
    return evaluateHammered(gridCoord, curvature, aaWidth);
  }
  return evaluatePyramidGrid(gridCoord, curvature, aaWidth);
}
