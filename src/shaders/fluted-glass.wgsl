import { evaluateGlassSurface, evaluateRoundedBoxBevel, evaluateSquircleSnellBevel, sdRoundedBox } from "./glass-optics.wgsl";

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

  thickness: f32,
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

// Fast hardware-bilinear Gaussian blur: 5-tap directional for 1D flutes, 5-tap rotated diamond for 2D/liquid glass.
// Cuts fragment texture bandwidth ~8x vs 13x3 taps while preserving silky smooth vertical streaks.
fn sampleOpticalBlur(
  baseUv: vec2f,
  axisX: vec2f,
  axisY: vec2f,
  blurAlong: f32,
  frostAcross: f32,
  physToUv: vec2f,
  is2d: bool,
) -> vec3f {
  if (blurAlong < 0.0002 && frostAcross < 0.0002) {
    return samplePhotoClamped(baseUv);
  }

  if (is2d) {
    let radius = max(blurAlong * 0.55, frostAcross);
    if (radius < 0.0002) {
      return samplePhotoClamped(baseUv);
    }
    let rx = axisX * physToUv * radius;
    let ry = axisY * physToUv * radius;
    let d1 = (rx + ry) * 0.72;
    let d2 = (rx - ry) * 0.72;
    return samplePhotoClamped(baseUv) * 0.32
      + (samplePhotoClamped(baseUv + d1) + samplePhotoClamped(baseUv - d1)
        + samplePhotoClamped(baseUv + d2) + samplePhotoClamped(baseUv - d2)) * 0.17;
  }

  let stepY = axisY * physToUv * blurAlong;
  let stepX = axisX * physToUv * frostAcross;

  // 5-tap Gaussian directional kernel (center + 2 symmetric bilinear pairs with diagonal frost jitter).
  let c0 = samplePhotoClamped(baseUv) * 0.30;
  let c1 = (samplePhotoClamped(baseUv + stepY * 0.42 + stepX * 0.5)
          + samplePhotoClamped(baseUv - stepY * 0.42 - stepX * 0.5)) * 0.23;
  let c2 = (samplePhotoClamped(baseUv + stepY * 0.92 - stepX * 0.75)
          + samplePhotoClamped(baseUv - stepY * 0.92 + stepX * 0.75)) * 0.12;
  return c0 + c1 + c2;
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

  let thick = clamp(params.thickness, 0.15, 3.5);
  let thickDepth = pow(thick, 0.72);

  // Compute glass sheet signed distance (< 0 inside glass, > 0 outside glass) in physical units.
  let sdf = evalGlassMaskSdf(pPhys, uv, physScale);
  let pixelSize = max(fwidth(sdf), 1.0 / REF_HEIGHT_PX);
  let insideMask = 1.0 - smoothstep(-pixelSize, pixelSize, sdf);

  // Only read uncovered backdrop photo when opaque compositing is active (saves a texture read on every transparent pixel).
  var bgColor = vec3f(0.0);
  if (params.transparentBg <= 0.5 && insideMask < 0.999) {
    bgColor = samplePhotoClamped(uv);
  }

  // Natural floating-glass shadow: skip completely for interior glass pixels!
  var shadowAmt = 0.0;
  if (params.mode < 2.5 && params.shadowStrength > 0.001 && insideMask < 0.999 && sdf < 0.18) {
    let isLiquid = params.fluteProfile >= 5.5;
    let elev = 0.78 + 0.22 * thick;
    let contactOffset = vec2f(0.0, 0.004 * elev);
    let contactD = max(evalGlassMaskSdf(pPhys - contactOffset, uv - contactOffset * physToUv, physScale), 0.0);
    let contactShadow = exp(-contactD * 95.0) * exp(-contactD * contactD * 1800.0);

    let keyOffset = vec2f(0.002 * elev, 0.018 * elev);
    let keyD = max(evalGlassMaskSdf(pPhys - keyOffset, uv - keyOffset * physToUv, physScale), 0.0);
    let keyShadow = exp(-keyD * (24.0 / sqrt(elev))) * (1.0 / (1.0 + keyD * keyD * 240.0));

    let penumbraOffset = vec2f(0.0, 0.032 * elev);
    let penumbraD = max(evalGlassMaskSdf(pPhys - penumbraOffset, uv - penumbraOffset * physToUv, physScale), 0.0);
    let penumbra = exp(-penumbraD * (12.0 / sqrt(elev)));

    let shadowScale = select(0.54, 0.36, isLiquid) * (0.85 + 0.15 * thickDepth);
    shadowAmt = (contactShadow * 0.24 + keyShadow * 0.46 + penumbra * 0.30)
      * params.shadowStrength
      * shadowScale
      * (1.0 - insideMask);
    if (params.transparentBg <= 0.5) {
      bgColor = mix(bgColor, bgColor * 0.56, clamp(shadowAmt, 0.0, 0.48));
    }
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

  // Direct physical cell/flute pitch in CSS pixels: 1 cycle per `params.fluteWidth` CSS px.
  let fluteFreq = REF_HEIGHT_PX / max(params.fluteWidth, 1.0);
  let gridCoord = vec2f(
    dot(localP, axisX) * fluteFreq + params.phaseOffset,
    dot(localP, axisY) * fluteFreq,
  );
  let aaWidth = max(fwidth(gridCoord.x), fwidth(gridCoord.y));

  if (insideMask < 0.001) {
    if (params.transparentBg > 0.5) {
      let shadowAlpha = clamp(shadowAmt * 0.85, 0.0, 0.56);
      return vec4f(0.0, 0.0, 0.0, shadowAlpha);
    }
    return vec4f(bgColor, 1.0);
  }

  let is2dProfile = params.fluteProfile >= 3.5;
  let isLiquidProfile = params.fluteProfile >= 5.5;
  var surfaceNormal = vec2f(0.0);
  var surfaceGroove = 0.0;
  var surfaceCatchlight = 0.0;
  var edgeFactor = 0.0;
  if (!isLiquidProfile) {
    let surface = evaluateGlassSurface(gridCoord, params.fluteProfile, params.curvature, aaWidth);
    surfaceNormal = surface.normal;
    surfaceGroove = surface.groove;
    surfaceCatchlight = surface.catchlight;
    edgeFactor = surface.edgeFactor;
  }

  // Compute C-infinity smooth perimeter bevel gradient & exact squircle Snell bend in physical units.
  var sdfGrad = vec2f(0.0);
  var bevelNormal = vec2f(0.0);
  var edgeRim = 0.0;
  var outerContactEdge = 0.0;
  var bevelSnell = 0.0;
  var bevelBand = max(params.bevelWidth, 0.001);
  if (params.mode < 2.5 && (params.bevelWidth > 0.0005 || isLiquidProfile)) {
    let maxPossibleBevel = select(
      0.20,
      min(params.paneHalfSize.x * physScale.x, params.paneHalfSize.y * physScale.y) * 0.46,
      params.mode < 0.5,
    );
    let scaledBevel = params.bevelWidth * thickDepth;
    bevelBand = select(
      min(scaledBevel, maxPossibleBevel),
      clamp(max(scaledBevel * 3.1, 0.056 * thickDepth), 0.02, max(maxPossibleBevel, 0.03)),
      isLiquidProfile,
    );

    if (params.mode < 0.5) {
      let center = (params.paneCenter - vec2f(0.5)) * physScale;
      let halfSize = params.paneHalfSize * physScale;
      let bevelInfo = evaluateRoundedBoxBevel(
        pPhys - center,
        halfSize,
        params.cornerRadius,
        bevelBand,
        sdf,
        1.5,
        params.curvature,
      );
      sdfGrad = bevelInfo.xy;
      bevelSnell = bevelInfo.z;
      bevelNormal = sdfGrad * clamp(bevelSnell * 1.45, 0.0, 1.3);
    } else {
      let eps = 0.0025;
      let gx = evalGlassMaskSdf(pPhys + vec2f(eps, 0.0), uv + vec2f(eps * physToUv.x, 0.0), physScale)
             - evalGlassMaskSdf(pPhys - vec2f(eps, 0.0), uv - vec2f(eps * physToUv.x, 0.0), physScale);
      let gy = evalGlassMaskSdf(pPhys + vec2f(0.0, eps), uv + vec2f(0.0, eps * physToUv.y), physScale)
             - evalGlassMaskSdf(pPhys - vec2f(0.0, eps), uv - vec2f(0.0, eps * physToUv.y), physScale);
      sdfGrad = normalize(vec2f(gx, gy) + vec2f(1e-5, 0.0));
      let squircle = evaluateSquircleSnellBevel(max(-sdf, 0.0), bevelBand, 1.5, params.curvature);
      bevelSnell = squircle.snellBend;
      bevelNormal = sdfGrad * clamp(squircle.slope * 0.62, 0.0, 1.3);
    }

    // Whisper-fine ~1px optical edge highlight tucked just inside the cut glass boundary.
    let rimThickness = max(pixelSize * 0.9, 0.0012);
    edgeRim = exp(-pow((sdf + rimThickness * 1.15) / (rimThickness * 1.35), 2.0)) * insideMask;
    // Ultra-subtle ~0.8px refractive edge attenuation right at the perimeter so bright backgrounds stay natural.
    outerContactEdge = smoothstep(-pixelSize * 2.2, 0.0, sdf) * insideMask;
  }

  // Dynamic tilt from drag momentum makes sliding the glass feel physical.
  let velTilt = clamp(params.dragVelocity, vec2f(-0.35), vec2f(0.35));

  var baseDisplace: vec2f;
  var localBlur: f32;
  var localFrost: f32;
  var disp: f32;
  var ribNormal2d: vec2f;
  var catchlight: f32;
  var grooveAmt: f32;
  var liquidRimMask: f32 = 0.0;
  var innerLipShade: f32 = 0.0;

  if (isLiquidProfile) {
    // 6: Physically-based Apple Liquid Glass — exact C1 convex squircle Snell refraction (IOR 1.5),
    // crystal-clear interior with optional center frost, jewel-sharp lens rim, environment Fresnel,
    // and opposing directional specular rim arcs.
    let distInside = max(-sdf, 0.0);
    let bevelT = clamp(distInside / max(bevelBand, 1e-4), 0.0, 1.0);

    // Inward Snell lensing along the curved squircle rim + subtle dome magnification scaled by slab thickness.
    let centerLens = -localP * (0.022 + 0.032 * params.curvature) * params.refraction * 3.8 * thickDepth;
    let rimRefract = -sdfGrad * bevelSnell * params.refraction * 2.35 * thick;
    let liquidWave = vec2f(
      sin(gridCoord.y * 0.25 + params.phaseOffset),
      cos(gridCoord.x * 0.25 + params.phaseOffset),
    ) * (length(velTilt) * 0.028) * (0.25 + 0.75 * bevelSnell);

    baseDisplace = (centerLens + rimRefract + liquidWave + velTilt * 0.026) * physToUv;

    // Key Apple Liquid Glass detail: keep the curved bevel lens optically sharper while frost softens the interior.
    localBlur = params.verticalBlur * mix(0.28, 1.0, smoothstep(0.0, 0.85, bevelT));
    localFrost = params.frost * mix(0.25, 1.0, smoothstep(0.0, 0.85, bevelT));

    // Dispersion scales strictly with Snell bend and slab thickness so the flat center stays fringe-free.
    disp = params.dispersion * (0.04 + 1.15 * bevelSnell) * (0.7 + 0.3 * thick);

    ribNormal2d = bevelNormal * 1.05 + localP * 0.08;
    catchlight = bevelSnell * (1.0 - smoothstep(-pixelSize * 1.6, 0.0, sdf) * 0.3);
    grooveAmt = bevelSnell * smoothstep(0.0, 0.45, bevelT) * 0.42;
    liquidRimMask = smoothstep(-bevelBand * 0.55, 0.0, sdf);
    innerLipShade = smoothstep(-bevelBand * 0.24, -bevelBand * 0.02, sdf) * (1.0 - edgeRim) * (0.7 + 0.3 * thickDepth);
  } else {
    // Primary refraction across 1D ribs or 2D hammered/pyramid facets + C-infinity squircle edge bevel!
    let surfaceThickScale = 0.65 + 0.35 * thick;
    let acrossRefract = surfaceNormal.x * params.refraction * surfaceThickScale + dot(velTilt, axisX) * 0.025;
    let alongRefract = surfaceNormal.y * params.refraction * surfaceThickScale + (edgeFactor - 0.5) * params.verticalShift + dot(velTilt, axisY) * 0.018;
    let bevelRefract = -sdfGrad * bevelSnell * params.refraction * 0.88 * thick;

    baseDisplace = (axisX * acrossRefract + axisY * alongRefract + bevelRefract) * physToUv;

    // Optical center of each flute/cell stays crisper while curved shoulders soften.
    localBlur = params.verticalBlur * (0.28 + 0.72 * edgeFactor * edgeFactor);
    localFrost = params.frost * (0.35 + 0.65 * edgeFactor);
    disp = params.dispersion * (0.75 + 0.25 * thick);

    ribNormal2d = (axisX * surfaceNormal.x + axisY * surfaceNormal.y) * 0.92 + bevelNormal * (0.55 * thickDepth);
    catchlight = surfaceCatchlight;
    grooveAmt = surfaceGroove;
    innerLipShade = smoothstep(-bevelBand * 0.35, -bevelBand * 0.04, sdf) * (1.0 - edgeRim) * 0.55 * thickDepth;
  }

  // Physical asymmetric chromatic dispersion: shorter wavelengths (blue) refract more strongly than red.
  var glassColor: vec3f;
  if (disp > 0.0005) {
    let uvR = uv + baseDisplace * (1.0 - disp * 0.65);
    let uvG = uv + baseDisplace;
    let uvB = uv + baseDisplace * (1.0 + disp * 1.0);

    let r = sampleOpticalBlur(uvR, axisX, axisY, localBlur, localFrost, physToUv, is2dProfile).r;
    let g = sampleOpticalBlur(uvG, axisX, axisY, localBlur, localFrost, physToUv, is2dProfile).g;
    let b = sampleOpticalBlur(uvB, axisX, axisY, localBlur, localFrost, physToUv, is2dProfile).b;
    glassColor = vec3f(r, g, b);
  } else {
    glassColor = sampleOpticalBlur(uv + baseDisplace, axisX, axisY, localBlur, localFrost, physToUv, is2dProfile);
  }

  // Physical glass lighting: 3D surface normal, Schlick Fresnel, content-tinted glare, and tactile inner lip.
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

  // Schlick Fresnel (F0 = 0.04 for IOR 1.5 glass): grazing bevels mirror surrounding backdrop light.
  let ndotv = clamp(normal3d.z, 0.0, 1.0);
  let schlickFresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

  // Subtle ambient occlusion in flute valleys / cell seams + tactile inner-edge thickness shading.
  let grooveDark = 1.0 - grooveAmt * params.grooveShadow * 0.36;
  let lipDark = 1.0 - innerLipShade * params.grooveShadow * 0.14;
  glassColor = glassColor * grooveDark * lipDark * params.glassBrightness;

  // Subtle vibrancy & Beer-Lambert tint absorption (deepens gently in thicker glass slabs).
  let tintMask = select(1.0, mix(0.45, 1.0, clamp(-sdf / max(bevelBand, 1e-4), 0.0, 1.0)), isLiquidProfile);
  let tintDepth = clamp(params.tintStrength * (0.72 + 0.28 * thick), 0.0, 0.55);
  glassColor = mix(glassColor, glassColor * params.tintColor + params.tintColor * 0.05, tintDepth * tintMask);

  // Environment reflection along grazing bevels (pulls nearby surrounding color into the glass edge!).
  if (params.mode < 2.5 && bevelSnell > 0.01) {
    let envUv = uv + sdfGrad * (0.032 + 0.025 * bevelSnell) * physToUv;
    let envColor = samplePhotoClamped(envUv);
    let envMix = schlickFresnel * bevelSnell * select(0.18, 0.34, isLiquidProfile);
    glassColor = mix(glassColor, envColor * 1.08 + vec3f(0.04), clamp(envMix, 0.0, 0.42));
  }

  // Content-tinted glare (brightens refracted hue slightly instead of washing dark areas chalky white).
  let luma = dot(glassColor, vec3f(0.299, 0.587, 0.114));
  let glareTint = mix(vec3f(1.0, 0.996, 0.99), normalize(glassColor + vec3f(0.28)), 0.24);
  let sheen = catchlight * params.specular * (0.16 + 0.42 * luma);

  // Soft cursor-following surface hover sheen (adds subtle tactile responsiveness across all glass styles).
  let ptrDist = length((uv - params.pointerUv) * physScale);
  let hoverGlow = exp(-ptrDist * ptrDist * 8.5) * params.specular * select(0.08, 0.16, isLiquidProfile);

  // Soft highlight shoulder roll-off prevents harsh clipping over bright sunlit photos.
  let glareAdd = glareTint * (spec * (0.45 + 0.55 * luma) + sheen + hoverGlow);
  glassColor += glareAdd * (1.0 - glassColor * 0.35);

  // Directional key + opposing counter-bounce specular rim arcs (delicate ~1px optical edge, never chalky).
  if (params.mode < 2.5 && (edgeRim > 0.001 || liquidRimMask > 0.001 || outerContactEdge > 0.001)) {
    let dirAlign = dot(sdfGrad, lightDir.xy);
    let keyArc = pow(smoothstep(-0.1, 0.95, dirAlign), 1.4);
    let bounceArc = pow(smoothstep(-0.1, 0.95, -dirAlign), 1.6) * 0.36;
    let directionalRim = 0.08 + 0.92 * (keyArc + bounceArc);
    let specScale = clamp(0.45 + params.specular * 1.6, 0.35, 1.15);

    // Gentle grazing glass edge absorption on unlit portions keeps edges crisp over bright backgrounds.
    let unlitEdge = (1.0 - clamp(keyArc + bounceArc, 0.0, 1.0)) * outerContactEdge;
    glassColor *= 1.0 - unlitEdge * 0.08;

    if (isLiquidProfile) {
      let rimGlow = edgeRim * (0.04 + 0.34 * directionalRim) * specScale
        + liquidRimMask * schlickFresnel * 0.14 * directionalRim;
      glassColor += glareTint * rimGlow * (1.0 - glassColor * 0.45);
    } else if (edgeRim > 0.001) {
      glassColor += mix(vec3f(0.96, 0.985, 1.0), glareTint, 0.42)
        * edgeRim
        * (0.04 + 0.22 * directionalRim)
        * specScale
        * (1.0 - glassColor * 0.4);
    }
  }

  if (params.transparentBg > 0.5) {
    let shadowAlpha = clamp(shadowAmt * 0.72, 0.0, 0.42);
    let outAlpha = mix(shadowAlpha, 1.0, insideMask);
    let premulRgb = clamp(glassColor, vec3f(0.0), vec3f(1.0)) * insideMask;
    return vec4f(premulRgb, outAlpha);
  }

  let finalColor = mix(bgColor, glassColor, insideMask);
  return vec4f(clamp(finalColor, vec3f(0.0), vec3f(1.0)), 1.0);
}
