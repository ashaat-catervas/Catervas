import { Check, Copy, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { GroupView } from "@catervas/daemon";
import { afterCheck, attemptWords, GITHUB_CHECK_MS, type GitHubAttempt } from "./cloudSignIn";
import { Modal } from "./Directory";
import { store, type CloudWorkspaceGitHub } from "./store";
import { Button, ConfirmButton, FIELD } from "./ui";
import { GitHubHeading, GitHubMark, withGitHubMarks } from "./WorkspaceGitHub";

/** The words of the workspace's GitHub panel in the cloud, kept together so that the tests can read them. */
export const CLOUD_GITHUB_WORDS = {
  /** The tab row's button, beside GitHub's mark, while the workspace has no account. Its label says "Connect GitHub". */
  connect: "Connect",
  explain: "The agents act as this account on GitHub, unless an agent has its own GitHub sign-in.",
  ownerOnly: "Only an Owner of the workspace can connect GitHub.",
  allRepositories: "The agents may work on every repository that the account can reach.",
  someRepositories: "The agents may work only on these repositories:",
  reading: "Reading the account's repositories from GitHub…",
  choose: (count: number) => `Choose one of ${count} repositories`,
  noneListed: "GitHub lists no repositories for this account through Catervas's app yet.",
  allChosen: "Every repository the account reaches is chosen.",
  /** The link's words beside GitHub's mark; `moreTitle` is its full label. */
  more: "Give the app more repositories",
  moreTitle: "Give Catervas's GitHub app more repositories on GitHub",
};

/**
 * The GitHub button at the right end of a workspace's row of tabs in Catervas Cloud. On a person's own computer the
 * same place holds `WorkspaceGitHubButton`, which picks one of the computer's GitHub accounts; the cloud has no such
 * accounts, so the workspace signs in by itself, with a code (owner, 6 December 2026).
 */
export function CloudWorkspaceGitHubButton({ group, owner }: { group: GroupView; owner: boolean }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<CloudWorkspaceGitHub | null>(null);
  useEffect(() => {
    void store.workspaceGitHub(group.id).then((got) => got && setStatus(got));
  }, [group.id]);
  const login = status?.signedIn ? (status.login ?? "GitHub") : null;
  const label = login ? `GitHub: ${group.name} acts as ${login}` : "Connect GitHub to this workspace";
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
        className="flex h-8 min-w-0 shrink items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink pointer-coarse:h-11"
      >
        <GitHubMark size={16} className="shrink-0 text-ink" />
        <span className="max-w-[12rem] truncate">{login ?? CLOUD_GITHUB_WORDS.connect}</span>
      </button>
      {open && (
        <Modal label={`GitHub for ${group.name}`} onClose={() => setOpen(false)}>
          <CloudWorkspaceGitHubPanel group={group} owner={owner} status={status} onStatus={setStatus} />
        </Modal>
      )}
    </>
  );
}

/** The account a workspace in the cloud acts as on GitHub, how to sign it in, and the repositories its agents work on. */
export function CloudWorkspaceGitHubPanel({
  group,
  owner,
  status,
  onStatus,
}: {
  group: GroupView;
  owner: boolean;
  status: CloudWorkspaceGitHub | null;
  onStatus: (status: CloudWorkspaceGitHub) => void;
}) {
  const signedIn = status?.signedIn === true;
  return (
    <div className="space-y-4 pr-8">
      <GitHubHeading login={signedIn ? (status?.login ?? "a GitHub account") : null} />
      <p className="text-ink-2">{withGitHubMarks(CLOUD_GITHUB_WORDS.explain)}</p>
      {owner ? (
        <SignIn groupId={group.id} signedIn={signedIn} onStatus={onStatus} />
      ) : (
        <p className="text-ink-3">{withGitHubMarks(CLOUD_GITHUB_WORDS.ownerOnly)}</p>
      )}
      {signedIn && status && <Repositories groupId={group.id} owner={owner} status={status} onStatus={onStatus} />}
    </div>
  );
}

/** Sign the workspace in to GitHub with a short code, or sign it out. */
function SignIn({ groupId, signedIn, onStatus }: { groupId: string; signedIn: boolean; onStatus: (status: CloudWorkspaceGitHub) => void }) {
  const [attempt, setAttempt] = useState<GitHubAttempt | null>(null);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (attempt?.status !== "waiting") return;
    const timer = setTimeout(async () => {
      const next = afterCheck(attempt, await store.workspaceGitHubAttempt(groupId, attempt.id), Date.now());
      setAttempt({ ...next });
      if (next.status === "done") void store.workspaceGitHub(groupId).then((got) => got && onStatus(got));
    }, GITHUB_CHECK_MS);
    return () => clearTimeout(timer);
  }, [groupId, attempt, onStatus]);
  async function begin() {
    setStarting(true);
    const started = await store.beginWorkspaceGitHub(groupId);
    setStarting(false);
    if (started) {
      setCopied(false);
      setAttempt(started);
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={signedIn ? "plain" : "primary"}
          icon={<GitHubMark size={14} />}
          aria-label={signedIn ? "Sign in to GitHub again" : "Sign in to GitHub"}
          title={signedIn ? "Sign in to GitHub again" : "Sign in to GitHub"}
          onClick={() => void begin()}
          disabled={starting || attempt?.status === "waiting"}
          aria-busy={starting}
        >
          {signedIn ? "Sign in again" : "Sign in"}
        </Button>
        {signedIn && (
          <ConfirmButton
            confirmLabel="Sign out of GitHub"
            question="Agents without a GitHub sign-in of their own can no longer reach your repositories."
            onConfirm={() => void store.forgetWorkspaceGitHub(groupId).then((got) => got && onStatus(got))}
          >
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
                iconOnly
                aria-label={copied ? "Copied" : "Copy the code"}
                title={copied ? "Copied" : "Copy the code"}
                icon={copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                onClick={() => void navigator.clipboard.writeText(attempt.userCode).then(() => setCopied(true), () => undefined)}
              />
              <a
                href={attempt.verificationUri}
                target="_blank"
                rel="noreferrer"
                aria-label="Open GitHub"
                title="Open GitHub"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium underline underline-offset-2"
              >
                <GitHubMark size={14} />
                Open
                <ExternalLink size={12} aria-hidden />
              </a>
            </p>
          )}
          <p className={attempt.status === "failed" ? "text-fail-ink" : "text-ink-2"}>{withGitHubMarks(attemptWords(attempt))}</p>
        </div>
      )}
    </div>
  );
}

/** The repositories the workspace's agents may work on: none listed means every one the account can reach. */
function Repositories({
  groupId,
  owner,
  status,
  onStatus,
}: {
  groupId: string;
  owner: boolean;
  status: CloudWorkspaceGitHub;
  onStatus: (status: CloudWorkspaceGitHub) => void;
}) {
  const [choices, setChoices] = useState<RepositoryChoices | null>(null);
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    if (!owner) return;
    void store.workspaceRepositoryChoices(groupId).then((got) => setChoices(got ?? { repositories: [], moreOnGitHub: null }));
  }, [groupId, owner]);
  const offered = (choices?.repositories ?? []).filter((each) => !status.repositories.includes(each.fullName));
  const save = async (next: string[]) => {
    const got = await store.setWorkspaceRepositories(groupId, next);
    if (got) onStatus(got);
  };
  return (
    <div className="space-y-2 border-t border-line pt-3">
      <p className="text-ink-2">{status.repositories.length === 0 ? CLOUD_GITHUB_WORDS.allRepositories : CLOUD_GITHUB_WORDS.someRepositories}</p>
      {status.repositories.length > 0 && (
        <ul className="space-y-1">
          {status.repositories.map((each) => (
            <li key={each} className="flex items-center gap-2 text-[13px]">
              <span className="min-w-0 flex-1 truncate font-mono">{each}</span>
              {owner && (
                <Button variant="quiet" iconOnly aria-label={`Remove ${each}`} title={`Remove ${each}`} icon={<X size={14} aria-hidden />} onClick={() => void save(status.repositories.filter((name) => name !== each))} />
              )}
            </li>
          ))}
        </ul>
      )}
      {owner && <RepositoryPicker choices={choices} offered={offered} chosen={chosen} onChoose={setChosen} onAdd={(name) => void save([...status.repositories, name]).then(() => setChosen(""))} />}
    </div>
  );
}

/** What GitHub lists for the workspace's account: its repositories, and where the app gets more. */
type RepositoryChoices = { repositories: { fullName: string; private: boolean }[]; moreOnGitHub: string | null };

/** The dropdown of the account's repositories that the workspace does not have yet, with Add. */
export function RepositoryPicker({
  choices,
  offered,
  chosen,
  onChoose,
  onAdd,
}: {
  choices: RepositoryChoices | null;
  offered: { fullName: string; private: boolean }[];
  chosen: string;
  onChoose: (name: string) => void;
  onAdd: (name: string) => void;
}) {
  if (choices === null) return <p className="text-ink-3">{withGitHubMarks(CLOUD_GITHUB_WORDS.reading)}</p>;
  return (
    <div className="space-y-2">
      {offered.length === 0 ? (
        <p className="text-ink-3">{withGitHubMarks(choices.repositories.length === 0 ? CLOUD_GITHUB_WORDS.noneListed : CLOUD_GITHUB_WORDS.allChosen)}</p>
      ) : (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (chosen) onAdd(chosen);
          }}
        >
          <label htmlFor="cloud-ws-repository" className="sr-only">
            Repository
          </label>
          <select id="cloud-ws-repository" value={chosen} onChange={(event) => onChoose(event.target.value)} className={`${FIELD} min-w-0 flex-[1_1_14rem]`}>
            <option value="">{CLOUD_GITHUB_WORDS.choose(offered.length)}</option>
            {offered.map((each) => (
              <option key={each.fullName} value={each.fullName}>
                {each.fullName}
                {each.private ? " (private)" : ""}
              </option>
            ))}
          </select>
          <Button type="submit" variant={chosen ? "primary" : "plain"} disabled={!chosen}>
            Limit to this repository
          </Button>
        </form>
      )}
      {choices.moreOnGitHub && (
        <a
          href={choices.moreOnGitHub}
          target="_blank"
          rel="noreferrer"
          title={CLOUD_GITHUB_WORDS.moreTitle}
          className="inline-flex items-center gap-1.5 text-[13px] underline underline-offset-2"
        >
          <GitHubMark size={13} />
          {CLOUD_GITHUB_WORDS.more}
          <ExternalLink size={12} aria-hidden />
        </a>
      )}
    </div>
  );
}
