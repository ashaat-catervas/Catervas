import { env } from "cloudflare:test";
import { describeBoard } from "../../daemon/test/hosts/board.js";
import { describeFileBytes } from "../../daemon/test/hosts/file-bytes.js";
import { describePages } from "../../daemon/test/hosts/pages.js";
import { describeIdentity, describeLimits, describeUsage } from "../../daemon/test/hosts/sockets.js";
import { describeStore } from "../../daemon/test/hosts/store.js";
import { describeNoticeEngine } from "../../daemon/test/hosts/notices.js";
import type { TestHost } from "../../daemon/test/hosts/host.js";
import { STAND_IN_HEADER, StandInPeople, noLimits } from "../../daemon/src/sockets.js";
import { R2FileBytes } from "../src/file-bytes.js";
import { LoggedUsageLine } from "../src/sockets.js";
import { objectSql } from "../src/sql-object.js";
import { currentStorage } from "./in-object.js";

/** The cloud host: each workspace's database is a Durable Object's own SQLite. */
const host = {
  name: "The cloud host",
  place: () => ({ open: () => objectSql(currentStorage()), dispose: () => undefined }),
} as unknown as TestHost;

describeStore(host);
describeNoticeEngine(host);
describeBoard(host);
describePages(host);

let bucket = 0;
/** Each test's pictures go under a workspace name of their own, so tests never see each other's. */
describeFileBytes("The cloud host", () => {
  const files = new R2FileBytes(env.FILES);
  const run = `run${++bucket}_`;
  return {
    write: (groupId, id, bytes) => files.write(run + groupId, id, bytes),
    open: (groupId, id) => files.open(run + groupId, id),
    remove: (groupId, id) => files.remove(run + groupId, id),
    removeGroup: (groupId) => files.removeGroup(run + groupId),
  };
});
// The cloud package names no sign-in of its own: a deployment plugs one in. The tests use the stand-in people.
describeIdentity("The cloud host", () => ({
  identity: new StandInPeople({ ada: { email: "ada@example.com", name: "Ada" } }),
  signedIn: { headers: { [STAND_IN_HEADER]: "ada" }, cookies: {} },
  strangers: [{ headers: { [STAND_IN_HEADER]: "nobody" }, cookies: {} }],
}));
describeLimits("The cloud host", () => noLimits);
describeUsage("The cloud host", () => new LoggedUsageLine());
