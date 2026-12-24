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

// Stacks (2026-12-24): MobStacker (server only, rules in world/serverconfig/mobstacker-rules.json) merges the farm's
// endermen into "Enderman x400" and one kill drops the loot and XP of the whole stack. It never stacks mobs without AI
// and has no overall limit, so here farm endermen get their AI back (the spawners have the Rune of Stupor) and
// spawning pauses at ENDERFARM_MAX endermen in total. Without MobStacker installed nothing below runs.
const ENDERFARM_MAX = 800
const $EnderfarmStacks = Java.tryLoadClass('com.frikinjay.mobstacker.stack.StackManager')
const $EnderfarmAABB = Java.loadClass('net.minecraft.world.phys.AABB')
const $EnderfarmMan = Java.loadClass('net.minecraft.world.entity.monster.EnderMan')
let enderfarmTotal = 0

function enderfarmInside(e) {
  const dx = e.x - ENDERFARM.x, dy = e.y - ENDERFARM.y, dz = e.z - ENDERFARM.z
  return dx * dx + dy * dy + dz * dz <= ENDERFARM.r * ENDERFARM.r
}

if ($EnderfarmStacks) {
  // Recount once a second, so a kill makes room straight away.
  ServerEvents.tick(event => {
    if (event.server.tickCount % 20 != 0) return
    const f = ENDERFARM
    const box = new $EnderfarmAABB(f.x - f.r, f.y - f.r, f.z - f.r, f.x + f.r, f.y + f.r, f.z + f.r)
    let n = 0
    event.server.getLevel(f.dim).getEntitiesOfClass($EnderfarmMan, box).forEach(e => { n += $EnderfarmStacks.getStackSize(e) })
    enderfarmTotal = n
  })

  EntityEvents.spawned('minecraft:enderman', event => {
    const e = event.entity
    if (String(event.level.dimension) !== ENDERFARM.dim || !enderfarmInside(e)) return
    if (e.isNoAi()) e.setNoAi(false)
    // Only fresh, single endermen are turned away: stacks and named ones loading in with the chunk always stay.
    if (enderfarmTotal >= ENDERFARM_MAX && e.tickCount == 0 && !e.hasCustomName() && $EnderfarmStacks.getStackSize(e) <= 1) event.cancel()
  })
}
