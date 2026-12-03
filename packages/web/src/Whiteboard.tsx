import {
  Background,
  BaseEdge,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  MiniMap,
  NodeResizer,
  ReactFlow,
  ReactFlowProvider,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type EdgeProps,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Check,
  ChevronDown,
  MoveUpRight,
  Pencil,
  Redo2,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Workflow as WorkflowIcon,
  X,
} from "lucide-react";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BoardDoc,
  canLink,
  checkWorkflow,
  findLogo,
  isPictureShape,
  LOGO_IN_BOX,
  LOGO_KINDS,
  mergeBoards,
  PICTURE,
  pictureFrame,
  PLAIN_SHAPES,
  TECH_LOGOS,
  type BoardItem,
  type BoardScope,
  type BoardShape,
  type BoardSide,
  type BoardTone,
  type LinkExit,
  type StepKind,
  type Workflow,
  type WorkflowProblem,
  type WorkflowStep,
} from "@catervas/core";
import {
  addStep,
  BoardHistory,
  boardKey,
  linkSides,
  newArrow,
  newItem,
  newWorkflow,
  removeFromBoard,
  sameBoard,
  SHAPE_NAMES,
  toDoc,
  toEdges,
  toNodes,
  type ArrowEdge,
  type BoardEdge,
  type BoardNode,
  type ItemKind,
  type ItemNode,
  type LinkData,
  type StepData,
  followRoute,
} from "./board";
import { BoardContext, type BoardActions } from "./boardContext";
import { Markdown } from "./Markdown";
import { anchorBelow, FloatingMenu, MENU_ITEM } from "./Menu";
import { LogoTile, SHAPE_PADDING, ShapeIcon, ShapeOutline, ShapePicture, SYMBOL_SECTIONS, type PlainShape } from "./shapes";
import { store, useCatervas } from "./store";
import { Button } from "./ui";
import { Dots, FrameBox, LinkChoices, LinkLine, StepBox, StepPalette, WorkflowPanel } from "./WorkflowParts";

/**
 * A whiteboard: notes, text, shapes and arrows on a canvas that can be moved
 * and zoomed. Every finished change is saved at once. On a phone the board can
 * be looked at but not changed.
 */
export function Whiteboard({ scope: given, note }: { scope: BoardScope; note?: ReactNode }) {
  // The page makes a new scope object every time it draws itself. The canvas
  // must see one object per board, or it takes each redraw for a new board:
  // among other things, it would send a waiting change at once, every time.
  const scope = useMemo(() => given, [given.kind, given.id]);
  const key = boardKey(scope);
  const state = useCatervas();
  const board = state.boards[key];
  // For a workspace's board, the agents that can run its workflows.
  const group =
    scope.kind === "board" ? state.groups.find((each) => each.boards.some((entry) => entry.id === scope.id)) : undefined;
  const memberIds = group?.members.join(",");
  const members = useMemo(
    () =>
      scope.kind === "board"
        ? (memberIds ?? "")
            .split(",")
            .filter(Boolean)
            .map((id) => ({ id, name: state.agents.find((agent) => agent.id === id)?.name ?? "An agent" }))
        : null,
    [scope.kind, memberIds, state.agents],
  );
  useEffect(() => {
    void store.loadBoard(scope);
    // The scope's parts name the board; a new object with the same parts is the same board.
  }, [scope.kind, scope.id]);
  if (!board) {
    return <div className="flex flex-1 items-center justify-center text-[13px] text-ink-3">Opening the whiteboard…</div>;
  }
  return (
    <ReactFlowProvider key={key}>
      <Canvas
        scope={scope}
        saved={board.doc}
        savedVersion={board.version}
        note={note}
        members={members}
        boardName={board.name}
        timeZone={board.timeZone}
      />
    </ReactFlowProvider>
  );
}

const PHONE = "(max-width: 767px)";

function usePhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const onChange = () => setPhone(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return phone;
}

// ---- the canvas -------------------------------------------------------------

const NODE_TYPES = { note: NoteBox, text: TextBox, shape: ShapeBox, area: AreaBox, workflow: FrameBox, step: StepBox };
const EDGE_TYPES = { arrow: ArrowLine, link: LinkLine };
/** How long after the last change the board is saved. */
const SAVE_DELAY_MS = 400;

function Canvas({
  scope,
  saved,
  savedVersion,
  note,
  members,
  boardName,
  timeZone,
}: {
  scope: BoardScope;
  saved: BoardDoc;
  savedVersion: number;
  note?: ReactNode;
  members: { id: string; name: string }[] | null;
  boardName: string;
  timeZone: string;
}) {
  const readOnly = usePhone();
  const flow = useReactFlow<BoardNode, BoardEdge>();
  const [nodes, setNodes] = useState<BoardNode[]>(() => toNodes(saved));
  const [edges, setEdges] = useState<BoardEdge[]>(() => toEdges(saved));
  /** A short message about something that could not be done, such as an arrow that is not allowed. */
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number | null>(null);
  const flash = useCallback((message: string) => {
    setHint(message);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 5000);
  }, []);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** Set while the Arrow tool is on: null until the first thing has been picked. */
  const [arrowFrom, setArrowFrom] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState<"saved" | "waiting" | "saving" | "failed">("saved");
  const history = useRef(new BoardHistory());
  const [, setHistoryTick] = useState(0);

  // The board as it was after the last finished change. Undo returns to the one before.
  const committed = useRef<BoardDoc>(saved);
  // The version this canvas last saved or loaded, so its own save coming back is not mistaken for someone else's.
  const knownVersion = useRef(savedVersion);
  // The board as it was at that version, so that what this canvas changed since can be worked out.
  const base = useRef<BoardDoc>(saved);
  const saveTimer = useRef<number | null>(null);
  // Whether a save from this canvas is on its way to Catervas, and whether another change waits behind it.
  const sending = useRef(false);
  const queued = useRef(false);
  const pendingCommit = useRef(false);

  /** Put a whole board on the canvas, keeping what is selected. */
  const show = useCallback((doc: BoardDoc) => {
    setNodes((current) => toNodes(doc, new Set(current.filter((node) => node.selected).map((node) => node.id))));
    setEdges((current) => toEdges(doc, new Set(current.filter((edge) => edge.selected).map((edge) => edge.id))));
  }, []);

  /**
   * Send the board as it now stands. One save at a time: each names the
   * version it was made on, and Catervas refuses it if another tab, or an agent
   * drawing on the board, has saved since. After a refusal the newest version
   * is loaded, this canvas's own changes are put on top of it, and the result
   * is saved again. Only if the two cannot be put together does the newest
   * version replace this canvas.
   */
  const send = useCallback(async () => {
    if (sending.current) {
      queued.current = true;
      return;
    }
    sending.current = true;
    setSaving("saving");
    const sent = committed.current;
    const result = await store.saveBoard(scope, sent, knownVersion.current);
    if (result === "changed") {
      const latest = await store.loadBoard(scope);
      if (latest && latest.version > knownVersion.current) {
        const merged = BoardDoc.safeParse(mergeBoards(base.current, committed.current, latest.doc));
        knownVersion.current = latest.version;
        base.current = latest.doc;
        if (merged.success) {
          // Both changes are kept: this canvas shows them and saves them, still holding "sending".
          committed.current = merged.data;
          history.current.clear();
          setHistoryTick((tick) => tick + 1);
          show(merged.data);
          sending.current = false;
          void send();
          return;
        }
        committed.current = latest.doc;
        history.current.clear();
        setHistoryTick((tick) => tick + 1);
        show(latest.doc);
        sending.current = false;
        queued.current = false;
        flash("This board was changed in another tab or window at the same time, and the two changes could not be put together, so your last change was not saved. The newest version is shown now.");
        if (saveTimer.current === null) setSaving("saved");
        return;
      }
    }
    sending.current = false;
    // After a refusal, the canvas shows the newest saved version, so there is nothing left unsaved.
    let replaced = false;
    if (result && result !== "changed") {
      knownVersion.current = result.version;
      base.current = sent;
      if (queued.current) {
        queued.current = false;
        void send();
        return;
      }
    } else {
      queued.current = false;
      // Loading the newest version shows it at once, so the version this change was made on is noted first.
      const madeOn = knownVersion.current;
      const latest = await store.loadBoard(scope);
      if (latest && latest.version > madeOn) {
        replaced = true;
        flash("This board was changed in another tab or window, so your last change was not saved. The newest version is shown now.");
      }
    }
    // A later change may already be waiting; it says so itself.
    if (saveTimer.current === null && !sending.current) setSaving(result || replaced ? "saved" : "failed");
  }, [scope, flash, show]);

  const save = useCallback(
    (_doc: BoardDoc) => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      setSaving("waiting");
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null;
        void send();
      }, SAVE_DELAY_MS);
    },
    [send],
  );

  /** Record a finished change: for undo, and to be saved. */
  const commit = useCallback(
    (doc: BoardDoc) => {
      if (sameBoard(doc, committed.current)) return;
      history.current.record(committed.current);
      committed.current = doc;
      setHistoryTick((tick) => tick + 1);
      save(doc);
    },
    [save],
  );

  // Changes that React Flow makes (moving, resizing, deleting) are committed
  // once the state holding them has been updated.
  useEffect(() => {
    if (!pendingCommit.current) return;
    pendingCommit.current = false;
    commit(toDoc(nodes, edges));
  }, [nodes, edges, commit]);
  const commitSoon = () => {
    pendingCommit.current = true;
  };

  // A save made in another tab or window arrives here. It replaces the board
  // unless a change made here is still waiting to be saved or on its way, which
  // then wins. This canvas's own save also comes back here, sometimes before
  // Catervas has answered the save itself, so it must not be taken for someone
  // else's: that would throw away what undo remembers.
  //
  // While a change of this canvas waits or is on its way, the newer version is
  // not taken in yet, and the version this canvas works on stays as it was. If
  // the newer version was another tab's, this canvas's save is then refused,
  // and the newest version is loaded and shown.
  useEffect(() => {
    if (savedVersion <= knownVersion.current) return;
    if (saveTimer.current !== null || sending.current) return;
    knownVersion.current = savedVersion;
    base.current = saved;
    if (sameBoard(saved, committed.current)) return;
    committed.current = saved;
    history.current.clear();
    setHistoryTick((tick) => tick + 1);
    show(saved);
  }, [saved, savedVersion, show]);

  // A change still waiting when the board is closed, or when the page is
  // closed or reloaded, is sent straight away.
  useEffect(() => {
    const flush = () => {
      // Words being typed in the panel count as a finished change once the page goes.
      const typing = document.activeElement;
      if (typing instanceof HTMLElement && wrapper.current?.contains(typing) && typing.matches("input, textarea")) typing.blur();
      if (saveTimer.current === null) return;
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
      store.saveBoardOnLeave(scope, committed.current, knownVersion.current);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [scope]);

  const undo = useCallback(() => {
    const previous = history.current.undo(committed.current);
    if (!previous) return;
    committed.current = previous;
    setHistoryTick((tick) => tick + 1);
    show(previous);
    save(previous);
  }, [save, show]);

  const redo = useCallback(() => {
    const next = history.current.redo(committed.current);
    if (!next) return;
    committed.current = next;
    setHistoryTick((tick) => tick + 1);
    show(next);
    save(next);
  }, [save, show]);

  const onNodesChange = useCallback(
    (changes: NodeChange<BoardNode>[]) => {
      if (readOnly) changes = changes.filter((change) => change.type === "select" || change.type === "dimensions");
      setNodes((current) => applyNodeChanges(changes, current));
      // A box let go after a drag, a resize finished, or a box deleted, is a finished change.
      if (
        changes.some(
          (change) =>
            change.type === "remove" ||
            (change.type === "position" && change.dragging === false) ||
            (change.type === "dimensions" && change.resizing === false),
        )
      ) {
        commitSoon();
      }
    },
    [readOnly],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange<BoardEdge>[]) => {
      if (readOnly) changes = changes.filter((change) => change.type === "select");
      setEdges((current) => applyEdgeChanges(changes, current));
      if (changes.some((change) => change.type === "remove")) commitSoon();
    },
    [readOnly],
  );

  /**
   * Join two things with an arrow: two notes or shapes with a plain arrow, or
   * two steps of one workflow with a workflow arrow, which takes the first free
   * way out of the step it leaves. Anything else is refused with a reason.
   */
  const connect = useCallback(
    (from: string, to: string, fromSide?: string | null, toSide?: string | null): boolean => {
      const doc = toDoc(nodes, edges);
      const workflowOf = (id: string) => doc.workflows.find((workflow) => workflow.steps.some((step) => step.id === id));
      const fromFlow = workflowOf(from);
      const toFlow = workflowOf(to);
      let next: BoardDoc | null = null;
      if (!fromFlow && !toFlow) {
        const arrow = newArrow(doc, from, to);
        if (!arrow) return false;
        // Sides chosen by dragging from a dot are kept; otherwise the facing sides are used.
        if (fromSide) arrow.fromSide = fromSide as BoardSide;
        if (toSide) arrow.toSide = toSide as BoardSide;
        next = { ...doc, arrows: [...doc.arrows, arrow] };
      } else if (fromFlow && fromFlow === toFlow) {
        const allowed = canLink(fromFlow, from, to);
        if (!allowed.ok) {
          flash(allowed.reason);
          return false;
        }
        const a = fromFlow.steps.find((step) => step.id === from)!;
        const b = fromFlow.steps.find((step) => step.id === to)!;
        const sides = linkSides(a, b);
        const link = {
          id: `l_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
          from,
          to,
          exit: allowed.exit,
          repeat: false,
          fromSide: (fromSide as BoardSide | null) ?? sides.fromSide,
          toSide: (toSide as BoardSide | null) ?? sides.toSide,
        };
        next = {
          ...doc,
          workflows: doc.workflows.map((workflow) =>
            workflow.id === fromFlow.id ? { ...workflow, links: [...workflow.links, link] } : workflow,
          ),
        };
      } else {
        flash("Arrows join two notes or shapes, or two steps of the same workflow.");
        return false;
      }
      show(next);
      commit(next);
      return true;
    },
    [nodes, edges, show, commit, flash],
  );

  const onConnect = useCallback(
    (connection: Connection) => void connect(connection.source, connection.target, connection.sourceHandle, connection.targetHandle),
    [connect],
  );

  // While an arrow is being dragged, only places it may end are offered.
  const isValidConnection = useCallback(
    (connection: Connection | BoardEdge) => {
      const source = nodes.find((node) => node.id === connection.source);
      const target = nodes.find((node) => node.id === connection.target);
      if (!source || !target || source.id === target.id) return false;
      const steps = source.type === "step" && target.type === "step";
      if (!steps) return source.type !== "step" && target.type !== "step" && source.type !== "workflow" && target.type !== "workflow";
      if (source.parentId !== target.parentId) return false;
      const workflow = toDoc(nodes, edges).workflows.find((each) => each.id === source.parentId);
      return workflow ? canLink(workflow, source.id, target.id).ok : false;
    },
    [nodes, edges],
  );

  /** Put a new thing in the middle of what can be seen, a little apart from the last one. */
  const place = useRef(0);
  const add = (kind: ItemKind, shape?: BoardShape) => {
    const pane = wrapper.current?.getBoundingClientRect();
    const offset = (place.current++ % 6) * 24;
    const centre = flow.screenToFlowPosition({
      x: (pane ? pane.left + pane.width / 2 : window.innerWidth / 2) + offset,
      y: (pane ? pane.top + pane.height / 2 : window.innerHeight / 2) + offset,
    });
    const item = newItem(kind, centre, shape);
    const doc = toDoc(nodes, edges);
    const next = { ...doc, items: [...doc.items, item] };
    setNodes([...toNodes(next).map((node) => ({ ...node, selected: node.id === item.id }))]);
    setEdges(toEdges(next));
    commit(next);
    // Text with no words would be invisible, so its words are asked for at once.
    if (kind !== "shape") setEditingId(item.id);
  };

  /** Where a new thing goes: the middle of what can be seen. */
  const centre = () => {
    const pane = wrapper.current?.getBoundingClientRect();
    return flow.screenToFlowPosition({
      x: pane ? pane.left + pane.width / 2 : window.innerWidth / 2,
      y: pane ? pane.top + pane.height / 2 : window.innerHeight / 2,
    });
  };

  /** Show a new board and select one thing on it. */
  const showSelecting = (next: BoardDoc, id: string) => {
    setNodes(toNodes(next, new Set([id])));
    setEdges(toEdges(next));
    commit(next);
  };

  const addWorkflow = () => {
    const workflow = newWorkflow(centre());
    const doc = toDoc(nodes, edges);
    showSelecting({ ...doc, workflows: [...doc.workflows, workflow] }, workflow.id);
  };

  const addWorkflowStep = (workflowId: string, kind: StepKind, afterId: string | null) => {
    const doc = toDoc(nodes, edges);
    const workflow = doc.workflows.find((each) => each.id === workflowId);
    if (!workflow) return;
    const added = addStep(workflow, kind, afterId);
    showSelecting(
      { ...doc, workflows: doc.workflows.map((each) => (each.id === workflowId ? added.workflow : each)) },
      added.stepId,
    );
  };

  const changeWorkflow = (workflowId: string, patch: Partial<Workflow>) => {
    const doc = toDoc(nodes, edges);
    const next = { ...doc, workflows: doc.workflows.map((each) => (each.id === workflowId ? { ...each, ...patch } : each)) };
    show(next);
    commit(next);
  };

  const changeStep = (workflowId: string, stepId: string, patch: Partial<WorkflowStep>) => {
    const doc = toDoc(nodes, edges);
    const workflow = doc.workflows.find((each) => each.id === workflowId);
    if (!workflow) return;
    changeWorkflow(workflowId, {
      steps: workflow.steps.map((step) => (step.id === stepId ? { ...step, ...patch } : step)),
    });
  };

  const changeLink = (workflowId: string, linkId: string, patch: { exit?: LinkExit; repeat?: boolean }) => {
    const doc = toDoc(nodes, edges);
    const workflow = doc.workflows.find((each) => each.id === workflowId);
    if (!workflow) return;
    const link = workflow.links.find((each) => each.id === linkId);
    if (!link) return;
    // Two arrows cannot share one way out: choosing a way out another arrow has swaps the two.
    const other = patch.exit ? workflow.links.find((each) => each.from === link.from && each.exit === patch.exit && each.id !== linkId) : undefined;
    changeWorkflow(workflowId, {
      links: workflow.links.map((each) =>
        each.id === linkId
          ? { ...each, ...patch, ...(patch.exit === "changes" && { repeat: false }) }
          : other && each.id === other.id
            ? { ...each, exit: link.exit }
            : each,
      ),
    });
  };

  /** Select one thing on the canvas, and nothing else. */
  const select = (id: string) => {
    setNodes((current) => current.map((node) => ({ ...node, selected: node.id === id })));
    setEdges((current) => current.map((edge) => ({ ...edge, selected: false })));
  };

  /** Change the selected things, as one finished change. */
  const change = (itemIds: string[], patch: Partial<BoardItem>) => {
    const doc = toDoc(nodes, edges);
    const next = {
      ...doc,
      items: doc.items.map((item) => (itemIds.includes(item.id) ? { ...item, ...patch } : item)),
    };
    show(next);
    commit(next);
  };

  const removeSelected = () => {
    const doc = toDoc(nodes, edges);
    const next = removeFromBoard(
      doc,
      nodes.filter((node) => node.selected).map((node) => node.id),
      edges.filter((edge) => edge.selected).map((edge) => edge.id),
    );
    show(next);
    commit(next);
  };

  // What stops each workflow from being ready to run, worked out as the board changes.
  const current = useMemo(() => toDoc(nodes, edges), [nodes, edges]);
  const { workflowProblems, problemsAt } = useMemo(() => {
    const byWorkflow = new Map<string, WorkflowProblem[]>();
    const byPlace = new Map<string, string[]>();
    for (const workflow of current.workflows) {
      const problems = checkWorkflow(workflow, { members: members?.map((member) => member.id) ?? null });
      byWorkflow.set(workflow.id, problems);
      for (const problem of problems) {
        if (problem.at) byPlace.set(problem.at, [...(byPlace.get(problem.at) ?? []), problem.message]);
      }
    }
    return { workflowProblems: byWorkflow, problemsAt: byPlace };
  }, [current, members]);

  const actions = useMemo<BoardActions>(
    () => ({
      readOnly,
      editingId,
      workflowProblems,
      problemsAt,
      timeZone,
      startEditing: (id) => {
        if (!readOnly) setEditingId(id);
      },
      finishEditing: (id, text) => {
        setEditingId(null);
        const doc = toDoc(nodes, edges);
        const next = {
          ...doc,
          items: doc.items.map((item) => (item.id === id ? { ...item, text } : item)),
          arrows: doc.arrows.map((arrow) => (arrow.id === id ? { ...arrow, label: text.slice(0, 200) } : arrow)),
        };
        show(next);
        commit(next);
      },
    }),
    [readOnly, editingId, nodes, edges, show, commit, workflowProblems, problemsAt, timeZone],
  );

  // Undo and redo from the keyboard, unless words are being typed. Clicking the
  // board does not move the keyboard's focus into it, so the keys are listened
  // for on the whole page while the board is open and nothing else has focus.
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const focused = document.activeElement;
      if (focused && focused !== document.body && !wrapper.current?.contains(focused)) return;
      if ((event.target as HTMLElement).closest?.("input, textarea, [contenteditable=true]")) return;
      if (event.key === "Escape") setArrowFrom(undefined);
      if (!(event.metaKey || event.ctrlKey) || event.altKey || readOnly) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === "z" && event.shiftKey) || key === "y") {
        event.preventDefault();
        redo();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [readOnly, undo, redo]);

  const onNodeClick = (_event: React.MouseEvent, node: BoardNode) => {
    if (arrowFrom === undefined || node.type === "workflow") return;
    if (arrowFrom === null) {
      setArrowFrom(node.id);
      return;
    }
    connect(arrowFrom, node.id);
    setArrowFrom(undefined);
  };

  const selectedNodes = nodes.filter((node) => node.selected);
  const selectedItems = selectedNodes.filter((node): node is ItemNode => node.type !== "workflow" && node.type !== "step").map((node) => node.data.item);
  const selectedArrows = edges.filter((edge) => edge.selected && edge.type !== "link");
  const selectedLinks = edges.filter((edge) => edge.selected && edge.type === "link");
  // One workflow, or one step of it, is selected: its panel is shown.
  const selectedFlowNodes = selectedNodes.filter((node) => node.type === "workflow" || node.type === "step");
  const panelNode = selectedFlowNodes.length === 1 && selectedItems.length === 0 && selectedArrows.length === 0 && selectedLinks.length === 0 ? selectedFlowNodes[0]! : null;
  const panelFlowId = panelNode ? (panelNode.type === "workflow" ? panelNode.id : (panelNode.data as StepData).workflowId) : null;
  const panelFlow = panelFlowId ? current.workflows.find((workflow) => workflow.id === panelFlowId) : undefined;
  const panelStep = panelNode?.type === "step" && panelFlow ? panelFlow.steps.find((step) => step.id === panelNode.id) ?? null : null;
  const selectedLink = selectedLinks.length === 1 && selectedNodes.length === 0 ? selectedLinks[0]! : null;
  const linkFlow = selectedLink ? current.workflows.find((workflow) => workflow.id === (selectedLink.data as LinkData).workflowId) : undefined;
  const linkFrom = selectedLink && linkFlow ? linkFlow.steps.find((step) => step.id === selectedLink.source) : undefined;
  const empty = nodes.length === 0;

  return (
    <BoardContext.Provider value={actions}>
      <div
        ref={wrapper}
        className={`whiteboard relative flex min-h-0 flex-1 flex-col ${arrowFrom !== undefined ? "whiteboard-linking" : ""}`}
      >
        <ReactFlow<BoardNode, BoardEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          isValidConnection={isValidConnection}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={(_event, node) => {
            if (node.type !== "workflow" && node.type !== "step") actions.startEditing(node.id);
          }}
          onEdgeDoubleClick={(_event, edge) => {
            if (edge.type !== "link") actions.startEditing(edge.id);
          }}
          onPaneClick={() => setArrowFrom((from) => (from === undefined ? undefined : null))}
          connectionMode={ConnectionMode.Loose}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable
          deleteKeyCode={readOnly ? null : ["Backspace", "Delete"]}
          multiSelectionKeyCode={["Shift", "Meta", "Control"]}
          fitView
          fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
          minZoom={0.1}
          maxZoom={3}
          // React Flow asks projects without its paid plan to keep its small credit link.
          attributionPosition="top-right"
          aria-label="Whiteboard"
        >
          <Background gap={24} size={1.5} />
          <MiniMap pannable zoomable ariaLabel="Map of the whole board" className="max-md:hidden" />
          <Controls showInteractive={false} orientation="horizontal" position="bottom-right" className="max-md:!hidden" />
        </ReactFlow>

        {note && selectedNodes.length === 0 && selectedArrows.length === 0 && selectedLinks.length === 0 && arrowFrom === undefined && !hint && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-4">
            <p className="pointer-events-auto rounded-md border border-line bg-panel px-3 py-1.5 text-[12px] text-ink-2">
              {note}
            </p>
          </div>
        )}

        {empty && !readOnly && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="max-w-sm text-center text-[13px] text-pretty text-ink-3">
              The board is empty. Add a note, some text, a shape or a workflow from the toolbar below, then drag from
              the dot on any edge of a box to another box to join them with an arrow.
            </p>
          </div>
        )}

        {/* While the Arrow tool is on, the panel stays closed so it cannot cover the step to click next. */}
        {panelFlow && arrowFrom === undefined && (
          <WorkflowPanel
            workflow={panelFlow}
            step={panelStep}
            problems={workflowProblems.get(panelFlow.id) ?? []}
            members={members}
            agentName={boardName}
            onWorkflow={(patch) => changeWorkflow(panelFlow.id, patch)}
            onStep={(patch) => panelStep && changeStep(panelFlow.id, panelStep.id, patch)}
            onShowStep={select}
            onDelete={() => {
              const next = removeFromBoard(current, [panelStep?.id ?? panelFlow.id]);
              show(next);
              commit(next);
            }}
            onClose={() => setNodes((all) => all.map((node) => ({ ...node, selected: false })))}
          />
        )}

        {hint && (
          <div role="status" className="pointer-events-none absolute inset-x-0 top-16 flex justify-center px-4">
            <p className="rounded-md border border-line bg-panel px-3 py-1.5 text-[12px] text-ink-2 shadow-pop">{hint}</p>
          </div>
        )}

        {readOnly ? (
          !panelFlow && (
            <p className="absolute inset-x-3 bottom-3 rounded-md border border-line bg-panel px-3 py-2 text-[12px] text-ink-2">
              {empty ? "This board is empty. " : ""}To change the board, open it on a computer. Tap a step to read it.
            </p>
          )
        ) : (
          <>
            <Toolbar
              onAdd={add}
              onWorkflow={addWorkflow}
              arrowOn={arrowFrom !== undefined}
              onArrow={() => setArrowFrom((from) => (from === undefined ? null : undefined))}
              canUndo={history.current.canUndo}
              canRedo={history.current.canRedo}
              onUndo={undo}
              onRedo={redo}
              saving={saving}
            />
            {arrowFrom !== undefined ? (
              <SelectionBar>
                <span className="px-2 text-[12px] text-ink-2">
                  {arrowFrom === null ? "Click the box the arrow starts from." : "Now click the box it points to."}
                </span>
                <Button variant="quiet" dense onClick={() => setArrowFrom(undefined)}>
                  Cancel
                </Button>
              </SelectionBar>
            ) : panelFlow && (!panelStep || panelStep.kind !== "end") ? (
              <SelectionBar>
                <StepPalette
                  after={panelStep !== null}
                  onAdd={(kind) => addWorkflowStep(panelFlow.id, kind, panelStep && panelStep.kind !== "note" ? panelStep.id : null)}
                />
              </SelectionBar>
            ) : selectedLink && linkFlow && linkFrom ? (
              <SelectionBar>
                <LinkChoices
                  link={selectedLink.data as LinkData}
                  from={linkFrom}
                  onExit={(exit) => changeLink(linkFlow.id, selectedLink.id, { exit })}
                  onRepeat={(repeat) => changeLink(linkFlow.id, selectedLink.id, { repeat })}
                />
                <Button variant="quiet" dense iconOnly aria-label="Delete this arrow" title="Delete (Delete key)" onClick={removeSelected}>
                  <Trash2 size={14} aria-hidden />
                </Button>
              </SelectionBar>
            ) : selectedItems.length > 0 || selectedArrows.length > 0 ? (
              <SelectionBar>
                {selectedItems.length > 0 && (
                  <>
                    <ToneChoice
                      tone={selectedItems.every((item) => item.tone === selectedItems[0]!.tone) ? selectedItems[0]!.tone : null}
                      onTone={(tone) => change(selectedItems.map((item) => item.id), { tone })}
                    />
                    {selectedItems.every((item) => item.kind === "shape") && (
                      <>
                        <ShapeChoice
                          shape={selectedItems.length === 1 ? (selectedItems[0]!.shape ?? "rounded") : null}
                          onShape={(shape) => change(selectedItems.map((item) => item.id), { shape })}
                        />
                        <LogoChoice
                          logo={selectedItems.every((item) => item.logo === selectedItems[0]!.logo) ? selectedItems[0]!.logo : null}
                          onLogo={(logo) => change(selectedItems.map((item) => item.id), { logo })}
                        />
                      </>
                    )}
                    {selectedItems.every((item) => item.kind === "group") && (
                      <LogoChoice
                        logo={selectedItems.every((item) => item.logo === selectedItems[0]!.logo) ? selectedItems[0]!.logo : null}
                        onLogo={(logo) => change(selectedItems.map((item) => item.id), { logo })}
                      />
                    )}
                  </>
                )}
                {selectedItems.length + selectedArrows.length === 1 && (
                  <Button
                    variant="quiet"
                    dense
                    icon={<Pencil size={13} aria-hidden />}
                    onClick={() => actions.startEditing((selectedItems[0]?.id ?? selectedArrows[0]?.id)!)}
                  >
                    {selectedArrows.length === 1 ? "Label" : "Edit text"}
                  </Button>
                )}
                <Button
                  variant="quiet"
                  dense
                  iconOnly
                  aria-label="Delete what is selected"
                  title="Delete (Delete key)"
                  onClick={removeSelected}
                >
                  <Trash2 size={14} aria-hidden />
                </Button>
              </SelectionBar>
            ) : null}
          </>
        )}
      </div>
    </BoardContext.Provider>
  );
}

// ---- the toolbar and the bar for what is selected -----------------------------

function Toolbar({
  onAdd,
  onWorkflow,
  arrowOn,
  onArrow,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  saving,
}: {
  onAdd: (kind: ItemKind, shape?: BoardShape) => void;
  onWorkflow: () => void;
  arrowOn: boolean;
  onArrow: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  saving: "saved" | "waiting" | "saving" | "failed";
}) {
  return (
    <div
      role="toolbar"
      aria-label="Add to the board"
      className="absolute bottom-3 left-3 flex flex-wrap items-center gap-0.5 rounded-lg border border-line bg-panel p-1 shadow-pop"
    >
      <Tool label="Note" icon={<StickyNote size={15} aria-hidden />} onClick={() => onAdd("note")} />
      <Tool label="Text" icon={<Type size={15} aria-hidden />} onClick={() => onAdd("text")} />
      <Tool label="Shape" icon={<Square size={15} aria-hidden />} onClick={() => onAdd("shape", "rounded")} />
      <Tool label="Workflow" icon={<WorkflowIcon size={15} aria-hidden />} onClick={onWorkflow} title="Add a workflow: a loop that will wake up on a schedule" />
      <Tool
        label="Arrow"
        icon={<MoveUpRight size={15} aria-hidden />}
        onClick={onArrow}
        pressed={arrowOn}
        title="Join two boxes with an arrow. You can also drag from the dot on any edge of a box."
      />
      <span className="mx-1 h-5 w-px bg-line" aria-hidden />
      <Button variant="quiet" dense iconOnly aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
        <Undo2 size={15} aria-hidden />
      </Button>
      <Button variant="quiet" dense iconOnly aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={onRedo}>
        <Redo2 size={15} aria-hidden />
      </Button>
      <span
        role="status"
        aria-live="polite"
        className={`px-2 text-[12px] ${saving === "failed" ? "text-fail-ink" : "text-ink-3"}`}
      >
        {saving === "failed" ? "Not saved" : saving === "saved" ? "Saved" : "Saving…"}
      </span>
    </div>
  );
}

function Tool({
  label,
  icon,
  onClick,
  pressed,
  title,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  title?: string;
}) {
  return (
    <Button
      variant="quiet"
      dense
      icon={icon}
      aria-pressed={pressed}
      title={title ?? `Add a ${label.toLowerCase()}`}
      className={pressed ? "bg-active text-ink" : ""}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}

function SelectionBar({ children }: { children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label="Change what is selected"
      className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-line bg-panel p-1 shadow-pop"
    >
      {children}
    </div>
  );
}

const TONES: { id: BoardTone; label: string }[] = [
  { id: "light", label: "Lighter" },
  { id: "plain", label: "Plain" },
  { id: "dark", label: "Darker" },
];

function ToneChoice({ tone, onTone }: { tone: BoardTone | null; onTone: (tone: BoardTone) => void }) {
  return (
    <div role="group" aria-label="How dark" className="flex items-center gap-0.5">
      {TONES.map((each) => (
        <button
          key={each.id}
          type="button"
          aria-pressed={tone === each.id}
          title={each.label}
          onClick={() => onTone(each.id)}
          className={`flex size-7 items-center justify-center rounded-md hover:bg-hover ${tone === each.id ? "bg-active" : ""}`}
        >
          <span className={`board-tone-${each.id} size-4 rounded-[4px] border border-line-strong`} aria-hidden />
          <span className="sr-only">{each.label}</span>
        </button>
      ))}
    </div>
  );
}

function ShapeChoice({ shape, onShape }: { shape: BoardShape | null; onShape: (shape: BoardShape) => void }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const button = (each: BoardShape) => (
    <button
      key={each}
      type="button"
      aria-pressed={shape === each}
      title={SHAPE_NAMES[each]}
      onClick={() => onShape(each)}
      className={`flex size-7 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink ${shape === each ? "bg-active text-ink" : ""}`}
    >
      <ShapeIcon shape={each} />
      <span className="sr-only">{SHAPE_NAMES[each]}</span>
    </button>
  );
  const symbol = shape && !PLAIN_SHAPES.includes(shape) ? shape : null;
  return (
    <div role="group" aria-label="Shape" className="ml-1 flex items-center gap-0.5 border-l border-line pl-1">
      {PLAIN_SHAPES.map(button)}
      {/* The symbols for drawing a system are too many for a row, so they open as a list with their names, by kind. */}
      <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
      <button
        ref={opener}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        title={symbol ? SHAPE_NAMES[symbol] : "Symbols for drawing a system"}
        onClick={() => setOpen(!open)}
        className={`flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] text-ink-2 hover:bg-hover hover:text-ink ${symbol ? "bg-active text-ink" : ""}`}
      >
        {symbol ? <ShapeIcon shape={symbol} /> : null}
        <span className={symbol ? "sr-only" : ""}>Symbols</span>
        {symbol ? <span className="sr-only">: {SHAPE_NAMES[symbol]}</span> : null}
        <ChevronDown size={12} aria-hidden />
      </button>
      {open && (
        <FloatingMenu at={anchorBelow(opener.current, 520)} width={520} label="Symbols for drawing a system" opener={opener} onClose={() => setOpen(false)}>
          {SYMBOL_SECTIONS.map((section) => (
            <div key={section.title} role="group" aria-label={section.title} className="mb-1 last:mb-0">
              <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-ink-3">{section.title}</div>
              <div className="grid grid-cols-3 gap-0.5">
                {section.shapes.map((each) => (
                  <button
                    key={each}
                    type="button"
                    role="menuitem"
                    aria-current={shape === each ? "true" : undefined}
                    onClick={() => {
                      onShape(each);
                      setOpen(false);
                    }}
                    className={`${MENU_ITEM} ${shape === each ? "bg-active" : ""}`}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center text-ink-2">
                      <ShapeIcon shape={each} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{SHAPE_NAMES[each]}</span>
                    {shape === each && <Check size={13} aria-hidden className="shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </FloatingMenu>
      )}
    </div>
  );
}

/**
 * The logo of the technology a box is built with, such as Node.js on a server.
 * The list opens with a box to search it, and is grouped by kind of technology.
 */
function LogoChoice({ logo, onLogo }: { logo: string | null | undefined; onLogo: (logo: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const current = logo ? findLogo(logo) : null;
  const wanted = words.trim().toLowerCase();
  const shown = TECH_LOGOS.filter(
    (each) =>
      wanted === "" ||
      [each.id, each.name, ...(each.aliases ?? [])].some((word) => word.toLowerCase().includes(wanted)) ||
      each.kind.toLowerCase().includes(wanted),
  );
  const close = () => {
    setOpen(false);
    setWords("");
  };
  const choose = (id: string | undefined) => {
    onLogo(id);
    close();
  };
  return (
    <div className="ml-1 flex items-center border-l border-line pl-1">
      <button
        ref={opener}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        title={current ? `Logo: ${current.name}` : "Add a technology's logo"}
        onClick={() => (open ? close() : setOpen(true))}
        className={`flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] text-ink-2 hover:bg-hover hover:text-ink ${current ? "bg-active text-ink" : ""}`}
      >
        {current ? <LogoTile id={current.id} badge className="size-[18px]" /> : null}
        <span className={current ? "sr-only" : ""}>Logo</span>
        {current ? <span className="sr-only">: {current.name}</span> : null}
        <ChevronDown size={12} aria-hidden />
      </button>
      {open && (
        <FloatingMenu at={anchorBelow(opener.current, 460)} width={460} label="Technology logos" opener={opener} onClose={close}>
          <div className="flex items-center gap-1 p-1">
            <input
              type="search"
              aria-label="Search the logos"
              placeholder="Search, such as Postgres or k8s"
              value={words}
              onChange={(event) => setWords(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && shown.length > 0) {
                  event.preventDefault();
                  choose(shown[0]!.id);
                }
              }}
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-canvas px-2 text-[13px] text-ink outline-none focus:border-line-strong"
            />
            {logo && (
              <button type="button" role="menuitem" onClick={() => choose(undefined)} className={`${MENU_ITEM} w-auto shrink-0`}>
                <X size={13} aria-hidden />
                No logo
              </button>
            )}
          </div>
          <div className="max-h-[340px] overflow-y-auto">
            {shown.length === 0 && <p className="px-2 py-3 text-[13px] text-ink-3">No logo has that name.</p>}
            {LOGO_KINDS.map((kind) => {
              const inKind = shown.filter((each) => each.kind === kind);
              if (inKind.length === 0) return null;
              return (
                <div key={kind} role="group" aria-label={kind}>
                  <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-ink-3">{kind}</div>
                  <div className="grid grid-cols-3 gap-0.5">
                    {inKind.map((each) => (
                      <button
                        key={each.id}
                        type="button"
                        role="menuitem"
                        aria-current={logo === each.id ? "true" : undefined}
                        onClick={() => choose(each.id)}
                        className={`${MENU_ITEM} ${logo === each.id ? "bg-active" : ""}`}
                      >
                        <LogoTile id={each.id} badge className="size-5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{each.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </FloatingMenu>
      )}
    </div>
  );
}

// ---- the boxes ---------------------------------------------------------------

function Resizer({ selected }: { selected: boolean }) {
  const { readOnly } = useContext(BoardContext);
  return <NodeResizer isVisible={selected && !readOnly} minWidth={40} minHeight={24} />;
}

/** The words of a box, or a box to type them in while it is being edited. */
function Words({
  item,
  className,
  rich,
  placeholder,
}: {
  item: BoardItem;
  className: string;
  rich?: boolean;
  placeholder: string;
}) {
  const { editingId, finishEditing } = useContext(BoardContext);
  if (editingId === item.id) {
    return <WordsEditor initial={item.text} onDone={(text) => finishEditing(item.id, text)} className={className} />;
  }
  if (item.text === "") return <span className={`${className} text-ink-3 italic`}>{placeholder}</span>;
  return rich ? (
    <div className={`${className} board-markdown`}>
      <Markdown text={item.text} />
    </div>
  ) : (
    <span className={`${className} whitespace-pre-wrap`}>{item.text}</span>
  );
}

function WordsEditor({ initial, onDone, className }: { initial: string; onDone: (text: string) => void; className: string }) {
  const [text, setText] = useState(initial);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone(text);
  };
  return (
    <textarea
      autoFocus
      aria-label="Words"
      value={text}
      maxLength={10_000}
      onChange={(event) => setText(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={finish}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" || (event.key === "Enter" && (event.metaKey || event.ctrlKey))) {
          event.preventDefault();
          finish();
        }
      }}
      className={`${className} nodrag nowheel nopan resize-none bg-transparent outline-none`}
    />
  );
}

/**
 * A group: a labelled area behind the boxes in it, such as "Where data is
 * kept". Moving it moves the boxes in it. Arrows join the boxes, not the
 * group, so it has no dots to start an arrow from.
 */
function AreaBox({ data, selected }: NodeProps<ItemNode>) {
  const { item } = data;
  return (
    <div className={`board-area board-area-${item.tone} h-full w-full rounded-xl border border-dashed ${selected ? "border-line-strong" : "border-line-mid"}`}>
      <Resizer selected={selected} />
      <div className="flex items-center gap-1.5 px-3 pt-2">
        {item.logo && (
          // A group's logo names the platform that holds its boxes, such as a Kubernetes cluster.
          <LogoTile id={item.logo} badge className="size-5 shrink-0" />
        )}
        <Words item={item} placeholder="Double-click to name this group" className="block min-w-0 flex-1 truncate text-[13px] font-semibold leading-5 text-ink-2" />
      </div>
    </div>
  );
}

function NoteBox({ data, selected }: NodeProps<ItemNode>) {
  const { item } = data;
  return (
    <div className={`board-box board-tone-${item.tone} h-full w-full overflow-hidden rounded-lg border ${selected ? "border-line-strong" : "border-line-mid"}`}>
      <Resizer selected={selected} />
      <Dots />
      <Words item={item} rich placeholder="Double-click to write" className="block h-full w-full overflow-auto p-3 text-[13px] leading-5" />
    </div>
  );
}

function TextBox({ data, selected }: NodeProps<ItemNode>) {
  const { item } = data;
  const weight = item.tone === "dark" ? "font-bold text-ink" : item.tone === "light" ? "font-semibold text-ink-3" : "font-semibold text-ink";
  // A drawing's title, made by an agent, says which agent drew it.
  const drawnBy = item.by && item.id === item.drawing ? item.by : null;
  return (
    <div className={`board-box h-full w-full rounded-md ${selected ? "outline outline-1 outline-line-strong" : ""}`}>
      <Resizer selected={selected} />
      <Dots />
      <Words item={item} placeholder="Double-click to write" className={`block w-full overflow-hidden px-1 py-1 text-[16px] leading-6 ${weight} ${drawnBy ? "" : "h-full"}`} />
      {drawnBy && <span className="block px-1 text-[12px] leading-4 text-ink-3">Drawn by {drawnBy}</span>}
    </div>
  );
}

function ShapeBox({ data, selected }: NodeProps<ItemNode>) {
  const { item } = data;
  const shape = item.shape ?? "rounded";
  if (isPictureShape(shape)) {
    // A symbol is a picture with its words under it. Arrows join the picture, so the dots sit on its edges.
    const frame = pictureFrame(item);
    return (
      <div className={`board-box board-picture-${item.tone} relative h-full w-full ${selected ? "rounded-md outline outline-1 outline-line-strong" : ""}`}>
        <Resizer selected={selected} />
        <Dots picture={frame} />
        <div className="board-picture absolute" style={{ left: frame.x, top: frame.y, width: frame.size, height: frame.size }}>
          <ShapePicture shape={shape} logo={item.logo} />
        </div>
        <div className="absolute inset-x-0 px-1 text-center" style={{ top: frame.y + frame.size + PICTURE.gap }}>
          <Words item={item} placeholder="" className={`block w-full text-[13px] leading-5 ${item.tone === "dark" ? "font-semibold" : ""}`} />
        </div>
      </div>
    );
  }
  const plain = (shape in SHAPE_PADDING ? shape : "rounded") as PlainShape;
  return (
    <div className="board-box relative h-full w-full">
      <Resizer selected={selected} />
      <Dots />
      <svg className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
        <ShapeOutline shape={plain} tone={item.tone} selected={selected} />
      </svg>
      <div className={`relative flex h-full w-full flex-col items-center justify-center gap-1.5 text-center ${SHAPE_PADDING[plain]}`}>
        {item.logo && (
          // A plain shape with a logo shows it above its words.
          <span className="shrink-0" style={{ width: LOGO_IN_BOX, height: LOGO_IN_BOX }}>
            <LogoTile id={item.logo} badge className="h-full w-full" />
          </span>
        )}
        <Words item={item} placeholder="" className="block max-h-full w-full overflow-hidden text-[13px] leading-5" />
      </div>
    </div>
  );
}

// ---- the arrows ----------------------------------------------------------------

function ArrowLine(props: EdgeProps<ArrowEdge>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, selected, data } = props;
  const { editingId, finishEditing } = useContext(BoardContext);
  // An arrow of an agent's drawing follows the path Catervas worked out, while it still fits its boxes.
  const routed = data?.route ? followRoute(data.route, { x: sourceX, y: sourceY }, { x: targetX, y: targetY }) : null;
  const [curvedPath, curvedX, curvedY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const path = routed?.path ?? curvedPath;
  const labelX = routed?.label.x ?? curvedX;
  const labelY = routed?.label.y ?? curvedY;
  const label = data?.label ?? "";
  const editing = editingId === id;
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={16} className={selected ? "board-arrow-selected" : ""} />
      {(label !== "" || editing) && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan absolute rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[12px] text-ink-2"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: "all" }}
          >
            {editing ? (
              <LabelEditor initial={label} onDone={(text) => finishEditing(id, text)} />
            ) : (
              label
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

function LabelEditor({ initial, onDone }: { initial: string; onDone: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone(text.trim());
  };
  return (
    <input
      autoFocus
      aria-label="Arrow label"
      value={text}
      maxLength={200}
      size={Math.max(8, text.length + 1)}
      onChange={(event) => setText(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          finish();
        }
      }}
      className="bg-transparent text-ink outline-none"
    />
  );
}
