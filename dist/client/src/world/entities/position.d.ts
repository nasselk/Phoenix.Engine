import type { BufferReader } from "@nasselk/binarypack";
import { Group } from "three";
import { Quaternion } from "../../../../shared/math/quaternion";
import { Vector3, type Vector3Structure } from "../../../../shared/math/vector3";
import type { EntityOptions } from "../../../../shared/world/entity";
import type { World } from "../world";
import { Entity } from "./entity";
export type PositionEntityOptions = EntityOptions & {
    readonly x?: number;
    readonly y?: number;
    readonly z?: number;
    readonly pitch?: number;
    readonly yaw?: number;
    readonly roll?: number;
};
export declare abstract class PositionEntity<C> extends Entity<C> {
    readonly position: Vector3;
    readonly targetPosition: Vector3;
    readonly rotation: Quaternion;
    readonly targetRotation: Quaternion;
    /**
     * This entity in the scene. What it draws goes in as children, placed in its local space, and
     * follows its position and rotation. Added to the world's group on spawn and taken out on destroy.
     */
    readonly group: Group;
    constructor(world: World<any, any>, context: C, options?: PositionEntityOptions);
    onSpawn(): void;
    onDestroy(): void;
    teleport(position: Vector3Structure): void;
    teleport(x: number, y: number, z: number): void;
    update(deltaTime: number): void;
    /** Bring the shown `position` to what the server said, `targetPosition`. By default it jumps there; override it to interpolate. */
    protected updatePosition(_deltaTime: number): void;
    /** Bring the shown `rotation` to what the server said, `targetRotation`. By default it jumps there; override it to interpolate. */
    protected updateRotation(_deltaTime: number): void;
    /** Put `group` where the entity is. Every update ends with it; one that replaces this update's must call it too. */
    protected syncGroup(): void;
    deserialize(reader: BufferReader): void;
    deserializeUpdate(reader: BufferReader): void;
    /** Which way it faces on the ground. */
    get yaw(): number;
}
//# sourceMappingURL=position.d.ts.map