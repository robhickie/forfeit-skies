# Forfeit Skies

A Minecraft 1.21.1 (NeoForge) modpack for the Forfeit crew: **Create + Create Aeronautics** airships,
**magic** (Ars Nouveau, Iron's Spells, Occultism) and **tech** (Mekanism, Applied Energistics 2),
with exploration, dungeons and new mobs.

## How to play (first time only)

1. Install [Prism Launcher](https://prismlauncher.org/) and sign in with your Microsoft account.
2. Download **`Forfeit-Skies-Prism.zip`** from the [Releases page](../../releases/latest).
3. In Prism: **Add Instance → Import → choose the zip → OK**.
4. Memory is already set to 8192 MB. If your PC has 16 GB of RAM or less, select the instance and use
   **Edit → Settings → Memory** to set Maximum memory to **6144 MB**. Don't go lower than that.
5. Press **Launch**. The first launch downloads all the mods (a minute or two).
6. Multiplayer → Add Server → ask in Discord for the address.

## Updates

Nothing to do. Every time you press **Launch**, the pack checks this repo and downloads any changes
before the game starts. If you're ever told your mods don't match the server, just close the game and launch again.

**Installed before 30 December 2026?** The pack can't change Java settings for you, so do this once, with the game closed:
select the instance, **Edit → Settings → Java arguments**, and replace what's there with
`-XX:+UseG1GC -XX:ReservedCodeCacheSize=512m`. It uses less memory, which means fewer freezes on 8 GB or less.

## For the pack maintainer

The pack is managed with [packwiz](https://packwiz.infra.link/). Mod metadata lives in `mods/*.pw.toml`.

```bash
packwiz modrinth add <slug>     # add a mod
packwiz update --all            # update everything
packwiz remove <slug>
packwiz refresh                 # after editing config files
# bump `version` in pack.toml, commit, push. Then restart the server: it syncs on start.
```
