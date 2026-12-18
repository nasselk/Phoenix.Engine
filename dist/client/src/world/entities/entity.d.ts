import type { BufferReader } from "@nasselk/binarypack";
import { Entity as BaseEntity, type EntityOptions } from "../../../../shared/world/entity";
import type { World } from "../world";
/** `C` is what `this.context` is. */
export declare abstract class Entity<C> extends BaseEntity<C> {
    readonly world: World<any, any>;
    /**
     * Built by `world.spawn(kind, options)`, or by the world itself off the wire — where there are no
     * options beyond an id, so every client option needs a default.
     */
    constructor(world: World<any, any>, context: C, _options?: EntityOptions);
    abstract render(deltaTime: number): void;
    abstract deserialize(reader: BufferReader): void;
    abstract deserializeUpdate(reader: BufferReader): void;
}
//# sourceMappingURL=entity.d.ts.map