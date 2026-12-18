import countries from "./countries.json";
export type CountryCode = keyof typeof countries;
export type Server = {
    id: string;
    name: string;
    url: string;
    countryCode?: CountryCode;
};
export type Servers = {
    [mode: string]: {
        [region: string]: Server[];
    };
};
export declare function listServers(servers: Servers): Server[];
export declare function getCountryCode(cloudflareHosted?: boolean): Promise<CountryCode | undefined>;
export declare function rankServers(servers: readonly Server[], country?: CountryCode): Server[];
export declare function pingServer(server: Server, tries?: number, timeout?: number): Promise<number>;
export declare function rankServersByLatency(servers: readonly Server[], country?: CountryCode): Promise<Server[]>;
export declare function closestServer(servers: readonly Server[], country?: CountryCode): Server | undefined;
export declare function findRoomServer(servers: readonly Server[], code: string): Promise<Server | undefined>;
//# sourceMappingURL=servers.d.ts.map