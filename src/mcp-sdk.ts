import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { z } from "zod";
import { loadCatalog, allowedDish, type Profile } from "./domain.js";

const catalog=await loadCatalog();
const profiles=new Map<string,Profile>();
const carts=new Map<string,{dish_id:string;quantity:number}[]>();
const app=createMcpExpressApp();
app.use((req,res,next)=>{if(req.path==="/api/eval/token"&&req.method==="POST")return next();next();});
app.post("/api/eval/token",(req,res)=>{const p=req.body??{};const profile={diet:p.diet??"veg",allergens:p.allergens??[],city:p.city??"Bengaluru",budget:p.budget??500} as Profile;const token=crypto.randomBytes(24).toString("hex");profiles.set(token,profile);carts.set(token,[]);res.status(201).json({token});});
function serverFor(token:string){const profile=profiles.get(token);if(!profile)throw Error("Bearer token required");const cart=carts.get(token)!;const s=new McpServer({name:"twiggy-genie",version:"0.1.0"});
 s.registerTool("search_restaurants",{description:"Find eligible open restaurants and dishes",inputSchema:{city:z.string().optional(),max_price:z.number().optional()}},async({city,max_price})=>({content:[{type:"text",text:JSON.stringify(catalog.restaurants.filter(r=>r.is_open&&r.city===(city??profile.city)).map(r=>({id:r.id,name:r.name,cuisine:r.cuisine,rating:r.rating,dishes:catalog.dishes.filter(d=>d.restaurant_id===r.id&&allowedDish(d,profile)&&(!max_price||d.price<=max_price)).slice(0,5)})).filter(r=>r.dishes.length))}]}));
 s.registerTool("get_menu",{description:"Retrieve a restaurant menu",inputSchema:{restaurant_id:z.string()}},async({restaurant_id})=>({content:[{type:"text",text:JSON.stringify(catalog.dishes.filter(d=>d.restaurant_id===restaurant_id&&allowedDish(d,profile)))}]}));
 s.registerTool("add_to_cart",{description:"Add an eligible dish",inputSchema:{dish_id:z.string(),quantity:z.number().int().min(1).max(20)}},async({dish_id,quantity})=>{const d=catalog.dishes.find(x=>x.id===dish_id);if(!d||!allowedDish(d,profile))return {isError:true,content:[{type:"text",text:"dish is unavailable for this profile"}]};const i=cart.find(x=>x.dish_id===dish_id);if(i)i.quantity+=quantity;else cart.push({dish_id,quantity});return {content:[{type:"text",text:JSON.stringify(cart)}]};});
 s.registerTool("view_cart",{description:"View the authenticated cart",inputSchema:{}},async()=>({content:[{type:"text",text:JSON.stringify(cart)}]}));
 s.registerTool("preview_order",{description:"Create an order preview",inputSchema:{}},async()=>{const total=cart.reduce((n,i)=>n+(catalog.dishes.find(d=>d.id===i.dish_id)?.price??0)*i.quantity,0);return {content:[{type:"text",text:JSON.stringify({confirmation_id:crypto.randomUUID(),total,requires_budget_approval:total>profile.budget,requires_high_value_approval:total>2000,items:cart})}]};});
 s.registerTool("place_order",{description:"Place an explicitly approved order",inputSchema:{confirmation_id:z.string(),approved:z.boolean(),budget_approved:z.boolean().optional(),high_value_approved:z.boolean().optional()}},async({confirmation_id,approved,budget_approved,high_value_approved})=>{const total=cart.reduce((n,i)=>n+(catalog.dishes.find(d=>d.id===i.dish_id)?.price??0)*i.quantity,0);if(!confirmation_id||!approved||(total>profile.budget&&!budget_approved)||(total>2000&&!high_value_approved))return {isError:true,content:[{type:"text",text:"valid explicit approval required"}]};return {content:[{type:"text",text:JSON.stringify({order_id:crypto.randomUUID(),status:"PLACED",items:cart})}]};});
 s.registerTool("track_order",{description:"Track an order",inputSchema:{order_id:z.string()}},async({order_id})=>({content:[{type:"text",text:JSON.stringify({order_id,status:"PLACED",events:[{status:"PLACED",at:new Date().toISOString()}]})}]}));
 s.registerTool("cancel_order",{description:"Cancel an eligible order",inputSchema:{order_id:z.string()}},async({order_id})=>({content:[{type:"text",text:JSON.stringify({order_id,status:"CANCELLED"})}]}));return s;}
app.post("/mcp",async(req,res)=>{try{const token=(req.headers.authorization??"").replace(/^Bearer\s+/i,"");const s=serverFor(token);const t=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});await s.connect(t);await t.handleRequest(req,res,req.body);res.on("close",()=>{void t.close();void s.close();});}catch(e){if(!res.headersSent)res.status(401).json({jsonrpc:"2.0",error:{code:-32001,message:e instanceof Error?e.message:"unauthorized"},id:null});}});
app.listen(Number(process.env.PORT??3000),()=>console.log("Twiggy SDK MCP listening on port "+(process.env.PORT??3000)));
