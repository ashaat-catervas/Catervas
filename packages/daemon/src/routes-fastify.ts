import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { type RouteReply, type RouteRequest, type RouteTable } from "./routes.js";

/** A call as Fastify gives it, in the form every route is written for. */
export function requestOf(request: FastifyRequest): RouteRequest {
  const headers: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(request.headers)) headers[name] = Array.isArray(value) ? value.join(", ") : value;
  return {
    method: request.method,
    url: request.url,
    params: (request.params ?? {}) as Record<string, string>,
    query: (request.query ?? {}) as Record<string, string | undefined>,
    body: request.body,
    headers,
  };
}

/** Send a route's answer through Fastify. */
export function sendThrough(answer: RouteReply, reply: FastifyReply): FastifyReply {
  reply.code(answer.statusCode);
  for (const [name, value] of Object.entries(answer.headers)) reply.header(name, value);
  return answer.body === undefined ? reply.send() : reply.send(answer.body);
}

/** Serve every route of the table on this machine's web server. */
export function serveOnFastify(app: FastifyInstance, table: RouteTable): void {
  for (const route of table.routes) {
    app.route({
      method: route.method,
      url: route.path,
      ...(route.options.bodyLimit !== undefined && { bodyLimit: route.options.bodyLimit }),
      handler: async (request, reply) => sendThrough(await table.run(route, requestOf(request)), reply),
    });
  }
}
