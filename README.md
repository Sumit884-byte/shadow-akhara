# Shadow Akhara

**[▶ Play the web version](https://shadow-akhara.vercel.app)**

The web version saves your progress in your browser. Leaderboards, community daily clears and saving to your Reddit account are only available on Reddit.

A colourful martial arts fighting game you can play inside a Reddit post. Empty your rival's Grip, knock their weapon loose, snatch it and win the bout with it.

There is no shop and no currency. You earn every weapon by fighting, and all 23 fighting options, including bare hands, are based on real weapons and martial arts. There is no magic.

## Ways to play

- **Daily:** everyone gets the same arena, weapons and special rule each day. Win to build a streak, then copy your result to share in the comments. Some days are hand-to-hand. A new challenge starts at 00:00 UTC.
- **Weapon duel:** fight through five arenas. Win to keep your rival's weapon and strengthen the one you won with, up to Tier 4. Rematches bring new weapons to win.
- **Hand-to-hand:** no weapons. Use punches, elbows, knees, kicks and throws. Each win strengthens your bare hands, up to Tier 4.
- **Survivor:** last as long as you can against tougher and tougher rivals. After each round, recover some health and choose any weapon. Every weapon is available at Tier 1. Your score is your total fighting time, and the leaderboards show today's best times and the best of all time. After 40 seconds in one round, you get tired and start losing health.
- **Training:** learn the basics in six short lessons. New players are offered this first.

## Controls

On a touchscreen, use the on-screen buttons.

| Action | Keys |
| --- | --- |
| Move (double-tap to dash) | A / D or Left / Right |
| Jump, or kick off a wall | W or Up |
| Light strike | J or Z |
| Heavy strike, or throw a throwing weapon | K or X |
| Block (press just before a hit to parry) | L or Shift |
| Snatch a weapon, or throw your rival | E or Space |

### Bare-handed moves

| Move | How to do it |
| --- | --- |
| Jab, cross, elbow | Light three times, as each hit lands |
| Roundhouse kick | Heavy |
| Knee | Towards your rival + Heavy |
| Push kick | Away from your rival + Heavy |
| Flying knee | Jump, then Light or Heavy |
| Throw | Grab up close, even if your rival is blocking |

### Throwing weapons

The chakram, biao darts, shuriken, francisca axe and javelin can all be thrown.

- **Heavy** throws the weapon, and **Light** strikes up close. You always keep one in hand.
- Your throws are limited, and the number left is shown under your Grip bar. With none left, Heavy becomes a close-range strike.
- Thrown weapons land on the floor. While holding the same type of weapon, walk over them to pick them up.
- You can block, parry or jump over throws. On the fort ramparts, wind changes how they fly.

## Arenas

Each arena has its own music, which starts after your first tap or key press. Use the **Music** button to turn it on or off. The game remembers your choice on this device.

1. **Red-Earth Monsoon Akhara:** a missed heavy strike makes you slide in the mud.
2. **Bamboo & Mallakhamb Courtyard:** kick off the pillars, or knock your rival into one.
3. **Rain-Slicked Kyoto Temple Bridge:** knock your rival downhill to stun them.
4. **Wind-Swept Fort Ramparts:** gusts push jumping fighters and change heavy strikes.
5. **Torchlit Sanctum:** being knocked into the braziers at the edges drains Grip.

## Arrow showers

Win a weapon duel on Stage 2 to unlock arrow showers. You can then turn them on or off in the menu for Weapon duel and Hand-to-hand. They are never used in Daily, Survivor or Training.

- About every 10 seconds, you get a 1.5-second warning. Three waves of arrows then hit the whole arena, including your rival.
- **Stop attacking and hold Block.** Your guard only stops arrows if it has been up for at least 0.4 seconds, and you cannot block until your attack has finished. You cannot block in the air.
- Each wave that hits you takes health and Grip. It also stuns you until after the next wave, so you cannot start blocking in between. Blocked arrows only drain a little Grip.
- Rivals usually block too, but a greedy one may keep attacking.

## For moderators

After installing the app, open your community's moderator menu and choose **Create a Shadow Akhara post**. Installing the app also creates one post automatically.

## Saved data

For logged-in players, the app saves weapons, tiers, wins and daily streaks under their Reddit user ID. It also saves recent match IDs, so the same win is not counted twice. For logged-in players, Survivor saves their Reddit user ID, username, and best times. **Anyone who opens the game in that community can see the usernames and times in the top 10.** Today's leaderboard is deleted after about a week. All-time scores and usernames are kept. Records of individual runs are deleted after about 6 hours. The server checks that each time is possible, but cannot prove that the fights happened, so do not award prizes based on the leaderboard.

The daily clear count for each community is deleted after about a week. The player's browser keeps a copy of their progress and any wins or Survivor scores not yet saved to the server. For logged-out players, progress is only saved in their browser. The game never posts or comments for players.

## Development

Built with [Devvit Web](https://developers.reddit.com/), [Phaser 4](https://phaser.io/), [Hono](https://hono.dev/), [Vite](https://vite.dev/) and TypeScript. You need Node.js 24 or newer.

| Command | What it does |
| --- | --- |
| `npm run login` | Logs in to Reddit |
| `npm run dev` | Starts a playtest on your test community |
| `npm run build:web` | Builds the web version for Vercel |
| `npm run play` | Builds the web version and opens it in your browser, to play on your computer |
| `npm run build` | Builds the game and server |
| `npm run test:types` | Checks TypeScript types |
| `npm run lint` | Checks the code for problems |
| `npm run deploy` | Checks the code, then uploads the app |
| `npm run launch` | Uploads the app, then submits it for publishing |

Each arena's music is in `public/assets/music/`. Its `loopSeconds` in `src/client/game/arenas.ts` is the length of the loop. Each file also repeats 0.2 seconds of the loop at both ends, so that it loops without a gap. If you replace a track, add the same padding and update `loopSeconds`.

To add or replace art, put PNGs in the matching folder in `public/assets/`, then rebuild. Any missing art uses a placeholder.

### Unity v2 in the Reddit post

The Reddit post now opens the Unity v2 game instead of the Phaser game. The splash screen's button opens the `v2` entrypoint (`src/client/unity.html`), which loads the Unity web build in `public/unity-v2/Build/`. The Phaser game is unchanged and still built as the `game` entrypoint. To open it again, change `'v2'` back to `'game'` in `src/client/splash.ts`.

v2 saves its weapons, unlocks and skill in the player's browser, not to their Reddit account. The Phaser game's server features (Redis saves, its Daily, Survivor and leaderboards) are not used by v2.

v2 has its own **daily special fight**, with a leaderboard and streaks saved on this server. It is the same fight the splash screen's "Daily #N" line describes, because v2's `DailyChallenge.cs` copies `dailyChallenge()` in `src/shared/daily.ts`. If you change one, change the other. Its routes are in `src/server/routes/api.ts`, with the Redis code in `src/server/core/v2daily.ts` and the rules in `src/shared/v2daily.ts`:

| Route | What it does |
| --- | --- |
| `GET /api/v2/daily` | Today's 10 fastest wins, how many players have won, and the logged-in player's streak and place |
| `POST /api/v2/daily/start` | Starts timing a daily fight for a logged-in player and returns a run ID |
| `POST /api/v2/daily/result` | Saves a win, as `{ runId, ms }`. Each run counts once, and its time must fit since the run started |

Only the fastest win per player per day is kept. Each day's board is deleted after about a week. Streaks and the usernames shown on the board are kept. As with Survivor, the server checks that a time is possible but can't prove the fight happened, so don't award prizes based on the leaderboard.

To update v2, follow [Reddit's Unity guide](https://developers.reddit.com/docs/quickstart/quickstart-unity) and build the `Assets/V2/Scenes/FightV2.unity` scene of the Unity project for the Web platform twice, each time into a folder named `webv2`, with **Decompression Fallback** on:

1. With **Gzip** compression. Copy `webv2.loader.js`, `webv2.data.unityweb` and `webv2.wasm.unityweb` from its `Build` folder into `public/unity-v2/Build/`.
2. With compression **Disabled**. Copy only `webv2.framework.js` into `public/unity-v2/Build/`.

Then run `npm run build`. The file names are in `src/client/unityBuild.ts`.

Before each build, `tools/patchUnityLoader.mjs` edits `webv2.loader.js` so that it runs `framework.js` straight from its file. Unity's loader normally runs it from a `blob:` URL, which Reddit's security policy blocks: the game then sits on "Starting…" for ever. Reddit's own Unity template makes the same edit. If a new Unity version writes the loader differently, the build stops with an error instead of shipping a game that won't start.

Each time v2 loads, the loading screen sends a short report to `POST /api/v2/load-report`: when it starts, when it fails, or when it's still starting after 15 seconds. The report includes the browser, the loading steps with their times, and any errors. It appears in `npx devvit logs shadow_akhara_dev`. Nothing is stored and nothing identifies the player.

In v2's weapon duels, a random rival carries no more weapons than the player, just as their armour only covers what the player's covers. Choosing bare hands means a bare-handed bout. A weapon the player picks for the rival on the RIVAL tab is always carried. The daily fight keeps its fixed weapons, which are the same for everyone.

On phones, v2 adapts its layout. Held upright, the world is a strip near the top, with the health bars above it and the touch controls below, and the menus are stacked down the screen. The title screen suggests turning the phone sideways, and so does the splash screen on touchscreens. On touchscreens, the joystick floats under the thumb, with a small dead zone. The buttons are sized in real screen pixels: about 68 px, with 10 px gaps, which is above Apple's 44 pt and Android's 48 dp minimums. The page tells the game its pixel ratio and whether it has a touchscreen, through `SetDevice` on the `GameUi` object. This is in the Unity project's `GameUi.Portrait.cs` and `TouchStick.cs`.

While v2 loads, its loading screen shows how much has downloaded, the connection speed, the time left and the time so far. When it opens, it briefly shows how long loading took. `src/client/loadStats.ts` measures this by counting the bytes of the game files as they arrive.

To make v2 open quickly, the splash screen downloads the build in the background once it has been on screen for 1.2 seconds, unless the player has data saver on or is on a 2G or 3G connection. When the player taps **Enter the Akhara**, the browser can reuse those files, as long as Reddit's servers let it cache them. The Unity project's web settings are tuned for a small download: no Unity splash screen, High managed stripping, IL2CPP code optimized for size, **Disk Size with LTO** code optimization, and WebAssembly 2023. Code optimization is stored in the Unity project's `Library/` folder, so set it again on a new machine. The Unity project doesn't include Visual Scripting, Timeline, Tilemap Extras, SpriteShape or 2D Animation, because v2 doesn't use them and they made the download bigger. Add them back in the Package Manager if you need them. Unity names the files after the folder, so if you use another folder name, update `BUILD` in `src/client/unity.ts`.

## Credits

### Music

Each arena has its own music. Every track comes from OpenGameArt and is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain), so it can be used commercially and edited, with no credit required. The licences were checked on each track's page on 1 December 2026. The tracks were trimmed to loop smoothly, matched in volume and saved as MP3s.

| Arena | Track | Shared by |
| --- | --- | --- |
| Red-Earth Monsoon Akhara | [Electronic Indian tabla tune](https://opengameart.org/content/electronic-indian-tabla-tune) | obscure music |
| Bamboo & Mallakhamb Courtyard | [Asianoriental2](https://opengameart.org/content/asianoriental2) | Tozan |
| Rain-Slicked Kyoto Temple Bridge | [Boss_Koto](https://opengameart.org/content/bosskoto) | G_P |
| Wind-Swept Fort Ramparts | [Medieval: Battle](https://opengameart.org/content/medieval-battle) | RandomMind |
| Torchlit Sanctum | [Determined Pursuit](https://opengameart.org/content/determined-pursuit-epic-orchestra-loop) | Emma_MA |

### Trailer music

The narrated trailer (`video/make_video.py`, which renders `demo/shadow-akhara-v2-narrated-170s.mp4`) uses the looped version, with choir, of [Colossal Boss Battle Theme](https://opengameart.org/content/colossal-boss-battle-theme) by [Matthew Pablo](http://www.matthewpablo.com), released under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). It is looped and mixed under the narration. The video credits it on its closing card. The file is `video/music/colossal-boss-battle-theme-loop.flac`. It is not used in the game.

### Code

Based on the [Phaser Vite TypeScript template](https://github.com/phaserjs/template-vite-ts).
