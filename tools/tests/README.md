# Checks for HexFront

They need Playwright: `npm install --no-save playwright && npx playwright install chromium`. CHROME=/path/to/chrome picks another browser.
Run `node tools/build.js` first. Each takes about a minute with software graphics, and they can run side by side.

- `offline.js web` the website: first visit, then the server is gone and it still starts, and a match is played by touch
- `offline.js apk` the files inside the APK as Android's web view gets them, the back button, kept settings
- `sound.js` music and effects at 44100, 48000 and 96000 Hz. Phones run at 48000, most test machines at 44100, and a fault can show at one rate only
- `repair.js` takes the 3D picture away on purpose, then the whole graphics context. Both have to come back. Also the Install steps on an iPhone
- `webkit.js` the website in WebKit, the engine of Safari (needs webkit2gtk-driver, libwebkit2gtk-4.1-0 and xvfb)
- `story.js 1-80 Normal` plays each mission from start to end in Node. Missions without enemy commanders get a simple player that only gives orders a person could give. In the others one of the game's own commanders plays your part (`PLAYER=Hard` picks a weaker one). Give it ranges such as `11-20` and run several side by side: one battle of four against four takes about a minute and a half
- `lessons.js 1 2 11` follows the lessons of a mission (1 to 80) by touch and fails when the light leads nowhere. Add `upright` or `mouse` for the other two ways to play
- `skins.js` buys, summons, wears and tries every skin, fights in them, leaves a battle and comes back to it after a restart, and checks the pages after a win and a defeat. Add a folder for pictures
- `phone.js` the APK itself on an Android emulator: start, a match by touch, the home screen and back, and a lost picture. It looks at the real screen, because the page's own answers don't show a frozen picture. GitHub runs it under Actions > Android
