import * as CANNON from 'cannon-es';
import * as THREE from 'three';

export interface PhysicsBodyEntry {
    uid: string;
    body: CANNON.Body;
}

export class PhysicsWorld {
    public readonly world: CANNON.World;
    public readonly defaultMaterial: CANNON.Material;
    public readonly playerMaterial: CANNON.Material;
    private entries: Map<string, PhysicsBodyEntry[]> = new Map();
    private accumulator = 0;
    private readonly fixedTimeStep = 1 / 60;

    constructor(gravityY = -18.0) {
        this.world = new CANNON.World();
        this.world.gravity.set(0, gravityY, 0);
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        (this.world.solver as CANNON.GSSolver).iterations = 10;

        this.defaultMaterial = new CANNON.Material('zavotage_surface');
        this.playerMaterial = new CANNON.Material('zavotage_player');

        const worldContact = new CANNON.ContactMaterial(
            this.defaultMaterial,
            this.defaultMaterial,
            { friction: 0.35, restitution: 0.05 }
        );

        // Fricción 0 en el contacto jugador-pared para que no se quede pegado a muros al caminar
        const playerContact = new CANNON.ContactMaterial(
            this.playerMaterial,
            this.defaultMaterial,
            { friction: 0.0, restitution: 0.0 }
        );

        this.world.addContactMaterial(worldContact);
        this.world.addContactMaterial(playerContact);
        this.world.defaultContactMaterial = worldContact;
    }

    public step(delta: number): void {
        const clampedDelta = Math.min(delta, 0.05);
        this.accumulator += clampedDelta;

        while (this.accumulator >= this.fixedTimeStep) {
            this.world.step(this.fixedTimeStep);
            this.accumulator -= this.fixedTimeStep;
        }
    }

    /**
     * Crea un cuerpo físico tipo cápsula vertical con rotación bloqueada
     * para el jugador (no rueda al chocar y desliza limpio contra paredes).
     */
    public createPlayerBody(radius = 0.42, totalHeight = 1.75, mass = 70): CANNON.Body {
        const body = new CANNON.Body({
            mass,
            material: this.playerMaterial,
            fixedRotation: true,
            linearDamping: 0.08,
            allowSleep: false,
        });

        const cylinderHeight = Math.max(0.2, totalHeight - radius * 2);
        const cylinderShape = new CANNON.Cylinder(radius, radius, cylinderHeight, 12);
        const topSphere = new CANNON.Sphere(radius);
        const bottomSphere = new CANNON.Sphere(radius);

        body.addShape(cylinderShape, new CANNON.Vec3(0, 0, 0));
        body.addShape(topSphere, new CANNON.Vec3(0, cylinderHeight * 0.5, 0));
        body.addShape(bottomSphere, new CANNON.Vec3(0, -cylinderHeight * 0.5, 0));

        body.position.set(0, 3, 0);
        this.world.addBody(body);
        return body;
    }

    /**
     * Verifica mediante contactos activos de Cannon si el jugador tiene apoyo debajo
     * para habilitar el salto real.
     */
    public isBodyGrounded(playerBody: CANNON.Body): boolean {
        const contactNormal = new CANNON.Vec3();
        const upAxis = new CANNON.Vec3(0, 1, 0);

        for (const contact of this.world.contacts) {
            if (contact.bi === playerBody || contact.bj === playerBody) {
                if (contact.bi === playerBody) {
                    contact.ni.negate(contactNormal);
                } else {
                    contactNormal.copy(contact.ni);
                }

                if (contactNormal.dot(upAxis) > 0.45) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Suelo invisible de seguridad para el Lobby o salas sin piso propio.
     */
    public registerSafetyFloor(uid = 'lobby_safety_floor', y = 0): void {
        this.removeObjectBodies(uid);
        const body = new CANNON.Body({
            mass: 0,
            material: this.defaultMaterial,
            position: new CANNON.Vec3(0, y - 0.5, 0),
        });
        body.addShape(new CANNON.Box(new CANNON.Vec3(250, 0.5, 250)));
        this.world.addBody(body);
        this.entries.set(uid, [{ uid, body }]);
    }

    public registerStaticObject(
        uid: string,
        root: THREE.Object3D,
        options?: { useTrimesh?: boolean; maxTrimeshTriangles?: number }
    ): void {
        this.removeObjectBodies(uid);

        root.updateWorldMatrix(true, true);
        const createdBodies: CANNON.Body[] = [];
        const maxTris = options?.maxTrimeshTriangles ?? 4500;

        root.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh || !mesh.geometry) return;

            const posAttr = mesh.geometry.getAttribute('position');
            if (!posAttr || posAttr.count === 0) return;

            const triangleCount = mesh.geometry.index
                ? Math.floor(mesh.geometry.index.count / 3)
                : Math.floor(posAttr.count / 3);

            const shouldUseTrimesh =
                options?.useTrimesh === true && triangleCount > 0 && triangleCount <= maxTris;

            if (shouldUseTrimesh) {
                const trimeshShape = this.createTrimeshFromGeometry(mesh.geometry, mesh.matrixWorld);
                if (trimeshShape) {
                    const body = new CANNON.Body({
                        mass: 0,
                        material: this.defaultMaterial,
                    });
                    body.addShape(trimeshShape);
                    this.world.addBody(body);
                    createdBodies.push(body);
                    return;
                }
            }

            const box = new THREE.Box3().setFromObject(mesh);
            if (box.isEmpty()) return;

            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);

            const halfExtents = new CANNON.Vec3(
                Math.max(0.05, size.x * 0.5),
                Math.max(0.05, size.y * 0.5),
                Math.max(0.05, size.z * 0.5)
            );

            const body = new CANNON.Body({
                mass: 0,
                material: this.defaultMaterial,
                position: new CANNON.Vec3(center.x, center.y, center.z),
            });
            body.addShape(new CANNON.Box(halfExtents));
            this.world.addBody(body);
            createdBodies.push(body);
        });

        if (createdBodies.length > 0) {
            this.entries.set(
                uid,
                createdBodies.map((body) => ({ uid, body }))
            );
        }
    }

    public removeObjectBodies(uid: string): void {
        const list = this.entries.get(uid);
        if (!list) return;

        for (const item of list) {
            this.world.removeBody(item.body);
        }
        this.entries.delete(uid);
    }

    public clearAllStaticBodies(): void {
        this.entries.forEach((list) => {
            for (const item of list) {
                this.world.removeBody(item.body);
            }
        });
        this.entries.clear();
    }

    private createTrimeshFromGeometry(
        geometry: THREE.BufferGeometry,
        worldMatrix: THREE.Matrix4
    ): CANNON.Trimesh | null {
        const posAttr = geometry.getAttribute('position');
        if (!posAttr) return null;

        const vertices: number[] = [];
        const indices: number[] = [];
        const tempVec = new THREE.Vector3();

        for (let i = 0; i < posAttr.count; i++) {
            tempVec.fromBufferAttribute(posAttr, i).applyMatrix4(worldMatrix);
            vertices.push(tempVec.x, tempVec.y, tempVec.z);
        }

        if (geometry.index) {
            const idxArr = geometry.index.array;
            for (let i = 0; i < idxArr.length; i++) {
                indices.push(idxArr[i]);
            }
        } else {
            for (let i = 0; i < posAttr.count; i++) {
                indices.push(i);
            }
        }

        if (vertices.length < 9 || indices.length < 3) return null;
        return new CANNON.Trimesh(vertices, indices);
    }
}