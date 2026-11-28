export type GamePhase = 'MENU' | 'PLAYING' | 'PAUSED';

export interface PlayerStats {
  health: number;
  maxHealth: number;
  cash: number;
  currentJobId: string | null;
}

export interface JobConfig {
  id: string;
  title: string;
  reward: number;
  durationSeconds: number;
}

export interface CharacterAppearance {
    skinColor: string;
    shirtColor: string;
    pantsColor: string;
    bodyScale: number;
    headScale: number;
    accessoryHead?: string | null;
}

export const DEFAULT_APPEARANCE: CharacterAppearance = {
    skinColor: '#e5b869',
    shirtColor: '#7a8fa1',
    pantsColor: '#5c6f82',
    bodyScale: 1.0,
    headScale: 1.0,
    accessoryHead: null,
};