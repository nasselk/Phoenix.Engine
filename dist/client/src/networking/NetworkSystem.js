import { BufferReader } from "@nasselk/binarypack";
import { MessageHandlers } from "../../../shared/networking/handlers";
import { Protocol, SOCKET_ROUTE } from "../../../shared/networking/protocol";
import { EventEmitter } from "../../../shared/utils/EventEmitter";
import { error, log, warn } from "../../../shared/utils/logger";
import { Interval, Timeout } from "../../../shared/utils/timers/timer";
import { wait } from "../../../shared/utils/timers/wait";
const RETRYABLE = new Set([1001, 1006, 1011, 1012, 1013]);
const RETRY_BASE = 500;
const RETRY_MAX = 15000;
const MAX_RETRIES = 10;
export var NetworkState;
(function (NetworkState) {
    NetworkState[NetworkState["CONNECTING"] = 0] = "CONNECTING";
    NetworkState[NetworkState["OPEN"] = 1] = "OPEN";
    NetworkState[NetworkState["CLOSING"] = 2] = "CLOSING";
    NetworkState[NetworkState["CLOSED"] = 3] = "CLOSED";
})(NetworkState || (NetworkState = {}));
export class NetworkSystem extends EventEmitter {
    constructor(options) {
        super();
        this.attempt = 0;
        this.reconnectRetries = 0;
        this.connectRetriesLeft = 0;
        this.protocol = new Protocol(options);
        this.handlers = new MessageHandlers(this.protocol.in);
        this.manuallyDisconnected = false;
        this.reconnecting = false;
        this.simulation = {
            latency: options?.simulation?.latency ?? 0,
            loss: options?.simulation?.loss ?? 0,
        };
        this.stats = {
            in: { bps: 0, mps: 0 },
            out: { bps: 0, mps: 0 },
            latency: 0,
        };
        this.state = {
            in: { bytes: 0, messages: 0 },
            out: { bytes: 0, messages: 0 },
            since: 0,
        };
        this.statsTimer = new Interval(() => this.computeStats(), 1000, false);
        this.statsTimer.pause();
    }
    async connect(url, attempts = 1) {
        if (!Number.isInteger(attempts) || attempts < 1) {
            throw new RangeError(`Connection attempts must be a whole number of at least 1, got ${attempts}`);
        }
        const baseURLs = (Array.isArray(url) ? url : [url]).map((each) => (each instanceof URL ? each.toString() : each).replace(/\/+$/, ""));
        if (baseURLs.length === 0) {
            throw new RangeError("Connect needs at least one server URL");
        }
        const attempt = this.attempt + 1;
        const reconnecting = this.reconnecting;
        await this.disconnect();
        if (attempt !== this.attempt) {
            throw new Error("Connection superseded by a later connect or disconnect");
        }
        this.reconnecting = reconnecting;
        const tries = baseURLs.length * attempts;
        for (let tried = 0;; tried++) {
            const baseURL = (this.baseURL = baseURLs[Math.floor(tried / attempts)]);
            const retry = tried % attempts;
            this.connectRetriesLeft = tries - 1 - tried;
            try {
                return await this.setupWebSocket(baseURL.replace(/^http/, "ws") + SOCKET_ROUTE);
            }
            catch (err) {
                if (attempt !== this.attempt) {
                    throw new Error("Connection superseded by a later connect or disconnect");
                }
                if (tried + 1 >= tries) {
                    throw err;
                }
                const reason = err instanceof Error ? err.message : err;
                if (retry + 1 < attempts) {
                    const delay = this.retryDelay(retry);
                    warn("Network", `Connection to ${baseURL} failed, attempt ${retry + 2} of ${attempts} in ${Math.round(delay)} ms`, reason);
                    await wait(delay);
                    if (attempt !== this.attempt) {
                        throw new Error("Connection superseded by a later connect or disconnect");
                    }
                }
                else {
                    warn("Network", `Connection to ${baseURL} failed, trying ${baseURLs[Math.floor(tried / attempts) + 1]}`, reason);
                }
            }
        }
    }
    get url() {
        return this.baseURL;
    }
    async send(event, ...[data]) {
        if (this.readyState === NetworkState.CONNECTING) {
            await this.promise;
        }
        if (this.readyState !== NetworkState.OPEN) {
            throw new Error("Cannot send message when socket is not open");
        }
        await this.transmit(this.protocol.encode(event, data));
        return this;
    }
    async disconnect(code, reason) {
        this.attempt++;
        this.reconnecting = false;
        this.reconnectTimeout?.clear();
        this.reconnectTimeout = undefined;
        return new Promise((resolve) => {
            if (this.readyState === NetworkState.CONNECTING || this.readyState === NetworkState.OPEN) {
                this.socket?.addEventListener("close", () => {
                    resolve(this);
                }, { once: true });
                this.manuallyDisconnected = true;
                this.socket?.close(code, reason);
            }
            else {
                resolve(this);
            }
        });
    }
    setupWebSocket(url) {
        const socket = (this.socket = new WebSocket(url));
        socket.binaryType = "arraybuffer";
        let opened = false;
        this.promise = new Promise((resolve, reject) => {
            socket.addEventListener("open", () => {
                opened = true;
                resolve(socket);
                this.onConnect();
            });
            socket.addEventListener("message", async (message) => {
                if (socket === this.socket) {
                    await this.handle(message.data);
                }
            });
            socket.addEventListener("close", (event) => {
                if (!opened) {
                    reject(new Error(`WebSocket closed before opening (code ${event.code}${event.reason ? `: ${event.reason}` : ""})`));
                }
                const retriedByConnect = !opened && !this.manuallyDisconnected && this.connectRetriesLeft > 0;
                if (socket === this.socket && !retriedByConnect) {
                    this.onDisconnect(event.code, event.reason);
                }
            });
        });
        return this.promise;
    }
    async transmit(buffer) {
        this.state.out.bytes += buffer.byteLength;
        this.state.out.messages++;
        if (this.simulation.loss > 0 && Math.random() <= this.simulation.loss) {
            return;
        }
        if (this.simulation.latency > 0) {
            await wait(this.simulation.latency / 2);
        }
        if (this.readyState === NetworkState.OPEN) {
            this.socket?.send(buffer);
        }
    }
    async handle(data) {
        this.state.in.bytes += data.byteLength;
        this.state.in.messages++;
        if (this.simulation.loss > 0 && Math.random() <= this.simulation.loss) {
            return this;
        }
        if (this.simulation.latency > 0) {
            await wait(this.simulation.latency / 2);
        }
        const reader = new BufferReader(data);
        if (reader.byteLength === 0) {
            return this;
        }
        const code = reader.readUint8();
        const event = this.protocol.in.name(code);
        if (event === undefined) {
            error("Network", `Received an unknown event code ${code}`);
            return this;
        }
        try {
            const callback = this.handlers.get(code);
            if (callback) {
                callback(this.protocol.decode(event, reader));
            }
            this.emit("message", event, reader);
        }
        catch (err) {
            error("Network", `Failed to handle "${event}":`, err instanceof Error ? err.message : err);
        }
        return this;
    }
    onMessage(event, callback) {
        return this.handlers.add(event, callback);
    }
    simulate(event, data) {
        this.handle(this.protocol.encode(event, data, true));
    }
    onConnect() {
        log("Network", "Connected to", this.baseURL + SOCKET_ROUTE);
        this.resetStats();
        this.statsTimer.resume();
        this.reconnectRetries = 0;
        this.emit("connection");
        if (this.reconnecting) {
            this.reconnecting = false;
            this.emit("reconnection");
        }
    }
    onDisconnect(code, reason) {
        this.reconnectTimeout?.clear();
        this.statsTimer.pause();
        const retrying = !this.manuallyDisconnected && this.baseURL !== undefined && RETRYABLE.has(code) && this.reconnectRetries < MAX_RETRIES;
        this.emit("disconnection", code, reason, this.manuallyDisconnected, retrying);
        if (retrying && this.baseURL !== undefined) {
            const baseURL = this.baseURL;
            const delay = this.retryDelay(this.reconnectRetries, code);
            this.reconnectRetries++;
            warn("Network", `Connection closed (${code}), retry ${this.reconnectRetries} in ${Math.round(delay)} ms`, reason);
            this.reconnectTimeout = new Timeout(() => {
                this.reconnecting = true;
                this.connect(baseURL).catch((err) => {
                    warn("Network", "Reconnection failed:", err instanceof Error ? err.message : err);
                });
            }, delay);
        }
        else {
            if (!this.manuallyDisconnected && this.reconnectRetries >= MAX_RETRIES) {
                warn("Network", `Giving up after ${MAX_RETRIES} retries`);
            }
            this.reconnectRetries = 0;
            log("Network", "Disconnected from server with code", code, reason);
        }
        this.manuallyDisconnected = false;
    }
    retryDelay(retries, code) {
        const floor = code === 1013 ? 4 * RETRY_BASE : RETRY_BASE;
        return Math.min(floor * 2 ** retries, RETRY_MAX) * (0.5 + Math.random() * 0.5);
    }
    computeStats() {
        const state = this.state;
        const stats = this.stats;
        const now = performance.now();
        const elapsed = now - state.since;
        const perSecond = elapsed > 0 ? 1000 / elapsed : 0;
        stats.in.bps = state.in.bytes * perSecond;
        stats.in.mps = state.in.messages * perSecond;
        stats.out.bps = state.out.bytes * perSecond;
        stats.out.mps = state.out.messages * perSecond;
        this.resetStats(now);
        this.emit("stats", stats);
    }
    resetStats(now = performance.now()) {
        const state = this.state;
        state.in.bytes = 0;
        state.in.messages = 0;
        state.out.bytes = 0;
        state.out.messages = 0;
        state.since = now;
    }
    destroy() {
        this.statsTimer.clear();
        this.disconnect();
        this.reconnectTimeout?.clear();
        this.removeAllListeners();
    }
    get readyState() {
        return this.socket?.readyState ?? NetworkState.CLOSED;
    }
    get buffered() {
        return this.socket?.bufferedAmount ?? 0;
    }
    get latency() {
        return this.simulation.latency;
    }
    set latency(latency) {
        if (latency < 0) {
            throw new Error("Latency must be a non-negative number");
        }
        this.simulation.latency = latency;
    }
    get loss() {
        return this.simulation.loss;
    }
    set loss(loss) {
        if (loss < 0 || loss > 1) {
            throw new Error("Loss must be a number in [0, 1]");
        }
        this.simulation.loss = loss;
    }
}
//# sourceMappingURL=NetworkSystem.js.map