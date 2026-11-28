import { BatchedMesh, Object3D } from "three";
export declare class Batcher {
    private readonly batches;
    batch(root: Object3D): BatchedMesh[];
    release(root: Object3D): void;
    destroy(): void;
    private static layout;
    private static part;
    private static batchable;
}
//# sourceMappingURL=Batcher.d.ts.map