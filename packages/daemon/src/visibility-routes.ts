import { CatervasError } from "./errors.js";
import type { RouteRequest, RouteTable } from "./routes.js";
import type { Visibility } from "./visibility.js";

/*
 * Visibility's routes, under each workspace: the same methods, paths and bodies on a person's own computer (api.ts)
 * and in the cloud, where each workspace's object answers them (packages/cloud/src/workspace-object.ts). The rights
 * each one needs are in ROUTE_ACCESS (access.ts), checked before a route is reached.
 */

export interface VisibilityRoutesHost {
  /** The workspace's Visibility, once the workspace is known to be there. */
  visibility(groupId: string): Visibility | Promise<Visibility>;
  /** The person making the call, by the name the workspace knows them by. */
  whoAsks(request: RouteRequest): { id: string; name: string };
}

type Params = { id: string };

function drafts(visibility: Visibility) {
  if (!visibility.drafts) throw new CatervasError(404, "This Catervas keeps no drafts for Visibility.");
  return visibility.drafts;
}

function wordpress(visibility: Visibility) {
  const found = visibility.drafts?.wordpressOf();
  if (!found) throw new CatervasError(404, "This Catervas does not publish to WordPress.");
  return found;
}

function ai(visibility: Visibility) {
  if (!visibility.ai) throw new CatervasError(404, "This Catervas does not ask AI assistants for Visibility.");
  return visibility.ai;
}

export function registerVisibilityRoutes(routes: RouteTable, host: VisibilityRoutesHost): void {
  routes.get<{ Params: Params }>("/api/groups/:id/visibility", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.view(request.params.id);
  });
  routes.get<{ Params: Params; Querystring: { site?: string; range?: string } }>("/api/groups/:id/visibility/report", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.report(request.params.id, request.query.site ?? "", request.query.range);
  });
  routes.get<{ Params: Params }>("/api/groups/:id/visibility/fixes", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.fixes(request.params.id);
  });
  routes.put<{ Params: Params & { fix: string } }>("/api/groups/:id/visibility/fixes/:fix", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.chooseFix(request.params.id, request.params.fix, request.body ?? {}, host.whoAsks(request).name);
  });
  routes.post<{ Params: Params & { fix: string } }>("/api/groups/:id/visibility/fixes/:fix/draft", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).ask(request.params.id, request.params.fix, request.body ?? {}, host.whoAsks(request));
  });
  routes.get<{ Params: Params }>("/api/groups/:id/visibility/drafts", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).view(request.params.id);
  });
  routes.get<{ Params: Params }>("/api/groups/:id/visibility/wordpress", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return wordpress(visibility).view(request.params.id, host.whoAsks(request).id);
  });
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/wordpress/connect", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return { url: wordpress(visibility).connect(request.params.id, host.whoAsks(request).id) };
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/wordpress/account", async (request) => {
    const visibility = await host.visibility(request.params.id);
    await wordpress(visibility).paste(request.params.id, host.whoAsks(request).id, request.body ?? {});
    return wordpress(visibility).view(request.params.id, host.whoAsks(request).id);
  });
  routes.delete<{ Params: Params }>("/api/groups/:id/visibility/wordpress/account", async (request) => {
    const visibility = await host.visibility(request.params.id);
    wordpress(visibility).disconnect(request.params.id, host.whoAsks(request).id);
    return wordpress(visibility).view(request.params.id, host.whoAsks(request).id);
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/publishing", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).savePublishing(request.params.id, request.body ?? {});
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/publishing/auto", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).setAutoPublish(request.params.id, request.body ?? {}, host.whoAsks(request));
  });
  routes.post<{ Params: Params & { draft: string } }>("/api/groups/:id/visibility/drafts/:draft/publish", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).publish(request.params.id, request.params.draft, host.whoAsks(request));
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/drafts/limits", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).saveLimits(request.params.id, request.body ?? {});
  });
  routes.put<{ Params: Params & { draft: string } }>("/api/groups/:id/visibility/drafts/:draft/state", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).choose(request.params.id, request.params.draft, request.body ?? {}, host.whoAsks(request).name);
  });
  routes.put<{ Params: Params & { draft: string } }>("/api/groups/:id/visibility/drafts/:draft", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).details(request.params.id, request.params.draft, request.body ?? {}, host.whoAsks(request).name);
  });
  routes.delete<{ Params: Params & { draft: string } }>("/api/groups/:id/visibility/drafts/:draft", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return drafts(visibility).remove(request.params.id, request.params.draft);
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/brand", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.saveBrand(request.params.id, request.body ?? {});
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/settings", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.saveSettings(request.params.id, request.body ?? {});
  });
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/refresh", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.refresh(request.params.id);
  });
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/connect", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return { url: await visibility.connect(request.params.id, host.whoAsks(request).id) };
  });
  routes.delete<{ Params: Params }>("/api/groups/:id/visibility/connect", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.disconnect(request.params.id);
  });
  routes.get<{ Params: Params }>("/api/groups/:id/visibility/google-sites", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.googleSites(request.params.id);
  });
  // Visibility's AI answers (visibility-ai.ts), through the workspace's own OpenRouter account.
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/openrouter", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return { url: ai(visibility).connect(request.params.id) };
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/openrouter", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).pasteKey(request.params.id, request.body ?? {});
  });
  routes.delete<{ Params: Params }>("/api/groups/:id/visibility/openrouter", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).disconnect(request.params.id);
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/ai", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).saveSettings(request.params.id, request.body ?? {});
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/questions", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).saveQuestions(request.params.id, request.body ?? {});
  });
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/questions/suggest", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).suggestQuestions(request.params.id);
  });
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/brand/suggest", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).suggestBrand(request.params.id);
  });
  routes.post<{ Params: Params }>("/api/groups/:id/visibility/ask", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).askNow(request.params.id);
  });
  routes.get<{ Params: Params; Querystring: { week?: string } }>("/api/groups/:id/visibility/answers", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).report(request.params.id, request.query.week);
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/answers/recommends", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return ai(visibility).markRecommends(request.params.id, request.body ?? {});
  });
  routes.put<{ Params: Params }>("/api/groups/:id/visibility/sites", async (request) => {
    const visibility = await host.visibility(request.params.id);
    return visibility.chooseSites(request.params.id, request.body ?? {});
  });
}
