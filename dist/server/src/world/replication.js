import { BufferWriter } from "@nasselk/binarypack";
export const REPLICATION_BUFFER_SIZE = 16 * 1024;
export class Slot {
    constructor() {
        this.generation = -1;
        this.spawnStart = -1;
        this.spawnEnd = -1;
        this.updateStart = -1;
        this.updateEnd = -1;
        this.shown = -1;
        this.entered = -1;
    }
}
export class Seen {
    constructor() {
        this.known = new Set();
        this.next = new Set();
    }
    clear() {
        this.known.clear();
        this.next.clear();
    }
}
export class Replication {
    constructor(registry) {
        this.registry = registry;
        this.records = new BufferWriter(REPLICATION_BUFFER_SIZE, true);
        this.writer = new BufferWriter(REPLICATION_BUFFER_SIZE, true);
        this.shown = [];
        this.generation = 0;
        this.frames = 0;
    }
    reset() {
        this.generation++;
        this.records.reset();
    }
    frame(seen, visible, time) {
        const { known, next } = seen;
        const { writer, shown } = this;
        const frame = ++this.frames;
        shown.length = 0;
        for (const entity of visible) {
            if (entity.alive && entity.slot.shown !== frame) {
                entity.slot.shown = frame;
                shown.push(entity);
            }
        }
        const same = Replication.matches(known, shown);
        writer.reset(1);
        writer.writeUint32(Math.round(time * 1000));
        const despawnCountOffset = writer.advanceBytes(2);
        let despawns = 0;
        if (!same) {
            for (const entity of known) {
                if (entity.slot.shown !== frame) {
                    writer.writeUint16(entity.id);
                    despawns++;
                }
            }
        }
        writer.writeUint16(despawns, despawnCountOffset);
        const spawnCountOffset = writer.advanceBytes(2);
        let spawns = 0;
        if (!same) {
            for (const entity of shown) {
                if (!known.has(entity)) {
                    const slot = this.spawn(entity);
                    slot.entered = frame;
                    this.copy(slot.spawnStart, slot.spawnEnd);
                    spawns++;
                }
            }
        }
        writer.writeUint16(spawns, spawnCountOffset);
        const updateCountOffset = writer.advanceBytes(2);
        let updates = 0;
        let start = 0;
        let end = 0;
        for (const entity of shown) {
            if (entity.slot.entered !== frame) {
                const slot = this.update(entity);
                if (slot.updateEnd > slot.updateStart) {
                    if (slot.updateStart !== end) {
                        this.copy(start, end);
                        start = slot.updateStart;
                    }
                    end = slot.updateEnd;
                    updates++;
                }
            }
        }
        this.copy(start, end);
        writer.writeUint16(updates, updateCountOffset);
        if (!same) {
            for (const entity of shown) {
                next.add(entity);
            }
            known.clear();
            seen.known = next;
            seen.next = known;
        }
        shown.length = 0;
        if (despawns === 0 && spawns === 0 && updates === 0) {
            return undefined;
        }
        return writer.buffer.subarray(0, writer.offset);
    }
    static matches(known, shown) {
        if (known.size !== shown.length) {
            return false;
        }
        let index = 0;
        for (const entity of known) {
            if (entity !== shown[index++]) {
                return false;
            }
        }
        return true;
    }
    slot(entity) {
        const slot = entity.slot;
        if (slot.generation !== this.generation) {
            slot.generation = this.generation;
            slot.spawnStart = slot.spawnEnd = slot.updateStart = slot.updateEnd = -1;
        }
        return slot;
    }
    spawn(entity) {
        const slot = this.slot(entity);
        if (slot.spawnEnd >= 0) {
            return slot;
        }
        const records = this.records;
        slot.spawnStart = records.offset;
        records.writeUint8(this.registry.code(entity.kind));
        records.writeUint16(entity.id);
        entity.serialize(records);
        records.resetBits();
        slot.spawnEnd = records.offset;
        return slot;
    }
    update(entity) {
        const slot = this.slot(entity);
        if (slot.updateEnd >= 0) {
            return slot;
        }
        const records = this.records;
        slot.updateStart = records.offset;
        if (entity.isDirty) {
            records.writeUint16(entity.id);
            entity.serializeUpdate(records);
            records.resetBits();
        }
        slot.updateEnd = records.offset;
        return slot;
    }
    copy(start, end) {
        if (end > start) {
            this.writer.writeBytes(this.records.buffer, start, end);
        }
    }
}
//# sourceMappingURL=replication.js.map