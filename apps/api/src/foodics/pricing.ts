// Tax-inclusive pricing as described in the Foodics "Making Orders" guide
// (orders_calculator) with a single 15% VAT tax, the Saudi rate.
export const VAT_RATE = 15;
export const VAT_TAX_ID = "4d00e015";

const round2 = (n: number) => Math.round(n * 100) / 100;
const exclusive = (inclusive: number) => inclusive / (1 + VAT_RATE / 100);

export type OptionInput = { modifier_option_id: string; quantity: number; unit_price: number };
export type LineInput = { product_id: string; quantity: number; unit_price: number; options?: OptionInput[]; kitchen_notes?: string };

export function calculate(lines: LineInput[]) {
  const products = lines.map((l) => {
    const options = (l.options ?? []).map((o) => {
      const total = o.unit_price * o.quantity;
      return { ...o, total_price: round2(total), tax_exclusive_unit_price: exclusive(o.unit_price), tax_exclusive_total_price: exclusive(total) };
    });
    const total = l.unit_price * l.quantity + options.reduce((s, o) => s + o.total_price, 0);
    return {
      ...l,
      options,
      tax_exclusive_unit_price: exclusive(l.unit_price),
      tax_exclusive_total_price: exclusive(total),
      total_price: round2(total),
      tax_exclusive_discount_amount: 0,
      discount_amount: 0,
      taxes: [{ id: VAT_TAX_ID, rate: VAT_RATE, amount: round2(total - exclusive(total)) }],
    };
  });
  const raw = products.reduce((s, p) => s + p.total_price, 0);
  const total_price = round2(raw);
  return {
    products,
    subtotal_price: total_price,
    tax_amount: round2(products.reduce((s, p) => s + p.taxes[0].amount, 0)),
    rounding_amount: round2(total_price - raw),
    total_price,
  };
}

type Catalogue = {
  id: string; name: string; price: number;
  modifiers: { modifier: { options: { id: string; name: string; price: number }[] } }[];
}[];

// Fills unit prices from the menu (used by the seed and by the agent's
// quote tool, so prices never come from the language model).
export function withMenuPrices(catalogue: Catalogue, lines: { product_id: string; quantity: number; options?: { modifier_option_id: string; quantity: number }[] }[]): LineInput[] {
  return lines.map((l) => {
    const p = catalogue.find((c) => c.id === l.product_id);
    if (!p) throw new Error(`Unknown product ${l.product_id}`);
    const opts = p.modifiers.flatMap((m) => m.modifier.options);
    return {
      product_id: p.id, quantity: l.quantity, unit_price: p.price,
      options: (l.options ?? []).map((o) => {
        const opt = opts.find((x) => x.id === o.modifier_option_id);
        if (!opt) throw new Error(`Option ${o.modifier_option_id} is not available on ${p.name}`);
        return { modifier_option_id: opt.id, quantity: o.quantity, unit_price: opt.price };
      }),
    };
  });
}

export function priceOrder(catalogue: Catalogue, lines: Parameters<typeof withMenuPrices>[1]) {
  const priced = calculate(withMenuPrices(catalogue, lines));
  return { ...priced, products: priced.products.map((p) => snapshot(catalogue, p)) };
}

// Adds the product and option names the way an included order shows them.
export function snapshot(catalogue: Catalogue, p: ReturnType<typeof calculate>["products"][number]) {
  const prod = catalogue.find((c) => c.id === p.product_id)!;
  const opts = prod.modifiers.flatMap((m) => m.modifier.options);
  return {
    ...p,
    product: { id: prod.id, name: prod.name },
    options: p.options.map((o) => ({ ...o, modifier_option: { id: o.modifier_option_id, name: opts.find((x) => x.id === o.modifier_option_id)?.name ?? o.modifier_option_id } })),
  };
}
