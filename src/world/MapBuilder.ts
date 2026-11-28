import * as THREE from 'three';
import { AssetLoader } from '../core/AssetLoader';

export class MapBuilder {
    public readonly root: THREE.Group;
    public readonly spawnPoint: THREE.Vector3;
    public readonly groundMeshes: THREE.Object3D[] = [];
    private raycaster = new THREE.Raycaster();
    private downDir = new THREE.Vector3(0, -1, 0);
    private mapScale: number;

    constructor(mapScale = 5) {
        this.root = new THREE.Group();
        this.root.name = 'Lobby_Map_Root';
        this.spawnPoint = new THREE.Vector3(0, 2, 0);
        this.mapScale = mapScale;
    }

    public async buildFromGLB(
        loader: AssetLoader,
        url: string,
        onProgress?: (percent: number) => void
    ): Promise<void> {
        const mapObject = await loader.cloneModel(url);
        await loader.loadGLB(url, onProgress);

        this.root.clear();
        this.groundMeshes.length = 0;

        // Expande el tamaño de la isla
        this.root.scale.setScalar(this.mapScale);

        let customSpawn: THREE.Object3D | null = null;

        mapObject.traverse((child) => {
            if (child.name.toLowerCase().includes('spawn')) {
                customSpawn = child;
            }

            if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                this.groundMeshes.push(mesh);
            }
        });

        this.root.add(mapObject);
        this.root.updateMatrixWorld(true);

        if (customSpawn) {
            (customSpawn as THREE.Object3D).getWorldPosition(this.spawnPoint);
        } else {
            // Centra sobre la isla y busca el suelo exacto con raycast
            const box = new THREE.Box3().setFromObject(this.root);
            if (!box.isEmpty()) {
                const center = new THREE.Vector3();
                box.getCenter(center);
                const groundY = this.getGroundHeightAt(center.x, center.z);
                this.spawnPoint.set(center.x, groundY ?? box.max.y, center.z);
            }
        }
    }

    public getGroundHeightAt(x: number, z: number): number | null {
        if (this.groundMeshes.length === 0) return null;

        // Lanza un rayo desde muy arriba hacia abajo en (x, z)
        this.raycaster.set(new THREE.Vector3(x, 500, z), this.downDir);
        const hits = this.raycaster.intersectObjects(this.groundMeshes, true);

        if (hits.length > 0) {
            return hits[0].point.y;
        }
        return null;
    }
}