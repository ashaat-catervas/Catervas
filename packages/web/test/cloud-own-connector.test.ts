import { describe, expect, it } from "vitest";
import { EMPTY_OWN_CONNECTOR, ownConnectorBody } from "../src/CloudOwnConnector";

// Until 2026-11-25 a person could add a connector of their own only on their own computer, from the Library.
describe("adding a connector of your own to an agent in the cloud", () => {
  it("sends a service on the internet by its address, signed in from the browser unless it needs no sign-in", () => {
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, name: " My-Notes ", url: "https://mcp.notes.example/mcp" })).toEqual({
      body: { name: "my-notes", kind: "web", url: "https://mcp.notes.example/mcp", open: false },
    });
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, name: "docs", url: "https://docs.example/mcp", access: "none" })).toMatchObject({ body: { open: true } });
  });

  // Since 2026-11-27: a service that gives a key, and a program whose key is kept outside the agent's computer.
  it("sends a service's key, with the header it reads it from when one is named", () => {
    const keyed = { ...EMPTY_OWN_CONNECTOR, name: "lookup", url: "https://keyed.example/mcp", access: "key" as const, key: " secret-key-1 " };
    expect(ownConnectorBody(keyed)).toEqual({ body: { name: "lookup", kind: "web", url: "https://keyed.example/mcp", key: "secret-key-1" } });
    expect(ownConnectorBody({ ...keyed, keyHeader: "X-Api-Key" })).toMatchObject({ body: { keyHeader: "X-Api-Key" } });
    expect(ownConnectorBody({ ...keyed, key: "short" })).toHaveProperty("problem", "Paste the service's key.");
    expect(ownConnectorBody({ ...keyed, keyHeader: "two words" })).toHaveProperty("problem", expect.stringMatching(/header/));
  });

  it("sends a program whose key is kept outside, with the setting it reads and the address it calls", () => {
    const form = { ...EMPTY_OWN_CONNECTOR, kind: "program" as const, name: "maps", command: "npx", args: "-y maps-mcp", keyEnv: "MAPS_API_KEY", service: "https://API.maps.example/v1", key: "real-maps-key" };
    expect(ownConnectorBody(form)).toEqual({
      body: { name: "maps", kind: "program", command: "npx", args: ["-y", "maps-mcp"], keyEnv: "MAPS_API_KEY", service: "api.maps.example", key: "real-maps-key" },
    });
    expect(ownConnectorBody({ ...form, keyEnv: "maps_key" })).toHaveProperty("problem", expect.stringMatching(/capital letters/));
    expect(ownConnectorBody({ ...form, service: "not an address" })).toHaveProperty("problem", expect.stringMatching(/address the program calls/));
    expect(ownConnectorBody({ ...form, key: "" })).toHaveProperty("problem", "Paste the program's key.");
  });

  it("refuses a name that begins with catervas, which Catervas's own tools use", () => {
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, name: "catervas-workspace", url: "https://a.example/mcp" })).toHaveProperty("problem", expect.stringMatching(/kept for Catervas's own tools/));
  });

  it("sends a program by its command, its words and its settings", () => {
    const form = { ...EMPTY_OWN_CONNECTOR, kind: "inside" as const, name: "weather", command: "npx", args: " -y  weather-mcp ", settings: [{ name: "WEATHER_KEY", value: "k-123" }, { name: "", value: "" }] };
    expect(ownConnectorBody(form)).toEqual({ body: { name: "weather", kind: "inside", command: "npx", args: ["-y", "weather-mcp"], env: { WEATHER_KEY: "k-123" } } });
  });

  it("says in words what is still to fix", () => {
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, name: "", url: "https://a.example" })).toHaveProperty("problem", expect.stringMatching(/short name/));
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, name: "a", url: "not an address" })).toHaveProperty("problem", expect.stringMatching(/https:\/\//));
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, name: "a", url: "http://a.example/mcp" })).toHaveProperty("problem", "The address must start with https://.");
    expect(ownConnectorBody({ ...EMPTY_OWN_CONNECTOR, kind: "inside", name: "a" })).toHaveProperty("problem", expect.stringMatching(/command/));
    const lower = { ...EMPTY_OWN_CONNECTOR, kind: "inside" as const, name: "a", command: "x", settings: [{ name: "api_key", value: "1" }] };
    expect(ownConnectorBody(lower)).toHaveProperty("problem", expect.stringMatching(/capital letters/));
    const twice = { ...lower, settings: [{ name: "K", value: "1" }, { name: "K", value: "2" }] };
    expect(ownConnectorBody(twice)).toHaveProperty("problem", "The setting K is given twice.");
  });
});
