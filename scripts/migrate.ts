import { fileURLToPath } from "node:url";
import { runMigrationCli } from "../src/infrastructure/db/migrate-cli";

const projectDirectory = fileURLToPath(new URL("..", import.meta.url));
process.exitCode = runMigrationCli({ projectDirectory });
