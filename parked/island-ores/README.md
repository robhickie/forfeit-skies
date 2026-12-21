# Parked: island ore top-up and sky stones (not loaded)

These files are NOT part of the pack while they are here (`parked/` is in `.packwizignore`).

They were added for the Sky Archipelago overworld (0.11.x and 0.13.19):
- `neoforge/biome_modifier/sky_ores.json` + the `sky_*` ore features: extra copies of deep-only ores
  (diamond, gold, redstone, lapis, mod ores) at island heights.
- `neoforge/biome_modifier/sky_stones.json` + the `sky_stone_*` features: modded stones (andesite, asurine, ...)
  placed in plain stone from Y 0 to 340, because the islands were ~86% plain stone.

Parked on 2026-12-21 when The Mainland (normal terrain, `forfeit:mainland`) was added: biome modifiers can't be
limited to one dimension, so they would have doubled ores and swapped stone in the Mainland too. The island overworld
was fully generated to ±10,200 at the time, so they had no effect there any more.

To use them again (e.g. if the island overworld is ever expanded): move `worldgen/` back to
`kubejs/data/forfeit/worldgen/` and the two biome modifiers back to `kubejs/data/forfeit/neoforge/biome_modifier/`,
run `packwiz refresh`, restart. They will then apply to newly generated chunks in EVERY dimension that uses overworld
biomes, the Mainland included.
