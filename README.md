# Phoenix Engine

A TypeScript engine for **server-authoritative, real-time multiplayer 3D games on the web**. It is a library, not an application: a game installs it, builds its own client and server on top, and the engine supplies the machinery in between — rooms, physics, replication, a typed binary protocol, rendering, input, audio and assets.

The fastest way to start a game is the [Phoenix Engine Template](https://github.com/nasselk/Phoenix.Engine-Template), which is a complete, playable game wired to this engine. Rules for AI agents are in [AGENTS.md](./AGENTS.md). The **[API map](./API.md)** lists every public class, member and helper, nested under where a game reaches it (`engine.renderer.textureBuilder`, `engine.audio.soundBuilder`…). Check it before writing a helper the engine may already have.

## Table of contents

- [At a glance](#at-a-glance)
- [Entry points](#entry-points)
- [Installation](#installation)
- [Quick start](#quick-start)
  - [Server](#server)
  - [Client](#client)
- [How it works](#how-it-works)
  - [The big picture](#the-big-picture)
  - [Engine](#engine)
  - [Rooms and worlds](#rooms-and-worlds)
  - [Entities](#entities)
  - [The entity registry](#the-entity-registry)
  - [The tick](#the-tick)
  - [Physics](#physics)
  - [Replication](#replication)
  - [The protocol](#the-protocol)
  - [Client systems](#client-systems)
  - [Platforms](#platforms)
  - [UI kit and native feel](#ui-kit-and-native-feel)
  - [Shared utilities](#shared-utilities)
- [Common tasks](#common-tasks)
- [Deploying](#deploying)
- [Design principles](#design-principles)
- [Development](#development)
  - [Commands](#commands)
  - [Tests](#tests)
  - [Releasing a change](#releasing-a-change)
  - [Pitfalls](#pitfalls)
- [License](#license)

## At a glance

|                    |                                                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Model**          | The server simulates, clients mirror. One `World` per room on the server, one `World` per client that applies the server's frames.                              |
| **Game objects**   | Plain classes: `Entity` → `PositionEntity` → `MovingEntity`, one class per side for each kind. No ECS.                                                          |
| **Physics**        | [Rapier](https://rapier.rs/) 3D. Every room owns a physics world, stepped once a tick; bodies at rest fall asleep and cost nothing on the wire.                 |
| **Replication**    | Per-socket interest management. Each entity is encoded once per tick, whatever the number of sockets that need it. A still room sends nothing.                  |
| **Protocol**       | Event lists and [BinarySchema](https://github.com/nasselk/BinarySchema) payloads declared once, shared by both sides, typing `send` and `onMessage` end to end. |
| **Rendering**      | [three.js](https://threejs.org/) with an orbit camera for desktop (mouse) and touch (drag, pinch).                                                              |
| **Server runtime** | [Bun](https://bun.sh/), WebSockets through `Bun.serve`, rate and size limits per event.                                                                         |
| **Client runtime** | Any modern browser, bundled by the game (the template uses [Vite](https://vite.dev/)).                                                                          |

## Entry points

One package, several subpath exports. Each side's entry point re-exports everything shared, so a file imports from exactly one place.

| Import                            | Runs on | Contains                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `phoenix.engine`                  | both    | The shared surface: `defineEntities`, math (`Vector3`, `Quaternion`, their observable versions, `Interpolator`, `clamp`, `wrap`, random helpers), binary `BufferReader`/`BufferWriter`, protocol types, `INVITE_CODE_*` and `RoomOccupancy`, `SpatialGrid`/`HashGrid3D`, timers, `EventEmitter`, `Thread`, logger, text validation, HTTP helpers (`get`, `post`, `put`, `del`). For code a game shares between its client and server. |
| `phoenix.engine/server`           | Bun     | Everything shared, plus the server `Engine`, `World` (a room), `Entity`/`PositionEntity`/`MovingEntity` that **write** themselves, `NetworkSystem`, `Socket`, `GameLoop`, `initPhysics`, `setExitListeners`.                                                                                                                                                                                                                          |
| `phoenix.engine/client`           | browser | Everything shared, plus the client `Engine`, `World` (a mirror), `Entity`/`PositionEntity`/`MovingEntity` that **read** themselves, `RenderSystem`, cameras, `InputSystem`, `AudioSystem`, `AssetManager`, `NetworkSystem`, `EditorView`, `storage`, `isMobileDevice`.                                                                                                                                                                |
| `phoenix.engine/text`             | browser | `Text`: crisp signed-distance-field text in the scene, optionally facing the camera; `preloadFont`, `fontLoader`, `configureText`. Separate so a game that draws no text bundles none.                                                                                                                                                                                                                                                |
| `phoenix.engine/native.css`       | browser | Default styles that make the page behave like an app (no selection, no overscroll, no tap highlight).                                                                                                                                                                                                                                                                                                                                 |
| `phoenix.engine/ui/<Name>.svelte` | browser | Svelte 5 components: `Joystick`, `GridLayout` and `GridCell`, `AdSlot`, `EngineEditor`.                                                                                                                                                                                                                                                                                                                                                         |
| `phoenix.engine/settings.svelte`  | browser | `createSettings`: a game's settings as one reactive object, saved to storage on every change (Svelte 5, compiled by the game).
| `phoenix` (command)               | Bun     | `phoenix setup`, `phoenix dev`, `phoenix deploy` and `phoenix init-server`, run from the game's root (see Deploying). |

The game imports Rapier, three.js and Svelte from their own packages; the engine re-exports none of them. `@nasselk/binaryschema` is the game's alone: the game installs it, writes its event schemas with it and generates their code, and the engine only calls the generated schemas it is handed, through its own `Schema` type. `@nasselk/binarypack` is the other way round: the engine creates and checks buffers itself, so it is the engine's own dependency, re-exported from `phoenix.engine`. A game never installs it and imports `BufferReader`/`BufferWriter` from `phoenix.engine`.

## Installation

The engine is installed from GitHub, with its peer dependencies installed by the game next to it:

```sh
bun add github:nasselk/Phoenix.Engine
bun add @dimforge/rapier3d-simd-compat   # server: physics
bun add github:nasselk/BinarySchema      # both: event payload schemas
bun add three svelte                     # client: rendering and UI
```

| Peer dependency                  | Version    | Needed by                                         |
| -------------------------------- | ---------- | ------------------------------------------------- |
| `@dimforge/rapier3d-simd-compat` | `^0.21.0`  | the server, and a client that simulates physics   |
| `three`                          | `^0.187.0` | the client (optional peer)                        |
| `svelte`                         | `5.59.1`   | the client, when using the UI kit (optional peer) |

Rapier is the SIMD build (faster collision detection and solving; every modern browser, Bun and Node support WebAssembly SIMD) in its _compat_ form (the WebAssembly is embedded in the JavaScript and loaded by `initPhysics()`, so it works in Bun and in any bundler without plugins). They are peers so that the engine and the game share **one copy** of each. With Rapier this is not a nicety: two copies means two WebAssembly instances, one of which is never initialised, and objects from one cannot be used in the other.

## Quick start

A bouncing ball, simulated on the server and drawn on every connected client.

### Server

```ts
import { ColliderDesc, RigidBodyDesc } from "@dimforge/rapier3d-simd-compat";
import { defineEntities, Engine, MovingEntity, type MovingEntityOptions, type World } from "phoenix.engine/server";

class Ball extends MovingEntity<unknown> {
	public constructor(world: World<any, unknown>, context: unknown, options: MovingEntityOptions = {}) {
		super(world, context, { y: 5, ...options });

		// The physics owns its motion from here on: gravity, bounces, being pushed.
		this.embody(RigidBodyDesc.dynamic(), ColliderDesc.ball(0.5).setRestitution(0.8));
	}
}

class Ground extends MovingEntity<unknown> {
	public constructor(world: World<any, unknown>, context: unknown, options: MovingEntityOptions = {}) {
		super(world, context, { y: -0.5, ...options });

		this.embody(RigidBodyDesc.fixed(), ColliderDesc.cuboid(50, 0.5, 50));
	}
}

const engine = new Engine({
	entities: defineEntities({ ball: Ball, ground: Ground }),
	network: {
		in: { events: [] as const },
		out: { events: ["sync"] as const },
		port: 3000,
	},
});

await engine.init(); // loads Rapier, opens the port, starts ticking

const room = engine.createRoom();

room.spawn("ground");
room.spawn("ball", { x: 0 });

engine.network.on("connection", (socket) => room.join(socket));

// After every tick: each socket gets what it has not seen yet, then the changes count as sent.
room.on("update", () => {
	for (const socket of room.sockets) {
		const frame = room.frame(socket, room.entities.values());

		if (frame !== undefined) {
			socket.send("sync", frame);
		}
	}

	room.clean();
});
```

### Client

```ts
import { defineEntities, Engine, PositionEntity, type PositionEntityOptions, type World } from "phoenix.engine/client";
import { BoxGeometry, Mesh, MeshNormalMaterial, SphereGeometry } from "three";

class Ball extends PositionEntity<unknown> {
	public constructor(world: World<any, unknown>, context: unknown, options: PositionEntityOptions = {}) {
		super(world, context, options);

		this.group.add(new Mesh(new SphereGeometry(0.5), new MeshNormalMaterial()));
	}

	public render(): void {}
}

class Ground extends PositionEntity<unknown> {
	public constructor(world: World<any, unknown>, context: unknown, options: PositionEntityOptions = {}) {
		super(world, context, options);

		this.group.add(new Mesh(new BoxGeometry(100, 1, 100), new MeshNormalMaterial()));
	}

	public render(): void {}
}

const engine = new Engine({
	// Same kind names as the server, mapped onto the classes that draw them here.
	world: { entities: defineEntities({ ball: Ball, ground: Ground }) },
	network: {
		in: { events: ["sync"] as const },
		out: { events: [] as const },
	},
});

document.body.appendChild(engine.renderer.view);

await engine.init();

// The camera turns around its anchor: placed by pitch and distance, never by position.
engine.renderer.camera.pitch = 0.45;
engine.renderer.camera.distance = 13;

// The whole of the netcode: a frame in, a world updated, each entity reading its own bytes.
engine.network.onMessage("sync", (reader) => engine.world.sync(reader));

await engine.network.connect("http://localhost:3000");
```

## How it works

### The big picture

```
                 SERVER (Bun)                                       CLIENT (browser)
 ┌──────────────────────────────────────────┐          ┌──────────────────────────────────────┐
 │ Engine                                   │          │ Engine                               │
 │  ├─ GameLoop ── tick ──┐                 │          │  ├─ GameLoop ── frame ──┐            │
 │  ├─ NetworkSystem      │                 │          │  ├─ NetworkSystem       │            │
 │  └─ rooms ─────────────┤                 │          │  ├─ InputSystem         │            │
 │       World (room)  ◄──┘                 │          │  ├─ RenderSystem ◄──────┤            │
 │        ├─ entities (write themselves)    │  frames  │  ├─ AudioSystem         │            │
 │        ├─ physics (Rapier world)         │ ───────► │  ├─ AssetManager        │            │
 │        ├─ sockets                        │          │  └─ World (mirror) ◄────┘            │
 │        └─ replication                    │ ◄─────── │       └─ entities (read themselves)  │
 │                                          │  events  │                                      │
 └──────────────────────────────────────────┘          └──────────────────────────────────────┘
                         ▲                                              ▲
                         └──────── shared: kind names, event lists, payload schemas ──┘
```

The server is the authority. It runs the rules and the physics, and tells each client what it can see. A client never decides anything about the world: it sends intentions (keys, camera, chat), receives frames, and draws.

### Engine

There is one `Engine` per process on each side, and it owns every subsystem.

**Server** — `new Engine(options)`:

| Option     |                                                                                                                                                                                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entities` | The registry from `defineEntities`: the kinds every room can spawn.                                                                                                                                                                                                                                                               |
| `context`  | Handed to every entity as `this.context`. Defaults to the engine; a game passes itself.                                                                                                                                                                                                                                           |
| `network`  | `in`/`out` event lists and schemas, `limits` per event, `port`, `origins`, `TLS`, `proxied`, and `ws`/`http` transport limits.                                                                                                                                                                                                    |
| `loop`     | `TPS` (ticks per second), `turbo`, `speed`. Every tick is exactly `1 / TPS` seconds (times `speed`): a server that falls behind runs several in a row to catch up, up to a tenth of a second's worth, and drops the rest. So each step of the physics is the same, and a client predicting its own player can run the same steps. |
| `rooms`    | `maximum` rooms per process: `createRoom` throws past it.                                                                                                                                                                                                                                                                         |

`await engine.init()` loads Rapier, opens the network and starts the loop.

| Rooms                                                                       |                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createRoom({ maxPlayers?, capacity?, public = true, inviteCode?, seed? })` | Opens a room. `maxPlayers` is how many sockets can join it (defaults to its capacity); `capacity` how many entities it holds at once (default 65535); a room that is not `public` is left out of `fullestRoom`; the invite code defaults to a free random one of `INVITE_CODE_LENGTH` characters from `INVITE_CODE_ALPHABET`. |
| `fullestRoom(...exclude)`                                                   | The public room with the most players that still has a free seat, skipping the invite codes given. For quick play.                                                                                                                                                                                                            |
| `getRoom(code)`, `destroyRoom(code)`, `rooms`                               | Look up, close, and every open room by code.                                                                                                                                                                                                                                                                                  |
| `occupancy()`                                                               | `{ [code]: { players, maxPlayers, public } }` for every open room, for the server's own use: it lists private rooms' codes, so it is never served.                                                                                                                                                                            |

Besides WebSockets (`GET /ws`), the server answers HTTP: `GET /infos` (`{ players, maxPlayers, uptime }` for the whole server), `GET /ping`, `GET /rooms/:code` (that room's `{ players, maxPlayers, public }`, or 404, so a client can find which server has a room without any server listing its codes), and any GET route a game adds with `engine.network.route(path, (request) => Response)` before `init` (path parameters are in `request.params`). All of them get the network's CORS and rate limits, and so does the WebSocket upgrade: a socket opens only from an allowed origin, within the request rate.

A room is safe to destroy from inside its own tick, with `engine.destroyRoom(code)` or `room.destroy()`: the tick finishes without running anything else of it, its physics is freed afterwards, and the engine drops it. A spawn into a full room throws before the entity is built, so it leaves no body behind.

**Client** — `new Engine(options)`:

| Option     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `world`    | `{ entities, context, capacity?, seed? }`: the same kind names as the server, mapped onto the classes that draw them.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `network`  | `in`/`out` event lists and schemas: the mirror of the server's declaration. `simulation: { latency, loss }` starts with simulated lag (ms) and loss (0 to 1), for testing under bad conditions.                                                                                                                                                                                                                                                                                                                        |
| `assets`   | `path` (base URL for every asset), `draco` and `ktx2` (decoder folders, for compressed models and textures), `meshopt`, `crossOrigin`, `headers`.                                                                                                                                                                                                                                                                                                                                                                      |
| `inputs`   | `{ binds }`: every action and its default keys. The keys of this object are the only action names the input API accepts.                                                                                                                                                                                                                                                                                                                                                                                               |
| `loop`     | `FPS` cap (`Infinity` for the display's rate), `speed`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `renderer` | Resolution, background, fullscreen, WebGL/WebGPU (`"WebGPU"` loads three.js's `WebGPURenderer` only when chosen and falls back to WebGL 2 where WebGPU is missing; it converts the built-in materials, but draws no `ShaderMaterial`, `onBeforeCompile` patch or `Text`, and the editor's grid, plane and axes use `ShaderMaterial`), `shadows` (a three.js shadow map type such as `PCFShadowMap`; unset, no shadows), `toneMapping` (such as `NeutralToneMapping`) and `exposure`, and three.js renderer parameters. |
| `audio`    | `globalVolume` (0 to 1) and `muteInitial`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `native`   | App-like page behaviour, on by default (see [UI kit and native feel](#ui-kit-and-native-feel)).                                                                                                                                                                                                                                                                                                                                                                                                                        |

`await engine.init()` builds the renderer, the audio context and the inputs, then starts the loop. `engine.isMobile` says whether this looks like a phone or tablet; the camera takes a mouse and fingers either way.

### Rooms and worlds

A `World` holds entities, hands out ids and ticks them. Both sides share its query API:

```ts
room.get(id);                 // any entity
room.get(id, Player);         // only if it is a Player
room.each(Crate, (crate) => …);
room.all("player");           // by kind name, typed from the registry
room.count(Player);
room.clear("crate");
room.on("spawn" | "despawn" | "beforeUpdate" | "update", …);
```

On the **server**, a world is a **room**: it also has an `inviteCode`, `maxPlayers`, `public`, the `sockets` that joined it, a Rapier `physics` world, and `spawn`, `join`, `leave`, `frame`, `clean` and `broadcast`. `room.join(socket)` returns `false` when the socket is already in it or it is full, and takes the socket out of any other room first. A disconnected socket leaves its room by itself, after the game's `disconnection` listeners. The room emits `join` and `leave` with the socket whenever one comes in or goes out, whichever way it went (`leave`, joining another room, disconnecting, the room being destroyed): what a player leaving means for the game goes in one `leave` listener. `socket.room` says which room a socket is in, typed as the engine's `Room` (its entities, context and events). An entity's `room` is an untyped `World`, since its class cannot take a type built from the engine it is part of; a game types it by overriding the getter in its base entity class: `protected override get room(): GameEngine["Room"] { return super.room as GameEngine["Room"]; }`. `socket.data` is the game's own per-socket data, typed by augmenting `SocketData`:

```ts
declare module "phoenix.engine/server" {
	interface SocketData {
		player?: Player;
	}
}
```

On the **client**, a world is a **mirror**: `sync(reader)` applies a frame. Replicated entities carry the server's (positive) ids; entities the client spawns itself with `engine.world.spawn(kind, options)` (effects, previews, decorations) get negative ids, so the two never collide and local ones never go on the wire. The world's `group` is in the scene already, and every entity's `group` goes in it.

### Entities

Every game object is a class. Each side has its own chain, and they differ in exactly the half of the wire they handle:

|                  | Server (`phoenix.engine/server`)                                                                                                                                                 | Client (`phoenix.engine/client`)                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Entity`         | `update(dt)`, `serialize(writer)`, `serializeUpdate(writer)`, `isDirty`, `clean()`                                                                                               | `update(dt)`, `deserialize(reader)`, `deserializeUpdate(reader)`, and `render(dt)`: a hook for the game to refresh visuals (after a size change, say); the engine never calls it |
| `PositionEntity` | `position` (an `ObservableVector3`), `rotation` (an `ObservableQuaternion`), `yaw` (get and set), a Rapier `body`, `embody(desc, ...shapes)`, `beforePhysics()`/`afterPhysics()` | `position` and `rotation` (a `Quaternion`) brought to `targetPosition`/`targetRotation` by `updatePosition`/`updateRotation`, `yaw`, a three.js `group` placed there every frame |
| `MovingEntity`   | Options for a starting `velocity`, `gravityScale`, `damping`, each set on the body only when given; `applyImpulse`                                                               | —                                                                                                                                                                                |

A **box, a crate, a player are the game's classes**, written once per side, extending these. Behaviour goes in the entity's own `update`. Lifecycle hooks are `onSpawn` and `onDestroy`; `destroy()` removes an entity.

- **Reserved names**: the base classes own `id`, `kind`, `type`, `alive`, `spawnTime`, `age`, `world`, `context`, `slot` (server), `position`, `rotation`, `body`, `group`, `targetPosition`, `targetRotation`. A subclass field with one of these names silently breaks the engine's own; call a game's own "kind of crate" `variant`, not `kind`.
- **Interpolation on the client** is the game's: each frame `updatePosition(dt)` and `updateRotation(dt)` bring the shown `position`/`rotation` to the server's `targetPosition`/`targetRotation`, then `group` is placed there. By default they jump; override either one, without calling `super`, to ease or interpolate, per entity class. `this.world.serverTime` is the server time of the frame being read in `deserialize`/`deserializeUpdate`, for buffering samples. `teleport(x, y, z)` sets both position and target.
- **Acting on a specific entity** (grab, buy, hit): the client sends that entity's `id`, and the server checks it with `room.get(id, Kind)`. If each side picks "the nearest" on its own, they can pick different ones.

### The entity registry

```ts
// server                                        // client
defineEntities({ player: Player, crate: Crate });
defineEntities({ player: PlayerView, crate: CrateView });
```

A **name** is what the two sides agree on — never a class. A kind's wire code is its place in the sorted list of names, so both sides must declare the same names. The registry is also what types `room.spawn("player", options)`: the options are the class's own constructor options.

### The tick

Every server tick, for every room, in this order:

1. the room's `"beforeUpdate"` event, then every entity's `update(dt)` — game rules, input turned into velocity;
2. the physics step: `beforePhysics()` on every body (what code changed goes in: the rotation of a body with locked rotations, the position and rotation of a fixed one), `physics.step()`, then `afterPhysics()` (Rapier's positions come back out), then `onTouch`/`onTouchEnd` for every touch that started or ended;
3. the room's `"update"` event — where a game sends its frames, then calls `room.clean()`.

So what goes out in a frame is always the state _after_ contact. The client runs the same shape every display frame: `world.update(dt)` (`"beforeUpdate"` listeners, then every entity's `update`: `updatePosition`/`updateRotation` bring what is shown to what the server sent, as the game decides, and its `group` follows), then the renderer's `"render"` event (the place for code that must see this frame's positions), then `camera.update(dt)` (the camera follows its target), then the draw.

### Physics

Each room owns a Rapier world with gravity `GRAVITY` (−9.81). An entity joins it by calling `embody` in its constructor:

```ts
this.embody(RigidBodyDesc.dynamic(), ColliderDesc.cuboid(0.5, 0.5, 0.5).setFriction(0.6));
```

- **Rapier owns the motion.** Velocity, mass and gravity live on `entity.body`; read and change them there. Pass `wakeUp: true` when changing a sleeping body (`setLinvel(v, true)`), or the change is ignored.
- **Body types**: `dynamic` (moved by forces and contacts), `fixed` (floors, walls; moved only by code: `entity.position.set(x, y, z)`, `rotation` or `yaw`, and it goes into the body before the next step, and nothing is read back after it), `kinematicPositionBased`/`kinematicVelocityBased` (moved by code through its `body`, with `setNextKinematicTranslation` or `setLinvel`; pushes others, is never pushed; where it ends up comes back to `entity.position` after the step).
- **Moving a dynamic or kinematic body**: its position belongs to the body and is read back from it after every step. Move it through the body (`setLinvel`, `applyImpulse`, `setNextKinematicTranslation`), or jump it somewhere with `teleport(x, y, z)`, which also wakes it. Writing `entity.position` does not move it: while it is awake, the next step overwrites the write; while it sleeps, clients are sent a position the body is not at, and it snaps back once it wakes.
- **Mass** comes from the colliders: `density × volume`, or `ColliderDesc.setMass(m)`.
- **Rotation** is a quaternion, `entity.rotation`, copied to and from Rapier's as it is. A body with all rotations locked (`lockRotations()`) is turned by code: set `entity.yaw` (a turn about the vertical axis, standing it upright) or `entity.rotation.setFromEuler(pitch, yaw, roll)`, and it goes into the body before each step. Otherwise the physics turns it, and its rotation comes back out after. Spawn options take `pitch`, `yaw`, `roll` in radians, applied yaw, then pitch, then roll.
- **`body.userData`** is the entity, so a raycast or contact can find what it hit: `hit.collider.parent()?.userData`.
- **Sleeping**: a body at rest sleeps; its position stops changing, so it drops out of every frame.
- **Touches**: override `onTouch(other)` and `onTouchEnd(other)` on a server entity and it hears every other entity it starts or stops touching, after the step, once per pair of entities however many colliders touch. A collider with `setSensor(true)` is a zone things pass through: a kill brick, a checkpoint, a coin. Only entities that override one of the two make their colliders report, so resting crates cost nothing; the entity they touch hears of it too, through its own hooks. Destroying either side ends the touch on the other. Two fixed bodies never touch: one of the two must move.

```ts
class Coin extends PositionEntity<Game> {
	public constructor(world: World<any, Game>, context: Game, options: PositionEntityOptions) {
		super(world, context, options);
		this.embody(RigidBodyDesc.fixed(), ColliderDesc.ball(0.4).setSensor(true));
	}

	public override onTouch(other: PositionEntity<any>): void {
		if (other instanceof Player) {
			other.coins++;
			this.destroy();
		}
	}
}
```

### Replication

`room.frame(socket, visible)` builds one socket's frame from what it last received to `visible`:

```
[u8 event] [u32 server time ms] [u16 despawns][id]…  [u16 spawns][kind u8][id u16][serialize]…  [u16 updates][id u16][serializeUpdate]…
```

- **What a socket sees is the game's call**: all entities, a chunk, a view cone. What leaves `visible` despawns; what enters it spawns. For "everything within a radius", a `SpatialGrid` answers without scanning the room:

  ```ts
  const grid = new SpatialGrid<PositionEntity<any>>(32);
  const visible: PositionEntity<any>[] = [];

  room.on("spawn", (entity) => entity instanceof PositionEntity && grid.insert(entity));
  room.on("despawn", (entity) => grid.remove(entity as PositionEntity<any>));
  room.on("update", () => {
  	for (const entity of room.bodies) grid.update(entity);   // whatever can move; here, the physics bodies
  	for (const socket of room.sockets) {
  		const frame = room.frame(socket, grid.query(socket.data.player!.position, 60, visible));
  		if (frame !== undefined) socket.send("sync", frame);
  	}
  	room.clean();
  });
  ```
- **Each entity is encoded once per tick** into a shared buffer; every socket's frame copies those bytes.
- **Records carry no length**: each entity reads exactly what its server side wrote. `serialize`/`deserialize` must write and read the same fields in the same order, `super` first.
- **`PositionEntity`'s part**: a spawn writes the position (3 × `Float32`) and the rotation packed into a `Uint32` ("smallest three": the largest component dropped, the other three at 10 bits each, within 0.25°). An update writes 4 flags (x, y, z, rotation), then only what changed: a position axis past `POSITION_EPSILON`, the rotation once it turned more than `ROTATION_EPSILON` radians.
- **A still room sends nothing**: an entity is only in the updates while `isDirty`; `frame` returns `undefined` when there is nothing to say.
- **`room.clean()` counts the changes as sent** — call it once every socket had its frame this tick.

Adding a field to a kind changes no protocol and no schema, only that kind's two classes. A field set once at spawn is a line in `serialize` and its mirror in `deserialize`. A field that changes later also needs `serializeUpdate`/`deserializeUpdate`, and the server class must report it in `isDirty` and reset it in `clean()`, or the change never leaves the server (an `ObservableVector3`'s `hasUpdated`/`store` does this for vectors; for a number, keep the last sent value next to it).

### The protocol

Each side declares the events it receives (`in`) and sends (`out`), and optionally a schema per event. Schemas are written with BinarySchema and compiled ahead of time: a schema file exports them as default, the `binaryschema` command generates their encoders and decoders next to it, and the game hands the engine the generated file's default export.

```ts
// client.ts
import { field, type Schemas } from "@nasselk/binaryschema";

export default {
	join: { fields: { code: field.string({ maxLength: 16 }) } },
	chat: { fields: { text: field.string({ maxLength: 256 }) } },
} satisfies Schemas;
```

```ts
// bunx binaryschema client.ts   → client.gen.ts
import clientSchemas from "./client.gen";

export const CLIENT_EVENTS = ["join", "chat"] as const;

// out: { events: CLIENT_EVENTS, schema: clientSchemas }
// client: engine.network.send("chat", { text: "hi" });
// server: network.onMessage("chat", (socket, { text }) => …);
```

The engine only calls a schema's `encode(data, writer)`, `decode(reader)`, `minByteLength` and `maxByteLength` (its `Schema` type), and types `send` and `onMessage` from them. Regenerate after any change to a schema file: the generated file is what goes on the wire.

An event's code is its index in its list, so both sides must use the same lists — keep them in a folder both import. A direction holds up to 256 events. The engine sends nothing of its own: a game that wants its ping measures it with its own events and sets `engine.network.stats.latency`, which `EditorView` shows. An event without a schema carries raw bytes (the `sync` frame) or nothing. The server enforces `limits` per event (`maxRate`, `byteLength`) and closes connections that break them. A limit without a `byteLength` holds an event with a schema to its schema's `minByteLength`/`maxByteLength`, so a string field needs a `maxLength` for its size to be capped; the size of an event with no limit is checked only against `ws.maxMessageSize`. After a dropped connection the client reconnects by itself, as a new socket that is in no room: the game seats it again. The client world is **not** cleared on its own: on `engine.network.on("reconnection")`, call `engine.world.clear()` before the game rejoins its room, or entities despawned while the connection was down stay on screen forever.

`onMessage` takes one handler per event, since a raw reader can only be read once: registering a second throws. It returns a function that removes the handler. To watch all traffic, listen on `network.on("message")`.

Socket API: `socket.send(event, data)`, `socket.cork(fn)` (batch), `socket.disconnect(reason?, code?)` (with a close frame), `socket.terminate()` (at once), `socket.subscribe(topic)`/`unsubscribe(topic)`, `room.broadcast(event, data)`, `network.broadcast(topic, event, data)`.

### Client systems

| System                           |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine.renderer`                | three.js `scene`, `camera` (the game's `Camera`: `target`, `yaw`/`pitch`, zoom), `activeCamera` (the camera drawn and the only one hearing the canvas's mouse and touch: `camera` unless something else is set, like the editor's flying camera; `camera` keeps updating meanwhile), `view` (the canvas to mount), `resolution`, `setFullscreen()`. The camera keeps its vertical field of view (`fov`, default 75°) and widens it on narrow screens so at least `minHorizontalFov` (default 60°) stays visible across, which keeps phones in portrait playable. The camera reads no keys itself: a game drives it from its own actions. `camera.turn` and `camera.tilt` (-1 to 1) turn and tilt it every frame at `turnSpeed`/`tiltSpeed` radians per second, the way a drag does. There is one `Camera` class, for the game and the editor alike, and it takes a mouse and fingers on any device: a held button (`turnButton`) or one finger turns it, the wheel or a pinch zooms it, and with `panning` another button (`panButton`) or two fingers slide it. It turns around its `anchor`, a point of its own, from `yaw`, `pitch` and `distance`: with a `target` the anchor copies it every frame (it only reads the target, so it never moves the player); without one, `flyForward`/`flyRight` and panning move it. Options decide the rest: pitch limits (`±Math.PI / 2` reaches straight down), `turnsAbout: "eye"` to look around in place, `zoomMode: "lens"` to zoom the lens instead of the distance. `lookFrom(direction, seconds)` swings it round its anchor to look from a side, `orbit(yaw, pitch)` turns it by so many radians. |
| `engine.inputs`                  | Actions over physical key codes, declared by the `binds` option: `mapActionToKeys(action, ...codes)`, `unmapActionFromKeys(action, ...codes)` (no codes clears the action), `onActionStart`, `onActionStop`, `isActionRunning`, `isInputPressed`, `onPressInput`. Mouse buttons bind as `"Pointer0"`… `keyLabel(code, names)` names a key to show the player: the game's name for it, else what it prints on their keyboard layout. Keys typed into a text field never reach actions; losing focus releases everything.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `engine.network`                 | `connect(url, attempts = 1)` (retries a connection that fails to open, with backoff), `send`, `onMessage` (returns a remover), `on("connection" \| "disconnection" \| "reconnection" \| "stats")`, `stats`, and simulated `latency`/`loss` for testing under bad conditions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `engine.assets`                  | `load(kind, id, source)`, `loadAll(manifest)`, `get`, `instance(id)` for model copies (sharing geometries and materials), `release`, `on("progress" \| "complete" \| "error")`. Kinds: `model` (glTF), `texture`, `sound`, plus `material` and `geometry` for ones built in code, and any kind added with `register(kind, loader)`. A sound's source is a URL or Howler's options with `src`: `{ src: "/music.webm", loop: true, html5: true }` streams long music instead of decoding it whole; `sprite` maps names to `[start, duration]` for `engine.audio.play(id, name)`. Three things to know: a loaded colour texture needs `texture.colorSpace = SRGBColorSpace` (the loader cannot tell colour from data maps); a model keeps its glTF clips on `model.animations`, and so do its copies; copies share their materials, so tinting one copy tints them all; give it a cloned material first. `assets.anisotropy = 8` sets anisotropic filtering (sharper textures seen at an angle) on every texture it has loaded or cached, inside models and materials too, and on everything loaded or saved by `textureBuilder` afterwards; it is capped at `assets.maxAnisotropy`, the GPU's limit, known once the renderer is up. A texture made any other way takes it with `assets.applyAnisotropy(texture)`.                                                                                                                                                                                                                                                                                                                                     |
| `engine.assets.cache`            | Every shared resource by kind and id, freed once on `release`: `get`, `set`, `getOrCreate(kind, id, create)` for a material or geometry built in code once and shared by every mesh, `entries(kind)`, `clear(...kinds)`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `engine.audio`                   | `play(id)`, `pause`, `stop`, `volume`, `muted`. The context unlocks on the first user gesture.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `engine.renderer.textureBuilder` | Textures drawn in code on an `OffscreenCanvas`: `draw(ctx => …, clear?, width?, height?)` hands you a reset 2D context, `save(name)` turns it into a three.js `Texture` stored in the cache as a `texture` under that name, `download(name)` saves a `.png`. One shared builder: draw, save, draw the next.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `engine.audio.soundBuilder`      | Synthesises sounds in code, for feedback before a game has recorded audio: layers of `tone(type, notes, step, volume?, start?)` (notes one after the other), `sweep(type, low, high, period, repeat?, volume?, start?)` (a siren), `noise(duration, from?, to?, volume?, start?)` (low-passed noise: water, wind, impacts) and `layer(end, build)` for any Web Audio nodes. `save(name)` renders them once into a `sound` in the cache, played with `engine.audio.play(name)` under the master volume and mute; `download(name)` saves a `.wav`. Times are in seconds from the start of the sound.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `engine.loop`                    | `maxFrameRate`, `stats`, `on("frame" \| "frameStart" \| "frameEnd")`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `Text`                           | `new Text("name", { fontSize, color, outlineWidth, anchorX: "center", billboard: true })` from `phoenix.engine/text`: a three.js mesh, so it goes in an entity's `group`. `preloadFont(url, characters)` builds glyphs ahead of time; `engine.assets.register("font", fontLoader())` loads fonts through the asset manager; `configureText` sets the default font before the first text. `text.destroy()` frees it. Each `Text` is its own draw call and is never batched, so hundreds of labels cost hundreds of draws: hide the far ones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `EditorView`                     | A development overlay: `const view = new EditorView(engine); engine.renderer.scene.add(view); await view.init("#stats")`. Grid, axes, FPS/ping/bandwidth/TPS panels in that element (TPS: server frames received per second, 0 while the room is still), `fly(enabled?)` to fly its own `camera`, a `Camera` set up to fly free, from where the game's camera is (WASD flies, Shift faster, arrows turn, right drag or one finger looks around, left drag or two fingers slide, the wheel or a pinch zooms the lens; the `EngineEditor` toolbar's camera tool calls it). It becomes the renderer's `activeCamera`, while the game's camera keeps following its target, outlined by `frustum`; `viewFrom(axis)` and `orbit(x, y)` for the navigation gizmo (they call the drawn camera's `lookFrom` and `orbit`), `toggleWireframe`, `toggleGrid`, `toggleShadows` (stops every light casting, and gives exactly those back) and `toggleStats`, each switched on or off by its argument and flipped without one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `engine.renderer.batcher`        | `batch(root)` draws the static scenery under `root` in few draw calls: plain meshes become instances of one `BatchedMesh` per material, shadow setting and geometry layout, in place. Sprites, `Text`, invisible objects and meshes with `userData.batch = false` stay as they are. For things that never move: a batched mesh no longer exists on its own. The batches are freed with the renderer, or sooner with `release(root)` when that scenery is taken down (a level unloaded). Its options: `tints: true` puts materials that differ only by their `color` in one batch, drawn in white with each instance in its own colour (a shader patched with `onBeforeCompile` then finds that colour in `vColor`, not in `diffuse`), and `budget` caps the triangles in one batch, halving a bigger one across its longest side until each piece fits, so three skips the pieces off screen while light batches stay one draw (a few tens of thousands suits a map seen from above).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `storage`                        | `localStorage`, falling back to `sessionStorage`, then to memory, where storage is blocked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `SettingsStorage`                | A game's settings in `storage` under one key: `load()` gives the defaults with the stored ones merged over them, `save(values)` writes only what differs from the defaults (a key once written stays written, so a player who picked the default keeps it if the default changes), `reset(values)` goes back to the defaults and clears storage, `stored(path)` reads one stored value. `createSettings` is the reactive version games use. |

### Settings

```ts
// settings.svelte.ts in the game
import { createSettings } from "phoenix.engine/settings.svelte";
import defaultSettings from "./settings.json";

const store = createSettings("settings", defaultSettings);

export const settings = store.values; // reactive, typed from settings.json
export const defaults = store.defaults;
```

`settings` is a `$state` object: bind to it (`bind:value={settings.audio.volume}`) and read it in effects. Every change is saved, as only what differs from the defaults, so a default changed in a later version reaches players who never touched it. `store.reset()` goes back to the defaults; `store.stored("audio.volume")` tells whether a setting was ever saved. It ships as source, like the components, and is compiled by the game's Svelte plugin.

### Servers

A game lists its servers by mode and region (`Servers`), each with a `url` and a `countryCode`. `closestServer(listServers(servers), await getCountryCode(hostedOnCloudflare))` picks the nearest to the player, from the country Cloudflare reports. `rankServers` orders them all, the player's country first, so `engine.network.connect(rankServers(list, country).map(({ url }) => url))` falls back to the next server when one is down or full (a full server refuses before the socket opens); `engine.network.url` says which one it reached. `await rankServersByLatency(list, country)` ranks them the same way, then pings the servers of the nearest country at once (`GET /ping`) and puts the first to answer first, so a country with a server on each coast sends each player to the nearer one. Joining a room by code with several servers, `findRoomServer(servers, code)` asks every server's `GET /rooms/:code` at once and answers with the first that has it, so no server ever has to list its rooms.

### Languages

```ts
import { Languages, type Translation } from "phoenix.engine/client";
import en from "./text/en-US.json";

type Text = typeof en;

const files = import.meta.glob<Translation<Text>>(["./text/*.json", "!./text/en-US.json"], { import: "default" });
const others = Object.fromEntries(Object.entries(files).map(([path, load]) => [path.slice("./text/".length, -".json".length), load]));

export const languages = new Languages(en, others);
```

English is built in; every other language loads only when a player picks it, and shows English wherever it leaves something out. `languages.load("fr-CA")` gives that locale's text, else another of its language (`fr-FR`), else English. `languages.locales` lists them for a picker, each named in its own language. `format(text.menu.joined, { name })` fills placeholders.

### Platforms

```ts
import { createPlatform, NitroPlatform } from "phoenix.engine/client";

// CrazyGames, Poki or MSN when the page runs there (or ?poki=true…); on the game's own site, its ad network
const platform = createPlatform({ fallback: (options) => new NitroPlatform({ ...options, site: 1234 }) });

platform.on("invite", (code) => game.join(code));
platform.on("settings", ({ muted }) => { if (muted !== undefined) settings.audio.muted = muted; });
platform.on("adStart", () => (engine.audio.muted = true));
platform.on("adEnd", () => (engine.audio.muted = settings.audio.muted));

await platform.init();
platform.loadingEnd();

if (await platform.requestAd("rewarded")) giveReward();
```

A `Platform` is the site the game runs on, with its SDK behind one API. What the platform starts arrives as events (`login`, `logout`, `settings`, `invite`, `adStart`/`adEnd`, `adblock`); what the game asks for is a method (`requestAd`, `setRoom`, `gameplayStart`, `login`). A first word that nobody is signed in is a `logout`, so a game drops a session whose platform account logged out meanwhile, and gameplay the game reports while an ad covers it reaches the platform once the ad is over. Every method waits for `ready`, which never rejects, and does nothing where the platform failed to start: an ad blocker or a missing script leaves the game running as on its own page. `controls` names what the platform decides instead of the player (fullscreen, mute, chat, the profanity filter), for the game to hide those settings, and `offersLogin` says whether it has a login of its own to offer. Rooms: `takeInvite()` gives the room the page was opened to join, once; `setRoom(code)` shows the room in the address bar, tells the platform, and returns the invite link. Ad networks for the game's own site (`NitroPlatform`) are platforms too, but never detected: the game passes one as `fallback`, made only when no portal runs the page. What the game does with all of it, from joining a room to what a reward is, stays in the game.

### UI kit and native feel

```ts
import "phoenix.engine/native.css"; // first, so the game's styles override it
import Joystick from "phoenix.engine/ui/Joystick.svelte"; // multi-touch virtual stick
import GridLayout from "phoenix.engine/ui/GridLayout.svelte";
import GridCell from "phoenix.engine/ui/GridCell.svelte";
import AdSlot from "phoenix.engine/ui/AdSlot.svelte"; // banner ad, shown by the game's SDK
import EngineEditor from "phoenix.engine/ui/EngineEditor.svelte"; // development editor panel
```

- **`Joystick`**: placed with `top`/`left`/`right`/`bottom`, sized with `size` (any CSS length), with a `deadZone` (default 0.15). With a `stickyZone` element, pressing anywhere in it brings the stick to the finger (the zone then hears every press, so put the joystick inside it), and `fade` hides it while nobody holds it. `onmove` gives `{ x, y, angle, distance }`: `angle` counterclockwise from the right, `distance` from 0 to 1 with the dead zone already taken out. Use these as they are. `onstart` and `onstop` bracket a touch. Styled through CSS variables: `--joystick-size`, `--joystick-base`, `--joystick-base-border`, `--joystick-blur`, `--joystick-layer`, `--joystick-fade-time`, `--joystick-stick`, `--joystick-stick-size`, `--joystick-stick-border`, `--joystick-stick-held`, `--joystick-return`. Unset, they fall back to the `--ui-*` tokens a game may define (`--ui-sunken`, `--ui-accent-fill`, …), then to built-in colours.
- **`GridLayout`** and **`GridCell`**: a full-screen 3 × 3 grid, with `padding` and `gap`. Content goes in a cell through a `GridCell` inside the grid: `<GridCell at="top_right" direction="column" z={2}>…</GridCell>`. `at` is one of `top_left`, `top_center`, `top_right`, `middle_left`, `middle_center`, `middle_right`, `bottom_left`, `bottom_center`, `bottom_right`. `direction` is how the cell stacks what it holds: `"row"` by default in the centre column, `"column"` on the sides. `z` decides which cell draws on top where cells overlap: by default `middle_center` 4 (menus, dialogs); `top_center` and the bottom corners 3 (timers, mobile buttons and joysticks); `bottom_center` and `middle_left`/`middle_right` 2 (bars, chat, panels); the top corners 1 (minimap, stats). It only orders a grid's own cells: the grid stacks with the rest of the page as one layer. A `GridCell` can also set its own `padding` and `gap`, which otherwise come from the grid's. Several `GridCell`s may share a position: their contents follow one another in the order the cells were created (one inside an `{#if}` that turns on later goes last), and `direction`, `z`, `padding` and `gap` are the position's, each taken from the first cell that sets it, with a warning when they disagree. A `GridCell` draws nothing where it is written: the grid draws its content in the cell, so it works inside `{#if}` and `{#each}`, and outside a `GridLayout` it throws. The grid lets clicks through except on what a cell holds. What a cell holds keeps its own size: never shrunk to fit, it overflows the cell on the side its alignment points away from (both sides when centred). A child's `width: 100%` or `flex: 1` is relative to the whole cell.
- **`AdSlot`**: a banner ad, filled by whatever the game passes as `ads`, usually its platform SDK: anything with `requestBannerAd(id, width, height)` and `clearBannerAd(id)` (`BannerAds`). On mount it asks for a banner the size of `dimensions` (300 × 250 by default) in an element with that `id`, and clears it on unmount; `onmount` replaces that request with the game's own. The banner keeps its pixel size and is zoomed to `width`. Without `ads.requestBannerAd` (no ad platform on this page), it draws nothing, unless `placeholder` is set: then a dashed box the banner's size (`--ad-placeholder-ink`, `--ad-placeholder-fill`), so the layout can be checked in development.
- **`EngineEditor`**: the development editor, drawn over the game: a vertical toolbar on the left with the tools play (`none`), free camera, select, move and rotate, and remove (`EditorTool`). Picking one highlights it; the camera tool flies the editor's own camera (`view.fly`), and picking another tool goes back to the game's; the others do nothing yet. Under it, a second bar of toggles that switch on and off independently: wireframe, grid and axes, shadows, stats panels, the navigation gizmo, and the game's interface: that last one only flips `editor.ui`, and the game hides its own menus and HUD while it is false. Every choice lives in one store, `editor` (an `EditorState`), which the bars read and write; `bindEditor(view)`, exported by the component's module, makes the view follow it (`view.fly`, `toggleWireframe`, `toggleGrid`, `toggleShadows`, `toggleStats`) from the moment it is called, whether or not the editor is on screen. Call it once where the view is made, in development: `import("phoenix.engine/ui/EngineEditor.svelte").then(({ bindEditor }) => bindEditor(view))`. Bottom right, a navigation gizmo like Blender's shows the axes as the camera sees them, in the colors of `view.axes`: click a ball to swing round and look from that side, drag it to orbit (the game's camera around its target, within its pitch limits; the editor's around the point `distance` ahead). Takes `view`, the game's `EditorView`. Its look is its own (translucent glass, an orange highlight) and ignores the game's theme; it scales with the window like the template's interface. Load it only in development, with a dynamic `import()` behind `import.meta.env.DEV`, so it stays out of the production bundle.

The engine's `native` option (on by default) blocks the context menu, zooming (pinch, ctrl + wheel, the keyboard shortcuts) and dragging out of the page, stops Tab moving focus from one control to the next, and keeps clicked buttons and links from taking focus, so Space or Enter never presses the last one again (`native: { focus: false }` brings both back), and keeps the arrow keys, Space, Page Up, Page Down, Home and End from scrolling, outside a text field, and the wheel, outside a list with room to scroll, so a game in a portal's iframe never scrolls the page around it (`native: { scroll: false }` brings it back); `native.css` makes the page unselectable and removes overscroll and tap highlights.

### Shared utilities

`Vector3` and `ObservableVector3` (mutate in place: `set`, `add`, `scale`, `normalize`, `dot`, `hasUpdated`; `cross`/`delta`/`midpoint`/`project` write into an optional `out`; y-up spherical helpers where `azimuth` is the yaw facing the vector), `SpatialGrid` (what is within a radius of a point), `HashGrid3D` (items with a size in a bounded grid: what a box overlaps, early-exit `each`, every overlapping pair; with `types` it sorts items by class and `query` hands them back by type; `clear()` keeps its cells and records, so a grid rebuilt every tick allocates nothing once warm), `Quaternion` and `ObservableQuaternion` (`setFromEuler`, `setFromYaw`, `setFromAxisAngle`, `toEuler`, `yaw`, `multiply`, `invert`, `slerp`, `angleTo`, `pack`/`unpack`, `hasUpdated(angle)`; `q` and `-q` count as the same rotation), `Interpolator` (`lerp`, `lerpAngle`, `lerpVector`, `slerpQuaternion`, tweens with an `InterpolationCurve`), angles (`angleDistance`, `signedAngleDistance`, `normalizeAnglePI`/`normalizeAngle2PI`, `closestAngle`, degrees ↔ radians), animation curves over time (`wave`, `syncedWave`, `fadeInHoldAndFadeOut`), colours (`hex(0xff8800)` → `"#ff8800"`, `hexToRgba`, `rgbaToHex`, `extractRGBA`), `BufferWriter.toPrecision`/`BufferReader.fromPrecision` (a value in a range to and from a few bits), `get`/`post`/`put`/`del` (JSON over HTTP with a timeout and retries; they return an `HTTPResponse<T>` and take `RequestSettings`), `clamp`, `wrap`, `randomInt`/`randomFloat`/`randomElement`/`weightedRandom` (each takes an optional random source, for seeded runs: every world has an `RNG`, seeded by its `seed` option or `createRoom({ seed })`, a `randomSeed()` by default), `EventEmitter` (`on` returns an unsubscribe function), `Thread` (typed messages and awaited requests to a worker, the same in Bun and browsers: `new Thread(worker)` on one side, `Thread.parent()` in the worker; `request` rejects on an error, a timeout or `terminate`), `Timer`/`Interval`/`Timeout`, `IDAllocator`, `CounterMap`, `deepMerge`/`deepCopy`, `normalizeText` (removes invisible characters, which could make one name look like another, collapses whitespace and trims)/`validateText`/`censorText`, `format` (fills `{name}` placeholders), and `log`/`warn`/`error`.

## Common tasks

Each of these already exists in the engine. A game that writes its own version ends up with two of everything: two caches, two volume controls, two texture pipelines.

**A texture drawn in code**, once, shared by every mesh that uses it:

```ts
const { textureBuilder } = engine.renderer;

textureBuilder.draw(
	(ctx) => {
		const gradient = ctx.createLinearGradient(0, 0, 0, 256);
		gradient.addColorStop(0, "#87ceeb");
		gradient.addColorStop(1, "#ffffff");
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, 256, 256);
	},
	true,
	256,
);

const texture = await textureBuilder.save("sky");

engine.assets.get("texture", "sky"); // the same texture, anywhere else
```

**A sound made in code**, played like a loaded one:

```ts
await engine.audio.soundBuilder.tone("triangle", [520, 780, 1170], 0.07).save("pickup");
engine.audio.play("pickup");
```

**A material or geometry shared by many meshes**, built the first time it is asked for and freed with the cache:

```ts
const wood = engine.assets.cache.getOrCreate("material", "wood", () => new MeshStandardMaterial({ color: 0x8b5a2b }));
const box = engine.assets.cache.getOrCreate("geometry", "crate", () => new BoxGeometry(1, 1, 1));
this.group.add(new Mesh(box, wood));
```

**Files**, loaded together with progress:

```ts
engine.assets.on("progress", (loaded, total) => (bar.value = loaded / total));
await engine.assets.loadAll({
	model: { tree: "/models/tree.glb" },
	texture: { grass: "/textures/grass.png" },
	sound: { jump: "/sounds/jump.webm" },
});
this.group.add(engine.assets.instance("tree")!);
```

**The camera following the player**, and turning from keys:

```ts
engine.renderer.camera.target = player.position;
engine.renderer.camera.turn = (engine.inputs.isActionRunning("turnRight") ? 1 : 0) - (engine.inputs.isActionRunning("turnLeft") ? 1 : 0);
```

**A name tag** over an entity:

```ts
const tag = new Text(name, { fontSize: 0.3, anchorX: "center", billboard: true });
tag.position.y = 2;
this.group.add(tag);
```

**Static scenery in few draw calls**: build it under one group, then `engine.renderer.batcher.batch(group)`.

**Shaders ready before they are drawn**: after adding a level, `await engine.renderer.warmUp()` compiles what is shown without freezing the page (one object at a time where the driver cannot link in the background) and resolves, then compiles what is hidden an object a frame, from `later` on. Hide the scene meanwhile (`scene.visible = false`) if it should not show half-ready.

**A smooth value** in a frame: `Interpolator.lerp(current, target, factor, deltaTime)`, `lerpAngle` for angles, `slerpQuaternion` for rotations. **A number on the wire in few bits**: `writer.writeUint8(BufferWriter.toPrecision(value, max, 8))` and `BufferReader.fromPrecision(reader.readUint8(), max, 8)`.

## Deploying

`phoenix setup` prepares a fresh checkout: `server/env/.env` from `server/env/.env.template` (an existing one is kept), the `server/ssl` folder, and `.keys/` for deploying (an empty `github.json` to fill in, and a line for each key still missing). `phoenix dev` runs the game server and the client together, the server under Bun's `--watch` from the game's root so changes in `shared/` reload it, and stops both when either stops. `--port <n>` moves the game server and points the client at it, `--client-port <n>` runs Vite on that port beside any other dev server of the game, and `--no-open` leaves the browser closed: `phoenix dev --port 3199 --client-port 5199 --no-open` is a second copy of the game for automated testing, next to the one you play.

A game may run **services** beside its game servers (an account service, an API), each a folder at its root listed in its `package.json`: `"phoenix": { "services": ["accounts"] }`. A service runs `<id>/src/index.ts` with its settings in `<id>/env/.env`: `phoenix setup` copies it from `<id>/env/.env.template`, and `phoenix dev` runs it beside the game under `--watch`, from the root, once it has that file. A service stopping leaves the game running.

The engine ships a `phoenix` command, which a game runs from its own root folder, usually through its `package.json` scripts (`"deploy": "phoenix deploy"`). What it reads stays in the game: `scripts/servers.json` (the servers per deploy branch, with paths relative to it), `.keys/` (the SSH key, and `github.json` with a GitHub user and token), the env files and TLS certificates `servers.json` points to, `shared/config.json` (`gameVersion`), `package.json` (`version`), `client/wrangler.jsonc` and `.github/workflows/deploy.yaml`, whose workflow must be named `Push docker image`.

- **`phoenix deploy`** asks for the new version (after `package.json`'s) and the deploy branch (`production` by default), checks that `main` is clean and up to date, and bumps `package.json`'s `version`. It bumps `gameVersion` with it only when the protocol changed since the branch's last release, which it asks after listing what may have: the files in `PROTOCOL_FILES` (events, schemas, `shared/config.json`, the entity registries) and in `servers.json`'s `protocol`, and the entities whose serialization changed. A release that keeps `gameVersion` leaves builds already out (a portal's, a tab left open) playing on the new servers. It commits and pushes `main`, tags the commit (`v1.2.3` for `production`, `<branch>-v1.2.3` otherwise), moves the deploy branch to it, and runs the target's `after` commands (an upload to a portal, say), each told `DEPLOY_VERSION`, `DEPLOY_RELEASE` and `DEPLOY_BRANCH`, a failure never stopping the rest. Cloudflare builds the client from that branch; GitHub Actions builds the server image (`ghcr.io/<repo>-server`, tagged with the commit) and each service's (`ghcr.io/<repo>-<id>`, tagged with the branch). When `servers.json` lists servers or services for the branch, it waits for the images and for Cloudflare's build of the client (the Worker named by `site`, else by `client/wrangler.jsonc`; none when neither exists, and after a few minutes without one it goes on), so players meet the new protocol on the site and the servers at once. Then it restarts every instance over SSH, and after them, one at a time, brings each service up: its `services` entry gives its host (`user`, `host`, `key`), `port` (else `PORT` in its `env`), `env`, `ssl` (mounted at `/app/<id>/ssl`), `memory` and container `name`. A service is restarted only when its image or settings changed.
- **`phoenix init-server <host>`** prepares a fresh Ubuntu server listed in `servers.json`: it copies the engine's `server_init.sh` there and runs it with sudo (Docker, the deploy user in the `docker` group, file limits, kernel tuning, the firewall open on every port that host's instances and services use). Safe to run again. Without a host, it lists the hosts it knows.

Since the command comes with the engine, a game gets deploy fixes by upgrading the engine.

## Design principles

- **Server-authoritative.** The server decides; clients send intentions and draw.
- **Classes, not components.** Game objects are class hierarchies with their own `update`. No ECS, no system registry.
- **One copy of every shared dependency.** Rapier, three.js and Svelte are peers, imported directly by the game.
- **Nothing on the wire that did not change.** Encode once, interest per socket, sleeping bodies are free.
- **Typed end to end.** Kind names, event names, payloads, action names and spawn options are all checked at compile time.
- **The engine provides mechanisms; the game decides.** Room codes, visibility, controls, UI and rules belong to the game.
- **No allocation in a tick.** Hot paths reuse scratch vectors instead of creating new ones.

## Development

### Commands

```sh
bun run init          # install, set up git hooks
bun run build         # compile client and server into dist/
bun test              # engine tests (bun test tests)
bun run check         # bun fmt (tabs, double quotes, 320 columns) and bun lint, then types in every workspace, Svelte included
```

The repository is a Bun workspace: `client/` and `server/` build separately into one `dist/`, each compiling `shared/` with it, matching the `exports` map in [package.json](./package.json). There is no dev server here — the engine runs inside a game.

### Tests

[`tests/`](./tests) runs against the engine's source, with Bun's test runner. It mirrors the engine, one file per module under `shared/`, `server/` and `client/`, and the `phoenix` command's under `cli/`, with shared rooms, boxes and sockets in [`fixtures.ts`](./tests/fixtures.ts). [`api-map.test.ts`](./tests/api-map.test.ts) checks that every export of every entry point, and every UI component, is listed in the [API map](./API.md).

Gameplay behaviour — how the physics feels — is tested in the game, against its own entities (see the template's `server/tests`).

### Releasing a change

Games install the engine from GitHub and nothing builds it on install, so **`dist/` is committed**. A game depends on a release tag, `"phoenix.engine": "github:nasselk/Phoenix.Engine#v1.2.3"`, so pushes to `main` never reach it until it upgrades.

1. Each change goes in with `bun run build` and its rebuilt `dist/`. The build starts from an empty `dist/`, so moved or deleted files leave no stale copies behind.
2. `bun run release <patch|minor|major>` releases what is on `main`. It refuses a dirty tree, another branch or a `main` behind `origin`. It typechecks, tests and builds, bumps `version`, commits `Release vX.Y.Z` with `dist/`, tags it, and pushes the commit and the tag together. `--dry-run` runs the checks and stops before building.
   - `patch`: fixes.
   - `minor`: features existing games need not touch.
   - `major`: a changed public API, or a changed wire (`PositionEntity`'s serialization or any shared base's): games must bump their `gameVersion`.
3. In the game: `bun add github:nasselk/Phoenix.Engine#vX.Y.Z`.

Every runtime dependency of `dist/` must be listed in the **root** `package.json` — the workspaces' own `package.json` files are ignored by anything installing the engine. Type packages for libraries that appear in the public `.d.ts` files (`@types/howler`, `@types/stats.js`) belong in `dependencies` too, or games see those types as `any`.

### Pitfalls

- **Two copies of Rapier** (`undefined is not an object (evaluating 'mA.rawshape_cuboid')`): the game and the engine resolve different copies. Happens under `bun link`, when the versions stop overlapping, or when the game imports another Rapier package (`rapier3d-compat` instead of `rapier3d-simd-compat`). Check `bun pm ls --all | grep rapier3d`.
- **Vite and CommonJS dependencies** (`does not provide an export named 'Howl'`): a game that excludes `phoenix.engine` from Vite's `optimizeDeps` must include its CommonJS dependencies through it: `"phoenix.engine > howler"`, `"phoenix.engine > stats.js"`.
- **A stale `dist/`**: the game runs the built engine, not its source. Rebuild after every change.
- **A stale dev server**: a game's dev servers do not reload `node_modules`. After upgrading the engine, restart them, or client and server run different engine builds and no frame decodes.

## License

**© 2026 Phoenix Studio. All rights reserved.**

This software is the proprietary and confidential work of EL KARATI Nassim. Permission is granted to the licensee only to use the software as expressly permitted by a separate license agreement or purchase order. Redistribution, resale, sublicensing, reverse engineering, decompilation, or modification of the software is strictly prohibited unless expressly authorized in writing.

No license is granted for use of this code. Any use, reproduction, or distribution requires prior written authorization. See [LICENSE](./LICENSE) for the full text.

For licensing inquiries, contact: [nassim.elkarati@gmail.com](mailto:nassim.elkarati@gmail.com)
