/* @aerial-pilot
id: pilot.local.C
callsign: 霜刃
author: 参赛席
jet: falcon
gun: stream
pack: MMMMSSFF
first: standard
engine: 0.35.5
rules: arena-1v1-r7
*/
// 霜刃 v6：指向追击 + 提前量主炮 + 锁定即射 + 来弹远逃近转 + 格斗速度管理
var PI = Math.PI;
function wrapA(a){ a = a % (2*PI); if (a > PI) a -= 2*PI; else if (a < -PI) a += 2*PI; return a; }
function clampV(v, lo, hi){ return v < lo ? lo : (v > hi ? hi : v); }
var GUNS = { classic: [1560, 1160], stream: [1560, 860], heavy: [1140, 1390], laser: [10800, 1050] };
var MISS_ORDER = ['standard','swift','nova','twin','comet','horizon'];
var turnSide = 0, lastTime = -1;
var V_NEAR = 172, FIRE_K = 7, FIRE_MIN = 0.012;

function pilot(view){
  var s = view.self, tg = view.target, ld = view.loadout, o = view.other;
  if (view.time < lastTime) turnSide = 0;
  lastTime = view.time;
  var act = { thrust: 1, flaps: false };
  var g = GUNS[s.gun] || GUNS.classic, GUN_SPEED = g[0], GUN_RANGE = g[1];
  var vis = !!(view.visible && o && o.x !== null && o.vx !== null);
  var ax = 0, ay = 0, az = -1, have = false, rng = tg.range;

  if (vis) {
    var rx = o.x - s.x, ry = o.y - s.y, rz = o.z - s.z;
    var dvx = o.vx - s.vx, dvy = o.vy - s.vy, dvz = o.vz - s.vz;
    var t = Math.sqrt(rx*rx + ry*ry + rz*rz) / GUN_SPEED;
    for (var i = 0; i < 2; i++) {
      ax = rx + dvx*t; ay = ry + dvy*t; az = rz + dvz*t;
      t = Math.sqrt(ax*ax + ay*ay + az*az) / GUN_SPEED;
    }
    ax = rx + dvx*t; ay = ry + dvy*t; az = rz + dvz*t;
    have = true;
  } else if (view.lastSeen) {
    var ls = view.lastSeen, age = Math.min(ls.age || 0, 1.5);
    ax = ls.x + ls.vx*age - s.x; ay = ls.y + ls.vy*age - s.y; az = ls.z + ls.vz*age - s.z;
    have = true;
  } else {
    ax = -s.x; ay = 1800 - s.y; az = -s.z;
  }
  var d = Math.sqrt(ax*ax + ay*ay + az*az) || 1;
  var ux = ax/d, uy = ay/d, uz = az/d;
  var wantYaw = Math.atan2(-ux, -uz);
  var wantPitch = Math.asin(clampV(uy, -1, 1));
  var course = Math.atan2(-s.vx, -s.vz);
  // pointer.right 与 target.right 同号：本机航向减目标方位，正值向右
  var pr = wrapA(course - wantYaw), pu = wantPitch - s.pitch;
  var off = Math.abs(pr);

  // 机头与提前量方向的夹角
  var cp = Math.cos(s.pitch);
  var fx = -Math.sin(s.yaw)*cp, fy = Math.sin(s.pitch), fz = -Math.cos(s.yaw)*cp;
  var err = Math.acos(clampV(fx*ux + fy*uy + fz*uz, -1, 1));

  var thr = clampV(FIRE_K / Math.max(rng, 1), FIRE_MIN, 0.06);
  var near = vis && rng < 1600;

  var threat = view.incoming && view.incomingCount > 0;
  var evade = false;
  if (threat) {
    // 来弹：敌机远则尾追跑直线耗尽导弹寿命，近则垂直急转，接近时抛饵
    var by = vis ? Math.atan2(-(o.x - s.x), -(o.z - s.z)) : (wantYaw + PI);
    if (rng > 1300 && view.edge > 1500) {
      pr = wrapA(course - by - PI);
      pu = 0;
      act.boost = true;
    } else {
      var b1 = wrapA(course - by - PI/2), b2 = wrapA(course - by + PI/2);
      pr = Math.abs(b1) < Math.abs(b2) ? 1 : -1;
      pu = 0.18;
    }
    if (s.flares > 0 && s.flareCD <= 0 &&
        ((view.incomingTime !== null && view.incomingTime < 1.2) ||
         (view.incomingRange !== null && view.incomingRange < 650))) act.flare = true;
    evade = true;
  }
  if (!evade && off > 1.5) {
    // 目标在身后：保持同一转向，避免在正后方左右摇摆
    if (turnSide === 0) turnSide = pr >= 0 ? 1 : -1;
    pr = turnSide;
  } else if (off < 0.8) turnSide = 0;

  // 低空与边界保护
  if (view.clearance < 260 || view.terrainAhead > s.y - 140) {
    pu = Math.max(pu, 0.45);
    if (s.pitch < -0.1) pu = 0.8;
  }
  if (view.edge < 700) {
    var home = wrapA(course - Math.atan2(s.x, s.z));
    pr = clampV(home, -1, 1);
  }
  // 失速保护
  if (s.speed < 115) { pu = Math.min(pu, 0.15); act.boost = true; }
  // 速度管理：近距格斗压到 172 米/秒以缩小转弯半径，远距全油门
  if (near) {
    act.thrust = clampV((V_NEAR - s.speed) / 14, -1, 1);
    if (s.speed < 150 && s.boost > 15) act.boost = true;
    act.flaps = Math.abs(pr) > 0.55 && s.speed > 118 && s.speed < 215;
  } else {
    act.thrust = 1;
    if (rng > 2500 && s.boost > 40 && s.speed < 260) act.boost = true;
  }

  act.pointer = { right: clampV(pr, -1, 1), up: clampV(pu, -1, 1) };

  // 机炮
  if (vis && !threat && rng < GUN_RANGE * 0.92 && err < thr) act.fire = true;
  // 导弹
  if (ld) {
    var sel = ld.selected, rem = ld.remaining;
    if (sel && rem && !(rem[sel] > 0) && !ld.queued && !(ld.pending > 0)) {
      for (var k = 0; k < MISS_ORDER.length; k++) {
        if (rem[MISS_ORDER[k]] > 0) { act.select = MISS_ORDER[k]; break; }
      }
    }
    if (view.locked && vis && rng <= ld.maxRange && rng >= Math.max(ld.minRange, 450)) act.missile = true;
  }
  return act;
}
