import { evaluateFlute, sdRoundedBox } from "./glass-optics.wgsl";

// Reference CSS pixel height for physical refraction, blur, corner radius, bevel, and shadow.
const REF_HEIGHT_PX: f32 = 760.0;

struct GlassParams {
  photoSize: vec2f,
  canvasSize: vec2f,
  paneCenter: vec2f,
  paneHalfSize: vec2f,
  dragVelocity: vec2f,
  pointerUv: vec2f,
  tintColor: vec3f,
  tintStrength: f32,

  // Mode: 0 = pane, 1 = split-h, 2 = split-v, 3 = full
  mode: f32,
  splitPos: f32,
  cornerRadius: f32,
  bevelWidth: f32,

  shadowStrength: f32,
  fluteWidth: f32,
  fluteAngle: f32,
  fluteProfile: f32,

  refraction: f32,
  curvature: f32,
  verticalBlur: f32,
  frost: f32,

  dispersion: f32,
  specular: f32,
  shininess: f32,
  grooveShadow: f32,

  lightAngle: f32,
  phaseOffset: f32,
  verticalShift: f32,
  glassBrightness: f32,

  transparentBg: f32,
}

@group(0) @binding(0) var<uniform> params: GlassParams;
@group(0) @binding(1) var photoTex: texture_2d<f32>;
@group(0) @binding(2) var photoSampler: sampler;

fn samplePhotoClamped(uv: vec2f) -> vec3f {
  let clamped = clamp(uv, vec2f(0.001), vec2f(0.999));
  return textureSampleLevel(photoTex, photoSampler, clamped, 0.0).rgb;
}

// Anisotropic directional blur along the flute axis (silky vertical streaks)
// with optional subtle cross-axis frosted glass scatter.
fn sampleAnisotropic(
  baseUv: vec2f,
  axisX: vec2f,
  axisY: vec2f,
  blurAlong: f32,
  frostAcross: f32,
  physToUv: vec2f,
) -> vec3f {
  if (blurAlong < 0.0002 && frostAcross < 0.0002) {
    return samplePhotoClamped(baseUv);
  }

  let stepY = axisY * physToUv * blurAlong;
  let stepX = axisX * physToUv * frostAcross;

  // 13-tap Gaussian-weighted directional kernel along the flute axis.
  var acc = vec3f(0.0);
  var wSum = 0.0;

  for (var i: i32 = -6; i <= 6; i = i + 1) {
    let fi = f32(i) / 6.0;
    let w = exp(-fi * fi * 2.2);
    let offsetY = stepY * fi;

    if (frostAcross > 0.0002) {
      let c0 = samplePhotoClamped(baseUv + offsetY);
      let c1 = samplePhotoClamped(baseUv + offsetY + stepX);
      let c2 = samplePhotoClamped(baseUv + offsetY - stepX);
      acc += (c0 * 0.5 + (c1 + c2) * 0.25) * w;
    } else {
      acc += samplePhotoClamped(baseUv + offsetY) * w;
    }
    wSum += w;
  }

  return acc / max(wSum, 1e-4);
}

fn evalGlassMaskSdf(pPhys: vec2f, uv: vec2f, physScale: vec2f) -> f32 {
  if (params.mode < 0.5) {
    // 0: Draggable rounded glass pane
    let centerPhys = (params.paneCenter - vec2f(0.5)) * physScale;
    let halfPhys = params.paneHalfSize * physScale;
    return sdRoundedBox(pPhys - centerPhys, halfPhys, params.cornerRadius);
  } else if (params.mode < 1.5) {
    // 1: Horizontal split (top clear, bottom fluted)
    return (params.splitPos - uv.y) * physScale.y;
  } else if (params.mode < 2.5) {
    // 2: Vertical split (left clear, right fluted)
    return (params.splitPos - uv.x) * physScale.x;
  } else {
    // 3: Fullscreen fluted glass
    return -10.0;
  }
}

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let cssSize = max(params.canvasSize, vec2f(1.0));
  let physScale = cssSize / REF_HEIGHT_PX;
  let physToUv = vec2f(REF_HEIGHT_PX) / cssSize;
  let pPhys = (uv - vec2f(0.5)) * physScale;

  let sharpPhoto = samplePhotoClamped(uv);

  // Compute glass sheet signed distance (< 0 inside glass, > 0 outside glass) in physical units.
  let sdf = evalGlassMaskSdf(pPhys, uv, physScale);
  let pixelSize = max(fwidth(sdf), 1.0 / REF_HEIGHT_PX);
  let insideMask = 1.0 - smoothstep(-pixelSize, pixelSize, sdf);

  // Drop shadow cast by the glass sheet onto the uncovered photo / DOM underneath.
  var bgColor = sharpPhoto;
  var shadowAmt = 0.0;
  if (params.mode < 2.5 && params.shadowStrength > 0.001) {
    let shadowOffset = vec2f(0.004, 0.014);
    let shadowUv = uv - shadowOffset * physToUv;
    let shadowP = pPhys - shadowOffset;
    let shadowSdf = evalGlassMaskSdf(shadowP, shadowUv, physScale);
    let shadowSoft = 1.0 - smoothstep(-0.006, 0.042, shadowSdf);
    let shadowTight = 1.0 - smoothstep(-0.002, 0.01, shadowSdf);
    shadowAmt = (shadowSoft * 0.55 + shadowTight * 0.45) * params.shadowStrength * (1.0 - insideMask);
    bgColor = mix(bgColor, bgColor * 0.42, clamp(shadowAmt, 0.0, 0.65));
  }

  // Orthonormal basis aligned to the glass flutes (computed in uniform control flow for fwidth).
  let c = cos(params.fluteAngle);
  let s = sin(params.fluteAngle);
  let axisX = vec2f(c, s);      // perpendicular to flutes
  let axisY = vec2f(-s, c);     // parallel to flutes

  // Anchor flute coordinates to the draggable glass pane center (or stage center for split/full).
  var anchor = vec2f(0.0);
  if (params.mode < 0.5) {
    anchor = (params.paneCenter - vec2f(0.5)) * physScale;
  }
  let localP = pPhys - anchor;

  // Direct physical flute pitch in CSS pixels: 1 flute cycle per `params.fluteWidth` CSS px.
  let fluteFreq = REF_HEIGHT_PX / max(params.fluteWidth, 1.0);
  let fluteCoord = dot(localP, axisX) * fluteFreq + params.phaseOffset;
  let aaWidth = fwidth(fluteCoord);

  if (insideMask < 0.001) {
    if (params.transparentBg > 0.5) {
      let shadowAlpha = clamp(shadowAmt * 0.85, 0.0, 0.56);
      return vec4f(0.0, 0.0, 0.0, shadowAlpha);
    }
    return vec4f(bgColor, 1.0);
  }

  let flute = evaluateFlute(fluteCoord, params.fluteProfile, params.curvature, aaWidth);
  let absT = abs(flute.t);

  // Compute beveled edge normal around the cut glass perimeter in physical units.
  var bevelNormal = vec2f(0.0);
  var edgeRim = 0.0;
  if (params.mode < 2.5 && params.bevelWidth > 0.0005) {
    let eps = 0.002;
    let gx = evalGlassMaskSdf(pPhys + vec2f(eps, 0.0), uv + vec2f(eps * physToUv.x, 0.0), physScale)
           - evalGlassMaskSdf(pPhys - vec2f(eps, 0.0), uv - vec2f(eps * physToUv.x, 0.0), physScale);
    let gy = evalGlassMaskSdf(pPhys + vec2f(0.0, eps), uv + vec2f(0.0, eps * physToUv.y), physScale)
           - evalGlassMaskSdf(pPhys - vec2f(0.0, eps), uv - vec2f(0.0, eps * physToUv.y), physScale);
    let grad = normalize(vec2f(gx, gy) + vec2f(1e-5, 0.0));
    let bevelFactor = smoothstep(-params.bevelWidth, 0.0, sdf);
    bevelNormal = grad * bevelFactor;
    edgeRim = smoothstep(-params.bevelWidth * 0.45, -pixelSize * 0.5, sdf);
  }

  // Dynamic tilt from drag momentum makes sliding the glass feel physical.
  let velTilt = clamp(params.dragVelocity, vec2f(-0.35), vec2f(0.35));

  // Primary lateral refraction across each cylindrical flute + vertical lens curvature shift.
  let acrossRefract = flute.normalX * params.refraction + dot(velTilt, axisX) * 0.025;
  let alongRefract = (absT - 0.5) * params.verticalShift + dot(velTilt, axisY) * 0.018;
  let bevelRefract = bevelNormal * params.refraction * 0.42;

  let baseDisplace = (axisX * acrossRefract + axisY * alongRefract + bevelRefract) * physToUv;

  // Optical center of each flute stays crisper while curved shoulders streak vertically.
  let localBlur = params.verticalBlur * (0.28 + 0.72 * absT * absT);
  let localFrost = params.frost * (0.35 + 0.65 * absT);

  // Chromatic dispersion: sample R, G, B at slightly offset refractive indices.
  let disp = params.dispersion;
  var glassColor: vec3f;
  if (disp > 0.0005) {
    let uvR = uv + baseDisplace * (1.0 + disp);
    let uvG = uv + baseDisplace;
    let uvB = uv + baseDisplace * (1.0 - disp);

    let r = sampleAnisotropic(uvR, axisX, axisY, localBlur, localFrost, physToUv).r;
    let g = sampleAnisotropic(uvG, axisX, axisY, localBlur, localFrost, physToUv).g;
    let b = sampleAnisotropic(uvB, axisX, axisY, localBlur, localFrost, physToUv).b;
    glassColor = vec3f(r, g, b);
  } else {
    glassColor = sampleAnisotropic(uv + baseDisplace, axisX, axisY, localBlur, localFrost, physToUv);
  }

  // Physical glass lighting: 3D rib normal, crisp specular ridge catchlight, and deep grooves.
  let ribNormal2d = axisX * flute.normalX * 0.92 + bevelNormal * 0.65;
  let normal3d = normalize(vec3f(ribNormal2d.x, ribNormal2d.y, 1.0));

  let pointerShift = (params.pointerUv - vec2f(0.5)) * 0.48;
  let lightDir = normalize(vec3f(
    cos(params.lightAngle) * 0.75 + pointerShift.x + velTilt.x * 0.85,
    sin(params.lightAngle) * 0.75 + pointerShift.y + velTilt.y * 0.85,
    1.1,
  ));
  let viewDir = vec3f(0.0, 0.0, 1.0);
  let halfVec = normalize(lightDir + viewDir);

  let ndoth = max(dot(normal3d, halfVec), 0.0);
  let spec = pow(ndoth, max(params.shininess, 4.0)) * params.specular;

  // Hairline bright vertical shoulder catchlight (preserves deep darks in shadow areas).
  let luma = dot(glassColor, vec3f(0.299, 0.587, 0.114));
  let shoulderCatch = smoothstep(0.68, 0.95, flute.t) * (1.0 - smoothstep(0.95, 1.0, flute.t));
  let sheen = shoulderCatch * params.specular * (0.16 + 0.42 * luma);

  // Subtle ambient occlusion / total internal reflection darkening in flute valleys.
  let grooveDark = 1.0 - flute.groove * params.grooveShadow * 0.36;

  glassColor = glassColor * grooveDark * params.glassBrightness;
  glassColor = mix(glassColor, glassColor * params.tintColor + params.tintColor * 0.05, params.tintStrength);
  glassColor += vec3f(1.0, 0.995, 0.985) * (spec * (0.45 + 0.55 * luma) + sheen);

  // Crisp luminous rim on the cut edge of the glass pane / split seam.
  if (edgeRim > 0.001) {
    let rimLight = 0.55 + 0.45 * max(dot(bevelNormal, lightDir.xy), -0.3);
    glassColor += vec3f(0.95, 0.98, 1.0) * edgeRim * 0.34 * rimLight;
  }

  if (params.transparentBg > 0.5) {
    let shadowAlpha = clamp(shadowAmt * 0.85, 0.0, 0.56);
    let outAlpha = mix(shadowAlpha, 1.0, insideMask);
    let premulRgb = clamp(glassColor, vec3f(0.0), vec3f(1.0)) * insideMask;
    return vec4f(premulRgb, outAlpha);
  }

  let finalColor = mix(bgColor, glassColor, insideMask);
  return vec4f(clamp(finalColor, vec3f(0.0), vec3f(1.0)), 1.0);
}
