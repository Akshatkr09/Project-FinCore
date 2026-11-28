import { Router } from "express";
import { assessmentRoutes } from "./assessment-routes.js";
import { z } from "zod";
import { prisma } from "./db.js";
import { createWallet, walletBalance, transferFunds } from "./ledger.js";
import { hashPassword,verifyPassword,issueAccessToken,requireAuth,requireRoles } from "./auth.js";
import { HttpError } from "./http.js";
export const api=Router();
api.get("/health",(_req,res)=>res.json({status:"ok",service:"fincore-api"}));
api.post("/auth/register",async(req,res)=>{const x=z.object({email:z.string().email(),password:z.string().min(10),fullName:z.string().min(2)}).parse(req.body);const exists=await prisma.user.findUnique({where:{email:x.email.toLowerCase()}});if(exists)throw new HttpError(409,"Email already registered","EMAIL_EXISTS");const user=await prisma.user.create({data:{email:x.email.toLowerCase(),passwordHash:await hashPassword(x.password),fullName:x.fullName}});const wallet=await createWallet(user.id);res.status(201).json({user:{id:user.id,email:user.email,fullName:user.fullName,role:user.role},wallet});});
api.post("/auth/login",async(req,res)=>{const x=z.object({email:z.string().email(),password:z.string()}).parse(req.body);const user=await prisma.user.findUnique({where:{email:x.email.toLowerCase()}});if(!user||!(await verifyPassword(x.password,user.passwordHash)))throw new HttpError(401,"Invalid email or password","INVALID_CREDENTIALS");res.json({accessToken:issueAccessToken({id:user.id,email:user.email,role:user.role}),user:{id:user.id,email:user.email,fullName:user.fullName,role:user.role}});});
api.get("/me",requireAuth,async(req,res)=>{const user=await prisma.user.findUnique({where:{id:req.principal!.id},select:{id:true,email:true,fullName:true,role:true,createdAt:true}});res.json({user});});
api.get("/wallets",requireAuth,async(req,res)=>{const wallets=await prisma.wallet.findMany({where:{userId:req.principal!.id},include:{ledgerAccount:true},orderBy:{createdAt:"desc"}});const result=await Promise.all(wallets.map(async w=>({...w,balance:await walletBalance(w.id)})));res.json({data:result});});
api.post("/wallets",requireAuth,async(req,res)=>{const x=z.object({currency:z.string().length(3).transform(s=>s.toUpperCase())}).parse(req.body);res.status(201).json({wallet:await createWallet(req.principal!.id,x.currency)});});
api.post("/transfers",requireAuth,async(req,res)=>{const x=z.object({fromWalletId:z.string().min(1),toWalletId:z.string().min(1),amount:z.string().regex(/^\d+(\.\d{1,2})?$/),currency:z.string().length(3).transform(s=>s.toUpperCase())}).parse(req.body);const key=req.header("idempotency-key");if(!key||key.length<8||key.length>128)throw new HttpError(400,"A valid Idempotency-Key header is required","IDEMPOTENCY_KEY_REQUIRED");res.status(201).json({transfer:await transferFunds({...x,ownerId:req.principal!.id,idempotencyKey:key})});});
api.get("/transactions",requireAuth,async(req,res)=>{const walletIds=(await prisma.wallet.findMany({where:{userId:req.principal!.id},select:{id:true}})).map(w=>w.id);const page=Math.max(1,Number(req.query.page)||1);const pageSize=Math.min(50,Math.max(1,Number(req.query.pageSize)||20));const data=await prisma.transfer.findMany({where:{OR:[{fromWalletId:{in:walletIds}},{toWalletId:{in:walletIds}}]},orderBy:{createdAt:"desc"},skip:(page-1)*pageSize,take:pageSize});res.json({data,page,pageSize});});
api.get("/ops/audit",requireAuth,requireRoles("OPERATIONS_ANALYST","FINANCE_ADMIN","PLATFORM_ADMIN"),async(_req,res)=>{res.json({data:await prisma.auditEvent.findMany({orderBy:{createdAt:"desc"},take:100})});});
api.get("/ops/users",requireAuth,requireRoles("SUPPORT_AGENT","OPERATIONS_ANALYST","FINANCE_ADMIN","PLATFORM_ADMIN"),async(_req,res)=>{res.json({data:await prisma.user.findMany({select:{id:true,email:true,fullName:true,role:true,createdAt:true},take:100,orderBy:{createdAt:"desc"}})});});

api.use(assessmentRoutes);

