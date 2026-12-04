import { describe, expect, it } from "vitest";
import { addDrawing, BoardDoc, buildWorkflow, checkWorkflow, DrawingInput, EMPTY_BOARD, JobInput, type BoardItem } from "@catervas/core";
import {
  addStep,
  BoardHistory,
  linkLabel,
  linkSides,
  newWorkflow,
  scheduleWords,
  facingSides,
  newArrow,
  newItem,
  removeFromBoard,
  sameBoard,
  toDoc,
  toEdges,
  toNodes,
  fitRoute,
  followRoute,
  smoothPath,
} from "../src/board.js";

const box = (id: string, x: number, y: number): BoardItem => ({
  id,
  kind: "note",
  x,
  y,
  width: 100,
  height: 100,
  text: "",
  tone: "plain",
});

describe("putting a new thing on the whiteboard", () => {
  it("centres it on the point given and gives it a fresh id", () => {
    const one = newItem("note", { x: 500, y: 300 });
    const two = newItem("note", { x: 500, y: 300 });
    expect(one.x + one.width / 2).toBe(500);
    expect(one.y + one.height / 2).toBe(300);
    expect(one.id).not.toBe(two.id);
  });

  it("gives only a shape a shape, and makes something the board accepts", () => {
    expect(newItem("shape", { x: 0, y: 0 }, "diamond").shape).toBe("diamond");
    expect(newItem("note", { x: 0, y: 0 }).shape).toBeUndefined();
    const doc = { items: [newItem("note", { x: 0, y: 0 }), newItem("text", { x: 0, y: 0 })], arrows: [], workflows: [] };
    expect(BoardDoc.safeParse(doc).success).toBe(true);
  });
});

describe("joining two things with an arrow", () => {
  it("joins facing sides when the two are side by side", () => {
    expect(facingSides(box("a", 0, 0), box("b", 400, 30))).toEqual({ fromSide: "right", toSide: "left" });
    expect(facingSides(box("a", 400, 0), box("b", 0, 30))).toEqual({ fromSide: "left", toSide: "right" });
  });

  it("joins bottom to top when one is below the other", () => {
    expect(facingSides(box("a", 0, 0), box("b", 30, 400))).toEqual({ fromSide: "bottom", toSide: "top" });
    expect(facingSides(box("a", 0, 400), box("b", 30, 0))).toEqual({ fromSide: "top", toSide: "bottom" });
  });

  it("refuses an arrow from a thing to itself, or to something not on the board", () => {
    const doc = { items: [box("a", 0, 0), box("b", 300, 0)], arrows: [], workflows: [] };
    expect(newArrow(doc, "a", "a")).toBeNull();
    expect(newArrow(doc, "a", "gone")).toBeNull();
    expect(newArrow(doc, "a", "b")).toMatchObject({ from: "a", to: "b", fromSide: "right", toSide: "left" });
  });
});

describe("taking things off the whiteboard", () => {
  it("takes away every arrow that touched what was removed", () => {
    const doc = {
      items: [box("a", 0, 0), box("b", 300, 0), box("c", 600, 0)],
      arrows: [
        { id: "ab", from: "a", to: "b", label: "" },
        { id: "bc", from: "b", to: "c", label: "" },
        { id: "ac", from: "a", to: "c", label: "" },
      ],
      workflows: [],
    };
    const left = removeFromBoard(doc, ["b"]);
    expect(left.items.map((item) => item.id)).toEqual(["a", "c"]);
    expect(left.arrows.map((arrow) => arrow.id)).toEqual(["ac"]);
    expect(removeFromBoard(doc, [], ["ac"]).arrows.map((arrow) => arrow.id)).toEqual(["ab", "bc"]);
  });
});

describe("undo and redo on the whiteboard", () => {
  const empty = { items: [], arrows: [], workflows: [] };
  const one = { items: [box("a", 0, 0)], arrows: [], workflows: [] };
  const two = { items: [box("a", 0, 0), box("b", 300, 0)], arrows: [], workflows: [] };

  it("steps back and forward through finished changes", () => {
    const history = new BoardHistory();
    expect(history.canUndo).toBe(false);
    history.record(empty);
    history.record(one);
    expect(history.undo(two)).toEqual(one);
    expect(history.undo(one)).toEqual(empty);
    expect(history.undo(empty)).toBeNull();
    expect(history.redo(empty)).toEqual(one);
    expect(history.redo(one)).toEqual(two);
    expect(history.canRedo).toBe(false);
  });

  it("forgets what could be redone once a new change is made", () => {
    const history = new BoardHistory();
    history.record(empty);
    history.undo(one);
    expect(history.canRedo).toBe(true);
    history.record(empty);
    expect(history.canRedo).toBe(false);
  });

  it("keeps only the most recent changes", () => {
    const history = new BoardHistory(2);
    history.record(empty);
    history.record(one);
    history.record(two);
    expect(history.undo(two)).toEqual(two);
    expect(history.undo(two)).toEqual(one);
    expect(history.undo(one)).toBeNull();
  });

  it("can tell two boards apart", () => {
    expect(sameBoard(one, { items: [box("a", 0, 0)], arrows: [], workflows: [] })).toBe(true);
    expect(sameBoard(one, two)).toBe(false);
  });
});

describe("a board going to the canvas and back", () => {
  // A board as Catervas sends it back after a save: checked and filled in by the
  // daemon, with each arrow's fields in the order the daemon writes them.
  const fromDaemon = BoardDoc.parse({
    items: [box("a", 0, 0), { ...box("b", 300, 0), kind: "shape", shape: "diamond", text: "Ship?" }],
    arrows: [{ id: "ab", from: "a", to: "b", fromSide: "right", toSide: "left", label: "then" }],
  });

  it("comes back the same, so the canvas knows its own save when it returns", () => {
    const shown = toDoc(toNodes(fromDaemon), toEdges(fromDaemon));
    expect(sameBoard(shown, fromDaemon)).toBe(true);
    // The fields really are in another order; only their values decide.
    expect(JSON.stringify(shown)).not.toBe(JSON.stringify(fromDaemon));
  });

  it("still sees a real difference, such as a moved box or a new label", () => {
    const nodes = toNodes(fromDaemon);
    nodes[1] = { ...nodes[1]!, position: { x: 300, y: 200 } };
    expect(sameBoard(toDoc(nodes, toEdges(fromDaemon)), fromDaemon)).toBe(false);
    const edges = toEdges(fromDaemon);
    edges[0] = { ...edges[0]!, data: { label: "later" } };
    expect(sameBoard(toDoc(toNodes(fromDaemon), edges), fromDaemon)).toBe(false);
  });

  it("keeps a box's new size after it has been resized", () => {
    const nodes = toNodes(fromDaemon);
    nodes[0] = { ...nodes[0]!, width: 321.4, height: 150.6 };
    const item = toDoc(nodes, toEdges(fromDaemon)).items[0]!;
    expect([item.width, item.height]).toEqual([321, 151]);
  });
});

describe("workflows on the canvas", () => {
  it("starts a new workflow as Wake up joined to End, ready to run", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    expect(flow.steps.map((step) => step.kind)).toEqual(["wake", "end"]);
    expect(flow.links).toMatchObject([{ from: flow.steps[0]!.id, to: flow.steps[1]!.id, exit: "next" }]);
    expect(checkWorkflow(flow, { members: null })).toEqual([]);
  });

  it("puts a step added after another in between it and where it led", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const [wake, end] = flow.steps;
    const { workflow, stepId } = addStep(flow, "task", wake!.id);
    expect(workflow.links.map((link) => [link.from, link.to])).toEqual([
      [wake!.id, stepId],
      [stepId, end!.id],
    ]);
    // End moved down to make room, and the frame grew to hold everything.
    const movedEnd = workflow.steps.find((step) => step.id === end!.id)!;
    const task = workflow.steps.find((step) => step.id === stepId)!;
    expect(movedEnd.y).toBeGreaterThan(task.y + task.height);
    expect(workflow.height).toBeGreaterThanOrEqual(movedEnd.y + movedEnd.height);
  });

  it("joins a step added after a Check through the Check's first free way out", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const withCheck = addStep(flow, "check", flow.steps[0]!.id);
    const after = addStep(withCheck.workflow, "end", withCheck.stepId);
    // The check led to End through "yes"; the new End takes "no".
    expect(after.workflow.links.filter((link) => link.from === withCheck.stepId).map((link) => link.exit)).toEqual([
      "yes",
      "no",
    ]);
  });

  it("comes back the same from the canvas, steps placed from their frame's corner", () => {
    const flow = addStep(newWorkflow({ x: 300, y: 200 }), "check", null).workflow;
    flow.links.push({ id: "rep", from: flow.steps[2]!.id, to: flow.steps[0]!.id, exit: "yes", repeat: true, fromSide: "left", toSide: "left" });
    const doc = BoardDoc.parse({ items: [box("n", -400, 0)], arrows: [], workflows: [flow] });
    const shown = toDoc(toNodes(doc), toEdges(doc));
    expect(sameBoard(shown, doc)).toBe(true);
    // A step's position stays measured from the frame, not from the board.
    expect(shown.workflows[0]!.steps[0]!.x).toBe(flow.steps[0]!.x);
  });

  it("orders frames before their steps, which React Flow needs", () => {
    const doc = BoardDoc.parse({ items: [box("n", 0, 0)], arrows: [], workflows: [newWorkflow({ x: 0, y: 0 })] });
    const nodes = toNodes(doc);
    expect(nodes[0]!.type).toBe("workflow");
    expect(nodes.slice(1, 3).every((node) => node.parentId === nodes[0]!.id)).toBe(true);
  });

  it("removes a workflow with its steps, and a step with its arrows", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const doc = BoardDoc.parse({ items: [], arrows: [], workflows: [flow] });
    expect(removeFromBoard(doc, [flow.id]).workflows).toEqual([]);
    const left = removeFromBoard(doc, [flow.steps[1]!.id]).workflows[0]!;
    expect(left.steps).toHaveLength(1);
    expect(left.links).toEqual([]);
  });

  it("says what an arrow means and when a workflow wakes up", () => {
    expect(linkLabel({ exit: "yes", repeat: false })).toBe("yes");
    expect(linkLabel({ exit: "next", repeat: true })).toBe("repeat");
    expect(linkLabel({ exit: "reject", repeat: true })).toBe("Reject · repeat");
    expect(scheduleWords({ days: [1, 2, 3, 4, 5], time: "07:00" })).toBe("Weekdays at 07:00");
    expect(scheduleWords({ days: [0, 1, 2, 3, 4, 5, 6], time: "06:30" })).toBe("Every day at 06:30");
    expect(scheduleWords({ days: [2, 4], time: "09:00" })).toBe("Tue, Thu at 09:00");
    expect(scheduleWords({ days: [], time: "09:00" })).toBe("No days chosen");
  });
});

describe("arrows saved without their sides", () => {
  it("join the sides of their boxes that face each other, not both tops", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const bare = { ...flow, links: flow.links.map(({ fromSide: _f, toSide: _t, ...rest }) => rest) };
    const doc = BoardDoc.parse({ workflows: [bare] });
    const [edge] = toEdges(doc);
    expect([edge!.sourceHandle, edge!.targetHandle]).toEqual(["bottom", "top"]);
  });

  it("are joined on facing sides whenever a step is added", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const { workflow } = addStep(flow, "task", flow.steps[0]!.id);
    expect(workflow.links.every((link) => link.fromSide === "bottom" && link.toSide === "top")).toBe(true);
  });

  it("put a Check's second way out beside the first, not on top of it", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const check = addStep(flow, "check", flow.steps[0]!.id);
    const second = addStep(check.workflow, "end", check.stepId);
    const ends = second.workflow.steps.filter((step) => step.kind === "end");
    const [first, other] = ends;
    const overlap = !(first!.x + first!.width <= other!.x || other!.x + other!.width <= first!.x || first!.y + first!.height <= other!.y || other!.y + other!.height <= first!.y);
    expect(overlap).toBe(false);
    expect(second.workflow.width).toBeGreaterThanOrEqual(Math.max(...ends.map((end) => end.x + end.width)));
  });
});

describe("arrows that point back up", () => {
  it("go round the left of the steps, not through them", () => {
    const below = { x: 0, y: 300, width: 200, height: 60 };
    const above = { x: 0, y: 0, width: 200, height: 60 };
    expect(linkSides(below, above)).toEqual({ fromSide: "left", toSide: "left" });
    expect(linkSides(above, below)).toEqual({ fromSide: "bottom", toSide: "top" });
  });

  it("keep sides chosen by hand when a step is added elsewhere", () => {
    const flow = newWorkflow({ x: 0, y: 0 });
    const withTask = addStep(flow, "task", flow.steps[0]!.id).workflow;
    // The arrow from Wake up is routed by hand round the right.
    const routed = { ...withTask, links: withTask.links.map((link, index) => (index === 0 ? { ...link, fromSide: "right" as const, toSide: "right" as const } : link)) };
    const end = routed.steps.find((step) => step.kind === "end")!;
    const after = addStep(routed, "note", end.id).workflow;
    expect(after.links[0]).toMatchObject({ fromSide: "right", toSide: "right" });
  });
});

describe("a drawing an agent made", () => {
  it("comes back from the canvas exactly as it was saved, so an open tab never counts it as its own change", () => {
    const input = DrawingInput.parse({
      title: "Retry loop",
      boxes: [
        { id: "try", text: "Try to load" },
        { id: "check", text: "Did it work?", shape: "diamond" },
        { id: "done", text: "Done", shape: "ellipse" },
        { id: "db", text: "Orders database", shape: "database" },
        { id: "user", text: "Customer", shape: "person" },
      ],
      arrows: [
        { from: "try", to: "check" },
        { from: "check", to: "try", label: "no, retry" },
        { from: "check", to: "done", label: "yes" },
      ],
    });
    const doc = BoardDoc.parse(addDrawing(EMPTY_BOARD, "d1", input, "alice"));
    expect(toDoc(toNodes(doc), toEdges(doc))).toEqual(doc);
  });
});

describe("a job an agent described, as Catervas draws it", () => {
  it("comes back the same from the canvas, ready to run", () => {
    let count = 0;
    const flow = buildWorkflow(
      JobInput.parse({
        name: "Ticket fixer",
        schedule: { days: "weekdays", time: "09:00" },
        steps: [
          { key: "fix", kind: "task", instructions: "Fix the oldest easy ticket." },
          { key: "tests", kind: "check", instructions: "Do the tests pass?", yes: "review", no: "fix", repeat: ["no"] },
          { key: "review", kind: "ask", instructions: "Open the pull request?", approve: "end" },
          { key: "idea", kind: "note", instructions: "Later: also label the ticket." },
        ],
      }),
      { id: "w1", x: 500, y: 0, runnerId: null },
      (prefix) => `${prefix}${++count}`,
    );
    expect(checkWorkflow(flow, { members: null })).toEqual([]);
    const doc = BoardDoc.parse({ items: [], arrows: [], workflows: [flow] });
    expect(sameBoard(toDoc(toNodes(doc), toEdges(doc)), doc)).toBe(true);
    // The Repeat arrow points back up, so it runs down the left side as one drawn by hand does.
    expect(flow.links.find((link) => link.repeat)).toMatchObject({ fromSide: "left", toSide: "left" });
  });

  it("draws a branch to a step further right from the side, not down over the steps below", () => {
    let count = 0;
    const flow = buildWorkflow(
      JobInput.parse({
        name: "Morning",
        schedule: { days: "weekdays", time: "09:00" },
        steps: [
          { key: "any", kind: "check", instructions: "Any new tickets?", yes: "draft", no: "end" },
          { key: "draft", kind: "task", instructions: "Draft replies." },
          { key: "mark", kind: "task", instructions: "Mark them." },
        ],
      }),
      { id: "w1", x: 0, y: 0, runnerId: null },
      (prefix) => `${prefix}${++count}`,
    );
    expect(flow.links.find((link) => link.exit === "no")).toMatchObject({ fromSide: "right", toSide: "top" });
    expect(flow.links.find((link) => link.exit === "yes")).toMatchObject({ fromSide: "bottom", toSide: "top" });
  });
});

describe("a tidy drawing on the canvas", () => {
  const drawing = () =>
    BoardDoc.parse(
      addDrawing(
        EMPTY_BOARD,
        "d1",
        DrawingInput.parse({
          title: "Shop",
          groups: [{ id: "data", title: "Where data is kept" }],
          boxes: [
            { id: "api", text: "Shop service" },
            { id: "db", text: "Orders", shape: "database", group: "data" },
            { id: "files", text: "Photos", shape: "bucket", group: "data" },
          ],
          arrows: [
            { from: "api", to: "db", label: "save order" },
            { from: "db", to: "files" },
          ],
        }),
        "alice",
      ),
    );

  it("puts a group before its boxes, which sit inside it, and comes back unchanged", () => {
    const doc = drawing();
    const nodes = toNodes(doc);
    const group = nodes.findIndex((node) => node.id === "d1.data");
    const box = nodes.find((node) => node.id === "d1-db")!;
    expect(nodes[group]!.type).toBe("area");
    expect(box.parentId).toBe("d1.data");
    expect(nodes.indexOf(box)).toBeGreaterThan(group);
    expect(toDoc(nodes, toEdges(doc))).toEqual(doc);
  });

  it("moves an arrow's path with its boxes when both moved together, and drops it when only one moved", () => {
    const doc = drawing();
    const arrow = doc.arrows.find((each) => each.from === "d1-db")!;
    const moved = (dx: number, ids: string[]) => doc.items.map((item) => (ids.includes(item.id) ? { ...item, x: item.x + dx } : item));
    // Both boxes, as when their group is moved.
    const together = fitRoute(arrow, moved(50, ["d1-db", "d1-files"]));
    expect(together.route!.points[0]!.x).toBe(arrow.route!.points[0]!.x + 50);
    expect(together.route!.points.at(-1)!.x).toBe(arrow.route!.points.at(-1)!.x + 50);
    // One box only: the path no longer fits, and the arrow becomes a plain curve.
    expect(fitRoute(arrow, moved(50, ["d1-db"])).route).toBeUndefined();
    // Nothing moved: nothing changes.
    expect(fitRoute(arrow, doc.items)).toBe(arrow);
  });

  it("leaves a box in place, outside any group, when its group is deleted", () => {
    const doc = drawing();
    const left = removeFromBoard(doc, ["d1.data"]);
    expect(left.items.find((item) => item.id === "d1-db")).toMatchObject({ x: doc.items.find((item) => item.id === "d1-db")!.x });
    expect(left.items.find((item) => item.id === "d1-db")!.group).toBeUndefined();
    expect(BoardDoc.safeParse(left).success).toBe(true);
  });

  it("draws the path as a smooth line from end to end, or as a plain curve while one end is dragged", () => {
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBe("M0,0 L10,0");
    const curve = smoothPath([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }]);
    expect(curve.startsWith("M0,0")).toBe(true);
    expect(curve.endsWith("L100,50")).toBe(true);
    const route = { points: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 50 }], label: { x: 50, y: 0 } };
    const followed = followRoute(route, { x: 3, y: 0 }, { x: 103, y: 50 });
    expect(followed!.path.startsWith("M3,0")).toBe(true);
    expect(followed!.label).toEqual({ x: 53, y: 0 });
    expect(followRoute(route, { x: 0, y: 0 }, { x: 200, y: 50 })).toBeNull();
    // From a right side to a left side, each end sits about 4.5 pixels outside its box, as the canvas measures it.
    expect(followRoute(route, { x: 4, y: 0 }, { x: 95.5, y: 50 })).not.toBeNull();
  });
});

describe("the whiteboard's pictures and logos", () => {
  it("has a picture and a name for every symbol, and lists each one once in the chooser", async () => {
    const { BoardShape, PLAIN_SHAPES } = await import("@catervas/core");
    const { SYMBOL_PICTURES } = await import("../src/symbolPictures.js");
    const { SHAPE_NAMES } = await import("../src/board.js");
    const symbols = BoardShape.options.filter((shape) => !PLAIN_SHAPES.includes(shape));
    for (const shape of symbols) {
      expect(SHAPE_NAMES[shape], shape).toBeTruthy();
      if (shape !== "logo") expect((SYMBOL_PICTURES as Record<string, string>)[shape], shape).toMatch(/^<(path|rect|circle|ellipse)/);
    }
    // A picture may hold no ids, which would collide between two pictures on one page, and nothing that runs.
    for (const [shape, picture] of Object.entries(SYMBOL_PICTURES)) {
      expect(picture, shape).not.toMatch(/\sid=|<script|\son[a-z]+=|href|url\(/i);
    }
  });

  it("lists every symbol once in the chooser's sections", async () => {
    const { BoardShape, PLAIN_SHAPES } = await import("@catervas/core");
    const { SYMBOL_SECTIONS } = await import("../src/shapes.js");
    const listed = SYMBOL_SECTIONS.flatMap((section) => section.shapes);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(BoardShape.options.filter((shape) => !PLAIN_SHAPES.includes(shape)).sort());
  });

  it("has a clean picture file for every technology logo", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { TECH_LOGOS } = await import("@catervas/core");
    const folder = path.join(import.meta.dirname, "../public/logos");
    const files = fs.readdirSync(folder).filter((file) => file.endsWith(".svg"));
    // The folder also holds the connectors' logos, so every technology logo must have a file, and every file in the
    // folder, a connector's included, must be clean.
    const missing = TECH_LOGOS.map((logo) => `${logo.id}.svg`).filter((file) => !files.includes(file));
    expect(missing).toEqual([]);
    for (const file of files) {
      const svg = fs.readFileSync(path.join(folder, file), "utf8");
      expect(svg, file).toMatch(/^<svg[^>]*viewBox=/);
      expect(svg, file).not.toMatch(/<script|<foreignObject|\son[a-z]+\s*=|javascript:|(?:href|src)\s*=\s*["'](?!#)/i);
      expect(svg.length, file).toBeLessThan(40_000);
    }
  });

  it("keeps a drawing's arrow paths for boxes drawn as pictures until a box moves", () => {
    const doc = addDrawing(
      EMPTY_BOARD,
      "d1",
      DrawingInput.parse({
        title: "t",
        boxes: [
          { id: "a", text: "API", shape: "server", logo: "nodejs" },
          { id: "b", text: "Photos", shape: "bucket" },
        ],
        arrows: [{ from: "a", to: "b" }],
      }),
      "Ada",
    );
    expect(fitRoute(doc.arrows[0]!, doc.items).route).toEqual(doc.arrows[0]!.route);
    const moved = doc.items.map((item) => (item.id === "d1-b" ? { ...item, y: item.y + 80 } : item));
    expect(fitRoute(doc.arrows[0]!, moved).route).toBeUndefined();
  });
});
