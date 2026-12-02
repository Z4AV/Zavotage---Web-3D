import {
  collection,
  documentId,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { firebaseDb } from './firebase';

export type WorldCategory = 'Social' | 'Música' | 'Roleplay' | 'Exploración';
export type WorldDate = Timestamp | Date | string;

export interface WorldModel {
  glbUrl: string;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
}

export interface World {
  worldId: string;
  ownerUid: string;
  ownerUsername: string;
  title: string;
  description: string;
  category: WorldCategory;
  imageUrl: string;
  isPublic: boolean;
  models: WorldModel[];
  floorColor: string;
  wallColor: string;
  lighting: number;
  visits: number;
  visitsToday: number;
  lastVisitReset: WorldDate;
  createdAt: WorldDate;
}

export interface PublicProfile {
  uid: string;
  username: string;
  isOnline: boolean;
  worldId: string;
}

const categories: WorldCategory[] = ['Social', 'Música', 'Roleplay', 'Exploración'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isWorldDate(value: unknown): value is WorldDate {
  return value instanceof Date
    || typeof value === 'string'
    || (isRecord(value) && typeof value.toDate === 'function');
}

function parseWorldModel(value: unknown, worldId: string, index: number): WorldModel {
  if (!isRecord(value)) {
    throw new Error(`El modelo ${index + 1} del mundo "${worldId}" no es válido.`);
  }
  const glbUrl = typeof value.glbUrl === 'string'
    ? value.glbUrl
    : typeof value.url === 'string' ? value.url : '';
  if (!glbUrl) throw new Error(`El modelo ${index + 1} del mundo "${worldId}" no tiene URL.`);

  const position = Array.isArray(value.position)
    && value.position.length === 3
    && value.position.every((coordinate) => typeof coordinate === 'number')
    ? value.position as [number, number, number]
    : undefined;
  const rotationY = typeof value.rotationY === 'number' ? value.rotationY : undefined;
  const scale = typeof value.scale === 'number' ? value.scale : undefined;
  return { glbUrl, position, rotationY, scale };
}

function parseWorld(worldId: string, data: Record<string, unknown>): World {
  if (
    typeof data.ownerUid !== 'string'
    || typeof data.ownerUsername !== 'string'
    || typeof data.title !== 'string'
    || typeof data.description !== 'string'
    || typeof data.category !== 'string'
    || !categories.includes(data.category as WorldCategory)
    || typeof data.imageUrl !== 'string'
    || typeof data.isPublic !== 'boolean'
    || !Array.isArray(data.models)
    || typeof data.floorColor !== 'string'
    || typeof data.wallColor !== 'string'
    || typeof data.lighting !== 'number'
    || typeof data.visits !== 'number'
    || typeof data.visitsToday !== 'number'
    || !isWorldDate(data.lastVisitReset)
    || !isWorldDate(data.createdAt)
  ) {
    throw new Error(`El mundo "${worldId}" no tiene un formato válido.`);
  }

  return {
    worldId,
    ownerUid: data.ownerUid,
    ownerUsername: data.ownerUsername,
    title: data.title,
    description: data.description,
    category: data.category as WorldCategory,
    imageUrl: data.imageUrl,
    isPublic: data.isPublic,
    models: data.models.map((model, index) => parseWorldModel(model, worldId, index)),
    floorColor: data.floorColor,
    wallColor: data.wallColor,
    lighting: data.lighting,
    visits: data.visits,
    visitsToday: data.visitsToday,
    lastVisitReset: data.lastVisitReset,
    createdAt: data.createdAt,
  };
}

export async function getPublicWorlds(): Promise<World[]> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const snapshot = await getDocs(query(
    collection(firebaseDb, 'worlds'),
    where('isPublic', '==', true),
  ));
  return snapshot.docs
    .map((worldSnapshot) => parseWorld(worldSnapshot.id, worldSnapshot.data()))
    .sort((left, right) => right.visitsToday - left.visitsToday);
}

export async function getPublicProfiles(): Promise<PublicProfile[]> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const snapshot = await getDocs(collection(firebaseDb, 'publicProfiles'));
  return snapshot.docs.flatMap((profileSnapshot) => {
    const data = profileSnapshot.data();
    if (typeof data.username !== 'string') return [];
    return [{
      uid: profileSnapshot.id,
      username: data.username,
      isOnline: data.isOnline === true || data.online === true,
      worldId: typeof data.worldId === 'string'
        ? data.worldId
        : typeof data.currentWorldId === 'string' ? data.currentWorldId : '',
    }];
  });
}

export async function getPublicWorld(worldId: string): Promise<World | null> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const snapshot = await getDocs(query(
    collection(firebaseDb, 'worlds'),
    where(documentId(), '==', worldId),
    where('isPublic', '==', true),
    limit(1),
  ));
  const worldSnapshot = snapshot.docs[0];
  if (!worldSnapshot) return null;
  const world = parseWorld(worldSnapshot.id, worldSnapshot.data());
  return world.isPublic ? world : null;
}

export async function recordWorldVisit(worldId: string): Promise<void> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const worldRef = doc(firebaseDb, 'worlds', worldId);
  await runTransaction(firebaseDb, async (transaction) => {
    const snapshot = await transaction.get(worldRef);
    if (!snapshot.exists()) throw new Error('Este mundo ya no está disponible.');
    const data = snapshot.data();
    if (data.isPublic !== true) throw new Error('Este mundo no es público.');
    const visits = typeof data.visits === 'number' ? data.visits : 0;
    const visitsToday = typeof data.visitsToday === 'number' ? data.visitsToday : 0;
    transaction.update(worldRef, {
      visits: visits + 1,
      visitsToday: visitsToday + 1,
    });
  });
}
