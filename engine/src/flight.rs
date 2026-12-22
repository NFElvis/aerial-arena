//! C1 force model. One command is held across two 120 Hz half steps.
//! The JS adapter supplies the airframe constants and atmosphere at the
//! current height. In particular, the second step must see the new height.
use crate::body::{Quat, Vec3};
use crate::math::{atan2, cos, exp, hypot, sin};
use crate::Pad;
use std::f64::consts::{PI, TAU};

const G: f64 = 9.80665;
const RAD: f64 = PI / 180.0;
const CRITICAL: f64 = 16.0 * RAD;

#[inline]
fn smooth(x: f64) -> f64 {
    let u = x.clamp(0.0, 1.0);
    u * u * (3.0 - 2.0 * u)
}

#[inline]
fn surface(
    rate: f64,
    demand: f64,
    budget: f64,
    travel: f64,
    pressure: f64,
    stability: f64,
) -> (f64, f64) {
    let opposing = 0.22 * rate + stability;
    let authority = (pressure / 7450.0).clamp(0.0, 1.5);
    let gain = authority.min(1.0);
    let deflection =
        (((demand - rate) * gain / authority.max(0.001) + opposing) / travel).clamp(-1.0, 1.0);
    (
        budget * authority * (deflection - opposing / travel),
        deflection,
    )
}

fn incidence(q: Quat, velocity: Vec3) -> (f64, f64) {
    let Vec3(x, y, z) = q.inverse().apply(velocity);
    (atan2(-y, -z), atan2(x, hypot(y, z)))
}

pub fn half_step(p: &mut Pad, last: bool) {
    let dt = p[31] * 0.5;
    let old = Vec3(p[4], p[5], p[6]);
    let mut q = if last {
        Quat(p[62], p[63], p[64], p[65])
    } else {
        p[66] = old.0;
        p[67] = old.2;
        let attitude = Quat::attitude(p[7], p[8]);
        let up = attitude(p[20]).apply(Vec3(0.0, 1.0, 0.0));
        p[68] = up.0;
        p[69] = up.1;
        p[70] = up.2;
        // Trim uses the original bank for both half steps.
        p[71] = cos(p[9]);
        p[72] = sin(p[9]);
        attitude(p[9])
    };
    let (load, roll_rate, direct) = (p[32], p[33], p[34] != 0.0);
    let (wing, tail, axial, flap_position) = (p[35], p[36], p[37], p[38]);
    let (foot, rudder, stick) = (p[39], p[40], p[41]);
    let (loading, damage, drag_factor, stores) = (p[42], p[43], p[44], p[45]);
    let (falcon, pull, braking, top) = (p[46] != 0.0, p[47], p[48] != 0.0, p[49]);
    let (pitch_gain, travel, bias) = (p[50], p[51], p[52]);
    let inertia = Vec3(p[53], p[54], p[55]);
    let (mx, my, mz) = (p[56], p[57], p[58]);
    let (density, sound, thrust) = (p[59], p[60], p[61]);

    let v = old.norm2().sqrt().max(1.0);
    let (alpha, beta) = incidence(q, old);
    let (ca, sa, cb, sb) = (cos(alpha), sin(alpha), cos(beta), sin(beta));
    let lift_dir = q.apply(Vec3(0.0, ca, -sa));
    let side_dir = q.apply(Vec3(cb, sa * sb, ca * sb));
    let forward = q.apply(Vec3(0.0, 0.0, -1.0));
    let dynamic = 0.6125 * density * old.norm2();
    let pressure = dynamic / loading;
    let mach = v / sound;
    let flap = flap_position * (1.0 - 0.64 * wing);
    let slope = 4.85 + 0.6 * flap;
    let separation = smooth((alpha.abs() - CRITICAL) / (13.0 * RAD));
    let lift = (0.12 + 0.12 * flap + slope * alpha.clamp(-CRITICAL, CRITICAL))
        * (1.0 - 0.74 * separation)
        * ((PI * 0.5 - alpha.abs()) / 0.8).clamp(0.0, 1.0)
        * (cb * cb);
    let wave = smooth((mach - 0.78) / 0.29) - 0.56 * smooth((mach - 1.07) / 0.38);
    let drag = 0.022
        + 0.018 * wave
        + (0.099 * drag_factor) * lift * lift
        + 0.41 * separation
        + 0.74 * (sb * sb)
        + 0.052 * (sa * sa)
        + 0.013 * damage;

    let trim = axial * (1.0 - smooth((alpha.abs() - 0.15) / 0.14)) * (1.0 - 0.32 * wing);
    // The trim pressure uses v*v in this order, not norm2().
    let cruise = ((G / (0.6125 * density * v * v / loading).max(1.0) - 0.12 - 0.12 * flap) / slope)
        .clamp(-0.08, CRITICAL);
    let wing_incidence = cruise * p[71];
    let fin_incidence = -cruise * p[72];
    let pitch_trim = trim
        * (G * lift_dir.1 / pressure.max(1.0) - 0.12 - 0.12 * flap - slope * wing_incidence)
            .clamp(-0.42, 0.42);
    let yaw_trim =
        trim * (G * side_dir.1 / pressure.max(1.0) + 1.9 * fin_incidence).clamp(-0.22, 0.22);
    let pedal = (0.058 - 0.034 * smooth((v - 190.0) / 125.0)) * foot * (1.0 - 0.6 * tail);
    let normal = (lift + pitch_trim) * pressure;
    let lateral = (-1.9 * sb + yaw_trim + pedal) * pressure;
    let pull_drag = if falcon {
        (0.055 + 0.04 * p[23]) * smooth((v - 182.0) / 84.0) * smooth((normal.abs() / G - 3.0) / 4.0)
    } else {
        pull * smooth((normal.abs() / G - 4.5) / 4.5)
    };
    let brake = if braking {
        0.14 * smooth((v - 164.0) / 112.0)
    } else {
        0.0
    };
    let flap_drag = flap_position * (0.032 + 0.031 * lift * lift);
    let resistance = pressure
        * (drag
            + stores
            + pull_drag
            + brake
            + flap_drag
            + 0.002 * (stick * stick)
            + pedal * pedal
            + 0.065 * (pitch_trim * pitch_trim + yaw_trim * yaw_trim)
            + 0.11 * smooth((v / top - 0.96) / 0.29));

    let authority = (pressure / 37.0).clamp(0.0, 1.0);
    let requested = (load * G / pressure.max(1.0) - 0.12 - 0.12 * flap - pitch_trim) / slope;
    let target = if direct {
        requested.clamp(-0.32, 0.363)
    } else {
        requested.clamp(-0.23, CRITICAL - 0.009)
    };
    let along = normal + sa * thrust - G * lift_dir.1;
    let across = lateral + ca * sb * thrust - G * side_dir.1;
    let pitch_demand = (along / (v * cb).max(55.0)
        + 6.7 * pitch_gain * (target - alpha).clamp(-1.0, 1.0)
        + (1.0 - trim) * p[10] * sb * ca)
        .clamp(-0.95, 1.15)
        * authority
        * (1.0 - 0.23 * tail);
    let yaw_demand = (across / v.max(55.0)
        + (1.0 - trim) * p[10] * sa
        + 6.2 * (beta - trim * fin_incidence)
        + 0.48 * travel * rudder)
        .clamp(-1.65, 1.65)
        * authority
        * (1.0 - 0.25 * tail);
    let (roll, aileron) = surface(p[10], roll_rate * authority, mx, 2.5, dynamic, 0.0);
    let (pitch, elevator) = surface(p[11], pitch_demand, my, 1.15, dynamic, 1.45 * sa);
    let (yaw, fin) = surface(p[12], yaw_demand, mz, 0.96, dynamic, -1.5 * sb);
    p[13] = aileron;
    p[14] = elevator;
    p[15] = fin;
    let strain = smooth((normal.abs() / G - 1.0) / 5.0);
    let imbalance = mx * bias * (0.088 + 0.048 * strain) * (dynamic / 12500.0).clamp(0.0, 1.0);
    let moment = Vec3(
        roll * (1.0 - 0.74 * wing) + imbalance,
        pitch * (1.0 - 0.52 * tail),
        yaw * (1.0 - 0.62 * tail),
    );
    let rates = q.advance(Vec3(p[10], p[11], p[12]), moment, inertia, dt);
    p[10] = rates.0;
    p[11] = rates.1;
    p[12] = rates.2;

    let bent = old.bend(lift_dir, side_dir, normal, lateral, dt);
    let speed = bent.norm2().sqrt();
    let inv = if speed == 0.0 { 1.0 } else { 1.0 / speed };
    let mut velocity = bent
        .scale(inv)
        .scale((speed - resistance * dt).max(0.0))
        .add_scaled(forward, thrust * dt);
    velocity.1 -= G * dt;
    p[1] += (old.0 + velocity.0) * 0.5 * dt;
    p[2] += (old.1 + velocity.1) * 0.5 * dt;
    p[3] += (old.2 + velocity.2) * 0.5 * dt;
    p[4] = velocity.0;
    p[5] = velocity.1;
    p[6] = velocity.2;
    p[16] = (normal * ca + lateral * sa * sb + resistance * sa * cb) / G;
    if last {
        finish(p, q, velocity);
    } else {
        p[62] = q.0;
        p[63] = q.1;
        p[64] = q.2;
        p[65] = q.3;
    }
}

fn finish(p: &mut Pad, q: Quat, velocity: Vec3) {
    let dt = p[31];
    let up = Vec3(p[68], p[69], p[70]);
    let Vec3(pitch, yaw, bank) = q.pose(p[8]);
    p[7] = pitch;
    p[8] = yaw;
    p[9] = bank;
    let (alpha, beta) = incidence(q, velocity);
    p[17] = alpha;
    p[18] = beta;
    let initial = p[19];
    let speed = velocity.norm2().sqrt();
    p[19] = speed;
    let stalled = alpha.abs() > if p[29] != 0.0 { 12.0 * RAD } else { CRITICAL };
    p[29] = if stalled { 1.0 } else { 0.0 };
    p[30] = if stalled {
        0.4 + 0.6 * smooth((alpha.abs() - CRITICAL) / 0.22)
    } else {
        0.0
    };
    let low = speed < if p[28] != 0.0 { 157.0 } else { 132.0 };
    p[28] = if low { 1.0 } else { 0.0 };

    let horizontal = hypot(velocity.0, velocity.2);
    let change = atan2(
        p[66] * velocity.2 - p[67] * velocity.0,
        p[66] * velocity.0 + p[67] * velocity.2,
    );
    let vertical = horizontal < 0.5 * speed;
    p[24] = if vertical {
        0.0
    } else {
        p[24] * exp(-dt / 10.0) + change
    };
    if vertical {
        p[25] = 0.0;
        p[26] = 0.0;
        p[27] = f64::NAN;
    } else if change.abs() > 0.12 * dt {
        p[26] = 0.0;
        p[25] = (p[25] + change).clamp(-TAU, TAU);
        if !p[27].is_nan() {
            p[27] = (p[27] + change).clamp(-TAU, TAU)
        }
    } else if p[25] != 0.0 {
        p[26] += dt;
        if p[26] > 5.0 {
            p[25] = 0.0;
            p[26] = 0.0;
            p[27] = f64::NAN;
        }
    }
    p[21] += ((speed - initial) / dt - p[21]) * 0.12;
    let stress = ((p[16].abs() - 1.0) / 7.9).clamp(0.0, 1.28);
    p[22] += (stress - p[22]) * 0.17;
    let heavy = smooth((p[16].abs() - 5.2) / 2.4);
    let rate = if heavy > p[23] { 0.46 } else { 0.7 };
    p[23] += (heavy - p[23]) * (1.0 - exp(-dt * rate));
    let local = Quat::attitude(pitch, yaw)(0.0).inverse().apply(up);
    let mut horizon = atan2(-local.0, local.1);
    if pitch.abs() < 1.37 {
        horizon -= (horizon * 0.11).clamp(-0.047, 0.047)
    }
    p[20] = if horizon.abs() < 0.0001 { 0.0 } else { horizon };
}
