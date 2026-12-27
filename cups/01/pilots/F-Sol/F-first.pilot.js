/* @aerial-pilot
id: jiuxiao.yuheng
callsign: 玉衡
author: 参赛席
jet: volt
gun: heavy
pack: LNNSSMFF
first: horizon
engine: 0.35.5
rules: arena-1v1-r7
*/

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const unit = x => clamp(x, -1, 1);
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
let previous = null;
let ax = 0, ay = 0, az = 0;
let searchHeading = 0;
let evadeUntil = 0, evadeHeading = 0, evadePitch = 0;
let separationUntil = 0, separationHeading = 0, separationPitch = 0;
let launchThreat = false, turnSide = 0;
let mergeSince = -1, mergeSide = 0;
let estimatedMissile = null, priorSelf = null, priorEnemy = null;
let threatRange = null, previousFlare = false;
let breakBank = 0, reconsiderAt = 0, projectedMiss = 0;
let ownTrack = null, ox = 0, oy = 0, oz = 0;

const missileCards = {
  standard: [16, 29, .0117, 36, 1],
  swift: [14, 16, .014, 30, 1.24],
  horizon: [22, 52, .0098, 24, .65],
  nova: [12, 27, .009, 42, .75],
  twin: [15, 26, .0113, 32, .89],
  comet: [18, 43, .0108, 39, .69]
};

function smooth(x) {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
}

function chase(m, x, y, z, self) {
  const card = m.card;
  const age = ++m.age;
  if (self && !m.lured) {
    m.lured = true;
    m.decoy = {x, y, z, vx: self.vx, vy: self.vy, vz: self.vz, age: 0};
  }
  let grip = 1;
  if (m.decoy) {
    const d = m.decoy;
    const k = d.age++;
    const fade = smooth((k - card[3] + 7) / 15);
    const drift = k / 60 * (.76 - .49 * smooth(k / 36));
    const fx = d.x + d.vx * drift, fy = d.y + d.vy * drift, fz = d.z + d.vz * drift;
    if ((fx - m.x) * m.dx + (fy - m.y) * m.dy + (fz - m.z) * m.dz > 0) {
      x = fx + (x - fx) * fade;
      y = fy + (y - fy) * fade;
      z = fz + (z - fz) * fade;
    }
    grip = .05 + .95 * fade;
    if (fade >= 1) m.decoy = null;
  }
  const gx = x - m.x, gy = y - m.y, gz = z - m.z;
  const ns = Math.max(.001, Math.hypot(gx, gy, gz));
  const dx = gx / ns, dy = gy / ns, dz = gz / ns;
  const sine = Math.hypot(dx - m.dx, dy - m.dy, dz - m.dz);
  const dash = m.lured ? 0 : card[4] * (1 - smooth((age - 29) / 31));
  const fade = m.kind === 'horizon' ? .26 : .43;
  const arc = card[2] * smooth((age - 8) / 12) * grip * (1 + .6 * dash - fade * smooth((age - 55) / 40));
  const k = Math.min(1, arc / Math.max(.000001, sine));
  m.dx += (dx - m.dx) * k;
  m.dy += (dy - m.dy) * k;
  m.dz += (dz - m.dz) * k;
  const factor = (m.initial + (card[0] - m.initial) * smooth((age - 5) / card[1])) / Math.hypot(m.dx, m.dy, m.dz);
  m.x += m.dx * factor;
  m.y += m.dy * factor;
  m.z += m.dz * factor;
}

function updateMissile(v) {
  const s = v.self;
  const kind = v.incomingType;
  if (!kind || !missileCards[kind]) {
    priorSelf = s;
    priorEnemy = v.visible ? v.other : null;
    threatRange = null;
    estimatedMissile = null;
    return;
  }
  const range = v.incomingRange;
  if (!estimatedMissile || kind !== estimatedMissile.kind || (v.incomingCount === 1 && range > threatRange + 140)) {
    const source = v.visible ? v.other : priorEnemy;
    if (!source || range === null || Math.abs(AA.distance(source, s) - range) > 420) {
      estimatedMissile = null;
    } else {
      const d = AA.forward({yaw: source.yaw, pitch: source.pitch, bank: source.bank});
      estimatedMissile = {x: source.x, y: source.y, z: source.z, dx: d.x, dy: d.y, dz: d.z,
        kind, card: missileCards[kind], initial: source.speed / 60 + .69, age: 2, lured: false, decoy: null};
    }
    reconsiderAt = 0;
  } else if (priorSelf) {
    for (let i = 1; i <= 6; i++) {
      const k = i / 6;
      chase(estimatedMissile, priorSelf.x + (s.x - priorSelf.x) * k, priorSelf.y + (s.y - priorSelf.y) * k,
        priorSelf.z + (s.z - priorSelf.z) * k, previousFlare || s.flareAge < .25 ? priorSelf : null);
    }
  }
  const m = estimatedMissile;
  if (m && range !== null && v.incomingCount === 1) {
    const dx = m.x - s.x, dy = m.y - s.y, dz = m.z - s.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 1) {
      const k = clamp(range / d, .50, 1.60);
      m.x = s.x + dx * k;
      m.y = s.y + dy * k;
      m.z = s.z + dz * k;
    }
  }
  priorSelf = s;
  priorEnemy = v.visible ? v.other : null;
  threatRange = range;
}

function forecastBreak(s, bank, missile, horizon, flareAt, terrain) {
  const m = {...missile, decoy: missile.decoy ? {...missile.decoy} : null};
  let {x, y, z, vx, vy, vz} = s;
  let rollRate = s.rollVelocity, roll = s.bank;
  let force = clamp(s.normalG, -2, 10);
  let best = Infinity;
  const density = Math.exp(-s.y / 9750);
  const g = Math.min(9.5 * (1 - .255 * s.sustained), s.speed * s.speed * .00044 * density) * (1 - .48 * s.wing);
  for (let i = 0; i < horizon; i++) {
    const error = wrap(roll - bank);
    const cmd = clamp(4.52 * error - .65 * rollRate, -2.72, 2.72);
    rollRate += (cmd - rollRate) * .12;
    roll -= rollRate / 60;
    const wanted = g * clamp(Math.cos(error) + .14, .16, 1);
    force += (wanted - force) * .09;
    const horizontal = Math.max(1, Math.hypot(vx, vz));
    const speed = Math.max(1, Math.hypot(horizontal, vy));
    const fx = vx / horizontal, fz = vz / horizontal;
    const r = -force * 9.81 * Math.sin(roll);
    const u = force * 9.81 * Math.cos(roll);
    vx += (-r * fz - u * fx * vy / speed) / 60;
    vz += (r * fx - u * fz * vy / speed) / 60;
    vy += (u * horizontal / speed - 9.81) / 60;
    x += vx / 60;
    y += vy / 60;
    z += vz / 60;
    chase(m, x, y, z, i === flareAt ? {vx, vy, vz} : null);
    const d = Math.hypot(m.x - x, m.y - y, m.z - z);
    if (d > best + 5 && best < 180) break;
    best = Math.min(best, d);
  }
  return best - Math.max(0, terrain + 145 - y) * .33 - Math.max(0, y - 4160) * .25;
}

const cruiseAltitude = {coast: 1420, canyon: 1630, fjord: 1860, city: 1150, caldera: 1720, pillars: 2450};

function pilot(v) {
  const s = v.self;
  if (ownTrack) {
    ox = .57 * ox + .43 * clamp((s.vx - ownTrack.vx) * 10, -121, 121);
    oy = .57 * oy + .43 * clamp((s.vy - ownTrack.vy) * 10, -121, 121);
    oz = .57 * oz + .43 * clamp((s.vz - ownTrack.vz) * 10, -121, 121);
  }
  ownTrack = s;
  const enemy = v.other;
  const t = v.target;
  const visible = v.visible;
  const axes = AA.axes(s);
  const range = t.range;
  const fan = v.terrainFan;
  const incoming = v.incoming && v.incomingTime !== null;
  updateMissile(v);
  const gap = s.life - enemy.life;
  let x, y, z;
  if (visible) {
    x = enemy.x - s.x;
    y = enemy.y - s.y;
    z = enemy.z - s.z;
    searchHeading = Math.atan2(-x, -z);
    if (previous) {
      ax = 0.59 * ax + 0.41 * clamp((enemy.vx - previous.vx) * 10, -125, 125);
      ay = 0.59 * ay + 0.41 * clamp((enemy.vy - previous.vy) * 10, -125, 125);
      az = 0.59 * az + 0.41 * clamp((enemy.vz - previous.vz) * 10, -125, 125);
    }
    previous = enemy;
  } else {
    previous = null;
    ax = ay = az = 0;
    if (v.lastSeen) {
      const track = v.lastSeen;
      const lead = Math.min(2.8, track.age + 0.55);
      x = track.x + track.vx * lead - s.x;
      z = track.z + track.vz * lead - s.z;
      searchHeading = Math.atan2(-x, -z);
    } else if (v.edge < 3000 || v.time > 6 || !v.time) {
      searchHeading = Math.atan2(s.x, s.z);
    }
  }

  let heading = searchHeading;
  const cruiseY = Math.max(cruiseAltitude[v.map], v.terrainAhead + 485);
  const climb = clamp((cruiseY - s.y - Math.max(0, s.vy) * 1.2) / 1450, -0.24, 0.62);
  let pitch = climb;
  let fire = false, missile = false;
  let boost = s.speed < 205 && s.boost > 12;
  let thrust = 1;
  let flaps = false;
  let select = v.loadout.selected;
  const stock = v.loadout.remaining;
  const closing = visible ? ((s.vx - enemy.vx) * x + (s.vy - enemy.vy) * y + (s.vz - enemy.vz) * z) / Math.max(1, range) : 0;
  if (stock.horizon && ((range > 2650 && v.loadout.horizonWait < 110) || !visible) && !s.flight) select = 'horizon';
  else if (stock.nova && (range < 2400 || !stock.standard) && ((!s.lock || select === 'nova') || !stock[select])) select = 'nova';
  else if (stock.standard && (range > 2150 || !stock.swift) && (!s.lock || !stock[select])) select = 'standard';
  else if (stock.swift && (range < 2300 || !stock[select]) && (!s.lock || !stock[select])) select = 'swift';

  if (visible) {
    let aimX = x, aimY = y, aimZ = z;
    if (range < 1850) {
      const mx = x + 1.13 * axes.right.x - 0.02 * axes.up.x;
      const my = y + 1.13 * axes.right.y - 0.02 * axes.up.y;
      const mz = z + 1.13 * axes.right.z - 0.02 * axes.up.z;
      const dot = mx * enemy.vx + my * enemy.vy + mz * enemy.vz;
      const rr = mx * mx + my * my + mz * mz;
      const ss = 1140 * 1140 - enemy.speed * enemy.speed;
      const flight = (dot + Math.sqrt(Math.max(0, dot * dot + rr * ss))) / Math.max(100, ss);
      const ad = Math.min(0.31, 0.36 * flight * flight);
      const fx = mx + enemy.vx * flight + ax * ad;
      const fy = my + enemy.vy * flight + ay * ad;
      const fz = mz + enemy.vz * flight + az * ad;
      const along = fx * axes.forward.x + fy * axes.forward.y + fz * axes.forward.z;
      const er = fx * axes.right.x + fy * axes.right.y + fz * axes.right.z;
      const eu = fx * axes.up.x + fy * axes.up.y + fz * axes.up.z;
      fire = along > 0 && along < 1380 && Math.abs(er) < 4.2 && Math.abs(eu) < 2.8;
      const steer = clamp((1850 - range) / 475, 0, 1);
      aimX += (fx - x) * steer;
      aimY += (fy - y) * steer;
      aimZ += (fz - z) * steer;
      const nearAim = Math.hypot(fx * axes.right.x + fy * axes.right.y + fz * axes.right.z,
        fx * axes.up.x + fy * axes.up.y + fz * axes.up.z) / Math.max(1, range);
      if (range > 335 && range < 1360 && nearAim < .24 && Math.abs(t.right) < .43) {
        const delay = clamp(.115 + .019 * Math.abs(s.normalG - 1), .11, .245);
        const weight = steer * smooth((.24 - nearAim) / .15);
        const adjust = .5 * delay * delay;
        aimX += ((enemy.vx - s.vx + ax * flight * .74) * delay + (ax - ox) * adjust) * weight;
        aimY += ((enemy.vy - s.vy + ay * flight * .74) * delay + (ay - oy) * adjust) * weight;
        aimZ += ((enemy.vz - s.vz + az * flight * .74) * delay + (az - oz) * adjust) * weight;
      }
    }
    heading = Math.atan2(-aimX, -aimZ);
    pitch = Math.atan2(aimY, Math.hypot(aimX, aimZ));
    if (range > 4450 && v.time < 22) {
      const climbWeight = clamp((range - 4450) / 1640, 0, 1);
      pitch += Math.max(0, climb - pitch) * climbWeight;
    }
    const hostileMotion = (x * enemy.vx + y * enemy.vy + z * enemy.vz) / (Math.max(1, range) * Math.max(1, enemy.speed));
    const hot = hostileMotion < -0.6;
    if (hot && range > 1500 && range < 5400) thrust = clamp((218 - s.speed) / 38 + 0.59, -1, 1);
    if (hot && range < 1500) thrust = clamp((186 - s.speed) / 25 + 0.60, -1, 1);
    boost = s.speed < (range < 1400 ? 164 : 177) && s.boost > 9;
    if (range < 415 && closing > 32 && enemy.speed < s.speed + 35) {
      boost = false;
      thrust = clamp((range - 260) / 160 - (closing - 35) / 110, -1, 1);
      flaps = s.speed > 136;
    }
    if (s.speed < 143) {
      thrust = 1;
      flaps = false;
    }
    const cone = Math.hypot(t.right * Math.cos(s.pitch), t.up);
    const off = select === 'swift' ? 0.45 : 0.29;
    const ready = v.loadout.selected === select;
    const shotFloor = select === 'horizon' ? 1550 : closing > 180 ? 540 : 270;
    const shotMax = select === 'nova' && hot ? 1610 : select === 'horizon' && !hot ? 3690 : v.loadout.maxRange - 20;
    missile = ready && v.locked && cone < off && range > shotFloor && range < shotMax;
    const lateral = enemy.vx * axes.right.x + enemy.vy * axes.right.y + enemy.vz * axes.right.z;
    if (range < 1100 && range > 330 && closing > 185 && hot && mergeSince < 0) {
      mergeSince = v.time;
      mergeSide = Math.abs(lateral) > 13 ? Math.sign(lateral) : Math.sign(t.right) || 1;
    }
    if (mergeSince >= 0 && closing < 40) mergeSince = -1;
    if (mergeSince >= 0 && range < 650 && !fire) {
      heading -= mergeSide * 0.47;
      pitch = Math.max(pitch, 0.15);
    }
    if (range < 550 && closing > 55 && v.time >= separationUntil) {
      const u = enemy.vx - s.vx, w = enemy.vy - s.vy, q = enemy.vz - s.vz;
      const tau = clamp(-(x * u + y * w + z * q) / (u * u + w * w + q * q + 1), 0, 1.35);
      if (tau > 0 && Math.hypot(x + u * tau, y + w * tau, z + q * tau) < 74) {
        const side = Math.abs(t.right) > 0.04 ? Math.sign(t.right) : Math.sign(s.bank) || 1;
        separationHeading = wrap(s.yaw + 0.58 * side);
        separationPitch = s.y > 3750 ? -0.36 : 0.45;
        separationUntil = v.time + Math.max(0.65, tau + 0.12);
      }
    }
  }
  if (v.time < separationUntil) {
    heading = separationHeading;
    pitch = separationPitch;
    thrust = 1;
    flaps = false;
  }

  if (!incoming) launchThreat = false;
  const evasiveStart = s.flareCD > 90 || !s.flares ? 1.55 : 0.92;
  if (incoming && v.incomingTime < evasiveStart && !launchThreat) {
    const abs = Math.abs(t.right);
    turnSide = abs > 0.72 ? Math.sign(t.right) : Math.abs(s.bank) > 0.5 ? -Math.sign(s.bank) : 0;
    evadeHeading = wrap(s.yaw - (abs > 0.72 ? 1.45 : 0.23) * turnSide);
    evadePitch = s.y > 3250 ? -0.56 : 0.69;
    evadeUntil = v.time + Math.min(1.4, v.incomingTime + 0.10);
    launchThreat = true;
  }
  if (v.time < evadeUntil) {
    heading = evadeHeading;
    pitch = evadePitch;
    thrust = 1;
    boost = s.boost > 3 && s.speed < 253;
    flaps = false;
  }
  const flareThreshold = v.incomingType === 'nova' ? 0.55 : 0.41;
  let flare = incoming && s.flares > 0 && s.flareCD <= 1 && v.incomingTime <= flareThreshold;

  const course = Math.atan2(-s.vx, -s.vz);
  const turn = wrap(course - heading);
  const lane = fan[turn > 0.42 ? 'right' : turn < -0.42 ? 'left' : 'center'];
  const groundDanger = Math.max(lane.near, fan.center.near - 50, s.y - v.clearance);
  const clearance = s.y - groundDanger;
  const obstacle = v.obstacleAhead;
  const recovery = clearance < Math.max(175, 175 - s.vy * 1.75)
    || (obstacle && obstacle.seconds < 2.2);
  if (recovery) {
    const left = fan.left.near + 0.22 * fan.left.crest + (turn > 0.38 ? 85 : 0);
    const right = fan.right.near + 0.22 * fan.right.crest + (turn < -0.38 ? 85 : 0);
    const terrainTurn = fan.center.near > Math.min(left, right) + 80 ? (left < right ? -0.52 : 0.52) : 0;
    pitch = Math.max(pitch, 0.33, Math.atan2(groundDanger + 350 - s.y - Math.max(0, s.vy), 550));
    heading = wrap(course - terrainTurn);
    thrust = 1;
    boost = s.boost > 6 && (s.speed < 220 || clearance < 120);
    flaps = false;
  } else {
    const floor = v.map === 'pillars' ? 1240 : v.map === 'fjord' ? 650 : 330;
    const safe = Math.max(floor, groundDanger + 205, lane.crest + 70);
    pitch = Math.max(pitch, Math.atan2(safe - s.y, 800));
  }
  if (s.y > 3890) pitch = Math.min(pitch, (4180 - s.y - Math.max(0, s.vy) * 1.3) / 650);
  if (v.edge < 800 && (!visible || gap > 10 || range > 1500)) {
    const center = Math.atan2(s.x, s.z);
    heading = center;
  }
  if (s.returnDive) pitch = Math.min(pitch, -0.32);

  const action = {
    pointer: {right: unit(wrap(s.yaw - heading)), up: unit(pitch - s.pitch)},
    thrust, boost, flaps, select, fire, missile, flare,
    reload: s.ammo < 6 && (!visible || range > 2150 || Math.abs(t.right) > 1.65)
  };
  const guardWindow = s.flares && s.flareCD < 28 ? .59 : 1.52;
  if (incoming && estimatedMissile && v.incomingTime < guardWindow && !recovery && !s.returnDive && !s.returnTurn) {
    if (v.time >= reconsiderAt) {
      const steps = Math.round(clamp(v.incomingTime + .50, .45, 1.85) * 60);
      const flareAt = s.flares && s.flareCD <= 1 ? Math.max(0, Math.round((v.incomingTime - flareThreshold) * 60)) : -1;
      let quality = -Infinity;
      for (const candidate of [-1.55, -.74, 0, .74, 1.55]) {
        const miss = forecastBreak(s, candidate, estimatedMissile, steps, flareAt, groundDanger);
        const switchCost = Math.abs(candidate - breakBank) * (v.time < reconsiderAt + .26 ? 5 : 0);
        const score = Math.min(miss, 130) - switchCost - 5 * Math.abs(candidate - s.bank);
        if (score > quality) {
          quality = score;
          breakBank = candidate;
          projectedMiss = miss;
        }
      }
      reconsiderAt = v.time + .27;
    }
    const error = wrap(s.bank - breakBank);
    delete action.pointer;
    action.manual = true;
    action.right = unit(1.64 * error - .23 * s.rollVelocity);
    action.up = clamp(Math.cos(error) + .14, .16, 1);
    action.thrust = 1;
    action.boost = s.boost > 3 && s.speed < 253;
    action.flaps = false;
    if (flare && projectedMiss > 74) {
      const noFlare = forecastBreak(s, breakBank, estimatedMissile, Math.round((v.incomingTime + .45) * 60), -1, groundDanger);
      if (noFlare > (v.incomingType === 'nova' ? 62 : 49)) flare = false;
    }
  }
  action.flare = flare;
  previousFlare = flare;
  if (visible && range > 435 && range < 1635 && s.cd <= 6 && s.ammo > 0 && s.reload === 0
    && Math.abs(t.right) < .32 && Math.abs(t.up) < .26) {
    const ticks = Math.max(1, s.cd);
    const pose = AA.predictFlight(action, ticks);
    if (pose && pose.impactAt === null) {
      const own = AA.axes(pose);
      const muzzle = AA.plus(pose, AA.plus(AA.mul(own.forward, 3.1), AA.mul(own.right, -1.13)));
      const ev = AA.velocity(enemy);
      const relative = AA.sub(AA.mul(own.forward, 1140), ev);
      const from = AA.sub(muzzle, AA.plus(enemy, AA.mul(ev, ticks / 60)));
      const divisor = AA.dot(relative, relative);
      const tau = -AA.dot(from, relative) / divisor;
      const start = AA.sub(from, AA.mul({x: ax, y: ay, z: az}, clamp(.40 * (tau + ticks / 60) ** 2, 0, .34)));
      const when = -AA.dot(start, relative) / divisor;
      const err = AA.plus(start, AA.mul(relative, when));
      const target = AA.axes({yaw: enemy.yaw, pitch: enemy.pitch, bank: enemy.bank});
      const er = Math.abs(AA.dot(err, target.right));
      const eu = Math.abs(AA.dot(err, target.up));
      const depth = Math.abs(AA.dot(err, target.forward));
      const tolerates = (er / 2.45) ** 2 + (eu / 1.48) ** 2 + (depth / 6.3) ** 2 < 1.44
        || (er < 5.0 && eu < 1.0 && depth < 2.65);
      action.fire = when > 0 && when * 1140 <= 1388 && tolerates;
    }
  }
  return action;
}
