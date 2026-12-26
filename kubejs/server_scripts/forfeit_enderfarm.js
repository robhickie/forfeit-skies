// The mob farms (two of Rob's, one of Barry's). Everything here only touches the listed mobs inside the listed areas.
//  end:  enderman farm in the End (spawners around 274 44 16, set up 2026-12-20)
//  base: witch / wither skeleton / zombified piglin farm at his base (spawners 273-275 266 1328-1330, belts y 261,
//        pit y 257, added 2026-12-25)
//  barry: Barry's blaze / zombified piglin / vindicator / wither skeleton / witch farm (spawners 918-919 35 1190-1192,
//        belts y 31, kill slot 924 30 1190-1192, added 2026-12-26)
// wake: give the mobs their AI back (the End spawners have the Rune of Stupor). MobStacker never stacks mobs without
// AI. The base farm keeps them without AI, so witches don't throw potions, and is stacked by mobfarmStack() instead.
// Farms without wake also: strip ordinary gear and turn babies away (only identical adults stack, and nearly every
// skeleton and piglin spawns with different gear).
// max: spawning pauses at this many mobs in total, stacks counted in full. Barry's is lower because his spawners have
// Echoing 3: every mob drops 4x the loot and XP.
const MOBFARMS = [
  { name: 'enderfarm', dim: 'minecraft:the_end', x: 274, y: 44, z: 16, r: 48, max: 2000, wake: true, mobs: ['minecraft:enderman'] },
  { name: 'basefarm', dim: 'minecraft:overworld', x: 274, y: 262, z: 1326, r: 20, max: 2000, wake: false, mobs: ['minecraft:witch', 'minecraft:wither_skeleton', 'minecraft:zombified_piglin'] },
  { name: 'barryfarm', dim: 'minecraft:overworld', x: 921, y: 32, z: 1191, r: 14, max: 1000, wake: false, mobs: ['minecraft:blaze', 'minecraft:zombified_piglin', 'minecraft:vindicator', 'minecraft:wither_skeleton', 'minecraft:witch'] }
]
MOBFARMS.forEach(f => {
  f.total = 0
  f.jobs = []      // stacks still dying: { type, level, x, y, z, source, left, hit }
  f.loot = null    // { level, x, y, z, pos, items: [], xp } while a kill is being paid out
  f.piles = []     // piles of loot still to drop: { level, x, y, z, stack }
})

function mobfarmInside(f, e) {
  if (String(e.level.dimension) !== f.dim) return false
  const dx = e.x - f.x, dy = e.y - f.y, dz = e.z - f.z
  return dx * dx + dy * dy + dz * dz <= f.r * f.r
}

function mobfarmOf(e) {
  const type = String(e.type)
  return MOBFARMS.find(f => f.mobs.indexOf(type) >= 0 && mobfarmInside(f, e))
}

// Cramming damage hits the mobs every tick and keeps them in hit-immunity, so player hits got blocked. A player hit
// clears that immunity first (LivingIncomingDamageEvent runs before the immunity check), so every hit lands.
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', event => {
  const f = mobfarmOf(event.entity)
  if (!f) return
  const src = event.source.getActual()   // KubeJS's name for DamageSource.getEntity(); .entity is undefined here
  if (src && src.isPlayer()) event.entity.invulnerableTime = 0
})

// Stacks (2026-12-24): MobStacker (server only, rules in world/serverconfig/mobstacker-rules.json) merges the farm's
// mobs into "Enderman x400" and one kill drops the loot and XP of the whole stack. Without MobStacker installed, or
// without a rule for the farm, nothing below stacks.
const $MobfarmStacks = Java.tryLoadClass('com.frikinjay.mobstacker.stack.StackManager')
const $MobfarmCompat = Java.tryLoadClass('com.frikinjay.mobstacker.stack.McCompat')
const $MobfarmSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
const $MobfarmAABB = Java.loadClass('net.minecraft.world.phys.AABB')
const $MobfarmMob = Java.loadClass('net.minecraft.world.entity.Mob')
const $MobfarmStack = Java.loadClass('net.minecraft.world.item.ItemStack')
const $MobfarmItem = Java.loadClass('net.minecraft.world.entity.item.ItemEntity')
const $MobfarmOrb = Java.loadClass('net.minecraft.world.entity.ExperienceOrb')
let mobfarmPaying = false

// One tick with 400 deaths froze the server ~0.5 s (2026-12-25 profile: XP orbs, item entities and every mod's drop
// hooks, 400 times). So the killing blow takes one of the stack and the rest die in waves of MOBFARM_WAVE by the same
// player and weapon, as many waves per tick as fit in MOBFARM_MS. One each, because a cleaving sword hits every stack in
// the same tick. Drops and XP are collected; the loot then lands in full piles, MOBFARM_PILES per tick.
const MOBFARM_WAVE = 4
const MOBFARM_MS = 12      // a full tick is 50 ms and the rest of the server needs ~30
const MOBFARM_PILES = 15
// Apothic Spawners' Echoing (extra loot and XP) is a number on each spawned mob; the wave mobs have to get it too.
const MOBFARM_ECHO = 'apothic_spawners:echoing'

function mobfarmFlush(f) {
  const pay = f.loot
  f.loot = null
  if (!pay || (pay.items.length === 0 && pay.xp <= 0)) return
  if (pay.big) console.info('[' + f.name + '] stack kill paid out: ' + pay.items.reduce((n, st) => n + st.getCount(), 0) + ' items, ' + pay.xp + ' XP')
  pay.items.forEach(st => {
    const pile = st.getMaxStackSize() > 1 ? 64 : 1
    while (!st.isEmpty()) {
      f.piles.push({ level: pay.level, x: pay.x, y: pay.y, z: pay.z, stack: st.split(pile) })
    }
  })
  if (pay.xp > 0) $MobfarmOrb.award(pay.level, pay.pos, pay.xp)
}

function mobfarmDrop(f) {
  f.piles.splice(0, MOBFARM_PILES).forEach(p => {
    let ent = new $MobfarmItem(p.level, p.x, p.y, p.z, p.stack)
    ent.setDefaultPickUpDelay()
    p.level.addFreshEntity(ent)
  })
}

function mobfarmKill(f) {
  const start = Date.now()
  do { mobfarmWave(f) } while (f.jobs.length > 0 && Date.now() - start < MOBFARM_MS)
}

// Ordinary gear (vanilla's 8.5% drop chance) goes. Guaranteed drops (picked up or boss gear) and backpacks stay, and
// those mobs stay single. Only single mobs: MobStacker splits a stack when its gear changes.
function mobfarmStrip(e) {
  if (e.hasCustomName() || $MobfarmStacks.getStackSize(e) > 1) return
  e.setCanPickUpLoot(false)
  e.setLeftHanded(false)
  const worn = []
  $MobfarmSlot.values().forEach(slot => { if (!e.getItemBySlot(slot).isEmpty()) worn.push(slot) })
  if (worn.some(slot => $MobfarmCompat.isPreservedDrop(e, slot) || String(e.getItemBySlot(slot).getId()).startsWith('sophisticatedbackpacks:'))) return
  worn.forEach(slot => e.setItemSlot(slot, $MobfarmStack.EMPTY))
}

// MobStacker skips mobs without AI. Switch it on, let MobStacker merge, switch it off again, all inside one tick, so
// none of them ever gets to act. Mobs that do have AI sit this out, or the two kinds would merge.
function mobfarmStack(mobs) {
  const still = mobs.filter(e => e.isAlive() && e.isNoAi())
  const awake = mobs.filter(e => e.isAlive() && !e.isNoAi() && $MobfarmStacks.getCanStack(e))
  try {
    still.forEach(e => mobfarmStrip(e))
    awake.forEach(e => $MobfarmStacks.setCanStack(e, false))
    still.forEach(e => e.setNoAi(false))
    still.forEach(e => { if (e.isAlive()) $MobfarmStacks.tryStack(e) })
  } catch (err) {
    console.error('[mobfarm] stacking failed: ' + err)
  }
  still.forEach(e => e.setNoAi(true))
  awake.forEach(e => $MobfarmStacks.setCanStack(e, true))
}

function mobfarmCount(f, server) {
  const box = new $MobfarmAABB(f.x - f.r, f.y - f.r, f.z - f.r, f.x + f.r, f.y + f.r, f.z + f.r)
  const mobs = []
  server.getLevel(f.dim).getEntitiesOfClass($MobfarmMob, box).forEach(e => { if (mobfarmOf(e) === f) mobs.push(e) })
  if (!f.wake) mobfarmStack(mobs)
  let n = 0
  mobs.forEach(e => { if (e.isAlive()) n += $MobfarmStacks.getStackSize(e) })
  f.total = n
}

function mobfarmWave(f) {
  const job = f.jobs[0]
  try {
    if (job.hit && job.hit.isAlive()) {   // something saved it: give the stack back
      $MobfarmStacks.setStackSize(job.hit, 1 + job.left)
      job.left = 0
    }
    job.hit = null
    if (job.left > 0) {
      let n = Math.min(MOBFARM_WAVE, job.left)
      let e = job.level.createEntity(job.type)
      e.setPos(job.x, job.y, job.z)
      e.setSilent(true)
      e.setInvisible(true)
      if (job.echo > 0) e.persistentData.putInt(MOBFARM_ECHO, job.echo)
      mobfarmPaying = true
      job.left -= n
      e.spawn()
      // The size comes after spawning: mods hand out armour as a mob joins, and MobStacker splits a stack when its gear
      // changes, which left groups of 3 alive (2026-12-25).
      if (!f.wake) mobfarmStrip(e)
      $MobfarmStacks.setStackSize(e, n)
      e.attack(job.source, 100000)
      // No corpses: drops and XP are out already, and a client still draws the eyes and name of an invisible one.
      // One that survives becomes a normal mob again instead of an invisible one that keeps collecting others.
      if (e.isAlive()) { e.setInvisible(false); e.setSilent(false) } else e.discard()
    }
  } catch (err) {
    console.error('[' + f.name + '] kill wave failed, ' + job.left + ' mobs not paid out: ' + err)
    job.left = 0
  }
  mobfarmPaying = false
  if (job.left <= 0) f.jobs.shift()
  if (f.jobs.length === 0) mobfarmFlush(f)
}

if ($MobfarmStacks) {
  ServerEvents.tick(event => {
    MOBFARMS.forEach(f => {
      if (event.server.tickCount % 20 == 0) mobfarmCount(f, event.server)   // once a second, so a kill makes room straight away
      if (f.piles.length > 0) mobfarmDrop(f)
      if (f.jobs.length > 0) mobfarmKill(f)
      else if (f.loot) mobfarmFlush(f)   // only small stacks died: they have no waves to wait for
    })
  })

  MOBFARMS.forEach(farm => farm.mobs.forEach(type => {
    EntityEvents.spawned(type, event => {
      const e = event.entity
      if (mobfarmOf(e) !== farm) return
      if (farm.wake && e.isNoAi()) e.setNoAi(false)
      if (!farm.wake && !mobfarmPaying && e.isNoAi() && e.isBaby()) { event.cancel(); return }
      // Only fresh, single mobs are turned away: stacks and named ones loading in with the chunk always stay.
      if (!mobfarmPaying && farm.total >= farm.max && e.tickCount == 0 && !e.hasCustomName() && $MobfarmStacks.getStackSize(e) <= 1) event.cancel()
    })
  }))

  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', event => {
    if (mobfarmPaying) return
    const e = event.entity
    const src = event.source
    const f = mobfarmOf(e)
    if (!f) return
    const by = String(src.getType())
    if (by === 'genericKill' || by === 'outOfWorld') return   // /kill and the void: MobStacker removes the stack itself
    if (event.getNewDamage() < e.getHealth() + e.getAbsorptionAmount()) return
    if (!f.loot) f.loot = { level: e.level, x: e.x, y: e.y, z: e.z, pos: e.position(), items: [], xp: 0, big: false }
    const size = $MobfarmStacks.getStackSize(e)
    if (size <= MOBFARM_WAVE) return   // MobStacker pays these out at once
    f.loot.big = true
    if (!src.getActual() || !src.getActual().isPlayer()) console.info('[' + f.name + '] stack of ' + size + ' ' + String(e.type) + ' killed by ' + by + ', not a player')
    $MobfarmStacks.setStackSize(e, 1)
    f.jobs.push({ type: String(e.type), level: e.level, x: e.x, y: e.y, z: e.z, source: src, left: size - 1, hit: e, echo: e.persistentData.getInt(MOBFARM_ECHO) })
  })

  NativeEvents.onEvent('lowest', 'net.neoforged.neoforge.event.entity.living.LivingDropsEvent', event => {
    const f = mobfarmOf(event.entity)
    if (!f || !f.loot) return
    event.drops.forEach(d => {
      const st = d.getItem()
      const same = f.loot.items.find(o => $MobfarmStack.isSameItemSameComponents(o, st))
      if (same && st.getMaxStackSize() > 1) same.grow(st.getCount()); else f.loot.items.push(st.copy())
    })
    event.drops.clear()
  })

  NativeEvents.onEvent('lowest', 'net.neoforged.neoforge.event.entity.living.LivingExperienceDropEvent', event => {
    const f = mobfarmOf(event.entity)
    if (!f || !f.loot) return
    f.loot.xp += event.getDroppedExperience()
    event.setDroppedExperience(0)
  })

  // Knowledge of the Ages turns drops into XP orbs that it puts in the world itself, several per wave, so the XP lay
  // around in many orbs (2026-12-25). While a kill is being paid out they join the one payout instead.
  EntityEvents.spawned('minecraft:experience_orb', event => {
    const orb = event.entity
    const f = MOBFARMS.find(o => o.loot && mobfarmInside(o, orb))
    if (!f) return
    f.loot.xp += orb.getValue()
    event.cancel()
  })
}

// Born in Chaos: 15% of zombie deaths (zombified piglins count) leave a live Corpse Maggot. Not in the farms.
EntityEvents.spawned('born_in_chaos_v1:maggot', event => {
  if (MOBFARMS.some(f => mobfarmInside(f, event.entity))) event.cancel()
})
