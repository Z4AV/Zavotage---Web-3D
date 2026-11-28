// src/ui/ZavotagePasesPanel.ts — v2 MINIMALISTA / FORTNITE + ZAVOTAGE
// FIX v2:
// 1. BUG "Ver recompensas": antes hacía document.querySelector('.track').scrollIntoView() — pero el scroll real
//    está en .pases-full (overlay), no en el documento. Por eso no se movía nada. Ahora hace scroll del overlay
//    al track + resalta el track + filtra por pase. Sí funciona.
// 2. MINIMALISMO: quitado ~60% de texto. Sin taglines largos, sin listas, sin leyenda, sin footer con tip.
//    Solo: nombre, precio, 1 desbloqueo, botón.
// 3. NOMBRES COMERCIALES: Gratis / Premium / Gold / VIP (antes: Gratis / Zavotage / Oro / Leyenda).
// 4. CADA PASE HACE ALGO DIFERENTE. VIP = llave de Zavotage Studio: sin VIP no puedes crear/importar productos.
// 5. ANIMACIÓN: después de la apertura a negro, las 4 tarjetas entran en cascada, una tras otra.

export type PassTier = 'FREE' | 'PREMIUM' | 'GOLD' | 'VIP';
export type PassCurrency = 'ZAVE' | 'CASH' | 'ORO';

export interface PassPlayer {
    name: string; handle: string; level: number; xp: number; xpGoal: number;
    zave: number; cash: number; gold: number; job: string;
    currentPassId?: string; passLevel: number; passXp: number; passXpGoal: number; stars: number;
}

export interface PassReward {
    id: string; level: number; title: string; desc: string;
    kind: 'PRENDA' | 'EFECTO LED' | 'SALA' | 'MUEBLE' | 'AVATAR' | 'MONEDA' | 'XP' | 'EMOTE';
    emoji: string; isPremium: boolean; claimed: boolean; isLocked: boolean; value?: string;
    // A qué pase pertenece esta recompensa en el track. Ver recompensas filtra por esto.
    passId: 'free' | 'premium' | 'gold' | 'vip';
}

export interface ZavotagePass {
    id: string; name: string; tier: PassTier;
    unlock: string; // UNA sola línea, lo que te desbloquea — minimalismo
    price: number; currency: PassCurrency; priceCash?: number;
    colorA: string; colorB: string; accent: string;
    isActive: boolean; isBest?: boolean;
    endsIn: string; season: string; emoji: string;
    // Permisos por pase — esto es lo que hace que cada pase sea DIFERENTE en el futuro del juego
    perks: { canUseStudio: boolean; canCreateServers: boolean; xpBoost: number; canSellInStore: boolean };
}

export const DEMO_PLAYER: PassPlayer = {
    name: 'AV', handle: '@AV', level: 14, xp: 6397, xpGoal: 14000,
    zave: 9791325, cash: 16310000, gold: 182000, job: 'DESEMPLEADO',
    currentPassId: 'free', passLevel: 12, passXp: 640, passXpGoal: 1000, stars: 4,
};

export const DEMO_PASES: ZavotagePass[] = [
    { id: 'free', name: 'GRATIS', tier: 'FREE', unlock: 'Jugar + track gratis', price: 0, currency: 'ZAVE', colorA: '#111111', colorB: '#1A1A1A', accent: '#9CA3AF', isActive: true, endsIn: '12 días', season: 'TEMPORADA 1 — ISLA', emoji: '🎮', perks: { canUseStudio: false, canCreateServers: false, xpBoost: 0, canSellInStore: false } },
    { id: 'premium', name: 'PREMIUM', tier: 'PREMIUM', unlock: '+25% XP + track premium', price: 950, currency: 'ZAVE', priceCash: 149, colorA: '#1E242B', colorB: '#64748B', accent: '#CBD5E1', isActive: false, isBest: true, endsIn: '12 días', season: 'TEMPORADA 1 — ISLA', emoji: '🥈', perks: { canUseStudio: false, canCreateServers: true, xpBoost: 25, canSellInStore: false } },
    { id: 'gold', name: 'GOLD', tier: 'GOLD', unlock: '+50% XP + salas + LED', price: 1950, currency: 'ZAVE', priceCash: 299, colorA: '#1A1200', colorB: '#FFD700', accent: '#FFD700', isActive: false, endsIn: '12 días', season: 'TEMPORADA 1 — ISLA', emoji: '🏆', perks: { canUseStudio: false, canCreateServers: true, xpBoost: 50, canSellInStore: false } },
    { id: 'vip', name: 'VIP', tier: 'VIP', unlock: '🔓 DESBLOQUEA ZAVOTAGE STUDIO', price: 4900, currency: 'ZAVE', priceCash: 749, colorA: '#123524', colorB: '#D4AF37', accent: '#F5F0E6', isActive: false, endsIn: '12 días', season: 'TEMPORADA 1 — ISLA', emoji: '🦎', perks: { canUseStudio: true, canCreateServers: true, xpBoost: 100, canSellInStore: true } },
];

export const DEMO_REWARDS: PassReward[] = [
    { id: 'r1', level: 1, title: 'Camisa Lino', desc: '', kind: 'PRENDA', emoji: '👔', isPremium: false, claimed: true, isLocked: false, value: 'Limited', passId: 'free' },
    { id: 'r2', level: 2, title: '+500 $ZAVE', desc: '', kind: 'MONEDA', emoji: '💰', isPremium: false, claimed: true, isLocked: false, value: '+500', passId: 'free' },
    { id: 'r3', level: 3, title: 'LED Dorado', desc: '', kind: 'EFECTO LED', emoji: '✨', isPremium: true, claimed: false, isLocked: false, value: 'LED', passId: 'premium' },
    { id: 'r4', level: 4, title: 'Sala Isla Mini', desc: '', kind: 'SALA', emoji: '🏝️', isPremium: true, claimed: false, isLocked: false, value: 'Sala', passId: 'premium' },
    { id: 'r5', level: 5, title: 'Emote Iguana', desc: '', kind: 'EMOTE', emoji: '🦎', isPremium: true, claimed: false, isLocked: false, value: 'Emote', passId: 'premium' },
    { id: 'r6', level: 6, title: '+1.000 $ZAVE', desc: '', kind: 'MONEDA', emoji: '💰', isPremium: false, claimed: false, isLocked: false, value: '+1.000', passId: 'free' },
    { id: 'r7', level: 7, title: 'Short Swim', desc: '', kind: 'PRENDA', emoji: '🩳', isPremium: true, claimed: false, isLocked: false, value: 'Limited', passId: 'gold' },
    { id: 'r8', level: 8, title: 'Avatar Dorado', desc: '', kind: 'AVATAR', emoji: '👤', isPremium: true, claimed: false, isLocked: true, value: 'Avatar', passId: 'gold' },
    { id: 'r9', level: 9, title: 'Trono Oro', desc: '', kind: 'MUEBLE', emoji: '👑', isPremium: true, claimed: false, isLocked: true, value: 'Mueble', passId: 'gold' },
    { id: 'r10', level: 10, title: '+2.000 XP', desc: '', kind: 'XP', emoji: '⭐', isPremium: false, claimed: false, isLocked: true, value: '+2.000 XP', passId: 'free' },
    { id: 'r11', level: 11, title: 'Bikini Verde', desc: '', kind: 'PRENDA', emoji: '👙', isPremium: true, claimed: false, isLocked: true, value: 'Limited', passId: 'vip' },
    { id: 'r12', level: 12, title: 'Cofre VIP', desc: '', kind: 'MONEDA', emoji: '🎁', isPremium: true, claimed: false, isLocked: true, value: 'Cofre', passId: 'vip' },
];

// ================= LLAVE DEL STUDIO — REGLA DEL JUEGO =================
// Sin VIP, NO puedes crear / importar productos en Zavotage Studio.
// Gratis / Premium / Gold pueden JUGAR, pero NO pueden crear productos ni vender en Tienda.
// VIP sí: crear + importar + publicar + vender.
export function canUseStudio(passId?: string): boolean {
    return DEMO_PASES.find(p => p.id === passId)?.perks.canUseStudio ?? false;
}
export function studioLockMessage(): string {
    return 'Zavotage Studio está bloqueado. Compra el Pase VIP para crear e importar productos.';
}
export function getPassById(id?: string): ZavotagePass { return DEMO_PASES.find(p => p.id === id) ?? DEMO_PASES[0]; }

// ================= BACKEND =================
export interface PassDTO { player: PassPlayer; pases: ZavotagePass[]; rewards: PassReward[]; }
export async function loadPasesFromApi(): Promise<PassDTO> {
    return Promise.resolve({ player: DEMO_PLAYER, pases: DEMO_PASES, rewards: DEMO_REWARDS });
}
export async function buyPassToApi(passId: string): Promise<boolean> {
    console.log('[ZAVOTAGE] buyPassToApi ->', passId);
    // Guarda el pase activo global para que el Menú pueda bloquear el Studio sin VIP
    (window as unknown as { __zavPassId?: string }).__zavPassId = passId;
    return true;
}
export async function claimRewardToApi(rewardId: string): Promise<boolean> {
    console.log('[ZAVOTAGE] claimRewardToApi ->', rewardId);
    return true;
}

// ================= RENDER — MINIMALISTA =================
const fmt = (n: number) => n.toLocaleString('en-US');

export function renderPasesPanel(player: PassPlayer = DEMO_PLAYER, pases: ZavotagePass[] = DEMO_PASES, rewards: PassReward[] = DEMO_REWARDS, activeFilter: string = 'all'): string {
    const active = getPassById(player.currentPassId);
    const pct = Math.min(100, Math.round((player.passXp / player.passXpGoal) * 100));
    const filtered = activeFilter === 'all' ? rewards : rewards.filter(r => r.passId === activeFilter);
    const shownPass = activeFilter === 'all' ? null : getPassById(activeFilter);
    return `
  <div class="pases-aaa v2">
    <header class="pases-top">
      <div><div class="season-pill">${active.season} · ${active.endsIn}</div><h1>PASES</h1></div>
      <div class="pases-player"><div class="pases-avatar">AV</div><div><b>${player.name} · NIVEL ${player.level}</b><span>PASE ${active.name} · NIVEL ${player.passLevel} · ${player.stars} ⭐</span><div class="pass-bar"><i style="width:${pct}%"></i></div></div><button class="btn-close-pases" data-action="close-pases">✕</button></div>
    </header>

    <section class="pases-grid">
      ${pases.map((p, i) => `
      <article class="pass-card pass-${p.id} ${p.isActive ? 'is-active' : ''} ${p.isBest ? 'is-best' : ''}" style="--pa:${p.colorA};--pb:${p.colorB};--acc:${p.accent};animation-delay:${0.15 + i * 0.12}s">
        ${p.isBest ? '<div class="best-tag">⭐ MÁS POPULAR</div>' : ''}${p.id === 'vip' ? '<div class="vip-tag">🔓 LLAVE STUDIO</div>' : ''}${p.isActive ? '<div class="active-tag">✅ TU PASE</div>' : ''}
        <div class="pass-emoji">${p.emoji}</div><h2>${p.name}</h2>
        <div class="pass-unlock">${p.unlock}</div>
        <div class="pass-price">${p.price === 0 ? '<b>GRATIS</b>' : `<b>${fmt(p.price)} $ZAVE</b>`}</div>
        ${p.isActive ? `<button class="btn-gold" disabled>✅ ACTIVO</button>` : `<button class="btn-gold" data-buy="${p.id}">COMPRAR →</button>`}
        <button class="btn-ghost" data-view-pass="${p.id}">Ver recompensas ↓</button>
      </article>`).join('')}
    </section>

    ${!canUseStudio(player.currentPassId) ? `<div class="studio-lock">🔒 Zavotage Studio bloqueado — Compra <b>VIP</b> para crear e importar productos. <button data-buy="vip">Comprar VIP →</button></div>` : `<div class="studio-unlocked">✅ Studio desbloqueado — Puedes crear e importar productos.</div>`}

    <section class="track-head" id="trackHead"><div><b>RECOMPENSAS ${shownPass ? `— ${shownPass.name}` : ''}</b></div><div class="track-filters"><button class="chip ${activeFilter === 'all' ? 'on' : ''}" data-filter="all">Todas</button>${pases.map(p => `<button class="chip ${activeFilter === p.id ? 'on' : ''}" data-filter="${p.id}">${p.name}</button>`).join('')}</div></section>
    <section class="track" id="trackGrid">
      ${filtered.map(r => `
      <article class="reward-cell ${r.isPremium ? 'premium' : 'free'} ${r.claimed ? 'claimed' : ''} ${r.isLocked ? 'locked' : ''}">
        <div class="lvl">NIVEL ${r.level}</div><div class="r-emoji">${r.emoji}</div><b>${r.title}</b><div class="r-val">${r.value ?? ''}</div>
        ${r.claimed ? `<button class="btn-done" disabled>✅</button>` : r.isLocked ? `<button class="btn-locked" disabled>🔒</button>` : `<button class="btn-gold" data-claim="${r.id}">RECLAMAR</button>`}
      </article>`).join('')}
    </section>
  </div>`;
}

let pasesOverlay: HTMLElement | null = null;
let pasesState: { player: PassPlayer; pases: ZavotagePass[]; rewards: PassReward[]; filter: string } = { player: DEMO_PLAYER, pases: DEMO_PASES, rewards: DEMO_REWARDS, filter: 'all' };

function ensureOverlay(): HTMLElement {
    if (pasesOverlay) return pasesOverlay;
    const el = document.createElement('div');
    el.id = 'zav-pases-overlay';
    el.innerHTML = `<div class="pases-fade"></div><div class="pases-full"></div>`;
    document.body.appendChild(el);
    pasesOverlay = el;
    return el;
}

function renderIntoOverlay(): void {
    const full = pasesOverlay?.querySelector('.pases-full') as HTMLElement | null;
    if (!full || !pasesOverlay) return;
    full.innerHTML = renderPasesPanel(pasesState.player, pasesState.pases, pasesState.rewards, pasesState.filter);
    initPasesPanel(full);
}

export function openPasesPanel(player: PassPlayer = DEMO_PLAYER, pases: ZavotagePass[] = DEMO_PASES, rewards: PassReward[] = DEMO_REWARDS): void {
    pasesState = { player, pases, rewards, filter: 'all' };
    const overlay = ensureOverlay();
    const fade = overlay.querySelector('.pases-fade') as HTMLElement;
    overlay.classList.add('show');
    fade.classList.add('to-black');
    setTimeout(() => {
        renderIntoOverlay();
        (overlay.querySelector('.pases-full') as HTMLElement).scrollTop = 0;
        fade.classList.remove('to-black');
        fade.classList.add('from-black');
        setTimeout(() => fade.classList.remove('from-black'), 450);
    }, 420);
}

export function closePasesPanel(onClosed?: () => void): void {
    if (!pasesOverlay) { onClosed?.(); return; }
    const fade = pasesOverlay.querySelector('.pases-fade') as HTMLElement;
    fade.classList.add('to-black');
    setTimeout(() => { pasesOverlay!.classList.remove('show'); fade.classList.remove('to-black'); onClosed?.(); }, 420);
}

export function initPasesPanel(root: Document | HTMLElement = document): void {
    root.querySelectorAll('[data-action="close-pases"]').forEach(b => b.addEventListener('click', () => closePasesPanel()));
    root.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', async () => {
        const id = (b as HTMLElement).dataset.buy!;
        const ok = await buyPassToApi(id);
        if (!ok) { alert('Error al comprar.'); return; }
        // Actualiza estado local: marca el nuevo pase como activo, los demás no
        pasesState.pases = pasesState.pases.map(p => ({ ...p, isActive: p.id === id }));
        pasesState.player = { ...pasesState.player, currentPassId: id };
        renderIntoOverlay();
        // Baja al aviso de Studio para que veas si se desbloqueó
        const lock = (pasesOverlay?.querySelector('.studio-lock, .studio-unlocked') as HTMLElement | null);
        lock?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
    root.querySelectorAll('[data-claim]').forEach(b => b.addEventListener('click', async () => {
        const id = (b as HTMLElement).dataset.claim!;
        const ok = await claimRewardToApi(id);
        if (ok) { (b as HTMLButtonElement).textContent = '✅'; (b as HTMLButtonElement).disabled = true; }
    }));
    // FIX VER RECOMPENSAS: antes document.querySelector('.track').scrollIntoView() no movía nada porque el scroll
    // está en .pases-full. Ahora: 1) filtra por pase, 2) re-renderiza, 3) hace scroll del OVERLAY al track.
    root.querySelectorAll('[data-view-pass]').forEach(b => b.addEventListener('click', () => {
        const id = (b as HTMLElement).dataset.viewPass!;
        pasesState.filter = id;
        renderIntoOverlay();
        const full = pasesOverlay?.querySelector('.pases-full') as HTMLElement | null;
        const track = pasesOverlay?.querySelector('#trackHead') as HTMLElement | null;
        if (full && track) {
            full.scrollTo({ top: track.offsetTop - 20, behavior: 'smooth' });
            track.classList.remove('flash'); void track.offsetWidth; track.classList.add('flash');
        }
    }));
    root.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
        pasesState.filter = (b as HTMLElement).dataset.filter!;
        renderIntoOverlay();
    }));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePasesPanel(); }, { once: true });
}

export const PASES_CSS = `
#zav-pases-overlay{display:none;position:fixed;inset:0;z-index:9999}
#zav-pases-overlay.show{display:block}
.pases-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .42s ease;z-index:2}
.pases-fade.to-black{opacity:1;pointer-events:auto}
.pases-fade.from-black{opacity:0}
.pases-full{position:absolute;inset:0;overflow-y:auto;background:#070707;z-index:1}
.pases-aaa{min-height:100%;padding:22px 26px 28px;color:#F5F0E6;background:linear-gradient(180deg,#0A0A0A,#070707);animation:pasesIn .45s ease both}
@keyframes pasesIn{from{opacity:0;transform:scale(.98)}to{opacity:1;transform:none}}
.pases-top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center;padding-bottom:16px}
.season-pill{background:#D4AF37;color:#000;border-radius:999px;padding:6px 12px;font-weight:900;font-size:11px;letter-spacing:1px}
.pases-top h1{margin:10px 0 0;font-size:42px;letter-spacing:6px}
.pases-player{display:flex;gap:12px;align-items:center;background:#111;border:1px solid rgba(212,175,55,.4);border-radius:14px;padding:12px 14px;min-width:300px}
.pases-avatar{width:52px;height:52px;border-radius:50%;background:#000;border:2px solid #D4AF37;display:grid;place-items:center;font-weight:900;color:#D4AF37}
.pases-player b{display:block}.pases-player span{font-size:11px;color:#C9C2B4}
.pass-bar{height:6px;background:#2a2a2a;border-radius:999px;overflow:hidden;margin-top:6px}.pass-bar i{display:block;height:100%;background:linear-gradient(90deg,#B7791F,#F5D67A)}
.btn-close-pases{background:#000;color:#F5D67A;border:1px solid #D4AF37;border-radius:50%;width:34px;height:34px;cursor:pointer;font-weight:800}
.pases-grid{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:16px;margin:20px 0}
.pass-card{position:relative;background:linear-gradient(180deg,var(--pa),var(--pb));border:1px solid rgba(212,175,55,.35);border-radius:18px;padding:22px 20px;display:flex;flex-direction:column;gap:10px;overflow:hidden;opacity:0;animation:cardIn .6s cubic-bezier(.2,.9,.3,1.2) forwards}
@keyframes cardIn{from{opacity:0;transform:translateY(28px) scale(.94)}to{opacity:1;transform:none}}
.pass-card:hover{transform:translateY(-6px);box-shadow:0 18px 40px rgba(212,175,55,.30);border-color:var(--acc)}
.pass-card.is-best{border:2px solid #D4AF37}
.pass-card.is-active{outline:2px solid #22C55E;outline-offset:2px}
.pass-card.pass-premium{border:1px solid rgba(203,213,225,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 10px 26px rgba(0,0,0,.45)}
.pass-card.pass-premium:hover{box-shadow:0 16px 34px rgba(148,163,184,.22);border-color:#E2E8F0}
.pass-card.pass-premium .best-tag{background:linear-gradient(135deg,#94A3B8,#E2E8F0);color:#0F172A}
.pass-card.pass-premium .pass-unlock,.pass-card.pass-premium .pass-price b{color:#E2E8F0}
.pass-card.pass-premium .btn-gold{background:linear-gradient(135deg,#1E293B,#94A3B8);color:#F8FAFC;border-color:rgba(226,232,240,.55)}
.pass-card.pass-premium .btn-ghost{color:#E2E8F0;border-color:rgba(203,213,225,.45)}
.best-tag{position:absolute;top:0;left:0;right:0;background:#D4AF37;color:#000;text-align:center;font-size:11px;font-weight:900;padding:6px}
.vip-tag{position:absolute;top:0;left:0;right:0;background:#123524;color:#F5D67A;text-align:center;font-size:11px;font-weight:900;padding:6px;border-bottom:1px solid #D4AF37}
.active-tag{background:#22C55E;color:#000;border-radius:999px;padding:5px 10px;font-size:11px;font-weight:900;display:inline-block}
.pass-emoji{font-size:38px;margin-top:8px}.pass-card h2{margin:0;font-size:22px;letter-spacing:2px}
.pass-unlock{font-size:13px;color:#F5D67A;min-height:20px}
.pass-price b{font-size:20px;color:#F5D67A;display:block}
.btn-gold{background:linear-gradient(135deg,#000,#D4AF37);color:#F5D67A;border:1px solid #D4AF37;border-radius:10px;padding:11px 14px;font-weight:900;cursor:pointer;width:100%}
.btn-gold:disabled{opacity:.6}
.btn-ghost{background:transparent;color:#F5D67A;border:1px solid rgba(212,175,55,.6);border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;width:100%}
.studio-lock{background:#1a1200;border:1px solid #D4AF37;border-radius:12px;padding:12px 16px;font-size:13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.studio-lock button{background:#D4AF37;color:#000;border:0;border-radius:8px;padding:8px 12px;font-weight:900;cursor:pointer}
.studio-unlocked{background:#0a1a0a;border:1px solid #22C55E;border-radius:12px;padding:12px 16px;font-size:13px;color:#86EFAC}
.track-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:8px 0 12px;padding:10px 12px;border-radius:12px}
.track-head.flash{animation:flashTrack 1s ease}
@keyframes flashTrack{0%{background:rgba(212,175,55,.35)}100%{background:transparent}}
.track-head b{font-size:16px;letter-spacing:1px}
.track-filters{display:flex;gap:6px;flex-wrap:wrap}.chip{background:#111;color:#C9C2B4;border:1px solid rgba(212,175,55,.35);border-radius:999px;padding:7px 12px;cursor:pointer}.chip.on{background:#D4AF37;color:#000;font-weight:900}
.track{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}
.reward-cell{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px}
.reward-cell.premium{border-color:#D4AF37}.reward-cell.claimed{opacity:.7}.reward-cell.locked{opacity:.55}
.lvl{font-size:10px;letter-spacing:1px;color:#F5D67A}.r-emoji{font-size:28px}.reward-cell b{font-size:14px}.r-val{font-size:12px;color:#F5D67A;font-weight:800}
.btn-done{background:#222;color:#888;border:1px solid #333;border-radius:10px;padding:9px;width:100%}
.btn-locked{background:#1a1a1a;color:#888;border:1px solid #333;border-radius:10px;padding:9px;width:100%}
@media(max-width:1100px){.pases-grid{grid-template-columns:1fr 1fr}.track{grid-template-columns:repeat(3,1fr)}.pases-top h1{font-size:32px}}
@media(max-width:700px){.pases-grid{grid-template-columns:1fr}.track{grid-template-columns:1fr 1fr}.pases-player{min-width:0;width:100%}}
`;
