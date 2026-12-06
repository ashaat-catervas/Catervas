import { describe, expect, it } from "vitest";
import type { MailListView, MailMessageView, MailboxView } from "@catervas/daemon";
import { MAIL_CHECK_EVERY, checkedWords, failedRead, isFolder, joinFirstPage, listKey, MailKeeper, mailBoxes, rowPerson, safeEmailPage, splitAddresses, tagWords, whenWords } from "../src/emailView";

const folders = [
  { id: "f-in", name: "Inbox", unread: 3, total: 10, wellKnown: "inbox" as const },
  { id: "f-dr", name: "Drafts", unread: 0, total: 2, wellKnown: "drafts" as const },
  { id: "f-se", name: "Sent Items", unread: 0, total: 5, wellKnown: "sentitems" as const },
  { id: "f-de", name: "Deleted Items", unread: 1, total: 1, wellKnown: "deleteditems" as const },
  { id: "f-ju", name: "Junk Email", unread: 2, total: 2, wellKnown: "junkemail" as const },
  { id: "f-cu", name: "Customers", unread: 1, total: 4 },
];

describe("the Email place's words", () => {
  it("lists the folders in the place's order, with its own lists after the Inbox", () => {
    const boxes = mailBoxes({ folders, counts: { agentDrafts: 2, waiting: 0 } });
    expect(boxes.map((each) => each.label)).toEqual(["Inbox", "Drafts by agents", "Waiting to send", "Flagged", "Sent", "Customers", "Drafts", "Deleted", "Junk"]);
    expect(boxes.find((each) => each.id === "agent-drafts")).toMatchObject({ count: 2, hot: true });
    expect(boxes.find((each) => each.id === "waiting")).toMatchObject({ count: 0, hot: false });
    // Sent and Deleted show no unread count; Junk and the person's own folders do.
    expect(boxes.find((each) => each.label === "Deleted")?.count).toBe(0);
    expect(boxes.find((each) => each.label === "Customers")?.group).toBe("own");
  });

  it("tells Outlook's folders from the place's own lists", () => {
    expect(isFolder("f-in")).toBe(true);
    expect(isFolder("waiting")).toBe(false);
    expect(isFolder("agent-drafts")).toBe(false);
  });

  it("says when an email came in a few words", () => {
    const now = new Date(2026, 10, 26, 15, 0);
    expect(whenWords(new Date(2026, 10, 25, 9, 0).toISOString(), now)).toBe("Yesterday");
    expect(whenWords(new Date(2025, 0, 2).toISOString(), now)).toMatch(/2025/);
    expect(whenWords(null, now)).toBe("");
  });

  it("names what an agent did, and whom a draft is for", () => {
    expect(tagWords({ kind: "drafted", agentName: "Ada", at: 0 })).toBe("Reply drafted by Ada");
    expect(tagWords({ kind: "waiting", agentName: "Ada", at: 0 })).toBe("Waiting for your yes");
    const draft = { from: null, to: [{ name: "Maria", email: "m@example.com" }], draft: true };
    expect(rowPerson(draft, null)).toBe("To Maria");
    expect(rowPerson({ from: { name: null, email: "kim@example.com" }, to: [], draft: false }, { wellKnown: "inbox" })).toBe("kim@example.com");
  });

  it("splits typed addresses and keeps an email's page from loading anything from the internet", () => {
    expect(splitAddresses("a@x.com, b@y.com;c@z.com  ")).toEqual(["a@x.com", "b@y.com", "c@z.com"]);
    const page = safeEmailPage('<img src="https://tracker.example/p.gif"><p>Hi</p>');
    expect(page).toContain("default-src 'none'");
    expect(page).toContain("img-src data: cid:");
    expect(page).toContain("<p>Hi</p>");
  });
});

describe("what the Email place keeps between visits", () => {
  const mailbox = (email: string | null, signedIn = true) => ({ groupId: "g", signedIn, account: { name: null, email } }) as unknown as MailboxView;
  const list = { emails: [], next: null } as unknown as MailListView;
  const message = (id: string) => ({ id }) as unknown as MailMessageView;

  it("keeps the mailbox, its lists, its emails and the place shown, each with the change it was read at", () => {
    const keeper = new MailKeeper();
    expect(keeper.view("g")).toBeNull();
    keeper.keepView("g", 3, mailbox("a@example.com"));
    keeper.keepList("g", listKey("f-in", "all", ""), 3, list);
    keeper.keepMessage("g", "m1", 3, message("m1"));
    keeper.keepPlace("g", { box: "f-in", filter: "unread", search: "invoice", openId: "m1" });
    expect(keeper.view("g")?.at).toBe(3);
    expect(keeper.list("g", listKey("f-in", "all", ""))?.value).toBe(list);
    expect(keeper.list("g", listKey("f-in", "unread", ""))).toBeNull();
    expect(keeper.message("g", "m1")?.value.id).toBe("m1");
    expect(keeper.place("g")).toEqual({ box: "f-in", filter: "unread", search: "invoice", openId: "m1" });
    // Another workspace keeps its own.
    expect(keeper.view("other")).toBeNull();
    keeper.forgetMessage("g", "m1");
    expect(keeper.message("g", "m1")).toBeNull();
  });

  it("forgets what it read when the mailbox is signed out or signed in to another account", () => {
    const keeper = new MailKeeper();
    keeper.keepView("g", 1, mailbox("a@example.com"));
    keeper.keepList("g", "k", 1, list);
    keeper.keepMessage("g", "m1", 1, message("m1"));
    keeper.keepPlace("g", { box: "f-in", filter: "unread", search: "invoice", openId: "m1" });
    keeper.keepView("g", 2, mailbox("a@example.com"));
    expect(keeper.list("g", "k")).not.toBeNull();
    keeper.keepView("g", 3, mailbox("b@example.com"));
    expect(keeper.list("g", "k")).toBeNull();
    expect(keeper.message("g", "m1")).toBeNull();
    expect(keeper.place("g")).toEqual({ box: null, filter: "all", search: "", openId: null });
    keeper.keepList("g", "k", 3, list);
    keeper.keepView("g", 4, mailbox(null, false));
    expect(keeper.list("g", "k")).toBeNull();
  });

  it("keeps only the fifty emails opened last", () => {
    const keeper = new MailKeeper();
    for (let at = 0; at < 55; at++) keeper.keepMessage("g", `m${at}`, 0, message(`m${at}`));
    keeper.keepMessage("g", "m10", 0, message("m10"));
    keeper.keepMessage("g", "m55", 0, message("m55"));
    expect(keeper.message("g", "m5")).toBeNull();
    expect(keeper.message("g", "m4")).toBeNull();
    expect(keeper.message("g", "m6")).not.toBeNull();
    expect(keeper.message("g", "m10")).not.toBeNull();
    expect(keeper.message("g", "m55")).not.toBeNull();
  });

  it("checks a signed-in mailbox once a minute, open or not", () => {
    const keeper = new MailKeeper();
    expect(keeper.due("g", 0, 0, true)).toBeNull();
    keeper.keepView("g", 0, mailbox("a@example.com"), 1000);
    keeper.keepChecked("g", 1000);
    expect(keeper.due("g", 0, 1000 + 59_999, true)).toBeNull();
    expect(keeper.due("g", 0, 1000 + 59_999, false)).toBeNull();
    expect(keeper.due("g", 0, 1000 + MAIL_CHECK_EVERY, true)).toEqual({ fresh: true, message: false });
    expect(keeper.due("g", 0, 1000 + MAIL_CHECK_EVERY, false)).toEqual({ fresh: true, message: false });
    expect(keeper.groups()).toEqual(["g"]);
    // A mailbox signed out is not checked.
    keeper.keepView("g", 1, mailbox(null, false), 2000);
    expect(keeper.due("g", 1, 10 * MAIL_CHECK_EVERY, false)).toBeNull();
  });

  it("reads what coming back would show as soon as it changed, while the place is closed", () => {
    const keeper = new MailKeeper();
    keeper.keepView("g", 2, mailbox("a@example.com"), 1000);
    keeper.keepChecked("g", 1000);
    keeper.keepPlace("g", { box: "f-in", filter: "all", search: "", openId: "m1" });
    keeper.keepList("g", listKey("f-in", "all", ""), 2, list, 1000);
    keeper.keepMessage("g", "m1", 2, message("m1"), 1000);
    expect(keeper.due("g", 2, 2000, false)).toBeNull();
    // A change made through Catervas: the open place reads it itself, a closed place has it read in the background.
    expect(keeper.due("g", 3, 2000, true)).toBeNull();
    expect(keeper.due("g", 3, 2000, false)).toEqual({ fresh: false, message: true });
    keeper.keepView("g", 3, mailbox("a@example.com"), 2000);
    keeper.keepList("g", listKey("f-in", "all", ""), 3, list, 2000);
    keeper.keepMessage("g", "m1", 3, message("m1"), 2000);
    expect(keeper.due("g", 3, 2000, false)).toBeNull();
  });

  it("shows a kept list without reading it while it is newer than the last check", () => {
    const keeper = new MailKeeper();
    const inbox = listKey("f-in", "all", "");
    const sent = listKey("f-sent", "all", "");
    keeper.keepList("g", inbox, 1, list, 1000);
    keeper.keepList("g", sent, 1, list, 1000);
    expect(keeper.listFresh("g", inbox, 1)).toBe(true);
    expect(keeper.listFresh("g", inbox, 2)).toBe(false);
    expect(keeper.listFresh("g", listKey("f-in", "unread", ""), 1)).toBe(false);
    // The check a minute later reads the Inbox shown, not the Sent folder.
    keeper.keepList("g", inbox, 1, list, 61_000);
    keeper.keepChecked("g", 61_000);
    expect(keeper.listFresh("g", inbox, 1)).toBe(true);
    expect(keeper.listFresh("g", sent, 1)).toBe(false);
  });

  it("keeps the emails shown with Read more when the first page is read again", () => {
    const email = (id: string) => ({ id }) as unknown as MailListView["emails"][number];
    const page = (ids: string[], next: string | null) => ({ box: "f-in", emails: ids.map(email), next }) as MailListView;
    const kept = (value: MailListView, at = 4) => ({ at, read: 0, value });
    const longer = kept(page(["a", "b", "c", "d", "e", "f"], "p3"));
    // One new email came: the first page ends one email earlier, and the rest below stays.
    const joined = joinFirstPage(page(["n", "a", "b"], "p2"), longer, 4);
    expect(joined.emails.map((each) => each.id)).toEqual(["n", "a", "b", "c", "d", "e", "f"]);
    expect(joined.next).toBe("p3");
    // So many new emails came that the first page shares nothing with what was kept: the list starts again.
    expect(joinFirstPage(page(["x", "y", "z"], "p2"), longer, 4).emails.map((each) => each.id)).toEqual(["x", "y", "z"]);
    // Nothing was read beyond the first page, or the first page is the whole folder.
    expect(joinFirstPage(page(["n", "a", "b"], "p2"), kept(page(["a", "b", "c"], "p2")), 4).emails).toHaveLength(3);
    expect(joinFirstPage(page(["n", "a"], null), longer, 4).emails.map((each) => each.id)).toEqual(["n", "a"]);
    expect(joinFirstPage(page(["n", "a"], "p2"), null, 4).emails).toHaveLength(2);
    // Something changed through Catervas since the longer list was read, such as an email below the first page
    // opened or archived: the emails below may be out of date, so the list starts again from its first page.
    const after = joinFirstPage(page(["a", "b", "c"], "p2"), longer, 5);
    expect(after.emails.map((each) => each.id)).toEqual(["a", "b", "c"]);
    expect(after.next).toBe("p2");
  });

  it("keeps the mailbox shown, with a note, when Microsoft did not answer", () => {
    const keeper = new MailKeeper();
    const good = { ...mailbox("a@example.com"), folders: [{ id: "f-in" }], note: null } as unknown as MailboxView;
    keeper.keepView("g", 1, good);
    keeper.keepList("g", "k", 1, list);
    keeper.keepPlace("g", { box: "f-in", filter: "all", search: "", openId: "m1" });
    const failed = { groupId: "g", signedIn: true, account: null, folders: [], note: "Catervas could not read the mailbox just now." } as unknown as MailboxView;
    expect(failedRead(failed)).toBe(true);
    expect(failedRead(good)).toBe(false);
    keeper.keepView("g", 2, failed);
    expect(keeper.view("g")?.value.folders).toHaveLength(1);
    expect(keeper.view("g")?.value.account?.email).toBe("a@example.com");
    expect(keeper.view("g")?.value.note).toBe("Catervas could not read the mailbox just now.");
    expect(keeper.list("g", "k")).not.toBeNull();
    expect(keeper.place("g").box).toBe("f-in");
    // A sign-in Microsoft ended is kept, so that the place says so, and what was read is forgotten.
    keeper.keepView("g", 3, { ...failed, signedIn: false } as MailboxView);
    expect(keeper.view("g")?.value.signedIn).toBe(false);
    expect(keeper.list("g", "k")).toBeNull();
  });

  it("says when the mailbox was last checked", () => {
    const now = 10 * 3_600_000;
    expect(checkedWords(null, now)).toBe("");
    expect(checkedWords(now - 20_000, now)).toBe("Checked just now");
    expect(checkedWords(now - 60_000, now)).toBe("Checked a minute ago");
    expect(checkedWords(now - 5 * 60_000, now)).toBe("Checked 5 minutes ago");
    expect(checkedWords(now - 3_600_000, now)).toBe("Checked an hour ago");
    expect(checkedWords(now - 3 * 3_600_000, now)).toBe("Checked 3 hours ago");
  });
});
