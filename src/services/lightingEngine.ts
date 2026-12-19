export interface ExtractedColors {
  primary: string;
  secondary: string;
  accent: string;
  darkBg: string;
}

export function extractDominantColorsFromImage(
  imgElement: HTMLImageElement,
  fallbackPrimary = '#6366f1',
  fallbackSecondary = '#ec4899'
): Promise<ExtractedColors> {
  return new Promise((resolve) => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return resolve({
          primary: fallbackPrimary,
          secondary: fallbackSecondary,
          accent: '#8b5cf6',
          darkBg: '#090a0f',
        });
      }

      canvas.width = 64;
      canvas.height = 64;
      ctx.drawImage(imgElement, 0, 0, 64, 64);

      const imageData = ctx.getImageData(0, 0, 64, 64).data;
      const colorBuckets: { r: number; g: number; b: number; count: number; sat: number }[] = [];

      for (let i = 0; i < imageData.length; i += 16) {
        const r = imageData[i];
        const g = imageData[i + 1];
        const b = imageData[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        const bright = (r + g + b) / 3;

        // Skip nearly pure black and pure white
        if (bright > 25 && bright < 240 && sat > 0.15) {
          colorBuckets.push({ r, g, b, count: 1, sat });
        }
      }

      if (colorBuckets.length === 0) {
        return resolve({
          primary: fallbackPrimary,
          secondary: fallbackSecondary,
          accent: '#8b5cf6',
          darkBg: '#090a0f',
        });
      }

      // Sort by saturation and brightness product
      colorBuckets.sort((a, b) => b.sat - a.sat);

      const toHex = (c: { r: number; g: number; b: number }) =>
        `#${[c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

      // Pick secondary color with strong visual contrast from primary
      const p = colorBuckets[0];
      let s = colorBuckets[Math.floor(colorBuckets.length * 0.45)] || colorBuckets[0];
      let bestDist = -1;
      for (let i = 1; i < colorBuckets.length; i += Math.max(1, Math.floor(colorBuckets.length / 40))) {
        const c = colorBuckets[i];
        const dist = Math.abs(c.r - p.r) + Math.abs(c.g - p.g) + Math.abs(c.b - p.b);
        if (dist > bestDist && c.sat > 0.2) {
          bestDist = dist;
          s = c;
        }
      }
      const a = colorBuckets[Math.floor(colorBuckets.length * 0.8)] || s;

      resolve({
        primary: toHex(p),
        secondary: toHex(s),
        accent: toHex(a),
        darkBg: `#${[p.r * 0.15, p.g * 0.15, p.b * 0.15].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`,
      });
    } catch {
      resolve({
        primary: fallbackPrimary,
        secondary: fallbackSecondary,
        accent: '#8b5cf6',
        darkBg: '#090a0f',
      });
    }
  });
}
