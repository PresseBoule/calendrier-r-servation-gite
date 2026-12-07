// supabase/functions/server/index.tsx
import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

// supabase/functions/server/bookingRules.mjs
var GITES = { soum: "Le Soum", tech: "Le Tech", suyen: "Le Suyen", estaing: "L\u2019Estaing" };
var MAX_DAILY_SLOTS = 2;
var HOURS = [15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1];

// supabase/functions/server/bookings.ts
var validDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
function registerBookings(app2, db2) {
  const prefix = "/make-server-2b20b999";
  async function loadRules() {
    const { data, error } = await db2().from("kv_store_66cb1054").select("value").eq("key", "cms:published").maybeSingle();
    if (error) throw error;
    const rules = data?.value?.content?.bookingRules;
    if (!rules) return { wellnessHours: HOURS, wellnessDailyHours: MAX_DAILY_SLOTS };
    if (!Array.isArray(rules.wellnessHours) || !rules.wellnessHours.length || rules.wellnessHours.length > 24 || new Set(rules.wellnessHours).size !== rules.wellnessHours.length || rules.wellnessHours.some((hour) => !Number.isInteger(hour) || hour < 0 || hour > 23) || !Number.isInteger(rules.wellnessDailyHours) || rules.wellnessDailyHours < 1 || rules.wellnessDailyHours > rules.wellnessHours.length) throw Error("R\xE8gles invalides");
    const wellnessHours = rules.wellnessHours.filter((hour) => ![12, 13, 14].includes(hour));
    if (!wellnessHours.length) throw Error("Aucun cr\xE9neau disponible");
    return { wellnessHours, wellnessDailyHours: rules.wellnessDailyHours };
  }
  app2.get(`${prefix}/bookings`, async (c) => {
    try {
      const bookings = [];
      let expected;
      for (let offset = 0; offset < 5e4; offset += 500) {
        const { data, error, count } = await db2().from("kv_store_2b20b999").select("key,value", { count: "exact" }).like("key", "booking:%").order("key").range(offset, offset + 499);
        if (error || !Array.isArray(data) || count === null || expected !== void 0 && expected !== count) throw Error("Calendar incomplete");
        expected = count;
        bookings.push(...data.map((row) => row.value));
        if (bookings.length === count) {
          const active = bookings.filter((row) => !["cancelled", "rejected"].includes(row.status));
          if (active.some((row) => !validDate(row.date) || !Number.isInteger(row.hour) || row.hour < 0 || row.hour > 23)) throw Error("Invalid calendar");
          return c.json({ bookings: active.map((row) => ({ date: row.date, hour: row.hour })) });
        }
        if (data.length !== 500) throw Error("Calendar incomplete");
      }
      throw Error("Calendar too large");
    } catch {
      return c.json({ error: "Calendrier indisponible. R\xE9essayez plus tard." }, 503);
    }
  });
  async function create(c, batch) {
    try {
      const raw = await c.req.text();
      if (raw.length > 4e3) return c.json({ error: "Demande trop volumineuse" }, 413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return c.json({ error: "Demande invalide" }, 400);
      }
      const { date, gite, clientName, clientEmail } = body, slots = batch ? body.slots : [body.hour];
      const rules = await loadRules();
      if (!validDate(date) || !Object.hasOwn(GITES, gite) || typeof clientName !== "string" || !clientName.trim() || clientName.length > 150 || typeof clientEmail !== "string" || clientEmail.length > 254 || !/^\S+@[^\s@]+\.[^\s@]+$/.test(clientEmail) || !Array.isArray(slots) || slots.length < 1 || slots.length > 24 || new Set(slots).size !== slots.length || !slots.every((hour) => Number.isInteger(hour) && rules.wellnessHours.includes(hour))) return c.json({ error: "Date, cr\xE9neaux ou coordonn\xE9es invalides" }, 400);
      if (slots.length > rules.wellnessDailyHours) return c.json({ error: `Maximum ${rules.wellnessDailyHours} heure(s) de r\xE9servation par jour et par g\xEEte.` }, 400);
      if (date < new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(/* @__PURE__ */ new Date())) return c.json({ error: "La date de r\xE9servation est pass\xE9e." }, 400);
      const bookings = slots.map((hour) => ({ id: crypto.randomUUID(), date, hour, gite, clientName: clientName.trim(), clientEmail: clientEmail.trim(), status: "accepted", createdAt: (/* @__PURE__ */ new Date()).toISOString() }));
      const { data, error } = await db2().rpc("soulor_create_wellness_group", { p_bookings: bookings });
      if (error) throw error;
      if (!data?.success) return c.json({ error: data?.code === "daily_limit" ? `Ce g\xEEte a d\xE9j\xE0 atteint sa limite de ${rules.wellnessDailyHours} heure(s) pour cette journ\xE9e.` : "Un cr\xE9neau vient d\u2019\xEAtre r\xE9serv\xE9. Actualisez le calendrier." }, 409);
      return c.json({ success: true });
    } catch {
      return c.json({ error: "Impossible d\u2019enregistrer la r\xE9servation. Actualisez avant de r\xE9essayer." }, 503);
    }
  }
  app2.post(`${prefix}/bookings/batch`, (c) => create(c, true));
  app2.post(`${prefix}/bookings`, (c) => create(c, false));
}

// supabase/functions/server/index.tsx
var app = new Hono();
app.use("*", logger(console.log));
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600
  })
);
app.get("/make-server-2b20b999/health", (c) => {
  return c.json({ status: "ok" });
});
var db = () => createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
registerBookings(app, db);
Deno.serve(app.fetch);
