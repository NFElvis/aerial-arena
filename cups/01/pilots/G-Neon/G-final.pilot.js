/* @aerial-pilot
id: apex.kestrel
callsign: 苍隼裂空
author: 苍穹旅人
jet: wisp
gun: stream
pack: PPSSSSFF
first: swift
engine: 0.35.5
rules: arena-1v1-r7
*/

const G = 9.80665;
const CRIT_AOA = 16 * Math.PI / 180;
const LIFT_ZERO = 0.12;
const LIFT_SLOPE = 4.85;
const GUN_SPEED = { classic: 1560, stream: 1560, heavy: 1140, laser: 10800, pod: 1560 };
const GUN_RANGE = { classic: 1160, stream: 860, heavy: 1390, laser: 1050, pod: 900 };
const FLARE_HOLD = { horizon: 24/60, swift: 30/60, twin: 32/60, standard: 36/60, comet: 39/60, nova: 42/60 };
const CLOUD_BASE = { coast: 980, canyon: 1980, fjord: 1480, city: 1520, caldera: 1420, pillars: 800 };
const AF = {
falcon: { m: 9000, a: 40, bl: 9.3, lf: 0.17, el: 0, p: 1, r: 1, corner: 145, minDog: 125 },
wisp:   { m: 6670, a: 35, bl: 8.85, lf: 0.255, el: 0, p: 1.11, r: 1.22, corner: 132, minDog: 115 },
volt:   { m: 10820, a: 46, bl: 9.65, lf: 0.159, el: 1.84, p: 1.015, r: 1.37, corner: 152, minDog: 130 },
orca:   { m: 13230, a: 62, bl: 9.1, lf: 0.131, el: 0, p: 1.01, r: 0.818, corner: 144, minDog: 122 },
raven:  { m: 8770, a: 39.5, bl: 10.55, lf: 0.305, el: 0.48, p: 1.16, r: 1.58, corner: 144, minDog: 122 }
};
let prevTime = -1, prevOther = null, estAcc = { x: 0, y: 0, z: 0 };
let memPos = null, memVel = null, memTime = -10;
let evadeSign = 1, lastIncoming = false, incStartRange = 9999;
let flareWaveMode = null, flareWaveUntil = -10;
let prevFlight = 0, enemyFlareLockUntil = -10;
let safeLatchUntil = -1, safeLatchSide = 0;
let circleTimer = 0, yoyoUntil = -10;
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smooth(x) { const f = clamp(x, 0, 1); return f * f * (3 - 2 * f); }
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
function densityRatio(y) { return Math.pow((288.15 - 0.0065 * clamp(y, 0, 11000)) / 288.15, 4.25588); }
function getAero(s) {
const af = AF[s.jet] || AF.wisp;
const flap = s.flapPosition * (1 - 0.64 * s.wing);
const loading = af.m / (af.a * (1 - 0.31 * s.wing));
const v = Math.max(40, s.speed);
const pressure = 0.6125 * densityRatio(s.y) * v * v / loading;
const cl0 = LIFT_ZERO + 0.12 * flap;
const clSlope = LIFT_SLOPE + 0.6 * flap;
const aoaCap = s.stalled ? (11.2 * Math.PI / 180) : (CRIT_AOA - 0.016);
const maxSafeG = Math.max(0.8, (cl0 + clSlope * aoaCap) * pressure / G);
const minSafeG = Math.min(-0.5, (cl0 - clSlope * (CRIT_AOA - 0.022)) * pressure / G);
const sprint = af.el * smooth((s.speed - 201) / 129);
const fast = s.jet === 'falcon' ? smooth((s.speed - 204) / 65) : 0;
const str = (1 - 0.32 * s.wing) * (1 - 0.22 * s.tail) * (1 - 0.28 * s.hull);
const limit = (af.bl + 0.8 * (af.p - 1) + sprint + 1.55 * fast + 1.15 * flap) * (1 - af.lf * s.sustained) * str;
const negative = -(3.75 + 1.15 * fast) * (1 - 0.12 * s.sustained) * str;
const hasPod = s.pack && s.pack.indexOf('P') >= 0;
const heavy = s.stock ? Math.floor((s.stock.split('R').length - 1) / 2) : 0;
const extra = s.jet === 'falcon' ? smooth((s.speed - 110) / 65) * (1 + 0.18 * smooth((s.speed - 205) / 60) - 0.2 * smooth((s.speed - 300) / 75)) : 0;
const maxRoll = (2.32 + 0.54 * extra) * Math.pow(af.r, 0.66) * (hasPod ? 0.90 : 1) * (1 - 0.025 * heavy) * (1 - 0.46 * s.wing);
return { af, flap, pressure, cl0, clSlope, maxSafeG: Math.min(limit, maxSafeG), minSafeG: Math.max(negative, minSafeG), limit, negative, maxRoll };
}
function resetState() {
prevTime = -1; prevOther = null; estAcc = { x: 0, y: 0, z: 0 };
memPos = null; memVel = null; memTime = -10;
evadeSign = 1; lastIncoming = false; incStartRange = 9999;
flareWaveMode = null; flareWaveUntil = -10;
prevFlight = 0; enemyFlareLockUntil = -10;
safeLatchUntil = -1; safeLatchSide = 0;
circleTimer = 0; yoyoUntil = -10;
}
function updateTracker(view) {
const t = view.time;
if (t <= 0.001 || t < prevTime) resetState();
const s = view.self;
if (prevFlight > 0 && s.flight === 0 && s.diverted) enemyFlareLockUntil = Math.max(enemyFlareLockUntil, t + 4.8);
prevFlight = s.flight || 0;
if (view.visible && AA.valid(view.other)) {
const o = view.other;
if (prevOther && t > prevTime && t - prevTime <= 0.25) {
const dt = t - prevTime;
const ax = (o.vx - prevOther.vx) / dt, ay = (o.vy - prevOther.vy) / dt, az = (o.vz - prevOther.vz) / dt;
const amag = Math.hypot(ax, ay, az), sc = amag > 110 ? 110 / amag : 1, k = 0.72;
estAcc.x = estAcc.x * (1 - k) + ax * sc * k;
estAcc.y = estAcc.y * (1 - k) + ay * sc * k;
estAcc.z = estAcc.z * (1 - k) + az * sc * k;
} else {
estAcc.x = estAcc.y = estAcc.z = 0;
}
prevOther = { x: o.x, y: o.y, z: o.z, vx: o.vx, vy: o.vy, vz: o.vz };
memPos = { x: o.x, y: o.y, z: o.z };
memVel = { x: o.vx, y: o.vy, z: o.vz };
memTime = t;
} else {
estAcc.x *= 0.72; estAcc.y *= 0.72; estAcc.z *= 0.72;
prevOther = null;
if (view.lastSeen && AA.valid(view.lastSeen)) {
memPos = { x: view.lastSeen.x, y: view.lastSeen.y, z: view.lastSeen.z };
memVel = { x: view.lastSeen.vx, y: view.lastSeen.vy, z: view.lastSeen.vz };
memTime = t - view.lastSeen.age;
}
}
prevTime = t;
}
function getTarget(view) {
if (view.visible && AA.valid(view.other)) {
const o = view.other;
return { pos: { x: o.x, y: o.y, z: o.z }, vel: { x: o.vx, y: o.vy, z: o.vz }, acc: estAcc, known: true, fresh: true };
}
if (memPos && view.time - memTime <= 12) {
const age = clamp(view.time - memTime, 0, 4.5);
const minY = view.map === 'pillars' ? 1250 : 620;
return {
pos: {
x: clamp(memPos.x + memVel.x * age * 0.65, -7200, 7200),
y: clamp(Math.max(memPos.y + memVel.y * age * 0.35, minY), 420, 3600),
z: clamp(memPos.z + memVel.z * age * 0.65, -7200, 7200)
},
vel: memVel, acc: { x: 0, y: 0, z: 0 }, known: true, fresh: false
};
}
const ang = view.time * 0.16;
return { pos: { x: Math.cos(ang) * 1400, y: view.map === 'pillars' ? 1450 : 1150, z: Math.sin(ang) * 1400 }, vel: { x: 0, y: 0, z: 0 }, acc: { x: 0, y: 0, z: 0 }, known: false, fresh: false };
}
function computeGunLead(self, tgtPos, tgtVel, tgtAcc, gunId, tau) {
const vb = GUN_SPEED[gunId] || 1560;
const mzLocal = (self.pack && self.pack.indexOf('P') >= 0 && self.spareAmmo > 0)
? { x: -0.58, y: -0.22, z: -2.6 }
: { x: -1.13, y: 0.02, z: -3.1 };
const m0 = AA.plus(self, AA.bodyToWorld(self, mzLocal));
const mAt = { x: m0.x + self.vx * tau, y: m0.y + self.vy * tau, z: m0.z + self.vz * tau };
let tof = AA.distance(mAt, tgtPos) / vb;
let aimPt = tgtPos;
for (let i = 0; i < 4; i++) {
const te = tof + tau, ta = Math.min(te, 0.30);
aimPt = {
x: tgtPos.x + tgtVel.x * te + 0.5 * tgtAcc.x * te * ta,
y: tgtPos.y + tgtVel.y * te + 0.5 * tgtAcc.y * te * ta,
z: tgtPos.z + tgtVel.z * te + 0.5 * tgtAcc.z * te * ta
};
tof = AA.distance(mAt, aimPt) / vb;
}
const aimVec = AA.sub(aimPt, mAt);
const aimDist = Math.max(1, AA.norm(aimVec));
return { aimPt, tof, muzzleAt: mAt, aimVec, aimDist, aimDir: AA.mul(aimVec, 1 / aimDist) };
}
function evaluateGunSolution(self, other, tgtAcc, gunId, hasPodReady) {
const vb = GUN_SPEED[gunId] || 1560;
const maxR = hasPodReady ? 898 : (GUN_RANGE[gunId] || 860) - 4;
const mOff = { x: -0.70, y: -0.15, z: -2.7 };
let willHitStream = false, willHitPod = false, bestErr = 999;
const m0 = AA.plus(self, AA.bodyToWorld(self, mOff));
for (let tick = 1; tick <= 6; tick++) {
const dt = tick / 60;
const orig = { x: m0.x + self.vx * dt, y: m0.y + self.vy * dt, z: m0.z + self.vz * dt };
const rayDir = AA.bodyToWorld(self, AA.unit({ x: self.yawVelocity * dt, y: self.pitchVelocity * dt, z: -1 }));
const d0 = AA.distance(orig, other);
if (d0 > maxR + 85) continue;
let tof = d0 / vb;
for (let it = 0; it < 2; it++) {
const te = dt + tof, ta = Math.min(te, 0.30);
const tx = other.x + other.vx * te + 0.5 * tgtAcc.x * te * ta;
const ty = other.y + other.vy * te + 0.5 * tgtAcc.y * te * ta;
const tz = other.z + other.vz * te + 0.5 * tgtAcc.z * te * ta;
tof = Math.hypot(tx - orig.x, ty - orig.y, tz - orig.z) / vb;
}
const te = dt + tof, ta = Math.min(te, 0.30);
const tPos = {
x: other.x + other.vx * te + 0.5 * tgtAcc.x * te * ta,
y: other.y + other.vy * te + 0.5 * tgtAcc.y * te * ta,
z: other.z + other.vz * te + 0.5 * tgtAcc.z * te * ta
};
const rel = AA.sub(tPos, orig);
const proj = AA.dot(rel, rayDir);
if (proj <= 5 || proj > maxR) continue;
const errW = AA.sub(AA.plus(orig, AA.mul(rayDir, proj)), tPos);
const errMag = AA.norm(errW);
if (errMag < bestErr) bestErr = errMag;
const tPos0 = { x: other.x + other.vx * te, y: other.y + other.vy * te, z: other.z + other.vz * te };
const err0 = AA.norm(AA.sub(AA.plus(orig, AA.mul(rayDir, proj)), tPos0));
const effErr = Math.min(errMag, err0 + 1.8);
const tol = proj < 350 ? 6.8 : (proj < 600 ? 6.0 : 5.2);
if (effErr < tol) {
if (proj <= 858) willHitStream = true;
if (proj <= 898) willHitPod = true;
}
}
return { willHitStream, willHitPod, bestErr };
}
function computeManualControl(s, env, desiredDir, mode, tgtAngRateBody) {
const b = AA.worldToBody(s, desiredDir);
const fwdComp = clamp(-b.z, -1, 1);
const angleErr = Math.acos(fwdComp);
const v = Math.max(45, s.speed);
const cosPath = Math.hypot(s.vx, s.vz) / Math.max(1, s.speed);
const upright = Math.cos(s.bank);
const baseG = cosPath * upright;
const K_a = 6.7 * env.af.p;
const gPerP = G / Math.max(1, env.pressure);
const dW_dG = G / v + K_a * gPerP / env.clSlope;
const wZero = -baseG * G / v - K_a * (env.cl0 / env.clSlope + s.alpha);
const ffPitch = tgtAngRateBody ? clamp(tgtAngRateBody.pitch, -0.85, 0.85) : 0;
const ffYaw = tgtAngRateBody ? clamp(tgtAngRateBody.yaw, -0.45, 0.45) : 0;
let right = 0, desiredG = baseG, rudder = 0;
if (mode === 'popUp') {
const ax = AA.axes(s);
const sign = ax.up.y >= -0.25 ? 1 : -1;
right = clamp(-0.40 * s.rollVelocity / Math.max(0.5, env.maxRoll), -0.5, 0.5);
desiredG = sign > 0 ? env.maxSafeG : env.minSafeG;
rudder = 0;
} else if (mode === 'levelPull') {
const rollErr = wrap(s.bank);
const wRollDes = clamp(7.2 * rollErr - 0.16 * s.rollVelocity, -env.maxRoll, env.maxRoll);
right = clamp(wRollDes / Math.max(0.5, env.maxRoll), -1, 1);
desiredG = upright > 0.25 ? env.maxSafeG : (upright < -0.35 ? env.minSafeG * 0.5 : baseG);
rudder = 0;
} else if ((mode === 'gun' && angleErr < 0.065 && Math.abs(b.x) < 0.032) || (mode === 'track' && angleErr < 0.055 && Math.abs(b.x) < 0.028)) {
const pitchErr = Math.atan2(b.y, Math.max(0.1, -b.z));
const yawErr = Math.atan2(b.x, Math.max(0.1, -b.z));
const wRollDes = -0.45 * s.rollVelocity;
right = clamp(wRollDes / Math.max(0.5, env.maxRoll), -1, 1);
const wPitchDes = clamp(11.5 * pitchErr + ffPitch - 0.44 * s.pitchVelocity - s.rollVelocity * yawErr, -1.15, 1.15);
desiredG = (wPitchDes - wZero) / Math.max(0.05, dW_dG);
const bankSin = Math.sin(-s.bank);
const yawFF = s.rollVelocity * Math.sin(s.alpha) + 0.55 * (6.2 * s.beta + (-1.9 * Math.sin(s.beta) * env.pressure + bankSin * cosPath * G) / v);
const wYawDes = clamp(11.5 * yawErr + ffYaw - 0.52 * s.yawVelocity + s.rollVelocity * pitchErr, -0.55, 0.55);
rudder = clamp((wYawDes - yawFF) / 0.48, -1, 1);
} else if ((mode === 'gun' || mode === 'track') && angleErr < 0.24) {
const pitchErr = Math.atan2(b.y, Math.max(0.1, -b.z));
const yawErr = Math.atan2(b.x, Math.max(0.1, -b.z));
const rollErr = Math.atan2(b.x, b.y);
const wRollDes = clamp(6.8 * rollErr - 0.20 * s.rollVelocity, -env.maxRoll, env.maxRoll);
right = clamp(wRollDes / Math.max(0.5, env.maxRoll), -1, 1);
const wPitchDes = clamp(11.5 * pitchErr + ffPitch - 0.36 * s.pitchVelocity - s.rollVelocity * yawErr, -1.15, 1.15);
desiredG = (wPitchDes - wZero) / Math.max(0.05, dW_dG);
const bankSin = Math.sin(-s.bank);
const yawFF = s.rollVelocity * Math.sin(s.alpha) + 0.42 * (6.2 * s.beta + (-1.9 * Math.sin(s.beta) * env.pressure + bankSin * cosPath * G) / v);
const wYawDes = clamp(11.5 * yawErr + ffYaw - 0.45 * s.yawVelocity, -0.55, 0.55);
rudder = clamp((wYawDes - yawFF) / 0.48, -1, 1);
} else {
const planeMag = Math.hypot(b.x, b.y);
let rollErr;
if (planeMag < 0.04) {
rollErr = b.z > 0 ? (Math.abs(s.bank) > 0.3 ? (s.bank < 0 ? 0.5 : -0.5) : 0) : wrap(s.bank);
} else {
rollErr = Math.atan2(b.x, b.y);
}
const wRollDes = clamp(7.2 * rollErr - 0.16 * s.rollVelocity, -env.maxRoll, env.maxRoll);
right = clamp(wRollDes / Math.max(0.5, env.maxRoll), -1, 1);
const cosRoll = Math.cos(rollErr);
if (angleErr > 0.20) {
if (cosRoll > 0.20) {
const pullFrac = smooth((cosRoll - 0.20) / 0.42);
desiredG = baseG + (env.maxSafeG - baseG) * pullFrac;
} else if (cosRoll < -0.75 && angleErr < 0.36) {
desiredG = Math.max(env.minSafeG, baseG - 2.8);
} else {
desiredG = clamp(baseG, 0.3, 1.3);
}
} else {
const pitchErr = Math.atan2(b.y, Math.max(0.1, -b.z));
const wPitchDes = clamp(12.5 * pitchErr + ffPitch - 0.16 * s.pitchVelocity, -1.15, 1.15);
desiredG = (wPitchDes - wZero) / Math.max(0.05, dW_dG);
}
if (angleErr < 0.85) {
const yawErr = Math.atan2(b.x, Math.max(0.15, -b.z));
rudder = clamp((8.5 * yawErr - 0.16 * s.yawVelocity - s.rollVelocity * Math.sin(s.alpha)) / 0.48, -1, 1);
} else {
rudder = clamp((-s.rollVelocity * Math.sin(s.alpha)) / 0.48, -0.25, 0.25);
}
}
desiredG = clamp(desiredG, env.minSafeG, env.maxSafeG);
let up;
if (desiredG >= baseG) up = (desiredG - baseG) / Math.max(0.15, env.limit - baseG);
else up = -(baseG - desiredG) / Math.max(0.15, baseG - env.negative);
return { manual: true, right: clamp(right, -1, 1), up: clamp(up, -1, 1), rudder: clamp(rudder, -1, 1) };
}
function requiredPulloutClearance(s, env) {
const spd = Math.max(85, s.speed), sink = Math.max(0, -s.vy);
const dive = Math.asin(clamp(sink / spd, 0, 1));
const dmgMul = 1 + 0.85 * Math.max(s.wing, s.tail, s.hull * 0.5);
const rollTime = Math.abs(wrap(s.bank)) / Math.max(0.7, env.maxRoll) + 0.22;
const dropRoll = sink * rollTime;
const pullG = Math.max(1.5, env.maxSafeG * 0.72 - 1.0);
return (135 + dropRoll * 1.2 + (spd * spd / (pullG * G)) * (1 - Math.cos(dive)) * 1.25) * dmgMul;
}
function bestLateralSide(view) {
const fan = view.terrainFan;
if (fan) {
const l = (fan.left.eta === null ? 10 : fan.left.eta) * 350 - fan.left.near - 0.55 * fan.left.crest;
const r = (fan.right.eta === null ? 10 : fan.right.eta) * 350 - fan.right.near - 0.55 * fan.right.crest;
if (Math.abs(l - r) > 25) return r > l ? 1 : -1;
}
if (view.terrainLanes) {
const d = view.terrainLanes.left - view.terrainLanes.right;
if (Math.abs(d) > 25) return d > 0 ? 1 : -1;
}
return view.self.bank < 0 ? 1 : -1;
}
function evaluateSafety(view, desiredDir, env) {
const s = view.self, fan = view.terrainFan, obs = view.obstacleAhead;
const steep = view.map === 'pillars' || view.map === 'fjord' || view.map === 'city';
if (view.edge < 920 || s.returnTurn !== 0) {
const inward = AA.unit({ x: -s.x, y: clamp(1000 - s.y, -180, 300), z: -s.z });
if (view.edge < 560 || s.returnTurn !== 0) return { dir: inward, urgent: true, levelPull: false, verticalObs: false, escapeSide: 0 };
const w = clamp((920 - view.edge) / 360, 0, 0.75);
desiredDir = AA.unit(AA.plus(AA.mul(desiredDir, 1 - w), AA.mul(inward, w)));
}
if (s.y > 4050 && (s.vy > -10 || desiredDir.y > 0)) {
desiredDir = AA.unit({ x: desiredDir.x, y: Math.min(desiredDir.y, -0.35), z: desiredDir.z });
}
const reqClear = requiredPulloutClearance(s, env);
let probeDanger = false, maxFloor = s.y - view.clearance;
if (steep || view.clearance < reqClear + 280 || s.vy < -15 || (fan && fan.center.eta !== null && fan.center.eta < 3.4) || obs !== null) {
const steps = (view.map === 'city' || view.map === 'pillars') ? [0.35, 0.75, 1.20, 1.75, 2.40] : (view.map === 'fjord' ? [0.55, 1.20, 2.00, 2.90] : [0.75, 1.60, 2.50]);
for (let k = 0; k < steps.length; k++) {
const dt = steps[k];
const th = AA.terrain(clamp(s.x + s.vx * dt, -15000, 15000), clamp(s.z + s.vz * dt, -15000, 15000));
if (th) {
if (th.surface > maxFloor) maxFloor = th.surface;
const margin = Math.max(steep ? 120 : 100, reqClear * (steep ? 0.78 : 0.70));
if (s.y + s.vy * dt < th.surface + margin) probeDanger = true;
}
}
}
const laneDanger = view.terrainLanes && (view.map === 'fjord' || view.map === 'city') && (view.terrainLanes.center > s.y - 95);
const obsDanger = obs !== null && obs.seconds < (steep ? 2.6 : 1.9);
const fanDanger = fan && fan.center.eta !== null && fan.center.eta < (steep ? 2.85 : 2.0);
const clearDanger = view.clearance < reqClear * 1.08 || (s.vy < -12 && s.y < maxFloor + reqClear * 0.92);
const latched = view.time < safeLatchUntil && safeLatchSide !== 0;
if (obsDanger || fanDanger || clearDanger || probeDanger || laneDanger || latched) {
const hSpd = Math.hypot(s.vx, s.vz);
const fx = hSpd > 15 ? s.vx / hSpd : -Math.sin(s.yaw);
const fz = hSpd > 15 ? s.vz / hSpd : -Math.cos(s.yaw);
const rx = -fz, rz = fx;
const verticalObs = (obs !== null && (obs.name === '石峰' || obs.name === '大楼' || obs.name === '桥塔' || obs.name === '灯塔')) ||
((view.map === 'pillars' || view.map === 'city') && (fanDanger || probeDanger || laneDanger || latched));
let side = latched ? safeLatchSide : bestLateralSide(view);
if (verticalObs) {
if (obsDanger || fanDanger || probeDanger || laneDanger) {
if (!latched) safeLatchSide = side;
safeLatchUntil = Math.max(safeLatchUntil, view.time + 0.90);
side = safeLatchSide;
}
return { dir: AA.unit({ x: fx + rx * side * 2.2, y: view.clearance < 210 ? 0.78 : 0.45, z: fz + rz * side * 2.2 }), urgent: true, levelPull: false, verticalObs: true, escapeSide: side };
}
const levelPull = view.clearance < reqClear * 0.98 && s.vy < -8;
const climbY = (obs && obs.seconds < 1.5) || view.clearance < reqClear * 0.95 ? 0.94 : 0.76;
return { dir: AA.unit({ x: fx + rx * side * 0.42, y: climbY, z: fz + rz * side * 0.42 }), urgent: true, levelPull, verticalObs: false, escapeSide: side };
}
if (view.clearance < Math.max(200, reqClear + 70) && desiredDir.y < 0.04) {
const pushUp = clamp((Math.max(200, reqClear + 70) - view.clearance) / 130, 0, 0.48);
desiredDir = AA.unit({ x: desiredDir.x, y: Math.max(desiredDir.y, pushUp), z: desiredDir.z });
}
return { dir: desiredDir, urgent: false, levelPull: false, verticalObs: false, escapeSide: 0 };
}
function chooseMissile(view, range) {
const rem = view.loadout && view.loadout.remaining;
if (!rem) return null;
const s = view.self;
if (s.followUp && rem.swift > 0 && range <= 2120) {
return (view.loadout.selected === 'swift' || view.loadout.queued === 'swift') ? null : 'swift';
}
let want = null;
if (rem.swift > 0 && range <= 2120) want = 'swift';
else if (rem.nova > 0 && range <= 2450) want = 'nova';
else if (rem.standard > 0 && range <= 2950) want = 'standard';
else if (rem.twin > 0 && range <= 2600) want = 'twin';
else if (rem.comet > 0 && range <= 3200) want = 'comet';
else if (rem.horizon > 0 && range >= 1550) want = 'horizon';
return (want && want !== view.loadout.selected && want !== view.loadout.queued) ? want : null;
}
function pilot(view) {
updateTracker(view);
const s = view.self, env = getAero(s), tgt = getTarget(view);
const toTgt = AA.sub(tgt.pos, s), range = Math.max(1, AA.norm(toTgt));
const dirToTgt = AA.mul(toTgt, 1 / range), fwd = AA.forward(s);
const noseAngle = AA.angleBetween(fwd, dirToTgt) || 0;
let enemyAng = Math.PI, closing = 0, enemySpeed = 160, enemyGun = 'classic', enemyJet = 'falcon';
let enemyHasPod = false, tgtAngRateBody = null;
if (view.visible && AA.valid(view.other)) {
const o = view.other;
const oFwd = AA.forward({ yaw: o.yaw, pitch: o.pitch, bank: o.bank, spin: 0 });
enemyAng = AA.angleBetween(oFwd, AA.mul(toTgt, -1 / range)) || Math.PI;
closing = AA.relativeMotion(s, o).closing;
enemySpeed = o.speed || 160;
enemyGun = o.gun || 'classic';
enemyJet = o.jet || 'falcon';
enemyHasPod = !!(o.pack && o.pack.indexOf('P') >= 0);
const relV = { x: o.vx - s.vx, y: o.vy - s.vy, z: o.vz - s.vz };
const vRad = AA.dot(relV, dirToTgt);
const vPerp = { x: relV.x - dirToTgt.x * vRad, y: relV.y - dirToTgt.y * vRad, z: relV.z - dirToTgt.z * vRad };
const bPerp = AA.worldToBody(s, AA.mul(vPerp, 1 / Math.max(40, range)));
tgtAngRateBody = { yaw: bPerp.x, pitch: bPerp.y };
}
const headOn = enemyAng < 0.60 && noseAngle < 0.65 && closing > 90;
const latePhase = view.round && view.round.remaining < 32;
const behindOrClose = view.round && (s.life <= view.other.life + 10);
const untouchedLate = view.time > 45 && s.life === 100 && (!view.other || view.other.life === 100);
const cloudCap = (CLOUD_BASE[view.map] || 1400) - 90;
const hasPodReady = !!(s.pack && s.pack.indexOf('P') >= 0 && s.spareAmmo > 0 && s.spareReload === 0);
if (view.visible && range > 220 && range < 850 && noseAngle > 0.60 && enemyAng > 0.60 && Math.abs(closing) < 60) {
circleTimer += 0.1;
if (circleTimer > 3.5 && view.clearance > 380 && s.speed > 118) {
yoyoUntil = view.time + 2.0;
circleTimer = 0;
}
} else {
circleTimer = Math.max(0, circleTimer - 0.15);
}
let desiredDir = dirToTgt, ctrlMode = 'bfm';
let wantFlare = false, wantFire = false, wantMissile = false, wantReload = false;
let evading = false, colAvoid = false;
if (view.incoming && view.incomingTime !== null) {
const incT = view.incomingTime;
const incType = view.incomingType || 'standard';
const hold = FLARE_HOLD[incType] || 0.60;
if (!lastIncoming) {
incStartRange = view.incomingRange !== null ? view.incomingRange : range;
flareWaveMode = null;
flareWaveUntil = -10;
const fan = view.terrainFan;
const lBlk = fan && fan.left.eta !== null && fan.left.eta < 2.2;
const rBlk = fan && fan.right.eta !== null && fan.right.eta < 2.2;
if (lBlk && !rBlk) evadeSign = 1;
else if (rBlk && !lBlk) evadeSign = -1;
else if (Math.abs(s.bank) > 0.45) evadeSign = s.bank < 0 ? 1 : -1;
else evadeSign = view.target.right >= 0 ? -1 : 1;
}
const ref = AA.valid(view.other) ? AA.unit(AA.sub(view.other, s)) : dirToTgt;
const velDir = AA.unit(AA.velocity(s));
const alignDot = clamp(AA.dot(velDir, ref), -1, 1);
const sinBeam = Math.sqrt(Math.max(0, 1 - alignDot * alignDot));
const kinematicSafe = incType === 'horizon' && incStartRange > 1950 && incT > 0.25 && (sinBeam > 0.62 || s.normalG > 6.0);
const hasFlare = s.flares > 0 && s.flareCD === 0;
const gunMergeNow = headOn && range < 980 && noseAngle < 0.38 && (enemyGun === 'stream' || enemyHasPod);
if (flareWaveMode === 'popUp') {
if (view.time < flareWaveUntil) {
evading = true;
ctrlMode = 'popUp';
}
} else if (gunMergeNow && !hasFlare && flareWaveMode === null && incType !== 'comet') {
} else {
const inGunApproach = headOn && range < 2000 && (enemyGun === 'stream' || enemyHasPod);
const flareTrig = incType === 'nova' ? (hold + 0.14) : (hold + 0.05);
if (inGunApproach && hasFlare && view.clearance > 320 && !kinematicSafe) {
if (incT <= flareTrig || (view.incomingRange !== null && view.incomingRange < (incType === 'nova' ? 460 : 350))) {
wantFlare = true;
flareWaveMode = 'popUp';
flareWaveUntil = view.time + (incType === 'nova' ? 0.62 : 0.34);
evading = true;
ctrlMode = 'popUp';
}
} else {
const breakTrig = hasFlare
? (incType === 'nova' ? 1.00 : (incType === 'horizon' ? 1.15 : 0.70))
: (incType === 'nova' ? 1.70 : 1.38);
if (incT <= breakTrig) {
let perp = { x: -ref.z * evadeSign, y: 0, z: ref.x * evadeSign };
const plen = Math.hypot(perp.x, perp.z);
if (plen < 0.05) perp = { x: evadeSign, y: 0, z: 0 };
else { perp.x /= plen; perp.z /= plen; }
const vert = view.clearance < 450 ? 0.42 : (view.clearance > 950 ? -0.18 : 0.18);
const breakDir = AA.unit({ x: perp.x, y: vert, z: perp.z });
const mustFlareNow = incT <= flareTrig || (view.incomingRange !== null && view.incomingRange < (incType === 'nova' ? 460 : 360));
if (hasFlare && !kinematicSafe && mustFlareNow) {
wantFlare = true;
flareWaveMode = 'break';
flareWaveUntil = view.time + (incType === 'nova' ? 0.80 : 0.50);
}
evading = true;
desiredDir = breakDir;
}
}
}
} else {
flareWaveMode = null;
flareWaveUntil = -10;
}
lastIncoming = !!view.incoming;
if (!evading && view.visible && range < 260 && closing > 45) {
const ca = AA.closest(s, view.other, 0.90);
if (ca.distance < 38 && ca.time < 0.76) {
colAvoid = true;
const ax = AA.axes(s);
const side = view.target.right >= 0 ? -1 : 1;
desiredDir = AA.unit(AA.plus(AA.plus(fwd, AA.mul(ax.right, side * 0.75)), { x: 0, y: view.clearance > 400 ? 0.25 : 0.55, z: 0 }));
}
}
const gunRange = hasPodReady ? 900 : (GUN_RANGE[s.gun] || 860);
const gunLead = (tgt.fresh && range < gunRange + 380) ? computeGunLead(s, tgt.pos, tgt.vel, tgt.acc, s.gun, 0.042) : null;
if (!evading && !colAvoid) {
if (gunLead && range < gunRange + 160 && noseAngle < 0.72) {
desiredDir = gunLead.aimDir;
ctrlMode = 'gun';
} else if (tgt.fresh) {
if (range > 1060) {
const altBonus = tgt.pos.y < cloudCap - 140 ? 120 : 0;
const leadT = clamp(range / 780, 0.18, 1.05);
desiredDir = AA.unit(AA.sub({
x: tgt.pos.x + tgt.vel.x * leadT,
y: clamp(tgt.pos.y + tgt.vel.y * leadT + altBonus, 420, 3800),
z: tgt.pos.z + tgt.vel.z * leadT
}, s));
ctrlMode = 'track';
} else {
const leadT = clamp(range / 980, 0.10, 0.50);
const aimPt = {
x: tgt.pos.x + tgt.vel.x * leadT + 0.5 * tgt.acc.x * leadT * Math.min(leadT, 0.22),
y: tgt.pos.y + tgt.vel.y * leadT + 0.5 * tgt.acc.y * leadT * Math.min(leadT, 0.22),
z: tgt.pos.z + tgt.vel.z * leadT + 0.5 * tgt.acc.z * leadT * Math.min(leadT, 0.22)
};
desiredDir = AA.unit(AA.sub(aimPt, s));
if (view.time < yoyoUntil && view.clearance > 400 && s.y < cloudCap && s.speed > 115) {
desiredDir = AA.unit({ x: desiredDir.x, y: clamp(desiredDir.y + 0.36, 0.14, 0.65), z: desiredDir.z });
} else if (s.speed < env.af.minDog - 12 && view.clearance > 480) {
desiredDir = AA.unit({ x: desiredDir.x, y: clamp(desiredDir.y - 0.18, -0.35, 0.25), z: desiredDir.z });
}
ctrlMode = 'bfm';
}
} else {
desiredDir = dirToTgt;
ctrlMode = 'bfm';
}
}
if (tgt.fresh && view.visible && range < 905 && ((!s.overheat && s.reload === 0 && s.ammo > 0) || hasPodReady)) {
const streamReady = !s.overheat && s.reload === 0 && s.ammo > 0;
const heatSafe = !streamReady || s.heat < 93 || (range < 450 && s.heat < 99) || (view.other.life <= 38 && s.heat < 99);
if (heatSafe) {
const sol = evaluateGunSolution(s, view.other, tgt.acc, s.gun, hasPodReady);
let fireOk = (streamReady && sol.willHitStream) || (hasPodReady && sol.willHitPod);
if (!fireOk && range < 860 && sol.bestErr < 14 && view.clearance > 320 && AA.budget().turn >= 14) {
const o = view.other;
const simTicks = clamp(Math.ceil(range / 25) + 4, 8, 36);
const pr = AA.projectile('stream', { jet: o.jet, x: o.x, y: o.y, z: o.z, vx: o.vx, vy: o.vy, vz: o.vz, yaw: o.yaw, pitch: o.pitch, bank: o.bank }, simTicks);
if (pr && pr.contact && pr.contact.part) fireOk = true;
}
if (fireOk) {
const losOk = (view.clearance > 280 && view.other.y > 280) ? true : AA.lineOfSight(s, view.other);
if (losOk !== false) wantFire = true;
}
}
}
const podLinked = range <= 898;
if (s.ammo < 24 && s.reload === 0 && (range > 1050 || noseAngle > 1.05)) wantReload = true;
const select = chooseMissile(view, range);
if (view.locked && view.visible && !s.flight && (!evading || ctrlMode === 'popUp')) {
const m = view.loadout.selected;
const rearChase = enemyAng > 1.85 && noseAngle < 0.55;
const bonusR = view.time < enemyFlareLockUntil ? 180 : 0;
const minOk = m === 'horizon' ? range >= 1530 : range >= 200;
let maxOk = false;
if (m === 'swift') {
maxOk = headOn ? (range <= 1980 + bonusR) : (rearChase ? range <= 1450 + bonusR : range <= 1250 + bonusR);
} else if (m === 'nova') {
maxOk = headOn ? (range <= 2150 + bonusR) : (range <= 1650 + bonusR);
} else {
maxOk = range <= (view.loadout.maxRange * 0.72) + bonusR;
}
const forceShot = (latePhase && behindOrClose) || untouchedLate;
if (minOk && (maxOk || (forceShot && range <= view.loadout.maxRange - 80))) {
const losOk = (view.clearance > 420 && view.other.y > 420) ? true : AA.lineOfSight(s, view.other);
if (losOk !== false) wantMissile = true;
}
}
const safe = evaluateSafety(view, desiredDir, env);
if (safe.urgent) {
desiredDir = safe.dir;
ctrlMode = safe.levelPull ? 'levelPull' : 'bfm';
wantFire = false;
}
const ctrl = computeManualControl(s, env, desiredDir, ctrlMode, ctrlMode === 'gun' ? tgtAngRateBody : null);
const turnDemand = AA.angleBetween(fwd, desiredDir) || 0;
const corner = env.af.corner;
const minDog = env.af.minDog;
let thrust = 1, flaps = false, boost = false;
if (safe.urgent) {
thrust = 1; boost = s.speed < 200 && s.boost > 2; flaps = s.speed < 178 && s.speed > 115;
} else if (evading) {
thrust = s.speed > 172 ? -0.8 : 1;
boost = s.speed < 155 && s.boost > 8;
flaps = s.speed < 195 && s.speed > 118;
} else if (ctrlMode === 'gun' && range < 960) {
if (headOn && s.speed > 142) {
thrust = -1; flaps = s.speed < 215;
} else if (closing > 45 && range < 520 && s.speed > minDog + 10) {
thrust = -0.8; flaps = s.speed < 195;
} else if (s.speed < minDog) {
thrust = 1; boost = s.boost > 10; flaps = boost && s.speed > 112;
} else {
thrust = clamp((138 - s.speed) * 0.08, -0.6, 1);
flaps = s.speed < 180 && s.speed > 118 && turnDemand > 0.10;
}
} else if (turnDemand > 0.32 || range < 1050) {
if (s.speed > corner + 18) { thrust = -1; flaps = s.speed < 210; }
else if (s.speed > corner + 5) { thrust = 0.25; flaps = s.speed < 192; }
else if (s.speed < minDog) { thrust = 1; boost = s.boost > 10; flaps = boost && s.speed > 110; }
else { thrust = 1; boost = (turnDemand > 0.55 && s.speed < corner + 4 && s.boost > 12); flaps = (boost || s.speed > corner - 6) && s.speed < 185; }
} else {
flaps = false;
if (range > 3200) {
thrust = 1; boost = s.speed < 235 && s.boost > 55;
} else if (range > 1050 && headOn) {
const tgtV = range > 2000 ? 185 : 158;
thrust = s.speed > tgtV + 8 ? -1 : (s.speed > tgtV - 6 ? 0.1 : 1);
flaps = s.speed > tgtV + 10 && s.speed < 215;
} else {
thrust = 1;
boost = (closing < 35 && s.speed < 275 && s.boost > 15) || (s.speed < 150 && s.boost > 18);
}
}
let action = {
manual: true, right: ctrl.right, up: ctrl.up, rudder: ctrl.rudder,
thrust, boost, flaps, pod: podLinked,
fire: wantFire, missile: wantMissile, flare: wantFlare, reload: wantReload
};
if (select) action.select = select;
const nearHazard = safe.urgent || view.clearance < 300 || view.obstacleAhead !== null ||
(view.terrainFan && view.terrainFan.center.eta !== null && view.terrainFan.center.eta < 2.6);
if (nearHazard && AA.budget().turn >= 31) {
const sim = AA.predictFlight({
manual: true, right: action.right, up: action.up, rudder: action.rudder,
thrust: action.thrust, boost: action.boost, flaps: action.flaps
}, 30);
if (sim && (sim.impactAt !== null || sim.clearance < 50)) {
if (safe.verticalObs) {
const side = safe.escapeSide || bestLateralSide(view);
const hSpd = Math.hypot(s.vx, s.vz);
const fx = hSpd > 15 ? s.vx / hSpd : -Math.sin(s.yaw);
const fz = hSpd > 15 ? s.vz / hSpd : -Math.cos(s.yaw);
const escDir = AA.unit({ x: fx - fz * side * 3.0, y: 0.48, z: fz + fx * side * 3.0 });
const escCtrl = computeManualControl(s, env, escDir, 'bfm', null);
action.right = escCtrl.right; action.up = escCtrl.up; action.rudder = escCtrl.rudder;
action.thrust = 1; action.boost = s.speed < 200 && s.boost > 2;
action.flaps = s.speed < 175 && s.speed > 115; action.fire = false; action.missile = false;
} else {
const recCtrl = computeManualControl(s, env, { x: 0, y: 1, z: 0 }, 'levelPull', null);
action.right = recCtrl.right; action.up = recCtrl.up; action.rudder = recCtrl.rudder;
action.thrust = 1; action.boost = s.speed < 200 && s.boost > 2;
action.flaps = s.speed < 175 && s.speed > 115 && Math.cos(s.bank) > 0.25;
action.fire = false; action.missile = false;
}
}
}
return action;
}
