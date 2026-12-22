# Notes for Claude sessions working on this game

## Hand first drafts to other models (owner's instruction, Dec 22 2026)

Standing instruction from the owner. It applies to personal projects only, never to work
projects:

- Before each piece of work, decide which parts another model can draft. Let it write the
  first draft; Claude plans, checks and fixes.
- Read Switchyard Hub doc 322 ("HOW TO: hand work to other models") first. It holds the
  current how-to, the model list and the limits. Follow it rather than this summary if they
  differ.
- Two routes: a cloud door to outside models (fast, shared budget and rate limit), and
  the owner's local models through hub tasks in project "AI Board Jobs" (free, private, slower).
- No private details through the cloud door (family, legal, medical, money). Private work
  goes to the local models.
- Write the spec and the test first, then get the draft, then check it. Never ship a draft
  unchecked: type-check, tests, build, and a play-test where behaviour changed.
- Log how each draft fared (used as written, small fix, rewritten), and end results with a
  "Models:" line.
- If a route is down, say so. Do not quietly do everything in Claude.

What suits a draft from another model in this repo:

- Code with a clear spec and a check: unit tests, pure helpers (for example the saved-game
  repair in `src/services/localSave.ts`), self-contained geometry builders in
  `src/three/creatures.ts` and `src/three/models.ts`.
- Catalog text in `src/data/oceanCatalog.ts`, README sections, PR descriptions.
- First-pass code review of a diff, for Claude to verify finding by finding.

What stays with Claude: the render loop and input in `src/components/OceanCanvas.tsx`,
anything spanning several files, shaders, performance work, deploy and security matters.

The game's code is public and holds nothing private, so the cloud door is fine for it. Do
not put anyone's name or personal details in a spec; they are not needed for the code.

## Working rules already in force

- Develop on the session's assigned branch, open a draft PR, and never merge without the owner
  asking.
- Ids in `src/data/oceanCatalog.ts` must not change: saved games refer to them.
- Checks before pushing: `npm run lint`, `npm test`, `npm run build`.
- Log a handoff in Switchyard Hub project "🐢 Coral & Cove — sea turtle game" when work
  lands.

## How to run the real thing
Used by the second look (hub rule #29): a fresh reviewer runs this, passing tests alone is not enough.
- NOT FILLED IN YET. The next session that works here: name the ONE command that starts this project and the ONE page, call or scene that proves it works (and for any safety rule, the cases it must block). Then delete this line.
