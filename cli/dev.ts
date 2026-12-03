import fs from "node:fs";
import path from "node:path";

export type DevOptions = {
	/** The game server's port; its default (the game's PORT, else 3000 in development) when left out. */
	port?: number;
	/** Vite's port, held strictly; Vite's default when left out. */
	clientPort?: number;
	/** Whether Vite opens the game in the browser. */
	open: boolean;
};

const SERVER_ENTRY = "server/src/index.ts";
const SERVER_ENV = "server/env/.env";
const CLIENT_DIR = "client";

function port(value: string | undefined, flag: string): number {
	const parsed = Number(value);

	if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
		throw new Error(`${flag} needs a port number, got ${value ?? "nothing"}`);
	}

	return parsed;
}

/** `--port <n>`, `--client-port <n>` and `--no-open`, in any order. */
export function parseDevOptions(args: readonly string[]): DevOptions {
	const options: DevOptions = { open: true };

	for (let i = 0; i < args.length; i++) {
		const arg = args[i];

		if (arg === "--port") {
			options.port = port(args[++i], arg);
		} else if (arg === "--client-port") {
			options.clientPort = port(args[++i], arg);
		} else if (arg === "--no-open") {
			options.open = false;
		} else {
			throw new Error(`Unknown option for phoenix dev: ${arg}`);
		}
	}

	return options;
}

/**
 * The game server and the client's Vite server together, from the game's root: the server under Bun's --watch,
 * run from the root so that changes in shared/ reload it too. Either stopping stops both.
 * With a client port, the client runs beside any other dev server of the game (another checkout's, or the player's own).
 */
export async function dev(options: DevOptions, root: string = process.cwd()): Promise<number> {
	for (const required of [SERVER_ENTRY, CLIENT_DIR]) {
		if (!fs.existsSync(path.join(root, required))) {
			throw new Error(`No ${required} in ${root}: run phoenix from the game's root folder.`);
		}
	}

	if (!fs.existsSync(path.join(root, SERVER_ENV))) {
		throw new Error(`No ${SERVER_ENV}: run phoenix setup first.`);
	}

	const serverEnv = { ...process.env, ...(options.port === undefined ? {} : { PORT: String(options.port) }) };
	const clientEnv = {
		...process.env,
		...(options.open ? {} : { BROWSER: "none" }),
		...(options.port === undefined ? {} : { VITE_SERVER_URL: `http://localhost:${options.port}` }),
	};
	const clientArgs = options.clientPort === undefined ? [] : ["--port", String(options.clientPort), "--strictPort", "--bypass-lock"];

	const client = Bun.spawn(["bun", "--bun", "vite", ...clientArgs], { cwd: path.join(root, CLIENT_DIR), env: clientEnv, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
	const server = Bun.spawn(["bun", "run", "--watch", `--env-file=${SERVER_ENV}`, SERVER_ENTRY], { cwd: root, env: serverEnv, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
	const children = [client, server];

	const stop = (signal?: NodeJS.Signals) => {
		for (const child of children) {
			try {
				child.kill(signal);
			} catch {}
		}
	};

	for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
		process.on(signal, () => {
			stop(signal);
			process.exit(0);
		});
	}

	const code = await Promise.race(children.map((child) => child.exited));

	stop();

	return code;
}
