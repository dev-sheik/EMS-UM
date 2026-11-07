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
