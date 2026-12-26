// Forfeit Skies: hitting the Target Dummy doesn't wear out your weapon.
// The mod has this as a setting (disable_equipment_damage), but in 1.21.1 it does nothing: Minecraft now
// takes the durability in a later step than the one the mod blocks. So: note the wear before the hit and
// put it back a tick later. Runs only when a player hits a dummy. Throwing or shooting still wears/uses ammo.
// Remove this file if a mod update fixes the setting.
function dummyKeepWear(event) {
  if (String(event.target.type) !== 'dummmmmmy:target_dummy') return
  const server = event.entity.server
  if (!server) return
  const item = event.entity.getMainHandItem()
  if (!item.isDamageableItem()) return
  const wear = item.getDamageValue()
  server.scheduleInTicks(1, () => {
    if (!item.isEmpty() && item.getDamageValue() > wear) item.setDamageValue(wear)
  })
}
let dummyErrorLogged = false
NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', event => {
  try { dummyKeepWear(event) } catch (err) {
    if (!dummyErrorLogged) console.error('[dummy] wear script error, normal wear applies: ' + err)
    dummyErrorLogged = true
  }
})
