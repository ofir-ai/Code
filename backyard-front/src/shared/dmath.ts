/**
 * Mathematics that gives the same bits in every browser. The language leaves
 * the last digit of Math.sin, Math.hypot and friends to the engine, which is
 * enough to pull two copies of the same battle apart after a few minutes.
 * These use only operations whose rounding is fixed: + - * / and sqrt.
 *
 * Use them wherever the simulation computes something. Drawing may use Math.
 */

const { sqrt, round, abs } = Math;

export const sq = (x: number): number => x * x;
export const hypot = (x: number, y: number): number => sqrt(x * x + y * y);

const TWO_OVER_PI = 0.6366197723675814;
const HALF_PI_HI = 1.5707963267341256;
const HALF_PI_LO = 6.077100506506192e-11;

const sinCore = (x: number): number => {
  const z = x * x;
  return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
};
const cosCore = (x: number): number => {
  const z = x * x;
  return 1 - z / 2 + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
};

/** Good for angles up to a few thousand turns, far more than anything here. */
export function sin(x: number): number {
  const n = round(x * TWO_OVER_PI);
  const r = x - n * HALF_PI_HI - n * HALF_PI_LO;
  switch (n & 3) {
    case 0:
      return sinCore(r);
    case 1:
      return cosCore(r);
    case 2:
      return -sinCore(r);
    default:
      return -cosCore(r);
  }
}

export const cos = (x: number): number => {
  const n = round(x * TWO_OVER_PI);
  const r = x - n * HALF_PI_HI - n * HALF_PI_LO;
  switch (n & 3) {
    case 0:
      return cosCore(r);
    case 1:
      return -sinCore(r);
    case 2:
      return -cosCore(r);
    default:
      return sinCore(r);
  }
};

const atanCore = (x: number): number => {
  const z = x * x;
  return (
    x -
    x * z *
      (3.33333333333329318027e-1 + z * (-1.99999999998764832476e-1 + z * (1.42857142725034663711e-1 + z * (-1.11111104054623557880e-1 + z * (9.09088713343650656196e-2 +
        z * (-7.69187620504482999495e-2 + z * (6.66107313738753120669e-2 + z * (-5.83357013379057348645e-2 + z * (4.97687799461593236017e-2 + z * (-3.65315727442169155270e-2 + z * 1.62858201153657823623e-2))))))))))
  );
};

/** For x >= 0. */
function atan(x: number): number {
  if (x < 0.4375) return atanCore(x);
  if (x < 0.6875) return 4.63647609000806093515e-1 + atanCore((2 * x - 1) / (2 + x));
  if (x < 1.1875) return 7.85398163397448278999e-1 + atanCore((x - 1) / (x + 1));
  if (x < 2.4375) return 9.82793723247329054082e-1 + atanCore((x - 1.5) / (1 + 1.5 * x));
  return 1.57079632679489655800 + atanCore(-1 / x);
}

export function atan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const a = x === 0 ? Math.PI / 2 : atan(abs(y / x));
  const b = x < 0 ? Math.PI - a : a;
  return y < 0 ? -b : b;
}

/** x to the power of `p`, for x >= 0 and 0 <= p < 1, out of square roots alone. */
export function root(x: number, p: number): number {
  let out = 1, s = x, rest = p;
  for (let k = 0; k < 40 && rest > 0; k++) {
    s = sqrt(s);
    rest *= 2;
    if (rest >= 1) {
      out *= s;
      rest -= 1;
    }
  }
  return out;
}
