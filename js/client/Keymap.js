// One place for every key. Input reads KEYS, the HUD prints KEY labels, the setup and pause sheets print KEY_HELP.
export const KEY = { cancel: 'C', rally: 'R', build: 'B', military: 'M', stop: 'X', amove: 'G', load: 'F', upgrade: 'U', sell: 'Del', idle: 'N', home: 'H', alert: 'Space', flip: 'V', deselect: 'Z', lock: 'O', prevTab: 'Q', nextTab: 'E', score: 'Tab', menu: 'Esc' };
export const KEYS = { KeyC: 'cancel', KeyR: 'rally', KeyB: 'build', KeyM: 'military', KeyT: 'military', KeyX: 'stop', KeyG: 'amove', KeyF: 'load', KeyU: 'upgrade', Delete: 'sell', Backspace: 'sell', KeyN: 'idle', KeyH: 'home', Space: 'alert', KeyV: 'flip', KeyZ: 'deselect', KeyO: 'lock', KeyQ: 'prevTab', KeyE: 'nextTab' };
export const KEY_HELP = [
  ['Camera', [['Move', 'W A S D'], ['Turn left, right', '← →'], ['Tilt up, down', '↑ ↓'], ['Zoom', 'Wheel, + −'], ['Face the other way', 'V'], ['Go to the fighting', 'Space'], ['Go to your Core', 'H'], ['Go to any Core', 'F1 to F6']]],
  ['Orders', [['Select, box select', 'Left click, drag'], ['Move, attack, build, board', 'Right click'], ['Attack-move', 'G, then click'], ['Stop', 'X'], ['Load or unload', 'F'], ['Whole army', 'M'], ['Next idle Builder', 'N'], ['Ping your allies', 'Alt + click']]],
  ['Base', [['Build menu', 'B'], ['Previous, next tab', 'Q, E'], ['Pick a building or unit', '1 to 9'], ['Train as many as fit', 'Hold 1 to 9'], ['Rally point', 'R, then click'], ['Upgrade', 'U'], ['Lock or unlock a gate', 'O'], ['Sell', 'Del'], ['Cancel', 'C or right click']]],
  ['Match', [['Scoreboard and match time', 'Tab'], ['Menu', 'Esc']]],
];
// The same, for fingers. Printed by the setup sheet, the pause sheet and the first-match guide on touch screens.
export const TOUCH_HELP = [
  ['Look around', [['Move', 'Drag with one finger'], ['Zoom', 'Pinch'], ['Turn', 'Twist two fingers'], ['Tilt', 'Slide two fingers up or down'], ['Jump anywhere', 'Tap the map'], ['Go to a Core', 'Tap a portrait'], ['Go to the fighting', 'Tap the red alert']]],
  ['Units', [['Select', 'Tap a unit or building'], ['Select all of one type', 'Double tap a unit'], ['Select a group', 'Hold and drag, or the Select button'], ['Move, attack, build, board', 'Tap the target'], ['Attack-move', 'Attack-move button, then tap'], ['Send units far away', 'Open the map and hold on a spot'], ['Details', 'Hold on anything']]],
  ['Base', [['Build', 'Build button, pick, then Place'], ['Move the outline', 'Drag it, or tap another hex'], ['Several walls or mines', 'Hold and drag'], ['Train', 'Tap a building, then a unit'], ['Rally point', 'Rally button, then tap']]],
];
