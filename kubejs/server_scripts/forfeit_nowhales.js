// Forfeit Skies: no Naturalist whales (2026-12-12, Rob).
// 5 whales cost ~3.7% of the server tick (WhaleSwimGoal path searches), too much for a mob nobody uses.
// Cancelling the spawn also removes whales loaded from saved chunks, before they tick.
// Natural spawns are also removed by kubejs/data/forfeit/neoforge/biome_modifier/no_whales.json (applies at restart).
EntityEvents.spawned('naturalist:whale', event => {
  event.cancel()
})
