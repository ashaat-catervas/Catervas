import { FRAME_POLICY, type DesignAuthor, type DesignSystem } from "./design-system.js";
import type { RouteRequest, RouteTable } from "./routes.js";

/*
 * The Design System's routes, under each workspace (design-system.ts). They are kept apart from api.ts, as
 * Visibility's are, so that the cloud can serve the same ones later (card kcard_aa0d84a057). The rights each one
 * needs are in ROUTE_ACCESS (access.ts), checked before a route is reached.
 */

export interface DesignSystemRoutesHost {
  /** The workspace's design system, once the workspace is known to be there. */
  designSystem(groupId: string): DesignSystem;
  /** The person making the call, by the name the workspace knows them by. */
  whoAsks(request: RouteRequest): { id: string; name: string };
}

type Params = { id: string };

export function registerDesignSystemRoutes(routes: RouteTable, host: DesignSystemRoutesHost): void {
  const author = (request: RouteRequest): DesignAuthor => {
    const person = host.whoAsks(request);
    return { name: person.name, agent: false, personId: person.id };
  };
  const body = (request: RouteRequest) => (request.body && typeof request.body === "object" ? (request.body as Record<string, unknown>) : {});

  routes.get<{ Params: Params }>("/api/groups/:id/design-system", async (request) => host.designSystem(request.params.id).view(request.params.id));
  routes.get<{ Params: Params }>("/api/groups/:id/design-system/stamp", async (request) => ({ stamp: host.designSystem(request.params.id).stamp(request.params.id) }));
  routes.put<{ Params: Params & { section: string } }>("/api/groups/:id/design-system/sections/:section", async (request) => {
    const given = body(request);
    return host.designSystem(request.params.id).saveSection(request.params.id, request.params.section, { notes: given.notes, data: given.data }, author(request));
  });
  // A new entry, or a change to one of the same name in that section.
  routes.post<{ Params: Params }>("/api/groups/:id/design-system/entries", { bodyLimit: 4 * 1024 * 1024 }, async (request) => {
    const given = body(request);
    return host.designSystem(request.params.id).saveEntry(request.params.id, given.section, { name: given.name, data: given.data }, author(request));
  });
  routes.put<{ Params: Params & { entry: string } }>("/api/groups/:id/design-system/entries/:entry", { bodyLimit: 4 * 1024 * 1024 }, async (request) => {
    const given = body(request);
    const system = host.designSystem(request.params.id);
    const entry = system.findEntry(request.params.id, request.params.entry);
    return system.saveEntry(request.params.id, entry.section, { id: entry.id, rename: given.name, data: given.data }, author(request));
  });
  routes.put<{ Params: Params & { entry: string } }>("/api/groups/:id/design-system/entries/:entry/place", async (request) => {
    const given = body(request);
    return host.designSystem(request.params.id).moveEntry(request.params.id, request.params.entry, typeof given.before === "string" ? given.before : null, author(request));
  });
  routes.delete<{ Params: Params & { entry: string } }>("/api/groups/:id/design-system/entries/:entry", async (request) => {
    host.designSystem(request.params.id).deleteEntry(request.params.id, request.params.entry);
    return { deleted: true };
  });
  routes.post<{ Params: Params }>("/api/groups/:id/design-system/comments", async (request) => {
    const given = body(request);
    return host.designSystem(request.params.id).comment(
      request.params.id,
      { target: given.target, parentId: given.parentId, kind: given.kind, text: given.text, x: given.x, y: given.y },
      author(request),
    );
  });
  routes.put<{ Params: Params & { comment: string } }>("/api/groups/:id/design-system/comments/:comment", async (request) =>
    host.designSystem(request.params.id).setCommentState(request.params.id, request.params.comment, body(request).state, author(request)),
  );
  routes.delete<{ Params: Params & { comment: string } }>("/api/groups/:id/design-system/comments/:comment", async (request) => {
    host.designSystem(request.params.id).deleteComment(request.params.id, request.params.comment);
    return { deleted: true };
  });
  // A suggestion, or a request in the person's own words, goes to the workspace's agent as a card given to it.
  routes.post<{ Params: Params }>("/api/groups/:id/design-system/ask", async (request) => {
    const given = body(request);
    return host.designSystem(request.params.id).askAgent(request.params.id, { commentId: given.commentId, text: given.text }, author(request));
  });
  // The closed frame that runs one component, animation or mockup. Its own protective policy replaces the dashboard's,
  // which the hook in api.ts keeps: the frame may sit only inside Catervas's own pages, and gets a sandbox without
  // Catervas's address, so its code reaches neither the person's sign-in nor Catervas nor the internet.
  routes.get<{ Params: Params & { entry: string }; Querystring: { theme?: string } }>("/api/groups/:id/design-system/frame/:entry", async (request, reply) => {
    const html = host.designSystem(request.params.id).frameHtml(request.params.id, request.params.entry, request.query.theme);
    return reply
      .header("content-security-policy", FRAME_POLICY)
      .header("x-frame-options", "SAMEORIGIN")
      .header("cache-control", "no-store")
      .type("text/html; charset=utf-8")
      .send(html);
  });
}
