import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { areAllowedImageDimensions, hasImageHeader, isAllowedImage, isProfilePhoto } from './imagePolicy';

export async function choosePhoto() {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], exif: false });
  if (result.canceled) return null;
  const source = result.assets[0];
  if (!source || !source.uri.startsWith('file://') || !areAllowedImageDimensions(source.width, source.height)) {
    throw new Error('Imagem incompatível');
  }
  const file = new File(source.uri);
  if (!isAllowedImage(source.mimeType, source.fileName ?? source.uri, file.size)) throw new Error('Imagem incompatível');
  const handle = file.open();
  try {
    if (!hasImageHeader(handle.readBytes(Math.min(file.size, 32)))) throw new Error('Imagem incompatível');
  } finally { handle.close(); }
  const side = Math.min(source.width, source.height);
  const context = ImageManipulator.manipulate(source.uri);
  context.crop({ originX: Math.floor((source.width - side) / 2), originY: Math.floor((source.height - side) / 2), width: side, height: side });
  context.resize({ width: 256, height: 256 });
  try {
    const rendered = await context.renderAsync();
    try {
      const image = await rendered.saveAsync({ compress: 0.78, format: SaveFormat.JPEG, base64: true });
      try {
        const photo = `data:image/jpeg;base64,${image.base64 ?? ''}`;
        if (!isProfilePhoto(photo)) throw new Error('Imagem incompatível');
        return photo;
      } finally { try { new File(image.uri).delete(); } catch { /* The generated file is in the system cache. */ } }
    } finally { rendered.release(); }
  } finally { context.release(); }
}
