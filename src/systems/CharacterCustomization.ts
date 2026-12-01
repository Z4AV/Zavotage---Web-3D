import * as THREE from 'three';
import { AssetLoader } from '../core/AssetLoader';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DEFAULT_APPEARANCE } from '../types/game.types';
import type { CharacterAppearance } from '../types/game.types';

const STORAGE_KEY = 'zavotage_character_appearance_v1';

export class CharacterCustomization {
    private targetRoot: THREE.Object3D | null = null;
    private appearance: CharacterAppearance;
    private attachedAccessories: Map<string, THREE.Object3D> = new Map();

    constructor() {
        this.appearance = this.loadSavedAppearance();
    }

    public bindCharacter(root: THREE.Object3D): void {
        this.targetRoot = root;

        // Imprime en consola los nombres de mallas y huesos de prueba.glb para que los conozcas
        const meshNames: string[] = [];
        const boneNames: string[] = [];

        root.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) meshNames.push(child.name);
            if ((child as THREE.Bone).isBone) boneNames.push(child.name);
        });

        console.log('Mallas detectadas en rig:', meshNames);
        console.log('Huesos detectados en rig:', boneNames);

        this.applyAll();
    }

    public getAppearance(): CharacterAppearance {
        return { ...this.appearance };
    }

    public updateAppearance(partial: Partial<CharacterAppearance>): void {
        this.appearance = { ...this.appearance, ...partial };
        this.applyAll();
        this.saveAppearance();
    }

    public resetAppearance(): void {
        this.appearance = { ...DEFAULT_APPEARANCE };
        this.applyAll();
        this.saveAppearance();
    }

    public applyAll(): void {
        if (!this.targetRoot) return;

        this.applyAppearanceTo(this.targetRoot, this.appearance);
    }

    public createCharacterPreviewClone(appearance: CharacterAppearance): THREE.Object3D {
        if (!this.targetRoot) {
            throw new Error('El personaje todavía no está cargado; no se puede crear una vista previa.');
        }

        const clone = cloneSkeleton(this.targetRoot);
        clone.traverse((child) => {
            if (!(child as THREE.Mesh).isMesh) return;
            const mesh = child as THREE.Mesh;
            mesh.material = Array.isArray(mesh.material)
                ? mesh.material.map((material) => material.clone())
                : mesh.material.clone();
        });
        clone.rotation.y -= THREE.MathUtils.degToRad(45);
        this.applyAppearanceTo(clone, appearance);
        return clone;
    }

    private applyAppearanceTo(root: THREE.Object3D, appearance: CharacterAppearance): void {
        const skinCol = new THREE.Color(appearance.skinColor);
        const shirtCol = new THREE.Color(appearance.shirtColor);
        const pantsCol = new THREE.Color(appearance.pantsColor);

        root.traverse((child) => {
            if (!(child as THREE.Mesh).isMesh) return;
            const mesh = child as THREE.Mesh;
            const name = mesh.name.toLowerCase();
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

            materials.forEach((mat) => {
                if (!('color' in mat)) return;
                const stdMat = mat as THREE.MeshStandardMaterial;
                const matName = stdMat.name.toLowerCase();

                // Detecta por nombre de malla o de material en Blender
                if (
                    name.includes('torso') ||
                    name.includes('chest') ||
                    name.includes('shirt') ||
                    matName.includes('ropa') ||
                    matName.includes('shirt')
                ) {
                    stdMat.color.copy(shirtCol);
                } else if (
                    name.includes('pelvis') ||
                    name.includes('hip') ||
                    name.includes('pants') ||
                    matName.includes('pants')
                ) {
                    stdMat.color.copy(pantsCol);
                } else if (
                    name.includes('head') ||
                    name.includes('arm') ||
                    name.includes('leg') ||
                    name.includes('hand') ||
                    name.includes('foot') ||
                    matName.includes('piel') ||
                    matName.includes('skin')
                ) {
                    stdMat.color.copy(skinCol);
                }
            });

            // Escala de cabeza si la malla se identifica como cabeza
            if (name.includes('head') || name.includes('cabeza')) {
                mesh.scale.setScalar(appearance.headScale);
            }
        });

        // Escala general del cuerpo
        root.scale.setScalar(appearance.bodyScale);
    }

    public async attachAccessoryToBone(
        loader: AssetLoader,
        boneName: string,
        glbUrl: string | null,
        offset = new THREE.Vector3(0, 0, 0)
    ): Promise<void> {
        if (!this.targetRoot) return;

        // Limpia accesorio previo en ese slot
        const existing = this.attachedAccessories.get(boneName);
        if (existing && existing.parent) {
            existing.parent.remove(existing);
            this.attachedAccessories.delete(boneName);
        }

        if (!glbUrl) return;

        let targetBone: THREE.Object3D | null = null;
        this.targetRoot.traverse((child) => {
            if (child.name.toLowerCase().includes(boneName.toLowerCase())) {
                targetBone = child;
            }
        });

        if (!targetBone) {
            console.warn(`No se encontró el hueso "${boneName}" para acoplar accesorio.`);
            return;
        }

        const accessory = await loader.cloneModel(glbUrl);
        accessory.position.copy(offset);
        (targetBone as THREE.Object3D).add(accessory);
        this.attachedAccessories.set(boneName, accessory);
    }

    private saveAppearance(): void {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.appearance));
        } catch {
            // Ignora si el almacenamiento está bloqueado
        }
    }

    private loadSavedAppearance(): CharacterAppearance {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return { ...DEFAULT_APPEARANCE };
            return { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) };
        } catch {
            return { ...DEFAULT_APPEARANCE };
        }
    }
}
