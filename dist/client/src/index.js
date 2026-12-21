// The whole isomorphic surface, so a game that only has a client imports from one place.
export * from "../../shared/index";
// Client-only pieces a game builds on: the render backends, the built-in render system, and the
// subsystems whose types appear in EngineOptions.
export { AssetCache } from "./assets/AssetCache";
export { AssetManager } from "./assets/AssetManager";
export { AudioSystem } from "./audio/AudioSystem";
export { encodeWav, SoundBuilder } from "./audio/lib/SoundBuilder";
export { InputSystem } from "./controls/InputSystem";
export { Engine } from "./engine";
export { GameLoop } from "./GameLoop";
export { NetworkState, NetworkSystem } from "./networking/NetworkSystem";
export { closestServer, findRoomServer, getCountryCode, listServers, rankServers, rankServersByLatency } from "./networking/servers";
export { CrazyGamesPlatform } from "./platform/CrazyGames";
export { createPlatform, detectPlatform } from "./platform/detect";
export { MSN_PARAM, MsnPlatform } from "./platform/Msn";
export { NitroPlatform } from "./platform/Nitro";
export { Platform } from "./platform/Platform";
export { PokiPlatform } from "./platform/Poki";
export { Camera } from "./rendering/Camera";
export { EditorView } from "./rendering/lib/editor/EditorView";
export { RenderSystem, RenderSystemState } from "./rendering/RenderSystem";
export { nextFrame } from "./utils/frames";
export { Languages } from "./utils/languages";
export { isMobileDevice } from "./utils/mobile";
export { SettingsStorage } from "./utils/settings";
export { setStorage, storage } from "./utils/storage";
// The client's own object model, exported over the shared one: an entity that can read itself and
// a world that can apply a frame. `import { Entity } from "phoenix.engine/client"` is this one.
export { Entity } from "./world/entities/entity";
export { MovingEntity } from "./world/entities/moving";
export { PositionEntity } from "./world/entities/position";
export { World } from "./world/world";
//# sourceMappingURL=index.js.map