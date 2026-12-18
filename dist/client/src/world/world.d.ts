import type { BufferReader } from "@nasselk/binarypack";
import { Group } from "three";
import type { SpawnArguments } from "../../../shared/world/options";
import type { EntityDefinitions } from "../../../shared/world/registry";
import { World as BaseWorld, type WorldOptions } from "../../../shared/world/world";
import type { Entity } from "./entities/entity";
export type ClientWorldOptions<D extends EntityDefinitions, C> = WorldOptions<D, C>;
export declare class World<D extends EntityDefinitions, C> extends BaseWorld<D, C, Entity<C>> {
    /** This world in the scene: every entity's group goes in here. Whoever renders the world adds it to a scene. */
    readonly group: Group<import("three").Object3DEventMap>;
    serverTime: number;
    /** How many frames from the server this world has applied. */
    framesReceived: number;
    /**
     * Negative ids, for entities this client spawns itself. Replicated entities arrive with the
     * server's positive ids, so the two ranges can never collide, and nothing here ever goes on the wire.
     */
    protected allocateID(): number;
    spawn<K extends Extract<keyof D, string>>(kind: K, ...args: SpawnArguments<D[K], 2>): InstanceType<D[K]>;
    /**
     * Apply a frame from the server's `room.frame`: despawns, then spawns, then updates.
     *
     * Records carry no length, so each entity reads exactly what its server side wrote, and the next
     * record starts where it stops. A spawn of a kind this build does not know, or an update for an
     * entity this world does not have, leaves the rest of the frame unreadable, so both throw. Only the
     * server's despawns remove a replicated entity: one destroyed here would break the next frame that updates it.
     */
    sync(reader: BufferReader): void;
    destroy(): void;
}
//# sourceMappingURL=world.d.ts.map