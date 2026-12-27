/* @aerial-pilot
id: pilot.h.canglan
callsign: 苍岚
author: H
jet: wisp
gun: stream
pack: PPSSNNFF
first: swift
engine: 0.35.5
rules: arena-1v1-r7
*/
'use strict';

var PI = Math.PI;
var TWO_PI = PI * 2;
var st = null;

function initState(s) {
  return {
    lastLife: s.life,
    lastHitAt: -10,
    lastFlareAt: -10,
    flareEvadeUntil: -1,
    flareEvadeSign: 1,
    flareEvadeType: null,
    lastEnemy: null,
    prevEnemyV: null,
    enemyAcc: { x: 0, y: 0, z: 0 },
    searchSign: 1,
    losCacheT: -10,
    losCacheVal: true,
    cooling: false,
    rollCommitSign: 0,
    rollCommitUntil: -1,
    lastMergeSign: 1,
    lastMergeUntil: -1,
    stallRecoverUntil: -1,
    lastTurnSign: 1,
    evadeSign: 1,
    evadeUntil: -1
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function wrap(a) {
  while (a > PI) a -= TWO_PI;
  while (a < -PI) a += TWO_PI;
  return a;
}

function poseOf(a) {
  return { yaw: a.yaw, pitch: a.pitch, bank: a.bank, spin: 0 };
}

function fwdVec(a) {
  var cp = Math.cos(a.pitch);
  return {
    x: -Math.sin(a.yaw) * cp,
    y: Math.sin(a.pitch),
    z: -Math.cos(a.yaw) * cp
  };
}

function bulletSpeed(gun) {
  if (gun === 'laser') return 10800;
  if (gun === 'heavy') return 1140;
  return 1560;
}

function gunRange(gun) {
  if (gun === 'stream') return 860;
  if (gun === 'heavy') return 1390;
  if (gun === 'laser') return 1050;
  if (gun === 'pod') return 900;
  return 1160;
}

function jetBand(jet) {
  if (jet === 'wisp') return { min: 118, tgt: 164, hi: 192, flapLo: 116, flapHi: 218, boostLo: 145 };
  if (jet === 'raven') return { min: 132, tgt: 176, hi: 205, flapLo: 128, flapHi: 218, boostLo: 158 };
  if (jet === 'volt') return { min: 138, tgt: 180, hi: 218, flapLo: 132, flapHi: 218, boostLo: 164 };
  if (jet === 'orca') return { min: 126, tgt: 170, hi: 202, flapLo: 122, flapHi: 218, boostLo: 150 };
  return { min: 130, tgt: 174, hi: 205, flapLo: 126, flapHi: 218, boostLo: 154 };
}

function predictAcc(o, acc, t) {
  var ax = acc ? acc.x : 0, ay = acc ? acc.y : 0, az = acc ? acc.z : 0;
  // 适度衰减加速度外推，近距离极准、远距离不发散
  var damp = t <= 0.35 ? 0.90 : clamp(0.90 - (t - 0.35) * 0.6, 0.35, 0.90);
  var halfT2 = 0.5 * t * t * damp;
  return {
    x: o.x + o.vx * t + ax * halfT2,
    y: clamp(o.y + o.vy * t + ay * halfT2, 120, 4250),
    z: o.z + o.vz * t + az * halfT2
  };
}

function solveLead(ox, oy, oz, o, speed, acc, extraSec) {
  var dx = o.x - ox, dy = o.y - oy, dz = o.z - oz;
  var t = clamp(Math.hypot(dx, dy, dz) / speed + extraSec, 0, 1.15);
  var lp = { x: o.x, y: o.y, z: o.z };
  for (var i = 0; i < 4; i++) {
    lp = predictAcc(o, acc, t);
    t = clamp(Math.hypot(lp.x - ox, lp.y - oy, lp.z - oz) / speed + extraSec, 0, 1.15);
  }
  lp.t = t;
  lp.dist = Math.hypot(lp.x - ox, lp.y - oy, lp.z - oz);
  return lp;
}

function calcAngles(s, o, dist) {
  var sf = fwdVec(s);
  var dx = o.x - s.x, dy = o.y - s.y, dz = o.z - s.z;
  var inv = 1 / Math.max(1, dist);
  var ux = dx * inv, uy = dy * inv, uz = dz * inv;
  var myAng = Math.acos(clamp(sf.x * ux + sf.y * uy + sf.z * uz, -1, 1));
  var ef = fwdVec(o);
  var eAng = Math.acos(clamp(-(ef.x * ux + ef.y * uy + ef.z * uz), -1, 1));
  return { myAng: myAng, eAng: eAng };
}

function safeAlphaPitch(s, pitchCmd) {
  // aero.ts critical = 16 deg = 0.2793 rad; 解除失速 = 12 deg = 0.2094 rad
  var crit = 0.2793;
  var tgtAlpha = s.stalled ? 0.175 : (s.speed < 120 ? 0.228 : 0.262);
  var predAlpha = s.alpha + s.pitchVelocity * 0.068;
  if (pitchCmd > 0 && predAlpha > tgtAlpha - 0.012) {
    var cap = clamp((tgtAlpha - predAlpha) * 14.5, s.stalled ? -0.35 : -0.10, 1.0);
    if (s.alpha > crit - 0.010) cap = Math.min(cap, -0.14);
    return Math.min(pitchCmd, cap);
  }
  if (pitchCmd < 0 && s.alpha < -0.215) {
    return Math.max(pitchCmd, -0.06);
  }
  return pitchCmd;
}

function airDensity(h) {
  var t = 288.15 - 0.0065 * Math.max(0, Math.min(h, 11000));
  return Math.pow(t / 288.15, 4.25588);
}

function jetLoadParams(jet) {
  if (jet === 'wisp') return { wl: 6670 / 35, baseG: 8.85, fade: 0.255, pitch: 1.11, extra: 0 };
  if (jet === 'raven') return { wl: 8770 / 39.5, baseG: 10.55, fade: 0.305, pitch: 1.16, extra: 0.48 };
  if (jet === 'volt') return { wl: 10820 / 46, baseG: 9.65, fade: 0.159, pitch: 1.015, extra: 1.84 };
  if (jet === 'orca') return { wl: 13230 / 62, baseG: 9.10, fade: 0.131, pitch: 1.01, extra: 0 };
  return { wl: 9000 / 40, baseG: 9.30, fade: 0.170, pitch: 1.00, extra: 0 };
}

function smooth01(x) {
  var f = clamp(x, 0, 1);
  return f * f * (3 - 2 * f);
}

function estEnvelope(s) {
  var jp = jetLoadParams(s.jet);
  var sprint = jp.extra * smooth01((s.speed - 201) / 129);
  var flapLift = s.flapPosition * (1 - 0.64 * s.wing);
  var struct = (1 - 0.32 * s.wing) * (1 - 0.22 * s.tail) * (1 - 0.28 * s.hull);
  var limit = (jp.baseG + 0.8 * (jp.pitch - 1) + sprint + 1.15 * flapLift) * (1 - jp.fade * s.sustained) * struct;
  var neg = -3.75 * (1 - 0.12 * s.sustained) * struct;
  var wl = jp.wl / Math.max(0.5, 1 - 0.31 * s.wing);
  return { limit: Math.max(2.0, limit), neg: Math.min(-1.2, neg), wl: wl, flapLift: flapLift, pitch: jp.pitch };
}

// 100% 机身三轴逆动力学精确制导（彻底消除 10Hz bang-bang 震荡与航向静稳定抵消！）
function steerBodyToPoint(s, t, tx, ty, tz, targetVel, fineTrack, origin) {
  var pose = poseOf(s);
  var ox = origin ? origin.x : s.x;
  var oy = origin ? origin.y : s.y;
  var oz = origin ? origin.z : s.z;
  var dx = tx - ox, dy = ty - oy, dz = tz - oz;
  var dSq = Math.max(1, dx * dx + dy * dy + dz * dz);
  var b = AA.worldToBody(pose, { x: dx, y: dy, z: dz });
  var fwd = -b.z;
  var dist = Math.max(0.01, Math.hypot(b.x, b.y, fwd));
  var offAng = Math.acos(clamp(fwd / dist, -1, 1));
  var errP = Math.atan2(b.y, Math.max(0.01, Math.hypot(b.x, fwd)));
  var errY = Math.atan2(b.x, Math.max(0.01, Math.hypot(b.y, fwd)));

  // 视线角速率前馈 (LOS rate = (r x v_rel) / |r|^2 转到机身坐标)
  var wbx = 0, wby = 0;
  if (targetVel && offAng < 0.85) {
    var vx = targetVel.vx - s.vx, vy = targetVel.vy - s.vy, vz = targetVel.vz - s.vz;
    var wx = (dy * vz - dz * vy) / dSq;
    var wy = (dz * vx - dx * vz) / dSq;
    var wz = (dx * vy - dy * vx) / dSq;
    var wb = AA.worldToBody(pose, { x: wx, y: wy, z: wz });
    wbx = clamp(wb.x, -0.75, 0.75);   // +pitchVelocity
    wby = clamp(-wb.y, -0.75, 0.75);  // +yawVelocity
  }

  var env = estEnvelope(s);
  var g0 = 9.80665;
  var v = Math.max(55, s.speed);
  var pressure = 0.6125 * airDensity(s.y) * v * v / env.wl;
  var cosPath = Math.hypot(s.vx, s.vz) / Math.max(1, s.speed);
  var upright = Math.cos(s.bank);
  var base = cosPath * upright;
  var gravityBody = AA.worldToBody(pose, { x: 0, y: -g0, z: 0 });
  var liftSlope = 4.85 + 0.6 * env.flapLift;
  var liftZero = 0.12 + 0.12 * env.flapLift;
  var authP = clamp(pressure / 37, 0.15, 1.0) * (1 - 0.23 * s.tail);
  var authY = clamp(pressure / 37, 0.15, 1.0) * (1 - 0.25 * s.tail);

  var solveUpForPitchRate = function (pDes) {
    var along = (s.normalG * g0 + gravityBody.y) / v;
    var reqInc = s.alpha + (pDes / authP - along - s.rollVelocity * Math.sin(s.beta) * Math.cos(s.alpha)) / (6.7 * env.pitch);
    reqInc = clamp(reqInc, -0.22, 0.262);
    var gCmd = (liftZero + liftSlope * reqInc) * pressure / g0;
    if (gCmd >= base) return clamp((gCmd - base) / Math.max(0.8, env.limit - base), -1, 1);
    return clamp((gCmd - base) / Math.max(0.8, base - env.neg), -1, 1);
  };

  var solveRudderForYawRate = function (yDes) {
    var across = (-1.9 * Math.sin(s.beta) * pressure + gravityBody.x) / v;
    var reqRud = (yDes / authY - across - s.rollVelocity * Math.sin(s.alpha) - 6.2 * s.beta) / 0.48;
    return clamp(reqRud, -1, 1);
  };

  var bankKey = 0, up = 0, rudder = 0;

  if (fineTrack && offAng < 0.20) {
    var pDes = clamp(errP * 3.4 + wbx * 0.92, -0.60, 0.80);
    var yDes = clamp(errY * 3.6 + wby * 0.92, -0.46, 0.46);
    up = solveUpForPitchRate(pDes);
    rudder = solveRudderForYawRate(yDes);

    // 侧偏明显或方向舵快饱和时，主动滚转借用强力俯仰轴跟枪！
    if ((offAng > 0.025 && Math.abs(b.x) > Math.max(2.5, Math.abs(b.y) * 0.6)) || Math.abs(rudder) > 0.72) {
      var bankWant = Math.atan2(b.x, Math.max(Math.abs(b.y) * 0.45, 0.055 * dist));
      bankKey = clamp(bankWant * 2.0 - s.rollVelocity * 0.32, -0.95, 0.95);
    } else {
      bankKey = clamp(-s.rollVelocity * 0.38, -0.35, 0.35);
    }
  } else {
    var rollErr = Math.atan2(b.x, b.y);
    // 仅在近似平飞且目标仅微微偏下时才负推，大坡度时一律滚转对齐正拉！
    var preferNeg = b.y < 0 && offAng < 0.22 && Math.abs(s.bank) < 0.65 && Math.abs(b.x) < -b.y * 0.8;
    if (preferNeg) {
      bankKey = clamp(Math.atan2(b.x, -b.y) * 1.6 - s.rollVelocity * 0.32, -0.8, 0.8);
      up = solveUpForPitchRate(clamp(errP * 3.2 + wbx * 0.7, -0.55, 0.05));
      rudder = solveRudderForYawRate(clamp(errY * 3.4 + wby * 0.7, -0.45, 0.45));
    } else {
      if (Math.abs(rollErr) > 1.85 && b.y < 0) {
        if (t > st.rollCommitUntil) {
          st.rollCommitSign = Math.abs(s.rollVelocity) > 0.20 ? (s.rollVelocity > 0 ? 1 : -1) : (rollErr >= 0 ? 1 : -1);
          st.rollCommitUntil = t + 0.70;
        }
        rollErr = st.rollCommitSign * Math.abs(rollErr);
      } else if (t > st.rollCommitUntil) {
        st.rollCommitSign = 0;
      }

      bankKey = clamp(rollErr * 3.5 - s.rollVelocity * 0.24, -1, 1);
      var align = Math.cos(rollErr);
      if (offAng > 0.60 && align > 0.08) {
        up = 1.0;
      } else if (align > 0.18) {
        var pWant = clamp(offAng * 4.4 * Math.max(0.65, align) + wbx * 0.55, 0.35, 1.0);
        up = (offAng > 0.42 && align > 0.38) ? 1.0 : solveUpForPitchRate(pWant);
      } else if (align > -0.22) {
        up = solveUpForPitchRate(clamp(offAng * 1.4, 0.08, 0.45));
      } else {
        up = solveUpForPitchRate(0.0);
      }
      rudder = solveRudderForYawRate(clamp(errY * 3.5 + wby * 0.45, -0.46, 0.46));
    }
  }

  up = safeAlphaPitch(s, up);
  return { bankKey: bankKey, up: up, rudder: rudder, offAng: offAng, errP: errP, errY: errY, b: b };
}

function steerWorldDir(s, dirX, dirY, dirZ, fine) {
  return steerBodyToPoint(s, 0, s.x + dirX * 1000, s.y + dirY * 1000, s.z + dirZ * 1000, null, fine);
}

function pickMissile(view, range, closing) {
  var lo = view.loadout;
  if (!lo || !lo.remaining) return null;
  var rem = lo.remaining;
  if (view.self.flight > 0 || lo.pending > 0) return null;
  if (view.self.followUp && rem.swift > 0 && range < 2100 && closing > -35) return 'swift';
  if (range < 1850 && rem.nova > 0 && closing > 75) return 'nova';
  if (range < 1450 && rem.swift > 0) return 'swift';
  if (range < 1550 && rem.nova > 0) return 'nova';
  if (range < 2250 && rem.twin > 0 && closing > -10) return 'twin';
  if (range < 2120 && rem.swift > 0 && closing > -15) return 'swift';
  if (range < 3250 && rem.comet > 0 && closing > 60) return 'comet';
  if (range < 2950 && rem.standard > 0 && closing > 30) return 'standard';
  if (lo.horizonWait === 0 && rem.horizon > 0 && range >= 1580 && range <= 4650 && closing > 60) return 'horizon';
  if (rem.swift > 0 && range < 2150) return 'swift';
  if (rem.nova > 0 && range < 2450) return 'nova';
  if (rem.twin > 0 && range < 2600) return 'twin';
  if (rem.standard > 0 && range < 2950) return 'standard';
  if (rem.comet > 0 && range < 3300) return 'comet';
  if (lo.horizonWait === 0 && rem.horizon > 0 && range >= 1560 && range <= 4700) return 'horizon';
  return null;
}

function shouldFireMissile(view, range, closing, eAng) {
  if (!view.locked || !view.visible) return false;
  var lo = view.loadout;
  var card = lo.selected;
  var minR = lo.minRange || 0;
  var maxR = lo.maxRange || 0;
  if (range < minR + 45 || range > maxR - 40) return false;
  if (card === 'horizon') return closing > 40 && range < 4200;
  if (card === 'swift') {
    if (range < 1800) return true;
    return closing > 20 && range < 2120;
  }
  if (card === 'nova') {
    if (range < 1450) return true;
    return closing > 50 && range < 2280;
  }
  if (card === 'twin') return range < 2300 && closing > -25;
  if (card === 'comet') return range < 2500 && closing > 40;
  if (range < 1450) return true;
  if (closing > 50 && range < 2450) return true;
  if (eAng < 0.45 && range < 2000) return true;
  return false;
}

function checkLos(view, o) {
  var t = view.time;
  if (t - st.losCacheT < 0.25) return st.losCacheVal;
  var b = AA.budget();
  if (!b || b.remaining < 240 || b.turn < 6) return true;
  var s = view.self;
  var res = AA.lineOfSight({ x: s.x, y: s.y, z: s.z }, { x: o.x, y: o.y, z: o.z });
  st.losCacheT = t;
  st.losCacheVal = res === null ? true : !!res;
  return st.losCacheVal;
}

function flareTrigger(card, incomingTime, incomingRange, flares, closing) {
  if (incomingTime === null || flares <= 0) return false;
  var win = 0.50;
  if (card === 'horizon') win = 0.42;
  else if (card === 'swift') win = 0.48;
  else if (card === 'twin') win = 0.45;
  else if (card === 'standard') win = 0.52;
  else if (card === 'comet') win = 0.56;
  else if (card === 'nova') win = 0.62;
  if (closing > 150) win += 0.08;
  if (incomingRange !== null && incomingRange < 280) return true;
  if (incomingTime > win || incomingTime < 0.02) return false;
  return true;
}

function scanSideTerrain(s, sideAngle) {
  var yaw = s.yaw + sideAngle;
  var dx = -Math.sin(yaw);
  var dz = -Math.cos(yaw);
  var d1 = Math.max(300, s.speed * 1.7);
  var t1 = AA.terrain(s.x + dx * d1, s.z + dz * d1);
  var d2 = Math.max(620, s.speed * 3.0);
  var t2 = AA.terrain(s.x + dx * d2, s.z + dz * d2);
  var h1 = t1 ? (t1.surface || t1.ground || 0) : 0;
  var h2 = t2 ? (t2.surface || t2.ground || 0) : 0;
  return Math.max(h1, h2);
}

function safeTerrain(view) {
  var s = view.self;
  var fan = view.terrainFan;
  var obs = view.obstacleAhead;
  var clr = view.clearance;
  var ahead = view.terrainAhead;
  var down = Math.max(0, -s.vy);

  // 非 coast 地图保持稳健山墙/建筑余量；coast 仅在真正下冲或极低空介入，避免对头翻肚皮
  var isPillars = s.map === 'pillars';
  var baseMargin = isPillars ? 360 : (s.map === 'city' ? 270 : (s.map === 'caldera' || s.map === 'fjord' ? 255 : (s.map === 'canyon' ? 230 : 120)));
  var spdExtra = Math.max(0, s.speed - 195) * 1.0;
  var diveMargin = baseMargin + down * 1.4 + (down * down) / 90 + spdExtra;
  var bankPenalty = (down > 8 || s.pitch < -0.08 || isPillars) ? Math.abs(Math.sin(s.bank * 0.5)) * (isPillars ? 115 : 85) : 0;
  var effMargin = diveMargin + bankPenalty;
  var aheadH = Math.max(ahead || 0, (fan && fan.center ? fan.center.near : 0) || 0);
  var effClr = Math.min(clr, s.y - aheadH);

  var diveDanger = (down > 4 && effClr < effMargin) || clr < (s.map === 'coast' ? 90 : (isPillars ? 260 : 185)) || (s.pitch < -0.50 && effClr < baseMargin + 280) || (down > 85 && effClr < 820);
  var fwdDanger = (ahead > s.y - (s.map === 'coast' ? 75 : (isPillars ? 210 : 135))) || obs !== null;
  var fanDanger = false;
  var steerYawOffset = 0;
  var climbPitch = 0.55;

  if (fan) {
    var cEta = fan.center.eta;
    var lEta = fan.left.eta;
    var rEta = fan.right.eta;
    var cNear = fan.center.near;
    var cCrest = fan.center.crest;
    if ((cEta !== null && cEta < (s.map === 'coast' ? 2.4 : (isPillars ? 3.8 : 3.2))) || cNear > s.y - (s.map === 'coast' ? 65 : (isPillars ? 185 : 115)) || (cCrest > s.y - 25 && s.y < 1650 && s.map !== 'coast')) {
      fanDanger = true;
      var lScore = (lEta === null ? 10 : lEta) - Math.max(0, fan.left.crest - s.y) * 0.012 - Math.max(0, fan.left.near - s.y) * 0.024;
      var rScore = (rEta === null ? 10 : rEta) - Math.max(0, fan.right.crest - s.y) * 0.012 - Math.max(0, fan.right.near - s.y) * 0.024;
      if (Math.abs(lScore - rScore) > 0.25) {
        steerYawOffset = lScore > rScore ? 0.85 : -0.85;
      } else {
        steerYawOffset = s.bank > 0 ? 0.75 : -0.75;
      }
      var targetAlt = Math.max(cNear, cCrest) + 270;
      climbPitch = clamp((targetAlt - s.y) / 350, 0.38, 0.95);
    }
  }

  if (obs !== null || (fwdDanger && s.map !== 'coast')) {
    var bdT = AA.budget();
    if (bdT && bdT.turn >= 8 && bdT.calls >= 4 && bdT.remaining >= 220) {
      var lH = scanSideTerrain(s, 0.58);
      var rH = scanSideTerrain(s, -0.58);
      if (Math.abs(lH - rH) > 20) {
        steerYawOffset = lH < rH ? 0.95 : -0.95;
      }
      var minSide = Math.min(lH, rH);
      if (obs !== null && obs.seconds < 2.0) {
        return {
          active: true,
          pureClimb: minSide > s.y + 120 && clr < 460,
          urgentBrake: s.speed > 205,
          yawOff: minSide > s.y + 120 ? 0 : steerYawOffset,
          pitchGoal: 0.95
        };
      }
    } else if (obs !== null) {
      steerYawOffset = (fan && fan.left.crest !== fan.right.crest) ? (fan.left.crest < fan.right.crest ? 0.9 : -0.9) : (s.bank > 0 ? 0.9 : -0.9);
    }
  }

  if (diveDanger) {
    return { active: true, pureClimb: true, urgentBrake: s.speed > 210, yawOff: 0, pitchGoal: 0.85 };
  }
  if (obs !== null) {
    return { active: true, pureClimb: false, urgentBrake: s.speed > 215, yawOff: steerYawOffset, pitchGoal: Math.max(0.65, climbPitch) };
  }
  if (fanDanger || fwdDanger) {
    return { active: true, pureClimb: false, urgentBrake: s.speed > 225, yawOff: steerYawOffset, pitchGoal: climbPitch };
  }
  if (s.y > 3950) {
    return { active: true, pureClimb: false, urgentBrake: false, yawOff: 0, pitchGoal: -0.35 };
  }
  return { active: false };
}

function pilot(view) {
  var s = view.self;
  var t = view.time;
  if (!st || t < 0.05) {
    st = initState(s);
  }

  if (s.life < st.lastLife - 0.5) {
    st.lastHitAt = t;
  }
  st.lastLife = s.life;

  var o = view.other;
  var vis = view.visible && o && o.x !== null;
  var ls = view.lastSeen;
  var targetPos = null;
  var range = view.target.range;
  var closing = 0;

  if (vis) {
    if (st.prevEnemyV && st.lastEnemy && t - st.lastEnemy.t > 0.05 && t - st.lastEnemy.t < 0.25) {
      var dtV = t - st.lastEnemy.t;
      var pv = st.prevEnemyV;
      var ax = clamp((o.vx - pv.vx) / dtV, -95, 95);
      var ay = clamp((o.vy - pv.vy) / dtV, -95, 95);
      var az = clamp((o.vz - pv.vz) / dtV, -95, 95);
      st.enemyAcc.x = st.enemyAcc.x * 0.35 + ax * 0.65;
      st.enemyAcc.y = st.enemyAcc.y * 0.35 + ay * 0.65;
      st.enemyAcc.z = st.enemyAcc.z * 0.35 + az * 0.65;
    } else {
      st.enemyAcc.x *= 0.2; st.enemyAcc.y *= 0.2; st.enemyAcc.z *= 0.2;
    }
    st.prevEnemyV = { vx: o.vx, vy: o.vy, vz: o.vz };
    st.lastEnemy = { x: o.x, y: o.y, z: o.z, vx: o.vx, vy: o.vy, vz: o.vz, t: t };
    targetPos = o;
    var dx = o.x - s.x, dy = o.y - s.y, dz = o.z - s.z;
    range = Math.hypot(dx, dy, dz);
    closing = -(dx * (o.vx - s.vx) + dy * (o.vy - s.vy) + dz * (o.vz - s.vz)) / Math.max(1, range);
  } else if (ls && ls.x !== null) {
    var dt = clamp(ls.age, 0, 2.5);
    targetPos = {
      x: ls.x + ls.vx * dt,
      y: clamp(ls.y + ls.vy * dt, 340, 4050),
      z: ls.z + ls.vz * dt,
      vx: ls.vx, vy: ls.vy, vz: ls.vz
    };
    range = Math.hypot(targetPos.x - s.x, targetPos.y - s.y, targetPos.z - s.z);
    st.prevEnemyV = null;
    st.enemyAcc.x = 0; st.enemyAcc.y = 0; st.enemyAcc.z = 0;
  } else if (st.lastEnemy && t - st.lastEnemy.t < 7) {
    var dt2 = clamp(t - st.lastEnemy.t, 0, 4);
    targetPos = {
      x: st.lastEnemy.x + st.lastEnemy.vx * dt2,
      y: clamp(st.lastEnemy.y + st.lastEnemy.vy * dt2, 460, 3750),
      z: st.lastEnemy.z + st.lastEnemy.vz * dt2,
      vx: st.lastEnemy.vx, vy: st.lastEnemy.vy, vz: st.lastEnemy.vz
    };
    range = Math.hypot(targetPos.x - s.x, targetPos.y - s.y, targetPos.z - s.z);
    st.prevEnemyV = null;
    st.enemyAcc.x = 0; st.enemyAcc.y = 0; st.enemyAcc.z = 0;
  } else {
    st.prevEnemyV = null;
    st.enemyAcc.x = 0; st.enemyAcc.y = 0; st.enemyAcc.z = 0;
  }

  var myGun = s.gun;
  var myGunSpd = bulletSpeed(myGun);
  var myGunRng = gunRange(myGun);
  var band = jetBand(s.jet);

  var bankKey = 0, up = 0, rudder = 0;
  var thrust = 1, boost = false, flaps = false;
  var fire = false, missile = false, flare = false, reload = false;
  var select = null;
  var pod = view.loadout.pod ? true : null;

  var angs = vis ? calcAngles(s, o, range) : { myAng: PI, eAng: PI };
  var oppLife = o && o.life !== undefined ? o.life : 100;

  // stream 智能热度控制
  var heatLimit = oppLife <= 34 ? 99 : 95;
  if (myGun === 'stream') {
    if (s.overheat > 0) st.cooling = true;
    else if (s.heat >= heatLimit) st.cooling = true;
    else if (s.heat <= (oppLife <= 34 ? 88 : 83)) st.cooling = false;
  } else if (myGun === 'laser') {
    if (s.heat >= 92) st.cooling = true;
    else if (s.heat <= 74) st.cooling = false;
  } else {
    st.cooling = false;
  }

  // 炮口世界坐标偏移补偿
  var mzOffset = AA.bodyToWorld(poseOf(s), { x: -1.13, y: 0.02, z: -3.1 });
  var mx = s.x + mzOffset.x, my = s.y + mzOffset.y, mz = s.z + mzOffset.z;
  var ang3D = PI;
  var lpDist = range;

  if (targetPos) {
    var lp = solveLead(mx, my, mz, targetPos, myGunSpd, vis ? st.enemyAcc : null, 0.015);
    var sf = fwdVec(s);
    var ldx = lp.x - mx, ldy = lp.y - my, ldz = lp.z - mz;
    lpDist = lp.dist;
    ang3D = Math.acos(clamp((sf.x * ldx + sf.y * ldy + sf.z * ldz) / Math.max(1, lpDist), -1, 1));

    // 大偏角回头直接指向目标实位；开局远距低空先柔和垫高至安全高度，永不贴海/贴山进交会！
    var aimX = ang3D > 0.65 ? targetPos.x : lp.x;
    var aimY = ang3D > 0.65 ? targetPos.y : lp.y;
    var aimZ = ang3D > 0.65 ? targetPos.z : lp.z;
    if (s.map === 'pillars' && range > 1400 && s.y < 1180) {
      aimY = Math.max(aimY, s.y + (1220 - s.y) * 0.55);
    } else if (range > 1750 && view.clearance < 480) {
      aimY = Math.max(aimY, s.y + (520 - view.clearance) * 1.15);
    } else if (range > 1650 && s.y < 760) {
      aimY = Math.max(aimY, s.y + (760 - s.y) * 0.45);
    }
    var fine = vis && ang3D < 0.20 && lpDist < 1400;
    var steer = steerBodyToPoint(s, t, aimX, aimY, aimZ, vis ? targetPos : null, fine, ang3D < 0.35 ? { x: mx, y: my, z: mz } : null);
    bankKey = steer.bankKey;
    up = steer.up;
    rudder = steer.rudder;

    // 能量与速度控制：交会回头时狠刹车+襟翼切最小内圈，扫完或尾追时全速压进 200-400m 必杀圈！
    if (range > 1800) {
      thrust = s.speed > 218 ? 0.0 : 1;
      boost = s.speed < 185 && s.boost > 35;
      flaps = false;
    } else if (ang3D > 0.68 && range < 1050) {
      if (s.speed > band.min + 8) {
        thrust = -1;
        boost = false;
      } else if (s.speed < band.min - 4) {
        thrust = 1;
        boost = s.boost > 4;
      } else {
        thrust = 0.25;
        boost = false;
      }
      flaps = s.speed >= band.flapLo && s.speed <= band.flapHi;
    } else if (ang3D > 0.30 && range < 1200) {
      thrust = s.speed > band.hi + 6 ? -0.4 : 1;
      boost = s.speed < band.boostLo && s.boost > 14;
      flaps = s.speed >= band.flapLo + 8 && s.speed <= band.hi + 8 && ang3D > 0.36;
    } else {
      if (vis && range < 280 && closing > 25 && s.speed > 170) {
        thrust = -0.8;
        flaps = s.speed <= 200;
      } else if (vis && range > 380 && ang3D < 0.25 && s.boost > 12 && closing < 60) {
        thrust = 1;
        boost = true;
      } else if (s.speed < band.boostLo && s.boost > 12) {
        thrust = 1;
        boost = true;
      } else {
        thrust = 1;
      }
      flaps = false;
    }

    // 精确防撞机（兼顾不放跑对头击杀窗口与减少相撞扣分）
    if (vis && range < 440 && closing > 120) {
      var cls = AA.closest(s, o, 1.1);
      if (cls && cls.distance < 27 && cls.time < 0.85) {
        if (t > st.lastMergeUntil) {
          st.lastMergeSign = (s.bank >= 0 ? -1 : 1);
          st.lastMergeUntil = t + 0.55;
        }
        bankKey = clamp(st.lastMergeSign * 0.7 - s.rollVelocity * 0.25, -1, 1);
        up = safeAlphaPitch(s, 0.85);
        rudder = st.lastMergeSign * 0.35;
        flaps = s.speed >= band.flapLo && s.speed <= band.flapHi;
      }
    }

    // 导弹发射
    if (vis) {
      var nextSel = pickMissile(view, range, closing);
      if (nextSel && nextSel !== view.loadout.selected) select = nextSel;
      if (shouldFireMissile(view, range, closing, angs.eAng) && checkLos(view, o)) {
        missile = true;
      }
    }

    // 主炮与双岚开火（收紧阈值减少空枪过热，确保命中的黄金窗口满火力倾泻！）
    if (vis) {
      var baseRad = myGun === 'stream' ? 10.5 : (myGun === 'laser' ? 9.5 : 13.0);
      var fThresh = clamp(baseRad / Math.max(120, lpDist), 0.015, 0.088);
      var heatOk = !st.cooling && s.overheat === 0;
      var inEffRange = lpDist < myGunRng - 10;

      if (heatOk && s.reload === 0 && inEffRange && ang3D < fThresh) {
        fire = true;
      }
      // stream 提前预热起转
      if (myGun === 'stream' && s.overheat === 0 && s.reload === 0 && s.heat < 42 &&
          lpDist < myGunRng + 50 && ang3D < fThresh * 1.45 && (s.spinUp || 0) < 12) {
        fire = true;
      }
      if (myGun === 'laser' && s.overheat === 0 && s.reload === 0 && s.heat < 97 &&
          (s.focusHits || 0) >= 3 && lpDist < 845 && ang3D < fThresh * 1.25) {
        fire = true;
      }
      // 双岚吊舱：仅在高置信度窗口联动释放，避免浪费 12 轮齐射
      if (view.loadout.pod && s.spareAmmo > 0 && s.spareReload === 0) {
        if (lpDist < 880 && ang3D < clamp(11.0 / Math.max(120, lpDist), 0.016, 0.085)) {
          pod = true;
          if (!fire && (s.reload > 0 || s.overheat > 0 || st.cooling)) fire = true;
        } else {
          pod = false;
        }
      }
      // 安全时机主动换弹
      if (s.reload === 0 && myGun !== 'laser') {
        var needReload = (myGun === 'stream' && s.ammo <= 28) || (myGun !== 'stream' && s.ammo <= 18);
        if (needReload && (range > 1050 || ang3D > 0.55)) reload = true;
      } else if (s.reload === 0 && myGun === 'laser' && s.ammo <= 2 && range > 1250) {
        reload = true;
      }
    } else if (s.reload === 0 && s.ammo < 32 && myGun !== 'laser') {
      reload = true;
    }
  } else {
    var cx = -s.x, cz = -s.z;
    var cd = Math.hypot(cx, cz);
    if (cd > 2200) {
      var sr = steerWorldDir(s, cx / cd, clamp((1250 - s.y) / 900, -0.35, 0.45), cz / cd, false);
      bankKey = sr.bankKey; up = sr.up; rudder = sr.rudder;
    } else {
      bankKey = clamp((st.searchSign * 0.85 - s.bank) * 2.0 - s.rollVelocity * 0.3, -1, 1);
      up = safeAlphaPitch(s, clamp((1250 - s.y) / 400, 0.0, 0.6));
      rudder = 0;
    }
    if (s.speed < 175 && s.boost > 45) boost = true;
  }

  // 来弹防御：绝不翻肚皮送命！对头决战窗口（<1200m 且我方正瞄准敌机）放完诱饵仅靠温和偏移/稳枪对拼！
  var headOnGunFight = vis && range < 1250 && ang3D < 0.42 && closing > 60;
  if (view.incoming) {
    var it = view.incomingTime;
    var icard = view.incomingType;
    var irng = view.incomingRange;
    if (flareTrigger(icard, it, irng, s.flares, closing) && s.flareCD === 0) {
      flare = true;
      st.lastFlareAt = t;
      st.flareEvadeType = icard;
      // 只有远离对头决战或来弹是 nova 近炸且偏离瞄准线时，才主动拉偏！
      if (!headOnGunFight || (icard === 'nova' && !fire && range > 850)) {
        st.flareEvadeUntil = t + (icard === 'nova' ? 0.55 : 0.35);
        st.flareEvadeSign = s.bank >= 0 ? -1 : 1;
      }
    } else if (it !== null && it < 0.65 && (s.flares === 0 || s.flareCD > 0) && !headOnGunFight && (!fire || lpDist > 700)) {
      if (t > st.evadeUntil) {
        st.evadeSign = s.bank >= 0 ? -1 : 1;
        st.evadeUntil = t + 0.50;
      }
      var eBankGoal = view.clearance < 420 ? st.evadeSign * 0.55 : st.evadeSign * 0.95;
      bankKey = clamp((eBankGoal - s.bank) * 2.5 - s.rollVelocity * 0.30, -1, 1);
      up = safeAlphaPitch(s, 0.85);
      rudder = st.evadeSign * 0.30;
      boost = it < 0.40 && s.boost > 8 && s.speed < 195;
      flaps = s.speed >= band.flapLo && s.speed <= band.flapHi;
    }
  }

  if (t < st.flareEvadeUntil && !headOnGunFight) {
    var isNova = st.flareEvadeType === 'nova';
    if (isNova || !fire || lpDist > 720) {
      // 严格限制规避坡度 <= 0.68 rad（低空 <= 0.50），绝不滚成倒飞触发防撞地死循环！
      var maxEvBank = view.clearance < 450 ? 0.48 : (isNova ? 0.82 : 0.65);
      var targetBank = st.flareEvadeSign * maxEvBank;
      bankKey = clamp((targetBank - s.bank) * 2.6 - s.rollVelocity * 0.30, -1, 1);
      up = safeAlphaPitch(s, view.clearance < 450 ? 0.65 : 0.85);
      rudder = st.flareEvadeSign * (isNova ? 0.55 : 0.25);
      if (t - st.lastFlareAt < 0.20 && s.boost > 10 && s.speed < 190) boost = true;
      flaps = s.speed >= band.flapLo && s.speed <= band.flapHi;
    }
  }

  // 空域边界保护（仍使用 bodyAxes，避免 handoff 惩罚！）
  if (view.edge < 1300) {
    var rLen = Math.max(1, Math.hypot(s.x, s.z));
    var bSteer = steerWorldDir(s, -s.x / rLen, clamp((1300 - s.y) / 900, -0.35, 0.45), -s.z / rLen, false);
    bankKey = bSteer.bankKey; up = bSteer.up; rudder = bSteer.rudder;
    flaps = false;
    thrust = 1;
  }

  // 主动失速/低速改出
  if (s.stalled || s.speed < 108) {
    st.stallRecoverUntil = t + 0.35;
  }
  if (t < st.stallRecoverUntil && (s.stalled || s.speed < 124)) {
    bankKey = clamp(-s.bank * 2.0 - s.rollVelocity * 0.25, -1, 1);
    up = view.clearance < 500 ? 0.08 : -0.32;
    rudder = 0;
    thrust = 1;
    boost = s.boost > 4;
    flaps = false;
  }

  // 地形安全最高优先级（bodyAxes）
  var terr = safeTerrain(view);
  if (terr.active) {
    if (terr.pureClimb && Math.abs(s.bank) > 1.45) {
      bankKey = clamp((s.bank > 0 ? 1 : -1) * 1.0, -1, 1);
      up = -0.05;
      rudder = 0;
    } else {
      var gy = s.yaw + (terr.yawOff || 0);
      var tSteer = steerWorldDir(s, -Math.sin(gy), Math.sin(terr.pitchGoal), -Math.cos(gy), false);
      bankKey = tSteer.bankKey;
      up = safeAlphaPitch(s, Math.max(tSteer.up, terr.pureClimb ? 0.9 : 0.65));
      rudder = tSteer.rudder * 0.5;
    }
    thrust = terr.urgentBrake ? -1 : 1;
    if (terr.pureClimb || view.clearance < 360) {
      boost = !terr.urgentBrake && s.speed < 165 && s.boost > 0;
      flaps = s.speed >= 115 && s.speed <= 215;
      fire = false;
    }
  }

  // AA 物理预演防撞地/撞楼/撞石峰
  if (view.clearance < (s.map === 'pillars' ? 880 : 600) || (s.vy < -28 && view.clearance < 860) || view.obstacleAhead !== null || (view.terrainFan && view.terrainFan.center.eta !== null && view.terrainFan.center.eta < (s.map === 'pillars' ? 3.8 : 3.0))) {
    var bd = AA.budget();
    var pTicks = s.map === 'pillars' ? 28 : 22;
    if (bd && bd.turn >= pTicks + 1 && bd.calls >= 1 && bd.remaining >= 240) {
      var probe = { bodyAxes: true, bankKey: clamp(bankKey, -1, 1), up: clamp(up, -1, 1), rudder: clamp(rudder, -1, 1), thrust: clamp(thrust, -1, 1), boost: !!boost, flaps: !!flaps };
      var pred = AA.predictFlight(probe, pTicks);
      if (pred && pred.impactAt !== null) {
        if (Math.abs(s.bank) > 1.45) {
          bankKey = (s.bank > 0 ? 1 : -1) * 1.0;
          up = -0.05;
          rudder = 0;
        } else {
          bankKey = clamp(-s.bank * 3.0 - s.rollVelocity * 0.3, -1, 1);
          up = safeAlphaPitch(s, 1.0);
          rudder = 0;
        }
        thrust = s.speed > 205 ? -1 : 1;
        boost = s.speed < 165 && s.boost > 0;
        flaps = s.speed >= 110 && s.speed <= 215;
        fire = false;
      }
    }
  }

  var act = {
    bodyAxes: true,
    bankKey: clamp(bankKey, -1, 1),
    up: clamp(up, -1, 1),
    rudder: clamp(rudder, -1, 1),
    thrust: clamp(thrust, -1, 1),
    boost: !!boost,
    flaps: !!flaps,
    fire: !!fire,
    missile: !!missile,
    flare: !!flare,
    reload: !!reload
  };
  if (pod !== null) act.pod = !!pod;
  if (select !== null) act.select = select;
  return act;
}
