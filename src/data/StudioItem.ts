// src/data/StudioItem.ts
// ZAVOTAGE — VERSIÓN DESDE TU ARCHIVO REAL. NO ROMPE NADA.
// Regla: todo lo que tú ya tenías queda EXACTAMENTE igual.
// Solo se AGREGÓ al final: campos opcionales con ?, helpers y seeds.
// Si algo de lo agregado te estorba, puedes borrarlo y lo tuyo sigue funcionando.

export type ItemType = 'SALA' | 'PRENDA' | 'MUEBLE' | 'AVATAR' | 'ACCESORIO' | 'EFECTO LED';
export type Gender = 'HOMBRE' | 'MUJER' | 'UNISEX';
export type Category = 'Ropa' | 'Camisas' | 'Pantalones' | 'Vestidos' | 'Faldas' | 'Swimwear' | 'Zapatos' | 'Bolsos' | 'Accesorios' | 'Sombreros' | 'Gafas' | 'Joyas' | 'Peinados' | 'Skins' | 'Muebles' | 'Decoracion' | 'Efectos LED' | 'Salas';
export type ServerId = 'ZAVOTAGE_LOBBY_CENTRAL' | 'ISLA_IXTAPA' | 'HOTEL_COSTA' | 'SALA_NAHUAN';

export interface StudioItem {
    id: string;
    name: string;
    type: ItemType;
    category: Category;
    gender: Gender;
    glbUrl: string;
    supply: number;
    serial: number;
    priceZAVE: number;
    priceCash: number;
    isFavorite: boolean;
    isPublished: boolean;
    isLimited: boolean;
    server: ServerId;
    ownerUserId: string;
    imageLabel: string;
    // --- AGREGADO OPCIONAL, NO OBLIGATORIO ---
    // Si tu código viejo no los pone, TypeScript NO se queja porque son ?.
    createdAt?: number;
    priceGold?: number;
}

export interface GiftPayload {
    itemId: string;
    toUserId: string;
    message: string;
    fromUserId: string;
}

export interface CartItem {
    itemId: string;
    qty: number;
}
export interface PublishInput {
    name: string;
    type: ItemType;
    glbUrl: string;
    supply: number;
    priceZAVE: number;
    gender: Gender;
    category: Category;
    // --- AGREGADO OPCIONAL, NO OBLIGATORIO ---
    // Tu PublishInput original NO tenía estos. Ahora son opcionales para no romper
    // el código que ya llama a publish() sin ellos. Si no los pasas, se usan defaults abajo.
    priceCash?: number;
    server?: ServerId;
    ownerUserId?: string;
    imageLabel?: string;
}

// ============================================================
// DESDE AQUÍ TODO ES NUEVO Y ADITIVO — NO TOCA LO DE ARRIBA
// ============================================================

export type StoreSort = 'mas-vendidos' | 'nuevos' | 'precio-menor-mayor' | 'precio-mayor-menor' | 'serie-mas-escasa';

export interface StoreFilters {
    query?: string;
    category?: Category | 'Todos';
    gender?: Gender | 'Todos';
    maxPrice?: number;
    sortBy?: StoreSort;
}

export const SERVERS: { id: ServerId; label: string; online: number }[] = [
    { id: 'ZAVOTAGE_LOBBY_CENTRAL', label: 'ZAVOTAGE LOBBY CENTRAL', online: 128 },
    { id: 'ISLA_IXTAPA', label: 'ISLA IXTAPA', online: 42 },
    { id: 'HOTEL_COSTA', label: 'HOTEL COSTA', online: 18 },
    { id: 'SALA_NAHUAN', label: 'SALA NAHUAN', online: 9 },
];

export const DEFAULT_SERVER: ServerId = 'ZAVOTAGE_LOBBY_CENTRAL';
export const DEFAULT_OWNER = 'zav.neo';

/** #001/025 — siempre 3 dígitos */
export function formatSerial(item: StudioItem): string {
    const n = String(item.serial).padStart(3, '0');
    return `#${n}/${item.supply}`;
}

/** SERIE 20/100 */
export function formatSerie(item: StudioItem): string {
    return `SERIE ${item.serial}/${item.supply}`;
}

/** Validación de Studio. Devuelve error en español o null si todo ok. */
export function validatePublish(input: PublishInput): string | null {
    if (!input.name.trim()) return 'Ponle un nombre a tu pieza.';
    if (!input.glbUrl.trim()) return 'Pon la ruta .GLB, ej: /models/mapa_01.glb';
    if (!input.glbUrl.toLowerCase().endsWith('.glb')) return 'La ruta debe terminar en .glb';
    if (!Number.isFinite(input.supply)) return 'Supply debe ser un número.';
    if (input.supply < 3 || input.supply > 1000) return 'Supply debe ser entre 3 y 1000.';
    if (input.priceZAVE < 0) return 'Precio $ZAVE no puede ser negativo.';
    return null;
}

/**
 * Crea el item #1 al publicar.
 * USA los campos opcionales si vienen, si no usa defaults.
 * NO rompe tu PublishInput original.
 */
export function createStudioItem(input: PublishInput, id: string): StudioItem {
    return {
        id,
        name: input.name.trim(),
        type: input.type,
        category: input.category,
        gender: input.gender,
        glbUrl: input.glbUrl.trim(),
        supply: input.supply,
        serial: 1, // siempre empieza en 1
        priceZAVE: input.priceZAVE,
        priceCash: input.priceCash ?? 0,
        isFavorite: false,
        isPublished: true,
        isLimited: true,
        server: input.server ?? DEFAULT_SERVER,
        ownerUserId: input.ownerUserId ?? DEFAULT_OWNER,
        imageLabel: input.imageLabel ?? '✦',
        createdAt: Date.now(),
    };
}

/** Siguiente serial al comprar: OBTENER #21 = 21. Null si agotado. */
export function nextSerial(item: StudioItem): number | null {
    if (item.serial >= item.supply) return null;
    return item.serial + 1;
}

/** Filtro de Tienda — misma lógica para que Tienda e Inventario filtren igual */
export function filterStoreItems(items: StudioItem[], filters: StoreFilters): StudioItem[] {
    let out = items.filter(i => i.isPublished);
    if (filters.query) {
        const q = filters.query.toLowerCase();
        out = out.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q) || i.type.toLowerCase().includes(q));
    }
    if (filters.category && filters.category !== 'Todos') out = out.filter(i => i.category === filters.category);
    if (filters.gender && filters.gender !== 'Todos') out = out.filter(i => i.gender === filters.gender);
    if (filters.maxPrice !== undefined) out = out.filter(i => i.priceZAVE <= filters.maxPrice!);
    if (filters.sortBy === 'precio-menor-mayor') out = [...out].sort((a, b) => a.priceZAVE - b.priceZAVE);
    if (filters.sortBy === 'precio-mayor-menor') out = [...out].sort((a, b) => b.priceZAVE - a.priceZAVE);
    if (filters.sortBy === 'nuevos') out = [...out].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    if (filters.sortBy === 'serie-mas-escasa') out = [...out].sort((a, b) => (a.supply - a.serial) - (b.supply - b.serial));
    return out;
}

// ---------- Datos semilla — usan TU interfaz exacta ----------

export const SEED_ITEMS: StudioItem[] = [
    { id: 'seed-001', name: 'Isla Ixtapa Base', type: 'SALA', category: 'Salas', gender: 'UNISEX', glbUrl: '/models/mapa_01.glb', supply: 100, serial: 20, priceZAVE: 500, priceCash: 99, isFavorite: false, isPublished: true, isLimited: true, server: 'ISLA_IXTAPA', ownerUserId: 'zav.neo', imageLabel: '🏝️', createdAt: Date.now() },
    { id: 'seed-002', name: 'Hotel Costa', type: 'SALA', category: 'Salas', gender: 'UNISEX', glbUrl: '/models/hotel_costa.glb', supply: 25, serial: 5, priceZAVE: 750, priceCash: 149, isFavorite: false, isPublished: true, isLimited: true, server: 'HOTEL_COSTA', ownerUserId: 'zav.neo', imageLabel: '🏨', createdAt: Date.now() },
    { id: 'seed-003', name: 'Camisa Lino Hueso', type: 'PRENDA', category: 'Camisas', gender: 'HOMBRE', glbUrl: '/models/camisa_lino.glb', supply: 50, serial: 12, priceZAVE: 250, priceCash: 49, isFavorite: false, isPublished: true, isLimited: true, server: 'ZAVOTAGE_LOBBY_CENTRAL', ownerUserId: 'zav.neo', imageLabel: '👔', createdAt: Date.now() },
    { id: 'seed-004', name: 'Bikini Verde + Dorado', type: 'PRENDA', category: 'Swimwear', gender: 'MUJER', glbUrl: '/models/bikini_verde.glb', supply: 50, serial: 8, priceZAVE: 300, priceCash: 59, isFavorite: false, isPublished: true, isLimited: true, server: 'ZAVOTAGE_LOBBY_CENTRAL', ownerUserId: 'zav.neo', imageLabel: '👙', createdAt: Date.now() },
    { id: 'seed-005', name: 'Short Swim Verde Bosque', type: 'PRENDA', category: 'Swimwear', gender: 'HOMBRE', glbUrl: '/models/short_swim.glb', supply: 50, serial: 14, priceZAVE: 280, priceCash: 55, isFavorite: false, isPublished: true, isLimited: true, server: 'ZAVOTAGE_LOBBY_CENTRAL', ownerUserId: 'zav.neo', imageLabel: '🩳', createdAt: Date.now() },
    { id: 'seed-006', name: 'Efecto LED Dorado', type: 'EFECTO LED', category: 'Efectos LED', gender: 'UNISEX', glbUrl: '/models/led_dorado.glb', supply: 100, serial: 33, priceZAVE: 150, priceCash: 29, isFavorite: false, isPublished: true, isLimited: true, server: 'ZAVOTAGE_LOBBY_CENTRAL', ownerUserId: 'zav.neo', imageLabel: '✨', createdAt: Date.now() },
];