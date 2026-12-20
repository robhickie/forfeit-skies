// Rob's enderman farm in the End (spawners around 274 44 16, set up 2026-12-20).
// Any player hit on an enderman inside the farm area kills it in one blow, so the
// pile can be cleared by hand. It stays a player kill, so XP and looting drops still apply.
// Endermen anywhere else are unchanged.
const ENDERFARM = { dim: 'minecraft:the_end', x: 274, y: 44, z: 16, r: 48 }

EntityEvents.beforeHurt('minecraft:enderman', event => {
  const e = event.entity
  const src = event.source.entity
  if (!src || !src.isPlayer()) return
  if (String(e.level.dimension) !== ENDERFARM.dim) return
  const dx = e.x - ENDERFARM.x, dy = e.y - ENDERFARM.y, dz = e.z - ENDERFARM.z
  if (dx * dx + dy * dy + dz * dz > ENDERFARM.r * ENDERFARM.r) return
  event.setDamage(1000)
})
