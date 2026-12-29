import { AuthenticationError, createAuthVerifier, type AuthenticatedUser } from "@desrius/auth-server";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { states, type CalculatorInput, type Scenario } from "../src/calculator";

type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  AUTH_URL: string;
  APP_URL: string;
};
type Variables = { user: AuthenticatedUser };
type AppEnv = { Bindings: Bindings; Variables: Variables };
type ScenarioRow = {
  id: string;
  name: string;
  input_json: string;
  created_at: string;
  updated_at: string;
};

const app = new Hono<AppEnv>();
const verifierCache = new Map<string, ReturnType<typeof createAuthVerifier>>();
const stateNames = states.map((state) => state.name) as [typeof states[number]["name"], ...typeof states[number]["name"][]];
const nonNegative = z.number().finite().min(0).max(1_000_000_000);
const calculatorSchema = z.object({
  name: z.string().trim().min(1).max(120),
  state: z.enum(stateNames),
  netIncome: z.number().finite().min(0).max(1_000_000),
  existingDebt: nonNegative,
  livingCostBuffer: z.number().finite().min(0).max(100_000),
  housingRatio: z.number().finite().min(5).max(80),
  equity: nonNegative,
  renovation: nonNegative,
  interestRate: z.number().finite().min(0).max(25),
  repaymentRate: z.number().finite().min(.1).max(20),
  fixedInterestYears: z.number().int().min(1).max(40),
  brokerMode: z.enum(["none", "split", "buyer", "custom"]),
  brokerRate: z.number().finite().min(0).max(20),
  notaryRate: z.number().finite().min(0).max(10),
  monthlyNonLoanCosts: z.number().finite().min(0).max(100_000),
  maintenanceReservePercent: z.number().finite().min(0).max(10)
});

function verifierFor(authUrl: string) {
  const existing = verifierCache.get(authUrl);
  if (existing) return existing;
  const verifier = createAuthVerifier({ authUrl });
  verifierCache.set(authUrl, verifier);
  return verifier;
}

async function authenticate(c: Context<AppEnv>, next: () => Promise<void>) {
  try {
    c.set("user", await verifierFor(c.env.AUTH_URL).request(c.req.raw));
    await ensureUser(c.env.DB, c.get("user"));
    await next();
  } catch (error) {
    if (error instanceof AuthenticationError) return c.json({ error: "Nicht angemeldet." }, 401);
    console.error("Authentication failed", error);
    return c.json({ error: "Anmeldung konnte nicht geprüft werden." }, 500);
  }
}

async function ensureUser(db: D1Database, user: AuthenticatedUser) {
  await db.prepare(`
    INSERT INTO users (id, email, name)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name, updated_at = CURRENT_TIMESTAMP
  `).bind(user.id, user.email, user.name).run();
}

function toScenario(row: ScenarioRow): Scenario {
  const result = calculatorSchema.safeParse(JSON.parse(row.input_json));
  if (!result.success) throw new Error(`Invalid stored scenario ${row.id}`);
  return {
    id: row.id,
    input: result.data as CalculatorInput,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function parseInput(c: Context<AppEnv>) {
  let json: unknown;
  try {
    json = await c.req.json();
  } catch {
    return { input: null, error: c.json({ error: "Ungültige JSON-Daten." }, 400) } as const;
  }
  const result = calculatorSchema.safeParse(json);
  if (!result.success) {
    const issue = result.error.issues[0];
    return { input: null, error: c.json({ error: issue?.message ?? "Ungültige Berechnung." }, 422) } as const;
  }
  return { input: result.data as CalculatorInput, error: null } as const;
}

async function ownedScenario(db: D1Database, userId: string, id: string) {
  return db.prepare(`
    SELECT id, name, input_json, created_at, updated_at
    FROM scenarios
    WHERE id = ? AND user_id = ?
  `).bind(id, userId).first<ScenarioRow>();
}

app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/health") return next();
  return authenticate(c, next);
});

app.get("/api/health", (c) => c.json({ ok: true }));

app.get("/api/scenarios", async (c) => {
  const result = await c.env.DB.prepare(`
    SELECT id, name, input_json, created_at, updated_at
    FROM scenarios
    WHERE user_id = ?
    ORDER BY updated_at DESC
    LIMIT 100
  `).bind(c.get("user").id).all<ScenarioRow>();
  return c.json({ scenarios: result.results.map(toScenario) });
});

app.post("/api/scenarios", async (c) => {
  const parsed = await parseInput(c);
  if (parsed.error) return parsed.error;
  const input = parsed.input;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await c.env.DB.prepare(`
    INSERT INTO scenarios (id, user_id, name, input_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(id, c.get("user").id, input.name, JSON.stringify(input), now, now).run();
  return c.json({ scenario: { id, input, createdAt: now, updatedAt: now } satisfies Scenario }, 201);
});

app.put("/api/scenarios/:id", async (c) => {
  const id = c.req.param("id");
  const existing = await ownedScenario(c.env.DB, c.get("user").id, id);
  if (!existing) return c.json({ error: "Berechnung nicht gefunden." }, 404);
  const parsed = await parseInput(c);
  if (parsed.error) return parsed.error;
  const input = parsed.input;
  const now = new Date().toISOString();
  await c.env.DB.prepare(`
    UPDATE scenarios
    SET name = ?, input_json = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).bind(input.name, JSON.stringify(input), now, id, c.get("user").id).run();
  return c.json({ scenario: { id, input, createdAt: existing.created_at, updatedAt: now } satisfies Scenario });
});

app.delete("/api/scenarios/:id", async (c) => {
  const result = await c.env.DB.prepare(`
    DELETE FROM scenarios
    WHERE id = ? AND user_id = ?
  `).bind(c.req.param("id"), c.get("user").id).run();
  if (!result.meta.changes) return c.json({ error: "Berechnung nicht gefunden." }, 404);
  return c.body(null, 204);
});

app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
