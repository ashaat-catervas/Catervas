import { Check, Image as ImageIcon, Palette, Tag } from "lucide-react";
import { WORKSPACE_COLOURS, type WorkspaceColour } from "@catervas/core";
import { useEffect, useRef, useState } from "react";
import type { GroupView } from "@catervas/daemon";
import { WorkspaceMark } from "./Rail";
import { Section } from "./Settings";
import { store } from "./store";
import { Button, FIELD } from "./ui";
import { LOGO_ACCEPT, logoFromFile } from "./workspaceLogo";

/**
 * A workspace's Settings tab: its name, its colour and its logo. Each setting is a section of its own, so that more can be added
 * below, such as the settings of a team in the cloud.
 */
export function WorkspaceSettings({ group }: { group: GroupView }) {
  return (
    <div className="max-w-3xl space-y-4">
      <WorkspaceNameSection group={group} />
      <WorkspaceColourSection group={group} />
      <WorkspaceLogoSection group={group} />
    </div>
  );
}

/** The workspace's name, with a box to change it. */
export function WorkspaceNameSection({ group }: { group: GroupView }) {
  const [name, setName] = useState(group.name);
  useEffect(() => setName(group.name), [group.name]);
  const changed = name.trim() !== "" && name.trim() !== group.name;
  return (
    <Section title="Name" icon={<Tag size={15} aria-hidden />} hint="Shown in the sidebar, on its pages and to its agent.">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) void store.renameGroup(group.id, name.trim());
        }}
      >
        <label htmlFor={`group-name-${group.id}`} className="sr-only">
          Workspace name
        </label>
        <input
          id={`group-name-${group.id}`}
          value={name}
          maxLength={64}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setName(event.target.value)}
          className={`${FIELD} max-w-64 min-w-0 flex-1`}
        />
        <Button type="submit" variant={changed ? "primary" : "plain"} disabled={!changed}>
          Save
        </Button>
      </form>
    </Section>
  );
}

/** The name of each workspace colour, as a person would say it. */
const COLOUR_NAMES: Record<WorkspaceColour, string> = {
  teal: "Teal",
  violet: "Violet",
  moss: "Moss",
  plum: "Plum",
  indigo: "Indigo",
  ochre: "Ochre",
  slate: "Slate",
  clay: "Clay",
};

/**
 * The workspace's colour: one of eight, shown on its tile and on the tufts of its agents' Cato. Each workspace is given
 * one when it is made; the person can choose another here.
 */
function WorkspaceColourSection({ group }: { group: GroupView }) {
  return (
    <Section
      title="Colour"
      icon={<Palette size={15} aria-hidden />}
      hint="Shown on the workspace's tile and on its agents, so you can tell at a glance which project you are looking at."
    >
      <div role="radiogroup" aria-label="Workspace colour" className="flex flex-wrap gap-2">
        {WORKSPACE_COLOURS.map((colour) => {
          const chosen = group.colour === colour;
          return (
            <button
              key={colour}
              type="button"
              role="radio"
              aria-checked={chosen}
              title={COLOUR_NAMES[colour]}
              onClick={() => {
                if (!chosen) void store.setGroupColour(group.id, colour);
              }}
              className={`flex items-center gap-2 rounded-md border py-1 pr-2.5 pl-1 text-[13px] ${
                chosen ? "border-ink-2 bg-active font-medium text-ink" : "border-line text-ink-2 hover:bg-hover"
              }`}
            >
              <span
                aria-hidden
                className="inline-flex size-6 items-center justify-center rounded-[5px] text-white"
                style={{ background: `var(--color-ws-${colour})` }}
              >
                {chosen ? <Check size={14} strokeWidth={2.5} /> : null}
              </span>
              {COLOUR_NAMES[colour]}
            </button>
          );
        })}
      </div>
      {group.logo ? (
        <p className="mt-2 text-[13px] text-ink-3">The workspace has a logo, so its tile shows the logo; its agents still wear the colour.</p>
      ) : null}
    </Section>
  );
}

/** The workspace's logo: the picture shown where its first letter was, with ways to choose one or take it away. */
function WorkspaceLogoSection({ group }: { group: GroupView }) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      await store.setGroupLogo(group.id, await logoFromFile(file));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section
      title="Logo"
      icon={<ImageIcon size={15} aria-hidden />}
      hint="Shown in the sidebar and on the workspace's pages instead of its first letter."
      info="Any PNG, JPEG, WebP, GIF or SVG picture works. Catervas keeps a small square copy of it, 128 pixels on each side, with the whole picture fitted inside. A square picture fills it best."
    >
      <div className="flex flex-wrap items-center gap-4">
        <span className="inline-flex size-16 items-center justify-center rounded-lg border border-line bg-canvas" data-testid="logo-preview">
          <WorkspaceMark name={group.name} logo={group.logo} colour={group.colour} size={48} />
        </span>
        <div className="flex flex-wrap gap-2">
          <input
            ref={picker}
            type="file"
            accept={LOGO_ACCEPT}
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void choose(file);
            }}
          />
          <Button onClick={() => picker.current?.click()} disabled={busy}>
            {busy ? "Saving…" : group.logo ? "Choose another picture…" : "Choose a picture…"}
          </Button>
          {group.logo && (
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => {
                setProblem(null);
                void store.setGroupLogo(group.id, null);
              }}
            >
              Remove the logo
            </Button>
          )}
        </div>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-[13px] text-fail-ink">
          {problem}
        </p>
      )}
    </Section>
  );
}
