// Forfeit Skies: no DivineRPG Miner mobs (2026-12-12, Rob).
// The Miner (hostile cave mob, not the craftable Miner block) scans nearby blocks for ore every tick:
// 4 of them cost ~9% of the server tick. Cancelling the spawn also removes Miners loaded from saved chunks.
// Natural spawns are also removed by kubejs/data/forfeit/neoforge/biome_modifier/no_miners.json (applies at restart).
EntityEvents.spawned('divinerpg:miner', event => {
  event.cancel()
})
