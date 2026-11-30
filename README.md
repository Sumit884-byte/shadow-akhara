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

1. **Red-Earth Monsoon Akhara:** a missed heavy strike makes you slide in the mud.
2. **Bamboo & Mallakhamb Courtyard:** kick off the pillars, or knock your rival into one.
3. **Rain-Slicked Kyoto Temple Bridge:** knock your rival downhill to stun them.
4. **Wind-Swept Fort Ramparts:** gusts push jumping fighters and change heavy strikes.
5. **Torchlit Sanctum:** being knocked into the braziers at the edges drains Grip.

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
| `npm run build` | Builds the game and server |
| `npm run test:types` | Checks TypeScript types |
| `npm run lint` | Checks the code for problems |
| `npm run deploy` | Checks the code, then uploads the app |
| `npm run launch` | Uploads the app, then submits it for publishing |

To add or replace art, put PNGs in the matching folder in `public/assets/`, then rebuild. Any missing art uses a placeholder.

## Credits

Based on the [Phaser Vite TypeScript template](https://github.com/phaserjs/template-vite-ts).
