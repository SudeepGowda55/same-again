// Thin HTTP client for the Foodics API v5. The base URL is an environment
// variable, designed to point at the Foodics sandbox; not yet tested against it
// (it needs extra includes, OAuth and real branch ids).
export class FoodicsError extends Error {
  constructor(public status: number, public body: { message?: string; errors?: Record<string, string[]> }) {
    super(body?.message ?? `Foodics API ${status}`);
  }
}

export class FoodicsClient {
  constructor(private baseUrl: string, private token: string) {}

  private async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) throw new FoodicsError(res.status, json);
    return json as T;
  }

  get<T = any>(path: string) {
    return this.call<{ data: T }>("GET", path).then((r) => r.data);
  }

  post<T = any>(path: string, body: unknown) {
    return this.call<{ data: T }>("POST", path, body).then((r) => r.data);
  }
}
