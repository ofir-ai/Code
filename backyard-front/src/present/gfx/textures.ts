import type { Surface } from '../../shared/terrain';
import { Rng, hash2 } from '../../shared/rng';

/** One ground texture covers this many tiles before repeating. */
export const TEXTURE_TILES = 8;

type Rgb = [number, number, number];

/** Value noise that repeats every `period` cells. */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const m = (n: number) => ((n % period) + period) % period;
  const a = hash2(m(ix), m(iy), seed);
  const b = hash2(m(ix + 1), m(iy), seed);
  const c = hash2(m(ix), m(iy + 1), seed);
  const d = hash2(m(ix + 1), m(iy + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(u: number, v: number, base: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let f = base;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += tileNoise(u * f, v * f, f, seed + o) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

class Painter {
  readonly g: CanvasRenderingContext2D;
  readonly k: number;
  readonly rng: Rng;
  constructor(readonly size: number, seed: number) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    this.g = c.getContext('2d', { willReadFrequently: true })!;
    this.k = size / 1024;
    this.rng = new Rng(seed);
  }

  /** Per-pixel base, evaluated at low resolution and scaled up smoothly. */
  base(fn: (u: number, v: number) => Rgb, res = 256): void {
    const c = document.createElement('canvas');
    c.width = c.height = res;
    const g = c.getContext('2d')!;
    const img = g.createImageData(res, res);
    for (let y = 0, p = 0; y < res; y++)
      for (let x = 0; x < res; x++, p += 4) {
        const [r, gg, b] = fn(x / res, y / res);
        img.data[p] = r;
        img.data[p + 1] = gg;
        img.data[p + 2] = b;
        img.data[p + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    this.g.imageSmoothingEnabled = true;
    this.g.imageSmoothingQuality = 'high';
    this.g.drawImage(c, 0, 0, this.size, this.size);
  }

  /** Draw at (x, y) in 0..1024 space, repeated across the seams. */
  wrap(x: number, y: number, reach: number, draw: () => void): void {
    const { g, k } = this;
    for (const ox of x < reach ? [0, 1024] : x > 1024 - reach ? [0, -1024] : [0])
      for (const oy of y < reach ? [0, 1024] : y > 1024 - reach ? [0, -1024] : [0]) {
        g.setTransform(k, 0, 0, k, (x + ox) * k, (y + oy) * k);
        draw();
      }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  many(n: number, reach: number, draw: (r: Rng, i: number) => void): void {
    for (let i = 0; i < n; i++) {
      const s = this.rng.next();
      const x = this.rng.next() * 1024;
      const y = this.rng.next() * 1024;
      // The same random stream must be used for every wrapped copy.
      const seed = Math.floor(s * 1e9);
      this.wrap(x, y, reach, () => draw(new Rng(seed), i));
    }
  }
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (c: Rgb, k = 1) => `rgb(${(c[0] * k) | 0},${(c[1] * k) | 0},${(c[2] * k) | 0})`;

function blades(p: Painter, n: number, len: [number, number], width: number, colors: Rgb[]): void {
  const g = p.g;
  g.lineCap = 'round';
  p.many(n, len[1] + 4, (r) => {
    const a = r.next() * Math.PI * 2;
    const l = r.range(len[0], len[1]);
    const c = r.pick(colors);
    g.strokeStyle = rgb(c, 0.75 + r.next() * 0.45);
    g.lineWidth = width * (0.6 + r.next() * 0.8);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(Math.cos(a) * l * 0.5 + r.range(-3, 3), Math.sin(a) * l * 0.5 + r.range(-3, 3), Math.cos(a) * l, Math.sin(a) * l);
    g.stroke();
  });
}

function pebbles(p: Painter, n: number, size: [number, number], colors: Rgb[]): void {
  const g = p.g;
  p.many(n, size[1] * 2, (r) => {
    const s = r.range(size[0], size[1]);
    const e = 0.6 + r.next() * 0.4;
    const a = r.next() * 3;
    const c = r.pick(colors);
    g.rotate(0);
    g.fillStyle = 'rgba(25,15,8,0.35)';
    g.beginPath();
    g.ellipse(s * 0.25, s * 0.3, s * 1.08, s * e * 1.08, a, 0, 7);
    g.fill();
    g.fillStyle = rgb(c, 0.85 + r.next() * 0.25);
    g.beginPath();
    g.ellipse(0, 0, s, s * e, a, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(255,250,235,0.22)';
    g.beginPath();
    g.ellipse(-s * 0.25, -s * 0.25, s * 0.5, s * e * 0.45, a, 0, 7);
    g.fill();
  });
}

const PAINT: Record<Surface, (p: Painter) => void> = {
  lawn(p) {
    p.base((u, v) => mix([36, 56, 21], [56, 80, 30], fbm(u, v, 8, 1, 4)));
    blades(p, 15000, [10, 26], 3.2, [[50, 80, 28], [64, 96, 33], [78, 110, 40], [44, 70, 25], [90, 114, 48]]);
  },
  tallgrass(p) {
    p.base((u, v) => mix([42, 52, 22], [66, 84, 32], fbm(u, v, 8, 2, 4)));
    blades(p, 7000, [22, 54], 4.5, [[62, 92, 32], [82, 112, 40], [98, 122, 48], [122, 124, 62]]);
  },
  dirt(p) {
    p.base((u, v) => mix([92, 64, 38], [142, 104, 66], fbm(u, v, 6, 3, 5)));
    pebbles(p, 900, [1.5, 5], [[150, 112, 74], [108, 78, 50], [166, 132, 94]]);
    pebbles(p, 90, [6, 13], [[150, 134, 112], [126, 104, 80], [168, 154, 132]]);
    const g = p.g;
    p.many(26, 90, (r) => {
      g.strokeStyle = 'rgba(48,30,16,0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 0);
      let x = 0;
      let y = 0;
      let a = r.next() * 6;
      for (let i = 0; i < 6; i++) {
        a += r.range(-0.8, 0.8);
        x += Math.cos(a) * 13;
        y += Math.sin(a) * 13;
        g.lineTo(x, y);
      }
      g.stroke();
    });
  },
  sand(p) {
    p.base((u, v) => {
      const warp = fbm(u, v, 5, 4, 3);
      const ripple = 0.5 + 0.5 * Math.sin((v * 22 + warp * 3.4 + Math.sin(u * Math.PI * 2) * 0.35) * Math.PI * 2);
      const t = 0.3 + 0.45 * Math.pow(ripple, 1.6) + 0.35 * (fbm(u, v, 10, 5, 3) - 0.5);
      return mix([184, 150, 96], [232, 204, 148], Math.max(0, Math.min(1, t)));
    }, 512);
    pebbles(p, 3800, [0.8, 2.2], [[240, 218, 168], [176, 138, 88], [214, 178, 122], [250, 236, 200]]);
    pebbles(p, 36, [4, 8], [[214, 196, 168], [170, 150, 122], [238, 226, 206]]);
  },
  patio(p) {
    // Two slabs per side, broken bond, crisp grout.
    const g = p.g;
    p.base(() => [96, 92, 80]);
    const slab = 512;
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const t = 0.92 + hash2(i, j, 8) * 0.14;
        const c: Rgb = hash2(i, j, 9) > 0.5 ? [186, 176, 156] : [174, 170, 158];
        g.setTransform(p.k, 0, 0, p.k, 0, 0);
        g.fillStyle = rgb(c, t * 0.82);
        g.beginPath();
        g.roundRect(i * slab + 9, j * slab + 9, slab - 18, slab - 18, 16);
        g.fill();
        g.fillStyle = rgb(c, t);
        g.beginPath();
        g.roundRect(i * slab + 15, j * slab + 15, slab - 30, slab - 30, 14);
        g.fill();
      }
    g.setTransform(1, 0, 0, 1, 0, 0);
    pebbles(p, 4200, [0.8, 2.4], [[204, 194, 172], [150, 144, 130], [128, 122, 108], [216, 208, 190]]);
    p.many(20, 130, (r) => {
      const s = r.range(40, 110);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, s);
      gr.addColorStop(0, 'rgba(92,100,60,0.2)');
      gr.addColorStop(1, 'rgba(92,100,60,0)');
      g.fillStyle = gr;
      g.fillRect(-s, -s, s * 2, s * 2);
    });
    // Moss in the joints.
    for (let i = 0; i < 420; i++) {
      const along = p.rng.next() * 1024;
      const line = p.rng.int(2) * 512;
      const off = p.rng.range(-7, 7);
      const [x, y] = p.rng.next() < 0.5 ? [along, line + off] : [line + off, along];
      const s = p.rng.range(3, 8);
      const c = rgb([98, 122, 52], 0.65 + p.rng.next() * 0.5);
      p.wrap(((x % 1024) + 1024) % 1024, ((y % 1024) + 1024) % 1024, 12, () => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(0, 0, s, 0, 7);
        g.fill();
      });
    }
  },
  mulch(p) {
    p.base((u, v) => mix([44, 28, 17], [74, 47, 28], fbm(u, v, 8, 6, 3)));
    const g = p.g;
    const chips: Rgb[] = [[122, 76, 44], [98, 60, 34], [146, 94, 56], [82, 50, 30], [166, 116, 74]];
    p.many(2300, 60, (r, i) => {
      const l = r.range(16, 52);
      const w = r.range(7, 17);
      const c = r.pick(chips);
      const t = 0.62 + 0.45 * (i / 2300);
      g.rotate(r.next() * Math.PI);
      g.fillStyle = 'rgba(14,8,4,0.55)';
      g.fillRect(-l / 2 + 3, -w / 2 + 4, l, w);
      g.fillStyle = rgb(c, t);
      g.beginPath();
      g.moveTo(-l / 2, -w / 2 + r.range(0, 4));
      g.lineTo(l / 2 - r.range(0, 8), -w / 2);
      g.lineTo(l / 2, w / 2 - r.range(0, 5));
      g.lineTo(-l / 2 + r.range(0, 8), w / 2);
      g.fill();
      g.strokeStyle = 'rgba(255,220,170,0.16)';
      g.lineWidth = 1.4;
      for (let q = 0; q < 2; q++) {
        const y = r.range(-w / 3, w / 3);
        g.beginPath();
        g.moveTo(-l / 2 + 4, y);
        g.lineTo(l / 2 - 5, y + 1);
        g.stroke();
      }
    });
  },
  mud(p) {
    p.base((u, v) => {
      const n = fbm(u, v, 5, 7, 4);
      const r = Math.abs(fbm(u, v, 7, 11, 3) - 0.5) * 2;
      return mix([52, 37, 24], [104, 76, 50], Math.max(0, Math.min(1, n * 0.75 + r * 0.4)));
    });
    pebbles(p, 160, [2, 7], [[112, 84, 58], [84, 62, 42]]);
    const g = p.g;
    p.many(46, 70, (r) => {
      const s = r.range(20, 60);
      g.scale(1, 0.6);
      const gr = g.createRadialGradient(0, 0, s * 0.3, 0, 0, s);
      gr.addColorStop(0, 'rgba(34,24,16,0.5)');
      gr.addColorStop(0.8, 'rgba(34,24,16,0.35)');
      gr.addColorStop(1, 'rgba(150,118,84,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, s, 0, 7);
      g.fill();
    });
  },
  water(p) {
    p.base((u, v) => mix([48, 78, 82], [74, 108, 104], fbm(u, v, 5, 8, 4)));
    pebbles(p, 260, [3, 11], [[92, 108, 98], [70, 92, 88], [110, 118, 104]]);
  },
  moss(p) {
    p.base((u, v) => mix([64, 78, 28], [106, 122, 46], fbm(u, v, 7, 9, 4)));
    const g = p.g;
    p.many(9000, 9, (r) => {
      const s = r.range(2, 7);
      g.fillStyle = rgb(r.pick<Rgb>([[122, 142, 54], [94, 116, 40], [144, 158, 68], [78, 98, 34]]), 0.8 + r.next() * 0.35);
      g.beginPath();
      g.arc(0, 0, s, 0, 7);
      g.fill();
    });
  },
  wood(p) {
    const g = p.g;
    const boards = 5;
    const bh = 1024 / boards;
    p.base((u, v) => {
      const b = Math.floor(v * boards);
      const t = hash2(b, 3, 12);
      const grain = 0.5 + 0.5 * Math.sin((v * 150 + fbm(u, v, 4, 13 + b, 3) * 9) * 2);
      return mix(mix([140, 100, 60], [172, 128, 80], t), [112, 78, 46], grain * 0.35);
    }, 512);
    g.setTransform(p.k, 0, 0, p.k, 0, 0);
    for (let b = 0; b < boards; b++) {
      g.fillStyle = 'rgba(30,18,9,0.85)';
      g.fillRect(0, b * bh - 4, 1024, 8);
      g.fillStyle = 'rgba(255,230,185,0.16)';
      g.fillRect(0, b * bh + 5, 1024, 4);
      const joint = hash2(b, 9, 4) * 1024;
      g.fillStyle = 'rgba(30,18,9,0.8)';
      g.fillRect(joint, b * bh, 6, bh);
      for (const dx of [-26, 26])
        for (const dy of [0.24, 0.76]) {
          g.fillStyle = 'rgba(60,60,58,0.95)';
          g.beginPath();
          g.arc((joint + dx + 1024) % 1024, b * bh + bh * dy, 6, 0, 7);
          g.fill();
        }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  },
  earth(p) {
    p.base((u, v) => {
      const n = fbm(u, v, 5, 31, 5);
      const strata = 0.5 + 0.5 * Math.sin((v * 9 + fbm(u, v, 4, 33, 3) * 2.2) * Math.PI * 2);
      return mix([58, 40, 27], [112, 80, 52], Math.max(0, Math.min(1, n * 0.85 + strata * 0.2 - 0.06)));
    });
    pebbles(p, 700, [2, 6], [[126, 94, 64], [82, 58, 38], [104, 78, 54]]);
    pebbles(p, 70, [8, 20], [[134, 124, 108], [108, 98, 84], [92, 72, 52]]);
    const g = p.g;
    g.lineCap = 'round';
    p.many(60, 130, (r) => {
      // Hair roots.
      g.strokeStyle = rgb(r.pick<Rgb>([[176, 146, 104], [140, 110, 76], [96, 72, 48]]), 0.9);
      g.lineWidth = r.range(1.5, 5);
      let a = r.next() * 6;
      let x = 0;
      let y = 0;
      g.beginPath();
      g.moveTo(0, 0);
      for (let i = 0; i < 7; i++) {
        a += r.range(-0.6, 0.6);
        x += Math.cos(a) * 16;
        y += Math.sin(a) * 16;
        g.lineTo(x, y);
      }
      g.stroke();
    });
  },
  tile(p) {
    // Two by two glazed tiles, worn grout between them.
    const g = p.g;
    p.base((u, v) => mix([104, 98, 86], [128, 122, 108], fbm(u, v, 10, 41, 3)));
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const c: Rgb = (i + j) % 2 ? [126, 152, 150] : [214, 208, 192];
        for (const [inset, k, r] of [[7, 0.84, 14], [11, 1, 12]] as const) {
          g.setTransform(p.k, 0, 0, p.k, 0, 0);
          g.fillStyle = rgb(c, k);
          g.beginPath();
          g.roundRect(i * 512 + inset, j * 512 + inset, 512 - inset * 2, 512 - inset * 2, r);
          g.fill();
        }
        // Glaze is never quite even.
        for (let n = 0; n < 9; n++) {
          const x = i * 512 + 60 + p.rng.next() * 390, y = j * 512 + 60 + p.rng.next() * 390, s = 60 + p.rng.next() * 90;
          const gr = g.createRadialGradient(x, y, 0, x, y, s);
          const light = p.rng.next() < 0.5;
          gr.addColorStop(0, light ? 'rgba(255,255,248,0.12)' : 'rgba(70,70,60,0.08)');
          gr.addColorStop(1, light ? 'rgba(255,255,248,0)' : 'rgba(70,70,60,0)');
          g.fillStyle = gr;
          g.fillRect(i * 512 + 11, j * 512 + 11, 490, 490);
        }
      }
    g.setTransform(1, 0, 0, 1, 0, 0);
    pebbles(p, 260, [0.8, 2], [[150, 136, 112], [120, 108, 90], [226, 220, 204]]);
    p.many(16, 120, (r) => {
      // Hairline scratches from the chairs.
      g.strokeStyle = 'rgba(80,76,64,0.22)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(r.range(-90, 90), r.range(-90, 90));
      g.stroke();
    });
  },
  carpet(p) {
    p.base((u, v) => mix([74, 92, 86], [98, 118, 108], fbm(u, v, 6, 51, 4)));
    const g = p.g;
    p.many(16000, 9, (r) => {
      // Loop pile: a lit curl over its own shadow.
      const s = r.range(3, 6);
      const c = r.pick<Rgb>([[112, 132, 120], [98, 118, 108], [126, 144, 130], [88, 106, 98]]);
      g.fillStyle = 'rgba(28,38,34,0.4)';
      g.beginPath();
      g.arc(1.4, 1.8, s, 0, 7);
      g.fill();
      g.fillStyle = rgb(c, 0.82 + r.next() * 0.34);
      g.beginPath();
      g.arc(0, 0, s * 0.86, 0, 7);
      g.fill();
    });
  },
  rug(p) {
    // Flat weave: bands of diamonds, drawn thread by thread.
    const cols: Rgb[] = [[146, 54, 40], [206, 176, 124], [44, 66, 88], [178, 104, 48], [120, 40, 34]];
    const pick = (u: number, v: number): Rgb => {
      const band = Math.floor(v * 4);
      const y = (v * 4 - band - 0.5) * 2;
      if (Math.abs(y) > 0.88) return cols[1];
      if (Math.abs(y) > 0.78) return cols[2];
      const n = band % 2 ? 4 : 8;
      const x = (u * n - Math.floor(u * n) - 0.5) * 2;
      const d = Math.abs(x) + Math.abs(y) * (band % 2 ? 1.05 : 1.25);
      const base = band % 2 ? cols[2] : cols[0];
      if (d < 0.26) return cols[1];
      if (d < 0.5) return cols[3];
      if (d < 0.68) return band % 2 ? cols[0] : cols[2];
      if (d < 0.78) return cols[1];
      return base;
    };
    const warp = 128;
    p.base((u, v) => {
      const c = pick((Math.floor(u * warp) + 0.5) / warp, (Math.floor(v * warp) + 0.5) / warp);
      return mix(c, [96, 74, 56], fbm(u, v, 7, 61, 3) * 0.4);
    }, 512);
    const g = p.g;
    g.setTransform(p.k, 0, 0, p.k, 0, 0);
    for (let i = 0; i < 128; i++) {
      g.fillStyle = 'rgba(18,10,8,0.34)';
      g.fillRect(0, i * 8, 1024, 2.6);
      g.fillStyle = 'rgba(255,236,206,0.1)';
      g.fillRect(0, i * 8 + 3.4, 1024, 2.2);
      g.fillStyle = 'rgba(18,10,8,0.16)';
      g.fillRect(i * 8, 0, 2, 1024);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  },
  stone(p) {
    p.base((u, v) => mix([70, 68, 58], [92, 88, 74], fbm(u, v, 9, 14, 3)));
    const g = p.g;
    // Packed cobbles on a jittered grid.
    const n = 11;
    const cell = 1024 / n;
    const cols: Rgb[] = [[150, 146, 134], [132, 132, 126], [164, 156, 138], [120, 122, 120], [146, 134, 118]];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 + (hash2(i, j, 20) - 0.5) * 0.34 + (j % 2) * 0.5) * cell;
        const y = (j + 0.5 + (hash2(i, j, 21) - 0.5) * 0.3) * cell;
        const c = cols[Math.floor(hash2(i, j, 22) * cols.length)];
        const rx = cell * (0.44 + hash2(i, j, 23) * 0.09);
        const ry = cell * (0.4 + hash2(i, j, 24) * 0.09);
        const a = hash2(i, j, 25) * 3;
        const t = 0.86 + hash2(i, j, 26) * 0.26;
        p.wrap(x % 1024, y, cell, () => {
          g.fillStyle = 'rgba(26,24,18,0.5)';
          g.beginPath();
          g.ellipse(4, 6, rx, ry, a, 0, 7);
          g.fill();
          for (const [s, k] of [[1, 0.78], [0.9, 0.93], [0.72, 1.04]] as const) {
            g.fillStyle = rgb(c, t * k);
            g.beginPath();
            g.ellipse(-3 * (1 - s) * 6, -3 * (1 - s) * 7, rx * s, ry * s, a, 0, 7);
            g.fill();
          }
        });
      }
    pebbles(p, 900, [0.8, 2.2], [[176, 170, 156], [104, 102, 94]]);
  },
};

const cache = new Map<string, Uint8Array>();

/** RGBA pixels; alpha holds a height estimate used for blending and relief. */
export function surfacePixels(s: Surface, size: number): Uint8Array {
  const key = `${s}-${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = new Painter(size, 100 + s.length * 7 + s.charCodeAt(0));
  PAINT[s](p);
  const data = p.g.getImageData(0, 0, size, size).data;
  let lo = 255;
  let hi = 0;
  const lum = (i: number) => data[i] * 0.35 + data[i + 1] * 0.5 + data[i + 2] * 0.15;
  for (let i = 0; i < data.length; i += 4 * 17) {
    const l = lum(i);
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  }
  const k = 255 / Math.max(1, hi - lo);
  for (let i = 0; i < data.length; i += 4) data[i + 3] = Math.max(0, Math.min(255, (lum(i) - lo) * k));
  const out = new Uint8Array(data.buffer.slice(0));
  cache.set(key, out);
  return out;
}
