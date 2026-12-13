// Fake seed data for the Foodics-shaped mock. Every business, person, phone
// number and order here is invented.
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { priceOrder } from "../src/foodics/pricing";

const prisma = new PrismaClient();

const branches = [
  { id: "9a1f03c2", name: "Olaya", nameLocalized: "العليا", reference: "B01", receivesOnlineOrders: true, address: "Olaya St, Riyadh (fake)" },
  { id: "9a1f07d8", name: "Al Malqa", nameLocalized: "الملقا", reference: "B02", receivesOnlineOrders: false, address: "Anas Ibn Malik Rd, Riyadh (fake)" },
];

const modifiers = [
  { id: "7c20a101", name: "Extras", reference: "M-EXTRAS", options: [
    { id: "7c20b111", name: "Extra garlic", sku: "OPT-GARLIC", price: 1 },
    { id: "7c20b112", name: "Extra cheese", sku: "OPT-CHEESE", price: 3 },
    { id: "7c20b113", name: "Extra meat", sku: "OPT-MEAT", price: 6 },
  ] },
  { id: "7c20a102", name: "Remove", reference: "M-REMOVE", options: [
    { id: "7c20b121", name: "No pickles", sku: "OPT-NOPICKLE", price: 0 },
    { id: "7c20b122", name: "No onions", sku: "OPT-NOONION", price: 0 },
  ] },
  { id: "7c20a103", name: "Spice", reference: "M-SPICE", options: [
    { id: "7c20b131", name: "Spicy", sku: "OPT-SPICY", price: 0 },
  ] },
];

const ALL = ["7c20a101", "7c20a102", "7c20a103"];
const products = [
  { id: "5e10c001", sku: "SHW-CH-SAND", name: "Chicken shawarma sandwich", nameLocalized: "ساندويتش شاورما دجاج", category: "Shawarma", price: 14, isActive: true, mods: ALL },
  { id: "5e10c002", sku: "SHW-CH-MEAL", name: "Chicken shawarma meal", nameLocalized: "وجبة شاورما دجاج", category: "Shawarma", price: 24, isActive: true, mods: ALL, description: "Sandwich, fries and garlic sauce" },
  { id: "5e10c003", sku: "SHW-BF-SAND", name: "Beef shawarma sandwich", nameLocalized: "ساندويتش شاورما لحم", category: "Shawarma", price: 17, isActive: true, mods: ALL },
  { id: "5e10c004", sku: "SHW-BF-MEAL", name: "Beef shawarma meal", nameLocalized: "وجبة شاورما لحم", category: "Shawarma", price: 27, isActive: true, mods: ALL, description: "Sandwich, fries and tahini" },
  { id: "5e10c005", sku: "FAL-WRAP", name: "Falafel wrap", nameLocalized: "لفافة فلافل", category: "Wraps", price: 11, isActive: true, mods: ["7c20a102", "7c20a103"] },
  { id: "5e10c006", sku: "GRL-MIXED", name: "Mixed grill plate", nameLocalized: "مشاوي مشكلة", category: "Grill", price: 45, isActive: false, mods: ["7c20a103"], description: "Out of stock today" },
  { id: "5e10c007", sku: "SID-FRIES", name: "Fries", nameLocalized: "بطاطس", category: "Sides", price: 8, isActive: true, mods: ["7c20a103"] },
  { id: "5e10c008", sku: "SID-HUMMUS", name: "Hummus", nameLocalized: "حمص", category: "Sides", price: 10, isActive: true, mods: [] },
  { id: "5e10c009", sku: "SID-MUTABBAL", name: "Mutabbal", nameLocalized: "متبل", category: "Sides", price: 11, isActive: true, mods: [] },
  { id: "5e10c010", sku: "SAL-FATTOUSH", name: "Fattoush", nameLocalized: "فتوش", category: "Salads", price: 15, isActive: true, mods: [] },
  { id: "5e10c011", sku: "DRK-PEPSI", name: "Pepsi", nameLocalized: "بيبسي", category: "Drinks", price: 5, isActive: true, mods: [] },
  { id: "5e10c012", sku: "DRK-DIET", name: "Diet Pepsi", nameLocalized: "بيبسي دايت", category: "Drinks", price: 5, isActive: true, mods: [] },
  { id: "5e10c013", sku: "DRK-WATER", name: "Water", nameLocalized: "ماء", category: "Drinks", price: 2, isActive: true, mods: [] },
  { id: "5e10c014", sku: "DRK-AYRAN", name: "Ayran", nameLocalized: "لبن عيران", category: "Drinks", price: 4, isActive: true, mods: [] },
  { id: "5e10c015", sku: "DRK-LEMINT", name: "Lemon mint", nameLocalized: "ليمون بالنعناع", category: "Drinks", price: 12, isActive: true, mods: [] },
  { id: "5e10c016", sku: "DES-KUNAFA", name: "Kunafa", nameLocalized: "كنافة", category: "Desserts", price: 18, isActive: true, mods: [] },
];

const customers = [
  { id: "3b70d001", name: "Ahmed Al-Harbi", dialCode: 966, phone: "551234567", email: "ahmed@example.com" },
  { id: "3b70d002", name: "Noura Al-Qahtani", dialCode: 966, phone: "501112233", email: "noura@example.com" },
  { id: "3b70d003", name: "Faisal Al-Otaibi", dialCode: 966, phone: "539876543", email: null, isBlacklisted: true },
];

type Line = { product_id: string; quantity: number; options?: { modifier_option_id: string; quantity: number }[] };
const history: { customer: string; daysAgo: number; branch: string; lines: Line[]; notes?: string }[] = [
  { customer: "3b70d001", daysAgo: 21, branch: "9a1f03c2", lines: [{ product_id: "5e10c004", quantity: 1 }, { product_id: "5e10c011", quantity: 1 }] },
  { customer: "3b70d001", daysAgo: 9, branch: "9a1f03c2", lines: [{ product_id: "5e10c002", quantity: 1, options: [{ modifier_option_id: "7c20b111", quantity: 1 }] }, { product_id: "5e10c014", quantity: 1 }] },
  { customer: "3b70d001", daysAgo: 3, branch: "9a1f03c2", lines: [{ product_id: "5e10c002", quantity: 1, options: [{ modifier_option_id: "7c20b111", quantity: 1 }] }, { product_id: "5e10c011", quantity: 1 }] },
  { customer: "3b70d002", daysAgo: 6, branch: "9a1f03c2", lines: [{ product_id: "5e10c005", quantity: 2, options: [{ modifier_option_id: "7c20b131", quantity: 2 }] }, { product_id: "5e10c008", quantity: 1 }, { product_id: "5e10c013", quantity: 2 }] },
  { customer: "3b70d003", daysAgo: 30, branch: "9a1f03c2", lines: [{ product_id: "5e10c003", quantity: 1 }] },
];

async function main() {
  await prisma.$transaction([
    prisma.order.deleteMany(), prisma.quote.deleteMany(), prisma.callSession.deleteMany(),
    prisma.productModifier.deleteMany(), prisma.modifierOption.deleteMany(), prisma.modifier.deleteMany(),
    prisma.product.deleteMany(), prisma.customer.deleteMany(), prisma.branch.deleteMany(),
  ]);
  await prisma.$executeRawUnsafe(`ALTER SEQUENCE "Order_number_seq" RESTART WITH 1041`);
  await prisma.branch.createMany({ data: branches });
  for (const m of modifiers) {
    await prisma.modifier.create({ data: { id: m.id, name: m.name, reference: m.reference, options: { create: m.options } } });
  }
  for (const [i, p] of products.entries()) {
    const { mods, ...data } = p;
    await prisma.product.create({ data: { ...data, sort: i, modifiers: { create: mods.map((modifierId) => ({ modifierId })) } } });
  }
  await prisma.customer.createMany({ data: customers });

  const catalogue = await prisma.product.findMany({ include: { modifiers: { include: { modifier: { include: { options: true } } } } } });
  for (const h of history) {
    const priced = priceOrder(catalogue, h.lines);
    const when = new Date(Date.now() - h.daysAgo * 86400_000);
    await prisma.order.create({ data: {
      id: randomUUID(), type: 2, status: 4, branchId: h.branch, customerId: h.customer,
      subtotalPrice: priced.subtotal_price, totalPrice: priced.total_price, taxAmount: priced.tax_amount,
      roundingAmount: priced.rounding_amount, products: priced.products, createdAt: when,
    } });
  }
  console.log(`seeded ${branches.length} branches, ${products.length} products, ${customers.length} customers, ${history.length} past orders`);
}

main().finally(() => prisma.$disconnect());
