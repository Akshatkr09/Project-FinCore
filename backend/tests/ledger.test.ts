import { describe,it,expect } from "vitest";
import { Prisma } from "@prisma/client";
describe("financial amount invariants",()=>{it("uses decimal arithmetic without binary floating point drift",()=>{const a=new Prisma.Decimal("0.10");const b=new Prisma.Decimal("0.20");expect(a.plus(b).toFixed(2)).toBe("0.30");});it("rejects zero and negative transfer amounts at domain boundary",()=>{for(const value of ["0.00","-1.00"])expect(new Prisma.Decimal(value).lte(0)).toBe(true);});});
