// Edge Function Supabase : envoie un coupon-réponse (PDF) par e-mail via Brevo.
// Secrets requis : BREVO_API_KEY, SENDER_EMAIL (expéditeur validé dans Brevo). Optionnel : SENDER_NAME.
// SUPABASE_URL est fourni automatiquement par Supabase.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Seuls ces dossiers de PDF peuvent être envoyés (jamais une adresse choisie librement).
const ALLOWED = [
  `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/Coupon/`,
  "https://lycee-chateaublanc.net/wp-content/uploads/",
];
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BYTES = 8 * 1024 * 1024;

// Limites simples (la borne partage une seule connexion, donc on limite par adresse + au total).
const perEmail = new Map<string, number[]>();
let global: number[] = [];
const recent = (a: number[], ms: number) => a.filter((t) => Date.now() - t < ms);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "méthode" }, 405);
  let body: { email?: string; url?: string; title?: string };
  try { body = await req.json(); } catch { return json({ ok: false, error: "requête invalide" }, 400); }

  const email = String(body.email ?? "").trim().toLowerCase();
  const url = String(body.url ?? "");
  const title = String(body.title ?? "Coupon-réponse").slice(0, 80).replace(/[<>]/g, "");
  if (!EMAIL_RE.test(email) || email.length > 120) return json({ ok: false, error: "adresse invalide" }, 400);
  if (!ALLOWED.some((p) => url.startsWith(p)) || url.includes("..")) return json({ ok: false, error: "fichier non autorisé" }, 400);

  global = recent(global, 600_000);
  const mine = recent(perEmail.get(email) ?? [], 3_600_000);
  if (global.length >= 40 || mine.length >= 3) return json({ ok: false, error: "trop de demandes, réessaie plus tard" }, 429);

  const key = Deno.env.get("BREVO_API_KEY"), sender = Deno.env.get("SENDER_EMAIL");
  if (!key || !sender) return json({ ok: false, error: "envoi non configuré" }, 500);

  const pdf = await fetch(url);
  if (!pdf.ok) return json({ ok: false, error: "coupon introuvable" }, 404);
  const buf = new Uint8Array(await pdf.arrayBuffer());
  if (buf.length > MAX_BYTES) return json({ ok: false, error: "fichier trop gros" }, 413);
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const fname = ("coupon-" + title).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_") + ".pdf";

  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: sender, name: Deno.env.get("SENDER_NAME") ?? "Lycée Château Blanc" },
      to: [{ email }],
      subject: `Ton coupon-réponse ${title}`,
      htmlContent: `<p>Bonjour,</p><p>Voici ton coupon-réponse <b>${title}</b> en pièce jointe (PDF). Tu peux l'imprimer ou le montrer à l'entreprise qui t'accueille en stage.</p><p>Lycée Château Blanc</p>`,
      attachment: [{ name: fname, content: btoa(bin) }],
    }),
  });
  if (!r.ok) { console.error("Brevo", r.status, await r.text()); return json({ ok: false, error: "échec de l'envoi" }, 502); }
  global.push(Date.now()); perEmail.set(email, [...mine, Date.now()]);
  return json({ ok: true });
});
