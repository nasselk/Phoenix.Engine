import type { SchemasFor } from "../../shared/networking/protocol";
import { EventEmitter } from "../../shared/utils/EventEmitter";
import { credit, log } from "../../shared/utils/logger";
import type { EntityDefinitions } from "../../shared/world/registry";
import { AssetManager, type AssetManagerOptions } from "./assets/AssetManager";
import { AudioSystem, type AudioSystemOptions } from "./audio/AudioSystem";
import { InputSystem, type InputSystemOptions } from "./controls/InputSystem";
import { GameLoop, type GameLoopOptions } from "./GameLoop";
import { native, type NativeOptions } from "./native";
import { NetworkSystem, type NetworkSystemOptions } from "./networking/NetworkSystem";
import { RenderSystem, type RenderSystemOptions } from "./rendering/RenderSystem";
import { isMobileDevice } from "./utils/mobile";
import { type ClientWorldOptions, World } from "./world/world";

type EngineEvents = {
	init: [];
	destroy: [];
};

/** Everything the engine is handed: each system's own options, under the name the engine holds that system by. */
export type EngineOptions<In extends readonly string[] = [], Out extends readonly string[] = [], InSchemas = {}, OutSchemas = {}, Action extends string = never, D extends EntityDefinitions = EntityDefinitions, C = never> = {
	readonly world: ClientWorldOptions<D, C>;
	readonly loop?: GameLoopOptions;
	readonly network?: NetworkSystemOptions<In, Out, InSchemas, OutSchemas>;
	readonly inputs?: InputSystemOptions<Action>;
	readonly assets?: AssetManagerOptions;
	/** How the canvas is set up: its resolution, its backdrop, and the three.js parameters behind it. */
	readonly renderer?: RenderSystemOptions;
	readonly audio?: AudioSystemOptions;
	/**
	 * Make the page behave like an application rather than a document: no context menu, no zooming,
	 * nothing dragged out of it. On unless a game says otherwise, and undone by `destroy`. The half
	 * of it that is styling is "phoenix.engine/native.css", which the game imports itself.
	 */
	readonly native?: boolean | NativeOptions;
};

type ContextOf<C, Self> = [C] extends [never] ? Self : C;

export class Engine<
	const In extends readonly string[] = [],
	const Out extends readonly string[] = [],
	InSchemas extends SchemasFor<InSchemas, In> = {},
	OutSchemas extends SchemasFor<OutSchemas, Out> = {},
	const Action extends string = never,
	const D extends EntityDefinitions = EntityDefinitions,
	C = never,
> extends EventEmitter<EngineEvents> {
	public readonly renderer: RenderSystem;
	public readonly assets: AssetManager;
	public readonly network: NetworkSystem<In, Out, InSchemas, OutSchemas>;
	public readonly loop: GameLoop;
	public readonly audio: AudioSystem;
	public readonly inputs: InputSystem<Action>;
	public readonly world: World<D, ContextOf<C, this>>;
	public readonly isMobile: boolean;

	private readonly ordinary?: () => void;

	public constructor(options: EngineOptions<In, Out, InSchemas, OutSchemas, Action, D, C>) {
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
		this.network = new NetworkSystem<In, Out, InSchemas, OutSchemas>(options.network);
		this.inputs = new InputSystem<Action>(options.inputs);
		this.audio = new AudioSystem(this.assets, options.audio);
		this.world = new World<D, ContextOf<C, this>>({ ...world, context: (world.context ?? this) as ContextOf<C, this> });

		this.renderer.scene.add(this.world.group);
	}

	/**
	 * Initializes the engine, including the renderer, audio system, and any additional promises passed in.
	 *
	 * @param promise Optional promise to await before completing initialization.
	 *
	 * @returns A promise that resolves when the engine is initialized and ready to use.
	 */
	public async init(...promises: Promise<void>[]): Promise<void> {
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
	public async destroy(): Promise<void> {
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
