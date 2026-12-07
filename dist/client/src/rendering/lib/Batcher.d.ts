import { BatchedMesh, Mesh, Object3D } from "three";
export type BatchOptions = {
    readonly tints?: boolean;
    readonly budget?: number;
};
export type BatchedInstance = {
    readonly batch: BatchedMesh;
    readonly id: number;
};
export declare class Batcher {
    private readonly batches;
    private readonly owned;
    private readonly instances;
    batch(root: Object3D, options?: BatchOptions): BatchedMesh[];
    instancesOf(mesh: Mesh): readonly BatchedInstance[];
    release(root: Object3D): void;
    destroy(): void;
    private static split;
    private static look;
    private static describe;
    private static layout;
    private static part;
    private static batchable;
}
//# sourceMappingURL=Batcher.d.ts.map