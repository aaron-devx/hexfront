# How HexFront is put together

The match and the picture are two separate halves. `js/server` plays the match, `js/client` shows it, and `js/shared` holds what both need: units, buildings, maps and balance.

## The match (`js/server`)

`MatchManager.js` runs 20 steps a second. Each step goes through economy, building and repair, paths, transport, combat and fog of war. The computer commanders have two parts: `AIStrategist.js` decides what to build and where to attack, `AITacticalMicro.js` moves the units in a fight. Nothing here touches the page, so a match also runs in Node.

`ReplicationBatcher.js` packs what a player may see into a small snapshot, 10 times a second.

## The picture (`js/client`)

- `Game.js` takes the snapshots and moves everything smoothly between two of them.
- `EntityRenderer.js`, `Batches.js` draw all units and buildings of a kind in one go.
- `TerrainRenderer.js`, `FogRenderer.js`, `ParticleAndBeamFX.js`, `PostFX.js` make the ground, the fog, the fire and the final picture.
- `HUDController.js`, `TouchController.js`, `TouchSheets.js` are the flat screen and the fingers.
- `App.js` is everything about being an app: the Install button, offline use, Android's back button.

## On phones

A phone's graphics work differently, so `view.touch` picks a lighter way:

- Surfaces are lit with a simpler light model (`Materials.js`, `solid()`), water reads its waves from a small texture, and the fog of war is drawn at a quarter of the pixels.
- All shaders are made while the loading picture is up (`PostFX.warm`). None is made in the middle of a match.
- `Pace` in `Device.js` changes the sharpness with the frame rate. The game remembers the step for the next visit.
- Some Android graphics lose the texture that the battle is drawn into, and the picture stays frozen or black. `PostFX.js` draws a dot into one corner once a second and reads it back later without waiting. If the dot is not there, the textures are made anew.
- If the whole graphics context goes, the match pauses and three.js uploads everything again.

## Website and app

`tools/build.js` puts all scripts into one file. `dist/web` is the website with `sw.js`, which keeps every file on the phone and serves it from there. `dist/www` goes into the APK. `Files.java` hands those files to the web view, so the app has no internet permission.
