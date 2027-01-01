// =============================================================================
// HARDWOOD DYNASTY — 3D BASKETBALL RIGID-BODY, DEFLECTION & SPIN PHYSICS ENGINE
// =============================================================================
// Pure physics module shared by live 5v5 gameplay (CourtEngine) and the
// interactive Deflection & Physics Practice Lab.
//
// Coordinate frame (matching COURT_DIMS in constants.js):
//   x: 0..94 ft (left baseline -> right baseline)
//   y: 0..50 ft (top sideline -> bottom sideline)
//   z: >= 0 ft  (height above hardwood floor)
//   wx, wy, wz: 3D angular velocity in rad/s (right-hand rule)
//               +wy with +vx = forward topspin; -wy with +vx = backspin;
//               wz = sidespin (vertical axis)
// =============================================================================

import { COURT_DIMS } from './constants.js';
import { DEFAULT_BALL_PHYSICS_CONFIG, loadBallPhysicsConfig } from './ballPhysicsConfig.js';

const L = COURT_DIMS.LENGTH;
const W = COURT_DIMS.WIDTH;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dot3(ax, ay, az, bx, by, bz) {
  return ax * bx + ay * by + az * bz;
}

function cross3(ax, ay, az, bx, by, bz) {
  return [
    ay * bz - az * by,
    az * bx - ax * bz,
    ax * by - ay * bx,
  ];
}

function norm3(x, y, z) {
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) return [0, 0, 1];
  return [x / len, y / len, z / len];
}

// Ensure 3D spin & touch-tracking properties exist on any ball object
export function ensureBallPhysicsState(ball) {
  if (!ball) return null;
  if (typeof ball.wx !== 'number' || Number.isNaN(ball.wx)) ball.wx = 0;
  if (typeof ball.wy !== 'number' || Number.isNaN(ball.wy)) ball.wy = 0;
  if (typeof ball.wz !== 'number' || Number.isNaN(ball.wz)) ball.wz = 0;
  if (typeof ball.bounces !== 'number') ball.bounces = 0;
  if (typeof ball.looseEventId !== 'number') ball.looseEventId = 0;
  if (!Array.isArray(ball.touchHistory)) ball.touchHistory = [];
  return ball;
}

// Compute realistic natural backspin/topspin for a shot or pass given its velocity
export function computeNaturalBallSpin(vx, vy, backspinRad = 0, sidespinRad = 0) {
  const hSpd = Math.hypot(vx, vy);
  if (hSpd < 1e-4) return { wx: 0, wy: backspinRad, wz: sidespinRad };
  // Unit travel direction in XY plane: u = (ux, uy, 0)
  // Forward topspin axis is perp = (-uy, ux, 0) so w x (0,0,-R) = (-wy*R, wx*R, 0) = (-ux*R, -uy*R, 0) opposing u at bottom!
  // Therefore backspin (negative topspin) has axis (uy, -ux, 0).
  const ux = vx / hSpd;
  const uy = vy / hSpd;
  return {
    wx: uy * backspinRad,
    wy: -ux * backspinRad,
    wz: sidespinRad,
  };
}

// Extract readable topspin/backspin (+ = backspin, - = topspin) & sidespin relative to current velocity
export function decomposeBallSpin(ball) {
  ensureBallPhysicsState(ball);
  const hSpd = Math.hypot(ball.vx || 0, ball.vy || 0);
  if (hSpd < 0.2) {
    return {
      backspin: Math.round(Math.hypot(ball.wx, ball.wy) * 10) / 10,
      sidespin: Math.round(ball.wz * 10) / 10,
      totalSpin: Math.round(Math.hypot(ball.wx, ball.wy, ball.wz) * 10) / 10,
    };
  }
  const ux = ball.vx / hSpd;
  const uy = ball.vy / hSpd;
  // Backspin axis is (uy, -ux, 0)
  const backspin = ball.wx * uy - ball.wy * ux;
  return {
    backspin: Math.round(backspin * 10) / 10,
    sidespin: Math.round(ball.wz * 10) / 10,
    totalSpin: Math.round(Math.hypot(ball.wx, ball.wy, ball.wz) * 10) / 10,
  };
}

// =============================================================================
// 1. RIGID-BODY SURFACE BOUNCE WITH 3D SPIN COUPLING (FLOOR / RIM / BACKBOARD)
// =============================================================================
function resolveSurfaceBounce(ball, nx, ny, nz, restitution, friction, spinGrip, spinDecay, cfg) {
  const R = cfg.ballRadius ?? 0.395;
  const vn = dot3(ball.vx, ball.vy, ball.vz, nx, ny, nz);
  if (vn >= 0) return false;

  // Contact point relative to ball center: r = -R * n
  const rx = -R * nx;
  const ry = -R * ny;
  const rz = -R * nz;

  // Contact surface velocity v_c = v + w x r
  const [wrx, wry, wrz] = cross3(ball.wx, ball.wy, ball.wz, rx, ry, rz);
  const vcx = ball.vx + wrx;
  const vcy = ball.vy + wry;
  const vcz = ball.vz + wrz;

  // Tangential slip velocity at the contact patch
  const vcn = dot3(vcx, vcy, vcz, nx, ny, nz);
  const vtx = vcx - vcn * nx;
  const vty = vcy - vcn * ny;
  const vtz = vcz - vcn * nz;
  const vtMag = Math.hypot(vtx, vty, vtz);

  // Normal impulse (hollow sphere: m = 1, I = 2/3 R^2)
  const jn = -(1 + restitution) * vn;
  ball.vx += jn * nx;
  ball.vy += jn * ny;
  ball.vz += jn * nz;

  // Tangential Coulomb friction impulse coupled to 3D spin!
  // For a hollow NBA basketball (I = 2/3 m R^2), effective tangential mass factor is 1 / (1 + 3/2) = 0.4
  if (vtMag > 1e-4) {
    const ux = vtx / vtMag;
    const uy = vty / vtMag;
    const uz = vtz / vtMag;
    const jtNoSlip = vtMag * 0.4;
    const jtMax = Math.max(0.05, friction * jn * (0.72 + spinGrip * 1.15));
    const jt = Math.min(jtMax, jtNoSlip * (0.62 + spinGrip * 0.95));

    const jtx = -jt * ux;
    const jty = -jt * uy;
    const jtz = -jt * uz;

    // Apply tangential linear kick (backspin checks/slows, topspin surges forward!)
    ball.vx += jtx;
    ball.vy += jty;
    ball.vz += jtz;

    // Apply tangential angular impulse: dw = (r x J_t) / (2/3 * R^2)
    const invI = 1.5 / (R * R);
    const [tx, ty, tz] = cross3(rx, ry, rz, jtx, jty, jtz);
    ball.wx += tx * invI;
    ball.wy += ty * invI;
    ball.wz += tz * invI;
  }

  // Twist / sidespin bite along surface normal (rubber compression English off floor/glass/rim!)
  const wNormal = dot3(ball.wx, ball.wy, ball.wz, nx, ny, nz);
  if (Math.abs(wNormal) > 0.35 && spinGrip > 0.01) {
    // Tangent travel direction after bounce
    const postVn = dot3(ball.vx, ball.vy, ball.vz, nx, ny, nz);
    const ptx = ball.vx - postVn * nx;
    const pty = ball.vy - postVn * ny;
    const ptz = ball.vz - postVn * nz;
    const ptMag = Math.hypot(ptx, pty, ptz);
    if (ptMag > 0.35) {
      // Lateral axis perpendicular to both surface normal and travel direction: s = n x unit(v_t)
      const [sx, sy, sz] = cross3(nx, ny, nz, ptx / ptMag, pty / ptMag, ptz / ptMag);
      const kick = clamp(wNormal * R * spinGrip * 0.36 * Math.min(1.3, jn / 12), -5.2, 5.2);
      ball.vx += sx * kick;
      ball.vy += sy * kick;
      ball.vz += sz * kick;
    }
  }

  // Natural spin damping across the impact
  const sd = clamp(spinDecay ?? 0.78, 0.4, 0.98);
  ball.wx *= sd;
  ball.wy *= sd;
  ball.wz *= sd;

  return true;
}

// =============================================================================
// 2. PHYSICS-BASED DEFLECTION & CONTACT SOLVER
// =============================================================================
// Uses:
//   - ball's incoming velocity & spin before contact
//   - exact hit normal (where and at what angle it was touched)
//   - hand/body velocity vector (how fast & where the hand/body was moving)
//   - contact type: 'light_fingertip' | 'medium_deflection' | 'hard_swipe' | 'still_body'
//   - off-center hit offsets -> realistic 3D spin torque!
// =============================================================================
export function applyBallContact(ball, contact = {}, cfgOverride = null) {
  ensureBallPhysicsState(ball);
  const cfg = cfgOverride || loadBallPhysicsConfig() || DEFAULT_BALL_PHYSICS_CONFIG;
  const type = contact.type || 'medium_deflection';
  const R = cfg.ballRadius ?? 0.395;

  const inVx = ball.vx || 0;
  const inVy = ball.vy || 0;
  const inVz = ball.vz || 0;
  const inSpd = Math.hypot(inVx, inVy, inVz);

  // Unit contact normal pointing from hand/body toward ball center
  const [nx, ny, nz] = norm3(
    contact.nx ?? (inSpd > 0.1 ? -inVx / inSpd : 1),
    contact.ny ?? (inSpd > 0.1 ? -inVy / inSpd : 0),
    contact.nz ?? 0.12,
  );

  const hx = contact.hx ?? 0;
  const hy = contact.hy ?? 0;
  const hz = contact.hz ?? 0;
  const handSpd = Math.hypot(hx, hy, hz);

  // Off-center strike factors (-1..1): creates genuine sidespin & topspin/backspin!
  const hitOffset = clamp(contact.hitOffset ?? 0, -1, 1);
  const vertOffset = clamp(contact.verticalOffset ?? 0, -1, 1);

  let outVx = inVx;
  let outVy = inVy;
  let outVz = inVz;
  let spinFactor = 1.0;

  if (type === 'still_body') {
    // Stationary or slow body/leg: damped specular reflection off the surface normal -> loses speed naturally
    const rvx = inVx - hx;
    const rvy = inVy - hy;
    const rvz = inVz - hz;
    const rvN = dot3(rvx, rvy, rvz, nx, ny, nz);

    const e = cfg.stillBodyRestitution ?? 0.46;
    const tangKeep = cfg.stillBodyTangentKeep ?? 0.54;
    spinFactor = cfg.stillBodySpinFactor ?? 0.68;

    if (rvN < 0) {
      const rtx = rvx - rvN * nx;
      const rty = rvy - rvN * ny;
      const rtz = rvz - rvN * nz;
      outVx = hx - e * rvN * nx + tangKeep * rtx;
      outVy = hy - e * rvN * ny + tangKeep * rty;
      outVz = hz - e * rvN * nz + tangKeep * rtz;
      // Add slight realistic pop when hitting curved shin/knee/hip
      outVz = clamp(outVz + Math.min(3.5, Math.abs(rvN) * 0.12), -14, 14);
    } else {
      // Glancing body brush when moving roughly parallel
      outVx = hx + rvx * tangKeep + nx * 2.2;
      outVy = hy + rvy * tangKeep + ny * 2.2;
      outVz = hz + rvz * tangKeep + 1.2;
    }
  } else {
    // Active hand deflection: Soft (light_fingertip) | Medium (medium_deflection) | Hard (hard_swipe)
    let blend = cfg.mediumImpulseBlend ?? 0.54;
    let handTransfer = cfg.mediumHandTransfer ?? 0.66;
    let energyKeep = cfg.mediumEnergyKeep ?? 0.79;
    spinFactor = cfg.mediumSpinFactor ?? 1.0;

    if (type === 'light_fingertip') {
      blend = cfg.softImpulseBlend ?? 0.22;
      handTransfer = cfg.softHandTransfer ?? 0.30;
      energyKeep = cfg.softEnergyKeep ?? 0.87;
      spinFactor = cfg.softSpinFactor ?? 1.15;
    } else if (type === 'hard_swipe') {
      blend = cfg.hardImpulseBlend ?? 0.86;
      handTransfer = cfg.hardHandTransfer ?? 1.04;
      energyKeep = cfg.hardEnergyKeep ?? 0.82;
      spinFactor = cfg.hardSpinFactor ?? 1.22;
    }

    // 1. Incoming velocity component (slightly slowed by finger/hand drag)
    const carryVx = inVx * energyKeep;
    const carryVy = inVy * energyKeep;
    const carryVz = inVz * energyKeep;

    // 2. Reflection of incoming ball off contact angle (so hit angle genuinely changes bounce!)
    const vn = dot3(inVx, inVy, inVz, nx, ny, nz);
    const reflE = type === 'hard_swipe' ? 0.45 : type === 'medium_deflection' ? 0.50 : 0.32;
    const reflVx = vn < 0 ? (inVx - (1 + reflE) * vn * nx) * energyKeep : carryVx;
    const reflVy = vn < 0 ? (inVy - (1 + reflE) * vn * ny) * energyKeep : carryVy;
    const reflVz = vn < 0 ? (inVz - (1 + reflE) * vn * nz) * energyKeep : carryVz;

    // 3. Hand swing impulse (sends ball mostly in hand's direction on hard swipe, gentle nudge on fingertip!)
    const effHandSpd = Math.max(handSpd, type === 'hard_swipe' ? 14 : type === 'medium_deflection' ? 9 : 5.5);
    const [hux, huy, huz] = handSpd > 0.25 ? norm3(hx, hy, hz) : [nx, ny, nz];
    const glanceNudge = type === 'light_fingertip' ? inSpd * 0.10 : 0;
    const handPushVx = hux * effHandSpd * handTransfer + nx * (effHandSpd * 0.24 * blend + glanceNudge);
    const handPushVy = huy * effHandSpd * handTransfer + ny * (effHandSpd * 0.24 * blend + glanceNudge);
    const handPushVz = huz * effHandSpd * handTransfer + nz * (effHandSpd * 0.24 * blend + glanceNudge * 0.25);

    // Blend smoothly:
    // - Soft fingertip: preserves ~84% incoming speed & gently nudges ~9-16° off-line
    // - Medium tip: clear ~25-45° redirect mixing angle reflection + hand sweep
    // - Hard swipe: strongly driven (~75-100°) in the direction the hand was swinging!
    const retainPath = 1 - blend;
    const reflShare = type === 'light_fingertip' ? 0.12 : type === 'medium_deflection' ? 0.30 : 0.16;
    const carryShare = type === 'light_fingertip' ? 0.84 : Math.max(0.08, retainPath - reflShare * 0.45);
    const pushScale = type === 'light_fingertip' ? 0.92 : (0.52 + blend * 0.62);

    outVx = carryVx * carryShare + reflVx * reflShare + handPushVx * pushScale;
    outVy = carryVy * carryShare + reflVy * reflShare + handPushVy * pushScale;
    outVz = carryVz * carryShare + reflVz * reflShare + handPushVz * pushScale;

    // Subtle lift on upward tips, downward drive on swats
    if (type === 'light_fingertip') {
      outVz = clamp(outVz + 1.1 + vertOffset * -1.8, -14, 15);
    } else if (type === 'medium_deflection') {
      outVz = clamp(outVz + 1.6 + vertOffset * -2.6, -16, 17);
    } else {
      outVz = clamp(outVz + vertOffset * -3.2, -20, 19);
    }
  }

  // Tiny believable organic variance (never impossible!)
  if (!contact.deterministic) {
    const jitterRad = cfg.microRandomRad ?? 0.04;
    const spdJitter = cfg.microSpeedJitter ?? 0.04;
    if (jitterRad > 0) {
      const ang = (Math.random() * 2 - 1) * jitterRad;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rx = outVx * ca - outVy * sa;
      const ry = outVx * sa + outVy * ca;
      outVx = rx;
      outVy = ry;
    }
    if (spdJitter > 0) {
      const mult = 1 + (Math.random() * 2 - 1) * spdJitter;
      outVx *= mult;
      outVy *= mult;
      outVz *= mult;
    }
  }

  // Cap extreme speeds to realistic NBA basketball bounds
  const outHSpd = Math.hypot(outVx, outVy);
  const maxHSpd = type === 'hard_swipe' ? 42 : type === 'medium_deflection' ? 36 : 44;
  if (outHSpd > maxHSpd) {
    const s = maxHSpd / outHSpd;
    outVx *= s;
    outVy *= s;
  }
  outVz = clamp(outVz, -24, 24);

  // Compute physical 3D spin torque generated by the impulse + off-center strike!
  const dvx = outVx - inVx;
  const dvy = outVy - inVy;
  const dvz = outVz - inVz;
  // Lever arm combines contact normal + lateral/vertical off-center grazing
  const [perpX, perpY] = norm3(-ny, nx, 0);
  const leverX = (-nx + perpX * hitOffset * 0.85) * R;
  const leverY = (-ny + perpY * hitOffset * 0.85) * R;
  const leverZ = (-nz + vertOffset * 0.85) * R;

  const [tx, ty, tz] = cross3(leverX, leverY, leverZ, dvx, dvy, dvz);
  const spinScale = (0.85 / R) * spinFactor;
  ball.wx = clamp(ball.wx * 0.55 + tx * spinScale, -38, 38);
  ball.wy = clamp(ball.wy * 0.55 + ty * spinScale, -38, 38);
  ball.wz = clamp(ball.wz * 0.55 + tz * spinScale + hitOffset * Math.hypot(dvx, dvy) * 0.52 * spinFactor, -36, 36);

  // Commit velocity & touch metadata
  ball.vx = outVx;
  ball.vy = outVy;
  ball.vz = outVz;
  ball.looseEventId = (ball.looseEventId || 0) + 1;

  if (contact.side) ball.lastTouchedSide = contact.side;
  if (contact.playerId !== undefined) ball.lastTouchedBy = contact.playerId;
  ball.lastTouchType = type;
  if (contact.playerName) ball.lastTouchName = contact.playerName;
  ball.touchHistory.push({
    type,
    side: contact.side || ball.lastTouchedSide || null,
    playerId: contact.playerId ?? null,
    playerName: contact.playerName || null,
    x: ball.x,
    y: ball.y,
    z: ball.z,
    inSpeed: Math.round(inSpd * 10) / 10,
    outSpeed: Math.round(Math.hypot(outVx, outVy, outVz) * 10) / 10,
  });
  if (ball.touchHistory.length > 12) ball.touchHistory.shift();

  return {
    inSpeed: inSpd,
    outSpeed: Math.hypot(outVx, outVy, outVz),
    deflectionDeg: inSpd > 0.25 && Math.hypot(outVx, outVy) > 0.25
      ? Math.round((Math.acos(clamp((inVx * outVx + inVy * outVy) / (Math.hypot(inVx, inVy) * Math.hypot(outVx, outVy) || 1), -1, 1)) * 180) / Math.PI)
      : 0,
    spin: decomposeBallSpin(ball),
  };
}

// =============================================================================
// 3. RIM & BACKBOARD 3D COLLISIONS (LEFT & RIGHT HOOPS)
// =============================================================================
function checkHoopCollisions(ball, cfg, events) {
  const R = cfg.ballRadius ?? 0.395;
  const hoopR = cfg.hoopRadius ?? 0.75;
  const tubeR = cfg.rimTubeRadius ?? 0.08;
  const rimZ = cfg.rimHeight ?? 10.0;
  const bbDepth = cfg.backboardDepth ?? 1.25;
  const bbHalfW = cfg.backboardHalfWidth ?? 3.0;
  const bbMinZ = cfg.backboardBottomZ ?? 9.5;
  const bbMaxZ = cfg.backboardTopZ ?? 13.0;

  const hoops = [
    { side: 'left', hx: COURT_DIMS.HOOP_X_LEFT, hy: COURT_DIMS.HOOP_Y, bbX: COURT_DIMS.HOOP_X_LEFT - bbDepth, bbNormalX: 1 },
    { side: 'right', hx: COURT_DIMS.HOOP_X_RIGHT, hy: COURT_DIMS.HOOP_Y, bbX: COURT_DIMS.HOOP_X_RIGHT + bbDepth, bbNormalX: -1 },
  ];

  for (const h of hoops) {
    // Quick broad-phase check
    if (Math.abs(ball.x - h.hx) > 3.5 || Math.abs(ball.y - h.hy) > bbHalfW + 1.2 || ball.z < bbMinZ - 1.5 || ball.z > bbMaxZ + 1.5) {
      continue;
    }

    // A. Backboard glass plane collision
    if (Math.abs(ball.y - h.hy) <= bbHalfW + R * 0.5 && ball.z >= bbMinZ - R * 0.35 && ball.z <= bbMaxZ + R * 0.35) {
      const distFromGlass = (ball.x - h.bbX) * h.bbNormalX;
      if (distFromGlass < R && distFromGlass > -0.65 && ball.vx * h.bbNormalX < 0) {
        ball.x = h.bbX + h.bbNormalX * R;
        const hit = resolveSurfaceBounce(
          ball,
          h.bbNormalX, 0, 0,
          cfg.backboardRestitution ?? 0.68,
          cfg.backboardFriction ?? 0.32,
          cfg.backboardSpinGrip ?? 0.42,
          0.82,
          cfg,
        );
        if (hit) {
          events.push({ kind: 'backboard', x: ball.x, y: ball.y, z: ball.z, speed: Math.hypot(ball.vx, ball.vy, ball.vz) });
        }
      }
    }

    // B. 3D Torus Rim collision (ring of radius hoopR at height rimZ)
    const dx = ball.x - h.hx;
    const dy = ball.y - h.hy;
    const dz = ball.z - rimZ;
    const radXY = Math.hypot(dx, dy);
    // Closest point on the rim circle in XY
    const ringX = radXY > 1e-4 ? h.hx + (dx / radXY) * hoopR : h.hx + hoopR;
    const ringY = radXY > 1e-4 ? h.hy + (dy / radXY) * hoopR : h.hy;
    const ringZ = rimZ;

    const toBallX = ball.x - ringX;
    const toBallY = ball.y - ringY;
    const toBallZ = ball.z - ringZ;
    const distToTube = Math.hypot(toBallX, toBallY, toBallZ);
    const minSep = R + tubeR;

    if (distToTube < minSep && distToTube > 1e-5) {
      const nx = toBallX / distToTube;
      const ny = toBallY / distToTube;
      const nz = toBallZ / distToTube;
      // Push ball cleanly outside rim tube
      ball.x = ringX + nx * minSep;
      ball.y = ringY + ny * minSep;
      ball.z = ringZ + nz * minSep;

      const hit = resolveSurfaceBounce(
        ball,
        nx, ny, nz,
        cfg.rimRestitution ?? 0.56,
        cfg.rimFriction ?? 0.46,
        cfg.rimSpinGrip ?? 0.46,
        0.78,
        cfg,
      );
      if (hit) {
        events.push({ kind: 'rim', x: ball.x, y: ball.y, z: ball.z, speed: Math.hypot(ball.vx, ball.vy, ball.vz) });
      }
    }
  }
}

// =============================================================================
// 4. STEP 3D LOOSE-BALL PHYSICS (SUB-STEPPED GRAVITY, MAGNUS, SPIN, BOUNCE, ROLL)
// =============================================================================
export function stepLooseBallPhysics(ball, dt, cfgOverride = null) {
  ensureBallPhysicsState(ball);
  const cfg = cfgOverride || loadBallPhysicsConfig() || DEFAULT_BALL_PHYSICS_CONFIG;
  const R = cfg.ballRadius ?? 0.395;
  const g = cfg.gravity ?? 32.17;
  const events = [];

  const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
  const substeps = speed > 26 ? 4 : speed > 12 ? 2 : 1;
  const sdt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    const onFloor = ball.z <= R + 0.015 && Math.abs(ball.vz) < (cfg.bounceStopVz ?? 1.45);

    if (!onFloor) {
      // Airborne: gravity + quadratic-ish air drag + subtle Magnus curve (w x v)
      const drag = Math.exp(-(cfg.airDrag ?? 0.18) * sdt);
      ball.vx *= drag;
      ball.vy *= drag;

      const magnus = cfg.magnusCoeff ?? 0.011;
      if (magnus > 0) {
        const [mx, my, mz] = cross3(ball.wx, ball.wy, ball.wz, ball.vx, ball.vy, ball.vz);
        ball.vx += clamp(mx * magnus, -9, 9) * sdt;
        ball.vy += clamp(my * magnus, -9, 9) * sdt;
        ball.vz += clamp(mz * magnus, -6, 6) * sdt;
      }

      ball.vz -= g * sdt;

      const airSpinDecay = Math.exp(-(cfg.spinDecayAir ?? 0.28) * sdt);
      ball.wx *= airSpinDecay;
      ball.wy *= airSpinDecay;
      ball.wz *= airSpinDecay;
    } else {
      // Rolling along the hardwood floor: spin-coupled roll + rolling resistance!
      ball.z = R;
      ball.vz = 0;

      // Contact-patch slip while rolling (so residual backspin/sidespin still visibly brakes or hooks the roll!)
      const slipX = ball.vx - ball.wy * R;
      const slipY = ball.vy + ball.wx * R;
      const slipSpd = Math.hypot(slipX, slipY);
      const grip = cfg.floorSpinGrip ?? 0.38;

      if (slipSpd > 0.15) {
        const pull = Math.min(slipSpd * 0.5, (cfg.floorFriction ?? 0.42) * g * (0.35 + grip * 0.5) * sdt);
        const ux = slipX / slipSpd;
        const uy = slipY / slipSpd;
        ball.vx -= ux * pull;
        ball.vy -= uy * pull;
        ball.wy += (ux * pull * 1.5) / R;
        ball.wx -= (uy * pull * 1.5) / R;
      }

      // Subtle sidespin curl while rolling
      const hSpd = Math.hypot(ball.vx, ball.vy);
      if (hSpd > 0.25 && Math.abs(ball.wz) > 0.2) {
        const curl = clamp(ball.wz * R * grip * 0.55, -5, 5) * sdt;
        const px = -ball.vy / hSpd;
        const py = ball.vx / hSpd;
        ball.vx += px * curl;
        ball.vy += py * curl;
      }

      // Rolling resistance naturally brings ball & spin to rest
      const rollDrag = Math.exp(-(cfg.rollingFriction ?? 1.55) * sdt);
      ball.vx *= rollDrag;
      ball.vy *= rollDrag;
      const rollSpinDrag = Math.exp(-(cfg.spinDecayRoll ?? 1.85) * sdt);
      ball.wx *= rollSpinDrag;
      ball.wy *= rollSpinDrag;
      ball.wz *= rollSpinDrag;

      if (Math.hypot(ball.vx, ball.vy) < 0.08) {
        ball.vx = 0;
        ball.vy = 0;
        ball.wx *= 0.6;
        ball.wy *= 0.6;
        ball.wz *= 0.6;
      }
    }

    // Integrate position
    ball.x += ball.vx * sdt;
    ball.y += ball.vy * sdt;
    ball.z += ball.vz * sdt;

    // Visual seam spinAngle sync
    const totalW = Math.hypot(ball.wx, ball.wy, ball.wz);
    ball.spinAngle = (ball.spinAngle || 0) + sdt * (totalW > 0.5 ? totalW : Math.hypot(ball.vx, ball.vy) * 1.4);

    // Check rim & backboard collisions
    checkHoopCollisions(ball, cfg, events);

    // Check hardwood floor impact
    if (ball.z <= R) {
      ball.z = R;
      const impactVz = Math.abs(ball.vz);
      if (ball.vz < -(cfg.bounceStopVz ?? 1.45)) {
        resolveSurfaceBounce(
          ball,
          0, 0, 1,
          cfg.floorRestitution ?? 0.73,
          cfg.floorFriction ?? 0.42,
          cfg.floorSpinGrip ?? 0.38,
          cfg.spinDecayBounce ?? 0.76,
          cfg,
        );
        ball.bounces = (ball.bounces || 0) + 1;
        events.push({
          kind: 'floor',
          bounceNum: ball.bounces,
          x: ball.x,
          y: ball.y,
          z: R,
          impactVz,
          postVz: ball.vz,
          speed: Math.hypot(ball.vx, ball.vy, ball.vz),
          spin: decomposeBallSpin(ball),
        });
      } else {
        ball.vz = 0;
      }
    }
  }

  return events;
}

// =============================================================================
// 5. RATING-BASED PLAYER REACTION DELAY & TRAJECTORY READ
// =============================================================================
export function computePlayerReactionDelay(player, entity, ball, cfgOverride = null) {
  const cfg = cfgOverride || loadBallPhysicsConfig() || DEFAULT_BALL_PHYSICS_CONFIG;
  const attrs = player?.attrs || {};
  const defIQ = attrs.defIQ ?? 65;
  const offIQ = attrs.offIQ ?? 65;
  const hustle = attrs.hustle ?? 65;
  const steal = attrs.steal ?? 62;

  // Composite awareness (25..99)
  const awareness = clamp(defIQ * 0.36 + offIQ * 0.24 + hustle * 0.26 + steal * 0.14, 25, 99);
  const t = clamp((awareness - 40) / 59, 0, 1);
  let delay = (cfg.reactionMaxSec ?? 0.38) - t * ((cfg.reactionMaxSec ?? 0.38) - (cfg.reactionMinSec ?? 0.09));

  // Facing angle penalty: players looking away from the deflection take longer to pick it up
  if (entity && ball) {
    const toBallAng = Math.atan2((ball.y ?? 25) - (entity.y ?? 25), (ball.x ?? 47) - (entity.x ?? 47));
    const facing = entity.facing ?? 0;
    const diff = Math.abs(Math.atan2(Math.sin(toBallAng - facing), Math.cos(toBallAng - facing)));
    if (diff > 1.35) {
      delay += (cfg.facingAwayPenaltySec ?? 0.11) * clamp((diff - 1.35) / 1.75, 0.25, 1.0);
    }
    // The player who just initiated the deflection already knows where their hand went
    if (ball.lastTouchedBy && entity.id === ball.lastTouchedBy) {
      delay *= 0.70;
    }
  }

  return Math.round(clamp(delay, 0.06, 0.58) * 1000) / 1000;
}

// Predict where the ball will be shortly ahead so reacting players take smart pursuit angles
export function predictLooseBallSpot(ball, lookaheadSec = 0.20, cfgOverride = null) {
  const cfg = cfgOverride || loadBallPhysicsConfig() || DEFAULT_BALL_PHYSICS_CONFIG;
  const drag = Math.exp(-(cfg.airDrag ?? 0.18) * lookaheadSec);
  const px = clamp((ball.x ?? L / 2) + (ball.vx || 0) * lookaheadSec * drag, 0.5, L - 0.5);
  const py = clamp((ball.y ?? W / 2) + (ball.vy || 0) * lookaheadSec * drag, 0.5, W - 0.5);
  return { x: px, y: py };
}

// Simulate a full path trace cleanly (used by Deflection Practice Lab to render exact trajectory & bounces!)
export function simulateBallTrajectoryPreview(initialBall, maxSec = 3.2, dt = 1 / 60, cfgOverride = null) {
  const cfg = cfgOverride || loadBallPhysicsConfig() || DEFAULT_BALL_PHYSICS_CONFIG;
  const b = ensureBallPhysicsState({ ...initialBall, touchHistory: [] });
  const points = [{ x: b.x, y: b.y, z: b.z, speed: Math.hypot(b.vx, b.vy, b.vz), t: 0 }];
  const events = [];
  let t = 0;
  let oob = null;

  while (t < maxSec) {
    const stepEvents = stepLooseBallPhysics(b, dt, cfg);
    t += dt;
    for (const ev of stepEvents) {
      events.push({ ...ev, t: Math.round(t * 100) / 100 });
    }
    const spd = Math.hypot(b.vx, b.vy, b.vz);
    points.push({ x: b.x, y: b.y, z: b.z, speed: spd, t });

    if (!oob && (b.x < 0.25 || b.x > L - 0.25 || b.y < 0.25 || b.y > W - 0.25)) {
      oob = { x: b.x, y: b.y, z: b.z, t: Math.round(t * 100) / 100, lastTouchedSide: b.lastTouchedSide, lastTouchName: b.lastTouchName };
      break;
    }
    if (b.z <= (cfg.ballRadius ?? 0.395) + 0.02 && spd < 0.12) break;
  }

  return { points, events, oob, finalBall: b };
}
