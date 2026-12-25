import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const id = z.string().min(1);
const schemas: Record<string, z.ZodRawShape> = {
  search_restaurants: { city: id.optional(), keywords: z.array(id).optional(), max_price: z.number().nonnegative().optional(),
    min_rating: z.number().min(0).max(5).optional(), allergens: z.array(id).optional(),
    cuisine: id.max(100).optional(), max_eta_minutes: z.number().int().positive().optional() },
  get_menu: { restaurant_id: id },
  add_to_cart: { dish_id: id, quantity: z.number().int().min(1).max(100).default(1),
    max_total: z.number().finite().nonnegative().optional(), allergens: z.array(id.max(64)).max(64).optional() },
  set_cart_quantity: { dish_id: id, quantity: z.number().int().min(0).max(100) },
  view_cart: {}, preview_order: {},
  place_order: { confirmation_id: id, approved: z.boolean(), budget_approved: z.boolean().optional(),
    high_value_approved: z.boolean().optional() },
  track_order: { order_id: id }, cancel_order: { order_id: id },
  suggest_dishes: { city: id.optional(), weather: id.optional() },
  create_group_order: {}, join_group_order: { group_id: id }
};

// Each HTTP request gets its own transport. The caller binds execute to the
// verified token, so MCP arguments cannot select a different cart owner.
export async function handleMcp(req: IncomingMessage, res: ServerResponse, body: unknown,
  execute: (name: string, args: Record<string, unknown>) => Promise<unknown>) {
  const server = new McpServer({ name: "twiggy-genie", version: "0.2.0" });
  for (const [name, inputSchema] of Object.entries(schemas)) {
    server.registerTool(name, { inputSchema }, async args => {
      const value = await execute(name, args);
      return { content: [{ type: "text", text: JSON.stringify(value) }] };
    });
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.once("close", () => { void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}
