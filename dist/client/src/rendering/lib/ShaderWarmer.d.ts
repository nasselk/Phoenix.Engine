import type { Camera, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from "three";
export type WarmUpOptions = {
    /** What to compile; the whole scene when left out. */
    readonly root?: Object3D;
    /** The image the view is drawn into (an antialiasing pass's, say), when not the canvas: programs differ by target. */
    readonly target?: WebGLRenderTarget | null;
    /** When to start on what is hidden for now, an object a frame; right away when left out. */
    readonly later?: Promise<unknown>;
};
/** Compiles shaders ahead of the frames that draw them, without freezing the page. WebGL only. */
export declare class ShaderWarmer {
    private readonly three;
    private readonly scene;
    private readonly camera;
    /** The programs already read once. */
    private readonly warmed;
    constructor(three: WebGLRenderer, scene: Scene, camera: () => Camera);
    /**
     * Compiles everything shown under `root` and reads each new program once, a frame going by every `SLICE`: a driver
     * finishes a program only when it is first read, which would otherwise freeze the first frame drawing them all. Where
     * it cannot link in the background (no `KHR_parallel_shader_compile`: Firefox, most phones), everything asked at once
     * would finish in one long freeze at that read, so each object is compiled and read before the next is asked for,
     * sliced the same way. Resolves once what is shown is ready; what is hidden is compiled afterwards, an object a
     * frame, from `later` on, skipping what left the scene meanwhile. The scene is compiled as if visible, so a scene
     * held back while it loads is warmed too.
     */
    warmUp({ root, target, later }?: WarmUpOptions): Promise<void>;
    private compileLater;
    /** Whether the object and everything it hangs from is visible, the scene itself aside. */
    private isShown;
    private inScene;
    /** Runs a compile as if the whole scene were drawn into `target`. */
    private prepare;
    /** Runs `work` on each item, letting a frame go by whenever it has held the page for `SLICE`. */
    private inSlices;
    /** Reads each program not read yet; whether any was. */
    private readAll;
    /** Reads a program unless it was already; whether it was read now. */
    private read;
}
//# sourceMappingURL=ShaderWarmer.d.ts.map