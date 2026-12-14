import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

const RTDB_BASE = 'https://ioniccourse2023-default-rtdb.firebaseio.com';

/** PDFs can't be shrunk, so they get a hard size limit. */
const MAX_PDF_BYTES = 600 * 1024;
/** Photos are shrunk before saving, so the original can be large. */
const MAX_IMAGE_INPUT_BYTES = 20 * 1024 * 1024;
/** Longest allowed data URL (about 520 KB of image). */
const MAX_DATAURL_CHARS = 700000;

export interface ProofUpload {
  fileName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('read'));
    img.onload = () => resolve(img);
    img.src = src;
  });
}

/** Shrinks a photo to a JPEG that fits the size limit (tries smaller sizes if needed). */
async function shrinkImage(file: File): Promise<string> {
  const img = await loadImage(await readAsDataUrl(file));
  const attempts: number[][] = [[1600, 0.8], [1280, 0.7], [1000, 0.6]];

  for (const [maxSide, quality] of attempts) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('read');
    }
    ctx.fillStyle = '#fff'; // PNGs with transparency become white instead of black
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_DATAURL_CHARS) {
      return dataUrl;
    }
  }
  throw new Error('size');
}

/**
 * Proof of a bank transfer / deposit.
 * The file lives in its own node (paymentProofs/{uid}), NOT inside users/{uid}:
 * the admin lists every user in one request, so a large file there would slow it down.
 */
@Injectable({
  providedIn: 'root'
})
export class PaymentProofService {
  constructor(private http: HttpClient) {}

  /** Checks the chosen file and prepares it. Throws Error('type' | 'size' | 'read'). */
  async prepare(file: File): Promise<ProofUpload> {
    const isPdf = file.type === 'application/pdf';
    const isImage = file.type.startsWith('image/');
    if (!isPdf && !isImage) {
      throw new Error('type');
    }

    if (isPdf) {
      if (file.size > MAX_PDF_BYTES) {
        throw new Error('size');
      }
      return {
        fileName: file.name,
        mimeType: 'application/pdf',
        size: file.size,
        dataUrl: await readAsDataUrl(file)
      };
    }

    if (file.size > MAX_IMAGE_INPUT_BYTES) {
      throw new Error('size');
    }
    const dataUrl = await shrinkImage(file);
    return {
      fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg',
      mimeType: 'image/jpeg',
      size: Math.round(dataUrl.length * 0.75),
      dataUrl
    };
  }

  /** Saves (or replaces) the user's proof. Emits true on success, false on failure. */
  save$(uid: string, token: string, proof: ProofUpload): Observable<boolean> {
    const body = {
      meta: {
        fileName: proof.fileName,
        mimeType: proof.mimeType,
        size: proof.size,
        uploadedAt: new Date().toISOString()
      },
      data: proof.dataUrl
    };
    return this.http
      .put(`${RTDB_BASE}/paymentProofs/${uid}.json?auth=${token}`, body)
      .pipe(
        map(() => true),
        catchError(err => {
          console.error('[PaymentProofService] save failed:', err);
          return of(false);
        })
      );
  }
}
