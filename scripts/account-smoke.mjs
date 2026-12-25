import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function accountSmoke(base) {
  const credentials = {
    email:"twiggy-smoke-" + randomBytes(8).toString("hex") + "@example.invalid",
    password:randomBytes(24).toString("hex")
  };
  async function request(path, status, payload, token) {
    const headers = token ? {Authorization:"Bearer " + token} : {};
    if (payload) headers["Content-Type"] = "application/json";
    const response = await fetch(new URL("/api/account/" + path,base),{
      method:payload ? "POST" : "GET",headers,body:payload ? JSON.stringify(payload) : undefined
    });
    assert.equal(response.status,status,path);
    return response.json();
  }
  const {token} = await request("signup",201,credentials);
  await request("signup",409,credentials);
  await request("login",401,{...credentials,password:"incorrect-password"});
  const client = new Client({name:"account-smoke",version:"1"});
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",base),{
      requestInit:{headers:{Authorization:"Bearer " + token}}
    }));
    async function call(name,args={}) {
      const result = await client.callTool({name,arguments:args});
      assert.ok(!result.isError,result.content[0].text);
      return JSON.parse(result.content[0].text);
    }
    const dish = (await call("search_restaurants"))[0].dishes[0];
    await call("add_to_cart",{dish_id:dish.id});
    const quote = await call("preview_order");
    const address = {city:"Bengaluru",addressLabel:"Simulated delivery address",
      address:{lat:12.98,lng:77.60},diet:"veg",allergens:["peanut"],budget:800};
    await request("profile",200,address,token);
    const stale = await client.callTool({name:"place_order",arguments:{confirmation_id:quote.confirmation_id,approved:true,budget_approved:true}});
    assert.equal(stale.isError,true);
    assert.equal((await call("preview_order")).eta.basis,"delivery_address");
    await request("logout",200,{},token);
    await request("profile",401,undefined,token);
    const login = await request("login",200,credentials);
    const profile = (await request("profile",200,undefined,login.token)).profile;
    assert.equal(profile.addressLabel,address.addressLabel);
    assert.deepEqual(profile.address,address.address);
    assert.deepEqual(profile.allergens,["peanut"]);
    assert.equal(profile.budget,800);
    const changed = await request("profile",200,{city:"Chennai",addressLabel:"Updated simulated address"},login.token);
    assert.equal(changed.profile.address,undefined);
    assert.equal(changed.profile.city,"Chennai");
    await request("logout",200,{},login.token);
  } finally { await client.close(); }
}
