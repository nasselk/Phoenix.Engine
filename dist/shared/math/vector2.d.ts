import type { DeepImmutable } from "../utils/types.js";
type Vector2Structure = {
    x: number;
    y: number;
};
declare class Vector2 {
    static readonly NULL: DeepImmutable<Vector2Structure>;
    x: number;
    y: number;
    constructor(x?: number, y?: number);
    constructor(angle: number, length: number, polar: true);
    set(vector: Vector2Structure, scalar?: number): this;
    set(x: number, y?: number): this;
    add(vector: Vector2Structure, scalar?: number): this;
    add(x: number, y?: number): this;
    subtract(vector: Vector2Structure, scalar?: number): this;
    subtract(x: number, y?: number): this;
    multiply(vector: Vector2Structure, scalar?: number): this;
    multiply(x: number, y?: number): this;
    divide(vector: Vector2Structure, scalar?: number): this;
    divide(x: number, y?: number): this;
    scale(scalar: number): this;
    addDirection(angle: number, distance: number): this;
    interpolate(otherVec: Vector2, t: number): this;
    setDirection(angle: number, distance: number): this;
    dot(vector: Vector2Structure): number;
    cross(vector: Vector2Structure): number;
    delta(vector: Vector2Structure): Vector2;
    midpoint(vector: Vector2Structure): Vector2;
    normalize(): this;
    rotate(angle: number, point?: Vector2Structure): this;
    distance(vector: Vector2Structure): number;
    distanceSquared(vector: Vector2Structure): number;
    angleTo(vector: Vector2Structure): number;
    segmentDistance(p1: Vector2, p2: Vector2): number;
    projectOnSegment(p1: Vector2, p2: Vector2): Vector2;
    project(p: Vector2): Vector2;
    reflect(normal: Vector2Structure): this;
    equals(x: number, y?: number): boolean;
    equals(vector: Vector2Structure): boolean;
    toString(): string;
    clone(): Vector2;
    get normal(): Vector2;
    get magnitude(): number;
    set magnitude(value: number);
    get magnitudeSquared(): number;
    get angle(): number;
    set angle(value: number);
    get isNull(): boolean;
    get xy(): [number, number];
    set xy(value: [number, number]);
    get max(): number;
    get min(): number;
}
declare class ObservableVector2 extends Vector2 {
    private storedX;
    private storedY;
    constructor(x?: number, y?: number);
    constructor(angle: number, length: number, polar: true);
    storeX(): this;
    storeY(): this;
    store(x?: boolean, y?: boolean): this;
    hasUpdatedX(minimumDelta?: number): boolean;
    hasUpdatedY(minimumDelta?: number): boolean;
    hasUpdated(minimumDelta?: number): boolean;
}
export { ObservableVector2, Vector2, type Vector2Structure };
//# sourceMappingURL=vector2.d.ts.map