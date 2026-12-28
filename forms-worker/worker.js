/**
 * North Peak Recovery form backend.
 * POST /api/submissions from northpeakrecovery.com lead forms.
 * Emails the inbox in env.FORM_INBOX after validation, a honeypot check,
 * and Turnstile verification when env.TURNSTILE_SECRET_KEY is set.
 */
import { EmailMessage } from "cloudflare:email";

const ORIGINS = new Set([
  "https://northpeakrecovery.com",
  "https://www.northpeakrecovery.com"
]);
const FORMS = {
  c: "Check my funds",
  "consultation-post-sale": "Free consultation (after a sale)",
  "consultation-pre-sale": "Free consultation (before a sale)",
  "loan-recovery": "Loan recovery intake",
  "map-modal": "Homepage map check"
};
const EMAIL_RE = /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[A-Za-z]{2,}$/;
const MAX_PER_IP_PER_HOUR = 8;
const hits = new Map();

function cors(origin) {
  const allow = ORIGINS.has(origin) ? origin : "https://northpeakrecovery.com";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store"
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors(origin) }
  });
}

function line(v, max) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function bodyField(body, name) {
  if (!body || typeof body !== "object") return "";
  const v = body[name];
  if (Array.isArray(v)) return v.length ? v[0] : "";
  return v ?? "";
}

function bodyAllValues(body, name, maxEach, maxJoin) {
  if (!body || typeof body !== "object") return "";
  const raw = body[name];
  const list = Array.isArray(raw) ? raw : raw == null || raw === "" ? [] : [raw];
  return list
    .map((v) => line(v, maxEach))
    .filter(Boolean)
    .slice(0, 6)
    .join(", ")
    .slice(0, maxJoin);
}

async function readSubmissionBody(request) {
  const ct = request.headers.get("Content-Type") || "";
  if (ct.includes("application/json")) {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("body");
    }
    return body;
  }
  const fd = await request.formData();
  const body = {};
  for (const key of fd.keys()) {
    if (Object.prototype.hasOwnProperty.call(body, key)) continue;
    const all = fd.getAll(key);
    body[key] = all.length > 1 ? all : all[0];
  }
  return body;
}

function turnstileTokenFromBody(body) {
  const raw = bodyField(body, "turnstileToken") || bodyField(body, "cf-turnstile-response");
  return typeof raw === "string" ? raw.trim() : String(raw ?? "").trim();
}

async function verifyTurnstile(env, token, ip) {
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return false;
  try {
    const payload = {
      secret: env.TURNSTILE_SECRET_KEY,
      response: token
    };
    if (ip) payload.remoteip = ip;
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams(payload)
    });
    if (!r.ok) return false;
    const result = await r.json();
    return !!(result && result.success === true);
  } catch (e) {
    return false;
  }
}

function rateLimited(ip) {
  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const list = (hits.get(ip) || []).filter((t) => now - t < hour);
  if (list.length >= MAX_PER_IP_PER_HOUR) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  return false;
}

function mountain(iso) {
  try {
    return new Date(iso).toLocaleString("en-US", {
      timeZone: "America/Denver",
      dateStyle: "medium",
      timeStyle: "long"
    });
  } catch (e) {
    return "";
  }
}

function b64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
const encWord = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap76 = (s) => s.replace(/.{1,76}/g, "$&\r\n");

function mime({ from, fromName, to, subject, replyTo, replyName, text, id }) {
  const headers = [
    `From: ${encWord(fromName)} <${from}>`,
    `To: <${to}>`,
    replyTo ? `Reply-To: ${replyName ? `"${encWord(replyName.replace(/["\\]/g, ""))}" ` : ""}<${replyTo}>` : null,
    `Subject: ${encWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${id}@northpeakrecovery.com>`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64"
  ].filter(Boolean);
  return headers.join("\r\n") + "\r\n\r\n" + wrap76(b64(text));
}


/* ------------------------------------------------------------------
 * Square Checkout for /loan-recovery/ (added Dec 2026).
 * POST /api/checkout        -> creates a Square hosted payment link priced
 *                              ONLY from the catalog below (client amounts ignored).
 * POST /api/square-webhook  -> verifies Square signature; emails a
 *                              "PAID Loan Recovery Order" notice on COMPLETED.
 * ------------------------------------------------------------------ */
const SQUARE_BASE = "https://connect.squareup.com";
const SQUARE_VERSION = "2025-10-16";
const SQUARE_WEBHOOK_URL = "https://northpeakrecovery.com/api/square-webhook";
const PAID_REDIRECT = "https://northpeakrecovery.com/loan-recovery/?paid=1";
const PAID_REDIRECT_STRATEGY = "https://northpeakrecovery.com/loan-recovery/?paid=1&strategy=1";

// Fixed-price catalog, mirroring /loan-recovery/ exactly (dollars).
const LR_PACKAGES = {
  essential: { name: "Essential Recovery Package", price: 220 },
  plus: { name: "Plus Recovery Package", price: 380 },
  full: { name: "Full Recovery Package (upfront fee; contingency billed only on recovery)", price: 699 }
};
const LR_STRATEGY = { name: "45-Min Strategy Session & Written Action Plan", price: 495 };
const QUOTE_MSG = "requires a quick review and quote — please use Schedule 15 Min Free Call instead of paying online.";

function lrHasCore(pkg) {
  return pkg === "essential" || pkg === "plus" || pkg === "full";
}

// Returns { items: [{name, cents}], quoted: [labels], errors: [msgs] }
function priceSelection(packageId, strategyFlag, addons) {
  const items = [];
  const quoted = [];
  const errors = [];
  let pkg = String(packageId ?? "none").trim().toLowerCase() || "none";
  let strategy = strategyFlag === true || strategyFlag === "true" || strategyFlag === "1" || strategyFlag === "yes";
  if (pkg === "strategy") {
    strategy = true;
    pkg = "none";
  }
  if (!["none", "skip", "essential", "plus", "full"].includes(pkg)) errors.push("Unknown package: " + pkg);
  if (pkg === "skip") pkg = "none";
  const core = lrHasCore(pkg);
  if (core) items.push({ name: LR_PACKAGES[pkg].name, cents: LR_PACKAGES[pkg].price * 100 });
  if (strategy) items.push({ name: LR_STRATEGY.name, cents: LR_STRATEGY.price * 100 });

  const list = Array.isArray(addons) ? addons : addons ? [addons] : [];
  const seen = new Set();
  for (const raw of list.slice(0, 20)) {
    let id = "", tier = "", extra = 0;
    if (raw && typeof raw === "object") {
      id = String(raw.id ?? "").trim().toLowerCase();
      tier = String(raw.tier ?? "").trim().toLowerCase();
      extra = parseInt(raw.extra ?? 0, 10) || 0;
    } else {
      const s = String(raw ?? "").trim().toLowerCase();
      const parts = s.split(":");
      id = parts[0];
      if (parts.length > 1) {
        if (/^\d+$/.test(parts[1])) extra = parseInt(parts[1], 10);
        else tier = parts[1];
      }
    }
    if (!id) continue;
    if (id === "strategy") {
      if (!strategy) {
        strategy = true;
        items.push({ name: LR_STRATEGY.name, cents: LR_STRATEGY.price * 100 });
      }
      continue;
    }
    if (seen.has(id)) { errors.push("Duplicate add-on: " + id); continue; }
    seen.add(id);
    switch (id) {
      case "background": {
        if (!tier) tier = core ? "expanded" : "basic";
        if (tier === "basic") {
          if (core) errors.push("Basic background report is already included in your package.");
          else items.push({ name: "Public-Records Background & Asset Report — Basic", cents: 19500 });
        } else if (tier === "expanded") {
          items.push({ name: "Public-Records Background & Asset Report — Expanded", cents: 45000 });
        } else if (tier === "comprehensive") {
          quoted.push("Background & Asset Report — Comprehensive ($650+)");
        } else errors.push("Unknown background tier: " + tier);
        break;
      }
      case "demand": {
        if (pkg === "plus" || pkg === "full") { errors.push("A demand letter is already included in your package."); break; }
        extra = Math.max(0, Math.min(20, extra));
        items.push({ name: "Standalone Demand Letter", cents: 29900 });
        if (extra > 0) items.push({ name: "Additional demand letter recipient / notice ($99 each)", cents: 9900, qty: extra });
        break;
      }
      case "nod":
        items.push({ name: "Single Notice of Default / Opportunity to Cure", cents: 29900 });
        break;
      case "title":
        items.push(core
          ? { name: "Extra / Refreshed Title & Lien Check", cents: 10000 }
          : { name: "Title & Lien Position Check (standalone)", cents: 15000 });
        break;
      case "watch":
        if (pkg === "plus" || pkg === "full") { errors.push("Foreclosure Watch is already included in your package."); break; }
        items.push({ name: "Standalone Foreclosure Watch (12 mo)", cents: 15000 });
        break;
      case "payoff":
        if (pkg === "full") { errors.push("A payoff statement is already included in Full."); break; }
        items.push({ name: "Standalone Payoff Statement", cents: 15000 });
        break;
      case "docprep": {
        if (!tier) tier = pkg === "full" ? "complex" : "customized";
        if (tier === "customized") {
          if (pkg === "full") errors.push("Customized Agreement document preparation is already included in Full.");
          else items.push({ name: "Document Preparation — Customized Agreement", cents: 45000 });
        } else if (tier === "complex") {
          quoted.push("Document Preparation — Complex / Recorded Instrument ($650+)");
        } else errors.push("Unknown document preparation tier: " + tier);
        break;
      }
      case "recording":
        quoted.push("County Recording / Lien & Document Filing ($299+/$399+ plus county fees)");
        break;
      case "mech":
        quoted.push("Mechanic's Lien Filing ($299+ plus county fees)");
        break;
      case "contract":
        quoted.push("Contract / Lease Business Review ($170+)");
        break;
      case "litigation":
        quoted.push("Litigation & Attorney Handoff Package ($580+/$750+)");
        break;
      case "hourly-admin":
        quoted.push("Ancillary / admin work ($95/hr)");
        break;
      case "hourly-focused":
        quoted.push("Focused recovery work ($195/hr)");
        break;
      default:
        errors.push("Unknown add-on: " + id);
    }
  }
  return { items, quoted, errors, pkg, strategy };
}

async function squareFetch(env, method, path, body) {
  const res = await fetch(SQUARE_BASE + path, {
    method,
    headers: {
      Authorization: "Bearer " + env.SQUARE_ACCESS_TOKEN,
      "Square-Version": SQUARE_VERSION,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  return { ok: res.ok, status: res.status, data };
}

function e164(phone) {
  const raw = String(phone || "").trim();
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d.startsWith("1")) return "+" + d;
  if (raw.startsWith("+") && d.length >= 8 && d.length <= 15) return "+" + d;
  return "";
}

async function handleCheckout(request, env, origin) {
  if (!env.SQUARE_ACCESS_TOKEN || !env.SQUARE_LOCATION_ID) {
    return json({ ok: false, error: "unavailable", message: "Online payment is not available right now. Please send your selection to our team instead." }, 503, origin);
  }
  let body = {};
  const ct = request.headers.get("Content-Type") || "";
  try {
    if (ct.includes("application/json")) body = await request.json();
    else {
      const fd = await request.formData();
      for (const [k, v] of fd.entries()) {
        if (k === "addons" || k === "addons[]") (body.addons = body.addons || []).push(v);
        else body[k] = v;
      }
      if (typeof body.addons === "string") body.addons = body.addons.split(",");
    }
  } catch (e) {
    return json({ ok: false, error: "body" }, 400, origin);
  }
  if (!body || typeof body !== "object") return json({ ok: false, error: "body" }, 400, origin);

  // Honeypot (same hidden "company" field as the lead form): pretend failure-free, no link.
  if (line(body.company, 200)) return json({ ok: false, error: "invalid", fields: ["company"] }, 422, origin);

  const name = line(body.name, 120);
  const email = line(body.email, 200).toLowerCase();
  const phone = line(body.phone, 40);
  const lendingEntity = line(body.lending_entity ?? body.company_name, 160);
  const state = line(body.state, 80);
  const balance = line(body.balance, 40);
  const loanStatus = line(body.loan_status, 80);
  const notes = line(body.notes ?? body.details, 1500);
  const consent = line(body.consent, 10);
  const kickoffCall = body.kickoff_call === true || body.kickoff_call === "true" || body.kickoff_call === "1" || body.kickoff_call === "yes";

  const fields = [];
  if (name.length < 1) fields.push("name");
  if (!EMAIL_RE.test(email)) fields.push("email");
  const digits = phone.replace(/\D/g, "").length;
  if (digits > 0 && (digits < 10 || digits > 15)) fields.push("phone");
  if (consent !== "yes") fields.push("consent");
  if (fields.length) return json({ ok: false, error: "invalid", fields }, 422, origin);

  let addons = body.addons;
  if (typeof addons === "string") {
    try { const p = JSON.parse(addons); addons = Array.isArray(p) ? p : addons.split(","); } catch (e) { addons = addons.split(",").map((s) => s.trim()).filter(Boolean); }
  }
  const priced = priceSelection(body.packageId ?? body.package, body.strategy, addons);
  if (priced.errors.length) return json({ ok: false, error: "invalid_selection", message: priced.errors.join(" ") }, 400, origin);
  if (priced.quoted.length) {
    return json({ ok: false, error: "quote_required", message: "Your selection includes item(s) that " + QUOTE_MSG, quoted: priced.quoted }, 400, origin);
  }
  const totalCents = priced.items.reduce((s, i) => s + i.cents * (i.qty || 1), 0);
  if (!priced.items.length || totalCents <= 0) {
    return json({ ok: false, error: "empty", message: "Choose a package or fixed-price add-on before paying online." }, 400, origin);
  }

  const summary = priced.items.map((i) => i.name + ((i.qty || 1) > 1 ? " x" + i.qty : "") + " $" + ((i.cents * (i.qty || 1)) / 100)).join("; ");
  const noteParts = [
    "Loan Recovery online order",
    "Name: " + name,
    "Email: " + email,
    phone ? "Phone: " + phone : "",
    lendingEntity ? "Company: " + lendingEntity : "",
    state ? "State: " + state : "",
    balance ? "Balance: " + balance : "",
    loanStatus ? "Status: " + loanStatus : "",
    "Items: " + summary,
    "Total: $" + (totalCents / 100).toFixed(2),
    priced.strategy ? "Strategy prep call: required after payment" : (kickoffCall ? "Kickoff call requested: yes" : ""),
    notes ? "Notes: " + notes : ""
  ].filter(Boolean);
  const note = noteParts.join(" | ").slice(0, 500);

  const pre = { buyer_email: email };
  const ph = e164(phone);
  if (ph) pre.buyer_phone_number = ph;

  const payload = {
    idempotency_key: crypto.randomUUID(),
    order: {
      location_id: env.SQUARE_LOCATION_ID,
      reference_id: ("LR-" + Date.now().toString(36)).slice(0, 40),
      line_items: priced.items.map((i, idx) => ({
        name: i.name.slice(0, 255),
        // Payment links drop order.note, so the intake summary rides on the first line item note.
        ...(idx === 0 ? { note: note } : {}),
        quantity: String(i.qty || 1),
        base_price_money: { amount: i.cents, currency: "USD" }
      })),
      note
    },
    checkout_options: {
      redirect_url: priced.strategy ? PAID_REDIRECT_STRATEGY : PAID_REDIRECT,
      ask_for_shipping_address: false
    },
    pre_populated_data: pre,
    payment_note: note.slice(0, 500),
    description: "North Peak Recovery — Loan Recovery"
  };

  const r = await squareFetch(env, "POST", "/v2/online-checkout/payment-links", payload);
  const link = r.data && r.data.payment_link;
  if (!r.ok || !link || !link.url) {
    return json({ ok: false, error: "square", message: "Could not start secure checkout. Please try again, or send your selection to our team." }, 502, origin);
  }
  return json({ ok: true, checkoutUrl: link.url, orderId: link.order_id, paymentLinkId: link.id, totalCents }, 200, origin);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifySquareSignature(env, rawBody, signature) {
  const key = env.SQUARE_WEBHOOK_SIGNATURE_KEY;
  if (!key || !signature) return false;
  const cryptoKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(SQUARE_WEBHOOK_URL + rawBody)));
  let expected;
  try { expected = b64ToBytes(signature); } catch (e) { return false; }
  if (expected.length !== mac.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac[i] ^ expected[i];
  return diff === 0;
}

async function sendNotice(env, to, subject, text, replyTo, replyName) {
  const from = env.FROM_ADDR;
  const id = crypto.randomUUID();
  const raw = mime({ from, fromName: "North Peak Recovery website", to, subject, replyTo, replyName, text, id });
  await env.SEND_EMAIL.send(new EmailMessage(from, to, raw));
}

function noteField(note, label) {
  const m = String(note || "").split(" | ").find((p) => p.startsWith(label + ": "));
  return m ? m.slice(label.length + 2) : "";
}

async function handleSquareWebhook(request, env) {
  const rawBody = await request.text();
  const sig = request.headers.get("x-square-hmacsha256-signature") || "";
  if (!(await verifySquareSignature(env, rawBody, sig))) {
    return new Response("invalid signature", { status: 403 });
  }
  let evt;
  try { evt = JSON.parse(rawBody); } catch (e) { return new Response("bad json", { status: 400 }); }
  if (evt.type !== "payment.updated" && evt.type !== "payment.created") return new Response("ignored", { status: 200 });
  const payment = evt?.data?.object?.payment || {};
  if (payment.status !== "COMPLETED") return new Response("not completed", { status: 200 });
  const paymentId = payment.id || evt?.data?.id || "";

  // Dedupe: Cache API guard (per data center) keyed by payment id.
  const cache = caches.default;
  const guardKey = new Request("https://northpeakrecovery.com/__lr_paid_notice/" + encodeURIComponent(paymentId));
  if (paymentId && (await cache.match(guardKey))) return new Response("duplicate", { status: 200 });

  let order = {};
  if (payment.order_id) {
    const r = await squareFetch(env, "GET", "/v2/orders/" + encodeURIComponent(payment.order_id));
    if (r.ok && r.data.order) order = r.data.order;
  }
  // Only notify for orders created by the loan-recovery checkout.
  const note = order.note || payment.note || ((order.line_items || []).map((li) => li.note || "").find((n) => n.startsWith("Loan Recovery online order"))) || "";
  if (order.reference_id && !String(order.reference_id).startsWith("LR-")) return new Response("not loan recovery", { status: 200 });
  if (!order.reference_id && !String(note).startsWith("Loan Recovery online order")) return new Response("not loan recovery", { status: 200 });

  const money = (m) => (m && typeof m.amount === "number" ? "$" + (m.amount / 100).toFixed(2) : "");
  const lines = (order.line_items || []).map((li) => "- " + li.name + (li.quantity && li.quantity !== "1" ? " x" + li.quantity : "") + "  " + money(li.total_money || li.gross_sales_money));
  const totalPaid = money(payment.amount_money) || money(order.total_money);
  const buyerEmail = noteField(note, "Email") || payment.buyer_email_address || "";
  const buyerName = noteField(note, "Name");
  const receivedAt = new Date().toISOString();
  const text = [
    "PAID Loan Recovery Order — northpeakrecovery.com/loan-recovery/",
    "",
    "Square confirmed this payment. The written service agreement still goes to the buyer before work begins.",
    "",
    "Buyer: " + (buyerName || "(see note)"),
    "Email: " + (buyerEmail || "(unknown)"),
    noteField(note, "Phone") ? "Phone: " + noteField(note, "Phone") : "",
    noteField(note, "Company") ? "Company: " + noteField(note, "Company") : "",
    noteField(note, "State") ? "Property state: " + noteField(note, "State") : "",
    noteField(note, "Balance") ? "Approx. balance: " + noteField(note, "Balance") : "",
    noteField(note, "Status") ? "Loan status: " + noteField(note, "Status") : "",
    noteField(note, "Notes") ? "Notes: " + noteField(note, "Notes") : "",
    noteField(note, "Kickoff call requested") ? "Kickoff call requested: " + noteField(note, "Kickoff call requested") : "",
    noteField(note, "Strategy prep call") ? "Strategy prep call: " + noteField(note, "Strategy prep call") : "",
    "",
    "Items:",
    ...(lines.length ? lines : ["(line items unavailable)"]),
    "",
    "Total paid: " + (totalPaid || "(unknown)"),
    "Square payment ID: " + paymentId,
    "Square order ID: " + (payment.order_id || ""),
    payment.receipt_number ? "Receipt #: " + payment.receipt_number : "",
    payment.receipt_url ? "Receipt: " + payment.receipt_url : "",
    "",
    "Order note: " + note,
    "",
    "Received (Mountain Time): " + mountain(receivedAt)
  ].filter((l) => l !== "").join("\n");

  const subject = "PAID Loan Recovery Order: " + (buyerName || buyerEmail || paymentId) + (totalPaid ? " — " + totalPaid : "");
  const to = env.FORM_INBOX;
  try {
    await sendNotice(env, to, subject, text, EMAIL_RE.test(buyerEmail) ? buyerEmail : "", buyerName);
  } catch (e) {
    return new Response("email failed", { status: 500 });
  }
  // Extra paid-order copies go only to verified destinations allowed on the binding.
  const extra = String(env.PAID_ORDER_CC || "").split(",").map((s) => s.trim()).filter(Boolean);
  for (const addr of extra) {
    if (addr.toLowerCase() === String(to).toLowerCase()) continue;
    try { await sendNotice(env, addr, subject, text, EMAIL_RE.test(buyerEmail) ? buyerEmail : "", buyerName); } catch (e) {}
  }
  if (paymentId) {
    try { await cache.put(guardKey, new Response("1", { headers: { "Cache-Control": "max-age=2592000" } })); } catch (e) {}
  }
  return new Response("ok", { status: 200 });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const path = new URL(request.url).pathname.replace(/\/+$/, "");
    if (path === "/api/square-webhook") {
      if (request.method !== "POST") return new Response("method", { status: 405 });
      return handleSquareWebhook(request, env);
    }
    if (path === "/api/checkout") {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
      if (request.method !== "POST") return json({ ok: false, error: "method" }, 405, origin);
      if (origin && !ORIGINS.has(origin)) return json({ ok: false, error: "origin" }, 403, origin);
      const cip = request.headers.get("CF-Connecting-IP") || "";
      if (cip && rateLimited(cip)) return json({ ok: false, error: "rate" }, 429, origin);
      return handleCheckout(request, env, origin);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (request.method !== "POST") {
      return json({ ok: false, error: "method" }, 405, origin);
    }
    if (origin && !ORIGINS.has(origin)) {
      return json({ ok: false, error: "origin" }, 403, origin);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "";
    if (ip && rateLimited(ip)) {
      return json({ ok: false, error: "rate" }, 429, origin);
    }

    let body;
    try {
      body = await readSubmissionBody(request);
    } catch (e) {
      return json({ ok: false, error: "body" }, 400, origin);
    }

    // Honeypot: pretend success, do not email.
    if (line(bodyField(body, "company"), 200)) {
      return json({ ok: true }, 200, origin);
    }

    if (env.TURNSTILE_SECRET_KEY) {
      const token = turnstileTokenFromBody(body);
      const verified = token ? await verifyTurnstile(env, token, ip) : false;
      if (!verified) {
        return json({ ok: false, error: "Please complete the security check and try again." }, 403, origin);
      }
    }

    const form = line(bodyField(body, "form"), 40);
    const name = line(bodyField(body, "name"), 120);
    const email = line(bodyField(body, "email"), 200).toLowerCase();
    const phone = line(bodyField(body, "phone"), 40);
    const address = line(bodyField(body, "address"), 200);
    const county = line(bodyField(body, "county"), 80);
    const state = line(bodyField(body, "state"), 80);
    const saleYear = line(bodyField(body, "sale_year"), 20);
    const contactPref = line(bodyField(body, "contact_pref"), 40);
    const consent = line(bodyField(body, "consent"), 10);
    const saleType = bodyAllValues(body, "sale_type", 40, 120);
    const bestTime = bodyAllValues(body, "best_time", 40, 120);
    const lendingEntity = line(bodyField(body, "lending_entity"), 160);
    const balance = line(bodyField(body, "balance"), 40);
    const loanStatus = line(bodyField(body, "loan_status"), 80);
    const details = line(bodyField(body, "details"), 2000);
    const selection = line(bodyField(body, "selection"), 4000);
    const page = line(bodyField(body, "page"), 200);
    const source = line(bodyField(body, "source"), 40);
    const digits = phone.replace(/\D/g, "").length;

    const errors = [];
    if (!FORMS[form]) errors.push("form");
    if (name.length < 1) errors.push("name");
    if (!EMAIL_RE.test(email)) errors.push("email");
    if (digits > 0 && (digits < 10 || digits > 15)) errors.push("phone");
    if (digits >= 10 && form.startsWith("consultation-") && consent !== "yes") errors.push("consent");
    if (form === "c" && consent !== "yes") errors.push("consent");
    if (errors.length) return json({ ok: false, error: "invalid", fields: errors }, 422, origin);

    const to = env.FORM_INBOX;
    const from = env.FROM_ADDR;
    const id = crypto.randomUUID();
    const receivedAt = new Date().toISOString();
    const subject = `${FORMS[form]}: ${name}`;
    const rows = [
      ["Form", FORMS[form]],
      ["Name", name],
      ["Email", email],
      ["Phone", phone],
      ["Property address", address],
      ["State", state],
      ["County", county],
      ["Sale year", saleYear],
      ["Type of sale", saleType],
      ["Best time to reach you", bestTime],
      ["Contact preference", contactPref],
      ["Lending entity", lendingEntity],
      ["Approx. balance", balance],
      ["Loan status", loanStatus],
      ["Notes", details],
      ["Package selection", selection],
      ["Consent", consent || "not checked"],
      ["Page", page],
      ["Source", source]
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`);

    const text = [
      `New ${FORMS[form]} from northpeakrecovery.com`,
      "",
      ...rows,
      "",
      `Submission ID: ${id}`,
      `Received (UTC): ${receivedAt}`,
      `Received (Mountain Time): ${mountain(receivedAt)}`,
      `IP country: ${request.headers.get("CF-IPCountry") || "(unknown)"}`,
      "",
      "Reply to this email to answer the person directly."
    ].join("\n");

    const raw = mime({
      from,
      fromName: "North Peak Recovery website",
      to,
      subject,
      replyTo: email,
      replyName: name,
      text,
      id
    });

    try {
      await env.SEND_EMAIL.send(new EmailMessage(from, to, raw));
    } catch (e) {
      return json({ ok: false, error: "send" }, 502, origin);
    }
    return json({ ok: true, id }, 200, origin);
  }
};
