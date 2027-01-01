# API.md

Everything Phoenix Engine exposes to a game, nested under where a game reaches it. **Read this before writing any helper, builder, loader, camera, input handler, math function or UI widget: if it is listed here, use it.** Game repositories have this file at `node_modules/phoenix.engine/API.md`, matching the installed engine version. How the pieces work together is in the [README](./README.md).

`engine.x.y` means the instance a game already has: **never construct a second one** of a system the engine owns (a renderer, a texture builder, an audio builder, an input system). Optional parameters are marked `?`. Events are listed as `on(name)` with their arguments.

## Common patterns: use these, do not rewrite them

| Need                                                                                                      | Use                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| A texture drawn in code (gradient, label, pattern, noise)                                                 | `engine.renderer.textureBuilder.draw(ctx => …)`, then `await textureBuilder.save("name")`                                              |
| A sound made in code (blip, chime, siren, splash)                                                         | `engine.audio.soundBuilder.tone(…).save("name")`, then `engine.audio.play("name")`                                                     |
| A material or geometry shared by many meshes                                                              | `engine.assets.cache.getOrCreate("material", "id", () => new …)`                                                                       |
| A model, texture or sound file                                                                            | `engine.assets.load(kind, id, url)` / `loadAll(manifest)`, then `get` or `instance(id)`                                                |
| Many static meshes drawn cheaply                                                                          | `engine.renderer.batcher.batch(root, { tints, budget })`                                                                               |
| Text in the 3D scene, a name tag                                                                          | `new Text("…", { billboard: true })` from `phoenix.engine/text`                                                                        |
| Something touching something (kill brick, checkpoint, coin, pad)                                          | override `onTouch(other)` / `onTouchEnd(other)` on the server entity; a zone is a collider with `setSensor(true)`                      |
| A player acting on one thing (grab, buy, hit)                                                             | send the entity's `id`; the server checks it with `room.get(id, Kind)`. Never let each side pick the target                            |
| Keys and mouse buttons                                                                                    | `binds` option + `engine.inputs.onActionStart/isActionRunning`                                                                         |
| A touch stick, a HUD layout, a banner ad slot, the development editor                                     | `Joystick`, `GridLayout` + `GridCell`, `AdSlot`, `EngineEditor` from `phoenix.engine/ui/*.svelte`                                      |
| Following an entity with the camera                                                                       | `engine.renderer.camera.target = entity.position`                                                                                      |
| Smoothing, easing, tweens                                                                                 | `Interpolator.lerp/lerpAngle/lerpVector/slerpQuaternion/tween*`; an entity's own motion in `updatePosition`/`updateRotation`           |
| Angles                                                                                                    | `angleDistance`, `signedAngleDistance`, `normalizeAnglePI`, `wrap`; turn toward a point with `entity.yaw = position.azimuthTo(target)` |
| What is near a player (interest management, AoE, proximity)                                               | `SpatialGrid`: `insert`/`update`/`remove`, then `query(center, radius, out)`                                                           |
| Things with a size: what a box touches, by class, or every overlapping pair (custom collisions, triggers) | `HashGrid3D`: `query(center, size)`, `each`, `pairs`; `types` sorts by class                                                           |
| Packing a small number into a few bits                                                                    | `BufferWriter.toPrecision` / `BufferReader.fromPrecision`                                                                              |
| Delays, repeats                                                                                           | `wait`, `Timeout`, `Interval`                                                                                                          |
| Events on your own class                                                                                  | `extends EventEmitter<{ name: [args] }>`                                                                                               |
| Work on another thread (a worker)                                                                         | `new Thread(new Worker(...))` in the page or server, `Thread.parent()` in the worker; `request`/`onRequest`                            |
| HTTP JSON with retries                                                                                    | `get`/`post`/`put`/`del`                                                                                                               |
| Player text (names, chat)                                                                                 | `normalizeText`, `validateText`, `censorText`, `format`                                                                                          |
| Saved settings                                                                                            | `createSettings` from `phoenix.engine/settings.svelte` (reactive, saves itself); `SettingsStorage`; `storage`                           |
| Text in several languages                                                                                 | `Languages` (loaded when picked, falling back to the base language), `format`                                                          |
| Which game server to connect to, which one has a room                                                     | `rankServersByLatency`, `rankServers`, `closestServer`, `getCountryCode`, `findRoomServer`, `listServers`                                           |
| Phone or desktop                                                                                          | `engine.isMobile`, `isMobileDevice()`                                                                                                  |
| Running on a game portal (CrazyGames, Poki, MSN): its ads, login, invites, loading and gameplay              | `createPlatform()`, subscribe to its events, then `init()`; `requestAd`, `setRoom`, `gameplayStart/Stop`                              |
| Debug overlay (grid, FPS, ping, free camera, wireframe)                                                   | `new EditorView(engine)`                                                                                                               |

## `phoenix.engine/client`

```
Engine<In, Out, InSchemas, OutSchemas, Action, D, C>        new Engine(options), one per page
├─ options: world { entities, context?, capacity? (∞ by default; a server room: 65535), seed? }, network? { in, out, simulation? { latency, loss } },
│           inputs? { binds }, loop? { FPS?, speed? },
│           assets? (AssetManagerOptions { path?, draco? (decoder folder), ktx2? (transcoder folder), meshopt?, crossOrigin?, headers? }),
│           renderer? (RenderSystemOptions { backend?: "WebGL" | "WebGPU", resolution?, fullscreen?, backgroundColor?,
│                      shadows?: ShadowMapType (unset: nothing casts), toneMapping?, exposure? = 1, three?: WebGLRendererParameters, antialias on by default }),
│           audio? { globalVolume?, muteInitial? },
│           native? (boolean | { target, contextMenu, zoom, drag, viewport, focus, scroll }, on by default; focus: no Tab, and clicked buttons take no focus;
│                                            scroll: arrows, Space, Page Up/Down, Home and End scroll nothing outside a text field, nor the wheel outside a list
│                                            with room to scroll, so a game in an iframe never scrolls its host)
├─ init(...promises)            builds renderer, audio, inputs, starts the loop; awaits the extra promises too
├─ destroy()
├─ isMobile                      whether this looks like a phone or tablet (the camera takes a mouse and fingers either way)
├─ each frame: world.update(dt) → renderer "render" event → camera.update(dt) (and activeCamera's) → draw from activeCamera
├─ on("init" | "destroy")
│
├─ renderer: RenderSystem
│  ├─ scene: three.Scene                     add your objects here (entities add their own group)
│  ├─ camera: Camera                         the game's; updates every frame, drawn or not
│  ├─ activeCamera: Camera                   the camera drawn, and the only one hearing the canvas; camera by
│  │                                         default. Set another (the editor's), then camera to go back
│  ├─ textureBuilder: TextureBuilder         textures drawn on an OffscreenCanvas
│  │  ├─ draw(ctx => …, clear = true, width?, height?)   resets transform/alpha/styles, then calls you
│  │  ├─ save(name?) → Promise<Texture>      with a name, stored in assets.cache as "texture"; takes assets.anisotropy
│  │  ├─ download(name)                      saves a .png
│  │  └─ resize(size) / resize(w, h), clear(), width, height
│  ├─ batcher: Batcher
│  │  ├─ batch(root, BatchOptions?) → BatchedMesh[]   static meshes under root → one BatchedMesh per material, in place
│  │  │                                      skips sprites, Text, invisible, userData.batch = false
│  │  │                                      tints: materials alike but for their color share a batch, each instance in its
│  │  │                                      own colour (a patched shader finds it in vColor, not diffuse)
│  │  │                                      budget: most triangles a batch holds; more is halved across its longest side
│  │  │                                      until it fits, so pieces off screen are skipped (0, the default: whole)
│  │  ├─ instancesOf(mesh) → { batch, id }[]  where a mesh it batched is drawn now, one per material: to hide one piece of
│  │  │                                      scenery (batch.setVisibleAt(id, false)) or tint it (setColorAt) after batching
│  │  └─ release(root)                       frees and forgets the batches made under root (scenery taken down)
│  ├─ internals: three.WebGLRenderer | WebGPURenderer   backend: "WebGPU" loads three/webgpu (falls back to WebGL 2 without WebGPU);
│  │                                         it draws built-in materials only: no ShaderMaterial, onBeforeCompile or Text (troika)
│  ├─ backend                                "WebGL" | "WebGPU" | "WebGPU (WebGL 2)"
│  ├─ view: HTMLCanvasElement                mount it: document.body.appendChild(engine.renderer.view)
│  ├─ resolution                             fraction of device pixels; call resize() after changing
│  ├─ warmUp(WarmUpOptions? { root?, target?, later? }) → Promise   compiles shaders before a frame draws them, never
│  │                                         freezing the page: what is shown under root (the scene) first, as drawn into
│  │                                         target; resolves then; what is hidden after, an object a frame, from `later`.
│  │                                         Programs read once each, a frame going by every 8 ms; one object at a time where the
│  │                                         driver cannot link in the background (Firefox, most phones). WebGL only
│  ├─ resize(w?, h?), render(dt, now?), setFullscreen(b?), isFullscreen
│  ├─ screenshot(saveAs?) → Promise<Blob>    a PNG of the scene from activeCamera, at the current resolution, without the HTML UI;
│  │                                         saveAs ("game.png") also downloads it
│  ├─ visible, width, height, ready, initialized: RenderSystemState
│  ├─ createRenderingView(w?, h?), destroy(view?)   destroy(true) also removes the canvas
│  └─ on("init" [canvas] | "render" [dt, now] | "resize" [w, h] | "destroy")
│                                            "render" fires after the world update, before camera.update and the draw
│
├─ assets: AssetManager
│  ├─ load(kind, id, source) → Promise       kinds: "model" (glTF url), "texture" (url), "sound" (SoundSource), or registered
│  │                                         SoundSource: a url, or { src, loop?, html5?, volume?, sprite?, … } (Howler options)
│  │                                         a loaded colour texture needs texture.colorSpace = SRGBColorSpace
│  │                                         a model keeps its glTF clips on model.animations
│  ├─ loadAll({ model: {id: url}, texture: {…}, sound: {…} })
│  ├─ get(kind, id), has(kind, id)
│  ├─ instance(id) → Object3D                a copy of a loaded model, sharing geometry and materials (and animations):
│  │                                         tinting one copy's material tints every copy; clone the material first
│  ├─ release(kind, id), clear(...kinds), destroy()
│  ├─ register(kind, { load, unload? })      a new kind; type it by augmenting AssetKinds
│  ├─ extendGLTF(plugin), init(renderer)     init is called by the engine
│  ├─ anisotropy (get/set)                   anisotropic filtering on every cached texture, model and material, and on what
│  │                                         loads or textureBuilder saves later; capped at maxAnisotropy (1 until init)
│  ├─ maxAnisotropy                          the GPU's limit, for disabling higher options
│  ├─ applyAnisotropy(texture | material | object)   for textures made outside the manager
│  ├─ manager: three.LoadingManager
│  ├─ on("progress" [loaded, total] | "complete" | "load" [kind, id] | "error" [kind, id, error])
│  └─ cache: AssetCache                      everything shared, by kind and id
│     ├─ get(kind, id), has(kind, id), entries(kind), values(kind), keys(kind)
│     ├─ set(kind, id, value)                frees what was under that id
│     ├─ getOrCreate(kind, id, () => value)  kinds: model, texture, material, geometry, sound, font (with phoenix.engine/text)
│     ├─ release(kind, id), clear(...kinds)
│     └─ setDisposer(kind, fn)
│
├─ audio: AudioSystem                        Howler underneath; unlocks on the first user gesture, and resumes on every gesture after the page suspends it (iOS)
│  ├─ play(id, sprite?) → playback id        a "sound" loaded or built under that id
│  ├─ pause(id?, playbackId?), stop(id?, playbackId?)   no id: every sound
│  ├─ volume (0…1), muted
│  ├─ on("init" | "play" | "pause" | "stop" [id, playbackId] | "mute" [b] | "volume" [v] | "destroy")
│  └─ soundBuilder: SoundBuilder             sounds synthesised in code, rendered once
│     ├─ tone(type, notes[], step, volume = 0.2, start = 0)        notes one after another
│     ├─ sweep(type, low, high, period, repeat = 1, volume = 0.12, start = 0)   siren
│     ├─ noise(duration, from = 1800, to = 200, volume = 0.3, start = 0)       low-passed noise
│     ├─ layer(end, (context, output) => …)                       any Web Audio nodes
│     ├─ save(name?) → Promise<Howl>          with a name, stored as "sound": engine.audio.play(name)
│     └─ render() → Promise<AudioBuffer>, download(name) → Promise (.wav), clear(), duration
│
├─ inputs: InputSystem<Action>               actions are the keys of the binds option
│  ├─ onActionStart(action, cb), onActionStop(action, cb) → unsubscribe
│  ├─ isActionRunning(action), isInputPressed(code)
│  ├─ mapActionToKeys(action, ...codes), unmapActionFromKeys(action, ...codes)
│  ├─ onPressInput(cb) → unsubscribe          every key press, for rebinding screens
│  ├─ keyLabel(code, names?) → string         a key's name to show: names[code] (the game's, in the player's language),
│  │                                         else what it prints on the player's layout (Q for KeyA on AZERTY), else the
│  │                                         code without Key/Digit
│  ├─ layoutReady: Promise<void>             settles once the player's keyboard layout is known (at once where it cannot be)
│  ├─ isPrintableKey(event), init(element?), destroy()
│  └─ codes are physical: "KeyW", "Space", "ArrowUp", "Pointer0" (left mouse, never a finger)…
│
├─ network: NetworkSystem<In, Out, …>
│  ├─ connect(url | urls[], attempts = 1)    tries each server that many times (a whole number ≥ 1, else RangeError),
│  │                                         in order, with the reconnection backoff between tries; keeps the first
│  │                                         that opens; only the last failure reports a disconnection; rejects
│  │                                         "superseded" when a later connect or disconnect overtakes it
│  ├─ url                                    base URL of the server reached (or being tried)
│  ├─ disconnect(code?, reason?)             also stops a connect still trying
│  │                                         reconnects by itself, as a new socket, when a connection closes with 1001,
│  │                                         1006, 1011, 1012 or 1013, up to 10 retries in a row; any other close (the
│  │                                         server dropping a player on purpose) stays closed;
│  │                                         the world is not cleared: call engine.world.clear() on "reconnection"
│  │                                         before rejoining, or entities that died meanwhile stay
│  ├─ send(event, data?)                     typed by the out list and schemas
│  ├─ onMessage(event, data => …) → remove   typed by the in list and schemas; no schema → BufferReader
│  │                                         one handler per event: a second throws until the first is removed
│  ├─ simulate(event, data)                  feed a message locally, for tests and offline play
│  ├─ latency, loss                          simulated lag (ms) and loss (0…1)
│  ├─ stats { in, out: { bps, mps }, latency }, readyState: NetworkState, buffered, protocol, destroy()
│  │                                         latency: set by the game from its own ping events; EditorView shows it
│  └─ on("connection" | "disconnection" [code, reason, manual, retrying] | "reconnection" | "message" [event, reader] | "stats" [stats])
│
├─ loop: GameLoop
│  ├─ maxFrameRate, speed, frameID, paused, pause(), resume()
│  ├─ stats { FPS, low99, frames { global, cpu, gpu } }
│  └─ on("frameStart" [now] | "frame" [dt, now] | "frameEnd" [frameTime, now] | "stats" | "pause" | "resume" | "destroy")
│
└─ world: World<D, C>                        the mirror of the server's room (see "Worlds" below)
   ├─ sync(reader)                           apply a frame: engine.network.onMessage("sync", r => engine.world.sync(r))
   ├─ spawn(kind, options?)                  local-only entity, negative id, never on the wire
   ├─ group: three.Group                     every entity's group lives under it
   ├─ serverTime                             the room's time at the last frame applied, in seconds
   └─ framesReceived                         frames applied so far; the editor's TPS panel is their rate
```

Client entities (extend them, one class per kind):

```
Entity<C>                                    abstract
├─ id, kind, type, alive, spawnTime, age, world, context   reserved: never reuse these names in a subclass
├─ update(dt), render(dt)                    render is yours to call; the engine never does
├─ deserialize(reader), deserializeUpdate(reader)   super first, mirror of the server's serialize
├─ onSpawn(), onDestroy(), destroy()
└─ PositionEntity<C>
   ├─ group: three.Group                     put your meshes here; placed at position/rotation every frame
   ├─ position, targetPosition: Vector3      what is shown, and what the server last said
   ├─ rotation, targetRotation: Quaternion
   ├─ yaw                                    which way it faces
   ├─ updatePosition(dt), updateRotation(dt) protected; bring position/rotation to the target each frame. Default: jump to it. Override to interpolate
   ├─ teleport(x, y, z) / teleport(vector)   set both position and targetPosition
   ├─ syncGroup()                            protected; places group at position/rotation. An update that skips super must call it
   ├─ group.userData.entity                  the entity, for raycasts
   └─ MovingEntity<C>                        same as PositionEntity on the client
```

Also exported: `CameraOptions`, `CameraTarget`, `EditorView`, `EditorViewOptions`, `EditorAxis`, `RenderSystem`, `RenderSystemState`, `RenderSystemOptions`, `BatchOptions`, `BatchedInstance`, `AssetManager`, `AssetCache`, `AssetKind`, `AssetKinds`, `AssetLoader`, `AssetManagerOptions`, `AssetManifest`, `AssetSource`, `AssetSources`, `SoundSource`, `AudioSystem`, `AudioSystemOptions`, `SoundBuilder`, `SoundLayer`, `encodeWav(pcm)` → WAV bytes, `PCMSource`, `InputSystem`, `InputSystemOptions`, `ActionCallback`, `NetworkSystem`, `NetworkSystemOptions`, `NetworkState`, `NetworkStats`, `NetworkChannelStats`, `GameLoop`, `GameLoopOptions`, `LoopStats`, `ClientWorldOptions`, `PositionEntityOptions` (`x y z pitch yaw roll`), `MovingEntityOptions`, `EngineOptions`, and:

```
Camera extends three.PerspectiveCamera       new Camera(options?: CameraOptions); the one camera, the game's and the editor's
│                                            options (defaults): fov 75, minHorizontalFov 60, near 0.1, far 1000, yaw 0, pitch 0.6,
│                                            distance 14, min/maxDistance 4…40, min/maxZoom 0.5…10, rotateSpeed 0.0025, turnSpeed 2.5,
│                                            tiltSpeed 1.5, zoomSpeed 0.001, pinchSpeed 1, panSpeed 0.03, flySpeed 20, boost 4, and any
│                                            member below of the same name
│                                            turns around `anchor` from yaw, pitch and distance; a mouse and fingers both drive it
├─ target?: {x,y,z}                          what the anchor follows; assign an entity's position. Read, never written
├─ anchor: Vector3                           the point it turns around, its own: copies target every frame, else flying and panning move it
├─ yaw, pitch, distance                      min/maxPitch (0.1…1.45 by default; ±Math.PI / 2 reaches straight up and down), min/maxDistance
├─ turn, tilt (-1…1), turnSpeed, tiltSpeed   turn and tilt every frame, from the game's actions or a stick
├─ flyForward, flyRight (-1…1), flyBoost     fly the anchor along the view every frame, at flySpeed (boost× while flyBoost); not with a target
├─ flySpeed, boost                           units per second, and how many times faster while flyBoost
│                                            the camera reads no keys: the game sets these from its actions
├─ turnsAbout: "anchor" | "eye"              what a drag, turn and tilt turn it around; "eye" looks around in place (never with a target)
├─ zoomMode: "distance" | "lens"             what the wheel and a pinch change; lens within minZoom…maxZoom (members)
├─ dragging, zooming, panning                panning is off by default; it slides the anchor (never with a target)
├─ turnButton = 0, panButton = 2             mouse buttons; one finger turns, two pinch and slide
├─ rotateSpeed, touchRotateScale (2: a finger turns twice as far), zoomSpeed, pinchSpeed, panSpeed
├─ verticalFov, minHorizontalFov             fov widens on narrow screens to keep minHorizontalFov
├─ rotate(yaw, pitch), zoomBy(amount), pinchBy(ratio), setZoom(zoom)
├─ orbit(yaw, pitch)                         rotate around the anchor, and stop a lookFrom swing
├─ lookFrom(direction, seconds = 0)          swing round the anchor to look from that side, within its pitch limits
├─ startFrom(camera)                         take another camera's place, facing and lens; the anchor goes `distance` ahead
└─ isOrbiting, fit(aspect?), update(dt?), connect(element?), destroy()
EditorView extends three.Group               new EditorView(engine, { plane?, grid?, axes? }); add it to the scene
├─ init(selector)                            mounts FPS / ms / memory / ping / bandwidth / TPS panels in that element
│                                            TPS: server frames received per second, 0 while the room is still
├─ fly(enabled = !isFlying)                  fly camera (the EngineEditor camera tool): makes `camera` the renderer's
│                                            activeCamera, starting where the game's is; the game's keeps following its target
│                                            WASD flies, Shift faster, arrows turn; right drag turns, left drag slides, wheel zooms
├─ camera: Camera                            the camera it flies: turnsAbout "eye", zoomMode "lens", panning, turnButton 2,
│                                            panButton 0, pitch ±Math.PI / 2; on touch one finger looks, two pinch and slide
├─ frustum: LineSegments                     the game camera's outline (edges and far rectangle), shown while flying
├─ isFlying, activeCamera                    whether its camera is the renderer's activeCamera; the drawn one
├─ viewFrom(axis: EditorAxis)                activeCamera.lookFrom that side, "x" | "y" | "z" | "-x" | "-y" | "-z", over 0.25 s
├─ orbit(x, y)                               activeCamera.orbit by a drag of so many pixels on the gizmo
├─ toggleWireframe(on?), toggleGrid(on?), toggleStats(on?)   grid: floor, grid and axes; stats: the panels
├─ toggleShadows(on?)                        off: lights casting shadows stop; on: those same lights cast again
│                                            with the EngineEditor, bindEditor drives these from its state
├─ plane, grid, stats, destroy()
└─ axes: AxisLines                           colors { x, y, z } (red, green, blue; set with `axes: { xColor… }`), shared with the gizmo
storage                                      localStorage, else sessionStorage, else memory, whichever is reachable; setStorage(replacement)
SettingsStorage<T>(key, defaults)            settings in `storage` under `key`: load() → defaults with the stored ones merged over,
                                             save(values) (only what differs from the defaults, plus keys already written), reset(values),
                                             stored(path) → the stored value at "audio.volume", or undefined; defaults (a copy)
Server { id, name, url, countryCode? }, Servers { [mode]: { [region]: Server[] } }, CountryCode (ISO 3166-1 alpha-2)
listServers(servers) → Server[]              every mode and region in one list
getCountryCode(cloudflareHosted = false)     → the player's CountryCode from Cloudflare's /cdn-cgi/trace (the page's own when
                                             hosted on Cloudflare, cloudflare.com's otherwise), undefined when it cannot tell
rankServers(servers, country?)               → every server, the player's country first, then by distance (great-circle),
                                             then those with no countryCode; their own order when the country is unknown.
                                             Pass the URLs to network.connect to fall back to the next when one refuses
rankServersByLatency(servers, country?, timeout = 2000)  → Promise of rankServers, the servers of the nearest country
                                             pinged at once (GET /ping) and the first to answer put first, the rest in place
                                             (two servers in one country, one per coast, each get the players nearest it);
                                             pings nothing when the country is unknown or the nearest country has one server
closestServer(servers, country?)             → the server whose country is nearest (great-circle), skipping servers with no
                                             countryCode; the first when the country is unknown
findRoomServer(servers, code)                → the server answering GET /rooms/:code, asking all at once; undefined when none has it
Languages<T>(base, others, baseLocale = "en-US")  a game's text in several languages: others { [locale]: () => Promise<Translation<T>> }
                                             (import.meta.glob's loaders, keyed by locale); locales: Language[] { value, name },
                                             the base first, each named in itself; load(locale) → its text, else another of its
                                             language (fr-CA → fr-FR), else base, filled in from base; each loaded once
isMobileDevice() → { mobile, tablet, any }   DeviceType; phones and tablets by user agent (iPadOS's "Macintosh" one included), else a touch screen with a coarse pointer, a tablet from 600 px on its smallest side
nextFrame() → Promise                        resolves once the page has drawn a frame: show something before heavy work

Platform extends EventEmitter<PlatformEvents>   the site the game runs on, its SDK behind one API; the base is the game's own
│                                            page (no SDK: ready at once, no ads). Every method waits for `ready` and does nothing
│                                            when the platform failed to start
├─ new (options?: PlatformOptions { roomParam = "room" })   takes the room code out of the page's URL, for takeInvite
├─ init() → Promise<boolean>                 starts it once and settles `ready`; subscribe first, it says what it knows as it starts
├─ ready: Promise<boolean>, loaded           whether it started; `ready` never rejects
├─ name: PlatformName (PortalName | "nitro"), controls: Set<PlatformControl>   what it decides instead of the player:
│                                            "fullscreen" | "mute" | "chat" | "profanityFilter"; hide those settings and follow it
├─ locale, instantJoin, settings: PlatformSettings { muted?, chat? }, user?: PlatformUser { name?, token?, avatar? }, adblock
├─ takeInvite() → code?                      the room this page was opened to join, given once
├─ setRoom(code?, joinable = true) → link?   puts the room in the address bar and tells the platform; none: left it
├─ inviteLink(code)                          the platform's link into that room, else the page's
├─ loadingStart(), loadingEnd(), gameplayStart(), gameplayStop()   repeats ignored: each change reaches the platform once, in order
├─ happytime(), login()                      login opens the platform's own window; the result is a "login" event
├─ offersLogin                                whether it has a login to offer here, once `ready` has settled
├─ setGameContext(context), clearGameContext()   what the player is doing, for platforms that attach it to reports (CrazyGames)
├─ requestAd(kind: AdKind "midgame" | "rewarded") → shown   gameplay stops around it, resumes after; gameplay asked
│                                            meanwhile reaches the platform once it is over; one at a time
├─ requestBannerAd?(id, width, height), clearBannerAd?(id?)   where the platform has banners: pass the platform to AdSlot
├─ destroy()                                 stops listening to the platform, drops every listener
└─ on("login" [user] | "logout" | "settings" [settings] | "invite" [code] | "adStart" [kind] | "adEnd" [kind, shown] | "adblock" [detected])
                                             invite: the platform asks the player into a room while playing; adStart: mute and stop
                                             reading input until adEnd, which follows every adStart (shown: played through)
                                             logout: also the first time the platform says nobody is signed in, so a game
                                             drops a session its platform account logged out of meanwhile
CrazyGamesPlatform                           CrazyGames' SDK v3; controls everything above; its invite links open the game on CrazyGames
PokiPlatform                                 Poki's SDK v2; controls fullscreen, chat (off) and the profanity filter; gameplay reaches Poki from
                                             the player's first input; not started when its init rejects (an ad blocker); links open poki.com
MsnPlatform                                  MSN Play's SDK (msstart rc.21); started only inside MSN; reports gameplay itself; no room invites:
                                             inviteLink is the game's own page. MSN_PARAM: the parameter MSN opens games with
NitroPlatform(options: NitroOptions { site, bannerTimeout? = 5000 })   NitroPay banners on the game's own site (`ads-<site>.js`);
                                             never detected: give it as createPlatform's fallback
detectPlatform(location?) → PortalName       "crazygames" on crazygames.com, "poki" on poki.com and poki-gdn.com (subdomains included),
                                             "msn" with MSN_PARAM; ?crazygames=true, ?poki=true, ?msn=true elsewhere; else "default"
createPlatform(options?: CreatePlatformOptions { platform?, roomParam?, fallback? })   that platform, made but not started;
                                             fallback(options) → Platform: made instead of the plain one on the game's own site
```

## `phoenix.engine/server`

```
Engine<In, Out, InSchemas, OutSchemas, D, C>                new Engine(options), one per process
├─ options: world { entities (defineEntities), context? }, network?, loop? { TPS?, turbo?, speed? }, rooms? { maximum? }
├─ init()                                    loads Rapier, opens the port, starts ticking
├─ destroy()
├─ createRoom({ maxPlayers?, capacity?, public = true, inviteCode?, seed? }) → World     RoomOptions; seed: random by default
├─ getRoom(code), destroyRoom(code), rooms: Map<code, World>
├─ Room                                     type only: this engine's room type, `typeof engine.Room` or `MyEngine["Room"]`
├─ fullestRoom(...excludeCodes)              public room with the most players and a free seat
├─ occupancy() → { [code]: { players, maxPlayers, public } }   private codes included: never serve it
├─ on("init" | "destroy")
│
├─ network: NetworkSystem
│  ├─ options: in, out, limits { [event]: { maxRate, byteLength } } (byteLength: a number is an exact size, 0 no payload, or [min, max];
│  │           left out: the event schema's min/maxByteLength), port = 3000, origins = "*", TLS? { key, cert }, proxied = false,
│  │           http { maxRequestBodySize = 1 MiB, maxRequestRate = 30 per IP per second },
│  │           ws { maxConnections = ∞ (also /infos maxPlayers), maxConnectionsPerIP = ∞, maxMessageSize = 16 KiB,
│  │                maxBackPressure = 1 MiB, maxMessageRate = ∞, idleTimeout = 0 s }
│  ├─ onMessage(event, (socket, data) => …) → remove   one handler per event: a second throws
│  ├─ broadcast(topic, event, data?)
│  ├─ route(path, request => Response)       extra GET routes, before init; request.params
│  ├─ built-in routes: GET /ws (origin and rate checked), GET /infos { players, maxPlayers, uptime },
│  │                   GET /ping, GET /rooms/:code { players, maxPlayers, public } or 404
│  ├─ sockets: Map<id, Socket>, IPList, settings, protocol, init(), destroy()
│  └─ on("listening" [port] | "connection" [socket] | "disconnection" [socket, code, reason] | "message" [socket, event, data] | "destroy")
│
└─ loop: GameLoop
   ├─ maxTickRate, turbo, speed, tickID, lastTickTime, paused, pause(), resume()
   ├─ fixed ticks: dt is always 1 / TPS × speed; behind, it catches up (≤ 0.1 s of ticks in a row) and drops the rest
   ├─ stats { TPS, low99, ticks, mspt, memory { total, heap, arraybuffer } }
   └─ on("tickStart" [now] | "tick" [dt, now] | "tickEnd" [tickTime, now] | "stats" | "pause" | "resume" | "destroy")

World (a room)                               engine.createRoom(); shares the query API below
├─ inviteCode, maxPlayers, public, sockets: Set<Socket>, destroyed, hasAvailableSocketSlots
├─ physics: RAPIER.World                     gravity GRAVITY, stepped once a tick
├─ bodies: Set<PositionEntity>               entities with a body
├─ spawn(kind, options?)                     typed by the registry; throws when full; options.id (1–65535) is reserved, throws when taken
├─ join(socket) → boolean, leave(socket) → boolean
├─ frame(socket, visibleEntities) → bytes | undefined   what this socket must learn; send it as "sync"
├─ clean()                                   after every socket got its frame this tick
├─ broadcast(event, data?)                   to every socket in the room
├─ update(dt), destroy()
├─ on("update" [dt])                         after the physics step: send frames here
└─ on("join" [socket] | "leave" [socket])    leave: by leave, by joining another room, by disconnecting, or on destroy

Socket
├─ id, ip, room?, data: SocketData   room?: the engine's Room type; augment SocketData for your per-player fields
├─ send(event, data?), broadcast(topic, event, data?), cork(socket => …)
├─ subscribe(topic), unsubscribe(topic)
├─ disconnect(reason?, code?)                with a close frame; terminate() cuts it at once
├─ readyState: SocketState
├─ lastMessage, messages, rates, seen, resetRates(), disconnection(code, reason)
└─ on("disconnection" [code, reason, manual])   every message: network.onMessage, or network.on("message")
```

Server entities:

```
Entity<C>                                    abstract
├─ id, kind, type, alive, spawnTime, age, world, context, slot   reserved: never reuse these names in a subclass
├─ update(dt)
├─ serialize(writer), serializeUpdate(writer)   super first
├─ isDirty, clean()                          dirty only when something on the wire changed
├─ onSpawn(), onDestroy(), destroy()
└─ PositionEntity<C>
   ├─ position: ObservableVector3, rotation: ObservableQuaternion   write position only on a fixed body or none; move the others with teleport or through body
   ├─ yaw (get, set: stands it upright)      rotation.setFromEuler(pitch, yaw, roll) for the rest
   ├─ body?: RAPIER.RigidBody                body.userData is the entity
   ├─ embody(bodyDesc, ...colliderDescs)     protected; call in the constructor
   ├─ beforePhysics(), afterPhysics()        copy to and from the body around the step; a fixed body is only written to, when code moved it
   ├─ onTouch(other), onTouchEnd(other)      override to listen: once per entity pair, solid or sensor (setSensor(true)), after the step
   ├─ isTouching(other), touch(other, started)   touch is the room's call
   ├─ teleport(x, y, z) / teleport(vector)   jump there, body included, waking it
   ├─ room                                   protected: the World it is in; override the getter as MyEngine["Room"] for the typed room
   └─ MovingEntity<C>
      ├─ options: velocity { x, y, z }, gravityScale, damping   left out: the body description's own
      └─ applyImpulse(x, y, z)
```

Also exported: `initPhysics()` (the engine calls it; for tests), `setExitListeners(source, onStop?)` (clean shutdown on signals), `POSITION_EPSILON`, `ROTATION_EPSILON`, `MAX_INVITE_CODE_ATTEMPTS`, `RoomOptions`, `DEFAULT_NETWORK_SETTINGS`, `NetworkSettings`, `NetworkSystemOptions`, `EventLimit`, `EventLimits`, `SocketState`, `SocketData`, `ServerWorldOptions`, `RoomEvents`, `PositionEntityOptions`, `MovingEntityOptions`, `GameLoopOptions`, `LoopStats`, `EngineOptions`.

## `phoenix.engine` (shared, re-exported by both sides)

```
Worlds (both sides)                          client World and server room
├─ get(id), get(id, "kind"), get(id, Class)
├─ has(id, kind?), each(kind, cb), all(kind) → [], count(kind)   kind is a name or a class
├─ clear(...kinds), destroy()
├─ entities: Map<id, Entity>, size, capacity, registry, time
├─ RNG                                       seeded by the `seed` option (random by default): RNG.random(), or () => RNG.random() to any random helper
└─ on("spawn" [entity] | "despawn" [entity] | "beforeUpdate" [dt] | "update" [dt])   beforeUpdate: before any entity updates (input, a local simulation)

SpatialGrid<T extends { position }>(cellSize)   what is near a point, without scanning everything
├─ insert(item), update(item) after it moved (cheap if it stayed in its cell), remove(item), has(item), clear(), size
└─ query(center, radius, out?) → T[]         everything within radius; reuse `out` and it allocates nothing
                                             interest management: room.frame(socket, grid.query(player.position, 60, visible))
Positioned

HashGrid3D<T>({ cellSize, bounds, types? })   sized items in a bounded grid: box queries, early-exit visits, overlapping pairs
├─ HashGridOptions: cellSize (number or per axis), bounds { min, max } (beyond: edge cells), types { name: Class } sorts items by class
├─ insert(item, size?, type?)                 size: box width (number or per axis), a point by default; typed: type is the class unless named
├─ update(item, size?) after it moved/resized (free while in the same cells), remove(item), has(item), size, cellCount
├─ query(center, size?, out?) → HashGridResult   T[], typed { name: Class[] }; overlapping boxes, once each; out reused by default
├─ each(center, size, cb → true stops, type?) → stopped
├─ pairs((a, b) => …) → count                 every two overlapping boxes, once, across types
├─ clear()                                    for a rebuild each tick: keeps cells and records, a warm grid allocates nothing
└─ resize(bounds, cellSize?)                  keeps every item; nothing may change or query the grid inside each/pairs
HashGridTypes

defineEntities({ name: Class, … }) → EntityRegistry      same names on both sides
EntityRegistry: names, size, has(name), code(name), kind(code), class(name), kindOf(entity),
                matches(entity, kind) (type guard), describe()
MAX_ENTITY_KINDS, Entity / World (the shared bases), EntityClass, EntityConstructor, EntityDefinitions, EntityOptions, WorldEvents, WorldOptions

Vector3 / ObservableVector3                  mutable, chainable; Vector2 / ObservableVector2 the same in 2D
├─ static NULL                               read-only {x, y, z} of zeros, not a vector
├─ set, add, subtract, multiply, divide (vector, scalar?) or (x, y, z), scale(s)
├─ setDirection / addDirection(azimuth, elevation, distance), interpolate(v, t)
│                                            y-up: azimuth is the yaw facing the vector (0 → +z, π/2 → +x), elevation the angle above the ground
├─ dot, normalize, rotate(angle, axis, point?), reflect(normal)
├─ cross(v, out?), delta(v, out?) (this − v), midpoint(v, out?)   write into out; a new vector without it
├─ distance, distanceSquared, azimuthTo, elevationTo, segmentDistance(a, b)
├─ projectOnSegment(a, b, out?), project(direction, out?)
├─ magnitude (get/set), magnitudeSquared, azimuth, elevation, xyz, max, min, isNull, equals, clone, toString
└─ Observable: store(x?, y?, z?), storeX/Y/Z, hasUpdated(delta?), hasUpdatedX/Y/Z
Quaternion / ObservableQuaternion
├─ static IDENTITY                           read-only {x, y, z, w}, not a quaternion
├─ set, setFromEuler(pitch, yaw, roll), setFromYaw, setFromAxisAngle(axis, angle), toEuler(out?), yaw
├─ multiply, premultiply, invert, normalize, length, dot, slerp(target, t), angleTo, equals(q, eps?)
├─ pack() → u32, unpack(u32), clone
└─ Observable: store(), hasUpdated(minimumAngle?)
eulerToQuaternion(pitch, yaw, roll, out), quaternionToEuler(q, out)
Interpolator: lerp(start, end, factor, deltaTime = 1, limit?), lerpAngle, lerpVector, slerpQuaternion, lerpColor (hex or rgba), clampedLerp,
              tween, tweenAngle, tweenVector, tweenColor (curve: InterpolationCurve.LINEAR | EASE_IN | EASE_OUT | EASE_IN_OUT)
              lerp's factor is the share of the gap closed per unit of deltaTime (per second when deltaTime is in seconds)
clamp(v, min, max), wrap(v, min, max)
angleDistance, signedAngleDistance, normalizeAnglePI, normalizeAngle2PI, closestAngle(ref, ...angles),
getOppositeAngle, degreesToRadians, radiansToDegrees      normalizeAnglePI returns [-π, π), normalizeAngle2PI [0, 2π)
randomInt, randomFloat, randomAngle, randomBoolean(w1?, w2?, random?), randomElement(array, random?),
weightedRandom(weights[], random?) → index   every helper takes an optional random source, for seeded runs
RNG(seed): random() → [0, 1), seed           randomSeed() → any 32-bit seed
wave(min, max, speed?, now?), syncedWave, pointsSyncedWave, fadeInHoldAndFadeOut
GRAVITY (-9.81), EPSILON

BufferWriter                                 writeUint8/16/32/64, writeInt8…64, writeFloat16/32/64, writeBits,
                                             writeBoolean, writeString, writeBytes(source, start?, end?) (no size prefix), bytes, reset
└─ static toPrecision(value, max, bits, signed?, min?)   a value in a range → an integer of `bits` bits
BufferReader                                 readUint8…, readInt8…, readFloat16/32/64, readBits, readBoolean, readString,
                                             readBytes(size? | true for a uint16 prefix), remainingBytes
└─ static fromPrecision(int, max, bits, signed?, min?)   and back
Buffers                                      what a reader or a raw send takes: an ArrayBuffer, a view, a BufferWriter or BufferReader
                                             import all three from phoenix.engine, never from @nasselk/binarypack: games do not install it
Event schemas: written with the field builders (field.uint8(), field.string({ maxLength })…) of @nasselk/binaryschema, a peer dependency the game installs,
                                             in a file that exports them as default; `binaryschema file.ts` generates file.gen.ts, whose default export
                                             is what `in`/`out` take as `schema`. A limit without byteLength takes the schema's minByteLength/maxByteLength
Schema<Input, Output>                        what the engine calls: minByteLength, maxByteLength, encode(data, writer), decode(reader)
EncodedData<S>, DecodedData<S>               a schema's Input and Output: what send takes and a handler receives

Protocol, ProtocolChannel, MAX_EVENTS (256 per direction), Contract, ContractOf, Side, SchemasFor, InboundEvent, OutboundEvent,
InboundSchemas, OutboundSchemas, MessagePayload, SendPayload
INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH, RoomOccupancy

EventEmitter<{ event: [args] }>              on(e, cb) → unsubscribe, off, removeAllListeners, protected emit,
                                             protected emitUnchecked(e, a?, b?) (untyped name, up to two arguments, no allocation)
Timeout(cb, delay), Interval(cb, delay)      Timer: pause, resume, reschedule, schedule, clear, elapsedTime, remainingTime, active;
                                             static Timer.runAll(now?, timeScale?), setCustomLoop(b), clear()
                                             paused time never counts; resume picks up with what remained
wait(ms) → Promise
Thread<ThreadMessages>(worker | port)         messages and awaited requests between threads, Bun and browsers; both ends declare { event: { data, response? } }
├─ Thread.parent()                            inside a worker: the thread that started it (throws elsewhere)
├─ Thread.getChannel() → [port, port]         transfer one to a worker, wrap each in a Thread
├─ send(event, data, transfer?), on(event, cb) → unsubscribe
├─ request(event, data, ThreadRequestOptions { transfer?, timeout? }) → Promise<response>   rejects on throw, no handler, timeout, terminate, worker stop
├─ onRequest(event, (data, transfer) => response | Promise) → unsubscribe   one per event; push to transfer to hand buffers back
└─ terminate()                                stops the worker / closes the port, rejects what is waiting
IDAllocator: allocate, allocateNegative, reserve(id) → false when taken, free, freeWithTimeout, processTimeouts, pendingTimeouts, clear
CounterMap<K>: increment, decrement, getCount, has, delete, outOfBounds, clear
get(baseURL, route, settings?), post / put(baseURL, route, body, settings?), del(baseURL, route, body?, settings?)
                                             → HTTPResponse<T> { success, data, error? }
                                             RequestSettings { params, timeout, tries, retryDelay, fetchOptions }, ResponseError
normalizeText (invisible characters out, whitespace collapsed, trimmed), validateText(text, length | [min, max]), censorText
format("Room {code}", { code }) → fills `{name}` placeholders; one with no value stays
hex(0xff8800) → "#ff8800", hexToRgba, rgbaToHex, extractRGBA, isHexColor, isRGBA, getRandomColor
deepMerge, deepCopy, removeFromArray
log / warn / error(source, ...messages)
Timings, DeepImmutable, JsonValue, JsonObject, JsonArray, JsonPrimitive, Vector2Structure, Vector3Structure, QuaternionStructure
```

## `phoenix.engine/text`

```
Text extends three.Mesh                      new Text("Hello", { fontSize, color, anchorX: "center", billboard: true, … })
├─ text, font, fontSize, color, outlineWidth, outlineColor, maxWidth, textAlign, anchorX, anchorY, … (TextProperties)
├─ billboard                                 always faces the camera
├─ each Text is its own draw call and is never batched: hundreds of them cost hundreds of draws
├─ sync(cb?), destroy()
preloadFont(font?, characters?)              glyphs built ahead of time
fontLoader(characters?)                      engine.assets.register("font", fontLoader()); load("font", id, url)
configureText({ defaultFontURL, unicodeFontsURL, sdfGlyphSize, useWorker })   before the first text
TextConfig, TextOptions, TextProperties
```

## `phoenix.engine/ui/*.svelte`, `phoenix.engine/settings.svelte` and `phoenix.engine/native.css`

```
Joystick.svelte      props: top, left, right = "20dvmin", bottom = "20dvmin", size = "25dvmin", deadZone = 0.15, stickyZone?, fade = true, class,
                            onstart(), onmove({ x, y, angle, distance }), onstop()
                     angle counter-clockwise from the right; distance 0…1 past the dead zone. Use them as they are.
                     CSS variables: --joystick-size, --joystick-base, --joystick-base-border, --joystick-blur,
                     --joystick-layer, --joystick-fade-time, --joystick-stick, --joystick-stick-size,
                     --joystick-stick-border, --joystick-stick-held, --joystick-return
                     (fallbacks read --ui-sunken, --ui-accent-fill, … when a game defines them)
GridLayout.svelte    full-screen 3 × 3 grid of GridCells: padding, gap (every cell's, unless it sets its own), id, class
GridCell.svelte      content for one cell, inside a GridLayout: at (GridPosition: "top_left" … "bottom_right"),
                     direction? "row" | "column" (default "row" for the centre column, "column" for the sides),
                     z? which overlapping cell is on top (center 4; top center, bottom corners 3;
                     bottom center, middle sides 2; top corners 1), padding?, gap? (instead of the grid's).
                     Cells sharing `at` render in creation order; the first to set each option decides it,
                     with a warning on conflict
AdSlot.svelte        a banner ad: id, ads (BannerAds: the game's SDK, requestBannerAd?(id, width, height) → shown,
                     clearBannerAd?(id)), width = "300px" (drawn width, CSS), dimensions = { width: 300, height: 250 }
                     (the banner's pixels, zoomed to `width`), onmount?(element) → cleanup (instead of requesting),
                     placeholder = false (a dashed box where no banner is served; --ad-placeholder-ink, --ad-placeholder-fill).
                     Draws nothing when `ads.requestBannerAd` is missing, unless `placeholder`; requests on mount, clears on unmount
EngineEditor.svelte  development editor: a vertical toolbar on the left (EditorTool: "none" | "camera" |
                     "select" | "move" | "remove"), the picked one highlighted, and under it toggles:
                     wireframe, grid and axes, shadows, stats, gizmo, game interface. props: view (the EditorView).
                     Everything lives in `editor` (EditorState: tool, gizmo, wireframe, grid, stats, shadows, ui), a
                     store the bars read and write; bindEditor(view) → stop makes the view follow it
                     ("camera" flies its camera, the toggles show as set; the other tools do nothing yet)
                     from the moment it is called, on screen or not: call it once where the view is made.
                     `ui` is the game's to read: hide the game's own interface while it is false.
                     Bottom right, a navigation gizmo like Blender's: click an axis to view from it
                     (view.viewFrom), drag it to orbit (view.orbit).
                     Load it in development only, module exports included (await import(...))
settings.svelte      createSettings(key, defaults) → Settings { values, defaults, reset(), stored(path), stop() }: `values` is
                     reactive ($state), loaded through SettingsStorage and saved on every change until stop().
                     Call it once, at the top of a game module
native.css           import first: no selection, no overscroll, no tap highlight
```

Types from the components' modules: `GridPosition`, `GridDirection`, `GridLayoutProps`, `GridCellProps` (GridLayout.svelte, GridCell.svelte), `JoystickProps`, `JoystickMove` (Joystick.svelte), `AdSlotProps`, `BannerAds` (AdSlot.svelte), `EditorTool`, `EditorState`, `EngineEditorProps`, and the values `editor`, `bindEditor` (EngineEditor.svelte).

## `phoenix` (command, run from the game's root)

```
phoenix setup                server/env/.env from server/env/.env.template, and each service's env/.env from its own
                             (kept when they exist), server/ssl, and .keys/ (an empty github.json, the keys still missing)
phoenix dev [--port <n>] [--client-port <n>] [--no-open]
                             game server (bun --watch, from the root) and client (vite in client/) together;
                             --port also points the client at it; --client-port runs beside another dev server;
                             each service (package.json "phoenix": { "services": ["accounts"] }: <id>/src/index.ts,
                             <id>/env/.env; ids in lowercase letters, digits and dashes) runs beside them, watched, once it
                             has its .env; a service stopping leaves the game up, the server or client stopping stops both
phoenix deploy               version prompt (package.json's), gameVersion bumped only when the protocol changed (asked;
                             PROTOCOL_FILES plus servers.json's `protocol`), tag, deploy branch moved to main, the target's
                             `after` commands (DEPLOY_VERSION, DEPLOY_RELEASE, DEPLOY_BRANCH), then once the images and
                             Cloudflare's client are built (`site`, else client/wrangler.jsonc's name) servers restarted
                             and each of the target's `services` brought up (ghcr.io/<repo>-<id>:<branch>, restarted
                             only when its image or settings changed) (README → Deploying)
phoenix init-server <host>   prepare a host from scripts/servers.json (server_init.sh over SSH), opening its instances'
                             and services' ports; no host: list them
```

Expects the template's layout: client/, server/src/index.ts, server/env/, scripts/servers.json, .keys/github.json, shared/config.json and package.json.

scripts/servers.json (paths in it are relative to its folder; `env` is an env file's path or an object of variables):

```
{ key, env?, ssl? { key, cert }, protocol?: string[], site?: string, targets: { [branch]: Target } }
Target    { env?, servers: Server[], services?: { [id]: Service }, after?: string[] }
Server    { name?, user, host, key?, version?, env?, ssl?, instances: Instance[] }
Instance  { name, port? = 443, version?, env?, ssl?, cpuShares?, memory? }
Service   { name? (its id), user, host, key?, port? (else PORT in its env), env?, ssl?, memory? }
```
