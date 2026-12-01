import type { World } from '../services/worlds';

export const DEMO_WORLD_ID = 'zav-neo-mi-cuarto';

export const DEMO_WORLD: World = {
  worldId: DEMO_WORLD_ID,
  ownerUid: 'demo-zav-neo',
  ownerUsername: 'zav.neo',
  title: 'Mi Cuarto Neo',
  description: 'Un espacio personal para relajarse, escuchar música y conocer gente.',
  category: 'Social',
  imageUrl: '/Fondo_Zavotage.jpg',
  isPublic: true,
  models: [],
  floorColor: '#17120A',
  wallColor: '#0A0A0A',
  lighting: 1.2,
  visits: 128,
  visitsToday: 128,
  lastVisitReset: new Date(),
  createdAt: new Date(),
  isDemo: true,
};
