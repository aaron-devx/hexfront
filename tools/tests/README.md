# Checks for HexFront

They need Playwright: `npm install --no-save playwright && npx playwright install chromium`. CHROME=/path/to/chrome picks another browser.
Run `node tools/build.js` first. Each takes about a minute with software graphics, and they can run side by side.

- `offline.js web` the website: first visit, then the server is gone and it still starts, and a match is played by touch
- `offline.js apk` the files inside the APK as Android's web view gets them, the back button, kept settings
- `sound.js` music and effects at 44100, 48000 and 96000 Hz. Phones run at 48000, most test machines at 44100, and a fault can show at one rate only
- `repair.js` takes the 3D picture away on purpose, then the whole graphics context. Both have to come back. Also the Install steps on an iPhone
- `webkit.js` the website in WebKit, the engine of Safari (needs webkit2gtk-driver, libwebkit2gtk-4.1-0 and xvfb)
- `story.js all Normal` plays each mission from start to end in Node, with a simple player that only gives orders a person could give. It wins all ten on Easy and Normal, and nine on Hard. The last mission on Hard is still open
- `lessons.js 1 2 3` follows the lessons of a mission by touch and fails when the light leads nowhere. Add `upright` or `mouse` for the other two ways to play
- `phone.js` the APK itself on an Android emulator: start, a match by touch, the home screen and back, and a lost picture. It looks at the real screen, because the page's own answers don't show a frozen picture. GitHub runs it under Actions > Android
