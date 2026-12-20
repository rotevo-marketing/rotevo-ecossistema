// Valida o proprio executor contra o simulador local (sem rede externa).
import {startR2Simulator} from "../security/r2-simulator.mjs";
import {spawn} from "node:child_process";
const B="rotevo-lab-r2-selftest",sim=await startR2Simulator({accessKeyId:"AKSIM",secretAccessKey:"sk-sintetica-0123456789",bucket:B});
const code=await new Promise(res=>spawn(process.execPath,["scripts/ops/r2-homologar-real.mjs"],{stdio:"inherit",env:{...process.env,R2_ACCOUNT_ID:"0123456789abcdef0123456789abcdef",R2_BUCKET:B,R2_ACCESS_KEY_ID:"AKSIM",R2_SECRET_ACCESS_KEY:"sk-sintetica-0123456789",R2_HOM_SELFTEST_ENDPOINT:sim.origin}}).on("exit",c=>res(c??1)));
await sim.close();process.exit(code);
