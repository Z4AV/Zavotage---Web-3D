import * as THREE from 'three';
import { AssetLoader } from '../core/AssetLoader';
import { PhysicsWorld } from './PhysicsWorld';
import type { StudioItem, GiftPayload, CartItem, PublishInput } from '../data/StudioItem';
import { validatePublish, createStudioItem, filterStoreItems } from '../data/StudioItem';

export type SpaceCategory = 'SALA' | 'CASA' | 'HOTEL' | 'MONTANA' | 'MUEBLE' | 'PROP';

export interface LimitedAssetBlueprint {
    id: string;
    name: string;
    category: SpaceCategory;
    glbUrl: string;
    creator: string;
    maxSupply: number; // Restringido entre 3 y 1000
    mintedCount: number;
    priceCash: number;
    isLimitedEdition: true;
    createdAt: string;
}

export interface OwnedLimitedInstance {
    instanceId: string;
    blueprintId: string;
    serialNumber: number; // Ej: 1 de 25
    maxSupply: number;
    owner: string;
}

export interface PlacedWorldObject {
    uid: string;
    blueprintId: string;
    serialNumber: number;
    glbUrl: string;
    category: SpaceCategory;
    position: [number, number, number];
    rotationY: number;
    scale: number;
}

export interface ServerRoom {
    id: string;
    name: string;
    category: SpaceCategory;
    host: string;
    maxPlayers: number;
    currentPlayers: number;
    isLobby: boolean;
    backgroundUrl?: string;
    placedObjects: PlacedWorldObject[];
}

export class ZavotageStudioEngine {
    public readonly worldGroup: THREE.Group;
    public readonly physics: PhysicsWorld;
    private loader: AssetLoader;
    private blueprints: Map<string, LimitedAssetBlueprint> = new Map();
    private inventory: OwnedLimitedInstance[] = [];
    private servers: Map<string, ServerRoom> = new Map();
    private activeServerId: string = 'lobby_main';
    private spawnedMeshes: Map<string, THREE.Object3D> = new Map();
    private storeItems: StudioItem[] = [
        { id: 'shop-bikini-001', name: 'Bikini Costa Dorada', type: 'PRENDA', category: 'Swimwear', gender: 'MUJER', glbUrl: '/models/bikini_001.glb', supply: 100, serial: 20, priceZAVE: 250, priceCash: 49, isFavorite: false, isPublished: true, isLimited: true, server: 'ZAVOTAGE_LOBBY_CENTRAL', ownerUserId: 'AV', imageLabel: '👙' },
        { id: 'shop-isla-001', name: 'Isla Ixtapa Base', type: 'SALA', category: 'Salas', gender: 'UNISEX', glbUrl: '/models/mapa_01.glb', supply: 100, serial: 20, priceZAVE: 500, priceCash: 99, isFavorite: false, isPublished: true, isLimited: true, server: 'ISLA_IXTAPA', ownerUserId: 'AV', imageLabel: '🏝️' },
    ];
    private cart: CartItem[] = [];
    private soldCount = 0;
    private giftedCount = 0;

    constructor(loader: AssetLoader, physics?: PhysicsWorld) {
        this.loader = loader;
        this.physics = physics ?? new PhysicsWorld();
        this.worldGroup = new THREE.Group();
        this.worldGroup.name = 'Zavotage_Server_World';

        this.bootstrapDefaultLobbyAndCatalog();
    }

    private bootstrapDefaultLobbyAndCatalog(): void {
        // Lobby principal estable con el fondo incluido en /public/Fondo_Zavotage.jpg
        this.servers.set('lobby_main', {
            id: 'lobby_main',
            name: 'ZAVOTAGE LOBBY CENTRAL',
            category: 'SALA',
            host: 'ZAVNO STUDIO',
            maxPlayers: 50,
            currentPlayers: 1,
            isLobby: true,
            backgroundUrl: '/Fondo_Zavotage.jpg',
            placedObjects: [],
        });

        // Servidor inicial de prueba con tu mapa base
        this.servers.set('srv_ixtapa_01', {
            id: 'srv_ixtapa_01',
            name: 'ISLA IXTAPA · SERVIDOR #01',
            category: 'MONTANA',
            host: 'AV',
            maxPlayers: 24,
            currentPlayers: 1,
            isLobby: false,
            placedObjects: [
                {
                    uid: 'base_map_01',
                    blueprintId: 'bp_ixtapa_base',
                    serialNumber: 1,
                    glbUrl: '/models/mapa_01.glb',
                    category: 'MONTANA',
                    position: [0, 0, 0],
                    rotationY: 0,
                    scale: 5,
                },
            ],
        });

        this.blueprints.set('bp_ixtapa_base', {
            id: 'bp_ixtapa_base',
            name: 'Isla Ixtapa Base',
            category: 'MONTANA',
            glbUrl: '/models/mapa_01.glb',
            creator: 'AV',
            maxSupply: 100,
            mintedCount: 1,
            priceCash: 0,
            isLimitedEdition: true,
            createdAt: new Date().toISOString(),
        });
    }

    // --- SISTEMA LIMITED EDITION (3 A 1000 COPIAS) ---
    public publishLimitedGLB(params: {
        id: string;
        name: string;
        category: SpaceCategory;
        glbUrl: string;
        creator: string;
        maxSupply: number;
        priceCash: number;
    }): LimitedAssetBlueprint {
        const clampedSupply = Math.max(3, Math.min(1000, Math.floor(params.maxSupply)));
        if (params.maxSupply < 3 || params.maxSupply > 1000) {
            console.warn(
                `Supply ajustado a rango permitido (3 - 1000): recibido ${params.maxSupply}, aplicado ${clampedSupply}`
            );
        }

        const bp: LimitedAssetBlueprint = {
            ...params,
            maxSupply: clampedSupply,
            mintedCount: 0,
            isLimitedEdition: true,
            createdAt: new Date().toISOString(),
        };

        this.blueprints.set(bp.id, bp);
        const existing = this.storeItems.find((item) => item.id === bp.id);
        if (!existing) {
            this.storeItems.push({
                id: bp.id,
                name: bp.name,
                type: bp.category === 'MUEBLE' ? 'MUEBLE' : 'SALA',
                category: bp.category === 'MUEBLE' ? 'Muebles' : 'Salas',
                gender: 'UNISEX',
                glbUrl: bp.glbUrl,
                supply: bp.maxSupply,
                serial: 1,
                priceZAVE: 250,
                priceCash: bp.priceCash,
                isFavorite: false,
                isPublished: true,
                isLimited: true,
                server: 'ZAVOTAGE_LOBBY_CENTRAL',
                ownerUserId: bp.creator,
                imageLabel: '⚡',
            });
        }
        return bp;
    }

    public publish(input: PublishInput): StudioItem {
        const validationError = validatePublish(input);
        if (validationError) throw new Error(validationError);

        const id = `bp_${Date.now()}`;
        const item = createStudioItem(input, id);
        const category: SpaceCategory = input.type === 'MUEBLE' ? 'MUEBLE' : input.type === 'SALA' ? 'SALA' : 'PROP';
        this.publishLimitedGLB({
            id,
            name: item.name,
            category,
            glbUrl: item.glbUrl,
            creator: item.ownerUserId,
            maxSupply: item.supply,
            priceCash: item.priceCash,
        });
        this.mintLimitedCopy(id, item.ownerUserId);
        this.storeItems.push(item);
        return item;
    }

    public removeItem(itemId: string): void {
        const blueprint = this.blueprints.get(itemId);
        if (blueprint) {
            this.blueprints.delete(itemId);
            this.inventory = this.inventory.filter((entry) => entry.blueprintId !== itemId);
        }
        this.storeItems = this.storeItems.filter((item) => item.id !== itemId);

        const activeServer = this.getActiveServer();
        const remainingObjects: PlacedWorldObject[] = [];
        for (const placed of activeServer.placedObjects) {
            if (placed.blueprintId === itemId) {
                const mesh = this.spawnedMeshes.get(placed.uid);
                if (mesh) {
                    this.worldGroup.remove(mesh);
                    this.spawnedMeshes.delete(placed.uid);
                }
                this.physics.removeObjectBodies(placed.uid);
            } else {
                remainingObjects.push(placed);
            }
        }
        activeServer.placedObjects = remainingObjects;
    }

    public mintLimitedCopy(blueprintId: string, buyer = 'AV'): OwnedLimitedInstance | null {
        const bp = this.blueprints.get(blueprintId);
        if (!bp) {
            console.error(`Blueprint no encontrado: ${blueprintId}`);
            return null;
        }

        if (bp.mintedCount >= bp.maxSupply) {
            console.warn(`Edición agotada para "${bp.name}" (${bp.mintedCount}/${bp.maxSupply}).`);
            return null;
        }

        bp.mintedCount += 1;
        const instance: OwnedLimitedInstance = {
            instanceId: `${bp.id}_#${bp.mintedCount}_of_${bp.maxSupply}`,
            blueprintId: bp.id,
            serialNumber: bp.mintedCount,
            maxSupply: bp.maxSupply,
            owner: buyer,
        };

        this.inventory.push(instance);
        return instance;
    }

    public getBlueprints(): LimitedAssetBlueprint[] {
        return Array.from(this.blueprints.values());
    }

    public getInventory(): OwnedLimitedInstance[] {
        return [...this.inventory];
    }

    public getStoreItems(): StudioItem[] { return [...this.storeItems]; }
    public searchStore(query: string): StudioItem[] {
        const needle = query.trim().toLowerCase();
        if (!needle) return this.getStoreItems();
        return this.storeItems.filter((item) => `${item.name} ${item.category} ${item.type}`.toLowerCase().includes(needle));
    }
    public filterStore(filters: { category?: string; gender?: 'HOMBRE' | 'MUJER' | 'UNISEX'; maxPrice?: number }): StudioItem[] {
        return filterStoreItems(this.storeItems, {
            category: filters.category as 'Todos' | StudioItem['category'] | undefined,
            gender: filters.gender as 'Todos' | StudioItem['gender'] | undefined,
            maxPrice: filters.maxPrice,
        });
    }
    public toggleFavorite(itemId: string): void {
        const item = this.storeItems.find((entry) => entry.id === itemId);
        if (item) item.isFavorite = !item.isFavorite;
    }
    public addToCart(itemId: string, qty = 1): void {
        const existing = this.cart.find((entry) => entry.itemId === itemId);
        if (existing) existing.qty += Math.max(1, qty);
        else this.cart.push({ itemId, qty: Math.max(1, qty) });
    }
    public getCart(): CartItem[] { return [...this.cart]; }
    public updateCartQty(itemId: string, qty: number): void {
        const item = this.cart.find((entry) => entry.itemId === itemId);
        if (item) item.qty = Math.max(1, qty);
    }
    public removeFromCart(itemId: string): void { this.cart = this.cart.filter((entry) => entry.itemId !== itemId); }
    public clearCart(): void { this.cart = []; }
    public buyNow(itemId: string): void {
        if (this.storeItems.some((item) => item.id === itemId)) this.soldCount += 1;
    }
    public sendGift(_payload: GiftPayload): void { this.giftedCount += 1; }
    public getSalesCount(): number { return this.soldCount; }
    public getGiftedCount(): number { return this.giftedCount; }

    // --- GESTIÓN DE SERVIDORES / SALAS ---
    public createServerRoom(params: {
        id: string;
        name: string;
        category: SpaceCategory;
        host: string;
        maxPlayers?: number;
    }): ServerRoom {
        const room: ServerRoom = {
            id: params.id,
            name: params.name,
            category: params.category,
            host: params.host,
            maxPlayers: params.maxPlayers ?? 20,
            currentPlayers: 1,
            isLobby: false,
            placedObjects: [],
        };
        this.servers.set(room.id, room);
        return room;
    }

    public getServers(): ServerRoom[] {
        return Array.from(this.servers.values());
    }

    public getActiveServer(): ServerRoom {
        return this.servers.get(this.activeServerId) ?? this.servers.get('lobby_main')!;
    }

    public async switchServer(serverId: string): Promise<ServerRoom> {
        const target = this.servers.get(serverId);
        if (!target) {
            throw new Error(`El servidor "${serverId}" no existe.`);
        }

        this.activeServerId = target.id;
        await this.rebuildActiveServerScene();
        return target;
    }

    // --- ZAVOTAGE STUDIO: COLOCAR ESPACIOS / CASAS / HOTELES / MUEBLES .GLB ---
    public async placeGLBInActiveServer(params: {
        blueprintId: string;
        serialNumber: number;
        glbUrl: string;
        category: SpaceCategory;
        position?: [number, number, number];
        rotationY?: number;
        scale?: number;
    }): Promise<PlacedWorldObject> {
        const server = this.getActiveServer();
        const placed: PlacedWorldObject = {
            uid: `obj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            blueprintId: params.blueprintId,
            serialNumber: params.serialNumber,
            glbUrl: params.glbUrl,
            category: params.category,
            position: params.position ?? [0, 0, 0],
            rotationY: params.rotationY ?? 0,
            scale: params.scale ?? 1,
        };

        server.placedObjects.push(placed);
        await this.spawnSingleObject(placed);
        return placed;
    }

    
    public async rebuildActiveServerScene(): Promise<void> {
        this.clearSpawnedObjects();
        const server = this.getActiveServer();
        const batchSize = 4;

        for (let i = 0; i < server.placedObjects.length; i += batchSize) {
            const batch = server.placedObjects.slice(i, i + batchSize);
            const results = await Promise.allSettled(
                batch.map((item) => this.spawnSingleObject(item))
            );
            for (const result of results) {
                if (result.status === 'rejected') {
                    console.warn('Error al spawnear objeto en sala:', result.reason);
                }
            }
        }
    }

    private async spawnSingleObject(item: PlacedWorldObject): Promise<void> {
        const obj = await this.loader.cloneModel(item.glbUrl);
        obj.name = `${item.category}_${item.blueprintId}_#${item.serialNumber}`;
        obj.position.set(item.position[0], item.position[1], item.position[2]);
        obj.rotation.y = item.rotationY;
        obj.scale.setScalar(item.scale);

        obj.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
            }
        });

        this.worldGroup.add(obj);
        this.spawnedMeshes.set(item.uid, obj);

        const isTerrainLike = item.category === 'MONTANA' || item.category === 'SALA';
        this.physics.registerStaticObject(item.uid, obj, {
            useTrimesh: isTerrainLike,
        });
    }

    private clearSpawnedObjects(): void {
        this.spawnedMeshes.forEach((obj) => {
            this.worldGroup.remove(obj);
        });
        this.spawnedMeshes.clear();
        this.physics.clearAllStaticBodies();
    }
}