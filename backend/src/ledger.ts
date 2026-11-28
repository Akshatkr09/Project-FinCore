import { Prisma, EntryDirection } from "@prisma/client";
import { prisma } from "./db.js";
import { HttpError } from "./http.js";
const money=(n:Prisma.Decimal|string|number)=>new Prisma.Decimal(n).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);
export async function createWallet(userId:string,currency="INR"){
 return prisma.$transaction(async tx=>{const wallet=await tx.wallet.create({data:{userId,currency}});await tx.ledgerAccount.create({data:{walletId:wallet.id,code:`WALLET:${wallet.id}`,currency}});return wallet;});
}
export async function walletBalance(walletId:string){
 const account=await prisma.ledgerAccount.findUnique({where:{walletId}});if(!account)throw new HttpError(404,"Wallet not found","WALLET_NOT_FOUND");
 const entries=await prisma.ledgerEntry.findMany({where:{accountId:account.id},select:{direction:true,amount:true}});
 return entries.reduce((sum,e)=>sum.add(e.direction===EntryDirection.CREDIT?e.amount:e.amount.neg()),new Prisma.Decimal(0)).toFixed(2);
}
export async function transferFunds(input:{fromWalletId:string,toWalletId:string,ownerId:string,amount:string,currency:string,idempotencyKey:string}){
 const amount=money(input.amount);if(!amount.isFinite()||amount.lte(0))throw new HttpError(400,"Amount must be greater than zero","INVALID_AMOUNT");if(input.fromWalletId===input.toWalletId)throw new HttpError(400,"Source and destination wallets must differ","SAME_WALLET");
 try{return await prisma.$transaction(async tx=>{
   const prior=await tx.ledgerTransaction.findUnique({where:{idempotencyKey:input.idempotencyKey},include:{entries:true}});if(prior)return {transactionId:prior.id,reference:prior.reference,replayed:true};
   const [from,to]=await Promise.all([tx.wallet.findUnique({where:{id:input.fromWalletId},include:{ledgerAccount:true}}),tx.wallet.findUnique({where:{id:input.toWalletId},include:{ledgerAccount:true}})]);
   if(!from||!to||!from.ledgerAccount||!to.ledgerAccount)throw new HttpError(404,"Wallet not found","WALLET_NOT_FOUND");
   if(from.userId!==input.ownerId)throw new HttpError(403,"You cannot debit this wallet","WALLET_FORBIDDEN");
   if(from.status!=="ACTIVE"||to.status!=="ACTIVE")throw new HttpError(409,"Both wallets must be active","WALLET_INACTIVE");
   if(from.currency!==input.currency||to.currency!==input.currency)throw new HttpError(400,"Currency mismatch","CURRENCY_MISMATCH");
   const rows=await tx.ledgerEntry.findMany({where:{accountId:from.ledgerAccount.id},select:{direction:true,amount:true}});
   const balance=rows.reduce((s,e)=>s.add(e.direction==="CREDIT"?e.amount:e.amount.neg()),new Prisma.Decimal(0));if(balance.lt(amount))throw new HttpError(409,"Insufficient funds","INSUFFICIENT_FUNDS");
   const reference=`FC-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
   const ledger=await tx.ledgerTransaction.create({data:{reference,type:"WALLET_TRANSFER",idempotencyKey:input.idempotencyKey,description:"Wallet transfer"}});
   await tx.ledgerEntry.createMany({data:[{transactionId:ledger.id,accountId:from.ledgerAccount.id,direction:"DEBIT",amount,currency:input.currency},{transactionId:ledger.id,accountId:to.ledgerAccount.id,direction:"CREDIT",amount,currency:input.currency}]});
   await tx.transfer.create({data:{fromWalletId:from.id,toWalletId:to.id,amount,currency:input.currency,ledgerTransactionId:ledger.id}});
   await tx.auditEvent.create({data:{actorId:input.ownerId,action:"TRANSFER_COMPLETED",entityType:"LedgerTransaction",entityId:ledger.id,metadata:{amount:amount.toFixed(2),currency:input.currency}}});
   return {transactionId:ledger.id,reference,replayed:false};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}
 catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002"){const prior=await prisma.ledgerTransaction.findUnique({where:{idempotencyKey:input.idempotencyKey}});if(prior)return {transactionId:prior.id,reference:prior.reference,replayed:true};}throw e;}
}
