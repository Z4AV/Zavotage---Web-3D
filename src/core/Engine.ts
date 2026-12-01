import * as THREE from 'three';

interface PlayerPreviewScene {
    scene: THREE.Scene;
    room: THREE.Group;
    character: THREE.Object3D;
    backdrop: THREE.MeshBasicMaterial;
}

export class Engine {
    public scene: THREE.Scene;
    public camera: THREE.PerspectiveCamera;
    public renderer: THREE.WebGLRenderer;
    private clock: THREE.Clock;
    private onUpdateCallback?: (delta: number) => void;
    private renderTarget: HTMLElement | null = null;
    private resizeObserver?: ResizeObserver;
    private readonly container: HTMLElement;
    private playerPreviewScenes = new Map<string, PlayerPreviewScene>();
    private activePlayerPreviewId: string | null = null;

    constructor(container: HTMLElement) {
        this.container = container;
        // Escena y atmósfera base
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0b1016);
        this.scene.fog = new THREE.FogExp2(0x0b1016, 0.015);

        // Cámara
        this.camera = new THREE.PerspectiveCamera(
            70,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 4, 10);

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(this.renderer.domElement);

        this.clock = new THREE.Clock();
        this.setupBaseLights();
        this.setupTestWorld();

        window.addEventListener('resize', () => this.onResize());
    }

    public setRenderTarget(target: HTMLElement | null): void {
        this.resizeObserver?.disconnect();
        this.resizeObserver = undefined;
        this.renderTarget = target;

        const parent = target ?? this.container;
        if (this.renderer.domElement.parentElement !== parent) {
            parent.appendChild(this.renderer.domElement);
        }

        const canvas = this.renderer.domElement;
        canvas.style.position = target ? 'absolute' : '';
        canvas.style.inset = target ? '0' : '';
        canvas.style.display = 'block';

        if (target) {
            this.resizeObserver = new ResizeObserver(() => this.onResize());
            this.resizeObserver.observe(target);
        }

        this.onResize();
    }

    public setPlayerPreview(playerId: string, character: THREE.Object3D, enabled: boolean): void {
        let preview = this.playerPreviewScenes.get(playerId);
        if (!preview) {
            const backgroundColor = this.loadPreviewBackground(playerId);
            const scene = new THREE.Scene();
            scene.background = new THREE.Color(backgroundColor);

            const room = new THREE.Group();
            const white = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                roughness: 0.92,
                side: THREE.DoubleSide,
            });
            const addRoomPart = (geometry: THREE.BufferGeometry, position: THREE.Vector3): void => {
                const part = new THREE.Mesh(geometry, white);
                part.position.copy(position);
                part.receiveShadow = true;
                room.add(part);
            };

            addRoomPart(new THREE.BoxGeometry(36, 0.4, 36), new THREE.Vector3(0, 0.55, 0));
            addRoomPart(new THREE.BoxGeometry(0.4, 29, 36), new THREE.Vector3(-18, 14.8, 0));
            addRoomPart(new THREE.BoxGeometry(0.4, 29, 36), new THREE.Vector3(18, 14.8, 0));
            addRoomPart(new THREE.BoxGeometry(36, 0.4, 36), new THREE.Vector3(0, 29.4, 0));

            const backdrop = new THREE.MeshBasicMaterial({
                color: backgroundColor,
                side: THREE.DoubleSide,
            });
            const backdropPanel = new THREE.Mesh(new THREE.PlaneGeometry(35.6, 28.6), backdrop);
            backdropPanel.position.set(0, 14.8, -17.8);
            room.add(backdropPanel);
            scene.add(room);

            scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8d8, 2));
            const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
            keyLight.position.set(8, 22, 12);
            scene.add(keyLight);

            preview = { scene, room, character, backdrop };
            this.playerPreviewScenes.set(playerId, preview);
        } else {
            preview.character = character;
        }

        if (enabled) {
            preview.scene.add(character);
            preview.room.position.copy(character.position);
            this.activePlayerPreviewId = playerId;
        } else if (this.activePlayerPreviewId === playerId) {
            this.scene.add(character);
            this.activePlayerPreviewId = null;
        }
    }

    public setPlayerPreviewBackground(playerId: string, color: string): void {
        if (!/^#[0-9a-f]{6}$/i.test(color)) {
            throw new Error(`Color de fondo inválido: ${color}`);
        }

        const preview = this.playerPreviewScenes.get(playerId);
        if (!preview) {
            throw new Error(`No existe una escena de vista previa para "${playerId}".`);
        }

        preview.scene.background = new THREE.Color(color);
        preview.backdrop.color.set(color);
        try {
            localStorage.setItem(this.previewBackgroundKey(playerId), color);
        } catch (error) {
            console.warn('No se pudo guardar el fondo personalizado del personaje.', error);
        }
    }

    private setupBaseLights(): void {
        const ambient = new THREE.HemisphereLight(0x8ecae6, 0x1b263b, 0.9);
        this.scene.add(ambient);

        const sun = new THREE.DirectionalLight(0xfff1d0, 2.2);
        sun.position.set(15, 30, 15);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        this.scene.add(sun);
    }

    private setupTestWorld(): void {
        // Suelo de prueba
        const groundGeo = new THREE.PlaneGeometry(60, 60);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        // Bloque placeholder (luego lo reemplazamos por tus .glb)
        const boxGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
        const boxMat = new THREE.MeshStandardMaterial({ color: 0x00f5d4, roughness: 0.3 });
        const box = new THREE.Mesh(boxGeo, boxMat);
        box.position.y = 0.75;
        box.castShadow = true;
        box.name = 'Placeholder_Player';
        this.scene.add(box);
    }

    public start(onUpdate?: (delta: number) => void): void {
        this.onUpdateCallback = onUpdate;
        this.renderer.setAnimationLoop(() => {
            const delta = this.clock.getDelta();
            if (this.onUpdateCallback) this.onUpdateCallback(delta);
            const preview = this.activePlayerPreviewId
                ? this.playerPreviewScenes.get(this.activePlayerPreviewId)
                : undefined;
            if (preview) {
                preview.room.position.copy(preview.character.position);
                this.renderer.render(preview.scene, this.camera);
            } else {
                this.renderer.render(this.scene, this.camera);
            }
        });
    }

    private loadPreviewBackground(playerId: string): string {
        try {
            const saved = localStorage.getItem(this.previewBackgroundKey(playerId));
            return saved && /^#[0-9a-f]{6}$/i.test(saved) ? saved : '#ffffff';
        } catch (error) {
            console.warn('No se pudo leer el fondo guardado del personaje.', error);
            return '#ffffff';
        }
    }

    private previewBackgroundKey(playerId: string): string {
        return `zavotage_preview_background_${encodeURIComponent(playerId)}`;
    }

    private onResize(): void {
        const bounds = this.renderTarget?.getBoundingClientRect();
        const width = bounds ? bounds.width : window.innerWidth;
        const height = bounds ? bounds.height : window.innerHeight;
        if (width <= 0 || height <= 0) return;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }
}