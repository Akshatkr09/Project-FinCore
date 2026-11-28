import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { Request, Response, NextFunction } from "express";
import { env } from "./config.js";
import { HttpError } from "./http.js";
export type Principal={id:string,email:string,role:string};
declare global { namespace Express { interface Request { principal?:Principal } } }
export async function hashPassword(password:string){return bcrypt.hash(password,12);}
export async function verifyPassword(password:string,hash:string){return bcrypt.compare(password,hash);}
export function issueAccessToken(p:Principal){return jwt.sign(p,env.JWT_ACCESS_SECRET,{expiresIn:env.ACCESS_TOKEN_TTL as jwt.SignOptions["expiresIn"]});}
export function requireAuth(req:Request,_res:Response,next:NextFunction){const h=req.header("authorization");if(!h?.startsWith("Bearer "))return next(new HttpError(401,"Authentication required","UNAUTHENTICATED"));try{req.principal=jwt.verify(h.slice(7),env.JWT_ACCESS_SECRET) as Principal;next();}catch{return next(new HttpError(401,"Invalid or expired access token","INVALID_TOKEN"));}}
export function requireRoles(...roles:string[]){return (req:Request,_res:Response,next:NextFunction)=>{if(!req.principal||!roles.includes(req.principal.role))return next(new HttpError(403,"Insufficient permissions","FORBIDDEN"));next();};}
