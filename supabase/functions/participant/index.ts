import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SUPABASE_URL, SERVICE_ROLE);

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2,"0")).join("");
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
}
function cleanText(value: unknown, max=500) {
  return typeof value === "string" ? value.trim().slice(0,max) : "";
}
function validateAnswers(fields: any[], answers: any) {
  const output: Record<string, unknown> = {};
  for (const f of fields || []) {
    const raw = answers?.[f.id];
    if ((raw === undefined || raw === null || raw === "") && f.required) throw new Error(`Bitte fülle das Feld „${f.label}“ aus.`);
    if (raw === undefined || raw === null || raw === "") continue;
    if (f.type === "select") {
      if (!Array.isArray(f.options) || !f.options.includes(String(raw))) throw new Error(`Ungültige Auswahl bei „${f.label}“.`);
      output[f.id] = String(raw);
    } else if (f.type === "number") {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < (f.min ?? 0) || n > (f.max ?? 999)) throw new Error(`Ungültige Zahl bei „${f.label}“.`);
      output[f.id] = n;
    } else output[f.id] = cleanText(raw,500);
  }
  return output;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:corsHeaders});
  try {
    const body = await req.json();
    const action = body.action;
    if (action === "event") {
      const slug = cleanText(body.slug,100);
      const {data:event,error} = await db.from("events").select("id,title,description,event_date,slug,is_open,fields").eq("slug",slug).maybeSingle();
      if (error || !event) throw new Error("Diese Veranstaltung wurde nicht gefunden.");
      return Response.json({event},{headers:corsHeaders});
    }
    if (action === "create") {
      const slug = cleanText(body.slug,100);
      const {data:event,error} = await db.from("events").select("id,title,description,event_date,slug,is_open,fields").eq("slug",slug).maybeSingle();
      if (error || !event) throw new Error("Diese Veranstaltung wurde nicht gefunden.");
      if (!event.is_open) throw new Error("Die Anmeldung ist geschlossen.");
      const name = cleanText(body.name,160);
      const quantity = Number(body.quantity);
      if (!name) throw new Error("Bitte gib deinen Namen ein.");
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Die Anzahl muss zwischen 1 und 99 liegen.");
      const answers = validateAnswers(event.fields,name ? body.answers : {});
      const token = randomToken();
      const hash = await sha256(token);
      const {data:participant,error:insertError} = await db.from("participants").insert({event_id:event.id,name,quantity,answers,edit_token_hash:hash}).select("id,name,quantity,answers,created_at").single();
      if (insertError) throw new Error("Die Anmeldung konnte nicht gespeichert werden.");
      const editUrl = `${Deno.env.get("PUBLIC_APP_URL") || ""}?edit=${encodeURIComponent(token)}`;
      return Response.json({ok:true,editUrl,token},{headers:corsHeaders});
    }
    if (action === "load" || action === "update") {
      const token = cleanText(body.token,200);
      if (token.length < 30) throw new Error("Der Änderungslink ist ungültig.");
      const hash = await sha256(token);
      const {data:participant,error} = await db.from("participants").select("id,event_id,name,quantity,answers").eq("edit_token_hash",hash).maybeSingle();
      if (error || !participant) throw new Error("Der Änderungslink ist ungültig oder wurde zurückgesetzt.");
      const {data:event} = await db.from("events").select("id,title,description,event_date,slug,is_open,fields").eq("id",participant.event_id).single();
      if (!event) throw new Error("Veranstaltung nicht gefunden.");
      if (action === "load") return Response.json({event,participant},{headers:corsHeaders});
      const name = cleanText(body.name,160);
      const quantity = Number(body.quantity);
      if (!name) throw new Error("Bitte gib deinen Namen ein.");
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Die Anzahl muss zwischen 1 und 99 liegen.");
      const answers = validateAnswers(event.fields,body.answers);
      const {error:updateError} = await db.from("participants").update({name,quantity,answers,updated_at:new Date().toISOString()}).eq("id",participant.id);
      if (updateError) throw new Error("Die Änderungen konnten nicht gespeichert werden.");
      return Response.json({ok:true},{headers:corsHeaders});
    }
    throw new Error("Unbekannte Aktion.");
  } catch (e) {
    return Response.json({error:e.message || "Anfrage fehlgeschlagen."},{status:400,headers:corsHeaders});
  }
});
