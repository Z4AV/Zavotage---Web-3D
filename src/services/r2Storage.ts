import { firebaseAuth } from './firebase';

const R2_PUBLIC_URL = import.meta.env.VITE_R2_PUBLIC_URL as string | undefined;

console.info('[ZAVOTAGE R2] VITE_R2_PUBLIC_URL:', R2_PUBLIC_URL ?? 'undefined');

export interface R2Upload {
  assetId: string;
  key: string;
  glbUrl: string;
}

function getWorkerUrl(path: string): string {
  if (!R2_PUBLIC_URL) {
    throw new Error('Falta VITE_R2_PUBLIC_URL, haz Redeploy en Vercel.');
  }
  return new URL(path, `${R2_PUBLIC_URL.replace(/\/+$/, '')}/`).toString();
}

function fetchErrorDetails(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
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
  const workerUrl = getWorkerUrl(`/upload-url/${assetId}`);
  let ticketResponse: Response;
  try {
    ticketResponse = await fetch(workerUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fileName, contentType, size: file.size }),
    });
  } catch (error) {
    console.error('Falló la solicitud de URL firmada al Worker R2.', { workerUrl, error });
    throw new Error(
      `No se pudo contactar al Worker R2 (${fetchErrorDetails(error)}). Verifica su CORS para https://zavotage-web3d.vercel.app.`,
    );
  }
  const ticket = await readJson(ticketResponse);
  if (typeof ticket.uploadUrl !== 'string' || typeof ticket.key !== 'string') {
    throw new Error('El Worker de R2 no devolvió una URL de carga válida.');
  }

  let uploadResponse: Response;
  try {
    uploadResponse = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });
  } catch (error) {
    const uploadOrigin = new URL(ticket.uploadUrl).origin;
    console.error('Falló el PUT directo a R2.', { uploadOrigin, key: ticket.key, error });
    throw new Error(
      `No se pudo subir ${fileName} a R2 (${fetchErrorDetails(error)}). Posible CORS o error de red en ${uploadOrigin}; si CORS bloquea la respuesta, el navegador no expone el status HTTP. Verifica el CORS del bucket R2 para https://zavotage-web3d.vercel.app con PUT y Content-Type.`,
    );
  }
  if (!uploadResponse.ok) {
    throw new Error(
      `R2 rechazó la carga de ${fileName}: HTTP ${uploadResponse.status} ${uploadResponse.statusText}.`,
    );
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
