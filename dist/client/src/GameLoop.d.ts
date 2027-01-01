import { Loop } from "../../shared/utils/Loop";
import { type Timings } from "../../shared/utils/perfStats";
export type GameLoopOptions = {
    /** The most frames a second. Defaults to `Infinity`, the display's rate. */
    readonly FPS?: number;
    /** How fast time passes. Defaults to 1. */
    readonly speed?: number;
};
export type LoopStats = {
    FPS: number;
    low99: number;
    readonly frames: {
        readonly global: Timings;
        readonly cpu: Timings;
        readonly gpu: Timings;
    };
};
/** The client's loop: a frame per display refresh, through `requestAnimationFrame`, capped at `maxFrameRate`. */
export declare class GameLoop extends Loop<"frame", LoopStats> {
    readonly stats: LoopStats;
    private next?;
    constructor(options?: GameLoopOptions);
    /** The maximum frame rate; `Infinity` for the display's. */
    get maxFrameRate(): number;
    set maxFrameRate(value: number);
    get frameID(): number;
    protected schedule(run: (now: number) => void): void;
    protected cancel(): void;
    protected measure(now: number): void;
}
//# sourceMappingURL=GameLoop.d.ts.map