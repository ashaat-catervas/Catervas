import { CLAUDE_SIGN_IN_STEPS, CLAUDE_SUBSCRIPTION, signInAddress, terminalNote } from "./cloudWords";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as Xterm } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState } from "react";
import type { AgentView } from "@catervas/daemon";
import { Button, FIELD, buttonClass } from "./ui";
import { store } from "./store";
import { sleepsWhenIdle } from "./wake";

/** A colour from the dashboard's own palette, as the terminal library wants it. */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * A command line inside the agent's own environment. It is for the things that
 * only work in a terminal, such as a harness's own sign-in, and is never needed
 * for ordinary use.
 *
 * Given a way of signing in, it runs the harness's own setup in place of a
 * command line, and is drawn small enough to sit inside the agent's settings.
 *
 * In the cloud, "claude-subscription" runs Claude Code's own sign-in to a
 * Claude subscription. Its steps are written above it, the address of
 * Anthropic's sign-in page that Claude Code prints is offered as a button, and
 * the code that page gives can be pasted into a box: what is pasted is typed
 * into Claude Code, as it would be by hand.
 */
export function Terminal({
  agent,
  signIn,
  onEnded,
  session,
}: {
  agent: AgentView;
  /** The harness's own setup to run, by the id of that way of signing in. */
  signIn?: string;
  /** Called once when the program in the terminal has ended by itself. */
  onEnded?: () => void;
  /**
   * The conversation open on the agent's page. In the cloud, where each conversation can have a computer of its own,
   * the terminal opens in that conversation's computer. It is read when the terminal connects, so a change of
   * conversation does not connect the open terminal again.
   */
  session?: string | null;
}) {
  const ending = useRef(onEnded);
  ending.current = onEnded;
  const conversation = useRef(session);
  conversation.current = session;
  const holder = useRef<HTMLDivElement>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const claude = signIn === CLAUDE_SUBSCRIPTION;
  const typeIn = useRef<((text: string) => void) | null>(null);
  const [signInPage, setSignInPage] = useState<string | null>(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    setEnded(null);
    setSignInPage(null);
    setCode("");
    let printed = "";
    let finishing: ReturnType<typeof setTimeout> | null = null;
    const terminal = new Xterm({
      fontFamily: '"Geist Mono Variable", ui-monospace, monospace',
      fontSize: 13,
      cursorBlink: true,
      theme: {
        background: token("--color-sunken"),
        foreground: token("--color-ink"),
        cursor: token("--color-ink"),
        selectionBackground: token("--color-line-strong"),
      },
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(element);
    fit.fit();

    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(
      `${protocol}://${window.location.host}/api/agents/${agent.id}/terminal?cols=${terminal.cols}&rows=${terminal.rows}${
        signIn ? `&signIn=${encodeURIComponent(signIn)}` : ""
      }${sleepsWhenIdle(agent) && conversation.current ? `&session=${encodeURIComponent(conversation.current)}` : ""}`,
    );
    // In the cloud, opening the terminal of a sleeping agent wakes it, which the line under its name says.
    const waking = sleepsWhenIdle(agent) && agent.state !== "running";
    if (waking) store.noteWaking(agent.id);
    let heard = false;
    const send = (message: unknown) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    };
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data as string);
      if (message.type === "output") {
        heard = true;
        terminal.write(message.data);
        if (claude) {
          printed = (printed + message.data).slice(-8_000);
          const page = signInAddress(printed);
          if (page) setSignInPage(page);
          // Should Claude Code wait for Enter after a sign-in that worked, Enter is pressed for the person.
          if (!finishing && /Login successful/i.test(printed)) {
            finishing = setTimeout(() => send({ type: "input", data: "\r" }), 3_000);
          }
        }
      }
      else if (message.type === "exit") {
        setEnded(signIn ? "The setup has ended." : "This terminal has ended.");
        ending.current?.();
      }
      else if (message.type === "error") {
        setEnded(message.error);
        if (waking && !heard) store.wakeFailed(agent.id, message.error);
      }
    };
    socket.onclose = () => {
      setEnded((reason) => reason ?? "This terminal has ended.");
      if (waking && !heard) store.wakeFailed(agent.id, "The connection to its terminal closed before it started.");
    };
    const typed = terminal.onData((data) => send({ type: "input", data }));
    typeIn.current = (text) => send({ type: "input", data: text });
    const resized = terminal.onResize(({ cols, rows }) => send({ type: "resize", cols, rows }));
    const observer = new ResizeObserver(() => fit.fit());
    observer.observe(element);
    terminal.focus();

    return () => {
      observer.disconnect();
      typed.dispose();
      resized.dispose();
      typeIn.current = null;
      if (finishing) clearTimeout(finishing);
      socket.onclose = null;
      socket.close();
      terminal.dispose();
    };
  }, [agent.id, attempt, signIn]);

  return (
    <div className={signIn ? "flex h-96 flex-col" : "flex min-h-0 flex-1 flex-col px-4 pb-4 md:px-6"}>
      <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
        {claude ? (
          <div className="space-y-2 border-b border-line px-4 py-3 text-[13px]">
            <ol className="list-decimal space-y-0.5 pl-5 text-ink-2">
              {CLAUDE_SIGN_IN_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-2">
              {signInPage ? (
                <a className={buttonClass({ variant: "primary" })} href={signInPage} target="_blank" rel="noreferrer noopener">
                  Open Anthropic's sign-in page
                </a>
              ) : (
                <span className="text-ink-3">Claude Code is starting its sign-in…</span>
              )}
            </div>
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (code.trim() === "") return;
                typeIn.current?.(`${code.trim()}\r`);
                setCode("");
              }}
            >
              <label htmlFor={`claude-code-${agent.id}`} className="sr-only">
                The code from Anthropic's page
              </label>
              <input
                id={`claude-code-${agent.id}`}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="Paste the code here"
                autoComplete="off"
                spellCheck={false}
                disabled={!signInPage || ended !== null}
                className={`${FIELD} min-w-0 flex-1`}
              />
              <Button type="submit" disabled={!signInPage || code.trim() === "" || ended !== null}>
                Send the code
              </Button>
            </form>
          </div>
        ) : (
          <p className="border-b border-line px-4 py-2 text-[12px] text-ink-2">
            {signIn
              ? `The agent program's own setup, for ${agent.name} only. Answer its questions here with the keyboard.`
              : terminalNote(agent)}
          </p>
        )}
        <div ref={holder} className="min-h-0 flex-1 bg-sunken px-3 py-2" />
        {ended && (
          <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[13px]">
            <span className="flex-1 text-ink-2">{ended}</span>
            <Button variant="plain" dense onClick={() => setAttempt(attempt + 1)}>
              {signIn ? "Run it again" : "Open a new one"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

