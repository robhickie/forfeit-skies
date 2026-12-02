// Forfeit Skies: airships can't sink into the void.
// Vanilla void damage starts 64 blocks below a dimension's lowest block (Y -128 in the overworld).
// Any Sable sub-level (ship) whose lowest point drops below FLOOR_ABOVE_VOID blocks above that line
// is pushed back up to it and its downward speed is cancelled, so it hangs there and the crew stays safe.
// Sideways and upward movement is left alone, so a working ship can fly off again.
// Without this, a falling ship keeps going until Sable deletes it at Y -10000 (with any graves on it).

const SHIPFLOOR_ABOVE_VOID = 4      // blocks above the void-damage line where ships are held
const SHIPFLOOR_LOG_EVERY = 1200    // ticks between console notes per ship

let $ShipFloorContainer = null
let $ShipFloorHandle = null
let $ShipFloorVec = null
try {
  $ShipFloorContainer = Java.loadClass('dev.ryanhcode.sable.api.sublevel.SubLevelContainer')
  $ShipFloorHandle = Java.loadClass('dev.ryanhcode.sable.api.physics.handle.RigidBodyHandle')
  $ShipFloorVec = Java.loadClass('org.joml.Vector3d')
} catch (e) {
  console.warn('[shipfloor] Sable classes not found, ship floor off: ' + e)
}

const shipFloorLastLog = {}

function forfeitShipFloor(server) {
  let levels = server.getAllLevels().iterator()
  while (levels.hasNext()) {
    let level = levels.next()
    // Sable keeps each level's ship container on the level itself (mixin interface method).
    let container = level['sable$getPlotContainer']()
    if (!container) continue
    let floor = level.getMinBuildHeight() - 64 + SHIPFLOOR_ABOVE_VOID
    let subs = container.getAllSubLevels().iterator()
    while (subs.hasNext()) {
      let sub = subs.next()
      if (sub.isRemoved()) continue
      let box = sub.boundingBox()
      let minY = box.minY()
      if (!(minY < floor)) continue
      let handle = $ShipFloorHandle.of(sub)
      if (!handle || !handle.isValid()) continue

      let vel = handle.getLinearVelocity(new $ShipFloorVec())
      if (vel.y() < 0) handle.addLinearAndAngularVelocity(new $ShipFloorVec(0, -vel.y(), 0), new $ShipFloorVec(0, 0, 0))

      let lift = floor - minY
      if (lift > 0.05) {
        let pose = sub.logicalPose()
        let p = pose.position()
        handle.teleport(new $ShipFloorVec(p.x(), p.y() + lift, p.z()), pose.orientation())
      }

      let id = String(sub.getUniqueId())
      let now = server.tickCount
      if (!shipFloorLastLog[id] || now - shipFloorLastLog[id] > SHIPFLOOR_LOG_EVERY) {
        shipFloorLastLog[id] = now
        let p2 = sub.logicalPose().position()
        console.info(`[shipfloor] holding ${sub.getName() || id} in ${level.dimension} at ${Math.round(p2.x())} ${Math.round(floor)} ${Math.round(p2.z())} (was minY ${minY.toFixed(1)})`)
      }
    }
  }
}

ServerEvents.tick(event => {
  if (!$ShipFloorContainer) return
  try {
    forfeitShipFloor(event.server)
  } catch (e) {
    if (event.server.tickCount % 200 == 0) console.warn('[shipfloor] error: ' + e)
  }
})
