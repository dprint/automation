# dprint automation

Common scripts used across repos.

## Creating a Process Plugin File

```
> deno add jsr:@dprint/automation jsr:@std/path
```

```ts
// create_process_plugin.ts
import { extractCargoVersion, processPlugin } from "@dprint/automation";
import * as path from "@std/path";

const pluginName = "your-plugin-name";

const currentDirPath = path.dirname(path.fromFileUrl(import.meta.url));
// only if using cargo... otherwise find another way to get the version
const cargoFilePath = path.join(currentDirPath, "../", "Cargo.toml");

const builder = new processPlugin.PluginFileBuilder({
  name: pluginName,
  version: await extractCargoVersion(cargoFilePath),
});

// then for each platform do something like:
const zipFileName = processPlugin.getStandardZipFileName(
  pluginName,
  "windows-x86_64",
);
await builder.addPlatform({
  platform: "windows-x86_64",
  zipFilePath: `path/to/${zipFileName}`,
  // this can be a relative url starting in dprint 0.53.1, but there was sadly a bug
  // in older versions that doesn't allow it (see https://github.com/dprint/dprint/pull/1114)
  zipUrl:
    `https://plugins.dprint.dev/your-org-or-user/your-repo-name/${builder.version}/asset/${zipFileName}`,
});

// write it to a file
await builder.writeToPath("plugin.json");
```

1. Build each plugin for each platform.
2. Zip the binaries into zip files.
3. Run this script:
   ```shell
   deno run --allow-read=. --allow-write=. create_process_plugin.ts
   ```
4. Upload the `plugin.json` file and all the zip files to the GitHub release.

### Platform-Independent Plugins

A plugin that runs the same way on every platform (ex. a script run by an interpreter that's already installed) can add a single entry for the `"any"` platform. dprint uses it when no other entry matches the current platform, including its fallbacks (ex. the x86_64 entry on aarch64). Provide a `command` to run something other than the executable with the plugin's name in the zip file (requires dprint 0.67 or later):

```ts
await builder.addPlatform({
  platform: "any",
  zipFilePath: "path/to/your-plugin-name.zip",
  zipUrl:
    `https://plugins.dprint.dev/your-org-or-user/your-repo-name/${builder.version}/asset/your-plugin-name.zip`,
  command: ["node", "./main.mjs"],
});
```

The command's arguments go before the ones dprint provides. Items that start with `./` are paths in the extracted zip file, which must exist and can't be outside of it. The executable is either one of those or a name that's looked up on the path. On Windows, that needs to be an `.exe` (ex. `node` works, but not `npx`, which is `npx.cmd`). The plugin is started in the directory of the extracted zip file rather than where dprint runs, so relative paths in the arguments are in the zip file (ex. `["node", "dist/main.mjs"]`).

## Publishing a Config Schema

A wasm plugin's config schema can have code examples that https://dprint.dev shows in the plugin's configuration documentation. Declare one with an `x-example` on a property, or on the definition named after the property:

```jsonc
"quoteStyle": {
  "$ref": "#/definitions/quoteStyle",
  "x-example": {
    // optional, the configuration besides the property
    "config": { "lineWidth": 40 },
    // optional, defaults to the --extension argument below, which is then
    // written here so dprint.dev knows the language to highlight
    "extension": "tsx",
    "input": [
      "const single = 'text';",
      "const double = \"text\";"
    ]
  }
}
```

Add it to your deno.json with `deno add jsr:@dprint/automation`. Then on CI, after building the plugin, run:

```shell
deno run -A @dprint/automation/tasks/publish-schema path/to/plugin.wasm path/to/schema.json --extension ts
```

This formats each example's input with each value of its property and adds the outputs to the schema as `"outputs": { "<value>": "<formatted text>" }`, where a value that isn't a string is in JSON (ex. `"true"`). Upload the schema to the release after it runs.

It fails when the plugin has a diagnostic for the default of any property in the schema (ex. a property the plugin doesn't know about) or when an example formats the same with every value of its property.

The schema can also group its properties into sections, which dprint.dev shows as headings with a table of contents. Declare them in order at the root of the schema:

```jsonc
"x-sections": [{
  "title": "Imports and exports",
  "description": "The sorting and line breaks of import and export declarations.",
  "properties": ["module.sortImportDeclarations", "importDeclaration.forceSingleLine"]
}]
```

A property that refers to another property's definition or whose last segment is another property's name (ex. `classExpression.memberSpacing` with `memberSpacing`) is shown under that property, so it isn't listed. When a schema has sections, the task fails unless every other property is in exactly one of them.

A property that overrides another property for one kind of node, and defaults to its value, declares which one with `x-overrides`:

```jsonc
"classDeclaration.bracePosition": {
  "$ref": "#/definitions/bracePosition",
  "x-overrides": "bracePosition"
}
```

dprint.dev shows an override under the property it overrides unless the override is listed in a section, which shows it on its own as well. When a schema uses `x-overrides`, the task also checks them against the plugin: it sets each property with a fixed set of values (a `oneOf`, an `enum`, or a boolean) to each of those values, then fails when that changes another property without an `x-overrides` of it, or doesn't change a property with one.

The schema can also have the code the [playground](https://dprint.dev/playground) starts with when the plugin is selected. It's best when the code isn't formatted, so the playground shows what formatting does:

```jsonc
"x-playground": {
  // optional, defaults to the --extension argument
  "extension": "ts",
  "input": [
    "const  value={a:1,b:2}",
    "function   run( ) { return value }"
  ]
}
```

The task fails when the code is over 20,000 characters, doesn't format, or is already formatted.

The schema can also say what https://plugins.dprint.dev lists about the plugin (ex. in the info.json that `dprint init` and https://dprint.dev use) and have the overview that https://dprint.dev shows on the plugin's page, in markdown:

```jsonc
"x-plugin": {
  "displayName": "typescript",
  "description": "TypeScript/JavaScript code formatter.",
  "keywords": ["typescript", "javascript"],
  "configKey": "typescript",
  // can leave out extensions and file names the plugin formats, but can't have others
  "fileExtensions": ["ts", "tsx", "js", "jsx"],
  "fileNames": [],
  "configExcludes": ["**/node_modules"],
  // optional, the configuration `dprint init` adds for the plugin
  "defaultConfig": { "associations": ["**/*.mts"] },
  // optional, configuration `dprint init` merges in when it finds files with these extensions
  "configItems": [{ "match": { "fileExtensions": ["sh"] }, "config": { "commands": [{ "command": "shfmt", "exts": ["sh"] }] } }]
},
"x-overview": "Formats TypeScript and JavaScript.\n\n## Install and Setup\n\n..."
```

Markdown is awkward to write in a JSON string, so it's easier to keep the overview in an `overview.md` beside the schema and add it when releasing. The release-schema task does that and sets the version in the schema's `$id` (ex. `https://plugins.dprint.dev/dprint/dprint-plugin-typescript/0.0.0/schema.json`):

```sh
deno run -A @dprint/automation/tasks/release-schema deployment/schema.json 0.97.0 --npm @dprint/typescript
```

The overview's npm specifier of the plugin (ex. `"npm:@dprint/typescript@x.x.x"`) gets the version, while those of other plugins keep their `x.x.x`, which dprint.dev replaces with their latest versions. Use `--overview <path>` for an overview somewhere else.

The task fails when the `x-plugin` has a property with the wrong type or an unknown property, its config key isn't the plugin's, or it has a file extension or name that the plugin doesn't format.
