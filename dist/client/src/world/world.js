import { Group } from "three";
import { World as BaseWorld } from "../../../shared/world/world";
export class World extends BaseWorld {
    constructor() {
        super(...arguments);
        /** This world in the scene: every entity's group goes in here. Whoever renders the world adds it to a scene. */
        this.group = new Group();
        this.serverTime = 0;
        /** How many frames from the server this world has applied. */
        this.framesReceived = 0;
    }
    /**
     * Negative ids, for entities this client spawns itself. Replicated entities arrive with the
     * server's positive ids, so the two ranges can never collide, and nothing here ever goes on the wire.
     */
    allocateID() {
        return this.ids.allocateNegative();
    }
    spawn(kind, ...args) {
        const Kind = this.registry.class(kind);
        const options = (args[0] ?? {});
        if (options.id !== undefined && !this.ids.reserve(options.id)) {
            throw new Error(`Entity id ${options.id} is taken`);
        }
        const entity = new Kind(this, this.context, options);
        return this.insert(kind, entity, options.id);
    }
    /**
     * Apply a frame from the server's `room.frame`: despawns, then spawns, then updates.
     *
     * Records carry no length, so each entity reads exactly what its server side wrote, and the next
     * record starts where it stops. A spawn of a kind this build does not know, or an update for an
     * entity this world does not have, leaves the rest of the frame unreadable, so both throw. Only the
     * server's despawns remove a replicated entity: one destroyed here would break the next frame that updates it.
     */
    sync(reader) {
        const registry = this.registry;
        this.framesReceived++;
        this.serverTime = reader.readUint32() / 1000;
        const despawns = reader.readUint16();
        for (let i = 0; i < despawns; i++) {
            const id = reader.readUint16();
            this.get(id)?.destroy();
        }
        const spawns = reader.readUint16();
        for (let i = 0; i < spawns; i++) {
            const code = reader.readUint8();
            const id = reader.readUint16();
            const kind = registry.kind(code);
            if (kind === undefined) {
                throw new Error(`Entity ${id} spawned as unknown kind ${code}, so the rest of the frame cannot be read; this build knows [ ${registry.describe()} ]`);
            }
            const existing = this.get(id);
            if (existing?.kind === kind) {
                existing.deserialize(reader);
            }
            else {
                existing?.destroy();
                // Off the wire there are no options but the id: the entity's state arrives in deserialize.
                const entity = new (registry.class(kind))(this, this.context, { id });
                entity.deserialize(reader);
                this.insert(kind, entity, id);
            }
            reader.resetBits();
        }
        const updates = reader.readUint16();
        for (let i = 0; i < updates; i++) {
            const id = reader.readUint16();
            const entity = this.get(id);
            if (entity === undefined) {
                throw new Error(`Update for entity ${id}, which this world does not have, so the rest of the frame cannot be read`);
            }
            entity.deserializeUpdate(reader);
            reader.resetBits();
        }
    }
    destroy() {
        super.destroy();
        this.group.removeFromParent();
    }
}
//# sourceMappingURL=world.js.map