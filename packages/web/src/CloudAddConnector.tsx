import { ConnectorsSymbol } from "./placeSymbols";
import { Search } from "lucide-react";
import { ServiceLogo } from "./Catalog";
import { useEffect, useMemo, useState } from "react";
import type { AgentView, CatalogEntry } from "@catervas/daemon";
import { holdsFrom } from "./CloudSkills";
import { Panel } from "./Dashboard";
import { store, useCatervas } from "./store";
import { Button, FIELD } from "./ui";

/** How many connectors of the library are listed before the person searches. */
const SHOWN_AT_FIRST = 8;

/** The library's connectors an agent does not have yet that match what the person typed, by title, name or use. */
export function connectorsToOffer(library: CatalogEntry[], has: string[], typed: string): CatalogEntry[] {
  const words = typed.trim().toLowerCase();
  return library
    .filter((entry) => !has.includes(entry.name))
    .filter((entry) => words === "" || `${entry.title} ${entry.name} ${entry.description} ${entry.category}`.toLowerCase().includes(words));
}

/**
 * What a card says about how a library connector is used in the cloud, before it is added, or null for nothing. Most
 * connectors are signed in to from the browser after adding, and the line that says so after adding is enough, so
 * their cards say nothing. A key kept where the agent could read it is always said.
 */
export function howItConnects(entry: CatalogEntry, why: string | undefined): string | null {
  if (why) return why;
  if (entry.connector.secrets.length > 0) return "It needs a key, which is kept inside the agent's computer, where the agent could read it.";
  if (entry.connector.kind === "http") return entry.connector.signIn ? null : "It needs no key and no sign-in.";
  return "It is a program that runs inside the agent's computer, with no key.";
}

/**
 * Add one connector from the ready-made library to an agent in the cloud. One that needs a key asks for it on its
 * own row; one the cloud cannot run yet says why and cannot be added. A key is typed only for a service that has no
 * sign-in of its own; a service with a sign-in is signed in to from the browser, on the Connectors tab.
 */
export function AddCloudConnector({ agent, has }: { agent: AgentView; has: string[] }) {
  const library = useCatervas().catalog;
  const [notHere, setNotHere] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    void store.cloudLibraryNotHere().then(setNotHere);
  }, []);
  const offered = useMemo(() => connectorsToOffer(library, has, typed), [library, has, typed]);
  const shown = typed.trim() === "" ? offered.slice(0, SHOWN_AT_FIRST) : offered;
  // The count the search box gives is the count it searches: the connectors the agent does not have yet.
  const toAdd = useMemo(() => connectorsToOffer(library, has, "").length, [library, has]);

  async function add(entry: CatalogEntry) {
    const needs = entry.connector.secrets;
    if (needs.length > 0 && asking !== entry.name) {
      setAsking(entry.name);
      setKeys({});
      return;
    }
    setBusy(entry.name);
    const done = await store.addCloudConnector(agent.id, entry.name, needs.length > 0 ? keys : {});
    setBusy(null);
    if (!done) return;
    setAsking(null);
    setKeys({});
    const next = entry.connector.kind === "http" && entry.connector.signIn ? " Sign in to it above." : "";
    setSaid(`${entry.title} was added. ${holdsFrom(agent.name, done.nextWaking)}${next}`);
  }

  return (
    <Panel title="Add a connector" icon={<ConnectorsSymbol size={16} />} count={offered.length}>
      {said && (
        <p role="status" className="mx-4 mt-4 rounded-[6px] border border-line-mid px-3 py-2 text-[13px] text-ink-2">
          {said}
        </p>
      )}
      <div className="px-4 pt-4">
        <label className="relative flex items-center">
          <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 text-ink-3" />
          <span className="sr-only">Search the {library.length} ready-made connectors</span>
          <input
            id="cloud-connector-search"
            type="search"
            className={`${FIELD} w-full pl-8`}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={`Search ${toAdd} connectors`}
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="px-4 py-4 text-[13px] text-ink-2">{typed.trim() === "" ? `${agent.name} has every ready-made connector.` : "No connector matches that."}</p>
      ) : (
        <ul>
          {shown.map((entry) => {
            const why = notHere[entry.name];
            const needs = entry.connector.secrets;
            const ready = needs.every((name) => (keys[name] ?? "").trim() !== "");
            const how = howItConnects(entry, why);
            return (
              <li key={entry.name} className="border-b border-line px-4 py-3 text-[13px] last:border-b-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <ServiceLogo name={entry.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{entry.title}</p>
                    <p className="text-[12px] text-ink-2">{entry.description}</p>
                    {how && <p className="text-[12px] text-ink-3">{how}</p>}
                  </div>
                  {!why && asking !== entry.name && (
                    <Button variant="plain" onClick={() => void add(entry)} disabled={busy !== null} aria-busy={busy === entry.name}>
                      Add
                    </Button>
                  )}
                </div>
                {asking === entry.name && (
                  <form
                    className="mt-3 space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (ready) void add(entry);
                    }}
                  >
                    {needs.map((name) => (
                      <div key={name}>
                        <label className="block text-[12px] text-ink-2" htmlFor={`cloud-key-${entry.name}-${name}`}>
                          {name}
                        </label>
                        <input
                          id={`cloud-key-${entry.name}-${name}`}
                          type="password"
                          autoComplete="off"
                          className={`${FIELD} mt-1 w-full`}
                          value={keys[name] ?? ""}
                          onChange={(event) => setKeys({ ...keys, [name]: event.target.value })}
                        />
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <Button variant="primary" type="submit" disabled={!ready || busy !== null} aria-busy={busy === entry.name}>
                        Add {entry.title}
                      </Button>
                      <Button variant="quiet" onClick={() => setAsking(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {typed.trim() === "" && offered.length > shown.length && (
        <p className="px-4 py-3 text-[12px] text-ink-3">Showing {shown.length} of {offered.length}.</p>
      )}
    </Panel>
  );
}
