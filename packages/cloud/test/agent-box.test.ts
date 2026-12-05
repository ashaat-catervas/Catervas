import { describe, expect, it } from "vitest";
import { CloudflareBox, nextSize, SIZES } from "../src/agent-box.js";

/** A stand-in for Cloudflare's container that keeps what it was started with. */
function container() {
  const started: Record<string, unknown>[] = [];
  const real = { running: false, images: { base: "image-base" }, start: (options: Record<string, unknown>) => void started.push(options) };
  return { started, box: new CloudflareBox(real as never) };
}

describe("the sizes of an agent's container", () => {
  it("start at small and step up to standard-1, then through Cloudflare's sizes", () => {
    expect(SIZES[0]).toBe("small");
    expect(nextSize("small")).toBe("standard-1");
    expect(nextSize("standard-1")).toBe("standard-2");
    expect(nextSize("standard-4")).toBeNull();
  });

  it("give Cloudflare 1 GiB and a quarter processor for small, from the image and from a snapshot, and its own names for the rest", async () => {
    const { started, box } = container();
    await box.start({ size: "small", env: {}, labels: {} });
    await box.start({ size: "small", env: {}, labels: {}, snapshot: { id: "snap-1" } });
    await box.start({ size: "standard-1", env: {}, labels: {} });
    expect(started.map((each) => each.instance)).toEqual([{ vcpu: 0.25, memoryMib: 1024, diskMb: 8000 }, { vcpu: 0.25, memoryMib: 1024, diskMb: 8000 }, "standard-1"]);
    expect(started[0]!.image).toBe("image-base");
    expect(started[1]!.containerSnapshot).toEqual({ id: "snap-1" });
  });
});
