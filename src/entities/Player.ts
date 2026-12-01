import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { AssetLoader } from '../core/AssetLoader';
import { InputManager } from '../core/InputManager';
import { PhysicsWorld } from '../studio/PhysicsWorld';

export class Player {
    public readonly object: THREE.Group;
    public body?: CANNON.Body;
    private physics?: PhysicsWorld;
    private mixer?: THREE.AnimationMixer;
    private actions: Map<string, THREE.AnimationAction> = new Map();
    private currentAnim: string | null = null;

    // Movimiento y orientación del personaje
    private moveSpeed = 7.5;
    private modelYawOffset = -Math.PI / 2;
    private capsuleHalfHeight = 0.875;

    // Cámara orbital alrededor del personaje (más alejada para encuadre amplio)
    private cameraYaw = 0;
    private cameraPitch = 0.42;
    private cameraDistance = 17;
    private readonly gameplayCameraDistance = 17;
    private previewCameraDistance = 17;
    private previewLookAtOffset = 1.8;
    private isMenuPreview = false;
    private lookSensitivity = 0.006;

    constructor() {
        this.object = new THREE.Group();
        this.object.name = 'Player_Rig';
    }

    public attachPhysics(physics: PhysicsWorld): void {
        this.physics = physics;
        this.body = physics.createPlayerBody(0.42, this.capsuleHalfHeight * 2, 70);
        this.syncBodyToObject();
    }

    public syncBodyToObject(): void {
        if (!this.body) return;
        this.body.position.set(
            this.object.position.x,
            this.object.position.y + this.capsuleHalfHeight,
            this.object.position.z
        );
        this.body.velocity.set(0, 0, 0);
        this.body.angularVelocity.set(0, 0, 0);
    }

    public async loadRig(loader: AssetLoader, url: string): Promise<void> {
        const gltf = await loader.loadGLB(url);
        const model = await loader.cloneModel(url);

        model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
            }
        });

        this.object.add(model);
        model.updateMatrixWorld(true);
        const modelBounds = new THREE.Box3().setFromObject(model);
        const modelSize = modelBounds.getSize(new THREE.Vector3());
        if (modelSize.y > 0) {
            this.previewLookAtOffset =
                modelBounds.getCenter(new THREE.Vector3()).y + modelSize.y * 0.04;
            this.previewCameraDistance = Math.max(
                3.6,
                modelSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(35)) * 0.72)
            );
            if (this.isMenuPreview) this.cameraDistance = this.previewCameraDistance;
        }

        if (gltf.animations && gltf.animations.length > 0) {
            this.mixer = new THREE.AnimationMixer(model);
            gltf.animations.forEach((clip, index) => {
                const name = clip.name || `Anim_${index}`;
                const action = this.mixer!.clipAction(clip);
                this.actions.set(name, action);
            });

            console.log('Animaciones encontradas en prueba.glb:', Array.from(this.actions.keys()));
            const firstKey = this.actions.keys().next().value;
            if (firstKey) this.playAnimation(firstKey);
        }
    }

    public playAnimation(name: string): void {
        if (this.currentAnim === name) return;
        const target = this.actions.get(name);
        if (!target) return;

        this.actions.forEach((action) => {
            if (action !== target) action.fadeOut(0.2);
        });
        target.reset().fadeIn(0.2).play();
        this.currentAnim = name;
    }

    public setMenuPreview(enabled: boolean): void {
        this.isMenuPreview = enabled;
        this.cameraDistance = enabled ? this.previewCameraDistance : this.gameplayCameraDistance;
        if (!enabled) this.syncBodyToObject();
    }

    public update(
        delta: number,
        input: InputManager,
        camera: THREE.Camera,
        getGroundHeight?: (x: number, z: number) => number | null
    ): void {
        // 1. Girar cámara al arrastrar con clic izquierdo
        const { dx, dy } = input.consumeDragDelta();
        this.cameraYaw -= dx * this.lookSensitivity;
        this.cameraPitch = THREE.MathUtils.clamp(
            this.cameraPitch + dy * this.lookSensitivity,
            0.12,
            1.25
        );

        // 2. Movimiento relativo a la dirección horizontal de la cámara
        const { x, z } = this.isMenuPreview
            ? { x: 0, z: 0 }
            : input.getMovementAxis();
        const isMoving = x !== 0 || z !== 0;

        if (isMoving) {
            const forward = new THREE.Vector3(
                -Math.sin(this.cameraYaw),
                0,
                -Math.cos(this.cameraYaw)
            ).normalize();

            const right = new THREE.Vector3(
                Math.cos(this.cameraYaw),
                0,
                -Math.sin(this.cameraYaw)
            ).normalize();

            const moveDir = new THREE.Vector3()
                .addScaledVector(right, x)
                .addScaledVector(forward, -z);

            if (moveDir.lengthSq() > 0) {
                moveDir.normalize();
                const nextX = this.object.position.x + moveDir.x * this.moveSpeed * delta;
                const nextZ = this.object.position.z + moveDir.z * this.moveSpeed * delta;

                // Solo avanza en XZ si existe suelo de la isla debajo del siguiente paso
                const nextGroundY = getGroundHeight
                    ? getGroundHeight(nextX, nextZ)
                    : this.object.position.y;

                if (nextGroundY !== null) {
                    if (this.body) {
                        this.body.velocity.x = moveDir.x * this.moveSpeed;
                        this.body.velocity.z = moveDir.z * this.moveSpeed;
                    } else {
                        this.object.position.x = nextX;
                        this.object.position.z = nextZ;
                    }
                } else if (this.body) {
                    this.body.velocity.x = 0;
                    this.body.velocity.z = 0;
                }

                // Gira suavemente hacia donde camina aplicando tu ajuste de -Math.PI / 2
                const targetAngle = Math.atan2(moveDir.x, moveDir.z) + this.modelYawOffset;
                const currentQuat = this.object.quaternion.clone();
                const targetQuat = new THREE.Quaternion().setFromAxisAngle(
                    new THREE.Vector3(0, 1, 0),
                    targetAngle
                );
                currentQuat.slerp(targetQuat, Math.min(1, delta * 14));
                this.object.quaternion.copy(currentQuat);
            }
        } else if (this.body) {
            this.body.velocity.x = 0;
            this.body.velocity.z = 0;
        }

        // 3. Ajusta la altura Y para que los pies sigan el relieve del mapa o el cuerpo físico
        if (this.body && this.physics && !this.isMenuPreview) {
            const groundY = getGroundHeight
                ? getGroundHeight(this.body.position.x, this.body.position.z)
                : null;

            const syncedY =
                groundY !== null
                    ? Math.max(groundY, this.body.position.y - this.capsuleHalfHeight)
                    : this.body.position.y - this.capsuleHalfHeight;

            this.object.position.x = this.body.position.x;
            this.object.position.z = this.body.position.z;
            this.object.position.y = THREE.MathUtils.lerp(
                this.object.position.y,
                syncedY,
                Math.min(1, delta * 20)
            );
        } else if (getGroundHeight && !this.isMenuPreview) {
            const groundY = getGroundHeight(this.object.position.x, this.object.position.z);
            if (groundY !== null) {
                this.object.position.y = THREE.MathUtils.lerp(
                    this.object.position.y,
                    groundY,
                    Math.min(1, delta * 20)
                );
            }
        }

        // 4. Calcula posición orbital de la cámara y enfoca al personaje
        const targetPos = new THREE.Vector3(
            this.object.position.x,
            this.object.position.y + (this.isMenuPreview ? this.previewLookAtOffset : 1.8),
            this.object.position.z
        );

        const horizDist = Math.cos(this.cameraPitch) * this.cameraDistance;
        const vertDist = Math.sin(this.cameraPitch) * this.cameraDistance;

        const desiredCamPos = new THREE.Vector3(
            targetPos.x + Math.sin(this.cameraYaw) * horizDist,
            targetPos.y + vertDist,
            targetPos.z + Math.cos(this.cameraYaw) * horizDist
        );

        camera.position.lerp(desiredCamPos, Math.min(1, delta * 12));
        camera.lookAt(targetPos);

        // 5. Avanza la animación del esqueleto si el modelo tiene clips
        this.mixer?.update(delta);
    }
}