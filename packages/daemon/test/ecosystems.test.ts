import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CATALOG, ECOSYSTEMS, startDaemon, type AgentView, type Daemon, type Ecosystem, type EcosystemAdded, type GroupView } from "../src/index.js";
import { skillCatalogEntries } from "../src/catalog.js";
import { FILE_SKILLS } from "../src/manager.js";
import { StandInPeople } from "../src/sockets.js";
import { Client, tempHome } from "./helpers.js";

describe("the ecosystems", () => {
  const skills = new Set(skillCatalogEntries().map((entry) => entry.name));
  const connectors = new Set(CATALOG.map((entry) => entry.name));

  it("name only connectors and skills that are in the library", () => {
    for (const ecosystem of ECOSYSTEMS) {
      for (const name of [...ecosystem.connectors.core, ...ecosystem.connectors.optional]) {
        expect(connectors.has(name), `${ecosystem.id}: connector ${name}`).toBe(true);
      }
      for (const name of [...ecosystem.skills.core, ...ecosystem.skills.optional]) {
        expect(skills.has(name), `${ecosystem.id}: skill ${name}`).toBe(true);
      }
    }
  });

  it("name each thing once, leave out the skills every agent has, and need no key for what is ticked at first", () => {
    for (const ecosystem of ECOSYSTEMS) {
      const all = [...ecosystem.connectors.core, ...ecosystem.connectors.optional];
      expect(new Set(all).size, ecosystem.id).toBe(all.length);
      const allSkills = [...ecosystem.skills.core, ...ecosystem.skills.optional];
      expect(new Set(allSkills).size, ecosystem.id).toBe(allSkills.length);
      expect(allSkills.filter((name) => (FILE_SKILLS as readonly string[]).includes(name)), ecosystem.id).toEqual([]);
      const keyed = ecosystem.connectors.core.filter(
        (name) => CATALOG.find((entry) => entry.name === name)!.connector.secrets.length > 0,
      );
      expect(keyed, ecosystem.id).toEqual([]);
      // What is ticked at first must work at once, so it needs no sign-in to anyone's account either.
      const signedIn = ecosystem.connectors.core.filter((name) => {
        const connector = CATALOG.find((entry) => entry.name === name)!.connector;
        return connector.kind === "http" && (connector.signIn || Object.keys(connector.headers).length > 0);
      });
      expect(signedIn, ecosystem.id).toEqual([]);
    }
    expect(new Set(ECOSYSTEMS.map((each) => each.id)).size).toBe(ECOSYSTEMS.length);
  });
});

describe("adding an ecosystem to an agent", () => {
  let home: string;
  let daemon: Daemon;
  let client: Client;
  let omar: Client;
  const writing = ECOSYSTEMS.find((each) => each.id === "writing")!;
  const core = (ecosystem: Ecosystem) => ({
    id: ecosystem.id,
    connectors: ecosystem.connectors.core,
    skills: ecosystem.skills.core,
  });
  const instructionsOf = async (agentId: string) =>
    (await client.call<{ id: string; content: string | null }[]>("GET", `/api/agents/${agentId}/files`)).find(
      (file) => file.id === "instructions",
    )!.content ?? "";

  beforeAll(async () => {
    home = tempHome();
    daemon = await startDaemon({
      home,
      port: 0,
      keyStore: null,
      sockets: { identity: new StandInPeople({ omar: { email: "omar@example.com", name: "Omar" } }) },
    });
    client = new Client(daemon);
    omar = client.as("omar");
  });

  afterAll(async () => {
    await client.destroyAll();
    await daemon.close();
    fs.rmSync(home, { recursive: true, force: true });
  });

  it("is listed for the dashboard", async () => {
    const listed = await client.call<Ecosystem[]>("GET", "/api/ecosystems");
    expect(listed.map((each) => each.id)).toEqual(["marketing", "software-development", "writing", "research", "accounting"]);
  });

  it("gives the agent its own copy of each chosen connector and skill, and its instructions once", async () => {
    const agent = await client.createAgent({ start: false });
    // Something the agent already has is left as it is.
    await client.call("POST", "/api/skills/from-catalog", { name: "bluf" });
    await client.call("POST", `/api/agents/${agent.id}/skills`, { name: "bluf" });

    const added = await client.call<EcosystemAdded>("POST", `/api/agents/${agent.id}/ecosystems`, core(writing));
    expect(added.skills).not.toContain("bluf");
    expect(added.instructions).toBe("written");
    const after = added.agent;
    expect(after.skills).toEqual(expect.arrayContaining(writing.skills.core));
    expect(after.connectors.map((each) => each.name).sort()).toEqual([...writing.connectors.core].sort());
    const text = await instructionsOf(agent.id);
    expect(text).toContain("## Writing (from the Writing ecosystem)");
    expect(text).toContain(writing.instructions);

    // Adding it again changes nothing, and writes the instructions no second time.
    const again = await client.call<EcosystemAdded>("POST", `/api/agents/${agent.id}/ecosystems`, core(writing));
    expect(again).toMatchObject({ connectors: [], skills: [], instructions: "already" });
    expect(again.agent.skills.length).toBe(after.skills.length);
    expect((await instructionsOf(agent.id)).split("Writing ecosystem").length).toBe(2);
    // The agent keeps which ecosystems it was given, once each, for the Agents page.
    expect(after.ecosystems).toEqual(["writing"]);
    expect(again.agent.ecosystems).toEqual(["writing"]);
    expect((await client.agent(agent.id)).ecosystems).toEqual(["writing"]);
  });

  it("adds only the optional parts the person ticked", async () => {
    const agent = await client.createAgent({ start: false });
    const { agent: after } = await client.call<EcosystemAdded>("POST", `/api/agents/${agent.id}/ecosystems`, {
      id: "writing",
      connectors: ["notion"],
      skills: ["ux-copy"],
    });
    expect(after.connectors.map((each) => each.name)).toEqual(["notion"]);
    expect(after.skills).toContain("ux-copy");
    expect(after.skills).not.toContain("bluf");
  });

  it("keeps the person's own lines in the instructions, and adds the section after them", async () => {
    const agent = await client.createAgent({ start: false });
    await client.call("PUT", `/api/agents/${agent.id}/files/instructions`, { content: "My own line.\n" });
    await client.call("POST", `/api/agents/${agent.id}/ecosystems`, { id: "research", connectors: [], skills: [] });
    const text = await instructionsOf(agent.id);
    expect(text.startsWith("My own line.\n\n## Research (from the Research ecosystem)")).toBe(true);
  });

  it("leaves a workspace's connector and skill to the workspace, with its sign-in", async () => {
    const workspace = await client.call<GroupView>("POST", "/api/groups", { name: "Writers" });
    const shelf = await client.call<{ id: string }>("POST", "/api/connectors", CATALOG.find((each) => each.name === "fetch")!.connector);
    await client.call("POST", `/api/groups/${workspace.id}/connectors`, { connectorId: shelf.id });
    await client.call("POST", "/api/skills/from-catalog", { name: "teach" });
    await client.call("POST", `/api/groups/${workspace.id}/skills`, { name: "teach" });
    const agent = await client.createAgent({ groupId: workspace.id, start: false });

    const added = await client.call<EcosystemAdded>("POST", `/api/agents/${agent.id}/ecosystems`, {
      id: "writing",
      connectors: ["fetch", "markitdown"],
      skills: ["teach", "bluf"],
    });
    expect(added.connectors).toEqual(["markitdown"]);
    expect(added.skills).toEqual(["bluf"]);
    const fetch = added.agent.connectors.find((each) => each.name === "fetch");
    expect(fetch?.inherited).toBe(true);
    expect(added.agent.skills).not.toContain("teach");
    expect(added.agent.inheritedSkills).toContain("teach");
  });

  it("never puts anything on the shelf, keeps who added each connector, and needs the right to change agents", async () => {
    const workspace = await client.call<GroupView>("POST", "/api/groups", { name: "Omar's workspace" });
    await client.call("POST", `/api/groups/${workspace.id}/invitations`, { email: "omar@example.com", role: "owner" });
    await omar.call("GET", "/api/me");
    const agent = await client.createAgent({ groupId: workspace.id, start: false });
    const shelfBefore = {
      connectors: (await client.call<unknown[]>("GET", "/api/connectors")).length,
      skills: (await client.call<{ name: string }[]>("GET", "/api/skills")).map((each) => each.name).sort(),
    };

    // Omar, an Owner of the workspace but not of this Catervas, may not fill its shelf himself.
    await expect(omar.call("POST", "/api/skills/from-catalog", { name: "doublecheck" })).rejects.toMatchObject({ status: 403 });
    const added = await omar.call<EcosystemAdded>("POST", `/api/agents/${agent.id}/ecosystems`, {
      id: "research",
      connectors: ["markitdown", "deepwiki"],
      skills: ["doublecheck"],
    });
    expect(added.agent.skills).toContain("doublecheck");
    expect(added.agent.connectors.map((each) => each.name).sort()).toEqual(["deepwiki", "markitdown"]);
    // The shelf is as it was.
    expect((await client.call<unknown[]>("GET", "/api/connectors")).length).toBe(shelfBefore.connectors);
    expect((await client.call<{ name: string }[]>("GET", "/api/skills")).map((each) => each.name).sort()).toEqual(shelfBefore.skills);

    const changes = await client.call<{ connector: string; change: string; name: string }[]>(
      "GET",
      `/api/agents/${agent.id}/connection-changes`,
    );
    expect(changes.map((each) => [each.connector, each.change, each.name]).sort()).toEqual([
      ["deepwiki", "added", "Omar"],
      ["markitdown", "added", "Omar"],
    ]);

    // As a Member, Omar may not add a bundle at all.
    await client.call("PUT", `/api/groups/${workspace.id}/members/omar`, { role: "member" });
    await expect(
      omar.call("POST", `/api/agents/${agent.id}/ecosystems`, { id: "writing", connectors: [], skills: ["bluf"] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("refuses what the ecosystem does not offer, an unknown ecosystem, and a connector that needs a key", async () => {
    const agent = await client.createAgent({ start: false });
    const add = (body: object) => client.call("POST", `/api/agents/${agent.id}/ecosystems`, body);
    await expect(add({ id: "writing", connectors: ["stripe"], skills: [] })).rejects.toMatchObject({ status: 400 });
    await expect(add({ id: "writing", connectors: [], skills: ["commit"] })).rejects.toMatchObject({ status: 400 });
    await expect(add({ id: "cooking", connectors: [], skills: [] })).rejects.toMatchObject({ status: 404 });
    await expect(add({ id: "research", connectors: ["firecrawl"], skills: [] })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("needs a key"),
    });
    // Nothing was given by a refused request.
    const view = await client.call<AgentView>("GET", `/api/agents/${agent.id}`);
    expect(view.connectors).toEqual([]);
  });
});
