import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import vm from "node:vm";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function bonusSmoke(base,{liveWeather=false}={}) {
  const clients = [];
  async function connect() {
    const response = await fetch(new URL("/api/eval/token",base),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({budget:1000,diet:"veg",allergens:["peanut"]})
    });
    assert.equal(response.status,201);
    const {token} = await response.json();
    const client = new Client({name:"twiggy-bonus-smoke",version:"1"});
    clients.push(client);
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",base),{
      requestInit:{headers:{Authorization:"Bearer "+token}}
    }));
    const invoke = (name,args={}) => client.callTool({name,arguments:args});
    async function call(name,args) {
      const result = await invoke(name,args);
      assert.ok(!result.isError,result.content[0]?.text);
      return JSON.parse(result.content[0].text);
    }
    return {token,invoke,call};
  }
  try {
    const host = await connect(), guest = await connect();
    const invite = await host.call("create_group_order");
    assert.equal(invite.invite_link,"/app#group="+invite.group_id);
    const group = {group_id:invite.group_id};
    assert.equal((await guest.invoke("view_group_cart",group)).isError,true);
    assert.equal((await guest.call("join_group_order",group)).member_count,2);
    const text = "mujhe do dosa 650 ke andar, moongfali mat daalna";
    const search = await fetch(new URL("/api/genie/search",base),{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+guest.token},
      body:JSON.stringify({text,...group})
    }).then(r=>r.json());
    assert.equal(search.quantity,2);
    assert.equal(search.constraints.max_total,650);
    assert.ok(search.constraints.allergens.includes("peanut"));
    const dish = search.rows[0].dishes[0];
    const added = await guest.call("add_group_item",{...group,dish_id:dish.id,quantity:search.quantity,...search.constraints});
    assert.equal(added.items[0].quantity,2);
    assert.equal(added.host,false);
    assert.equal((await guest.invoke("preview_order")).isError,true);
    const quote = await host.call("preview_order");
    assert.equal(quote.items[0].quantity,2);
    assert.ok(quote.total<=650);
    const order = await host.call("place_order",{confirmation_id:quote.confirmation_id,approved:true});
    assert.equal((await host.call("track_order",{order_id:order.order_id})).order_id,order.order_id);
    assert.equal((await guest.invoke("view_group_cart",group)).isError,true);
    await host.call("cancel_order",{order_id:order.order_id});

    const meal = await host.call("suggest_dishes",{use_weather:liveWeather});
    assert.ok(meal.dishes.length && meal.period);
    for (const item of meal.dishes) {
      assert.equal(item.veg_type,"veg");
      assert.ok(!item.allergens.includes("peanut"));
    }
    const rain = await host.call("suggest_dishes",{weather:"rain"});
    assert.equal(rain.weather,"rain");
    assert.ok(rain.dishes.length);

    // Browser adapters verify transcript capture and spoken replies without
    // recording a real microphone.
    const source = await fetch(new URL("/client.js",base)).then(r=>r.text());
    const elements = new Map();
    function element(id) {
      if (!elements.has(id)) elements.set(id,{value:"",textContent:"",children:[],append(...nodes){this.children.push(...nodes);},addEventListener(){}});
      return elements.get(id);
    }
    const spoken = [];
    let microphoneOpened = false;
    let microphoneAllowed = true;
    let recognizer;
    const window = {
      SpeechRecognition:class {
        constructor() { recognizer = this; this.starts = 0; }
        start() {
          this.onstart?.();
          const fragment = ++this.starts === 1 ? "mujhe do " : "dosa 650 ke andar, moongfali mat daalna";
          this.onresult({results:[Object.assign([{transcript:fragment}],{isFinal:true})]});
        }
        stop() { this.onend?.(); }
      },
      speechSynthesis:{cancel(){},speak(value){spoken.push(value.text);value.onstart?.();value.onend?.();}}
    };
    vm.runInNewContext(source,{
      window,crypto:{randomUUID},setTimeout,clearTimeout,
      navigator:{mediaDevices:{async getUserMedia(){
        if (!microphoneAllowed) throw Object.assign(new Error("blocked"),{name:"NotAllowedError"});
        microphoneOpened=true;return {getTracks:()=>[{stop(){}}]};
      }}},
      document:{getElementById:element,createElement:()=>({append(){},addEventListener(){}})},
      sessionStorage:{getItem:key=>key==="twiggy.token" ? host.token : null},
      fetch:(url,options)=>fetch(new URL(url,base),options),TextDecoder,
      SpeechSynthesisUtterance:class {constructor(text){this.text=text;}}
    });
    element("voice-language").value = "en-IN";
    await window.listenForOrder();
    assert.equal(microphoneOpened,true);
    recognizer.onend(); // Browser ends a segment during a natural pause.
    assert.equal(element("q").value,text);
    assert.match(element("voice-status").textContent,/Listening/);
    await window.listenForOrder(); // User presses Stop & order.
    await window.ask(); // Wait until the queued voice request finishes.
    assert.match(element("voice-status").textContent,/Heard:/);
    assert.equal(element("q").value,"");
    assert.equal(element("messages").children.filter(node=>node.className==="msg user").at(-1)?.textContent,text);
    element("spoken-replies").checked = true;
    window.toggleReplies();
    assert.deepEqual(spoken,[]);
    assert.equal(element("playback-status").textContent,"Spoken replies on.");
    microphoneAllowed = false;
    await window.listenForOrder();
    assert.match(element("voice-status").textContent,/Microphone blocked/);
    await window.refreshGroup();
    return {groupMembers:added.member_count,hinglishQuantity:search.quantity,weatherAvailable:meal.weatherAvailable,period:meal.period};
  } finally { await Promise.all(clients.map(client=>client.close())); }
}
