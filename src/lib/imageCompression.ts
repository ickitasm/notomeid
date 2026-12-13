/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CompressedImageResult {
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  previewUrl: string;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024; // 20 MB guard before downsampling

export function validateImageFile(file: File): string | null {
  if (!file) return 'Berkas gambar tidak ditemukan.';
  if (!file.type || (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) && !file.type.startsWith('image/'))) {
    return 'Format berkas tidak didukung. Gunakan gambar JPG, PNG, atau WebP.';
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    return 'Ukuran berkas terlalu besar (maksimum 20 MB sebelum kompresi).';
  }
  return null;
}

export function isSafeImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return true;
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; objectUrl: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, objectUrl });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca data gambar.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // Fallback to JPEG if browser cannot encode WebP
        if (mimeType === 'image/webp') {
          canvas.toBlob(
            (fallbackBlob) => {
              if (fallbackBlob) resolve(fallbackBlob);
              else reject(new Error('Gagal mengompresi gambar di browser.'));
            },
            'image/jpeg',
            0.8
          );
          return;
        }
        reject(new Error('Gagal mengompresi gambar di browser.'));
      },
      mimeType,
      quality
    );
  });
}

/**
 * Compress a feed photo client-side using HTML5 Canvas to WebP (quality 0.8, JPEG fallback),
 * preserving natural aspect ratio with longest edge capped at 1080px.
 */
export async function compressFeedPhotoToWebP(
  file: File,
  maxDimension = 1080,
  quality = 0.8
): Promise<CompressedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const { img, objectUrl } = await loadImageElement(file);

  try {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    let targetW = srcW;
    let targetH = srcH;
    const longest = Math.max(srcW, srcH);
    if (longest > maxDimension) {
      const scale = maxDimension / longest;
      targetW = Math.max(1, Math.round(srcW * scale));
      targetH = Math.max(1, Math.round(srcH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Konteks kanvas browser tidak tersedia.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await canvasToBlob(canvas, 'image/webp', quality);
    const previewUrl = URL.createObjectURL(blob);

    return {
      blob,
      width: targetW,
      height: targetH,
      sizeBytes: blob.size,
      mimeType: blob.type || 'image/webp',
      previewUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compress and center-crop an avatar image to 256x256 WebP (quality 0.75).
 */
export async function compressAvatarToWebP(
  file: File,
  size = 256,
  quality = 0.75
): Promise<CompressedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const { img, objectUrl } = await loadImageElement(file);

  try {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    const cropSize = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - cropSize) / 2);
    const sy = Math.floor((srcH - cropSize) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Konteks kanvas browser tidak tersedia.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, size, size);

    const blob = await canvasToBlob(canvas, 'image/webp', quality);
    const previewUrl = URL.createObjectURL(blob);

    return {
      blob,
      width: size,
      height: size,
      sizeBytes: blob.size,
      mimeType: blob.type || 'image/webp',
      previewUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
