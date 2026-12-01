import { CharacterCustomization } from '../systems/CharacterCustomization';
import { ZavotageStudioEngine } from '../studio/ZavotageStudioEngine';
import type { SpaceCategory } from '../studio/ZavotageStudioEngine';
import type { CharacterAppearance } from '../types/game.types';
import type { StudioItem, Category } from '../data/StudioItem';
import { formatSerial, validatePublish, createStudioItem, filterStoreItems } from '../data/StudioItem';
import { renderCrewsPanel, initCrewsPanel, CREWS_CSS, DEMO_CREWS, DEMO_PLAYER, type Crew } from './ZavotageCrewsPanel';
import { renderRecompensasPanel, RECOMPENSAS_CSS, DEMO_REWARDS, DEMO_PLAYER as DEMO_REWARD_PLAYER, type RewardItem } from './ZavotageRecompensasPanel';
import { openPasesPanel, PASES_CSS, DEMO_PASES, DEMO_REWARDS as DEMO_PASS_REWARDS, DEMO_PLAYER as DEMO_PASS_PLAYER } from './ZavotagePasesPanel';
import { renderMiPerfilPanel, initMiPerfilPanel, MIPERFIL_CSS, DEMO_MIPERFIL_PLAYER, DEMO_MIPERFIL_POSTS, type MiPerfilPlayer, type MiPerfilPost } from './ZavotageMiPerfilPanel';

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

export class ZavotageMenuUI {
  private root: HTMLDivElement;
  private studioCornerBtn!: HTMLButtonElement;
  private studioModal!: HTMLDivElement;
  private isOpen = true;
  private isStudioOpen = false;
  private activeTab = 'SERVIDORES';
  private shopQuery = '';
  private shopCategory = 'Todos';
  private shopGender: 'HOMBRE' | 'MUJER' | 'UNISEX' | '' = '';
  private shopOrder = 'Más vendidos';
  private crews: Crew[] = DEMO_CREWS.map((crew) => ({ ...crew }));
  private rewards: RewardItem[] = DEMO_REWARDS.map((reward) => ({ ...reward }));
  private miPerfilPlayer: MiPerfilPlayer = { ...DEMO_MIPERFIL_PLAYER };
  private miPerfilPosts: MiPerfilPost[] = DEMO_MIPERFIL_POSTS.map((post) => ({ ...post }));
  private miPerfilTab: 'FEED' | 'EVENTOS' | 'VESTUARIO' | 'OPCIONES' = 'FEED';
  private inventoryReturnTab = 'SERVIDORES';
  private previewBackgroundColor = '#ffffff';

  private customization: CharacterCustomization;
  private studio: ZavotageStudioEngine;
  private stats: PlayerHudStats;
  private onServerChanged?: (serverId: string) => void;

  private centerContainer!: HTMLDivElement;
  private wardrobeDrawer!: HTMLDivElement;
  private previewContainer!: HTMLDivElement;
  private onMenuVisibility?: (isOpen: boolean, previewContainer: HTMLElement, playerId: string) => void;
  private onPreviewBackgroundChange?: (playerId: string, color: string) => void;

  constructor(
    customization: CharacterCustomization,
    studio: ZavotageStudioEngine,
    onServerChanged?: (serverId: string) => void,
    onMenuVisibility?: (isOpen: boolean, previewContainer: HTMLElement, playerId: string) => void,
    onPreviewBackgroundChange?: (playerId: string, color: string) => void
  ) {
    this.customization = customization;
    this.studio = studio;
    this.onServerChanged = onServerChanged;
    this.onMenuVisibility = onMenuVisibility;
    this.onPreviewBackgroundChange = onPreviewBackgroundChange;

    this.stats = {
      username: 'AV',
      handle: '@AV',
      level: 14,
      xp: 6397,
      xpGoal: 14000,
      szave: 9793325,
      cash: 16310000,
      gold: 182000,
      job: 'DESEMPLEADO',
    };
    this.previewBackgroundColor = this.loadPreviewBackgroundColor();

    this.root = document.createElement('div');
    this.root.id = 'zavotage-ui-root';
    this.injectStyles();
    this.buildLayout();
    this.buildCornerStudioButton();
    this.buildStudioModal();

    document.body.appendChild(this.root);
    document.body.appendChild(this.studioCornerBtn);
    document.body.appendChild(this.studioModal);
    this.onMenuVisibility?.(true, this.previewContainer, this.stats.handle);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'Tab') {
        e.preventDefault();
        if (this.isStudioOpen) {
          this.toggleStudioModal(false);
        } else {
          this.toggle();
        }
      }
    });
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
        border-left: 3px solid #ef4444;
        color: #fff;
      }

      .zv-play-btn {
        margin-top: auto;
        background: linear-gradient(90deg, #b91c1c, #ef4444);
        border: none;
        border-radius: 10px;
        padding: 13px;
        color: #fff;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 2px;
        cursor: pointer;
      }

      .zv-play-btn:hover {
        filter: brightness(1.12);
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

      #zavotage-studio-corner-btn {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 100;
        display: flex;
        align-items: center;
        gap: 8px;
        background: linear-gradient(135deg, #000000 0%, #D4AF37 100%);
        border: var(--zav-border);
        box-shadow: var(--zav-glow);
        color: var(--zav-bone);
        padding: 11px 16px;
        border-radius: var(--zav-radius-sm);
        font-family: var(--zav-font);
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0;
        cursor: pointer;
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }

      #zavotage-studio-corner-btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 0 30px rgba(212, 175, 55, 0.65);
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
      .zv-creator-viewport { min-width:0; min-height:0; display:grid; grid-template-rows:38px minmax(0,1fr) 54px; background:#050505; }
      .zv-creator-toolbar { display:flex; justify-content:space-between; align-items:center; padding:0 10px; border-bottom:1px solid rgba(212,175,55,.15); color:var(--zav-bone-dim); font-size:9px; }.zv-creator-toolbar button{width:28px;height:28px;margin-left:4px;border:1px solid rgba(212,175,55,.3);background:#111;color:var(--zav-gold)}
      .zv-creator-preview { position:relative; overflow:hidden; background:radial-gradient(circle at 50% 55%,rgba(212,175,55,.10),transparent 26%),#090909; }
      .zv-creator-grid-floor { position:absolute; left:-20%; right:-20%; bottom:-28%; height:72%; transform:perspective(420px) rotateX(58deg); background-image:linear-gradient(rgba(212,175,55,.14) 1px,transparent 1px),linear-gradient(90deg,rgba(212,175,55,.14) 1px,transparent 1px); background-size:34px 34px; }
      .zv-creator-object { position:absolute; left:50%; top:48%; transform:translate(-50%,-50%); width:110px;height:110px;border:1px solid var(--zav-gold);border-radius:50%;display:grid;place-items:center;font-size:52px;color:var(--zav-gold-light);box-shadow:0 0 42px rgba(212,175,55,.18); }
      .zv-creator-axis { position:absolute; left:22px; bottom:20px; width:70px; height:70px; }.zv-creator-axis i{position:absolute;font-style:normal;font-size:10px}.axis-x{color:#D4AF37;left:52px;bottom:10px}.axis-y{color:#F5F0E6;left:12px;top:0}.axis-z{color:#C9C2B4;right:4px;bottom:28px}
      .zv-creator-import { display:grid;grid-template-columns:180px 1fr;gap:8px;align-items:center;padding:8px;border-top:1px solid rgba(212,175,55,.15); }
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
      .zv-shop-modal,.zv-gift-modal { position:fixed; inset:0; z-index:120; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,.75); }.zv-shop-modal-box,.zv-gift-modal-box { width:min(480px,92vw); background:#0a0a0a; border:1px solid #D4AF37; border-radius:14px; padding:18px; }.zv-cart-drawer { position:fixed; right:0; top:0; bottom:0; z-index:130; width:min(380px,92vw); background:#0a0a0a; border-left:1px solid #D4AF37; padding:16px; overflow-y:auto; }.zv-cart-row { display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid rgba(212,175,55,.25); padding:10px 0; }

      .zv-footer {
        display: flex;
        justify-content: space-between;
        font-size: 10px;
        color: #9ca3af;
        letter-spacing: 1px;
      }
    `;
    document.head.appendChild(style);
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
          <div class="zv-pill-val">${this.stats.szave.toLocaleString()}</div>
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
          </div>
          <span class="zv-level-tag">NIVEL ${this.stats.level}</span>
        </div>
      </div>
    `;

    const main = document.createElement('div');
    main.className = 'zv-main';

    const sidebar = document.createElement('div');
    sidebar.className = 'zv-sidebar';
    sidebar.innerHTML = `<div class="zv-sidebar-title">MENÚ PRINCIPAL</div>`;

    const tabs = ['SERVIDORES', 'MI PERFIL', 'TIENDA', 'CREWS', 'RECOMPENSAS', 'PASES'];
    tabs.forEach((tab) => {
      const btn = document.createElement('button');
      btn.className = `zv-nav-btn ${tab === this.activeTab ? 'active' : ''}`;
      btn.textContent = tab;
      btn.addEventListener('click', () => {
        // PASES es pantalla completa con transición a negro — NO cambia el centro, NO destruye nada.
        // El menú queda detrás, al cerrar Pases vuelves al tab donde estabas.
        if (tab === 'PASES') {
          this.setPlayerActionActive('');
          this.openPasesOverlay();
          return;
        }
        this.activeTab = tab;
        this.setPlayerActionActive('');
        sidebar.querySelectorAll('.zv-nav-btn').forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
        this.renderCenterContent();
      });
      sidebar.appendChild(btn);
    });

    const playBtn = document.createElement('button');
    playBtn.className = 'zv-play-btn';
    playBtn.textContent = '▶ ENTRAR AL MUNDO';
    playBtn.addEventListener('click', () => this.close());
    sidebar.appendChild(playBtn);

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
          <button type="button" class="zv-player-action" data-player-action="reserved" aria-label="Espacio reservado para una función futura" title="Reservado" disabled></button>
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
    rightCol.querySelector('[data-player-action="wardrobe"]')?.addEventListener('click', () => {
      this.setPlayerActionActive('wardrobe');
      this.activeTab = 'MI PERFIL';
      this.miPerfilTab = 'VESTUARIO';
      this.activateSidebarTab('MI PERFIL');
      this.renderCenterContent();
    });
    rightCol.querySelector('[data-player-action="inventory"]')?.addEventListener('click', () => {
      this.inventoryReturnTab = this.activeTab === 'INVENTARIO' ? this.inventoryReturnTab : this.activeTab;
      this.activeTab = 'INVENTARIO';
      this.setPlayerActionActive('inventory');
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
      <span>LIMITED EDITIONS (3 - 1000 SUPPLY)</span>
    `;

    this.root.appendChild(topbar);
    this.root.appendChild(main);
    this.root.appendChild(footer);
  }

  private buildCornerStudioButton(): void {
    this.studioCornerBtn = document.createElement('button');
    this.studioCornerBtn.id = 'zavotage-studio-corner-btn';
    this.studioCornerBtn.type = 'button';
    this.studioCornerBtn.innerHTML = `<span>⚡ ZAVOTAGE STUDIO</span>`;
    this.studioCornerBtn.addEventListener('click', () => {
      this.toggleStudioModal(true);
    });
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

  private renderCenterContent(): void {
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
          <div class="zv-pill-val">${this.stats.szave.toLocaleString()}</div>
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
          <div style="font-size:11px;color:#9ca3af;">${inventory.length} artículos de edición limitada</div>
        </div>
        <button type="button" class="zv-btn-ghost" id="zv-inventory-back">VOLVER</button>
      </div>
      <div class="zv-studio-inventory" id="zv-player-inventory-list"></div>
    `;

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
      onRerender: (tab) => {
        this.miPerfilTab = tab;
        this.renderMiPerfilPanel();
      },
    });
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
        <div class="zv-shop-header"><div style="font-size:16px;font-weight:900;">TIENDA LIMITED EDITION</div><div style="font-size:10px;color:var(--zav-bone-dim);">ESPACIOS, CASAS, HOTELES Y MUEBLES ÚNICOS</div></div>
        <div class="zv-shop-searchrow"><input class="zv-input" id="zv-shop-search" placeholder="Buscar en catálogo completo..." value="${this.shopQuery}" /><button class="zv-btn-gold" id="zv-shop-search-btn">🔍</button></div>
        <div class="zv-shop-chips" id="zv-shop-chips"></div>
        <div class="zv-shop-controls"><div class="zv-shop-genders" id="zv-shop-genders"></div><select class="zv-select" id="zv-shop-order"><option>Más vendidos</option><option>Nuevos</option><option>Precio menor-mayor</option><option>Precio mayor-menor</option><option>Serie más escasa</option></select></div>
        <div id="zv-shop-count" style="margin-top:8px;font-size:10px;color:var(--zav-bone-dim);"></div>
        <div class="zv-shop-grid" id="zv-shop-grid"></div>
      </div>`;

    const categories = ['Todos', 'Ropa', 'Swimwear', 'Zapatos', 'Bolsos', 'Accesorios', 'Joyas', 'Muebles', 'Salas', 'Efectos LED'];
    const chips = this.centerContainer.querySelector('#zv-shop-chips') as HTMLDivElement;
    categories.forEach((category) => { const button = document.createElement('button'); button.className = `zv-shop-chip ${this.shopCategory === category ? 'active' : ''}`; button.textContent = category; button.onclick = () => { this.shopCategory = category; this.renderLimitedShopTab(); }; chips.appendChild(button); });

    const genders = this.centerContainer.querySelector('#zv-shop-genders') as HTMLDivElement;
    ['', 'MUJER', 'HOMBRE', 'UNISEX'].forEach((gender) => { const button = document.createElement('button'); button.className = `zv-shop-chip ${this.shopGender === gender ? 'active' : ''}`; button.textContent = gender === '' ? 'Todos' : gender === 'MUJER' ? '♀ Mujer' : gender === 'HOMBRE' ? '♂ Hombre' : 'Unisex'; button.onclick = () => { this.shopGender = gender as '' | 'HOMBRE' | 'MUJER' | 'UNISEX'; this.renderLimitedShopTab(); }; genders.appendChild(button); });

    const search = this.centerContainer.querySelector('#zv-shop-search') as HTMLInputElement;
    const applySearch = () => { this.shopQuery = search.value; this.renderLimitedShopTab(); };
    search.oninput = applySearch;
    this.centerContainer.querySelector('#zv-shop-search-btn')?.addEventListener('click', applySearch);
    const order = this.centerContainer.querySelector('#zv-shop-order') as HTMLSelectElement; order.value = this.shopOrder; order.onchange = () => { this.shopOrder = order.value; this.renderLimitedShopTab(); };

    const sortBy = this.shopOrder === 'Precio menor-mayor' ? 'precio-menor-mayor'
      : this.shopOrder === 'Precio mayor-menor' ? 'precio-mayor-menor'
        : this.shopOrder === 'Nuevos' ? 'nuevos'
          : this.shopOrder === 'Serie más escasa' ? 'serie-mas-escasa'
            : 'mas-vendidos';
    let items = filterStoreItems(this.studio.getStoreItems(), {
      query: this.shopQuery,
      category: this.shopCategory as 'Todos' | Category,
      gender: this.shopGender === '' ? 'Todos' : this.shopGender,
      sortBy,
    });

    const grid = this.centerContainer.querySelector('#zv-shop-grid') as HTMLDivElement;
    const count = this.centerContainer.querySelector('#zv-shop-count') as HTMLDivElement;
    count.textContent = `Mostrando ${items.length} de ${this.studio.getStoreItems().length} piezas`;
    if (!items.length) { count.textContent = `Sin resultados para "${this.shopQuery || this.shopCategory}". Limpia filtros.`; return; }
    items.forEach((item) => {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = this.renderProductCard(item);
      const card = wrapper.firstElementChild as HTMLElement;
      card.querySelector('[data-favorite]')?.addEventListener('click', (event) => { event.stopPropagation(); this.studio.toggleFavorite(item.id); this.renderLimitedShopTab(); });
      card.querySelector('[data-add]')?.addEventListener('click', (event) => { event.stopPropagation(); this.studio.addToCart(item.id, 1); this.showShopToast('+1 al carrito'); this.renderCartDrawer(); });
      card.querySelector('[data-buy]')?.addEventListener('click', (event) => { event.stopPropagation(); this.buyNowItem(item.id); });
      card.querySelector('[data-gift]')?.addEventListener('click', (event) => { event.stopPropagation(); this.openGiftModal(item.id); });
      card.addEventListener('click', () => this.openProductDetail(item.id));
      grid.appendChild(card);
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

  private renderStudioModalContent(): void {
    const blueprints = this.studio.getBlueprints();
    const inventory = this.studio.getInventory();

    this.studioModal.innerHTML = `
      <div class="zv-studio-box zv-studio-workspace">
        <header class="zv-studio-header">
          <div>
            <div class="zv-studio-title">⚡ ZAVOTAGE STUDIO · CREATOR ENGINE</div>
            <div class="zv-studio-subtitle">PUBLICA MODELOS .GLB COMO LIMITED EDITION (3 A 1000 UNIDADES) Y CONSTRUYE TU SERVIDOR</div>
          </div>
          <button type="button" class="zv-btn-ghost" id="zv-close-studio">X CERRAR</button>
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
            <div class="zv-creator-toolbar"><span>VISTA · PERSPECTIVA</span><div><button type="button">X</button><button type="button">Y</button><button type="button">Z</button></div></div>
            <div class="zv-creator-preview"><div class="zv-creator-grid-floor"></div><div class="zv-creator-object">✦</div><div class="zv-creator-axis"><i class="axis-y">Y</i><i class="axis-x">X</i><i class="axis-z">Z</i></div></div>
            <div class="zv-creator-import">
              <input class="zv-input" id="st-asset-file" type="file" accept=".glb,.gltf" />
              <input class="zv-input" id="st-asset-url" type="text" value="/models/mapa_01.glb" placeholder="/models/mapa_01.glb" />
            </div>
          </section>

          <aside class="zv-creator-inspector">
            <div class="zv-creator-label">PROPIEDADES DEL ACTIVO</div>
            <label>Nombre<input class="zv-input" id="st-asset-name" type="text" placeholder="Ej. Hotel Costa" /></label>
            <label>Tipo<select class="zv-select" id="st-asset-type"><option>SALA</option><option>PRENDA</option><option>MUEBLE</option><option>AVATAR</option><option>ACCESORIO</option><option>EFECTO LED</option></select></label>
            <label>Categoría<select class="zv-select" id="st-asset-category"><option>Salas</option><option>Ropa</option><option>Camisas</option><option>Pantalones</option><option>Vestidos</option><option>Faldas</option><option>Swimwear</option><option>Zapatos</option><option>Bolsos</option><option>Accesorios</option><option>Sombreros</option><option>Gafas</option><option>Joyas</option><option>Peinados</option><option>Skins</option><option>Muebles</option><option>Decoración</option><option>Efectos LED</option></select></label>
            <label>Género<select class="zv-select" id="st-asset-gender"><option>UNISEX</option><option>HOMBRE</option><option>MUJER</option></select></label>
            <div class="zv-creator-transform"><div>TRANSFORM</div><label>X<input id="st-pos-x" type="number" value="0" /></label><label>Y<input id="st-pos-y" type="number" value="0" /></label><label>Z<input id="st-pos-z" type="number" value="0" /></label><label>ESCALA<input id="st-scale" type="number" min="0.1" max="20" step="0.1" value="1" /></label></div>
            <label>Supply<input class="zv-input" id="st-asset-supply" type="number" min="3" max="1000" value="25" /></label>
            <label>Precio $ZAVE<input class="zv-input" id="st-asset-zave" type="number" min="0" value="250" /></label>
            <div class="zv-studio-form-error" id="st-publish-error"></div>
            <button type="button" class="zv-btn-gold" id="st-publish-btn">PUBLICAR A TIENDA</button>
            <button type="button" class="zv-btn-ghost" id="st-server-publish">Publicar Servidor</button>
          </aside>

          <section class="zv-creator-assets">
            <div class="zv-creator-assets-head"><b>INVENTARIO LIMITED EDITION (${inventory.length})</b><span>ZAVOTAGE LOBBY CENTRAL</span></div>
            <div class="zv-studio-inventory" id="st-inv-list"></div>
          </section>
        </main>

        <footer class="zv-creator-footer"><span>ZAVOTAGE CREATOR ENGINE</span><span>Piezas ${blueprints.length} · Vendidas ${this.studio.getSalesCount()} · Regaladas ${this.studio.getGiftedCount()} · $ZAVE ${this.studio.getSalesCount() * 250}</span></footer>
        <div id="st-toast-slot"></div>
      </div>
    `;

    this.studioModal.querySelector('#zv-close-studio')?.addEventListener('click', () => this.closeStudio());

    this.studioModal.querySelector('#st-asset-file')?.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.glb')) {
        const errorSlot = this.studioModal.querySelector('#st-publish-error') as HTMLDivElement;
        errorSlot.textContent = 'Selecciona un archivo terminado en .glb.';
        return;
      }
      const url = URL.createObjectURL(file);
      const urlInput = this.studioModal.querySelector('#st-asset-url') as HTMLInputElement;
      urlInput.value = url;
      const nameInput = this.studioModal.querySelector('#st-asset-name') as HTMLInputElement;
      if (!nameInput.value.trim()) nameInput.value = file.name.replace(/\.glb$/i, '').replace(/[-_]/g, ' ');
    });

    this.studioModal.querySelectorAll('[data-category]').forEach((button) => {
      button.addEventListener('click', () => {
        this.studioModal.querySelectorAll('[data-category]').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        const category = button.getAttribute('data-category');
        const categorySelect = this.studioModal.querySelector('#st-asset-category') as HTMLSelectElement;
        const typeSelect = this.studioModal.querySelector('#st-asset-type') as HTMLSelectElement;
        if (category === 'Ropa' || category === 'Swimwear') typeSelect.value = 'PRENDA';
        if (category === 'Muebles') typeSelect.value = 'MUEBLE';
        if (category === 'Salas') typeSelect.value = 'SALA';
        if (category === 'Accesorios') typeSelect.value = 'ACCESORIO';
        if (category === 'Efectos LED') typeSelect.value = 'EFECTO LED';
        if (category && category !== 'Todos' && category !== 'Avatares') {
          const option = Array.from(categorySelect.options).find((item) => item.value === category);
          if (option) categorySelect.value = category;
        }
      });
    });

    const showToast = (message: string): void => {
      const slot = this.studioModal.querySelector('#st-toast-slot') as HTMLDivElement;
      slot.innerHTML = `<div class="zv-studio-toast">${message}</div>`;
      window.setTimeout(() => { slot.innerHTML = ''; }, 3000);
    };

    this.studioModal.querySelector('#st-publish-btn')?.addEventListener('click', () => {
      const publishBtn = this.studioModal.querySelector('#st-publish-btn') as HTMLButtonElement;
      const errorSlot = this.studioModal.querySelector('#st-publish-error') as HTMLDivElement;
      const name = (this.studioModal.querySelector('#st-asset-name') as HTMLInputElement).value.trim();
      const type = (this.studioModal.querySelector('#st-asset-type') as HTMLSelectElement).value as 'SALA' | 'PRENDA' | 'MUEBLE' | 'AVATAR' | 'ACCESORIO' | 'EFECTO LED';
      const glbUrl = (this.studioModal.querySelector('#st-asset-url') as HTMLInputElement).value.trim();
      const supply = parseInt((this.studioModal.querySelector('#st-asset-supply') as HTMLInputElement).value, 10);
      const priceZAVE = parseInt((this.studioModal.querySelector('#st-asset-zave') as HTMLInputElement).value, 10) || 0;
      const gender = (this.studioModal.querySelector('#st-asset-gender') as HTMLSelectElement).value as 'HOMBRE' | 'MUJER' | 'UNISEX';
      const category = (this.studioModal.querySelector('#st-asset-category') as HTMLSelectElement).value as Category;

      const publishInput = { name, type, glbUrl, supply, priceZAVE, gender, category };
      const validationError = validatePublish(publishInput);
      if (validationError) { errorSlot.textContent = validationError; return; }

      errorSlot.textContent = '';
      publishBtn.textContent = 'Procesando...';
      publishBtn.disabled = true;
      window.setTimeout(() => {
        try {
          const item = createStudioItem(publishInput, `studio_${Date.now()}`);
          this.studio.publish(publishInput);
          showToast(`Publicado ${formatSerial(item)} en ZAVOTAGE LOBBY CENTRAL`);
          if (this.activeTab === 'TIENDA') this.renderLimitedShopTab();
          this.renderStudioModalContent();
        } catch (error) {
          publishBtn.textContent = 'PUBLICAR';
          publishBtn.disabled = false;
          errorSlot.textContent = error instanceof Error ? error.message : 'No se pudo publicar.';
        }
      }, 800);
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
}