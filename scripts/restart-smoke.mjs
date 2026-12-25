import assert from "node:assert/strict";
import {readFile, writeFile, unlink} from "node:fs/promises";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [mode,recordFile] = process.argv.slice(2);
const base = process.env.BASE_URL;
if (!base || !recordFile || !["seed","verify"].includes(mode)) {
  throw Error("Set BASE_URL and pass seed|verify plus a private temporary record path");
}
const health = await fetch(new URL("/healthz",base)).then(response=>response.json());
assert.equal(health.status,"ready");
let record;
if (mode === "seed") {
  const response = await fetch(new URL("/api/eval/token",base),{
    method:"POST",headers:{"Content-Type":"application/json"},body:"{}"
  });
  assert.equal(response.status,201);
  record = {base,token:(await response.json()).token,revision:health.revision};
} else {
  record = JSON.parse(await readFile(recordFile,"utf8"));
  assert.equal(record.base,base);
  assert.ok(health.revision && health.revision.startsWith(process.env.EXPECTED_REVISION ?? "!"));
  assert.notEqual(health.revision,record.revision,"The new Render revision must be running");
}

const client = new Client({name:"restart-smoke",version:"1"});
try {
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",base),{
    requestInit:{headers:{Authorization:"Bearer "+record.token}}
  }));
  async function call(name,args={}) {
    const result = await client.callTool({name,arguments:args});
    assert.ok(!result.isError,result.content[0]?.text);
    return result.structuredContent;
  }
  if (mode === "seed") {
    const {restaurants} = await call("search_restaurants",{max_price:300});
    const dish = restaurants[0].dishes[0];
    await call("add_to_cart",{dish_id:dish.id});
    const quote = await call("preview_order");
    const order = await call("place_order",{confirmation_id:quote.confirmation_id,approved:true});
    await writeFile(recordFile,JSON.stringify({...record,orderId:order.order_id,dishId:dish.id}),
      {flag:"wx",mode:0o600});
    console.log("Seeded a simulated order on the original Render runtime.");
  } else {
    const order = await call("track_order",{order_id:record.orderId});
    assert.equal(order.order_id,record.orderId);
    assert.equal(order.items[0].dishId,record.dishId);
    assert.equal(order.items[0].quantity,1);
    assert.equal(order.events[0].status,"PLACED");
    assert.deepEqual((await call("view_cart")).items,[]);
    await unlink(recordFile);
    console.log("Verified original bearer session, order, first event and empty cart on new Render revision:",health.revision);
  }
} finally { await client.close(); }
