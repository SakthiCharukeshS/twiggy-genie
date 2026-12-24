import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const response = await fetch(new URL("/api/eval/token",base), {method:"POST",headers:{"content-type":"application/json"},body:"{}"});
if (!response.ok) throw Error("Token provisioning failed: " + response.status);
const {token} = await response.json();
const client = new Client({name:"twiggy-smoke",version:"1"});
try {
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",base),{requestInit:{headers:{Authorization:"Bearer "+token}}}));
  const {tools} = await client.listTools();
  for (const name of ["search_restaurants","get_menu","add_to_cart","view_cart","preview_order","place_order","track_order","cancel_order"]) {
    if (!tools.some(t=>t.name===name)) throw Error("Missing tool: "+name);
  }
  console.log("Token provisioning, MCP initialization and required tool discovery passed.");
} finally { await client.close(); }
