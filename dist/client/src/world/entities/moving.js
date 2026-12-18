import { PositionEntity } from "./position";
/**
 * Something the physics moves. The client does not simulate yet, so for now this is drawn like any
 * PositionEntity, easing towards where the server says it is. Client prediction gives it a Rapier body,
 * the way the server's MovingEntity has one.
 */
export class MovingEntity extends PositionEntity {
}
//# sourceMappingURL=moving.js.map