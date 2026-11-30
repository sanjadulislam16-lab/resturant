export const DISH_PRESET_IMAGES = [
  { label: 'Butter Masala', url: '/src/assets/images/dish_butter_masala_1795067719023.jpg' },
  { label: 'Wood-Fired Pizza', url: '/src/assets/images/dish_woodfired_pizza_1795067719155.jpg' },
  { label: 'Clay-Pot Biryani', url: '/src/assets/images/dish_hyderabadi_biryani_1795067718103.jpg' },
  { label: 'Smash Burger', url: '/src/assets/images/dish_wagyu_burger_1795067718657.jpg' },
  { label: 'Lassi & Desserts', url: '/src/assets/images/dish_drinks_desserts_1795067719027.jpg' },
  { label: 'Hearth Feast', url: '/src/assets/images/hero_saffron_ember_1795067718969.jpg' },
] as const;

export function isValidDishImageUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) return true;
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeDishImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isValidDishImageUrl(trimmed) ? trimmed : null;
}

export async function compressDishImageFile(file: File, maxDimension = 960, quality = 0.82): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be smaller than 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  // Resize & compress via canvas in browser so PostgreSQL & JSON payloads stay compact
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
