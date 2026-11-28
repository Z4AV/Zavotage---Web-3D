// src/ui/ZavotageCrewsPanel.ts — v2 TRIPLE AAA / BACKEND-READY
// ZAVOTAGE CREWS — EXPANSIÓN TOTAL
// COMPATIBLE: mantiene tu v1 (Crew, CrewPlayer, DEMO_*, renderCrewsPanel) sin romperla.
// NUEVO: Creador de Banderas/Flag, Tags, Rangos con permisos, Bóveda del Crew (NO dinero del jugador).
// REGLA: El dinero del JUGADOR vive arriba a la derecha (header). El dinero del CREW vive SOLO aquí, en Bóveda.
// BACKEND: todo lo que es dato tiene su DTO + endpoint comentado. Cuando conectes API, solo cambias
//          loadCrewsFromApi() / saveCrewToApi(), la UI no cambia.
// En ZavotageMenuUI.ts: import { renderCrewsPanel, CREWS_CSS, initCrewsPanel } from './ZavotageCrewsPanel';
// Centro: if (activeTab === 'CREWS') { center.innerHTML = renderCrewsPanel(); initCrewsPanel(); }

// ================= 1. TIPOS BASE — TUS MISMOS DE v1, SIN ROMPER =================
export interface CrewPlayer {
    name: string; handle: string; level: number; xp: number; xpGoal: number;
    zave: number; cash: number; gold: number; job: string;
    // NUEVO opcional: tu tag dentro del Crew + tu rango
    crewTag?: string; // ej: '[ZAV] AV'
    rankId?: CrewRankId;
}

export type CrewRankId = 'FUNDADOR' | 'LIDER' | 'OFICIAL' | 'VETERANO' | 'MIEMBRO' | 'RECLUTA';
export type CrewRank = {
    id: CrewRankId; label: string; color: string; order: number;
    perms: CrewPerms; // qué puede hacer este rango
};

export interface CrewPerms {
    canInvite: boolean; canKick: boolean; canChangeRank: boolean;
    canEditFlag: boolean; canEditCrew: boolean;
    canDeposit: boolean; // depositar a bóveda: casi todos
    canWithdraw: boolean; // retirar de bóveda: solo altos
    withdrawDailyLimit: number; // 0 = sin límite, -1 = prohibido
    canManageVault: boolean; // ver historial completo / ajustar límites
    canManageTags: boolean;
}

// Matriz de permisos — ESTA es la fuente de verdad. Backend debe validar lo mismo.
export const CREW_RANKS: CrewRank[] = [
    { id: 'FUNDADOR', label: 'Fundador', color: '#FFD700', order: 0, perms: { canInvite: true, canKick: true, canChangeRank: true, canEditFlag: true, canEditCrew: true, canDeposit: true, canWithdraw: true, withdrawDailyLimit: 0, canManageVault: true, canManageTags: true } },
    { id: 'LIDER', label: 'Líder', color: '#F5D67A', order: 1, perms: { canInvite: true, canKick: true, canChangeRank: true, canEditFlag: true, canEditCrew: true, canDeposit: true, canWithdraw: true, withdrawDailyLimit: 50000, canManageVault: true, canManageTags: true } },
    { id: 'OFICIAL', label: 'Oficial', color: '#C9A227', order: 2, perms: { canInvite: true, canKick: false, canChangeRank: false, canEditFlag: false, canEditCrew: false, canDeposit: true, canWithdraw: true, withdrawDailyLimit: 10000, canManageVault: false, canManageTags: true } },
    { id: 'VETERANO', label: 'Veterano', color: '#9CA3AF', order: 3, perms: { canInvite: true, canKick: false, canChangeRank: false, canEditFlag: false, canEditCrew: false, canDeposit: true, canWithdraw: true, withdrawDailyLimit: 2500, canManageVault: false, canManageTags: false } },
    { id: 'MIEMBRO', label: 'Miembro', color: '#6B7280', order: 4, perms: { canInvite: false, canKick: false, canChangeRank: false, canEditFlag: false, canEditCrew: false, canDeposit: true, canWithdraw: false, withdrawDailyLimit: -1, canManageVault: false, canManageTags: false } },
    { id: 'RECLUTA', label: 'Recluta', color: '#4B5563', order: 5, perms: { canInvite: false, canKick: false, canChangeRank: false, canEditFlag: false, canEditCrew: false, canDeposit: false, canWithdraw: false, withdrawDailyLimit: -1, canManageVault: false, canManageTags: false } },
];
export const rankOf = (id?: CrewRankId): CrewRank => CREW_RANKS.find(r => r.id === id) ?? CREW_RANKS[4];
export const canDo = (rankId: CrewRankId | undefined, key: keyof CrewPerms): boolean => !!rankOf(rankId).perms[key];

// ================= 2. BANDERA / FLAG — CREADOR =================
// La bandera se guarda como DATOS, no como imagen. Así backend la guarda en 1 fila y frontend la dibuja igual en todos lados.
// En futuro: flag.customPngUrl — cuando el jugador suba .png, se usa como capa superior (ver renderFlag()).
export type FlagLayout = 'VERTICAL' | 'HORIZONTAL' | 'DIAGONAL' | 'CRUZ' | 'SOL_CENTRO' | 'MITAD';
export type FlagSymbol = 'IGUANA' | 'SOL' | 'CORONA' | 'PALMERA' | 'ESTRELLA' | 'RAYO' | 'NINGUNO';
export interface CrewFlag {
    layout: FlagLayout;
    colorA: string; // fondo principal
    colorB: string; // franja / secundario
    colorC: string; // símbolo / borde
    symbol: FlagSymbol;
    symbolScale: number; // 0.5 - 1.4
    borderGold: boolean;
    motto: string; // max 24 chars, ej: 'DE MODESTO AL LUJO'
    // FUTURO .png — hoy null, mañana URL. NO rompe nada porque es opcional.
    customPngUrl?: string | null;
    customPngOpacity?: number; // 0-1
}
export const DEFAULT_FLAG: CrewFlag = { layout: 'VERTICAL', colorA: '#0A0A0A', colorB: '#D4AF37', colorC: '#F5F0E6', symbol: 'IGUANA', symbolScale: 1, borderGold: true, motto: 'DE MODESTO AL LUJO', customPngUrl: null, customPngOpacity: 0.9 };
export const FLAG_SYMBOLS: Record<FlagSymbol, string> = { IGUANA: '🦎', SOL: '☀️', CORONA: '👑', PALMERA: '🌴', ESTRELLA: '⭐', RAYO: '⚡', NINGUNO: '' };
export const FLAG_PRESETS: { name: string; flag: CrewFlag }[] = [
    { name: 'Zavotage Oro', flag: { ...DEFAULT_FLAG, layout: 'VERTICAL', colorA: '#0A0A0A', colorB: '#D4AF37', symbol: 'IGUANA' } },
    { name: 'Sol Nahuan', flag: { ...DEFAULT_FLAG, layout: 'SOL_CENTRO', colorA: '#123524', colorB: '#D4AF37', colorC: '#F5D67A', symbol: 'SOL', motto: 'HERENCIA QUE SE VISTE' } },
    { name: 'Costa', flag: { ...DEFAULT_FLAG, layout: 'HORIZONTAL', colorA: '#0E3B2E', colorB: '#F5F0E6', symbol: 'PALMERA', motto: 'COSTA GRILL' } },
    { name: 'Corona Negra', flag: { ...DEFAULT_FLAG, layout: 'CRUZ', colorA: '#000000', colorB: '#8C6A1A', symbol: 'CORONA' } },
];

// ================= 3. TAGS / ETIQUETAS DE JUGADOR =================
export interface CrewTagDef { id: string; label: string; color: string; icon: string; desc: string; }
export const CREW_TAGS: CrewTagDef[] = [
    { id: 'MVP', label: 'MVP', color: '#FFD700', icon: '🏆', desc: 'Mejor de la semana' },
    { id: 'TOP_DONADOR', label: 'Top Donador', color: '#22C55E', icon: '💰', desc: 'Más aportes a bóveda' },
    { id: 'CONSTRUCTOR', label: 'Constructor', color: '#38BDF8', icon: '🏗️', desc: 'Construye salas / mapas' },
    { id: 'FOTOGRAFO', label: 'Fotógrafo', color: '#F472B6', icon: '📸', desc: 'Contenido / fotos del Crew' },
    { id: 'RECLUTADOR', label: 'Reclutador', color: '#A78BFA', icon: '📣', desc: 'Trae miembros nuevos' },
    { id: 'VETERANO_TAG', label: 'Veterano', color: '#9CA3AF', icon: '🎖️', desc: 'Más de 90 días en el Crew' },
];

export interface CrewMember {
    userId: string; name: string; handle: string; rankId: CrewRankId;
    tagIds: string[]; // ej: ['MVP','CONSTRUCTOR']
    contributedZave: number; // total aportado a bóveda (para Top Donador)
    lastSeen: string; // 'En línea' | 'Hace 2h'
    isOnline: boolean;
    joinedAt: string;
}

// ================= 4. BÓVEDA DEL CREW — NO ES DINERO DEL JUGADOR =================
// Vault = dinero DEL CREW. Player.zave (arriba derecha) NUNCA se toca directo.
// Flujo: Jugador deposita -> su $ZAVE baja, vault.zave sube. Retiro: vault baja, jugador sube. Todo queda en historial.
export interface CrewVault {
    zave: number; cash: number; gold: number;
    dailyWithdrawn: number; // cuánto se ha retirado hoy (para límite por rango)
    lastResetDay: string; // '2026-11-27'
}
export interface CrewVaultTx {
    id: string; kind: 'DEPOSITO' | 'RETIRO'; currency: 'ZAVE' | 'CASH' | 'ORO';
    amount: number; by: string; byHandle: string; at: string; note: string;
}
export const DEFAULT_VAULT: CrewVault = { zave: 125000, cash: 40000, gold: 1200, dailyWithdrawn: 0, lastResetDay: '2026-11-27' };

// ================= 5. CREW COMPLETO (v1 + v2) =================
export interface Crew {
    id: string; name: string; tag: string; members: number; maxMembers: number;
    level: number; role: 'LÍDER' | 'MIEMBRO' | 'INVITADO' | ''; isMine: boolean; isLive: boolean;
    bonus: string; emoji: string;
    // NUEVO opcional — tu v1 sigue funcionando sin esto
    flag?: CrewFlag; vault?: CrewVault; txs?: CrewVaultTx[];
    membersList?: CrewMember[]; description?: string; isPublic?: boolean;
    myRankId?: CrewRankId;
    // NUEVO opcional iconos custom, no rompe nada
    icon?: string;
    iconId?: string;
    color?: string;
}

// ================= 6. DEMO DATA =================
// ================= ICONOS ZAVOTAGE — TUS ARCHIVOS, NO EMOJIS BÁSICOS =================
// Dónde van: public/icons/crews/iguana.svg (y los 11 demás). En Vercel public/ se sirve solo como /icons/crews/xxx.svg.
// Si el archivo no existe, se muestra emoji fallback, no se rompe.
export interface ZavotageIcon { id: string; name: string; file: string; fallback: string; }
export const ZAVOTAGE_ICONS: ZavotageIcon[] = [
    { id: 'iguana', name: 'Iguana ZAVOTAGE', file: '/icons/crews/iguana.svg', fallback: '🦎' },
    { id: 'sol', name: 'Sol Azteca', file: '/icons/crews/sol.svg', fallback: '☀️' },
    { id: 'corona', name: 'Corona Oro', file: '/icons/crews/corona.svg', fallback: '👑' },
    { id: 'diamante', name: 'Diamante $ZAVE', file: '/icons/crews/diamante.svg', fallback: '💎' },
    { id: 'fuego', name: 'Fuego Costa', file: '/icons/crews/fuego.svg', fallback: '🔥' },
    { id: 'palma', name: 'Palma Costa', file: '/icons/crews/palma.svg', fallback: '🌴' },
    { id: 'ola', name: 'Ola Ixtapa', file: '/icons/crews/ola.svg', fallback: '🌊' },
    { id: 'calavera', name: 'Calavera Oro', file: '/icons/crews/calavera.svg', fallback: '💀' },
    { id: 'estrella', name: 'Estrella VIP', file: '/icons/crews/estrella.svg', fallback: '⭐' },
    { id: 'espada', name: 'Espada ZAV', file: '/icons/crews/espada.svg', fallback: '⚔️' },
    { id: 'casa', name: 'Casa Penthouse', file: '/icons/crews/casa.svg', fallback: '🏠' },
    { id: 'tigre', name: 'Tigre Guerrero', file: '/icons/crews/tigre.svg', fallback: '🐯' },
];
export const CREW_COLORS = [
    { id: 'oro', name: 'Oro ZAVOTAGE', value: '#D4AF37' },
    { id: 'verde', name: 'Verde Selva', value: '#1E5A3A' },
    { id: 'negro', name: 'Negro Lujo', value: '#0A0A0A' },
    { id: 'rojo', name: 'Rojo Costa', value: '#8B1E1E' },
    { id: 'azul', name: 'Azul Ixtapa', value: '#1E3A5A' },
    { id: 'morado', name: 'Morado VIP', value: '#4A1E5A' },
];
export function crewIconHtml(c: Crew, size = 28): string {
    const found = ZAVOTAGE_ICONS.find(i => i.id === c.iconId) ?? ZAVOTAGE_ICONS.find(i => i.file === c.icon);
    const src = c.icon ?? found?.file;
    const fallback = found?.fallback ?? c.emoji;
    if (src) return `<img src="${src}" alt="${c.name}" class="crew-icon-img" style="width:${size}px;height:${size}px" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'" /><span class="crew-icon-fallback" style="display:none;font-size:${size}px">${fallback}</span>`;
    return `<span style="font-size:${size}px">${fallback}</span>`;
}

export const DEMO_PLAYER: CrewPlayer = { name: 'AV', handle: '@AV', level: 14, xp: 6397, xpGoal: 14000, zave: 9791325, cash: 16310000, gold: 182000, job: 'DESEMPLEADO', crewTag: '[ZAV] AV', rankId: 'FUNDADOR' };
export const DEMO_CREWS: Crew[] = [
    {
        id: 'c1', name: 'Zavotage Originals', tag: 'ZAV', members: 12, maxMembers: 20, level: 8, role: 'LÍDER', isMine: true, isLive: true, bonus: '+15% XP en Isla Ixtapa', emoji: '👑', icon: '/icons/crews/corona.svg', iconId: 'corona', color: '#D4AF37', description: 'Crew fundador de Zavotage. Construimos salas, mapas y ropa Limited.', isPublic: true, myRankId: 'FUNDADOR',
        flag: { ...DEFAULT_FLAG, motto: 'DE MODESTO AL LUJO' },
        vault: { ...DEFAULT_VAULT, zave: 125000, cash: 40000, gold: 1200 },
        txs: [
            { id: 't1', kind: 'DEPOSITO', currency: 'ZAVE', amount: 20000, by: 'AV', byHandle: '@AV', at: 'Hoy 14:02', note: 'Para evento Isla' },
            { id: 't2', kind: 'RETIRO', currency: 'ZAVE', amount: 5000, by: 'Nahu', byHandle: '@nahu', at: 'Ayer 21:10', note: 'Premio torneo' },
            { id: 't3', kind: 'DEPOSITO', currency: 'ORO', amount: 200, by: 'Costa', byHandle: '@costa', at: 'Ayer 18:44', note: 'Fondo sala' },
        ],
        membersList: [
            { userId: 'u1', name: 'AV', handle: '@AV', rankId: 'FUNDADOR', tagIds: ['MVP', 'CONSTRUCTOR'], contributedZave: 85000, lastSeen: 'En línea', isOnline: true, joinedAt: '2026-01-10' },
            { userId: 'u2', name: 'Nahu', handle: '@nahu', rankId: 'OFICIAL', tagIds: ['RECLUTADOR'], contributedZave: 32000, lastSeen: 'En línea', isOnline: true, joinedAt: '2026-02-02' },
            { userId: 'u3', name: 'Costa', handle: '@costa', rankId: 'VETERANO', tagIds: ['TOP_DONADOR'], contributedZave: 41000, lastSeen: 'Hace 2h', isOnline: false, joinedAt: '2026-03-15' },
            { userId: 'u4', name: 'Iguana', handle: '@iguana', rankId: 'MIEMBRO', tagIds: [], contributedZave: 5000, lastSeen: 'Hace 1d', isOnline: false, joinedAt: '2026-10-01' },
        ]
    },
    { id: 'c2', name: 'Nahuan Costa', tag: 'NAH', members: 34, maxMembers: 50, level: 12, role: 'MIEMBRO', isMine: false, isLive: true, bonus: '+10% $ZAVE en Swimwear', emoji: '🌴', icon: '/icons/crews/iguana.svg', iconId: 'iguana', color: '#1E5A3A', flag: { ...DEFAULT_FLAG, layout: 'SOL_CENTRO', colorA: '#123524', symbol: 'SOL', motto: 'HERENCIA QUE SE VISTE' }, vault: { zave: 98000, cash: 12000, gold: 400, dailyWithdrawn: 0, lastResetDay: '2026-11-27' }, txs: [], membersList: [], myRankId: 'MIEMBRO' },
    { id: 'c3', name: 'Costa Grill Zihua', tag: 'CGZ', members: 7, maxMembers: 15, level: 5, role: '', isMine: false, isLive: false, bonus: '+5% XP en Hotel Costa', emoji: '🔥', icon: '/icons/crews/fuego.svg', iconId: 'fuego', color: '#8B1E1E', flag: { ...DEFAULT_FLAG, layout: 'HORIZONTAL', colorA: '#0E3B2E', symbol: 'PALMERA', motto: 'COSTA GRILL' }, vault: { zave: 8000, cash: 3000, gold: 50, dailyWithdrawn: 0, lastResetDay: '2026-11-27' }, txs: [], membersList: [], myRankId: 'RECLUTA' },
];

// ================= 7. LÓGICA BÓVEDA — VALIDADA POR RANGO (backend debe repetirla) =================
export function canWithdrawNow(rankId: CrewRankId | undefined, vault: CrewVault, amount: number): { ok: boolean; reason: string } {
    const p = rankOf(rankId).perms;
    if (!p.canWithdraw) return { ok: false, reason: 'Tu rango no puede retirar de la bóveda.' };
    if (amount <= 0) return { ok: false, reason: 'Monto debe ser mayor a 0.' };
    if (amount > vault.zave) return { ok: false, reason: 'La bóveda no tiene suficiente $ZAVE.' };
    if (p.withdrawDailyLimit > 0 && vault.dailyWithdrawn + amount > p.withdrawDailyLimit) return { ok: false, reason: `Límite diario de tu rango: ${p.withdrawDailyLimit.toLocaleString()} $ZAVE. Ya retiraste ${vault.dailyWithdrawn.toLocaleString()} hoy.` };
    return { ok: true, reason: '' };
}
export function canDepositNow(rankId: CrewRankId | undefined): { ok: boolean; reason: string } {
    if (!rankOf(rankId).perms.canDeposit) return { ok: false, reason: 'Tu rango no puede depositar aún. Sube a Miembro.' };
    return { ok: true, reason: '' };
}

// ================= 8. BACKEND-READY — DTOs + API STUBS =================
// Cuando conectes backend, reemplaza el cuerpo de estas 3 funciones por fetch(). La UI NO cambia.
export interface CrewDTO { crew: Crew; members: CrewMember[]; vault: CrewVault; txs: CrewVaultTx[]; myRankId: CrewRankId; }
export async function loadCrewsFromApi(): Promise<Crew[]> {
    // TODO BACKEND: GET /api/crews -> Crew[]
    // return (await fetch('/api/crews').then(r => r.json())).crews;
    return Promise.resolve(DEMO_CREWS);
}
export async function saveCrewToApi(crew: Crew): Promise<boolean> {
    // TODO BACKEND: PUT /api/crews/:id { flag, name, description, isPublic } — solo FUNDADOR/LIDER
    // await fetch(`/api/crews/${crew.id}`, { method: 'PUT', body: JSON.stringify(crew) });
    console.log('[ZAVOTAGE] saveCrewToApi (demo, sin backend aún)', crew.id);
    return true;
}
export async function vaultTxToApi(crewId: string, tx: Omit<CrewVaultTx, 'id' | 'at'>): Promise<CrewVaultTx | null> {
    // TODO BACKEND: POST /api/crews/:id/vault { kind, currency, amount, note }
    // Backend debe: validar rango, validar saldo, validar límite diario, crear tx, devolver tx con id.
    // NUNCA confiar solo en frontend para dinero.
    // crewId SÍ se usa: queda en el id de la tx y en el log, para que no marque "unused".
    console.log('[ZAVOTAGE] vaultTxToApi -> crew:', crewId, tx.kind, tx.amount, tx.currency);
    return { ...tx, id: `${crewId}-tx-${Date.now()}`, at: 'Ahora' };
}

// ================= 9. RENDER =================
const fmt = (n: number) => n.toLocaleString('en-US');
const tagById = (id: string) => CREW_TAGS.find(t => t.id === id);

export function renderFlag(flag: CrewFlag, size: 'sm' | 'md' | 'lg' = 'md'): string {
    const w = size === 'lg' ? 220 : size === 'md' ? 150 : 84;
    const h = Math.round(w * 0.66);
    const sym = FLAG_SYMBOLS[flag.symbol];
    // Layout con CSS: franja según layout, símbolo centrado, motto abajo
    const stripe = flag.layout === 'VERTICAL' ? `linear-gradient(90deg, ${flag.colorA} 0 62%, ${flag.colorB} 62% 100%)`
        : flag.layout === 'HORIZONTAL' ? `linear-gradient(180deg, ${flag.colorA} 0 55%, ${flag.colorB} 55% 100%)`
            : flag.layout === 'DIAGONAL' ? `linear-gradient(135deg, ${flag.colorA} 0 50%, ${flag.colorB} 50% 100%)`
                : flag.layout === 'CRUZ' ? `linear-gradient(180deg, ${flag.colorA} 0 42%, ${flag.colorB} 42% 58%, ${flag.colorA} 58% 100%)`
                    : flag.layout === 'SOL_CENTRO' ? `radial-gradient(circle at 50% 50%, ${flag.colorB} 0 32%, ${flag.colorA} 32% 100%)`
                        : `linear-gradient(90deg, ${flag.colorA} 0 50%, ${flag.colorB} 50% 100%)`;
    return `<div class="zav-flag zav-flag-${size}" style="width:${w}px;height:${h}px;background:${stripe};border:${flag.borderGold ? '2px solid #D4AF37' : '1px solid rgba(255,255,255,.2)'}">
    ${flag.customPngUrl ? `<img class="flag-png" src="${flag.customPngUrl}" style="opacity:${flag.customPngOpacity ?? 0.9}" alt="Icono Crew" />` : ''}
    <span class="flag-sym" style="font-size:${Math.round(h * 0.38 * flag.symbolScale)}px">${sym}</span>
    <span class="flag-motto">${flag.motto}</span>
  </div>`;
}

export function renderCrewsPanel(player: CrewPlayer = DEMO_PLAYER, crews: Crew[] = DEMO_CREWS): string {
    const pct = Math.min(100, Math.round((player.xp / player.xpGoal) * 100));
    const myCrew = crews.find(c => c.isMine) ?? crews[0];
    const myRank = rankOf(myCrew?.myRankId ?? player.rankId);
    const vault = myCrew?.vault ?? DEFAULT_VAULT;
    const members = myCrew?.membersList ?? [];
    return `
  <div class="crews-aaa v2">
    <div class="crews-head">
      <div><h2>CREWS</h2><p>TU ESCUADRA EN ZAVOTAGE — JUEGA JUNTO, GANA JUNTO</p></div>
      <div class="head-actions"><button class="crews-create" data-action="open-flag">🚩 CREAR BANDERA</button><button class="crews-create" data-action="open-create-crew">+ CREAR CREW</button></div>
    </div>

    <!-- TABS INTERNOS DEL PANEL -->
    <div class="crews-tabs">
      <button class="crew-tab active" data-tab="overview">Resumen</button>
      <button class="crew-tab" data-tab="flag">Bandera / Flag</button>
      <button class="crew-tab" data-tab="members">Miembros (${members.length})</button>
      <button class="crew-tab" data-tab="vault">Bóveda 🏦</button>
      <button class="crew-tab" data-tab="discover">Descubrir</button>
    </div>

    <!-- OVERVIEW -->
    <div class="crew-pane active" data-pane="overview">
      <div class="crews-player">
        <div class="crews-avatar">AV</div>
        <div class="crews-player-main">
          <div class="crews-player-top"><b>${player.name}</b><span class="pill-gold">NIVEL ${player.level}</span><span class="pill-live">● EN LÍNEA</span><span class="pill-rank" style="border-color:${myRank.color};color:${myRank.color}">RANGO: ${myRank.label.toUpperCase()}</span></div>
          <div class="crews-handle">${player.crewTag ?? player.handle} · ${player.job} · Tu dinero está arriba a la derecha, esto de abajo es del Crew</div>
          <div class="crews-xp-label"><span>XP ${fmt(player.xp)} · META ${fmt(player.xpGoal)} (${pct}%)</span><span>${player.xpGoal - player.xp} XP PARA NIVEL ${player.level + 1}</span></div>
          <div class="crews-xpbar"><i style="width:${pct}%"></i></div>
        </div>
        <div class="vault-mini"><label>🏦 BÓVEDA DEL CREW — NO TU DINERO</label><b>$ZAVE ${fmt(vault.zave)}</b><span>CASH ${fmt(vault.cash)} · ORO ${fmt(vault.gold)}</span><button data-action="goto-vault">Ver Bóveda →</button></div>
      </div>

      <div class="overview-grid">
        <div class="overview-flag-card"><b>MI BANDERA</b>${renderFlag(myCrew?.flag ?? DEFAULT_FLAG, 'md')}<div class="flag-actions"><button data-action="open-flag">✏️ Editar Bandera</button><span>${myCrew?.name} [${myCrew?.tag}]</span></div></div>
        <div class="overview-members-card"><b>MIEMBROS EN LÍNEA</b><div class="online-list">${members.slice(0, 4).map(m => `<div><span class="dot ${m.isOnline ? 'on' : ''}"></span><b>${m.name}</b><span class="rank-mini" style="color:${rankOf(m.rankId).color}">${rankOf(m.rankId).label}</span><span>${m.tagIds.map(t => `<i class="tag-mini" style="border-color:${tagById(t)?.color}">${tagById(t)?.icon} ${tagById(t)?.label}</i>`).join('')}</span></div>`).join('') || '<p>Sin miembros aún.</p>'}</div><button data-action="goto-members">Ver todos →</button></div>
        <div class="overview-vault-card"><b>ÚLTIMOS MOVIMIENTOS</b>${(myCrew?.txs ?? []).slice(0, 3).map(t => `<div><span>${t.kind === 'DEPOSITO' ? '⬆️' : '⬇️'} ${t.by} · ${t.at}</span><b class="${t.kind === 'DEPOSITO' ? 'plus' : 'minus'}">${t.kind === 'DEPOSITO' ? '+' : '-'}${fmt(t.amount)} ${t.currency}</b></div>`).join('') || '<p>Sin movimientos.</p>'}<button data-action="goto-vault">Historial completo →</button></div>
      </div>

      <div class="crews-rank"><b>🏆 TOP CREWS DE LA SEMANA</b><div><span>1. Nahuan Costa</span><b>12.400 XP</b></div><div><span>2. Zavotage Originals</span><b>9.850 XP</b></div><div><span>3. Costa Grill Zihua</span><b>4.120 XP</b></div></div>
    </div>

    <!-- FLAG CREATOR -->
    <div class="crew-pane" data-pane="flag">
      <div class="flag-creator">
        <div class="flag-preview-col">
          <b>PREVISTA EN VIVO — ONDEA AL PASAR EL MOUSE</b>
          <div id="flagPreview">${renderFlag(myCrew?.flag ?? DEFAULT_FLAG, 'lg')}</div>
          <div class="flag-note">La bandera se guarda como DATOS (layout + colores + símbolo). Así backend la guarda en 1 fila y se ve igual en lobby, perfil y Tienda. El .png es capa extra, no reemplaza la bandera.</div>
          <label class="png-drop">🖼️ Incrustar icono .png (futuro)<input type="file" accept=".png" data-action="flag-png" /><span>Sube un .png con fondo transparente. Se pondrá encima de la bandera. Hoy es preview local, mañana se sube a backend.</span></label>
          <div class="png-ops"><label>Opacidad <input type="range" min="0" max="100" value="90" data-action="flag-png-opacity" /></label></div>
        </div>
        <div class="flag-controls">
          <label>Diseño<select data-field="layout"><option value="VERTICAL">Vertical</option><option value="HORIZONTAL">Horizontal</option><option value="DIAGONAL">Diagonal</option><option value="CRUZ">Cruz</option><option value="SOL_CENTRO">Sol Centro</option><option value="MITAD">Mitad</option></select></label>
          <label>Color principal<input type="color" data-field="colorA" value="#0A0A0A" /></label>
          <label>Color secundario<input type="color" data-field="colorB" value="#D4AF37" /></label>
          <label>Color símbolo<input type="color" data-field="colorC" value="#F5F0E6" /></label>
          <label>Símbolo<select data-field="symbol"><option value="IGUANA">🦎 Iguana</option><option value="SOL">☀️ Sol</option><option value="CORONA">👑 Corona</option><option value="PALMERA">🌴 Palmera</option><option value="ESTRELLA">⭐ Estrella</option><option value="RAYO">⚡ Rayo</option><option value="NINGUNO">Sin símbolo</option></select></label>
          <label>Tamaño símbolo<input type="range" min="50" max="140" value="100" data-field="symbolScale" /></label>
          <label><input type="checkbox" data-field="borderGold" checked /> Borde dorado</label>
          <label>Lema (max 24)<input type="text" maxlength="24" value="DE MODESTO AL LUJO" data-field="motto" /></label>
          <div class="presets"><b>Presets:</b>${FLAG_PRESETS.map((p, i) => `<button data-preset="${i}">${p.name}</button>`).join('')}</div>
          <div class="flag-save-row"><button class="btn-gold" data-action="save-flag">💾 GUARDAR BANDERA</button><span class="flag-save-hint">Solo Fundador / Líder puede guardar.</span></div>
          <div class="flag-perm">Tu rango: <b style="color:${myRank.color}">${myRank.label}</b> — ${myRank.perms.canEditFlag ? '✅ Puedes editar y guardar.' : '🔒 Solo Fundador / Líder puede guardar. Puedes diseñar y previsualizar.'}</div>
        </div>
      </div>
    </div>

    <!-- MEMBERS + RANGOS + TAGS -->
    <div class="crew-pane" data-pane="members">
      <div class="members-head"><div><b>MIEMBROS — ${myCrew?.name}</b><span>Tags y rangos: lo que ves aquí es lo que se muestra en juego junto al nombre.</span></div><button class="btn-gold" data-action="invite">INVITAR +</button></div>
      <div class="ranks-legend"><b>RANGOS:</b>${CREW_RANKS.map(r => `<span class="rank-chip" style="border-color:${r.color};color:${r.color}">${r.label} · ${r.perms.canWithdraw ? 'Retira' : 'Sin retiro'}${r.perms.canInvite ? ' · Invita' : ''}</span>`).join('')}</div>
      <div class="members-list">
        ${members.map(m => `<article class="member-row">
          <div class="member-who"><span class="dot ${m.isOnline ? 'on' : ''}"></span><b>${m.name}</b><span>${m.handle}</span><span class="tag-line">${m.tagIds.map(t => `<i class="tag-mini" style="border-color:${tagById(t)?.color}">${tagById(t)?.icon} ${tagById(t)?.label}</i>`).join('') || '<i class="tag-mini">Sin tag</i>'}</span></div>
          <div class="member-meta"><span class="rank-mini" style="color:${rankOf(m.rankId).color}">${rankOf(m.rankId).label}</span><span>💰 Aportó ${fmt(m.contributedZave)} $ZAVE</span><span>${m.lastSeen}</span></div>
          <div class="member-actions">
            <select data-change-rank="${m.userId}" ${!myRank.perms.canChangeRank ? 'disabled' : ''}>${CREW_RANKS.map(r => `<option value="${r.id}" ${r.id === m.rankId ? 'selected' : ''}>${r.label}</option>`).join('')}</select>
            <select data-change-tags="${m.userId}" ${!myRank.perms.canManageTags ? 'disabled' : ''} multiple>${CREW_TAGS.map(t => `<option value="${t.id}" ${m.tagIds.includes(t.id) ? 'selected' : ''}>${t.icon} ${t.label}</option>`).join('')}</select>
            <button class="btn-ghost" data-kick="${m.userId}" ${!myRank.perms.canKick ? 'disabled' : ''}>Expulsar</button>
          </div>
        </article>`).join('') || '<p>Sin miembros aún. Invita a tu primer miembro.</p>'}
      </div>
      <div class="members-note">🔒 Regla: solo puedes cambiar rango a alguien de rango menor que el tuyo. Fundador no se puede expulsar. Backend debe validar esto también — frontend solo es visual.</div>
    </div>

    <!-- VAULT -->
    <div class="crew-pane" data-pane="vault">
      <div class="vault-head"><div><b>🏦 BÓVEDA DEL CREW</b><span>Dinero DEL CREW, no tuyo. Tu dinero está arriba a la derecha. Aquí solo se mueve dinero del Crew con permiso por rango.</span></div><div class="vault-total"><label>$ZAVE EN BÓVEDA</label><b>${fmt(vault.zave)}</b><span>CASH ${fmt(vault.cash)} · ORO ${fmt(vault.gold)} · Retirado hoy: ${fmt(vault.dailyWithdrawn)} $ZAVE</span></div></div>
      <div class="vault-perm">Tu rango: <b style="color:${myRank.color}">${myRank.label}</b> — Depositar: ${myRank.perms.canDeposit ? '✅' : '🔒'} · Retirar: ${myRank.perms.canWithdraw ? `✅ Límite diario ${myRank.perms.withdrawDailyLimit === 0 ? 'sin límite' : fmt(myRank.perms.withdrawDailyLimit) + ' $ZAVE'}` : '🔒 Prohibido'}</div>
      <div class="vault-forms">
        <form class="vault-form" data-vault-form="DEPOSITO"><b>⬆️ DEPOSITAR A BÓVEDA</b><span>Tu $ZAVE baja, la bóveda sube.</span><input type="number" min="1" placeholder="Monto $ZAVE, ej: 5000" data-vault-amount /><input type="text" placeholder="Nota, ej: Para evento Isla" data-vault-note /><button class="btn-gold" type="submit" ${!myRank.perms.canDeposit ? 'disabled' : ''}>Depositar →</button></form>
        <form class="vault-form" data-vault-form="RETIRO"><b>⬇️ RETIRAR DE BÓVEDA</b><span>La bóveda baja, tu $ZAVE sube. Queda en historial.</span><input type="number" min="1" placeholder="Monto $ZAVE, ej: 2000" data-vault-amount /><input type="text" placeholder="Nota, ej: Premio torneo" data-vault-note /><button class="btn-gold" type="submit" ${!myRank.perms.canWithdraw ? 'disabled' : ''}>Retirar →</button><small>Si tu rango no puede, el botón sale bloqueado y con razón.</small></form>
      </div>
      <div class="vault-history"><b>HISTORIAL — AUDITORÍA COMPLETA</b>${(myCrew?.txs ?? []).map(t => `<div><span>${t.kind === 'DEPOSITO' ? '⬆️' : '⬇️'} ${t.by} (${t.byHandle}) · ${t.at}</span><span>${t.note}</span><b class="${t.kind === 'DEPOSITO' ? 'plus' : 'minus'}">${t.kind === 'DEPOSITO' ? '+' : '-'}${fmt(t.amount)} ${t.currency}</b></div>`).join('') || '<p>Sin movimientos aún.</p>'}</div>
    </div>

    <!-- DISCOVER -->
    <div class="crew-pane" data-pane="discover">
      <div class="crews-grid-title"><b>CREWS DESTACADOS</b><span>Unirte te da bonus en juego</span></div>
      <div class="crews-grid">${crews.map(c => `<article class="crew-card ${c.isMine ? 'is-mine' : ''}"><div class="crew-card-top"><span class="crew-emoji">${c.emoji}</span>${c.isLive ? '<span class="live">● EN VIVO</span>' : '<span class="offline">○ OFFLINE</span>'}${c.isMine ? '<span class="mine">TU CREW</span>' : ''}</div>${renderFlag(c.flag ?? DEFAULT_FLAG, 'sm')}<h3>${c.name}</h3><div class="crew-tag">[${c.tag}] · Nivel ${c.level}</div><div class="crew-members"><span>${c.members}/${c.maxMembers} miembros</span><div class="mini-bar"><i style="width:${Math.round(c.members / c.maxMembers * 100)}%"></i></div></div><div class="crew-bonus">🎁 ${c.bonus}</div><div class="crew-actions">${c.isMine ? `<button class="btn-gold" data-manage="${c.id}">GESTIONAR</button>` : c.role ? `<button class="btn-gold" data-enter="${c.id}">ENTRAR</button>` : `<button class="btn-gold" data-join="${c.id}">UNIRME</button>`}<button class="btn-ghost" data-view="${c.id}">VER</button></div></article>`).join('')}</div>
    </div>
  </div>`;
}


// ================= CREAR CREW — FUNCIONAL AAA, SIN BORRAR NADA =================
// Por qué no funcionaba: botón data-action="open-create-crew" existía en renderCrewsPanel pero initCrewsPanel NUNCA lo conectaba.
export function openCreateCrewPanel(crews: Crew[], player: CrewPlayer, onCreate: (crew: Crew) => void): void {
    document.querySelector('#zavCreateCrewOverlay')?.remove();
    const el = document.createElement('div');
    el.innerHTML = `
  <div class="crews-overlay" id="zavCreateCrewOverlay">
    <div class="crews-backdrop" data-action="close-create-crew"></div>
    <div class="crews-create-panel">
      <button class="crews-create-close" data-action="close-create-crew">✕</button>
      <h3>✨ Crear tu Crew</h3>
      <p class="crews-create-sub">Tu escuadra, tu estilo. De modesto al lujo.</p>
      <label>Nombre de la Crew <input id="ccName" maxlength="24" placeholder="Ej. Zavotage Originals" /><span class="cc-count" id="ccNameCount">0/24</span></label>
      <label>TAG — 2 a 4 letras <input id="ccTag" maxlength="4" placeholder="Ej. ZAV" style="text-transform:uppercase" /><span class="cc-hint">Se ve así: [ZAV] en el juego. No se puede repetir.</span></label>
      <label>Elige tu icono — tu estilo, no emoji básico
        <div class="cc-icon-grid">${ZAVOTAGE_ICONS.map((ic, i) => `<button class="cc-icon-opt ${i === 0 ? 'on' : ''}" data-icon="${ic.id}" title="${ic.name}"><img src="${ic.file}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'" /><span style="display:none">${ic.fallback}</span><small>${ic.name}</small></button>`).join('')}</div>
        <span class="cc-hint">Archivos en <b>public/icons/crews/</b> — si subes tu .svg ahí, aparece aquí.</span>
      </label>
      <label>Color de la Crew <div class="cc-color-grid">${CREW_COLORS.map((c, i) => `<button class="cc-color-opt ${i === 0 ? 'on' : ''}" data-color="${c.value}" title="${c.name}" style="background:${c.value}"></button>`).join('')}</div></label>
      <label>Descripción <textarea id="ccDesc" maxlength="120" rows="2" placeholder="Ej. Crew fundadora de ZAVOTAGE."></textarea><span class="cc-count" id="ccDescCount">0/120</span></label>
      <label>Bonus inicial <select id="ccBonus"><option value="+15% XP en Isla Ixtapa">+15% XP en Isla Ixtapa</option><option value="+10% $ZAVE en Swimwear">+10% $ZAVE en Swimwear</option><option value="+10% XP en Eventos">+10% XP en Eventos</option><option value="+5% Oro en Misiones">+5% Oro en Misiones</option></select></label>
      <div class="cc-privacy"><button class="on" data-privacy="false">🌍 Pública</button><button data-privacy="true">🔒 Privada</button></div>
      <div class="cc-preview"><span id="ccPreviewIcon"><img src="${ZAVOTAGE_ICONS[0].file}" onerror="this.style.display='none'" /></span><div><b id="ccPreviewName">Tu Crew</b><span id="ccPreviewTag">[TAG] · Nivel 1</span><p id="ccPreviewDesc">Tu descripción aparecerá aquí…</p></div></div>
      <button class="crews-create big" id="ccSubmit">Crear Crew 👑</button>
      <p class="cc-note">Al crearla, quedas como LÍDER / FUNDADOR. Costo: 0 $ZAVE.</p>
    </div>
  </div>`;
    const overlay = el.firstElementChild as HTMLElement;
    document.body.appendChild(overlay);
    let iconId = ZAVOTAGE_ICONS[0].id;
    let color = CREW_COLORS[0].value;
    let isPrivate = false;
    const nameInput = overlay.querySelector('#ccName') as HTMLInputElement;
    const tagInput = overlay.querySelector('#ccTag') as HTMLInputElement;
    const descInput = overlay.querySelector('#ccDesc') as HTMLTextAreaElement;
    const updatePreview = () => {
        const name = nameInput.value.trim() || 'Tu Crew';
        const tag = tagInput.value.trim().toUpperCase() || 'TAG';
        const desc = descInput.value.trim() || 'Tu descripción aparecerá aquí…';
        (overlay.querySelector('#ccPreviewName') as HTMLElement).textContent = name;
        (overlay.querySelector('#ccPreviewTag') as HTMLElement).textContent = `[${tag}] · Nivel 1`;
        (overlay.querySelector('#ccPreviewDesc') as HTMLElement).textContent = desc;
        const ic = ZAVOTAGE_ICONS.find(i => i.id === iconId)!;
        (overlay.querySelector('#ccPreviewIcon') as HTMLElement).innerHTML = `<img src="${ic.file}" onerror="this.outerHTML='<span>${ic.fallback}</span>'" />`;
        (overlay.querySelector('.cc-preview') as HTMLElement).style.borderColor = color;
    };
    overlay.querySelectorAll('[data-action="close-create-crew"]').forEach(b => b.addEventListener('click', () => overlay.remove()));
    overlay.querySelectorAll('[data-icon]').forEach(b => b.addEventListener('click', () => {
        iconId = (b as HTMLElement).dataset.icon!;
        overlay.querySelectorAll('[data-icon]').forEach(x => x.classList.remove('on')); b.classList.add('on');
        updatePreview();
    }));
    overlay.querySelectorAll('[data-color]').forEach(b => b.addEventListener('click', () => {
        color = (b as HTMLElement).dataset.color!;
        overlay.querySelectorAll('[data-color]').forEach(x => x.classList.remove('on')); b.classList.add('on');
        updatePreview();
    }));
    overlay.querySelectorAll('[data-privacy]').forEach(b => b.addEventListener('click', () => {
        isPrivate = (b as HTMLElement).dataset.privacy === 'true';
        overlay.querySelectorAll('[data-privacy]').forEach(x => x.classList.remove('on')); b.classList.add('on');
    }));
    nameInput.addEventListener('input', () => { (overlay.querySelector('#ccNameCount') as HTMLElement).textContent = `${nameInput.value.length}/24`; updatePreview(); });
    tagInput.addEventListener('input', () => { tagInput.value = tagInput.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); updatePreview(); });
    descInput.addEventListener('input', () => { (overlay.querySelector('#ccDescCount') as HTMLElement).textContent = `${descInput.value.length}/120`; updatePreview(); });
    overlay.querySelector('#ccSubmit')?.addEventListener('click', () => {
        const name = nameInput.value.trim();
        const tag = tagInput.value.trim().toUpperCase();
        const description = descInput.value.trim() || 'Nueva Crew en ZAVOTAGE.';
        if (name.length < 3) { nameInput.focus(); nameInput.placeholder = '⚠️ Mínimo 3 letras'; nameInput.style.borderColor = '#EF4444'; return; }
        if (tag.length < 2) { tagInput.focus(); tagInput.placeholder = '⚠️ TAG 2-4 letras'; tagInput.style.borderColor = '#EF4444'; return; }
        if (crews.some(c => c.tag === tag)) { tagInput.focus(); tagInput.value = ''; tagInput.placeholder = `⚠️ [${tag}] ya existe`; tagInput.style.borderColor = '#EF4444'; return; }
        const bonus = (overlay.querySelector('#ccBonus') as HTMLSelectElement).value;
        const ic = ZAVOTAGE_ICONS.find(i => i.id === iconId)!;
        const crew: Crew = {
            id: `crew_${Date.now()}`, name, tag, members: 1, maxMembers: 20, level: 1,
            role: 'LÍDER', isMine: true, isLive: true, bonus,
            emoji: ic.fallback, icon: ic.file, iconId, description, color, isPublic: !isPrivate, myRankId: 'FUNDADOR',
            flag: { ...DEFAULT_FLAG, motto: 'DE MODESTO AL LUJO' },
            vault: { zave: 0, cash: 0, gold: 0, dailyWithdrawn: 0, lastResetDay: new Date().toISOString().slice(0, 10) },
            txs: [],
            membersList: [{ userId: player.handle, name: player.name, handle: player.handle, rankId: 'FUNDADOR', tagIds: [], contributedZave: 0, lastSeen: 'En línea', isOnline: true, joinedAt: new Date().toISOString().slice(0, 10) }],
        };
        overlay.remove();
        onCreate(crew);
    });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', esc); } };
    document.addEventListener('keydown', esc);
    nameInput.focus();
}

export function initCrewsPanel(root: Document | HTMLElement = document, myRankId: CrewRankId = 'FUNDADOR'): void {
    // FIX: root NO es HTMLElement, es Document | HTMLElement.
    // document es Document, center es HTMLElement. Así acepta los dos: initCrewsPanel() y initCrewsPanel(center).
    // Tabs
    root.querySelectorAll('.crew-tab').forEach(btn => btn.addEventListener('click', () => {
        root.querySelectorAll('.crew-tab').forEach(b => b.classList.remove('active'));
        root.querySelectorAll('.crew-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        root.querySelector(`[data-pane="${(btn as HTMLElement).dataset.tab}"]`)?.classList.add('active');
    }));
    // Ir a pestaña desde botones
    root.querySelectorAll('[data-action="goto-vault"]').forEach(b => b.addEventListener('click', () => root.querySelector('[data-tab="vault"]')?.dispatchEvent(new Event('click'))));
    root.querySelectorAll('[data-action="goto-members"]').forEach(b => b.addEventListener('click', () => root.querySelector('[data-tab="members"]')?.dispatchEvent(new Event('click'))));
    root.querySelectorAll('[data-action="open-create-crew"]').forEach(b => b.addEventListener('click', () => {
        const list = (window as unknown as { __zavCrews?: Crew[] }).__zavCrews ?? DEMO_CREWS;
        openCreateCrewPanel(list, DEMO_PLAYER, (crew) => {
            list.unshift(crew);
            document.dispatchEvent(new CustomEvent('zav-crew-created', { detail: { crew } }));
        });
    }));
    root.querySelectorAll('[data-action="open-flag"]').forEach(b => b.addEventListener('click', () => root.querySelector('[data-tab="flag"]')?.dispatchEvent(new Event('click'))));
    // Flag creator en vivo
    const flagState: CrewFlag = { ...DEFAULT_FLAG };
    const preview = root.querySelector('#flagPreview');
    const syncFlag = () => { if (preview) preview.innerHTML = renderFlag(flagState, 'lg'); };
    root.querySelectorAll('[data-field]').forEach(el => el.addEventListener('input', (e) => {
        const t = e.target as HTMLInputElement | HTMLSelectElement;
        const f = (t as HTMLElement).dataset.field!;
        if (f === 'symbolScale') flagState.symbolScale = Number(t.value) / 100;
        else if (f === 'borderGold') flagState.borderGold = (t as HTMLInputElement).checked;
        else (flagState as any)[f] = t.value;
        syncFlag();
    }));
    root.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
        Object.assign(flagState, FLAG_PRESETS[Number((b as HTMLElement).dataset.preset)].flag);
        syncFlag();
        // Sincroniza inputs
        (root.querySelector('[data-field="layout"]') as HTMLSelectElement).value = flagState.layout;
        (root.querySelector('[data-field="colorA"]') as HTMLInputElement).value = flagState.colorA;
        (root.querySelector('[data-field="colorB"]') as HTMLInputElement).value = flagState.colorB;
        (root.querySelector('[data-field="motto"]') as HTMLInputElement).value = flagState.motto;
    }));
    root.querySelector('[data-action="flag-png"]')?.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
        flagState.customPngUrl = URL.createObjectURL(file); syncFlag();
    });
    root.querySelector('[data-action="flag-png-opacity"]')?.addEventListener('input', (e) => { flagState.customPngOpacity = Number((e.target as HTMLInputElement).value) / 100; syncFlag(); });
    root.querySelector('[data-action="save-flag"]')?.addEventListener('click', async () => {
        if (!canDo(myRankId, 'canEditFlag')) { alert('Solo Fundador / Líder puede guardar la bandera.'); return; }
        const ok = await saveCrewToApi({ ...DEMO_CREWS[0], flag: flagState });
        alert(ok ? 'Bandera guardada. Se verá en lobby, perfil y Tienda.' : 'Error al guardar.');
    });
    // Vault demo — en backend real, reemplazar por vaultTxToApi() + recargar
    root.querySelectorAll('[data-vault-form]').forEach(form => form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const kind = (form as HTMLElement).dataset.vaultForm as 'DEPOSITO' | 'RETIRO';
        const amount = Number((form.querySelector('[data-vault-amount]') as HTMLInputElement).value);
        const note = (form.querySelector('[data-vault-note]') as HTMLInputElement).value || '';
        if (kind === 'RETIRO') { const chk = canWithdrawNow(myRankId, DEFAULT_VAULT, amount); if (!chk.ok) { alert(chk.reason); return; } }
        if (kind === 'DEPOSITO') { const chk = canDepositNow(myRankId); if (!chk.ok) { alert(chk.reason); return; } }
        const tx = await vaultTxToApi('c1', { kind, currency: 'ZAVE', amount, by: 'AV', byHandle: '@AV', note });
        alert(tx ? `${kind} registrado: ${amount} $ZAVE — ${note}` : 'Error.');
    }));
}

export const CREWS_CSS = `
.crews-aaa{padding:22px;display:flex;flex-direction:column;gap:16px;color:#F5F0E6;animation:crewsIn .45s ease both}
@keyframes crewsIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.crews-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.crews-head h2{margin:0;font-size:28px;letter-spacing:3px}
.crews-head p{margin:4px 0 0;color:#C9C2B4;font-size:11px;letter-spacing:1px}
.head-actions{display:flex;gap:8px;flex-wrap:wrap}
.crews-create{background:linear-gradient(135deg,#000,#D4AF37);color:#F5D67A;border:1px solid #D4AF37;border-radius:10px;padding:11px 16px;font-weight:800;cursor:pointer;transition:.2s}
.crews-create:hover{transform:translateY(-2px);box-shadow:0 0 24px rgba(212,175,55,.45)}
.crews-tabs{display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid rgba(212,175,55,.25);padding-bottom:12px}
.crew-tab{background:transparent;color:#C9C2B4;border:1px solid rgba(212,175,55,.35);border-radius:999px;padding:9px 16px;cursor:pointer;font-weight:700}
.crew-tab.active{background:#D4AF37;color:#000}
.crew-pane{display:none;flex-direction:column;gap:16px;animation:crewsIn .35s ease both}
.crew-pane.active{display:flex}
.crews-player{display:flex;gap:16px;background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;align-items:center}
.crews-avatar{width:64px;height:64px;border-radius:50%;background:#000;border:2px solid #D4AF37;display:grid;place-items:center;font-weight:900;font-size:20px;color:#D4AF37;flex-shrink:0}
.crews-player-main{flex:1}
.crews-player-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pill-gold{background:#3a2a00;color:#F5D67A;border:1px solid #D4AF37;border-radius:999px;padding:3px 10px;font-size:11px}
.pill-live{color:#3ddc84;font-size:11px}.pill-rank{border:1px solid;border-radius:999px;padding:3px 10px;font-size:11px;font-weight:800}
.crews-handle{color:#C9C2B4;font-size:12px;margin:4px 0 10px}
.crews-xp-label{display:flex;justify-content:space-between;font-size:11px;color:#C9C2B4}
.crews-xpbar{height:8px;background:#2a2a2a;border-radius:999px;overflow:hidden;margin-top:6px}
.crews-xpbar i{display:block;height:100%;background:linear-gradient(90deg,#B7791F,#F5D67A);animation:xpFill 1s ease both}
@keyframes xpFill{from{width:0}}
.vault-mini{background:#0a0a0a;border:1px solid #D4AF37;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;min-width:210px}
.vault-mini label{font-size:10px;color:#F5D67A;letter-spacing:1px}.vault-mini b{font-size:18px;color:#F5D67A}.vault-mini span{font-size:11px;color:#C9C2B4}
.vault-mini button{background:transparent;border:0;color:#F5D67A;cursor:pointer;text-align:left;padding:4px 0;font-weight:800}
.overview-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
.overview-grid>div{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}
.overview-grid button{background:transparent;border:0;color:#F5D67A;cursor:pointer;text-align:left;font-weight:800}
.online-list{display:flex;flex-direction:column;gap:8px;font-size:12px}.online-list>div{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.dot{width:8px;height:8px;border-radius:50%;background:#666;display:inline-block}.dot.on{background:#3ddc84;box-shadow:0 0 8px #3ddc84}
.rank-mini{font-size:11px;font-weight:800}.tag-mini{font-size:10px;border:1px solid;border-radius:999px;padding:2px 7px;margin-right:4px}
.plus{color:#22C55E}.minus{color:#F87171}
.zav-flag{position:relative;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;transition:transform .4s}
.zav-flag:hover{transform:perspective(400px) rotateY(-10deg) scale(1.02);animation:flagWave 1.2s ease-in-out infinite}
@keyframes flagWave{0%,100%{transform:perspective(400px) rotateY(-6deg)}50%{transform:perspective(400px) rotateY(6deg)}}
.flag-sym{position:relative;z-index:2;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
.flag-motto{position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:9px;letter-spacing:1px;color:#fff;text-shadow:0 1px 3px #000;z-index:2}
.flag-png{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:3;pointer-events:none}
.flag-creator{display:grid;grid-template-columns:1.1fr 1fr;gap:16px}
.flag-preview-col,.flag-controls{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px}
.flag-note{font-size:12px;color:#C9C2B4;line-height:1.5}
.png-drop{border:1px dashed rgba(212,175,55,.6);border-radius:10px;padding:12px;cursor:pointer;font-size:12px;color:#F5D67A}
.png-drop input{display:none}.png-drop span{display:block;color:#C9C2B4;font-size:11px;margin-top:6px}
.flag-controls label{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px}
.flag-controls input[type=text],.flag-controls select{background:#0a0a0a;color:#F5F0E6;border:1px solid rgba(212,175,55,.35);border-radius:8px;padding:8px}
.presets{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.presets button{background:#0a0a0a;color:#F5D67A;border:1px solid rgba(212,175,55,.4);border-radius:999px;padding:7px 12px;cursor:pointer}
.flag-save-row{display:flex;gap:10px;align-items:center}.flag-save-hint{font-size:11px;color:#C9C2B4}
.flag-perm{font-size:12px;background:#0a0a0a;border:1px solid rgba(212,175,55,.25);border-radius:8px;padding:10px}
.btn-gold{background:linear-gradient(135deg,#000,#D4AF37);color:#F5D67A;border:1px solid #D4AF37;border-radius:10px;padding:10px 14px;font-weight:800;cursor:pointer}
.btn-ghost{background:transparent;color:#F5D67A;border:1px solid rgba(212,175,55,.6);border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer}
.btn-gold:disabled,.btn-ghost:disabled{opacity:.45;cursor:not-allowed}
.members-head{display:flex;justify-content:space-between;align-items:center}
.ranks-legend{display:flex;gap:8px;flex-wrap:wrap;font-size:11px}.rank-chip{border:1px solid;border-radius:999px;padding:5px 10px}
.members-list{display:flex;flex-direction:column;gap:10px}
.member-row{display:flex;justify-content:space-between;gap:12px;align-items:center;background:#111;border:1px solid rgba(212,175,55,.35);border-radius:12px;padding:12px 14px;flex-wrap:wrap}
.member-who{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.member-meta{display:flex;gap:12px;font-size:11px;color:#C9C2B4;align-items:center}
.member-actions{display:flex;gap:8px;flex-wrap:wrap}.member-actions select{background:#0a0a0a;color:#F5F0E6;border:1px solid rgba(212,175,55,.35);border-radius:8px;padding:7px}
.members-note{font-size:11px;color:#C9C2B4;background:#0a0a0a;border:1px solid rgba(212,175,55,.25);border-radius:8px;padding:10px}
.vault-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;background:linear-gradient(90deg,rgba(212,175,55,.18),rgba(212,175,55,.05));border:1px solid #D4AF37;border-radius:14px;padding:16px}
.vault-total b{font-size:22px;color:#F5D67A;display:block}.vault-total span{font-size:11px;color:#C9C2B4}
.vault-perm{font-size:12px;background:#111;border:1px solid rgba(212,175,55,.35);border-radius:10px;padding:12px}
.vault-forms{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.vault-form{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}
.vault-form input{background:#0a0a0a;color:#F5F0E6;border:1px solid rgba(212,175,55,.35);border-radius:8px;padding:10px}
.vault-form small{font-size:11px;color:#C9C2B4}
.vault-history{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}
.vault-history>div{display:flex;justify-content:space-between;gap:10px;font-size:12px;color:#C9C2B4;flex-wrap:wrap}
.crews-grid-title{display:flex;justify-content:space-between;align-items:center}.crews-grid-title span{font-size:12px;color:#C9C2B4}
.crews-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
.crew-card{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}
.crew-card:hover{border-color:#D4AF37;transform:translateY(-3px);box-shadow:0 0 24px rgba(212,175,55,.25)}
.crew-card.is-mine{border-color:#D4AF37;background:linear-gradient(180deg,rgba(212,175,55,.14),#111)}
.crew-card-top{display:flex;justify-content:space-between;align-items:center}.crew-emoji{font-size:28px}
.live{color:#3ddc84;font-size:11px}.offline{color:#888;font-size:11px}.mine{background:#D4AF37;color:#000;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:800}
.crew-card h3{margin:0}.crew-tag{font-size:12px;color:#C9C2B4}.crew-members{font-size:12px}.mini-bar{height:6px;background:#2a2a2a;border-radius:999px;overflow:hidden;margin-top:5px}.mini-bar i{display:block;height:100%;background:#D4AF37}
.crew-bonus{font-size:12px;background:#0a0a0a;border:1px solid rgba(212,175,55,.25);border-radius:8px;padding:8px}
.crew-actions{display:flex;gap:8px}.crew-actions button{flex:1}
.crews-rank{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.crews-rank>div{display:flex;justify-content:space-between;font-size:13px;color:#C9C2B4}
@media(max-width:900px){.crews-player{flex-direction:column;align-items:stretch}.overview-grid,.crews-grid,.flag-creator,.vault-forms{grid-template-columns:1fr}.vault-mini{min-width:0}}
.crew-icon-img{object-fit:contain;filter:drop-shadow(0 0 6px rgba(212,175,55,.4))}
.crews-overlay{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:20px}
.crews-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.82)}
.crews-create-panel{position:relative;width:min(560px,94vw);max-height:88vh;overflow-y:auto;background:#0A0A0A;border:1px solid #D4AF37;border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:14px;color:#FFFFFF}
.crews-create-panel h3{margin:0;font-size:18px;color:#FFFFFF}
.crews-create-sub{margin:0;font-size:12px;color:#E7E0CE}
.crews-create-panel label{font-size:12px;display:flex;flex-direction:column;gap:6px;color:#F5F0E6}
.crews-create-panel input,.crews-create-panel textarea,.crews-create-panel select{background:#111;border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:10px;color:#FFFFFF;font-family:inherit;outline:none}
.crews-create-panel input:focus,.crews-create-panel textarea:focus,.crews-create-panel select:focus{border-color:#D4AF37}
.crews-create-close{position:absolute;top:12px;right:12px;background:#000;color:#FFFFFF;border:1px solid #D4AF37;border-radius:50%;width:32px;height:32px;cursor:pointer}
.cc-count{font-size:11px;color:#E7E0CE;text-align:right}
.cc-hint{font-size:11px;color:#D1D5DB}
.cc-icon-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.cc-icon-opt{background:#111;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:4px;align-items:center;cursor:pointer;color:#FFFFFF}
.cc-icon-opt img{width:36px;height:36px;object-fit:contain}
.cc-icon-opt small{font-size:10px;color:#E7E0CE}
.cc-icon-opt.on{border-color:#D4AF37;background:rgba(212,175,55,.15)}
.cc-color-grid{display:flex;gap:8px}
.cc-color-opt{width:32px;height:32px;border-radius:50%;border:2px solid rgba(255,255,255,.2);cursor:pointer}
.cc-color-opt.on{border-color:#FFFFFF;box-shadow:0 0 0 2px #D4AF37}
.cc-privacy{display:flex;gap:8px}
.cc-privacy button{flex:1;background:#111;border:1px solid rgba(255,255,255,.15);color:#FFFFFF;border-radius:10px;padding:10px;font-size:12px;cursor:pointer}
.cc-privacy button.on{border-color:#D4AF37;background:rgba(212,175,55,.15)}
.cc-preview{display:flex;gap:12px;align-items:center;background:#111;border:1px solid #D4AF37;border-radius:12px;padding:12px}
.cc-preview span:first-child{width:48px;height:48px;display:grid;place-items:center;font-size:28px}
.cc-preview img{width:40px;height:40px;object-fit:contain}
.cc-preview b{color:#FFFFFF;display:block}.cc-preview span{color:#E7E0CE;font-size:11px}.cc-preview p{margin:4px 0 0;font-size:12px;color:#FFFFFF}
.crews-create.big{width:100%;padding:13px;font-size:13px}
.cc-note{font-size:11px;color:#E7E0CE;text-align:center;margin:0}
`;