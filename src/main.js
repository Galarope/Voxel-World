import './style.css';
import { Game } from './core/Game.js';

const canvas = document.getElementById('view');
try { window.game = new Game(canvas); } catch (e) {
  console.error(e); const d = document.getElementById('fatal'); d.hidden = false;
  d.querySelector('p').textContent = /webgl/i.test(String(e)) ? 'VoxelWorld a besoin de WebGL 2. Activez l’accélération matérielle dans les réglages de votre navigateur, puis rechargez la page.' : 'Le jeu n’a pas pu démarrer : ' + e.message;
}
