# Forfeit Skies: run Ender Dragon Fight Remastered's per-tick checks only while a player is in the End.
# The original (25 all-dimension @e scans every tick) is tick_full.mcfunction, copied unchanged from edf-remastered-5.0.2.
execute in minecraft:the_end if entity @a[distance=0..] run function endfight:tick_full
