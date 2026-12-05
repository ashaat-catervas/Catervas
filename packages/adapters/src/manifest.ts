import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ensureBridge } from "./bridges.js";
import { ContextRules, importContext, inspectContext } from "./context.js";
import { detectBinary } from "./detect.js";
import { NODE_COMMAND, type HarnessAdapter, type MaterializeContext } from "./types.js";

/**
 * A description of a harness, enough for Catervas to find it, give it a separate
 * profile and talk to it. A harness that speaks ACP needs no code, only one of
 * these. Manifests are written by whoever adds support for a harness; they are
 * the one place paths are written down, so that users never have to.
 *
 * Text values may use {{profile}} (the agent's own home folder),
 * {{workspace}} (the folder it works in) and {{bin}} (where the harness was
 * found on this machine).
 */
export const HarnessManifest = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  displayName: z.string(),
  /** Program names to look for. */
  binaries: z.array(z.string()).min(1),
  versionArgs: z.array(z.string()).default(["--version"]),
  protocol: z.literal("acp").default("acp"),
  launch: z.discriminatedUnion("kind", [
    /** The harness speaks ACP itself when started with these arguments. */
    z.object({ kind: z.literal("binary"), args: z.array(z.string()).default([]) }),
    /** A helper package speaks ACP on the harness's behalf. */
    z.object({
      kind: z.literal("bridge"),
      package: z.string(),
      version: z.string(),
      args: z.array(z.string()).default([]),
    }),
  ]),
  /** Variables that move the harness's config and state into the agent's profile. */
  env: z.record(z.string(), z.string()).default({}),
  /** Folders to create inside the profile before the harness starts. */
  directories: z.array(z.string()).default([]),
  /** Where the harness looks for skills, inside the agent's profile. */
  skillsDir: z.string().optional(),
  /** The harness's own instructions and settings files, which the dashboard offers for editing. */
  files: z
    .array(
      z.object({
        path: z.string(),
        label: z.string(),
        description: z.string(),
        format: z.enum(["text", "json", "toml", "yaml"]).default("text"),
        /** For a JSON file, the settings shown as controls. See FormField. */
        form: z
          .array(
            z.object({
              key: z.string().min(1),
              label: z.string(),
              hint: z.string().optional(),
              kind: z.enum(["toggle", "choice", "text", "pairs"]),
              choices: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
            }),
          )
          .optional(),
        /**
         * For a JSON file: settings Catervas writes into it at every start,
         * each only when the file does not have that key yet. A value the
         * person chose, or one copied from their own setup, is never changed.
         */
        defaults: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .default([]),
  /** The folder where the harness reads every Markdown file as more instructions. See HarnessAdapter.extraFilesDir. */
  extraFilesDir: z.string().optional(),
  /** The variable through which the harness accepts a key, for those who use one. */
  keyEnv: z.string().optional(),
  /** Other variables for other kinds of key, told apart by how the key begins. */
  keyEnvFor: z.array(z.object({ prefix: z.string(), env: z.string() })).default([]),
  /** A sentence telling a person where to get a key for this harness. */
  keyHelp: z.string().optional(),
  /** The harness's own option that decides whether it asks before acting, and the choice that makes it ask. */
  askMode: z
    .object({
      option: z.string(),
      value: z.string(),
      /** The choices in which the harness acts without asking anyone. */
      neverAsks: z.array(z.string()).optional(),
    })
    .optional(),
  /** The effort levels a job's run can be given. See HarnessAdapter.effort. */
  effort: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  /** How the harness is told that it runs under Catervas. See HarnessAdapter.briefing. */
  briefing: z.enum(["session", "instructions"]).default("instructions"),
  /** The harness reaches connectors over the network although it does not say so. See HarnessAdapter.httpMcp. */
  httpMcp: z.boolean().optional(),
  /** What a container needs to run this harness. {{version}} is the version found on this machine. */
  docker: z.object({ install: z.array(z.string()), bin: z.string() }).optional(),
  /** Where the user's own setup of this harness lives, for bringing it into a new agent. */
  context: ContextRules.optional(),
  unsupported: z.string().optional(),
  /**
   * How to install the harness on this machine when it is not found: one fixed
   * shell command, as the harness's makers publish it, and the page that
   * explains it. The dashboard offers it with a button and runs nothing else.
   */
  install: z.object({ command: z.string(), docs: z.string().url() }).optional(),
});
export type HarnessManifest = z.infer<typeof HarnessManifest>;
export type HarnessManifestInput = z.input<typeof HarnessManifest>;

/** Fill in a template with places as this machine sees them. Used for making folders. */
function expandHere(template: string, ctx: MaterializeContext): string {
  return template
    .replaceAll("{{profile}}", ctx.paths.home)
    .replaceAll("{{workspace}}", ctx.paths.workspace)
    .replaceAll("{{bin}}", ctx.detected.path);
}

/** Fill in a template with places as the harness will see them. Used for what it is told. */
function expand(template: string, ctx: MaterializeContext): string {
  const target = ctx.target ?? {
    home: ctx.paths.home,
    workspace: ctx.paths.workspace,
    bin: ctx.detected.path,
  };
  return template
    .replaceAll("{{profile}}", target.home)
    .replaceAll("{{workspace}}", target.workspace)
    .replaceAll("{{bin}}", target.bin);
}

/**
 * Add each default the settings file does not have yet. A file that is not a
 * JSON object is left as it is: the harness will report it, and guessing at a
 * fix could lose what the person wrote.
 */
function fillDefaults(file: string, defaults: Record<string, unknown>): void {
  let settings: Record<string, unknown> = {};
  if (fs.existsSync(file)) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return;
      settings = parsed as Record<string, unknown>;
    } catch {
      return;
    }
  }
  const missing = Object.keys(defaults).filter((key) => !(key in settings));
  if (missing.length === 0) return;
  for (const key of missing) settings[key] = defaults[key];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
}

export function manifestAdapter(input: HarnessManifestInput): HarnessAdapter {
  const manifest = HarnessManifest.parse(input);
  return {
    id: manifest.id,
    displayName: manifest.displayName,
    protocol: manifest.protocol,
    unsupported: manifest.unsupported,
    install: manifest.install,
    keyEnv: manifest.keyEnv,
    keyEnvFor: manifest.keyEnvFor,
    keyHelp: manifest.keyHelp,
    askMode: manifest.askMode,
    effort: manifest.effort,
    briefing: manifest.briefing,
    ...(manifest.httpMcp && { httpMcp: true }),
    detect: (host) => detectBinary(manifest.binaries, manifest.versionArgs, host),
    profileEnv: (paths, detected) =>
      Object.fromEntries(
        Object.entries(manifest.env).map(([name, value]) => [
          name,
          value
            .replaceAll("{{profile}}", paths.home)
            .replaceAll("{{workspace}}", paths.workspace)
            .replaceAll("{{bin}}", detected.path),
        ]),
      ),
    ...(manifest.docker !== undefined && {
      docker: {
        install: (version) =>
          manifest.docker!.install.map((command) =>
            command.replaceAll("{{version}}", version ?? "latest"),
          ),
        bin: manifest.docker.bin,
      },
    }),
    ...(manifest.files.length > 0 && {
      files: (paths) =>
        manifest.files.map((file) => ({
          id: file.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          label: file.label,
          description: file.description,
          path: file.path.replaceAll("{{profile}}", paths.home),
          format: file.format,
          ...(file.form && file.format === "json" && { form: file.form }),
        })),
    }),
    ...(manifest.extraFilesDir !== undefined && {
      extraFilesDir: (paths) => manifest.extraFilesDir!.replaceAll("{{profile}}", paths.home),
    }),
    ...(manifest.skillsDir !== undefined && {
      skillsDir: (paths) => manifest.skillsDir!.replaceAll("{{profile}}", paths.home),
    }),
    ...(manifest.context !== undefined && {
      context: {
        inspect: (host) => inspectContext(manifest.context!, host),
        import: (host, paths) => importContext(manifest.context!, host, paths),
      },
    }),
    async materialize(ctx) {
      for (const dir of manifest.directories) {
        fs.mkdirSync(expandHere(dir, ctx), { recursive: true });
      }
      for (const file of manifest.files) {
        if (file.format === "json" && file.defaults) fillDefaults(expandHere(file.path, ctx), file.defaults);
      }
      const env = Object.fromEntries(
        Object.entries(manifest.env).map(([name, value]) => [name, expand(value, ctx)]),
      );
      const args = manifest.launch.args.map((arg) => expand(arg, ctx));
      if (manifest.launch.kind === "binary") {
        return {
          command: ctx.target?.bin ?? ctx.detected.path,
          args,
          env,
          cwd: ctx.paths.workspace,
        };
      }
      const entry = await ensureBridge(ctx.catervasHome, manifest.launch);
      return {
        command: NODE_COMMAND,
        args: [entry, ...args],
        env,
        cwd: ctx.paths.workspace,
        // The helper lives in Catervas's folder on this machine.
        mounts: [path.join(ctx.catervasHome, "bridges")],
      };
    },
  };
}

/** Read every manifest file in a folder. A file that cannot be read is skipped, with a reason. */
export function loadManifests(dir: string): { adapters: HarnessAdapter[]; problems: string[] } {
  const adapters: HarnessAdapter[] = [];
  const problems: string[] = [];
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir).filter((file) => file.endsWith(".json"));
  } catch {
    return { adapters, problems };
  }
  for (const file of files) {
    try {
      adapters.push(manifestAdapter(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"))));
    } catch (error) {
      problems.push(`${file}: ${(error as Error).message}`);
    }
  }
  return { adapters, problems };
}
