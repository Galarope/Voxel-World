// Chef d'orchestre : relie moteur, monde, systèmes et interface. Un système = une classe avec
// update(dt) et, au choix, onBlock(x,y,z,avant,après), onChunk(chunk), serialize()/deserialize().
import * as THREE from 'three';
import { World } from '../world/World.js';
import { Generator } from '../world/generator.js';
import { SHRINES, planSites } from '../world/sites.js';
import { B, BLOCKS, T } from '../world/blocks.js';
import { boxes } from '../world/models.js';
import { hashStr } from './noise.js';
import { Input } from './Input.js';
import { loadSettings, storeSettings } from './settings.js';
import { tileColors } from '../render/tiles.js';
import { initMaterials, uniforms, setDetail } from '../render/materials.js';
import { ChunkView } from '../render/ChunkView.js';
import { Sky } from '../render/Sky.js';
import { Weather } from '../render/Weather.js';
import { Effects } from '../render/Effects.js';
import { makeIcons } from '../render/items.js';
import { Hand } from '../render/Hand.js';
import { Player } from '../player/Player.js';
import { Inventory } from '../player/Inventory.js';
import { BuildTools } from '../build/BuildTools.js';
import { History } from '../build/History.js';
import { Signals } from '../systems/Signals.js';
import { Physics } from '../systems/Physics.js';
import { Explosions } from '../systems/Explosions.js';
import { Platforms } from '../systems/Platforms.js';
import { Animals } from '../systems/Animals.js';
import { Ambience } from '../systems/Ambience.js';
import { Discovery } from '../systems/Discovery.js';
import { Interactions } from '../systems/Interactions.js';
import { Foes } from '../systems/Foes.js';
import { Combat } from '../systems/Combat.js';
import { Gibs } from '../combat/Gibs.js';
import { Pickups } from '../systems/Pickups.js';
import { Storage } from '../systems/Storage.js';
import { Base } from '../systems/Base.js';
import { Siege } from '../systems/Siege.js';
import { Buffs } from '../systems/Buffs.js';
import { Farm } from '../systems/Farm.js';
import { Bosses } from '../systems/Bosses.js';
import { Quest } from '../systems/Quest.js';
import { Powers } from '../systems/Powers.js';
import { Atlas } from '../systems/Atlas.js';
import { Rides } from '../systems/Rides.js';
import { Travel } from '../systems/Travel.js';
import { Village } from '../systems/Village.js';
import { Photo } from '../ui/Photo.js';
import { Post } from '../render/Post.js';
import { Grass } from '../render/Grass.js';
import { Audio } from '../audio/Audio.js';
import { Depths } from '../systems/Depths.js';
import { Rewards } from '../systems/Rewards.js';
import { SaveManager } from '../save/SaveManager.js';
import { UI } from '../ui/UI.js';

export const MODES = { creative: 'Créatif', explore: 'Exploration', adventure: 'Aventure' };
/** Rangée du haut du clavier, de gauche à droite : une touche par case de la barre */
export const BAR_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const DAY = 15 * 60; // secondes réelles pour 24 h
export const seedOf = (t) => (/^\d{1,10}$/.test(t) ? Number(t) >>> 0 : hashStr(t));

export class Game {
  constructor(canvas) {
    this.settings = loadSettings(); this.state = 'menu'; this.mode = 'creative'; this.clock = 0; this.hour = 9; this.biome = 'plains'; this.meta = null; this.eco = { q: 0, d: 0 };
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    initMaterials(); this.icons = makeIcons(r); this.post = new Post(r);
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.08, 1200); this.audio = new Audio(this.settings); this.save = new SaveManager(this); this.hand = new Hand();
    this.ui = new UI(this); this.input = new Input(this, canvas); this.photo = new Photo(this);
    addEventListener('resize', () => this.resize()); this.resize();
    addEventListener('visibilitychange', () => { if (document.hidden && this.meta) { this.save.save(); if (this.state === 'play') this.pause(); } });
    addEventListener('pagehide', () => { if (this.meta) this.save.save(); });
    this.last = performance.now(); this.fps = 60; this.slow = 0; this.boot(null); this.ui.menu();
    r.setAnimationLoop((t) => this.frame(t));
  }

  // — Cycle de vie d'un monde (meta = null : décor animé du menu)
  async boot(meta) {
    const edits = meta ? await this.save.loadEdits(meta.id) : null; this.teardown();
    this.meta = meta; this.mode = meta?.mode || 'creative'; this.hour = meta?.hour ?? 9.4; this.stats = { placed: 0, broken: 0, boom: 0, pets: 0, fw: 0, ...meta?.stats }; this.thumb = meta?.thumb;
    const scene = (this.scene = new THREE.Scene()); this.view = new ChunkView(scene); if (meta) this.chart(meta, edits); const w = (this.world = new World(meta ? meta.seed : 20261, this.view, meta ? { sites: meta.sites, dungeons: true, avoid: meta.avoid, caverns: !!meta.caverns } : {})); if (edits) w.edits = edits;
    this.sky = new Sky(scene); this.fx = new Effects(scene, w); this.fx.rainTile = T('c_white'); this.fx.fireTile = T('torch_fire'); this.weather = new Weather(scene, w, this.fx, this.audio, this.sky);
    this.player = new Player(this, this.camera); this.audio.ear = this.player; this.inv = new Inventory(this); this.history = new History(this); this.history.attach(w); this.tools = new BuildTools(this, scene);
    this.signals = new Signals(this); this.physics = new Physics(this); this.explosions = new Explosions(this); this.platforms = new Platforms(this); this.farm = new Farm(this); this.animals = new Animals(this, scene); this.ambience = new Ambience(this); this.discovery = new Discovery(this); this.interactions = new Interactions(this);
    this.combat = new Combat(this); this.foes = new Foes(this, scene); this.gibs = new Gibs(this, scene); this.grass = new Grass(this, scene); this.pickups = new Pickups(this); this.storage = new Storage(this); this.base = new Base(this); this.siege = new Siege(this); this.buffs = new Buffs(this); this.bosses = new Bosses(this); this.quest = new Quest(this); this.powers = new Powers(this); this.atlas = new Atlas(this); this.rides = new Rides(this); this.travel = new Travel(this); this.village = new Village(this); this.depths = new Depths(this); this.rewards = new Rewards(this); this.freeze = 0; this.goal = null; this.landing = false;
    // Registre des systèmes : l'ordre est celui des mises à jour. Ajouter une fonctionnalité = ajouter une entrée.
    this.systems = { platforms: this.platforms, signals: this.signals, physics: this.physics, explosions: this.explosions, interactions: this.interactions, farm: this.farm, animals: this.animals, ambience: this.ambience, discovery: this.discovery, base: this.base, siege: this.siege, buffs: this.buffs, foes: this.foes, bosses: this.bosses, quest: this.quest, powers: this.powers, atlas: this.atlas, rides: this.rides, travel: this.travel, village: this.village, depths: this.depths, rewards: this.rewards, gibs: this.gibs, grass: this.grass, combat: this.combat, pickups: this.pickups, storage: this.storage, weather: { serialize: () => this.weather.serialize(), deserialize: (d) => this.weather.deserialize(d) } };
    const list = Object.values(this.systems), onB = list.filter((s) => s.onBlock), onC = list.filter((s) => s.onChunk); w.listeners.push((...a) => { for (const s of onB) s.onBlock(...a); }); w.onChunk = (c) => { for (const s of onC) s.onChunk(c); };
    if (meta?.sys) for (const k in meta.sys) this.systems[k]?.deserialize?.(meta.sys[k]);
    this.inv.deserialize(meta?.inv); this.inv.onChange = () => { this.hand.setItem(this.tools.handId); this.ui.hotbar(); }; this.hand.id = -1;
    this.spawn = w.gen.findSpawn(); this.fresh = !meta?.player; if (meta?.player) this.player.deserialize(meta.player); else { this.player.teleport(this.spawn.x, this.spawn.y + 0.1, this.spawn.z); this.player.yaw = this.scenic(); this.player.pitch = -0.08; }
    this.tools.ready(); if (meta) this.base.give(); if (this.mode === 'adventure') { this.combat.enter(); if (this.combat.hp <= 0) { this.combat.revive(); this.homeward(); } }
    this.applySettings(); this.saveT = 25; this.inv.onChange();
  }
  /** Place sanctuaires et donjons une fois pour toutes, loin de ce qui a déjà été touché dans ce monde */
  chart(meta, edits) { const ok = Array.isArray(meta.sites) && Array.isArray(meta.avoid) && meta.sites.every((s) => SHRINES[s?.key] && [s.x, s.y, s.z].every(Number.isInteger)); if (ok) return; meta.avoid = [...(edits?.keys() || [])]; meta.sites = planSites(new Generator(meta.seed), new Set(meta.avoid)); }
  scenic() { // oriente le premier regard vers l'eau ou le relief
    const g = this.world.gen, s = this.spawn; let best = 0, by = 0; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; let q = 0; for (const d of [12, 24, 40, 64]) { const h = g.column(Math.floor(s.x - Math.sin(a) * d), Math.floor(s.z - Math.cos(a) * d)).h; q += h < 42 ? 3 : d < 30 ? -Math.abs(h - s.y) * 0.6 : Math.min(3, (h - s.y) * 0.12); } if (q > best) { best = q; by = a; } } return by;
  }
  teardown() { if (!this.world) return; this.world.dispose(); this.tools.dispose(); this.animals.dispose(); this.foes.dispose(); this.gibs.dispose(); this.grass.dispose(); this.weather.dispose(); this.buffs.dispose(); this.village.dispose(); this.scene.traverse((o) => { o.geometry?.dispose?.(); }); this.sky.sun.shadow.map?.dispose(); this.scene.clear(); this.world = null; }
  async start(meta) { // entre dans un monde
    this.audio.start(); this.save.protect(); this.state = 'loading'; this.ui.loading(meta.name); this.input.lock(); this.booting = true; await this.boot(meta); this.booting = false; this.loadT = 0; if (this.input.locked) this.input.clear();
  }
  ready() {
    const p = this.player; if (this.fresh) { this.fresh = false; const y = this.world.topY(Math.floor(p.pos.x), Math.floor(p.pos.z)); p.teleport(p.pos.x, y + 1.02, p.pos.z); }
    if (this.landing) { this.landing = false; p.teleport(...this.base.spot()); } if (this.goal) { const [x, y, z] = this.goal; this.goal = null; p.teleport(...this.base.spot(y === undefined ? [x, this.world.topY(x, z) + 1, z] : [x, y, z])); this.fx.sparks(p.pos.x, p.pos.y + 1, p.pos.z, T('c_purple'), 30, 3, 0.8); }
    this.state = 'play'; this.ui.play(); this.input.lock(); if (this.meta.played < 1 || (this.mode === 'adventure' && !this.combat.guided)) this.ui.startGuide(); else if (this.ui.canExport && this.save.stale(this.meta)) this.ui.toast('Pas de copie récente de ce monde : Échap, puis Exporter une copie'); this.save.save();
  }
  async quit() { this.wantThumb = true; this.render(); await this.save.save(); await this.save.busy; this.state = 'menu'; this.input.unlock(); this.meta = null; await this.boot(null); this.ui.menu(); }
  /** Mort en mode Aventure, puis réveil à la base */
  over(label, lost) { if (this.ui.panelOpen) this.ui.closePanel(true); this.state = 'dead'; this.input.unlock(); this.input.clear(); this.ui.adv.death(label, lost); this.save.save(); }
  homeward() { this.rides.leave(true); this.powers.release(); const p = this.player, b = this.base.at || [this.spawn.x, this.spawn.y, this.spawn.z]; p.flying = false; p.teleport(b[0] + 0.5, b[1] + 1.05, b[2] + 0.5); this.landing = true; this.world.update(p.pos.x, p.pos.z); }
  /** Voyage rapide vers un point [x, y, z] ; y inconnu : la surface */
  voyage(at, name) { this.rides.leave(true); this.powers.release(); const p = this.player, y = at[1] ?? this.world.gen.column(at[0], at[2]).h + 1; p.flying = false; p.teleport(at[0] + 0.5, y + 1.05, at[2] + 0.5); this.goal = at; this.world.update(p.pos.x, p.pos.z); this.state = 'loading'; this.loadT = 0; this.ui.loading(name); this.input.lock(); }
  respawn() { this.combat.revive(); this.foes.clear(true); this.homeward(); this.state = 'loading'; this.loadT = 0; this.ui.loading(this.base.at ? 'Retour à la base' : 'Retour au point de départ'); this.input.lock(); }
  pause() { if (this.state !== 'play' && this.state !== 'panel') return; if (this.ui.panelOpen) this.ui.closePanel(true); this.state = 'pause'; this.input.unlock(); this.input.clear(); this.ui.pause(); this.wantThumb = true; this.saveT = 0.3; }
  resume() { this.state = 'play'; this.ui.play(); this.input.lock(); }
  setMode(m) { this.mode = m; if (m !== 'creative') this.player.flying = false; this.base.give(); if (m === 'adventure') { this.combat.enter(); if (this.combat.hp <= 0) this.combat.revive(); } this.tools.ready(); this.tools.setTool('single', false); this.inv.onChange(); this.ui.hotbar(); this.ui.toast('Mode ' + MODES[m].toLowerCase()); }

  // — Services partagés par les systèmes
  walkers() { return [this.player, ...this.animals.list, ...this.foes.list, ...this.village.list]; }
  scroll(s) { this.tools.take(this.tools.at + s); }
  interact(h) { this.interactions.use(h); }
  setDoor(...a) { this.interactions.setDoor(...a); }
  playNote(...a) { this.interactions.note(...a); }
  launchFirework(...a) { this.interactions.firework(...a); }
  tileCol(i) { return tileColors[i] || [1, 0, 1]; }
  boxesOf(v, x, y, z) { return boxes(v, this.world.mask(x, y, z, v & 255)); }

  onKey(code, key) {
    if (this.state === 'photo') { if (code === 'Escape' || code === 'KeyP') this.photo.close(); else if (code === 'KeyH') this.photo.hide(!this.photo.bar.hidden); return; }
    if (this.state === 'panel') { if (code === 'KeyE' || code === 'KeyG' || code === 'Escape') this.ui.closePanel(); return; }
    if (this.state === 'pause') { if (code === 'Escape') this.ui.escape(); return; }
    if (this.state === 'menu') { if (code === 'Escape') this.ui.escape(); return; }
    if (this.state !== 'play') return;
    const cell = BAR_KEYS.indexOf(code); if (cell >= 0) { if (!this.ui.wheelOpen && cell < this.tools.gear.length + 9) this.tools.take(cell); return; }
    switch (code) {
      case 'KeyE': this.ui.openInventory(); break; case 'KeyG': this.ui.openMap(); break; case 'KeyP': this.photo.open(); break; case 'KeyT': this.powers.dash(); break; case 'KeyV': this.powers.grapple(); break; case 'KeyF': if (this.mode === 'adventure') this.combat.drink(); else this.player.toggleFly(); break; case 'KeyR': this.tools.rotate(); break; case 'KeyX': this.tools.cycleSize(); break; case 'KeyB': this.tools.setBuild(!this.tools.build); break; case 'Tab': this.ui.openWheel(); break;
      case 'KeyQ': if (this.tools.hand === 'weapon') this.tools.setBuild(true); else this.tools.setTool(this.tools.tool.key === 'single' ? this.tools.prevTool.key : 'single'); break; case 'KeyH': this.ui.toggleHud(); break; case 'F3': this.ui.debug = !this.ui.debug; break;
      case 'Escape': if (this.tools.points.length) this.tools.cancel(); else if (!this.input.locked) this.pause(); break;
    }
    if (key === 'm') { this.settings.mute = !this.settings.mute; this.audio.apply(); storeSettings(this.settings); this.ui.toast(this.settings.mute ? 'Son coupé' : 'Son activé'); }
  }
  onKeyUp(code) { if (code === 'Tab' && this.ui.wheelOpen) this.ui.closeWheel(); }

  /** Qualité et distance en vigueur : le réglage du joueur, moins ce que la machine ne suit pas pour l'instant */
  get quality() { return Math.max(0, this.settings.quality - this.eco.q); }
  get dist() { return this.settings.dist - this.eco.d; }
  /** Applique les réglages. Les changer à la main annule la baisse automatique en cours */
  applySettings() { const s = this.settings, key = [s.quality, s.dist, s.auto].join(); if (this.eco.key !== key) this.eco = { q: 0, d: 0, ok: 0, wait: 20, since: 1e9, key }; this.retune(); this.audio.apply(); storeSettings(s); }
  retune() { const q = this.quality; this.world?.setRadius(this.meta ? this.dist : Math.min(8, this.dist)); this.sky?.setShadow(q); setDetail(q); if (!q) this.post.dispose(); if (this.fx) this.fx.quality = [0.45, 0.8, 1][q]; this.resize(); }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [0.85, 1.25, 2][this.quality])); this.renderer.setSize(w, h, false); if (this.camera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); } }

  frame(now) {
    const raw = (now - this.last) / 1000, dt = Math.min(0.1, Math.max(0.001, raw)); this.last = now; if (!this.world) return; this.fps += (1 / Math.max(raw, 0.001) - this.fps) * 0.05; if (this.freeze > 0) this.freeze -= raw; this.input.poll(dt); this.tick(this.freeze > 0 ? dt * 0.12 : dt); // bref arrêt sur image quand un coup porte
    this.render(); this.input.end();
  }
  tick(dt) {
    const { world: w, player: p, fx } = this, play = this.state === 'play', run = play || this.state === 'panel' || this.state === 'dead';
    if (this.state === 'menu') { this.clock += dt; const s = this.spawn, a = this.clock * 0.045 + 1, r = 34; this.camera.fov = 60; this.camera.updateProjectionMatrix(); this.camera.position.set(s.x + Math.cos(a) * r, s.y + 21 + Math.sin(a * 1.7) * 3, s.z + Math.sin(a) * r); this.camera.lookAt(s.x - Math.cos(a) * 6, s.y + 2, s.z - Math.sin(a) * 6); this.camera.updateMatrixWorld(); p.pos.set(s.x, s.y, s.z); this.hour = (this.hour + dt / 26) % 24; if (this.hour > 19.2 || this.hour < 6.8) this.hour = 6.8; }
    if (run) { this.clock += dt; this.hour = (this.hour + (dt * 24) / DAY * (this.settings.freeze && this.mode === 'creative' ? 0 : 1)) % 24; this.meta.played += dt; }
    uniforms.uTime.value = this.clock % 3600; uniforms.uWind.value = 0.7 + this.weather.wet * 1.3;
    if (this.state === 'photo') this.photo.tick(dt); w.update(p.pos.x, p.pos.z);
    if (this.state === 'loading' && !this.booting) { this.loadT += dt; const q = w.progress(3); this.ui.progress(q); p.syncCamera(dt); if (q >= 1 || this.loadT > 25 && w.progress(1) >= 1) this.ready(); }
    if (run || this.state === 'menu') {
      fx.update(dt, this.camera.position);
      if (run) { this.platforms.update(dt); this.signals.wind(dt); p.update(dt); this.tools.update(dt); for (const k in this.systems) if (k !== 'platforms') this.systems[k].update?.(dt); this.ui.tick(dt); } else { this.animals.update(dt); this.ambience.update(dt); this.grass.update(); }
      fx.finish(); this.weather.update(dt, this.camera.position, this.biome, p.under);
      if (run && (this.saveT -= dt) <= 0) { this.saveT = 30; this.wantThumb = true; this.save.save(); }
    } else if (this.state === 'pause') { this.tools.preview(false); if (this.saveT > 0 && (this.saveT -= dt) <= 0) { this.saveT = 30; this.save.save(); } }
    this.sky.update(run || this.state === 'menu' ? dt : 0, this.state === 'photo' ? this.photo.hour : this.hour, this.weather, this.camera.position, w.radius * 16, p.under && this.state !== 'menu'); this.audio.update(dt, this);
    if (run) this.adapt(dt);
  }
  adapt(dt) { // réduit la qualité si la machine peine, la rend dès qu'elle respire (réglage « auto ») ; le réglage choisi, lui, ne bouge jamais
    const e = this.eco; if (!this.settings.auto || document.hidden || this.world.missing > 20) return; e.since += dt; this.slow = this.fps < 36 ? this.slow + dt : Math.max(0, this.slow - dt); e.ok = (e.q || e.d) && this.fps > 52 ? e.ok + dt : 0;
    if (this.slow >= 5) { this.slow = 0; if (this.quality > 0) e.q++; else if (this.dist > 5) e.d++; else return; e.ok = 0; if (e.since < 60) e.wait = Math.min(600, e.wait * 2); /* remontée trop tôt : on patientera davantage */ this.retune(); } else if (e.ok > e.wait) { e.ok = e.since = 0; if (e.d) e.d--; else e.q--; this.retune(); }
  }
  render() {
    const r = this.renderer; r.info.reset(); this.sky.cold = this.biome === 'snow' || this.biome === 'mountain'; if (this.quality) this.post.render(this.scene, this.camera, this.view.group, this); else { r.autoClear = true; this.camera.layers.enableAll(); r.render(this.scene, this.camera); }
    if (this.wantThumb) { this.wantThumb = false; try { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const s = r.domElement, k = Math.min(s.width / 16, s.height / 9); c.getContext('2d').drawImage(s, (s.width - k * 16) / 2, (s.height - k * 9) / 2, k * 16, k * 9, 0, 0, 320, 180); this.thumb = c.toDataURL('image/jpeg', 0.72); } catch { /* vignette facultative */ } }
    if ((this.state === 'play' || this.state === 'panel') && !this.ui.hidden) { this.hand.armor = this.mode === 'adventure' ? this.combat.armor : 0; this.hand.update(1 / Math.max(20, this.fps), this.player, this.world.lightAt(this.camera.position), this.sky, this.camera.aspect, this.combat.draw); r.autoClear = false; r.clearDepth(); r.render(this.hand.scene, this.hand.cam); }
  }
}
export { B, BLOCKS };
