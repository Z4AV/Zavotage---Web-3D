// src/ui/ZavotageRecompensasPanel.ts
// ZAVOTAGE — PANEL RECOMPENSAS TRIPLE AAA
// Pega este archivo tal cual. NO toques Engine.ts, NO toques el layout exterior.
// Solo reemplaza el contenido del CENTRO cuando activeTab === 'RECOMPENSAS'.
// Usa tu StudioItem.ts que ya tienes — NO lo reescribe.
// En ZavotageMenuUI.ts: import { renderRecompensasPanel, RECOMPENSAS_CSS } from './ZavotageRecompensasPanel';
// Y en el centro: if (activeTab === 'RECOMPENSAS') center.innerHTML = renderRecompensasPanel();

export interface RewardPlayer {
  name: string; // 'AV'
  handle: string; // '@AV'
  level: number; // 14
  xp: number; // 6397
  xpGoal: number; // 14000
  zave: number;
  cash: number;
  gold: number;
  streak: number; // días seguidos
  nextClaimIn: string; // '03:42:10'
}

export interface RewardItem {
  id: string;
  title: string;
  desc: string;
  reward: string; // '+500 $ZAVE'
  xp: number;
  progress: number; // 0-100
  current: number;
  goal: number;
  kind: 'DIARIA' | 'SEMANAL' | 'MISION' | 'LOGRO';
  state: 'CLAIM' | 'LOCKED' | 'DONE';
  emoji: string;
  isHot?: boolean;
}

export const DEMO_PLAYER: RewardPlayer = {
  name: 'AV', handle: '@AV', level: 14, xp: 6397, xpGoal: 14000,
  zave: 9791325, cash: 16310000, gold: 182000, streak: 6, nextClaimIn: '03:42:10',
};

export const DEMO_REWARDS: RewardItem[] = [
  { id: 'r1', title: 'Recompensa Diaria', desc: 'Entra hoy a Zavotage y reclama', reward: '+500 $ZAVE', xp: 250, progress: 100, current: 1, goal: 1, kind: 'DIARIA', state: 'CLAIM', emoji: '🎁', isHot: true },
  { id: 'r2', title: 'Camina 1.000 pasos en Isla Ixtapa', desc: 'Explora la isla, no te quedes en lobby', reward: '+800 $ZAVE', xp: 400, progress: 64, current: 640, goal: 1000, kind: 'MISION', state: 'LOCKED', emoji: '🏝️' },
  { id: 'r3', title: 'Visita 3 salas de tu Crew', desc: 'Zavotage Originals te espera', reward: '+350 $ZAVE', xp: 200, progress: 33, current: 1, goal: 3, kind: 'SEMANAL', state: 'LOCKED', emoji: '👑' },
  { id: 'r4', title: 'Equipa una prenda Limited Edition', desc: 'Ponte algo que solo pocos tienen', reward: 'Cofre Dorado', xp: 500, progress: 100, current: 1, goal: 1, kind: 'LOGRO', state: 'DONE', emoji: '✨' },
  { id: 'r5', title: 'Regala 1 item a otro jugador', desc: 'Por User / ID, como en la Tienda', reward: '+200 ORO', xp: 300, progress: 0, current: 0, goal: 1, kind: 'MISION', state: 'LOCKED', emoji: '🎁' },
  { id: 'r6', title: 'Racha 7 días', desc: 'Te falta 1 día para el bonus grande', reward: '+2.000 $ZAVE', xp: 1000, progress: 85, current: 6, goal: 7, kind: 'SEMANAL', state: 'LOCKED', emoji: '🔥' },
];

const fmt = (n: number) => n.toLocaleString('en-US');

export function renderRecompensasPanel(player: RewardPlayer = DEMO_PLAYER, rewards: RewardItem[] = DEMO_REWARDS): string {
  const pct = Math.min(100, Math.round((player.xp / player.xpGoal) * 100));
  const claimable = rewards.filter(r => r.state === 'CLAIM').length;
  const done = rewards.filter(r => r.state === 'DONE').length;
  return `
  <div class="rewards-aaa">
    <div class="rewards-head">
      <div><h2>RECOMPENSAS</h2><p>Gana por jugar, no por pagar — TU PROGRESO EN ZAVOTAGE</p></div>
      <div class="rewards-streak">🔥 RACHA ${player.streak} DÍAS <span>Próximo reclamo en ${player.nextClaimIn}</span></div>
    </div>

    <!-- 1. FICHA COMPACTA + PASE RÁPIDO, NO PERFIL DUPLICADO -->
    <div class="rewards-player">
      <div class="rewards-avatar">AV</div>
      <div class="rewards-player-main">
        <div class="rewards-player-top"><b>${player.name}</b><span class="pill-gold">NIVEL ${player.level}</span><span class="pill-live">● EN LÍNEA</span><span class="pill-claim">${claimable} POR RECLAMAR</span></div>
        <div class="rewards-handle">${player.handle} · ${done}/${rewards.length} recompensas completadas</div>
        <div class="rewards-xp-label"><span>XP ${fmt(player.xp)} · META ${fmt(player.xpGoal)} (${pct}%)</span><span>${player.xpGoal - player.xp} XP PARA NIVEL ${player.level + 1}</span></div>
        <div class="rewards-xpbar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="rewards-balances">
        <div><label>$ZAVE</label><b>${fmt(player.zave)}</b></div>
        <div><label>CASH</label><b>${fmt(player.cash)}</b></div>
        <div><label>ORO</label><b>${fmt(player.gold)}</b></div>
      </div>
    </div>

    <!-- 2. COFRE DIARIO — LA ACCIÓN PRINCIPAL -->
    <div class="rewards-daily">
      <div class="rewards-daily-left"><span class="daily-emoji">🎁</span><div><b>COFRE DIARIO — DÍA ${player.streak}</b><span>Reclama hoy, si fallas mañana pierdes la racha. Mañana: +750 $ZAVE</span></div></div>
      <button class="btn-gold-big" onclick="window.__zav?.claimDaily()">RECLAMAR +500 $ZAVE →</button>
    </div>

    <!-- 3. FILTROS RÁPIDOS -->
    <div class="rewards-filters">
      <button class="chip active">Todas</button><button class="chip">Diarias</button><button class="chip">Misiones</button><button class="chip">Semanales</button><button class="chip">Logros</button><button class="chip">Por reclamar (${claimable})</button>
    </div>

    <!-- 4. GRID DE RECOMPENSAS, SIN HUECO VACÍO -->
    <div class="rewards-grid">
      ${rewards.map(r => `
      <article class="reward-card ${r.state === 'CLAIM' ? 'is-claim' : ''} ${r.state === 'DONE' ? 'is-done' : ''}">
        <div class="reward-top"><span class="reward-emoji">${r.emoji}</span><span class="reward-kind">${r.kind}</span>${r.isHot ? '<span class="hot">🔥 HOT</span>' : ''}</div>
        <h3>${r.title}</h3><p>${r.desc}</p>
        <div class="reward-progress"><span>${r.current}/${r.goal} · ${r.progress}%</span><div class="mini-bar"><i style="width:${r.progress}%"></i></div></div>
        <div class="reward-prize">🎁 ${r.reward} · +${r.xp} XP</div>
        ${r.state === 'CLAIM'
      ? `<button class="btn-gold" onclick="window.__zav?.claimReward('${r.id}')">RECLAMAR →</button>`
      : r.state === 'DONE'
        ? `<button class="btn-done" disabled>✓ RECLAMADO</button>`
        : `<button class="btn-ghost" onclick="window.__zav?.goToMission('${r.id}')">JUGAR PARA COMPLETAR →</button>`}
      </article>`).join('')}
    </div>

    <!-- 5. PASE / NIVEL — CIERRA EL PANEL -->
    <div class="rewards-pass">
      <div><b>🏆 PASE ZAVOTAGE — NIVEL ${player.level}</b><span>Sube de nivel jugando y desbloquea salas, efectos LED y prendas Limited Edition.</span></div>
      <button class="btn-ghost" onclick="window.__zav?.openPasses()">VER PASES →</button>
    </div>
  </div>`;
}

export const RECOMPENSAS_CSS = `
.rewards-aaa{padding:22px;display:flex;flex-direction:column;gap:16px;color:#F5F0E6}
.rewards-head{display:flex;justify-content:space-between;align-items:flex-start}
.rewards-head h2{margin:0;font-size:28px;letter-spacing:3px}
.rewards-head p{margin:4px 0 0;color:#C9C2B4;font-size:11px;letter-spacing:1px}
.rewards-streak{background:#1a1200;border:1px solid #D4AF37;border-radius:999px;padding:10px 14px;font-weight:800;font-size:12px}
.rewards-streak span{display:block;font-weight:400;color:#C9C2B4;font-size:11px}
.rewards-player{display:flex;gap:16px;background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;align-items:center}
.rewards-avatar{width:64px;height:64px;border-radius:50%;background:#000;border:2px solid #D4AF37;display:grid;place-items:center;font-weight:900;font-size:20px;color:#D4AF37;flex-shrink:0}
.rewards-player-main{flex:1}
.rewards-player-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pill-gold{background:#3a2a00;color:#F5D67A;border:1px solid #D4AF37;border-radius:999px;padding:3px 10px;font-size:11px}
.pill-live{color:#3ddc84;font-size:11px}
.pill-claim{background:#D4AF37;color:#000;border-radius:999px;padding:3px 10px;font-size:11px;font-weight:800}
.rewards-handle{color:#C9C2B4;font-size:12px;margin:4px 0 10px}
.rewards-xp-label{display:flex;justify-content:space-between;font-size:11px;color:#C9C2B4}
.rewards-xpbar{height:8px;background:#2a2a2a;border-radius:999px;overflow:hidden;margin-top:6px}
.rewards-xpbar i{display:block;height:100%;background:linear-gradient(90deg,#B7791F,#F5D67A)}
.rewards-balances{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
.rewards-balances div{background:#0a0a0a;border:1px solid rgba(212,175,55,.25);border-radius:10px;padding:10px 12px}
.rewards-balances label{display:block;font-size:10px;color:#C9C2B4;letter-spacing:1px}
.rewards-balances b{color:#F5D67A}
.rewards-daily{display:flex;justify-content:space-between;align-items:center;background:linear-gradient(90deg,rgba(212,175,55,.22),rgba(212,175,55,.05));border:1px solid #D4AF37;border-radius:14px;padding:16px}
.rewards-daily-left{display:flex;gap:12px;align-items:center}.daily-emoji{font-size:32px}
.rewards-daily b{display:block}.rewards-daily span{font-size:12px;color:#C9C2B4}
.btn-gold-big{background:linear-gradient(135deg,#000,#D4AF37);color:#F5D67A;border:1px solid #D4AF37;border-radius:12px;padding:14px 18px;font-weight:900;cursor:pointer}
.rewards-filters{display:flex;gap:8px;flex-wrap:wrap}.chip{background:#111;color:#C9C2B4;border:1px solid rgba(212,175,55,.35);border-radius:999px;padding:8px 14px;cursor:pointer}.chip.active{background:#D4AF37;color:#000;font-weight:800}
.rewards-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
.reward-card{background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}
.reward-card:hover{border-color:#D4AF37;transform:translateY(-3px);box-shadow:0 0 24px rgba(212,175,55,.25)}
.reward-card.is-claim{border-color:#D4AF37;background:linear-gradient(180deg,rgba(212,175,55,.16),#111)}
.reward-card.is-done{opacity:.75}
.reward-top{display:flex;justify-content:space-between;align-items:center}.reward-emoji{font-size:26px}
.reward-kind{font-size:10px;letter-spacing:1px;color:#C9C2B4;border:1px solid rgba(212,175,55,.35);border-radius:999px;padding:3px 8px}
.hot{font-size:11px;color:#ff8a00}
.reward-card h3{margin:0;font-size:16px}.reward-card p{margin:0;font-size:12px;color:#C9C2B4}
.reward-progress{font-size:11px;color:#C9C2B4}.mini-bar{height:6px;background:#2a2a2a;border-radius:999px;overflow:hidden;margin-top:5px}.mini-bar i{display:block;height:100%;background:#D4AF37}
.reward-prize{font-size:12px;background:#0a0a0a;border:1px solid rgba(212,175,55,.25);border-radius:8px;padding:8px}
.btn-gold{background:linear-gradient(135deg,#000,#D4AF37);color:#F5D67A;border:1px solid #D4AF37;border-radius:10px;padding:10px 14px;font-weight:800;cursor:pointer;width:100%}
.btn-ghost{background:transparent;color:#F5D67A;border:1px solid rgba(212,175,55,.6);border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;width:100%}
.btn-done{background:#222;color:#888;border:1px solid #333;border-radius:10px;padding:10px 14px;width:100%}
.rewards-pass{display:flex;justify-content:space-between;align-items:center;background:#111;border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:14px 16px}
.rewards-pass b{display:block}.rewards-pass span{font-size:12px;color:#C9C2B4}.rewards-pass button{width:auto}
@media(max-width:900px){.rewards-player{flex-direction:column;align-items:stretch}.rewards-grid{grid-template-columns:1fr}.rewards-daily,.rewards-pass{flex-direction:column;gap:12px;align-items:stretch}}
`;
