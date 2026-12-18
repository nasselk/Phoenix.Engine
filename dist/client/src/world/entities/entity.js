import { Entity as BaseEntity } from "../../../../shared/world/entity";
/** `C` is what `this.context` is. */
export class Entity extends BaseEntity {
    /**
     * Built by `world.spawn(kind, options)`, or by the world itself off the wire — where there are no
     * options beyond an id, so every client option needs a default.
     */
    constructor(world, context, _options = {}) {
        super(world, context);
    }
}
//# sourceMappingURL=entity.js.map