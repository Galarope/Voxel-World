// Formes des outils : (a, b) coins -> liste plate [x,y,z,…]
export const MAX_CELLS = 65536;
const range = (a, b) => [Math.min(a, b), Math.max(a, b)];
export function box(a, b, keep = () => true) {
  const [x0, x1] = range(a.x, b.x), [y0, y1] = range(a.y, b.y), [z0, z1] = range(a.z, b.z), out = [];
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (keep((x === x0 || x === x1) + 0, (y === y0 || y === y1) + 0, (z === z0 || z === z1) + 0)) { out.push(x, y, z); if (out.length > MAX_CELLS * 3) return out; }
  return out;
}
export function ellipsoid(a, b) {
  const [x0, x1] = range(a.x, b.x), [y0, y1] = range(a.y, b.y), [z0, z1] = range(a.z, b.z), out = [], c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r = [(x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2, (z1 - z0 + 1) / 2];
  const inside = (x, y, z) => ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2 <= 1.02;
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inside(x, y, z) && !(inside(x + 1, y, z) && inside(x - 1, y, z) && inside(x, y + 1, z) && inside(x, y - 1, z) && inside(x, y, z + 1) && inside(x, y, z - 1))) { out.push(x, y, z); if (out.length > MAX_CELLS * 3) return out; }
  return out;
}
/** steps : nombre de points à définir ; plane : contrainte du 2e point */
export const TOOLS = [
  { key: 'single', name: 'Bloc', icon: 'M7 7h10v10H7z', hint: 'Un cube à la fois. Bouton maintenu : on dessine' },
  { key: 'line', name: 'Ligne', icon: 'M4 20 20 4', steps: 2, plane: 'line', cells: (a, b) => box(a, b) },
  { key: 'wall', name: 'Mur', icon: 'M4 5h16v14H4zM4 12h16M12 5v7M8 12v7M16 12v7', steps: 2, plane: 'wall', cells: (a, b) => box(a, b) },
  { key: 'floor', name: 'Sol', icon: 'M12 6 22 12 12 18 2 12z', steps: 2, plane: 'floor', cells: (a, b) => box(a, b) },
  { key: 'rect', name: 'Rectangle', icon: 'M4 6h16v12H4zM8 10h8v4H8z', steps: 2, plane: 'floor', cells: (a, b) => box(a, b, (x, y, z) => x || z) },
  { key: 'fill', name: 'Remplissage', icon: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', steps: 3, plane: 'floor', cells: (a, b) => box(a, b) },
  { key: 'room', name: 'Pièce creuse', icon: 'M4 10 12 4l8 6v10H4zM10 20v-6h4v6', steps: 3, plane: 'floor', cells: (a, b) => box(a, b, (x, y, z) => x || y || z) },
  { key: 'dome', name: 'Sphère', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18', steps: 3, plane: 'floor', cells: ellipsoid },
  { key: 'paint', name: 'Pinceau', icon: 'M4 20c4 0 5-2 5-4l3-3 3 3-3 3M12 13l7-9 2 2-8 8', hint: 'Clic droit : remplace tous les blocs identiques reliés · clic gauche : remplace un seul bloc' },
  { key: 'copy', name: 'Copier', icon: 'M8 8h12v12H8zM4 16V4h12', steps: 3, plane: 'floor', cells: (a, b) => box(a, b, (x, y, z) => x + y + z > 1) },
  { key: 'paste', name: 'Coller un plan', icon: 'M6 5h12v16H6zM9 3h6v4H9zM9 12h6M9 16h6', hint: 'Clic droit : construire · R : tourner · clic gauche : annuler' },
];
export const toolByKey = Object.fromEntries(TOOLS.map((t) => [t.key, t]));
