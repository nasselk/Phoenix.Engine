import { BatchedMesh, Mesh, Object3D } from "three";
export type BatchOptions = {
    /**
     * Whether materials alike but for their `color` share a batch, drawn in white with each instance in its own colour. A shader
     * patched in with `onBeforeCompile` then finds the colour in `vColor`, not in `diffuse`. Off by default.
     */
    readonly tints?: boolean;
    /**
     * Most triangles one batch draws: a batch holding more is halved across its longest side, again and again, so a piece off
     * screen is skipped whole while light batches stay one draw. 0, the default, keeps each batch whole.
     */
    readonly budget?: number;
};
/** Where one batched mesh, or one of its material groups, is drawn now: its batch, and its instance in it. */
export type BatchedInstance = {
    readonly batch: BatchedMesh;
    readonly id: number;
};
/**
 * Draws static scenery in few draw calls, and frees what it made when the renderer goes. Reached as
 * `engine.renderer.batcher`.
 */
export declare class Batcher {
    /** Every batch made so far, by the root it was made under. */
    private readonly batches;
    /** The white materials it made for batches whose parts differ only by colour, by the root they were made under. */
    private readonly owned;
    /** Where each mesh it batched is drawn now. */
    private readonly instances;
    /**
     * Draws every plain mesh under `root` that never moves in a few calls: one `BatchedMesh` per material,
     * shadow setting and geometry layout, added to `root`. Each distinct geometry is stored once and every
     * mesh using it becomes an instance, which keeps its own culling, visibility and raycast hit.
     * `options.tints` puts materials alike but for their colour in one batch, and `options.budget` cuts a
     * batch into pieces of at most that many triangles, so pieces off screen are not drawn.
     *
     * In place: the batched meshes leave the scene, and everything else stays where it was — sprites,
     * text, invisible objects, other kinds of mesh, and anything with `userData.batch = false`. A batched
     * mesh's children stay too, under an empty object standing where the mesh stood.
     *
     * For scenery only: a batched mesh no longer exists, so moving it afterwards does nothing. The
     * batches are freed with the renderer, or sooner with `release(root)`.
     *
     * @returns The batches it made.
     */
    batch(root: Object3D, options?: BatchOptions): BatchedMesh[];
    /**
     * Where a mesh it batched is drawn now: one instance per material it was drawn with, empty for a mesh it never batched. For
     * acting on one piece of scenery after batching, like hiding it (`batch.setVisibleAt(id, false)`) or tinting it (`setColorAt`).
     */
    instancesOf(mesh: Mesh): readonly BatchedInstance[];
    /** Frees the batches made under `root` and forgets them, for scenery taken down before the renderer goes (a level unloaded). */
    release(root: Object3D): void;
    /** Frees every batch it made. The renderer calls it when it is destroyed. */
    destroy(): void;
    /** The parts in pieces of at most `budget` triangles (or one part), each cut from the last across its longest side where half its triangles lie on either side. */
    private static split;
    /** What a material looks like but for its colour: materials alike but for it share a batch, each part drawn in its own colour. Its own id when it has no colour. */
    private static look;
    private static describe;
    /** What every geometry sharing a batch must agree on: the same attributes, laid out the same way, and an index or none. */
    private static layout;
    /** The part of a geometry one material group draws, as a geometry of its own. */
    private static part;
    private static batchable;
}
//# sourceMappingURL=Batcher.d.ts.map