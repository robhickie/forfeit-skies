// Rob's enderman farm in the End (spawners around 274 44 16, set up 2026-12-20).
// Cramming damage hits the endermen every tick and keeps them in hit-immunity, so player
// hits got blocked. A player hit on an enderman inside the farm area now clears that
// immunity first (LivingIncomingDamageEvent runs before the immunity check), so every
// hit lands with its normal damage. Endermen anywhere else are unchanged.
const ENDERFARM = { dim: 'minecraft:the_end', x: 274, y: 44, z: 16, r: 48 }

NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', event => {
  const e = event.entity
  if (String(e.type) !== 'minecraft:enderman') return
  const src = event.source.getActual()   // KubeJS's name for DamageSource.getEntity(); .entity is undefined here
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
const ENDERFARM_MAX = 2000
const $EnderfarmStacks = Java.tryLoadClass('com.frikinjay.mobstacker.stack.StackManager')
const $EnderfarmAABB = Java.loadClass('net.minecraft.world.phys.AABB')
const $EnderfarmMan = Java.loadClass('net.minecraft.world.entity.monster.EnderMan')
let enderfarmTotal = 0
let enderfarmPaying = false

function enderfarmInside(e) {
  const dx = e.x - ENDERFARM.x, dy = e.y - ENDERFARM.y, dz = e.z - ENDERFARM.z
  return dx * dx + dy * dy + dz * dz <= ENDERFARM.r * ENDERFARM.r
}

// One tick with 400 deaths froze the server ~0.5 s (2026-12-25 profile: XP orbs, item entities and every mod's drop
// hooks, 400 times). So the killing blow takes ENDERFARM_WAVE of the stack and the rest die in waves, one per tick, by
// the same player and weapon. Drops and XP are collected and come out together at the end, in full piles.
const ENDERFARM_WAVE = 12   // one enderman costs ~1.5 ms with a heavily enchanted sword
const $EnderfarmStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $EnderfarmItem = Java.loadClass('net.minecraft.world.entity.item.ItemEntity')
const $EnderfarmOrb = Java.loadClass('net.minecraft.world.entity.ExperienceOrb')
let enderfarmJobs = []      // stacks still dying: { level, x, y, z, source, left, hit }
let enderfarmLoot = null    // { level, x, y, z, items: [], xp } while a kill is being paid out

function enderfarmFlush() {
  const pay = enderfarmLoot
  enderfarmLoot = null
  if (!pay) return
  console.info('[enderfarm] stack kill paid out: ' + pay.items.reduce((n, st) => n + st.getCount(), 0) + ' items, ' + pay.xp + ' XP')
  pay.items.forEach(st => {
    const pile = st.getMaxStackSize() > 1 ? 64 : 1
    while (!st.isEmpty()) {
      let ent = new $EnderfarmItem(pay.level, pay.x, pay.y, pay.z, st.split(pile))
      ent.setDefaultPickUpDelay()
      pay.level.addFreshEntity(ent)
    }
  })
  if (pay.xp > 0) $EnderfarmOrb.award(pay.level, pay.pos, pay.xp)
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
    if (!enderfarmPaying && enderfarmTotal >= ENDERFARM_MAX && e.tickCount == 0 && !e.hasCustomName() && $EnderfarmStacks.getStackSize(e) <= 1) event.cancel()
  })

  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', event => {
    const e = event.entity
    if (enderfarmPaying || String(e.type) !== 'minecraft:enderman') return
    const src = event.source
    if (!src.getActual() || !src.getActual().isPlayer()) return
    if (String(e.level.dimension) !== ENDERFARM.dim || !enderfarmInside(e)) return
    const size = $EnderfarmStacks.getStackSize(e)
    if (size <= ENDERFARM_WAVE || event.getNewDamage() < e.getHealth() + e.getAbsorptionAmount()) return
    if (!enderfarmLoot) enderfarmLoot = { level: e.level, x: e.x, y: e.y, z: e.z, pos: e.position(), items: [], xp: 0 }
    $EnderfarmStacks.setStackSize(e, ENDERFARM_WAVE)
    enderfarmJobs.push({ level: e.level, x: e.x, y: e.y, z: e.z, source: src, left: size - ENDERFARM_WAVE, hit: e })
  })

  NativeEvents.onEvent('lowest', 'net.neoforged.neoforge.event.entity.living.LivingDropsEvent', event => {
    if (!enderfarmLoot || String(event.entity.type) !== 'minecraft:enderman' || !enderfarmInside(event.entity)) return
    event.drops.forEach(d => {
      const st = d.getItem()
      const same = enderfarmLoot.items.find(o => $EnderfarmStack.isSameItemSameComponents(o, st))
      if (same && st.getMaxStackSize() > 1) same.grow(st.getCount()); else enderfarmLoot.items.push(st.copy())
    })
    event.drops.clear()
  })

  NativeEvents.onEvent('lowest', 'net.neoforged.neoforge.event.entity.living.LivingExperienceDropEvent', event => {
    if (!enderfarmLoot || String(event.entity.type) !== 'minecraft:enderman' || !enderfarmInside(event.entity)) return
    enderfarmLoot.xp += event.getDroppedExperience()
    event.setDroppedExperience(0)
  })

  ServerEvents.tick(event => {
    if (enderfarmJobs.length === 0) return
    const job = enderfarmJobs[0]
    try {
      if (job.hit && job.hit.isAlive()) {   // something saved it: give the stack back
        $EnderfarmStacks.setStackSize(job.hit, ENDERFARM_WAVE + job.left)
        job.left = 0
      }
      job.hit = null
      if (job.left > 0) {
        let n = Math.min(ENDERFARM_WAVE, job.left)
        let e = job.level.createEntity('minecraft:enderman')
        e.setPos(job.x, job.y, job.z)
        e.setSilent(true)
        e.setInvisible(true)
        $EnderfarmStacks.setStackSize(e, n)
        enderfarmPaying = true
        job.left -= n
        e.spawn()
        e.attack(job.source, 100000)
        // No corpses: drops and XP are out already, and a client still draws the eyes and name of an invisible one.
        // One that survives becomes a normal enderman again instead of an invisible one that keeps collecting others.
        if (e.isAlive()) { e.setInvisible(false); e.setSilent(false) } else e.discard()
      }
    } catch (err) {
      console.error('[enderfarm] kill wave failed, ' + job.left + ' endermen not paid out: ' + err)
      job.left = 0
    }
    enderfarmPaying = false
    if (job.left <= 0) enderfarmJobs.shift()
    if (enderfarmJobs.length === 0) enderfarmFlush()
  })
}
