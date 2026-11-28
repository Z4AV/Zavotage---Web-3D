import * as THREE from 'three';

export class Engine {
    public scene: THREE.Scene;
    public camera: THREE.PerspectiveCamera;
    public renderer: THREE.WebGLRenderer;
    private clock: THREE.Clock;
    private onUpdateCallback?: (delta: number) => void;

    constructor(container: HTMLElement) {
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
            this.renderer.render(this.scene, this.camera);
        });
    }

    private onResize(): void {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
}