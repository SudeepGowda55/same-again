import type { Request } from "express";

// JSON:API style list envelope used by Foodics list endpoints: { data, links, meta }.
export function page<T>(req: Request, all: T[]) {
  const perPage = Math.min(Number(req.query.per_page ?? 50) || 50, 200);
  const current = Math.max(Number(req.query.page ?? 1) || 1, 1);
  const lastPage = Math.max(Math.ceil(all.length / perPage), 1);
  const path = `${req.protocol}://${req.get("host")}${req.path}`;
  const link = (n: number) => (n >= 1 && n <= lastPage ? `${path}?page=${n}` : null);
  const from = all.length ? (current - 1) * perPage + 1 : null;
  const data = all.slice((current - 1) * perPage, current * perPage);
  return {
    data,
    links: { first: link(1), last: link(lastPage), prev: link(current - 1), next: link(current + 1) },
    meta: { current_page: current, from, last_page: lastPage, path, per_page: perPage, to: from ? from + data.length - 1 : null, total: all.length },
  };
}
