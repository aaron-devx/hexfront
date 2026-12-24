# How HexFront is put together

The match and the picture are two separate halves. `js/server` plays the match, `js/client` shows it, and `js/shared` holds what both need: units, buildings, maps and balance.

## The match (`js/server`)

`MatchManager.js` runs 20 steps a second. Each step goes through economy, building and repair, paths, transport, combat and fog of war. The computer commanders have three parts: `AIStrategist.js` decides what to build and where to attack, `AITacticalMicro.js` moves the units in a fight. `AISchemes.js` runs the plans on the side: each ploy owns a few units until it is over (raids by Humvee, hidden camps, flanking, hit and run on land and sea, revenge). Only a part of the army may be away at once, so the main attack stays strong. Nothing here touches the page, so a match also runs in Node.

`ReplicationBatcher.js` packs what a player may see into a small snapshot, 10 times a second.

## The picture (`js/client`)

- `Game.js` takes the snapshots and moves everything smoothly between two of them.
- `EntityRenderer.js`, `Batches.js` draw all units and buildings of a kind in one go.
- `TerrainRenderer.js`, `FogRenderer.js`, `ParticleAndBeamFX.js`, `PostFX.js` make the ground, the fog, the fire and the final picture.
- `HUDController.js`, `TouchController.js`, `TouchSheets.js` are the flat screen and the fingers.
- `App.js` is everything about being an app: the Install button, offline use, Android's back button.

## The story

- `js/shared/Campaign.js` lists the missions of Chapter 1 and puts all chapters together: map, coins, what each one unlocks, goals, enemy bases and attacks. `js/shared/TeamCampaign.js` has chapters 2 to 8, one line of settings for each mission. `js/shared/Medals.js` lists the medals.
- `js/server/StoryMaps.js` draws the ten boards of Chapter 1. `js/server/TeamBoards.js` makes the other 70 from a kind of land and a seed, for two to four players a side, when a mission needs them. `js/server/StoryDirector.js` puts the enemies on them, sends the attacks and checks the goals. In long battles between commanders it lets all buildings wear down and the enemy's hits weaken, so no mission ends in a stand-off. A mission is a normal match with this director beside it, so it runs in Node too.
- `js/client/Story.js` has the main screen, the campaign map, the medals and the page after a mission. `js/client/Progress.js` keeps stars, medals, gems, coins and skins in the browser's storage. `js/client/Pages.js` is what all menu pages share.
- `js/client/Lessons.js` holds the lessons. Each is a list of steps such as `build`, `train` or `say`. While one is open `Game.frozen` stops the match, and only the lit spot takes a touch.

## Skins

- `js/shared/Skins.js` is the list: which unit or building, tier, colours, style, prices and the odds of a summon.
- `js/client/SkinModels.js` builds the shapes on top of the normal models, `SkinFX.js` draws the shots, hits, trails and arrivals of each style, `SkinSounds.js` makes its sounds.
- `EntityRenderer` keeps a skinned model beside the normal one and uses it only for the player's own units. The match itself never knows about skins.
- `js/client/Shop.js` has the collection and the summon gate, `js/client/Stage.js` the 3D stage behind them, with the same models and effects as in a battle.

## Leaving and coming back

`js/server/SaveGame.js` turns a whole match into text and back: same units, orders, fog, story and random numbers. `js/client/Saves.js` keeps one battle for the story and one for Creative. It writes when the match is paused, left or put in the background, and once a minute.

## On phones

A phone's graphics work differently, so `view.touch` picks a lighter way:

- Surfaces are lit with a simpler light model (`Materials.js`, `solid()`), water reads its waves from a small texture, and the fog of war is drawn at a quarter of the pixels.
- All shaders are made while the loading picture is up (`PostFX.warm`). None is made in the middle of a match.
- `Pace` in `Device.js` changes the sharpness with the frame rate. The game remembers the step for the next visit.
- Some Android graphics lose the texture that the battle is drawn into, and the picture stays frozen or black. `PostFX.js` draws a dot into one corner once a second and reads it back later without waiting. If the dot is not there, the textures are made anew.
- Sound: the echo effect only takes a recording at the device's own sample rate, 48000 on nearly every phone. `AudioDirector.js` converts it first.
- If the whole graphics context goes, the match pauses and three.js uploads everything again.

## Website and app

`tools/build.js` puts all scripts into one file. `dist/web` is the website with `sw.js`, which keeps every file on the phone and serves it from there. `dist/www` goes into the APK. `Files.java` hands those files to the web view, so the app has no internet permission.
