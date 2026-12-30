# Waypoint

A keyboard-first issue tracker, built by Team DataForge as a **practice build for the Clone Hackathon**. It rebuilds how a fast tracker such as Linear behaves, using our own code, design and icons. It is not connected to Linear. The company in the demo data, Ferryline, is invented.

**Live:** https://pradeepsalunke.github.io/waypoint/

## Try these first

1. Press `C`, type a title, then press `Cmd/Ctrl+Enter`.
2. Move with `J` and `K`. Press `S`, `P`, `A` or `L` to change the issue you are on.
3. Hold `Shift` and press `↓` to select several issues. Change them together, then undo once with `Cmd/Ctrl+Z`.
4. Press `V` for the board. Press `Space` to pick up a card, move it with the arrows, and press `Space` to drop it.
5. Press `Cmd/Ctrl+K` to run any action or find any issue.
6. In Settings, turn on **Make every save fail**, or load 5,000 issues.

## How it works

| Part | Where | Idea |
|---|---|---|
| Changes | `src/app/core/commands.ts` | Every edit stores its own reverse, so undo is exact and works after a refresh |
| Order | `src/app/core/rank.ts` | Sortable text keys: moving a card rewrites one record |
| Saving | `src/app/core/store.ts`, `db.ts` | Shown at once, saved in one IndexedDB transaction, rolled back if saving fails |
| Filters | `src/app/core/filters.ts` | The URL holds them, so refresh, Back and shared links work |
| Shortcuts | `src/app/core/actions.ts` | One list feeds both the keyboard and the command menu |

If an older save fails after a newer edit, the rollback leaves the newer edit alone. If a card moves out of the current filter, a message says so and offers Undo. Open tabs stay in step through `BroadcastChannel`.

## Run it

```bash
npm install
npm start          # http://localhost:4200
npm test           # ranking, undo, rollback and filters
```

Browser checks need Google Chrome:

```bash
npm start -- --port 5195
npm run e2e        # workflows, five screen sizes, accessibility in both themes
```

## Limits

There is no sign-in, server or live multi-user editing. Data stays in one browser. Undo keeps the last 200 changes.

## AI disclosure

Claude Code (Claude Opus 5.6) wrote most of this code, its tests and this README, under Pradeep Salunke's direction. No code, styles or assets were copied from Linear.

Built with Angular, Angular CDK and the Geist typeface.
