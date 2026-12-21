import fs from "node:fs";
import path from "node:path";

export type Environment = Record<string, string | number>;
export type EnvironmentSource = string | Environment;

export type SSL = { key: string; cert: string };

export type Instance = {
	name: string;
	port?: number;
	version?: string;
	env?: EnvironmentSource;
	ssl?: SSL;
	cpuShares?: number;
	memory?: string;
};

export type Server = {
	name?: string;
	user: string;
	host: string;
	key?: string;
	version?: string;
	env?: EnvironmentSource;
	ssl?: SSL;
	instances: Instance[];
};

/** A service the game runs beside its game servers (an account service, an API): one container on its own host, pulled from `ghcr.io/<repo>-<id>:<branch>`. */
export type Service = {
	/** The container's name on its host; the service's id when left out. */
	name?: string;
	user: string;
	host: string;
	key?: string;
	/** Its port, opened in the host's firewall; `PORT` in its env when left out. */
	port?: number;
	/** Its own settings, never the game servers'. */
	env?: EnvironmentSource;
	ssl?: SSL;
	memory?: string;
};

export type Target = {
	env?: EnvironmentSource;
	servers: Server[];
	/** The services this branch runs, by id: the folder they live in and the image's suffix. */
	services?: Record<string, Service>;
	/** Shell commands run from the game's root once the branch has moved (an upload to a portal), told `DEPLOY_VERSION`, `DEPLOY_RELEASE` and `DEPLOY_BRANCH`; a failure never stops the servers going out. */
	after?: string[];
};

export type DeployConfig = {
	key: string;
	env?: EnvironmentSource;
	ssl?: SSL;
	/** Files and folders that are the protocol whatever changes in them, on top of `PROTOCOL_FILES`. */
	protocol?: string[];
	/** The Cloudflare Worker building the client, whose check the deploy waits for; the `name` in `client/wrangler.jsonc` when left out. */
	site?: string;
	targets?: Record<string, Target>;
};

/** Where a game keeps its servers, from its root: paths inside are relative to this file's folder. */
export const SERVERS_PATH = "scripts/servers.json";

/** The port the game server listens on without a PORT, as in the template's server/src/config.ts. */
export const DEFAULT_PORT = 443;

export const SSH_OPTIONS = ["-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=10", "-o", "PasswordAuthentication=no", "-o", "BatchMode=yes", "-o", "ServerAliveInterval=5", "-o", "ServerAliveCountMax=3"];

/** The game's servers.json, read from the folder the command runs in, and the folder its paths are relative to. */
export function loadServers(root: string = process.cwd()): { config: DeployConfig; dir: string } {
	const file = path.resolve(root, SERVERS_PATH);

	if (!fs.existsSync(file)) {
		throw new Error(`No ${SERVERS_PATH} in ${root}: run phoenix from the game's root folder.`);
	}

	return { config: JSON.parse(fs.readFileSync(file, "utf-8")), dir: path.dirname(file) };
}

/** An env file (a path from `dir`) or an object, as the settings a container gets. */
export function readEnvironment(source: EnvironmentSource | undefined, dir: string): Environment {
	if (!source) return {};
	if (typeof source !== "string") return source;

	const filePath = path.resolve(dir, source);
	if (!fs.existsSync(filePath)) {
		console.warn(`Warning: Env file not found at ${filePath}`);
		return {};
	}

	const env: Environment = { NODE_ENV: "production" };

	for (const line of fs.readFileSync(filePath, "utf-8").split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
		const eq = trimmed.indexOf("=");
		const key = trimmed.slice(0, eq).trim();
		let value = trimmed.slice(eq + 1).trim();

		if (value[0] === '"' || value[0] === "'") {
			// Quoted value: take everything up to the matching closing quote,
			// dropping any inline comment that follows it.
			const quote = value[0];
			const end = value.indexOf(quote, 1);
			value = end === -1 ? value.slice(1) : value.slice(1, end);
		} else {
			// Unquoted value: a `#` preceded by whitespace begins an inline comment
			// (e.g. `SANDBOX=true # ...` must yield "true", not "true # ...").
			const comment = value.search(/\s#/);
			if (comment !== -1) value = value.slice(0, comment);
			value = value.trim();
		}

		env[key] = value;
	}

	return env;
}

/** The port a service listens on: its entry's `port`, else `PORT` in its env. */
export function servicePort(id: string, service: Service, dir: string): number {
	const port = service.port ?? Number(readEnvironment(service.env, dir).PORT);

	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error(`The service ${id} in ${SERVERS_PATH} has no port: give it one, or PORT in its env.`);
	}

	return port;
}

/** A path ssh and scp accept on every platform. */
export function sshPath(filePath: string): string {
	return filePath.replace(/\\/g, "/");
}
