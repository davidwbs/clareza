const maxImageBytes = 20 * 1024 * 1024;
const maxImagePixels = 36_000_000;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

export function isAllowedImage(type: string | undefined, name: string | undefined, bytes: number) {
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > maxImageBytes) return false;
  if (type && type !== 'application/octet-stream') return allowedTypes.has(type.toLowerCase());
  return /\.(jpe?g|png|webp|heic|heif)$/i.test(name ?? '');
}

export function areAllowedImageDimensions(width: number, height: number) {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height)
    && width > 0 && height > 0 && width * height <= maxImagePixels;
}

export function hasImageHeader(bytes: Uint8Array) {
  const at = (offset: number, value: string) => [...value].every((char, position) => bytes[offset + position] === char.charCodeAt(0));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes[0] === 0x89 && at(1, 'PNG\r\n\x1a\n')) return true;
  if (at(0, 'RIFF') && at(8, 'WEBP')) return true;
  return at(4, 'ftyp') && ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].some(brand => at(8, brand));
}

export function isProfilePhoto(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 400_000
    && /^data:image\/jpeg;base64,\/9j\/[\w+/]+={0,2}$/.test(value);
}
