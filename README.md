# Duo Breaker

A brick breaker for the Retroid Pocket Duo, in a glossy, console-era 3D style.
The game runs on the top screen and the bottom screen is a touchpad.

| Screen | Panel | Rendered at | Scale |
| --- | --- | --- | --- |
| Top (game) | 1920×1080 | 960×540 | exactly 2× |
| Bottom (touchpad) | 1280×960 | 640×480 | exactly 2× |

12 stages, 10 kinds of pickup, synthesised music and sound, progress saved on the device.

## Controls

| Input | Action |
| --- | --- |
| Touchpad slide | Move the paddle (**Trackpad** mode, 1–3× speed) |
| Touchpad touch | Put the paddle there (**Direct** mode) |
| Touchpad tap | Launch, release a caught ball, fire lasers |
| Second finger tap | Same, while the first finger keeps steering |
| Left or right stick | Move (R1 faster, L1 finer) |
| D-pad | Move |
| A / B / X / Y | Launch, release, fire |
| Start | Pause |

## Pickups

Wide, Multi-ball, Laser, Catch, Slow, Fireball, Shield (saves one ball), 1-Up,
and two to avoid: Shrink and Rush.

## Build and install

You need JDK 17 or newer and the Android SDK (platform 35).

```bash
cd android && ./gradlew assembleDebug
```

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Every push also builds the APK in GitHub Actions; download the
`duo-breaker-debug-apk` artifact from the run. These are debug builds, and each
CI run signs with a fresh key, so uninstall the old one before installing
another (this also clears saved progress).

## Play in a browser

Serve `web/` with any static server. Both screens appear stacked. Arrow keys or
the mouse move, Space launches, P pauses, and a gamepad works too.

```bash
python3 -m http.server -d web 8000
```

## Tests

The simulation has no DOM dependencies. The tests include an autoplayer that
has to clear every stage.

```bash
node --test tests/*.test.js
```

## Layout

```
web/js/game.js, levels.js   simulation and stage maps
web/js/renderer.js, scene.js   WebGL2 renderer and the 3D playfield
web/js/hud.js, bottom.js    top overlay and touchpad screen
web/js/app.js, main.js      menus, input, frame loop
android/                    wrapper: one WebView per screen, gamepad input
```

The Android app is a thin shell with no third-party dependencies and no network
permission. The top WebView runs the game; the bottom one is shown with
Android's `Presentation` API and the two exchange small messages through
`Bridge.java`. Without a second screen, both are stacked on one.

To add a stage, add a 13-column map to `web/js/levels.js`.

## Credits

The font is [M PLUS Rounded 1c](https://fonts.google.com/specimen/M+PLUS+Rounded+1c),
under the SIL Open Font License (`web/fonts/OFL.txt`).
