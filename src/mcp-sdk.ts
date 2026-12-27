import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const id = z.string().min(1);
const diet = z.enum(["veg","jain","eggetarian","nonveg"]);
const eta = z.object({minutes:z.number().int().positive(),basis:z.enum(["city_center","delivery_address"])});
const dish = z.object({
  id, restaurant_id:id, name:id, veg_type:z.enum(["veg","egg","nonveg"]),
  jain_friendly:z.boolean(), spice_level:z.number(), allergens:z.array(z.string()),
  price:z.number().nonnegative(), prep_minutes:z.number().nonnegative(), rating:z.number(),
  eta:eta.optional()
});
const restaurant = z.object({
  id,name:id,city:id,cuisine:id,rating:z.number(),price_band:z.number()
});
const cartLine = z.object({
  dishId:id,quantity:z.number().int().positive(),
  maxTotal:z.number().nonnegative().optional(),allergens:z.array(z.string()).optional(),
  requestedDiets:z.array(diet).optional()
});
const delivery = z.object({city:id,addressLabel:z.string().optional()});
const billing = z.object({subtotal:z.number(),delivery_fee:z.number(),platform_fee:z.number(),gst:z.number(),total:z.number(),gst_rate:z.number(),demo:z.boolean()});
const status = z.enum(["PLACED","ACCEPTED","PREPARING","OUT_FOR_DELIVERY","DELIVERED","CANCELLED"]);
const order = {
  billing:billing.optional(),
  order_id:id,userId:id,status,eta:eta.optional(),delivery:delivery.optional(),
  items:z.array(cartLine),createdAt:z.string(),
  events:z.array(z.object({status,at:z.string()}))
};
const outputs: Record<string,z.ZodRawShape> = {
  search_restaurants:{restaurants:z.array(restaurant.extend({dishes:z.array(dish)}))},
  get_menu:{restaurant:restaurant.extend({
    lat:z.number(),lng:z.number(),open_hours:z.string(),is_open:z.boolean()
  }),dishes:z.array(dish)},
  add_to_cart:{items:z.array(cartLine)},
  view_cart:{items:z.array(cartLine.extend({name:id.optional(),price:z.number().nonnegative().optional()}))},
  replace_cart_item:{items:z.array(cartLine)},
  preview_order:{
    billing,
    items:z.array(cartLine.extend({dish,eta:eta.optional()})),total:z.number().nonnegative(),
    max_total:z.number().nonnegative().optional(),eta:eta.optional(),delivery,
    confirmation_id:id,requires_budget_approval:z.boolean(),
    requires_high_value_approval:z.boolean(),expires_in_seconds:z.number().int().positive()
  },
  place_order:order,track_order:order,cancel_order:order
};
const arrayOutput: Record<string,string> = {
  search_restaurants:"restaurants",add_to_cart:"items",view_cart:"items",replace_cart_item:"items"
};
const schemas: Record<string, z.ZodRawShape> = {
  search_restaurants: { city: id.optional(), keywords: z.array(id).optional(), max_price: z.number().nonnegative().optional(),
    diet:diet.optional(),
    min_rating: z.number().min(0).max(5).optional(), allergens: z.array(id).optional(),
    cuisine: id.max(100).optional(), max_eta_minutes: z.number().int().positive().optional(),
    category:z.literal("dessert").optional(), restaurant_name:id.max(240).optional(),
    min_spice_level:z.number().nonnegative().optional(),
    max_spice_level:z.number().nonnegative().optional() },
  get_menu: { restaurant_id: id },
  add_to_cart: { dish_id: id, quantity: z.number().int().min(1).max(100).default(1),
    max_total: z.number().finite().nonnegative().optional(), allergens: z.array(id.max(64)).max(64).optional(),
    diet:diet.optional() },
  set_cart_quantity: { dish_id: id, quantity: z.number().int().min(0).max(100) },
  replace_cart_item: { dish_id:id, replacement_id:id, max_total:z.number().nonnegative().optional(),
    allergens:z.array(id.max(64)).max(64).optional(),diet:diet.optional() },
  view_cart: {}, preview_order: {},
  place_order: { confirmation_id: id, approved: z.boolean(), budget_approved: z.boolean().optional(),
    high_value_approved: z.boolean().optional() },
  track_order: { order_id: id }, cancel_order: { order_id: id },
  suggest_dishes: { city: id.optional(), weather: id.optional(), use_weather:z.boolean().optional() },
  create_group_order: {}, join_group_order: { group_id: id },
  view_group_cart:{group_id:id},
  add_group_item:{group_id:id,dish_id:id,quantity:z.number().int().min(1).max(100).default(1),
    max_total:z.number().nonnegative().optional(),allergens:z.array(id.max(64)).max(64).optional(),diet:diet.optional()}
};

// Each HTTP request gets its own transport. The caller binds execute to the
// verified token, so MCP arguments cannot select a different cart owner.
export async function handleMcp(req: IncomingMessage, res: ServerResponse, body: unknown,
  execute: (name: string, args: Record<string, unknown>) => Promise<unknown>) {
  const server = new McpServer({ name: "twiggy-genie", version: "0.2.0" });
  for (const [name, inputSchema] of Object.entries(schemas)) {
    const outputSchema = outputs[name];
    server.registerTool(name, { inputSchema, outputSchema }, async args => {
      const value = await execute(name, args);
      const text = JSON.stringify(value);
      const content = [{type:"text" as const,text}];
      if (!outputSchema) return {content};
      // MCP structured results use objects. Preserve the existing text payload
      // so Genie and clients that consume legacy arrays keep working.
      const body = JSON.parse(text);
      const key = arrayOutput[name];
      return {content,structuredContent:key ? {[key]:body} : body};
    });
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.once("close", () => { void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}
