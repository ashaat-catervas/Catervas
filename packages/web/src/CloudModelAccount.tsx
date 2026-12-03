import { useEffect, useState } from "react";
import type { AgentView } from "@catervas/daemon";
import { CLAUDE_SUBSCRIPTION, subscriptionWarning, workspaceKeyWords } from "./cloudWords";
import { mayManagePeople } from "./people";
import { store, useCatervas } from "./store";
import { Terminal } from "./Terminal";
import { Button } from "./ui";

/**
 * Which model account a cloud agent thinks with: the workspace's model key, or one person's own Claude
 * subscription. With a subscription, that person signs in to Claude Code inside the agent's own computer, on
 * Anthropic's own page. Catervas never sees or keeps the sign-in, so it ends each time the agent sleeps.
 */
export function CloudModelAccount({ agent }: { agent: AgentView }) {
  const { me, people, keys } = useCatervas();
  const groupId = agent.group?.id ?? null;
  const keyKind = groupId ? keys[groupId]?.key.kind : undefined;
  useEffect(() => {
    if (groupId && !keys[groupId]) void store.loadKeys(groupId);
  }, [groupId, keys]);
  const [asking, setAsking] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const account = agent.modelAccount ?? { uses: "workspace-key", person: null, signedIn: null, email: null, waitingForSignIn: false, subscriptionsOffered: false };
  const owner = agent.group ? mayManagePeople(people[agent.group.id]) : false;
  const claudeCode = agent.harness.id === "claude-code";
  const mine = account.uses === "subscription" && account.person?.id === me?.personId;
  const person = account.person?.name ?? "Someone";

  async function choose(uses: "subscription" | "workspace-key") {
    setSwitching(true);
    const done = await store.chooseModelAccount(agent.id, uses);
    setSwitching(false);
    if (!done) return;
    setAsking(false);
    setSigningIn(uses === "subscription");
    setSaid(
      uses === "workspace-key"
        ? `${agent.name} was signed out of the Claude subscription. ${workspaceKeyWords(agent.name, keyKind)}`
        : null,
    );
  }

  return (
    <div className="space-y-3 text-[13px]">
      {account.uses === "workspace-key" ? (
        <p>{workspaceKeyWords(agent.name, keyKind)}</p>
      ) : (
        <div className="space-y-1">
          <p>
            {agent.name} thinks with <b className="font-medium">{mine ? "your" : `${person}'s`} Claude subscription</b>.{" "}
            {account.signedIn === true
              ? `It is signed in${account.email ? ` as ${account.email}` : ""}.`
              : account.signedIn === false
                ? "It is not signed in now."
                : "Its sign-in ends each time it goes to sleep, so it is signed in again when it wakes."}
          </p>
          <p className="text-ink-2">Spending is not counted for a subscription, and the workspace's spending limit does not apply to {agent.name}.</p>
          {account.waitingForSignIn && (
            <p role="status" className="notice px-3 py-2">
              Messages to {agent.name} are kept until {mine ? "you sign" : `${person} signs`} it in again.
            </p>
          )}
        </div>
      )}

      {said && (
        <p role="status" className="text-ink-2">
          {said}
        </p>
      )}

      {!owner && account.subscriptionsOffered && <p className="text-ink-3">Only an Owner of the workspace can change this.</p>}
      {owner && account.subscriptionsOffered && !claudeCode && account.uses === "workspace-key" && (
        <p className="text-ink-3">Only an agent that runs Claude Code can use a Claude subscription.</p>
      )}

      {owner && account.subscriptionsOffered && claudeCode && account.uses === "workspace-key" && !asking && (
        <Button onClick={() => setAsking(true)}>Use my Claude subscription</Button>
      )}

      {owner && claudeCode && account.uses === "subscription" && !mine && !asking && (
        <p className="text-ink-2">
          Only {person} can sign {agent.name} in. You can switch it to your own subscription or back to the workspace's
          key.
        </p>
      )}

      {asking && (
        <div className="notice space-y-2 px-3 py-3">
          {subscriptionWarning(agent.name, agent.group?.name ?? null).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={switching} aria-busy={switching} onClick={() => void choose("subscription")}>
              Go on and sign in
            </Button>
            <Button variant="quiet" onClick={() => setAsking(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {owner && account.uses === "subscription" && !asking && (
        <div className="flex flex-wrap gap-2">
          {mine && (
            <Button variant={account.signedIn === true ? "plain" : "primary"} onClick={() => setSigningIn(true)}>
              Sign in to Claude
            </Button>
          )}
          {!mine && claudeCode && <Button onClick={() => setAsking(true)}>Use my subscription instead</Button>}
          <Button variant="quiet" disabled={switching} onClick={() => void choose("workspace-key")}>
            Use the workspace's key instead
          </Button>
        </div>
      )}

      {signingIn && mine && (
        <Terminal
          key={`${agent.id}-sign-in`}
          agent={agent}
          signIn={CLAUDE_SUBSCRIPTION}
          onEnded={() => setSigningIn(false)}
        />
      )}
    </div>
  );
}
