//! Lazy, per-course copy of the drawn rock mesh. A competitive rollout
//! normally touches a small fraction of the grid. Evaluate each requested
//! vertex once, round to binary32 like the original Float32Array, and use
//! the same two triangles for interpolation in binary64.
use crate::math::{atan2, cos, hypot, sin};
use std::cell::Cell;
use std::f64::consts::PI;

pub struct Mesh {
    n: usize,
    height: f64,
    seed: f64,
    vertices: Vec<Cell<f32>>,
}

impl Mesh {
    pub fn new(x: f64, z: f64, height: f64, seed: f64) -> Self {
        let d = x.abs().max(z.abs());
        let n = if d < 1660.0 {
            80
        } else if d < 3200.0 {
            60
        } else if d < 4800.0 {
            48
        } else {
            36
        };
        Self {
            n,
            height,
            seed,
            vertices: vec![Cell::new(f32::NAN); (n + 1) * (n + 1)],
        }
    }

    #[inline]
    fn vertex(&self, i: usize, j: usize) -> f64 {
        let cell = &self.vertices[j * (self.n + 1) + i];
        let v = cell.get();
        if !v.is_nan() {
            return v as f64;
        }
        let coord = |u: usize| 2.0 * u as f64 / self.n as f64 - 1.0;
        let v = profile(coord(i), coord(j), self.height, self.seed) as f32;
        cell.set(v);
        v as f64
    }

    pub fn height(&self, x: f64, z: f64) -> f64 {
        let n = self.n as f64;
        let (u, v) = ((x + 1.0) * n * 0.5, (z + 1.0) * n * 0.5);
        if u < 0.0 || u > n || v < 0.0 || v > n {
            return -90.0;
        }
        let (i, j) = ((u as usize).min(self.n - 1), (v as usize).min(self.n - 1));
        let (dx, dz) = (u - i as f64, v - j as f64);
        if dx + dz <= 1.0 {
            self.vertex(i, j) * (1.0 - dx - dz)
                + self.vertex(i + 1, j) * dx
                + self.vertex(i, j + 1) * dz
        } else {
            self.vertex(i + 1, j + 1) * (dx + dz - 1.0)
                + self.vertex(i, j + 1) * (1.0 - dx)
                + self.vertex(i + 1, j) * (1.0 - dz)
        }
    }
}

// Keep the order of arithmetic in src/pillars.ts, including the corner
// where a triangle from the outer apron reaches into the adjacent cell.
fn profile(x: f64, z: f64, h: f64, seed: f64) -> f64 {
    let ax = x + 0.034 * sin(6.0 * z + seed);
    let az = z + 0.043 * cos(5.0 * x + seed * 1.9);
    let a = atan2(az, ax);
    let r = hypot(ax, az);
    if r > 0.995 {
        return -90.0;
    }
    let lip = 0.5 + 0.5 * cos(seed * 4.52);
    let section = 1.0
        + 0.119 * sin(3.0 * a + seed)
        + 0.077 * cos(5.0 * a + seed * 2.0)
        + 0.051 * sin(10.0 * a - seed);
    let fissure = 0.023 * sin(19.0 * a + seed) + 0.011 * sin(32.0 * a + seed * 0.55);
    let u = r * (section + fissure * (r * 4.0).min(1.0))
        + 0.029 * sin(14.0 * x + seed) * sin(12.0 * z - seed);
    let q = ((0.645 - u) * 3.13).clamp(0.0, 1.0);
    let cliff = q * q * (3.0 - 2.0 * q);
    let base = (1.03 - u).max(0.0);
    let apron = 0.108 * (base * base) + 0.163 * (0.92 - r).max(0.0);
    let crest = 0.919
        + 0.028 * sin(7.0 * x + seed) * sin(z * 9.0 - seed)
        + 0.019 * sin(16.0 * x + z * 6.0 + seed);
    let steps = 0.015 * sin(4.0 * PI * q) + 0.007 * sin(9.0 * PI * q + seed);
    let mut cap = cliff * (crest - 0.126) + steps * sin(q * PI);
    let (s, c) = (sin(seed), cos(seed));
    let (along, cross) = (x * c - z * s, x * s + z * c);
    for k in 0..3 {
        let side = if k == 0 { 1.0 } else { -1.0 };
        let across = if k == 2 {
            along + 0.11
        } else {
            cross + if k == 0 { -0.16 } else { 0.14 }
        };
        let axis = if k == 2 {
            cross - 0.42
        } else {
            along - side * (0.37 + 0.065 * lip)
        };
        let cut = axis * axis * 11.5
            + across * across * if k == 1 { 9.0 } else { 16.0 }
            + 0.16 * sin(23.0 * across + seed)
            + fissure * 3.3;
        let shelf = ((1.16 - cut) * 1.59).clamp(0.0, 1.0);
        let buttress = match k {
            0 => 0.43 + 0.27 * lip,
            1 => 0.19 + 0.21 * (1.0 - lip),
            _ => 0.25 + 0.21 * lip,
        };
        cap = cap.max(shelf * shelf * (3.0 - 2.0 * shelf) * (buttress + 0.012 * sin(19.0 * axis)));
    }
    let y = h * (cap + apron) - 32.0;
    y.min(3300.0 * (0.945 - r)).max(-90.0)
}
