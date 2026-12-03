import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

export class AssetLoader {
    private loader: GLTFLoader;
    private cache: Map<string, GLTF>;

    constructor() {
        this.loader = new GLTFLoader();
        this.cache = new Map();
    }

    public async loadGLB(
        url: string,
        onProgress?: (percent: number) => void
    ): Promise<GLTF> {
        const cached = this.cache.get(url);
        if (cached) {
            onProgress?.(100);
            return cached;
        }

        return new Promise((resolve, reject) => {
            this.loader.load(
                url,
                (gltf) => {
                    this.cache.set(url, gltf);
                    onProgress?.(100);
                    resolve(gltf);
                },
                (event) => {
                    if (event.total > 0 && onProgress) {
                        const percent = Math.round((event.loaded / event.total) * 100);
                        onProgress(percent);
                    }
                },
                (error) => {
                    reject(new Error(`Error al cargar el modelo GLB "${url}": ${String(error)}`));
                }
            );
        });
    }

    public async cloneModel(url: string): Promise<THREE.Object3D> {
        const gltf = await this.loadGLB(url);
        const scene = cloneSkeleton(gltf.scene);

        scene.traverse((object) => {
            if (object instanceof THREE.Mesh) {
                object.material = Array.isArray(object.material)
                    ? object.material.map((material) => material.clone())
                    : object.material.clone();
            }
        });

        return scene;
    }

    public clearCache(): void {
        const geometries = new Set<THREE.BufferGeometry>();
        const materials = new Set<THREE.Material>();
        const textures = new Set<THREE.Texture>();

        this.cache.forEach((gltf) => {
            gltf.scene.traverse((object) => {
                if (!(object instanceof THREE.Mesh)) return;
                geometries.add(object.geometry);
                const mats = Array.isArray(object.material) ? object.material : [object.material];
                mats.forEach((mat) => {
                    if (!mat) return;
                    materials.add(mat);
                    Object.values(mat).forEach((value) => {
                        if (value instanceof THREE.Texture) textures.add(value);
                    });
                });
            });
        });

        textures.forEach((texture) => texture.dispose());
        materials.forEach((material) => material.dispose());
        geometries.forEach((geometry) => geometry.dispose());
        this.cache.clear();
    }
}