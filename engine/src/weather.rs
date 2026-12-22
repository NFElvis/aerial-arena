//! The exact byte textures from weather.ts. Copies are local to the worker,
//! allocated once. Use the original interpolation and sampling positions.
use crate::math::exp;
use crate::Pad;
use std::cell::RefCell;

const AREA: usize = 256 * 256;
const BODY: usize = 64 * 64 * 64;
const SIZE: usize = BODY + 6 * AREA;
const CHUNK: usize = 512;
thread_local! {
    static SKY:RefCell<Vec<u8>>=const {RefCell::new(Vec::new())};
}

fn smooth(x: f64) -> f64 {
    let f = x.clamp(0.0, 1.0);
    f * f * (3.0 - 2.0 * f)
}

#[inline]
fn cover(field: &[u8], x: f64, z: f64) -> f64 {
    let u = (x / 24000.0 + 0.5) * 256.0 - 0.5;
    let v = (z / 24000.0 + 0.5) * 256.0 - 0.5;
    if !(0.0..255.0).contains(&u) || !(0.0..255.0).contains(&v) {
        return 0.0;
    }
    let (a, b) = (u - u.floor(), v - v.floor());
    let k = v as usize * 256 + u as usize;
    ((field[k] as f64 * (1.0 - a) + field[k + 1] as f64 * a) * (1.0 - b)
        + (field[k + 256] as f64 * (1.0 - a) + field[k + 257] as f64 * a) * b)
        / 255.0
}

#[inline]
fn lobe(body: &[u8], x: f64, y: f64, z: f64) -> f64 {
    let (x, y, z) = (x * 64.0 - 0.5, y * 64.0 - 0.5, z * 64.0 - 0.5);
    let (i, j, k) = (x.floor(), y.floor(), z.floor());
    let (a, b, c) = (x - i, y - j, z - k);
    let (i, j, k) = (
        (i as i32 & 63) as usize,
        (j as i32 & 63) as usize,
        (k as i32 & 63) as usize,
    );
    let row = |j: usize, k: usize| {
        let n = ((k & 63) * 64 + (j & 63)) * 64;
        body[n + i] as f64 * (1.0 - a) + body[n + ((i + 1) & 63)] as f64 * a
    };
    ((row(j, k) * (1.0 - b) + row(j + 1, k) * b) * (1.0 - c)
        + (row(j, k + 1) * (1.0 - b) + row(j + 1, k + 1) * b) * c)
        / 255.0
}

fn clarity(bytes: &[u8], p: &Pad) -> f64 {
    let offset = BODY + AREA * p[1] as usize;
    let field = &bytes[offset..offset + AREA];
    let (base, height, wind_x, wind_z) = (p[2], p[3], p[4], p[5]);
    let (length, range, count) = (p[12], p[13], p[14]);
    let stride = length / count;
    let mut depth = 0.0;
    for j in 0..count as usize {
        let u = (j as f64 + 0.5) / count;
        let y = p[7] + u * p[10] - base;
        let h = y / height;
        if !(0.015..=0.994).contains(&h) {
            continue;
        }
        let x = p[6] + u * p[9] - wind_x;
        let z = p[8] + u * p[11] - wind_z;
        let m = cover(field, x, z);
        if m < 0.075 {
            continue;
        }
        let (x, y, z) = (x * 0.00049, y * 0.00056, z * 0.00049);
        let structure = 1.25 * (lobe(bytes, x, y, z) - 0.47)
            + 0.55 * (lobe(bytes, x * 2.46 + 0.42, y * 2.46 + 0.42, z * 2.46 + 0.42) - 0.47)
            + 0.25 * (lobe(bytes, x * 5.61 + 0.18, y * 5.61 + 0.18, z * 5.61 + 0.18) - 0.48);
        let top = 0.21 + 0.6 * m + 0.74 * structure;
        let profile =
            smooth((h + 0.16 * structure - 0.015) / 0.15) * smooth((top + 0.12 - h) / 0.29);
        let density = profile
            * smooth((1.2 * structure + 0.51 * m + 0.23 * profile - 0.26) / 0.56)
            * smooth((m - 0.07) / 0.41);
        depth += stride * (density * smooth((density - 0.035) / 0.725));
    }
    if depth <= 1.0 {
        return 1.0;
    }
    let mist = 1.0 - exp(-(depth - 1.0) / 420.0);
    let reach = range - (range - 1100.0) * mist;
    let fade = (reach - 800.0).min(0.38 * reach * mist);
    smooth((reach - length) / fade) * (1.0 - 0.46 * mist * smooth((length - 800.0) / 1100.0))
}

pub fn dispatch(p: &mut Pad) {
    SKY.with(|sky| {
        if p[0] == 7.0 {
            let mut sky = sky.borrow_mut();
            let offset = p[1] as usize;
            if offset > SIZE - CHUNK {
                p[0] = -1.0;
                return;
            }
            if sky.is_empty() {
                sky.resize(SIZE, 0)
            }
            for (dest, src) in sky[offset..offset + CHUNK].iter_mut().zip(&p[2..]) {
                *dest = *src as u8;
            }
        } else {
            let sky = sky.borrow();
            if sky.len() == SIZE && (0.0..6.0).contains(&p[1]) && (1.0..=1000.0).contains(&p[14]) {
                p[15] = clarity(&sky, p);
            } else {
                p[0] = -1.0
            }
        }
    });
}
