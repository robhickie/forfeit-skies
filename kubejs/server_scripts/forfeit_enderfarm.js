// Rob's enderman farm in the End (spawners around 274 44 16, set up 2026-12-20).
// Cramming damage hits the endermen every tick and keeps them in hit-immunity, so player
// hits got blocked. A player hit on an enderman inside the farm area now clears that
// immunity first (LivingIncomingDamageEvent runs before the immunity check), so every
// hit lands with its normal damage. Endermen anywhere else are unchanged.
const ENDERFARM = { dim: 'minecraft:the_end', x: 274, y: 44, z: 16, r: 48 }

NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', event => {
  const e = event.entity
  if (String(e.type) !== 'minecraft:enderman') return
  const src = event.source.entity
  if (!src || !src.isPlayer()) return
  if (String(e.level.dimension) !== ENDERFARM.dim) return
  const dx = e.x - ENDERFARM.x, dy = e.y - ENDERFARM.y, dz = e.z - ENDERFARM.z
  if (dx * dx + dy * dy + dz * dz > ENDERFARM.r * ENDERFARM.r) return
  e.invulnerableTime = 0
})
