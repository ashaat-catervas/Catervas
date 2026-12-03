import type { HarnessOption } from "@catervas/core";

/**
 * The harness's choices as they are really in force, where the deployment starts Claude Code at its own effort.
 * The deployment gives the effort as a setting Claude Code reads at start, but Claude Code still reports its effort
 * as "default", so a new agent showed "Default" while it ran at low effort (staging, 22 November). An effort the
 * person chose for the agent is kept as it is.
 */
export function withDeploymentEffort(options: HarnessOption[], chosen: Record<string, unknown>, effort: string | undefined): HarnessOption[] {
  if (!effort) return options;
  return options.map((option) =>
    option.category === "thought_level" && chosen[option.id] === undefined && option.choices.some((choice) => choice.value === effort) ? { ...option, value: effort } : option,
  );
}
