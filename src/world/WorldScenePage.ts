import * as THREE from 'three';
import { AssetLoader } from '../core/AssetLoader';
import { DEMO_WORLD, DEMO_WORLD_ID } from '../data/demoWorld';
import type { World } from '../services/worlds';

export class WorldScenePage {
  private readonly loader = new AssetLoader();

  public mount(container: HTMLElement, worldId: string): void {
    this.injectStyles();
    container.replaceChildren();
    const root = document.createElement('main');
    root.className = 'zv-world-page';
    root.innerHTML = `
      <header class="zv-world-page-header">
        <a class="zv-world-back" href="/">← Volver a Explorar</a>
        <div class="zv-world-page-brand">ZAVOTAGE <span>WORLD</span></div>
      </header>
      <section class="zv-world-page-content">
        <div class="zv-world-page-status" role="status">Cargando mundo...</div>
        <div class="zv-world-viewport" hidden></div>
        <div class="zv-world-info" hidden></div>
      </section>
    `;
    container.appendChild(root);
    void this.load(root, worldId);
  }

  private injectStyles(): void {
    if (document.getElementById('zavotage-world-page-styles')) return;
    const style = document.createElement('style');
    style.id = 'zavotage-world-page-styles';
    style.textContent = `
      .zv-world-page { position:fixed; inset:0; overflow:auto; background:#080808; color:#F5F0E6; font-family:Inter,system-ui,sans-serif; }
      .zv-world-page [hidden] { display:none !important; }
      .zv-world-page-header { position:relative; z-index:2; height:58px; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:0 20px; border-bottom:1px solid rgba(212,175,55,.35); background:#080808; }
      .zv-world-back { color:#D4AF37; font-size:11px; text-decoration:none; }
      .zv-world-back:hover { color:#F5D67A; }
      .zv-world-page-brand { color:#F5F0E6; font-weight:900; letter-spacing:2px; }
      .zv-world-page-brand span { color:#D4AF37; }
      .zv-world-page-content { min-height:calc(100% - 58px); display:grid; grid-template-rows:minmax(320px,1fr) auto; }
      .zv-world-page-status { display:grid; place-items:center; padding:28px; color:#F5D67A; font-size:14px; text-align:center; }
      .zv-world-viewport { position:relative; min-height:65vh; overflow:hidden; background:#0A0A0A; }
      .zv-world-viewport canvas { display:block; width:100%; height:100%; }
      .zv-world-info { padding:16px 22px 22px; border-top:1px solid rgba(212,175,55,.25); background:#080808; }
      .zv-world-info h1 { margin-bottom:5px; color:#F5D67A; font-family:Georgia,serif; font-size:24px; }
      .zv-world-info p { max-width:860px; color:#C9C2B4; font-size:12px; line-height:1.55; }
      .zv-world-info-meta { margin-top:8px; color:#D4AF37; font-size:10px; }
      @media(max-width:600px) { .zv-world-page-header { padding:0 12px; } .zv-world-viewport { min-height:58vh; } }
    `;
    document.head.appendChild(style);
  }

  private async load(root: HTMLElement, worldId: string): Promise<void> {
    const status = root.querySelector<HTMLDivElement>('.zv-world-page-status');
    const viewport = root.querySelector<HTMLDivElement>('.zv-world-viewport');
    const info = root.querySelector<HTMLDivElement>('.zv-world-info');
    if (!status || !viewport || !info) throw new Error('La vista del mundo no está completa.');
    if (!worldId) {
      status.textContent = 'Este mundo no existe';
      return;
    }

    try {
      const { getPublicWorld } = await import('../services/worlds');
      let world: World | null;
      let previewNotice = '';
      if (worldId === DEMO_WORLD_ID) {
        let timeoutId = 0;
        try {
          const result = await Promise.race([
            getPublicWorld(worldId).then((fetchedWorld) => ({ world: fetchedWorld, isPreview: false })),
            new Promise<{ world: World; isPreview: true }>((resolve) => {
              timeoutId = window.setTimeout(
                () => resolve({ world: { ...DEMO_WORLD, models: [] }, isPreview: true }),
                3000,
              );
            }),
          ]);
          world = result.world;
          if (result.isPreview) {
            previewNotice = 'Vista previa local: Firestore no respondió y los cambios no se guardarán.';
          }
        } catch (error) {
          console.error('No se pudo consultar Firestore; se abre la vista previa del mundo de prueba.', error);
          world = { ...DEMO_WORLD, models: [] };
          previewNotice = 'Vista previa local: Firestore no respondió y los cambios no se guardarán.';
        } finally {
          window.clearTimeout(timeoutId);
        }
      } else {
        world = await getPublicWorld(worldId);
      }
      if (!world) {
        status.textContent = 'Este mundo no existe';
        return;
      }

      const scene = new THREE.Scene();
      const wallColor = this.safeColor(world.wallColor, '#0A0A0A');
      const floorColor = this.safeColor(world.floorColor, '#17120A');
      scene.background = new THREE.Color(wallColor);

      const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000);
      camera.position.set(13, 10, 15);
      camera.lookAt(0, 2, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      viewport.replaceChildren(renderer.domElement);
      viewport.hidden = false;

      const room = new THREE.Group();
      const floorMaterial = new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.85 });
      const wallMaterial = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.95 });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.35, 24), floorMaterial);
      floor.position.y = -0.18;
      floor.receiveShadow = true;
      room.add(floor);
      this.addWall(room, wallMaterial, 24, 10, 0.3, new THREE.Vector3(0, 5, -12));
      this.addWall(room, wallMaterial, 0.3, 10, 24, new THREE.Vector3(-12, 5, 0));
      this.addWall(room, wallMaterial, 0.3, 10, 24, new THREE.Vector3(12, 5, 0));
      room.add(new THREE.GridHelper(24, 24, 0x8c6a1a, 0x3f3218));
      scene.add(room);

      const intensity = THREE.MathUtils.clamp(world.lighting, 0.1, 4);
      scene.add(new THREE.HemisphereLight(0xfff1d0, 0x393126, intensity));
      const keyLight = new THREE.DirectionalLight(0xffe6a3, intensity * 1.2);
      keyLight.position.set(8, 15, 7);
      keyLight.castShadow = true;
      scene.add(keyLight);

      const modelErrors: string[] = [];
      for (const modelData of world.models) {
        try {
          const model = await this.loader.cloneModel(modelData.glbUrl);
          const position = modelData.position ?? [0, 0, 0];
          model.position.set(position[0], position[1], position[2]);
          model.rotation.y = modelData.rotationY ?? 0;
          model.scale.setScalar(THREE.MathUtils.clamp(modelData.scale ?? 1, 0.01, 100));
          model.traverse((object) => {
            if (object instanceof THREE.Mesh) {
              object.castShadow = true;
              object.receiveShadow = true;
            }
          });
          scene.add(model);
        } catch (error) {
          console.error(`No se pudo cargar un modelo del mundo "${world.worldId}".`, error);
          modelErrors.push(modelData.glbUrl);
        }
      }

      info.hidden = false;
      const title = document.createElement('h1');
      title.textContent = world.title;
      const description = document.createElement('p');
      description.textContent = world.description;
      const meta = document.createElement('div');
      meta.className = 'zv-world-info-meta';
      meta.textContent = `${world.category} · Creado por @${world.ownerUsername}`;
      info.replaceChildren(title, description, meta);
      if (previewNotice) {
        const notice = document.createElement('p');
        notice.className = 'zv-world-info-meta';
        notice.textContent = previewNotice;
        info.appendChild(notice);
      }

      status.hidden = true;
      if (modelErrors.length) {
        const modelWarning = document.createElement('p');
        modelWarning.className = 'zv-world-info-meta';
        modelWarning.textContent = `No se pudieron cargar ${modelErrors.length} modelo(s) de este mundo.`;
        info.appendChild(modelWarning);
      }

      const resize = (): void => {
        const bounds = viewport.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) return;
        camera.aspect = bounds.width / bounds.height;
        camera.updateProjectionMatrix();
        renderer.setSize(bounds.width, bounds.height);
      };
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(viewport);
      window.addEventListener('resize', resize);
      resize();
      renderer.setAnimationLoop(() => renderer.render(scene, camera));
    } catch (error) {
      console.error(`No se pudo cargar el mundo "${worldId}".`, error);
      status.textContent = error instanceof Error
        ? `No se pudo cargar este mundo: ${error.message}`
        : 'No se pudo cargar este mundo.';
    }
  }

  private addWall(
    room: THREE.Group,
    material: THREE.MeshStandardMaterial,
    width: number,
    height: number,
    depth: number,
    position: THREE.Vector3,
  ): void {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    wall.position.copy(position);
    wall.receiveShadow = true;
    room.add(wall);
  }

  private safeColor(value: string, fallback: string): string {
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  }
}
