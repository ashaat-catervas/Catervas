/**
 * Which well-known services to offer one agent or workspace: every one it does
 * not have as its own yet. A service that is already on the shared shelf,
 * because another agent was given it, is still offered: adding it gives this
 * holder its own copy and its own sign-in. One it has only from its workspace
 * is offered too, so it can have its own account for that service.
 */
export function servicesToOffer<T extends { name: string }>(
  catalog: T[],
  holder: { connectors: { name: string; inherited?: boolean }[] },
): T[] {
  return catalog.filter(
    (entry) => !holder.connectors.some((own) => own.name === entry.name && !own.inherited),
  );
}
