import * as THREE from 'three';
import { WebIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';

type TransformMode = 'translate' | 'rotate' | 'scale';

export class ZavotageModelEditor {
  private readonly scene = new THREE.Scene();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly loader = new GLTFLoader();
  private readonly exporter = new GLTFExporter();
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly materials = new Set<THREE.Material>();
  private root!: HTMLDivElement;
  private canvasHost!: HTMLDivElement;
  private status!: HTMLDivElement;
  private info!: HTMLDivElement;
  private materialList!: HTMLDivElement;
  private selectionName!: HTMLDivElement;
  private colorInput!: HTMLInputElement;
  private metalnessInput!: HTMLInputElement;
  private roughnessInput!: HTMLInputElement;
  private textureInput!: HTMLInputElement;
  private renderer!: THREE.WebGLRenderer;
  private camera!: THREE.PerspectiveCamera;
  private orbit!: OrbitControls;
  private transform!: TransformControls;
  private resizeObserver!: ResizeObserver;
  private sky?: Sky;
  private keyLight?: THREE.DirectionalLight;
  private envMapRenderTarget?: THREE.WebGLRenderTarget;
  private sculptActive = false;
  private smoothActive = false;
  private isSculpting = false;
  private handleCanvasPointerDown?: (event: PointerEvent) => void;
  private handleWindowPointerMove?: (event: PointerEvent) => void;
  private handleWindowPointerUp?: () => void;
  private sculptRadius = 1.25;
  private sculptStrength = 0.06;
  private sculptRadiusInput?: HTMLInputElement;
  private sculptRadiusOutput?: HTMLOutputElement;
  private sculptStrengthInput?: HTMLInputElement;
  private sculptStrengthOutput?: HTMLOutputElement;
  private modelRoot?: THREE.Object3D;
  private modelSizeBytes = 0;
  private selectedMesh?: THREE.Mesh;
  private selectedMaterial?: THREE.Material;
  private optimizedGlb?: Uint8Array;
  private optimizedBefore = false;
  private disposed = false;

  public mount(container: HTMLElement, onExit: () => void): void {
    this.injectStyles();
    this.root = document.createElement('div');
    this.root.className = 'zv-model-editor';
    this.root.innerHTML = `
      <header class="zv-model-header">
        <div><strong>ZAVOTAGE <span>STUDIO</span></strong><small>EDITOR DE MODELOS GLB</small></div>
        <div class="zv-model-header-actions">
          <button type="button" class="zv-model-button" data-action="back">VOLVER AL STUDIO</button>
          <button type="button" class="zv-model-button" data-action="close">CERRAR</button>
        </div>
      </header>
      <main class="zv-model-workspace">
        <aside class="zv-model-panel zv-model-left">
          <section>
            <h2>ACTIVO</h2>
            <button type="button" class="zv-model-import" data-action="import">
              <span>＋</span><b>Importar archivo .GLB</b><small>Haz clic o arrastra el archivo</small>
            </button>
            <input class="zv-model-file" type="file" accept=".glb,model/gltf-binary" data-role="model-file" />
          </section>
          <section>
            <h2>INFORMACIÓN TÉCNICA</h2>
            <div class="zv-model-info" data-role="info"></div>
          </section>
          <section class="zv-model-materials-section">
            <h2>MATERIALES <span data-role="material-count">0</span></h2>
            <div class="zv-model-material-list" data-role="materials"></div>
          </section>
        </aside>
        <section class="zv-model-viewport">
 <div class="zv-model-toolbar">
            <span>VISTA 3D <i>·</i> ORBITAR / ZOOM</span>
            <div class="zv-model-modes">
              <button type="button" data-time="morning" title="Luz de mañana">MAÑANA</button>
              <button type="button" data-time="noon" title="Luz de mediodía">MEDiodía</button>
              <button type="button" data-time="sunset" title="Luz de atardecer">ATARDECER</button>
           <button type="button" data-mode="translate" title="Mover">MOVER</button>
              <button type="button" data-mode="rotate" title="Girar">GIRAR</button>
             <button type="button" data-mode="scale" title="Escalar">ESCALAR</button>
              <button type="button" data-mode="sculpt" title="Esculpir relieve en malla seleccionada">ESCULPIR</button>
              <button type="button" data-mode="smooth" title="Suavizar relieve en malla seleccionada">SUAVIZAR</button>
            </div>
          </div>
          <div class="zv-model-canvas" data-role="canvas">
            <div class="zv-model-empty" data-role="empty">
              <b>ARRASTRA TU MODELO .GLB AQUÍ</b>
              <span>o utiliza Importar archivo en el panel técnico</span>
            </div>
          </div>
          <div class="zv-model-status" role="status" aria-live="polite" data-role="status">Listo para importar un modelo.</div>
        </section>
        <aside class="zv-model-panel zv-model-right">
          <section>
            <h2>SELECCIÓN</h2>
            <div class="zv-model-selection" data-role="selection">Ningún objeto seleccionado</div>
          </section>
          <section>
            <h2>HERRAMIENTAS</h2>
        <div class="zv-model-tools">
              <button type="button" data-mode="translate">↔ Mover</button>
              <button type="button" data-mode="rotate">⟳ Girar</button>
              <button type="button" data-mode="scale">⤢ Escalar</button>
              <button type="button" data-action="duplicate">＋ Duplicar</button>
            <button type="button" data-action="snap-floor">⤓ Al suelo Y=0</button>
              <button type="button" data-action="center-xz">⌖ Centrar XZ</button>
              <button type="button" data-action="create-terrain">⛰ + Terreno</button>
              <button type="button" class="zv-model-danger" data-action="delete">− Eliminar</button>
            </div>
            <label class="zv-model-field">Radio Brocha <output data-role="sculpt-radius-value">1.25m</output>
              <input type="range" data-role="sculpt-radius" min="0.25" max="5" step="0.05" value="1.25" />
            </label>
            <label class="zv-model-field">Fuerza Brocha <output data-role="sculpt-strength-value">0.06</output>
              <input type="range" data-role="sculpt-strength" min="0.01" max="0.25" step="0.01" value="0.06" />
            </label>
          </section>
          <section>
            <h2>MATERIAL</h2>
            <label class="zv-model-field">Color
              <input type="color" data-role="color" value="#d4af37" disabled />
            </label>
            <label class="zv-model-field">Metalness <output data-role="metalness-value">—</output>
              <input type="range" min="0" max="1" step="0.01" data-role="metalness" disabled />
            </label>
            <label class="zv-model-field">Roughness <output data-role="roughness-value">—</output>
              <input type="range" min="0" max="1" step="0.01" data-role="roughness" disabled />
            </label>
            <button type="button" class="zv-model-button zv-model-texture-button" data-action="texture" disabled>SUBIR TEXTURA PNG / JPG</button>
            <input class="zv-model-file" type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" data-role="texture-file" />
            <small class="zv-model-hint" data-role="material-hint">Selecciona un material compatible para editarlo.</small>
          </section>
          <section>
            <h2>OPTIMIZACIÓN</h2>
            <p class="zv-model-description">Convierte a WebP y limita las texturas a 1024 px con glTF-Transform.</p>
            <button type="button" class="zv-model-button zv-model-optimize" data-action="optimize">OPTIMIZAR .GLB</button>
          </section>
        </aside>
      </main>
      <footer class="zv-model-footer">
        <span>ZAVOTAGE <b>·</b> EDITOR 3D</span>
        <button type="button" class="zv-model-export" data-action="export">EXPORTAR GLB ↓</button>
      </footer>
    `;
    container.replaceChildren(this.root);

    this.canvasHost = this.requireElement<HTMLDivElement>('[data-role="canvas"]');
    this.status = this.requireElement<HTMLDivElement>('[data-role="status"]');
    this.info = this.requireElement<HTMLDivElement>('[data-role="info"]');
    this.materialList = this.requireElement<HTMLDivElement>('[data-role="materials"]');
    this.selectionName = this.requireElement<HTMLDivElement>('[data-role="selection"]');
    this.colorInput = this.requireElement<HTMLInputElement>('[data-role="color"]');
    this.metalnessInput = this.requireElement<HTMLInputElement>('[data-role="metalness"]');
    this.roughnessInput = this.requireElement<HTMLInputElement>('[data-role="roughness"]');
    this.textureInput = this.requireElement<HTMLInputElement>('[data-role="texture-file"]');
    this.bindActions(onExit);
    this.initializeScene();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sculptActive = false;
    this.smoothActive = false;
    this.isSculpting = false;
    if (this.handleCanvasPointerDown) {
      this.renderer?.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
      this.handleCanvasPointerDown = undefined;
    }
    if (this.handleWindowPointerMove) {
      window.removeEventListener('pointermove', this.handleWindowPointerMove);
      this.handleWindowPointerMove = undefined;
    }
    if (this.handleWindowPointerUp) {
      window.removeEventListener('pointerup', this.handleWindowPointerUp);
      this.handleWindowPointerUp = undefined;
    }
    this.resizeObserver?.disconnect();
    this.orbit?.dispose();
    this.transform?.dispose();
    this.renderer?.setAnimationLoop(null);
    this.renderer?.dispose();
    this.disposeObject(this.modelRoot);
    if (this.sky) {
      this.sky.geometry.dispose();
      (this.sky.material as THREE.Material).dispose();
      this.sky = undefined;
    }
    if (this.envMapRenderTarget) {
      this.envMapRenderTarget.dispose();
      this.envMapRenderTarget = undefined;
      this.scene.environment = null;
    }
    this.scene.clear();
    this.root?.replaceChildren();
  }

  private bindActions(onExit: () => void): void {
    this.root.querySelector('[data-action="back"]')?.addEventListener('click', onExit);
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', onExit);
    this.root.querySelector('[data-action="import"]')?.addEventListener('click', () => {
      this.requireElement<HTMLInputElement>('[data-role="model-file"]').click();
    });
    this.root.querySelector('[data-role="model-file"]')?.addEventListener('change', (event) => {
      const input = event.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (file) void this.importFile(file);
    });
    this.root.querySelector('[data-action="duplicate"]')?.addEventListener('click', () => this.duplicateSelection());
    this.root.querySelector('[data-action="snap-floor"]')?.addEventListener('click', () => this.snapSelectionToFloor());
    this.root.querySelector('[data-action="center-xz"]')?.addEventListener('click', () => this.centerSelectionXZ());
    this.root.querySelector('[data-action="create-terrain"]')?.addEventListener('click', () => this.createTerrainPlane());
    this.root.querySelector('[data-action="delete"]')?.addEventListener('click', () => this.deleteSelection());

    this.sculptRadiusInput = this.root.querySelector<HTMLInputElement>('[data-role="sculpt-radius"]') ?? undefined;
    this.sculptRadiusOutput = this.root.querySelector<HTMLOutputElement>('[data-role="sculpt-radius-value"]') ?? undefined;
    this.sculptStrengthInput = this.root.querySelector<HTMLInputElement>('[data-role="sculpt-strength"]') ?? undefined;
    this.sculptStrengthOutput = this.root.querySelector<HTMLOutputElement>('[data-role="sculpt-strength-value"]') ?? undefined;

    this.sculptRadiusInput?.addEventListener('input', () => {
      if (!this.sculptRadiusInput) return;
      this.sculptRadius = Number(this.sculptRadiusInput.value);
      if (this.sculptRadiusOutput) {
        this.sculptRadiusOutput.textContent = `${this.sculptRadius.toFixed(2)}m`;
      }
    });

    this.sculptStrengthInput?.addEventListener('input', () => {
      if (!this.sculptStrengthInput) return;
      this.sculptStrength = Number(this.sculptStrengthInput.value);
      if (this.sculptStrengthOutput) {
        this.sculptStrengthOutput.textContent = this.sculptStrength.toFixed(2);
      }
    });
    this.root.querySelector('[data-action="optimize"]')?.addEventListener('click', () => void this.optimizeModel());
    this.root.querySelector('[data-action="export"]')?.addEventListener('click', () => void this.exportModel());
    this.root.querySelector('[data-action="texture"]')?.addEventListener('click', () => this.textureInput.click());
    this.textureInput.addEventListener('change', (event) => {
      const input = event.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (file) void this.applyTexture(file);
    });
    this.colorInput.addEventListener('input', () => this.updateMaterial((material) => {
      if ('color' in material && material.color instanceof THREE.Color) material.color.set(this.colorInput.value);
    }));
    this.metalnessInput.addEventListener('input', () => this.updateMaterial((material) => {
      if (material instanceof THREE.MeshStandardMaterial) {
        material.metalness = Number(this.metalnessInput.value);
        this.setText('[data-role="metalness-value"]', material.metalness.toFixed(2));
      }
    }));
    this.roughnessInput.addEventListener('input', () => this.updateMaterial((material) => {
      if (material instanceof THREE.MeshStandardMaterial) {
        material.roughness = Number(this.roughnessInput.value);
        this.setText('[data-role="roughness-value"]', material.roughness.toFixed(2));
      }
    }));

    const dropZone = this.root.querySelector<HTMLElement>('.zv-model-left');
    dropZone?.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropZone.classList.add('is-dragging');
    });
    dropZone?.addEventListener('dragleave', (event) => {
      if (!dropZone.contains(event.relatedTarget as Node | null)) dropZone.classList.remove('is-dragging');
    });
    dropZone?.addEventListener('drop', (event) => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
      const file = event.dataTransfer?.files[0];
      if (file) void this.importFile(file);
    });
    this.canvasHost.addEventListener('dragover', (event) => {
      event.preventDefault();
      this.canvasHost.classList.add('is-dragging');
    });
    this.canvasHost.addEventListener('dragleave', (event) => {
      if (!this.canvasHost.contains(event.relatedTarget as Node | null)) this.canvasHost.classList.remove('is-dragging');
    });
    this.canvasHost.addEventListener('drop', (event) => {
      event.preventDefault();
      this.canvasHost.classList.remove('is-dragging');
      const file = event.dataTransfer?.files[0];
      if (file) void this.importFile(file);
    });
    this.canvasHost.addEventListener('pointerup', (event) => this.selectFromViewport(event));
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
      button.addEventListener('click', () =>
        this.setTransformMode(button.dataset.mode as TransformMode | 'sculpt')
      );
    });
    this.handleCanvasPointerDown = (event: PointerEvent) => {
      if (!this.sculptActive && !this.smoothActive) return;
      const applied = this.sculptActive
        ? this.sculptAtPointer(event, event.shiftKey)
        : this.smoothAtPointer(event);
      if (applied) {
        this.isSculpting = true;
      }
    };

    this.handleWindowPointerMove = (event: PointerEvent) => {
      if ((!this.sculptActive && !this.smoothActive) || !this.isSculpting) return;
      if (this.sculptActive) {
        this.sculptAtPointer(event, event.shiftKey);
      } else if (this.smoothActive) {
        this.smoothAtPointer(event);
      }
    };

    this.handleWindowPointerUp = () => {
      if (this.isSculpting) {
        this.isSculpting = false;
      }
    };

    this.renderer?.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('pointermove', this.handleWindowPointerMove);
    window.addEventListener('pointerup', this.handleWindowPointerUp);
    this.root.querySelectorAll<HTMLButtonElement>('[data-time]').forEach((button) => {
      button.addEventListener('click', () => {
        const preset = button.dataset.time as 'morning' | 'noon' | 'sunset' | undefined;
        if (preset) this.setTimeOfDay(preset);
      });
    });
  }

  private initializeScene(): void {
    this.scene.background = new THREE.Color('#050505');
    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['turbidity'].value = 6;
    skyUniforms['rayleigh'].value = 1.6;
    skyUniforms['mieCoefficient'].value = 0.005;
    skyUniforms['mieDirectionalG'].value = 0.82;
    const sunPhi = THREE.MathUtils.degToRad(90 - 28);
    const sunTheta = THREE.MathUtils.degToRad(35);
    const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, sunPhi, sunTheta);
    skyUniforms['sunPosition'].value.copy(sunDirection);
    this.scene.add(this.sky);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000);
    this.camera.position.set(4, 3, 5);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.canvasHost.prepend(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xfff2d1, 0x38332a, 2.2));
    this.keyLight = new THREE.DirectionalLight(0xffffff, 3);
    this.keyLight.position.copy(sunDirection).multiplyScalar(25);
    this.scene.add(this.keyLight);
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.HemisphereLight(0xfff2d1, 0x38332a, 1.5));
    const envSun = new THREE.DirectionalLight(0xfff4d6, 2.5);
    envSun.position.copy(sunDirection).multiplyScalar(20);
    envScene.add(envSun);
    this.envMapRenderTarget = pmremGenerator.fromScene(envScene, 0.04);
    this.scene.environment = this.envMapRenderTarget.texture;
    pmremGenerator.dispose();
    const fillLight = new THREE.DirectionalLight(0xd4af37, 1.4);
    fillLight.position.set(-5, 3, -4);
    this.scene.add(fillLight);
    const grid = new THREE.GridHelper(20, 40, 0x6f5820, 0x29251b);
    grid.position.y = -0.001;
    this.scene.add(grid);

    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.target.set(0, 0.5, 0);
    this.transform = new TransformControls(this.camera, this.renderer.domElement);
    this.transform.setMode('translate');
    this.scene.add(this.transform.getHelper());
    this.transform.addEventListener('dragging-changed', (event) => {
      this.orbit.enabled = !Boolean(event.value);
    });
    this.transform.addEventListener('objectChange', () => {
      this.markDirty();
      this.renderInfo();
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvasHost);
    this.resize();
    this.renderer.setAnimationLoop(() => {
      this.orbit.update();
      this.renderer.render(this.scene, this.camera);
    });
  }

  private async importFile(file: File): Promise<void> {
    if (!file.name.toLowerCase().endsWith('.glb')) {
      this.setStatus('Selecciona un archivo con extensión .glb.');
      return;
    }

    this.setStatus(`Cargando ${file.name}…`);
    try {
      const buffer = await file.arrayBuffer();
      await this.loadGlb(buffer, file.name);
      this.optimizedBefore = false;
      this.optimizedGlb = undefined;
      this.setStatus(`${file.name} importado correctamente.`);
    } catch (error) {
      console.error('No se pudo importar el archivo GLB.', error);
      this.setStatus(`No se pudo importar el modelo: ${this.errorMessage(error)}`);
    }
  }

  private async loadGlb(buffer: ArrayBuffer, name: string): Promise<void> {
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      this.loader.parse(buffer, '', resolve, reject);
    });
    if (this.modelRoot) {
      this.scene.remove(this.modelRoot);
      this.disposeObject(this.modelRoot);
    }
    this.modelRoot = gltf.scene;
    this.modelRoot.name = name.replace(/\.glb$/i, '') || 'Modelo GLB';
    this.modelSizeBytes = buffer.byteLength;
    this.scene.add(this.modelRoot);
    this.selectedMesh = undefined;
    this.selectedMaterial = undefined;
    this.materials.clear();
    this.modelRoot.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      this.getMaterials(object).forEach((material) => this.materials.add(material));
      if (!this.selectedMesh) this.selectedMesh = object;
    });
    this.requireElement<HTMLElement>('[data-role="empty"]').hidden = Boolean(this.selectedMesh);
    if (this.selectedMesh) {
      this.transform.attach(this.selectedMesh);
      this.selectedMaterial = this.getMaterials(this.selectedMesh)[0];
      this.fitCamera(this.modelRoot);
    } else {
      this.transform.detach();
      this.setStatus('El GLB no contiene mallas editables.');
    }
    this.renderInfo(buffer.byteLength);
    this.renderMaterials();
    this.updateMaterialEditor();
  }

  private selectFromViewport(event: PointerEvent): void {
    if (!this.modelRoot || event.button !== 0 || this.transform.dragging) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObject(this.modelRoot, true).find(({ object }) => object instanceof THREE.Mesh);
    if (!hit || !(hit.object instanceof THREE.Mesh)) return;
    this.selectedMesh = hit.object;
    this.selectedMaterial = this.getMaterials(this.selectedMesh)[0];
    this.transform.attach(this.selectedMesh);
    this.renderMaterials();
    this.updateMaterialEditor();
  }

  private renderMaterials(): void {
    this.materialList.replaceChildren();
    const materialCount = this.root.querySelector<HTMLElement>('[data-role="material-count"]');
    if (materialCount) materialCount.textContent = String(this.materials.size);
    if (!this.materials.size) {
      const empty = document.createElement('p');
      empty.className = 'zv-model-empty-list';
      empty.textContent = 'Importa un modelo para ver sus materiales.';
      this.materialList.appendChild(empty);
      return;
    }

    [...this.materials].forEach((material) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `zv-model-material${material === this.selectedMaterial ? ' active' : ''}`;
      const swatch = document.createElement('i');
      swatch.style.backgroundColor = 'color' in material && material.color instanceof THREE.Color
        ? `#${material.color.getHexString()}`
        : '#555';
      const name = document.createElement('span');
      name.textContent = material.name || 'Material sin nombre';
      button.append(swatch, name);
      button.addEventListener('click', () => {
        this.selectedMaterial = material;
        const mesh = this.findMeshForMaterial(material);
        if (mesh) {
          this.selectedMesh = mesh;
          this.transform.attach(mesh);
        }
        this.renderMaterials();
        this.updateMaterialEditor();
      });
      this.materialList.appendChild(button);
    });
  }

  private updateMaterialEditor(): void {
    const material = this.selectedMaterial;
    this.selectionName.textContent = this.selectedMesh?.name || 'Malla sin nombre';
    const color = material && 'color' in material && material.color instanceof THREE.Color
      ? material.color
      : undefined;
    const supportsPbr = material instanceof THREE.MeshStandardMaterial;
    const supportsTexture = supportsPbr || material instanceof THREE.MeshBasicMaterial;
    this.colorInput.disabled = !color;
    this.metalnessInput.disabled = !supportsPbr;
    this.roughnessInput.disabled = !supportsPbr;
    this.requireElement<HTMLButtonElement>('[data-action="texture"]').disabled = !supportsTexture;
    this.setText('[data-role="material-hint"]', supportsPbr
      ? material.name || 'Material PBR seleccionado.'
      : supportsTexture
        ? material.name || 'Material seleccionado; metalness y roughness no aplican.'
        : material ? 'Este tipo de material no admite edición aquí.' : 'Selecciona un material compatible para editarlo.');

    if (color) this.colorInput.value = `#${color.getHexString()}`;
    if (!supportsPbr) {
      this.setText('[data-role="metalness-value"]', '—');
      this.setText('[data-role="roughness-value"]', '—');
      return;
    }
    this.metalnessInput.value = String(material.metalness);
    this.roughnessInput.value = String(material.roughness);
    this.setText('[data-role="metalness-value"]', material.metalness.toFixed(2));
    this.setText('[data-role="roughness-value"]', material.roughness.toFixed(2));
  }

  private updateMaterial(update: (material: THREE.Material) => void): void {
    if (!this.selectedMaterial) return;
    update(this.selectedMaterial);
    this.selectedMaterial.needsUpdate = true;
    this.markDirty();
    this.renderMaterials();
  }

  private async applyTexture(file: File): Promise<void> {
    if (!(this.selectedMaterial instanceof THREE.MeshStandardMaterial)) {
      if (!(this.selectedMaterial instanceof THREE.MeshBasicMaterial)) {
        this.setStatus('Selecciona un material compatible antes de subir una textura.');
        return;
      }
    }
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      this.setStatus('La textura debe ser PNG o JPG.');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const texture = await this.textureLoader.loadAsync(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      const oldTexture = this.selectedMaterial.map;
      const targetMaterial = this.selectedMaterial;
      this.selectedMaterial.map = texture;
      if (oldTexture && ![...this.materials].some((material) => (
        material !== targetMaterial && Object.values(material).includes(oldTexture)
      ))) oldTexture.dispose();
      this.selectedMaterial.needsUpdate = true;
      this.markDirty();
      this.renderInfo();
      this.setStatus(`Textura ${file.name} aplicada.`);
    } catch (error) {
      console.error('No se pudo cargar la textura.', error);
      this.setStatus(`No se pudo cargar la textura: ${this.errorMessage(error)}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private setTransformMode(mode: TransformMode | 'sculpt' | 'smooth'): void {
    if (!this.selectedMesh) {
      this.setStatus('Selecciona una malla primero.');
      return;
    }

    if (mode === 'sculpt' || mode === 'smooth') {
      if (mode === 'sculpt') {
        this.sculptActive = !this.sculptActive;
        this.smoothActive = false;
      } else {
        this.smoothActive = !this.smoothActive;
        this.sculptActive = false;
      }

      const brushEnabled = this.sculptActive || this.smoothActive;
      this.isSculpting = false;
      this.transform.enabled = !brushEnabled;
      this.orbit.enabled = !brushEnabled;

      this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
        const isActive =
          (this.sculptActive && button.dataset.mode === 'sculpt') ||
          (this.smoothActive && button.dataset.mode === 'smooth');
        button.classList.toggle('active', isActive);
      });

      if (this.sculptActive) {
        this.setStatus('Brocha ESCULPIR activa: arrastra sobre la malla (Shift para hundir).');
      } else if (this.smoothActive) {
        this.setStatus('Brocha SUAVIZAR activa: arrastra sobre el relieve para pulirlo.');
      } else {
        this.setStatus('Brocha desactivada.');
      }
      return;
    }

    this.sculptActive = false;
    this.smoothActive = false;
    this.isSculpting = false;
    this.transform.enabled = true;
    this.orbit.enabled = true;
    this.transform.setMode(mode);
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
      button.classList.toggle('active', button.dataset.mode === mode);
    });
  }

  private smoothAtPointer(event: PointerEvent): boolean {
    if (!this.smoothActive || !this.selectedMesh || !this.renderer) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.selectedMesh, false);
    if (hits.length === 0) return false;

    const hit = hits[0];
    const geometry = this.selectedMesh.geometry;
    const posAttr = geometry.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute)) return false;

    const localHit = this.selectedMesh.worldToLocal(hit.point.clone());
    const radiusSq = this.sculptRadius * this.sculptRadius;
    const neighborRadiusSq = Math.pow(this.sculptRadius * 0.65, 2);
    const vertex = new THREE.Vector3();
    const neighbor = new THREE.Vector3();
    const targetHeights: Array<{ index: number; y: number; weight: number }> = [];

    for (let i = 0; i < posAttr.count; i++) {
      vertex.fromBufferAttribute(posAttr, i);
      const distSq = vertex.distanceToSquared(localHit);
      if (distSq < radiusSq) {
        let sumY = 0;
        let count = 0;
        for (let j = 0; j < posAttr.count; j++) {
          neighbor.fromBufferAttribute(posAttr, j);
          if (vertex.distanceToSquared(neighbor) <= neighborRadiusSq) {
            sumY += neighbor.y;
            count++;
          }
        }
        if (count > 0) {
          const avgY = sumY / count;
          const weight = Math.exp(-distSq / (2 * (this.sculptRadius * 0.45) ** 2));
          targetHeights.push({ index: i, y: avgY, weight });
        }
      }
    }

    if (targetHeights.length === 0) return false;

    const blendFactor = Math.min(1, this.sculptStrength * 6);
    for (const entry of targetHeights) {
      const currentY = posAttr.getY(entry.index);
      const nextY = THREE.MathUtils.lerp(currentY, currentY + (entry.y - currentY) * blendFactor, entry.weight);
      posAttr.setY(entry.index, nextY);
    }

    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    this.markDirty();
    this.renderInfo();
    return true;
  }

  private sculptAtPointer(event: PointerEvent, invertDirection: boolean): boolean {
    if (!this.sculptActive || !this.selectedMesh || !this.renderer) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.selectedMesh, false);
    if (hits.length === 0) return false;

    const hit = hits[0];
    const geometry = this.selectedMesh.geometry;
    const posAttr = geometry.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute)) return false;

    const localHit = this.selectedMesh.worldToLocal(hit.point.clone());
    const dir = invertDirection ? -1 : 1;
    const radiusSq = this.sculptRadius * this.sculptRadius;
    const vertex = new THREE.Vector3();
    let modified = false;

    for (let i = 0; i < posAttr.count; i++) {
      vertex.fromBufferAttribute(posAttr, i);
      const distSq = vertex.distanceToSquared(localHit);
      if (distSq < radiusSq) {
        const weight = Math.exp(-distSq / (2 * (this.sculptRadius * 0.45) ** 2));
        vertex.y += dir * this.sculptStrength * weight;
        posAttr.setXYZ(i, vertex.x, vertex.y, vertex.z);
        modified = true;
      }
    }

    if (modified) {
      posAttr.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      this.markDirty();
      this.renderInfo();
    }

    return modified;
  }

  private setTimeOfDay(preset: 'morning' | 'noon' | 'sunset'): void {
    const configs: Record<'morning' | 'noon' | 'sunset', {
      elevation: number;
      azimuth: number;
      turbidity: number;
      rayleigh: number;
      lightColor: number;
      intensity: number;
      label: string;
    }> = {
      morning: {
        elevation: 22,
        azimuth: -45,
        turbidity: 6,
        rayleigh: 2.0,
        lightColor: 0xffe8c2,
        intensity: 2.8,
        label: 'Mañana',
      },
      noon: {
        elevation: 62,
        azimuth: 20,
        turbidity: 3.5,
        rayleigh: 1.2,
        lightColor: 0xffffff,
        intensity: 3.4,
        label: 'Mediodía',
      },
      sunset: {
        elevation: 8,
        azimuth: 115,
        turbidity: 10,
        rayleigh: 3.2,
        lightColor: 0xff9d5c,
        intensity: 2.6,
        label: 'Atardecer',
      },
    };

    const cfg = configs[preset];
    const phi = THREE.MathUtils.degToRad(90 - cfg.elevation);
    const theta = THREE.MathUtils.degToRad(cfg.azimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

    if (this.sky) {
      const uniforms = this.sky.material.uniforms;
      uniforms['turbidity'].value = cfg.turbidity;
      uniforms['rayleigh'].value = cfg.rayleigh;
      uniforms['sunPosition'].value.copy(sunDir);
    }

    if (this.keyLight) {
      this.keyLight.color.setHex(cfg.lightColor);
      this.keyLight.intensity = cfg.intensity;
      this.keyLight.position.copy(sunDir).multiplyScalar(25);
    }

    if (this.renderer) {
      if (this.envMapRenderTarget) {
        this.envMapRenderTarget.dispose();
        this.envMapRenderTarget = undefined;
      }
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      envScene.add(new THREE.HemisphereLight(0xfff2d1, 0x38332a, 1.5));
      const envSun = new THREE.DirectionalLight(cfg.lightColor, 2.5);
      envSun.position.copy(sunDir).multiplyScalar(20);
      envScene.add(envSun);
      this.envMapRenderTarget = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envMapRenderTarget.texture;
      pmrem.dispose();
    }

    this.root.querySelectorAll<HTMLButtonElement>('[data-time]').forEach((button) => {
      button.classList.toggle('active', button.dataset.time === preset);
    });
    this.setStatus(`Iluminación ajustada a: ${cfg.label}.`);
  }

  private duplicateSelection(): void {
    if (!this.selectedMesh || !this.modelRoot) {
      this.setStatus('Selecciona una malla antes de duplicarla.');
      return;
    }
    const duplicate = this.selectedMesh.clone(true);
    duplicate.name = `${this.selectedMesh.name || 'Objeto'} copia`;
    duplicate.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.material = Array.isArray(object.material)
        ? object.material.map((material) => material.clone())
        : object.material.clone();
      this.getMaterials(object).forEach((material) => this.materials.add(material));
    });
    duplicate.position.x += 0.5;
    this.selectedMesh.parent?.add(duplicate);
    this.selectedMesh = duplicate;
    this.selectedMaterial = this.getMaterials(duplicate)[0];
    this.selectedMaterial && this.materials.add(this.selectedMaterial);
    this.transform.attach(duplicate);
    this.markDirty();
    this.renderMaterials();
    this.updateMaterialEditor();
    this.setStatus('Objeto duplicado.');
  }

  private snapSelectionToFloor(): void {
    const target = this.selectedMesh ?? this.modelRoot;
    if (!target) {
      this.setStatus('Carga o selecciona un objeto para apoyarlo en Y=0.');
      return;
    }
    target.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(target);
    if (bounds.isEmpty()) {
      this.setStatus('No se pudo calcular la base del objeto.');
      return;
    }
    const deltaY = -bounds.min.y;
    if (Math.abs(deltaY) < 1e-5) {
      this.setStatus('El objeto ya está apoyado en Y=0.');
      return;
    }
    target.position.y += deltaY;
    target.updateWorldMatrix(true, true);
    this.markDirty();
    this.renderInfo();
    this.setStatus('Objeto apoyado exactamente en Y=0.');
  }

  private centerSelectionXZ(): void {
    const target = this.selectedMesh ?? this.modelRoot;
    if (!target) {
      this.setStatus('Carga o selecciona un objeto para centrarlo en XZ.');
      return;
    }
    target.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(target);
    if (bounds.isEmpty()) {
      this.setStatus('No se pudo calcular el centro del objeto.');
      return;
    }
    const center = bounds.getCenter(new THREE.Vector3());
    target.position.x -= center.x;
    target.position.z -= center.z;
    target.updateWorldMatrix(true, true);
    this.markDirty();
    this.renderInfo();
    this.setStatus('Objeto centrado en el eje XZ.');
  }

  private createTerrainPlane(): void {
    if (!this.modelRoot) {
      this.modelRoot = new THREE.Group();
      this.modelRoot.name = 'ZavotageSceneRoot';
      this.scene.add(this.modelRoot);
    }

    const geometry = new THREE.PlaneGeometry(20, 20, 64, 64);
    geometry.rotateX(-Math.PI / 2);
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      name: 'Terrain_Grass_Mat',
      color: new THREE.Color('#4f6d3a'),
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    const terrainMesh = new THREE.Mesh(geometry, material);
    terrainMesh.name = `Terrain_Mesh_${this.modelRoot.children.length + 1}`;
    terrainMesh.castShadow = true;
    terrainMesh.receiveShadow = true;

    this.modelRoot.add(terrainMesh);
    this.modelRoot.updateMatrixWorld(true);
    this.selectedMesh = terrainMesh;
    this.selectedMaterial = material;
    this.transform.attach(terrainMesh);
    this.markDirty();
    this.renderMaterials();
    this.updateMaterialEditor();
    this.renderInfo();
    this.setStatus('Plano de terreno (20x20m, 64x64) creado y seleccionado para esculpir.');
  }

  private deleteSelection(): void {
    if (!this.selectedMesh || !this.modelRoot) {
      this.setStatus('Selecciona una malla antes de eliminarla.');
      return;
    }
    const removed = this.selectedMesh;
    removed.parent?.remove(removed);
    this.transform.detach();
    this.disposeObject(removed, this.modelRoot);
    this.selectedMesh = undefined;
    this.selectedMaterial = undefined;
    this.materials.clear();
    this.modelRoot.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      this.getMaterials(object).forEach((material) => this.materials.add(material));
      if (!this.selectedMesh) this.selectedMesh = object;
    });
    this.selectedMaterial = this.selectedMesh ? this.getMaterials(this.selectedMesh)[0] : undefined;
    if (this.selectedMesh) this.transform.attach(this.selectedMesh);
    this.requireElement<HTMLElement>('[data-role="empty"]').hidden = Boolean(this.selectedMesh);
    this.markDirty();
    this.renderMaterials();
    this.updateMaterialEditor();
    this.renderInfo();
    this.setStatus('Objeto eliminado.');
  }

  private async optimizeModel(): Promise<void> {
    if (!this.modelRoot) {
      this.setStatus('Importa un modelo antes de optimizarlo.');
      return;
    }
    const button = this.requireElement<HTMLButtonElement>('[data-action="optimize"]');
    button.disabled = true;
    button.textContent = 'OPTIMIZANDO…';
    try {
      const source = await this.exportScene();
      const optimized = await this.optimizeGlb(source);
      await this.loadGlb(this.toArrayBuffer(optimized), `${this.modelRoot.name}.glb`);
      this.optimizedBefore = true;
      this.optimizedGlb = optimized;
      this.renderInfo(optimized.byteLength);
      const savedBytes = Math.max(0, source.byteLength - optimized.byteLength);
      const savedPercent = source.byteLength > 0
        ? ((savedBytes / source.byteLength) * 100).toFixed(1)
        : '0.0';
      this.setStatus(
        `Modelo optimizado: ${this.formatBytes(source.byteLength)} → ${this.formatBytes(optimized.byteLength)} (-${savedPercent}%).`,
      );
    } catch (error) {
      console.error('No se pudo optimizar el GLB.', error);
      this.setStatus(`No se pudo optimizar el modelo: ${this.errorMessage(error)}`);
    } finally {
      button.disabled = false;
      button.textContent = 'OPTIMIZAR .GLB';
    }
  }

  private async exportModel(): Promise<void> {
    if (!this.modelRoot) {
      this.setStatus('Importa un modelo antes de exportarlo.');
      return;
    }
    const button = this.requireElement<HTMLButtonElement>('[data-action="export"]');
    button.disabled = true;
    button.textContent = 'EXPORTANDO…';
    try {
      let output: Uint8Array;
      if (this.optimizedGlb) {
        output = this.optimizedGlb;
      } else {
        const binary = await this.exportScene();
        output = this.optimizedBefore ? await this.optimizeGlb(binary) : binary;
        this.optimizedGlb = output;
      }
      const blob = new Blob([this.toArrayBuffer(output)], { type: 'model/gltf-binary' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${this.modelRoot.name || 'zavotage-model'}.glb`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      this.setStatus(`GLB exportado (${this.formatBytes(output.byteLength)}).`);
    } catch (error) {
      console.error('No se pudo exportar el GLB.', error);
      this.setStatus(`No se pudo exportar el modelo: ${this.errorMessage(error)}`);
    } finally {
      button.disabled = false;
      button.textContent = 'EXPORTAR GLB ↓';
    }
  }

  private async exportScene(): Promise<Uint8Array> {
    if (!this.modelRoot) throw new Error('No hay un modelo cargado.');
    const result = await this.exporter.parseAsync(this.modelRoot, { binary: true });
    if (!(result instanceof ArrayBuffer)) throw new Error('El exportador no generó un archivo GLB.');
    return new Uint8Array(result);
  }

  private async optimizeGlb(source: Uint8Array): Promise<Uint8Array> {
    const io = new WebIO().registerExtensions([EXTTextureWebP]);
    const document = await io.readBinary(source);
    await MeshoptEncoder.ready;
    await document.transform(
      prune(),
      dedup(),
      meshopt({ encoder: MeshoptEncoder }),
      textureCompress({ targetFormat: 'webp', resize: [1024, 1024], quality: 80 }),
    );
    return io.writeBinary(document);
  }

  private renderInfo(fileBytes?: number): void {
    if (!this.modelRoot) {
      this.info.replaceChildren();
      return;
    }
    let triangles = 0;
    let textures = new Set<THREE.Texture>();
    this.materials.clear();
    this.modelRoot.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const geometry = object.geometry;
      const vertexCount = geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0;
      const count = geometry.drawRange.count === Infinity
        ? vertexCount - geometry.drawRange.start
        : Math.min(geometry.drawRange.count, vertexCount - geometry.drawRange.start);
      triangles += Math.floor(count / 3);
      this.getMaterials(object).forEach((material) => {
        this.materials.add(material);
        Object.values(material).forEach((value) => {
          if (value instanceof THREE.Texture) textures.add(value);
        });
      });
    });
    this.modelRoot.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(this.modelRoot);
    const size = bounds.isEmpty() ? null : bounds.getSize(new THREE.Vector3());
    const drawCalls = this.renderer?.info.render.calls ?? 0;

    const rows: Array<[string, string]> = [
      ['Triángulos', triangles.toLocaleString('es-MX')],
      ['Materiales', String(this.materials.size)],
      ['Texturas', String(textures.size)],
      ['Draw Calls', String(drawCalls)],
    ];
    if (size) {
      rows.push([
        'Dimensiones',
        `${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} m`,
      ]);
    }
    const displayedBytes = fileBytes ?? this.modelSizeBytes;
    if (displayedBytes) rows.push(['Tamaño', this.formatBytes(displayedBytes)]);
    this.info.replaceChildren(...rows.map(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'zv-model-info-row';
      const key = document.createElement('span');
      key.textContent = label;
      const data = document.createElement('b');
      data.textContent = value;
      row.append(key, data);
      return row;
    }));
  }

  private fitCamera(object: THREE.Object3D): void {
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const distance = Math.max(size.x, size.y, size.z, 1) * 1.7;
    this.orbit.target.copy(center);
    this.camera.position.copy(center).add(new THREE.Vector3(distance, distance * 0.7, distance));
    this.camera.near = Math.max(distance / 1000, 0.001);
    this.camera.far = Math.max(distance * 100, 1000);
    this.camera.updateProjectionMatrix();
    this.orbit.update();
  }

  private resize(): void {
    const { width, height } = this.canvasHost.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private markDirty(): void {
    this.optimizedGlb = undefined;
  }

  private getMaterials(mesh: THREE.Mesh): THREE.Material[] {
    return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  }

  private findMeshForMaterial(material: THREE.Material): THREE.Mesh | undefined {
    let match: THREE.Mesh | undefined;
    this.modelRoot?.traverse((object) => {
      if (!match && object instanceof THREE.Mesh && this.getMaterials(object).includes(material)) match = object;
    });
    return match;
  }

  private disposeObject(object?: THREE.Object3D, preserve?: THREE.Object3D): void {
    if (!object) return;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const preservedGeometries = new Set<THREE.BufferGeometry>();
    const preservedMaterials = new Set<THREE.Material>();
    const preservedTextures = new Set<THREE.Texture>();
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      geometries.add(child.geometry);
      this.getMaterials(child).forEach((material) => {
        materials.add(material);
        Object.values(material).forEach((value) => {
          if (value instanceof THREE.Texture) textures.add(value);
        });
      });
    });
    preserve?.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      preservedGeometries.add(child.geometry);
      this.getMaterials(child).forEach((material) => {
        preservedMaterials.add(material);
        Object.values(material).forEach((value) => {
          if (value instanceof THREE.Texture) preservedTextures.add(value);
        });
      });
    });
    geometries.forEach((geometry) => {
      if (!preservedGeometries.has(geometry)) geometry.dispose();
    });
    materials.forEach((material) => {
      if (!preservedMaterials.has(material)) material.dispose();
    });
    textures.forEach((texture) => {
      if (!preservedTextures.has(texture)) texture.dispose();
    });
  }

  private setStatus(message: string): void {
    this.status.textContent = message;
  }

  private setText(selector: string, value: string): void {
    const element = this.root.querySelector<HTMLElement>(selector);
    if (element) element.textContent = value;
  }

  private requireElement<T extends HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`Falta un elemento del editor: ${selector}`);
    return element;
  }

  private toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    return buffer;
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private injectStyles(): void {
    if (document.getElementById('zavotage-model-editor-styles')) return;
    const style = document.createElement('style');
    style.id = 'zavotage-model-editor-styles';
    style.textContent = `
      .zv-model-editor{position:absolute;inset:0;display:grid;grid-template-rows:58px minmax(0,1fr) 56px;background:#080808;color:#f5f0e6;font:12px Inter,system-ui,sans-serif;z-index:5}
      .zv-model-editor *{box-sizing:border-box}
      .zv-model-header,.zv-model-footer{display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-bottom:1px solid rgba(212,175,55,.3);background:#080808}
      .zv-model-header strong{display:block;color:#f5f0e6;letter-spacing:1.6px;font-size:13px}.zv-model-header strong span,.zv-model-footer b{color:#d4af37}
      .zv-model-header small{display:block;margin-top:3px;color:#a89c83;font-size:9px;letter-spacing:1.4px}
      .zv-model-header-actions{display:flex;gap:8px}
      .zv-model-workspace{min-height:0;display:grid;grid-template-columns:minmax(205px,17vw) minmax(350px,1fr) minmax(235px,19vw)}
      .zv-model-panel{min-height:0;overflow:auto;padding:14px 12px;background:#0b0b0b}
      .zv-model-left{border-right:1px solid rgba(212,175,55,.2)}.zv-model-right{border-left:1px solid rgba(212,175,55,.2)}
      .zv-model-panel section{padding:0 0 15px;margin-bottom:13px;border-bottom:1px solid rgba(212,175,55,.16)}
      .zv-model-panel h2{margin:0 0 10px;color:#d4af37;font-size:9px;letter-spacing:1.5px}
      .zv-model-panel h2 span{float:right;color:#9e8d65}
      .zv-model-import{width:100%;min-height:88px;display:grid;place-items:center;align-content:center;gap:5px;border:1px dashed rgba(212,175,55,.55);border-radius:5px;background:#10100f;color:#f5d67a;cursor:pointer}
      .zv-model-import:hover,.zv-model-canvas.is-dragging,.zv-model-left.is-dragging{border-color:#f5d67a;background-color:#19160d}
      .zv-model-import>span{font-size:20px}.zv-model-import b{font-size:10px}.zv-model-import small{font-size:9px;color:#a89c83}
      .zv-model-file{display:none}
      .zv-model-info{display:grid;gap:8px}.zv-model-info-row{display:flex;justify-content:space-between;gap:8px;color:#a89c83;font-size:10px}.zv-model-info-row b{color:#f5f0e6;font-weight:600}
      .zv-model-material-list{display:grid;gap:4px;max-height:30vh;overflow:auto}
      .zv-model-material{display:flex;align-items:center;gap:8px;width:100%;padding:7px;border:1px solid transparent;border-radius:4px;background:transparent;color:#c9c2b4;text-align:left;font-size:10px;cursor:pointer}
      .zv-model-material.active,.zv-model-material:hover{border-color:rgba(212,175,55,.38);background:#171510;color:#f5d67a}
      .zv-model-material i{width:13px;height:13px;border:1px solid #554b34;border-radius:3px}.zv-model-empty-list{color:#827a6a;font-size:10px;line-height:1.5}
      .zv-model-viewport{min-width:0;min-height:0;display:grid;grid-template-rows:42px minmax(0,1fr) 28px;background:#050505}
      .zv-model-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px;border-bottom:1px solid rgba(212,175,55,.15);color:#a89c83;font-size:9px;letter-spacing:.8px}
      .zv-model-toolbar i{color:#d4af37;font-style:normal}.zv-model-modes{display:flex;gap:5px}
      .zv-model-modes button,.zv-model-button,.zv-model-tools button{border:1px solid rgba(212,175,55,.28);border-radius:4px;background:#111;color:#d4af37;cursor:pointer}
      .zv-model-modes button{padding:6px 8px;font-size:8px;letter-spacing:.5px}.zv-model-modes button.active,.zv-model-tools button.active{background:#d4af37;color:#080808}
      .zv-model-canvas{position:relative;min-width:0;min-height:0;overflow:hidden;background:#050505}
      .zv-model-canvas canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
      .zv-model-empty{position:absolute;inset:0;display:grid;place-content:center;gap:9px;text-align:center;pointer-events:none;color:#d4af37}
      .zv-model-empty[hidden]{display:none}.zv-model-empty b{font-size:11px;letter-spacing:1.4px}.zv-model-empty span{color:#8e8779;font-size:10px}
      .zv-model-status{display:flex;align-items:center;padding:0 10px;border-top:1px solid rgba(212,175,55,.12);color:#a89c83;font-size:9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .zv-model-selection{padding:8px;border:1px solid rgba(212,175,55,.2);background:#101010;color:#f5d67a;font-size:10px;overflow-wrap:anywhere}
      .zv-model-tools{display:grid;grid-template-columns:1fr 1fr;gap:6px}.zv-model-tools button{min-height:31px;padding:5px;color:#d8cfbd;font-size:10px;text-align:left}
      .zv-model-tools .zv-model-danger{border-color:rgba(178,88,68,.4);color:#d98976}
      .zv-model-field{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px;margin:9px 0;color:#c9c2b4;font-size:10px}
      .zv-model-field output{color:#d4af37}.zv-model-field input[type=color]{grid-column:1/3;width:100%;height:29px;padding:2px;border:1px solid rgba(212,175,55,.25);background:#101010}
      .zv-model-field input[type=range]{grid-column:1/3;width:100%;accent-color:#d4af37}
      .zv-model-button{padding:8px 10px;font-size:9px;letter-spacing:.5px}.zv-model-button:hover,.zv-model-export:hover{background:#f5d67a;color:#080808}
      .zv-model-button:disabled{opacity:.45;cursor:not-allowed}.zv-model-texture-button{width:100%;margin-top:5px}
      .zv-model-hint{display:block;margin-top:7px;color:#827a6a;font-size:9px;line-height:1.45}
      .zv-model-description{margin:0 0 10px;color:#a89c83;font-size:10px;line-height:1.5}.zv-model-optimize{width:100%}
      .zv-model-footer{border-top:1px solid rgba(212,175,55,.28);border-bottom:0;color:#a89c83;font-size:9px;letter-spacing:1px}
      .zv-model-export{height:34px;padding:0 14px;border:1px solid #d4af37;border-radius:4px;background:#d4af37;color:#080808;font-weight:800;font-size:10px;letter-spacing:.8px;cursor:pointer}
      .zv-model-export:disabled{opacity:.55;cursor:wait}
      @media(max-width:900px){.zv-model-workspace{grid-template-columns:190px minmax(280px,1fr) 220px}.zv-model-panel{padding:10px 8px}}
      @media(max-width:700px){.zv-model-editor{grid-template-rows:54px minmax(0,1fr) 52px}.zv-model-header{padding:0 10px}.zv-model-workspace{grid-template-columns:1fr;grid-template-rows:minmax(280px,48vh) auto auto;overflow:auto}.zv-model-viewport{grid-row:1;min-height:280px}.zv-model-left{grid-row:2;border-right:0;border-top:1px solid rgba(212,175,55,.2)}.zv-model-right{grid-row:3;border-left:0;border-top:1px solid rgba(212,175,55,.2)}.zv-model-material-list{max-height:150px}.zv-model-header-actions{gap:4px}.zv-model-header-actions .zv-model-button{padding:7px;font-size:8px}.zv-model-footer{padding:0 10px}}
    `;
    document.head.appendChild(style);
  }
}
