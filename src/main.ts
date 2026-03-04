import { Engine } from './game/Engine.js';
import { Controls } from './ui/Controls.js';
import { Menu } from './ui/Menu.js';
import { Lobby } from './ui/Lobby.js';
import { HUD } from './ui/HUD.js';
import { Host } from './network/Host.js';
import { Client } from './network/Client.js';
import { ARManager } from './ar/ARManager.js';
import { MarkerTracker } from './ar/MarkerTracker.js';
import type { PlayerInfo } from './network/Protocol.js';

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
  // Remove any lingering overlays
  document.querySelectorAll('.game-end-overlay').forEach(el => el.remove());
  document.querySelectorAll('.ar-instruction-overlay').forEach(el => el.remove());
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
  hudInterval = setInterval(() => {
    if (!engine) return;
    const s = engine.getState();
    const alive = s.balls.filter(b => !b.eliminated).length;
    hud.update(s.tick, alive, s.balls.length);
  }, 250);
}

function showEndScreen(message: string): void {
  hud.hide();
  const overlay = document.createElement('div');
  overlay.className = 'game-end-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:300;display:flex;flex-direction:column;' +
    'align-items:center;justify-content:center;background:rgba(0,0,0,0.65);' +
    'font-family:-apple-system,BlinkMacSystemFont,sans-serif;';
  overlay.innerHTML = `
    <div style="font-size:44px;color:#fff;text-shadow:0 0 30px rgba(0,255,170,0.8);margin-bottom:28px;">
      ${message}
    </div>
    <button style="padding:16px 40px;border:none;border-radius:14px;font-size:18px;
      font-weight:700;cursor:pointer;color:#fff;
      background:linear-gradient(135deg,#2979ff,#1565c0);">
      Back to Menu
    </button>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('button')!.addEventListener('click', () => {
    overlay.remove();
    showMenu();
  });
}

function findPlayerName(players: PlayerInfo[], id: string | null): string {
  if (!id) return '???';
  const p = players.find(pl => pl.id === id);
  return p ? p.name : id;
}

/* ------------------------------------------------------------------ */
/*  Play Solo                                                         */
/* ------------------------------------------------------------------ */

menu.onPlaySolo = () => {
  menu.hide();
  canvas.style.display = 'block';

  engine = new Engine(canvas);
  setupControls();

  engine.addBall('player', '#ff4466', 0, 3, true);
  engine.addBot('bot-1', '#44aaff', -2.5, -2);
  engine.addBot('bot-2', '#ffaa22', 2.5, -2);
  engine.addBot('bot-3', '#aa44ff', 0, -3.5);

  engine.onGameOver = (winnerId) => {
    showEndScreen(winnerId === 'player' ? 'You Win!' : winnerId ? `${winnerId} Wins!` : 'Draw!');
  };

  startHudUpdates();
  hud.onLeave = () => showMenu();
  engine.start();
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

    lobby.onStart = () => startHostedGame();
    lobby.onLeave = () => showMenu();
  } catch (err) {
    menu.show();
    menu.showError(`Failed to host: ${err instanceof Error ? err.message : String(err)}`);
  }
};

function startHostedGame(): void {
  if (!host) return;

  // Auto-fill with bots up to 4
  while (host.getPlayers().length < 4) host.addBot();

  const { config, initialState, players } = host.startGame();

  lobby.hide();
  canvas.style.display = 'block';

  engine = new Engine(canvas, config);
  setupControls();

  for (const bs of initialState.balls) {
    if (bs.id === host.getHostPlayerId()) {
      engine.addBall(bs.id, bs.color, bs.position.x, bs.position.z, true);
    } else if (host.isBot(bs.id)) {
      engine.addBot(bs.id, bs.color, bs.position.x, bs.position.z);
    } else {
      engine.addBall(bs.id, bs.color, bs.position.x, bs.position.z);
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
    const isMe = winnerId === host?.getHostPlayerId();
    showEndScreen(
      isMe ? 'You Win!' : winnerId ? `${findPlayerName(players, winnerId)} Wins!` : 'Draw!',
    );
  };

  startHudUpdates();
  hud.onLeave = () => showMenu();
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

      engine = new Engine(canvas, config);
      engine.setAuthoritative(false);
      setupControls();

      for (const bs of initialState.balls) {
        const isLocal = bs.id === client!.getPlayerId();
        engine.addBall(bs.id, bs.color, bs.position.x, bs.position.z, isLocal);
      }
      engine.applyState(initialState);

      engine.onLocalInput = (input) => client?.sendInput(input);

      startHudUpdates();
      hud.onLeave = () => showMenu();
      engine.start();

      client!.onStateUpdate = (state, inputAck) => engine?.applyState(state, inputAck);

      client!.onGameOver = (winnerId) => {
        engine?.stop();
        const isMe = winnerId === client?.getPlayerId();
        showEndScreen(
          isMe ? 'You Win!' : winnerId ? `${findPlayerName(gamePlayers, winnerId)} Wins!` : 'Draw!',
        );
      };
    };

    client.onDisconnected = () => {
      showEndScreen('Disconnected from host');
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
