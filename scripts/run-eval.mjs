import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

const dir = await mkdtemp(join(tmpdir(),"twiggy-eval-"));
const server = spawn(process.execPath,["--import","tsx","src/server.ts"],{
  env:{...process.env,PORT:"0",STATE_FILE:join(dir,"state.json")},
  stdio:["ignore","pipe","inherit"]
});
try {
  const [output] = await Promise.race([once(server.stdout,"data"),once(server,"exit").then(()=>{throw Error("Server failed to start");})]);
  const base = String(output).match(/http:\/\/localhost:\d+/)[0].replace("localhost","127.0.0.1");
  for (const limit of [3,40]) {
    const runner = spawn(process.execPath,["scripts/evaluate.mjs"],{
      env:{...process.env,BASE_URL:base,EVAL_LIMIT:String(limit)},stdio:"inherit"
    });
    const [code] = await once(runner,"exit");
    if (code) throw Error("Evaluation failed to execute");
  }
  for (const script of ["scripts/evaluate-genie.mjs","scripts/evaluate-conversation.mjs"]) {
    const genie = spawn(process.execPath,[script],{
      env:{...process.env,BASE_URL:base},stdio:"inherit"
    });
    const [code] = await once(genie,"exit");
    if (code !== 0) throw Error("Genie evaluation failed to execute: " + script);
  }
} finally {
  const stopped = once(server,"exit");
  server.kill();
  await stopped;
  await rm(dir,{recursive:true,force:true});
}
