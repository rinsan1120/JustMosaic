import { outputCanvas } from './scene.js?v=10';

const MIME_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function buildOutputName(originalName, mimeType) {
  const extension = MIME_EXTENSIONS[mimeType] || "png";
  const base = originalName.replace(/\.[^.]+$/, "") || "image";
  return `${base}_mosaic.${extension}`;
}

// Output scale is applied only at export time; editing resolution never changes.
export function scaledDimensions(width, height, scale = 1) {
  if (!(scale < 1)) return { width, height };
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function scaleCanvas(canvas, scale) {
  if (!(scale < 1)) return canvas;
  const { width, height } = scaledDimensions(canvas.width, canvas.height, scale);
  const output = document.createElement("canvas");
  output.width = width; output.height = height;
  const ctx = output.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, width, height);
  return output;
}

export async function exportImage(state, originalName, mimeType, scale = 1) {
  const canvas = scaleCanvas(outputCanvas(state, mimeType), scale);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("ENCODE_FAILED")), mimeType, mimeType === "image/jpeg" ? 0.98 : undefined);
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = buildOutputName(originalName, mimeType);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
