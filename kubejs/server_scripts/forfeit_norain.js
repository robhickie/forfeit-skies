// Forfeit Skies: no rain, ever (2026-12-16, Rob). Rain lags and has no purpose here.
// gamerule doWeatherCycle false stops the normal weather timer, but some mods switch rain on directly and ignore it:
// Born in Chaos Missioner (when hurt), Lord/Ser Pumpkinhead (while alive), Missionary raider (on hit), plus weather
// rituals/bosses (Ars Cloudshaper, Occultism weather jobs, EnderIO weather obelisk, Goety, Cataclysm Scylla...).
// With the timer frozen that rain never ends, so once a second clear it again if anything turned it on.
ServerEvents.tick(event => {
  const server = event.server
  if (server.tickCount % 20 != 0) return
  const level = server.overworld()
  const data = level.getLevelData()
  const thunder = data.isThundering()
  if (data.isRaining() || thunder) {
    level.setWeatherParameters(12000, 0, false, false)
    console.info(`[norain] rain was switched on (thunder: ${thunder}), cleared it`)
  }
})
