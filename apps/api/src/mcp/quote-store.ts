import type { PrismaClient } from "@prisma/client";
import type { QuoteRecord, QuoteStore } from "./server";

export const prismaQuoteStore = (db: PrismaClient): QuoteStore => ({
  create: async (q) => {
    await db.quote.create({ data: { ...q, request: q.request as object, summary: q.summary as object } });
  },
  get: async (id) => (await db.quote.findUnique({ where: { id } })) as QuoteRecord | null,
  markPlaced: async (id) => {
    await db.quote.update({ where: { id }, data: { placedAt: new Date() } });
  },
});

export const memoryQuoteStore = (): QuoteStore => {
  const m = new Map<string, QuoteRecord>();
  return {
    create: async (q) => void m.set(q.id, { ...q, placedAt: null }),
    get: async (id) => m.get(id) ?? null,
    markPlaced: async (id) => void (m.get(id)!.placedAt = new Date()),
  };
};
