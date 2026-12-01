import './style.css';
import { Engine } from './core/Engine';
import { AssetLoader } from './core/AssetLoader';
import { InputManager } from './core/InputManager';
import { Player } from './entities/Player';
import { MapBuilder } from './world/MapBuilder';
import { CharacterCustomization } from './systems/CharacterCustomization';
import { ZavotageStudioEngine } from './studio/ZavotageStudioEngine';
import { ZavotageMenuUI } from './ui/ZavotageMenuUI';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('No se encontró el contenedor #app');

const worldRoute = window.location.pathname.match(/^\/mundo\/([^/]+)\/?$/);
if (worldRoute) {
  let worldId: string;
  try {
    worldId = decodeURIComponent(worldRoute[1]);
  } catch {
    worldId = '';
  }
  void import('./world/WorldScenePage')
    .then(({ WorldScenePage }) => new WorldScenePage().mount(app, worldId))
    .catch((error: unknown) => {
      console.error('No se pudo abrir la ruta del mundo.', error);
      app.textContent = 'No se pudo cargar este mundo.';
    });
} else {
  const engine = new Engine(app);
  const loader = new AssetLoader();
  const input = new InputManager();
  const player = new Player();
  const mapBuilder = new MapBuilder(5);
  const customization = new CharacterCustomization();
  const studio = new ZavotageStudioEngine(loader);

  player.attachPhysics(studio.physics);

  const placeholder = engine.scene.getObjectByName('Placeholder_Player');
  if (placeholder) placeholder.visible = false;

  engine.scene.add(mapBuilder.root);
  engine.scene.add(studio.worldGroup);
  engine.scene.add(player.object);

  new ZavotageMenuUI(customization, studio, (serverId) => {
    const active = studio.getActiveServer();
    // En el Lobby ocultamos el terreno pesado; en servidores activamos el mundo
    mapBuilder.root.visible = !active.isLobby;
    if (serverId === 'srv_ixtapa_01') {
      player.object.position.copy(mapBuilder.spawnPoint);
    } else {
      player.object.position.set(0, 2, 0);
    }
    player.syncBodyToObject();
  }, (isOpen, previewContainer, playerId) => {
    player.setMenuPreview(isOpen);
    engine.setPlayerPreview(playerId, player.object, isOpen);
    engine.setRenderTarget(isOpen ? previewContainer : null);
  }, (playerId, color) => {
    engine.setPlayerPreviewBackground(playerId, color);
  }, (appearance) => {
    const characterClone = customization.createCharacterPreviewClone(appearance);
    return engine.captureCharacterPreview(characterClone);
  });

  async function initScene(): Promise<void> {
    try {
      await mapBuilder.buildFromGLB(loader, '/models/mapa_01.glb');
      await player.loadRig(loader, '/models/prueba.glb');

      player.object.position.copy(mapBuilder.spawnPoint);
      player.syncBodyToObject();
      customization.bindCharacter(player.object);

      // Inicia en el Lobby principal estable
      await studio.switchServer('lobby_main');
      mapBuilder.root.visible = false;
    } catch (err) {
      console.error(err);
    }
  }

  void initScene();

  engine.start((delta) => {
    studio.physics.step(delta);
    const active = studio.getActiveServer();
    player.update(delta, input, engine.camera, (x, z) => {
      if (active.isLobby) return 0;
      return mapBuilder.getGroundHeightAt(x, z);
    });
  });
}