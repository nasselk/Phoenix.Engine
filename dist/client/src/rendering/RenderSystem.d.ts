import { type ColorRepresentation, Scene, type ShadowMapType, type ToneMapping, WebGLRenderer, type WebGLRendererParameters } from "three";
import type { WebGPURenderer } from "three/webgpu";
import { EventEmitter } from "../../../shared/utils/EventEmitter";
import type { AssetManager } from "../assets/AssetManager";
import { Camera } from "./Camera";
import { Batcher } from "./lib/Batcher";
import { type WarmUpOptions } from "./lib/ShaderWarmer";
import { TextureBuilder } from "./lib/TextureBuilder";
type RenderSystemEvents = {
    init: [renderer: HTMLCanvasElement];
    render: [deltaTime: number, now: number];
    resize: [width: number, height: number];
    destroy: [];
};
export type RenderSystemOptions = {
    /** "WebGPU" uses three.js's WebGPURenderer, loaded only then, which falls back to WebGL 2 where WebGPU is missing. It draws the built-in materials, not `ShaderMaterial` or `onBeforeCompile` patches. */
    readonly backend?: "WebGL" | "WebGPU";
    /** A fraction of the screen's native resolution. Defaults to 1. */
    readonly resolution?: number;
    readonly fullscreen?: boolean;
    /** Defaults to black. */
    readonly backgroundColor?: ColorRepresentation;
    /** How shadow edges are filtered, e.g. `PCFShadowMap`. Unset, nothing casts a shadow. */
    readonly shadows?: ShadowMapType;
    /** How lit colours past white are brought back into range, e.g. `NeutralToneMapping`. Unset, they are clipped. */
    readonly toneMapping?: ToneMapping;
    /** Brightness before tone mapping. Defaults to 1. */
    readonly exposure?: number;
    /** Passed to the WebGL renderer, with `antialias` on by default; the WebGPU one takes `antialias`, `alpha`, `depth`, `stencil` and `logarithmicDepthBuffer` from it. */
    readonly three?: Omit<WebGLRendererParameters, "canvas">;
};
export declare enum RenderSystemState {
    NULL = 0,
    INITIALIZING = 1,
    INITIALIZED = 2,
    DESTROYED = 3
}
/** The three.js renderer: the canvas, the WebGL or WebGPU context, the scene and the cameras. */
export declare class RenderSystem extends EventEmitter<RenderSystemEvents> {
    private readonly options;
    protected canvas: HTMLCanvasElement;
    readonly internals: WebGLRenderer | WebGPURenderer;
    /** The 3D scene */
    readonly scene: Scene;
    /** The game's camera. It keeps updating every frame, drawn or not. */
    camera: Camera;
    /** The texture builder for creating textures in the 3D scene */
    readonly textureBuilder: TextureBuilder;
    /** Draws static scenery in few draw calls: `batcher.batch(scenery)`. What it makes is freed with the renderer. */
    readonly batcher: Batcher;
    /** The current state of the rendering system. */
    initialized: RenderSystemState;
    /** A fraction of the screen's native resolution: 1 draws one pixel per device pixel, 0.5 half as many across. Call `resize()` after changing it. */
    resolution: number;
    private observer?;
    private warmer?;
    private active;
    /** The canvas's shape at the last resize, which a camera made active is fitted to. */
    private aspect;
    constructor(assets: AssetManager, options?: RenderSystemOptions, view?: HTMLCanvasElement);
    /**
     * The camera the scene is drawn from, and the only one that hears the canvas's mouse and touch:
     * `camera` until something else is set, such as the editor's flying camera. Set `camera` back to
     * return to the game's view.
     */
    get activeCamera(): Camera;
    set activeCamera(camera: Camera);
    /**
     * Creates the WebGL or WebGPU context from the options and prepares it for rendering.
     *
     * @returns A promise that resolves when the renderer is initialized and ready to use.
     */
    init(): Promise<WebGLRenderer | WebGPURenderer>;
    /**
     * The main rendering function that is called on each animation frame. It calculates the time delta since the last frame, runs any registered timers, and renders the scene using the renderer.
     *
     * @param now Optional current timestamp in milliseconds, typically provided by requestAnimationFrame.
     * @returns The time taken to execute the rendering function in milliseconds.
     * @throws Error if the renderer is not initialized. Call init() before starting the rendering loop.
     */
    render(deltaTime: number, now?: number): void;
    /**
     * Compiles the shaders of what is under `root` (the scene by default) before a frame draws it, without freezing the
     * page, as if drawn from the active camera into `target`: resolves once what is shown is ready, then compiles what is
     * hidden an object a frame, from `later` on. Call it after adding a level, with the scene hidden meanwhile if it should
     * not show half-ready. WebGL only: elsewhere it resolves at once.
     */
    warmUp(options?: WarmUpOptions): Promise<void>;
    /**
     * Sets the fullscreen mode of the application.
     *
     * @param fullScreen Whether to enable fullscreen mode - Toggles by default.
     * @returns A promise resolving to the current instance of the RenderSystem.
     */
    setFullscreen(fullScreen?: boolean): Promise<this>;
    /**
     * Creates a new HTML canvas element for rendering, with the specified width and height. The canvas is styled to be fixed, fullscreen, and positioned behind other elements.
     *
     * @param width The width of the canvas.
     * @param height The height of the canvas.
     *
     * @returns The created canvas element.
     */
    createRenderingView(width?: string, height?: string): HTMLCanvasElement;
    private createWebGPURenderer;
    /** Whether there is a context to draw with: false before `init` and after `destroy`. */
    get ready(): boolean;
    /**
     * Match the drawing buffer to the canvas, at the current `resolution`. Called on its own whenever
     * the canvas changes size; a game calls it after changing the resolution.
     */
    resize(width?: number, height?: number | undefined): this;
    /**
     * Captures a screenshot of the current frame rendered by the renderer and returns it as a Blob. Optionally, the screenshot can be saved to a file with the specified name.
     * @param saveAs Optional name for the saved screenshot file. If provided, the screenshot will be downloaded with this name.
     * @returns A promise that resolves to a Blob representing the screenshot image.
     * @throws Error if the renderer is not initialized. Call init() before taking a screenshot.
     */
    screenshot(saveAs?: string): Promise<Blob>;
    destroy(view?: boolean): void;
    /**
     * Sets the HTML canvas element used for rendering. When a new canvas is set, it adds an event listener to handle resizing of the canvas.
     */
    set view(value: HTMLCanvasElement);
    /**
     * Gets the HTML canvas element used for rendering. This allows access to the underlying canvas for further customization or manipulation.
     */
    get view(): HTMLCanvasElement;
    /**
     * Sets the visibility of the canvas element. When set to true, the canvas is displayed; when set to false, the canvas is hidden.
     */
    set visible(value: boolean);
    /**
     * Gets the visibility of the canvas element. Returns true if the canvas is currently displayed, and false if it is hidden.
     */
    get visible(): boolean;
    /**
     * Sets the width of the canvas element. The width is specified as a string, allowing for CSS units (e.g., "100%", "800px").
     */
    set width(value: string);
    /**
     * Gets the width of the canvas element in pixels. This value is derived from the bounding rectangle of the canvas, providing the actual rendered width on the screen.
     */
    get width(): number;
    /**
     * Sets the height of the canvas element. The height is specified as a string, allowing for CSS units (e.g., "100%", "600px").
     */
    set height(value: string);
    /**
     * Gets the height of the canvas element in pixels. This value is derived from the bounding rectangle of the canvas, providing the actual rendered height on the screen.
     */
    get height(): number;
    /**
     * Checks if the application is currently in fullscreen mode.
     */
    get isFullscreen(): boolean;
    /** What draws: "WebGL", "WebGPU", or "WebGPU (WebGL 2)" when WebGPU was asked for on a browser without it. */
    get backend(): string;
}
export {};
//# sourceMappingURL=RenderSystem.d.ts.map