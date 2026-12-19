# How Tiny Trek is put together

A map for changing things later. The plan and the reasons behind it are in [PLAN.md](../PLAN.md).

## Change this, edit that

| To change                                     | Edit                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| What a critter says, hints                    | `src/content/npcs.ts` (3 bubbles and 12 words at most)                                 |
| Quests: order, goals, rewards                 | `src/content/quests.ts`                                                                |
| Where stars, items, lamps and dark places are | `src/content/world.ts`                                                                 |
| Where critters stand                          | `src/content/critters.ts`                                                              |
| Treehouse decorations                         | `src/content/decor.ts`, models in `src/world/props/decor.ts`                           |
| The land: hills, stream, path, pots           | `src/world/layout.ts` (tests check every jump still works)                             |
| How the treehouse, dark hollow, pots look     | `src/world/areas/treehouse.ts`, `src/world/areas/hollow.ts`                            |
| Mushrooms, hill walls, fence, wings, cocoon   | `mushrooms.ts`, `cliffs.ts`, `fence.ts`, `wings.ts`, `cocoon.ts` in `src/world/props/` |
| The party table and cake                      | `src/world/props/party.ts`                                                             |
| Clementine the butterfly                      | `src/world/critters/butterfly.ts`                                                      |
| What she bumps into (invisible shapes)        | `src/world/graybox.ts`; the looks are separate, so keep the two in step                |
| Running and jumping                           | `src/player/tuning.ts`                                                                 |
| Light and colour through the day              | `src/render/timeOfDay.ts`                                                              |
| The finale                                    | `src/systems/finale.ts`                                                                |
| Which sound plays when                        | `src/audio/director.ts`; files and credits: `assets-src/audio/SOURCES.md`              |
| Pause menu, settings                          | `src/ui/pauseMenu.ts`, `src/core/settings.ts`                                          |
| Picture quality steps                         | `src/core/adaptive.ts`                                                                 |

Moving an item that old saves may still remember in its old place: give it `oldHome` (see
`plank3`).

## Rebuilding assets

| Command                                       | Makes                                  |
| --------------------------------------------- | -------------------------------------- |
| `npm run assets:textures`, then `assets:ktx2` | Ground, bark and wood textures         |
| `npm run assets:yamika`                       | Her model, from the Blender export     |
| `npm run assets:audio`                        | All sound, from `assets-src/audio/raw` |
| `npm run assets:icons`                        | Home-screen icons                      |

## Offline play and updates

The build writes `dist/sw.js` with a list of every file and its hash. On the first visit it all
goes into the device's storage (about 23 MB). Later visits download only what changed, and the
new version takes over **the next time the game is started**, never in the middle of play. So
after a deploy, open the game once, close it fully, and open it again.

The large desktop textures are not stored; offline, a desktop uses the small ones.

## Performance budget (iPad)

150 draw calls, 600k triangles, pixel ratio 1.5. Still scenery is baked together by `mergeStatic`
(`src/world/props/merge.ts`): anything that moves or is switched on and off later must be passed
in `keep`. Fine detail is left out when far away (`cullFar` in `src/world/graybox.ts`). `?debug` shows frame rate, draw calls and triangles.

## Testing without playing

`?debug&notitle` skips the title. In the console, `tinyTrek.run(5)` plays five seconds at once,
and `tinyTrek.pt` can stand her anywhere (`go`), in front of a critter (`toCritter`), press keys
and tap through conversations.
