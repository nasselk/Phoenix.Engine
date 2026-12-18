import type { SchemasFor } from "../../shared/networking/protocol";
import { EventEmitter } from "../../shared/utils/EventEmitter";
import type { EntityDefinitions } from "../../shared/world/registry";
import { AssetManager, type AssetManagerOptions } from "./assets/AssetManager";
import { type AudioOptions, AudioSystem } from "./audio/AudioSystem";
import { InputSystem, type InputSystemOptions } from "./controls/InputSystem";
import { GameLoop, type GameLoopParams } from "./GameLoop";
import { type NativeOptions } from "./native";
import { NetworkSystem, type NetworkSystemOptions } from "./networking/NetworkSystem";
import { RenderSystem, type RenderSystemOptions } from "./rendering/RenderSystem";
import { type ClientWorldOptions, World } from "./world/world";
type EngineEvents = {
    init: [];
    destroy: [];
};
/** Everything the engine is handed: the world, and optionally the loop, networking and inputs to bring up with it. */
export type EngineOptions<In extends readonly string[] = [], Out extends readonly string[] = [], InSchemas = {}, OutSchemas = {}, Action extends string = never, D extends EntityDefinitions = EntityDefinitions, C = never> = {
    readonly world: ClientWorldOptions<D, C>;
    readonly loop?: Partial<GameLoopParams>;
    readonly network?: NetworkSystemOptions<In, Out, InSchemas, OutSchemas>;
    readonly inputs?: InputSystemOptions<Action>;
    readonly assets?: AssetManagerOptions;
    /** How the canvas is set up: its resolution, its backdrop, and the three.js parameters behind it. */
    readonly renderer?: RenderSystemOptions;
    readonly audio?: Partial<AudioOptions>;
    /**
     * Make the page behave like an application rather than a document: no context menu, no zooming,
     * nothing dragged out of it. On unless a game says otherwise, and undone by `destroy`. The half
     * of it that is styling is "phoenix.engine/native.css", which the game imports itself.
     */
    readonly native?: boolean | NativeOptions;
};
type ContextOf<C, Self> = [C] extends [never] ? Self : C;
export declare class Engine<const In extends readonly string[] = [], const Out extends readonly string[] = [], InSchemas extends SchemasFor<InSchemas, In> = {}, OutSchemas extends SchemasFor<OutSchemas, Out> = {}, const Action extends string = never, const D extends EntityDefinitions = EntityDefinitions, C = never> extends EventEmitter<EngineEvents> {
    readonly renderer: RenderSystem;
    readonly assets: AssetManager;
    readonly network: NetworkSystem<In, Out, InSchemas, OutSchemas>;
    readonly loop: GameLoop;
    readonly audio: AudioSystem;
    readonly inputs: InputSystem<Action>;
    readonly world: World<D, ContextOf<C, this>>;
    readonly isMobile: boolean;
    /** Kept from the options until `init`, which is when there is a canvas and a context to apply them to. */
    private readonly rendering;
    private readonly sound;
    private readonly ordinary?;
    constructor(options: EngineOptions<In, Out, InSchemas, OutSchemas, Action, D, C>);
    /**
     * Initializes the engine, including the renderer, audio system, and any additional promises passed in.
     *
     * @param promise Optional promise to await before completing initialization.
     *
     * @returns A promise that resolves when the engine is initialized and ready to use.
     */
    init(...promises: Promise<void>[]): Promise<void>;
    /**
     * Destroys the engine, including the renderer, audio system, network system, input system, and any event emitters.
     */
    destroy(): Promise<void>;
}
export {};
//# sourceMappingURL=engine.d.ts.map