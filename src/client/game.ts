import { createGame } from './game/createGame';

document.addEventListener('DOMContentLoaded', () => {
  const parent = document.getElementById('game-container');
  const uiRoot = document.getElementById('ui');
  if (parent && uiRoot) createGame(parent, uiRoot);
});
