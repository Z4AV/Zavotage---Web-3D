import type { User } from 'firebase/auth';
import { CharacterCustomization } from '../systems/CharacterCustomization';
import { ZavotageStudioEngine } from '../studio/ZavotageStudioEngine';
import type { ZavotageModelEditor } from '../studio/ZavotageModelEditor';
import { ZavotageStudioPreview, type PreviewRenderMode } from '../studio/ZavotageStudioPreview';
import type { SpaceCategory } from '../studio/ZavotageStudioEngine';
import type { CharacterAppearance } from '../types/game.types';
import type { StudioItem } from '../data/StudioItem';
import { isFirebaseConfigured } from '../services/firebaseConfig';
import { formatSerial } from '../data/StudioItem';
import { getGLBUrl, isR2ThumbnailUrl } from '../services/r2Storage';
import { ZavotageExploreFeed } from './ZavotageExploreFeed';
import { renderCrewsPanel, initCrewsPanel, CREWS_CSS, DEMO_CREWS, DEMO_PLAYER, type Crew } from './ZavotageCrewsPanel';
import { renderRecompensasPanel, RECOMPENSAS_CSS, DEMO_REWARDS, DEMO_PLAYER as DEMO_REWARD_PLAYER, type RewardItem } from './ZavotageRecompensasPanel';
import { openPasesPanel, PASES_CSS, DEMO_PASES, DEMO_REWARDS as DEMO_PASS_REWARDS, DEMO_PLAYER as DEMO_PASS_PLAYER } from './ZavotagePasesPanel';
import { renderMiPerfilPanel, initMiPerfilPanel, MIPERFIL_CSS, DEMO_MIPERFIL_PLAYER, DEMO_MIPERFIL_POSTS, type MiPerfilPlayer, type MiPerfilPost } from './ZavotageMiPerfilPanel';

type AssetCategory = string;
type AssetVisibility = 'public' | 'private';

interface StudioAsset {
  assetId: string;
  title: string;
  category: AssetCategory;
  visibility: AssetVisibility;
  isLimitedEdition: boolean;
  soldCopies: number;
  totalCopies: number | null;
  uploadFee: number;
  thumbnailUrl: string;
  ownerUsername: string;
  ownerUid: string;
  price: number;
  remainingCopies?: number;
  soldOut?: boolean;
}

interface AssetCopy {
  assetId: string;
  thumbnailUrl: string;
  title: string;
  serialNumber: number;
  totalCopies: number | null;
}

const ASSET_CATEGORIES = ['Avatar/Ropa', 'Mueble', 'Estructura', 'Iluminación'] as const;

interface AssetsService {
  ensureWalletExists(uid: string): Promise<void>;
  getOwnedAssetCopies(uid: string): Promise<AssetCopy[]>;
  getOwnerAssets(uid: string): Promise<StudioAsset[]>;
  getPublicAssets(): Promise<StudioAsset[]>;
  purchaseAsset(assetId: string): Promise<{ price: number; fee: number; serialNumber: number }>;
  publishAsset(input: {
    file: File;
    thumbnail: File;
    ownerUsername: string;
    title: string;
    category: AssetCategory;
    isLimitedEdition: boolean;
    totalCopies: number | null;
    visibility: AssetVisibility;
    price: number;
  }): Promise<StudioAsset>;
  subscribeToWalletBalance(uid: string, onBalance: (balance: number) => void, onError: (error: unknown) => void): () => void;
}

let assetsServicePromise: Promise<AssetsService> | undefined;
const loadAssetsService = (): Promise<AssetsService> => {
  assetsServicePromise ??= import(/* @vite-ignore */ new URL('../services/assets.ts', import.meta.url).href)
    .then((service) => service as AssetsService);
  return assetsServicePromise;
};

const ensureWalletExists = (uid: string): Promise<void> => loadAssetsService().then((service) => service.ensureWalletExists(uid));
const getOwnedAssetCopies = (uid: string): Promise<AssetCopy[]> => loadAssetsService().then((service) => service.getOwnedAssetCopies(uid));
const getOwnerAssets = (uid: string): Promise<StudioAsset[]> => loadAssetsService().then((service) => service.getOwnerAssets(uid));
const getPublicAssets = (): Promise<StudioAsset[]> => loadAssetsService().then((service) => service.getPublicAssets());
const purchaseAsset = (assetId: string): Promise<{ price: number; fee: number; serialNumber: number }> =>
  loadAssetsService().then((service) => service.purchaseAsset(assetId));
const publishAsset = (input: Parameters<AssetsService['publishAsset']>[0]): Promise<StudioAsset> =>
  loadAssetsService().then((service) => service.publishAsset(input));
const subscribeToWalletBalance: AssetsService['subscribeToWalletBalance'] = (uid, onBalance, onError) => {
  let unsubscribe: (() => void) | undefined;
  let cancelled = false;
  void loadAssetsService().then((service) => {
    if (cancelled) return;
    unsubscribe = service.subscribeToWalletBalance(uid, onBalance, onError);
  }).catch(onError);
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
};

export interface PlayerHudStats {
  username: string;
  handle: string;
  level: number;
  xp: number;
  xpGoal: number;
  szave: number;
  cash: number;
  gold: number;
  job: string;
}

interface SavedOutfit {
  id: string;
  name: string;
  clothing: {
    shirtColor: string;
    pantsColor: string;
  };
  equippedItems: Array<{ slot: string; itemId: string }>;
  previewImage?: string;
  previewVersion?: number;
  savedAt: number;
}

const OUTFIT_PREVIEW_VERSION = 2;

export class ZavotageMenuUI {
  private root: HTMLDivElement;
  private studioModal!: HTMLDivElement;
  private modelEditor?: ZavotageModelEditor;
  private studioPreview?: ZavotageStudioPreview;
  private isOpen = true;
  private isStudioOpen = false;
  private authMode: 'login' | 'register' = 'login';
  private authOverlay!: HTMLDivElement;
  private currentUserId = '';
  private activeTab = 'EXPLORAR';
  private shopQuery = '';
  private shopCategory = 'Todos';
  private publicAssets: StudioAsset[] = [];
  private publicAssetsLoaded = false;
  private publicAssetsLoading = false;
  private publicAssetsError = '';
  private selectedAssetFile?: File;
  private selectedAssetThumbnail?: File;
  private cameraThumbnailFile?: File;
  private thumbnailPreviewObjectUrl = '';
  private crews: Crew[] = DEMO_CREWS.map((crew) => ({ ...crew }));
  private rewards: RewardItem[] = DEMO_REWARDS.map((reward) => ({ ...reward }));
  private miPerfilPlayer: MiPerfilPlayer = { ...DEMO_MIPERFIL_PLAYER };
  private miPerfilPosts: MiPerfilPost[] = DEMO_MIPERFIL_POSTS.map((post) => ({ ...post }));
  private miPerfilTab: 'FEED' | 'EVENTOS' | 'VESTUARIO' | 'OPCIONES' = 'FEED';
  private inventoryReturnTab = 'SERVIDORES';
  private wardrobeReturnTab = 'SERVIDORES';
  private outfitsReturnTab = 'SERVIDORES';
  private outfits: SavedOutfit[] = [];
  private previewBackgroundColor = '#ffffff';
  private exploreFeed?: ZavotageExploreFeed;

  private customization: CharacterCustomization;
  private studio: ZavotageStudioEngine;
  private stats: PlayerHudStats;
  private walletBalance: number | null = null;
  private walletError = '';
  private unsubscribeWallet?: () => void;
  private onServerChanged?: (serverId: string) => void;

  private centerContainer!: HTMLDivElement;
  private wardrobeDrawer!: HTMLDivElement;
  private previewContainer!: HTMLDivElement;
  private onMenuVisibility?: (isOpen: boolean, previewContainer: HTMLElement, playerId: string) => void;
  private onPreviewBackgroundChange?: (playerId: string, color: string) => void;
  private onCaptureOutfitPreview?: (appearance: CharacterAppearance) => string;

  constructor(
    customization: CharacterCustomization,
    studio: ZavotageStudioEngine,
    onServerChanged?: (serverId: string) => void,
    onMenuVisibility?: (isOpen: boolean, previewContainer: HTMLElement, playerId: string) => void,
    onPreviewBackgroundChange?: (playerId: string, color: string) => void,
    onCaptureOutfitPreview?: (appearance: CharacterAppearance) => string
  ) {
    this.customization = customization;
    this.studio = studio;
    this.onServerChanged = onServerChanged;
    this.onMenuVisibility = onMenuVisibility;
    this.onPreviewBackgroundChange = onPreviewBackgroundChange;
    this.onCaptureOutfitPreview = onCaptureOutfitPreview;

    this.stats = {
      username: 'AV',
      handle: '@AV',
      level: 14,
      xp: 6397,
      xpGoal: 14000,
      szave: 0,
      cash: 16310000,
      gold: 182000,
      job: 'DESEMPLEADO',
    };
    this.previewBackgroundColor = this.loadPreviewBackgroundColor();
    this.outfits = this.loadSavedOutfits();

    this.root = document.createElement('div');
    this.root.id = 'zavotage-ui-root';
    this.injectStyles();
    this.buildLayout();
    this.buildAuthOverlay();
    this.buildStudioModal();

    document.body.appendChild(this.root);
    document.body.appendChild(this.studioModal);
    document.body.appendChild(this.authOverlay);
    this.onMenuVisibility?.(true, this.previewContainer, this.stats.handle);

    window.addEventListener('keydown', (e) => {
      if (this.authOverlay.style.display !== 'none') return;
      if (e.code === 'Escape' || e.code === 'Tab') {
        e.preventDefault();
        if (this.isStudioOpen) {
          this.toggleStudioModal(false);
        } else {
          this.toggle();
        }
      }
    });
    this.restoreAuthSession();
  }

  public open(): void {
    this.isOpen = true;
    this.root.style.display = 'flex';
    this.renderCenterContent();
    this.onMenuVisibility?.(true, this.previewContainer, this.stats.handle);
  }

  public close(): void {
    this.isOpen = false;
    this.root.style.display = 'none';
    this.onMenuVisibility?.(false, this.previewContainer, this.stats.handle);
  }

  public toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  private loadPreviewBackgroundColor(): string {
    try {
      const saved = localStorage.getItem(this.previewBackgroundKey());
      return saved && /^#[0-9a-f]{6}$/i.test(saved) ? saved : '#ffffff';
    } catch (error) {
      console.warn('No se pudo leer el color guardado para el fondo del personaje.', error);
      return '#ffffff';
    }
  }

  private previewBackgroundKey(): string {
    return `zavotage_preview_background_${encodeURIComponent(this.stats.handle)}`;
  }

  private outfitsStorageKey(): string {
    return `zavotage_outfits_${encodeURIComponent(this.stats.handle)}`;
  }

  private loadSavedOutfits(): SavedOutfit[] {
    try {
      const saved = localStorage.getItem(this.outfitsStorageKey());
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.flatMap((entry): SavedOutfit[] => {
        if (typeof entry !== 'object' || entry === null) return [];
        const outfit = entry as Record<string, unknown>;
        if (
          typeof outfit.id !== 'string' ||
          typeof outfit.name !== 'string' ||
          typeof outfit.savedAt !== 'number'
        ) return [];

        const clothing = typeof outfit.clothing === 'object' && outfit.clothing !== null
          ? outfit.clothing as Record<string, unknown>
          : outfit;
        if (
          typeof clothing.shirtColor !== 'string' ||
          !/^#[0-9a-f]{6}$/i.test(clothing.shirtColor) ||
          typeof clothing.pantsColor !== 'string' ||
          !/^#[0-9a-f]{6}$/i.test(clothing.pantsColor)
        ) return [];

        const previewImage = typeof outfit.previewImage === 'string' &&
          /^data:image\/(?:webp|png);base64,/.test(outfit.previewImage)
          ? outfit.previewImage
          : undefined;
        const equippedItems = Array.isArray(outfit.equippedItems)
          ? outfit.equippedItems.filter((item): item is { slot: string; itemId: string } =>
            typeof item === 'object' && item !== null &&
            'slot' in item && typeof item.slot === 'string' &&
            'itemId' in item && typeof item.itemId === 'string'
          )
          : [];

        return [{
          id: outfit.id,
          name: outfit.name,
          clothing: {
            shirtColor: clothing.shirtColor,
            pantsColor: clothing.pantsColor,
          },
          equippedItems,
          previewImage,
          previewVersion: typeof outfit.previewVersion === 'number' ? outfit.previewVersion : undefined,
          savedAt: outfit.savedAt,
        }];
      });
    } catch (error) {
      console.warn('No se pudieron cargar los outfits guardados.', error);
      return [];
    }
  }

  private persistOutfits(): void {
    try {
      localStorage.setItem(this.outfitsStorageKey(), JSON.stringify(this.outfits));
    } catch (error) {
      console.error('No se pudieron guardar los outfits.', error);
      throw new Error('No se pudieron guardar los outfits en este navegador.');
    }
  }

  private injectStyles(): void {
    if (document.getElementById('zavotage-ui-styles')) return;

    const style = document.createElement('style');
    style.id = 'zavotage-ui-styles';
    style.textContent = `${CREWS_CSS}${RECOMPENSAS_CSS}${PASES_CSS}${MIPERFIL_CSS}
      :root {
        --zav-bg: #0a0a0a;
        --zav-bg-card: #111111;
        --zav-bg-card-2: #1a1a1a;
        --zav-gold: #D4AF37;
        --zav-gold-light: #F5D67A;
        --zav-gold-dark: #8C6A1A;
        --zav-bone: #F5F0E6;
        --zav-bone-dim: #C9C2B4;
        --zav-white: #FFFFFF;
        --zav-black: #000000;
        --zav-border: 1px solid #D4AF37;
        --zav-border-soft: 1px solid rgba(212, 175, 55, 0.35);
        --zav-radius: 14px;
        --zav-radius-sm: 8px;
        --zav-shadow: 0 10px 40px rgba(0,0,0,0.7);
        --zav-glow: 0 0 24px rgba(212,175,55,0.45);
        --zav-font: 'Inter', 'Segoe UI', system-ui, sans-serif;
        --zav-font-display: 'Playfair Display', 'Georgia', serif;
      }

      #zavotage-ui-root {
        position: fixed;
        inset: 0;
        z-index: 20;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 18px 24px;
        background:
          linear-gradient(135deg, rgba(7, 8, 12, 0.88) 0%, rgba(12, 14, 22, 0.76) 50%, rgba(7, 8, 12, 0.90) 100%),
          url('/Fondo_Zavotage.jpg') center/cover no-repeat;
        color: #f3f4f6;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        pointer-events: auto;
        user-select: none;
      }

      .zv-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }

      .zv-brand-title {
        font-size: 20px;
        font-weight: 800;
        letter-spacing: 3px;
        color: #fff;
      }

      .zv-brand-sub {
        font-size: 10px;
        letter-spacing: 1.5px;
        color: #9ca3af;
        text-transform: uppercase;
      }

      .zv-top-right {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .zv-pill {
        background: rgba(15, 17, 23, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 8px;
        padding: 6px 12px;
        min-width: 100px;
      }

      .zv-pill-label {
        font-size: 9px;
        letter-spacing: 1px;
        color: #9ca3af;
        text-transform: uppercase;
      }

      .zv-pill-val {
        font-size: 13px;
        font-weight: 700;
        color: #fbbf24;
      }

      .zv-profile-badge {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(15, 17, 23, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 10px;
        padding: 6px 12px;
      }

      .zv-level-tag {
        background: rgba(245, 158, 11, 0.18);
        border: 1px solid rgba(245, 158, 11, 0.5);
        color: #fbbf24;
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 6px;
      }

      .zv-main {
        display: grid;
        grid-template-columns: 230px minmax(420px, 1fr) 260px;
        gap: 20px;
        align-items: stretch;
        flex: 1;
        margin: 14px 0;
        max-height: calc(100vh - 115px);
      }

      .zv-main.zv-main-explore {
        grid-template-columns: 230px minmax(0, 1fr);
      }

      .zv-main.zv-main-explore .zv-right-column {
        display: none;
      }

      .zv-main.zv-main-explore .zv-center {
        padding: 0;
        border: 0;
        background: transparent;
        overflow: auto;
      }

      .zv-sidebar {
        background: rgba(12, 14, 20, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 14px;
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .zv-sidebar-title {
        font-size: 10px;
        letter-spacing: 1.8px;
        color: #9ca3af;
        margin-bottom: 4px;
      }

      .zv-nav-btn {
        text-align: left;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid transparent;
        color: #d1d5db;
        padding: 10px 12px;
        border-radius: 9px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 1px;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .zv-nav-btn:hover {
        background: rgba(255, 255, 255, 0.08);
        color: #fff;
      }

      .zv-nav-btn.active {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(255, 255, 255, 0.22);
        color: #fff;
      }

      .zv-studio-nav-btn {
        background: #050505;
        border: 1px solid #D4AF37;
        color: #D4AF37;
        font-weight: 800;
      }

      .zv-studio-nav-btn:hover,
      .zv-studio-nav-btn.active {
        background: #111;
        border-color: #F5D67A;
        color: #F5D67A;
        box-shadow: 0 0 14px rgba(212, 175, 55, 0.18);
      }

      .zv-center {
        background: rgba(12, 14, 20, 0.90);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 14px;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        overflow-y: auto;
      }

      .zv-stats-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
      }

      .zv-stat-card {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 10px 12px;
      }

      .zv-server-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        background: rgba(255, 255, 255, 0.035);
        border: 1px solid rgba(255, 255, 255, 0.09);
        border-radius: 11px;
        padding: 12px 14px;
        transition: border-color 0.15s ease;
      }

      .zv-server-card.active-srv {
        border-color: rgba(245, 158, 11, 0.65);
        background: rgba(245, 158, 11, 0.07);
      }

      .zv-badge-cat {
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 1px;
        padding: 2px 7px;
        border-radius: 5px;
        background: rgba(239, 68, 68, 0.18);
        border: 1px solid rgba(239, 68, 68, 0.45);
        color: #fca5a5;
      }

      .zv-btn-gold {
        background: linear-gradient(90deg, #b45309, #f59e0b);
        border: none;
        border-radius: 8px;
        padding: 8px 14px;
        color: #111827;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 1px;
        cursor: pointer;
      }

      .zv-btn-gold:hover {
        filter: brightness(1.1);
      }

      .zv-btn-ghost {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 8px;
        padding: 8px 12px;
        color: #f3f4f6;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }

      .zv-input, .zv-select {
        background: rgba(8, 10, 15, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 8px;
        padding: 8px 10px;
        color: #fff;
        font-size: 12px;
        outline: none;
      }

      .zv-input:focus, .zv-select:focus {
        border-color: #f59e0b;
      }

      .zv-xp-bar-bg {
        width: 100%;
        height: 8px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 999px;
        overflow: hidden;
        margin-top: 6px;
      }

      .zv-xp-bar-fill {
        height: 100%;
        background: linear-gradient(90deg, #d97706, #fbbf24);
      }

      .zv-wardrobe-panel {
        display: none;
        flex-direction: column;
        gap: 10px;
        padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
      }

      .zv-wardrobe-panel.open {
        display: flex;
      }

      .zv-wardrobe-section {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.025);
      }

      .zv-wardrobe-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
      }

      .zv-outfits-toolbar {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .zv-outfits-toolbar .zv-input {
        flex: 1;
        min-width: 0;
      }

      .zv-outfit-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
        align-items: start;
        gap: 12px;
      }

      .zv-outfit-card {
        display: flex;
        flex-direction: column;
        gap: 9px;
        min-width: 0;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.09);
        border-radius: 12px;
        background: rgba(0, 0, 0, 0.2);
      }

      .zv-outfit-thumbnail {
        display: block;
        width: 100%;
        aspect-ratio: 7 / 9;
        object-fit: contain;
        border: 1px solid rgba(212, 175, 55, 0.28);
        border-radius: 8px;
        background: radial-gradient(ellipse at 50% 35%, #343434, #111);
      }

      @media(max-width:700px) {
        .zv-outfits-toolbar { flex-wrap: wrap; }
        .zv-outfit-grid { grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); }
      }

      .zv-control-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 12px;
      }

      .zv-right-column {
        min-width: 0;
        min-height: 0;
      }

      .zv-player-preview {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 0;
        overflow: hidden;
        border: 1px solid rgba(212, 175, 55, 0.55);
        border-radius: 12px;
        background: radial-gradient(ellipse at 50% 35%, rgba(86, 56, 13, 0.9), rgba(15, 13, 10, 0.98) 72%);
        box-shadow: inset 0 0 36px rgba(212, 175, 55, 0.08);
      }

      .zv-player-stage {
        position: absolute;
        inset: 0;
        overflow: hidden;
      }

      .zv-player-heading,
      .zv-player-hint {
        position: absolute;
        z-index: 1;
        left: 12px;
        right: 12px;
        text-align: center;
        pointer-events: none;
        text-shadow: 0 2px 8px #000;
      }

      .zv-player-heading {
        top: 14px;
        color: var(--zav-gold-light);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 1.4px;
      }

      .zv-player-hint {
        bottom: 14px;
        color: var(--zav-bone-dim);
        font-size: 9px;
        letter-spacing: 1px;
      }

      .zv-player-actions {
        position: absolute;
        z-index: 2;
        top: 50%;
        right: 8px;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 9px;
        transform: translateY(-50%);
      }

      .zv-player-action {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 42px;
        height: 42px;
        padding: 0 9px;
        overflow: hidden;
        border: 1px solid rgba(212, 175, 55, 0.65);
        border-radius: 24px;
        background: rgba(8, 8, 8, 0.9);
        color: var(--zav-gold-light);
        cursor: pointer;
        white-space: nowrap;
        transition: width 220ms ease, background 220ms ease, border-color 220ms ease, transform 220ms ease;
      }

      .zv-player-action:not(:disabled):hover,
      .zv-player-action:not(:disabled):focus-visible,
      .zv-player-action.active {
        width: 148px;
        border-color: var(--zav-gold-light);
        background: rgba(30, 25, 12, 0.96);
        transform: translateX(4px);
      }

      .zv-player-action:disabled {
        opacity: 0.55;
        cursor: default;
      }

      .zv-player-action-icon {
        flex: 0 0 22px;
        font-size: 19px;
        line-height: 1;
        text-align: center;
      }

      .zv-player-action-label {
        opacity: 0;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.5px;
        transition: opacity 140ms ease;
      }

      .zv-player-action:not(:disabled):hover .zv-player-action-label,
      .zv-player-action:not(:disabled):focus-visible .zv-player-action-label,
      .zv-player-action.active .zv-player-action-label {
        opacity: 1;
      }

      .zv-player-color-input {
        position: fixed;
        width: 1px;
        height: 1px;
        opacity: 0;
        pointer-events: none;
      }

      .zv-scene-color-btn {
        position: absolute;
        z-index: 2;
        bottom: 10px;
        left: 10px;
        display: flex;
        align-items: center;
        gap: 7px;
        width: 38px;
        height: 38px;
        padding: 0 9px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.65);
        border-radius: 22px;
        background: rgba(8, 8, 8, 0.88);
        color: #fff;
        cursor: pointer;
        transition: width 200ms ease, background 200ms ease;
      }

      .zv-scene-color-btn:hover,
      .zv-scene-color-btn:focus-visible {
        width: 106px;
        background: rgba(8, 8, 8, 0.98);
      }

      .zv-scene-color-label {
        opacity: 0;
        font-size: 9px;
        font-weight: 800;
        white-space: nowrap;
        transition: opacity 140ms ease;
      }

      .zv-scene-color-btn:hover .zv-scene-color-label,
      .zv-scene-color-btn:focus-visible .zv-scene-color-label {
        opacity: 1;
      }

      #zavotage-studio-modal {
        position: fixed;
        inset: 0;
        z-index: 40;
        display: none;
        align-items: stretch;
        justify-content: stretch;
        background:
          radial-gradient(circle at 68% 42%, rgba(212, 175, 55, 0.10), transparent 26%),
          linear-gradient(135deg, rgba(0,0,0,.97), rgba(10,10,10,.96));
        backdrop-filter: blur(14px);
        padding: 0;
        color: var(--zav-bone);
        font-family: var(--zav-font);
      }

      #zavotage-studio-modal.open { display: flex; }
      #zavotage-studio-modal.opening { animation: zav-studio-cinema-in 1s cubic-bezier(.22,.75,.22,1) both; }
      #zavotage-studio-modal.closing { animation: zav-studio-cinema-out 1s cubic-bezier(.22,.75,.22,1) both; }
      @keyframes zav-studio-cinema-in {
        0% { opacity: 0; filter: brightness(.15); clip-path: inset(48% 0 48% 0); }
        55% { opacity: .55; filter: brightness(.45); clip-path: inset(18% 0 18% 0); }
        100% { opacity: 1; filter: brightness(1); clip-path: inset(0); }
      }
      @keyframes zav-studio-cinema-out {
        0% { opacity: 1; filter: brightness(1); }
        100% { opacity: 0; filter: brightness(.08); clip-path: inset(48% 0 48% 0); }
      }

      .zv-studio-box {
        width: 100%;
        height: 100%;
        max-height: none;
        overflow: hidden;
        background:
          linear-gradient(rgba(212,175,55,.025) 1px, transparent 1px),
          linear-gradient(90deg, rgba(212,175,55,.025) 1px, transparent 1px),
          #080808;
        background-size: 32px 32px;
        border: 0;
        border-radius: 0;
        padding: 0;
        display: grid;
        grid-template-rows: 64px minmax(0,1fr) 44px;
        gap: 0;
        box-shadow: none;
      }

      .zv-studio-header { height:64px; padding:0 18px; display:flex; justify-content:space-between; align-items:center; gap:16px; border-bottom:1px solid rgba(212,175,55,.28); background:rgba(8,8,8,.96); }
      .zv-creator-workspace { min-height:0; display:grid; grid-template-columns:210px minmax(360px,1fr) 280px; grid-template-rows:minmax(320px,1fr) 175px; }
      .zv-creator-sidebar { grid-row:1/3; border-right:1px solid rgba(212,175,55,.22); padding:14px 10px; background:#0b0b0b; display:flex; flex-direction:column; gap:7px; }
      .zv-creator-label { margin:4px 6px 8px; color:var(--zav-gold); font-size:9px; letter-spacing:2px; }
      .zv-creator-nav { height:38px; text-align:left; background:transparent; border:1px solid transparent; color:var(--zav-bone-dim); border-radius:6px; padding:0 10px; cursor:pointer; }
      .zv-creator-nav.active,.zv-creator-nav:hover { background:#161616; border-color:rgba(212,175,55,.42); color:var(--zav-gold-light); }
      .zv-creator-viewport { min-width:0; min-height:0; display:grid; grid-template-rows:auto minmax(0,1fr) auto; background:#050505; }
      .zv-creator-toolbar { min-height:42px; display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; padding:5px 8px; border-bottom:1px solid rgba(212,175,55,.15); color:var(--zav-bone-dim); font-size:9px; }.zv-creator-camera-controls{display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end}      .zv-creator-toolbar button{min-width:28px;height:27px;padding:0 5px;border:1px solid rgba(212,175,55,.3);border-radius:4px;background:#111;color:var(--zav-gold);font-size:8px;cursor:pointer}.zv-creator-toolbar button.active,.zv-creator-toolbar button:hover{background:#D4AF37;color:#080808}.zv-creator-toolbar button:disabled{opacity:.45;cursor:not-allowed}
      .zv-creator-preview { position:relative; min-height:220px; overflow:hidden; background:#050505; }.zv-creator-preview canvas{position:absolute;inset:0;width:100%;height:100%;display:block}.zv-creator-preview-empty{position:absolute;inset:0;display:grid;place-content:center;gap:6px;z-index:1;pointer-events:none;color:var(--zav-gold-light);text-align:center;font-size:12px}.zv-creator-preview-empty[hidden]{display:none}.zv-creator-preview-empty span{color:var(--zav-bone-dim);font-size:10px}.zv-creator-preview-status{position:absolute;z-index:2;left:8px;bottom:7px;max-width:70%;padding:4px 7px;border-radius:4px;background:rgba(0,0,0,.7);color:var(--zav-bone-dim);font-size:9px;pointer-events:none}
      .zv-creator-import { display:grid;grid-template-columns:minmax(100px,1fr) auto minmax(120px,1fr);gap:8px;align-items:center;padding:8px;border-top:1px solid rgba(212,175,55,.15); }.zv-creator-import label{display:grid;gap:5px;color:var(--zav-bone-dim);font-size:9px}.zv-creator-import input[type="file"]{width:100%;padding:5px;color:var(--zav-bone-dim);font-size:9px}.zv-preview-thumb{display:block;width:60px;height:42px;margin-bottom:4px;object-fit:cover;border:1px solid rgba(212,175,55,.4);border-radius:4px;background:#080808}.zv-preview-thumb[hidden]{display:none}.zv-preview-capture{min-height:32px;padding:5px 8px;border:1px solid var(--zav-gold);border-radius:5px;background:#D4AF37;color:#080808;font-size:9px;font-weight:800;cursor:pointer}.zv-preview-capture:disabled{opacity:.55;cursor:wait}
      .zv-creator-inspector { grid-row:1/3; grid-column:3; border-left:1px solid rgba(212,175,55,.22); padding:12px; background:#0d0d0d; overflow-y:auto; display:flex;flex-direction:column;gap:8px; }.zv-creator-inspector label{display:grid;gap:4px;font-size:9px;color:var(--zav-bone-dim)}
      .zv-creator-transform{border:1px solid rgba(212,175,55,.18);padding:8px;display:grid;grid-template-columns:repeat(2,1fr);gap:6px}.zv-creator-transform>div{grid-column:1/3;color:var(--zav-gold);font-size:9px}.zv-creator-transform input{width:100%;background:#080808;border:1px solid rgba(212,175,55,.25);color:var(--zav-bone);padding:6px}
      .zv-creator-assets { grid-column:2; grid-row:2; min-height:0; overflow:auto; border-top:1px solid rgba(212,175,55,.22); background:#0a0a0a; padding:10px; }.zv-creator-assets-head{display:flex;justify-content:space-between;color:var(--zav-bone-dim);font-size:9px;margin-bottom:8px}.zv-creator-assets-head b{color:var(--zav-gold)}
      .zv-creator-footer { display:flex;justify-content:space-between;align-items:center;padding:0 14px;border-top:1px solid rgba(212,175,55,.22);color:var(--zav-bone-dim);font-size:9px; }
      @media(max-width:900px){.zv-creator-workspace{grid-template-columns:150px minmax(260px,1fr) 220px}.zv-creator-inspector{grid-column:3}.zv-creator-assets{grid-column:2}.zv-creator-sidebar{grid-row:1/3}}
      .zv-studio-title { font-family:var(--zav-font-display); font-size:17px; font-weight:900; letter-spacing:0; color:var(--zav-gold); }
      .zv-studio-subtitle { margin-top:5px; font-size:10px; color:var(--zav-bone-dim); }
      .zv-studio-section { background:var(--zav-bg-card); border:var(--zav-border-soft); border-radius:var(--zav-radius-sm); padding:14px; }
      .zv-studio-section-title { margin-bottom:10px; font-size:11px; font-weight:800; letter-spacing:0; color:var(--zav-gold); }
      .zv-studio-form { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:8px; }
      .zv-studio-form .zv-input, .zv-studio-form .zv-select { width:100%; }
      .zv-studio-form-error { grid-column:1/-1; min-height:16px; color:var(--zav-gold-light); font-size:11px; }
      .zv-studio-inventory { display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:10px; }
      .zv-studio-item { background:var(--zav-bg-card-2); border:var(--zav-border-soft); border-radius:var(--zav-radius-sm); padding:12px; }
      .zv-studio-item-actions { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:10px; }
      .zv-studio-badge { display:inline-block; margin-right:4px; padding:3px 6px; border:var(--zav-border-soft); border-radius:4px; background:var(--zav-bg); color:var(--zav-gold); font-size:9px; letter-spacing:1px; }
      .zv-studio-server-row { display:grid; grid-template-columns:1fr auto auto; align-items:center; gap:10px; }
      .zv-studio-toggle { display:flex; align-items:center; gap:8px; color:var(--zav-bone-dim); font-size:11px; }
      .zv-studio-stats { display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; }
      .zv-studio-stat { padding:10px; border:var(--zav-border-soft); border-radius:var(--zav-radius-sm); }
      .zv-studio-progress { height:5px; margin-top:8px; background:var(--zav-black); border:var(--zav-border-soft); overflow:hidden; }
      .zv-studio-progress span { display:block; height:100%; background:var(--zav-gold); }
      .zv-studio-toast { position:absolute; left:50%; bottom:18px; transform:translateX(-50%); background:var(--zav-bg-card); border:var(--zav-border); border-radius:var(--zav-radius-sm); color:var(--zav-gold-light); padding:9px 14px; font-size:11px; box-shadow:var(--zav-glow); }
      .zv-shop { height:100%; min-height:0; overflow-y:auto; background:radial-gradient(circle at 70% 20%, rgba(212,175,55,.08), transparent 32%), #0a0a0a; border:1px solid rgba(212,175,55,.45); border-radius:14px; padding:14px; }
      .zv-shop-header { margin-bottom:10px; }.zv-shop-searchrow { display:flex; gap:8px; }.zv-shop-searchrow input { flex:1; }
      .zv-shop-chips { display:flex; gap:6px; flex-wrap:wrap; margin:8px 0; }.zv-shop-chip { padding:6px 9px; border:1px solid rgba(212,175,55,.35); background:#111; color:var(--zav-bone-dim); border-radius:8px; cursor:pointer; }.zv-shop-chip.active { background:var(--zav-gold); color:#000; }
      .zv-shop-controls { display:flex; justify-content:space-between; gap:8px; align-items:center; }.zv-shop-genders { display:flex; gap:5px; }
      .zv-shop-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-top:10px; }.zv-product-card { min-width:0; position:relative; background:#111; border:1px solid #D4AF37; border-radius:14px; padding:10px; transition:.15s ease; }.zv-product-card:hover { transform:translateY(-4px); box-shadow:0 0 24px rgba(212,175,55,.35); }
      .zv-product-image { height:92px; display:grid; place-items:center; font-size:48px; background:#0a0a0a; border:1px solid rgba(212,175,55,.25); border-radius:8px; }.zv-favorite { position:absolute; right:12px; top:12px; width:34px; height:34px; border-radius:50%; border:1px solid #D4AF37; background:#000; color:#D4AF37; font-size:20px; cursor:pointer; }.zv-favorite.active { background:#D4AF37; color:#000; }
      .zv-product-name { margin-top:8px; font-weight:900; letter-spacing:0; }.zv-product-price { color:var(--zav-gold-light); font-size:18px; font-weight:900; margin:5px 0; }.zv-product-actions { display:grid; grid-template-columns:1fr 1fr 1fr; gap:5px; }.zv-product-actions button { font-size:9px; padding:7px 4px; }
      .zv-assets-section { margin-top:16px; }.zv-assets-section-title { color:var(--zav-gold-light); font-size:12px; letter-spacing:.6px; }.zv-assets-category { margin-top:12px; }.zv-assets-category h4 { margin:0 0 7px; color:var(--zav-gold); font-size:11px; }.zv-assets-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(175px,1fr)); gap:9px; }.zv-public-asset-card { min-width:0; position:relative; overflow:hidden; padding:9px; border:1px solid rgba(212,175,55,.3); border-radius:9px; background:#111; }.zv-public-asset-thumbnail { display:grid; height:90px; place-items:center; overflow:hidden; border-radius:6px; background:#080808; color:var(--zav-gold); font-size:32px; }.zv-public-asset-thumbnail img { width:100%; height:100%; object-fit:cover; }.zv-public-asset-details strong,.zv-public-asset-details span,.zv-public-asset-details b { display:block; overflow:hidden; margin-top:5px; text-overflow:ellipsis; white-space:nowrap; }.zv-public-asset-details strong { font-size:11px; }.zv-public-asset-details span { color:var(--zav-bone-dim); font-size:9px; }.zv-public-asset-details b { color:var(--zav-gold-light); font-size:11px; }      .zv-limited-edition-badge { position:absolute; top:14px; left:14px; padding:4px 6px; border-radius:4px; background:var(--zav-gold); color:#080808; font-size:8px; font-weight:900; letter-spacing:.3px; }.zv-public-asset-link { display:block; width:100%; margin-top:8px; padding:7px; border:1px solid var(--zav-gold); border-radius:6px; background:transparent; color:var(--zav-gold-light); cursor:pointer; font-family:inherit; font-size:9px; text-align:center; text-decoration:none; }.zv-assets-empty { color:var(--zav-bone-dim); font-size:10px; }
      .zv-creator-import label { display:grid; gap:6px; color:var(--zav-bone-dim); font-size:10px; }.zv-creator-import input[type="file"] { width:100%; padding:8px; color:var(--zav-bone-dim); font-size:10px; }.zv-upload-fee { padding:10px; border:1px solid rgba(212,175,55,.4); border-radius:8px; color:var(--zav-bone-dim); font-size:11px; }.zv-upload-fee b { color:var(--zav-gold-light); font-size:13px; }
      .zv-file-picker{display:grid;gap:5px;color:var(--zav-bone-dim);font-size:10px}.zv-asset-file-name{overflow:hidden;color:var(--zav-gold-light);font-size:9px;text-overflow:ellipsis;white-space:nowrap}.zv-select-model{min-height:32px;padding:5px 8px;border:1px solid rgba(212,175,55,.45);border-radius:5px;background:#111;color:var(--zav-gold-light);font-size:9px;font-weight:800;cursor:pointer}
      .zv-copy-control{display:grid;grid-template-columns:1fr 72px;gap:7px;align-items:center;padding:8px;border:1px solid rgba(212,175,55,.25);border-radius:7px;color:var(--zav-bone-dim);font-size:10px}.zv-copy-control[hidden]{display:none}.zv-copy-control input{min-width:0}.zv-sale-fee{color:var(--zav-bone-dim);font-size:10px;line-height:1.5}.zv-sale-fee strong{color:var(--zav-gold-light)}.zv-asset-stock{display:block;color:var(--zav-gold-light);font-size:9px;margin-top:5px}.zv-asset-breakdown{display:block;color:var(--zav-bone-dim);font-size:9px;white-space:normal!important}.zv-public-asset-link.zv-buy-asset{background:var(--zav-gold);color:#080808;font-weight:800}.zv-public-asset-link:disabled{opacity:.5;cursor:not-allowed}.zv-copy-thumbnail{width:64px;height:48px;object-fit:cover;border-radius:4px;margin:0 10px 6px 0;float:left}
      .zv-shop-modal,.zv-gift-modal { position:fixed; inset:0; z-index:120; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,.75); }.zv-shop-modal-box,.zv-gift-modal-box { width:min(480px,92vw); background:#0a0a0a; border:1px solid #D4AF37; border-radius:14px; padding:18px; }.zv-cart-drawer { position:fixed; right:0; top:0; bottom:0; z-index:130; width:min(380px,92vw); background:#0a0a0a; border-left:1px solid #D4AF37; padding:16px; overflow-y:auto; }.zv-cart-row { display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid rgba(212,175,55,.25); padding:10px 0; }

      .zv-footer {
        display: flex;
        justify-content: space-between;
        font-size: 10px;
        color: #9ca3af;
        letter-spacing: 1px;
      }

      .z-auth-screen {
        position: fixed;
        inset: 0;
        z-index: 200;
        display: flex;
        flex-direction: column;
        min-height: 100vh;
        padding: clamp(20px, 4vw, 56px) clamp(20px, 6vw, 88px) 24px;
        overflow-x: hidden;
        overflow-y: auto;
        color: #f8f6f0;
        font-family: var(--zav-font);
        background: #10110f;
        isolation: isolate;
      }

      .z-auth-screen::before,
      .z-auth-screen::after {
        position: absolute;
        z-index: -1;
        content: "";
        inset: 0;
        pointer-events: none;
      }

      .z-auth-screen::before {
        background:
          linear-gradient(90deg, rgba(8, 10, 11, .83) 0%, rgba(8, 10, 11, .56) 47%, rgba(8, 10, 11, .72) 100%),
          linear-gradient(0deg, rgba(7, 9, 10, .75), transparent 35%, rgba(7, 9, 10, .2)),
          url('/Fondo_Zavotage.jpg') center 53% / cover no-repeat;
        transform: scale(1.025);
        animation: z-auth-landscape 24s ease-in-out infinite alternate;
      }

      .z-auth-screen::after {
        background: radial-gradient(ellipse at 75% 45%, transparent 0, rgba(3, 5, 6, .18) 58%, rgba(3, 5, 6, .48) 100%);
      }

      .z-auth-topbar,
      .z-auth-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
      }

      .z-auth-brand {
        display: inline-flex;
        align-items: center;
        gap: 12px;
        color: #fff;
        text-decoration: none;
      }

      .z-auth-brand-mark {
        display: grid;
        width: 42px;
        height: 42px;
        place-items: center;
        border: 1px solid rgba(227, 194, 117, .72);
        border-radius: 13px;
        background: linear-gradient(145deg, rgba(255,255,255,.16), rgba(255,255,255,.035));
        color: #e8c77d;
        font-family: var(--zav-font-display);
        font-size: 24px;
        box-shadow: inset 0 1px rgba(255,255,255,.16), 0 8px 32px rgba(0,0,0,.2);
      }

      .z-auth-brand-name {
        display: block;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 3px;
      }

      .z-auth-brand-caption {
        display: block;
        margin-top: 4px;
        color: rgba(242, 238, 227, .64);
        font-size: 9px;
        letter-spacing: 1.65px;
      }

      .z-auth-guest {
        padding: 10px 15px;
        border: 1px solid rgba(255,255,255,.26);
        border-radius: 999px;
        background: rgba(10,12,12,.2);
        color: rgba(255,255,255,.88);
        font: inherit;
        font-size: 11px;
        letter-spacing: .3px;
        cursor: pointer;
        backdrop-filter: blur(12px);
        transition: border-color .2s, background .2s, transform .2s;
      }

      .z-auth-guest:hover {
        transform: translateY(-1px);
        border-color: rgba(232,199,125,.8);
        background: rgba(10,12,12,.48);
      }

      .z-auth-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(360px, 450px);
        align-items: center;
        gap: clamp(40px, 9vw, 150px);
        width: min(1120px, 100%);
        margin: auto;
        padding: 45px 0;
      }

      .z-auth-intro {
        max-width: 555px;
        animation: z-auth-rise .8s cubic-bezier(.2,.8,.2,1) both;
      }

      .z-auth-eyebrow,
      .z-auth-card-eyebrow {
        display: flex;
        align-items: center;
        gap: 10px;
        color: #e8c77d;
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 2.4px;
        text-transform: uppercase;
      }

      .z-auth-eyebrow::before {
        width: 22px;
        height: 1px;
        background: #e8c77d;
        content: "";
      }

      .z-auth-intro h1 {
        margin: 22px 0 18px;
        color: #fff;
        font-family: var(--zav-font-display);
        font-size: clamp(44px, 5.3vw, 72px);
        font-weight: 500;
        letter-spacing: -2.7px;
        line-height: .99;
        text-wrap: balance;
      }

      .z-auth-intro h1 span {
        color: #e8c77d;
        font-style: italic;
        font-weight: 400;
      }

      .z-auth-description {
        max-width: 430px;
        margin: 0;
        color: rgba(244, 242, 235, .72);
        font-size: 14px;
        line-height: 1.8;
      }

      .z-auth-world-note {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 35px;
        color: rgba(255,255,255,.74);
        font-size: 10px;
        letter-spacing: .8px;
      }

      .z-auth-world-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #b6d59c;
        box-shadow: 0 0 12px rgba(182,213,156,.72);
      }

      .z-auth-card {
        width: 100%;
        padding: clamp(24px, 3.2vw, 38px);
        border: 1px solid rgba(255,255,255,.19);
        border-radius: 20px;
        background: linear-gradient(145deg, rgba(23,25,24,.84), rgba(13,15,15,.78));
        box-shadow: 0 28px 90px rgba(0,0,0,.43), inset 0 1px rgba(255,255,255,.08);
        backdrop-filter: blur(24px);
        animation: z-auth-rise .8s .12s cubic-bezier(.2,.8,.2,1) both;
      }

      .z-auth-card-head {
        margin-bottom: 25px;
      }

      .z-auth-card-eyebrow {
        color: rgba(232,199,125,.9);
        font-size: 8px;
        letter-spacing: 2px;
      }

      .z-auth-card h2 {
        margin: 11px 0 7px;
        color: #fff;
        font-family: var(--zav-font-display);
        font-size: 29px;
        font-weight: 500;
        letter-spacing: -.5px;
      }

      .z-auth-card-head p {
        margin: 0;
        color: rgba(244,242,235,.61);
        font-size: 11px;
      }

      .z-auth-mode-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px;
        padding: 4px;
        margin-bottom: 18px;
        border: 1px solid rgba(255,255,255,.1);
        border-radius: 10px;
        background: rgba(0,0,0,.2);
      }

      .z-auth-mode {
        min-height: 37px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: rgba(255,255,255,.59);
        font: inherit;
        font-size: 11px;
        cursor: pointer;
        transition: color .2s, background .2s, box-shadow .2s;
      }

      .z-auth-mode.active {
        background: rgba(255,255,255,.1);
        box-shadow: 0 1px 5px rgba(0,0,0,.18);
        color: #fff;
      }

      .z-auth-providers {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 9px;
      }

      .z-auth-provider {
        display: flex;
        min-height: 43px;
        align-items: center;
        justify-content: center;
        gap: 9px;
        border: 1px solid rgba(255,255,255,.16);
        border-radius: 9px;
        background: rgba(255,255,255,.055);
        color: #f6f5f1;
        font: inherit;
        font-size: 11px;
        cursor: pointer;
        transition: transform .18s, border-color .18s, background .18s;
      }

      .z-auth-provider:hover {
        transform: translateY(-1px);
        border-color: rgba(232,199,125,.55);
        background: rgba(255,255,255,.095);
      }

      .z-auth-provider svg {
        width: 16px;
        height: 16px;
        flex: 0 0 auto;
      }

      .z-auth-divider {
        display: flex;
        align-items: center;
        gap: 12px;
        margin: 19px 0;
        color: rgba(255,255,255,.38);
        font-size: 9px;
        letter-spacing: .4px;
      }

      .z-auth-divider::before,
      .z-auth-divider::after {
        height: 1px;
        flex: 1;
        background: rgba(255,255,255,.12);
        content: "";
      }

      .z-auth-form {
        display: grid;
        gap: 13px;
      }

      .z-auth-field {
        display: grid;
        gap: 7px;
        color: rgba(249,247,241,.84);
        font-size: 10px;
        font-weight: 600;
        letter-spacing: .2px;
      }

      .z-auth-field-note {
        color: rgba(255,255,255,.48);
        font-size: 9px;
        font-weight: 400;
        line-height: 1.5;
      }

      .z-auth-public-note {
        padding: 10px 12px;
        border: 1px solid rgba(232,199,125,.2);
        border-radius: 8px;
        background: rgba(232,199,125,.05);
        color: rgba(255,255,255,.66);
        font-size: 9px;
        font-weight: 400;
        line-height: 1.6;
      }

      .z-auth-field input {
        width: 100%;
        height: 44px;
        box-sizing: border-box;
        padding: 0 13px;
        border: 1px solid rgba(255,255,255,.15);
        border-radius: 8px;
        outline: none;
        background: rgba(0,0,0,.2);
        color: #fff;
        font: inherit;
        font-size: 12px;
        transition: border-color .2s, box-shadow .2s;
      }

      .z-auth-field input::placeholder {
        color: rgba(255,255,255,.35);
      }

      .z-auth-field input:focus {
        border-color: rgba(232,199,125,.72);
        box-shadow: 0 0 0 3px rgba(232,199,125,.1);
      }

      .z-auth-submit {
        display: flex;
        min-height: 46px;
        align-items: center;
        justify-content: center;
        gap: 9px;
        margin-top: 4px;
        border: 1px solid rgba(246,220,159,.8);
        border-radius: 9px;
        background: linear-gradient(110deg, #d6b66f, #f0d99f);
        color: #171611;
        font: inherit;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: .5px;
        cursor: pointer;
        transition: filter .2s, transform .2s, box-shadow .2s;
      }

      .z-auth-submit:hover {
        transform: translateY(-1px);
        filter: brightness(1.07);
        box-shadow: 0 8px 24px rgba(207,174,99,.2);
      }

      .z-auth-feedback {
        min-height: 15px;
        margin: 0;
        color: #e8c77d;
        font-size: 10px;
        line-height: 1.5;
      }

      .z-auth-legal {
        margin: 16px 0 0;
        color: rgba(255,255,255,.43);
        font-size: 9px;
        line-height: 1.7;
        text-align: center;
      }

      .z-auth-legal a {
        color: rgba(239,216,163,.85);
        text-decoration: none;
      }

      .z-auth-footer {
        color: rgba(255,255,255,.46);
        font-size: 9px;
        letter-spacing: 1px;
      }

      .z-auth-footer-mark {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .z-auth-footer-mark::before {
        width: 18px;
        height: 1px;
        background: rgba(232,199,125,.72);
        content: "";
      }

      @keyframes z-auth-rise {
        from { opacity: 0; transform: translateY(14px); }
        to { opacity: 1; transform: translateY(0); }
      }

      @keyframes z-auth-landscape {
        from { transform: scale(1.025) translate3d(0, 0, 0); }
        to { transform: scale(1.08) translate3d(-.5%, -.4%, 0); }
      }

      @media(max-width: 780px) {
        .z-auth-screen { padding: 20px 22px; }
        .z-auth-screen::before { animation: none; transform: none; }
        .z-auth-layout {
          grid-template-columns: 1fr;
          justify-items: center;
          gap: 30px;
          padding: 36px 0;
        }
        .z-auth-intro { width: min(100%, 450px); text-align: center; }
        .z-auth-eyebrow { justify-content: center; }
        .z-auth-intro h1 { margin: 15px 0 12px; font-size: clamp(40px, 10vw, 62px); }
        .z-auth-description { margin: 0 auto; font-size: 12px; }
        .z-auth-world-note { justify-content: center; margin-top: 16px; }
        .z-auth-card { width: min(100%, 450px); box-sizing: border-box; }
        .z-auth-footer { padding-top: 8px; }
      }

      @media(max-width: 440px) {
        .z-auth-screen { padding: 17px 15px; }
        .z-auth-brand-mark { width: 36px; height: 36px; }
        .z-auth-brand-name { font-size: 11px; }
        .z-auth-brand-caption { font-size: 8px; letter-spacing: 1.15px; }
        .z-auth-guest { padding: 9px 10px; font-size: 10px; }
        .z-auth-layout { gap: 22px; padding: 27px 0; }
        .z-auth-intro h1 { font-size: 43px; }
        .z-auth-card { padding: 23px 19px; }
        .z-auth-footer { font-size: 8px; }
      }

      @media(prefers-reduced-motion: reduce) {
        .z-auth-screen::before,
        .z-auth-intro,
        .z-auth-card { animation: none; }
        .z-auth-guest,
        .z-auth-provider,
        .z-auth-submit { transition: none; }
      }
    `;
    document.head.appendChild(style);
  }

  private buildAuthOverlay(): void {
    this.authOverlay = document.createElement('div');
    this.authOverlay.className = 'z-auth-screen';
    this.authOverlay.setAttribute('role', 'dialog');
    this.authOverlay.setAttribute('aria-modal', 'true');
    this.authOverlay.setAttribute('aria-label', 'Inicio de sesión de Zavotage');
    this.renderAuthOverlay();
  }

  private renderAuthOverlay(): void {
    const isRegister = this.authMode === 'register';
    this.authOverlay.innerHTML = `
      <header class="z-auth-topbar">
        <div class="z-auth-brand" aria-label="Zavotage">
          <span class="z-auth-brand-mark" aria-hidden="true">Z</span>
          <span>
            <span class="z-auth-brand-name">ZAVOTAGE</span>
            <span class="z-auth-brand-caption">TU MUNDO, A TU MANERA</span>
          </span>
        </div>
        <button type="button" class="z-auth-guest" data-auth-guest>Explorar como invitado <span aria-hidden="true">↗</span></button>
      </header>

      <div class="z-auth-layout">
        <section class="z-auth-intro" aria-label="Bienvenido a Zavotage">
          <div class="z-auth-eyebrow">UN UNIVERSO POR DESCUBRIR</div>
          <h1>Un mundo.<br /><span>Tu historia.</span></h1>
          <p class="z-auth-description">Explora nuevos espacios, crea tu estilo y encuentra tu lugar en un universo hecho para compartir.</p>
          <div class="z-auth-world-note"><span class="z-auth-world-dot"></span> El Lobby Central te está esperando</div>
        </section>

        <section class="z-auth-card" aria-labelledby="z-auth-title">
          <div class="z-auth-card-head">
            <div class="z-auth-card-eyebrow">ZAVOTAGE · ACCESO DE MIEMBROS</div>
            <h2 id="z-auth-title">${isRegister ? 'Crea tu cuenta' : 'Qué gusto verte'}</h2>
            <p>${isRegister ? 'Empieza tu próxima aventura en Zavotage.' : 'Entra a tu mundo y continúa donde lo dejaste.'}</p>
          </div>

          <div class="z-auth-mode-tabs" role="tablist" aria-label="Tipo de acceso">
            <button type="button" class="z-auth-mode ${!isRegister ? 'active' : ''}" data-auth-mode="login" role="tab" aria-selected="${!isRegister}">Iniciar sesión</button>
            <button type="button" class="z-auth-mode ${isRegister ? 'active' : ''}" data-auth-mode="register" role="tab" aria-selected="${isRegister}">Crear cuenta</button>
          </div>

          <div class="z-auth-providers">
            <button type="button" class="z-auth-provider" data-auth-provider="Google">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.75 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.11A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.11V7.05H2.15A11 11 0 0 0 1 12c0 1.78.43 3.46 1.15 4.95l3.69-2.84Z"/><path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.85 6.05l3.69 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>
              Google
            </button>
            <button type="button" class="z-auth-provider" data-auth-provider="Apple ID">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.37 12.62c.02 2.18 1.91 2.9 1.93 2.91-.02.05-.3 1.04-.99 2.06-.6.89-1.23 1.77-2.22 1.79-.97.02-1.28-.58-2.39-.58-1.11 0-1.45.56-2.37.6-.95.03-1.67-.96-2.27-1.85-1.24-1.79-2.19-5.06-.91-7.27a3.5 3.5 0 0 1 2.96-1.8c.92-.02 1.79.63 2.36.63.57 0 1.63-.78 2.75-.67.47.02 1.8.19 2.65 1.43-.07.04-1.58.92-1.56 2.75ZM14.56 6.9c.5-.6.83-1.44.74-2.27-.72.03-1.6.48-2.12 1.08-.47.54-.88 1.4-.77 2.22.81.06 1.64-.41 2.15-1.03Z"/></svg>
              Apple ID
            </button>
          </div>

          <div class="z-auth-divider">o continúa con tu correo</div>

          <form class="z-auth-form" id="z-auth-email-form">
            ${isRegister ? `
              <label class="z-auth-field">
                Nombre de usuario
                <input name="username" type="text" autocomplete="username" placeholder="tu_nombre" minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" aria-describedby="z-auth-username-hint" required />
                <span class="z-auth-field-note" id="z-auth-username-hint">3–20 caracteres: letras, números y guion bajo. Comprobaremos si está disponible y asignaremos tu ID único.</span>
              </label>
            ` : ''}
            <label class="z-auth-field">
              Correo electrónico
              <input name="email" type="email" autocomplete="email" placeholder="tu@correo.com" required />
            </label>
            <label class="z-auth-field">
              Contraseña
              <input name="password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="${isRegister ? 'Crea una contraseña segura' : 'Ingresa tu contraseña'}" minlength="${isRegister ? '8' : '1'}" required />
            </label>
            ${isRegister ? `
              <p class="z-auth-public-note">Tu ID, nombre de usuario y fecha de creación serán visibles en perfiles públicos. Tu correo permanece privado.</p>
            ` : ''}
            <button type="submit" class="z-auth-submit">${isRegister ? 'Crear cuenta' : 'Iniciar sesión'} <span aria-hidden="true">→</span></button>
            <p class="z-auth-feedback" role="status" aria-live="polite"></p>
          </form>

          <p class="z-auth-legal">Al continuar, aceptas nuestros <a href="#" data-auth-legal="Términos de servicio">Términos de servicio</a> y <a href="#" data-auth-legal="Política de privacidad">Política de privacidad</a>.</p>
        </section>
      </div>

      <footer class="z-auth-footer">
        <span class="z-auth-footer-mark">UN UNIVERSO EN CONSTANTE EXPANSIÓN</span>
        <span>© 2026 ZAVOTAGE</span>
      </footer>
    `;

    this.authOverlay.querySelectorAll<HTMLButtonElement>('[data-auth-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.authMode;
        if (mode === 'login' || mode === 'register') {
          this.authMode = mode;
          this.renderAuthOverlay();
        }
      });
    });

    this.authOverlay.querySelector<HTMLButtonElement>('[data-auth-guest]')?.addEventListener('click', () => {
      this.authOverlay.style.display = 'none';
    });

    this.authOverlay.querySelectorAll<HTMLButtonElement>('[data-auth-provider]').forEach((button) => {
      button.addEventListener('click', () => {
        const provider = button.dataset.authProvider;
        if (provider === 'Google' || provider === 'Apple ID') void this.handleAuthProvider(provider);
      });
    });

    this.authOverlay.querySelectorAll<HTMLAnchorElement>('[data-auth-legal]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        this.setAuthFeedback(`${link.dataset.authLegal}: contenido pendiente de publicar.`);
      });
    });

    this.authOverlay.querySelector<HTMLFormElement>('#z-auth-email-form')?.addEventListener('submit', (event) => {
      void this.handleEmailAuth(event);
    });
  }

  private async handleEmailAuth(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement) || !form.reportValidity()) return;
    if (!isFirebaseConfigured) {
      this.setAuthFeedback('Firebase todavía no está configurado. Consulta BACKEND_SETUP.md.');
      return;
    }

    const formData = new FormData(form);
    const email = String(formData.get('email') ?? '').trim();
    const password = String(formData.get('password') ?? '');
    let isBusy = false;

    try {
      const [{ firebaseAuth }, auth] = await Promise.all([
        import('../services/firebase'),
        import('firebase/auth'),
      ]);
      if (!firebaseAuth) throw new Error('No se pudo inicializar Firebase Authentication.');

      this.setAuthBusy(true);
      isBusy = true;
      if (this.authMode === 'register') {
        const username = String(formData.get('username') ?? '').trim();

        const signedInUser = firebaseAuth.currentUser;
        const alreadySignedInWithEmail = signedInUser?.email?.toLowerCase() === email.toLowerCase();
        const createdNewUser = !alreadySignedInWithEmail;
        const user = createdNewUser
          ? (await auth.createUserWithEmailAndPassword(firebaseAuth, email, password)).user
          : signedInUser;
        if (!user) throw new Error('No se pudo inicializar Firebase Authentication.');
        await this.completeFirebaseRegistration(user, username, createdNewUser);
      } else {
        const signedInUser = firebaseAuth.currentUser;
        const user = signedInUser?.email === email
          ? signedInUser
          : (await auth.signInWithEmailAndPassword(firebaseAuth, email, password)).user;
        await this.openFirebaseProfile(user);
      }
    } catch (error) {
      console.error('No se pudo completar la autenticación de Zavotage.', error);
      this.setAuthFeedback(this.authErrorMessage(error));
    } finally {
      if (isBusy) this.setAuthBusy(false);
    }
  }

  private async handleAuthProvider(providerName: 'Google' | 'Apple ID'): Promise<void> {
    if (!isFirebaseConfigured) {
      this.setAuthFeedback('Firebase todavía no está configurado. Consulta BACKEND_SETUP.md.');
      return;
    }

    let isBusy = false;
    try {
      const [{ firebaseAuth }, auth] = await Promise.all([
        import('../services/firebase'),
        import('firebase/auth'),
      ]);
      if (!firebaseAuth) throw new Error('No se pudo inicializar Firebase Authentication.');

      let username = '';
      if (this.authMode === 'register') {
        const usernameInput = this.authOverlay.querySelector<HTMLInputElement>('input[name="username"]');
        if (!usernameInput?.reportValidity()) return;
        username = usernameInput.value.trim();
      }

      this.setAuthBusy(true);
      isBusy = true;
      const provider = providerName === 'Google'
        ? new auth.GoogleAuthProvider()
        : new auth.OAuthProvider('apple.com');
      const credential = await auth.signInWithPopup(firebaseAuth, provider);
      if (this.authMode === 'register') {
        const isNewUser = auth.getAdditionalUserInfo(credential)?.isNewUser ?? false;
        if (isNewUser) {
          await this.completeFirebaseRegistration(credential.user, username, true);
        } else {
          const [{ firebaseDb }, firestore] = await Promise.all([
            import('../services/firebase'),
            import('firebase/firestore'),
          ]);
          if (!firebaseDb) throw new Error('Cloud Firestore no está configurado.');
          const profile = await firestore.getDoc(firestore.doc(firebaseDb, 'privateProfiles', credential.user.uid));
          if (profile.exists()) {
            await this.openFirebaseProfile(credential.user);
          } else {
            await this.completeFirebaseRegistration(credential.user, username, false);
          }
        }
      } else {
        await this.openFirebaseProfile(credential.user);
      }
    } catch (error) {
      console.error(`No se pudo iniciar sesión con ${providerName}.`, error);
      this.setAuthFeedback(this.authErrorMessage(error));
    } finally {
      if (isBusy) this.setAuthBusy(false);
    }
  }

  private async completeFirebaseRegistration(user: User, username: string, deleteOnUsernameConflict: boolean): Promise<void> {
    const [{ firebaseAuth }, registration, auth] = await Promise.all([
      import('../services/firebase'),
      import('../services/firestoreRegistration'),
      import('firebase/auth'),
    ]);
    if (!firebaseAuth || firebaseAuth.currentUser?.uid !== user.uid) {
      throw new Error('La sesión de Firebase no está disponible.');
    }
    try {
      const profile = await registration.createFirestoreUserProfile(user, user.email ?? '', username);
      this.activateAuthenticatedUser(profile.username, profile.uid);
    } catch (error) {
      if (deleteOnUsernameConflict && error instanceof registration.UsernameAlreadyTakenError) {
        try {
          await auth.deleteUser(user);
        } catch (cleanupError) {
          console.error('No se pudo eliminar la cuenta nueva después del conflicto de nombre.', cleanupError);
          throw new Error('Ese nombre ya está en uso. No se pudo eliminar la cuenta nueva; inicia sesión para recuperarla.');
        }
      }
      throw error;
    }
  }

  private async openFirebaseProfile(user: User): Promise<void> {
    const [{ firebaseAuth, firebaseDb }, firestore] = await Promise.all([
      import('../services/firebase'),
      import('firebase/firestore'),
    ]);
    if (!firebaseDb || firebaseAuth?.currentUser?.uid !== user.uid) {
      throw new Error('La sesión de Firebase no está disponible.');
    }
    const profileSnapshot = await firestore.getDoc(firestore.doc(firebaseDb, 'privateProfiles', user.uid));
    const username = profileSnapshot.data()?.username;
    if (typeof username !== 'string' || !username) {
      this.authMode = 'register';
      this.renderAuthOverlay();
      this.setAuthFeedback('Tu acceso está listo. Elige un nombre de usuario para completar tu perfil.');
      return;
    }
    this.activateAuthenticatedUser(username, user.uid);
  }

  private activateAuthenticatedUser(username: string, userId: string): void {
    this.stats.username = username;
    this.stats.handle = `@${username}`;
    this.currentUserId = userId;
    this.miPerfilPlayer = {
      ...this.miPerfilPlayer,
      name: username,
      handle: this.stats.handle,
    };
    this.authOverlay.style.display = 'none';
    this.buildLayout();
    this.connectWallet(userId);
    this.onMenuVisibility?.(true, this.previewContainer, this.stats.handle);
  }

  private connectWallet(uid: string): void {
    this.unsubscribeWallet?.();
    this.unsubscribeWallet = undefined;
    this.walletBalance = null;
    this.walletError = '';
    this.stats.szave = 0;
    this.updateWalletDisplay();

    void ensureWalletExists(uid).then(() => {
      if (this.currentUserId !== uid) return;
      this.unsubscribeWallet = subscribeToWalletBalance(uid, (balance) => {
        if (this.currentUserId !== uid) return;
        this.walletBalance = balance;
        this.walletError = '';
        this.stats.szave = balance;
        this.updateWalletDisplay();
      }, (error) => {
        if (this.currentUserId !== uid) return;
        console.error(`No se pudo observar la wallet "${uid}".`, error);
        this.setWalletError();
      });
    }).catch((error: unknown) => {
      if (this.currentUserId !== uid) return;
      console.error(`No se pudo inicializar la wallet "${uid}".`, error);
      this.setWalletError();
    });
  }

  private updateWalletDisplay(): void {
    const value = this.walletBalance === null ? '—' : this.walletBalance.toLocaleString();
    [this.root, this.studioModal].forEach((container) => {
      container.querySelectorAll<HTMLElement>('.zv-wallet-balance').forEach((element) => {
        element.textContent = value;
      });
    });
    const status = this.root.querySelector<HTMLElement>('.zv-wallet-status');
    if (status) status.textContent = this.walletError;
  }

  private setWalletError(): void {
    this.walletBalance = null;
    this.walletError = 'Wallet no disponible';
    this.updateWalletDisplay();
  }

  private async signOutFromProfile(): Promise<void> {
    const [{ firebaseAuth: auth }, { signOut }] = await Promise.all([
      import('../services/firebase'),
      import('firebase/auth'),
    ]);
    if (!auth) throw new Error('Firebase Authentication no está configurado.');

    const signedOutHandle = this.stats.handle;
    await signOut(auth);
    this.onMenuVisibility?.(false, this.previewContainer, signedOutHandle);

    this.unsubscribeWallet?.();
    this.unsubscribeWallet = undefined;
    this.walletBalance = null;
    this.walletError = '';
    this.currentUserId = '';
    this.stats.username = 'AV';
    this.stats.handle = '@AV';
    this.stats.szave = 0;
    this.miPerfilPlayer = { ...DEMO_MIPERFIL_PLAYER };
    this.miPerfilPosts = DEMO_MIPERFIL_POSTS.map((post) => ({ ...post }));
    this.miPerfilTab = 'FEED';
    this.activeTab = 'EXPLORAR';
    this.authMode = 'login';
    this.renderAuthOverlay();
    this.authOverlay.style.display = 'flex';
    this.buildLayout();
  }

  private authErrorMessage(error: unknown): string {
    if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
      const messages: Record<string, string> = {
        'auth/email-already-in-use': 'Ese correo ya tiene una cuenta. Inicia sesión o usa otro correo.',
        'auth/invalid-credential': 'No se pudo validar el correo y la contraseña.',
        'auth/invalid-email': 'Revisa el formato del correo electrónico.',
        'auth/network-request-failed': 'No hubo conexión con Firebase. Revisa tu conexión e inténtalo otra vez.',
        'auth/popup-blocked': 'El navegador bloqueó la ventana de acceso. Permite ventanas emergentes para continuar.',
        'auth/popup-closed-by-user': 'Se cerró la ventana de autenticación antes de terminar.',
        'auth/weak-password': 'La contraseña debe tener al menos 8 caracteres.',
        'permission-denied': 'Firestore rechazó la operación. Verifica las reglas desplegadas y la configuración de App Check.',
        'unavailable': 'Firestore no está disponible. Revisa tu conexión e inténtalo otra vez.',
      };
      return messages[error.code] ?? 'No se pudo completar el acceso. Intenta de nuevo.';
    }
    return error instanceof Error ? error.message : 'No se pudo completar el acceso. Intenta de nuevo.';
  }

  private restoreAuthSession(): void {
    if (!isFirebaseConfigured) return;
    void import('../services/firebase').then(async ({ firebaseAuth }) => {
      if (!firebaseAuth) return;
      await firebaseAuth.authStateReady();
      const user = firebaseAuth.currentUser;
      if (user && this.authOverlay.style.display !== 'none') await this.openFirebaseProfile(user);
    }).catch((error: unknown) => {
      console.error('No se pudo restaurar la sesión de Zavotage.', error);
      if (this.authOverlay.style.display !== 'none') this.setAuthFeedback(this.authErrorMessage(error));
    });
  }

  private setAuthBusy(isBusy: boolean): void {
    this.authOverlay.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      button.disabled = isBusy;
    });
    const submitButton = this.authOverlay.querySelector<HTMLButtonElement>('.z-auth-submit');
    if (submitButton) {
      submitButton.innerHTML = isBusy
        ? 'Procesando...'
        : `${this.authMode === 'register' ? 'Crear cuenta' : 'Iniciar sesión'} <span aria-hidden="true">→</span>`;
    }
  }

  private setAuthFeedback(message: string): void {
    const feedback = this.authOverlay.querySelector<HTMLElement>('.z-auth-feedback');
    if (feedback) feedback.textContent = message;
  }

  private buildLayout(): void {
    this.root.innerHTML = '';

    const topbar = document.createElement('div');
    topbar.className = 'zv-topbar';
    topbar.innerHTML = `
      <div>
        <div class="zv-brand-title">ZAVOTAGE</div>
        <div class="zv-brand-sub">LOBBY PRINCIPAL · MULTIVERSO DE SALAS 3D</div>
      </div>
      <div class="zv-top-right">
        <div class="zv-pill">
          <div class="zv-pill-label">SZAVE</div>
          <div class="zv-pill-val zv-wallet-balance">${this.walletBalance === null ? '—' : this.walletBalance.toLocaleString()}</div>
          <div class="zv-wallet-status" role="status" style="font-size:8px;color:#ff9b8a;">${this.walletError}</div>
        </div>
        <div class="zv-pill">
          <div class="zv-pill-label">CASH</div>
          <div class="zv-pill-val">${this.stats.cash.toLocaleString()}</div>
        </div>
        <div class="zv-pill">
          <div class="zv-pill-label">ORO</div>
          <div class="zv-pill-val">${this.stats.gold.toLocaleString()}</div>
        </div>
        <div class="zv-profile-badge">
          <div>
            <div style="font-size:12px;font-weight:700;">${this.stats.username}</div>
            <div style="font-size:10px;color:#9ca3af;">${this.stats.handle}</div>
            ${this.currentUserId ? `<div style="font-size:8px;color:#8f8c82;letter-spacing:.4px;">ID ${this.currentUserId}</div>` : ''}
          </div>
          <span class="zv-level-tag">NIVEL ${this.stats.level}</span>
        </div>
      </div>
    `;

    const main = document.createElement('div');
    main.className = 'zv-main';
    main.classList.toggle('zv-main-explore', this.activeTab === 'EXPLORAR');

    const sidebar = document.createElement('div');
    sidebar.className = 'zv-sidebar';
    sidebar.innerHTML = `<div class="zv-sidebar-title">MENÚ PRINCIPAL</div>`;

    const tabs = [
      { label: 'Explorar', tab: 'EXPLORAR' },
      { label: 'Tienda', tab: 'TIENDA' },
      { label: 'Servidores', tab: 'SERVIDORES' },
      { label: 'ZAVOTAGE STUDIO', tab: 'STUDIO' },
      { label: 'Mis espacios', tab: 'CREWS' },
      { label: 'Mi avatar', tab: 'MI PERFIL' },
      { label: 'Inventario', tab: 'INVENTARIO' },
    ];
    tabs.forEach(({ label, tab }) => {
      const btn = document.createElement('button');
      btn.className = `zv-nav-btn ${tab === 'STUDIO' ? 'zv-studio-nav-btn' : ''} ${tab === this.activeTab || (tab === 'STUDIO' && this.isStudioOpen) ? 'active' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (tab === 'STUDIO') {
          sidebar.querySelectorAll('.zv-nav-btn').forEach((el) => el.classList.remove('active'));
          btn.classList.add('active');
          this.setPlayerActionActive('');
          this.toggleStudioModal(true);
          return;
        }
        // PASES es pantalla completa con transición a negro — NO cambia el centro, NO destruye nada.
        // El menú queda detrás, al cerrar Pases vuelves al tab donde estabas.
        if (tab === 'PASES') {
          this.setPlayerActionActive('');
          this.openPasesOverlay();
          return;
        }
        this.setPlayerActionActive('');
        this.activeTab = tab;
        main.classList.toggle('zv-main-explore', tab === 'EXPLORAR');
        sidebar.querySelectorAll('.zv-nav-btn').forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
        this.renderCenterContent();
      });
      sidebar.appendChild(btn);
    });

    this.centerContainer = document.createElement('div');
    this.centerContainer.className = 'zv-center';
    this.renderCenterContent();

    const rightCol = document.createElement('div');
    rightCol.className = 'zv-right-column';
    rightCol.innerHTML = `
      <div class="zv-player-preview">
        <div class="zv-player-stage"></div>
        <div class="zv-player-heading">TU PERSONAJE</div>
        <div class="zv-player-hint">ARRASTRA PARA GIRAR</div>
        <div class="zv-player-actions">
          <button type="button" class="zv-player-action" data-player-action="wardrobe" aria-label="Mi ropa" title="Mi ropa">
            <span class="zv-player-action-icon">👕</span><span class="zv-player-action-label">Mi ropa</span>
          </button>
          <button type="button" class="zv-player-action" data-player-action="inventory" aria-label="Mi inventario" title="Mi inventario">
            <span class="zv-player-action-icon">🎒</span><span class="zv-player-action-label">Mi inventario</span>
          </button>
          <button type="button" class="zv-player-action" data-player-action="outfits" aria-label="Mis outfits" title="Mis outfits">
            <span class="zv-player-action-icon">👗</span><span class="zv-player-action-label">Outfits</span>
          </button>
          <button type="button" class="zv-player-action" data-player-action="skin" aria-label="Cambiar tono de piel" title="Tono de piel">
            <span class="zv-player-action-icon">🧑🏽</span><span class="zv-player-action-label">Tono de piel</span>
          </button>
        </div>
        <button type="button" class="zv-scene-color-btn" data-action="scene-color" aria-label="Cambiar color del fondo">
          <span>🎨</span><span class="zv-scene-color-label">Fondo</span>
        </button>
        <input type="color" class="zv-player-color-input" data-input="scene-color" value="${this.previewBackgroundColor}" aria-label="Color del fondo de la escena" />
        <input type="color" class="zv-player-color-input" data-input="skin-color" value="${this.customization.getAppearance().skinColor}" aria-label="Tono de piel" />
      </div>
    `;
    this.previewContainer = rightCol.querySelector('.zv-player-stage') as HTMLDivElement;
    rightCol.querySelectorAll<HTMLButtonElement>('.zv-player-action:not(:disabled)').forEach((button) => {
      button.addEventListener('pointerleave', (event) => {
        button.classList.remove('active');
        if (event.pointerType === 'mouse') button.blur();
      });
      button.addEventListener('blur', () => button.classList.remove('active'));
    });
    rightCol.querySelector('[data-player-action="wardrobe"]')?.addEventListener('click', () => {
      this.wardrobeReturnTab = this.activeTab === 'ARMARIO' ? this.wardrobeReturnTab : this.activeTab;
      this.activeTab = 'ARMARIO';
      this.setPlayerActionActive('wardrobe');
      this.activateSidebarTab('');
      this.renderCenterContent();
    });
    rightCol.querySelector('[data-player-action="inventory"]')?.addEventListener('click', () => {
      this.inventoryReturnTab = this.activeTab === 'INVENTARIO' ? this.inventoryReturnTab : this.activeTab;
      this.activeTab = 'INVENTARIO';
      this.setPlayerActionActive('inventory');
      this.activateSidebarTab('');
      this.renderCenterContent();
    });
    rightCol.querySelector('[data-player-action="outfits"]')?.addEventListener('click', () => {
      this.outfitsReturnTab = this.activeTab === 'OUTFITS' ? this.outfitsReturnTab : this.activeTab;
      this.activeTab = 'OUTFITS';
      this.setPlayerActionActive('outfits');
      this.activateSidebarTab('');
      this.renderCenterContent();
    });
    rightCol.querySelector('[data-player-action="skin"]')?.addEventListener('click', () => {
      this.setPlayerActionActive('skin');
      (rightCol.querySelector('[data-input="skin-color"]') as HTMLInputElement).click();
    });
    rightCol.querySelector('[data-input="skin-color"]')?.addEventListener('input', (event) => {
      this.customization.updateAppearance({
        skinColor: (event.currentTarget as HTMLInputElement).value,
      });
    });
    rightCol.querySelector('[data-action="scene-color"]')?.addEventListener('click', () => {
      (rightCol.querySelector('[data-input="scene-color"]') as HTMLInputElement).click();
    });
    rightCol.querySelector('[data-input="scene-color"]')?.addEventListener('input', (event) => {
      this.previewBackgroundColor = (event.currentTarget as HTMLInputElement).value;
      this.onPreviewBackgroundChange?.(this.stats.handle, this.previewBackgroundColor);
    });

    main.appendChild(sidebar);
    main.appendChild(this.centerContainer);
    main.appendChild(rightCol);

    const footer = document.createElement('div');
    footer.className = 'zv-footer';
    footer.innerHTML = `
      <span>v0.2.0 · ZAVNO STUDIO · LOBBY & SERVER ENGINE</span>
      <span>ASSETS NORMALES Y LIMITED EDITION</span>
    `;

    this.root.appendChild(topbar);
    this.root.appendChild(main);
    this.root.appendChild(footer);
  }

  private buildStudioModal(): void {
    this.studioModal = document.createElement('div');
    this.studioModal.id = 'zavotage-studio-modal';
    this.studioModal.addEventListener('click', (e) => {
      if (e.target === this.studioModal) this.toggleStudioModal(false);
    });
    this.renderStudioModalContent();
  }

  public toggleStudioModal(open: boolean): void {
    this.isStudioOpen = open;
    if (!open) {
      this.modelEditor?.dispose();
      this.modelEditor = undefined;
      this.studioPreview?.dispose();
      this.studioPreview = undefined;
      this.clearThumbnailPreviewObjectUrl();
    }
    if (open) {
      this.renderStudioModalContent();
      this.studioModal.classList.remove('closing');
      this.studioModal.classList.add('open', 'opening');
      window.setTimeout(() => this.studioModal.classList.remove('opening'), 1000);
    } else {
      this.studioModal.classList.remove('opening');
      this.studioModal.classList.add('closing');
      window.setTimeout(() => {
        this.studioModal.classList.remove('open', 'closing');
      }, 1000);
    }
  }

  public openStudio(): void { this.toggleStudioModal(true); }
  public closeStudio(): void { this.toggleStudioModal(false); }
  public renderStudioModal(): void { this.renderStudioModalContent(); }

  private renderExploreTab(): void {
    this.exploreFeed ??= new ZavotageExploreFeed((worldId) => {
      window.location.assign(`/mundo/${encodeURIComponent(worldId)}`);
    });
    this.exploreFeed.render(this.centerContainer);
  }

  private renderCenterContent(): void {
    this.root.querySelector('.zv-main')?.classList.toggle('zv-main-explore', this.activeTab === 'EXPLORAR');

    if (this.activeTab === 'EXPLORAR') {
      this.renderExploreTab();
      return;
    }

    if (this.activeTab === 'SERVIDORES') {
      this.renderServersTab();
      return;
    }

    if (this.activeTab === 'TIENDA') {
      this.renderLimitedShopTab();
      return;
    }

    if (this.activeTab === 'CREWS') {
      this.renderCrewsPanel();
      return;
    }

    if (this.activeTab === 'RECOMPENSAS') {
      this.renderRecompensasPanel();
      return;
    }

    if (this.activeTab === 'INVENTARIO') {
      this.renderInventoryTab();
      return;
    }

    if (this.activeTab === 'ARMARIO') {
      this.renderWardrobeTab();
      return;
    }

    if (this.activeTab === 'OUTFITS') {
      this.renderOutfitsTab();
      return;
    }

    if (this.activeTab === 'PASES') {
      // PASES nunca vive en el centro chiquito — es overlay full screen.
      this.openPasesOverlay();
      this.activeTab = 'SERVIDORES';
      this.renderServersTab();
      return;
    }

    if (this.activeTab === 'MI PERFIL') {
      this.renderMiPerfilPanel();
      return;
    }

    const pct = Math.min(100, Math.round((this.stats.xp / this.stats.xpGoal) * 100));
    const currentApp: CharacterAppearance = this.customization.getAppearance();

    this.centerContainer.innerHTML = `
      <div>
        <div style="font-size:16px;font-weight:800;letter-spacing:1.5px;">${this.activeTab}</div>
        <div style="font-size:11px;color:#9ca3af;">TU IDENTIDAD EN ZAVOTAGE</div>
      </div>

      <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:15px;font-weight:800;">${this.stats.username}</div>
            <div style="font-size:11px;color:#9ca3af;">${this.stats.handle}</div>
          </div>
          <span class="zv-level-tag">NIVEL ${this.stats.level}</span>
        </div>
        <div style="font-size:10px;color:#9ca3af;margin-top:10px;">
          XP ${this.stats.xp.toLocaleString()} · META ${this.stats.xpGoal.toLocaleString()} (${pct}%)
        </div>
        <div class="zv-xp-bar-bg">
          <div class="zv-xp-bar-fill" style="width:${pct}%;"></div>
        </div>
      </div>

      <div class="zv-stats-grid">
        <div class="zv-stat-card">
          <div class="zv-pill-label">SZAVE</div>
          <div class="zv-pill-val zv-wallet-balance">${this.walletBalance === null ? '—' : this.walletBalance.toLocaleString()}</div>
        </div>
        <div class="zv-stat-card">
          <div class="zv-pill-label">CASH</div>
          <div class="zv-pill-val">${this.stats.cash.toLocaleString()}</div>
        </div>
        <div class="zv-stat-card">
          <div class="zv-pill-label">ORO</div>
          <div class="zv-pill-val">${this.stats.gold.toLocaleString()}</div>
        </div>
        <div class="zv-stat-card">
          <div class="zv-pill-label">NIVEL</div>
          <div style="font-size:14px;font-weight:800;">${this.stats.level}</div>
        </div>
        <div class="zv-stat-card">
          <div class="zv-pill-label">XP TOTAL</div>
          <div style="font-size:14px;font-weight:800;">${this.stats.xp.toLocaleString()}</div>
        </div>
        <div class="zv-stat-card">
          <div class="zv-pill-label">TRABAJO</div>
          <div style="font-size:13px;font-weight:800;">${this.stats.job}</div>
        </div>
      </div>

      <button type="button" class="zv-btn-gold" style="padding:12px;" id="zv-open-wardrobe">MI VESTUARIO</button>

      <div class="zv-wardrobe-panel ${this.wardrobeDrawer?.classList.contains('open') ? 'open' : ''}" id="zv-wardrobe-panel">
        <div class="zv-control-row">
          <span>Piel</span>
          <input type="color" id="zv-skin-color" value="${currentApp.skinColor}" />
        </div>
        <div class="zv-control-row">
          <span>Torso / Ropa</span>
          <input type="color" id="zv-shirt-color" value="${currentApp.shirtColor}" />
        </div>
        <div class="zv-control-row">
          <span>Cadera / Pantalón</span>
          <input type="color" id="zv-pants-color" value="${currentApp.pantsColor}" />
        </div>
        <div class="zv-control-row">
          <span>Escala del cuerpo (${currentApp.bodyScale.toFixed(2)})</span>
          <input type="range" id="zv-body-scale" min="0.7" max="1.4" step="0.05" value="${currentApp.bodyScale}" />
        </div>
        <div class="zv-control-row">
          <span>Escala de cabeza (${currentApp.headScale.toFixed(2)})</span>
          <input type="range" id="zv-head-scale" min="0.7" max="1.4" step="0.05" value="${currentApp.headScale}" />
        </div>
      </div>
    `;

    this.wardrobeDrawer = this.centerContainer.querySelector('#zv-wardrobe-panel') as HTMLDivElement;
    this.centerContainer.querySelector('#zv-open-wardrobe')?.addEventListener('click', () => {
      this.wardrobeDrawer.classList.toggle('open');
    });
    this.centerContainer.querySelector('#zv-skin-color')?.addEventListener('input', (e) => {
      this.customization.updateAppearance({ skinColor: (e.target as HTMLInputElement).value });
    });
    this.centerContainer.querySelector('#zv-shirt-color')?.addEventListener('input', (e) => {
      this.customization.updateAppearance({ shirtColor: (e.target as HTMLInputElement).value });
    });
    this.centerContainer.querySelector('#zv-pants-color')?.addEventListener('input', (e) => {
      this.customization.updateAppearance({ pantsColor: (e.target as HTMLInputElement).value });
    });
    this.centerContainer.querySelector('#zv-body-scale')?.addEventListener('input', (e) => {
      this.customization.updateAppearance({
        bodyScale: parseFloat((e.target as HTMLInputElement).value),
      });
      this.renderCenterContent();
    });
    this.centerContainer.querySelector('#zv-head-scale')?.addEventListener('input', (e) => {
      this.customization.updateAppearance({
        headScale: parseFloat((e.target as HTMLInputElement).value),
      });
      this.renderCenterContent();
    });
  }

  private renderInventoryTab(): void {
    const inventory = this.studio.getInventory();
    const blueprints = this.studio.getBlueprints();
    this.centerContainer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <div style="font-size:16px;font-weight:800;letter-spacing:1.5px;">MI INVENTARIO</div>
          <div style="font-size:11px;color:#9ca3af;">${inventory.length} artículos del inventario de juego</div>
        </div>
        <button type="button" class="zv-btn-ghost" id="zv-inventory-back">VOLVER</button>
      </div>
      <section class="zv-studio-section" style="margin-top:12px;">
        <div class="zv-creator-assets-head"><b>MIS MODELOS PUBLICADOS</b></div>
        <div id="zv-owner-assets" class="zv-studio-inventory" role="status">Cargando tus modelos…</div>
      </section>
      <section class="zv-studio-section" style="margin-top:12px;">
        <div class="zv-creator-assets-head"><b>COPIAS DE ASSETS ADQUIRIDAS</b></div>
        <div id="zv-owned-asset-copies" class="zv-studio-inventory" role="status">Cargando tus copias…</div>
      </section>
      <div class="zv-studio-inventory" id="zv-player-inventory-list"></div>
    `;

    void this.loadOwnerInventoryAssets();
    const list = this.centerContainer.querySelector('#zv-player-inventory-list') as HTMLDivElement;
    if (inventory.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'zv-studio-section';
      empty.textContent = 'Tu inventario está vacío por ahora.';
      list.appendChild(empty);
    } else {
      inventory.forEach((instance) => {
        const blueprint = blueprints.find((entry) => entry.id === instance.blueprintId);
        const item = document.createElement('article');
        item.className = 'zv-studio-item';

        const name = document.createElement('strong');
        name.textContent = blueprint?.name ?? 'Artículo limitado';
        const details = document.createElement('div');
        details.style.cssText = 'margin-top:8px;color:var(--zav-bone-dim);font-size:11px;';
        details.textContent = `Serie #${String(instance.serialNumber).padStart(3, '0')} / ${String(instance.maxSupply).padStart(3, '0')} · ${blueprint?.category ?? 'Artículo'}`;

        item.append(name, details);
        list.appendChild(item);
      });
    }

    this.centerContainer.querySelector('#zv-inventory-back')?.addEventListener('click', () => {
      this.activeTab = this.inventoryReturnTab;
      this.setPlayerActionActive('');
      this.activateSidebarTab(this.activeTab);
      this.renderCenterContent();
    });
  }

  private async loadOwnerInventoryAssets(): Promise<void> {
    const container = this.centerContainer.querySelector<HTMLDivElement>('#zv-owner-assets');
    if (!container) return;
    if (!this.currentUserId) {
      container.textContent = 'Inicia sesión para consultar tus modelos privados.';
      return;
    }
    void this.loadOwnedAssetCopies();
    try {
      const assets = await getOwnerAssets(this.currentUserId);
      if (!container.isConnected) return;
      container.replaceChildren();
      if (!assets.length) {
        container.textContent = 'Todavía no has publicado modelos.';
        return;
      }
      assets.forEach((asset) => {
        const card = document.createElement('article');
        card.className = 'zv-studio-item';
        if (isR2ThumbnailUrl(asset.thumbnailUrl, asset.assetId)) {
          const thumbnail = document.createElement('img');
          thumbnail.className = 'zv-copy-thumbnail';
          thumbnail.src = asset.thumbnailUrl;
          thumbnail.alt = '';
          thumbnail.loading = 'lazy';
          thumbnail.onerror = () => thumbnail.remove();
          card.appendChild(thumbnail);
        }
        const title = document.createElement('strong');
        title.textContent = asset.title;
        const details = document.createElement('div');
        details.style.cssText = 'margin-top:7px;color:var(--zav-bone-dim);font-size:10px;';
        details.textContent = `${asset.category} · ${asset.visibility === 'public' ? 'Público' : 'Privado'} · ${asset.isLimitedEdition ? `Limited Edition · ${asset.soldCopies} vendidas / ${asset.totalCopies ?? 'sin stock válido'}` : 'Normal · ilimitado'} · Subida: $ZAVE ${asset.uploadFee}`;
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'zv-btn-ghost';
        link.textContent = 'ABRIR MODELO';
        link.addEventListener('click', () => this.openAssetModel(asset.assetId, link));
        card.append(title, details, link);
        container.appendChild(card);
      });
    } catch (error) {
      console.error('No se pudieron cargar los modelos del inventario.', error);
      if (container.isConnected) {
        container.textContent = error instanceof Error ? error.message : 'No se pudieron cargar tus modelos.';
      }
    }
  }

  private async loadOwnedAssetCopies(): Promise<void> {
    const container = this.centerContainer.querySelector<HTMLDivElement>('#zv-owned-asset-copies');
    if (!container) return;
    if (!this.currentUserId) {
      container.textContent = 'Inicia sesión para consultar tus copias de assets.';
      return;
    }
    try {
      const copies = await getOwnedAssetCopies(this.currentUserId);
      if (!container.isConnected) return;
      container.replaceChildren();
      if (!copies.length) {
        container.textContent = 'Aún no tienes copias de assets adquiridas.';
        return;
      }
      copies.forEach((copy: AssetCopy) => {
        const card = document.createElement('article');
        card.className = 'zv-studio-item';
        if (isR2ThumbnailUrl(copy.thumbnailUrl, copy.assetId)) {
          const thumbnail = document.createElement('img');
          thumbnail.className = 'zv-copy-thumbnail';
          thumbnail.src = copy.thumbnailUrl;
          thumbnail.alt = '';
          thumbnail.loading = 'lazy';
          thumbnail.onerror = () => thumbnail.remove();
          card.appendChild(thumbnail);
        }
        const title = document.createElement('strong');
        title.textContent = copy.title;
        const serial = document.createElement('div');
        serial.style.cssText = 'margin-top:7px;color:var(--zav-gold-light);font-size:10px;';
        serial.textContent = `Serie #${copy.serialNumber} de ${copy.totalCopies ?? '∞'}`;
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'zv-btn-ghost';
        open.textContent = 'ABRIR MODELO';
        open.addEventListener('click', () => this.openAssetModel(copy.assetId, open));
        card.append(title, serial, open);
        container.appendChild(card);
      });
    } catch (error) {
      console.error('No se pudieron cargar las copias del inventario.', error);
      if (container.isConnected) {
        container.textContent = error instanceof Error ? error.message : 'No se pudieron cargar tus copias.';
      }
    }
  }

  private renderWardrobeTab(): void {
    const appearance = this.customization.getAppearance();
    this.centerContainer.innerHTML = `
      <header class="zv-wardrobe-heading">
        <div>
          <div style="font-size:16px;font-weight:800;letter-spacing:1.5px;">ARMARIO</div>
          <div style="font-size:11px;color:#9ca3af;">Ajusta los colores de la ropa que lleva tu personaje.</div>
        </div>
        <button type="button" class="zv-btn-ghost" id="zv-wardrobe-back">VOLVER</button>
      </header>

      <section class="zv-wardrobe-section">
        <div style="font-size:12px;font-weight:800;color:var(--zav-gold-light);">ROPA ACTUAL DEL JUGADOR</div>
        <div class="zv-control-row">
          <label for="zv-wardrobe-shirt">Color de torso / camisa</label>
          <input type="color" id="zv-wardrobe-shirt" value="${appearance.shirtColor}" aria-label="Color de torso o camisa" />
        </div>
        <div class="zv-control-row">
          <label for="zv-wardrobe-pants">Color de pantalón</label>
          <input type="color" id="zv-wardrobe-pants" value="${appearance.pantsColor}" aria-label="Color de pantalón" />
        </div>
        <p style="font-size:11px;color:#9ca3af;">Las prendas y accesorios equipables se conectarán aquí cuando esté listo el sistema modular de ropa.</p>
      </section>
    `;

    this.centerContainer.querySelector('#zv-wardrobe-back')?.addEventListener('click', () => {
      this.activeTab = this.wardrobeReturnTab;
      this.setPlayerActionActive('');
      this.activateSidebarTab(this.activeTab);
      this.renderCenterContent();
    });

    this.centerContainer.querySelector('#zv-wardrobe-shirt')?.addEventListener('input', (event) => {
      this.customization.updateAppearance({
        shirtColor: (event.currentTarget as HTMLInputElement).value,
      });
    });
    this.centerContainer.querySelector('#zv-wardrobe-pants')?.addEventListener('input', (event) => {
      this.customization.updateAppearance({
        pantsColor: (event.currentTarget as HTMLInputElement).value,
      });
    });
  }

  private renderOutfitsTab(): void {
    this.centerContainer.innerHTML = `
      <header class="zv-wardrobe-heading">
        <div>
          <div style="font-size:16px;font-weight:800;letter-spacing:1.5px;">MIS OUTFITS</div>
          <div style="font-size:11px;color:#9ca3af;">Guarda una imagen de tu personaje y vuelve a aplicar sus colores de ropa.</div>
        </div>
        <button type="button" class="zv-btn-ghost" id="zv-outfits-back">VOLVER</button>
      </header>
      <section class="zv-wardrobe-section">
        <div class="zv-outfits-toolbar">
          <input type="text" class="zv-input" id="zv-outfit-name" maxlength="32" placeholder="Nombre del outfit" aria-label="Nombre del outfit" />
          <button type="button" class="zv-btn-gold" id="zv-save-outfit">GUARDAR OUTFIT ACTUAL</button>
        </div>
        <div id="zv-outfit-feedback" role="status" style="min-height:16px;font-size:11px;color:var(--zav-gold-light);"></div>
      </section>
      <div class="zv-outfit-grid" id="zv-outfit-grid"></div>
    `;

    this.centerContainer.querySelector('#zv-outfits-back')?.addEventListener('click', () => {
      this.activeTab = this.outfitsReturnTab;
      this.setPlayerActionActive('');
      this.activateSidebarTab(this.activeTab);
      this.renderCenterContent();
    });

    this.centerContainer.querySelector('#zv-save-outfit')?.addEventListener('click', () => {
      const nameInput = this.centerContainer.querySelector<HTMLInputElement>('#zv-outfit-name');
      const name = nameInput?.value.trim() ?? '';
      const feedback = this.centerContainer.querySelector<HTMLDivElement>('#zv-outfit-feedback');
      if (!name) {
        if (feedback) feedback.textContent = 'Escribe un nombre para el outfit.';
        nameInput?.focus();
        return;
      }

      try {
        const appearance = this.customization.getAppearance();
        const previewImage = this.captureOutfitPreview(appearance);
        const newOutfit: SavedOutfit = {
          id: `outfit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name,
          clothing: {
            shirtColor: appearance.shirtColor,
            pantsColor: appearance.pantsColor,
          },
          equippedItems: [],
          previewImage,
          previewVersion: OUTFIT_PREVIEW_VERSION,
          savedAt: Date.now(),
        };
        this.outfits.unshift(newOutfit);
        try {
          this.persistOutfits();
        } catch (error) {
          this.outfits = this.outfits.filter((outfit) => outfit.id !== newOutfit.id);
          throw error;
        }
        if (nameInput) nameInput.value = '';
        if (feedback) feedback.textContent = `Outfit "${name}" guardado con su vista del personaje.`;
        this.renderOutfits();
      } catch (error) {
        console.error('No se pudo capturar el personaje para el outfit.', error);
        if (feedback) {
          feedback.textContent = error instanceof Error
            ? error.message
            : 'No se pudo guardar la vista del personaje.';
        }
      }
    });

    this.renderOutfits();
  }

  private captureOutfitPreview(appearance: CharacterAppearance): string {
    if (!this.onCaptureOutfitPreview) {
      throw new Error('La captura visual de outfits no está disponible.');
    }
    return this.onCaptureOutfitPreview(appearance);
  }

  private renderOutfits(): void {
    const grid = this.centerContainer.querySelector<HTMLDivElement>('#zv-outfit-grid');
    if (!grid) return;
    grid.replaceChildren();

    const feedback = this.centerContainer.querySelector<HTMLDivElement>('#zv-outfit-feedback');
    let updatedLegacyPreview = false;
    const currentAppearance = this.customization.getAppearance();

    for (const outfit of this.outfits) {
      if (!outfit.previewImage || outfit.previewVersion !== OUTFIT_PREVIEW_VERSION) {
        try {
          outfit.previewImage = this.captureOutfitPreview({
            ...currentAppearance,
            shirtColor: outfit.clothing.shirtColor,
            pantsColor: outfit.clothing.pantsColor,
          });
          outfit.previewVersion = OUTFIT_PREVIEW_VERSION;
          updatedLegacyPreview = true;
        } catch (error) {
          console.error(`No se pudo generar la vista de "${outfit.name}".`, error);
          if (feedback) {
            feedback.textContent = error instanceof Error
              ? error.message
              : 'No se pudo generar la vista de un outfit guardado.';
          }
        }
      }

      const card = document.createElement('article');
      card.className = 'zv-outfit-card';
      if (outfit.previewImage) {
        const preview = document.createElement('img');
        preview.className = 'zv-outfit-thumbnail';
        preview.src = outfit.previewImage;
        preview.alt = `Vista de ${outfit.name}`;
        card.appendChild(preview);
      }

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'zv-input';
      nameInput.maxLength = 32;
      nameInput.value = outfit.name;
      nameInput.disabled = true;
      nameInput.setAttribute('aria-label', `Nombre del outfit ${outfit.name}`);
      card.appendChild(nameInput);

      const renameButton = document.createElement('button');
      renameButton.type = 'button';
      renameButton.className = 'zv-btn-ghost';
      renameButton.textContent = 'Renombrar';
      renameButton.addEventListener('click', () => {
        if (nameInput.disabled) {
          nameInput.disabled = false;
          nameInput.focus();
          nameInput.select();
          renameButton.textContent = 'Guardar nombre';
          return;
        }

        const nextName = nameInput.value.trim();
        if (!nextName) {
          nameInput.value = outfit.name;
          nameInput.focus();
          return;
        }
        const previousName = outfit.name;
        outfit.name = nextName;
        nameInput.disabled = true;
        nameInput.setAttribute('aria-label', `Nombre del outfit ${outfit.name}`);
        renameButton.textContent = 'Renombrar';
        try {
          this.persistOutfits();
        } catch (error) {
          outfit.name = previousName;
          nameInput.value = previousName;
          nameInput.disabled = false;
          renameButton.textContent = 'Guardar nombre';
          if (feedback) feedback.textContent = error instanceof Error ? error.message : 'No se pudo guardar el nuevo nombre.';
        }
      });

      const applyButton = document.createElement('button');
      applyButton.type = 'button';
      applyButton.className = 'zv-btn-gold';
      applyButton.textContent = 'Usar outfit';
      applyButton.addEventListener('click', () => {
        this.customization.updateAppearance({
          shirtColor: outfit.clothing.shirtColor,
          pantsColor: outfit.clothing.pantsColor,
        });
        if (feedback) feedback.textContent = `Outfit "${outfit.name}" aplicado.`;
      });

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'zv-btn-ghost';
      deleteButton.textContent = 'Eliminar';
      deleteButton.addEventListener('click', () => {
        const previousOutfits = this.outfits;
        this.outfits = this.outfits.filter((entry) => entry.id !== outfit.id);
        try {
          this.persistOutfits();
        } catch (error) {
          this.outfits = previousOutfits;
          if (feedback) feedback.textContent = error instanceof Error ? error.message : 'No se pudo eliminar el outfit.';
        }
        this.renderOutfits();
      });

      card.append(renameButton, applyButton, deleteButton);
      grid.appendChild(card);
    }

    if (updatedLegacyPreview) {
      try {
        this.persistOutfits();
      } catch (error) {
        if (feedback) feedback.textContent = error instanceof Error ? error.message : 'No se pudo actualizar la vista guardada.';
      }
    }
    if (this.outfits.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'zv-studio-section';
      empty.textContent = 'Todavía no tienes outfits. Ajusta tu ropa en “Mi ropa” y guarda tu primer outfit aquí.';
      grid.appendChild(empty);
    }
  }

  private activateSidebarTab(tab: string): void {
    this.root.querySelectorAll<HTMLButtonElement>('.zv-nav-btn').forEach((button) => {
      button.classList.toggle('active', button.textContent === tab);
    });
  }

  private setPlayerActionActive(action: string): void {
    this.root.querySelectorAll<HTMLButtonElement>('.zv-player-action').forEach((button) => {
      button.classList.toggle('active', button.dataset.playerAction === action);
    });
  }

  private renderServersTab(): void {
    const activeServer = this.studio.getActiveServer();
    const servers = this.studio.getServers();

    this.centerContainer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:16px;font-weight:800;letter-spacing:1.5px;">SERVIDORES & SALAS</div>
          <div style="font-size:11px;color:#9ca3af;">
            INSTANCIAS INDEPENDIENTES ESTILO IMVU / HABBO · CONECTADO A:
            <strong style="color:#fbbf24;">${activeServer.name}</strong>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;" id="zv-server-list"></div>

      <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);border-radius:12px;padding:14px;margin-top:4px;">
        <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;color:#fbbf24;margin-bottom:8px;">
          + CREAR NUEVO SERVIDOR / SALA PRIVADA
        </div>
        <div style="display:grid;grid-template-columns:1fr 130px 90px auto;gap:8px;">
          <input class="zv-input" id="zv-new-srv-name" placeholder="Nombre (ej. Penthouse Ixtapa)" />
          <select class="zv-select" id="zv-new-srv-cat">
            <option value="SALA">SALA</option>
            <option value="CASA">CASA</option>
            <option value="HOTEL">HOTEL</option>
            <option value="MONTANA">MONTAÑA</option>
          </select>
          <input class="zv-input" id="zv-new-srv-max" type="number" min="2" max="50" value="16" />
          <button type="button" class="zv-btn-gold" id="zv-create-srv-btn">CREAR</button>
        </div>
      </div>
    `;

    const listEl = this.centerContainer.querySelector('#zv-server-list') as HTMLDivElement;

    servers.forEach((srv) => {
      const isCurrent = srv.id === activeServer.id;
      const card = document.createElement('div');
      card.className = `zv-server-card ${isCurrent ? 'active-srv' : ''}`;
      card.innerHTML = `
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:13px;font-weight:800;color:#fff;">${srv.name}</span>
            <span class="zv-badge-cat">${srv.isLobby ? 'LOBBY' : srv.category}</span>
          </div>
          <div style="font-size:11px;color:#9ca3af;margin-top:3px;">
            Host: ${srv.host} · Objetos 3D: ${srv.placedObjects.length} · Jugadores: ${srv.currentPlayers}/${srv.maxPlayers}
          </div>
        </div>
        <button type="button" class="${isCurrent ? 'zv-btn-ghost' : 'zv-btn-gold'}" data-srv-id="${srv.id}">
          ${isCurrent ? 'EN SALA' : 'ENTRAR'}
        </button>
      `;

      const joinBtn = card.querySelector('button');
      joinBtn?.addEventListener('click', async () => {
        await this.studio.switchServer(srv.id);
        this.onServerChanged?.(srv.id);
        this.renderServersTab();
        if (!srv.isLobby) {
          this.close();
        }
      });

      listEl.appendChild(card);
    });

    this.centerContainer.querySelector('#zv-create-srv-btn')?.addEventListener('click', async () => {
      const nameInput = this.centerContainer.querySelector('#zv-new-srv-name') as HTMLInputElement;
      const catSelect = this.centerContainer.querySelector('#zv-new-srv-cat') as HTMLSelectElement;
      const maxInput = this.centerContainer.querySelector('#zv-new-srv-max') as HTMLInputElement;

      const cleanName = nameInput.value.trim() || `SALA DE ${this.stats.username}`;
      const id = `srv_${Date.now()}`;

      this.studio.createServerRoom({
        id,
        name: cleanName.toUpperCase(),
        category: catSelect.value as SpaceCategory,
        host: this.stats.username,
        maxPlayers: Math.max(2, Math.min(50, parseInt(maxInput.value, 10) || 16)),
      });

      await this.studio.switchServer(id);
      this.onServerChanged?.(id);
      this.renderServersTab();
    });
  }

  private openPasesOverlay(): void {
    const player = {
      ...DEMO_PASS_PLAYER,
      name: this.stats.username,
      handle: this.stats.handle,
      level: this.stats.level,
      xp: this.stats.xp,
      xpGoal: this.stats.xpGoal,
      zave: this.stats.szave,
      cash: this.stats.cash,
      gold: this.stats.gold,
      job: this.stats.job,
    };
    openPasesPanel(player, DEMO_PASES, DEMO_PASS_REWARDS);
  }

  private renderMiPerfilPanel(): void {
    // Sincroniza stats reales del menú (AV, nivel, monedas) con el perfil — el resto (bio, país, edad) vive en miPerfilPlayer.
    const player: MiPerfilPlayer = {
      ...this.miPerfilPlayer,
      name: this.stats.username,
      handle: this.stats.handle,
      level: this.stats.level,
      xp: this.stats.xp,
      xpGoal: this.stats.xpGoal,
      zave: this.stats.szave,
      cash: this.stats.cash,
      gold: this.stats.gold,
      job: this.stats.job,
    };
    const appearance = this.customization.getAppearance();
    this.centerContainer.innerHTML = renderMiPerfilPanel(player, this.miPerfilPosts, {
      skinColor: appearance.skinColor,
      shirtColor: appearance.shirtColor,
      pantsColor: appearance.pantsColor,
      bodyScale: appearance.bodyScale,
      headScale: appearance.headScale,
    }, this.miPerfilTab);
    initMiPerfilPanel(this.centerContainer, {
      player,
      posts: this.miPerfilPosts,
      appearance: {
        skinColor: appearance.skinColor,
        shirtColor: appearance.shirtColor,
        pantsColor: appearance.pantsColor,
        bodyScale: appearance.bodyScale,
        headScale: appearance.headScale,
      },
      onAppearanceChange: (patch) => {
        this.customization.updateAppearance(patch);
        // Si cambió escala, re-render para actualizar el número — igual que hacía tu panel viejo.
        if (patch.bodyScale !== undefined || patch.headScale !== undefined) this.renderMiPerfilPanel();
      },
      onSave: (saved) => {
        this.miPerfilPlayer = { ...saved };
        // Refleja edad/país/bio guardados también en el estado del menú
        this.stats.username = saved.name;
      },
      onSignOut: () => this.signOutFromProfile(),
      onRerender: (tab) => {
        this.miPerfilTab = tab;
        this.renderMiPerfilPanel();
      },
    });
    if (this.miPerfilTab === 'FEED') void this.loadProfileFeedAssets();
  }

  private async loadProfileFeedAssets(): Promise<void> {
    const feed = this.centerContainer.querySelector<HTMLElement>('.mp-grid');
    if (!feed) return;
    const section = document.createElement('section');
    section.className = 'zv-assets-section';
    const heading = document.createElement('h3');
    heading.className = 'zv-assets-section-title';
    heading.textContent = 'MODELOS PÚBLICOS DE LA COMUNIDAD';
    const groups = document.createElement('div');
    groups.className = 'zv-assets-groups';
    groups.textContent = 'Cargando modelos públicos…';
    section.append(heading, groups);
    feed.insertAdjacentElement('afterend', section);

    try {
      const assets = this.publicAssetsLoaded ? this.publicAssets : await getPublicAssets();
      this.publicAssets = assets;
      this.publicAssetsLoaded = true;
      if (!section.isConnected) return;
      this.renderAssetGroups(groups, assets.filter((asset) => asset.visibility === 'public'));
    } catch (error) {
      console.error('No se pudieron cargar los assets públicos del Feed.', error);
      if (!section.isConnected) return;
      groups.replaceChildren();
      const message = document.createElement('p');
      message.className = 'zv-assets-empty';
      message.textContent = error instanceof Error ? error.message : 'No se pudieron cargar los modelos públicos.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'zv-btn-ghost';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', () => void this.loadProfileFeedAssets());
      groups.append(message, retry);
    }
  }

  private renderCrewsPanel(): void {
    const player = {
      ...DEMO_PLAYER,
      name: this.stats.username,
      handle: this.stats.handle,
      level: this.stats.level,
      xp: this.stats.xp,
      xpGoal: this.stats.xpGoal,
      zave: this.stats.szave,
      cash: this.stats.cash,
      gold: this.stats.gold,
      job: this.stats.job,
      crewTag: `[ZAV] ${this.stats.username}`,
      rankId: 'FUNDADOR' as const,
    };

    this.centerContainer.innerHTML = renderCrewsPanel(player, this.crews);
    // v2: conecta tabs, creador de bandera, miembros/rangos/tags y bóveda. No borra tu __zav de abajo.
    initCrewsPanel(this.centerContainer, player.rankId);

    (window as typeof window & { __zav?: Record<string, (...args: unknown[]) => void> }).__zav = {
      openWardrobe: () => {
        this.activeTab = 'MI PERFIL';
        this.renderCenterContent();
        window.setTimeout(() => {
          const panel = this.centerContainer.querySelector('#zv-wardrobe-panel');
          panel?.classList.add('open');
        }, 0);
      },
      joinCrew: (crewId: unknown) => {
        const crew = this.crews.find((entry) => entry.id === String(crewId));
        if (crew) {
          crew.role = 'MIEMBRO';
          crew.members = Math.min(crew.maxMembers, crew.members + 1);
          this.renderCrewsPanel();
        }
      },
      enterCrew: (crewId: unknown) => {
        const crew = this.crews.find((entry) => entry.id === String(crewId));
        if (crew) this.renderCrewsPanel();
      },
      viewCrew: (crewId: unknown) => {
        const crew = this.crews.find((entry) => entry.id === String(crewId));
        if (crew) this.renderCrewsPanel();
      },
      manageCrew: () => this.renderCrewsPanel(),
      inviteCrew: () => this.renderCrewsPanel(),
      openCrewChat: () => this.renderCrewsPanel(),
      openCreateCrew: () => this.renderCrewsPanel(),
    };
  }

  private renderRecompensasPanel(): void {
    const player = {
      ...DEMO_REWARD_PLAYER,
      name: this.stats.username,
      handle: this.stats.handle,
      level: this.stats.level,
      xp: this.stats.xp,
      xpGoal: this.stats.xpGoal,
      zave: this.stats.szave,
      cash: this.stats.cash,
      gold: this.stats.gold,
    };

    this.centerContainer.innerHTML = renderRecompensasPanel(player, this.rewards);

    (window as typeof window & { __zav?: Record<string, (...args: unknown[]) => void> }).__zav = {
      claimDaily: () => this.claimReward('r1'),
      claimReward: (rewardId: unknown) => this.claimReward(String(rewardId)),
      goToMission: () => undefined,
      openPasses: () => {
        this.openPasesOverlay();
      },
    };
  }

  private claimReward(rewardId: string): void {
    const reward = this.rewards.find((entry) => entry.id === rewardId);
    if (!reward || reward.state === 'DONE') return;

    if (reward.reward.includes('$ZAVE')) {
      const amountMatch = reward.reward.match(/([0-9.]+)/);
      const amount = amountMatch ? Number(amountMatch[1].replaceAll('.', '')) : 0;
      this.stats.szave += amount;
    }

    reward.state = 'DONE';
    reward.progress = 100;
    reward.current = reward.goal;
    this.buildLayout();
    this.renderRecompensasPanel();
  }

  public renderTiendaTab(): void { this.renderLimitedShopTab(); }
  public renderStore(): void { this.renderLimitedShopTab(); }

  private renderLimitedShopTab(): void {
    this.centerContainer.innerHTML = `
      <div class="zv-shop">
        <div class="zv-shop-header"><div style="font-size:16px;font-weight:900;">ZAVOTAGE STUDIO · ASSETS</div><div style="font-size:10px;color:var(--zav-bone-dim);">MODELOS PÚBLICOS DE LA COMUNIDAD</div></div>
        <div class="zv-shop-searchrow"><input class="zv-input" id="zv-shop-search" placeholder="Buscar assets públicos..." /><button class="zv-btn-gold" id="zv-shop-search-btn" type="button">⌕</button></div>
        <div class="zv-shop-chips" id="zv-shop-chips"></div>
        <div id="zv-shop-count" style="margin-top:8px;font-size:10px;color:var(--zav-bone-dim);"></div>
        <section class="zv-assets-section">
          <h3 class="zv-assets-section-title">✦ LIMITED EDITION DESTACADOS</h3>
          <div class="zv-assets-groups" id="zv-shop-limited"></div>
        </section>
        <section class="zv-assets-section">
          <h3 class="zv-assets-section-title">ASSETS NORMALES</h3>
          <div class="zv-assets-groups" id="zv-shop-normal"></div>
        </section>
      </div>`;

    const chips = this.centerContainer.querySelector('#zv-shop-chips') as HTMLDivElement;
    ['Todos', ...ASSET_CATEGORIES].forEach((category) => {
      const button = document.createElement('button');
      button.className = `zv-shop-chip ${this.shopCategory === category ? 'active' : ''}`;
      button.textContent = category;
      button.onclick = () => {
        this.shopCategory = category;
        chips.querySelectorAll('.zv-shop-chip').forEach((chip) => chip.classList.remove('active'));
        button.classList.add('active');
        this.renderShopAssets();
      };
      chips.appendChild(button);
    });

    const search = this.centerContainer.querySelector('#zv-shop-search') as HTMLInputElement;
    search.value = this.shopQuery;
    search.addEventListener('input', () => {
      this.shopQuery = search.value.trim();
      this.renderShopAssets();
    });
    this.centerContainer.querySelector('#zv-shop-search-btn')?.addEventListener('click', () => {
      this.shopQuery = search.value.trim();
      this.renderShopAssets();
    });
    this.renderShopAssets();
    if (!this.publicAssetsLoaded && !this.publicAssetsLoading) void this.loadPublicShopAssets();
  }

  private async loadPublicShopAssets(): Promise<void> {
    this.publicAssetsLoading = true;
    this.publicAssetsError = '';
    this.renderShopAssets();
    try {
      this.publicAssets = await getPublicAssets();
      this.publicAssetsLoaded = true;
    } catch (error) {
      console.error('No se pudieron cargar los assets públicos de Tienda.', error);
      this.publicAssetsError = error instanceof Error ? error.message : 'Error desconocido al cargar los assets.';
    } finally {
      this.publicAssetsLoading = false;
      this.renderShopAssets();
    }
  }

  private renderShopAssets(): void {
    const count = this.centerContainer.querySelector<HTMLElement>('#zv-shop-count');
    const limitedGrid = this.centerContainer.querySelector<HTMLDivElement>('#zv-shop-limited');
    const normalGrid = this.centerContainer.querySelector<HTMLDivElement>('#zv-shop-normal');
    if (!count || !limitedGrid || !normalGrid) return;
    if (this.publicAssetsLoading) {
      count.textContent = 'Cargando assets públicos…';
      limitedGrid.replaceChildren();
      normalGrid.replaceChildren();
      return;
    }
    if (this.publicAssetsError) {
      count.textContent = `No se pudieron cargar assets: ${this.publicAssetsError}`;
      limitedGrid.replaceChildren();
      normalGrid.replaceChildren();
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'zv-btn-ghost';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', () => void this.loadPublicShopAssets());
      normalGrid.appendChild(retry);
      return;
    }

    const queryText = this.shopQuery.toLocaleLowerCase();
    const visibleAssets = this.publicAssets.filter((asset) => {
      const matchingCategory = this.shopCategory === 'Todos' || asset.category === this.shopCategory;
      const searchable = `${asset.title} ${asset.category} ${asset.ownerUsername}`.toLocaleLowerCase();
      return asset.visibility === 'public' && matchingCategory && searchable.includes(queryText);
    });
    count.textContent = `Mostrando ${visibleAssets.length} assets públicos`;
    this.renderAssetGroups(limitedGrid, visibleAssets.filter((asset) => asset.isLimitedEdition));
    this.renderAssetGroups(normalGrid, visibleAssets.filter((asset) => !asset.isLimitedEdition));
  }

  private renderAssetGroups(container: HTMLElement, assets: StudioAsset[]): void {
    container.replaceChildren();
    const grouped = new Map<AssetCategory, StudioAsset[]>();
    assets.forEach((asset) => {
      const group = grouped.get(asset.category) ?? [];
      group.push(asset);
      grouped.set(asset.category, group);
    });
    if (!grouped.size) {
      const empty = document.createElement('p');
      empty.className = 'zv-assets-empty';
      empty.textContent = 'No hay assets públicos en esta sección.';
      container.appendChild(empty);
      return;
    }
    grouped.forEach((categoryAssets, category) => {
      const group = document.createElement('section');
      group.className = 'zv-assets-category';
      const heading = document.createElement('h4');
      heading.textContent = category;
      const cards = document.createElement('div');
      cards.className = 'zv-assets-grid';
      categoryAssets.forEach((asset) => cards.appendChild(this.createAssetCard(asset)));
      group.append(heading, cards);
      container.appendChild(group);
    });
  }

  private createAssetCard(asset: StudioAsset): HTMLElement {
    const card = document.createElement('article');
    card.className = 'zv-public-asset-card';
    const thumbnail = document.createElement('div');
    thumbnail.className = 'zv-public-asset-thumbnail';
    if (isR2ThumbnailUrl(asset.thumbnailUrl, asset.assetId)) {
      const image = document.createElement('img');
      image.src = asset.thumbnailUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      thumbnail.appendChild(image);
    } else {
      thumbnail.textContent = '✦';
    }
    const details = document.createElement('div');
    details.className = 'zv-public-asset-details';
    const title = document.createElement('strong');
    title.textContent = asset.title;
    const owner = document.createElement('span');
    owner.textContent = `@${asset.ownerUsername} · ${asset.category}`;
    const price = document.createElement('b');
    price.textContent = `$ZAVE ${asset.price}`;
    const fee = Math.floor(asset.price * 0.03);
    const breakdown = document.createElement('span');
    breakdown.className = 'zv-asset-breakdown';
    breakdown.textContent = `Precio: ${asset.price} $ZAVE · Fee Zavotage 3% (${fee}) · Recibes: ${asset.price - fee} $ZAVE`;
    details.append(title, owner, price, breakdown);
    if (asset.isLimitedEdition) {
      const badge = document.createElement('span');
      badge.className = 'zv-limited-edition-badge';
      badge.textContent = 'LIMITED EDITION';
      const stock = document.createElement('span');
      stock.className = 'zv-asset-stock';
      stock.textContent = `Limited Edition - ${asset.remainingCopies ?? 0} / ${asset.totalCopies ?? '—'} restantes`;
      card.append(thumbnail, badge, details, stock);
    } else {
      card.append(thumbnail, details);
    }
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'zv-public-asset-link zv-buy-asset';
    const soldOut = asset.isLimitedEdition && asset.soldOut;
    const ownAsset = this.currentUserId === asset.ownerUid;
    buy.textContent = soldOut ? 'AGOTADO' : ownAsset ? 'TU MODELO' : 'COMPRAR';
    buy.disabled = soldOut || ownAsset;
    buy.addEventListener('click', () => void this.buyStudioAsset(asset, buy));
    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'zv-public-asset-link';
    download.textContent = 'VER MODELO';
    download.addEventListener('click', () => this.openAssetModel(asset.assetId, download));
    card.append(buy, download);
    return card;
  }

  private async buyStudioAsset(asset: StudioAsset, button: HTMLButtonElement): Promise<void> {
    const fee = Math.floor(asset.price * 0.03);
    const sellerReceives = asset.price - fee;
    const confirmed = window.confirm(
      `Comprar "${asset.title}" por ${asset.price} $ZAVE?\n\nFee Zavotage 3%: ${fee} $ZAVE.\nRecibe el vendedor: ${sellerReceives} $ZAVE.${asset.isLimitedEdition ? `\nCopias disponibles: ${asset.remainingCopies ?? 0} / ${asset.totalCopies ?? '—'}.` : ''}`,
    );
    if (!confirmed) return;
    button.disabled = true;
    button.textContent = 'PROCESANDO…';
    try {
      const purchase = await purchaseAsset(asset.assetId);
      this.publicAssets = await getPublicAssets();
      this.publicAssetsLoaded = true;
      this.renderShopAssets();
      if (this.activeTab === 'INVENTARIO') void this.loadOwnedAssetCopies();
      this.showShopToast(
        `Compra completada · ${purchase.price} $ZAVE · Fee ${purchase.fee} · recibes serie #${purchase.serialNumber}.`,
      );
    } catch (error) {
      console.error(`No se pudo comprar el asset "${asset.assetId}".`, error);
      this.showShopToast(error instanceof Error ? error.message : 'No se pudo completar la compra.');
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = 'COMPRAR';
      }
    }
  }

  private openAssetModel(assetId: string, button: HTMLButtonElement): void {
    button.disabled = true;
    const tab = window.open('about:blank', '_blank');
    void getGLBUrl(assetId).then((url) => {
      if (!tab) throw new Error('El navegador bloqueó la nueva pestaña para abrir el modelo.');
      tab.opener = null;
      tab.location.href = url;
    }).catch((error: unknown) => {
      tab?.close();
      console.error(`No se pudo abrir el asset "${assetId}".`, error);
      this.showShopToast(error instanceof Error ? error.message : 'No se pudo abrir el modelo.');
    }).finally(() => {
      button.disabled = false;
    });
  }

  public renderProductCard(item: StudioItem): string {
    return `<article class="zv-product-card" data-item-id="${item.id}"><div class="zv-product-image">${item.imageLabel}</div><button type="button" class="zv-favorite ${item.isFavorite ? 'active' : ''}" data-favorite="${item.id}" aria-label="Favorito">♡</button><div style="margin-top:6px"><span class="zv-studio-badge">SERIE ${item.serial}/${item.supply}</span><span class="zv-studio-badge">${item.type}</span></div><div class="zv-product-name">${item.name}</div><div style="font-size:10px;color:var(--zav-bone-dim)">Creador: ${item.ownerUserId} · Archivo: ${item.glbUrl}</div><div class="zv-product-price">$ZAVE ${item.priceZAVE}</div><div class="zv-product-actions"><button type="button" class="zv-btn-gold" data-add="${item.id}">AGREGAR A CARRITO</button><button type="button" class="zv-btn-gold" data-buy="${item.id}">COMPRAR AHORA</button><button type="button" class="zv-btn-ghost" data-gift="${item.id}">REGALAR 🎁</button></div></article>`;
  }

  public openProductDetail(itemId: string): void {
    const item = this.studio.getStoreItems().find((entry) => entry.id === itemId);
    if (!item) return;
    const modal = document.createElement('div'); modal.className = 'zv-shop-modal';
    modal.innerHTML = `<div class="zv-shop-modal-box"><div style="display:flex;justify-content:space-between"><strong>${item.name}</strong><button type="button" class="zv-btn-ghost" data-close>X CERRAR</button></div><div class="zv-product-image" style="margin:12px 0">${item.imageLabel}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><input class="zv-input" value="Talla Única" /><input class="zv-input" value="Dorado" /><input class="zv-input" id="zv-detail-qty" type="number" min="1" value="1" /></div><div class="zv-product-price">$ZAVE ${item.priceZAVE}</div><div class="zv-product-actions"><button type="button" class="zv-btn-ghost" id="zv-detail-fav">FAVORITO</button><button type="button" class="zv-btn-gold" id="zv-detail-add">AGREGAR</button><button type="button" class="zv-btn-gold" id="zv-detail-buy">COMPRAR</button></div></div>`;
    modal.querySelector('[data-close]')?.addEventListener('click', () => modal.remove());
    modal.querySelector('#zv-detail-fav')?.addEventListener('click', () => { this.studio.toggleFavorite(item.id); this.renderLimitedShopTab(); });
    modal.querySelector('#zv-detail-add')?.addEventListener('click', () => { const qty = parseInt((modal.querySelector('#zv-detail-qty') as HTMLInputElement).value, 10) || 1; this.studio.addToCart(item.id, qty); modal.remove(); this.showShopToast('+1 al carrito'); this.renderCartDrawer(); });
    modal.querySelector('#zv-detail-buy')?.addEventListener('click', () => { modal.remove(); this.buyNowItem(item.id); });
    document.body.appendChild(modal);
  }

  public openGiftModal(itemId: string): void {
    const item = this.studio.getStoreItems().find((entry) => entry.id === itemId);
    if (!item) return;
    const modal = document.createElement('div'); modal.className = 'zv-gift-modal';
    modal.innerHTML = `<div class="zv-gift-modal-box"><div style="display:flex;justify-content:space-between"><strong>REGALAR</strong><button type="button" class="zv-btn-ghost" data-close>X CERRAR</button></div><div style="margin:12px 0">${item.imageLabel} ${item.name}</div><input class="zv-input" id="zv-gift-to" placeholder="Para: zav.neo" /><textarea class="zv-input" id="zv-gift-message" maxlength="120" placeholder="Mensaje (máx. 120)" style="width:100%;height:70px;margin-top:8px"></textarea><button type="button" class="zv-btn-gold" id="zv-gift-confirm" style="width:100%;margin-top:10px">Confirmar Regalo</button></div>`;
    modal.querySelector('[data-close]')?.addEventListener('click', () => modal.remove());
    modal.querySelector('#zv-gift-confirm')?.addEventListener('click', () => {
      const to = (modal.querySelector('#zv-gift-to') as HTMLInputElement).value.trim().replace(/^@/, '') || 'zav.neo';
      const message = (modal.querySelector('#zv-gift-message') as HTMLTextAreaElement).value.slice(0, 120);
      this.studio.sendGift({ itemId: item.id, toUserId: to, message, fromUserId: this.stats.username });
      modal.remove(); this.showShopToast(`Regalo enviado a @${to}`);
    });
    document.body.appendChild(modal);
  }

  public renderCartDrawer(): void {
    document.querySelector('.zv-cart-drawer')?.remove();
    const drawer = document.createElement('div'); drawer.className = 'zv-cart-drawer';
    let rows = '';
    let total = 0;
    for (const entry of this.studio.getCart()) {
      const item = this.studio.getStoreItems().find((storeItem) => storeItem.id === entry.itemId);
      if (!item) continue; total += item.priceZAVE * entry.qty;
      rows += `<div class="zv-cart-row"><div><strong>${item.name}</strong><div style="font-size:10px;color:var(--zav-bone-dim)">$ZAVE ${item.priceZAVE}</div></div><div><button type="button" class="zv-btn-ghost" data-dec="${item.id}">-</button> ${entry.qty} <button type="button" class="zv-btn-ghost" data-inc="${item.id}">+</button><button type="button" class="zv-btn-ghost" data-remove="${item.id}">Eliminar</button></div></div>`;
    }
    drawer.innerHTML = `<div style="display:flex;justify-content:space-between"><strong>CARRITO</strong><button type="button" class="zv-btn-ghost" id="zv-cart-close">X CERRAR</button></div><div id="zv-cart-items">${rows}</div><div style="margin-top:14px">Subtotal: $ZAVE ${total}</div><div style="font-weight:900;color:var(--zav-gold-light);margin:8px 0">Total: $ZAVE ${total}</div><button type="button" class="zv-btn-gold" id="zv-cart-pay" style="width:100%">Pagar con $ZAVE</button><button type="button" class="zv-btn-ghost" id="zv-cart-clear" style="width:100%;margin-top:8px">Vaciar</button>`;
    drawer.querySelector('#zv-cart-close')?.addEventListener('click', () => drawer.remove());
    drawer.querySelector('#zv-cart-clear')?.addEventListener('click', () => { this.studio.clearCart(); this.renderCartDrawer(); });
    drawer.querySelector('#zv-cart-pay')?.addEventListener('click', () => {
      if (total <= 0) return;
      if (total > this.stats.szave) { this.showShopToast('Saldo ZAVE insuficiente'); return; }
      this.stats.szave -= total; this.studio.clearCart(); drawer.remove();
      this.buildLayout();
      this.showShopSuccess('¡COMPRA EXITOSA!', 'El carrito fue actualizado y la compra se registró en Ventas.');
    });
    for (const entry of this.studio.getCart()) {
      drawer.querySelector(`[data-inc="${entry.itemId}"]`)?.addEventListener('click', () => { this.studio.updateCartQty(entry.itemId, entry.qty + 1); this.renderCartDrawer(); });
      drawer.querySelector(`[data-dec="${entry.itemId}"]`)?.addEventListener('click', () => { this.studio.updateCartQty(entry.itemId, entry.qty - 1); this.renderCartDrawer(); });
      drawer.querySelector(`[data-remove="${entry.itemId}"]`)?.addEventListener('click', () => { this.studio.removeFromCart(entry.itemId); this.renderCartDrawer(); });
    }
    document.body.appendChild(drawer);
  }

  private buyNowItem(itemId: string): void {
    const item = this.studio.getStoreItems().find((entry) => entry.id === itemId); if (!item) return;
    if (item.priceZAVE > this.stats.szave) { this.showShopToast('Saldo ZAVE insuficiente'); return; }
    this.stats.szave -= item.priceZAVE; this.studio.buyNow(itemId); this.buildLayout();
    this.showShopSuccess('¡COMPRA EXITOSA!', `${item.name} fue agregado a tu inventario.`);
  }

  private showShopToast(message: string): void {
    const toast = document.createElement('div'); toast.className = 'zv-studio-toast'; toast.style.position = 'fixed'; toast.style.zIndex = '200'; toast.textContent = message; document.body.appendChild(toast); window.setTimeout(() => toast.remove(), 3000);
  }

  private showShopSuccess(title: string, message: string): void {
    const modal = document.createElement('div'); modal.className = 'zv-shop-modal'; modal.innerHTML = `<div class="zv-shop-modal-box" style="text-align:center"><div class="zv-studio-title">${title}</div><div style="margin:12px 0;color:var(--zav-bone-dim)">${message}</div><button type="button" class="zv-btn-gold" id="zv-success-close">Aceptar</button></div>`; modal.querySelector('#zv-success-close')?.addEventListener('click', () => modal.remove()); document.body.appendChild(modal);
  }

  private setThumbnailPreview(file?: File): void {
    const image = this.studioModal.querySelector<HTMLImageElement>('#st-thumbnail-preview');
    if (!image) return;
    this.clearThumbnailPreviewObjectUrl();
    const source = file ? URL.createObjectURL(file) : '';
    this.thumbnailPreviewObjectUrl = source;
    image.hidden = !file;
    image.src = source;
  }

  private clearThumbnailPreviewObjectUrl(): void {
    if (!this.thumbnailPreviewObjectUrl) return;
    URL.revokeObjectURL(this.thumbnailPreviewObjectUrl);
    this.thumbnailPreviewObjectUrl = '';
  }

  private thumbnailFileFromBlob(blob: Blob): File {
    if (blob.type !== 'image/webp' || blob.size === 0) {
      throw new Error('La cámara del visor no generó una miniatura WebP válida.');
    }
    return new File([blob], `zavotage-thumbnail-${crypto.randomUUID()}.webp`, { type: 'image/webp' });
  }

  private async captureThumbnailFile(): Promise<File> {
    const blob = await this.studioPreview?.captureThumbnail();
    if (!blob) throw new Error('El visor 3D no está disponible.');
    const file = this.thumbnailFileFromBlob(blob);
    this.cameraThumbnailFile = file;
    return file;
  }

  private async getPublishThumbnail(): Promise<File> {
    if (this.selectedAssetThumbnail) return this.selectedAssetThumbnail;
    if (this.cameraThumbnailFile) return this.cameraThumbnailFile;
    this.cameraThumbnailFile = await this.captureThumbnailFile();
    this.setThumbnailPreview(this.cameraThumbnailFile);
    return this.cameraThumbnailFile;
  }

  private updatePreviewModeButtons(mode: PreviewRenderMode, enabled: boolean): void {
    this.studioModal.querySelectorAll<HTMLButtonElement>('[data-preview-mode]').forEach((button) => {
      const active = button.dataset.previewMode === mode;
      button.disabled = !enabled;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  private renderStudioModalContent(): void {
    this.studioPreview?.dispose();
    this.studioPreview = undefined;
    this.clearThumbnailPreviewObjectUrl();
    this.selectedAssetFile = undefined;
    this.selectedAssetThumbnail = undefined;
    this.cameraThumbnailFile = undefined;
    const blueprints = this.studio.getBlueprints();
    const inventory = this.studio.getInventory();

    this.studioModal.innerHTML = `
      <div class="zv-studio-box zv-studio-workspace">
        <header class="zv-studio-header">
          <div>
            <div class="zv-studio-title">⚡ ZAVOTAGE STUDIO · CREATOR ENGINE</div>
            <div class="zv-studio-subtitle">PUBLICA MODELOS .GLB NORMALES O LIMITED EDITION Y CONSTRUYE TU SERVIDOR</div>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="zv-btn-gold" id="zv-open-model-editor">EDITOR 3D</button>
            <button type="button" class="zv-btn-ghost" id="zv-close-studio">X CERRAR</button>
          </div>
        </header>

        <main class="zv-creator-workspace">
          <aside class="zv-creator-sidebar">
            <div class="zv-creator-label">CATEGORIAS</div>
            <button type="button" class="zv-creator-nav active" data-category="Todos">⌂ TODOS</button>
            <button type="button" class="zv-creator-nav" data-category="Ropa">◈ ROPA</button>
            <button type="button" class="zv-creator-nav" data-category="Swimwear">≈ SWIMWEAR</button>
            <button type="button" class="zv-creator-nav" data-category="Muebles">◇ MUEBLES</button>
            <button type="button" class="zv-creator-nav" data-category="Salas">▦ SALAS</button>
            <button type="button" class="zv-creator-nav" data-category="Accesorios">✦ ACCESORIOS</button>
            <button type="button" class="zv-creator-nav" data-category="Efectos LED">▥ EFECTOS LED</button>
            <button type="button" class="zv-creator-nav" data-category="Avatares">● AVATARES</button>
            <div class="zv-creator-label">SERVIDOR</div>
            <select class="zv-select" id="st-server-select"><option>ZAVOTAGE LOBBY CENTRAL</option><option>ISLA IXTAPA</option><option>HOTEL COSTA</option><option>SALA NAHUAN</option></select>
            <label class="zv-studio-toggle"><input id="st-server-private" type="checkbox" /> Público / Privado</label>
          </aside>

          <section class="zv-creator-viewport">
            <div class="zv-creator-toolbar">
              <span>VISTA 3D · ORBITAR / ZOOM / PAN</span>
              <div class="zv-creator-camera-controls">
                <button type="button" data-preview-view="z" title="Vista frontal">X</button>
                <button type="button" data-preview-view="x" title="Vista lateral">Y</button>
                <button type="button" data-preview-view="y" title="Vista superior">Z</button>
                <button type="button" data-preview-action="reset">RESET</button>
                <button type="button" class="active" data-preview-mode="pbr" title="Render PBR" aria-pressed="true" disabled>PBR</button>
                <button type="button" data-preview-mode="wireframe" title="Wireframe (Malla)" aria-pressed="false" disabled>MALLA</button>
                <button type="button" data-preview-mode="clay" title="Clay / Arcilla (solo iluminación y oclusión)" aria-pressed="false" disabled>ARCILLA</button>
                <button type="button" data-preview-mode="normals" title="Mapa de Normales" aria-pressed="false" disabled>NORMALES</button>
                <button type="button" data-preview-mode="texel" title="Densidad de Texels (Checkerboard UV)" aria-pressed="false" disabled>TEXELS</button>
                <button type="button" data-preview-action="autorotate">AUTO-ROTAR</button>
              </div>
            </div>
            <div class="zv-creator-preview" id="st-3d-preview">
              <div class="zv-creator-preview-empty" data-role="preview-empty"><b>Selecciona un .GLB para previsualizar</b></div>
              <div class="zv-creator-preview-status" id="st-preview-status" role="status" aria-live="polite">Visor listo.</div>
            </div>
            <div class="zv-creator-import">
              <div class="zv-file-picker">
                <span>Modelo GLB</span>
                <span id="st-asset-file-name" class="zv-asset-file-name">Sin archivo seleccionado</span>
                <button type="button" class="zv-select-model" id="st-select-glb">SELECCIONAR .GLB</button>
                <input id="st-asset-file" type="file" accept=".glb,model/gltf-binary" aria-label="Seleccionar modelo GLB" hidden />
              </div>
              <button type="button" class="zv-preview-capture" data-preview-action="capture">📸 TOMAR FOTO PARA TIENDA</button>
              <label>
                <img class="zv-preview-thumb" id="st-thumbnail-preview" alt="Vista previa de miniatura" hidden />
                <span>Miniatura opcional</span>
                <input id="st-asset-thumbnail" type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" />
              </label>
            </div>
          </section>

          <aside class="zv-creator-inspector">
            <div class="zv-creator-label">PROPIEDADES DEL ACTIVO</div>
            <label>Título<input class="zv-input" id="st-asset-name" type="text" maxlength="100" placeholder="Ej. Lámpara dorada" /></label>
            <label>Categoría obligatoria<select class="zv-select" id="st-asset-category" required><option value="">Selecciona categoría</option>${ASSET_CATEGORIES.map((category) => `<option value="${category}">${category}</option>`).join('')}</select></label>
            <label>Tipo de publicación<select class="zv-select" id="st-asset-edition" required><option value="">Selecciona tipo</option><option value="normal">Normal</option><option value="limited">Limited Edition</option></select></label>
            <div class="zv-upload-fee" id="st-upload-fee" role="status">Selecciona tipo para calcular el costo de subida.</div>
            <div class="zv-copy-control" id="st-limited-copies" hidden>
              <label for="st-copies-slider">Copias a la venta (3–1000)<input id="st-copies-slider" type="range" min="3" max="1000" value="10" /></label>
              <input id="st-copies-number" type="number" min="3" max="1000" step="1" value="10" aria-label="Número de copias Limited Edition" />
            </div>
            <label>Visibilidad obligatoria<select class="zv-select" id="st-asset-visibility" required><option value="">Selecciona visibilidad</option><option value="public">Público</option><option value="private">Privado</option></select></label>
            <label>Precio de venta ($ZAVE)<input class="zv-input" id="st-asset-price" type="number" min="0" step="1" value="0" required /></label>
            <div class="zv-sale-fee" id="st-sale-fee" role="status">Precio: 0 $ZAVE · Fee Zavotage 3% (0) · Recibes: 0 $ZAVE</div>
            <div class="zv-studio-form-error" id="st-publish-error"></div>
            <button type="button" class="zv-btn-gold" id="st-publish-btn">PUBLICAR MODELO</button>
            <button type="button" class="zv-btn-ghost" id="st-server-publish">Publicar Servidor</button>
          </aside>

          <section class="zv-creator-assets">
            <div class="zv-creator-assets-head"><b>INVENTARIO DE JUEGO (${inventory.length})</b><span>ZAVOTAGE LOBBY CENTRAL</span></div>
            <div class="zv-studio-inventory" id="st-inv-list"></div>
          </section>
        </main>

        <footer class="zv-creator-footer"><span>ZAVOTAGE CREATOR ENGINE</span><span class="zv-wallet-balance">${this.walletBalance === null ? '—' : this.walletBalance.toLocaleString()} $ZAVE</span></footer>
        <div id="st-toast-slot"></div>
      </div>
    `;

    this.studioPreview = new ZavotageStudioPreview();
    this.studioPreview.mount(
      this.studioModal.querySelector('#st-3d-preview') as HTMLDivElement,
      this.studioModal.querySelector('#st-preview-status') as HTMLDivElement,
    );
    this.studioModal.querySelector('#zv-close-studio')?.addEventListener('click', () => this.closeStudio());
    this.studioModal.querySelector('#zv-open-model-editor')?.addEventListener('click', () => {
      void this.openModelEditor();
    });

    this.studioModal.querySelector('#st-select-glb')?.addEventListener('click', () => {
      this.studioModal.querySelector<HTMLInputElement>('#st-asset-file')?.click();
    });
    this.studioModal.querySelector('#st-asset-file')?.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.glb')) {
        const errorSlot = this.studioModal.querySelector('#st-publish-error') as HTMLDivElement;
        errorSlot.textContent = 'Selecciona un archivo terminado en .glb.';
        return;
      }
      const previousFile = this.selectedAssetFile;
      this.selectedAssetFile = file;
      const fileName = this.studioModal.querySelector<HTMLElement>('#st-asset-file-name');
      if (fileName) fileName.textContent = `Cargando ${file.name}…`;
      const nameInput = this.studioModal.querySelector('#st-asset-name') as HTMLInputElement;
      if (!nameInput.value.trim()) nameInput.value = file.name.replace(/\.glb$/i, '').replace(/[-_]/g, ' ');
      void this.studioPreview?.loadFile(file).then(() => {
        if (this.selectedAssetFile !== file) return;
        if (fileName) fileName.textContent = file.name;
        this.updatePreviewModeButtons('pbr', true);
        this.cameraThumbnailFile = undefined;
        if (!this.selectedAssetThumbnail) this.setThumbnailPreview();
      }).catch((error: unknown) => {
        if (this.selectedAssetFile === file) {
          this.selectedAssetFile = previousFile;
          if (fileName) fileName.textContent = previousFile?.name ?? 'Sin archivo seleccionado';
        }
        const status = this.studioModal.querySelector<HTMLElement>('#st-preview-status');
        if (status) status.textContent = error instanceof Error ? error.message : 'No se pudo cargar el GLB.';
        console.error('No se pudo mostrar el GLB en el visor de publicación.', error);
      });
    });
    this.studioModal.querySelector('#st-asset-thumbnail')?.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) {
        this.selectedAssetThumbnail = undefined;
        this.setThumbnailPreview(this.cameraThumbnailFile);
        return;
      }
      if (!['image/png', 'image/jpeg'].includes(file.type)) {
        input.value = '';
        this.selectedAssetThumbnail = undefined;
        this.setThumbnailPreview(this.cameraThumbnailFile);
        (this.studioModal.querySelector('#st-publish-error') as HTMLDivElement).textContent = 'La miniatura debe ser PNG o JPG.';
        return;
      }
      this.selectedAssetThumbnail = file;
      this.setThumbnailPreview(file);
    });
    this.studioModal.querySelector('[data-preview-action="capture"]')?.addEventListener('click', () => {
      const button = this.studioModal.querySelector<HTMLButtonElement>('[data-preview-action="capture"]');
      if (!button) return;
      button.disabled = true;
      void (async () => {
        const thumbnail = await this.captureThumbnailFile();
        if (!this.selectedAssetThumbnail) this.setThumbnailPreview(thumbnail);
        const status = this.studioModal.querySelector<HTMLElement>('#st-preview-status');
        if (status) status.textContent = 'Miniatura WebP capturada desde la cámara.';
      })().catch((error: unknown) => {
        console.error('No se pudo tomar la miniatura del visor 3D.', error);
        const status = this.studioModal.querySelector<HTMLElement>('#st-preview-status');
        if (status) status.textContent = error instanceof Error ? error.message : 'No se pudo tomar la miniatura.';
      }).finally(() => {
        button.disabled = false;
      });
    });

    this.studioModal.querySelectorAll<HTMLButtonElement>('[data-preview-view]').forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.previewView;
        if (view === 'x' || view === 'y' || view === 'z') this.studioPreview?.setCameraView(view);
      });
    });
    this.studioModal.querySelectorAll<HTMLButtonElement>('[data-preview-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.previewMode;
        if (mode !== 'pbr' && mode !== 'wireframe' && mode !== 'clay' && mode !== 'normals' && mode !== 'texel') {
          return;
        }
        const selectedMode = this.studioPreview?.setRenderMode(mode);
        if (selectedMode) this.updatePreviewModeButtons(selectedMode, true);
      });
    });
    this.studioModal.querySelectorAll<HTMLButtonElement>('[data-preview-action]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.previewAction === 'reset') this.studioPreview?.resetCamera();
        if (button.dataset.previewAction === 'autorotate') {
          button.classList.toggle('active', this.studioPreview?.toggleAutoRotate() ?? false);
        }
      });
    });

    const updateSaleFee = (): void => {
      const priceInput = this.studioModal.querySelector<HTMLInputElement>('#st-asset-price');
      const saleFee = this.studioModal.querySelector<HTMLDivElement>('#st-sale-fee');
      if (!priceInput || !saleFee) return;
      const price = Number(priceInput.value);
      if (!Number.isSafeInteger(price) || price < 0) {
        saleFee.textContent = 'Ingresa un precio entero válido para calcular el fee.';
        return;
      }
      const fee = Math.floor(price * 0.03);
      saleFee.textContent = `Precio: ${price} $ZAVE · Fee Zavotage 3% (${fee}) · Recibes: ${price - fee} $ZAVE`;
    };
    this.studioModal.querySelector('#st-asset-price')?.addEventListener('input', updateSaleFee);
    this.studioModal.querySelector('#st-asset-edition')?.addEventListener('change', (event) => {
      const edition = (event.target as HTMLSelectElement).value;
      const feeDisplay = this.studioModal.querySelector('#st-upload-fee') as HTMLDivElement;
      const copiesControl = this.studioModal.querySelector<HTMLDivElement>('#st-limited-copies');
      if (copiesControl) copiesControl.hidden = edition !== 'limited';
      if (edition !== 'normal' && edition !== 'limited') {
        feeDisplay.textContent = 'Selecciona tipo para calcular el costo de subida.';
        return;
      }

      const isLimited = edition === 'limited';
      const fee = isLimited ? 250 : 50;
      feeDisplay.innerHTML = `Costo de subida: <b>$ZAVE ${fee}</b>${isLimited ? ' · tarifa especial Limited Edition' : ''}`;
    });
    const copiesSlider = this.studioModal.querySelector<HTMLInputElement>('#st-copies-slider');
    const copiesNumber = this.studioModal.querySelector<HTMLInputElement>('#st-copies-number');
    copiesSlider?.addEventListener('input', () => {
      if (copiesNumber) copiesNumber.value = copiesSlider.value;
    });
    copiesNumber?.addEventListener('input', () => {
      if (copiesSlider && Number(copiesNumber.value) >= 3 && Number(copiesNumber.value) <= 1000) {
        copiesSlider.value = copiesNumber.value;
      }
    });

    this.studioModal.querySelectorAll('[data-category]').forEach((button) => {
      button.addEventListener('click', () => {
        this.studioModal.querySelectorAll('[data-category]').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        const category = button.getAttribute('data-category');
        const categorySelect = this.studioModal.querySelector('#st-asset-category') as HTMLSelectElement;
        const categoryMap: Partial<Record<string, AssetCategory>> = {
          Ropa: 'Avatar/Ropa',
          Swimwear: 'Avatar/Ropa',
          Muebles: 'Mueble',
          Salas: 'Estructura',
          Accesorios: 'Avatar/Ropa',
          'Efectos LED': 'Iluminación',
          Avatares: 'Avatar/Ropa',
        };
        const mappedCategory = category ? categoryMap[category] : undefined;
        if (mappedCategory) categorySelect.value = mappedCategory;
      });
    });

    const showToast = (message: string): void => {
      const slot = this.studioModal.querySelector('#st-toast-slot') as HTMLDivElement;
      const toast = document.createElement('div');
      toast.className = 'zv-studio-toast';
      toast.textContent = message;
      slot.replaceChildren(toast);
      window.setTimeout(() => { slot.innerHTML = ''; }, 3000);
    };

    this.studioModal.querySelector('#st-publish-btn')?.addEventListener('click', () => {
      const publishBtn = this.studioModal.querySelector('#st-publish-btn') as HTMLButtonElement;
      const errorSlot = this.studioModal.querySelector('#st-publish-error') as HTMLDivElement;
      const title = (this.studioModal.querySelector('#st-asset-name') as HTMLInputElement).value.trim();
      const selectedCategory = (this.studioModal.querySelector('#st-asset-category') as HTMLSelectElement).value;
      const category = ASSET_CATEGORIES.find((value) => value === selectedCategory) ?? '';
      const edition = (this.studioModal.querySelector('#st-asset-edition') as HTMLSelectElement).value;
      const visibilityValue = (this.studioModal.querySelector('#st-asset-visibility') as HTMLSelectElement).value;
      const visibility: AssetVisibility | '' = visibilityValue === 'public' || visibilityValue === 'private'
        ? visibilityValue
        : '';
      const price = Number((this.studioModal.querySelector('#st-asset-price') as HTMLInputElement).value);
      const isLimitedEdition = edition === 'limited';
      const uploadFee = isLimitedEdition ? 250 : 50;
      const copyCountValue = (this.studioModal.querySelector('#st-copies-number') as HTMLInputElement).value;
      const totalCopies = isLimitedEdition ? Number(copyCountValue) : null;

      if (!this.selectedAssetFile) { errorSlot.textContent = 'Selecciona un archivo .GLB para publicar.'; return; }
      if (!title) { errorSlot.textContent = 'El título es obligatorio.'; return; }
      if (!category) { errorSlot.textContent = 'Selecciona una categoría obligatoria.'; return; }
      if (edition !== 'normal' && edition !== 'limited') { errorSlot.textContent = 'Selecciona Normal o Limited Edition.'; return; }
      if (isLimitedEdition && (!Number.isSafeInteger(totalCopies) || Number(totalCopies) < 3 || Number(totalCopies) > 1000)) {
        errorSlot.textContent = 'Limited Edition requiere entre 3 y 1000 copias.';
        return;
      }
      if (!visibility) { errorSlot.textContent = 'Selecciona visibilidad pública o privada.'; return; }
      if (!Number.isSafeInteger(price) || price < 0) { errorSlot.textContent = 'El precio debe ser un entero igual o mayor que cero.'; return; }

      const confirmed = window.confirm(
        `Publicar "${title}" como ${isLimitedEdition ? 'Limited Edition' : 'Normal'} con visibilidad ${visibility === 'public' ? 'Pública' : 'Privada'}.\n${isLimitedEdition ? `Copias a la venta: ${totalCopies}.\n` : ''}\nCosto de subida: $ZAVE ${uploadFee}.\n¿Confirmas la publicación?`,
      );
      if (!confirmed) return;

      errorSlot.textContent = '';
      publishBtn.textContent = 'SUBIENDO…';
      publishBtn.disabled = true;
      const modelFile = this.selectedAssetFile;
      void this.getPublishThumbnail().then((thumbnail) => publishAsset({
        file: modelFile,
        thumbnail,
        ownerUsername: this.stats.username,
        title,
        category,
        isLimitedEdition,
        totalCopies,
        visibility,
        price,
      })).then((asset) => {
        this.selectedAssetFile = undefined;
        this.selectedAssetThumbnail = undefined;
        this.publicAssetsLoaded = false;
        this.exploreFeed?.refreshAssets();
        this.buildLayout();
        this.renderStudioModalContent();
        showToast(`Publicado ${asset.title} · costo pagado: $ZAVE ${uploadFee}.`);
      }).catch((error: unknown) => {
        console.error('No se pudo publicar el modelo.', error);
        publishBtn.disabled = false;
        publishBtn.textContent = 'PUBLICAR MODELO';
        errorSlot.textContent = error instanceof Error ? error.message : 'No se pudo publicar el modelo.';
      });
    });

    this.studioModal.querySelector('#st-server-publish')?.addEventListener('click', () => {
      const server = (this.studioModal.querySelector('#st-server-select') as HTMLSelectElement).value;
      showToast(`Servidor publicado: ${server}`);
    });

    const invList = this.studioModal.querySelector('#st-inv-list') as HTMLDivElement;
    if (inventory.length === 0) {
      invList.innerHTML = `<div>Aún no tienes copias serializadas. Publica un .GLB arriba para obtener la serie #1.</div>`;
    } else {
      inventory.forEach((item) => {
        const bp = blueprints.find((blueprint) => blueprint.id === item.blueprintId);
        if (!bp) return;
        const storeItem = this.studio.getStoreItems().find((entry) => entry.id === bp.id);
        const serial = storeItem ? formatSerial(storeItem) : `#${String(item.serialNumber).padStart(3, '0')}/${String(item.maxSupply).padStart(3, '0')}`;
        const card = document.createElement('div');
        card.className = 'zv-studio-item';
        card.innerHTML = `
          <strong>${bp.name}</strong>
          <div style="margin:6px 0;color:var(--zav-bone-dim);font-size:11px;">${bp.category} · ${serial}</div>
          <div style="color:var(--zav-gold-light);font-size:12px;">Precio $ZAVE: ${storeItem?.priceZAVE ?? 250}</div>
          <div style="margin-top:6px;"><span class="zv-studio-badge">PUBLICADO</span><span class="zv-studio-badge">LIMITED EDITION</span></div>
          <div class="zv-studio-item-actions">
            <button type="button" class="zv-btn-ghost" data-action="store">Ver en Tienda</button>
            <button type="button" class="zv-btn-gold" data-action="equip">Equipar</button>
            <button type="button" class="zv-btn-ghost" data-action="gift">Regalar</button>
            <button type="button" class="zv-btn-ghost" data-action="remove">Eliminar</button>
          </div>`;
        card.querySelector('[data-action="store"]')?.addEventListener('click', () => {
          this.closeStudio();
          this.activeTab = 'TIENDA';
          this.renderCenterContent();
        });
        card.querySelector('[data-action="equip"]')?.addEventListener('click', async () => {
          await this.studio.placeGLBInActiveServer({ blueprintId: bp.id, serialNumber: item.serialNumber, glbUrl: bp.glbUrl, category: bp.category, position: [0, 0, 0], scale: bp.category === 'MONTANA' ? 5 : 1 });
          this.closeStudio();
        });
        card.querySelector('[data-action="gift"]')?.addEventListener('click', () => {
          if (storeItem) this.openGiftModal(storeItem.id);
        });
        card.querySelector('[data-action="remove"]')?.addEventListener('click', () => {
          this.studio.removeItem(bp.id);
          showToast(`Eliminado ${bp.name}`);
          this.renderStudioModalContent();
          if (this.activeTab === 'TIENDA') this.renderLimitedShopTab();
        });
        invList.appendChild(card);
      });
    }
  }

  private async openModelEditor(): Promise<void> {
    try {
      const { ZavotageModelEditor } = await import('../studio/ZavotageModelEditor');
      this.modelEditor?.dispose();
      this.studioPreview?.dispose();
      this.studioPreview = undefined;
      this.clearThumbnailPreviewObjectUrl();
      this.modelEditor = new ZavotageModelEditor();
      this.modelEditor.mount(this.studioModal, () => {
        this.modelEditor?.dispose();
        this.modelEditor = undefined;
        this.renderStudioModalContent();
      });
    } catch (error) {
      console.error('No se pudo abrir el editor 3D de Zavotage Studio.', error);
      this.showShopToast(error instanceof Error ? `No se pudo abrir el editor: ${error.message}` : 'No se pudo abrir el editor 3D.');
    }
  }
}