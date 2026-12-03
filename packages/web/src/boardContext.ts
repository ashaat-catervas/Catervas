import { createContext } from "react";
import type { WorkflowProblem } from "@catervas/core";

/** What the boxes and arrows on a whiteboard need from the board around them. */
export interface BoardActions {
  /** On a phone the board can be looked at but not changed. */
  readOnly: boolean;
  editingId: string | null;
  startEditing: (id: string) => void;
  /** Finish editing a thing's text or an arrow's label, keeping the new words. */
  finishEditing: (id: string, text: string) => void;
  /** What stops each workflow from being ready to run, by workflow id. */
  workflowProblems: Map<string, WorkflowProblem[]>;
  /** The same problems, by the step or arrow they are on. */
  problemsAt: Map<string, string[]>;
  /** The time zone of the computer Catervas runs on. */
  timeZone: string;
}

export const BoardContext = createContext<BoardActions>({
  readOnly: true,
  editingId: null,
  startEditing: () => undefined,
  finishEditing: () => undefined,
  workflowProblems: new Map(),
  problemsAt: new Map(),
  timeZone: "",
});
