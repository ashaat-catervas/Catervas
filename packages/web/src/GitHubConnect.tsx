import { useEffect, useState } from "react";
import type { GroupView } from "@catervas/daemon";
import { CloudWorkspaceGitHubPanel } from "./CloudWorkspaceGitHub";
import { Modal } from "./Directory";
import { mayManagePeople } from "./people";
import { store, useCatervas, type CloudWorkspaceGitHub } from "./store";
import { Button } from "./ui";
import { GitHubMark, WorkspaceGitHubPanel } from "./WorkspaceGitHub";

/**
 * Where a workspace can be signed in to GitHub from the start page and the checklist. On a person's own computer the
 * workspace picks one of the computer's GitHub accounts; in the cloud the workspace signs in by itself, with a short
 * code (owner, 6 December 2026). Null where this host offers neither.
 */
export function gitHubWay(offers: { github: boolean; hostedAgents: boolean }): "computer" | "cloud" | null {
  if (offers.github) return "computer";
  if (offers.hostedAgents) return "cloud";
  return null;
}

/**
 * Whether the workspace is signed in to GitHub, and the means to learn it again. On a computer the workspace says it
 * itself; in the cloud the workspace's own sign-in is asked for, once for each workspace.
 */
export function useWorkspaceGitHub(group: GroupView, wayFixed?: "computer" | "cloud"): { connected: boolean; byCode: CloudWorkspaceGitHub | null; onByCode: (status: CloudWorkspaceGitHub) => void } {
  const { offers } = useCatervas();
  const way = wayFixed ?? gitHubWay(offers);
  const [byCode, setByCode] = useState<CloudWorkspaceGitHub | null>(null);
  useEffect(() => {
    if (way !== "cloud") return;
    let live = true;
    void store.workspaceGitHub(group.id).then((got) => live && got && setByCode(got));
    return () => {
      live = false;
    };
  }, [group.id, way]);
  const connected = way === "computer" ? group.github != null : byCode?.signedIn === true;
  return { connected, byCode, onByCode: setByCode };
}

/**
 * The GitHub sign-in of a workspace, shown in place: on the start page right after the workspace is made, so that the
 * person signs in before they leave it (owner, 6 December 2026). `onConnected` is called once the workspace is signed in.
 */
export function GitHubConnectPanel({ group, owner, onConnected, way: wayFixed }: { group: GroupView; owner: boolean; onConnected?: () => void; way?: "computer" | "cloud" }) {
  const { offers, github } = useCatervas();
  const way = wayFixed ?? gitHubWay(offers);
  const { connected, byCode, onByCode } = useWorkspaceGitHub(group, wayFixed);
  useEffect(() => {
    if (connected) onConnected?.();
  }, [connected, onConnected]);
  if (way === "computer") return <WorkspaceGitHubPanel group={group} github={github} />;
  if (way === "cloud") return <CloudWorkspaceGitHubPanel group={group} owner={owner} status={byCode} onStatus={onByCode} />;
  return null;
}

/**
 * The checklist's "Connect GitHub" button: it opens the workspace's GitHub sign-in in a window over the page. Until
 * 6 December 2026 the step pointed at a tab that the cloud does not have, so in the cloud it had no button at all.
 */
export function GitHubConnectButton({ group, label, onConnected }: { group: GroupView; label: string; onConnected: () => void }) {
  const people = useCatervas().people[group.id];
  const [open, setOpen] = useState(false);
  // While the workspace's people are still being read, the button is offered: the host refuses a person who is no Owner.
  const owner = people === undefined || mayManagePeople(people);
  const { connected } = useWorkspaceGitHub(group);
  useEffect(() => {
    if (connected) onConnected();
  }, [connected, onConnected]);
  // GitHub's mark stands for the word "GitHub" in the button, which keeps its full words as its label and tooltip.
  const shown = withoutGitHub(label);
  const named = shown === label ? {} : { "aria-label": label, title: label };
  return (
    <>
      <Button className="mt-2" variant="primary" icon={<GitHubMark size={14} />} onClick={() => setOpen(true)} {...named}>
        {shown}
      </Button>
      {open && (
        <Modal label={`GitHub for ${group.name}`} onClose={() => setOpen(false)}>
          <GitHubConnectPanel group={group} owner={owner} onConnected={onConnected} />
        </Modal>
      )}
    </>
  );
}

/** A button's words with the word "GitHub" left out, where GitHub's mark stands beside them: "Connect GitHub" is "Connect". */
export function withoutGitHub(label: string): string {
  return label.replace(/\s*\bGitHub\b/, "").trim() || label;
}
