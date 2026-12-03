import { describe, expect, it } from "vitest";
import { addressRangesUsedUp, freeSubnet, networkError } from "../src/docker.js";

const USED_UP =
  "Error response from daemon: could not find an available, non-overlapping IPv4 address pool among the defaults to assign to the network";

describe("an agent's Docker network", () => {
  it("knows when Docker's own address ranges are used up", () => {
    expect(addressRangesUsedUp(USED_UP)).toBe(true);
    expect(addressRangesUsedUp("Error response from daemon: all predefined address pools have been fully subnetted")).toBe(true);
    expect(addressRangesUsedUp("Error response from daemon: network with name x already exists")).toBe(false);
  });

  it("takes the first block of Catervas's range that no network uses", () => {
    expect(freeSubnet([])).toBe("10.213.0.0/26");
    expect(freeSubnet(["172.17.0.0/16", "10.213.0.0/26"])).toBe("10.213.0.64/26");
    expect(freeSubnet(["10.213.0.0/24"])).toBe("10.213.1.0/26");
    // A wider network that covers part of the range pushes the choice past it.
    expect(freeSubnet(["10.213.0.0/17"])).toBe("10.213.128.0/26");
    // Ranges written in another form are ignored rather than trusted.
    expect(freeSubnet(["fd00::/64"])).toBe("10.213.0.0/26");
  });

  it("gives up when the whole range is taken", () => {
    expect(freeSubnet(["10.0.0.0/8"])).toBeNull();
  });

  it("says in plain words what went wrong and what to do", () => {
    const message = networkError(USED_UP);
    expect(message).toMatch(/no addresses left for a new network/);
    expect(message).toMatch(/docker network prune/);
    expect(message).not.toMatch(/not found/);
    expect(networkError("permission denied\n")).toMatch(/would not make its network: permission denied$/);
  });
});
