import { SkillsSymbol } from "./placeSymbols";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { AgentView } from "@catervas/daemon";
import { Panel } from "./Dashboard";
import { mayManagePeople } from "./people";
import { store, useCatervas } from "./store";
import { Button, ConfirmButton, FIELD } from "./ui";

/** How many skills of the library are listed before the person searches. */
const SHOWN_AT_FIRST = 8;

/** The library's skills an agent does not have yet that match what the person typed, by title, name or use. */
export function skillsToOffer<T extends { name: string; title: string; description: string }>(library: T[], has: string[], typed: string): T[] {
  const words = typed.trim().toLowerCase();
  return library
    .filter((skill) => !has.includes(skill.name))
    .filter((skill) => words === "" || `${skill.title} ${skill.name} ${skill.description}`.toLowerCase().includes(words));
}

/** When a change to a cloud agent's skills or connectors holds, in words for the person. */
export function holdsFrom(agentName: string, nextWaking: boolean): string {
  return nextWaking ? `${agentName} is awake, so it uses this from its next waking.` : `${agentName} uses this the next time it wakes.`;
}

/**
 * The Skills tab of an agent in the cloud: the ready-made skills it has, and the library to add from, one at a time.
 * The agent's computer copies its skills in each time it starts, so a change holds from its next waking. Changing
 * skills is for an Owner; a Member sees which the agent has.
 */
export function CloudSkills({ agent }: { agent: AgentView }) {
  const library = useCatervas().skillCatalog;
  const people = useCatervas().people[agent.group?.id ?? ""];
  const owner = mayManagePeople(people);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const titleOf = (name: string) => library.find((skill) => skill.name === name)?.title ?? name;
  const offered = useMemo(() => skillsToOffer(library, agent.skills, typed), [library, agent.skills, typed]);
  const shown = typed.trim() === "" ? offered.slice(0, SHOWN_AT_FIRST) : offered;
  // The count the search box gives is the count it searches: the skills the agent does not have yet.
  const toAdd = useMemo(() => skillsToOffer(library, agent.skills, "").length, [library, agent.skills]);

  async function change(name: string, has: boolean) {
    setBusy(name);
    const done = await store.changeCloudSkill(agent.id, name, has);
    setBusy(null);
    if (done) setSaid(`${titleOf(name)} was ${has ? "added" : "removed"}. ${holdsFrom(agent.name, done.nextWaking)}`);
  }

  return (
    // The agent's tab area has a fixed height, so this tab scrolls on its own, as the other tabs do.
    <div className="min-h-0 flex-1 overflow-y-auto">
    <div className="max-w-3xl space-y-4 px-4 pt-4 pb-12 md:px-6">
      {said && (
        <p role="status" className="rounded-[6px] border border-line-mid px-3 py-2 text-[13px] text-ink-2">
          {said}
        </p>
      )}
      <Panel title="Skills" icon={<SkillsSymbol size={16} />} count={agent.skills.length}>
        {agent.skills.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-ink-2">
            No skills yet. A skill is a set of instructions for one kind of work, such as reviewing code.
          </p>
        ) : (
          <ul>
            {agent.skills.map((name) => (
              <li key={name} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 text-[13px] last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{titleOf(name)}</p>
                  <p className="line-clamp-2 text-[12px] text-ink-2">{library.find((skill) => skill.name === name)?.description}</p>
                </div>
                {owner && (
                  <ConfirmButton confirmLabel={`Remove ${titleOf(name)}`} question={`${agent.name} no longer follows this skill.`} onConfirm={() => void change(name, false)}>
                    Remove
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {owner ? (
        <Panel title="Add a skill" icon={<SkillsSymbol size={16} />} count={offered.length}>
          <div className="px-4 pt-4">
            <label className="relative flex items-center">
              <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 text-ink-3" />
              <span className="sr-only">Search the {library.length} ready-made skills</span>
              <input
                id="cloud-skill-search"
                type="search"
                className={`${FIELD} w-full pl-8`}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={`Search ${toAdd} skills`}
              />
            </label>
          </div>
          {shown.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-ink-2">{typed.trim() === "" ? `${agent.name} has every ready-made skill.` : "No skill matches that."}</p>
          ) : (
            <ul>
              {shown.map((skill) => (
                <li key={skill.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 text-[13px] last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{skill.title}</p>
                    <p className="line-clamp-2 text-[12px] text-ink-2">{skill.description}</p>
                  </div>
                  <Button variant="plain" onClick={() => void change(skill.name, true)} disabled={busy !== null} aria-busy={busy === skill.name}>
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {typed.trim() === "" && offered.length > shown.length && (
            <p className="px-4 py-3 text-[12px] text-ink-3">Showing {shown.length} of {offered.length}.</p>
          )}
        </Panel>
      ) : (
        <p className="text-[12px] text-ink-3">Only an Owner of this workspace can change the agent's skills.</p>
      )}
    </div>
    </div>
  );
}
