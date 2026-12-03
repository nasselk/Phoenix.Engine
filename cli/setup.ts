import fs from "node:fs";
import path from "node:path";

const ENV_TEMPLATE = "server/env/.env.template";
const ENV_FILE = "server/env/.env";
const SSL_DIR = "server/ssl";

/**
 * Prepare a fresh checkout of a game: server/env/.env from its .env.template, unless one is already there, and the
 * server/ssl folder for TLS certificates. Safe to run again.
 */
export function setup(root: string = process.cwd()): void {
	const template = path.join(root, ENV_TEMPLATE);
	const env = path.join(root, ENV_FILE);

	if (!fs.existsSync(template)) {
		throw new Error(`No ${ENV_TEMPLATE} in ${root}: run phoenix from the game's root folder.`);
	}

	if (fs.existsSync(env)) {
		console.log(`Kept ${ENV_FILE}, which already exists.`);
	} else {
		fs.copyFileSync(template, env);
		console.log(`Created ${ENV_FILE} from ${ENV_TEMPLATE}: edit it for this machine.`);
	}

	fs.mkdirSync(path.join(root, SSL_DIR), { recursive: true });
}
