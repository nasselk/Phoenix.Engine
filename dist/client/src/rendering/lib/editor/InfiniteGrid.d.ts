import { type ColorRepresentation, Mesh, PlaneGeometry, ShaderMaterial } from "three";
export interface InfiniteGridOptions {
    /** Spacing between minor lines, in world units. */
    readonly minorSize?: number;
    /** Spacing between major lines, in world units. */
    readonly majorSize?: number;
    readonly color?: ColorRepresentation;
    /** Opacity of minor lines relative to major ones, 0–1. */
    readonly minorOpacity?: number;
    /** Distance from the camera at which the grid has fully faded out. */
    readonly fadeDistance?: number;
    /** Exponent of the fade curve: higher fades out sooner. */
    readonly fadeStrength?: number;
}
/**
 * A floor grid on the XZ plane that never runs out: the plane follows the camera in the vertex
 * shader, and the lines are computed from world position so they stay put while it moves.
 * `fwidth` keeps lines a constant pixel width, and the distance fade hides the horizon.
 */
export declare class InfiniteGrid extends Mesh<PlaneGeometry, ShaderMaterial> {
    constructor({ minorSize, majorSize, color, minorOpacity, fadeDistance, fadeStrength }?: InfiniteGridOptions);
    /** Uniforms, for tweaking the grid after construction. */
    get uniforms(): {
        [uniform: string]: import("three").IUniform<any>;
    };
}
//# sourceMappingURL=InfiniteGrid.d.ts.map