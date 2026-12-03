import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { AgentView } from "@catervas/daemon";
import { holdsFrom } from "./CloudSkills";
import { Panel } from "./Dashboard";
import { store } from "./store";
import { Button, FIELD } from "./ui";

/** What the person filled in to add a connector of their own to an agent in the cloud. */
export interface OwnConnectorForm {
  name: string;
  /**
   * A service on the internet; a program whose key Catervas keeps outside the agent's computer, for the service it
   * calls; or a program whose settings are kept inside the agent's computer.
   */
  kind: "web" | "program" | "inside";
  /** For a service on the internet: its MCP address, and how it is reached: a browser sign-in, a key, or nothing. */
  url: string;
  access: "browser" | "key" | "none";
  /** The key of a service that takes one, or of a program whose key is kept outside. */
  key: string;
  /** The header a service reads its key from. Left empty, the key is sent as a bearer token. */
  keyHeader: string;
  /** For a program: the command, its words after the command. */
  command: string;
  args: string;
  /** For a program whose key is kept outside: the setting it reads its key from, and the address it calls. */
  keyEnv: string;
  service: string;
  /** For a program inside the agent's computer: its settings. */
  settings: { name: string; value: string }[];
}

export const EMPTY_OWN_CONNECTOR: OwnConnectorForm = {
  name: "",
  kind: "web",
  url: "",
  access: "browser",
  key: "",
  keyHeader: "",
  command: "",
  args: "",
  keyEnv: "",
  service: "",
  settings: [],
};

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SETTING = /^[A-Z_][A-Z0-9_]{0,63}$/;
const HEADER = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * The connector the cloud host is sent for what the person filled in, or the first thing still to fix, in words.
 * The host checks again; this only saves the person a refusal for a mistake the screen can see.
 */
export function ownConnectorBody(form: OwnConnectorForm): { body: Record<string, unknown> } | { problem: string } {
  const name = form.name.trim().toLowerCase();
  if (!NAME.test(name)) return { problem: "Give it a short name of small letters, digits and dashes, such as my-notes." };
  if (name.startsWith("catervas")) return { problem: 'Names that begin with "catervas" are kept for Catervas\'s own tools. Choose another name.' };
  if (form.kind === "web") {
    let url: URL;
    try {
      url = new URL(form.url.trim());
    } catch {
      return { problem: "Give the address of the service's MCP server, starting with https://." };
    }
    if (url.protocol !== "https:") return { problem: "The address must start with https://." };
    if (form.access !== "key") return { body: { name, kind: "web", url: url.href, open: form.access === "none" } };
    const key = form.key.trim();
    if (key.length < 8) return { problem: "Paste the service's key." };
    const header = form.keyHeader.trim();
    if (header !== "" && !HEADER.test(header)) return { problem: "Write the header's name in letters, digits and dashes, such as X-Api-Key." };
    return { body: { name, kind: "web", url: url.href, key, ...(header !== "" && { keyHeader: header }) } };
  }
  const command = form.command.trim();
  if (command === "") return { problem: "Give the command that starts the program, such as npx." };
  const args = form.args.trim() === "" ? [] : form.args.trim().split(/\s+/);
  if (form.kind === "program") {
    const keyEnv = form.keyEnv.trim();
    if (!SETTING.test(keyEnv)) return { problem: "Write the name of the setting the program reads its key from in capital letters, digits and underscores, such as WEATHER_API_KEY." };
    const service = form.service.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!HOST.test(service)) return { problem: "Give the address the program calls, such as api.example.com." };
    const key = form.key.trim();
    if (key.length < 8) return { problem: "Paste the program's key." };
    return { body: { name, kind: "program", command, args, keyEnv, service, key } };
  }
  const settings = form.settings.filter((each) => each.name.trim() !== "" || each.value !== "");
  const env: Record<string, string> = {};
  for (const setting of settings) {
    const key = setting.name.trim();
    if (!SETTING.test(key)) return { problem: `Write the setting's name in capital letters, digits and underscores, such as API_KEY, not "${key}".` };
    if (key in env) return { problem: `The setting ${key} is given twice.` };
    env[key] = setting.value;
  }
  return { body: { name, kind: "inside", command, args, env } };
}

/**
 * Add a connector of the person's own to an agent in the cloud: a service on the internet by its address, or a
 * program inside the agent's computer by the command that starts it. Only an Owner sees it. A service is signed in
 * to from the browser after it is added, unless it needs no sign-in; a program's settings are kept inside the
 * agent's computer, where the agent could read them, and the form says so before they are typed.
 */
export function AddOwnCloudConnector({ agent }: { agent: AgentView }) {
  const [form, setForm] = useState<OwnConnectorForm>(EMPTY_OWN_CONNECTOR);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const change = (part: Partial<OwnConnectorForm>) => {
    setForm({ ...form, ...part });
    setProblem(null);
  };
  const setting = (index: number, part: Partial<{ name: string; value: string }>) =>
    change({ settings: form.settings.map((each, at) => (at === index ? { ...each, ...part } : each)) });

  async function add() {
    const made = ownConnectorBody(form);
    if ("problem" in made) {
      setProblem(made.problem);
      return;
    }
    setBusy(true);
    const done = await store.addOwnCloudConnector(agent.id, made.body);
    setBusy(false);
    if (!done) return;
    const name = String(made.body.name);
    const next = form.kind === "web" && form.access === "browser" ? " Sign in to it above." : "";
    setSaid(`${name} was added. ${holdsFrom(agent.name, agent.state === "running")}${next}`);
    setForm(EMPTY_OWN_CONNECTOR);
  }

  return (
    <Panel title="Add your own connector" icon={<Plus size={14} aria-hidden />}>
      <form
        className="space-y-3 px-4 py-4 text-[13px]"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <p className="text-ink-2">For a service that is not in the list above. You need the address of its MCP server, or the command that starts its program.</p>
        {said && (
          <p role="status" className="rounded-[6px] border border-line-mid px-3 py-2 text-ink-2">
            {said}
          </p>
        )}
        <fieldset className="space-y-1">
          <legend className="text-[12px] text-ink-2">What it is</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="own-connector-kind" checked={form.kind === "web"} onChange={() => change({ kind: "web" })} />A service on the internet
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="own-connector-kind" checked={form.kind === "program"} onChange={() => change({ kind: "program" })} />A program that calls a service with a key
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="own-connector-kind" checked={form.kind === "inside"} onChange={() => change({ kind: "inside" })} />Another program inside the agent's computer
          </label>
        </fieldset>
        <div>
          <label className="block text-[12px] text-ink-2" htmlFor="own-connector-name">
            Name
          </label>
          <input id="own-connector-name" className={`${FIELD} mt-1 w-full`} value={form.name} onChange={(event) => change({ name: event.target.value })} placeholder="For example: my-notes" />
        </div>
        {form.kind === "web" ? (
          <>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-connector-url">
                Address of its MCP server
              </label>
              <input
                id="own-connector-url"
                className={`${FIELD} mt-1 w-full`}
                value={form.url}
                onChange={(event) => change({ url: event.target.value })}
                placeholder="https://mcp.example.com/mcp"
                inputMode="url"
              />
            </div>
            <fieldset className="space-y-1">
              <legend className="text-[12px] text-ink-2">How it lets the agent in</legend>
              <label className="flex items-center gap-2">
                <input type="radio" name="own-connector-access" checked={form.access === "browser"} onChange={() => change({ access: "browser" })} />
                You sign in to it from the browser
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="own-connector-access" checked={form.access === "key"} onChange={() => change({ access: "key" })} />
                It gives you a key
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="own-connector-access" checked={form.access === "none"} onChange={() => change({ access: "none" })} />
                It needs no sign-in
              </label>
            </fieldset>
            {form.access === "key" && (
              <>
                <div>
                  <label className="block text-[12px] text-ink-2" htmlFor="own-connector-key">
                    Its key
                  </label>
                  <input id="own-connector-key" type="password" autoComplete="off" className={`${FIELD} mt-1 w-full`} value={form.key} onChange={(event) => change({ key: event.target.value })} />
                </div>
                <div>
                  <label className="block text-[12px] text-ink-2" htmlFor="own-connector-header">
                    The header it reads the key from, if its instructions name one
                  </label>
                  <input id="own-connector-header" className={`${FIELD} mt-1 w-full`} value={form.keyHeader} onChange={(event) => change({ keyHeader: event.target.value })} placeholder="X-Api-Key" />
                </div>
              </>
            )}
            <p className="text-[12px] text-ink-3">
              {form.access === "none"
                ? "The agent calls it as it is, with no account."
                : form.access === "key"
                  ? "Catervas keeps the key outside the agent's computer and adds it to each call, so the agent never sees it. Left empty, the header is Authorization, with the key as a bearer token."
                  : "After adding it, you sign in to it from the browser. Catervas keeps the sign-in outside the agent's computer, so the agent never sees it."}
            </p>
          </>
        ) : form.kind === "program" ? (
          <>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-program-command">
                Command that starts it
              </label>
              <input id="own-program-command" className={`${FIELD} mt-1 w-full`} value={form.command} onChange={(event) => change({ command: event.target.value })} placeholder="npx" />
            </div>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-program-args">
                What follows the command, separated by spaces
              </label>
              <input id="own-program-args" className={`${FIELD} mt-1 w-full`} value={form.args} onChange={(event) => change({ args: event.target.value })} placeholder="-y weather-mcp" />
            </div>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-program-key-env">
                The setting it reads its key from
              </label>
              <input id="own-program-key-env" className={`${FIELD} mt-1 w-full`} value={form.keyEnv} onChange={(event) => change({ keyEnv: event.target.value })} placeholder="WEATHER_API_KEY" />
            </div>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-program-service">
                The address it calls with the key
              </label>
              <input id="own-program-service" className={`${FIELD} mt-1 w-full`} value={form.service} onChange={(event) => change({ service: event.target.value })} placeholder="api.weather.example" />
            </div>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-program-key">
                Its key
              </label>
              <input id="own-program-key" type="password" autoComplete="off" className={`${FIELD} mt-1 w-full`} value={form.key} onChange={(event) => change({ key: event.target.value })} />
            </div>
            <p className="text-[12px] text-ink-3">
              Catervas keeps the key outside the agent's computer. The program is given a stand-in, which Catervas swaps for the real key only on calls to that address, so the agent never sees it.
            </p>
          </>
        ) : (
          <>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-connector-command">
                Command that starts it
              </label>
              <input id="own-connector-command" className={`${FIELD} mt-1 w-full`} value={form.command} onChange={(event) => change({ command: event.target.value })} placeholder="npx" />
            </div>
            <div>
              <label className="block text-[12px] text-ink-2" htmlFor="own-connector-args">
                What follows the command, separated by spaces
              </label>
              <input id="own-connector-args" className={`${FIELD} mt-1 w-full`} value={form.args} onChange={(event) => change({ args: event.target.value })} placeholder="-y my-mcp-server" />
            </div>
            <div className="space-y-2">
              <p className="text-[12px] text-ink-2">Settings, such as a key the program reads</p>
              {form.settings.map((each, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    aria-label={`Name of setting ${index + 1}`}
                    className={`${FIELD} w-2/5`}
                    value={each.name}
                    onChange={(event) => setting(index, { name: event.target.value })}
                    placeholder="API_KEY"
                  />
                  <input
                    aria-label={`Value of setting ${index + 1}`}
                    type="password"
                    autoComplete="off"
                    className={`${FIELD} min-w-0 flex-1`}
                    value={each.value}
                    onChange={(event) => setting(index, { value: event.target.value })}
                  />
                  <Button variant="quiet" aria-label={`Remove setting ${index + 1}`} onClick={() => change({ settings: form.settings.filter((_, at) => at !== index) })}>
                    <Trash2 size={14} aria-hidden />
                  </Button>
                </div>
              ))}
              <Button variant="plain" onClick={() => change({ settings: [...form.settings, { name: "", value: "" }] })}>
                Add a setting
              </Button>
              <p className="text-[12px] text-ink-3">Settings are kept inside the agent's computer, where the agent could read them.</p>
            </div>
          </>
        )}
        {problem && (
          <p role="alert" className="text-[12px] text-fail-ink">
            {problem}
          </p>
        )}
        <Button variant="primary" type="submit" disabled={busy} aria-busy={busy}>
          Add to {agent.name}
        </Button>
      </form>
    </Panel>
  );
}
