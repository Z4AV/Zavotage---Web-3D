import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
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

const SYSTEM_WALLET_ID = 'zavotage';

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
  totalCopies: number | null;
  remainingCopies: number | null;
  soldCopies: number;
  serialStart: number;
  unlimited: boolean;
  soldOut: boolean;
  lastSaleId: string;
  createdAt: AssetDate;
}

export interface AssetCopy {
  purchaseId: string;
  assetId: string;
  title: string;
  thumbnailUrl: string;
  ownerUid: string;
  sellerUid: string;
  serialNumber: number;
  totalCopies: number | null;
  createdAt: AssetDate;
}

export interface AssetPurchase {
  purchaseId: string;
  assetId: string;
  buyerId: string;
  sellerId: string;
  price: number;
  fee: number;
  sellerReceives: number;
  serialNumber: number;
  totalCopies: number | null;
}

export interface PublishAssetInput {
  file: File;
  thumbnail?: File;
  ownerUsername: string;
  title: string;
  category: AssetCategory | '';
  isLimitedEdition: boolean;
  totalCopies: number | null;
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
    || !Number.isFinite(value.price)
    || value.price < 0
    || !isAssetDate(value.createdAt)) {
    throw new Error(`El asset "${assetId}" tiene metadatos inválidos.`);
  }

  const soldCopies = Number.isSafeInteger(value.soldCopies) && Number(value.soldCopies) >= 0
    ? Number(value.soldCopies)
    : 0;
  const serialStart = Number.isSafeInteger(value.serialStart) && Number(value.serialStart) > 0
    ? Number(value.serialStart)
    : 1;
  const validLimitedStock = value.isLimitedEdition
    && Number.isSafeInteger(value.totalCopies)
    && Number(value.totalCopies) >= 3
    && Number(value.totalCopies) <= 1000
    && Number.isSafeInteger(value.remainingCopies)
    && Number(value.remainingCopies) >= 0
    && Number(value.remainingCopies) <= Number(value.totalCopies);
  const totalCopies = validLimitedStock ? Number(value.totalCopies) : null;
  const remainingCopies = validLimitedStock ? Number(value.remainingCopies) : null;
  const unlimited = value.isLimitedEdition ? false : true;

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
    price: Number(value.price),
    totalCopies,
    remainingCopies,
    soldCopies,
    serialStart,
    unlimited,
    soldOut: value.isLimitedEdition
      ? !validLimitedStock || value.soldOut === true || remainingCopies === 0
      : false,
    lastSaleId: typeof value.lastSaleId === 'string' ? value.lastSaleId : '',
    createdAt: value.createdAt,
  };
}

function dateMillis(value: AssetDate): number {
  return value instanceof Date ? value.getTime() : value.toMillis();
}

function walletBalance(value: unknown, walletId: string): number {
  if (!isRecord(value)) return 0;
  if (typeof value.balance !== 'number') return 0;
  return Number(value.balance);
}

export async function getWalletBalance(uid: string): Promise<number> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const snapshot = await getDoc(doc(firebaseDb, 'wallets', uid));
  if (!snapshot.exists()) {
    throw new Error('No existe una wallet migrada para esta cuenta. Solicita la migración manual de tu saldo ZAVE.');
  }
  return walletBalance(snapshot.data(), uid);
}

export async function ensureWalletExists(uid: string): Promise<void> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  if (firebaseAuth?.currentUser?.uid !== uid) {
    throw new Error('Solo el usuario autenticado puede inicializar su wallet.');
  }

  const walletRef = doc(firebaseDb, 'wallets', uid);
  await runTransaction(firebaseDb, async (transaction) => {
    const snapshot = await transaction.get(walletRef);
    if (snapshot.exists()) {
      walletBalance(snapshot.data(), uid);
      return;
    }

    transaction.set(walletRef, {
      balance: 0,
      updatedAt: serverTimestamp(),
      lastTransactionId: '',
      lastTransactionType: '',
    });
  });
}

// LÍNEA 201-222 - CORREGIDO 4:10 Am Jueves 3 Dic
export function subscribeToWalletBalance(
  uid: string,
  onBalance: (balance: number) => void,
  onError: (error: Error) => void,
): () => void {
  if (!firebaseDb) { onBalance(0); return () => { }; }
  // CAMBIO: ya no tiramos error si el UID no coincide, solo leemos
  // Si no hay sesión, igual intentamos leer el doc, no rompemos el Lobby

  return onSnapshot(doc(firebaseDb, 'wallets', uid), (snapshot) => {
    if (!snapshot.exists()) {
      onBalance(0);
      return;
    }
    // walletBalance ya no tira error, ahora regresa 0 si está mal
    // Por eso ya no necesitamos try/catch que te ponía la rayita "—"
    onBalance(walletBalance(snapshot.data(), uid));
  }, (error) => {
    // Si Firestore da error de permisos, no rompemos el Lobby, ponemos 0
    console.error('Wallet error:', error);
    onBalance(0);
  });
}

export async function publishAsset(input: PublishAssetInput): Promise<StudioAsset> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const user = firebaseAuth?.currentUser;
  if (!user) throw new Error('Inicia sesión para publicar un modelo.');
  if (user.uid === SYSTEM_WALLET_ID) throw new Error('Esta cuenta está reservada para la wallet de sistema.');
  if (!input.title.trim()) throw new Error('El título es obligatorio.');
  if (!ASSET_CATEGORIES.includes(input.category as AssetCategory)) {
    throw new Error('Selecciona una categoría válida.');
  }
  if (input.visibility !== 'public' && input.visibility !== 'private') {
    throw new Error('Selecciona visibilidad pública o privada.');
  }
  if (!Number.isSafeInteger(input.price) || input.price < 0) {
    throw new Error('El precio debe ser un número entero igual o mayor que cero.');
  }
  if (input.ownerUsername.trim().length === 0 || input.ownerUsername.length > 20) {
    throw new Error('El nombre del creador no es válido.');
  }
  if (input.isLimitedEdition
    ? !Number.isSafeInteger(input.totalCopies) || Number(input.totalCopies) < 3 || Number(input.totalCopies) > 1000
    : input.totalCopies !== null) {
    throw new Error('Limited Edition requiere entre 3 y 1000 copias; Normal no lleva límite.');
  }

  const uploadFee: 50 | 250 = input.isLimitedEdition ? 250 : 50;
  const upload = await uploadGLB(input.file);
  try {
    const thumbnailUrl = input.thumbnail
      ? await uploadThumbnail(input.thumbnail, upload.assetId)
      : '';
    const assetRef = doc(firebaseDb, 'assets', upload.assetId);
    const ownerWalletRef = doc(firebaseDb, 'wallets', user.uid);
    const systemWalletRef = doc(firebaseDb, 'wallets', SYSTEM_WALLET_ID);
    const uploadFeeRef = doc(firebaseDb, 'zavotageUploadFees', upload.assetId);
    const totalCopies = input.isLimitedEdition ? Number(input.totalCopies) : null;
    const assetData = {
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
      totalCopies,
      remainingCopies: totalCopies,
      soldCopies: 0,
      serialStart: 1,
      unlimited: !input.isLimitedEdition,
      soldOut: false,
      lastSaleId: '',
    };

    await runTransaction(firebaseDb, async (transaction) => {
      const [assetSnapshot, ownerWalletSnapshot, systemWalletSnapshot, feeSnapshot] = await Promise.all([
        transaction.get(assetRef),
        transaction.get(ownerWalletRef),
        transaction.get(systemWalletRef),
        transaction.get(uploadFeeRef),
      ]);
      if (assetSnapshot.exists() || feeSnapshot.exists()) {
        throw new Error('El identificador del asset ya está en uso.');
      }
      if (!ownerWalletSnapshot.exists() || !systemWalletSnapshot.exists()) {
        throw new Error('Las wallets del creador y de Zavotage deben estar migradas antes de publicar.');
      }
      const ownerBalance = walletBalance(ownerWalletSnapshot.data(), user.uid);
      if (ownerBalance < uploadFee) {
        throw new Error(`Saldo ZAVE insuficiente. Se requieren ${uploadFee} $ZAVE para publicar.`);
      }

      transaction.set(assetRef, { ...assetData, createdAt: serverTimestamp() });
      transaction.set(uploadFeeRef, {
        assetId: upload.assetId,
        ownerUid: user.uid,
        amount: uploadFee,
        createdAt: serverTimestamp(),
      });
      transaction.update(ownerWalletRef, {
        balance: ownerBalance - uploadFee,
        lastTransactionId: upload.assetId,
        lastTransactionType: 'upload',
        updatedAt: serverTimestamp(),
      });
      transaction.update(systemWalletRef, {
        balance: increment(uploadFee),
        lastTransactionId: upload.assetId,
        lastTransactionType: 'upload',
        updatedAt: serverTimestamp(),
      });
    });

    return { ...assetData, createdAt: new Date() };
  } catch (error) {
    try {
      await deleteR2Asset(upload.assetId);
    } catch (cleanupError) {
      console.error(`No se pudo limpiar el objeto R2 del asset "${upload.assetId}".`, cleanupError);
    }
    throw error;
  }
}

export async function purchaseAsset(assetId: string): Promise<AssetPurchase> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  const db = firebaseDb;
  const buyer = firebaseAuth?.currentUser;
  if (!buyer) throw new Error('Inicia sesión para comprar un modelo.');
  if (buyer.uid === SYSTEM_WALLET_ID) throw new Error('La wallet de sistema no puede comprar assets.');
  const purchaseId = crypto.randomUUID();
  const assetRef = doc(db, 'assets', assetId);
  const buyerWalletRef = doc(db, 'wallets', buyer.uid);
  const systemWalletRef = doc(db, 'wallets', SYSTEM_WALLET_ID);
  const purchaseRef = doc(db, 'zavotageFees', purchaseId);
  const copyRef = doc(db, 'assetCopies', purchaseId);

  return runTransaction(db, async (transaction) => {
    const [assetSnapshot, buyerWalletSnapshot, purchaseSnapshot, copySnapshot] = await Promise.all([
      transaction.get(assetRef),
      transaction.get(buyerWalletRef),
      transaction.get(purchaseRef),
      transaction.get(copyRef),
    ]);
    if (!assetSnapshot.exists()) throw new Error('El modelo ya no está disponible.');
    const asset = parseAsset(assetSnapshot.id, assetSnapshot.data());
    if (asset.visibility !== 'public') throw new Error('Solo se pueden comprar modelos públicos.');
    if (asset.ownerUid === buyer.uid) throw new Error('No puedes comprar tu propio modelo.');
    if (!Number.isSafeInteger(asset.price)) {
      throw new Error('Este asset tiene un precio antiguo no entero; el creador debe actualizarlo antes de vender.');
    }
    if (purchaseSnapshot.exists() || copySnapshot.exists()) throw new Error('El identificador de compra ya está en uso.');
    if (!buyerWalletSnapshot.exists()) {
      throw new Error('La wallet del comprador debe estar migrada.');
    }

    const buyerBalance = walletBalance(buyerWalletSnapshot.data(), buyer.uid);
    if (asset.ownerUid === SYSTEM_WALLET_ID) {
      throw new Error('Los assets no pueden pertenecer a la wallet de sistema.');
    }
    const sellerWalletRef = doc(db, 'wallets', asset.ownerUid);
    if (buyerBalance < asset.price) throw new Error(`Saldo insuficiente. Se requieren ${asset.price} $ZAVE.`);

    if (asset.isLimitedEdition && (asset.soldOut || asset.remainingCopies === null || asset.remainingCopies < 1)) {
      throw new Error('Esta Limited Edition está agotada.');
    }
    if (!asset.isLimitedEdition && !asset.unlimited) {
      throw new Error('El modelo no tiene una cantidad de copias válida.');
    }

    const fee = Math.floor(asset.price * 0.03);
    const sellerReceives = asset.price - fee;
    const serialNumber = asset.serialStart + asset.soldCopies;
    const totalCopies = asset.totalCopies;
    const remainingCopies = asset.isLimitedEdition ? Number(asset.remainingCopies) - 1 : null;
    const soldOut = asset.isLimitedEdition && remainingCopies === 0;
    const now = serverTimestamp();

    transaction.update(assetRef, {
      remainingCopies,
      soldCopies: asset.soldCopies + 1,
      soldOut,
      lastSaleId: purchaseId,
    });
    transaction.update(buyerWalletRef, {
      balance: buyerBalance - asset.price,
      lastTransactionId: purchaseId,
      lastTransactionType: 'sale',
      updatedAt: now,
    });
    transaction.update(sellerWalletRef, {
      balance: increment(sellerReceives),
      lastTransactionId: purchaseId,
      lastTransactionType: 'sale',
      updatedAt: now,
    });
    transaction.update(systemWalletRef, {
      balance: increment(fee),
      lastTransactionId: purchaseId,
      lastTransactionType: 'sale',
      updatedAt: now,
    });
    transaction.set(purchaseRef, {
      assetId,
      buyerId: buyer.uid,
      sellerId: asset.ownerUid,
      price: asset.price,
      fee,
      sellerReceives,
      serialNumber,
      totalCopies,
      createdAt: now,
    });
    transaction.set(copyRef, {
      purchaseId,
      assetId,
      title: asset.title,
      thumbnailUrl: asset.thumbnailUrl,
      ownerUid: buyer.uid,
      sellerUid: asset.ownerUid,
      serialNumber,
      totalCopies,
      createdAt: now,
    });

    return {
      purchaseId,
      assetId,
      buyerId: buyer.uid,
      sellerId: asset.ownerUid,
      price: asset.price,
      fee,
      sellerReceives,
      serialNumber,
      totalCopies,
    };
  });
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

export async function getOwnedAssetCopies(ownerUid: string): Promise<AssetCopy[]> {
  if (!firebaseDb) throw new Error('Firestore no está configurado.');
  if (!firebaseAuth?.currentUser || firebaseAuth.currentUser.uid !== ownerUid) {
    throw new Error('Solo el dueño puede consultar sus copias de assets.');
  }
  const snapshot = await getDocs(query(
    collection(firebaseDb, 'assetCopies'),
    where('ownerUid', '==', ownerUid),
  ));
  return snapshot.docs.map((entry) => {
    const value = entry.data();
    if (typeof value.assetId !== 'string'
      || typeof value.title !== 'string'
      || typeof value.thumbnailUrl !== 'string'
      || typeof value.sellerUid !== 'string'
      || !Number.isSafeInteger(value.serialNumber)
      || !(value.totalCopies === null || Number.isSafeInteger(value.totalCopies))
      || !isAssetDate(value.createdAt)) {
      throw new Error(`La copia "${entry.id}" tiene metadatos inválidos.`);
    }
    return {
      purchaseId: entry.id,
      assetId: value.assetId,
      title: value.title,
      thumbnailUrl: value.thumbnailUrl,
      ownerUid,
      sellerUid: value.sellerUid,
      serialNumber: Number(value.serialNumber),
      totalCopies: value.totalCopies as number | null,
      createdAt: value.createdAt,
    };
  }).sort((left, right) => dateMillis(right.createdAt) - dateMillis(left.createdAt));
}
