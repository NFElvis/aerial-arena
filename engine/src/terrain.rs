//! Exact procedural terrain and triangulated rock pillars. The harbour
//! keeps its own geometry and obstacle queries.
use crate::math::{atan2, cos, sin};
use crate::pillars::Mesh;
use crate::Pad;
use std::cell::RefCell;

// A 256 m bin tells us which hills to query. Fine and padded coarse bounds
// are for sight rays only. A bin beyond +/-10,240 m falls back to all hills.
const SIDE: usize = 80;
const SCALE: usize = 8;
const WIDTH: usize = SIDE * SCALE;
const MAPS: usize = 5;

#[derive(Clone, Copy, Default)]
struct Bin {
    ids: [u8; 8],
    count: u8,
    high: u16,
}

struct Hill {
    x: f64,
    z: f64,
    w: f64,
    d: f64,
    h: f64,
    seed: f64,
    kind: u32,
    mesh: Option<Mesh>,
}

struct Course {
    hills: Vec<Hill>,
    bins: Vec<Bin>,
    top: Vec<u16>,
}

thread_local! {
    static COURSES:RefCell<[Option<Course>;MAPS]>=const {RefCell::new([const {None};MAPS])};
}

#[inline]
fn hash(x: u32, z: u32) -> f64 {
    let h = x
        .wrapping_mul(374761393)
        .wrapping_add(z.wrapping_mul(668265263));
    let h = (h ^ (h >> 13)).wrapping_mul(1274126177);
    (h ^ (h >> 16)) as f64 / 4294967296.0
}

#[inline]
fn noise(x: f64, z: f64) -> f64 {
    let (i, j) = (x.floor(), z.floor());
    let (u, v) = (x - i, z - j);
    let (u, v) = (u * u * (3.0 - 2.0 * u), v * v * (3.0 - 2.0 * v));
    let (a, b) = (i as i32 as u32, j as i32 as u32);
    let (r, s) = (a.wrapping_add(1), b.wrapping_add(1));
    (hash(a, b) * (1.0 - u) + hash(r, b) * u) * (1.0 - v)
        + (hash(a, s) * (1.0 - u) + hash(r, s) * u) * v
}

impl Hill {
    fn elevation(&self, x: f64, z: f64) -> f64 {
        let (x, z) = (x - self.x, z - self.z);
        if x.abs() > self.w || z.abs() > self.d {
            return 0.0;
        }
        let (x, z) = (x / self.w, z / self.d);
        if let Some(mesh) = &self.mesh {
            return mesh.height(x, z);
        }
        let r2 = x * x + z * z;
        if r2 > 1.0 {
            return 0.0;
        }
        let (mut u, mut v) = (x * 2.67 + self.seed, z * 2.67 + 7.4);
        let (mut f, mut a) = (0.0, 0.49);
        for _ in 0..6 {
            f += a * (1.0 - (noise(u, v) * 2.0 - 1.0).abs());
            (u, v) = (1.65 * u + 1.26 * v + 3.0, 1.65 * v - 1.26 * u + 8.0);
            a *= 0.49;
        }
        let rim = 0.856 - (r2 + 0.0017).sqrt() + 0.288 * (f - 0.52);
        match self.kind {
            1 => {
                let edge = rim - 0.04 + 0.095 * sin(8.0 * x + f * 6.0 + z);
                let t = (edge * 3.65).clamp(0.0, 1.0);
                let walls = t * t * (3.0 - 2.0 * t);
                let ledge = sin(edge.clamp(0.0, 0.32) * 74.0) * 0.011;
                (0.1 * rim + walls * (0.82 + f * 0.21) + ledge) * self.h
            }
            2 => {
                let ridge = 0.4 + f * 1.4 + 0.24 * (1.0 - sin(x * 5.4 + z * 2.0 + f).abs());
                rim * ridge * self.h
            }
            3 => {
                let r = r2.sqrt() * (1.03 + 0.24 * (f - 0.56));
                let cone = (1.11 - r * 1.32).min(0.42 + (r - 0.117).max(0.0) * 6.0);
                (cone * (0.86 + 0.21 * f) + 0.021 * sin(16.0 * atan2(x, z) + 5.0 * f)) * self.h
            }
            _ => {
                let erosion = 0.26 + f * 1.18 + 0.13 * noise(x * 2.0 + 70.0, z * 2.0 + self.seed);
                rim * self.h * erosion
            }
        }
    }

    // Noise is in [0,1], so f <= sum(.49^k, k=1..6) < .95. As in the
    // standalone lab, use the nearest radius in the entire cell and round
    // every positive height coefficient up. Empty air may then be skipped.
    fn upper(&self, x: f64, z: f64, half: f64) -> u16 {
        let dx = ((x - self.x).abs() - half).max(0.0) / self.w;
        let dz = ((z - self.z).abs() - half).max(0.0) / self.d;
        // A grid square can straddle the radial cut. Use the original
        // rectangular skyline bound for the entire mesh footprint.
        if self.mesh.is_some() {
            return if dx > 1.0 + 1e-9 || dz > 1.0 + 1e-9 {
                0
            } else {
                (self.h * 1.2 + 2.0) as u16
            };
        }
        let r = (dx * dx + dz * dz).sqrt();
        if r > 1.0 + 1e-9 {
            return 0;
        }
        let rim = (0.98 - r).max(0.0);
        let upper = match self.kind {
            1 => {
                let t = ((rim + 0.055) * 3.65).min(1.0);
                0.1 * rim + t * t * (3.0 - 2.0 * t) * 1.02 + 0.011
            }
            2 => rim * 1.97,
            3 => (1.11 - r * 1.18).max(0.0) * 1.06 + 0.021,
            _ => rim * 1.52,
        };
        (upper * self.h + 2.0) as u16
    }
}

#[inline]
fn tile(value: f64, pitch: f64, side: usize) -> usize {
    ((value / pitch).floor() as i32).wrapping_add((side / 2) as i32) as usize
}

impl Course {
    fn new(p: &Pad) -> Option<Self> {
        let n = p[2] as usize;
        if !(1..=129).contains(&n) {
            return None;
        }
        let mut hills = Vec::with_capacity(n);
        let mut bins = vec![Bin::default(); SIDE * SIDE];
        let mut top = vec![0; WIDTH * WIDTH];
        for (id, s) in p[3..3 + 7 * n].as_chunks::<7>().0.iter().enumerate() {
            let h = Hill {
                x: s[0],
                z: s[1],
                w: s[2],
                d: s[3],
                h: s[4],
                seed: s[5],
                kind: s[6] as u32,
                mesh: (s[6] == 4.0).then(|| Mesh::new(s[0], s[1], s[4], s[5])),
            };
            if !(h.w > 0.0 && h.d > 0.0 && h.h > 0.0 && h.kind <= 4) {
                return None;
            }
            let edge = |v: f64| ((v / 256.0).floor() + 40.0).clamp(0.0, 79.0) as usize;
            let left = edge(h.x - h.w);
            let right = edge(h.x + h.w);
            let near = edge(h.z - h.d);
            let far = edge(h.z + h.d);
            for j in near.saturating_sub(1)..=(far + 1).min(SIDE - 1) {
                let z = (j as f64 - 39.5) * 256.0;
                for i in left.saturating_sub(1)..=(right + 1).min(SIDE - 1) {
                    let x = (i as f64 - 39.5) * 256.0;
                    let bin = &mut bins[j * SIDE + i];
                    // Four samples on either side of a midpoint can move
                    // at most 4*32 m per axis. Include a rounding margin.
                    bin.high = bin.high.max(h.upper(x, z, 257.0));
                    if i < left || i > right || j < near || j > far {
                        continue;
                    }
                    *bin.ids.get_mut(bin.count as usize)? = id as u8;
                    bin.count += 1;
                    for dz in 0..SCALE {
                        let offset = (j * SCALE + dz) * WIDTH + i * SCALE;
                        for dx in 0..SCALE {
                            let v = h.upper(
                                x - 112.0 + dx as f64 * 32.0,
                                z - 112.0 + dz as f64 * 32.0,
                                16.0,
                            );
                            top[offset + dx] = top[offset + dx].max(v);
                        }
                    }
                }
            }
            hills.push(h);
        }
        Some(Course { hills, bins, top })
    }

    #[inline]
    fn ground(&self, x: f64, z: f64) -> f64 {
        let (i, j) = (tile(x, 256.0, SIDE), tile(z, 256.0, SIDE));
        let mut h: f64 = 0.0;
        if i >= SIDE || j >= SIDE {
            for hill in &self.hills {
                h = h.max(hill.elevation(x, z))
            }
        } else {
            let bin = &self.bins[j * SIDE + i];
            for &id in &bin.ids[..bin.count as usize] {
                h = h.max(self.hills[id as usize].elevation(x, z));
            }
        }
        h
    }

    #[inline]
    fn clear(&self, x: f64, y: f64, z: f64) -> bool {
        let (i, j) = (tile(x, 32.0, WIDTH), tile(z, 32.0, WIDTH));
        i < WIDTH && j < WIDTH && y > self.top[j * WIDTH + i] as f64
    }

    fn visible(&self, p: &Pad) -> bool {
        let (x, y, z) = (p[2], p[3], p[4]);
        let (dx, dy, dz) = (p[5] - x, p[6] - y, p[7] - z);
        let n = p[8] as u32;
        let mut j = 1;
        while j < n {
            if j + 8 < n {
                let f = (j + 4) as f64 / n as f64;
                let i = tile(x + dx * f, 256.0, SIDE);
                let k = tile(z + dz * f, 256.0, SIDE);
                let low = if dy < 0.0 { j + 8 } else { j };
                if i < SIDE
                    && k < SIDE
                    && y + dy * (low as f64 / n as f64) > self.bins[k * SIDE + i].high as f64
                {
                    j += 9;
                    continue;
                }
            }
            let f = j as f64 / n as f64;
            let (a, b, c) = (x + dx * f, y + dy * f, z + dz * f);
            if !self.clear(a, b, c) && self.ground(a, c) > b {
                return false;
            }
            j += 1;
        }
        true
    }

    fn recovery(&self, p: &Pad) -> f64 {
        let (x, y, z, vx, vz) = (p[2], p[3], p[4], p[5], p[6]);
        let (horizontal, wait, pitch, lift) = (p[7], p[8], p[9], p[10]);
        let mut effort = p[11];
        // The host supplies the actual times selected by floorCommand.
        for &t in &p[13..13 + p[12] as usize] {
            let (a, b) = (x + vx * t, z + vz * t);
            if self.clear(a, 0.5, b) {
                continue;
            }
            let height = self.ground(a, b);
            if height == 0.0 || (t > 1.86 && height <= y) {
                continue;
            }
            let rise = height + 22.0 - y;
            let lead = if rise > 0.0 { (t - wait).max(0.15) } else { t };
            let desired = atan2(rise, horizontal * lead);
            effort = effort.max(((desired - pitch) * 4.25 - lift * 0.45).clamp(-1.0, 1.0));
        }
        effort
    }

    fn scan(&self, p: &mut Pad) {
        let (speed, yaw, turn, drift, dt) = (p[6], p[7], p[8], p[9], p[10]);
        for row in 0..3 {
            let side = row as f64 - 1.0;
            let (mut x, mut z, mut heading) = (p[2], p[4], yaw);
            let (mut near, mut crest, mut eta) = (0.0_f64, 0.0_f64, 0.0);
            let steps = if dt == 0.125 { 40 } else { 20 };
            for j in 1..=steps {
                let t = j as f64 * dt;
                let f = ((t - dt / 2.0) / 0.94).min(1.0);
                heading += dt * (drift * (1.0 - f) + side * turn * f);
                x += speed * dt * sin(heading);
                z -= speed * dt * cos(heading);
                let h = if self.clear(x, 0.5, z) {
                    0.0
                } else {
                    self.ground(x, z)
                };
                crest = crest.max(h);
                if t <= 2.5 {
                    near = near.max(h)
                }
                if eta == 0.0 && p[3] + t.min(1.45) * p[5] < h + 100.0 {
                    eta = t
                }
            }
            let out = 11 + 3 * row;
            p[out] = near.ceil();
            p[out + 1] = crest.ceil();
            p[out + 2] = eta;
        }
    }
}

pub fn dispatch(p: &mut Pad) {
    let id = p[1] as usize;
    if id >= MAPS {
        p[0] = -1.0;
        return;
    }
    COURSES.with(|courses| {
        let mut courses = courses.borrow_mut();
        if p[0] == 3.0 {
            courses[id] = Course::new(p);
            if courses[id].is_none() {
                p[0] = -1.0
            }
            return;
        }
        let Some(course) = &courses[id] else {
            p[0] = -1.0;
            return;
        };
        match p[0] as u32 {
            4 => p[4] = course.ground(p[2], p[3]),
            5 if p[8] >= 15.0 && p[8] <= 65536.0 => {
                p[9] = if course.visible(p) { 1.0 } else { 0.0 }
            }
            6 => course.scan(p),
            9 if p[12] >= 0.0 && p[12] <= 11.0 => p[24] = course.recovery(p),
            _ => p[0] = -1.0,
        }
    })
}
