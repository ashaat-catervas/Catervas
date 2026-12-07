import { useState } from "react";
import { useCatervas } from "./store";
import { programOf } from "./cato";
import { Cato, FIELD } from "./ui";
import { NO_AGENT, defaultWorkspaceProgram, workspacePrograms } from "./workspaceProgram";

/**
 * The choice of agent program for a new workspace's agent, beside the workspace's name (owner, 27 November 2026). A
 * workspace holds one agent that the person talks to, and its program cannot be changed afterwards, so it is asked
 * here. `value` is a program's id, or `NO_AGENT`; the most recent agent's program is offered first.
 */
export function useWorkspaceProgram(): [string, (value: string) => void] {
  const { agents, harnesses } = useCatervas();
  const [chosen, setChosen] = useState<string | null>(null);
  return [chosen ?? defaultWorkspaceProgram(agents, harnesses) ?? NO_AGENT, setChosen];
}

export function WorkspaceProgram({ value, onChange, className = "" }: { value: string; onChange: (value: string) => void; className?: string }) {
  const { harnesses, offers } = useCatervas();
  // Only where Catervas makes a new workspace's agent itself.
  if (!offers.workspaceStarter || !offers.agents) return null;
  const programs = workspacePrograms(harnesses);
  return (
    <label className={`flex items-center gap-1.5 text-[13px] text-ink-2 ${className}`}>
      {/* Cato stands for the words "Its agent", which stay as its tooltip and as the dropdown's label. */}
      <span className="inline-flex shrink-0" title="Its agent">
        <Cato program={value === NO_AGENT ? "other" : programOf(value)} size={22} />
      </span>
      <select aria-label="The agent program of the workspace's agent" className={`${FIELD} h-9 w-auto min-w-0`} value={value} onChange={(event) => onChange(event.target.value)}>
        {programs.map((harness) => (
          <option key={harness.id} value={harness.id}>
            {harness.name}
          </option>
        ))}
        <option value={NO_AGENT}>No agent for now</option>
      </select>
    </label>
  );
}

/** What `store.createGroup` is given for the choice: whether to make an agent, and with which program. */
export function programFor(value: string): { withAgent: boolean; program?: string } {
  return value === NO_AGENT ? { withAgent: false } : { withAgent: true, program: value };
}
