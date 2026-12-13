import type { Branch, Customer, Modifier, ModifierOption, Order, Product } from "@prisma/client";

export const branchOut = (b: Branch) => ({
  id: b.id, name: b.name, name_localized: b.nameLocalized, reference: b.reference,
  type: 1, receives_online_orders: b.receivesOnlineOrders, address: b.address,
});

type ProductWithMods = Product & { modifiers: { modifier: Modifier & { options: ModifierOption[] } }[] };

export const productOut = (p: ProductWithMods, includeModifiers: boolean) => ({
  id: p.id, sku: p.sku, name: p.name, name_localized: p.nameLocalized, description: p.description,
  price: p.price, is_active: p.isActive, category: { name: p.category },
  ...(includeModifiers && {
    modifiers: p.modifiers.map(({ modifier: m }) => ({
      id: m.id, name: m.name, name_localized: m.nameLocalized, reference: m.reference,
      options: m.options.map((o) => ({ id: o.id, name: o.name, name_localized: o.nameLocalized, sku: o.sku, price: o.price })),
    })),
  }),
});

export const customerOut = (c: Customer) => ({
  id: c.id, name: c.name, dial_code: c.dialCode, phone: c.phone, email: c.email,
  is_blacklisted: c.isBlacklisted, created_at: c.createdAt.toISOString().replace("T", " ").slice(0, 19),
});

export const ORDER_STATUS: Record<number, string> = { 1: "Pending", 2: "Active", 3: "Declined", 4: "Closed", 5: "Returned", 6: "Joined", 7: "Void" };

export const orderOut = (o: Order & { customer?: Customer | null; branch?: Branch | null }, include: Set<string>) => ({
  id: o.id, type: o.type, source: o.source, status: o.status, reference: String(o.number), number: o.number,
  subtotal_price: o.subtotalPrice, total_price: o.totalPrice, rounding_amount: o.roundingAmount,
  tax_exclusive_total_price: Math.round((o.totalPrice - o.taxAmount) * 100) / 100,
  kitchen_notes: o.kitchenNotes, customer_notes: o.customerNotes,
  created_at: o.createdAt.toISOString().replace("T", " ").slice(0, 19),
  products: o.products,
  ...(include.has("customer") && { customer: o.customer ? customerOut(o.customer) : null }),
  ...(include.has("branch") && { branch: o.branch ? branchOut(o.branch) : null }),
});
