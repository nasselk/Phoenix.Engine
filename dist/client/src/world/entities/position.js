import { Group } from "three";
import { Quaternion } from "../../../../shared/math/quaternion";
import { Vector3 } from "../../../../shared/math/vector3";
import { Entity } from "./entity";
export class PositionEntity extends Entity {
    constructor(world, context, options = {}) {
        super(world, context, options);
        this.position = new Vector3(options.x ?? 0, options.y ?? 0, options.z ?? 0);
        this.targetPosition = this.position.clone();
        this.rotation = new Quaternion().setFromEuler(options.pitch ?? 0, options.yaw ?? 0, options.roll ?? 0);
        this.targetRotation = this.rotation.clone();
        this.group = new Group();
        this.group.rotation.order = "YXZ";
        this.group.userData.entity = this;
    }
    onSpawn() {
        this.syncGroup();
        this.world.group.add(this.group);
    }
    onDestroy() {
        this.group.removeFromParent();
    }
    teleport(a, b, c) {
        if (typeof a === "number") {
            this.targetPosition.set(a, b, c);
            this.position.set(a, b, c);
        }
        else {
            this.targetPosition.set(a);
            this.position.set(a);
        }
    }
    update(deltaTime) {
        this.updatePosition(deltaTime);
        this.updateRotation(deltaTime);
        this.syncGroup();
    }
    /** Bring the shown `position` to what the server said, `targetPosition`. By default it jumps there; override it to interpolate. */
    updatePosition(_deltaTime) {
        this.position.set(this.targetPosition);
    }
    /** Bring the shown `rotation` to what the server said, `targetRotation`. By default it jumps there; override it to interpolate. */
    updateRotation(_deltaTime) {
        this.rotation.set(this.targetRotation);
    }
    /** Put `group` where the entity is. Every update ends with it; one that replaces this update's must call it too. */
    syncGroup() {
        const { position, rotation, group } = this;
        group.position.set(position.x, position.y, position.z);
        group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    }
    deserialize(reader) {
        const x = reader.readFloat32();
        const y = reader.readFloat32();
        const z = reader.readFloat32();
        this.targetPosition.set(x, y, z);
        this.targetRotation.unpack(reader.readUint32());
        this.position.set(this.targetPosition);
        this.rotation.set(this.targetRotation);
    }
    deserializeUpdate(reader) {
        const px = reader.readBoolean();
        const py = reader.readBoolean();
        const pz = reader.readBoolean();
        const turned = reader.readBoolean();
        const { targetPosition } = this;
        if (px) {
            targetPosition.x = reader.readFloat32();
        }
        if (py) {
            targetPosition.y = reader.readFloat32();
        }
        if (pz) {
            targetPosition.z = reader.readFloat32();
        }
        if (turned) {
            this.targetRotation.unpack(reader.readUint32());
        }
    }
    /** Which way it faces on the ground. */
    get yaw() {
        return this.rotation.yaw;
    }
}
//# sourceMappingURL=position.js.map