import { EventEmitter } from "../../shared/utils/EventEmitter";
import { credit, log } from "../../shared/utils/logger";
import { AssetManager } from "./assets/AssetManager";
import { AudioSystem } from "./audio/AudioSystem";
import { InputSystem } from "./controls/InputSystem";
import { GameLoop } from "./GameLoop";
import { native } from "./native";
import { NetworkSystem } from "./networking/NetworkSystem";
import { RenderSystem } from "./rendering/RenderSystem";
import { isMobileDevice } from "./utils/mobile";
import { World } from "./world/world";
export class Engine extends EventEmitter {
    constructor(options) {
        super();
        const world = options.world;
        // Before anything is on screen, so a first right click or pinch is already ours.
        if (options.native !== false) {
            this.ordinary = native(options.native === true ? undefined : options.native);
        }
        const urlParams = new URLSearchParams(window.location.search);
        this.isMobile = isMobileDevice().any || urlParams.get("forceMobile") === "true";
        this.loop = new GameLoop(options.loop);
        this.assets = new AssetManager(options.assets);
        this.renderer = new RenderSystem(this.assets, options.renderer);
        this.network = new NetworkSystem(options.network);
        this.inputs = new InputSystem(options.inputs);
        this.audio = new AudioSystem(this.assets, options.audio);
        this.world = new World({ ...world, context: (world.context ?? this) });
        this.renderer.scene.add(this.world.group);
    }
    /**
     * Initializes the engine, including the renderer, audio system, and any additional promises passed in.
     *
     * @param promise Optional promise to await before completing initialization.
     *
     * @returns A promise that resolves when the engine is initialized and ready to use.
     */
    async init(...promises) {
        credit("Client");
        log("Phoenix Client", "Initializing the engine...");
        const renderer = this.renderer.init().then((three) => this.assets.init(three));
        const audio = this.audio.init();
        this.inputs.init(this.renderer.view);
        // The world first, then the draw, so the renderer sees this frame's positions.
        this.loop.on("frame", (deltaTime, now) => {
            this.world.update(deltaTime);
            this.renderer.render(deltaTime, now);
        });
        await Promise.all([renderer, audio, ...promises]);
        this.loop.resume();
        log("Phoenix Client", "Successfully initiated the engine");
        this.emit("init");
    }
    /**
     * Destroys the engine, including the renderer, audio system, network system, input system, and any event emitters.
     */
    async destroy() {
        const promise = this.audio.destroy();
        this.network.destroy();
        this.inputs.destroy();
        this.loop.destroy();
        this.world.destroy();
        this.assets.destroy();
        this.renderer.destroy();
        this.ordinary?.();
        await promise;
        this.emit("destroy");
        this.removeAllListeners();
    }
}
//# sourceMappingURL=engine.js.map