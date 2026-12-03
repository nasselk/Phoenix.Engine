import { BufferReader } from "@nasselk/binarypack";
import { type Contract, type ContractOf, type InboundEvent, type MessagePayload, type OutboundEvent, Protocol, type SchemasFor, type SendPayload } from "../../../shared/networking/protocol";
import { EventEmitter } from "../../../shared/utils/EventEmitter";
type NetworkEvents = {
    connection: [];
    disconnection: [code: number, reason: string, manual: boolean, retrying: boolean];
    reconnection: [];
    message: [event: string, data: BufferReader];
    stats: [stats: NetworkStats];
};
export type NetworkChannelStats = {
    bps: number;
    mps: number;
};
export type NetworkStats = {
    readonly in: NetworkChannelStats;
    readonly out: NetworkChannelStats;
    latency: number;
};
export type NetworkSystemOptions<In extends readonly string[], Out extends readonly string[], InSchemas, OutSchemas> = {
    readonly in?: {
        readonly events: In;
        readonly schema?: InSchemas;
    };
    readonly out?: {
        readonly events: Out;
        readonly schema?: OutSchemas;
    };
    readonly simulation?: {
        readonly latency?: number;
        readonly loss?: number;
    };
};
export declare enum NetworkState {
    CONNECTING = 0,
    OPEN = 1,
    CLOSING = 2,
    CLOSED = 3
}
export declare class NetworkSystem<const In extends readonly string[] = [], const Out extends readonly string[] = [], const InSchemas extends SchemasFor<InSchemas, In> = {}, const OutSchemas extends SchemasFor<OutSchemas, Out> = {}, C extends Contract = ContractOf<In, Out, InSchemas, OutSchemas>> extends EventEmitter<NetworkEvents> {
    readonly protocol: Protocol<C>;
    private readonly handlers;
    private socket?;
    private attempt;
    private baseURL?;
    private promise?;
    private reconnectTimeout?;
    private manuallyDisconnected;
    private reconnecting;
    private reconnectRetries;
    private connectRetriesLeft;
    private readonly simulation;
    private readonly statsTimer;
    private readonly state;
    readonly stats: NetworkStats;
    constructor(options?: NetworkSystemOptions<In, Out, InSchemas, OutSchemas>);
    connect(url: URL | string | readonly (URL | string)[], attempts?: number): Promise<WebSocket>;
    get url(): string | undefined;
    send<K extends OutboundEvent<C>>(event: K, ...[data]: SendPayload<C, K>): Promise<this>;
    disconnect(code?: number, reason?: string): Promise<this>;
    private setupWebSocket;
    private transmit;
    private handle;
    onMessage<K extends InboundEvent<C>>(event: K, callback: (data: MessagePayload<C, K>) => void): () => void;
    simulate<K extends InboundEvent<C>>(event: K, data: MessagePayload<C, K>): void;
    private onConnect;
    private onDisconnect;
    private retryDelay;
    private computeStats;
    private resetStats;
    destroy(): void;
    get readyState(): NetworkState;
    get buffered(): number;
    get latency(): number;
    set latency(latency: number);
    get loss(): number;
    set loss(loss: number);
}
export {};
//# sourceMappingURL=NetworkSystem.d.ts.map