//! Operations in the renderer's right-handed YXZ convention. Preserve the
//! order of the binary64 operations, including normalize-then-rescale.
use crate::math::{atan2, cos, hypot, sin};

#[derive(Clone, Copy)]
pub struct Vec3(pub f64, pub f64, pub f64);
#[derive(Clone, Copy)]
pub struct Quat(pub f64, pub f64, pub f64, pub f64);

impl Vec3 {
    pub fn norm2(self) -> f64 {
        self.0 * self.0 + self.1 * self.1 + self.2 * self.2
    }
    pub fn scale(self, k: f64) -> Self {
        Vec3(self.0 * k, self.1 * k, self.2 * k)
    }
    pub fn add_scaled(self, v: Self, k: f64) -> Self {
        Vec3(self.0 + v.0 * k, self.1 + v.1 * k, self.2 + v.2 * k)
    }
    pub fn bend(self, lift: Self, side: Self, normal: f64, lateral: f64, dt: f64) -> Self {
        let speed = self.norm2().sqrt();
        if speed < 1e-8 {
            return self;
        }
        let angle = hypot(normal, lateral) * dt / speed;
        if angle < 1e-12 {
            return self;
        }
        let t = dt * sin(angle) / angle;
        self.scale(cos(angle))
            .add_scaled(lift, t * normal)
            .add_scaled(side, t * lateral)
    }
}

impl Quat {
    // Both body and artificial horizon share pitch and yaw. Evaluate
    // their common half angles once, then apply each bank separately.
    pub fn attitude(pitch: f64, yaw: f64) -> impl Fn(f64) -> Self {
        let (s1, c1) = (sin(pitch / 2.0), cos(pitch / 2.0));
        let (s2, c2) = (sin(yaw / 2.0), cos(yaw / 2.0));
        move |bank| {
            let (s3, c3) = if bank == 0.0 {
                (bank, 1.0)
            } else {
                (sin(bank / 2.0), cos(bank / 2.0))
            };
            Quat(
                s1 * c2 * c3 + c1 * s2 * s3,
                c1 * s2 * c3 - s1 * c2 * s3,
                c1 * c2 * s3 - s1 * s2 * c3,
                c1 * c2 * c3 + s1 * s2 * s3,
            )
        }
    }
    pub fn inverse(self) -> Self {
        Quat(-self.0, -self.1, -self.2, self.3)
    }
    pub fn apply(self, v: Vec3) -> Vec3 {
        let Quat(x, y, z, w) = self;
        let Vec3(a, b, c) = v;
        let tx = 2.0 * (y * c - z * b);
        let ty = 2.0 * (z * a - x * c);
        let tz = 2.0 * (x * b - y * a);
        Vec3(
            a + w * tx + y * tz - z * ty,
            b + w * ty + z * tx - x * tz,
            c + w * tz + x * ty - y * tx,
        )
    }
    pub fn pose(self, old_yaw: f64) -> Vec3 {
        let Quat(x, y, z, w) = self;
        let fx = 2.0 * (x * z + w * y);
        let fz = 1.0 - 2.0 * (x * x + y * y);
        let horizontal = hypot(fx, fz);
        let pitch = atan2(2.0 * (w * x - y * z), horizontal);
        if horizontal > 1e-10 {
            return Vec3(
                pitch,
                atan2(fx, fz),
                atan2(2.0 * (x * y + w * z), 1.0 - 2.0 * (x * x + z * z)),
            );
        }
        let combined = atan2(2.0 * (w * y - x * z), 1.0 - 2.0 * (y * y + z * z));
        let bank = (old_yaw - combined) * pitch.signum();
        Vec3(pitch, old_yaw, atan2(sin(bank), cos(bank)))
    }

    // Euler equations in the body axes (forward, right, down). Use the
    // same four fixed midpoint iterations and Cayley update as rigidBody.ts.
    pub fn advance(&mut self, rates: Vec3, moment: Vec3, inertia: Vec3, dt: f64) -> Vec3 {
        let Vec3(ix, iy, iz) = inertia;
        let Vec3(x, y, z) = rates;
        let h = 0.5 * dt;
        let (mut a, mut b, mut c) = (x, y, z);
        for _ in 0..4 {
            (a, b, c) = (
                x + h * ((moment.0 + (iy - iz) * b * c) / ix),
                y + h * ((moment.1 + (iz - ix) * c * a) / iy),
                z + h * ((moment.2 + (ix - iy) * a * b) / iz),
            );
        }
        let (dx, dy, dz) = (h * b, -h * c, -h * a);
        let Quat(u, v, r, w) = *self;
        let qx = u + w * dx + v * dz - r * dy;
        let qy = v + w * dy + r * dx - u * dz;
        let qz = r + w * dz + u * dy - v * dx;
        let qw = w - u * dx - v * dy - r * dz;
        let inv = 1.0 / (qx * qx + qy * qy + qz * qz + qw * qw).sqrt();
        *self = Quat(qx * inv, qy * inv, qz * inv, qw * inv);
        Vec3(2.0 * a - x, 2.0 * b - y, 2.0 * c - z)
    }
}
