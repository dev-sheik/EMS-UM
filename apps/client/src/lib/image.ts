const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
/** Longest allowed picture, as a data URL (about 220 KB of image). Must stay under the server's limit. */
const MAX_DATA_URL = 300_000;

/**
 * Shrinks a logo or signature to a PNG data URL, keeping transparency. It tries smaller sizes until the result
 * fits the storage limit. Throws a message that says exactly why a picture was refused.
 */
export async function toPngDataUrl(file: File, maxSize = 400): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    const kind = file.type || 'unknown type';
    throw new Error(`"${file.name}" is not supported (${kind}). Only PNG, JPEG and WebP pictures can be uploaded.`);
  }
  if (file.size === 0) throw new Error(`"${file.name}" is an empty file. Choose a different picture.`);
  if (file.size > 15 * 1024 * 1024) {
    throw new Error(`"${file.name}" is ${kb(file.size)}, over the 15 MB limit for choosing a picture. Resize it first.`);
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`"${file.name}" could not be opened. The file may be damaged or not really a ${file.type.slice(6).toUpperCase()} picture.`);
  }
  try {
    let url = '';
    for (const size of [maxSize, 300, 200, 150]) {
      const scale = Math.min(1, size / bitmap.width, size / bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('This browser could not prepare the picture (canvas is unavailable).');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      url = canvas.toDataURL('image/png');
      if (url.length <= MAX_DATA_URL) return url;
    }
    throw new Error(
      `"${file.name}" is a photo-like picture with too many colours. Even after shrinking it is ${kb(url.length)}, ` +
        `over the ${kb(MAX_DATA_URL)} limit. Use a flat-colour logo or a signature on a plain background.`,
    );
  } finally {
    bitmap.close();
  }
}

/**
 * Shrinks a picked picture to passport size (at most 450 x 600, JPEG) in the browser, so phone photos of several
 * megabytes are small before they are sent. Throws a readable message when the file is not a picture.
 */
export async function toPassportJpeg(file: File, maxWidth = 450, maxHeight = 600, quality = 0.88): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a picture file (JPEG, PNG or WebP).');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('That picture could not be read. Try a JPEG or PNG.');
  }
  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot prepare the picture.');
  // A transparent PNG would turn black as a JPEG; put it on white.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('This browser cannot prepare the picture.');
  return blob;
}
