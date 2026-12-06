import { describe, expect, it } from "vitest";
import {
  addDrawing,
  arrange,
  BoardDoc,
  boxSize,
  describeBoard,
  DrawingInput,
  EMPTY_BOARD,
  mergeBoards,
  removeDrawing,
  replaceDrawing,
  sideMiddle,
  drawingsOf,
  findLogo,
  isPictureShape,
  LOGO_IDS,
  logoProblems,
  nearestLogos,
  PICTURE,
  pictureFrame,
  PLAIN_SHAPES,
  TECH_LOGOS,
  BoardShape,
  type BoardItem,
} from "../src/index.js";

const input = (raw: unknown) => DrawingInput.parse(raw);
const box = (id: string, text = id) => ({ id, text });

describe("arranging a drawing", () => {
  it("puts a chain in columns from left to right", () => {
    const { boxes } = arrange(input({ title: "t", boxes: [box("a"), box("b"), box("c")], arrows: [{ from: "a", to: "b" }, { from: "b", to: "c" }] }));
    expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
    expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);
    expect(new Set(boxes.map((each) => each.y + each.height / 2)).size).toBe(1);
  });

  it("puts a split side by side and joins it again further on", () => {
    const { boxes } = arrange(
      input({
        title: "t",
        boxes: [box("start"), box("left"), box("right"), box("end")],
        arrows: [
          { from: "start", to: "left" },
          { from: "start", to: "right" },
          { from: "left", to: "end" },
          { from: "right", to: "end" },
        ],
      }),
    );
    const [start, left, right, end] = boxes;
    expect(left!.x).toBe(right!.x);
    expect(left!.y).not.toBe(right!.y);
    expect(end!.x).toBeGreaterThan(left!.x);
    expect(start!.x).toBeLessThan(left!.x);
  });

  it("puts a second source just before the box it feeds, not at the start", () => {
    const { boxes } = arrange(
      input({
        title: "t",
        boxes: [box("read"), box("clean"), box("convert"), box("rates")],
        arrows: [
          { from: "read", to: "clean" },
          { from: "clean", to: "convert" },
          { from: "rates", to: "convert" },
        ],
      }),
    );
    const [, clean, , rates] = boxes;
    expect(rates!.x).toBe(clean!.x);
  });

  it("draws top to bottom when asked", () => {
    const { boxes } = arrange(input({ title: "t", direction: "down", boxes: [box("a"), box("b")], arrows: [{ from: "a", to: "b" }] }));
    expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y);
    expect(boxes[0]!.x + boxes[0]!.width / 2).toBe(boxes[1]!.x + boxes[1]!.width / 2);
  });

  it("allows an arrow that points back without going round for ever", () => {
    const { boxes, arrows } = arrange(
      input({
        title: "t",
        boxes: [box("try"), box("check"), box("done")],
        arrows: [
          { from: "try", to: "check" },
          { from: "check", to: "try", label: "retry" },
          { from: "check", to: "done" },
        ],
      }),
    );
    // The arrow back still has a path of its own, with room for its words.
    expect(arrows[1]!.points.length).toBeGreaterThanOrEqual(2);
    expect(arrows[1]!.label).toBeDefined();
    expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
    expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);
  });

  it("arranges a circle with no start, and boxes that nothing joins", () => {
    const { boxes } = arrange(
      input({ title: "t", boxes: [box("a"), box("b"), box("alone")], arrows: [{ from: "a", to: "b" }, { from: "b", to: "a" }] }),
    );
    expect(boxes).toHaveLength(3);
    expect(boxes.every((each) => Number.isFinite(each.x) && Number.isFinite(each.y))).toBe(true);
  });

  it("makes a box with more words larger, within limits", () => {
    const short = boxSize({ text: "Load", shape: "rounded" });
    const long = boxSize({ text: "Load every order from the shop into the warehouse, then check the totals add up".repeat(3), shape: "rounded" });
    expect(long.height).toBeGreaterThan(short.height);
    expect(long.width).toBeLessThanOrEqual(280);
    expect(boxSize({ text: "Load", shape: "diamond" }).width).toBeGreaterThan(short.width);
  });

  it("takes every system symbol, and gives each room for its outline", () => {
    const plain = boxSize({ text: "Orders", shape: "rounded" });
    for (const shape of ["database", "bucket", "cloud", "person"] as const) {
      const size = boxSize({ text: "Orders", shape });
      expect(size.height, shape).toBeGreaterThan(plain.height);
    }
    const doc = addDrawing(
      EMPTY_BOARD,
      "d1",
      input({
        title: "Shop",
        boxes: ["database", "bucket", "queue", "cloud", "document", "person"].map((shape) => ({ id: shape, text: shape, shape })),
      }),
      "alice",
    );
    expect(doc.items.filter((item) => item.kind === "shape").map((item) => item.shape)).toEqual([
      "database",
      "bucket",
      "queue",
      "cloud",
      "document",
      "person",
    ]);
    expect(BoardDoc.safeParse(doc).success).toBe(true);
    expect(DrawingInput.safeParse({ title: "t", boxes: [{ id: "a", text: "a", shape: "spaceship" }] }).success).toBe(false);
  });

  it("takes the symbols added on 2026-11-19, such as a Durable Object, a function and a cache", () => {
    const added = ["server", "function", "durable-object", "cache", "load-balancer", "gateway", "browser", "phone", "container", "timer", "secrets", "cdn", "events"] as const;
    const plain = boxSize({ text: "Orders", shape: "rounded" });
    for (const shape of added) {
      const size = boxSize({ text: "Orders", shape });
      // Each keeps at least the room of a plain box, and more for its outline or its corner picture.
      expect(size.width * size.height, shape).toBeGreaterThan(plain.width * plain.height);
    }
    const doc = addDrawing(
      EMPTY_BOARD,
      "d2",
      input({ title: "Edge", boxes: added.map((shape) => ({ id: shape, text: shape, shape })) }),
      "alice",
    );
    expect(doc.items.filter((item) => item.kind === "shape").map((item) => item.shape)).toEqual([...added]);
    expect(BoardDoc.safeParse(doc).success).toBe(true);
  });

  it("refuses a drawing with no boxes, the same id twice, or an arrow to an unknown box", () => {
    expect(DrawingInput.safeParse({ title: "t", boxes: [] }).success).toBe(false);
    expect(DrawingInput.safeParse({ title: "t", boxes: [box("a"), box("a")] }).success).toBe(false);
    expect(DrawingInput.safeParse({ title: "t", boxes: [box("a")], arrows: [{ from: "a", to: "b" }] }).success).toBe(false);
    expect(DrawingInput.safeParse({ title: "t", boxes: [{ id: "has space", text: "x" }] }).success).toBe(false);
  });
});

describe("putting a drawing on a board", () => {
  const note: BoardItem = { id: "n", kind: "note", x: -50, y: 30, width: 200, height: 100, text: "Mine", tone: "plain" };
  const owners: BoardDoc = { items: [note], arrows: [], workflows: [] };
  const plan = input({ title: "Plan", boxes: [box("a"), box("b")], arrows: [{ from: "a", to: "b", label: "then" }] });

  it("starts an empty board at its top left, and is a valid board", () => {
    const doc = addDrawing(EMPTY_BOARD, "d1", plan, "alice");
    expect(doc.items.find((item) => item.id === "d1")).toMatchObject({ x: 0, y: 0, kind: "text", text: "Plan", by: "alice" });
    expect(BoardDoc.safeParse(doc).success).toBe(true);
  });

  it("goes to the right of what is there, level with its top", () => {
    const doc = addDrawing(owners, "d1", plan, "alice");
    const title = doc.items.find((item) => item.id === "d1")!;
    expect(title.x).toBeGreaterThan(note.x + note.width);
    expect(title.y).toBe(note.y);
    expect(doc.items.find((item) => item.id === "n")).toEqual(note);
  });

  it("is redrawn in its place and removed with the arrows joined to it", () => {
    let doc = addDrawing(owners, "d1", plan, "alice");
    const title = doc.items.find((item) => item.id === "d1")!;
    // The owner joins their note to a box of the drawing.
    doc = { ...doc, arrows: [...doc.arrows, { id: "own", from: "n", to: "d1-a", label: "" }] };
    const redrawn = replaceDrawing(doc, "d1", input({ title: "Plan 2", boxes: [box("x")] }), "alice");
    expect(redrawn.items.find((item) => item.id === "d1")).toMatchObject({ x: title.x, y: title.y, text: "Plan 2" });
    expect(redrawn.items.some((item) => item.id === "d1-a")).toBe(false);
    expect(redrawn.arrows.some((arrow) => arrow.id === "own")).toBe(false);
    const removed = removeDrawing(redrawn, "d1");
    expect(removed.items).toEqual([note]);
  });

  it("routes every arrow through the gaps, never across a box it does not join", () => {
    const doc = addDrawing(
      EMPTY_BOARD,
      "d1",
      input({
        title: "Shop",
        boxes: [box("web"), box("api"), box("queue"), box("worker"), box("db"), box("cache"), box("files"), box("mail")],
        arrows: [
          { from: "web", to: "api" },
          { from: "api", to: "queue", label: "new order" },
          { from: "queue", to: "worker" },
          { from: "api", to: "db", label: "save order" },
          { from: "api", to: "cache", label: "read feed" },
          { from: "worker", to: "db" },
          { from: "worker", to: "mail", label: "send email" },
          { from: "web", to: "files", label: "upload" },
          { from: "worker", to: "files" },
        ],
      }),
      "alice",
    );
    const boxes = doc.items.filter((item) => item.kind === "shape");
    const inside = (point: { x: number; y: number }, item: BoardItem) =>
      point.x > item.x + 2 && point.x < item.x + item.width - 2 && point.y > item.y + 2 && point.y < item.y + item.height - 2;
    for (const arrow of doc.arrows) {
      const points = arrow.route!.points;
      // Every bend of the path, and points along each straight piece between bends, stay clear of other boxes.
      for (let at = 1; at < points.length; at++) {
        for (const share of [0, 0.25, 0.5, 0.75]) {
          const point = {
            x: points[at - 1]!.x + (points[at]!.x - points[at - 1]!.x) * share,
            y: points[at - 1]!.y + (points[at]!.y - points[at - 1]!.y) * share,
          };
          for (const item of boxes) {
            if (item.id === arrow.from || item.id === arrow.to) continue;
            expect(inside(point, item), `${arrow.from} to ${arrow.to} crosses ${item.id}`).toBe(false);
          }
        }
      }
      // It starts and ends on the sides the board joins it to.
      const from = boxes.find((item) => item.id === arrow.from)!;
      expect(points[0]).toEqual(sideMiddle(from, arrow.fromSide!));
    }
    // Two boxes next to each other are joined straight across.
    expect(doc.arrows.find((each) => each.from === "d1-web" && each.to === "d1-api")).toMatchObject({ fromSide: "right", toSide: "left" });
    // Every arrow with words has a place for them.
    for (const arrow of doc.arrows.filter((each) => each.label)) expect(arrow.route!.label).toBeDefined();
  });

  it("never lets two groups overlap, even when a group's parts come at different points of the flow", () => {
    // As real Claude Code grouped an online shop: by what each part is, not by when it acts.
    const doc = addDrawing(
      EMPTY_BOARD,
      "d1",
      input({
        title: "Shop",
        groups: [
          { id: "people", title: "People" },
          { id: "apps", title: "Our apps" },
          { id: "data", title: "Where data is kept" },
          { id: "outside", title: "Outside services" },
        ],
        boxes: [
          { id: "customer", text: "Customer", shape: "person", group: "people" },
          { id: "web", text: "Shop website", group: "apps" },
          { id: "api", text: "Shop server", group: "apps" },
          { id: "mailer", text: "Email sender", group: "apps" },
          { id: "db", text: "Orders", shape: "database", group: "data" },
          { id: "photos", text: "Photos", shape: "bucket", group: "data" },
          { id: "queue", text: "Emails waiting", shape: "queue", group: "data" },
          { id: "pay", text: "Card payments", shape: "cloud", group: "outside" },
          { id: "cdn", text: "Photo delivery", shape: "cloud", group: "outside" },
          { id: "mail", text: "Email service", shape: "cloud", group: "outside" },
        ],
        arrows: [
          { from: "customer", to: "web", label: "browse and order" },
          { from: "web", to: "api" },
          { from: "web", to: "pay", label: "card details" },
          { from: "pay", to: "api", label: "payment confirmed" },
          { from: "web", to: "cdn", label: "load photos" },
          { from: "cdn", to: "photos" },
          { from: "api", to: "db", label: "products, orders" },
          { from: "api", to: "queue", label: "order paid" },
          { from: "queue", to: "mailer" },
          { from: "mailer", to: "mail" },
          { from: "mail", to: "customer", label: "confirmation" },
        ],
      }),
      "alice",
    );
    const frames = doc.items.filter((item) => item.kind === "group");
    expect(frames).toHaveLength(4);
    const overlap = (a: BoardItem, b: BoardItem) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    for (const a of frames) for (const b of frames) if (a !== b) expect(overlap(a, b), `${a.text} and ${b.text}`).toBe(false);
    // And every box is inside its own frame.
    for (const item of doc.items.filter((each) => each.group)) {
      const frame = frames.find((each) => each.id === item.group)!;
      expect(item.x >= frame.x && item.x + item.width <= frame.x + frame.width, item.id).toBe(true);
    }
  });

  it("routes arrows between groups around the boxes they do not join, and keeps their words apart", () => {
    // As a real agent drew a checkout on staging on 30 November 2026: three arrows between the same two groups had
    // their words in one spot, and arrows from group to group ran across other boxes' pictures and words.
    const layout = arrange(
      input({
        title: "Checkout",
        groups: [
          { id: "people", title: "People" },
          { id: "apps", title: "Our apps" },
          { id: "data", title: "Where data is kept" },
          { id: "outside", title: "Outside services" },
        ],
        boxes: [
          { id: "customer", text: "Customer", shape: "person", group: "people" },
          { id: "web", text: "Shop website", shape: "browser", group: "apps" },
          { id: "api", text: "Checkout server", shape: "server", group: "apps" },
          { id: "worker", text: "Order worker", shape: "container", group: "apps" },
          { id: "db", text: "Orders", shape: "database", group: "data" },
          { id: "queue", text: "Orders waiting", shape: "queue", group: "data" },
          { id: "cache", text: "Carts", shape: "cache", group: "data" },
          { id: "pay", text: "Card payments", shape: "cloud", group: "outside" },
          { id: "mail", text: "Email service", shape: "cloud", group: "outside" },
        ],
        arrows: [
          { from: "customer", to: "web", label: "checkout" },
          { from: "web", to: "api" },
          { from: "api", to: "cache", label: "read cart" },
          { from: "api", to: "db", label: "save" },
          { from: "api", to: "queue", label: "new order" },
          { from: "worker", to: "db", label: "mark paid" },
          { from: "queue", to: "worker" },
          { from: "api", to: "pay", label: "charge card" },
          { from: "pay", to: "worker", label: "paid" },
          { from: "worker", to: "mail", label: "send receipt" },
          { from: "mail", to: "customer", label: "receipt" },
        ],
      }),
    );
    const ids = ["customer", "web", "api", "worker", "db", "queue", "cache", "pay", "mail"];
    const arrows = [
      ["customer", "web"], ["web", "api"], ["api", "cache"], ["api", "db"], ["api", "queue"], ["worker", "db"],
      ["queue", "worker"], ["api", "pay"], ["pay", "worker"], ["worker", "mail"], ["mail", "customer"],
    ] as const;
    const labels = ["checkout", "", "read cart", "save", "new order", "mark paid", "", "charge card", "paid", "send receipt", "receipt"];
    const boxAt = (id: string) => layout.boxes[ids.indexOf(id)]!;
    const inside = (point: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }) =>
      point.x > b.x + 2 && point.x < b.x + b.width - 2 && point.y > b.y + 2 && point.y < b.y + b.height - 2;
    layout.arrows.forEach((arrow, at) => {
      const [from, to] = arrows[at]!;
      for (let step = 1; step < arrow.points.length; step++) {
        for (const share of [0, 0.25, 0.5, 0.75]) {
          const point = {
            x: arrow.points[step - 1]!.x + (arrow.points[step]!.x - arrow.points[step - 1]!.x) * share,
            y: arrow.points[step - 1]!.y + (arrow.points[step]!.y - arrow.points[step - 1]!.y) * share,
          };
          for (const id of ids) {
            if (id === from || id === to) continue;
            expect(inside(point, boxAt(id)), `${from} to ${to} crosses ${id}`).toBe(false);
          }
        }
      }
    });
    // No two arrows' words sit on top of each other, and no words sit on a box.
    const rect = (at: number) => {
      const centre = layout.arrows[at]!.label!;
      const width = labels[at]!.length * 7 + 12;
      return { x: centre.x - width / 2, y: centre.y - 10, width, height: 20 };
    };
    const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const worded = labels.map((label, at) => (label ? at : -1)).filter((at) => at >= 0);
    for (const at of worded) {
      expect(layout.arrows[at]!.label, labels[at]).toBeDefined();
      for (const other of worded) if (other > at) expect(overlap(rect(at), rect(other)), `"${labels[at]}" and "${labels[other]}"`).toBe(false);
      for (const id of ids) expect(overlap(rect(at), boxAt(id)), `"${labels[at]}" on ${id}`).toBe(false);
    }
  });

  it("keeps the boxes of a group together, inside a frame with its title", () => {
    const doc = addDrawing(
      EMPTY_BOARD,
      "d1",
      input({
        title: "Shop",
        groups: [{ id: "data", title: "Where data is kept" }],
        boxes: [box("api"), { id: "db", text: "Orders", shape: "database", group: "data" }, { id: "files", text: "Photos", shape: "bucket", group: "data" }],
        arrows: [
          { from: "api", to: "db" },
          { from: "api", to: "files" },
        ],
      }),
      "alice",
    );
    const frame = doc.items.find((item) => item.kind === "group")!;
    expect(frame).toMatchObject({ id: "d1.data", text: "Where data is kept", drawing: "d1", by: "alice" });
    const members = doc.items.filter((item) => item.group === frame.id);
    expect(members.map((item) => item.id)).toEqual(["d1-db", "d1-files"]);
    for (const item of members) {
      expect(item.x).toBeGreaterThanOrEqual(frame.x);
      expect(item.x + item.width).toBeLessThanOrEqual(frame.x + frame.width);
      // Below the title.
      expect(item.y).toBeGreaterThanOrEqual(frame.y + 30);
      expect(item.y + item.height).toBeLessThanOrEqual(frame.y + frame.height);
    }
    // The frame comes before its boxes, so it is drawn behind them.
    expect(doc.items.indexOf(frame)).toBeLessThan(doc.items.indexOf(members[0]!));
    expect(describeBoard(doc).drawings[0]).toMatchObject({
      groups: [{ id: "data", title: "Where data is kept" }],
      boxes: expect.arrayContaining([expect.objectContaining({ id: "db", group: "data" })]),
    });
    expect(BoardDoc.safeParse(doc).success).toBe(true);
    // A box in a group nobody named is refused, with the reason.
    const refused = DrawingInput.safeParse({ title: "t", boxes: [{ id: "a", text: "a", group: "nowhere" }] });
    expect(refused.success).toBe(false);
  });

  it("is read back with the agent's own ids, apart from the owner's things", () => {
    const doc = addDrawing(owners, "d1", plan, "alice");
    const read = describeBoard(doc);
    expect(read.drawings).toEqual([
      {
        id: "d1",
        title: "Plan",
        by: "alice",
        groups: [],
        boxes: [
          { id: "a", text: "a", shape: "rounded", tone: "plain" },
          { id: "b", text: "b", shape: "rounded", tone: "plain" },
        ],
        arrows: [{ from: "a", to: "b", label: "then" }],
      },
    ]);
    expect(read.other.boxes).toEqual([{ id: "n", kind: "note", text: "Mine" }]);
  });
});

describe("keeping both people's changes", () => {
  const item = (id: string, text: string): BoardItem => ({ id, kind: "note", x: 0, y: 0, width: 100, height: 100, text, tone: "plain" });
  const base: BoardDoc = { items: [item("a", "A"), item("b", "B")], arrows: [{ id: "ab", from: "a", to: "b", label: "" }], workflows: [] };

  it("keeps this tab's change and an agent's drawing made meanwhile", () => {
    const mine = { ...base, items: [item("a", "A, changed"), item("b", "B")] };
    const theirs = addDrawing(base, "d1", input({ title: "Plan", boxes: [box("x")] }), "alice");
    const merged = mergeBoards(base, mine, theirs);
    expect(merged.items.find((each) => each.id === "a")!.text).toBe("A, changed");
    expect(merged.items.some((each) => each.id === "d1-x")).toBe(true);
    expect(BoardDoc.safeParse(merged).success).toBe(true);
  });

  it("keeps a deletion made here, and drops the arrow left without its box", () => {
    const mine = { ...base, items: [item("a", "A")], arrows: [] };
    const theirs = { ...base, items: [item("a", "A"), item("b", "B"), item("c", "C")] };
    const merged = mergeBoards(base, mine, theirs);
    expect(merged.items.map((each) => each.id)).toEqual(["a", "c"]);
    expect(merged.arrows).toEqual([]);
  });

  it("keeps the newer version of what this tab did not touch", () => {
    const theirs = { ...base, items: [item("a", "A by the agent"), item("b", "B")] };
    expect(mergeBoards(base, base, theirs).items[0]!.text).toBe("A by the agent");
  });
});

describe("symbols drawn as pictures, and technology logos", () => {
  it("draws every shape but the plain ones as a picture with the words under it", () => {
    for (const shape of BoardShape.options) expect(isPictureShape(shape), shape).toBe(!PLAIN_SHAPES.includes(shape));
    expect(isPictureShape("note")).toBe(false);
    expect(isPictureShape(undefined)).toBe(false);
  });

  it("sizes a picture box to hug its picture and words, and keeps the picture whole in a new box", () => {
    const one = boxSize({ text: "Orders", shape: "database" });
    const three = boxSize({ text: "Orders that are waiting for a person to check them by hand", shape: "database" });
    expect(one.width).toBeLessThanOrEqual(200);
    expect(three.width).toBeLessThanOrEqual(200);
    expect(three.height).toBeGreaterThan(one.height);
    expect(pictureFrame(one).size).toBe(PICTURE.size);
    expect(pictureFrame(three).size).toBe(PICTURE.size);
    // A box someone made small gets a smaller picture, never one smaller than 24 pixels.
    expect(pictureFrame({ width: 60, height: 50 }).size).toBe(26);
    expect(pictureFrame({ width: 20, height: 20 }).size).toBe(24);
  });

  it("joins arrows to the edges of the picture, and lays a drawing's arrows out to meet them", () => {
    const placed = { x: 100, y: 200, width: 160, height: 100, shape: "bucket" };
    const frame = pictureFrame(placed);
    expect(sideMiddle(placed, "left")).toEqual({ x: 100 + frame.x, y: 200 + frame.y + frame.size / 2 });
    expect(sideMiddle(placed, "right")).toEqual({ x: 100 + frame.x + frame.size, y: 200 + frame.y + frame.size / 2 });
    expect(sideMiddle(placed, "top")).toEqual({ x: 180, y: 200 + frame.y });
    expect(sideMiddle(placed, "bottom")).toEqual({ x: 180, y: 300 });
    expect(sideMiddle({ ...placed, shape: "rounded" }, "left")).toEqual({ x: 100, y: 250 });
    const doc = addDrawing(
      EMPTY_BOARD,
      "d1",
      input({ title: "t", boxes: [{ id: "a", text: "API", shape: "server" }, { id: "b", text: "Files", shape: "bucket" }], arrows: [{ from: "a", to: "b" }] }),
      "Ada",
    );
    const arrow = doc.arrows[0]!;
    const [from, to] = ["d1-a", "d1-b"].map((id) => doc.items.find((item) => item.id === id)!);
    expect(arrow.route!.points[0]).toEqual(sideMiddle(from!, arrow.fromSide!));
    expect(arrow.route!.points.at(-1)).toEqual(sideMiddle(to!, arrow.toSide!));
  });

  it("finds a logo by its id, its name or the usual ways of writing it", () => {
    expect(findLogo("Node.js")?.id).toBe("nodejs");
    expect(findLogo("node")?.id).toBe("nodejs");
    expect(findLogo("k8s")?.id).toBe("kubernetes");
    expect(findLogo("Postgres")?.id).toBe("postgresql");
    expect(findLogo("Cloud Run")?.id).toBe("cloud-run");
    expect(findLogo("RUST")?.id).toBe("rust");
    expect(findLogo("Amazon Web Services")?.id).toBe("aws");
    expect(findLogo("openai")).toBeNull();
    expect(nearestLogos("kubernets")).toContain("kubernetes");
    expect(nearestLogos("zzqxv")).toEqual([]);
  });

  it("keeps every logo's id and every way of writing it to one logo", () => {
    expect(new Set(LOGO_IDS).size).toBe(LOGO_IDS.length);
    const squash = (word: string) => word.toLowerCase().replace(/[^a-z0-9#+]/g, "");
    const owner = new Map<string, string>();
    for (const logo of TECH_LOGOS) {
      expect(logo.id).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(logo.source).toMatch(/^(dv|si):[a-z0-9]+(\/[a-z-]+)?$/);
      for (const word of new Set([logo.id, logo.name, ...(logo.aliases ?? [])].map(squash))) {
        expect(owner.get(word) ?? logo.id, `"${word}" names both ${owner.get(word)} and ${logo.id}`).toBe(logo.id);
        owner.set(word, logo.id);
      }
    }
  });

  it("draws a box with a logo and no shape as the logo, and keeps the logo of a symbol by its id", () => {
    const parsed = input({
      title: "t",
      boxes: [
        { id: "k", text: "Cluster", logo: "k8s" },
        { id: "s", text: "API", shape: "server", logo: "Node.js" },
        { id: "p", text: "Plain step", logo: "github" , shape: "rounded" },
        { id: "u", text: "Unknown", logo: "zzqxv" },
        { id: "l", text: "Logo with none", shape: "logo", logo: "zzqxv" },
        { id: "n", text: "Remark", shape: "note", logo: "rust" },
        { id: "e", text: "Empty logo", logo: "  " },
      ],
    });
    expect(parsed.boxes.map(({ id, shape, logo }) => [id, shape, logo])).toEqual([
      ["k", "logo", "kubernetes"],
      ["s", "server", "nodejs"],
      ["p", "rounded", "github"],
      ["u", "rounded", undefined],
      ["l", "rounded", undefined],
      ["n", "note", undefined],
      ["e", "rounded", undefined],
    ]);
    const doc = addDrawing(EMPTY_BOARD, "d1", parsed, "Ada");
    expect(doc.items.find((item) => item.id === "d1-s")).toMatchObject({ kind: "shape", shape: "server", logo: "nodejs" });
    expect(doc.items.find((item) => item.id === "d1-n")).not.toHaveProperty("logo");
    // A plain shape with a logo is taller, to hold the logo above its words.
    expect(doc.items.find((item) => item.id === "d1-p")!.height).toBeGreaterThan(boxSize({ text: "Plain step", shape: "rounded" }).height);
    expect(drawingsOf(doc)[0]!.boxes.find((each) => each.id === "s")).toMatchObject({ shape: "server", logo: "nodejs" });
    expect(BoardDoc.safeParse(doc).success).toBe(true);
  });

  it("tells the agent which logos it asked for were left off, with the nearest ones", () => {
    expect(logoProblems([{ id: "a", logo: "nodejs" }, { id: "b", logo: "k8s" }, { id: "c" }])).toEqual([]);
    const problems = logoProblems([{ id: "a", logo: "kubernets" }, { id: "n", shape: "note", logo: "rust" }]);
    expect(problems[0]).toContain('There is no logo "kubernets", so the box "a" was drawn without one.');
    expect(problems[0]).toContain("kubernetes");
    expect(problems[1]).toContain('The box "n" is a note');
    expect(logoProblems("not boxes")).toEqual([]);
  });

  it("keeps a logo it does not know on a saved board, and refuses one that is not an id", () => {
    const item = { id: "i1", kind: "shape", shape: "server", x: 0, y: 0, width: 160, height: 100, text: "", tone: "plain" };
    expect(BoardDoc.safeParse({ items: [{ ...item, logo: "a-logo-from-later" }] }).success).toBe(true);
    expect(BoardDoc.safeParse({ items: [{ ...item, logo: "<script>" }] }).success).toBe(false);
    expect(describeBoard(BoardDoc.parse({ items: [{ ...item, logo: "rust" }] })).other.boxes[0]).toMatchObject({ kind: "server", logo: "rust" });
  });

  it("shows a platform's logo on the group that holds its boxes, and reads it back", () => {
    const parsed = input({
      title: "t",
      groups: [
        { id: "k8s", title: "Kubernetes cluster", logo: "k8s" },
        { id: "cloud", title: "Cloud account", logo: "zzqxv" },
        { id: "plain", title: "Plain" },
      ],
      boxes: [
        { id: "api", text: "API", shape: "container", group: "k8s" },
        { id: "db", text: "DB", shape: "database", group: "cloud" },
        { id: "p", text: "P", group: "plain" },
      ],
    });
    expect(parsed.groups.map((group) => group.logo)).toEqual(["kubernetes", undefined, undefined]);
    const doc = addDrawing(EMPTY_BOARD, "d1", parsed, "Ada");
    expect(doc.items.find((item) => item.kind === "group" && item.text === "Kubernetes cluster")).toMatchObject({ logo: "kubernetes" });
    expect(drawingsOf(doc)[0]!.groups).toEqual([
      { id: "k8s", title: "Kubernetes cluster", logo: "kubernetes" },
      { id: "cloud", title: "Cloud account" },
      { id: "plain", title: "Plain" },
    ]);
    expect(logoProblems([], [{ id: "cloud", logo: "zzqxv" }, { id: "k8s", logo: "k8s" }])).toEqual([
      'There is no logo "zzqxv", so the group "cloud" was drawn without one.',
    ]);
  });
});
