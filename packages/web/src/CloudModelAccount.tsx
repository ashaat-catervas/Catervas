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
  if (agent.harness.id === "goose") return <GooseModelAccount agent={agent} />;
  return <ClaudeModelAccount agent={agent} />;
}

function ClaudeModelAccount({ agent }: { agent: AgentView }) {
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

/**
 * Which model account a cloud agent on Goose thinks with (owner, 5 December 2026): the workspace's model key, a
 * person's own OpenRouter account, whose key Catervas keeps outside the agent's computer, or a person's own ChatGPT
 * plan, which Goose signs in to itself inside the agent's computer.
 */
function GooseModelAccount({ agent }: { agent: AgentView }) {
  const { me, people, keys } = useCatervas();
  const groupId = agent.group?.id ?? null;
  const keyKind = groupId ? keys[groupId]?.key.kind : undefined;
  useEffect(() => {
    if (groupId && !keys[groupId]) void store.loadKeys(groupId);
  }, [groupId, keys]);
  const [address, setAddress] = useState("");
  const [starting, setStarting] = useState(false);
  const [sent, setSent] = useState(false);
  const account = agent.modelAccount ?? { uses: "workspace-key", person: null, signedIn: null, email: null, waitingForSignIn: false, subscriptionsOffered: false };
  const owner = agent.group ? mayManagePeople(people[agent.group.id]) : false;
  const mine = account.person?.id === me?.personId;
  const whose = mine ? "your" : `${account.person?.name ?? "Someone"}'s`;
  const underWay = account.chatgptSignIn ?? null;

  async function startChatGpt() {
    setStarting(true);
    setSent(false);
    await store.cloudChatGptSignIn(agent.id);
    setStarting(false);
  }

  return (
    <div className="space-y-3 text-[13px]">
      {account.uses === "openrouter" ? (
        <p>
          {agent.name} thinks with <b className="font-medium">{whose} OpenRouter account</b>. Catervas keeps its key outside the agent's
          computer. Spending is not counted for it, and the workspace's spending limit does not apply to {agent.name}.
        </p>
      ) : account.uses === "chatgpt" ? (
        <p>
          {agent.name} thinks with <b className="font-medium">{whose} ChatGPT plan</b>. Goose keeps this sign-in in the agent's own
          folder. The workspace's spending limit does not apply to {agent.name}.
        </p>
      ) : (
        <p>{workspaceKeyWords(agent.name, keyKind)}</p>
      )}

      {!owner && <p className="text-ink-3">Only an Owner of the workspace can change this.</p>}

      {owner && !underWay && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void store.openRouterSignIn(agent.id)}>Sign in with OpenRouter</Button>
          <Button disabled={starting} aria-busy={starting} onClick={() => void startChatGpt()}>
            Sign in with ChatGPT
          </Button>
          {account.uses !== "workspace-key" && (
            <Button variant="quiet" onClick={() => void store.chooseModelAccount(agent.id, "workspace-key")}>
              Use the workspace's key instead
            </Button>
          )}
        </div>
      )}

      {owner && underWay && (
        <div className="notice space-y-2 px-3 py-3">
          {underWay.page ? (
            <>
              <p>
                1.{" "}
                <a href={underWay.page} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                  Open the ChatGPT sign-in page
                </a>{" "}
                and sign in.
              </p>
              <p>
                2. ChatGPT then sends your browser to a page that does not open, at an address that starts with
                "http://localhost:1455". This is expected: that page is meant for the agent's computer, not yours. Copy
                that whole address from the address bar, and paste it here within 5 minutes of opening the sign-in page.
              </p>
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void store.returnChatGptSignIn(agent.id, address.trim()).then((ok) => {
                    if (ok) {
                      setSent(true);
                      setAddress("");
                    }
                  });
                }}
              >
                <input
                  aria-label="The address from your browser"
                  value={address}
                  placeholder="http://localhost:1455/auth/callback?code=…"
                  className="h-8 min-w-0 flex-1 rounded-md border border-line bg-canvas px-2 font-mono text-[12px]"
                  onChange={(event) => setAddress(event.target.value)}
                />
                <Button type="submit" variant="primary" disabled={address.trim() === ""}>
                  Send
                </Button>
              </form>
              {sent && <p role="status" className="text-ink-2">Signed in. {agent.name} starts again on your ChatGPT plan in a moment.</p>}
            </>
          ) : (
            <p role="status" className="text-ink-2">Waking {agent.name} and getting the ChatGPT sign-in page…</p>
          )}
        </div>
      )}
    </div>
  );
}

