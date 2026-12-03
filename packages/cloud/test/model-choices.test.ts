import { describe, expect, it } from "vitest";
import type { HarnessOption } from "@catervas/core";
import { modelIdsFrom, onlyUsableModels, refusedModel } from "../src/model-choices.js";

const model = (values: string[], value = values[0]!): HarnessOption => ({
  id: "model",
  name: "Model",
  description: null,
  category: "model",
  value,
  choices: values.map((each) => ({ value: each, name: each, description: null })),
});
const effort: HarnessOption = { id: "effort", name: "Effort", description: null, category: "thought_level", value: "high", choices: [{ value: "high", name: "High", description: null }] };
const values = (options: HarnessOption[]) => options.find((each) => each.id === "model")!.choices.map((each) => each.value);

describe("the models a workspace's key can use", () => {
  it("keeps Claude Code's family names when the key can use a model of that family, and the choice that names none", () => {
    // As the real Claude Code lists them with a key: by family, one of them for a long conversation.
    const listed = model(["default", "opus", "fable", "sonnet", "sonnet[1m]", "haiku", "opusplan"], "default");
    expect(values(onlyUsableModels([listed], ["claude-sonnet-5-5", "claude-haiku-5-5"]))).toEqual(["default", "sonnet", "sonnet[1m]", "haiku"]);
  });

  it("keeps a choice named by a model's id when the provider lists it or a dated version of it, and the choice in effect", () => {
    const listed = model(["claude-sonnet-5-5", "claude-opus-5-5", "claude-opus-5"], "claude-opus-5");
    expect(values(onlyUsableModels([listed], ["claude-sonnet-5-5-20261001"]))).toEqual(["claude-sonnet-5-5", "claude-opus-5"]);
  });

  it("takes nothing away without a list, and leaves the other options alone", () => {
    const listed = model(["opus", "sonnet"]);
    expect(onlyUsableModels([listed, effort], null)).toEqual([listed, effort]);
    expect(onlyUsableModels([listed, effort], ["claude-sonnet-5-5"])[1]).toBe(effort);
  });

  it("reads the provider's list, and nothing else", () => {
    expect(modelIdsFrom({ data: [{ id: "claude-sonnet-5-5" }, { id: 3 }], has_more: false })).toEqual(["claude-sonnet-5-5"]);
    expect(modelIdsFrom({ error: { message: "invalid x-api-key" } })).toBeNull();
    expect(modelIdsFrom({ data: [] })).toBeNull();
  });
});

describe("a refusal of the model", () => {
  const body = (type: string, message: string) => JSON.stringify({ type: "error", error: { type, message } });
  it("is told from the provider's other refusals", () => {
    expect(refusedModel(404, body("not_found_error", "model: claude-opus-5-5"), "opus")).toBe("claude-opus-5-5");
    expect(refusedModel(403, body("permission_error", "Your organization does not have access to this model"), "claude-opus-5-5")).toBe("claude-opus-5-5");
    expect(refusedModel(403, body("permission_error", "This endpoint is not allowed"), "claude-opus-5-5")).toBeNull();
    expect(refusedModel(400, body("invalid_request_error", "max_tokens is too large for model claude-opus-5-5"), "claude-opus-5-5")).toBeNull();
    expect(refusedModel(404, "<html>Not found</html>", "claude-opus-5-5")).toBeNull();
  });
});
