// Dimensions d'un chunk (colonne) et helpers d'indexation partagés main thread / workers.
export const CS = 16;            // largeur d'un chunk
export const CH = 128;           // hauteur du monde
export const VOL = CS * CS * CH;
export const SEA = 42;           // niveau de la mer

export const idx = (x, y, z) => x | (z << 4) | (y << 8);
export const chunkKey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

// Faces / directions : 0 haut, 1 bas, 2 nord(-z), 3 est(+x), 4 sud(+z), 5 ouest(-x)
export const DIR6 = [[0, 1, 0], [0, -1, 0], [0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
export const OPP = [1, 0, 4, 5, 2, 3];

// Un voxel = Uint32 : octet bas = id du bloc, le reste = méta (orientation, état, ou numéro de motif pour les mini-voxels)
export const ID = (v) => v & 255;
export const META = (v) => v >> 8;
export const V = (id, meta = 0) => id | (meta << 8);
export const ON = 8;             // bit méta « activé » commun à tous les mécanismes

// Décalage d'un objet hors de sa case, en ⅛ de bloc (-7 à 7) : 4 bits signés par axe, bits 16 à 27 du voxel
export const SHIFT = (v) => (v > 65535 && (v & 255) !== 110 ? v >>> 16 : 0);
export const offset = (v) => (SHIFT(v) ? [(v << 12 >> 28) / 8, (v << 8 >> 28) / 8, (v << 4 >> 28) / 8] : [0, 0, 0]);
export const withShift = (v, [x, y, z]) => (v & 0xffff) | (x & 15) << 16 | (y & 15) << 20 | (z & 15) << 24;

// Clé numérique unique d'une position (x,z ∈ ±2^20)
export const pkey = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 128 + y;
export const unkey = (k) => { const y = k % 128; k = (k - y) / 128; const z = k % 2097152; return [(k - z) / 2097152 - 1048576, y, z - 1048576]; };
