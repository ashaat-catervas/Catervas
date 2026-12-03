import { describe, expect, it } from "vitest";
import { publishedPorts } from "../src/docker.js";

describe("the ports Docker has published", () => {
  it("are read from each container's line, ranges included, and only on this machine's side", () => {
    expect(publishedPorts("127.0.0.1:21000-21002->21000-21002/tcp, 127.0.0.1:33831->7700/tcp")).toEqual([
      21000, 21001, 21002, 33831,
    ]);
    expect(publishedPorts("0.0.0.0:8080->80/tcp, [::]:8080->80/tcp")).toEqual([8080, 8080]);
    expect(publishedPorts("")).toEqual([]);
    // A port a container exposes without publishing it holds nothing on this machine.
    expect(publishedPorts("7700/tcp")).toEqual([]);
  });
});
