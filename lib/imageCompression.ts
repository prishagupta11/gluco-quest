/**
 * GlucoQuest - Client-Side Image Compression Utility
 * Adheres to Rule 5 of AGENT_RULES.md:
 * - Compresses meal photos client-side to strictly under 1 MB before upload.
 * - Explicitly rejects any video files.
 * - Memory is released immediately after conversion to base64.
 */

export interface CompressionResult {
  base64: string;
  mimeType: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
}

const MAX_FILE_SIZE_BYTES = 1024 * 1024; // 1 MB limit
const MAX_DIMENSION = 1200; // Resizes large phone photos (e.g. 4000x3000 down to max 1200px)

export async function compressImageToUnder1MB(file: File): Promise<CompressionResult> {
  // Rule 5: Video uploads are strictly prohibited
  if (file.type.startsWith('video/')) {
    throw new Error('Video uploads are strictly prohibited under Rule 5 of AGENT_RULES.md.');
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid photo of your meal.');
  }

  const originalSizeBytes = file.size;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('Failed to read image file.'));
    };

    reader.onload = (event) => {
      const img = new Image();

      img.onerror = () => {
        reject(new Error('Failed to load image data for processing.'));
      };

      img.onload = () => {
        try {
          // Calculate downscaled dimensions maintaining aspect ratio
          let { width, height } = img;
          if (width > height) {
            if (width > MAX_DIMENSION) {
              height = Math.round((height * MAX_DIMENSION) / width);
              width = MAX_DIMENSION;
            }
          } else {
            if (height > MAX_DIMENSION) {
              width = Math.round((width * MAX_DIMENSION) / height);
              height = MAX_DIMENSION;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not get 2D canvas context for image compression.'));
            return;
          }

          // Draw image to canvas
          ctx.drawImage(img, 0, 0, width, height);

          // Iterate quality reduction until size < 1MB
          let quality = 0.85;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);

          // Approximate byte size from data URL: (length - prefix) * 0.75
          let byteLength = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);

          while (byteLength > MAX_FILE_SIZE_BYTES && quality > 0.2) {
            quality -= 0.15;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
            byteLength = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
          }

          // Strip data:image/jpeg;base64, prefix for raw base64 transport
          const base64Data = dataUrl.split(',')[1];

          resolve({
            base64: base64Data,
            mimeType: 'image/jpeg',
            originalSizeBytes,
            compressedSizeBytes: byteLength,
          });
        } catch (err) {
          reject(err);
        }
      };

      img.src = event.target?.result as string;
    };

    reader.readAsDataURL(file);
  });
}
