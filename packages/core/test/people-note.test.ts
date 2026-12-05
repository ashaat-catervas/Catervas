import { describe, expect, it } from "vitest";
import { PEOPLE_NOTE_NAMES, peopleList, peopleNote, personOpening, personLine } from "../src/index.js";

const people = (owners: number, members: number) => [
  ...Array.from({ length: owners }, (_, at) => ({ name: `Owner ${at + 1}`, role: "owner" as const })),
  ...Array.from({ length: members }, (_, at) => ({ name: `Member ${at + 1}`, role: "member" as const })),
];

describe("the note on a workspace's people", () => {
  it("names everyone in a small workspace, in the order they came", () => {
    expect(peopleList([{ name: "Omar", role: "member" }, { name: "Ada", role: "owner" }])).toBe("Omar (Member), Ada (Owner)");
  });

  it("names the Owners and the first Members of a large workspace, and counts the rest", () => {
    const list = peopleList(people(2, 1000));
    expect(list).toContain("Owner 1 (Owner), Owner 2 (Owner), Member 1 (Member)");
    expect(list).toContain(`Member ${PEOPLE_NOTE_NAMES} (Member), and ${1000 - PEOPLE_NOTE_NAMES} more Members`);
    expect(list).not.toContain(`Member ${PEOPLE_NOTE_NAMES + 1} (`);
  });

  it("stays short at 1,000 people, where the whole list was 21,000 characters", () => {
    const note = peopleNote("Launch team", people(3, 1000));
    expect(note.length).toBeLessThan(1500);
    // The note is still found under a person's message and read back as before.
    const read = personOpening(`${personLine("Member 7", "member")}hello\n\n${note}`);
    expect(read).toMatchObject({ name: "Member 7", body: "hello", note });
  });

  it("counts one more of a kind in the singular", () => {
    expect(peopleList(people(0, PEOPLE_NOTE_NAMES + 1))).toMatch(/and 1 more Member$/);
  });
});
