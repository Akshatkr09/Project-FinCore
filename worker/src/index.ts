import dotenv from "dotenv";import {Queue,Worker} from "bullmq";import { Redis } from "ioredis";import path from "node:path";import {fileURLToPath} from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url));dotenv.config({path:path.resolve(here,"../../.env")});
const connection=new Redis(process.env.REDIS_URL??"redis://localhost:6379",{maxRetriesPerRequest:null});
export const operationsQueue=new Queue("fincore-operations",{connection});
const worker=new Worker("fincore-operations",async job=>{switch(job.name){case "risk-evaluation":return {evaluated:true,jobId:job.id,receivedAt:new Date().toISOString()};case "statement-export":return {accepted:true,jobId:job.id};default:throw new Error(`Unsupported job type: ${job.name}`);}}, {connection,concurrency:5});
worker.on("completed",job=>console.log("Job completed",job.id));worker.on("failed",(job,error)=>console.error("Job failed",job?.id,error.message));
console.log("FinCore worker listening");const stop=async()=>{await worker.close();await operationsQueue.close();await connection.quit();process.exit(0);};process.on("SIGINT",stop);process.on("SIGTERM",stop);
