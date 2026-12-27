# Audio

## Gun sounds
Source: **Snake's Authentic Gun Sounds** (Tawan's copy at `D:\THERMAL\addsound\Snake's Authentic Gun Sounds And More`).
The pack has 4 calibres (.22LR, 5.56, 7.62x39, 7.62x54R), each as Single / Double Tap / Burst / Spray, in a
"Full Sound" (outdoor tail) and an "Isolated" version, plus reload / cycling foley.

Files in `public/assets/sounds/guns/`:
- `gun_<cal>_N.mp3`: one shot each, cut from the **Full Sound** takes: the Single, and the last shot of
  Double Tap / Burst / Spray (each keeps its natural tail). Trimmed to 1.6 s with a fade, peak -3 dBFS, 192 kbps.
  Full-auto fire round-robins these plus ±4% pitch jitter, so no two consecutive shots are identical.
- `reload_*.mp3`: the pack's "Full" reloads with long silent gaps shortened to 0.18 s, peak -3 dBFS.
  `reload_pump` = 2 shell loads + pump.

Who uses what (`src/game/audio.ts` `CATEGORY_VOICE`, overrides in `WEAPON_VOICE`):

| Weapons | Pool | Pitch | Reload |
|---|---|---|---|
| G19, M9A4 | .22LR | 0.80–0.82 (reads as 9 mm) | reload_pistol |
| MP5 / Vector | .22LR | 0.86 / 0.74 (.45) | reload_ar |
| M4, HK416, M249 | 5.56 | 1.0 / 0.98 / 0.96 | reload_ar / reload_ak (belt) |
| AK-74, RPK | 7.62x39 | 1.07 / 1.04 | reload_ak |
| Spear 6.8 | 7.62x39 | 0.90 | reload_ar |
| SR-25, PKM | 7.62x54R | 1.0 | reload_dmr / reload_ak |
| M82, M2 .50 | 7.62x54R | 0.74–0.76 | reload_dmr / reload_ak |
| Shotguns | old gun_default (pack has none) | 1.0 | reload_pump |
| Launchers | old gun_grenadelauncher | 1.0 / 0.85 (Carl Gustaf) | reload_breach |

Suppressed: 42% level, 1.5 kHz low-pass, pitch ×1.08, almost no echo.

## Interface sounds
`public/assets/sounds/ui/`: one set rendered from scratch by `tools/ui-sounds/make.py` (numpy + ffmpeg), so it needs no
licence. Change a sound there and run the script; never edit the files by hand. Each one is a tick (filtered noise),
a body (sine dropping in pitch), a few very short resonances and some air. No bare synth beeps: earlier ones were
removed because they read as odd chirps.

Buttons are WAV, so there is no encoder delay. `SoundEngine.playUi()` sets the levels (`UI_SOUND` in `audio.ts`), called
only from `src/uiFeel.ts`. Everything here follows the SFX slider, skips the camera-mic chain and drifts only ±1% in
pitch (gunfire: ±4%). On touch only the click sounds, not the press, so scrolling a list is silent.

| File | Used for |
|---|---|
| key_hover | mouse reaches a button (very quiet, never on touch) |
| key_press_1-2 | mouse button down |
| key_tap_1-3 | normal buttons |
| key_tab_1-2 | tabs, picks |
| key_go | amber button, buying |
| key_back | back |
| key_deny | locked button |
| key_notch | slider notches |
| sting_upgrade | bought / upgraded |
| sting_merge | big reward, mission success |
| sting_gun | a rare or named gun joins the armory (`playGunReveal`) |
| sting_start | the day's attack begins |
| sting_lost | defeat |

`python3 tools/ui-sounds/make.py glass <folder>` renders the brighter alternative that was offered to Tawan.

## Mix
- Every one-shot is loudness-matched when decoded: its loudest 300 ms is scaled to -12 dB RMS, but its peak is never
  lifted past 0 dBFS. So call-site volumes are the mix, not compensation for how a file was mastered.
- Rough levels (headless measurement at master, 400 ms RMS): rifle -13 dB, pistol -19, suppressed -23, explosion -14
  (heavy -11), reload -25, wave-start sting -23, bullet hits ~-25..-35.
- Buses: world SFX (through the drone camera-mic chain) + UI stingers + ambience → `sfxBus`; soundtrack → `musicBus`;
  both → `master` → compressor. Settings has Master / SFX / Soundtrack sliders (squared curve, 50% ≈ -12 dB), saved
  per device in localStorage `thermal9.audio.v1`. Defaults 100 / 100 / 85.

## Re-cutting the samples
The cuts were made with a throwaway numpy + ffmpeg script (onset detection on the Full Sound WAVs). To re-cut,
take the WAVs from the pack, cut from each shot's onset (4 ms pre-roll), keep 1.6 s, fade the last 45%.
