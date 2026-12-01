import { firebaseAuth } from './firebase';

const R2_PUBLIC_URL = import.meta.env.VITE_R2_PUBLIC_URL as string | undefined;

export interface R2Upload {
  assetId: string;
  key: string;
  glbUrl: string;
}

function getWorkerUrl(path: string): string {
  if (!R2_PUBLIC_URL) {
    throw new Error('Configura VITE_R2_PUBLIC_URL con la URL del Worker de Cloudflare R2.');
  }
  return new URL(path, `${R2_PUBLIC_URL.replace(/\/+$/, '')}/`).toString();
}

export function isR2ThumbnailUrl(value: string, assetId: string): boolean {
  try {
    const url = new URL(value);
    const workerOrigin = new URL(getWorkerUrl('/')).origin;
    return url.origin === workerOrigin
      && (url.pathname === `/assets/${assetId}/thumbnail.png`
        || url.pathname === `/assets/${assetId}/thumbnail.jpg`
        || url.pathname === `/assets/${assetId}/thumbnail.webp`);
  } catch {
    return false;
  }
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error('Inicia sesión para publicar un modelo.');
  return { Authorization: `Bearer ${await user.getIdToken()}` };
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const result: unknown = await response.json();
  if (typeof result !== 'object' || result === null || Array.isArray(result)) {
    throw new Error('El Worker de R2 devolvió una respuesta inválida.');
  }
  const body = result as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(typeof body.error === 'string' ? body.error : `R2 respondió HTTP ${response.status}.`);
  }
  return body;
}

async function uploadToR2(
  file: File,
  assetId: string,
  fileName: 'model.glb' | 'thumbnail.png' | 'thumbnail.jpg' | 'thumbnail.webp',
  contentType: string,
  maxBytes: number,
): Promise<string> {
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error(`${fileName} excede el tamaño permitido (${Math.floor(maxBytes / (1024 * 1024))} MB).`);
  }
  const headers = new Headers(await getAuthHeaders());
  headers.set('Content-Type', 'application/json');
  const ticketResponse = await fetch(getWorkerUrl(`/upload-url/${assetId}`), {
    method: 'POST',
    headers,
    body: JSON.stringify({ fileName, contentType, size: file.size }),
  });
  const ticket = await readJson(ticketResponse);
  if (typeof ticket.uploadUrl !== 'string' || typeof ticket.key !== 'string') {
    throw new Error('El Worker de R2 no devolvió una URL de carga válida.');
  }

  const uploadResponse = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  });
  if (!uploadResponse.ok) {
    throw new Error(`R2 rechazó la carga de ${fileName} (HTTP ${uploadResponse.status}).`);
  }
  return ticket.key;
}

export async function uploadGLB(file: File): Promise<R2Upload> {
  if (!file.name.toLowerCase().endsWith('.glb')) {
    throw new Error('Selecciona un archivo terminado en .glb.');
  }
  const assetId = crypto.randomUUID();
  const key = await uploadToR2(
    file,
    assetId,
    'model.glb',
    'model/gltf-binary',
    100 * 1024 * 1024,
  );
  return {
    assetId,
    key,
    glbUrl: getWorkerUrl(`/assets/${assetId}/model.glb`),
  };
}

export async function uploadThumbnail(file: File, assetId: string): Promise<string> {
  const contentType = file.type;
  const fileName = contentType === 'image/png' ? 'thumbnail.png'
    : contentType === 'image/jpeg' ? 'thumbnail.jpg'
      : contentType === 'image/webp' ? 'thumbnail.webp'
      : '';
  if (!fileName) throw new Error('La miniatura debe ser PNG, JPG o WebP.');
  await uploadToR2(file, assetId, fileName, contentType, 5 * 1024 * 1024);
  return getWorkerUrl(`/assets/${assetId}/${fileName}`);
}

export async function getGLBUrl(assetId: string): Promise<string> {
  const headers = new Headers();
  const user = firebaseAuth?.currentUser;
  if (user) headers.set('Authorization', `Bearer ${await user.getIdToken()}`);
  const downloadUrl = new URL(getWorkerUrl(`/download-url/${assetId}`));
  downloadUrl.searchParams.set('file', 'model.glb');
  const response = await fetch(downloadUrl, { headers });
  const result = await readJson(response);
  if (typeof result.url !== 'string') throw new Error('El Worker de R2 no devolvió una URL de descarga.');
  return result.url;
}

export async function deleteR2Asset(assetId: string): Promise<void> {
  const headers = new Headers(await getAuthHeaders());
  const response = await fetch(getWorkerUrl(`/assets/${assetId}`), { method: 'DELETE', headers });
  await readJson(response);
}
