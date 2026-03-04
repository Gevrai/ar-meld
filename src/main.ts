import { Engine } from './game/Engine.js';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const engine = new Engine(canvas);

// Local player
engine.addBall('player', '#ff4466', 0, 3, true);

// Bots
engine.addBot('bot-1', '#44aaff', -2.5, -2);
engine.addBot('bot-2', '#ffaa22', 2.5, -2);
engine.addBot('bot-3', '#aa44ff', 0, -3.5);

engine.start();
