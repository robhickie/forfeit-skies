// Forfeit Skies: cosmetic armour comes back into its cosmetic slots from your grave.
// Cosmetic Armor Reworked (CosArmorKeepThroughDeath = false) drops its slots on death into the normal death
// drops, so GraveStone already stores them in the grave. But Gravestone Carryables only puts Curios, Accessories
// and vanilla slots back when you break the grave; cosmetic pieces landed loose in your inventory.
// Here, on death, each cosmetic stack gets a small marker (slot + owner) in minecraft:custom_data. When a marked
// item reaches its owner's inventory (grave broken, /restore, picked up off the floor) it goes back into that
// cosmetic slot if it is empty, and the marker is removed. Anyone else, or a taken slot: marker removed, item stays.
// Uses the Container methods (getContainerSize/getItem/setItem): the IItemHandler ones (getSlots...) throw
// AbstractMethodError when called from Rhino.
const COS_GRAVE_KEY = 'forfeit_cos'
let $CosGraveApi = null
let $CosGraveCustomData = null
let $CosGraveComponents = null
let $CosGraveCompoundTag = null
let $CosGraveItemStack = null
try {
  $CosGraveApi = Java.loadClass('lain.mods.cos.api.CosArmorAPI')
  $CosGraveCustomData = Java.loadClass('net.minecraft.world.item.component.CustomData')
  $CosGraveComponents = Java.loadClass('net.minecraft.core.component.DataComponents')
  $CosGraveCompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag')
  $CosGraveItemStack = Java.loadClass('net.minecraft.world.item.ItemStack')
} catch (e) {
  console.warn('[cosgrave] Cosmetic Armor classes not found, cosmetic grave restore off: ' + e)
}

const cosGravePending = {} // player uuid -> true while a restore scan is queued

function cosGraveMarker(stack) {
  if (!stack || stack.isEmpty()) return null
  let cd = stack.get($CosGraveComponents.CUSTOM_DATA)
  if (!cd || !cd.contains(COS_GRAVE_KEY)) return null
  return cd.copyTag().getCompound(COS_GRAVE_KEY)
}

function cosGraveStrip(stack) {
  $CosGraveCustomData.update($CosGraveComponents.CUSTOM_DATA, stack, tag => { tag.remove(COS_GRAVE_KEY) })
}

// On death, before Cosmetic Armor copies its slots into the drops: mark every filled cosmetic slot.
EntityEvents.death(event => {
  if (!$CosGraveApi) return
  let p = event.entity
  if (!p.isPlayer()) return
  let uuid = String(p.uuid)
  try {
    let stacks = $CosGraveApi.getCAStacks(p.uuid)
    let marked = 0
    for (let i = 0; i < stacks.getContainerSize(); i++) {
      let st = stacks.getItem(i)
      if (st.isEmpty()) continue
      $CosGraveCustomData.update($CosGraveComponents.CUSTOM_DATA, st, tag => {
        let m = new $CosGraveCompoundTag()
        m.putInt('slot', i)
        m.putString('owner', uuid)
        tag.put(COS_GRAVE_KEY, m)
      })
      marked++
    }
    if (marked > 0) console.info('[cosgrave] ' + p.username + ': marked ' + marked + ' cosmetic item(s) for the grave')
    // If the items were not dropped after all (death cancelled, keepInventory, keep-through-death config),
    // they are still in the cosmetic slots: take the marker off again.
    event.server.scheduleInTicks(1, () => {
      let s = $CosGraveApi.getCAStacks(p.uuid)
      for (let i = 0; i < s.getContainerSize(); i++) {
        let st = s.getItem(i)
        if (cosGraveMarker(st)) {
          let copy = st.copy()
          cosGraveStrip(copy)
          s.setItem(i, copy)
        }
      }
    })
  } catch (e) {
    console.error('[cosgrave] marking failed: ' + e)
  }
})

// Move marked items in this player's inventory back into their cosmetic slots.
function cosGraveRestore(player) {
  if (!$CosGraveApi || !player || player.isDeadOrDying()) return
  let uuid = String(player.uuid)
  try {
    let stacks = $CosGraveApi.getCAStacks(player.uuid)
    let inv = player.getInventory()
    let back = 0
    let kept = 0
    for (let i = 0; i < inv.getContainerSize(); i++) {
      let st = inv.getItem(i)
      let m = cosGraveMarker(st)
      if (!m) continue
      let slot = m.getInt('slot')
      let mine = m.getString('owner') === uuid
      let copy = st.copy()
      cosGraveStrip(copy)
      if (mine && slot >= 0 && slot < stacks.getContainerSize() && stacks.getItem(slot).isEmpty()) {
        stacks.setItem(slot, copy)
        inv.setItem(i, $CosGraveItemStack.EMPTY)
        back++
      } else {
        inv.setItem(i, copy)
        if (mine) kept++
      }
    }
    if (back > 0 || kept > 0) {
      let text = back > 0 ? `${back} cosmetic armour piece(s) went back into your cosmetic slots.` : ''
      if (kept > 0) text += (text ? ' ' : '') + `${kept} stayed in your inventory because that cosmetic slot was already filled.`
      console.info('[cosgrave] ' + player.username + ': ' + text)
      player.tell(Text.of('[Forfeit Skies] ').darkPurple().append(Text.of(text).gray()))
    }
  } catch (e) {
    console.error('[cosgrave] restore failed for ' + player.username + ': ' + e)
  }
}

function cosGraveQueue(server, player, ticks) {
  let uuid = String(player.uuid)
  if (cosGravePending[uuid]) return
  cosGravePending[uuid] = true
  server.scheduleInTicks(ticks, () => {
    delete cosGravePending[uuid]
    cosGraveRestore(player)
  })
}

PlayerEvents.inventoryChanged(event => {
  if (!$CosGraveApi || !cosGraveMarker(event.item)) return
  cosGraveQueue(event.server, event.player, 1)
})

BlockEvents.broken('gravestone:gravestone', event => {
  if (event.player) cosGraveQueue(event.server, event.player, 2)
})

PlayerEvents.loggedIn(event => cosGraveQueue(event.server, event.player, 20))
