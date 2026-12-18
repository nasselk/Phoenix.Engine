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
    /** Round-trip time to the server, in milliseconds, as the game measures it with its own events. Shown by EditorView. */
    latency: number;
};
/**
 * Everything the client may declare: the wire contract, and the transport alongside it.
 *
 * This is a plain object type, which is the point — the constructor checks an object literal
 * against it, so an unknown key is an ordinary excess property and `schema` is constrained to the
 * events sitting beside it. Nothing here has to be re-checked after the fact.
 */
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
    /** Bumped by every `connect` and `disconnect`, so a connect still closing the last socket knows it was overtaken. */
    private attempt;
    private baseURL?;
    private promise?;
    private reconnectTimeout?;
    private manuallyDisconnected;
    private reconnecting;
    private reconnectRetries;
    /** Tries the running `connect` has left: a socket that fails to open is its to retry, not the automatic reconnection's. */
    private connectRetriesLeft;
    private readonly simulation;
    private readonly statsTimer;
    private readonly state;
    readonly stats: NetworkStats;
    constructor(options?: NetworkSystemOptions<In, Out, InSchemas, OutSchemas>);
    /**
     * Connects to the server, closing any connection already open.
     *
     * @param url Base URL of the server, e.g. `http://localhost:3000`, or several to try in order (`rankServers`): the first that opens is kept. `ws(s)://` is derived from it.
     * @param attempts How many times to try each server before moving to the next, with the reconnection backoff between tries. A whole number, at least 1.
     *
     * @returns A promise that resolves to the WebSocket instance when the connection is established.
     */
    connect(url: URL | string | readonly (URL | string)[], attempts?: number): Promise<WebSocket>;
    /** Base URL of the server the last connect reached or is trying, as it was given (without a trailing slash). */
    get url(): string | undefined;
    /**
     * Sends an event to the server.
     *
     * @param event The event to send. Must be one of the names declared in `settings.out.events`.
     * @param data The payload. Encoded data when the event has an outbound schema, an optional buffer otherwise.
     */
    send<K extends OutboundEvent<C>>(event: K, ...[data]: SendPayload<C, K>): Promise<this>;
    /**
     * Disconnects from the WebSocket server.
     *
     * @param code The close code.
     * @param reason The close reason.
     *
     * @returns A promise that resolves when the disconnection is complete.
     */
    disconnect(code?: number, reason?: string): Promise<this>;
    private setupWebSocket;
    /** Send one framed message, counted, through the simulated loss and latency. */
    private transmit;
    private handle;
    /**
     * Registers the handler for an incoming event. One handler per event, since a raw reader can only
     * be read once: registering a second throws. Listen on the `message` event to watch all traffic.
     *
     * @param event The event to listen for. Must be one of the names declared in `settings.in.events`.
     * @param callback Receives the decoded data when the event has an inbound schema, the raw reader otherwise.
     * @returns A function that removes the handler, so another can be registered.
     */
    onMessage<K extends InboundEvent<C>>(event: K, callback: (data: MessagePayload<C, K>) => void): () => void;
    /**
     * Feeds a message into the local handler as if it had arrived from the server.
     *
     * @param event The event to simulate. Must be one of the names declared in `settings.in.events`.
     * @param data The payload, encoded with the *inbound* schema when the event has one.
     */
    simulate<K extends InboundEvent<C>>(event: K, data: MessagePayload<C, K>): void;
    private onConnect;
    private onDisconnect;
    /** Milliseconds to wait before retry number `retries` (from 0): doubling from RETRY_BASE up to RETRY_MAX, jittered, longer after a 1013 (server overloaded). */
    private retryDelay;
    private computeStats;
    private resetStats;
    destroy(): void;
    /**
     * Returns the current state of the WebSocket connection.
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/readyState
     */
    get readyState(): NetworkState;
    /**
     * Returns the number of bytes currently buffered in the WebSocket connection.
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/bufferedAmount
     */
    get buffered(): number;
    /**
     * Returns the simulated latency in milliseconds. The latency is applied as half on send and half on receive.
     */
    get latency(): number;
    /**
     * Sets the simulated latency in milliseconds. The latency is applied as half on send and half on receive.
     */
    set latency(latency: number);
    /**
     * Returns the simulated packet loss as a number in `[0, 1]`. Each message has that chance of being silently dropped.
     */
    get loss(): number;
    /**
     * Sets the simulated packet loss as a number in `[0, 1]`. Each message has that chance of being silently dropped.
     */
    set loss(loss: number);
}
export {};
//# sourceMappingURL=NetworkSystem.d.ts.map