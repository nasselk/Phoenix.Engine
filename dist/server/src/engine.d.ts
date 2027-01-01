import { type RoomOccupancy } from "../../shared/networking/invite";
import type { ContractOf, SchemasFor } from "../../shared/networking/protocol";
import { EventEmitter } from "../../shared/utils/EventEmitter";
import type { EntityDefinitions } from "../../shared/world/registry";
import type { WorldOptions } from "../../shared/world/world";
import { GameLoop, type GameLoopOptions } from "./GameLoop";
import { NetworkSystem, type NetworkSystemOptions } from "./networking/NetworkSystem";
import { World } from "./world/world";
type EngineEvents = {
    init: [];
    destroy: [];
};
export declare const MAX_INVITE_CODE_ATTEMPTS = 100;
export type EngineOptions<In extends readonly string[] = [], Out extends readonly string[] = [], InSchemas = {}, OutSchemas = {}, D extends EntityDefinitions = EntityDefinitions, C = never> = {
    readonly world: Pick<WorldOptions<D, C>, "entities" | "context">;
    readonly network?: NetworkSystemOptions<In, Out, InSchemas, OutSchemas>;
    readonly loop?: GameLoopOptions;
    readonly rooms?: {
        readonly maximum?: number;
    };
};
export type RoomOptions = {
    readonly maxPlayers?: number;
    readonly capacity?: number;
    readonly public?: boolean;
    readonly inviteCode?: string;
    readonly seed?: number;
};
type ContextOf<C, Self> = [C] extends [never] ? Self : C;
export declare class Engine<const In extends readonly string[] = [], const Out extends readonly string[] = [], const InSchemas extends SchemasFor<InSchemas, In> = {}, const OutSchemas extends SchemasFor<OutSchemas, Out> = {}, const D extends EntityDefinitions = EntityDefinitions, C = never> extends EventEmitter<EngineEvents> {
    readonly network: NetworkSystem<In, Out, InSchemas, OutSchemas, ContractOf<In, Out, InSchemas, OutSchemas>, this["Room"]>;
    readonly loop: GameLoop;
    readonly Room: World<D, ContextOf<C, this>, ContractOf<In, Out, InSchemas, OutSchemas>>;
    readonly rooms: Map<string, this["Room"]>;
    private readonly entities;
    private readonly maxRooms;
    private readonly context;
    constructor(options: EngineOptions<In, Out, InSchemas, OutSchemas, D, C>);
    init(): Promise<void>;
    createRoom({ maxPlayers, capacity, public: isPublic, inviteCode, seed }?: RoomOptions): this["Room"];
    occupancy(): Record<string, RoomOccupancy>;
    private occupancyOf;
    fullestRoom(...exclude: string[]): this["Room"] | undefined;
    getRoom(inviteCode: string): this["Room"] | undefined;
    destroyRoom(inviteCode: string): boolean;
    private generateInviteCode;
    destroy(): void;
}
export {};
//# sourceMappingURL=engine.d.ts.map