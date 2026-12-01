// src/ui/ZavotageMiPerfilPanel.ts — MI PERFIL AAA / ZAVOTAGE
// PROFESIONAL: editar descripción, bandera de país, edad, feed estilo Instagram / IMVU Next (fotos + eventos),
// amigos / seguidores / seguidos con ocultar en Opciones. Respeta el panel viejo: XP, stats y Vestuario siguen aquí.
// Cómo usar:
// 1. Guarda en src/ui/ZavotageMiPerfilPanel.ts
// 2. En ZavotageMenuUI.ts: import { renderMiPerfilPanel, initMiPerfilPanel, MIPERFIL_CSS, DEMO_MIPERFIL_PLAYER, DEMO_MIPERFIL_POSTS } from './ZavotageMiPerfilPanel';
// 3. En injectStyles: agrega ${MIPERFIL_CSS}
// 4. En renderCenterContent: if (activeTab === 'MI PERFIL') { this.renderMiPerfilPanel(); return; }
// BACKEND: todo tiene DTO + endpoints comentados. Cuando conectes API, solo cambias loadMiPerfilFromApi() / saveMiPerfilToApi().

export interface MiPerfilAppearance { skinColor: string; shirtColor: string; pantsColor: string; bodyScale: number; headScale: number; }

export interface MiPerfilPlayer {
    name: string; handle: string; level: number; xp: number; xpGoal: number;
    zave: number; cash: number; gold: number; job: string;
    bio: string; countryCode: string; age: number;
    friends: number; followers: number; following: number;
    hideFriends: boolean; hideFollowers: boolean; hideFollowing: boolean;
    isPublic: boolean; showAge: boolean;
    crewTag?: string; passName?: string;
}

export interface MiPerfilComment { id: string; user: string; handle: string; text: string; likes: number; time: string; replies?: MiPerfilComment[]; replyTo?: string; }
export interface MiPerfilStory { id: string; handle: string; user: string; imageUrl?: string; emoji?: string; caption: string; time: string; }
export interface MiPerfilNotification { id: string; postId: string; postCaption: string; text: string; time: string; read: boolean; toHandle: string; }
export interface MiPerfilPost {
    id: string; type: 'FOTO' | 'EVENTO';
    emoji: string; caption: string; location: string;
    likes: number; comments: number; date: string;
    commentsList?: MiPerfilComment[];
    imageUrl?: string;
    attendees?: string[];
    eventDate?: string; eventPlace?: string; going?: number;
}

export interface CountryOpt { code: string; name: string; flag: string; }
export const COUNTRIES: CountryOpt[] = [
    { code: 'MX', name: 'México', flag: '🇲🇽' },
    { code: 'US', name: 'Estados Unidos', flag: '🇺🇸' },
    { code: 'FR', name: 'Francia', flag: '🇫🇷' },
    { code: 'ES', name: 'España', flag: '🇪🇸' },
    { code: 'CO', name: 'Colombia', flag: '🇨🇴' },
    { code: 'BR', name: 'Brasil', flag: '🇧🇷' },
    { code: 'AR', name: 'Argentina', flag: '🇦🇷' },
    { code: 'PE', name: 'Perú', flag: '🇵🇪' },
    { code: 'CL', name: 'Chile', flag: '🇨🇱' },
    { code: 'GT', name: 'Guatemala', flag: '🇬🇹' },
    { code: 'CA', name: 'Canadá', flag: '🇨🇦' },
    { code: 'DE', name: 'Alemania', flag: '🇩🇪' },
    { code: 'IT', name: 'Italia', flag: '🇮🇹' },
    { code: 'JP', name: 'Japón', flag: '🇯🇵' },
    { code: 'KR', name: 'Corea', flag: '🇰🇷' },
];

export const DEMO_MIPERFIL_PLAYER: MiPerfilPlayer = {
    name: 'AV', handle: '@AV', level: 14, xp: 6397, xpGoal: 14000,
    zave: 9793325, cash: 16310000, gold: 182000, job: 'DESEMPLEADO',
    bio: 'De modesto al lujo. Ixtapa — Zihuatanejo. Creador en ZAVOTAGE.',
    countryCode: 'MX', age: 25, friends: 128, followers: 1240, following: 312,
    hideFriends: false, hideFollowers: false, hideFollowing: false, isPublic: true, showAge: true,
    crewTag: '[ZAV] AV', passName: 'GRATIS',
};

export const DEMO_STORIES: MiPerfilStory[] = [
    { id: 's1', handle: '@AV', user: 'AV', emoji: '🦎', caption: 'En el Lobby', time: 'Hace 2h' },
    { id: 's2', handle: '@luna.ix', user: 'Luna', emoji: '🌅', caption: 'Playa Coral', time: 'Hace 4h' },
    { id: 's3', handle: '@dani.gg', user: 'Dani', emoji: '🎉', caption: 'Fiesta', time: 'Hace 6h' },
];
export const DEMO_MIPERFIL_COMMENTS: Record<string, MiPerfilComment[]> = {
    p1: [
        { id: 'c1', user: 'Luna', handle: '@luna.ix', text: 'Esa vista de la Isla está brutal', likes: 24, time: 'Hace 1h', replies: [{ id: 'c1r1', user: 'AV', handle: '@AV', text: 'Gracias Luna, la Isla siempre se ve así al atardecer', likes: 9, time: 'Hace 50m', replyTo: '@luna.ix' }] },
        { id: 'c2', user: 'Zav', handle: '@zav.neo', text: 'Lobby Central siempre impecable', likes: 12, time: 'Hace 2h' },
        { id: 'c3', user: 'Mar', handle: '@mar.zihua', text: '¿Cuándo abren la sala nueva?', likes: 8, time: 'Hace 3h' },
    ],
    p2: [
        { id: 'c1', user: 'Dani', handle: '@dani.gg', text: 'Yo voy fijo, apártenme lugar', likes: 31, time: 'Hace 30m' },
        { id: 'c2', user: 'Luna', handle: '@luna.ix', text: 'El Penthouse se ve de otro nivel', likes: 18, time: 'Hace 1h' },
    ],
    p3: [
        { id: 'c1', user: 'Nahuan', handle: '@nahuan.mx', text: 'De modesto al lujo', likes: 45, time: 'Hace 2h' },
        { id: 'c2', user: 'Alex', handle: '@alex.zav', text: '¿Cuándo sale el drop?', likes: 19, time: 'Hace 3h' },
    ],
    p6: [
        { id: 'c1', user: 'Mar', handle: '@mar.zihua', text: 'Playa Coral es mi favorita', likes: 33, time: 'Hace 2h' },
    ],
};
export let NOTIFICATIONS: MiPerfilNotification[] = [];
export function getUnreadNotifications(): MiPerfilNotification[] { return NOTIFICATIONS.filter(n => !n.read); }
export function addAttendee(post: MiPerfilPost, handle: string): boolean {
    if (!post.attendees) post.attendees = [];
    if (post.attendees.includes(handle)) return false;
    post.attendees.push(handle); post.going = post.attendees.length; return true;
}
export function notifyEventAttendees(post: MiPerfilPost, customText?: string): MiPerfilNotification[] {
    const list = post.attendees ?? [];
    const text = customText ?? `Recordatorio: "${post.caption}" es ${post.eventDate ?? 'pronto'} en ${post.eventPlace ?? post.location}. ¡No faltes!`;
    const created: MiPerfilNotification[] = list.map((toHandle, i) => ({ id: `n_${post.id}_${Date.now()}_${i}`, postId: post.id, postCaption: post.caption, text, time: 'Ahora', read: false, toHandle }));
    NOTIFICATIONS = [...created, ...NOTIFICATIONS];
    console.log('[ZAVOTAGE] notify ->', post.id, list);
    return created;
}
export const DEMO_MIPERFIL_POSTS: MiPerfilPost[] = [
    { id: 'p1', type: 'FOTO', emoji: '🏝️', caption: 'Lobby Central — Isla de Ixtapa', location: 'Isla de Ixtapa', likes: 214, comments: 32, date: 'Hoy' },
    { id: 'p2', type: 'EVENTO', emoji: '🎉', caption: 'Fiesta en el Penthouse — Sala 12', location: 'Penthouse Ixtapa', likes: 189, comments: 41, date: 'Mañana', eventDate: 'Sáb 29 Nov · 9 PM', eventPlace: 'Penthouse Ixtapa', going: 48, attendees: ['@dani.gg', '@luna.ix', '@mar.zihua'] },
    { id: 'p3', type: 'FOTO', emoji: '🦎', caption: 'Nuevo drop — Iguana dorada', location: 'Zavotage Studio', likes: 342, comments: 58, date: 'Ayer' },
    { id: 'p4', type: 'FOTO', emoji: '👔', caption: 'Fit del día — Lino hueso', location: 'Lobby Central', likes: 156, comments: 19, date: 'Ayer' },
    { id: 'p5', type: 'EVENTO', emoji: '🏆', caption: 'Torneo de Salas — Final', location: 'Arena ZAVOTAGE', likes: 421, comments: 87, date: 'Domingo', eventDate: 'Dom 30 Nov · 7 PM', eventPlace: 'Arena ZAVOTAGE', going: 132, attendees: ['@dani.gg', '@zav.neo', '@alex.zav', '@luna.ix'] },
    { id: 'p6', type: 'FOTO', emoji: '🌅', caption: 'Atardecer en Playa Coral', location: 'Playa Coral', likes: 298, comments: 44, date: 'Hace 2 días' },
    { id: 'p7', type: 'FOTO', emoji: '🩳', caption: 'Swimwear Verde Bosque — prueba', location: 'Studio', likes: 176, comments: 23, date: 'Hace 3 días' },
    { id: 'p8', type: 'EVENTO', emoji: '🎶', caption: 'Noche de música — Live DJ', location: 'Sala Paraíso', likes: 98, comments: 12, date: 'Viernes', eventDate: 'Vie 5 Dic · 10 PM', eventPlace: 'Sala Paraíso', going: 76, attendees: ['@dani.gg', '@mar.zihua'] },
    { id: 'p9', type: 'FOTO', emoji: '🏠', caption: 'Mi casa nueva — Casa Ixtapa', location: 'Casa Ixtapa', likes: 265, comments: 37, date: 'Hace 4 días' },
];

// ================= BACKEND =================
export interface MiPerfilDTO { player: MiPerfilPlayer; posts: MiPerfilPost[]; }
export async function loadMiPerfilFromApi(): Promise<MiPerfilDTO> {
    // TODO: GET /api/perfil -> MiPerfilDTO
    return Promise.resolve({ player: DEMO_MIPERFIL_PLAYER, posts: DEMO_MIPERFIL_POSTS });
}
export async function saveMiPerfilToApi(player: MiPerfilPlayer): Promise<boolean> {
    // TODO: POST /api/perfil { bio, countryCode, age, hideFriends, hideFollowers, hideFollowing, isPublic, showAge }
    console.log('[ZAVOTAGE] saveMiPerfilToApi ->', player);
    return true;
}
export async function toggleFollowToApi(targetHandle: string, follow: boolean): Promise<boolean> {
    // TODO: POST /api/perfil/follow { targetHandle, follow }
    console.log('[ZAVOTAGE] follow ->', targetHandle, follow);
    return true;
}

const fmt = (n: number) => n.toLocaleString('en-US');
export function countryByCode(code: string): CountryOpt { return COUNTRIES.find(c => c.code === code) ?? COUNTRIES[0]; }
export function flagByCode(code: string): string { return countryByCode(code).flag; }

export function renderMiPerfilPanel(player: MiPerfilPlayer = DEMO_MIPERFIL_PLAYER, posts: MiPerfilPost[] = DEMO_MIPERFIL_POSTS, appearance: MiPerfilAppearance, activeTab: 'FEED' | 'EVENTOS' | 'VESTUARIO' | 'OPCIONES' = 'FEED'): string {
    const pct = Math.min(100, Math.round((player.xp / player.xpGoal) * 100));
    const country = countryByCode(player.countryCode);
    const feed = posts.filter(p => p.type === 'FOTO');
    const eventos = posts.filter(p => p.type === 'EVENTO');
    const shown = activeTab === 'EVENTOS' ? eventos : activeTab === 'FEED' ? feed : posts;
    return `
  <div class="mp-wrap">
    <!-- CABECERA PROFESIONAL -->
    <section class="mp-head">
      <div class="mp-avatar-col"><div class="mp-avatar">🦎</div><button class="mp-mini" data-action="change-avatar">Cambiar foto</button></div>
      <div class="mp-info">
        <div class="mp-name-row"><h2>${player.name}</h2><span class="mp-flag" title="${country.name}">${country.flag}</span><span class="mp-level">NIVEL ${player.level}</span>${player.crewTag ? `<span class="mp-crew">${player.crewTag}</span>` : ''}</div>
        <div class="mp-handle">${player.handle} · ${country.name} ${country.flag}${player.showAge ? ` · ${player.age} años` : ''} · PASE ${player.passName ?? 'GRATIS'}</div>
        <p class="mp-bio" id="mpBioText">${player.bio}</p>
        <div class="mp-bio-edit" id="mpBioEdit" style="display:none"><textarea id="mpBioInput" maxlength="150" rows="2">${player.bio}</textarea><div class="mp-bio-actions"><span id="mpBioCount">${player.bio.length}/150</span><button class="mp-btn-ghost" data-action="cancel-bio">Cancelar</button><button class="mp-btn-gold" data-action="save-bio">Guardar descripción</button></div></div>
        <div class="mp-actions"><button class="mp-btn-ghost" data-action="open-notif">🔔 <span id="mpNotifCount">Notificaciones</span></button><button class="mp-btn-gold" data-action="edit-bio">✏️ Editar descripción</button><button class="mp-btn-ghost" data-action="share">↗ Compartir perfil</button><button class="mp-btn-ghost" data-action="goto-opciones">⚙ Opciones</button><button class="mp-btn-signout" type="button" data-action="sign-out">Cerrar Sesión</button></div>
      </div>
      <div class="mp-xp"><div class="mp-xp-top"><span>XP ${fmt(player.xp)} / ${fmt(player.xpGoal)}</span><b>${pct}%</b></div><div class="mp-xp-bar"><i style="width:${pct}%"></i></div><div class="mp-xp-job">${player.job}</div></div>
    </section>

    <!-- CONTADORES — SE PUEDEN OCULTAR EN OPCIONES -->
    <section class="mp-counts">
      ${player.hideFriends ? '' : `<button class="mp-count" data-action="show-friends"><b>${fmt(player.friends)}</b><span>Amigos</span></button>`}
      ${player.hideFollowers ? '' : `<button class="mp-count" data-action="show-followers"><b>${fmt(player.followers)}</b><span>Seguidores</span></button>`}
      ${player.hideFollowing ? '' : `<button class="mp-count" data-action="show-following"><b>${fmt(player.following)}</b><span>Seguidos</span></button>`}
      <div class="mp-count static"><b>${posts.length}</b><span>Publicaciones</span></div>
      ${(player.hideFriends && player.hideFollowers && player.hideFollowing) ? '<div class="mp-count-note">Contadores ocultos — actívalos en Opciones</div>' : ''}
    </section>

    <section class="mp-stories">
      <button class="mp-story mine" data-action="add-story"><span class="mp-story-circle add">+</span><span>Tu historia</span><span class="mp-story-hint">Subir .jpg</span></button>
      ${DEMO_STORIES.map(s => `<button class="mp-story" data-story="${s.id}"><span class="mp-story-circle">${s.imageUrl ? `<img src="${s.imageUrl}" />` : s.emoji ?? '🦎'}</span><span>${s.user}</span><span class="mp-story-hint">${s.time}</span></button>`).join('')}
      <input type="file" id="mpStoryFile" accept=".jpg,.jpeg,.png,.webp" style="display:none" />
    </section>
    <!-- MONEDAS — IGUAL QUE TU PANEL VIEJO, NO SE BORRAN -->
    <section class="mp-stats">
      <div><span>$ZAVE</span><b>${fmt(player.zave)}</b></div><div><span>CASH</span><b>${fmt(player.cash)}</b></div><div><span>ORO</span><b>${fmt(player.gold)}</b></div><div><span>NIVEL</span><b>${player.level}</b></div><div><span>TRABAJO</span><b>${player.job}</b></div>
    </section>

    <!-- TABS -->
    <nav class="mp-tabs">
      <button class="${activeTab === 'FEED' ? 'on' : ''}" data-tab="FEED">📸 FEED</button>
      <button class="${activeTab === 'EVENTOS' ? 'on' : ''}" data-tab="EVENTOS">🎉 EVENTOS</button>
      <button class="${activeTab === 'VESTUARIO' ? 'on' : ''}" data-tab="VESTUARIO">👔 VESTUARIO</button>
      <button class="${activeTab === 'OPCIONES' ? 'on' : ''}" data-tab="OPCIONES">⚙ OPCIONES</button>
    </nav>

    ${activeTab === 'VESTUARIO' ? `
    <section class="mp-vest">
      <div class="mp-control"><span>Piel</span><input type="color" id="mp-skin" value="${appearance.skinColor}" /></div>
      <div class="mp-control"><span>Torso / Ropa</span><input type="color" id="mp-shirt" value="${appearance.shirtColor}" /></div>
      <div class="mp-control"><span>Cadera / Pantalón</span><input type="color" id="mp-pants" value="${appearance.pantsColor}" /></div>
      <div class="mp-control"><span>Escala del cuerpo (${appearance.bodyScale.toFixed(2)})</span><input type="range" id="mp-body" min="0.7" max="1.4" step="0.05" value="${appearance.bodyScale}" /></div>
      <div class="mp-control"><span>Escala de cabeza (${appearance.headScale.toFixed(2)})</span><input type="range" id="mp-head" min="0.7" max="1.4" step="0.05" value="${appearance.headScale}" /></div>
      <p class="mp-note">Estos son los mismos controles de tu Vestuario viejo — cambian tu avatar en el juego en vivo.</p>
    </section>` : ''}

    ${activeTab === 'OPCIONES' ? `
    <section class="mp-opts">
      <h3>Editar perfil</h3>
      <label>País — bandera <select id="mp-country">${COUNTRIES.map(c => `<option value="${c.code}" ${c.code === player.countryCode ? 'selected' : ''}>${c.flag} ${c.name}</option>`).join('')}</select></label>
      <label>Edad <input id="mp-age" type="number" min="13" max="99" value="${player.age}" /></label>
      <label>Descripción <textarea id="mp-bio2" maxlength="150" rows="2">${player.bio}</textarea></label>
      <h3>Privacidad — ocultar contadores</h3>
      <label class="mp-check"><input type="checkbox" id="mp-hide-friends" ${player.hideFriends ? 'checked' : ''} /> Ocultar Amigos</label>
      <label class="mp-check"><input type="checkbox" id="mp-hide-followers" ${player.hideFollowers ? 'checked' : ''} /> Ocultar Seguidores</label>
      <label class="mp-check"><input type="checkbox" id="mp-hide-following" ${player.hideFollowing ? 'checked' : ''} /> Ocultar Seguidos</label>
      <label class="mp-check"><input type="checkbox" id="mp-show-age" ${player.showAge ? 'checked' : ''} /> Mostrar mi edad</label>
      <label class="mp-check"><input type="checkbox" id="mp-public" ${player.isPublic ? 'checked' : ''} /> Perfil público</label>
      <button class="mp-btn-gold" data-action="save-options">Guardar cambios</button>
      <p class="mp-note">Ocultar solo quita el contador de tu perfil — tus amigos y seguidores siguen ahí.</p>
    </section>` : ''}

    ${(activeTab === 'FEED' || activeTab === 'EVENTOS') ? `
    <section class="mp-feed-head"><b>${activeTab === 'EVENTOS' ? 'EVENTOS' : 'FEED'}</b><span>${shown.length} publicaciones</span><button class="mp-btn-ghost" data-action="new-post">+ Nueva publicación</button></section>
    <section class="mp-grid">
      ${shown.map(p => `
      <article class="mp-card ${p.type === 'EVENTO' ? 'is-event' : ''}" data-post="${p.id}">
        <div class="mp-card-img">${p.imageUrl ? `<img src="${p.imageUrl}" class="mp-card-photo" />` : p.emoji}${p.type === 'EVENTO' ? '<span class="mp-ev-tag">🎉 EVENTO</span>' : ''}</div>
        <div class="mp-card-body"><b>${p.caption}</b><span>📍 ${p.location} · ${p.date}</span>
        ${p.type === 'EVENTO' ? `<div class="mp-ev"><span>🗓️ ${p.eventDate ?? ''}</span><span>👥 ${p.going ?? 0} van</span><button class="mp-btn-gold small" data-join-event="${p.id}">Asistir</button></div>` : ''}
        <div class="mp-card-foot"><span>❤️ ${fmt(p.likes)}</span><span>💬 ${fmt(p.comments)}</span><button class="mp-like" data-like="${p.id}">♡ Me gusta</button><button class="mp-delete" data-delete-post="${p.id}">🗑️</button></div></div>
      </article>`).join('')}
      ${shown.length === 0 ? '<div class="mp-empty">Sin publicaciones en esta sección todavía.</div>' : ''}
    </section>` : ''}
  </div>`;
}

export interface MiPerfilInitOpts {
    player: MiPerfilPlayer; posts: MiPerfilPost[]; appearance: MiPerfilAppearance;
    onAppearanceChange: (patch: Partial<MiPerfilAppearance>) => void;
    onSave: (player: MiPerfilPlayer) => void;
    onCreatePost?: (post: MiPerfilPost) => void;
    onDeletePost?: (postId: string) => void;
    onSignOut: () => Promise<void>;
    onRerender: (tab: 'FEED' | 'EVENTOS' | 'VESTUARIO' | 'OPCIONES') => void;
}

export function initMiPerfilPanel(root: HTMLElement, opts: MiPerfilInitOpts): void {
    const { player } = opts;
    const toast = (msg: string) => {
        const el = document.createElement('div'); el.className = 'mp-toast'; el.textContent = msg;
        root.appendChild(el); setTimeout(() => el.remove(), 2600);
    };
    // Tabs
    root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => opts.onRerender((b as HTMLElement).dataset.tab as 'FEED' | 'EVENTOS' | 'VESTUARIO' | 'OPCIONES')));
    root.querySelector('[data-action="goto-opciones"]')?.addEventListener('click', () => opts.onRerender('OPCIONES'));
    const signOutButton = root.querySelector<HTMLButtonElement>('[data-action="sign-out"]');
    signOutButton?.addEventListener('click', async () => {
        signOutButton.disabled = true;
        try {
            await opts.onSignOut();
        } catch (error) {
            console.error('No se pudo cerrar la sesión de Zavotage.', error);
            toast('No se pudo cerrar sesión. Intenta de nuevo.');
        } finally {
            if (signOutButton.isConnected) signOutButton.disabled = false;
        }
    });
    // Editar descripción — inline
    const bioText = root.querySelector('#mpBioText') as HTMLElement | null;
    const bioEdit = root.querySelector('#mpBioEdit') as HTMLElement | null;
    const bioInput = root.querySelector('#mpBioInput') as HTMLTextAreaElement | null;
    const bioCount = root.querySelector('#mpBioCount') as HTMLElement | null;
    root.querySelector('[data-action="edit-bio"]')?.addEventListener('click', () => { if (bioText) bioText.style.display = 'none'; if (bioEdit) bioEdit.style.display = 'block'; bioInput?.focus(); });
    root.querySelector('[data-action="cancel-bio"]')?.addEventListener('click', () => { if (bioText) bioText.style.display = 'block'; if (bioEdit) bioEdit.style.display = 'none'; if (bioInput) bioInput.value = player.bio; });
    bioInput?.addEventListener('input', () => { if (bioCount) bioCount.textContent = `${bioInput.value.length}/150`; });
    root.querySelector('[data-action="save-bio"]')?.addEventListener('click', async () => {
        player.bio = (bioInput?.value ?? '').trim().slice(0, 150) || player.bio;
        const ok = await saveMiPerfilToApi(player);
        if (ok) { opts.onSave(player); toast('✅ Descripción guardada'); opts.onRerender('FEED'); }
    });
    // Compartir / avatar / nueva publicación
    root.querySelector('[data-action="share"]')?.addEventListener('click', () => { navigator.clipboard?.writeText(`https://zavotage.gg/${player.handle.replace('@', '')}`).catch(() => undefined); toast('🔗 Link de perfil copiado'); });
    root.querySelector('[data-action="change-avatar"]')?.addEventListener('click', () => toast('📸 Cambiar foto — elige una foto de tu galería (conecta con tu picker)'));
    const updateNotifCount = () => { const el = root.querySelector('#mpNotifCount') as HTMLElement | null; if (el) { const n = getUnreadNotifications().length; el.textContent = n > 0 ? `🔔 ${n}` : 'Notificaciones'; } };
    updateNotifCount();
    root.querySelector('[data-action="open-notif"]')?.addEventListener('click', () => { openNotificationsPanel(); setTimeout(() => { NOTIFICATIONS = NOTIFICATIONS.map(n => ({ ...n, read: true })); updateNotifCount(); }, 800); });
    root.querySelector('[data-action="new-post"]')?.addEventListener('click', () => {
        openCreatePostPanel((post) => {
            opts.posts.unshift(post);
            opts.onCreatePost?.(post);
            toast(post.type === 'EVENTO' ? '🎉 Evento creado' : '📸 Publicación creada');
            opts.onRerender(post.type === 'EVENTO' ? 'EVENTOS' : 'FEED');
        });
    });
    root.querySelectorAll('.mp-card').forEach(card => card.addEventListener('click', () => {
        const post = opts.posts.find(p => p.id === (card as HTMLElement).dataset.post);
        if (post) openPostPanel(post, player);
    }));
    root.querySelectorAll('[data-delete-post]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = (b as HTMLElement).dataset.deletePost!;
        const post = opts.posts.find(p => p.id === id);
        if (!post) return;
        if (!confirm(`¿Borrar "${post.caption}"?`)) return;
        const idx = opts.posts.findIndex(p => p.id === id);
        if (idx >= 0) opts.posts.splice(idx, 1);
        opts.onDeletePost?.(id);
        opts.onRerender('FEED');
        toast('🗑️ Publicación borrada');
    }));
    document.addEventListener('zav-delete-post', ((e: CustomEvent) => {
        const id = (e.detail as { postId: string }).postId;
        const idx = opts.posts.findIndex(p => p.id === id);
        if (idx >= 0) opts.posts.splice(idx, 1);
        opts.onDeletePost?.(id);
        opts.onRerender('FEED');
    }) as EventListener, { once: true });
    root.querySelector('[data-action="add-story"]')?.addEventListener('click', () => { (root.querySelector('#mpStoryFile') as HTMLInputElement | null)?.click(); });
    root.querySelector('#mpStoryFile')?.addEventListener('change', (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
        if (!file.type.startsWith('image/')) { toast('⚠️ Solo .jpg / .png / .webp'); return; }
        const reader = new FileReader();
        reader.onload = () => {
            DEMO_STORIES.unshift({ id: `s_${Date.now()}`, handle: player.handle, user: player.name, imageUrl: String(reader.result), caption: 'Mi historia', time: 'Ahora' });
            opts.onRerender('FEED'); toast('📸 Historia subida — foto real .jpg');
        };
        reader.readAsDataURL(file);
    });
    root.querySelectorAll('[data-story]').forEach(b => b.addEventListener('click', () => {
        const s = DEMO_STORIES.find(x => x.id === (b as HTMLElement).dataset.story); if (!s) return;
        const el = document.createElement('div');
        el.innerHTML = `<div class="mp-post-overlay"><div class="mp-post-backdrop" data-close-story></div><div class="mp-story-view">${s.imageUrl ? `<img src="${s.imageUrl}" />` : `<div class="mp-story-big">${s.emoji ?? '🦎'}</div>`}<div class="mp-story-view-foot"><b>${s.user} ${s.handle}</b><span>${s.caption} · ${s.time}</span><button class="mp-btn-ghost small" data-close-story>Cerrar</button></div></div></div>`;
        const ov = el.firstElementChild as HTMLElement; document.body.appendChild(ov);
        ov.querySelectorAll('[data-close-story]').forEach(x => x.addEventListener('click', () => ov.remove()));
    }));
    // Contadores
    root.querySelector('[data-action="show-friends"]')?.addEventListener('click', () => toast(`👥 ${fmt(player.friends)} amigos`));
    root.querySelector('[data-action="show-followers"]')?.addEventListener('click', () => toast(`👥 ${fmt(player.followers)} seguidores`));
    root.querySelector('[data-action="show-following"]')?.addEventListener('click', () => toast(`👥 Sigues a ${fmt(player.following)}`));
    // Feed: like + asistir a evento
    root.querySelectorAll('[data-like]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const post = opts.posts.find(p => p.id === (b as HTMLElement).dataset.like);
        if (!post) return;
        post.likes += 1; (b as HTMLButtonElement).textContent = `❤️ ${fmt(post.likes)}`; (b as HTMLButtonElement).disabled = true;
    }));
    root.querySelectorAll('[data-join-event]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const post = opts.posts.find(p => p.id === (b as HTMLElement).dataset.joinEvent);
        if (!post) return;
        const added = addAttendee(post, player.handle); if (!added) { toast('Ya estás en la lista'); return; } (b as HTMLButtonElement).textContent = '✅ Vas a asistir'; (b as HTMLButtonElement).disabled = true;
        toast(`🎉 Vas a asistir a ${post.caption}`);
    }));
    // Vestuario — mismos controles del panel viejo
    root.querySelector('#mp-skin')?.addEventListener('input', (e) => opts.onAppearanceChange({ skinColor: (e.target as HTMLInputElement).value }));
    root.querySelector('#mp-shirt')?.addEventListener('input', (e) => opts.onAppearanceChange({ shirtColor: (e.target as HTMLInputElement).value }));
    root.querySelector('#mp-pants')?.addEventListener('input', (e) => opts.onAppearanceChange({ pantsColor: (e.target as HTMLInputElement).value }));
    root.querySelector('#mp-body')?.addEventListener('input', (e) => opts.onAppearanceChange({ bodyScale: parseFloat((e.target as HTMLInputElement).value) }));
    root.querySelector('#mp-head')?.addEventListener('input', (e) => opts.onAppearanceChange({ headScale: parseFloat((e.target as HTMLInputElement).value) }));
    // Opciones — país, edad, descripción, ocultar contadores
    root.querySelector('[data-action="save-options"]')?.addEventListener('click', async () => {
        const country = root.querySelector('#mp-country') as HTMLSelectElement | null;
        const age = root.querySelector('#mp-age') as HTMLInputElement | null;
        const bio2 = root.querySelector('#mp-bio2') as HTMLTextAreaElement | null;
        if (country) player.countryCode = country.value;
        if (age) player.age = Math.max(13, Math.min(99, parseInt(age.value, 10) || player.age));
        if (bio2) player.bio = bio2.value.trim().slice(0, 150) || player.bio;
        player.hideFriends = (root.querySelector('#mp-hide-friends') as HTMLInputElement | null)?.checked ?? player.hideFriends;
        player.hideFollowers = (root.querySelector('#mp-hide-followers') as HTMLInputElement | null)?.checked ?? player.hideFollowers;
        player.hideFollowing = (root.querySelector('#mp-hide-following') as HTMLInputElement | null)?.checked ?? player.hideFollowing;
        player.showAge = (root.querySelector('#mp-show-age') as HTMLInputElement | null)?.checked ?? player.showAge;
        player.isPublic = (root.querySelector('#mp-public') as HTMLInputElement | null)?.checked ?? player.isPublic;
        const ok = await saveMiPerfilToApi(player);
        if (ok) { opts.onSave(player); toast('✅ Perfil guardado'); opts.onRerender('FEED'); }
    });
}


// ================= PANEL POR PUBLICACIÓN =================
let postOverlay: HTMLElement | null = null;
let postLiked = new Set<string>();
export function renderPostPanel(post: MiPerfilPost, player: MiPerfilPlayer): string {
    const comments = post.commentsList ?? DEMO_MIPERFIL_COMMENTS[post.id] ?? [];
    const liked = postLiked.has(post.id);
    const country = countryByCode(player.countryCode);
    const renderComment = (c: MiPerfilComment, isReply: boolean): string => `
    <div class="${isReply ? 'mp-reply' : 'mp-comment'}" data-comment="${c.id}"><div class="mp-comment-av ${isReply ? 'small' : ''}">${c.user.slice(0, 1)}</div><div class="mp-comment-body"><b>${c.user}</b> <span class="mp-comment-handle">${c.handle} · ${c.time}${c.replyTo ? ` · respondió a ${c.replyTo}` : ''}</span><p>${c.text}</p><div class="mp-comment-actions"><button data-like-comment="${c.id}">❤️ ${c.likes}</button><button data-reply-comment="${c.id}" data-reply-handle="${c.handle}">Responder</button></div>
    ${(c.replies ?? []).map(r => renderComment(r, true)).join('')}
    </div></div>`;
    return `
  <div class="mp-post-overlay" id="mpPostOverlay">
    <div class="mp-post-backdrop" data-action="close-post"></div>
    <div class="mp-post-panel">
      <button class="mp-post-close" data-action="close-post">✕</button>
      <div class="mp-post-photo">${post.imageUrl ? `<img src="${post.imageUrl}" class="mp-post-photo-img" />` : post.emoji}<span class="mp-post-photo-loc">📍 ${post.location}</span>${post.type === 'EVENTO' ? `<span class="mp-post-ev">🎉 EVENTO · ${post.eventDate ?? ''} · 👥 ${post.going ?? 0} van</span>` : ''}</div>
      <div class="mp-post-side">
        <header class="mp-post-author"><div class="mp-post-av">🦎</div><div><b>${player.name}</b><span>${player.handle} · ${country.flag} ${country.name} · ${post.date}</span></div><button class="mp-btn-danger small" data-delete-panel="${post.id}">🗑️ Borrar</button></header>
        <div class="mp-post-caption"><b>${player.handle}</b> ${post.caption}</div>
        <div class="mp-post-comments" id="mpPostComments">${comments.map(c => renderComment(c, false)).join('')}${comments.length === 0 ? '<div class="mp-empty">Sé la primera persona en comentar.</div>' : ''}</div>
        ${post.type === 'EVENTO' ? `<div class="mp-post-event-btns"><button class="mp-btn-gold small" data-join-event-panel="${post.id}">Asistir</button><button class="mp-btn-ghost small" data-notify-panel="${post.id}">🔔 Notificar a ${post.attendees?.length ?? 0} asistentes</button></div>` : ''}
        <div class="mp-post-actions"><button class="mp-post-like ${liked ? 'liked' : ''}" data-like-post="${post.id}">${liked ? '❤️' : '♡'} ${fmt(post.likes + (liked ? 1 : 0))} Me gusta</button><span>💬 ${comments.length} comentarios</span><button class="mp-btn-ghost small" data-action="share-post">↗ Compartir</button></div>
        <form class="mp-post-form" id="mpPostForm"><input id="mpPostInput" maxlength="200" placeholder="Escribe un comentario..." /><button type="submit">Enviar →</button></form>
      </div>
    </div>
  </div>`;
}
export function openPostPanel(post: MiPerfilPost, player: MiPerfilPlayer): void {
    closePostPanel();
    const el = document.createElement('div'); el.innerHTML = renderPostPanel(post, player);
    const overlay = el.firstElementChild as HTMLElement;
    document.body.appendChild(overlay); postOverlay = overlay;
    let replyTo: { id: string; handle: string } | null = null;
    overlay.querySelectorAll('[data-action="close-post"]').forEach(b => b.addEventListener('click', () => closePostPanel()));
    overlay.querySelector('[data-delete-panel]')?.addEventListener('click', () => {
        if (!confirm(`¿Borrar esta publicación? "${post.caption}"`)) return;
        closePostPanel();
        document.dispatchEvent(new CustomEvent('zav-delete-post', { detail: { postId: post.id } }));
    });
    overlay.querySelector('[data-like-post]')?.addEventListener('click', () => {
        if (postLiked.has(post.id)) return;
        postLiked.add(post.id); post.likes += 1;
        const btn = overlay.querySelector('[data-like-post]') as HTMLButtonElement;
        btn.textContent = `❤️ ${fmt(post.likes)} Me gusta`; btn.classList.add('liked');
    });
    overlay.querySelectorAll('[data-like-comment]').forEach(b => b.addEventListener('click', () => {
        const btn = b as HTMLButtonElement;
        const n = parseInt(btn.textContent?.replace(/[^0-9]/g, '') ?? '0', 10) + 1;
        btn.textContent = `❤️ ${n}`; btn.disabled = true;
    }));
    overlay.querySelectorAll('[data-reply-comment]').forEach(b => b.addEventListener('click', () => {
        const all = post.commentsList ?? DEMO_MIPERFIL_COMMENTS[post.id] ?? [];
        const flat: MiPerfilComment[] = [...all, ...all.flatMap(c => c.replies ?? [])];
        const c = flat.find(x => x.id === (b as HTMLElement).dataset.replyComment);
        if (c) replyTo = { id: c.id, handle: c.handle };
        const input = overlay.querySelector('#mpPostInput') as HTMLInputElement | null;
        if (c && input) { input.value = `${c.handle} `; input.focus(); input.placeholder = `Respondiendo a ${c.handle}…`; }
    }));
    overlay.querySelector('[data-join-event-panel]')?.addEventListener('click', (e) => {
        const added = addAttendee(post, player.handle);
        const btn = e.target as HTMLButtonElement;
        if (!added) { btn.textContent = '✅ Ya vas a asistir'; return; }
        btn.textContent = '✅ Vas a asistir'; btn.disabled = true;
    });
    overlay.querySelector('[data-notify-panel]')?.addEventListener('click', (e) => {
        const sent = notifyEventAttendees(post);
        const btn = e.target as HTMLButtonElement;
        if (sent.length === 0) { btn.textContent = 'Sin asistentes todavía'; return; }
        btn.textContent = `✅ Notificados ${sent.length}`;
    });
    overlay.querySelector('[data-action="share-post"]')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(`https://zavotage.gg/post/${post.id}`).catch(() => undefined);
    });
    overlay.querySelector('#mpPostForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = overlay.querySelector('#mpPostInput') as HTMLInputElement;
        const text = input.value.trim().slice(0, 200);
        if (!text) return;
        const list = overlay.querySelector('#mpPostComments') as HTMLElement;
        list.querySelector('.mp-empty')?.remove();
        const all = post.commentsList ?? DEMO_MIPERFIL_COMMENTS[post.id] ?? [];
        if (replyTo) {
            const parent = all.find(c => c.id === replyTo!.id) ?? all.find(c => (c.replies ?? []).some(r => r.id === replyTo!.id));
            if (parent) {
                if (!parent.replies) parent.replies = [];
                parent.replies.push({ id: `r_${Date.now()}`, user: player.name, handle: player.handle, text, likes: 0, time: 'Ahora', replyTo: replyTo.handle });
                post.comments += 1; input.value = ''; input.placeholder = 'Escribe un comentario...'; replyTo = null;
                closePostPanel(); openPostPanel(post, player);
                return;
            }
        }
        const item = document.createElement('div');
        item.className = 'mp-comment mine';
        item.innerHTML = `<div class="mp-comment-av">AV</div><div class="mp-comment-body"><b>${player.name}</b> <span class="mp-comment-handle">${player.handle} · Ahora</span><p></p></div></div>`;
        (item.querySelector('p') as HTMLElement).textContent = text;
        list.appendChild(item); list.scrollTop = list.scrollHeight;
        post.comments += 1; input.value = '';
    });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { closePostPanel(); document.removeEventListener('keydown', esc); } };
    document.addEventListener('keydown', esc);
}
export function closePostPanel(): void { postOverlay?.remove(); postOverlay = null; }

// ================= NOTIFICACIONES =================
export function renderNotificationsPanel(): string {
    const unread = getUnreadNotifications();
    return `
  <div class="mp-post-overlay" id="mpNotifOverlay">
    <div class="mp-post-backdrop" data-action="close-notif"></div>
    <div class="mp-notif-panel">
      <button class="mp-post-close" data-action="close-notif">✕</button>
      <h3>🔔 Notificaciones ${unread.length > 0 ? `<span class="mp-notif-badge">${unread.length} nuevas</span>` : ''}</h3>
      <div class="mp-notif-list">${NOTIFICATIONS.length === 0 ? '<div class="mp-empty">Sin notificaciones todavía.</div>' : NOTIFICATIONS.map(n => `<div class="mp-notif ${n.read ? 'read' : 'unread'}"><div class="mp-notif-emoji">🔔</div><div><b>${n.postCaption}</b><p>${n.text}</p><span>Para ${n.toHandle} · ${n.time}</span></div></div>`).join('')}</div>
      ${NOTIFICATIONS.length > 0 ? '<button class="mp-btn-gold" data-action="clear-notif">Marcar todas como leídas</button>' : ''}
    </div>
  </div>`;
}
export function openNotificationsPanel(): void {
    document.querySelector('#mpNotifOverlay')?.remove();
    const el = document.createElement('div'); el.innerHTML = renderNotificationsPanel();
    const overlay = el.firstElementChild as HTMLElement;
    document.body.appendChild(overlay);
    overlay.querySelectorAll('[data-action="close-notif"]').forEach(b => b.addEventListener('click', () => closeNotificationsPanel()));
    overlay.querySelector('[data-action="clear-notif"]')?.addEventListener('click', () => { NOTIFICATIONS = NOTIFICATIONS.map(n => ({ ...n, read: true })); closeNotificationsPanel(); openNotificationsPanel(); });
}
export function closeNotificationsPanel(): void { document.querySelector('#mpNotifOverlay')?.remove(); }

// ================= CREAR PUBLICACIÓN / EVENTO =================
export interface CreatePostInput { type: 'FOTO' | 'EVENTO'; emoji: string; caption: string; location: string; eventDate: string; eventPlace: string; }
const EMOJI_PICK = ['🏝️', '🦎', '🎉', '🏆', '🎶', '👔', '🩳', '👙', '🌅', '🏠', '✨', '👑'];
export function openCreatePostPanel(onCreate: (post: MiPerfilPost) => void): void {
    document.querySelector('#mpCreateOverlay')?.remove();
    const el = document.createElement('div');
    el.innerHTML = `
  <div class="mp-post-overlay" id="mpCreateOverlay">
    <div class="mp-post-backdrop" data-action="close-create"></div>
    <div class="mp-create-panel">
      <button class="mp-post-close" data-action="close-create">✕</button>
      <h3>✨ Nueva publicación</h3>
      <div class="mp-create-tabs"><button class="on" data-create-type="FOTO">📸 Foto</button><button data-create-type="EVENTO">🎉 Evento</button></div>
      <label>Elige un icono <div class="mp-emoji-grid">${EMOJI_PICK.map((e, i) => `<button class="mp-emoji-opt ${i === 0 ? 'on' : ''}" data-emoji="${e}">${e}</button>`).join('')}</div></label>
      <label>Foto real — sube tu imagen .jpg <input type="file" id="mpCreateImage" accept=".jpg,.jpeg,.png,.webp" /><img id="mpCreatePreviewImg" style="display:none;max-height:140px;border-radius:10px;border:1px solid #D4AF37;margin-top:6px" /></label>
      <label>Descripción <textarea id="mpCreateCaption" maxlength="200" rows="2" placeholder="¿Qué está pasando?"></textarea><span class="mp-count-chars" id="mpCreateCount">0/200</span></label>
      <label>Ubicación <input id="mpCreateLocation" maxlength="60" placeholder="Ej. Penthouse Ixtapa" value="Lobby Central" /></label>
      <div class="mp-event-fields" id="mpEventFields" style="display:none">
        <label>Fecha y hora <input id="mpCreateDate" placeholder="Ej. Sáb 6 Dic · 9 PM" /></label>
        <label>Lugar del evento <input id="mpCreatePlace" placeholder="Ej. Penthouse Ixtapa" /></label>
        <p class="mp-note">Los jugadores que den Asistir quedarán guardados y podrás notificarles a todos con un solo botón.</p>
      </div>
      <div class="mp-create-preview"><span id="mpCreatePreviewEmoji">🏝️</span><span id="mpCreatePreviewText">Tu descripción aparecerá aquí…</span></div>
      <button class="mp-btn-gold big" id="mpCreateSubmit">Publicar 📸</button>
    </div>
  </div>`;
    const overlay = el.firstElementChild as HTMLElement;
    document.body.appendChild(overlay);
    let type: 'FOTO' | 'EVENTO' = 'FOTO'; let emoji = EMOJI_PICK[0]; let imageUrl: string | undefined = undefined;
    const captionInput = overlay.querySelector('#mpCreateCaption') as HTMLTextAreaElement;
    overlay.querySelectorAll('[data-action="close-create"]').forEach(b => b.addEventListener('click', () => overlay.remove()));
    overlay.querySelectorAll('[data-create-type]').forEach(b => b.addEventListener('click', () => {
        type = (b as HTMLElement).dataset.createType as 'FOTO' | 'EVENTO';
        overlay.querySelectorAll('[data-create-type]').forEach(x => x.classList.remove('on')); b.classList.add('on');
        (overlay.querySelector('#mpEventFields') as HTMLElement).style.display = type === 'EVENTO' ? 'block' : 'none';
        (overlay.querySelector('#mpCreateSubmit') as HTMLButtonElement).textContent = type === 'EVENTO' ? 'Crear evento 🎉' : 'Publicar 📸';
    }));
    overlay.querySelectorAll('[data-emoji]').forEach(b => b.addEventListener('click', () => {
        emoji = (b as HTMLElement).dataset.emoji!;
        overlay.querySelectorAll('[data-emoji]').forEach(x => x.classList.remove('on')); b.classList.add('on');
        (overlay.querySelector('#mpCreatePreviewEmoji') as HTMLElement).textContent = emoji;
    }));
    const imgInput = overlay.querySelector('#mpCreateImage') as HTMLInputElement | null;
    imgInput?.addEventListener('change', () => {
        const f = imgInput.files?.[0]; if (!f) return;
        const r = new FileReader(); r.onload = () => { imageUrl = String(r.result); const prev = overlay.querySelector('#mpCreatePreviewImg') as HTMLImageElement; prev.src = imageUrl; prev.style.display = 'block'; }; r.readAsDataURL(f);
    });
    captionInput.addEventListener('input', () => {
        (overlay.querySelector('#mpCreateCount') as HTMLElement).textContent = `${captionInput.value.length}/200`;
        (overlay.querySelector('#mpCreatePreviewText') as HTMLElement).textContent = captionInput.value.trim() || 'Tu descripción aparecerá aquí…';
    });
    overlay.querySelector('#mpCreateSubmit')?.addEventListener('click', () => {
        const caption = captionInput.value.trim().slice(0, 200);
        if (!caption) { captionInput.focus(); captionInput.placeholder = '⚠️ Escribe una descripción primero'; return; }
        const location = (overlay.querySelector('#mpCreateLocation') as HTMLInputElement).value.trim() || 'Lobby Central';
        const eventDate = (overlay.querySelector('#mpCreateDate') as HTMLInputElement)?.value.trim() || '';
        const eventPlace = (overlay.querySelector('#mpCreatePlace') as HTMLInputElement)?.value.trim() || location;
        const post: MiPerfilPost = { id: `p_${Date.now()}`, type, emoji, caption, location, likes: 0, comments: 0, date: 'Ahora', eventDate: type === 'EVENTO' ? eventDate : undefined, eventPlace: type === 'EVENTO' ? eventPlace : undefined, going: type === 'EVENTO' ? 0 : undefined, attendees: type === 'EVENTO' ? [] : undefined, commentsList: [], imageUrl };
        overlay.remove(); onCreate(post);
    });
}

export const MIPERFIL_CSS = `
.mp-wrap{display:flex;flex-direction:column;gap:14px;animation:mpIn .4s ease both}
@keyframes mpIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.mp-head{display:flex;gap:16px;background:rgba(255,255,255,.03);border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;flex-wrap:wrap}
.mp-avatar-col{display:flex;flex-direction:column;gap:8px;align-items:center}
.mp-avatar{width:88px;height:88px;border-radius:50%;background:#000;border:2px solid #D4AF37;display:grid;place-items:center;font-size:42px;box-shadow:0 0 24px rgba(212,175,55,.35)}
.mp-mini{background:transparent;color:#F5D67A;border:1px solid rgba(212,175,55,.5);border-radius:999px;padding:5px 10px;font-size:10px;cursor:pointer}
.mp-info{flex:1;min-width:240px}
.mp-name-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mp-name-row h2{margin:0;font-size:22px;letter-spacing:1px}
.mp-flag{font-size:24px}.mp-level{background:rgba(245,158,11,.18);border:1px solid rgba(245,158,11,.5);color:#FBBF24;font-size:11px;font-weight:800;padding:3px 8px;border-radius:6px}
.mp-crew{background:#D4AF37;color:#000;font-size:11px;font-weight:900;padding:3px 8px;border-radius:6px}
.mp-handle{font-size:12px;color:#9CA3AF;margin:4px 0}
.mp-bio{font-size:13px;color:#E7E0CE;margin:8px 0;line-height:1.5;white-space:pre-wrap}
.mp-bio-edit textarea{width:100%;background:#0a0a0a;border:1px solid #D4AF37;border-radius:8px;color:#fff;padding:8px;font-family:inherit;resize:none}
.mp-bio-actions{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:6px;font-size:11px;color:#9CA3AF}
.mp-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.mp-btn-gold{background:linear-gradient(90deg,#B45309,#F59E0B);border:0;border-radius:8px;padding:9px 14px;color:#111827;font-size:11px;font-weight:800;letter-spacing:.5px;cursor:pointer}
.mp-btn-ghost{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:9px 12px;color:#F3F4F6;font-size:11px;font-weight:700;cursor:pointer}
.mp-btn-signout{background:#050505;border:1px solid rgba(212,175,55,.7);border-radius:8px;padding:9px 12px;color:#E7C76A;font-size:11px;font-weight:700;letter-spacing:.2px;cursor:pointer;transition:background .18s ease,border-color .18s ease}
.mp-btn-signout:hover{background:rgba(212,175,55,.08);border-color:#D4AF37;color:#F5D67A}
.mp-btn-signout:disabled{opacity:.55;cursor:wait}
.mp-btn-gold.small,.mp-btn-ghost.small{padding:7px 10px;font-size:10px}
.mp-xp{min-width:200px;flex:1}
.mp-xp-top{display:flex;justify-content:space-between;font-size:11px;color:#9CA3AF}.mp-xp-top b{color:#FBBF24}
.mp-xp-bar{height:8px;background:rgba(255,255,255,.1);border-radius:999px;overflow:hidden;margin:8px 0}.mp-xp-bar i{display:block;height:100%;background:linear-gradient(90deg,#D97706,#FBBF24)}
.mp-xp-job{font-size:11px;color:#FBBF24;font-weight:800;letter-spacing:1px}
.mp-counts{display:flex;gap:10px;flex-wrap:wrap}
.mp-count{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.09);border-radius:10px;padding:10px 14px;cursor:pointer;color:#fff;display:flex;flex-direction:column;align-items:center;min-width:100px}
.mp-count:hover{border-color:#D4AF37}.mp-count b{font-size:16px}.mp-count span{font-size:10px;letter-spacing:1px;color:#9CA3AF;text-transform:uppercase}
.mp-count.static{cursor:default}.mp-count-note{font-size:11px;color:#9CA3AF;align-self:center}
.mp-stats{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}
.mp-stats div{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:4px}
.mp-stats span{font-size:9px;letter-spacing:1px;color:#9CA3AF}.mp-stats b{font-size:13px;color:#FBBF24}
.mp-tabs{display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:10px}
.mp-tabs button{background:rgba(255,255,255,.03);border:1px solid transparent;color:#D1D5DB;padding:9px 14px;border-radius:9px;font-size:11px;font-weight:800;letter-spacing:1px;cursor:pointer}
.mp-tabs button.on{background:rgba(212,175,55,.15);border-color:#D4AF37;color:#F5D67A}
.mp-feed-head{display:flex;justify-content:space-between;align-items:center}
.mp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.mp-card{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;overflow:hidden;transition:.2s}
.mp-card:hover{transform:translateY(-4px);border-color:#D4AF37;box-shadow:0 12px 30px rgba(212,175,55,.25)}
.mp-card-img{height:120px;display:grid;place-items:center;font-size:56px;background:#0a0a0a;position:relative}
.mp-ev-tag{position:absolute;top:8px;left:8px;background:#D4AF37;color:#000;font-size:10px;font-weight:900;padding:4px 8px;border-radius:999px}
.mp-card-body{padding:12px;display:flex;flex-direction:column;gap:6px}.mp-card-body b{font-size:13px}.mp-card-body span{font-size:11px;color:#9CA3AF}
.mp-ev{display:flex;flex-direction:column;gap:6px;background:rgba(212,175,55,.08);border:1px solid rgba(212,175,55,.3);border-radius:8px;padding:8px}
.mp-card-foot{display:flex;gap:10px;align-items:center;font-size:11px;color:#C9C2B4;border-top:1px solid rgba(255,255,255,.08);padding-top:8px}
.mp-like{margin-left:auto;background:transparent;border:1px solid rgba(212,175,55,.5);color:#F5D67A;border-radius:999px;padding:5px 10px;cursor:pointer;font-size:11px}
.mp-like:disabled{opacity:.6}
.mp-vest{display:flex;flex-direction:column;gap:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px}
.mp-control{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:12px}
.mp-opts{display:flex;flex-direction:column;gap:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px}
.mp-opts h3{margin:6px 0 2px;font-size:12px;letter-spacing:1px;color:#F5D67A}
.mp-opts label{font-size:12px;display:flex;flex-direction:column;gap:6px}.mp-opts input,.mp-opts select,.mp-opts textarea{background:#0a0a0a;border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:9px;color:#fff;font-family:inherit}
.mp-check{flex-direction:row!important;align-items:center;gap:8px!important}.mp-check input{width:16px;height:16px;accent-color:#D4AF37}
.mp-note{font-size:11px;color:#9CA3AF}
.mp-empty{grid-column:1/-1;text-align:center;color:#9CA3AF;padding:20px}
.mp-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#111;border:1px solid #D4AF37;border-radius:10px;color:#F5D67A;padding:10px 16px;font-size:12px;z-index:9999;box-shadow:0 0 24px rgba(212,175,55,.4)}
@media(max-width:900px){.mp-grid{grid-template-columns:1fr 1fr}.mp-stats{grid-template-columns:repeat(3,1fr)}}
@media(max-width:600px){.mp-grid{grid-template-columns:1fr}.mp-stats{grid-template-columns:1fr 1fr}}
/* FIX LETRAS: todo blanco con stroke — nada negro invisible */
.mp-wrap, .mp-post-panel, .mp-create-panel, .mp-notif-panel, .mp-post-side, .mp-comment-body, .mp-card-body, .mp-opts, .mp-vest { color:#FFFFFF; }
.mp-wrap b, .mp-wrap h2, .mp-wrap h3, .mp-post-panel b, .mp-create-panel h3, .mp-comment-body b, .mp-card-body b { color:#FFFFFF; text-shadow:0 0 1px rgba(255,255,255,.6), 0 1px 2px rgba(0,0,0,.9); }
.mp-wrap span, .mp-wrap p, .mp-wrap label, .mp-post-panel span, .mp-post-panel p, .mp-create-panel label, .mp-create-panel span { color:#F5F0E6; text-shadow:0 1px 2px rgba(0,0,0,.9); }
.mp-btn-gold, .mp-post-form button { color:#FFFFFF !important; text-shadow:0 1px 2px rgba(0,0,0,.9), 0 0 1px #FFFFFF; -webkit-text-stroke:.3px rgba(255,255,255,.5); }
.mp-btn-ghost, .mp-btn-danger, .mp-like, .mp-post-like, .mp-comment-actions button { color:#FFFFFF; text-shadow:0 1px 2px rgba(0,0,0,.9); }
.mp-opts input, .mp-opts select, .mp-opts textarea, .mp-create-panel input, .mp-create-panel textarea, .mp-post-form input { color:#FFFFFF !important; }
.mp-opts input::placeholder, .mp-create-panel input::placeholder, .mp-create-panel textarea::placeholder, .mp-post-form input::placeholder { color:#D1D5DB; }
.mp-comment-handle, .mp-card-body span, .mp-post-author span, .mp-handle, .mp-note, .mp-count-chars { color:#E7E0CE !important; }
.mp-card-photo, .mp-post-photo-img { width:100%; height:100%; object-fit:cover; display:block; }
.mp-card-img { overflow:hidden; } .mp-card-img .mp-card-photo { height:120px; } .mp-post-photo-img { position:absolute; inset:0; }
.mp-btn-danger { background:rgba(239,68,68,.15); border:1px solid rgba(239,68,68,.6); border-radius:8px; padding:8px 10px; color:#FFFFFF; font-size:11px; font-weight:700; cursor:pointer; }
.mp-delete { margin-left:auto; background:transparent; border:1px solid rgba(239,68,68,.5); color:#FFFFFF; border-radius:999px; padding:4px 8px; cursor:pointer; font-size:11px; }
.mp-reply { display:flex; gap:8px; margin-top:10px; margin-left:28px; padding-left:12px; border-left:2px solid rgba(212,175,55,.6); }
.mp-reply.mine { border-left-color:#22C55E; }
.mp-comment-av.small { width:26px; height:26px; flex:0 0 26px; font-size:11px; }
.mp-stories { display:flex; gap:12px; overflow-x:auto; padding:4px 2px 8px; }
.mp-story { background:transparent; border:0; cursor:pointer; display:flex; flex-direction:column; gap:4px; align-items:center; color:#FFFFFF; font-size:11px; min-width:64px; }
.mp-story-circle { width:62px; height:62px; border-radius:50%; border:2px solid #D4AF37; background:#111; display:grid; place-items:center; font-size:28px; overflow:hidden; }
.mp-story-circle img { width:100%; height:100%; object-fit:cover; }
.mp-story-circle.add { font-size:28px; color:#FFFFFF; }
.mp-story-hint { font-size:10px; color:#E7E0CE; }
.mp-story-view { position:relative; width:min(420px,92vw); max-height:82vh; background:#000; border:1px solid #D4AF37; border-radius:18px; overflow:hidden; display:flex; flex-direction:column; }
.mp-story-view img { width:100%; max-height:70vh; object-fit:cover; }
.mp-story-big { height:340px; display:grid; place-items:center; font-size:100px; }
.mp-story-view-foot { display:flex; gap:8px; align-items:center; padding:12px; color:#FFFFFF; flex-wrap:wrap; }
.mp-story-view-foot span { color:#E7E0CE; font-size:12px; }
.mp-post-overlay{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:20px}
.mp-post-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.82)}
.mp-post-panel{position:relative;width:min(980px,96vw);height:min(720px,88vh);max-height:88vh;background:#0A0A0A;border:1px solid #D4AF37;border-radius:18px;overflow:hidden;display:grid;grid-template-columns:1.1fr 1fr;animation:mpPostIn .35s ease both}
@keyframes mpPostIn{from{opacity:0;transform:scale(.96) translateY(12px)}to{opacity:1;transform:none}}
.mp-post-close{position:absolute;top:12px;right:12px;z-index:3;background:#000;color:#FFFFFF;border:1px solid #D4AF37;border-radius:50%;width:34px;height:34px;cursor:pointer;font-weight:800}
.mp-post-photo{min-height:420px;background:#000;display:grid;place-items:center;font-size:130px;position:relative;border-right:1px solid rgba(212,175,55,.35)}
.mp-post-photo-loc{position:absolute;left:14px;bottom:14px;background:rgba(0,0,0,.7);border:1px solid rgba(212,175,55,.5);padding:6px 10px;border-radius:999px;font-size:11px;color:#FFFFFF}
.mp-post-ev{position:absolute;left:14px;top:14px;background:#D4AF37;color:#FFFFFF;padding:6px 10px;border-radius:999px;font-size:11px;font-weight:900;text-shadow:0 1px 2px rgba(0,0,0,.9)}
.mp-post-side{display:flex;flex-direction:column;min-height:0;height:100%;overflow:hidden}
.mp-post-author{display:flex;gap:10px;align-items:center;padding:14px;border-bottom:1px solid rgba(255,255,255,.1)}
.mp-post-av{width:42px;height:42px;border-radius:50%;background:#000;border:2px solid #D4AF37;display:grid;place-items:center;font-size:20px}
.mp-post-author b{display:block}.mp-post-author span{font-size:11px;color:#E7E0CE}.mp-post-author .mp-btn-gold{margin-left:auto}
.mp-post-caption{padding:14px;font-size:13px;line-height:1.6;border-bottom:1px solid rgba(255,255,255,.08);color:#FFFFFF}.mp-post-caption b{margin-right:6px}
.mp-post-comments{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:14px;display:flex;flex-direction:column;gap:10px;min-height:0;max-height:none;scrollbar-width:none;-ms-overflow-style:none}.mp-post-comments::-webkit-scrollbar{width:0;height:0;display:none}.mp-post-comments{scroll-behavior:smooth}
.mp-comment{display:flex;gap:10px}.mp-comment.mine .mp-comment-av{background:#D4AF37;color:#FFFFFF}
.mp-comment-av{width:32px;height:32px;flex:0 0 32px;border-radius:50%;background:#1a1a1a;border:1px solid rgba(212,175,55,.5);display:grid;place-items:center;font-size:13px;font-weight:800;color:#FFFFFF}
.mp-comment-body{flex:1}.mp-comment-body b{font-size:12px}.mp-comment-handle{font-size:11px;color:#E7E0CE}.mp-comment-body p{margin:4px 0;font-size:13px;line-height:1.5;white-space:pre-wrap;color:#FFFFFF}
.mp-comment-actions{display:flex;gap:10px}.mp-comment-actions button{background:transparent;border:0;color:#FFFFFF;font-size:11px;cursor:pointer;padding:0}
.mp-post-event-btns{display:flex;gap:6px;flex-wrap:wrap;padding:10px 14px;border-top:1px solid rgba(255,255,255,.1)}
.mp-post-actions{display:flex;gap:12px;align-items:center;padding:12px 14px;border-top:1px solid rgba(255,255,255,.1);font-size:12px;color:#F5F0E6}
.mp-post-like{background:transparent;border:1px solid rgba(212,175,55,.5);color:#FFFFFF;border-radius:999px;padding:7px 12px;cursor:pointer;font-weight:700}
.mp-post-like.liked{background:rgba(212,175,55,.2);border-color:#D4AF37}
.mp-post-form{display:flex;gap:8px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.1)}
.mp-post-form input{flex:1;background:#111;border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:10px 14px;color:#FFFFFF;outline:none}
.mp-post-form input:focus{border-color:#D4AF37}
.mp-post-form button{background:linear-gradient(90deg,#B45309,#F59E0B);border:0;border-radius:999px;padding:10px 16px;color:#FFFFFF;font-weight:800;cursor:pointer}
.mp-post-note{padding:0 14px 6px;font-size:11px;color:#F5D67A}
.mp-create-panel{position:relative;width:min(560px,94vw);max-height:88vh;overflow-y:auto;background:#0A0A0A;border:1px solid #D4AF37;border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:14px}
.mp-create-panel h3{margin:0;font-size:18px;color:#FFFFFF}
.mp-create-tabs{display:flex;gap:8px}.mp-create-tabs button{flex:1;background:rgba(255,255,255,.04);border:1px solid transparent;color:#FFFFFF;padding:10px;border-radius:10px;font-weight:800;cursor:pointer}
.mp-create-tabs button.on{background:rgba(212,175,55,.15);border-color:#D4AF37;color:#FFFFFF}
.mp-create-panel label{font-size:12px;display:flex;flex-direction:column;gap:6px;color:#F5F0E6}
.mp-create-panel input,.mp-create-panel textarea{background:#111;border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:10px;color:#FFFFFF;font-family:inherit;outline:none}
.mp-create-panel input:focus,.mp-create-panel textarea:focus{border-color:#D4AF37}
.mp-emoji-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
.mp-emoji-opt{background:#111;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px;font-size:22px;cursor:pointer}
.mp-emoji-opt.on{border-color:#D4AF37;background:rgba(212,175,55,.15)}
.mp-count-chars{font-size:11px;color:#E7E0CE;text-align:right}
.mp-event-fields{display:flex;flex-direction:column;gap:12px;background:rgba(212,175,55,.06);border:1px solid rgba(212,175,55,.3);border-radius:12px;padding:12px}
.mp-create-preview{display:flex;gap:10px;align-items:center;background:#111;border:1px solid rgba(212,175,55,.3);border-radius:12px;padding:12px;font-size:13px;color:#FFFFFF}
.mp-create-preview span:first-child{font-size:32px}
.mp-btn-gold.big{width:100%;padding:13px;font-size:13px}
.mp-notif-panel{position:relative;width:min(520px,94vw);max-height:82vh;overflow-y:auto;background:#0A0A0A;border:1px solid #D4AF37;border-radius:18px;padding:20px;display:flex;flex-direction:column;gap:14px}
.mp-notif-badge{background:#EF4444;color:#FFFFFF;font-size:11px;padding:3px 8px;border-radius:999px}
.mp-notif-list{display:flex;flex-direction:column;gap:10px}
.mp-notif{display:flex;gap:10px;background:#111;border:1px solid rgba(212,175,55,.3);border-radius:12px;padding:12px;color:#FFFFFF}
.mp-notif.unread{border-color:#D4AF37;background:rgba(212,175,55,.08)}
.mp-notif.read{opacity:.65}
.mp-notif-emoji{font-size:24px}.mp-notif b{font-size:13px;color:#FFFFFF}.mp-notif p{margin:4px 0;font-size:12px;line-height:1.5;color:#FFFFFF}.mp-notif span{font-size:11px;color:#E7E0CE}
@media(max-width:800px){.mp-post-panel{grid-template-columns:1fr;overflow-y:auto}.mp-post-photo{min-height:260px;font-size:90px}}
/* FIX COMENTARIOS: panel invisible con scroll + fondo GRIS, nunca amarillo */
.mp-post-panel{height:min(720px,88vh)}
.mp-post-photo{min-height:0;height:100%;overflow:hidden}
.mp-post-side{height:100%}
.mp-post-comments{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none;background:#0A0A0A}
.mp-post-comments::-webkit-scrollbar{display:none;width:0;height:0}
.mp-comment{background:#2A2A2E;border:1px solid rgba(255,255,255,.10);border-radius:12px;padding:10px 12px}
.mp-comment.mine{background:#333338;border-color:rgba(255,255,255,.16)}
.mp-reply{background:#1F1F23;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 10px;margin-left:28px;border-left:2px solid #6B7280}
.mp-reply.mine{background:#26262B;border-left-color:#9CA3AF}
.mp-comment-body p{color:#FFFFFF !important}
.mp-comment-body b{color:#FFFFFF}
.mp-comment-handle{color:#D1D5DB !important}
.mp-comment-actions button{color:#FFFFFF}
.mp-post-caption{flex:0 0 auto}
.mp-post-actions,.mp-post-event-btns,.mp-post-form{flex:0 0 auto;background:#0A0A0A}
@media(max-width:800px){.mp-post-panel{height:min(720px,92vh);grid-template-columns:1fr;overflow-y:hidden}.mp-post-photo{min-height:200px;max-height:220px;height:auto}.mp-post-side{height:auto;flex:1;min-height:0}.mp-post-comments{min-height:120px}}

`;
