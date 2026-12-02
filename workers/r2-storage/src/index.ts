import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

interface Env {
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY: string;
  R2_SECRET_KEY: string;
  R2_BUCKET_NAME: string;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_API_KEY: string;
  ALLOWED_ORIGINS: string;
}

interface AssetMetadata {
  ownerUid: string;
  visibility: 'public' | 'private';
}

interface IdentityResponse {
  users?: Array<{ localId?: string }>;
}

class HttpError extends Error {
  public constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function getS3Client(env: Env): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY,
      secretAccessKey: env.R2_SECRET_KEY,
    },
  });
}

function allowedOrigin(request: Request, env: Env): string {
  const origin = request.headers.get('Origin');
  if (!origin) return '*';
  return env.ALLOWED_ORIGINS.split(',').map((value) => value.trim()).includes(origin)
    ? '*'
    : 'null';
}

function jsonResponse(request: Request, env: Env, status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': allowedOrigin(request, env),
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  });
}

function responseError(request: Request, env: Env, error: unknown): Response {
  if (error instanceof HttpError) return jsonResponse(request, env, error.status, { error: error.message });
  console.error('R2 Worker request failed.', error);
  return jsonResponse(request, env, 500, { error: 'No se pudo completar la operación de R2.' });
}

function getBearerToken(request: Request): string | undefined {
  const authorization = request.headers.get('Authorization');
  return authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;
}

async function authenticate(token: string | undefined, env: Env): Promise<string | undefined> {
  if (!token) return undefined;
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!response.ok) throw new HttpError(401, 'La sesión de Firebase no es válida o expiró.');
  const data = await response.json() as IdentityResponse;
  const uid = data.users?.[0]?.localId;
  if (!uid) throw new HttpError(401, 'La sesión de Firebase no contiene un UID válido.');
  return uid;
}

async function readAsset(
  assetId: string,
  env: Env,
  token?: string,
): Promise<AssetMetadata | null> {
  const url = new URL(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}`
      + `/databases/(default)/documents/assets/${encodeURIComponent(assetId)}`,
  );
  url.searchParams.set('key', env.FIREBASE_API_KEY);
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const response = await fetch(url, { headers });
  if (response.status === 404) return null;
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(response.status, 'No tienes permiso para consultar este asset.');
    }
    throw new HttpError(502, 'No se pudo verificar el asset en Firestore.');
  }
  const data = await response.json() as {
    fields?: {
      ownerUid?: { stringValue?: string };
      visibility?: { stringValue?: string };
    };
  };
  const ownerUid = data.fields?.ownerUid?.stringValue;
  const visibility = data.fields?.visibility?.stringValue;
  if (!ownerUid || (visibility !== 'public' && visibility !== 'private')) {
    throw new HttpError(500, 'Los metadatos de acceso del asset no son válidos.');
  }
  return { ownerUid, visibility };
}

function getFileName(value: string | null): 'model.glb' | 'thumbnail.png' | 'thumbnail.jpg' | 'thumbnail.webp' {
  if (
    value === 'model.glb'
    || value === 'thumbnail.png'
    || value === 'thumbnail.jpg'
    || value === 'thumbnail.webp'
  ) return value;
  throw new HttpError(400, 'El archivo solicitado no es válido.');
}

function getContentType(fileName: string): string {
  return fileName === 'model.glb' ? 'model/gltf-binary'
    : fileName === 'thumbnail.png' ? 'image/png'
      : fileName === 'thumbnail.webp' ? 'image/webp'
        : 'image/jpeg';
}

function getFileSizeLimit(fileName: string): number {
  return fileName === 'model.glb' ? 100 * 1024 * 1024 : 5 * 1024 * 1024;
}

function assertAllowedWriteOrigin(request: Request, env: Env): void {
  const origin = request.headers.get('Origin');
  if (origin && allowedOrigin(request, env) === 'null') {
    throw new HttpError(403, 'Este origen no está autorizado para usar R2.');
  }
}

async function handleUploadUrl(request: Request, env: Env, assetId: string): Promise<Response> {
  assertAllowedWriteOrigin(request, env);
  const token = getBearerToken(request);
  const uid = await authenticate(token, env);
  if (!uid) throw new HttpError(401, 'Inicia sesión para subir un archivo.');
  const data = await request.json() as Record<string, unknown>;
  const fileName = getFileName(typeof data.fileName === 'string' ? data.fileName : null);
  const contentType = getContentType(fileName);
  const size = data.size;
  if (!/^[a-f0-9-]{36}$/i.test(assetId)
    || data.contentType !== contentType
    || typeof size !== 'number'
    || !Number.isInteger(size)
    || size <= 0
    || size > getFileSizeLimit(fileName)) {
    throw new HttpError(400, 'El archivo o sus metadatos no cumplen los límites permitidos.');
  }

  const key = `assets/${uid}/${assetId}/${fileName}`;
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
    ContentType: contentType,
    ContentLength: size,
  });
  const uploadUrl = await getSignedUrl(getS3Client(env), command, { expiresIn: 300 });
  return jsonResponse(request, env, 200, { key, uploadUrl });
}

async function handleDownloadUrl(request: Request, env: Env, assetId: string): Promise<Response> {
  const token = getBearerToken(request);
  const uid = await authenticate(token, env);
  const asset = await readAsset(assetId, env, token);
  if (!asset) throw new HttpError(404, 'El asset no existe.');
  if (asset.visibility === 'private' && uid !== asset.ownerUid) {
    throw new HttpError(403, 'Este asset privado pertenece a otro usuario.');
  }
  const fileName = getFileName(new URL(request.url).searchParams.get('file'));
  const key = `assets/${asset.ownerUid}/${assetId}/${fileName}`;
  const url = await getSignedUrl(
    getS3Client(env),
    new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }),
    { expiresIn: 300 },
  );
  return jsonResponse(request, env, 200, { url });
}

async function handleAssetRead(request: Request, env: Env, assetId: string, fileName: string): Promise<Response> {
  const token = getBearerToken(request);
  const uid = await authenticate(token, env);
  const asset = await readAsset(assetId, env, token);
  if (!asset) throw new HttpError(404, 'El asset no existe.');
  if (asset.visibility === 'private' && uid !== asset.ownerUid) {
    throw new HttpError(403, 'Este asset privado pertenece a otro usuario.');
  }
  const key = `assets/${asset.ownerUid}/${assetId}/${fileName}`;
  const object = await getS3Client(env).send(new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
  }));
  if (!object.Body) throw new HttpError(404, 'El archivo no existe en R2.');
  const origin = allowedOrigin(request, env);
  return new Response(object.Body.transformToWebStream(), {
    headers: {
      'Content-Type': getContentType(fileName),
      'Cache-Control': asset.visibility === 'public' ? 'public, max-age=3600' : 'private, no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
    },
  });
}

async function handleDelete(request: Request, env: Env, assetId: string): Promise<Response> {
  assertAllowedWriteOrigin(request, env);
  const uid = await authenticate(getBearerToken(request), env);
  if (!uid) throw new HttpError(401, 'Inicia sesión para eliminar archivos de R2.');
  const client = getS3Client(env);
  await Promise.all(['model.glb', 'thumbnail.png', 'thumbnail.jpg', 'thumbnail.webp'].map((fileName) => (
    client.send(new DeleteObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: `assets/${uid}/${assetId}/${fileName}`,
    }))
  )));
  return jsonResponse(request, env, 200, { deleted: true });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return jsonResponse(request, env, 204, {});
    try {
      const { pathname, searchParams } = new URL(request.url);
      const uploadMatch = pathname.match(/^\/upload-url\/([a-f0-9-]{36})$/i);
      if (request.method === 'POST' && uploadMatch) {
        return handleUploadUrl(request, env, uploadMatch[1]);
      }

      const downloadMatch = pathname.match(/^\/download-url\/([a-f0-9-]{36})$/i);
      if (request.method === 'GET' && downloadMatch) {
        return handleDownloadUrl(request, env, downloadMatch[1]);
      }

      const assetMatch = pathname.match(/^\/assets\/([a-f0-9-]{36})\/(model\.glb|thumbnail\.(?:png|jpg|webp))$/i);
      if (request.method === 'GET' && assetMatch) {
        const fileName = getFileName(assetMatch[2].toLowerCase());
        return handleAssetRead(request, env, assetMatch[1], fileName);
      }

      const deleteMatch = pathname.match(/^\/assets\/([a-f0-9-]{36})$/i);
      if (request.method === 'DELETE' && deleteMatch) {
        return handleDelete(request, env, deleteMatch[1]);
      }

      return jsonResponse(request, env, 404, { error: 'Ruta de R2 no encontrada.' });
    } catch (error) {
      return responseError(request, env, error);
    }
  },
};
