#!/usr/bin/env bun
import { deploy } from "./deploy";
import { dev, parseDevOptions } from "./dev";
import { initServer } from "./init-server";
import { setup } from "./setup";

const HELP = `phoenix: develop and deploy a Phoenix Engine game. Run it from the game's root folder.

  phoenix setup                server/env/.env and each service's env/.env from their templates (kept if they exist),
                               server/ssl, and .keys/ for deploying
  phoenix dev                  game server (watched) and client together; either stopping stops both; the services in
                               package.json's phoenix.services run beside them
      --port <n>               the game server's port, and the client pointed at it
      --client-port <n>        Vite's port, beside any other dev server of the game
      --no-open                leave the browser closed
  phoenix deploy               bump the version, tag it, move the deploy branch, restart its servers and services
  phoenix init-server <host>   prepare a fresh Ubuntu server from scripts/servers.json for deploys
  phoenix init-server          list the hosts in scripts/servers.json
`;

const [command, ...args] = process.argv.slice(2);

try {
	switch (command) {
		case "setup":
			setup();
			break;
		case "dev":
			process.exitCode = await dev(parseDevOptions(args));
			break;
		case "deploy":
			await deploy();
			break;
		case "init-server":
			await initServer(args[0]);
			break;
		case undefined:
		case "help":
		case "--help":
		case "-h":
			console.log(HELP);
			break;
		default:
			console.error(`Unknown command: ${command}\n\n${HELP}`);
			process.exitCode = 1;
	}
} catch (err) {
	console.error(err instanceof Error ? err.message : err);
	process.exitCode = 1;
}
