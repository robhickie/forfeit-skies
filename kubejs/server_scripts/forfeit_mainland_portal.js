// Forfeit Skies: one fixed portal between the island Overworld and The Mainland (forfeit:mainland), Rob 2026-12-21.
// The Mainland is a separate dimension with normal terrain (kubejs/data/forfeit/dimension/mainland.json).
// Each portal is a box: a player whose feet are inside it is sent to the other side's arrival spot, which is
// beside (not inside) the other portal, so nobody bounces back. The frames are built by hand (or by command).
// Change a box or arrival spot: edit MAINLAND_PORTALS, upload, `kubejs reload server-scripts`.
// MAINLAND_PORTALS_ENABLED false = portals do nothing (frames stay).
const MAINLAND_PORTALS_ENABLED = true
const MAINLAND_PORTALS = [
  {
    name: 'to The Mainland',
    dim: 'minecraft:overworld',
    // by world spawn, spot chosen by Rob 2026-12-21; frame of bedrock (unbreakable, Rob), walk through heading east
    box: { x1: 238, y1: 302, z1: 322, x2: 238, y2: 305, z2: 324 },
    to: { dim: 'forfeit:mainland', x: -1010.5, y: 67, z: -1663.5, yaw: 90 }
  },
  {
    name: 'to the Sky Islands',
    dim: 'forfeit:mainland',
    // Mainland plains (Y 66 stone-brick platform x -1013..-1005, z -1668..-1660)
    box: { x1: -1009, y1: 67, z1: -1665, x2: -1009, y2: 70, z2: -1663 },
    to: { dim: 'minecraft:overworld', x: 236.5, y: 302, z: 323.5, yaw: 90 }
  }
]
const MAINLAND_COOLDOWN_TICKS = 60 // after a trip, ignore portals for 3 s
const mainlandLastTrip = {}

function mainlandInBox(p, b) {
  const x = Math.floor(p.x), y = Math.floor(p.y + 0.1), z = Math.floor(p.z)
  return x >= Math.min(b.x1, b.x2) && x <= Math.max(b.x1, b.x2) &&
         y >= Math.min(b.y1, b.y2) && y <= Math.max(b.y1, b.y2) &&
         z >= Math.min(b.z1, b.z2) && z <= Math.max(b.z1, b.z2)
}

ServerEvents.tick(event => {
  if (!MAINLAND_PORTALS_ENABLED) return
  const server = event.server
  const now = server.tickCount
  if (now % 5 != 0) return
  const players = server.players
  for (let i = 0; i < players.size(); i++) {
    let p = players.get(i)
    let dim = String(p.level.dimension)
    for (let j = 0; j < MAINLAND_PORTALS.length; j++) {
      let portal = MAINLAND_PORTALS[j]
      if (portal.dim !== dim) continue
      // portal particles near anyone standing close (cheap: only when a player is within 16 blocks)
      let b = portal.box
      let cx = (b.x1 + b.x2) / 2 + 0.5, cy = (b.y1 + b.y2) / 2 + 0.5, cz = (b.z1 + b.z2) / 2 + 0.5
      if (now % 10 == 0 && Math.abs(p.x - cx) < 16 && Math.abs(p.z - cz) < 16 && Math.abs(p.y - cy) < 16) {
        server.runCommandSilent(`execute in ${dim} run particle minecraft:portal ${cx} ${cy} ${cz} ` +
          `${Math.abs(b.x2 - b.x1) / 2 + 0.3} ${Math.abs(b.y2 - b.y1) / 2 + 0.3} ${Math.abs(b.z2 - b.z1) / 2 + 0.3} 0.2 40`)
      }
      if (!mainlandInBox(p, b)) continue
      let key = String(p.uuid)
      if (mainlandLastTrip[key] && now - mainlandLastTrip[key] < MAINLAND_COOLDOWN_TICKS) continue
      if (p.isPassenger()) p.stopRiding()
      let t = portal.to
      mainlandLastTrip[key] = now
      server.runCommandSilent(`execute in ${t.dim} run tp ${key} ${t.x} ${t.y} ${t.z} ${t.yaw} 0`)
      server.runCommandSilent(`execute in ${t.dim} run playsound minecraft:block.portal.travel player ${p.username} ${t.x} ${t.y} ${t.z} 0.4 1`)
      console.info(`[mainland_portal] ${p.username} went ${portal.name}`)
      break
    }
  }
})
