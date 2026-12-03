import { randomBytes } from "node:crypto";
import type { RouteTable } from "./routes.js";
import {
  addDrawing,
  BoardName,
  BoardShape,
  describeBoard,
  drawingParts,
  drawingProblems,
  drawingsOf,
  DrawingInput,
  LOGO_IDS,
  logoProblems,
  removeDrawing,
  replaceDrawing,
  type BoardDoc,
  type BoardScope,
  type ToolKind,
} from "@catervas/core";
import { CatervasError } from "./errors.js";
import { registerMcpServer, type McpTool } from "./mcp-server.js";

/** The name under which every agent is given this connector. No other connector may use it. */
export const WHITEBOARD_CONNECTOR = "catervas-whiteboard";

const INSTRUCTIONS = `This connector reaches the whiteboards in Catervas that the person you work for looks at. Use it to draw plans, such as the parts of a data pipeline or a system of services and how they hand work to each other, so that the person can see and correct the plan before you build it.
You describe a drawing as boxes, groups and arrows; Catervas works out every size and position and places it beside what is already on the board, so you never give positions.
Each box has a short id you choose (letters, digits, - and _), its words, and a shape. The plain shapes are rounded (a step), rectangle, ellipse (a start or an end), diamond (a decision) and note (a remark beside the drawing). Every other shape is a symbol: a picture of what the part is, with the words under it, such as a database, a bucket for file storage, a program in a container or a phone app. The shape field lists every symbol and when to use it. In a drawing of a system, give each part the symbol that says what it is, and keep rounded for a step that no symbol fits.
A box can also show the logo of the technology it is built with, such as {"shape": "server", "logo": "nodejs"} or {"shape": "database", "logo": "postgresql"}: a symbol carries the logo in the corner of its picture. A box with a logo and no shape is drawn as the logo itself, which suits a part known by its product, such as Kubernetes or Stripe. Give a logo only when the technology is known; the logo field lists every logo there is, and one that is not there is left off and named in the answer. Leave tone out as a rule. In a drawing of a system that already runs, tone light draws a part that is planned but not built yet paler; never make a whole plan pale.
Groups are labelled areas that hold related boxes. List them in groups, each with an id and a title, and give each box the id of its group. Catervas keeps a group's boxes together inside a frame with its title. A group can carry a logo too, for a platform that holds its boxes, such as a Kubernetes cluster or an AWS account.
How to make a drawing easy to read:
- Group the parts by what they are, such as "People", "Our apps", "Where data is kept" and "Outside services". Three to five groups suit most systems. List the groups in the order they should be read: Catervas lays them out in that order, left to right (top to bottom with direction down).
- Keep one drawing to about 5 to 15 boxes. Draw a bigger system as an overview and then one drawing for each part that needs detail.
- List the boxes in the order things happen, starting from where the work comes in, such as a customer. Use direction right for a flow from start to finish, and down for layers, such as apps above services above data.
- Draw one arrow for each hand-over that matters, pointing the way the work or data goes. A shared database needs an arrow only from the parts that really use it.
- Label an arrow only when the words add something, in two to four words, such as "new order" or "every hour".
- Name every box in plain words, with the technical name after it if it helps, such as "Order emails (queue)". The picture already says what kind of part it is.
Rename a whiteboard with rename_whiteboard when the person asks for a new name, or when the name no longer says what is on it.
The person can move and change anything you drew. Read the board with read_whiteboard before you redraw a drawing, so that you keep their changes, their symbols and their logos.
You cannot change the person's own notes and shapes, or the jobs drawn on a board; draw beside them instead. A job is kept on its own and needs no whiteboard: where you have the catervas-workspace connection, its job tools make and change jobs, and draw one on a whiteboard only when the person asks.`;

/** What each shape is for, as the shape field of a box tells an agent. */
const SHAPE_HELP =
  "rounded (the usual: a step, or a part no symbol fits), rectangle, ellipse (a start or an end), diamond (a decision), note (a remark beside the drawing). " +
  "Symbols, each drawn as a picture with the words under it: person (a person, such as a customer or the owner), browser (a website or web app), phone (a phone app), " +
  "server (a program running all the time), worker (a background program working through jobs), function (runs when called, such as a Cloudflare Worker or an AWS Lambda), " +
  "container (a program in a container), vm (a virtual machine), durable-object (a Cloudflare Durable Object), database, cache (fast memory in front of slower data), " +
  "bucket (file storage, such as S3 or R2), disk (a disk kept for one program), warehouse (a data warehouse for reports), search (a search index), " +
  "queue (work or messages waiting their turn), events (events published to whoever subscribes, such as a topic), email (sending or receiving email), timer (something on a schedule), " +
  "gateway (the front door requests come through, such as an API gateway), load-balancer (spreads requests over several copies), cdn (a content delivery network), dns, " +
  "firewall, auth (a sign-in service), secrets (where keys and passwords are kept), ai (an AI model), monitoring (logs, metrics and alerts), " +
  "cloud (a service run by someone else, when no logo fits), document (a file or a printed report), logo (the box's logo on its own).";
const LOGO_HELP =
  'The logo of the technology this part is built with, such as "nodejs", "kubernetes", "rust", "postgresql" or "aws". Usual spellings such as "Node.js" or "k8s" are accepted too. Left out, the box has none.';

const whiteboard = {
  type: "string",
  description: "The whiteboard's id or its exact name. It may be left out when you can reach only one whiteboard.",
};
const drawing = { type: "string", description: "The drawing's id, as draw_diagram or list_whiteboards gave it." };
const drawingFields = {
  title: { type: "string", description: 'The drawing\'s title, such as "Data pipeline for the sales reports".' },
  direction: {
    type: "string",
    enum: ["right", "down"],
    description: "right draws the flow from left to right (the usual); down draws it from top to bottom.",
  },
  boxes: {
    type: "array",
    description: 'Such as [{"id": "load", "text": "Load the orders into the warehouse"}, {"id": "ok", "text": "Any rows rejected?", "shape": "diamond"}, {"id": "db", "text": "Orders database", "shape": "database"}].',
    items: {
      type: "object",
      properties: {
        id: { type: "string" },
        text: { type: "string" },
        shape: { type: "string", enum: [...BoardShape.options, "note"], description: SHAPE_HELP },
        logo: { type: "string", enum: [...LOGO_IDS], description: LOGO_HELP },
        tone: { type: "string", enum: ["plain", "light", "dark"] },
        group: { type: "string", description: "The id of the group this box is in. Optional." },
      },
      required: ["id", "text"],
    },
  },
  groups: {
    type: "array",
    description: 'Labelled areas for related boxes, such as [{"id": "data", "title": "Where data is kept"}]. Optional.',
    items: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        logo: {
          type: "string",
          enum: [...LOGO_IDS],
          description: "The logo of a platform that holds the group's boxes, such as kubernetes for a cluster or aws for an AWS account. Optional.",
        },
      },
      required: ["id", "title"],
    },
  },
  arrows: {
    type: "array",
    description: 'Such as [{"from": "extract", "to": "load", "label": "every hour"}].',
    items: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" }, label: { type: "string" } },
      required: ["from", "to"],
    },
  },
} as const;

const LIST: McpTool = {
  name: "list_whiteboards",
  description: "List the whiteboards you can reach, with their ids and names, and the drawings on each with their ids and who drew them.",
  inputSchema: { type: "object", properties: {} },
};
const READ: McpTool = {
  name: "read_whiteboard",
  description:
    "Read a whiteboard as words: each drawing with its boxes and arrows, then the person's own notes, shapes and arrows, then the jobs drawn on it, by name (under \"workflows\"). Read it again after the person says they changed something.",
  inputSchema: { type: "object", properties: { whiteboard } },
};
const CREATE: McpTool = {
  name: "create_whiteboard",
  description: "Make a new, empty whiteboard in your workspace, with a name.",
  inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
};
const RENAME: McpTool = {
  name: "rename_whiteboard",
  description: "Give a whiteboard in your workspace a new name. Its drawings, notes and jobs stay as they are.",
  inputSchema: {
    type: "object",
    properties: { whiteboard, name: { type: "string", description: "The whiteboard's new name." } },
    required: ["name"],
  },
};
const DRAW: McpTool = {
  name: "draw_diagram",
  description:
    "Draw a new drawing on a whiteboard, from a title, boxes and arrows. Catervas arranges it and puts it beside what is already there. Answers with the drawing's id.",
  inputSchema: { type: "object", properties: { whiteboard, ...drawingFields }, required: ["title", "boxes"] },
};
const REDRAW: McpTool = {
  name: "redraw_diagram",
  description:
    "Replace what is in one drawing with new boxes and arrows. The drawing keeps its place on the board. Read the board first, so that you keep what the person changed.",
  inputSchema: { type: "object", properties: { whiteboard, drawing, ...drawingFields }, required: ["drawing", "title", "boxes"] },
};
const REMOVE: McpTool = {
  name: "remove_diagram",
  description:
    "Take a drawing off the board, with everything in it. A drawing you drew goes straight away; one drawn by another agent asks the person first, unless they have given you full access.",
  inputSchema: { type: "object", properties: { whiteboard, drawing }, required: ["drawing"] },
};

/** Who is asking: an agent, and where its whiteboards are. */
export interface WhiteboardCaller {
  agentId: string;
  agentName: string;
  /** The agent's workspace, or null for an agent in no workspace, which has one whiteboard of its own. */
  groupId: string | null;
  /** True when the owner lets this agent do everything without asking. */
  fullAccess: boolean;
  /** Ask the owner to approve something. Resolves true when they allow it. */
  ask: (question: string, kind: ToolKind) => Promise<boolean>;
}

/** What the daemon does for this connector. The manager provides it. */
export interface WhiteboardHost {
  /** The whiteboards the agent can reach. */
  boards(caller: WhiteboardCaller): { scope: BoardScope; name: string }[];
  doc(scope: BoardScope): BoardDoc;
  /** Change the newest version of a board in one step, and save it. */
  change(scope: BoardScope, change: (doc: BoardDoc) => BoardDoc): void;
  createBoard(groupId: string, name: string): { scope: BoardScope; name: string };
  /** Give one of a workspace's whiteboards a new name, which has already been checked. */
  renameBoard(boardId: string, name: string): { scope: BoardScope; name: string };
}

/** How long a removal waits for the owner's answer before telling the agent it is still waiting. */
let askWaitMs = 50_000;
/** Tests make the wait short. */
export function setWhiteboardAskWait(ms: number): void {
  askWaitMs = ms;
}

type Args = Record<string, unknown>;

function idOf(scope: BoardScope): string {
  return scope.kind === "board" ? scope.id : "own";
}

function pick(host: WhiteboardHost, caller: WhiteboardCaller, args: Args): { scope: BoardScope; name: string } {
  const boards = host.boards(caller);
  const asked = args.whiteboard;
  if (asked !== undefined && typeof asked !== "string") throw new CatervasError(400, '"whiteboard" must be text.');
  if (asked === undefined || asked === "") {
    if (boards.length === 1) return boards[0]!;
    if (boards.length === 0) {
      throw new CatervasError(404, "Your workspace has no whiteboards. Make one with create_whiteboard first.");
    }
    throw new CatervasError(400, `You can reach ${boards.length} whiteboards, so say which one: ${boards.map((board) => `"${board.name}"`).join(", ")}.`);
  }
  const found = boards.find((board) => idOf(board.scope) === asked) ?? boards.find((board) => board.name === asked);
  if (!found) throw new CatervasError(404, `There is no whiteboard "${asked}" that you can reach. list_whiteboards shows the ones there are.`);
  return found;
}

function drawingInput(args: Args): DrawingInput {
  const parsed = DrawingInput.safeParse({
    title: args.title,
    direction: args.direction,
    boxes: args.boxes,
    arrows: args.arrows,
    groups: args.groups,
  });
  if (!parsed.success) throw new CatervasError(400, `The drawing was not made, because:\n${drawingProblems(parsed.error)}`);
  return parsed.data;
}

/** The answer to a drawing, followed by any logo that was asked for and left off. */
function withLogoProblems(message: string, args: Args): string {
  const problems = logoProblems(args.boxes, args.groups);
  return problems.length === 0 ? message : `${message}\n${problems.join("\n")}`;
}

function drawingId(args: Args): string {
  const value = args.drawing;
  if (typeof value !== "string" || value === "") throw new CatervasError(400, '"drawing" must be the drawing\'s id.');
  return value;
}

function owner(doc: BoardDoc, drawing: string, board: string): string | null {
  const summary = drawingsOf(doc).find((each) => each.id === drawing);
  if (!summary) throw new CatervasError(404, `There is no drawing "${drawing}" on the whiteboard "${board}". list_whiteboards shows the drawings there are.`);
  return summary.by;
}

async function callTool(host: WhiteboardHost, caller: WhiteboardCaller, name: string, args: Args): Promise<unknown> {
  switch (name) {
    case "list_whiteboards":
      return host.boards(caller).map((board) => ({
        id: idOf(board.scope),
        name: board.name,
        drawings: drawingsOf(host.doc(board.scope)).map(({ id, title, by }) => ({ id, title, by })),
      }));
    case "read_whiteboard": {
      const board = pick(host, caller, args);
      return { id: idOf(board.scope), name: board.name, ...describeBoard(host.doc(board.scope)) };
    }
    case "create_whiteboard": {
      if (caller.groupId === null) {
        throw new CatervasError(409, "You are in no workspace, so you have exactly one whiteboard of your own. Draw on it instead.");
      }
      const value = args.name;
      if (typeof value !== "string" || value.trim() === "") throw new CatervasError(400, "A whiteboard needs a name.");
      const made = host.createBoard(caller.groupId, value.trim());
      return { id: idOf(made.scope), name: made.name };
    }
    case "rename_whiteboard": {
      // The tool is not offered to an agent in no workspace, whose one board cannot be renamed.
      // pick finds only boards in the agent's own workspace, so another workspace's board can never be renamed.
      const board = pick(host, caller, args);
      if (board.scope.kind !== "board") throw new CatervasError(409, "An agent's own whiteboard cannot be renamed.");
      const parsed = BoardName.safeParse(args.name);
      if (!parsed.success) {
        throw new CatervasError(400, typeof args.name === "string" ? parsed.error.issues[0]!.message : "\"name\" must be text.");
      }
      const renamed = host.renameBoard(board.scope.id, parsed.data);
      return {
        id: idOf(renamed.scope),
        name: renamed.name,
        message: `The whiteboard "${board.name}" is now called "${renamed.name}".`,
      };
    }
    case "draw_diagram": {
      const board = pick(host, caller, args);
      const input = drawingInput(args);
      const id = `d${randomBytes(4).toString("hex")}`;
      host.change(board.scope, (doc) => addDrawing(doc, id, input, caller.agentName));
      return {
        drawing: id,
        whiteboard: board.name,
        message: withLogoProblems(`The drawing "${input.title}" is on the whiteboard "${board.name}". Tell the person where to find it.`, args),
      };
    }
    case "redraw_diagram": {
      const board = pick(host, caller, args);
      const id = drawingId(args);
      const input = drawingInput(args);
      owner(host.doc(board.scope), id, board.name);
      host.change(board.scope, (doc) => {
        // It may have been deleted meanwhile, in which case it is drawn afresh beside everything.
        return replaceDrawing(doc, id, input, caller.agentName);
      });
      return { drawing: id, whiteboard: board.name, message: withLogoProblems(`The drawing "${input.title}" was redrawn in its place.`, args) };
    }
    case "remove_diagram": {
      const board = pick(host, caller, args);
      const id = drawingId(args);
      const doc = host.doc(board.scope);
      const by = owner(doc, id, board.name);
      const title = drawingsOf(doc).find((each) => each.id === id)!.title;
      const remove = () => host.change(board.scope, (latest) => removeDrawing(latest, id));
      if (by === caller.agentName || caller.fullAccess) {
        remove();
        return { removed: true, message: `The drawing "${title}" was taken off the whiteboard.` };
      }
      const what = `the drawing "${title}"${by ? ` by ${by}` : ""} on the whiteboard "${board.name}"`;
      const answer = caller.ask(`remove ${what}`, "delete").then((allowed) => {
        if (allowed && drawingParts(host.doc(board.scope), id).items.length > 0) remove();
        return allowed;
      });
      const waited = await Promise.race([
        answer,
        new Promise<"waiting">((resolve) => setTimeout(() => resolve("waiting"), askWaitMs).unref()),
      ]);
      if (waited === "waiting") {
        return {
          removed: false,
          message: `The person has been asked whether to remove ${what} and has not answered yet. It will be removed only if they say yes.`,
        };
      }
      return waited
        ? { removed: true, message: `The person allowed it, and ${what} was removed.` }
        : { removed: false, message: `The person said no, so ${what} was kept.` };
    }
    default:
      throw new CatervasError(404, `There is no tool named "${name}".`);
  }
}

/**
 * The whiteboards an agent can reach, served to it as an MCP server over HTTP.
 * Every agent gets it: an agent in a workspace reaches that workspace's
 * whiteboards, and an agent in no workspace reaches its own.
 */
/** What agents read of this connector, for an agent in a workspace: its instructions and its tools. Kept for the tests of their size. */
export const WHITEBOARD_TEXT = { instructions: () => INSTRUCTIONS, tools: () => [LIST, READ, CREATE, RENAME, DRAW, REDRAW, REMOVE] };

export async function registerWhiteboardMcp(
  app: RouteTable,
  host: WhiteboardHost,
  authorise: (agentId: string, secret: string | undefined) => WhiteboardCaller,
): Promise<void> {
  await registerMcpServer(app, {
    path: "/agent/:agentId/whiteboard",
    name: WHITEBOARD_CONNECTOR,
    title: "Catervas whiteboards",
    instructions: INSTRUCTIONS,
    // An agent in no workspace has exactly one board, so it cannot make or rename one.
    tools: (caller) => (caller.groupId === null ? [LIST, READ, DRAW, REDRAW, REMOVE] : [LIST, READ, CREATE, RENAME, DRAW, REDRAW, REMOVE]),
    authorise,
    call: (caller, name, args) => callTool(host, caller, name, args),
  });
}
