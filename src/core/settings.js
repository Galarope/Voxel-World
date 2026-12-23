// Réglages persistants
const KEY = 'voxelworld.settings';
const DEF = { quality: 2, auto: true, dist: 9, fov: 75, sens: 1, invertY: false, bob: true, shake: true, volume: 0.8, sfx: 0.9, music: 0.6, mute: false, animals: 14, freeze: false, danger: 1, size: 2, dig: 4, help: true };
export function loadSettings() { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } }
export function storeSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* stockage indisponible */ } }
