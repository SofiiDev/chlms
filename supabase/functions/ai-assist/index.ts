// Asistente de escritura con Claude para el editor de lecciones.
// La clave de la API vive solo acá, como secreto de Supabase (ANTHROPIC_API_KEY): nunca llega al navegador.
// Solo el docente dueño del curso puede usarlo, con un límite de pedidos por hora.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-5";
const PER_HOUR = Number(Deno.env.get("AI_REQUESTS_PER_HOUR") ?? "40");
const anthropic = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Bloques planos: el editor decide dónde van (al final, dentro de una sección o en lugar de un bloque).
const SCHEMA = {
  type: "object",
  properties: {
    blocks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["h", "p", "list", "note", "quote"] },
          text: { type: "string", description: "Texto del título, párrafo, destacado o cita. Vacío en listas." },
          items: { type: "array", items: { type: "string" }, description: "Elementos de la lista. Vacío si no es lista." },
          ordered: { type: "boolean", description: "Lista numerada (true) o con viñetas (false)." },
          tone: { type: "string", enum: ["info", "tip", "warn"], description: "Solo para destacados." },
        },
        required: ["type", "text", "items", "ordered", "tone"],
        additionalProperties: false,
      },
    },
  },
  required: ["blocks"],
  additionalProperties: false,
};

const SYSTEM = `Sos un asistente de escritura para docentes de un campus virtual en español rioplatense (voseo: "vos tenés", "mirá").
Escribís contenido de lecciones claro, correcto y útil para estudiantes adultos. Respondés solo con bloques de contenido.

Tipos de bloque:
- "h": título corto de subsección.
- "p": párrafo. Se puede usar **negrita** y *cursiva*. Para separar párrafos, usá bloques distintos.
- "list": lista en "items" (un elemento por ítem; para glosarios usá "**Término**: definición").
- "note": destacado breve; "tone" es "info" (para tener en cuenta), "tip" (consejo) o "warn" (atención).
- "quote": cita textual o frase para recordar.

Reglas:
- Respetá el tema de la lección y el estilo del texto existente; no repitas lo que ya está.
- No inventes datos, cifras, citas de autores ni fuentes. Si algo depende del docente, dejá un marcador como [completar].
- Sin saludos, sin explicar lo que hiciste: solo el contenido.`;

const ACTIONS: Record<string, string> = {
  write: "Escribí contenido nuevo según el pedido del docente.",
  section: "Completá el contenido de la sección indicada, acorde a su etiqueta y título.",
  improve: "Mejorá la redacción del texto sin cambiar su sentido. Devolvé el bloque reescrito.",
  simplify: "Reescribí el texto con palabras más simples y oraciones más cortas, para quien recién empieza.",
  expand: "Desarrollá el texto con más detalle y un ejemplo concreto.",
  shorten: "Resumí el texto a lo esencial.",
  continue: "Continuá el texto con uno o dos párrafos que sigan la misma idea.",
  fix: "Corregí ortografía, gramática y puntuación sin cambiar nada más.",
};
const LENGTH: Record<string, string> = { short: "Breve: 1 a 3 bloques.", normal: "Extensión normal: 3 a 6 bloques.", long: "Detallado: 6 a 10 bloques." };
const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Método no permitido" });

  // Quién pide: la sesión del campus viaja en Authorization.
  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user || user.is_anonymous) return reply(401, { error: "Iniciá sesión como docente para usar la IA." });

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return reply(400, { error: "Pedido inválido" }); }
  const action = String(body.action ?? "");
  if (!ACTIONS[action]) return reply(400, { error: "Acción desconocida" });

  // Solo el docente del curso.
  const { data: course } = await asUser.from("courses").select("id,title,owner_id").eq("id", body.course_id).maybeSingle();
  if (!course || course.owner_id !== user.id) return reply(403, { error: "Solo el docente del curso puede usar el asistente." });

  // Límite por hora (registro con la clave de servicio; los clientes no pueden leer ni escribir la tabla).
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("ai_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= PER_HOUR) return reply(429, { error: `Llegaste al límite de ${PER_HOUR} pedidos por hora. Probá más tarde.` });

  const c = body.context ?? {};
  const prompt = [
    `Curso: ${course.title}`,
    c.unit ? `Unidad: ${clip(c.unit, 200)}` : "",
    c.lesson ? `Lección: ${clip(c.lesson, 200)}` : "",
    c.outline ? `Contenido actual de la lección (para mantener coherencia):\n<leccion>\n${clip(c.outline, 8000)}\n</leccion>` : "",
    c.section ? `Sección a completar: ${clip(c.section, 300)}` : "",
    c.text ? `Texto a trabajar:\n<texto>\n${clip(c.text, 8000)}\n</texto>` : "",
    `Tarea: ${ACTIONS[action]}`,
    body.instruction ? `Pedido del docente: ${clip(body.instruction, 2000)}` : "",
    ["write", "section"].includes(action) ? (LENGTH[body.length] ?? LENGTH.normal) : "Devolvé un solo bloque del mismo tipo que el original, salvo que pida varios.",
  ].filter(Boolean).join("\n\n");

  try {
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // si el modelo declina, el servidor reintenta con el modelo de respaldo recomendado
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
    });
    await admin.from("ai_requests").insert({
      user_id: user.id, course_id: course.id, action,
      input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens,
    });
    if (response.stop_reason === "refusal") return reply(422, { error: "El asistente no pudo responder este pedido. Probá reformularlo." });
    if (response.stop_reason === "max_tokens") return reply(422, { error: "La respuesta quedó incompleta. Pedí algo más corto." });
    const text = response.content.find((b) => b.type === "text");
    const out = JSON.parse(text && text.type === "text" ? text.text : "{}");
    return reply(200, { blocks: Array.isArray(out.blocks) ? out.blocks : [] });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return reply(500, { error: "La clave de la API de Claude no es válida. Revisá el secreto ANTHROPIC_API_KEY." });
    if (e instanceof Anthropic.RateLimitError) return reply(429, { error: "Claude está recibiendo muchos pedidos. Probá en un minuto." });
    if (e instanceof Anthropic.APIError) return reply(502, { error: `Error de Claude (${e.status}). Probá de nuevo.` });
    return reply(500, { error: "No se pudo generar el contenido." });
  }
});
