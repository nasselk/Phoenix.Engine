# AGENTS.md

Rules for working on the engine. The [API map](./API.md) lists everything it exposes. The [README](./README.md) explains how the pieces work together; read its "How it works" before a first change. Games are built on the [template](https://github.com/nasselk/Phoenix.Engine-Template), which has its own AGENTS.md for game code.

**Working on a game?** Read [API.md](./API.md) before writing any helper, builder, loader, camera, input handler, math function or UI widget. If it is listed there, use it. Game repositories have it at `node_modules/phoenix.engine/API.md`.

## What this is

A library, not an application: games install it from GitHub and run its built `dist/`. It provides mechanisms (rooms, physics, replication, a typed binary protocol, rendering, input, audio, assets, UI components); games decide rules, visibility, controls and UI. The server is authoritative; clients mirror it.

## Layout

| Folder | Entry point | Runs on |
| --- | --- | --- |
| `shared/` | `phoenix.engine` | both: world and entity bases, math (`Vector3`, `Quaternion`, `Interpolator`), protocol, physics loading, utilities |
| `server/src/` | `phoenix.engine/server` | Bun: `Engine`, `World` (a room), writing entities, `NetworkSystem`, `GameLoop`, replication |
| `client/src/` | `phoenix.engine/client` | browser: `Engine`, `World` (a mirror), reading entities, rendering, cameras, input, audio, assets, editor |
| `client/src/text/` | `phoenix.engine/text` | browser: `Text` (SDF text in the scene) |
| `client/src/UI/components/` | `phoenix.engine/ui/*.svelte` | browser: `Joystick`, `GridLayout`, `GridCell`, `AdSlot`, `EngineEditor` (Svelte, compiled by the game) |
| `client/src/UI/settings/settings.svelte.ts` | `phoenix.engine/settings.svelte` | browser: `createSettings` (Svelte 5 runes, compiled by the game) |
| `client/src/UI/native.css` | `phoenix.engine/native.css` | browser: app-like page styles |
| `cli/` | `phoenix` (package `bin`) | Bun, in the game's folder: `phoenix setup`, `phoenix dev`, `phoenix deploy`, `phoenix init-server` (and `server_init.sh`, run on the server) |
| `tests/` | — | Bun's test runner, against the source |

Each side's entry point re-exports everything shared. Anything a game should use must be exported from the right `index.ts`, **and listed in [API.md](./API.md)** (`tests/api-map.test.ts` fails otherwise).

## Commands

```sh
bun run build         # compile client and server into dist/
bun test              # engine tests (tests/)
bun run check         # everything: bun fmt, bun lint, then types:check in every workspace
bun run release patch # tag and push a release: only when the user asks
```

**Before calling any change done:** `bun run check` and `bun test` pass, and `bun run build` succeeds. Behaviour an engine change adds or fixes gets a test in `tests/`.

## Tests

`tests/` mirrors the engine: `shared/`, `server/`, `client/` and `cli/`, one file per module (`server/replication.test.ts`, `shared/math.test.ts`), plus `api-map.test.ts`. Rooms, boxes, sockets and frame delivery come from `tests/fixtures.ts`; never build them again in a test file.

- One `describe` per public class or function, named after it. Each test name states a behaviour of that API ("a still world sends nothing after the first frame"), never the bug that led to it.
- Test the contracts games rely on and that break quietly: the wire, replication, physics sync, connections, input, timing, math. Not getters, not three.js or Rapier themselves.
- A fix gets a test only if no existing test would have caught it, and it goes in that module's file, usually as one more expectation in the test covering that behaviour.

## Commits

- **Commit on your own**, locally, as soon as a change is done and checked: one commit per change (a fix, a feature, a refactor), never unrelated work mixed in one. **Push only when the user asks.**
- Before each commit: `bun run check`, `bun test` and `bun run build`; the rebuilt `dist/` goes in the same commit as the change it comes from.
- The message says what changed, in a short first line ("Rooms unregister themselves on destroy"), and why in the body when it is not obvious.
- A big or risky change (a renderer swap, a new library, a refactor across many files) goes on its own branch (`feature/<name>`), merged into `main` once the user has tried it. Small changes go straight on the current branch.
- Leave work you did not do out of your commits: stage files or hunks by name, never `git add .` over someone else's changes.
- The engine and the template are separate repositories: commit each on its own, the engine first when the template needs the change.

## Releasing a change

`dist/` is committed, because nothing builds the engine when a game installs it. Games depend on a release tag (`github:nasselk/Phoenix.Engine#v1.2.3`), never on `main`, so they upgrade when they choose.

1. Each change is committed on its own as usual, with `bun run build` and its rebuilt `dist/` (the build empties `dist/` first, so moved or deleted files leave no stale copies).
2. **Only when the user asks for a release:** `bun run release <patch|minor|major>` (`--dry-run` to check without building or pushing). On a clean `main` that is up to date, it typechecks, tests, builds, bumps `version`, commits `Release vX.Y.Z` with `dist/`, tags it and pushes both. `patch`: fixes; `minor`: features games need not touch; `major`: a broken API or wire (games bump their `gameVersion`).
3. In the game: `bun add github:nasselk/Phoenix.Engine#vX.Y.Z`, then **restart its dev servers** (they do not reload `node_modules`), then its own `types:check` and tests.

Every runtime dependency of `dist/` goes in the **root** `package.json` (the workspaces' own are ignored by installers), and so do the `@types` packages of any library in the public `.d.ts` files.

## Rules

**Boundaries**
- Mechanisms, not rules. Room codes, visibility, controls, UI and gameplay belong to games. Something every game would need belongs here.
- Rapier (`@dimforge/rapier3d-simd-compat`), three.js and Svelte are **peer dependencies**, imported directly by games. Never re-export them, never add a second Rapier package: two copies of Rapier crash.
- BinarySchema (`@nasselk/binaryschema`) is the game's alone: the engine never imports it, and only calls the generated schemas it is handed, through its own `Schema` type (`shared/networking/protocol.ts`).
- BinaryPack (`@nasselk/binarypack`) is the opposite: the engine's own dependency, re-exported from `phoenix.engine`, because the protocol creates buffers and checks `instanceof BufferWriter`. Games never install it.
- Changing a public API means updating the README, **[API.md](./API.md)**, and the template if it uses it.

**Object model**
- Game objects are class hierarchies (`Entity` → `PositionEntity` → `MovingEntity`) with their own `update`. **No ECS.**
- Every system takes its settings as one constructor argument, `options`, typed `<ClassName>Options` (`readonly` fields, optional unless there is no sensible default), and applies its own defaults. What it depends on is a separate argument before it: `new AudioSystem(assets, options)`. `init()` takes no settings. `EngineOptions` lists each system's options under the name the engine holds it by.
- Whatever a class starts, its `destroy` stops. Rooms free their Rapier world on `destroy`; nothing may touch a room after `destroyRoom`.

**The wire**
- The server entity writes, the client entity reads: the same fields in the same order, `super` first. Changing `PositionEntity`'s serialization (or any shared base's) changes every game's protocol: say so, since games must bump their `gameVersion`.
- Nothing on the wire that did not change: an entity is dirty only past its epsilon, each entity is encoded once per tick, a still room sends nothing.
- Rotations are quaternions: `ObservableQuaternion` on the server, `Quaternion` slerped on the client, packed into 4 bytes. `q` and `-q` are the same rotation; compare with `angleTo`, never component by component.
- Quantise with `BufferWriter.toPrecision` / `BufferReader.fromPrecision` and `wrap`.

**Performance**
- No allocation in per-tick or per-frame code: reuse a module-level scratch object, or pass one as `out`.
- Only touch a Rapier body when something changed, so bodies at rest sleep.

## Code style

- TypeScript, strict. Tabs, double quotes, formatted by `bun fmt` (320 columns, imports sorted, `.svelte` files included; its settings and the lint rules in `bunfig.toml`), linted by `bun lint` with types (`typeAware`: floating promises, import cycles, deprecated APIs and the rest listed in `bunfig.toml`; an async call left to run on its own is marked `void`); a line that breaks a rule on purpose says so with `// eslint-disable-next-line <rule>`, and code laid out by hand keeps its layout with `// prettier-ignore` on the line above it. Explicit `public`/`private`/`protected`, `readonly` wherever a field is not reassigned, `override` on overrides.
- **No prose comments** explaining what code does. A short doc comment on a public member is fine when its name cannot say it. Keep existing comments.
- **Reuse before writing**: check [API.md](./API.md), then search `shared/`, before adding a helper.
- A Svelte component's types are generated by the build (`dist/…/Name.d.svelte.ts`): its props and the types games may import are exported from its `<script module>`. Only types a `.ts` file also uses go in a `Name.types.ts`, re-exported from there. Components import engine types from `phoenix.engine/client` (mapped to the source in `client/tsconfig.json`), never by relative path to a `.ts` file: games would then type-check the engine's source.
- **Type logic belongs at its own level.** Ask whether a file should know about a type before optimising how it is written.
- Each workspace (`client`, `server`, `cli`, `tests`) has its own `types:check`: `bun check`, or `svelte-check` in `client`, for its `.ts` and `.svelte` files. The `contentMappers` of `client/tsconfig.json` let TypeScript read components, in the client's build too, which is why its `tsc` needs `--runExternalCode`. The build runs TypeScript 7 (`tsgo`); editors often run TypeScript 5.x. They can disagree on deep generic instantiation (TS2589); public types must pass both.
- Measure before stating a number (a precision, a speed, a limit) in code, docs or tests.
