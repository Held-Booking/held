export const PHOTO_MAX_BYTES = 1_500_000;
export const PHOTO_EDGE = 800;
export const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function typeOk(file: File) {
  if (PHOTO_TYPES.has(file.type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that photo."));
    };
    image.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not save the photo."));
      },
      "image/jpeg",
      quality,
    );
  });
}

/** Center-square crop, shrink, and JPEG-compress so the booking page stays light. */
export async function squarePagePhoto(file: File) {
  if (!typeOk(file)) {
    throw new Error("Use a JPG, PNG, or WebP photo.");
  }
  const image = await loadImage(file);
  const side = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
  if (side < 32) throw new Error("Pick a clearer photo.");
  const sx = ((image.naturalWidth || image.width) - side) / 2;
  const sy = ((image.naturalHeight || image.height) - side) / 2;
  const edge = Math.min(PHOTO_EDGE, side);
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the photo.");
  ctx.drawImage(image, sx, sy, side, side, 0, 0, edge, edge);

  let quality = 0.85;
  let blob = await toBlob(canvas, quality);
  while (blob.size > PHOTO_MAX_BYTES && quality > 0.45) {
    quality -= 0.1;
    blob = await toBlob(canvas, quality);
  }
  if (blob.size > PHOTO_MAX_BYTES) {
    throw new Error("Keep the photo under 1.5 MB so the page stays fast.");
  }
  return new File([blob], "page.jpg", { type: "image/jpeg" });
}
