// Generates the gradient assets we'll embed into the deck.
// pptxgenjs can't render CSS gradients natively, so we rasterize the few visual
// flourishes (orbs, hero glow, gradient text wordmark) as PNGs once and reuse
// them across slides.

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const OUT_DIR = path.join(__dirname, "assets");
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

const INDIGO = "#6366F1";
const FUCHSIA = "#D946EF";
const CYAN = "#22D3EE";
const NAVY = "#0A0A14";

function writeSvg(name, svg, size) {
  const out = path.join(OUT_DIR, name);
  return sharp(Buffer.from(svg)).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out).then(() => out);
}

function writeSvgRect(name, svg, w, h) {
  const out = path.join(OUT_DIR, name);
  return sharp(Buffer.from(svg)).resize(w, h, { fit: "fill", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out).then(() => out);
}

// 1. Gradient orb: a soft radial blob used on cover + closing slides.
const orbSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">
  <defs>
    <radialGradient id="g" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${INDIGO}" stop-opacity="1" />
      <stop offset="45%" stop-color="${FUCHSIA}" stop-opacity="0.85" />
      <stop offset="80%" stop-color="${CYAN}" stop-opacity="0.35" />
      <stop offset="100%" stop-color="${NAVY}" stop-opacity="0" />
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="20"/></filter>
  </defs>
  <circle cx="500" cy="500" r="460" fill="url(#g)" filter="url(#blur)" />
  <circle cx="500" cy="500" r="280" fill="url(#g)" opacity="0.6" />
</svg>`;

// 2. Hero glow: corner-to-corner soft diffusion behind big text.
const heroGlowSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080">
  <defs>
    <radialGradient id="a" cx="20%" cy="20%" r="60%">
      <stop offset="0%" stop-color="${INDIGO}" stop-opacity="0.55" />
      <stop offset="60%" stop-color="${INDIGO}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="b" cx="85%" cy="80%" r="55%">
      <stop offset="0%" stop-color="${FUCHSIA}" stop-opacity="0.45" />
      <stop offset="60%" stop-color="${FUCHSIA}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="c" cx="50%" cy="50%" r="80%">
      <stop offset="0%" stop-color="${CYAN}" stop-opacity="0.18" />
      <stop offset="70%" stop-color="${CYAN}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="${NAVY}" />
  <rect width="1920" height="1080" fill="url(#a)" />
  <rect width="1920" height="1080" fill="url(#b)" />
  <rect width="1920" height="1080" fill="url(#c)" />
</svg>`;

// 3. Subtle dark background with a faint grid — used for non-hero slides to keep
//    a consistent "control surface" feel without being noisy.
const gridBgSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080">
  <defs>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
      <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#FFFFFF" stroke-opacity="0.025" stroke-width="1"/>
    </pattern>
    <radialGradient id="vignette" cx="50%" cy="40%" r="65%">
      <stop offset="0%" stop-color="${INDIGO}" stop-opacity="0.10" />
      <stop offset="100%" stop-color="${NAVY}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="${NAVY}" />
  <rect width="1920" height="1080" fill="url(#vignette)" />
  <rect width="1920" height="1080" fill="url(#grid)" />
</svg>`;

// 4. Gradient text — wordmark for hero / reveal / closing slides.
function gradientWordmarkSvg(text, fontSize = 280) {
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 ${fontSize + 80}">
  <defs>
    <linearGradient id="t" x1="0%" y1="0%" x2="100%" y2="60%">
      <stop offset="0%" stop-color="${INDIGO}" />
      <stop offset="50%" stop-color="${FUCHSIA}" />
      <stop offset="100%" stop-color="${CYAN}" />
    </linearGradient>
  </defs>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
        font-family="Inter, Helvetica, Arial, sans-serif"
        font-weight="800" font-size="${fontSize}"
        fill="url(#t)" letter-spacing="-8">${text}</text>
</svg>`;
}

// 5. Thin gradient line — used as a separator on a few slides for premium feel.
const gradientLineSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 8">
  <defs>
    <linearGradient id="l" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${INDIGO}" stop-opacity="0" />
      <stop offset="50%" stop-color="${FUCHSIA}" stop-opacity="1" />
      <stop offset="100%" stop-color="${CYAN}" stop-opacity="0" />
    </linearGradient>
  </defs>
  <rect x="0" y="3" width="1600" height="2" fill="url(#l)" />
</svg>`;

// 6. A small glowing node — used in graph / network slides.
function glowDotSvg(color) {
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <radialGradient id="d" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${color}" stop-opacity="1" />
      <stop offset="40%" stop-color="${color}" stop-opacity="0.5" />
      <stop offset="100%" stop-color="${color}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#d)" />
  <circle cx="50" cy="50" r="12" fill="${color}" />
</svg>`;
}

(async () => {
  await Promise.all([
    writeSvg("orb-large.png", orbSvg, 1000),
    writeSvg("orb-small.png", orbSvg, 400),
    writeSvgRect("hero-glow.png", heroGlowSvg, 1920, 1080),
    writeSvgRect("grid-bg.png", gridBgSvg, 1920, 1080),
    writeSvgRect("gradient-line.png", gradientLineSvg, 1600, 8),
    writeSvgRect("wordmark-onboardr-hero.png", gradientWordmarkSvg("Onboardr", 280), 1600, 360),
    writeSvgRect("wordmark-onboardr-mid.png", gradientWordmarkSvg("Onboardr.", 180), 1600, 240),
    writeSvg("dot-indigo.png", glowDotSvg(INDIGO), 100),
    writeSvg("dot-fuchsia.png", glowDotSvg(FUCHSIA), 100),
    writeSvg("dot-cyan.png", glowDotSvg(CYAN), 100),
  ]);
  console.log("assets written to", OUT_DIR);
})();
