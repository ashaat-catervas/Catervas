import { ConnectorsSymbol } from "./placeSymbols";
import { Copy, ExternalLink } from "lucide-react";
import { GitHubMark } from "./WorkspaceGitHub";
import { useEffect, useState } from "react";
import type { AgentView } from "@catervas/daemon";
import { AddCloudConnector } from "./CloudAddConnector";
import { ServiceLogo } from "./Catalog";
import { AddOwnCloudConnector } from "./CloudOwnConnector";
import { Panel } from "./Dashboard";
import { mayManagePeople } from "./people";
import { store, useCatervas } from "./store";
import { Button, ConfirmButton } from "./ui";
import {
  afterCheck,
  attemptWords,
  connectorWords,
  gitHubWords,
  GITHUB_CHECK_MS,
  signsInFromBrowser,
  type CloudConnector,
  type GitHubAttempt,
} from "./cloudSignIn";

/**
 * The Connectors tab of an agent in the cloud. Catervas has its own app with GitHub and with every connector's
 * service, so a person only signs in: no screen here asks for an app, a client ID or a secret. Signing in is for an
 * Owner; a Member sees whether the agent is signed in.
 */
export function CloudConnections({ agent }: { agent: AgentView }) {
  const held = useCatervas().cloudConnections[agent.id];
  const people = useCatervas().people[agent.group?.id ?? ""];
  const owner = mayManagePeople(people);
  useEffect(() => {
    void store.loadCloudConnections(agent.id);
  }, [agent.id]);
  if (!held) {
    return <p className="px-4 py-5 text-[13px] text-ink-3 md:px-6">Reading what {agent.name} is signed in to…</p>;
  }
  return (
    // The agent's tab area has a fixed height, so this tab scrolls on its own, as the other tabs do.
    <div className="min-h-0 flex-1 overflow-y-auto">
    <div className="max-w-3xl space-y-4 px-4 pt-4 pb-12 md:px-6">
      <Panel title="GitHub" icon={<GitHubMark size={14} />}>
        <div className="space-y-3 px-4 py-4 text-[13px]">
          <p className="text-ink-2">{gitHubWords(held.github, agent.name)}</p>
          {owner ? (
            <GitHubSignIn agentId={agent.id} signedIn={held.github.saved} />
          ) : (
            <p className="text-[12px] text-ink-3">Only an Owner of this workspace can sign the agent in.</p>
          )}
        </div>
      </Panel>
      <Panel title="Connectors" icon={<ConnectorsSymbol size={16} />} count={held.connectors.length}>
        {held.connectors.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-ink-2">
            No connectors yet. A connector lets the agent use a service, such as Notion.
            {owner ? "" : " An Owner of this workspace adds them."}
          </p>
        ) : (
          <ul>
            {held.connectors.map((connector) => (
              <ConnectorRow key={connector.name} agentId={agent.id} agentName={agent.name} connector={connector} owner={owner} />
            ))}
          </ul>
        )}
      </Panel>
      {owner && <AddCloudConnector agent={agent} has={held.connectors.map((each) => each.name)} />}
      {owner && <AddOwnCloudConnector agent={agent} />}
    </div>
    </div>
  );
}

/** Sign the agent in to GitHub with a short code the person confirms on github.com. */
function GitHubSignIn({ agentId, signedIn }: { agentId: string; signedIn: boolean }) {
  const [attempt, setAttempt] = useState<GitHubAttempt | null>(null);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  // While the sign-in waits, the host is asked how it stands; it stops when the person confirms or it fails.
  useEffect(() => {
    if (attempt?.status !== "waiting") return;
    // A look that fails is tried again at the next turn, and the sign-in ends when the code's time is up.
    const timer = setTimeout(async () => {
      const answer = await store.gitHubAttempt(agentId, attempt.id);
      const next = afterCheck(attempt, answer, Date.now());
      setAttempt({ ...next });
      if (next.status === "done") void store.loadCloudConnections(agentId);
    }, GITHUB_CHECK_MS);
    return () => clearTimeout(timer);
  }, [agentId, attempt]);
  async function begin() {
    setStarting(true);
    const started = await store.beginGitHub(agentId);
    setStarting(false);
    if (started) {
      setCopied(false);
      setAttempt(started);
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={signedIn ? "plain" : "primary"} onClick={() => void begin()} disabled={starting || attempt?.status === "waiting"} aria-busy={starting}>
          {signedIn ? "Sign in again" : "Sign in to GitHub"}
        </Button>
        {signedIn && (
          <ConfirmButton confirmLabel="Sign out of GitHub" question="The agent can no longer reach your repositories." onConfirm={() => void store.forgetGitHub(agentId)}>
            Sign out
          </ConfirmButton>
        )}
      </div>
      {attempt && (
        <div role="status" className="space-y-2 rounded-[6px] border border-line-mid px-3 py-3">
          {attempt.status === "waiting" && (
            <p className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[18px] font-semibold tracking-[0.15em]">{attempt.userCode}</span>
              <Button
                variant="quiet"
                icon={<Copy size={13} aria-hidden />}
                onClick={() => void navigator.clipboard.writeText(attempt.userCode).then(() => setCopied(true), () => undefined)}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
              <a href={attempt.verificationUri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] underline underline-offset-2">
                Open GitHub
                <ExternalLink size={12} aria-hidden />
              </a>
            </p>
          )}
          <p className={attempt.status === "failed" ? "text-fail-ink" : "text-ink-2"}>{attemptWords(attempt)}</p>
        </div>
      )}
    </div>
  );
}

/** One connector, with "Sign in" where its service signs in from the browser. */
function ConnectorRow({ agentId, agentName, connector, owner }: { agentId: string; agentName: string; connector: CloudConnector; owner: boolean }) {
  const [opening, setOpening] = useState(false);
  // A connector from the library shows its title, such as "Notion", rather than its name, such as "notion".
  const title = useCatervas().catalog.find((entry) => entry.name === connector.name)?.title ?? connector.name;
  async function signIn() {
    // The window is opened at once, while the click still counts, and sent to the service once its address is known.
    const opened = window.open("", "_blank");
    setOpening(true);
    const url = await store.connectorSignIn(agentId, connector.name);
    setOpening(false);
    if (url && opened) opened.location.href = url;
    else if (url) window.location.href = url;
    else opened?.close();
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 text-[13px] last:border-b-0">
      <ServiceLogo name={connector.name} size={32} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="text-[12px] text-ink-2">{connectorWords(connector)}</p>
      </div>
      {owner && signsInFromBrowser(connector) && (
        <Button variant={connector.signedIn ? "plain" : "primary"} onClick={() => void signIn()} disabled={opening} aria-busy={opening}>
          {connector.signedIn ? "Sign in again" : "Sign in"}
        </Button>
      )}
      {owner && (
        <ConfirmButton
          confirmLabel={`Remove ${title}`}
          question={`${agentName} can no longer use it, and its sign-in or key is forgotten.`}
          onConfirm={() => void store.removeCloudConnector(agentId, connector.name)}
        >
          Remove
        </ConfirmButton>
      )}
    </li>
  );
}
