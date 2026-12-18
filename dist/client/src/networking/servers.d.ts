import countries from "./countries.json";
/** A country by its ISO 3166-1 alpha-2 code, as Cloudflare reports it. */
export type CountryCode = keyof typeof countries;
export type Server = {
    id: string;
    name: string;
    url: string;
    countryCode?: CountryCode;
};
/** Every server, by game mode and then region, as in shared/servers.json. */
export type Servers = {
    [mode: string]: {
        [region: string]: Server[];
    };
};
/** Every server of every mode and region, in one list. */
export declare function listServers(servers: Servers): Server[];
/**
 * The player's country, from Cloudflare's trace: the page's own when it is served by Cloudflare,
 * cloudflare.com's otherwise. Undefined when it cannot be told.
 */
export declare function getCountryCode(cloudflareHosted?: boolean): Promise<CountryCode | undefined>;
/**
 * Every server, nearest the player's country first: those in that country, then the others by distance, then those
 * with no country. Servers as near as each other keep their order. In their own order when the player's country is unknown.
 */
export declare function rankServers(servers: readonly Server[], country?: CountryCode): Server[];
/**
 * `rankServers`, then the servers at its head that share one country, the nearest to the player, are all pinged at once
 * (`GET /ping`) and the first to answer goes first, the others keeping their place: two servers in one country, one on each
 * coast, each get the players nearest it. The pings still out are cancelled. Pings only when the player's country is
 * known and the nearest country has two servers or more; the order stays as ranked when none answers in `timeout`.
 */
export declare function rankServersByLatency(servers: readonly Server[], country?: CountryCode, timeout?: number): Promise<Server[]>;
/** The server whose country is nearest the player's; the first one when either is unknown. */
export declare function closestServer(servers: readonly Server[], country?: CountryCode): Server | undefined;
/**
 * The server with a room under that invite code, asking every server at once: the first to say it has
 * it is the answer, without waiting for the rest. Undefined once every server said it has not.
 */
export declare function findRoomServer(servers: readonly Server[], code: string): Promise<Server | undefined>;
//# sourceMappingURL=servers.d.ts.map