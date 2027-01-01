import { Loop } from "../../shared/utils/Loop";
import { createTimings, toRate } from "../../shared/utils/perfStats";
/** The client's loop: a frame per display refresh, through `requestAnimationFrame`, capped at `maxFrameRate`. */
export class GameLoop extends Loop {
    constructor(options = {}) {
        super("frame", "Game Loop", options.FPS ?? Infinity, options.speed ?? 1);
        this.stats = {
            FPS: 0,
            low99: 0,
            frames: {
                global: createTimings(),
                cpu: createTimings(),
                gpu: createTimings(),
            },
        };
    }
    /** The maximum frame rate; `Infinity` for the display's. */
    get maxFrameRate() {
        return this.maxRate;
    }
    set maxFrameRate(value) {
        this.maxRate = value;
    }
    get frameID() {
        return this.id;
    }
    schedule(run) {
        this.next = requestAnimationFrame(run);
    }
    cancel() {
        if (this.next !== undefined) {
            cancelAnimationFrame(this.next);
        }
        this.next = undefined;
    }
    measure(now) {
        const { stats, samples } = this;
        stats.FPS = samples.rate(now);
        stats.low99 = toRate(samples.measureIntervals(stats.frames.global).p99);
        samples.measureExecution(stats.frames.cpu);
    }
}
//# sourceMappingURL=GameLoop.js.map