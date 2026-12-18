import Stats from "stats.js";
import { BufferGeometry, Group, LineBasicMaterial, LineSegments } from "three";
import type { Engine } from "../../../engine";
import { Camera } from "../../Camera";
import { AxisLines, type AxisLinesOptions } from "./AxisLines";
import { InfiniteGrid, type InfiniteGridOptions } from "./InfiniteGrid";
import { InfinitePlane, type InfinitePlaneOptions } from "./InfinitePlane";
/** A side to look at the scene from, as the navigation gizmo's balls name them: `x` is from +X, looking back along -X. */
export type EditorAxis = "x" | "y" | "z" | "-x" | "-y" | "-z";
export interface EditorViewOptions {
    readonly plane?: InfinitePlaneOptions;
    readonly grid?: InfiniteGridOptions;
    readonly axes?: AxisLinesOptions;
}
export declare class EditorView extends Group {
    readonly plane: InfinitePlane;
    readonly grid: InfiniteGrid;
    readonly axes: AxisLines;
    /** The camera the editor flies, while the game's own stays where it is. */
    readonly camera: Camera;
    /** The game camera's outline, shown while the editor flies its own camera. */
    readonly frustum: LineSegments<BufferGeometry, LineBasicMaterial>;
    private readonly context;
    private readonly unsubscribers;
    private readonly wired;
    private wireframe;
    private statsShown;
    private shadows;
    /** The lights `toggleShadows` stopped casting, which are exactly the ones it gives their shadows back to. */
    private readonly shadowless;
    private lastFrames;
    private lastSample;
    readonly stats: {
        frames: Stats;
        memory: Stats;
        ms: Stats;
        latency: Stats.Panel;
        input: Stats.Panel;
        output: Stats.Panel;
        tps: Stats.Panel;
    };
    constructor(engine: Engine<any, any, any, any, any, any, any>, { plane, grid, axes }?: EditorViewOptions);
    init(stats: string): Promise<void>;
    /**
     * Fly the editor's camera with WASD, Shift and the arrows, from where the game's camera is, or go back
     * to the game's camera. The game's camera keeps following its target meanwhile, outlined by `frustum`.
     */
    fly(enabled?: boolean): void;
    /** Whether the editor's camera is the one drawn. */
    get isFlying(): boolean;
    /** The camera drawn right now: the editor's while it flies, the game's otherwise. What the navigation gizmo shows and turns. */
    get activeCamera(): Camera;
    private steer;
    private key;
    /** Flies free: right drag or one finger looks around in place, left drag or two fingers slide it, the wheel or a pinch zooms its lens, and it can look straight down. */
    private static createCamera;
    /** The game camera's outline, built once at unit size: `outline` only places and stretches it. */
    private static createFrustum;
    /** Match the outline to where the game's camera is and what it shows. */
    private outline;
    /** Swing the drawn camera round to look at the scene from that side, like a click on a ball of Blender's gizmo. */
    viewFrom(axis: EditorAxis): void;
    /** Orbit the drawn camera by a drag of so many pixels on the gizmo. Stops a swing in progress. */
    orbit(x: number, y: number): void;
    /**
     * Turn every shadow in the scene off, or back on. Off, each light casting one stops and is remembered;
     * on, those lights cast again, and only those, so a light the game keeps dark stays dark.
     */
    toggleShadows(enabled?: boolean): void;
    /** Show or hide the floor, its grid and the axes. */
    toggleGrid(enabled?: boolean): void;
    /** Show or hide the FPS, ping, bandwidth and TPS panels. */
    toggleStats(enabled?: boolean): void;
    /** Draws every mesh in the scene as its triangles, except the editor's own and text. */
    toggleWireframe(enabled?: boolean): void;
    private wireScene;
    destroy(): void;
}
//# sourceMappingURL=EditorView.d.ts.map