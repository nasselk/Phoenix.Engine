import { NoToneMapping, Scene, WebGLRenderer } from "three";
import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { log } from "../../../shared/utils/logger";
import { waitForUserGesture } from "../utils/gesture";
import { Camera } from "./Camera";
import { Batcher } from "./lib/Batcher";
import { ShaderWarmer } from "./lib/ShaderWarmer";
import { TextureBuilder } from "./lib/TextureBuilder";
export var RenderSystemState;
(function (RenderSystemState) {
    RenderSystemState[RenderSystemState["NULL"] = 0] = "NULL";
    RenderSystemState[RenderSystemState["INITIALIZING"] = 1] = "INITIALIZING";
    RenderSystemState[RenderSystemState["INITIALIZED"] = 2] = "INITIALIZED";
    RenderSystemState[RenderSystemState["DESTROYED"] = 3] = "DESTROYED";
})(RenderSystemState || (RenderSystemState = {}));
/** The three.js renderer: the canvas, the WebGL or WebGPU context, the scene and the cameras. */
export class RenderSystem extends EventEmitter {
    constructor(assets, options = {}, view) {
        super();
        this.options = options;
        /** The canvas's shape at the last resize, which a camera made active is fitted to. */
        this.aspect = 1;
        this.view = view ?? this.createRenderingView();
        this.initialized = RenderSystemState.NULL;
        this.resolution = options.resolution ?? 1;
        this.scene = new Scene();
        this.camera = new Camera();
        this.active = this.camera;
        this.textureBuilder = new TextureBuilder(assets);
        this.batcher = new Batcher();
        this.camera.connect(this.canvas);
    }
    /**
     * The camera the scene is drawn from, and the only one that hears the canvas's mouse and touch:
     * `camera` until something else is set, such as the editor's flying camera. Set `camera` back to
     * return to the game's view.
     */
    get activeCamera() {
        return this.active;
    }
    set activeCamera(camera) {
        if (camera === this.active) {
            return;
        }
        this.active.destroy();
        this.active = camera;
        camera.connect(this.canvas);
        camera.fit(this.aspect);
    }
    /**
     * Creates the WebGL or WebGPU context from the options and prepares it for rendering.
     *
     * @returns A promise that resolves when the renderer is initialized and ready to use.
     */
    async init() {
        if (this.initialized !== RenderSystemState.NULL) {
            throw new Error("Renderer is already initialized or destroyed");
        }
        this.initialized = RenderSystemState.INITIALIZING;
        const { backend, backgroundColor, shadows, toneMapping, exposure, fullscreen } = this.options;
        const three = { antialias: true, ...this.options.three };
        this.internals =
            backend === "WebGPU"
                ? await this.createWebGPURenderer(three)
                : new WebGLRenderer({
                    powerPreference: "high-performance",
                    ...three,
                    canvas: this.canvas,
                });
        this.internals.setClearColor(backgroundColor ?? "black");
        this.internals.shadowMap.enabled = shadows !== undefined;
        this.internals.shadowMap.type = shadows ?? this.internals.shadowMap.type;
        this.internals.toneMapping = toneMapping ?? NoToneMapping;
        this.internals.toneMappingExposure = exposure ?? 1;
        if (fullscreen) {
            void this.setFullscreen(fullscreen);
        }
        this.initialized = RenderSystemState.INITIALIZED;
        this.resize();
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(this.canvas);
        this.emit("init", this.canvas);
        log("Renderer", `Successfully initialized the ${this.backend} renderer`);
        return this.internals;
    }
    /**
     * The main rendering function that is called on each animation frame. It calculates the time delta since the last frame, runs any registered timers, and renders the scene using the renderer.
     *
     * @param now Optional current timestamp in milliseconds, typically provided by requestAnimationFrame.
     * @returns The time taken to execute the rendering function in milliseconds.
     * @throws Error if the renderer is not initialized. Call init() before starting the rendering loop.
     */
    render(deltaTime, now = performance.now()) {
        if (this.initialized !== RenderSystemState.INITIALIZED) {
            throw new Error("Renderer is not initialized. Call init() before starting the rendering loop.");
        }
        // Emit the render event, allowing external listeners to perform actions before the scene is rendered.
        this.emit("render", deltaTime, now);
        this.camera.update(deltaTime);
        if (this.active !== this.camera) {
            this.active.update(deltaTime);
        }
        this.internals.render(this.scene, this.active);
    }
    /**
     * Compiles the shaders of what is under `root` (the scene by default) before a frame draws it, without freezing the
     * page, as if drawn from the active camera into `target`: resolves once what is shown is ready, then compiles what is
     * hidden an object a frame, from `later` on. Call it after adding a level, with the scene hidden meanwhile if it should
     * not show half-ready. WebGL only: elsewhere it resolves at once.
     */
    warmUp(options) {
        if (!(this.internals instanceof WebGLRenderer)) {
            return Promise.resolve();
        }
        this.warmer ?? (this.warmer = new ShaderWarmer(this.internals, this.scene, () => this.active));
        return this.warmer.warmUp(options);
    }
    /**
     * Sets the fullscreen mode of the application.
     *
     * @param fullScreen Whether to enable fullscreen mode - Toggles by default.
     * @returns A promise resolving to the current instance of the RenderSystem.
     */
    async setFullscreen(fullScreen = !this.isFullscreen) {
        if (fullScreen === this.isFullscreen) {
            return this;
        }
        await waitForUserGesture();
        if (fullScreen === this.isFullscreen) {
            return this;
        }
        if (fullScreen) {
            await document.documentElement.requestFullscreen();
        }
        else {
            await document.exitFullscreen();
        }
        return this;
    }
    /**
     * Creates a new HTML canvas element for rendering, with the specified width and height. The canvas is styled to be fixed, fullscreen, and positioned behind other elements.
     *
     * @param width The width of the canvas.
     * @param height The height of the canvas.
     *
     * @returns The created canvas element.
     */
    createRenderingView(width = "100%", height = "100%") {
        const canvas = document.createElement("canvas");
        // Fullscreen canvas
        canvas.id = "engine-canvas";
        canvas.style.position = "fixed";
        canvas.style.top = "0";
        canvas.style.left = "0";
        canvas.style.width = width;
        canvas.style.height = height;
        return canvas;
    }
    async createWebGPURenderer(three) {
        const { WebGPURenderer } = await import("three/webgpu");
        const { antialias, alpha, depth, stencil, logarithmicDepthBuffer } = three;
        const renderer = new WebGPURenderer({
            canvas: this.canvas,
            powerPreference: "high-performance",
            antialias,
            alpha,
            depth,
            stencil,
            logarithmicDepthBuffer,
        });
        await renderer.init();
        return renderer;
    }
    /** Whether there is a context to draw with: false before `init` and after `destroy`. */
    get ready() {
        return this.initialized === RenderSystemState.INITIALIZED;
    }
    /**
     * Match the drawing buffer to the canvas, at the current `resolution`. Called on its own whenever
     * the canvas changes size; a game calls it after changing the resolution.
     */
    resize(width, height = width) {
        if (this.initialized !== RenderSystemState.INITIALIZED) {
            throw new Error("Renderer is not initialized. Call init() before starting the rendering loop.");
        }
        const bounds = this.canvas.getBoundingClientRect();
        width ?? (width = bounds.width * devicePixelRatio);
        height ?? (height = bounds.height * devicePixelRatio);
        this.emit("resize", width, height);
        this.internals.setSize(width * this.resolution, height * this.resolution, false);
        this.aspect = width / height;
        this.camera.fit(this.aspect);
        if (this.active !== this.camera) {
            this.active.fit(this.aspect);
        }
        return this;
    }
    /**
     * Captures a screenshot of the current frame rendered by the renderer and returns it as a Blob. Optionally, the screenshot can be saved to a file with the specified name.
     * @param saveAs Optional name for the saved screenshot file. If provided, the screenshot will be downloaded with this name.
     * @returns A promise that resolves to a Blob representing the screenshot image.
     * @throws Error if the renderer is not initialized. Call init() before taking a screenshot.
     */
    async screenshot(saveAs) {
        if (this.initialized !== RenderSystemState.INITIALIZED) {
            throw new Error("Renderer is not initialized. Call init() before taking a screenshot.");
        }
        const blob = await new Promise((resolve, reject) => {
            this.internals.render(this.scene, this.active);
            this.canvas.toBlob((image) => {
                if (image) {
                    resolve(image);
                }
                else {
                    reject(new Error("Failed to capture screenshot."));
                }
            });
        });
        if (saveAs !== undefined) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = saveAs;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return blob;
    }
    destroy(view = false) {
        if (this.initialized === RenderSystemState.NULL) {
            throw new Error("Renderer is not initialized");
        }
        if (this.initialized === RenderSystemState.DESTROYED) {
            throw new Error("Renderer is already destroyed");
        }
        this.observer?.disconnect();
        this.active.destroy();
        this.camera.destroy();
        this.batcher.destroy();
        if (view) {
            this.canvas.remove();
        }
        void this.internals.dispose();
        if (this.internals instanceof WebGLRenderer) {
            this.internals.forceContextLoss();
        }
        this.initialized = RenderSystemState.DESTROYED;
        this.emit("destroy");
        this.removeAllListeners();
    }
    /**
     * Sets the HTML canvas element used for rendering. When a new canvas is set, it adds an event listener to handle resizing of the canvas.
     */
    set view(value) {
        if (value !== this.canvas) {
            this.canvas = value;
            this.observer?.disconnect();
            this.observer?.observe(value);
            // The constructor sets the first view before the camera exists; any later one takes the active camera with it.
            if (this.active !== undefined) {
                this.active.connect(value);
            }
        }
    }
    /**
     * Gets the HTML canvas element used for rendering. This allows access to the underlying canvas for further customization or manipulation.
     */
    get view() {
        return this.canvas;
    }
    /**
     * Sets the visibility of the canvas element. When set to true, the canvas is displayed; when set to false, the canvas is hidden.
     */
    set visible(value) {
        this.canvas.style.display = value ? "block" : "none";
    }
    /**
     * Gets the visibility of the canvas element. Returns true if the canvas is currently displayed, and false if it is hidden.
     */
    get visible() {
        return this.canvas.style.display !== "none";
    }
    /**
     * Sets the width of the canvas element. The width is specified as a string, allowing for CSS units (e.g., "100%", "800px").
     */
    set width(value) {
        this.canvas.style.width = value;
    }
    /**
     * Gets the width of the canvas element in pixels. This value is derived from the bounding rectangle of the canvas, providing the actual rendered width on the screen.
     */
    get width() {
        const bounds = this.canvas.getBoundingClientRect();
        return bounds.width;
    }
    /**
     * Sets the height of the canvas element. The height is specified as a string, allowing for CSS units (e.g., "100%", "600px").
     */
    set height(value) {
        this.canvas.style.height = value;
    }
    /**
     * Gets the height of the canvas element in pixels. This value is derived from the bounding rectangle of the canvas, providing the actual rendered height on the screen.
     */
    get height() {
        const bounds = this.canvas.getBoundingClientRect();
        return bounds.height;
    }
    /**
     * Checks if the application is currently in fullscreen mode.
     */
    get isFullscreen() {
        return document.fullscreenElement !== null;
    }
    /** What draws: "WebGL", "WebGPU", or "WebGPU (WebGL 2)" when WebGPU was asked for on a browser without it. */
    get backend() {
        if (this.internals instanceof WebGLRenderer) {
            return "WebGL";
        }
        return this.internals.backend.isWebGPUBackend ? "WebGPU" : "WebGPU (WebGL 2)";
    }
}
//# sourceMappingURL=RenderSystem.js.map