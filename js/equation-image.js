// ═══════════════════════════════════════════════════════════
// Equation Image Export (KaTeX preview → PNG)
// ═══════════════════════════════════════════════════════════
// The rendered KaTeX markup is placed in an SVG <foreignObject> together with the KaTeX
// stylesheet, then rasterized on a canvas. An SVG image cannot load external files, so the
// fonts the equation uses are inlined as data URLs.
// Lay out at export resolution. WebKit does not consistently apply viewBox
// scaling to foreignObject text and the nested SVGs used for radicals.
const EQUATION_IMAGE_FONT_PX = 48;
const EQUATION_IMAGE_FONT_WAIT_MS = 3000;
// Shared by the off-screen measuring frame and the SVG frame so both lay out identically.
// font-size/line-height 0 keep the frame's own text metrics out of the line box.
const EQUATION_IMAGE_FRAME_STYLE = "display:inline-block;padding:24px;font-size:0;line-height:0;color:#000;white-space:nowrap;";

function collectFontFamilies(root) {
  const families = new Set();
  for (const element of [root, ...root.querySelectorAll("*")]) {
    families.add(getComputedStyle(element).fontFamily.split(",")[0].replace(/["']/g, "").trim());
  }
  return families;
}

// SVG images cannot fetch external files. Reuse the page's embedded WOFF2 data,
// stripping unused families to keep the temporary SVG small.
function buildSelfContainedKatexCss(usedFamilies) {
  const css = document.getElementById("katex-style").textContent;
  if (!css) throw new Error("KaTeX stylesheet not found");
  return css.replace(/@font-face\s*{[^}]*}/g, face => {
    const family = face.match(/font-family:\s*([^;}]+)/)[1].replace(/["']/g, "").trim();
    return usedFamilies.has(family) ? face : "";
  });
}

function escapeXmlText(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to render equation image"));
    image.src = src;
  });
}

// Renders a KaTeX element (span.katex) to a PNG blob with a white background.
async function renderEquationToPng(katexElement) {
  const clone = katexElement.cloneNode(true);
  const mathml = clone.querySelector(".katex-mathml");
  if (mathml) mathml.remove();
  clone.style.fontSize = `${EQUATION_IMAGE_FONT_PX}px`;

  const frame = document.createElement("div");
  frame.style.cssText = `position:fixed;left:-100000px;top:0;${EQUATION_IMAGE_FRAME_STYLE}`;
  frame.appendChild(clone);
  document.body.appendChild(frame);
  let width, height, families;
  try {
    // Laying out the clone starts loading any KaTeX fonts not used on the page yet; measuring
    // before they arrive would size the image with fallback-font metrics and clip it.
    frame.getBoundingClientRect();
    await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, EQUATION_IMAGE_FONT_WAIT_MS))]);
    const rect = frame.getBoundingClientRect();
    width = Math.ceil(rect.width);
    height = Math.ceil(rect.height);
    families = collectFontFamilies(clone);
  } finally {
    frame.remove();
  }

  const css = buildSelfContainedKatexCss(families);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`
    + `<foreignObject width="${width}" height="${height}">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" style="${EQUATION_IMAGE_FRAME_STYLE}">`
    + `<style>${escapeXmlText(`*{box-sizing:border-box}${css}`)}</style>`
    + new XMLSerializer().serializeToString(clone)
    + `</div></foreignObject></svg>`;
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);

  // WebKit can fire load before embedded fonts have painted on the first export.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG encoding failed")), "image/png");
  });
}
