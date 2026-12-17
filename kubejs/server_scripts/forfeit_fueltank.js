// Forfeit Skies: Fuel Tank curio slot.
// Create Stuff 'N Additions fueling tanks only refuel while they sit in the main inventory
// (their inventoryTick runs SmallFuelingTankItemInInventoryTickProcedure, which tops up the
// worn chestplate / held item from the tank). Curios slots don't run inventoryTick, so this
// script runs that same procedure for the one "fuel_tank" curio slot (slot, tag and entity
// files live in kubejs/data/forfeit/curios and kubejs/data/curios/tags/item/fuel_tank.json).

let $FuelTankCurios = null
let $FuelTankRefuel = null
try {
  $FuelTankCurios = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
  $FuelTankRefuel = Java.loadClass('net.mcreator.createstuffadditions.procedures.SmallFuelingTankItemInInventoryTickProcedure')
} catch (e) {
  console.warn('[fueltank] Curios or Create Stuff Additions classes not found, fuel tank slot off: ' + e)
}

const FUEL_TANK_ITEMS = {
  'create_sa:small_fueling_tank': true,
  'create_sa:medium_fueling_tank': true,
  'create_sa:large_fueling_tank': true
}

let fuelTankErrorLogged = false

PlayerEvents.tick(event => {
  if (!$FuelTankCurios || !$FuelTankRefuel) return
  let player = event.player
  if (player.level.isClientSide()) return
  try {
    let inv = $FuelTankCurios.getCuriosInventory(player)
    if (!inv.isPresent()) return
    let slot = inv.get().getStacksHandler('fuel_tank')
    if (!slot.isPresent()) return
    let stacks = slot.get().getStacks()
    for (let i = 0; i < stacks.getSlots(); i++) {
      let tank = stacks.getStackInSlot(i)
      if (tank.isEmpty() || !FUEL_TANK_ITEMS[tank.id]) continue
      $FuelTankRefuel.execute(player.level, player.x, player.y, player.z, player, tank)
    }
  } catch (e) {
    if (!fuelTankErrorLogged) {
      fuelTankErrorLogged = true
      console.error('[fueltank] refuel from curio slot failed: ' + e)
    }
  }
})
