import { Engine } from './game/Engine.js';
import { Controls } from './ui/Controls.js';
import { Menu } from './ui/Menu.js';
import { Lobby } from './ui/Lobby.js';
import { HUD } from './ui/HUD.js';
import { Host } from './network/Host.js';
import { Client } from './network/Client.js';
import { ARManager } from './ar/ARManager.js';
import { MarkerTracker } from './ar/MarkerTracker.js';
import { SoundManager } from './ui/SoundManager.js';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root')!;

let engine: Engine | null = null;
let controls: Controls | null = null;
let host: Host | null = null;
let client: Client | null = null;
let hudInterval: ReturnType<typeof setInterval> | null = null;

const menu = new Menu();
const lobby = new Lobby();
const hud = new HUD();
const arManager = new ARManager();
const markerTracker = new MarkerTracker();
const soundManager = new SoundManager();

let currentPlayers: { id: string; name: string; color: string }[] = [];
let isSoloMode = false;

uiRoot.appendChild(menu.container);
uiRoot.appendChild(lobby.container);
uiRoot.appendChild(hud.container);

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function cleanup(): void {
  disableAR();
  engine?.destroy();
  engine = null;
  controls?.destroy();
  controls = null;
  document.getElementById('controls-root')?.remove();
  host?.destroy();
  host = null;
  client?.destroy();
  client = null;
  if (hudInterval) { clearInterval(hudInterval); hudInterval = null; }
  document.querySelectorAll('.game-end-overlay').forEach(el => el.remove());
  document.querySelectorAll('.ar-instruction-overlay').forEach(el => el.remove());
  document.querySelectorAll('.countdown-num').forEach(el => el.remove());
  hud.hideConnectionStatus();
}

function showMenu(): void {
  cleanup();
  canvas.style.display = 'none';
  lobby.hide();
  hud.hide();
  menu.show();
}

function setupControls(): void {
  const cRoot = document.createElement('div');
  cRoot.id = 'controls-root';
  uiRoot.appendChild(cRoot);
  controls = new Controls();
  controls.init(cRoot);
  engine!.setControls(controls);
}

function startHudUpdates(): void {
  hud.show();
  hud.setARActive(arManager.isActive());
  hud.onToggleAR = () => { void toggleAR(); };
  hud.onToggleMute = () => {
    const muted = soundManager.toggleMute();
    hud.setMuted(muted);
  };
  hudInterval = setInterval(() => {
    if (!engine) return;
    const s = engine.getState();
    const alive = s.balls.filter(b => !b.eliminated).length;
    hud.update(s.tick, alive, s.balls.length);
  }, 250);
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function showCountdown(): Promise<void> {
  if (!document.getElementById('countdown-styles')) {
    const s = document.createElement('style');
    s.id = 'countdown-styles';
    s.textContent = `
      @keyframes countPop {
        0% { transform: translate(-50%,-50%) scale(0.3); opacity: 0; }
        30% { transform: translate(-50%,-50%) scale(1.15); opacity: 1; }
        70% { transform: translate(-50%,-50%) scale(1); opacity: 1; }
        100% { transform: translate(-50%,-50%) scale(0.8); opacity: 0; }
      }
      .countdown-num {
        position: fixed; top: 50%; left: 50%;
        transform: translate(-50%,-50%);
        font-size: 120px; font-weight: 900;
        color: #fff; text-shadow: 0 0 40px rgba(0,255,170,0.8);
        z-index: 250; pointer-events: none;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        animation: countPop 0.75s ease forwards;
      }
    `;
    document.head.appendChild(s);
  }

  return new Promise((resolve) => {
    const steps = ['3', '2', '1', 'GO!'];
    let i = 0;
    const showNext = () => {
      if (i >= steps.length) { resolve(); return; }
      const el = document.createElement('div');
      el.className = 'countdown-num';
      el.textContent = steps[i];
      if (steps[i] === 'GO!') {
        el.style.color = '#00ffaa';
        el.style.fontSize = '100px';
        soundManager.playGo();
      } else {
        soundManager.playCountdownTick();
      }
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 700);
      i++;
      setTimeout(showNext, 750);
    };
    showNext();
  });
}

function showEndScreen(
  winnerId: string | null,
  players: { id: string; name: string; color: string }[],
  eliminationOrder: { id: string; tick: number }[],
): void {
  hud.hide();

  const winner = players.find(p => p.id === winnerId);
  const winnerName = winner ? winner.name : 'Nobody';
  const winnerColor = winner ? winner.color : '#ffffff';

  if (winnerId) soundManager.playWin();

  // Build standings: winner first, then eliminated in reverse
  const standings: { name: string; color: string; place: number }[] = [];
  if (winner) standings.push({ name: winner.name, color: winner.color, place: 1 });
  for (let i = eliminationOrder.length - 1; i >= 0; i--) {
    const p = players.find(pl => pl.id === eliminationOrder[i].id);
    if (p) standings.push({ name: p.name, color: p.color, place: standings.length + 1 });
  }

  const standingsHtml = standings.map(s =>
    `<div style="display:flex;align-items:center;gap:10px;padding:8px 14px;
      background:rgba(255,255,255,${s.place === 1 ? '0.12' : '0.05'});border-radius:10px;margin-bottom:4px;">
      <span style="color:rgba(255,255,255,0.4);font-size:14px;width:24px;">#${s.place}</span>
      <span style="width:14px;height:14px;border-radius:50%;background:${s.color};flex-shrink:0;"></span>
      <span style="color:#fff;font-size:15px;">${escHtml(s.name)}</span>
    </div>`,
  ).join('');

  if (!document.getElementById('end-screen-styles')) {
    const s = document.createElement('style');
    s.id = 'end-screen-styles';
    s.textContent = `
      @keyframes endFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes winnerPulse { 0%,100% { transform: scale(1); box-shadow: 0 0 20px currentColor; }
        50% { transform: scale(1.4); box-shadow: 0 0 40px currentColor; } }
      @keyframes winnerBounce { 0% { transform: scale(0.3); } 50% { transform: scale(1.15); } 100% { transform: scale(1); } }
    `;
    document.head.appendChild(s);
  }

  const overlay = document.createElement('div');
  overlay.className = 'game-end-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:300;display:flex;flex-direction:column;' +
    'align-items:center;justify-content:center;background:rgba(0,0,0,0.7);' +
    'font-family:-apple-system,BlinkMacSystemFont,sans-serif;' +
    'animation:endFadeIn 0.4s ease;';

  overlay.innerHTML = `
    <div style="width:22px;height:22px;border-radius:50%;background:${winnerColor};
      margin-bottom:10px;color:${winnerColor};animation:winnerPulse 1.5s ease infinite;"></div>
    <div style="font-size:48px;font-weight:900;margin-bottom:4px;animation:winnerBounce 0.6s ease;">
      ${winnerId ? '🏆' : '🤝'}
    </div>
    <div style="font-size:26px;font-weight:700;color:${winnerColor};margin-bottom:6px;
      text-shadow:0 0 20px ${winnerColor}55;">
      ${winnerId ? escHtml(winnerName) + ' Wins!' : 'Draw!'}
    </div>
    <div style="font-size:13px;color:rgba(255,255,255,0.45);margin-bottom:16px;">Final Standings</div>
    <div style="width:260px;margin-bottom:22px;">${standingsHtml}</div>
    <div style="display:flex;flex-direction:column;gap:8px;width:220px;">
      <button class="end-play-again" style="padding:14px;border:none;border-radius:12px;font-size:16px;
        font-weight:700;cursor:pointer;color:#fff;
        background:linear-gradient(135deg,#00c853,#009624);">
        Play Again
      </button>
      <button class="end-back-menu" style="padding:12px;border:none;border-radius:12px;font-size:15px;
        font-weight:600;cursor:pointer;color:#fff;background:rgba(255,255,255,0.12);">
        Back to Menu
      </button>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('.end-play-again')!.addEventListener('click', () => {
    overlay.remove();
    if (isSoloMode) {
      cleanup();
      void startSoloGame();
    } else {
      showMenu();
    }
  });

  overlay.querySelector('.end-back-menu')!.addEventListener('click', () => {
    overlay.remove();
    showMenu();
  });
}

function wireEngineSounds(): void {
  if (!engine) return;
  engine.onBallCollision = (intensity) => soundManager.playCollision(intensity);
  engine.onBallEliminated = () => soundManager.playElimination();
}

/* ------------------------------------------------------------------ */
/*  Play Solo                                                         */
/* ------------------------------------------------------------------ */

async function startSoloGame(): Promise<void> {
  canvas.style.display = 'block';

  engine = new Engine(canvas);
  setupControls();

  const playerName = localStorage.getItem('ballball-name') || 'You';
  engine.addBall('player', '#ff4466', 0, 3, true, playerName);
  engine.addBot('bot-1', '#44aaff', -2.5, -2, 'Bot 1');
  engine.addBot('bot-2', '#ffaa22', 2.5, -2, 'Bot 2');
  engine.addBot('bot-3', '#aa44ff', 0, -3.5, 'Bot 3');

  currentPlayers = [
    { id: 'player', name: playerName, color: '#ff4466' },
    { id: 'bot-1', name: 'Bot 1', color: '#44aaff' },
    { id: 'bot-2', name: 'Bot 2', color: '#ffaa22' },
    { id: 'bot-3', name: 'Bot 3', color: '#aa44ff' },
  ];
  isSoloMode = true;

  engine.onGameOver = (winnerId) => {
    const elimOrder = engine?.getEliminationOrder() || [];
    showEndScreen(winnerId, currentPlayers, elimOrder);
  };

  wireEngineSounds();
  startHudUpdates();
  hud.onLeave = () => showMenu();

  engine.renderOnce();
  await showCountdown();
  engine.start();
}

menu.onPlaySolo = () => {
  menu.hide();
  void startSoloGame();
};

/* ------------------------------------------------------------------ */
/*  Host Game                                                         */
/* ------------------------------------------------------------------ */

menu.onHostGame = async (playerName: string) => {
  menu.hide();
  try {
    host = new Host(playerName);
    const code = await host.create();
    lobby.show(code, host.getPlayers(), true);

    host.onLobbyUpdate = (players) => lobby.updatePlayers(players);

    lobby.onAddBot = () => {
      host?.addBot();
      lobby.updatePlayers(host!.getPlayers());
    };

    lobby.onStart = () => { void startHostedGame(); };
    lobby.onLeave = () => showMenu();
  } catch (err) {
    menu.show();
    menu.showError(`Failed to host: ${err instanceof Error ? err.message : String(err)}`);
  }
};

async function startHostedGame(): Promise<void> {
  if (!host) return;

  // Auto-fill with bots up to 4
  while (host.getPlayers().length < 4) host.addBot();

  const { config, initialState, players } = host.startGame();

  currentPlayers = players.map(p => ({ id: p.id, name: p.name, color: p.color }));
  isSoloMode = false;

  lobby.hide();
  canvas.style.display = 'block';

  engine = new Engine(canvas, config);
  setupControls();

  for (const bs of initialState.balls) {
    const pInfo = players.find(p => p.id === bs.id);
    const pName = pInfo?.name || bs.id;
    if (bs.id === host.getHostPlayerId()) {
      engine.addBall(bs.id, bs.color, bs.position.x, bs.position.z, true, pName);
    } else if (host.isBot(bs.id)) {
      engine.addBot(bs.id, bs.color, bs.position.x, bs.position.z, pName);
    } else {
      engine.addBall(bs.id, bs.color, bs.position.x, bs.position.z, false, pName);
    }
  }

  // Wire networking
  let tickCounter = 0;
  engine.onTick = (state) => {
    tickCounter++;
    if (tickCounter % 3 === 0) host?.broadcastState(state);
  };

  host.onRemoteInput = (id, input) => engine?.setRemoteInput(id, input);
  host.onPlayerDisconnected = (id) => engine?.eliminatePlayer(id);

  engine.onGameOver = (winnerId) => {
    host?.broadcastGameOver(winnerId);
    const elimOrder = engine?.getEliminationOrder() || [];
    showEndScreen(winnerId, currentPlayers, elimOrder);
  };

  wireEngineSounds();
  startHudUpdates();
  hud.setConnectionStatus('connected');
  hud.onLeave = () => showMenu();

  engine.renderOnce();
  await showCountdown();
  engine.start();
}

/* ------------------------------------------------------------------ */
/*  Join Game                                                         */
/* ------------------------------------------------------------------ */

menu.onJoinGame = async (playerName: string, code: string) => {
  menu.hide();
  try {
    client = new Client();
    const { players } = await client.connect(code, playerName);

    lobby.show(code, players, false);

    client.onLobbyUpdate = (p) => lobby.updatePlayers(p);

    client.onGameStart = (config, initialState, gamePlayers) => {
      lobby.hide();
      canvas.style.display = 'block';

      currentPlayers = gamePlayers.map(p => ({ id: p.id, name: p.name, color: p.color }));
      isSoloMode = false;

      engine = new Engine(canvas, config);
      engine.setAuthoritative(false);
      setupControls();

      for (const bs of initialState.balls) {
        const isLocal = bs.id === client!.getPlayerId();
        const pInfo = gamePlayers.find(p => p.id === bs.id);
        engine.addBall(bs.id, bs.color, bs.position.x, bs.position.z, isLocal, pInfo?.name);
      }
      engine.applyState(initialState);

      engine.onLocalInput = (input) => client?.sendInput(input);

      wireEngineSounds();
      startHudUpdates();
      hud.setConnectionStatus('connected');
      hud.onLeave = () => showMenu();

      engine.renderOnce();
      void showCountdown().then(() => {
        engine?.start();

        client!.onStateUpdate = (state, inputAck) => engine?.applyState(state, inputAck);

        client!.onGameOver = (winnerId) => {
          engine?.stop();
          const elimOrder = engine?.getEliminationOrder() || [];
          showEndScreen(winnerId, currentPlayers, elimOrder);
        };
      });
    };

    client.onDisconnected = () => {
      hud.setConnectionStatus('disconnected');
      showEndScreen(null, currentPlayers, []);
    };

    lobby.onLeave = () => showMenu();
  } catch (err) {
    client?.destroy();
    client = null;
    menu.show();
    menu.showError(`Failed to join: ${err instanceof Error ? err.message : String(err)}`);
  }
};

/* ------------------------------------------------------------------ */
/*  AR Mode                                                           */
/* ------------------------------------------------------------------ */

let arTapHandler: ((e: PointerEvent) => void) | null = null;

async function toggleAR(): Promise<void> {
  if (arManager.isActive()) {
    disableAR();
    return;
  }

  const ok = await arManager.startAR();
  if (!ok) {
    showARError('Camera permission denied. AR requires HTTPS or localhost.');
    return;
  }

  // Start device orientation tracking (best-effort)
  await markerTracker.startOrientationTracking();

  // Enable AR rendering on the engine
  engine?.enableAR(arManager, markerTracker);
  hud.setARActive(true);

  // Show instruction overlay
  showARInstruction();
}

function disableAR(): void {
  if (!arManager.isActive()) return;

  markerTracker.stopOrientationTracking();
  markerTracker.clearAnchor();
  arManager.stopAR();
  engine?.disableAR();
  hud.setARActive(false);

  if (arTapHandler) {
    window.removeEventListener('pointerdown', arTapHandler);
    arTapHandler = null;
  }
  document.querySelectorAll('.ar-instruction-overlay').forEach(el => el.remove());
}

function showARInstruction(): void {
  document.querySelectorAll('.ar-instruction-overlay').forEach(el => el.remove());

  const overlay = document.createElement('div');
  overlay.className = 'ar-instruction-overlay';
  overlay.style.cssText =
    'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:160;' +
    'background:rgba(0,0,0,0.7);color:#fff;padding:12px 24px;border-radius:14px;' +
    'font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:15px;' +
    'pointer-events:none;text-align:center;max-width:320px;' +
    'animation:arFadeIn 0.3s ease;';
  overlay.textContent = 'Tap anywhere to place the arena on a surface';
  document.body.appendChild(overlay);

  // Inject keyframe if needed
  if (!document.getElementById('ar-anim-styles')) {
    const s = document.createElement('style');
    s.id = 'ar-anim-styles';
    s.textContent = '@keyframes arFadeIn{from{opacity:0;transform:translateX(-50%) translateY(10px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}';
    document.head.appendChild(s);
  }

  arTapHandler = (e: PointerEvent) => {
    if (!arManager.isActive()) return;
    const nx = e.clientX / window.innerWidth;
    const ny = e.clientY / window.innerHeight;
    markerTracker.onTap(nx, ny);
    overlay.textContent = 'Arena placed! Tap again to reposition.';
    setTimeout(() => overlay.remove(), 2000);
  };
  window.addEventListener('pointerdown', arTapHandler);
}

function showARError(msg: string): void {
  const overlay = document.createElement('div');
  overlay.className = 'ar-instruction-overlay';
  overlay.style.cssText =
    'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:160;' +
    'background:rgba(200,30,30,0.85);color:#fff;padding:12px 24px;border-radius:14px;' +
    'font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:14px;' +
    'text-align:center;max-width:320px;';
  overlay.textContent = msg;
  document.body.appendChild(overlay);
  setTimeout(() => overlay.remove(), 4000);
}

/* ------------------------------------------------------------------ */
/*  Bootstrap                                                         */
/* ------------------------------------------------------------------ */

showMenu();
