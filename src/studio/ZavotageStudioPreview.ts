import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type PreviewAxis = 'x' | 'y' | 'z';

export class ZavotageStudioPreview {
  private readonly scene = new THREE.Scene();
  private readonly loader = new GLTFLoader();
  private host?: HTMLElement;
  private emptyMessage?: HTMLElement;
  private status?: HTMLElement;
  private renderer?: THREE.WebGLRenderer;
  private camera?: THREE.PerspectiveCamera;
  private controls?: OrbitControls;
  private resizeObserver?: ResizeObserver;
  private model?: THREE.Object3D;
  private readonly originalWireframes = new Map<THREE.Material, boolean>();
  private wireframe = false;
  private disposed = false;
  private loadGeneration = 0;

  public mount(host: HTMLElement, status?: HTMLElement): void {
    this.host = host;
    this.status = status;
    this.emptyMessage = host.querySelector<HTMLElement>('[data-role="preview-empty"]') ?? undefined;
    this.scene.background = new THREE.Color('#050505');
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.01, 10000);
    this.camera.position.set(4, 3, 5);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.setAttribute('aria-label', 'Visor 3D del modelo');
    host.prepend(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xfff3d7, 1.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 3);
    keyLight.position.set(5, 8, 6);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xd4af37, 1.1);
    fillLight.position.set(-5, 3, -4);
    this.scene.add(fillLight);
    const grid = new THREE.GridHelper(20, 40, 0x70591e, 0x29251b);
    grid.position.y = -0.002;
    this.scene.add(grid);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.target.set(0, 0.5, 0);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
    this.renderer.setAnimationLoop(() => {
      this.controls?.update();
      if (this.camera && this.renderer) this.renderer.render(this.scene, this.camera);
    });
  }

  public async loadFile(file: File): Promise<void> {
    if (!file.name.toLowerCase().endsWith('.glb')) {
      throw new Error('Selecciona un archivo con extensión .glb.');
    }
    const generation = ++this.loadGeneration;
    this.setStatus(`Cargando ${file.name}…`);
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      this.loader.parse(buffer, '', resolve, reject);
    });
    if (this.disposed || generation !== this.loadGeneration) {
      this.disposeObject(gltf.scene);
      return;
    }
    this.removeModel();
    this.model = gltf.scene;
    this.model.name = file.name.replace(/\.glb$/i, '') || 'Modelo GLB';
    this.scene.add(this.model);
    this.originalWireframes.clear();
    this.wireframe = false;
    this.model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if ('wireframe' in material && typeof material.wireframe === 'boolean') {
          this.originalWireframes.set(material, material.wireframe);
        }
      });
    });
    if (this.emptyMessage) this.emptyMessage.hidden = true;
    this.resetCamera();
    this.setStatus(`${file.name} cargado en el visor.`);
  }

  public setCameraView(axis: PreviewAxis): void {
    if (!this.camera || !this.controls) return;
    const target = this.controls.target.clone();
    const distance = this.camera.position.distanceTo(target) || 4;
    const direction = axis === 'x'
      ? new THREE.Vector3(1, 0, 0)
      : axis === 'y'
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(0, 0, 1);
    this.camera.up.copy(axis === 'y' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0));
    this.camera.position.copy(target).addScaledVector(direction, distance);
    this.camera.lookAt(target);
    this.controls.update();
  }

  public resetCamera(): void {
    if (!this.camera || !this.controls) return;
    if (!this.model) {
      this.controls.target.set(0, 0.5, 0);
      this.camera.position.set(4, 3, 5);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.controls.target);
      this.controls.update();
      return;
    }
    const bounds = new THREE.Box3().setFromObject(this.model);
    const center = bounds.isEmpty() ? new THREE.Vector3(0, 0.5, 0) : bounds.getCenter(new THREE.Vector3());
    const size = bounds.isEmpty() ? new THREE.Vector3(1, 1, 1) : bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 0.5);
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * 1.25;
    this.controls.target.copy(center);
    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(center).add(new THREE.Vector3(1, 0.72, 1).normalize().multiplyScalar(distance));
    this.camera.near = Math.max(distance / 1000, 0.01);
    this.camera.far = Math.max(distance * 100, 1000);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(center);
    this.controls.update();
  }

  public toggleWireframe(): boolean {
    this.wireframe = !this.wireframe;
    this.originalWireframes.forEach((original, material) => {
      if ('wireframe' in material && typeof material.wireframe === 'boolean') {
        material.wireframe = this.wireframe || original;
        material.needsUpdate = true;
      }
    });
    this.setStatus(`Wireframe ${this.wireframe ? 'activado' : 'desactivado'}.`);
    return this.wireframe;
  }

  public toggleAutoRotate(): boolean {
    if (!this.controls) return false;
    this.controls.autoRotate = !this.controls.autoRotate;
    this.setStatus(`Auto-rotar ${this.controls.autoRotate ? 'activado' : 'desactivado'}.`);
    return this.controls.autoRotate;
  }

  public async captureThumbnail(): Promise<Blob> {
    if (!this.model || !this.renderer || !this.camera) {
      throw new Error('Carga un modelo antes de tomar la foto para tienda.');
    }
    this.controls?.update();
    const canvas = this.renderer.domElement;
    let webpError: unknown;
    try {
      return await this.renderAndCapture('image/webp', 0.85);
    } catch (error) {
      webpError = error;
      console.warn('La captura WebP directa falló; intentando conversión desde PNG.', error);
    }

    let pngError: unknown;
    try {
      const png = await this.renderAndCapture('image/png');
      return await this.convertPngToWebP(png, canvas.width, canvas.height);
    } catch (error) {
      pngError = error;
    }

    console.error('Fallaron la captura WebP directa y el fallback PNG.', { webpError, pngError });
    throw new Error(
      `No se pudo capturar la miniatura. WebP: ${this.errorMessage(webpError)}. PNG/fallback: ${this.errorMessage(pngError)}.`,
    );
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loadGeneration += 1;
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.renderer?.setAnimationLoop(null);
    this.renderer?.dispose();
    this.removeModel();
    this.scene.clear();
    this.renderer?.domElement.remove();
    this.host = undefined;
    this.emptyMessage = undefined;
    this.status = undefined;
  }

  private resize(): void {
    const width = this.host?.clientWidth ?? 0;
    const height = this.host?.clientHeight ?? 0;
    if (!width || !height || !this.renderer || !this.camera) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error(`canvas.toBlob devolvió null para ${type}.`));
            return;
          }
          if (blob.type !== type) {
            reject(new Error(`Se solicitó ${type}, pero el navegador devolvió ${blob.type || 'un tipo vacío'}.`));
            return;
          }
          resolve(blob);
        }, type, quality);
      } catch (error) {
        reject(error);
      }
    });
  }

  private renderAndCapture(type: string, quality?: number): Promise<Blob> {
    if (!this.renderer || !this.camera) throw new Error('El renderer 3D no está disponible.');
    const canvas = this.renderer.domElement;
    this.renderer.render(this.scene, this.camera);
    return this.canvasToBlob(canvas, type, quality);
  }

  private async convertPngToWebP(png: Blob, width: number, height: number): Promise<Blob> {
    const bitmap = await createImageBitmap(png);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    try {
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('No se pudo crear el contexto 2D para convertir el PNG a WebP.');
      context.drawImage(bitmap, 0, 0, width, height);
      return await this.canvasToBlob(canvas, 'image/webp', 0.85);
    } finally {
      bitmap.close();
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private removeModel(): void {
    if (!this.model) return;
    this.scene.remove(this.model);
    this.disposeObject(this.model);
    this.model = undefined;
  }

  private disposeObject(root: THREE.Object3D): void {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        Object.values(material).forEach((value) => {
          if (value instanceof THREE.Texture) value.dispose();
        });
        material.dispose();
      });
    });
  }

  private setStatus(message: string): void {
    if (this.status) this.status.textContent = message;
  }
}
