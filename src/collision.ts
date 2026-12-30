import * as T from 'three'
import type { Obstacle } from './sites'

export const OBSTACLE_MARGIN = 0.005
export const CREW_GAP = 0.024

export type SlideMemory = { sign: number; flipLock?: number }

export function walkerRadius(scale: number) {
  return scale * 0.58
}

const pushVec = new T.Vector3()
const stepTarget = new T.Vector3()
const dirVec = new T.Vector3()
const outwardVec = new T.Vector3()
const tangVec = new T.Vector3()
const ccwVec = new T.Vector3()
const candA = new T.Vector3()
const candB = new T.Vector3()
const prevAway = new T.Vector3()
const curAway = new T.Vector3()
const netVec = new T.Vector3()

function moveAlongSphere(from: T.Vector3, unitTangent: T.Vector3, arc: number, out: T.Vector3) {
  return out
    .copy(from)
    .multiplyScalar(Math.cos(arc))
    .addScaledVector(unitTangent, Math.sin(arc))
    .normalize()
}

function pushOut(point: T.Vector3, center: T.Vector3, targetChord: number, fallbackAxis: T.Vector3) {
  pushVec.copy(point).sub(center)
  pushVec.addScaledVector(center, -pushVec.dot(center))
  if (pushVec.lengthSq() < 1e-9) {
    pushVec.copy(fallbackAxis).addScaledVector(center, -fallbackAxis.dot(center))
    if (pushVec.lengthSq() < 1e-9) pushVec.set(0, 1, 0).cross(center)
  }
  pushVec.normalize()
  // Exact great-circle step on the unit sphere so resulting chord distance equals targetChord.
  const angle = 2 * Math.asin(Math.min(0.999, targetChord * 0.5))
  point
    .copy(center)
    .multiplyScalar(Math.cos(angle))
    .addScaledVector(pushVec, Math.sin(angle))
    .normalize()
}

function maxPenetration(
  point: T.Vector3,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  companion?: T.Vector3,
  companionDist = 0,
) {
  let worst = 0
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i]
    const min = ob.radius + bodyRadius + OBSTACLE_MARGIN
    const d = ob.center.distanceTo(point)
    if (d < min && min - d > worst) worst = min - d
  }
  if (companion && companionDist > 0) {
    const d = companion.distanceTo(point)
    if (d < companionDist && companionDist - d > worst) worst = companionDist - d
  }
  return worst
}

// Gently push `cand` outward from overlapping obstacles while strictly staying on the same
// side of each obstacle as `anchor` (prevents ever flipping/teleporting across an obstacle center).
function relaxLocal(
  cand: T.Vector3,
  anchor: T.Vector3,
  maxPushPerPass: number,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  fallbackAxis: T.Vector3,
  companion?: T.Vector3,
  companionDist = 0,
) {
  for (let pass = 0; pass < 4; pass++) {
    let shifted = false
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i]
      const min = ob.radius + bodyRadius + OBSTACLE_MARGIN
      const d = ob.center.distanceTo(cand)
      if (d < min) {
        prevAway.copy(anchor).sub(ob.center)
        curAway.copy(cand).sub(ob.center)
        // If cand wandered past the obstacle center relative to anchor, push back toward anchor's side.
        const useAnchorSide = curAway.dot(prevAway) <= 1e-6 || d < 1e-5
        pushVec.copy(useAnchorSide ? prevAway : curAway)
        pushVec.addScaledVector(cand, -pushVec.dot(cand))
        if (pushVec.lengthSq() < 1e-10) {
          pushVec.copy(fallbackAxis).addScaledVector(cand, -fallbackAxis.dot(cand))
          if (pushVec.lengthSq() < 1e-10) pushVec.set(0, 1, 0).cross(cand)
        }
        pushVec.normalize()
        const push = Math.min(min - d + 0.0012, maxPushPerPass)
        moveAlongSphere(cand, pushVec, push, cand)
        shifted = true
      }
    }
    if (companion && companionDist > 0) {
      const d = companion.distanceTo(cand)
      if (d < companionDist) {
        prevAway.copy(anchor).sub(companion)
        curAway.copy(cand).sub(companion)
        const useAnchorSide = curAway.dot(prevAway) <= 1e-6 || d < 1e-5
        pushVec.copy(useAnchorSide ? prevAway : curAway)
        pushVec.addScaledVector(cand, -pushVec.dot(cand))
        if (pushVec.lengthSq() < 1e-10) {
          pushVec.copy(fallbackAxis).addScaledVector(cand, -fallbackAxis.dot(cand))
        }
        if (pushVec.lengthSq() > 1e-10) {
          pushVec.normalize()
          const push = Math.min(companionDist - d + 0.0012, maxPushPerPass)
          moveAlongSphere(cand, pushVec, push, cand)
          shifted = true
        }
      }
    }
    if (!shifted) break
  }
}

export function isClearOnSphere(
  point: T.Vector3,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  companion?: T.Vector3,
  companionDist = 0,
  extraMargin = 0,
) {
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i]
    const min = ob.radius + bodyRadius + OBSTACLE_MARGIN + extraMargin
    if (ob.center.distanceToSquared(point) < min * min) return false
  }
  if (companion && companionDist > 0) {
    const min = companionDist + extraMargin
    if (companion.distanceToSquared(point) < min * min) return false
  }
  return true
}

function tryTangentCandidate(
  pos: T.Vector3,
  moveDir: T.Vector3,
  intentDir: T.Vector3,
  arc: number,
  curPen: number,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  fallbackAxis: T.Vector3,
  companion: T.Vector3 | undefined,
  companionDist: number,
  out: T.Vector3,
  allowBackslide = false,
) {
  moveAlongSphere(pos, moveDir, arc, out)
  relaxLocal(out, pos, arc * 1.65 + 0.003, obstacles, bodyRadius, fallbackAxis, companion, companionDist)
  const jump = out.distanceTo(pos)
  if (jump > arc * 2.5 + 0.004) return false
  const pen = maxPenetration(out, obstacles, bodyRadius, companion, companionDist)
  const clear = pen <= 0.0022 || (curPen > 0.0022 && pen < curPen - 1e-5)
  if (!clear) return false
  if (!allowBackslide) {
    if (jump < arc * 0.24) return false
    netVec.copy(out).sub(pos)
    // Reject corner rebounds that bounce backward opposite intended motion (prevents 60Hz trembling).
    if (netVec.dot(intentDir) < -arc * 0.16) return false
  }
  return true
}

// Find the primary blocking obstacle/companion for a tentative step `probe`.
function findBlocker(
  probe: T.Vector3,
  pos: T.Vector3,
  dir: T.Vector3,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  companion?: T.Vector3,
  companionDist = 0,
): { center: T.Vector3; pen: number } | null {
  let bestCenter: T.Vector3 | null = null
  let bestPen = 0
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i]
    const min = ob.radius + bodyRadius + OBSTACLE_MARGIN
    const d = ob.center.distanceTo(probe)
    if (d < min) {
      outwardVec.copy(pos).sub(ob.center)
      outwardVec.addScaledVector(pos, -outwardVec.dot(pos))
      const inward = outwardVec.lengthSq() > 1e-10 ? -dir.dot(outwardVec.normalize()) : 1
      const score = (min - d) + Math.max(0, inward) * 0.02
      if (score > bestPen) {
        bestPen = score
        bestCenter = ob.center
      }
    }
  }
  if (companion && companionDist > 0) {
    const d = companion.distanceTo(probe)
    if (d < companionDist) {
      const score = companionDist - d + 0.01
      if (score > bestPen) {
        bestPen = score
        bestCenter = companion
      }
    }
  }
  return bestCenter ? { center: bestCenter, pen: bestPen } : null
}

// Execute one small bounded sliding sub-step from `pos` toward `target` (arc <= maxSubStep).
// Returns: 1 = moved freely (no blocker), 2 = slid around blocker, 0 = blocked cleanly in corner.
function advanceSubStep(
  pos: T.Vector3,
  target: T.Vector3,
  stepBudget: number,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  fallbackAxis: T.Vector3,
  companion: T.Vector3 | undefined,
  companionDist: number,
  memory?: SlideMemory,
): 0 | 1 | 2 {
  const dot = Math.max(-1, Math.min(1, pos.dot(target)))
  const remain = Math.acos(dot)
  if (remain < 1e-5) return 0

  dirVec.copy(target).addScaledVector(pos, -dot)
  if (dirVec.lengthSq() < 1e-10) return 0
  dirVec.normalize()

  const arc = Math.min(stepBudget, remain)
  const curPen = maxPenetration(pos, obstacles, bodyRadius, companion, companionDist)

  // Fast path: check direct step first.
  moveAlongSphere(pos, dirVec, arc, candA)
  const blocker = findBlocker(candA, pos, dirVec, obstacles, bodyRadius, companion, companionDist)
  if (!blocker) {
    pos.copy(candA)
    return 1
  }

  // Compute outward surface normal strictly anchored at `pos` (never across blocker center).
  outwardVec.copy(pos).sub(blocker.center)
  outwardVec.addScaledVector(pos, -outwardVec.dot(pos))
  if (outwardVec.lengthSq() < 1e-10) {
    outwardVec.copy(fallbackAxis).addScaledVector(pos, -fallbackAxis.dot(pos))
    if (outwardVec.lengthSq() < 1e-10) outwardVec.set(0, 1, 0).cross(pos)
  }
  outwardVec.normalize()

  // Unit tangent circling counter-clockwise around the blocker on the sphere surface.
  ccwVec.crossVectors(pos, outwardVec).normalize()
  const sideDot = dirVec.dot(ccwVec)
  const inward = -dirVec.dot(outwardVec)

  // If moving away from the blocker, just take the relaxed direct step.
  if (
    inward <= 0 &&
    tryTangentCandidate(pos, dirVec, dirVec, arc, curPen, obstacles, bodyRadius, fallbackAxis, companion, companionDist, candA)
  ) {
    pos.copy(candA)
    return 2
  }

  // Choose preferred perimeter slide sign consistently (avoid dead-center oscillation).
  const locked = (memory?.flipLock ?? 0) > 0
  let sign: number
  if (locked && memory && memory.sign !== 0) {
    sign = memory.sign
  } else if (Math.abs(sideDot) > 0.16) {
    sign = sideDot >= 0 ? 1 : -1
  } else if (memory && memory.sign !== 0) {
    sign = memory.sign
  } else {
    sign = sideDot >= 0 ? 1 : -1
  }
  if (memory) memory.sign = sign

  // Glide briskly along the curved obstacle perimeter so characters smoothly round props instead of snagging.
  const slideArc = arc * (Math.abs(sideDot) > 0.16 ? Math.max(0.68, Math.abs(sideDot)) : 0.82)
  tangVec.copy(ccwVec).multiplyScalar(sign)
  if (
    tryTangentCandidate(pos, tangVec, dirVec, slideArc, curPen, obstacles, bodyRadius, fallbackAxis, companion, companionDist, candA)
  ) {
    pos.copy(candA)
    return 2
  }

  // Primary slide side is blocked by a neighboring obstacle (corner): only try the opposite side
  // if not flip-locked (prevents left-right 60Hz trembling between two obstacles).
  if (!locked) {
    tangVec.copy(ccwVec).multiplyScalar(-sign)
    if (
      tryTangentCandidate(
        pos,
        tangVec,
        dirVec,
        slideArc * 0.85,
        curPen,
        obstacles,
        bodyRadius,
        fallbackAxis,
        companion,
        companionDist,
        candB,
      )
    ) {
      if (memory) {
        memory.sign = -sign
        memory.flipLock = 14
      }
      pos.copy(candB)
      return 2
    }
  }

  // If we started slightly overlapping an obstacle, gently step directly outward without teleporting.
  if (curPen > 0.0022) {
    if (
      tryTangentCandidate(
        pos,
        outwardVec,
        outwardVec,
        Math.min(arc, curPen),
        curPen,
        obstacles,
        bodyRadius,
        fallbackAxis,
        companion,
        companionDist,
        candA,
        true,
      )
    ) {
      pos.copy(candA)
      return 2
    }
  }

  // Wedged cleanly between obstacles: hold position rock-steady rather than trembling or teleporting.
  return 0
}

// Project a unit-sphere position outside every obstacle and optional companion.
// Used for spawn/reset/site placement — never for mid-walk stepping across an obstacle.
export function resolveOnSphere(
  point: T.Vector3,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  fallbackAxis: T.Vector3,
  companion?: T.Vector3,
  companionDist = 0,
  passes = 8,
) {
  point.normalize()
  for (let pass = 0; pass < passes; pass++) {
    let shifted = false
    for (const ob of obstacles) {
      const min = ob.radius + bodyRadius + OBSTACLE_MARGIN
      if (ob.center.distanceToSquared(point) < min * min) {
        pushOut(point, ob.center, min + 0.002, fallbackAxis)
        shifted = true
      }
    }
    if (companion && companionDist > 0 && point.distanceToSquared(companion) < companionDist * companionDist) {
      pushOut(point, companion, companionDist + 0.002, fallbackAxis)
      shifted = true
    }
    if (!shifted) break
  }
  return point
}

// Constrain a direct manual WASD/drag step on the sphere so planet rotation itself slides
// smoothly around obstacles and stops cleanly in tight corners (never driving through obstacle centers).
export function slideOnSphere(
  current: T.Vector3,
  proposed: T.Vector3,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  fallbackAxis: T.Vector3,
  memory?: SlideMemory,
  out = current,
) {
  const totalArc = Math.acos(Math.max(-1, Math.min(1, current.dot(proposed))))
  out.copy(current).normalize()
  if (totalArc < 1e-6) return out

  if (memory?.flipLock) memory.flipLock = Math.max(0, memory.flipLock - 1)
  const maxSubStep = 0.01
  const steps = Math.min(18, Math.max(1, Math.ceil(totalArc / maxSubStep)))
  const perStep = Math.min(maxSubStep, totalArc / steps)
  let remaining = totalArc
  let hitBlocker = false
  for (let i = 0; i < steps && remaining > 1e-5; i++) {
    const budget = Math.min(perStep, remaining)
    const res = advanceSubStep(out, proposed, budget, obstacles, bodyRadius, fallbackAxis, undefined, 0, memory)
    if (res !== 1) hitBlocker = true
    if (res === 0) break
    remaining -= budget
  }
  if (!hitBlocker && memory) {
    memory.sign = 0
    memory.flipLock = 0
  }
  if (out.distanceTo(current) < 0.0008) out.copy(current).normalize()
  return out
}

// Advance along the sphere in bounded tangent-sliding sub-steps so walkers smoothly curve
// around obstacles at physical speed and never cut through or teleport across them.
export function stepOnSphere(
  current: T.Vector3,
  target: T.Vector3,
  alpha: number,
  obstacles: readonly Obstacle[],
  bodyRadius: number,
  fallbackAxis: T.Vector3,
  companion?: T.Vector3,
  companionDist = 0,
  out = current,
  maxArc = 0.085,
  memory?: SlideMemory,
) {
  if (memory?.flipLock) memory.flipLock = Math.max(0, memory.flipLock - 1)
  stepTarget.copy(target).normalize()
  resolveOnSphere(stepTarget, obstacles, bodyRadius, fallbackAxis, companion, companionDist)

  const totalDist = Math.acos(Math.max(-1, Math.min(1, current.dot(stepTarget))))
  out.copy(current).normalize()
  if (totalDist < 1e-5) return out

  const frameBudget = Math.min(maxArc, totalDist * Math.max(0, Math.min(1, alpha)))
  if (frameBudget < 1e-5) return out

  const maxSubStep = 0.01
  const steps = Math.min(16, Math.max(1, Math.ceil(frameBudget / maxSubStep)))
  const perStep = frameBudget / steps
  let moved = 0
  let hitBlocker = false
  for (let i = 0; i < steps && moved < frameBudget - 1e-5; i++) {
    const budget = Math.min(perStep, frameBudget - moved)
    const res = advanceSubStep(out, stepTarget, budget, obstacles, bodyRadius, fallbackAxis, companion, companionDist, memory)
    if (res !== 1) hitBlocker = true
    if (res === 0) break
    moved += budget
  }
  if (!hitBlocker && memory) {
    memory.sign = 0
    memory.flipLock = 0
  }
  return out
}
