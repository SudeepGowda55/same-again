// A mock of the parts of the Foodics API v5 the call-center flow uses, shaped
// after https://developers.foodics.com/guides/call_center_integration and
// https://developers.foodics.com/guides/making-orders . Not Foodics' code.
import { Body, CanActivate, Controller, ExecutionContext, Get, HttpCode, HttpException, Inject, Injectable, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { randomUUID } from "node:crypto";
import { config } from "../config";
import { PrismaService } from "../prisma.service";
import { page } from "./envelope";
import { calculate, snapshot, type LineInput } from "./pricing";
import { branchOut, customerOut, orderOut, productOut } from "./serialize";

@Injectable()
class BearerGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const auth = ctx.switchToHttp().getRequest<Request>().headers.authorization ?? "";
    if (auth !== `Bearer ${config.foodicsToken}`) throw new HttpException({ message: "Unauthenticated." }, 401);
    return true;
  }
}

const invalid = (errors: Record<string, string[]>) => new HttpException({ message: "The given data was invalid.", errors }, 422);
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digits = (s: string) => s.replace(/\D/g, "").replace(/^(00)?966/, "").replace(/^0/, "");
const includes = (q: unknown) => new Set(String(q ?? "").split(",").map((s) => s.trim()).filter(Boolean));

type OrderBody = {
  id?: string; type?: number; branch_id?: string; customer_id?: string; kitchen_notes?: string; customer_notes?: string;
  products?: LineInput[];
};

@Controller("v5")
@UseGuards(BearerGuard)
export class FoodicsController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get("whoami")
  whoami() {
    return { data: { user: { id: "2c00a001", name: "Same Again agent (API user)" }, business: { id: "1a00b001", name: "Demo Shawarma House (fake)", reference: 100001 } } };
  }

  @Get("settings")
  settings() {
    return { data: { business_currency: { code: "SAR", symbol: "SAR" }, business_timezone: "Asia/Riyadh", tax_inclusive_pricing: true } };
  }

  @Get("branches")
  async branches(@Req() req: Request) {
    return page(req, (await this.db.branch.findMany({ orderBy: { reference: "asc" } })).map(branchOut));
  }

  @Get("products")
  async products(@Req() req: Request, @Query("include") include?: string) {
    const rows = await this.db.product.findMany({ orderBy: { sort: "asc" }, include: { modifiers: { include: { modifier: { include: { options: true } } } } } });
    return page(req, rows.map((p) => productOut(p, includes(include).has("modifiers"))));
  }

  @Get("customers")
  async customers(@Req() req: Request, @Query("filter") filter: Record<string, string> = {}) {
    const rows = await this.db.customer.findMany({ where: filter.phone ? { phone: digits(filter.phone) } : {}, orderBy: { createdAt: "asc" } });
    return page(req, rows.map(customerOut));
  }

  @Post("customers")
  async createCustomer(@Body() body: { name?: string; phone?: string; dial_code?: number; email?: string }) {
    const errors: Record<string, string[]> = {};
    if (!body.name) errors.name = ["The name field is required."];
    if (!body.phone) errors.phone = ["The phone field is required."];
    if (Object.keys(errors).length) throw invalid(errors);
    const phone = digits(body.phone!);
    if (await this.db.customer.findUnique({ where: { phone } })) throw invalid({ phone: ["The phone has already been taken."] });
    const c = await this.db.customer.create({ data: { id: randomUUID().slice(0, 8), name: body.name!, phone, dialCode: body.dial_code ?? 966, email: body.email } });
    return { data: customerOut(c) };
  }

  @Get("orders")
  async orders(@Req() req: Request, @Query("filter") filter: Record<string, string> = {}, @Query("include") include?: string) {
    const rows = await this.db.order.findMany({
      where: {
        ...(filter.customer_id && { customerId: filter.customer_id }),
        ...(filter.branch_id && { branchId: filter.branch_id }),
        ...(filter.status && { status: Number(filter.status) }),
        // Demo only: placed orders drop off after 30 minutes, so one visitor's order isn't the next one's "usual".
        OR: [{ status: { not: 1 } }, { createdAt: { gte: new Date(Date.now() - 30 * 60_000) } }],
      },
      orderBy: { createdAt: req.query.sort === "created_at" ? "asc" : "desc" },
      include: { customer: true, branch: true },
      take: 200,
    });
    return page(req, rows.map((o) => orderOut(o, includes(include))));
  }

  @Get("orders/:id")
  async order(@Param("id") id: string, @Query("include") include?: string) {
    const o = await this.db.order.findUnique({ where: { id }, include: { customer: true, branch: true } });
    if (!o) throw new HttpException({ message: "Not found." }, 404);
    return { data: orderOut(o, includes(include)) };
  }

  @Post("orders_calculator")
  @HttpCode(200)
  async calculator(@Body() body: OrderBody) {
    const { lines } = await this.validate(body, false);
    return { data: { id: body.id, type: body.type, branch_id: body.branch_id, ...calculate(lines) } };
  }

  @Post("orders")
  async createOrder(@Body() body: OrderBody) {
    const { lines, catalogue } = await this.validate(body, true);
    if (await this.db.order.findUnique({ where: { id: body.id! } })) throw invalid({ id: ["Duplicate ID."] });
    const priced = calculate(lines);
    const o = await this.db.order.create({
      data: {
        id: body.id!, type: body.type!, branchId: body.branch_id!, customerId: body.customer_id ?? null, status: 1,
        subtotalPrice: priced.subtotal_price, totalPrice: priced.total_price, taxAmount: priced.tax_amount, roundingAmount: priced.rounding_amount,
        kitchenNotes: body.kitchen_notes ?? null, customerNotes: body.customer_notes ?? null,
        products: priced.products.map((p) => snapshot(catalogue, p)),
      },
      include: { customer: true, branch: true },
    }).catch((e: { code?: string }) => {
      if (e.code === "P2002") throw invalid({ id: ["Duplicate ID."] });
      throw e;
    });
    return { data: orderOut(o, new Set(["customer", "branch"])) };
  }

  private async validate(body: OrderBody, forCreate: boolean) {
    const errors: Record<string, string[]> = {};
    if (!body.id) errors.id = ["The id field is required."];
    else if (!UUID_V4.test(body.id)) errors.id = ["The id must be a valid UUID."];
    if (![1, 2, 3, 4].includes(Number(body.type))) errors.type = ["The selected type is invalid."];
    if (!body.branch_id) errors.branch_id = ["The branch id field is required."];
    if (!Array.isArray(body.products) || body.products.length === 0) errors.products = ["The products field is required."];
    if (Object.keys(errors).length) throw invalid(errors);

    const branch = await this.db.branch.findUnique({ where: { id: body.branch_id! } });
    if (!branch) throw invalid({ branch_id: ["The selected branch id is invalid."] });
    if (forCreate && !branch.receivesOnlineOrders) throw invalid({ branch_id: ["The selected branch does not receive online orders."] });
    if (forCreate && body.customer_id && !(await this.db.customer.findUnique({ where: { id: body.customer_id } })))
      throw invalid({ customer_id: ["The selected customer id is invalid."] });

    const catalogue = await this.db.product.findMany({ include: { modifiers: { include: { modifier: { include: { options: true } } } } } });
    body.products!.forEach((l, i) => {
      const p = catalogue.find((c) => c.id === l.product_id);
      if (!p) errors[`products.${i}.product_id`] = ["The selected product id is invalid."];
      else if (!p.isActive) errors[`products.${i}.product_id`] = ["The selected product is inactive."];
      if (!(Number(l.quantity) > 0)) errors[`products.${i}.quantity`] = ["The quantity must be greater than 0."];
      if (typeof l.unit_price !== "number") errors[`products.${i}.unit_price`] = ["The unit price field is required."];
      const opts = p?.modifiers.flatMap((m) => m.modifier.options) ?? [];
      (l.options ?? []).forEach((o, j) => {
        if (!opts.some((x) => x.id === o.modifier_option_id)) errors[`products.${i}.options.${j}.modifier_option_id`] = ["The selected modifier option id is invalid."];
      });
    });
    if (Object.keys(errors).length) throw invalid(errors);
    return { lines: body.products!, catalogue };
  }
}
