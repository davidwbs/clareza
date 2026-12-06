import { areAllowedImageDimensions, hasImageHeader, isAllowedImage, isProfilePhoto } from '../src/imagePolicy';

export function choosePhoto(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
    picker.hidden = true;
    document.body.append(picker);
    picker.addEventListener('cancel', () => { picker.remove(); resolve(null); }, { once: true });
    picker.addEventListener('change', async () => {
      const file = picker.files?.[0];
      picker.remove();
      if (!file) { resolve(null); return; }
      try {
        if (!isAllowedImage(file.type, file.name, file.size)) throw new Error('Imagem incompatível');
        if (!hasImageHeader(new Uint8Array(await file.slice(0, 32).arrayBuffer()))) throw new Error('Imagem incompatível');
        const image = await createImageBitmap(file);
        try {
          if (!areAllowedImageDimensions(image.width, image.height)) throw new Error('Imagem grande demais');
          const side = Math.min(image.width, image.height);
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 256;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Foto indisponível');
          context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
          const photo = canvas.toDataURL('image/jpeg', 0.78);
          if (!isProfilePhoto(photo)) throw new Error('Imagem incompatível');
          resolve(photo);
        } finally { image.close(); }
      } catch (error) { reject(error); }
    }, { once: true });
    picker.click();
  });
}
