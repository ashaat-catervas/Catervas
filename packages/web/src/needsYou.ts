/**
 * Open the conversation that holds a question waiting for the person, and then its agent. Opening the agent alone
 * showed whichever conversation came first, so the chat looked empty and the question could not be seen.
 */
export function openQuestion(
  agentId: string,
  sessionId: string | null,
  select: (agentId: string, sessionId: string) => void,
  open: (agentId: string) => void,
): void {
  if (sessionId) select(agentId, sessionId);
  open(agentId);
}
