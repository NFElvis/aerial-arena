/* @aerial-pilot
id: apex.kestrel
callsign: 苍隼裂空
author: 苍穹旅人
jet: raven
gun: laser
pack: RRSSLNFB
first: horizon
engine: 0.35.5
rules: arena-1v1-r7
*/

let prevTime = -1, prevOther = null, estAcc = { x: 0, y: 0, z: 0 };
let memPos = null, memVel = null, memTime = -10;
let evadeSign = 1, lastIncoming = false, incStartTime = 0, incStartRange = 9999;
let prevFlight = 0, enemyFlareLockUntil = -10;
let turnCommit = 0, defPhase = 0, safeLatchUntil = -1, safeLatchSide = 0;

const G = 9.80665;
const CRIT_AOA = 16 * Math.PI / 180;
const GUN_SPEED = { classic: 1560, stream: 1560, heavy: 1140, laser: 10800, pod: 1560 };
const GUN_RANGE = { classic: 1160, stream: 860, heavy: 1390, laser: 1050, pod: 900 };
const LOCK_TICKS = { standard: 48, swift: 30, horizon: 80, nova: 45, twin: 42, comet: 62 };
const FLARE_HOLD = { horizon: 0.42, swift: 0.52, twin: 0.56, standard: 0.60, comet: 0.66, nova: 0.72 };
const CLOUD_BASE = { coast: 980, canyon: 1980, fjord: 1480, city: 1520, caldera: 1420, pillars: 800 };
const WING_HALF = { falcon: 6.5, wisp: 5.8, volt: 6.8, orca: 8.5, raven: 7.2 };
const AF = {
  falcon: { m: 9000, a: 40, bl: 9.3, lf: 0.17, el: 0, p: 1, r: 1, c: 138 },
  wisp:   { m: 6670, a: 35, bl: 8.85, lf: 0.255, el: 0, p: 1.11, r: 1.22, c: 120 },
  volt:   { m: 10820, a: 46, bl: 9.65, lf: 0.159, el: 1.84, p: 1.015, r: 1.37, c: 144 },
  orca:   { m: 13230, a: 62, bl: 9.1, lf: 0.131, el: 0, p: 1.01, r: 0.818, c: 136 },
  raven:  { m: 8770, a: 39.5, bl: 10.55, lf: 0.305, el: 0.48, p: 1.16, r: 1.58, c: 136 }
};

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smooth(x) { const f = clamp(x, 0, 1); return f * f * (3 - 2 * f); }
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

function densityRatio(y) {
  return Math.pow((288.15 - 0.0065 * clamp(y, 0, 11000)) / 288.15, 4.25588);
}

function getEnvelope(s) {
  const af = AF[s.jet] || AF.raven;
  const flap = s.flapPosition * (1 - 0.64 * s.wing);
  const loading = af.m / (af.a * (1 - 0.31 * s.wing));
  const pressure = 0.6125 * densityRatio(s.y) * s.speed * s.speed / loading;
  const clMax = 0.12 + 0.12 * flap + (4.85 + 0.6 * flap) * (CRIT_AOA - 0.015);
  const aeroMaxG = Math.max(0.5, clMax * pressure / G);
  const sprint = af.el * smooth((s.speed - 201) / 129);
  const fast = s.jet === 'falcon' ? smooth((s.speed - 204) / 65) : 0;
  const str = (1 - 0.32 * s.wing) * (1 - 0.22 * s.tail) * (1 - 0.28 * s.hull);
  const limit = (af.bl + 0.8 * (af.p - 1) + sprint + 1.55 * fast + 1.15 * flap) * (1 - af.lf * s.sustained) * str;
  const maxRoll = 2.32 * Math.pow(af.r, 0.66) * (1 - 0.46 * s.wing);
  return { limit, aeroMaxG, maxRoll, corner: af.c };
}

function resetState() {
  prevTime = -1; prevOther = null; estAcc = { x: 0, y: 0, z: 0 };
  memPos = null; memVel = null; memTime = -10;
  evadeSign = 1; lastIncoming = false; incStartTime = 0; incStartRange = 9999;
  prevFlight = 0; enemyFlareLockUntil = -10;
  turnCommit = 0; defPhase = 0; safeLatchUntil = -1; safeLatchSide = 0;
}

function updateTracker(view) {
  const t = view.time;
  if (t <= 0.001 || t < prevTime) resetState();
  const s = view.self;
  if (prevFlight > 0 && s.flight === 0 && s.diverted) {
    enemyFlareLockUntil = Math.max(enemyFlareLockUntil, t + 4.4);
  }
  prevFlight = s.flight || 0;

  if (view.visible && AA.valid(view.other)) {
    const o = view.other;
    if (prevOther && t > prevTime && t - prevTime <= 0.25) {
      const dt = t - prevTime;
      const ax = (o.vx - prevOther.vx) / dt, ay = (o.vy - prevOther.vy) / dt, az = (o.vz - prevOther.vz) / dt;
      const amag = Math.hypot(ax, ay, az), sc = amag > 115 ? 115 / amag : 1, k = 0.45;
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
    estAcc.x *= 0.78; estAcc.y *= 0.78; estAcc.z *= 0.78;
    prevOther = null;
    if (view.lastSeen && AA.valid(view.lastSeen)) {
      memPos = { x: view.lastSeen.x, y: view.lastSeen.y, z: view.lastSeen.z };
      memVel = { x: view.lastSeen.vx, y: view.lastSeen.vy, z: view.lastSeen.vz };
      memTime = t - view.lastSeen.age;
    }
  }
  prevTime = t;
}

function getEstimatedTarget(view) {
  if (view.visible && AA.valid(view.other)) {
    const o = view.other;
    return { pos: { x: o.x, y: o.y, z: o.z }, vel: { x: o.vx, y: o.vy, z: o.vz }, acc: estAcc, known: true, fresh: true };
  }
  if (memPos && view.time - memTime <= 12) {
    const age = clamp(view.time - memTime, 0, 4.5);
    const minY = view.map === 'pillars' ? 1350 : 650;
    return {
      pos: {
        x: clamp(memPos.x + memVel.x * age * 0.65, -7200, 7200),
        y: clamp(Math.max(memPos.y + memVel.y * age * 0.35, minY), 420, 3500),
        z: clamp(memPos.z + memVel.z * age * 0.65, -7200, 7200)
      },
      vel: memVel, acc: { x: 0, y: 0, z: 0 }, known: true, fresh: false
    };
  }
  const ang = view.time * 0.14;
  return {
    pos: { x: Math.cos(ang) * 1600, y: view.map === 'pillars' ? 1550 : 1250, z: Math.sin(ang) * 1600 },
    vel: { x: 0, y: 0, z: 0 }, acc: { x: 0, y: 0, z: 0 }, known: false, fresh: false
  };
}

function computeGunIntercept(self, tgtPos, tgtVel, tgtAcc, gunId) {
  const vb = GUN_SPEED[gunId] || 1560, tau = gunId === 'laser' ? 0.033 : 0.04;
  const m0 = AA.plus(self, AA.bodyToWorld(self, { x: -1.13, y: 0.02, z: -3.1 }));
  const mAt = { x: m0.x + self.vx * tau, y: m0.y + self.vy * tau, z: m0.z + self.vz * tau };
  let t = AA.distance(mAt, tgtPos) / vb, aimPt = tgtPos;
  for (let i = 0; i < 3; i++) {
    const te = t + tau, ta = Math.min(te, 0.28);
    aimPt = {
      x: tgtPos.x + tgtVel.x * te + 0.5 * tgtAcc.x * te * ta,
      y: tgtPos.y + tgtVel.y * te + 0.5 * tgtAcc.y * te * ta,
      z: tgtPos.z + tgtVel.z * te + 0.5 * tgtAcc.z * te * ta
    };
    t = AA.distance(mAt, aimPt) / vb;
  }
  return { aimPt, tof: t, muzzleAt: mAt, aimVec: AA.sub(aimPt, mAt) };
}

function rayHitsTargetBody(self, other, tgtAcc, dt) {
  const m0 = AA.plus(self, AA.bodyToWorld(self, { x: -1.13, y: 0.02, z: -3.1 }));
  const orig = { x: m0.x + self.vx * dt, y: m0.y + self.vy * dt, z: m0.z + self.vz * dt };
  const rayDir = AA.bodyToWorld(self, AA.unit({ x: self.yawVelocity * dt, y: self.pitchVelocity * dt, z: -1 }));
  const te = dt + AA.distance(orig, other) / 10800, ta = Math.min(te, 0.15);
  const tPos = {
    x: other.x + other.vx * te + 0.5 * tgtAcc.x * te * ta,
    y: other.y + other.vy * te + 0.5 * tgtAcc.y * te * ta,
    z: other.z + other.vz * te + 0.5 * tgtAcc.z * te * ta
  };
  const proj = AA.dot(AA.sub(tPos, orig), rayDir);
  if (proj <= 5 || proj >= 1045) return false;
  const errW = AA.sub(AA.plus(orig, AA.mul(rayDir, proj)), tPos);
  const loc = AA.worldToBody({ yaw: other.yaw, pitch: other.pitch, bank: other.bank, spin: 0 }, errW);
  const span = WING_HALF[other.jet] || 6.5;
  return (Math.abs(loc.z) <= 8.5 && Math.abs(loc.x) <= 1.75 && Math.abs(loc.y) <= 1.25) ||
    (Math.abs(loc.z) <= 5.2 && Math.abs(loc.x) <= span && Math.abs(loc.y) <= 0.72);
}

function dirToPointer(self, dir, view) {
  const targetYaw = Math.atan2(-dir.x, -dir.z);
  const targetPitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
  let dYaw = wrap(self.yaw - targetYaw);
  const dPit = targetPitch - self.pitch;
  if (Math.abs(dYaw) > 2.25) {
    if (turnCommit === 0) {
      const fan = view.terrainFan;
      if (Math.abs(self.bank) > 0.35) turnCommit = self.bank < 0 ? 1 : -1;
      else if (fan && Math.abs(fan.left.near - fan.right.near) > 40) turnCommit = fan.right.near < fan.left.near ? 1 : -1;
      else turnCommit = dYaw >= 0 ? 1 : -1;
    }
    dYaw = turnCommit;
  } else if (Math.abs(dYaw) < 1.65) {
    turnCommit = 0;
  } else if (turnCommit !== 0) {
    dYaw = turnCommit;
  }
  return { right: clamp(dYaw, -1, 1), up: clamp(dPit, -1, 1) };
}

function requiredPulloutClearance(s, env) {
  const spd = Math.max(80, s.speed), sink = Math.max(0, -s.vy);
  const dive = Math.asin(clamp(sink / spd, 0, 1));
  const dropRoll = sink * (Math.abs(s.bank) / Math.max(1.2, env.maxRoll) + 0.08);
  const pullG = Math.max(2.5, Math.min(env.limit, env.aeroMaxG) * 0.85 - 1.0);
  return 90 + dropRoll + (spd * spd / (pullG * G)) * (1 - Math.cos(dive));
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
  const steep = view.map === 'pillars' || view.map === 'fjord';

  if (view.edge < 900 || s.returnTurn !== 0) {
    const inward = AA.unit({ x: -s.x, y: clamp(1000 - s.y, -180, 300), z: -s.z });
    if (view.edge < 520 || s.returnTurn !== 0) return { dir: inward, urgent: true, verticalObs: false, escapeSide: 0 };
    const w = clamp((900 - view.edge) / 400, 0, 0.72);
    desiredDir = AA.unit(AA.plus(AA.mul(desiredDir, 1 - w), AA.mul(inward, w)));
  }
  if (s.y > 4050 && (s.vy > -10 || desiredDir.y > 0)) {
    desiredDir = AA.unit({ x: desiredDir.x, y: Math.min(desiredDir.y, -0.35), z: desiredDir.z });
  }

  const reqClear = requiredPulloutClearance(s, env);
  let probeDanger = false, maxFloor = s.y - view.clearance;
  if (steep || view.clearance < reqClear + 240 || s.vy < -25 || (fan && fan.center.eta !== null && fan.center.eta < 3.0) || obs !== null) {
    const steps = steep ? [0.65, 1.35, 2.15] : [0.75, 1.55];
    for (let k = 0; k < steps.length; k++) {
      const dt = steps[k];
      const th = AA.terrain(clamp(s.x + s.vx * dt, -15000, 15000), clamp(s.z + s.vz * dt, -15000, 15000));
      if (th) {
        if (th.surface > maxFloor) maxFloor = th.surface;
        if (s.y + s.vy * dt < th.surface + Math.max(steep ? 90 : 75, reqClear * (steep ? 0.65 : 0.55))) probeDanger = true;
      }
    }
  }

  const obsDanger = obs !== null && obs.seconds < (steep ? 1.85 : 1.65);
  const fanDanger = fan && fan.center.eta !== null && fan.center.eta < (steep ? 2.40 : 1.55);
  const clearDanger = view.clearance < reqClear * 0.90 || (s.vy < -15 && s.y < maxFloor + reqClear * 0.68);
  const latched = view.time < safeLatchUntil && safeLatchSide !== 0;

  if (obsDanger || fanDanger || clearDanger || probeDanger || latched) {
    const hSpd = Math.hypot(s.vx, s.vz);
    const fx = hSpd > 15 ? s.vx / hSpd : -Math.sin(s.yaw), fz = hSpd > 15 ? s.vz / hSpd : -Math.cos(s.yaw);
    const rx = -fz, rz = fx;
    const verticalObs = (obs !== null && (obs.name === '石峰' || obs.name === '大楼' || obs.name === '桥塔' || obs.name === '灯塔')) ||
      (view.map === 'pillars' && (fanDanger || probeDanger || latched));
    let side = latched ? safeLatchSide : bestLateralSide(view);
    if (verticalObs) {
      if (obsDanger || fanDanger || probeDanger) {
        if (!latched) safeLatchSide = side;
        safeLatchUntil = Math.max(safeLatchUntil, view.time + 0.85);
        side = safeLatchSide;
      }
      return {
        dir: AA.unit({ x: fx + rx * side * 2.1, y: view.clearance < 140 ? 0.68 : 0.36, z: fz + rz * side * 2.1 }),
        urgent: true, verticalObs: true, escapeSide: side
      };
    }
    const climbY = (obs && obs.seconds < 1.1) || view.clearance < reqClear * 0.78 ? 0.92 : 0.66;
    return {
      dir: AA.unit({ x: fx + rx * side * 0.70, y: climbY, z: fz + rz * side * 0.70 }),
      urgent: true, verticalObs: false, escapeSide: side
    };
  }

  if (view.clearance < Math.max(150, reqClear + 35) && desiredDir.y < 0.02) {
    const pushUp = clamp((Math.max(150, reqClear + 35) - view.clearance) / 120, 0, 0.35);
    desiredDir = AA.unit({ x: desiredDir.x, y: Math.max(desiredDir.y, pushUp), z: desiredDir.z });
  }
  return { dir: desiredDir, urgent: false, verticalObs: false, escapeSide: 0 };
}

function chooseMissile(view, range, noseAngle, headOn, enemyJet, enemyAng, enemyExtending, untouchedLate) {
  const rem = view.loadout && view.loadout.remaining;
  if (!rem) return null;
  const s = view.self;
  if (s.followUp && rem.swift > 0 && range <= 2120) {
    return (view.loadout.selected === 'swift' || view.loadout.queued === 'swift') ? null : 'swift';
  }
  const curNeed = LOCK_TICKS[s.missile] || 48;
  const keepFrac = (s.missile === 'comet' && range < 1050) ? 0.75 : 0.45;
  if (s.lock >= curNeed * keepFrac && s.missile && rem[s.missile] > 0) {
    if (s.missile !== 'horizon' || (range >= 1530 && range <= 4750)) return null;
  }

  const agile = enemyJet === 'wisp';
  let want = null;
  if (rem.horizon > 0 && view.loadout.horizonWait === 0 && range >= 1600 && range <= 4700) want = 'horizon';
  else if (agile && rem.swift > 0 && range <= 1600 && (range < 1380 || enemyAng > 0.28 || view.loadout.retry)) want = 'swift';
  else if (agile && rem.nova > 0 && range <= 1450 && range >= 380) want = 'nova';
  else if (rem.comet > 0 && ((headOn && range <= 2450 && range >= 1220) || (!headOn && range <= 1450 && range >= 620) || ((enemyExtending || untouchedLate) && range <= 2650 && range >= 900))) want = 'comet';
  else if (rem.swift > 0 && range <= 1850 && (range < 1300 || noseAngle > 0.32 || view.loadout.retry)) want = 'swift';
  else if (rem.nova > 0 && range <= 1650 && range >= 380) want = 'nova';
  else if (rem.comet > 0 && range <= 3200) want = 'comet';
  else if (rem.swift > 0 && range <= 2120) want = 'swift';
  else if (rem.nova > 0 && range <= 2450) want = 'nova';
  else if (rem.horizon > 0 && range >= 1550) want = 'horizon';

  return (want && want !== view.loadout.selected && want !== view.loadout.queued) ? want : null;
}

function pilot(view) {
  updateTracker(view);
  const s = view.self, env = getEnvelope(s), tgt = getEstimatedTarget(view);
  const toTgt = AA.sub(tgt.pos, s), range = Math.max(1, AA.norm(toTgt));
  const dirToTgt = AA.mul(toTgt, 1 / range), fwd = AA.forward(s);
  const noseAngle = AA.angleBetween(fwd, dirToTgt) || 0;

  let enemyAng = Math.PI, closing = 0, enemySpeed = 160, enemyGun = 'classic', enemyJet = 'falcon';
  if (view.visible && AA.valid(view.other)) {
    const o = view.other;
    const oFwd = AA.forward({ yaw: o.yaw, pitch: o.pitch, bank: o.bank, spin: 0 });
    enemyAng = AA.angleBetween(oFwd, AA.mul(toTgt, -1 / range)) || Math.PI;
    closing = AA.relativeMotion(s, o).closing;
    enemySpeed = o.speed || 160;
    enemyGun = o.gun || 'classic';
    enemyJet = o.jet || 'falcon';
  }

  const headOn = enemyAng < 0.65 && noseAngle < 0.70 && closing > 120;
  const latePhase = view.round && view.round.remaining < 32;
  const behindOrClose = view.round && (s.life <= view.other.life + 10);
  const protectLead = view.round && view.round.phase === 'regular' && view.round.remaining < 18 &&
    (s.life > view.other.life + 18) && s.life < 35 && range > 1250;
  // ONLY trigger afterburner chase when opponent is genuinely extending away or late untouched 0-0 draw risk!
  const enemyExtending = tgt.fresh && range > 1100 && (closing < 15 || (enemyAng > 1.70 && enemySpeed > s.speed + 20));
  const untouchedLate = view.time > 58 && s.life === 100 && (!view.other || view.other.life === 100);
  const enemyGunRange = GUN_RANGE[enemyGun] || 1050;
  const cloudCap = (CLOUD_BASE[view.map] || 1400) - 90;

  let desiredDir = dirToTgt, wantFlare = false, wantFire = false, wantMissile = false;
  let evading = false, crankLock = false, defending = false, mergePrep = false, forceHardG = false;

  // 1. Incoming Missile Evasion (exact v8 timing + safe kinematic flare conservation + anti-stream vertical break)
  if (view.incoming && view.incomingTime !== null) {
    if (!lastIncoming) {
      incStartTime = view.incomingTime;
      incStartRange = view.incomingRange !== null ? view.incomingRange : range;
      const fan = view.terrainFan;
      const lBlk = fan && fan.left.eta !== null && fan.left.eta < 2.2;
      const rBlk = fan && fan.right.eta !== null && fan.right.eta < 2.2;
      if (lBlk && !rBlk) evadeSign = 1;
      else if (rBlk && !lBlk) evadeSign = -1;
      else if (range < 950 && enemyGun === 'stream' && Math.abs(s.bank) < 0.70) evadeSign = view.target.right >= 0 ? -1 : 1;
      else if (Math.abs(s.bank) > 0.45) evadeSign = s.bank < 0 ? 1 : -1;
      else if (fan && Math.abs(fan.left.near - fan.right.near) > 35) evadeSign = fan.right.near < fan.left.near ? 1 : -1;
      else evadeSign = view.target.right >= 0 ? -1 : 1;
    }

    const incT = view.incomingTime, incType = view.incomingType || 'standard';
    const hold = FLARE_HOLD[incType] || 0.60;
    const breakStart = incType === 'nova' ? 1.95 : incType === 'horizon' ? 1.85 : incType === 'comet' ? 1.80 : 1.55;
    const curM = view.loadout.selected, lockNeed = LOCK_TICKS[curM] || 48;
    const secToLock = Math.max(0, lockNeed - s.lock) / 60;
    const canFinishLock = view.visible && !s.flight && s.rockets > 0 &&
      range >= view.loadout.minRange + 30 && range <= view.loadout.maxRange - 60 &&
      (view.locked || (s.lock >= lockNeed * 0.50 && secToLock + 0.95 < incT)) &&
      incT > 1.0 && incType !== 'comet';

    if (incT < breakStart) {
      const ref = AA.valid(view.other) ? AA.unit(AA.sub(view.other, s)) : dirToTgt;
      let perp = { x: -ref.z * evadeSign, y: 0, z: ref.x * evadeSign };
      const plen = Math.hypot(perp.x, perp.z);
      if (plen < 0.05) perp = { x: evadeSign, y: 0, z: 0 };
      else { perp.x /= plen; perp.z /= plen; }

      if (canFinishLock) {
        crankLock = true;
        const off = curM === 'swift' ? 0.36 : 0.24;
        desiredDir = AA.unit({
          x: dirToTgt.x + perp.x * off,
          y: clamp(dirToTgt.y + (view.clearance < 450 ? 0.18 : 0.02), -0.3, 0.45),
          z: dirToTgt.z + perp.z * off
        });
      } else {
        evading = true;
        let vert;
        if (enemyGun === 'stream' && range < 980 && enemyAng < 0.42) {
          defPhase += 0.38;
          vert = view.clearance < 480 ? 0.52 : (Math.sin(defPhase * 2.0) >= 0 ? 0.48 : -0.30);
        } else {
          vert = view.clearance > 950 ? -0.14 : (view.clearance < 420 ? 0.28 : 0.08);
        }
        desiredDir = AA.unit({ x: perp.x, y: vert, z: perp.z });

        const velDir = AA.unit(AA.velocity(s));
        const alignDot = clamp(AA.dot(velDir, ref), -1, 1);
        const sinBeam = Math.sqrt(Math.max(0, 1 - alignDot * alignDot));
        const openAir = view.clearance > 280 && view.edge > 950;
        const isLongHorizon = incType === 'horizon' && incStartRange > 1950 && incT > 0.30 && (sinBeam > 0.62 || s.normalG > 6.2);
        const isAlreadyBeam = openAir && view.incomingCount < 2 && incType !== 'comet' && incType !== 'nova' &&
          sinBeam >= 0.88 && incStartRange >= 1200 && s.speed >= 145 && s.normalG >= 5.5;
        const kinematicSafe = isLongHorizon || isAlreadyBeam;

        const readyToFlare = (incT <= hold + 0.08 && s.normalG >= 4.8) || incT <= hold - 0.06 || (view.incomingRange !== null && view.incomingRange < 440);
        if (s.flares > 0 && s.flareCD === 0 && !kinematicSafe && readyToFlare) wantFlare = true;
      }
    }
  }
  lastIncoming = !!view.incoming;

  // 2. Defensive Break INTO Threat (ballistic gun only, never exposes tail!)
  const underBallistic = view.visible && enemyGun !== 'laser' &&
    enemyAng < 0.24 && range < enemyGunRange + 70 && noseAngle > 0.55;
  const enemyOnSix = view.visible && noseAngle > 1.65 && enemyAng < 0.45 && range < 980;
  if (!evading && !crankLock && (enemyOnSix || underBallistic)) {
    defending = true;
    defPhase += 0.32;
    if (underBallistic && noseAngle < 1.50) {
      forceHardG = true;
      const side = Math.abs(s.bank) > 0.35 ? (s.bank < 0 ? 1 : -1) : (view.target.right >= 0 ? 1 : -1);
      const perp = { x: -dirToTgt.z * side, y: 0, z: dirToTgt.x * side };
      const plen = Math.hypot(perp.x, perp.z) || 1;
      const climb = view.clearance < 480 ? 0.50 : (Math.sin(defPhase * 1.7) >= 0 ? 0.42 : -0.20);
      desiredDir = AA.unit({ x: dirToTgt.x * 0.65 + (perp.x / plen) * 0.55, y: climb, z: dirToTgt.z * 0.65 + (perp.z / plen) * 0.55 });
    } else {
      const vertJink = (enemyJet === 'wisp' && s.y < cloudCap && s.speed > 130) ? 0.42 :
        (view.clearance < 480 ? 0.35 : 0.38 * Math.sin(defPhase * 1.45));
      desiredDir = AA.unit({ x: dirToTgt.x, y: clamp(dirToTgt.y + vertJink, -0.42, 0.70), z: dirToTgt.z });
    }
  }

  // 3. Mid-Air Collision Avoidance
  let colAvoid = false;
  if (!evading && view.visible && range < 440 && closing > 28) {
    const ca = AA.closest(s, view.other, 1.55);
    if (ca.distance < 48 && ca.time < 1.35) {
      colAvoid = true;
      const ax = AA.axes(s), side = view.target.right >= 0 ? -1 : 1;
      desiredDir = AA.unit(AA.plus(AA.plus(fwd, AA.mul(ax.right, side * 0.62)), { x: 0, y: view.clearance > 450 ? 0.26 : 0.52, z: 0 }));
    }
  }

  // 4. Offensive Pursuit & Precision Laser Gunnery
  const gunRange = GUN_RANGE[s.gun] || 1050;
  const gunInt = (tgt.fresh && range < gunRange + 280) ? computeGunIntercept(s, tgt.pos, tgt.vel, tgt.acc, s.gun) : null;

  if (!evading && !crankLock && !defending && !colAvoid) {
    if (protectLead) {
      const away = AA.mul(dirToTgt, -1);
      desiredDir = AA.unit({ x: away.x, y: view.clearance < 600 ? 0.25 : 0.05, z: away.z });
    } else if (gunInt) {
      desiredDir = AA.unit(AA.sub(gunInt.aimPt, gunInt.muzzleAt));
      if (enemyJet === 'wisp' && !headOn && noseAngle > 0.55 && range < 900 && s.speed > 132 && s.y < cloudCap && view.clearance > 340) {
        desiredDir = AA.unit({ x: desiredDir.x, y: clamp(desiredDir.y + 0.26, 0.05, 0.65), z: desiredDir.z });
      } else if (!headOn && noseAngle > 0.45 && range < 650 && s.speed > enemySpeed + 28 && view.clearance > 360) {
        desiredDir = AA.unit({ x: desiredDir.x, y: clamp(desiredDir.y + 0.24, -0.2, 0.65), z: desiredDir.z });
      }
    } else if (tgt.fresh) {
      const targetAlt = clamp(tgt.pos.y + 200, 650, Math.max(940, cloudCap));
      if (range > 1950) {
        desiredDir = AA.unit(AA.sub({
          x: tgt.pos.x + tgt.vel.x * 0.85,
          y: clamp(tgt.pos.y + clamp(targetAlt - s.y, -180, 260), 450, 3600),
          z: tgt.pos.z + tgt.vel.z * 0.85
        }, s));
      } else {
        const leadT = clamp(range / 680, 0.18, 1.25);
        desiredDir = AA.unit(AA.sub({
          x: tgt.pos.x + tgt.vel.x * leadT,
          y: clamp(tgt.pos.y + tgt.vel.y * leadT, 380, 3800),
          z: tgt.pos.z + tgt.vel.z * leadT
        }, s));
        if (headOn && range < 1950) mergePrep = true;
      }
    } else {
      desiredDir = dirToTgt;
    }
  }

  // 4b. Decoupled Precision Laser Gunnery (fires on ANY confirmed hit regardless of maneuver mode!)
  if (gunInt && view.visible && range < gunRange - 5 && !s.overheat && s.reload === 0 && s.ammo > 0) {
    const aimDist = AA.norm(gunInt.aimVec);
    const cosErr = clamp(AA.dot(fwd, gunInt.aimVec) / Math.max(1, aimDist), -1, 1);
    const missDist = aimDist * Math.sqrt(Math.max(0, 1 - cosErr * cosErr));
    if (s.heat < 87 && missDist < 24) {
      const o = view.other;
      const shotRes = AA.projectile('laser', {
        jet: o.jet, x: o.x, y: o.y, z: o.z,
        vx: o.vx, vy: o.vy, vz: o.vz, yaw: o.yaw, pitch: o.pitch, bank: o.bank
      }, 7);
      if ((shotRes && shotRes.contact && shotRes.contact.part) || rayHitsTargetBody(s, o, tgt.acc, 0.045)) {
        wantFire = true;
      }
    }
  }

  // 5. Missile Selection & High-Pk Launch Discipline
  const select = chooseMissile(view, range, noseAngle, headOn, enemyJet, enemyAng, enemyExtending, untouchedLate);
  if (view.locked && view.visible && !s.flight && (!evading || crankLock)) {
    const m = view.loadout.selected;
    const rearChase = enemyAng > 2.0 && noseAngle < 0.45;
    const bonusR = view.time < enemyFlareLockUntil ? 150 : 0;
    const minOk = m === 'horizon' ? range >= 1530 : range >= 280;
    let maxOk = false;
    if (m === 'horizon') maxOk = range <= 4680;
    else if (m === 'comet') maxOk = headOn ? range <= 2450 + bonusR : rearChase ? range <= 1550 + bonusR : range <= 1300 + bonusR;
    else if (m === 'nova') maxOk = range <= 1680 + bonusR;
    else if (m === 'swift') maxOk = headOn ? range <= 1800 + bonusR : rearChase ? range <= 1450 + bonusR : range <= 1250 + bonusR;
    else maxOk = headOn ? range <= 1850 + bonusR : range <= 1450 + bonusR;

    const enemySlow = enemySpeed < 145 && range <= view.loadout.maxRange * 0.75;
    const forceShot = (latePhase && behindOrClose) || untouchedLate || (enemyExtending && range <= view.loadout.maxRange - 90);
    if (minOk && (maxOk || enemySlow || (forceShot && range <= view.loadout.maxRange - 70)) && noseAngle < 0.36) {
      const losOk = (view.clearance > 480 && view.other.y > 480) ? true : AA.lineOfSight(s, view.other);
      if (losOk !== false) wantMissile = true;
    }
  }

  // 6. Safety Override
  const safe = evaluateSafety(view, desiredDir, env);
  if (safe.urgent) { desiredDir = safe.dir; wantFire = false; }

  // 7. 60Hz Pointer Control + Side-Wall Terrain Fan Blocker
  const turnDemand = AA.angleBetween(fwd, desiredDir) || 0;
  const ptr = dirToPointer(s, desiredDir, view);
  if (view.terrainFan) {
    const fan = view.terrainFan, st = (view.map === 'pillars' || view.map === 'fjord') ? 1.95 : 1.3;
    const lBlk = fan.left.eta !== null && fan.left.eta < st;
    const rBlk = fan.right.eta !== null && fan.right.eta < st;
    if (lBlk && !rBlk && ptr.right < 0.1) ptr.right = Math.max(ptr.right, 0.45);
    else if (rBlk && !lBlk && ptr.right > -0.1) ptr.right = Math.min(ptr.right, -0.45);
    else if (lBlk && rBlk && ptr.up < 0.4) ptr.up = Math.max(ptr.up, 0.55);
  }

  // 8. Exact v8 Energy/Corner-Speed Law + Targeted Anti-Kite Chase
  const corner = env.corner;
  let thrust = 1, flaps = false, boost = false;

  if (safe.urgent) {
    thrust = 1; boost = s.speed < 200 && s.boost > 5; flaps = (boost || s.speed > 146) && s.speed < 185;
  } else if (evading) {
    if (enemyGun === 'stream' && range < 980 && enemyAng < 0.42) {
      // Never airbrake in front of a 90-DPS Stream cannon!
      thrust = 1; boost = s.speed < 172 && s.boost > 8; flaps = (boost || s.speed > 144) && s.speed < 192;
    } else if (range < 1850 && s.speed > 158) {
      thrust = -0.9; flaps = s.speed < 215;
    } else {
      thrust = s.speed > 190 ? 0 : 1; boost = s.speed < 158 && s.boost > 6; flaps = (boost || s.speed > 142) && s.speed < 195;
    }
  } else if (defending || forceHardG || turnDemand > 0.38) {
    if (s.speed > corner + 20) { thrust = -1; flaps = true; }
    else if (s.speed > corner + 6) { thrust = 0.35; flaps = true; }
    else if (s.speed < corner - 10) { thrust = 1; boost = s.boost > 14; flaps = boost && s.speed > 125; }
    else { thrust = 1; boost = (defending || range < 1200) && s.boost > 18; flaps = boost || s.speed > corner + 3; }
  } else if (mergePrep || crankLock) {
    if (s.speed > corner + 18) { thrust = -1; flaps = s.speed < 210; }
    else if (s.speed > corner + 5) { thrust = 0.15; flaps = true; }
    else { thrust = 0.9; flaps = false; }
  } else if (enemyExtending || untouchedLate) {
    thrust = 1; flaps = false; boost = s.boost > (untouchedLate ? 10 : 18) && s.speed < 312;
  } else {
    flaps = false;
    if (range > 1950) {
      thrust = s.speed > 192 ? 0.05 : 1;
      boost = s.speed < 170 && s.boost > 60;
    } else if (range < 550 && closing > 38 && s.speed > 138) {
      thrust = s.speed > 158 ? -0.8 : 0.0;
      flaps = closing > 70 && s.speed > 148 && s.speed < 195;
    } else {
      thrust = 1;
      boost = (s.speed < 135 && s.boost > 15) || (range > 1050 && s.speed < 180 && s.boost > 55);
    }
  }

  let action = { pointer: ptr, thrust, boost, flaps, fire: wantFire, missile: wantMissile, flare: wantFlare };
  if (select) action.select = select;

  // 9. Live AA.predictFlight Crash Guard
  const nearHazard = safe.urgent || view.clearance < 260 || view.obstacleAhead !== null ||
    (view.terrainFan && view.terrainFan.center.eta !== null && view.terrainFan.center.eta < 2.2);
  if (nearHazard && AA.budget().turn >= 31) {
    const sim = AA.predictFlight({ pointer: ptr, thrust, boost, flaps }, 30);
    if (sim && (sim.impactAt !== null || sim.clearance < 35)) {
      if (safe.verticalObs) {
        const side = safe.escapeSide || bestLateralSide(view);
        action = {
          pointer: { right: side, up: 0.45 }, thrust: 1,
          boost: s.speed < 200 && s.boost > 2, flaps: s.speed > 142 && s.speed < 185,
          fire: false, missile: false, flare: wantFlare
        };
      } else {
        action = {
          manual: true, right: clamp(wrap(s.bank) * 3.2 - s.rollVelocity * 0.15, -1, 1),
          up: Math.cos(s.bank) > 0.15 ? 1 : 0, rudder: 0, thrust: 1,
          boost: s.speed < 205 && s.boost > 2, flaps: s.speed > 140 && s.speed < 180 && Math.cos(s.bank) > 0.2,
          fire: false, missile: false, flare: wantFlare
        };
      }
      if (select) action.select = select;
    }
  }

  return action;
}
