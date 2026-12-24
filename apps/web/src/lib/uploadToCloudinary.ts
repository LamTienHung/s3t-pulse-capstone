import { CloudinaryUploadSchema, type CloudinaryUpload, type SignResponse } from '../schemas/post';

// Step 2 of the direct-upload flow: browser → Cloudinary, the api never sees the bytes.
// XMLHttpRequest is used instead of fetch because only XHR reports upload progress.
// Works for images (posts) and videos (reels): the signed uploadUrl decides which.
export function uploadToCloudinary(
  file: File,
  sign: SignResponse,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<CloudinaryUpload> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload aborted', 'AbortError'));
      return;
    }

    // Native FormData: the browser sets the multipart boundary itself (no 'form-data' package)
    const body = new FormData();
    for (const [name, value] of Object.entries(sign.fields)) body.append(name, String(value));
    body.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', sign.uploadUrl);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };

    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`Upload failed (HTTP ${xhr.status})`));
        return;
      }
      try {
        // Runtime parse boundary on the third-party response
        resolve(CloudinaryUploadSchema.parse(JSON.parse(xhr.responseText)));
      } catch {
        reject(new Error('Unexpected response from the media host'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'));

    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}