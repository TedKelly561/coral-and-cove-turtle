# Coral & Cove: A Sea Turtle Odyssey

A tranquil 3D two-player ocean exploration game. A mother sea turtle and her hatchling swim together through coral reefs, shipwrecks, kelp forests and tropical island beaches. Built with React, Three.js and Vite.

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3000.

## Controls

On a tablet or phone, thumb sticks appear in the bottom corners (Mom on the left, Baby on the right), with ▲ ▼ buttons at the screen edges to rise and dive, and Sing, Roll and Munch buttons beside the sticks. Tap a treasure to collect it.

On a keyboard:

| | Mom (Kaimana) | Baby (Lani) |
|---|---|---|
| Swim | W A S D | Arrow keys |
| Up / down | Space / C | Enter / Right Shift |
| Sing (make friends) | E | M |
| Barrel roll | B | Comma |
| Boost | Q | N |

G munches seaweed, P toggles riding on Mom's shell, H shows or hides the control dock, J opens the journal and Esc pauses. Two game controllers also work: the first one connected is Mom's.

**Swimming Together** (under Weather & Settings) chooses who leads: Take Turns, Baby Leads, Mom Leads or Swim Free.

## Saving and offline play

Progress saves in the browser as you play, on that device only. "Start Fresh" on the title screen erases it. Sound on/off and the Swimming Together choice are remembered too.

Once the game has been opened online one time, it also opens with no internet: a service worker (`src/sw.template.js`, filled in by `vite.config.ts` at build time) keeps a copy on the device. A new version is picked up the next time the game is opened online.

## Google Drive saves (optional)

The game runs without any keys. The Drive buttons stay hidden until it is set up. To switch on "Google Drive Saves & Postcards", copy `.env.example` to `.env.local` and fill in your Firebase web app settings. `.env.local` and `firebase-applet-config.json` are git-ignored on purpose: do not commit them.

## Scripts

- `npm run dev`: start the dev server
- `npm run build`: production build into `dist/`
- `npm run lint`: type-check
- `npm test`: unit tests (saved-game checks and catalog ids)
- `npm run preview`: serve the production build locally

## Hosting

Play it at **https://coralcove.tedbuilds.dev**. On a tablet or phone, open that address in Chrome and choose "Add to Home screen" for a full-screen app with touch controls.

Cloudflare builds and publishes the game from `main` using `wrangler.jsonc`; every merge goes live a couple of minutes later. The custom domain is attached to the `coral-cove` Worker in the Cloudflare dashboard, not in `wrangler.jsonc`. The original address, `coral-cove.tseay11.workers.dev`, still works.

The repo uses an npm lockfile (`package-lock.json`) because Cloudflare's build image could not read the newer `bun.lock` format.
