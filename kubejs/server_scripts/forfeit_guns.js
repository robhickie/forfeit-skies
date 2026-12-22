// Forfeit Skies: TaCZ gun balance (server only).
// Lag: nothing here ticks or scans. The damage part runs only when a TaCZ bullet hits an
// entity; the recipe part runs once while the server loads its recipes.
//
// config/tacz-server.toml sets the general level (damage 0.8, armour-ignore 0.5),
// which is what normal mobs take and what gun tooltips show. This file adjusts headshots, players and bosses:
const GUNS = {
  headshot: 1.5,       // every gun, every target (replaces each gun's own headshot number)
  player: 0.375,       // damage to players, compared with normal mobs
  playerMaxHit: 12,    // most one body shot can do to a player before armour; a headshot is 1.5x that = 18 of 20 health. Bullets can't crit (see data/apothic_attributes)
  playerPierce: 0.6,   // part of what a player's armour and Protection would block that gets through anyway (0 = normal armour)
  playerBlast: 0.165,  // rocket/grenade blast on a player, after armour
  playerMaxBlast: 16,  // most one blast can do to a player
  boss: 0.6            // damage to bosses (entity tag c:bosses)
}
const $GunBossTag = Java.loadClass('net.minecraft.tags.TagKey').create(
  Java.loadClass('net.minecraft.core.registries.Registries').ENTITY_TYPE,
  Java.loadClass('net.minecraft.resources.ResourceLocation').parse('c:bosses'))

// An error in here would otherwise break the bullet's tick, and Neruina stops the server after
// a few of those (happened in testing, 2026-12-22). So: catch it, log it once, leave the damage alone.
let gunErrorLogged = false
function gunDamage(event) {
  const e = event.hurtEntity
  if (!e) return
  if (event.isHeadShot()) event.setHeadshotMultiplier(GUNS.headshot)
  if (e.isPlayer()) {
    event.setBaseAmount(Math.min(event.baseAmount * GUNS.player, GUNS.playerMaxHit))
  } else if (e.entityType['is(net.minecraft.tags.TagKey)']($GunBossTag)) {
    event.setBaseAmount(event.baseAmount * GUNS.boss)
  }
}
NativeEvents.onEvent('com.tacz.guns.api.event.common.EntityHurtByGunEvent$Pre', event => {
  try { gunDamage(event) } catch (err) {
    if (!gunErrorLogged) console.error('[guns] damage script error, using normal gun damage: ' + err)
    gunErrorLogged = true
  }
})

// The last step of damage, after armour and enchantments. Only does work for a player hurt by a TaCZ gun:
// bullets get part of the blocked damage back, rocket and grenade blasts are limited.
const $GunCut = Java.loadClass('net.neoforged.neoforge.common.damagesource.DamageContainer$Reduction')
function gunPlayerHurt(event) {
  if (!event.entity.isPlayer()) return
  const by = event.source.getImmediate()
  if (!by || !String(by.type).startsWith('tacz:')) return
  const c = event.container
  if (c.newDamage <= 0) return // already cancelled, e.g. by forfeit_joinprotect.js
  if (String(event.source.getType()).startsWith('explosion')) {
    c.setNewDamage(Math.min(c.newDamage * GUNS.playerBlast, GUNS.playerMaxBlast))
  } else {
    c.setNewDamage(c.newDamage + GUNS.playerPierce * (c.getReduction($GunCut.ARMOR) + c.getReduction($GunCut.ENCHANTMENTS)))
  }
}
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', event => {
  try { gunPlayerHurt(event) } catch (err) {
    if (!gunErrorLogged) console.error('[guns] player damage script error, using normal damage: ' + err)
    gunErrorLogged = true
  }
})

// ---------- Recipes: guns are earned ----------
const GUN_TIERS = {
  // mid-game: Create brass
  pistol: [['create:brass_sheet', 8], ['create:andesite_alloy', 8]],
  // later: precision mechanisms and steel
  pump: [['create:precision_mechanism', 1], ['#c:ingots/steel', 8]],
  rifle: [['create:precision_mechanism', 4], ['#c:ingots/steel', 16]],
  // late-game: a Nether Star
  heavy: [['create:precision_mechanism', 8], ['#c:ingots/steel', 32], ['minecraft:nether_star', 1]],
  // last: explosives
  boom: [['create:precision_mechanism', 12], ['#c:ingots/steel', 48], ['minecraft:nether_star', 3]]
}
const GUN_TIER_OF = {
  pistol: 'b93r cz75 deagle deagle_golden glock_17 hk_mk23 lonetrail m1911 m9a4 p320 rhino357 taurus500 taurus943 tec_9 timeless50 db_long db_short springfield1873 m1866',
  pump: 'm1897 m870 m1014 spas_12',
  heavy: 'ai_awp hm50b kar98 m107 m700 m95 mrad svd fn_evolys m249 minigun pkm rpk aa12',
  boom: 'm320 rpg7'
} // everything not listed is 'rifle'
const GUN_AMMO_DIV = { '338': 3, '50bmg': 3, '30_06': 3, '762x54': 3, '792x57': 3 } // others: 2; rockets/grenades: 1 each craft

ServerEvents.recipes(event => {
  const tier = {}
  Object.keys(GUN_TIER_OF).forEach(t => GUN_TIER_OF[t].split(' ').forEach(g => { tier[g] = t }))
  const todo = []
  event.forEachRecipe({ type: 'tacz:gun_smith_table_crafting' }, r => {
    if (/^tacz:(gun|ammo)\//.test(String(r.getId()))) todo.push([String(r.getId()), JSON.parse(String(r.json))])
  })
  let guns = 0, ammo = 0, id, json, name, div
  todo.forEach(t => {
    id = t[0]
    json = t[1]
    name = id.split('/')[1]
    if (id.startsWith('tacz:gun/')) {
      GUN_TIERS[tier[name] || 'rifle'].forEach(m => json.materials.push({
        item: m[0].startsWith('#') ? { tag: m[0].substring(1) } : { item: m[0] }, count: m[1]
      }))
      guns++
    } else {
      div = GUN_AMMO_DIV[name] || 2
      json.result.count = (name === 'rpg_rocket' || name === '40mm') ? 1 : Math.max(1, Math.floor((json.result.count || 1) / div))
      ammo++
    }
    event.remove({ id: id })
    event.custom(json).id(id)
  })
  console.info('[guns] changed ' + guns + ' gun and ' + ammo + ' ammo recipes')
})
