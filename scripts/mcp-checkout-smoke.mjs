import assert from "node:assert/strict";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function checkoutSmoke(base) {
  const response = await fetch(new URL("/api/eval/token",base),{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({budget:5000})
  });
  assert.equal(response.status,201);
  const {token} = await response.json();
  const client = new Client({name:"independent-checkout-smoke",version:"1"});
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",base),{
      requestInit:{headers:{Authorization:"Bearer " + token}}
    }));
    const {tools} = await client.listTools();
    for (const name of ["search_restaurants","get_menu","add_to_cart","view_cart",
      "preview_order","place_order","track_order","cancel_order"]) {
      assert.equal(tools.find(tool=>tool.name===name)?.outputSchema?.type,"object",name);
    }
    async function call(name,args={},key) {
      const result = await client.callTool({name,arguments:args});
      assert.ok(!result.isError,result.content[0]?.text);
      assert.ok(result.structuredContent,name);
      assert.deepEqual(key ? result.structuredContent[key] : result.structuredContent,
        JSON.parse(result.content[0].text));
      return result.structuredContent;
    }
    const {restaurants} = await call("search_restaurants",{max_price:300},"restaurants");
    const restaurant = restaurants[0];
    const dish = restaurant.dishes[0];
    const menu = await call("get_menu",{restaurant_id:restaurant.id});
    assert.ok(menu.dishes.some(item=>item.id===dish.id));
    await call("add_to_cart",{dish_id:dish.id,quantity:1,max_total:400},"items");
    assert.equal((await call("view_cart",{},"items")).items[0].dishId,dish.id);
    const quote = await call("preview_order");
    assert.equal(quote.total,Math.round((dish.price * 1.05 + 30)*100)/100);
    const refused = await client.callTool({name:"place_order",arguments:{
      confirmation_id:quote.confirmation_id,approved:false
    }});
    assert.equal(refused.isError,true);
    const order = await call("place_order",{confirmation_id:quote.confirmation_id,approved:true});
    assert.equal(order.status,"PLACED");
    assert.deepEqual((await call("view_cart",{},"items")).items,[]);
    const parameters = {order_id:order.order_id};
    assert.equal((await call("track_order",parameters)).order_id,order.order_id);
    assert.equal((await call("cancel_order",parameters)).status,"CANCELLED");
    assert.equal((await call("track_order",parameters)).events.at(-1).status,"CANCELLED");
    return {orderId:order.order_id,total:quote.total};
  } finally { await client.close(); }
}
