import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { firebaseAuth, firebaseDb } from './firebase';
import { deleteR2Asset, uploadGLB, uploadThumbnail } from './r2Storage';

export const ASSET_CATEGORIES = [
  'Mueble',
  'Paisaje',
  'Iluminación',
  'Avatar/Ropa',
  'Decoración',
  'Estructura',
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number];
export type AssetVisibility = 'public' | 'private';
export type AssetDate = Timestamp | Date;

export interface StudioAsset {
  assetId: string;
  ownerUid: string;
  ownerUsername: string;
  title: string;
  category: AssetCategory;
  isLimitedEdition: boolean;
  uploadFee: 50 | 250;
  visibility: AssetVisibility;
  glbUrl: string;
  thumbnailUrl: string;
  price: number;
  createdAt: AssetDate;
}

export interface PublishAssetInput {
  file: File;
  thumbnail?: File;
  ownerUsername: string;
  title: string;
  category: AssetCategory | '';
  isLimitedEdition: boolean;
  visibility: AssetVisibility | '';
  price: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAssetDate(value: unknown): value is AssetDate {
  return value instanceof Date
    || (isRecord(value) && typeof value.toDate === 'function');
}

function parseAsset(assetId: string, value: unknown): StudioAsset {
  if (!isRecord(value)
    || typeof value.ownerUid !== 'string'
    || typeof value.ownerUsername !== 'string'
    || typeof value.title !== 'string'
    || !ASSET_CATEGORIES.includes(value.category as AssetCategory)
    || typeof value.isLimitedEdition !== 'boolean'
    || (value.uploadFee !== 50 && value.uploadFee !== 250)
    || (value.visibility !== 'public' && value.visibility !== 'private')
    || typeof value.glbUrl !== 'string'
    || typeof value.thumbnailUrl !== 'string'
    || typeof value.price !== 'number'
    || !isAssetDate(value.createdAt)) {
    throw new Error(`El asset "${assetId}" tiene metadatos inválidos.`);
  }
  return {
    assetId,
    ownerUid: value.ownerUid,
    ownerUsername: value.ownerUsername,
    title: value.title,
    category: value.category as AssetCategory,
    isLimitedEdition: value.isLimitedEdition,
    uploadFee: value.uploadFee,
    visibility: value.visibility,
    glbUrl: value.glbUrl,
    thumbnailUrl: value.thumbnailUrl,
    price: value.price,
    createdAt: value.createdAt,
  };
}

function dateMillis(value: AssetDate): number {
  return value instanceof Date ? value.getTime() : value.toMillis();
}

export async function publishAsset(input: PublishAssetInput): Promise<StudioAsset> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error('Inicia sesión para publicar un modelo.');
  if (!input.title.trim()) throw new Error('El título es obligatorio.');
  if (!ASSET_CATEGORIES.includes(input.category as AssetCategory)) {
    throw new Error('Selecciona una categoría válida.');
  }
  if (input.visibility !== 'public' && input.visibility !== 'private') {
    throw new Error('Selecciona visibilidad pública o privada.');
  }
  if (!Number.isFinite(input.price) || input.price < 0) {
    throw new Error('El precio debe ser un número igual o mayor que cero.');
  }
  if (input.ownerUsername.trim().length === 0 || input.ownerUsername.length > 20) {
    throw new Error('El nombre del creador no es válido.');
  }

  const uploadFee = input.isLimitedEdition ? 250 : 50;
  const upload = await uploadGLB(input.file);
  try {
    const thumbnailUrl = input.thumbnail
      ? await uploadThumbnail(input.thumbnail, upload.assetId)
      : '';
    const asset: Omit<StudioAsset, 'createdAt'> & { createdAt: ReturnType<typeof serverTimestamp> } = {
      assetId: upload.assetId,
      ownerUid: user.uid,
      ownerUsername: input.ownerUsername.trim(),
      title: input.title.trim(),
      category: input.category as AssetCategory,
      isLimitedEdition: input.isLimitedEdition,
      uploadFee,
      visibility: input.visibility,
      glbUrl: upload.glbUrl,
      thumbnailUrl,
      price: input.price,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(firebaseDb, 'assets', upload.assetId), asset);
    return { ...asset, createdAt: new Date() };
  } catch (error) {
    try {
      await deleteR2Asset(upload.assetId);
    } catch (cleanupError) {
      console.error(`No se pudo limpiar el objeto R2 del asset "${upload.assetId}".`, cleanupError);
    }
    throw error;
  }
}

export async function getPublicAssets(): Promise<StudioAsset[]> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const snapshot = await getDocs(query(collection(firebaseDb, 'assets'), where('visibility', '==', 'public')));
  return snapshot.docs
    .map((asset) => parseAsset(asset.id, asset.data()))
    .filter((asset) => asset.visibility === 'public')
    .sort((left, right) => dateMillis(right.createdAt) - dateMillis(left.createdAt));
}

export async function getOwnerAssets(ownerUid: string): Promise<StudioAsset[]> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  if (!firebaseAuth?.currentUser || firebaseAuth.currentUser.uid !== ownerUid) {
    throw new Error('Solo el dueño puede consultar sus assets privados.');
  }
  const snapshot = await getDocs(query(
    collection(firebaseDb, 'assets'),
    where('ownerUid', '==', ownerUid),
  ));
  return snapshot.docs
    .map((asset) => parseAsset(asset.id, asset.data()))
    .filter((asset) => asset.ownerUid === ownerUid)
    .sort((left, right) => dateMillis(right.createdAt) - dateMillis(left.createdAt));
}
