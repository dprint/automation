// Prepares a plugin's config schema to be uploaded to a release by setting its
// version and adding the overview of the plugin's page on dprint.dev (see
// `prepareSchemaForRelease`).
//
// Usage: deno run -A jsr:@dprint/automation/tasks/release-schema <schema.json> <version> [--overview <overview.md>] [--npm <package>]
//
// The overview defaults to the `overview.md` beside the schema, when there is
// one. This overwrites the schema file.

import { prepareSchemaForRelease } from "../schema.ts";

const cliArgs = getCliArgs();
const schema = JSON.parse(Deno.readTextFileSync(cliArgs.schemaPath));
prepareSchemaForRelease(schema, {
  version: cliArgs.version,
  overview: readOverview(),
  npmPackage: cliArgs.npmPackage,
});
Deno.writeTextFileSync(cliArgs.schemaPath, JSON.stringify(schema, undefined, 2) + "\n");

function readOverview() {
  if (cliArgs.overviewPath != null) {
    return Deno.readTextFileSync(cliArgs.overviewPath);
  }
  try {
    // the path of the directory of the schema, which is empty when it's in the current directory
    return Deno.readTextFileSync(cliArgs.schemaPath.replace(/[^/\\]*$/, "") + "overview.md");
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) {
      return undefined;
    }
    throw err;
  }
}

function getCliArgs() {
  // very basic arg parsing
  const paths: string[] = [];
  let overviewPath: string | undefined = undefined;
  let npmPackage: string | undefined = undefined;

  for (let i = 0; i < Deno.args.length; i++) {
    const arg = Deno.args[i]!;
    if (arg === "--overview" || arg === "--npm") {
      const value = Deno.args[++i];
      if (value == null) {
        throw new Error(`Expected a value after ${arg}.`);
      }
      if (arg === "--overview") {
        overviewPath = value;
      } else {
        npmPackage = value;
      }
    } else if (arg.startsWith("--")) {
      throw new Error(`Invalid argument: ${arg}`);
    } else {
      paths.push(arg);
    }
  }
  if (paths.length !== 2) {
    throw new Error("Usage: release-schema <schema.json> <version> [--overview <overview.md>] [--npm <package>]");
  }
  return {
    schemaPath: paths[0]!,
    version: paths[1]!,
    overviewPath,
    npmPackage,
  };
}
