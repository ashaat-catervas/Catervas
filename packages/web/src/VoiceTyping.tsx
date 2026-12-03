import { ExternalLink, Mic } from "lucide-react";
import { useEffect, useState } from "react";
import type { VoiceStatus } from "@catervas/daemon";
import { useVoiceInput } from "./speech";
import { store } from "./store";
import { Button, ConfirmButton, FIELD, PageHeader } from "./ui";
import { clock, SHORTCUT } from "./voice";

type ServiceId = VoiceStatus["services"][number]["id"];

/** Where the owner chooses the speech service that turns what they say into text for any agent. */
export function VoiceTyping({
  status,
  onBack,
  alwaysBack = false,
}: {
  status: VoiceStatus | null;
  onBack: () => void;
  alwaysBack?: boolean;
}) {
  return (
    <main className="fade-in min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl">
        <PageHeader
          title="Voice typing"
          subtitle="Speak to any agent instead of typing. What you say is written into the message box, for you to read before you send it. It works the same way for every agent, whatever its agent program, and it works straight away with the browser's own speech recognition."
          onBack={onBack}
          alwaysBack={alwaysBack}
        />
        {status && (
          <div className="space-y-4 px-4 pb-8 md:px-6">
            <Service status={status} />
            {status.ready && <TryIt />}
            <HowTo />
            {status.service !== "browser" && (
              <section className="panel mt-8 p-4">
                <h2 className="text-[13px] font-semibold">Go back to the browser&rsquo;s speech recognition</h2>
                <p className="mt-0.5 text-[12px] text-ink-2">
                  Catervas forgets the speech service and its key, and voice typing goes back to the browser&rsquo;s own
                  recognition.
                </p>
                <div className="mt-3">
                  <ConfirmButton
                    variant="danger"
                    confirmLabel="Forget the service"
                    question="You will need the key again to use the service."
                    onConfirm={() => void store.forgetVoice()}
                  >
                    Forget the speech service…
                  </ConfirmButton>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function Service({ status }: { status: VoiceStatus }) {
  const [service, setService] = useState<ServiceId>(status.service);
  const chosen = status.services.find((candidate) => candidate.id === service)!;
  const saved = status.service === service;
  const [key, setKey] = useState("");
  const [url, setUrl] = useState(saved ? status.url : chosen.url);
  const [model, setModel] = useState(saved ? status.model : chosen.model);
  const [language, setLanguage] = useState(status.language);
  const [vocabulary, setVocabulary] = useState(status.vocabulary);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"ready" | "unreached" | null>(null);

  // When the saved choice changes from outside the form, as when the service
  // is forgotten, the form follows it.
  useEffect(() => setService(status.service), [status.service]);
  useEffect(() => setLanguage(status.language), [status.language]);

  // A newly picked service starts from its own address and model.
  useEffect(() => {
    const same = status.service === service;
    setUrl(same ? status.url : chosen.url);
    setModel(same ? status.model : chosen.model);
    setKey("");
    // Only a change of service resets the fields; saving keeps what was typed.
  }, [service]);

  const browser = service === "browser";
  const keyNeeded = chosen.keyUrl !== null;
  const keyKept = saved && status.hasKey && url === status.url;
  // Save is offered only once something differs from what is saved.
  const changed =
    !saved ||
    key.trim() !== "" ||
    language !== status.language ||
    (!browser && (url !== status.url || model !== status.model || vocabulary !== status.vocabulary));
  const canSave = !busy && changed && (!keyNeeded || key.trim() !== "" || keyKept);

  async function save() {
    setBusy(true);
    setDone(null);
    const result = await store.saveVoice(
      browser
        ? { service, language }
        : { service, url, model, language, vocabulary, ...(key.trim() !== "" && { key: key.trim() }) },
    );
    setBusy(false);
    if (result) {
      setKey("");
      setDone(result.reachable ? "ready" : "unreached");
    }
  }

  return (
    <section className="panel p-4">
      <h2 className="text-[13px] font-semibold">What writes down your words</h2>
      <p className="mt-0.5 max-w-prose text-[12px] text-ink-2">
        The browser&rsquo;s own speech recognition is used unless you choose a speech service. Only your voice (and,
        for a service, your list of words) is sent, never anything from your agents&rsquo; conversations.
      </p>
      <form
        className="mt-3 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset className="space-y-2.5">
          <legend className="sr-only">Speech service</legend>
          {status.services.map((candidate) => (
            <label key={candidate.id} className="flex cursor-pointer items-start gap-2.5">
              <input
                type="radio"
                name="voice-service"
                className="mt-1"
                checked={service === candidate.id}
                onChange={() => setService(candidate.id)}
              />
              <span>
                <span className="block text-[13px] font-medium">
                  {candidate.name}
                  {status.service === candidate.id && <span className="ml-2 font-normal text-ink-3">In use</span>}
                </span>
                <span className="block max-w-prose text-[13px] text-ink-2">{candidate.about}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {keyNeeded && (
          <div>
            <label htmlFor="voice-key" className="block text-[13px] font-medium">
              Key
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                id="voice-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(event) => setKey(event.target.value)}
                placeholder={keyKept ? "A key is saved. Paste a new one to replace it." : `Paste your ${chosen.name} key…`}
                className={`${FIELD} min-w-0 flex-1 font-mono text-[12px] placeholder:font-sans placeholder:text-[13px]`}
              />
              <a
                href={chosen.keyUrl!}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[13px] font-medium underline underline-offset-2"
              >
                Get a key from {chosen.name}
                <ExternalLink size={13} aria-hidden />
              </a>
            </div>
            <p className="mt-1.5 text-[12px] text-ink-2">
              Catervas checks the key with {chosen.name}, keeps it encrypted on this machine and never shows it again.
            </p>
          </div>
        )}

        <div className={`grid gap-4 ${browser ? "" : "sm:grid-cols-2"}`}>
          <div>
            <label htmlFor="voice-language" className="block text-[13px] font-medium">
              Language
            </label>
            <input
              id="voice-language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              placeholder="Found by itself"
              spellCheck={false}
              className={`${FIELD} mt-1.5 w-full`}
            />
            <p className="mt-1.5 text-[12px] text-ink-2">
              Leave it empty and the service works out the language. A two-letter code such as en or no makes it a
              little more accurate.
            </p>
          </div>
          {!browser && (
          <div>
            <label htmlFor="voice-words" className="block text-[13px] font-medium">
              Words to spell your way
            </label>
            <textarea
              id="voice-words"
              rows={2}
              value={vocabulary}
              onChange={(event) => setVocabulary(event.target.value)}
              placeholder="Catervas, Kubernetes, your agents' names…"
              className={`${FIELD} mt-1.5 w-full`}
            />
            <p className="mt-1.5 text-[12px] text-ink-2">
              Names and technical words the service might otherwise mishear. They are sent with each recording.
            </p>
          </div>
          )}
        </div>

        {!browser && (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-ink-2 select-none hover:text-ink">Address and model</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="voice-url" className="block text-[13px] font-medium">
                Address
              </label>
              <input
                id="voice-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                spellCheck={false}
                className={`${FIELD} mt-1.5 w-full font-mono text-[12px]`}
              />
            </div>
            <div>
              <label htmlFor="voice-model" className="block text-[13px] font-medium">
                Model
              </label>
              <input
                id="voice-model"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                spellCheck={false}
                className={`${FIELD} mt-1.5 w-full font-mono text-[12px]`}
              />
            </div>
          </div>
          <p className="mt-1.5 max-w-prose text-[12px] text-ink-2">
            Already filled in for {chosen.name}. Change them only to use another service that answers the same request.
          </p>
        </details>
        )}

        <div className="flex items-center gap-3">
          <Button variant="primary" type="submit" disabled={!canSave}>
            {busy ? "Checking…" : "Save"}
          </Button>
          {done === "ready" && (
            <span role="status" className="text-[13px] text-ink-2">
              Saved. The microphone is ready in every agent&rsquo;s chat.
            </span>
          )}
          {done === "unreached" && (
            <span role="status" className="text-[13px] text-wait-ink">
              Saved, but nothing answered at that address, so recordings will fail until the service is running there.
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

/** Record a few words and see them written down, to check that everything works. */
function TryIt() {
  const [heard, setHeard] = useState<string | null>(null);
  const recorder = useVoiceInput({ onStart: () => setHeard(null), onLive: setHeard, onText: setHeard });
  const { phase, elapsedMs, problem } = recorder;
  const active = phase === "recording" || phase === "starting";
  return (
    <section className="panel p-4">
      <h2 className="text-[13px] font-semibold">Try it</h2>
      <p className="mt-0.5 text-[12px] text-ink-2">Say a sentence and see how it is written down.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          variant={active ? "primary" : "plain"}
          icon={<Mic size={14} aria-hidden />}
          disabled={phase === "transcribing"}
          onClick={() => (active ? recorder.finish() : void recorder.start())}
        >
          {active ? `Finish (${clock(elapsedMs)})` : phase === "transcribing" ? "Writing it down…" : "Start speaking"}
        </Button>
        {active && (
          <Button variant="quiet" onClick={recorder.cancel}>
            Throw away
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="mt-3 text-[13px] text-fail-ink [overflow-wrap:anywhere]">
          {problem}
        </p>
      )}
      {heard !== null && !problem && (
        <p className="mt-3 rounded-md bg-sunken px-3 py-2 text-[14px] whitespace-pre-wrap">{heard}</p>
      )}
    </section>
  );
}

function HowTo() {
  return (
    <section className="panel p-4">
      <h2 className="text-[13px] font-semibold">How to speak to an agent</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] marker:text-ink-3">
        <li>
          Press the microphone beside Send, speak, and press it again when you have finished. Or hold it down while you
          speak and let go at the end.
        </li>
        <li>
          From the keyboard, <kbd className="font-mono text-[12px]">{SHORTCUT}</kbd> does the same: press it once to
          start and once to finish, or hold it while you speak.
        </li>
        <li>
          With the browser&rsquo;s own recognition the words appear while you speak. With a speech service they arrive a
          moment after you finish.
        </li>
        <li>Escape throws the recording away. Nothing is sent to the agent until you press Send.</li>
        <li>The words go in where the cursor is, so you can speak part of a message and type the rest.</li>
      </ul>
    </section>
  );
}
