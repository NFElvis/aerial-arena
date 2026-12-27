/* @aerial-pilot
id: pilot.h.canglan
callsign: 苍岚
author: H
jet: volt
gun: classic
pack: PPSSLNFF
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
    breakUntil: -1,
    breakSign: 1,
    flareEvadeUntil: -1,
    flareEvadeSign: 1,
    lastFlareAt: -10,
    lastLife: s.life,
    lastHitAt: -10,
    lastEnemy: null,
    prevEnemyV: null,
    enemyOmega: { x: 0, y: 0, z: 0 },
    errIntR: 0,
    errIntU: 0,
    searchSign: 1,
    losCacheT: -10,
    losCacheVal: true,
    cooling: false,
    lastMergeTurnAt: -10,
    lastMergeSign: 1,
    rollCommitSign: 0,
    rollCommitUntil: -1,
    tailThreatTime: 0,
    extendUntil: -1,
    extendCooldownUntil: -1,
    extendSide: 1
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

function relAngles(s, tx, ty, tz) {
  var dx = tx - s.x;
  var dy = ty - s.y;
  var dz = tz - s.z;
  var h = Math.hypot(dx, dz);
  return {
    right: wrap(s.yaw - Math.atan2(-dx, -dz)),
    up: Math.atan2(dy, Math.max(0.01, h)) - s.pitch,
    range: Math.hypot(h, dy)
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
  return 1160;
}

function rotVec(v, kx, ky, kz, th) {
  var c = Math.cos(th), sn = Math.sin(th);
  var d = kx * v.x + ky * v.y + kz * v.z;
  return {
    x: v.x * c + (ky * v.z - kz * v.y) * sn + kx * d * (1 - c),
    y: v.y * c + (kz * v.x - kx * v.z) * sn + ky * d * (1 - c),
    z: v.z * c + (kx * v.y - ky * v.x) * sn + kz * d * (1 - c)
  };
}

function predictCurved(o, wv, t) {
  var w = Math.hypot(wv.x, wv.y, wv.z);
  var v = { x: o.vx, y: o.vy, z: o.vz };
  if (w < 0.025 || t <= 0.002) {
    return { x: o.x + v.x * t, y: clamp(o.y + v.y * t, 140, 4250), z: o.z + v.z * t };
  }
  var inv = 1 / w;
  var kx = wv.x * inv, ky = wv.y * inv, kz = wv.z * inv;
  var n = 4, dt = t / n;
  var x = o.x, y = o.y, z = o.z, cv = v;
  for (var i = 0; i < n; i++) {
    var nv = rotVec(cv, kx, ky, kz, w * dt);
    x += (cv.x + nv.x) * 0.5 * dt;
    y += (cv.y + nv.y) * 0.5 * dt;
    z += (cv.z + nv.z) * 0.5 * dt;
    cv = nv;
  }
  return { x: x, y: clamp(y, 140, 4250), z: z };
}

function solveCurvedLead(s, o, speed, wv, extraSec) {
  var dx = o.x - s.x, dy = o.y - s.y, dz = o.z - s.z;
  var t = clamp(Math.hypot(dx, dy, dz) / speed + extraSec, 0, 1.35);
  var lp = { x: o.x, y: o.y, z: o.z };
  for (var i = 0; i < 3; i++) {
    lp = wv ? predictCurved(o, wv, t) : { x: o.x + o.vx * t, y: clamp(o.y + o.vy * t, 140, 4250), z: o.z + o.vz * t };
    t = clamp(Math.hypot(lp.x - s.x, lp.y - s.y, lp.z - s.z) / speed + extraSec, 0, 1.35);
  }
  lp.t = t;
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

function pickMissile(view, range, closing) {
  var lo = view.loadout;
  if (!lo || !lo.remaining) return null;
  var rem = lo.remaining;
  if (view.self.flight > 0 || lo.pending > 0) return null;
  if (lo.horizonWait === 0 && rem.horizon > 0 && range >= 1560 && range <= 4700) {
    return 'horizon';
  }
  if (range < 1200) {
    if (rem.comet > 0 && closing > 65 && range > 650) return 'comet';
    if (rem.twin > 0 && range > 420) return 'twin';
    if (rem.swift > 0) return 'swift';
    if (rem.nova > 0) return 'nova';
    if (rem.standard > 0) return 'standard';
  }
  if (range < 1900) {
    if (rem.twin > 0 && closing > -25) return 'twin';
    if (rem.comet > 0 && closing > 50) return 'comet';
    if (rem.swift > 0 && range < 1650) return 'swift';
    if (rem.standard > 0 && closing > 35) return 'standard';
    if (rem.swift > 0) return 'swift';
    if (rem.nova > 0) return 'nova';
  }
  if (range < 2950) {
    if (rem.comet > 0 && closing > 70) return 'comet';
    if (rem.twin > 0 && closing > 90) return 'twin';
    if (rem.standard > 0 && closing > 40) return 'standard';
    if (rem.nova > 0 && closing > 70) return 'nova';
  }
  if (rem.standard > 0 && range < 3000) return 'standard';
  if (rem.comet > 0 && range < 3360) return 'comet';
  if (rem.swift > 0 && range < 2150) return 'swift';
  if (rem.twin > 0 && range < 2660) return 'twin';
  if (rem.nova > 0 && range < 2520) return 'nova';
  if (rem.horizon > 0 && lo.horizonWait === 0) return 'horizon';
  return null;
}

function shouldFireMissile(view, range, closing, eAng) {
  if (!view.locked || !view.visible) return false;
  var lo = view.loadout;
  var card = lo.selected;
  var minR = lo.minRange || 0;
  if (range < minR + 40 || range > lo.maxRange - 30) return false;
  if (card === 'horizon') return true;
  if (card === 'swift') return range < 1950 || closing > -20;
  if (range < 1250) return true;
  if (closing > 65 && range < 2450) return true;
  if (eAng < 0.36 && range < 1950) return true;
  if (card === 'twin' && range < 2150 && closing > -35) return true;
  if (card === 'comet' && range < 2200 && closing > 30) return true;
  if (range > 2350 && closing < 30) return false;
  return true;
}

function checkLos(view, o) {
  var t = view.time;
  if (t - st.losCacheT < 0.3) return st.losCacheVal;
  var b = AA.budget();
  if (!b || b.remaining < 240 || b.turn < 6) return true;
  var s = view.self;
  var res = AA.lineOfSight({ x: s.x, y: s.y, z: s.z }, { x: o.x, y: o.y, z: o.z });
  st.losCacheT = t;
  st.losCacheVal = res === null ? true : !!res;
  return st.losCacheVal;
}

function flareTrigger(card, incomingTime, incomingRange, flares, closing, eThreat) {
  if (incomingTime === null || flares <= 0) return false;
  // 严格匹配 inbound.ts 各弹种真实 echo hold 持续时间 (horizon:0.40s, swift:0.50s, twin:0.53s, standard:0.60s, comet:0.65s, nova:0.70s)
  // incomingTime 已计入相对速度与导弹增速，仅保留约 0.08s 决策周期余量，杜绝早放过期！
  var win = 0.50;
  if (card === 'horizon') win = 0.42;
  else if (card === 'swift') win = 0.46;
  else if (card === 'twin') win = 0.50;
  else if (card === 'standard') win = 0.52;
  else if (card === 'comet') win = 0.56;
  else if (card === 'nova') win = 0.60;
  if (closing > 160) win += 0.06;
  if (incomingRange !== null && incomingRange < 240) return true;
  if (incomingTime > win || incomingTime < 0.05) return false;
  if (flares === 1 && card === 'swift' && incomingTime > 0.36 && !eThreat && closing < 120) {
    return false;
  }
  return true;
}

function keepBankSign(s, fallback) {
  if (Math.abs(s.bank) > 0.18) return s.bank < 0 ? 1 : -1;
  return fallback;
}

function bankToPull(s, t, tx, ty, tz, useFlaps) {
  var body = AA.worldToBody(poseOf(s), { x: tx - s.x, y: ty - s.y, z: tz - s.z });
  var fwd = -body.z;
  var offAng = Math.acos(clamp(fwd / Math.max(0.01, Math.hypot(body.x, body.y, fwd)), -1, 1));
  var rollErr = Math.atan2(body.x, body.y);
  var sideErr = Math.atan2(body.x, Math.max(0.01, Math.hypot(body.y, fwd)));

  if (Math.abs(rollErr) > 2.35 && body.y < 0) {
    if (t > st.rollCommitUntil) {
      st.rollCommitSign = Math.abs(s.rollVelocity) > 0.3 ? (s.rollVelocity > 0 ? 1 : -1) : (rollErr >= 0 ? 1 : -1);
      st.rollCommitUntil = t + 0.55;
    }
    rollErr = st.rollCommitSign * Math.abs(rollErr);
  } else if (t > st.rollCommitUntil) {
    st.rollCommitSign = 0;
  }

  var rollCmd = clamp(rollErr * 3.1 - s.rollVelocity * 0.28, -1, 1);
  var align = Math.cos(rollErr);
  var pitchCmd = 0;
  if (align > 0.0) {
    pitchCmd = clamp(offAng * 3.1 * Math.max(0.45, align) - s.pitchVelocity * 0.12, 0.35, 1);
  } else if (offAng < 0.7 && align < -0.65) {
    pitchCmd = -0.22;
  } else {
    pitchCmd = clamp(offAng * 1.2, 0.42, 0.80);
  }
  var rudderCmd = clamp(sideErr * 2.5 - s.yawVelocity * 0.15, -1, 1);

  var maxAlpha = s.speed < 134 ? 0.195 : (s.speed < 148 ? 0.240 : 0.264);
  if (s.alpha > maxAlpha - 0.025 && pitchCmd > 0) {
    pitchCmd = Math.min(pitchCmd, clamp((maxAlpha - s.alpha) / 0.055, -0.05, 1));
  }
  if (s.alpha < -0.20 && pitchCmd < 0) {
    pitchCmd = Math.max(pitchCmd, -0.05);
  }

  var thrust = s.speed > 235 ? 0.2 : 1;
  var boost = s.speed < 142 && s.boost > 12;
  var flaps = useFlaps && s.speed >= 140 && s.speed <= 192 && offAng > 0.42;

  return {
    manual: true,
    right: rollCmd,
    up: pitchCmd,
    rudder: rudderCmd,
    thrust: thrust,
    boost: boost,
    flaps: flaps
  };
}

function scanSideTerrain(s, sideAngle) {
  var yaw = s.yaw + sideAngle;
  var dx = -Math.sin(yaw);
  var dz = -Math.cos(yaw);
  var d1 = Math.max(320, s.speed * 1.8);
  var t1 = AA.terrain(s.x + dx * d1, s.z + dz * d1);
  var d2 = Math.max(640, s.speed * 3.1);
  var t2 = AA.terrain(s.x + dx * d2, s.z + dz * d2);
  var h1 = t1 ? (t1.surface || t1.ground || 0) : 0;
  var h2 = t2 ? (t2.surface || t2.ground || 0) : 0;
  return Math.max(h1, h2);
}

function safeTerrain(view, desiredRight, desiredUp) {
  var s = view.self;
  var fan = view.terrainFan;
  var obs = view.obstacleAhead;
  var clr = view.clearance;
  var ahead = view.terrainAhead;
  var down = Math.max(0, -s.vy);

  var baseMargin = s.map === 'pillars' ? 310 : (s.map === 'city' ? 265 : (s.map === 'caldera' || s.map === 'fjord' ? 260 : 215));
  var spdExtra = Math.max(0, s.speed - 195) * 1.15;
  var diveMargin = baseMargin + down * 1.3 + (down * down) / 105 + spdExtra;
  var bankPenalty = Math.abs(Math.sin(s.bank * 0.5)) * (down > 12 ? 105 : 35);
  var effMargin = diveMargin + bankPenalty;
  // 计入前方迅速抬升的斜坡/火山/雪脊高度，防止改平后撞上斜坡！
  var aheadH = Math.max(ahead || 0, (fan && fan.center ? fan.center.near : 0) || 0);
  var effClr = Math.min(clr, s.y - aheadH);

  var diveDanger = effClr < effMargin || (s.pitch < -0.52 && effClr < baseMargin + 300) || (down > 95 && effClr < 880);
  var fwdDanger = ahead > s.y - 125 || obs !== null;
  var fanDanger = false;
  var steer = 0;
  var climb = 0;

  if (fan) {
    var cEta = fan.center.eta;
    var lEta = fan.left.eta;
    var rEta = fan.right.eta;
    var cNear = fan.center.near;
    var cCrest = fan.center.crest;
    if ((cEta !== null && cEta < 3.4) || cNear > s.y - 105 || (cCrest > s.y - 25 && s.y < 1600)) {
      fanDanger = true;
      var lScore = (lEta === null ? 10 : lEta) - Math.max(0, fan.left.crest - s.y) * 0.012 - Math.max(0, fan.left.near - s.y) * 0.024;
      var rScore = (rEta === null ? 10 : rEta) - Math.max(0, fan.right.crest - s.y) * 0.012 - Math.max(0, fan.right.near - s.y) * 0.024;
      if (Math.abs(lScore - rScore) > 0.25) {
        steer = lScore > rScore ? -1 : 1;
      } else {
        steer = desiredRight >= 0 ? 0.9 : -0.9;
      }
      var targetAlt = Math.max(cNear, cCrest) + 260;
      climb = clamp((targetAlt - s.y) / 220, 0.55, 1.0);
    }
  }

  if (obs !== null || (fwdDanger && s.map !== 'coast')) {
    var bdT = AA.budget();
    if (bdT && bdT.turn >= 8 && bdT.calls >= 4 && bdT.remaining >= 220) {
      var lH = scanSideTerrain(s, 0.55);
      var rH = scanSideTerrain(s, -0.55);
      if (Math.abs(lH - rH) > 20) {
        steer = lH < rH ? -1 : 1;
      }
      var maxSide = Math.min(lH, rH);
      if (obs !== null && obs.seconds < 1.9) {
        return {
          active: true,
          pureClimb: maxSide > s.y + 120 && clr < 480,
          urgentBrake: s.speed > 210,
          right: maxSide > s.y + 120 ? 0 : steer,
          up: 1.0
        };
      }
    } else if (obs !== null) {
      steer = (fan && fan.left.crest !== fan.right.crest) ? (fan.left.crest < fan.right.crest ? -1 : 1) : (s.bank > 0 ? -1 : 1);
    }
  }

  if (diveDanger) {
    return { active: true, pureClimb: true, urgentBrake: s.speed > 215, right: 0, up: 1.0 };
  }
  if (obs !== null) {
    return { active: true, pureClimb: false, urgentBrake: s.speed > 225, right: steer, up: Math.max(0.88, climb) };
  }
  if (fanDanger || fwdDanger) {
    return { active: true, pureClimb: false, urgentBrake: s.speed > 235, right: clamp(steer, -1, 1), up: Math.max(0.72, climb) };
  }
  if (s.y > 3950) {
    return { active: true, pureClimb: false, urgentBrake: false, right: clamp(desiredRight, -0.6, 0.6), up: -0.35 };
  }
  return { active: false, pureClimb: false, urgentBrake: false, right: desiredRight, up: desiredUp };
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
      var pLen = Math.hypot(pv.vx, pv.vy, pv.vz);
      var cLen = Math.hypot(o.vx, o.vy, o.vz);
      var denom = Math.max(100, pLen * cLen * dtV);
      var wx = clamp((pv.vy * o.vz - pv.vz * o.vy) / denom, -0.78, 0.78);
      var wy = clamp((pv.vz * o.vx - pv.vx * o.vz) / denom, -0.78, 0.78);
      var wz = clamp((pv.vx * o.vy - pv.vy * o.vx) / denom, -0.78, 0.78);
      st.enemyOmega.x = st.enemyOmega.x * 0.50 + wx * 0.50;
      st.enemyOmega.y = st.enemyOmega.y * 0.50 + wy * 0.50;
      st.enemyOmega.z = st.enemyOmega.z * 0.50 + wz * 0.50;
    } else {
      st.enemyOmega.x *= 0.4; st.enemyOmega.y *= 0.4; st.enemyOmega.z *= 0.4;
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
    st.errIntR *= 0.5; st.errIntU *= 0.5;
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
    st.errIntR *= 0.5; st.errIntU *= 0.5;
  } else {
    st.prevEnemyV = null;
    st.errIntR *= 0.5; st.errIntU *= 0.5;
  }

  var myGun = s.gun;
  var myGunSpd = bulletSpeed(myGun);
  var myGunRng = gunRange(myGun);

  var mode = 'pointer';
  var pRight = 0, pUp = 0, rudder = 0;
  var thrust = 1, boost = false, flaps = false;
  var fire = false, missile = false, flare = false, reload = false, pod = false;
  var select = null;

  var angs = vis ? calcAngles(s, o, range) : { myAng: PI, eAng: PI };
  var eGunRng = vis ? gunRange(o.gun) : 1000;
  var enemyBehindAiming = vis && angs.myAng > 0.72 && angs.eAng < 0.38 && range < eGunRng + 240;

  // 统计被敌机持续咬尾时间
  if (vis && angs.myAng > 1.0 && angs.eAng < 0.52 && range < 1100) {
    st.tailThreatTime = Math.min(5, st.tailThreatTime + 0.1);
  } else {
    st.tailThreatTime = Math.max(0, st.tailThreatTime - 0.15);
  }

  // 赛况博弈（常规末段分差与加时窗口）
  var rnd = view.round;
  var oppLife = o && o.life !== undefined ? o.life : 100;
  var lateSafeLead = rnd && rnd.phase === 'regular' && rnd.remaining < 24 && s.life > oppLife + 14;
  var lateNeedHit = rnd && rnd.phase === 'regular' && rnd.remaining < 32 && ((rnd.close && !rnd.mine && !rnd.theirs) || (s.life === 100 && oppLife === 100));

  // 真·1G Boom & Zoom 脱离：仅在燃料充足 (>=45) 且非冷却期时进入！
  var canExtend = vis &&
    !lateNeedHit &&
    t >= st.extendCooldownUntil &&
    t >= st.extendUntil &&
    s.boost >= 45 &&
    s.speed >= 150 &&
    range < 1150 &&
    view.edge > 2300 &&
    (st.tailThreatTime >= 0.4 || (t - st.lastHitAt < 0.35 && angs.myAng > 0.92) || (lateSafeLead && angs.eAng < 0.55)) &&
    (o.jet !== 'volt' || s.speed > o.speed - 5);

  if (canExtend) {
    st.extendUntil = t + 3.4;
    st.extendSide = keepBankSign(s, Math.random() < 0.5 ? 1 : -1);
  }

  var inExtend = t < st.extendUntil;
  if (inExtend) {
    if (!vis || lateNeedHit || range >= 1450 || s.boost < 12 || view.edge < 1850 || (angs.eAng > 0.92 && range > 1050 && !lateSafeLead)) {
      inExtend = false;
      st.extendUntil = -1;
      st.extendCooldownUntil = t + 2.8;
    }
  }

  if (myGun === 'stream' || myGun === 'laser') {
    if (s.heat >= 91) st.cooling = true;
    else if (s.heat <= 73) st.cooling = false;
  } else {
    st.cooling = false;
  }

  var safeForManual = view.clearance > 620 &&
    (s.vy > -35 || view.clearance > 960) &&
    s.y < 3820 &&
    view.obstacleAhead === null &&
    (!view.terrainFan || view.terrainFan.center.eta === null || view.terrainFan.center.eta > 3.9);

  // ---------- 主决策 ----------
  if (inExtend) {
    // 纯粹 1G 低阻加速甩脱 + 轻微 S 型偏摆；放诱饵后 0.45s 内加大斜切甩开幽灵轨！
    var awayYaw = Math.atan2(-(s.x - o.x), -(s.z - o.z));
    var yawDiff = wrap(s.yaw - awayYaw);
    var flareKick = (t - st.lastFlareAt < 0.45) ? (st.extendSide * 0.48) : 0;
    var weave = Math.sin(t * 2.8) * (o.gun === 'laser' ? 0.24 : 0.14);
    var safeDive = view.clearance > 1150 && (!view.terrainFan || view.terrainFan.center.eta === null);
    mode = 'pointer';
    pRight = clamp(yawDiff + st.extendSide * 0.16 + weave + flareKick, -0.78, 0.78);
    pUp = safeDive ? clamp(-0.14 - s.pitch, -0.32, 0.18) : clamp(0.22 - s.pitch, -0.10, 0.52);
    thrust = 1;
    boost = true;
    flaps = false;
    st.errIntR = 0; st.errIntU = 0;
  } else if (targetPos) {
    var lp = solveCurvedLead(s, targetPos, myGunSpd, vis ? st.enemyOmega : null, 0.05);
    var rel = relAngles(s, lp.x, lp.y, lp.z);
    var sf = fwdVec(s);
    var tx = lp.x - s.x, ty = lp.y - s.y, tz = lp.z - s.z;
    var td = Math.max(1, Math.hypot(tx, ty, tz));
    var ang3D = Math.acos(clamp((sf.x * tx + sf.y * ty + sf.z * tz) / td, -1, 1));

    if (enemyBehindAiming && safeForManual) {
      var btpDef = bankToPull(s, t, o.x, o.y, o.z, true);
      mode = 'manual';
      pRight = btpDef.right; pUp = btpDef.up; rudder = btpDef.rudder;
      thrust = btpDef.thrust; boost = btpDef.boost; flaps = btpDef.flaps;
      st.errIntR *= 0.5; st.errIntU *= 0.5;
    } else if (ang3D > 0.50 && safeForManual) {
      var btp = bankToPull(s, t, lp.x, lp.y, lp.z, range < 1500);
      mode = 'manual';
      pRight = btp.right; pUp = btp.up; rudder = btp.rudder;
      thrust = btp.thrust; boost = btp.boost; flaps = btp.flaps;
      st.errIntR *= 0.5; st.errIntU *= 0.5;
    } else if (ang3D > 0.52 && !safeForManual) {
      mode = 'stick';
      pRight = keepBankSign(s, rel.right >= 0 ? 1 : -1);
      pUp = clamp(rel.up * 0.6 + (view.clearance < 550 ? 0.50 : 0.44), 0.20, 0.72);
      thrust = 1;
      boost = s.speed < 142 && s.boost > 12;
      flaps = s.speed >= 140 && s.speed <= 190 && range < 1400;
      st.errIntR *= 0.5; st.errIntU *= 0.5;
    } else {
      mode = 'pointer';
      if (vis && Math.abs(rel.right) < 0.35 && Math.abs(rel.up) < 0.35) {
        st.errIntR = clamp(st.errIntR * 0.85 + rel.right * 0.52, -0.20, 0.20);
        st.errIntU = clamp(st.errIntU * 0.85 + rel.up * 0.52, -0.20, 0.20);
      } else {
        st.errIntR *= 0.5; st.errIntU *= 0.5;
      }
      pRight = clamp(rel.right * 1.55 + st.errIntR, -1, 1);
      pUp = clamp(rel.up * 1.55 + st.errIntU, -1, 1);

      if (range > 1800) {
        if (s.y < 1450) pUp = clamp(pUp + 0.10, -0.3, 0.55);
        thrust = s.speed > 235 ? -0.05 : 1;
        boost = s.speed < 195 && s.boost > 40;
      } else if (range < 480 && vis && closing > 30 && s.speed > 170) {
        thrust = -0.35;
        flaps = s.speed <= 190;
      } else if (range > 950 && vis && closing < -15 && s.boost > 16) {
        boost = true;
      } else if (s.speed < 142 && s.boost > 12) {
        boost = true;
      }
    }

    // 防撞机（不反向打断已有大坡度！）
    if (vis && range < 780 && closing > 120) {
      var cls = AA.closest(s, o, 2.2);
      if ((cls && cls.distance < 48 && cls.time < 2.0) || range < 240) {
        if (t - st.lastMergeTurnAt > 1.5) {
          st.lastMergeSign = keepBankSign(s, rel.right >= 0 ? -1 : 1);
          st.lastMergeTurnAt = t;
        }
        mode = 'stick';
        pRight = st.lastMergeSign;
        pUp = view.clearance < 720 ? 0.68 : 0.42;
        thrust = s.speed > 205 ? -0.25 : 1;
        boost = false;
        flaps = s.speed >= 140 && s.speed <= 192;
        st.errIntR *= 0.5; st.errIntU *= 0.5;
      }
    }

    // 导弹切换与发射
    if (vis) {
      var nextSel = pickMissile(view, range, closing);
      if (nextSel && nextSel !== view.loadout.selected) select = nextSel;
      if (shouldFireMissile(view, range, closing, angs.eAng) && checkLos(view, o)) {
        missile = true;
      }
    }

    // 主武器 + 双岚齐射
    if (vis) {
      var fThresh = clamp(21 / Math.max(120, range), 0.020, 0.072);
      var heatOk = !st.cooling && s.overheat === 0;
      if (heatOk && s.reload === 0 && range < myGunRng - 10 && ang3D < fThresh) {
        fire = true;
      }
      if (myGun === 'stream' && s.overheat === 0 && s.reload === 0 && s.heat < 55 &&
          range < myGunRng + 15 && ang3D < fThresh * 1.45 && (s.spinUp || 0) < 12) {
        fire = true;
      }
      if (myGun === 'laser' && s.overheat === 0 && s.reload === 0 && s.heat < 97 &&
          (s.focusHits || 0) >= 3 && range < 845 && ang3D < fThresh * 1.3) {
        fire = true;
      }
      if (view.loadout.pod && s.spareAmmo > 0 && s.spareReload === 0 && range < 885) {
        var angPod = ang3D;
        if (myGunSpd !== 1560) {
          var lpPod = solveCurvedLead(s, targetPos, 1560, st.enemyOmega, 0.05);
          var px = lpPod.x - s.x, py = lpPod.y - s.y, pz = lpPod.z - s.z;
          angPod = Math.acos(clamp((sf.x * px + sf.y * py + sf.z * pz) / Math.max(1, Math.hypot(px, py, pz)), -1, 1));
        }
        if (angPod < clamp(20 / Math.max(120, range), 0.022, 0.070)) {
          pod = true;
          if (!fire && s.cd === 0) fire = true;
        }
      }
      if (s.reload === 0 && myGun !== 'laser' && s.ammo <= 18 && (range > 1180 || ang3D > 0.42)) {
        reload = true;
      } else if (s.reload === 0 && myGun === 'laser' && s.ammo <= 2 && range > 1250) {
        reload = true;
      }
    } else if (s.reload === 0 && s.ammo < 14 && myGun !== 'laser') {
      reload = true;
    }
  } else {
    var cDiff = wrap(s.yaw - Math.atan2(s.x, s.z));
    pRight = Math.hypot(s.x, s.z) > 2200 ? clamp(cDiff, -0.85, 0.85) : 0.55 * st.searchSign;
    pUp = clamp((1500 - s.y) / 600, -0.25, 0.48);
    if (s.speed < 195 && s.boost > 50) boost = true;
  }

  // 非 extend 时才执行咬尾急转防御
  if (!inExtend && vis && enemyBehindAiming && !safeForManual) {
    if (t >= st.breakUntil) {
      st.breakSign = keepBankSign(s, Math.random() < 0.5 ? 1 : -1);
      st.breakUntil = t + 2.1;
    }
    mode = 'stick';
    pRight = st.breakSign * 1.0;
    pUp = view.clearance < 720 ? 0.65 : (s.y > 3200 ? -0.30 : 0.50);
    thrust = 1;
    boost = s.speed < 145 && s.boost > 12;
    flaps = s.speed >= 142 && s.speed <= 190;
    st.errIntR *= 0.5; st.errIntU *= 0.5;
  }

  // 来弹防御（extend 中允许释放诱饵，仅在无诱饵且极度贴脸 < 0.45s 时打断机动！）
  if (view.incoming) {
    var it = view.incomingTime;
    var icard = view.incomingType;
    var irng = view.incomingRange;
    if (flareTrigger(icard, it, irng, s.flares, closing, enemyBehindAiming) && s.flareCD === 0) {
      flare = true;
      st.lastFlareAt = t;
      if (!inExtend) {
        st.flareEvadeUntil = t + 1.05;
        st.flareEvadeSign = keepBankSign(s, vis && relAngles(s, o.x, o.y, o.z).right < 0 ? -1 : 1);
      }
    } else if (!inExtend && it !== null && it < 0.90 && t >= st.flareEvadeUntil) {
      if (t >= st.breakUntil) {
        st.breakSign = keepBankSign(s, 1);
        st.breakUntil = t + 1.4;
      }
      mode = 'stick';
      pRight = st.breakSign * 1.0;
      pUp = view.clearance < 750 ? 0.68 : (s.y > 3200 ? -0.30 : 0.52);
      thrust = 1;
      boost = it < 0.50 && s.boost > 10 && s.speed < 200;
      flaps = s.speed >= 142 && s.speed <= 190;
      st.errIntR *= 0.5; st.errIntU *= 0.5;
    } else if (inExtend && it !== null && it < 0.45 && (s.flares === 0 || s.flareCD > 0)) {
      // extend 中没诱饵且弹贴脸了，临时急拉一下
      inExtend = false;
      st.extendUntil = -1;
      st.extendCooldownUntil = t + 2.0;
      mode = 'stick';
      pRight = keepBankSign(s, 1);
      pUp = view.clearance < 750 ? 0.68 : 0.52;
      thrust = 1;
      boost = false;
      flaps = s.speed >= 142 && s.speed <= 195;
    }
  }

  if (!inExtend && t < st.flareEvadeUntil) {
    var el = t - st.lastFlareAt;
    if (vis && range < 1200 && enemyBehindAiming && safeForManual) {
      var btpF = bankToPull(s, t, o.x, o.y, o.z, true);
      mode = 'manual';
      pRight = btpF.right; pUp = btpF.up; rudder = btpF.rudder;
      thrust = 1;
      boost = el < 0.25 && s.boost > 10 && s.speed < 195;
      flaps = btpF.flaps;
    } else {
      mode = 'stick';
      pRight = st.flareEvadeSign * 1.0;
      pUp = view.clearance < 750 ? 0.72 : (s.y > 3250 ? -0.35 : 0.50);
      thrust = 1;
      boost = el < 0.25 && s.boost > 10 && s.speed < 205;
      flaps = s.speed >= 142 && s.speed <= 190;
    }
    st.errIntR *= 0.5; st.errIntU *= 0.5;
  }

  // 边界与失速保护
  if (view.edge < 1350) {
    mode = 'pointer';
    pRight = clamp(wrap(s.yaw - Math.atan2(s.x, s.z)), -0.95, 0.95);
    pUp = clamp((1500 - s.y) / 500, -0.25, 0.52);
    flaps = false;
    st.extendUntil = -1;
    st.errIntR = 0; st.errIntU = 0;
  }

  if (s.stalled || s.speed < 124) {
    mode = 'pointer';
    pUp = clamp((view.clearance < 600 ? 0.35 : -0.14) - s.pitch, -0.35, 0.55);
    thrust = 1;
    boost = s.boost > 4;
    flaps = false;
    st.errIntR = 0; st.errIntU = 0;
  }

  // 地形安全最高优先级
  var terr = safeTerrain(view, pRight, pUp);
  if (terr.active) {
    if (terr.pureClimb && Math.abs(s.bank) > 1.65) {
      // 倒飞时严禁直接拉正 G 扎地，先用 manual 最速滚转翻正！
      mode = 'manual';
      pRight = clamp((s.bank > 0 ? 1 : -1) * 1.0, -1, 1);
      pUp = -0.1;
      rudder = 0;
    } else {
      mode = 'stick';
      pRight = terr.right;
      pUp = terr.up;
    }
    thrust = terr.urgentBrake ? -1 : 1;
    if (terr.pureClimb || view.clearance < 380) {
      boost = !terr.urgentBrake && s.speed < 175 && s.boost > 0;
      flaps = s.speed >= 115 && s.speed <= 215;
      fire = false;
    }
    st.errIntR = 0; st.errIntU = 0;
  }

  if (view.clearance < 600 || (s.vy < -28 && view.clearance < 850) || view.obstacleAhead !== null || (view.terrainFan && view.terrainFan.center.eta !== null && view.terrainFan.center.eta < 3.0)) {
    var bd = AA.budget();
    if (bd && bd.turn >= 21 && bd.calls >= 1 && bd.remaining >= 240) {
      var probeAct = mode === 'manual'
        ? { manual: true, right: clamp(pRight, -1, 1), up: clamp(pUp, -1, 1), rudder: clamp(rudder, -1, 1), thrust: thrust, boost: boost, flaps: flaps }
        : (mode === 'stick'
          ? { right: clamp(pRight, -1, 1), up: clamp(pUp, -1, 1), thrust: thrust, boost: boost, flaps: flaps }
          : { pointer: { right: clamp(pRight, -1, 1), up: clamp(pUp, -1, 1) }, thrust: thrust, boost: boost, flaps: flaps });
      var pred = AA.predictFlight(probeAct, 20);
      if (pred && pred.impactAt !== null) {
        mode = 'stick';
        pRight = 0;
        pUp = 1.0;
        thrust = s.speed > 210 ? -1 : 1;
        boost = s.speed < 165 && s.boost > 0;
        flaps = s.speed >= 110 && s.speed <= 215;
        fire = false;
      }
    }
  }

  var act = {
    thrust: clamp(thrust, -1, 1),
    boost: !!boost,
    flaps: !!flaps,
    fire: !!fire,
    missile: !!missile,
    flare: !!flare,
    reload: !!reload,
    pod: !!pod
  };
  if (select !== null) act.select = select;

  if (mode === 'manual') {
    act.manual = true;
    act.right = clamp(pRight, -1, 1);
    act.up = clamp(pUp, -1, 1);
    act.rudder = clamp(rudder, -1, 1);
  } else if (mode === 'stick') {
    act.right = clamp(pRight, -1, 1);
    act.up = clamp(pUp, -1, 1);
  } else {
    act.pointer = {
      right: clamp(pRight, -1, 1),
      up: clamp(pUp, -1, 1)
    };
  }
  return act;
}
