import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { designCss, FRAME_POLICY, slugOf, type DesignComment, type DesignEntry, type DesignSystemView } from "../src/design-system.js";
import { isDesignSystemToolName } from "../src/manager.js";
import { startDaemon, WORKSPACE_CONNECTOR, type AgentView, type GroupView } from "../src/index.js";
import { WORKSPACE_TEXT } from "../src/workspace-mcp.js";
import { workspaceToolGuide } from "../src/briefing.js";
import { Client, tempHome } from "./helpers.js";

let home: string;
let client: Client;
let launch: GroupView;
let agent: AgentView;
let server: { url: string; headers: { name: string; value: string }[] };

const base = () => `/api/groups/${launch.id}/design-system`;

/** Call a workspace tool as the agent's harness would. A refusal comes back as `{ error }`. */
async function tool(name: string, args: Record<string, unknown>): Promise<{ data?: Record<string, unknown>; error?: string }> {
  const response = await fetch(server.url, {
    method: "POST",
    headers: { "content-type": "application/json", ...Object.fromEntries(server.headers.map((header) => [header.name, header.value])) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const result = (await response.json()).result;
  const text = result.content[0].text as string;
  if (result.isError) return { error: text };
  return { data: JSON.parse(text.split("\n\n---")[0]!) as Record<string, unknown> };
}

async function raw(method: string, path: string, body?: unknown) {
  return fetch(client.daemon.url + path, {
    method,
    headers: { authorization: `Bearer ${client.daemon.token}`, ...(body !== undefined && { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeAll(async () => {
  home = tempHome();
  client = new Client(await startDaemon({ home, port: 0 }));
  launch = await client.call("POST", "/api/groups", { name: "launch" });
  agent = await client.createAgent({ name: "alice", groupId: launch.id });
  const session = await client.newSession(agent.id);
  const servers = JSON.parse(await client.ask(agent.id, session.id, "connectors")) as { name: string; url: string; headers: { name: string; value: string }[] }[];
  server = servers.find((each) => each.name === WORKSPACE_CONNECTOR)!;
});

afterAll(async () => {
  await client.destroyAll();
  await client.daemon.close();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("the Design System's tools", () => {
  it("are offered to a workspace's agent, named apart from the design tools, and ask nobody", () => {
    const names = WORKSPACE_TEXT.tools().map((each) => each.name);
    expect(names).toEqual(expect.arrayContaining(["read_design_system", "write_design_system", "comment_on_design_system"]));
    expect(WORKSPACE_TEXT.instructions()).toMatch(/read_design_system/);
    // Claude Code cuts a connection's instructions at 4,096 characters.
    expect(WORKSPACE_TEXT.instructions().length).toBeLessThan(4096);
    expect(isDesignSystemToolName("mcp__catervas-workspace__write_design_system")).toBe(true);
    expect(isDesignSystemToolName("mcp__catervas-workspace__create_design")).toBe(false);
    expect(isDesignSystemToolName("mcp__other__write_design_system")).toBe(false);
  });

  it("are what every agent is told to use before it designs a website or a screen, where the host offers them", () => {
    const guide = workspaceToolGuide({ designSystem: true }).join("\n");
    expect(guide).toMatch(/A website, an app, a screen or anything else people will see: before you design or build it, read\n {2}the workspace's Design System under Apps with read_design_system/);
    expect(workspaceToolGuide({}).join("\n")).not.toMatch(/design_system/);
    expect(WORKSPACE_TEXT.instructions()).toContain("Before you design a site, app or screen: read_design_system");
  });

  it("say which sections are empty and give the link, before anything is written", async () => {
    const { data } = await tool("read_design_system", {});
    expect(data!.emptySections).toHaveLength(12);
    expect(data!.nextStep).toMatch(/first make it here as a mockup with write_design_system/);
    expect((data!.open as { link: string }).link).toBe(`[Open the Design System](/workspaces/${launch.id}/design-system)`);
  });

  it("fill a section's fields and notes, and add and change items by name", async () => {
    const overview = await tool("write_design_system", {
      section: "overview",
      notes: "Calm and exact.",
      fields: { name: "Launch", summary: "A tool to plan rocket launches.", personality: ["calm", "exact"] },
    });
    expect(overview.data!.saved).toEqual(["Overview fields"]);
    // While sections are empty, the answer names them and says to fill them when the person asked for the whole design system.
    expect(overview.data!.nextStep).toMatch(/fill each section in emptySections too: Colours, Typography/);
    const colours = await tool("write_design_system", {
      section: "colors",
      items: [
        { name: "Paper", light: "#ffffff", dark: "#111111", usage: "The page" },
        { name: "Ink", value: "#14161a", dark_value: "#f7f4ee", on: "Paper" },
      ],
    });
    expect(colours.data!.saved).toEqual(["Paper", "Ink"]);
    // Only what changes is given; the rest stays.
    await tool("write_design_system", { section: "colours", items: [{ name: "paper", usage: "Every page" }] });
    const view = await client.call<DesignSystemView>("GET", base());
    const paper = view.entries.find((entry) => entry.name === "Paper")!;
    expect(paper.data).toMatchObject({ light: "#ffffff", dark: "#111111", usage: "Every page" });
    expect(view.entries.find((entry) => entry.name === "Ink")!.data).toMatchObject({ light: "#14161a", dark: "#f7f4ee", on: "Paper" });
    expect(view.sections.overview.data).toMatchObject({ name: "Launch", personality: ["calm", "exact"] });
    expect(view.sections.overview.changedBy).toBe("alice");
    expect(view.css).toContain("--ds-color-paper: #ffffff;");
    expect(view.css).toMatch(/\[data-theme="dark"\] \{\n {2}--ds-color-paper: #111111;/);
  });

  it("refuse a value that could break out of its own variable, and say why", async () => {
    const answer = await tool("write_design_system", { section: "colours", items: [{ name: "Bad", light: "red; } body { display: none" }] });
    expect(answer.data!.problems).toEqual([expect.stringMatching(/"Bad": light: A value may not hold/)]);
    const view = await client.call<DesignSystemView>("GET", base());
    expect(view.entries.some((entry) => entry.name === "Bad")).toBe(false);
  });

  it("keep components, animations and mockups, and lay components out on a canvas by name", async () => {
    await tool("write_design_system", {
      section: "components",
      items: [{ name: "Primary button", html: "<button class='b'>Go</button>", css: ".b { background: var(--ds-color-ink); }", description: "The main action" }],
    });
    await tool("write_design_system", { section: "animations", items: [{ name: "Fade in", html: "<div class='f'>Hi</div>", css: "@keyframes f { from { opacity: 0 } }", duration: "200ms" }] });
    const canvas = await tool("write_design_system", {
      section: "mockups",
      items: [{ name: "Start screen", canvas: { width: 800, height: 600, placed: [{ component: "Primary button", x: 20, y: 30, w: 200, h: 80 }] } }],
    });
    expect(canvas.data!.saved).toEqual(["Start screen"]);
    const missing = await tool("write_design_system", { section: "mockups", items: [{ name: "Empty" }] });
    expect(missing.data!.problems).toEqual([expect.stringMatching(/needs its HTML, or components placed on a canvas/)]);
    const read = await tool("read_design_system", { section: "components" });
    expect((read.data!.items as { html: string }[])[0]!.html).toContain("<button");
  });

  it("remove items by name", async () => {
    await tool("write_design_system", { section: "spacing", items: [{ name: "Small", value: "4px" }, { name: "Large", value: "24px" }] });
    const answer = await tool("write_design_system", { section: "spacing", remove: ["Large"] });
    expect(answer.data!.removed).toEqual(["Large"]);
  });
});

describe("the closed frame", () => {
  it("runs a component with the design's values, under a policy that reaches nothing outside", async () => {
    const view = await client.call<DesignSystemView>("GET", base());
    const button = view.entries.find((entry) => entry.name === "Primary button")!;
    const response = await raw("GET", `${base()}/frame/${button.id}?theme=dark`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBe(FRAME_POLICY);
    expect(FRAME_POLICY).toContain("sandbox allow-scripts");
    expect(FRAME_POLICY).not.toContain("allow-same-origin");
    expect(FRAME_POLICY).toContain("default-src 'none'");
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    const html = await response.text();
    expect(html).toContain('data-theme="dark"');
    expect(html).toContain("--ds-color-ink: #14161a;");
    expect(html).toContain("<button class='b'>Go</button>");
  });

  it("never lets an agent's script end its own tag early", async () => {
    const saved = await client.call<DesignEntry>("POST", `${base()}/entries`, {
      section: "components",
      name: "Tricky",
      data: { html: "<p>x</p>", js: "const a = '</script><script>alert(1)</script>';" },
    });
    const html = await (await raw("GET", `${base()}/frame/${saved.id}`)).text();
    expect(html).not.toContain("</script><script>alert(1)");
  });

  it("shows an asset as a picture where the HTML names it as asset:NAME or var(--ds-asset-NAME)", async () => {
    await client.call("POST", `${base()}/entries`, { section: "assets", name: "Logo", data: { kind: "logo", svg: "<svg xmlns='http://www.w3.org/2000/svg'/>" } });
    const saved = await client.call<DesignEntry>("POST", `${base()}/entries`, {
      section: "components",
      name: "Header",
      data: { html: `<img src="asset:logo" alt="a"><img src='var(--ds-asset-logo)' alt="b"><img src="asset:missing" alt="c">` },
    });
    const html = await (await raw("GET", `${base()}/frame/${saved.id}`)).text();
    expect(html.match(/src="data:image\/svg\+xml;charset=utf-8,/g)).toHaveLength(1);
    expect(html.match(/src='data:image\/svg\+xml;charset=utf-8,/g)).toHaveLength(1);
    expect(html).toContain('src="asset:missing"');
  });

  it("is not served for a colour, which has no code", async () => {
    const view = await client.call<DesignSystemView>("GET", base());
    const paper = view.entries.find((entry) => entry.name === "Paper")!;
    expect((await raw("GET", `${base()}/frame/${paper.id}`)).status).toBe(404);
  });

  it("is the one answer that may sit in a frame: the dashboard's own pages keep their rule", async () => {
    const response = await raw("GET", base());
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });
});

describe("people in the app", () => {
  it("change the order of a section by dragging", async () => {
    const small = await client.call<DesignEntry>("POST", `${base()}/entries`, { section: "radius", name: "Small", data: { value: "4px" } });
    const large = await client.call<DesignEntry>("POST", `${base()}/entries`, { section: "radius", name: "Large", data: { value: "16px" } });
    const order = await client.call<DesignEntry[]>("PUT", `${base()}/entries/${large.id}/place`, { before: small.id });
    expect(order.map((entry) => entry.name)).toEqual(["Large", "Small"]);
  });

  it("comment on a spot of a preview, and the agent reads the comment, replies and closes it", async () => {
    const view = await client.call<DesignSystemView>("GET", base());
    const button = view.entries.find((entry) => entry.name === "Primary button")!;
    const comment = await client.call<DesignComment>("POST", `${base()}/comments`, { target: button.id, kind: "suggestion", text: "Make it rounder.", x: 0.4, y: 1.7 });
    expect(comment).toMatchObject({ kind: "suggestion", author: "Owner", x: 0.4, y: 1, state: "open" });
    const read = await tool("read_design_system", {});
    expect(read.data!.openComments).toEqual([expect.objectContaining({ id: comment.id, kind: "suggestion", text: "Make it rounder." })]);
    const answer = await tool("comment_on_design_system", { reply_to: comment.id, text: "Done: 12px corners.", close: true });
    expect(answer.data).toMatchObject({ closed: comment.id });
    const after = await client.call<DesignSystemView>("GET", base());
    expect(after.comments.find((each) => each.id === comment.id)).toMatchObject({ state: "done", closedBy: "alice" });
    expect(after.comments.find((each) => each.parentId === comment.id)).toMatchObject({ text: "Done: 12px corners.", byAgent: true });
  });

  it("send a suggestion to the workspace's agent as a card given to it, once", async () => {
    const comment = await client.call<DesignComment>("POST", `${base()}/comments`, { target: "section:colours", kind: "suggestion", text: "Add a warning colour." });
    const sent = await client.call<{ cardId: string; agent: string }>("POST", `${base()}/ask`, { commentId: comment.id });
    expect(sent.agent).toBe("alice");
    const card = await client.call<{ title: string; description: string; assignee: string; labels: string[] }>("GET", `/api/groups/${launch.id}/kanban/cards/${sent.cardId}`);
    expect(card.title).toBe("Design System: Add a warning colour.");
    expect(card.description).toContain(comment.id);
    expect(card.labels).toEqual(["Design System"]);
    const again = await raw("POST", `${base()}/ask`, { commentId: comment.id });
    expect(again.status).toBe(409);
  });

  it("see a new stamp after any change, so the screen knows to read again", async () => {
    const before = (await client.call<{ stamp: number }>("GET", `${base()}/stamp`)).stamp;
    await client.call("PUT", `${base()}/sections/voice`, { data: { density: 2, tone: "Warm", use: ["you"] } });
    const after = (await client.call<{ stamp: number }>("GET", `${base()}/stamp`)).stamp;
    expect(after).toBeGreaterThan(before);
    const view = await client.call<DesignSystemView>("GET", base());
    expect(view.sections.voice.data).toEqual({ density: 2, tone: "Warm", use: ["you"] });
  });

  it("lose a deleted component from every canvas, with its comments", async () => {
    const view = await client.call<DesignSystemView>("GET", base());
    const button = view.entries.find((entry) => entry.name === "Primary button")!;
    await client.call("DELETE", `${base()}/entries/${button.id}`);
    const after = await client.call<DesignSystemView>("GET", base());
    const screen = after.entries.find((entry) => entry.name === "Start screen")!;
    expect((screen.data.canvas as { placed: unknown[] }).placed).toEqual([]);
    expect(after.comments.some((comment) => comment.target === button.id)).toBe(false);
  });
});

describe("the design's values as CSS", () => {
  it("name each value after its item, and give a font file to the frame", () => {
    expect(slugOf("Brand Blue / 500")).toBe("brand-blue-500");
    const at = 0;
    const entry = (section: DesignEntry["section"], name: string, data: Record<string, unknown>): DesignEntry => ({ id: name, section, name, slug: slugOf(name), position: 1, data, changedAt: at, changedBy: null });
    const css = designCss([
      entry("typography", "Body", { family: "'Inter', sans-serif", size: "15px", weight: "400" }),
      entry("strokes", "Hairline", { width: "1px" }),
      entry("assets", "Inter", { kind: "font", family: "'Inter'", dataUrl: "data:font/woff2;base64,AAAA" }),
    ]);
    expect(css).toContain("@font-face { font-family: 'Inter'; src: url(\"data:font/woff2;base64,AAAA\");");
    expect(css).toContain(".ds-text-body { font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 400; }");
    expect(css).toContain("--ds-stroke-hairline: 1px solid currentColor;");
  });
});
