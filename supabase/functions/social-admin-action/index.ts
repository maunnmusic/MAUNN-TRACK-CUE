import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const legacyAnon = Deno.env.get("SUPABASE_ANON_KEY");
    const legacyService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const anonKey = legacyAnon || publishableKeys.default || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
    const serviceKey = legacyService || secretKeys.default || Deno.env.get("SUPABASE_SECRET_KEY") || "";
    if (!anonKey || !serviceKey) throw new Error("Configure the Supabase publishable and secret keys for Edge Functions.");
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Authentication required." }, 401);
    const bearerToken = authHeader.replace(/^Bearer\s+/i, "");
    if (!bearerToken) return json({ error: "Authentication required." }, 401);
    const caller = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: { user }, error: authError } = await caller.auth.getUser(bearerToken);
    if (authError || !user) return json({ error: "Invalid session." }, 401);

    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: role } = await admin.from("app_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!role) return json({ error: "Admin privileges required." }, 403);

    const body = await req.json();
    const targetUserId = String(body.targetUserId || "");
    const action = String(body.action || "");
    const reason = String(body.reason || "App access suspended").slice(0, 500);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) {
      return json({ error: "Invalid user ID." }, 400);
    }
    if (targetUserId === user.id && (action === "ban" || action === "demote")) {
      return json({ error: "You cannot ban or remove your own admin access." }, 400);
    }

    if (action === "ban") {
      const { error: authBanError } = await admin.auth.admin.updateUserById(targetUserId, { ban_duration: "876000h" });
      if (authBanError) throw authBanError;
      const { error } = await admin.from("app_bans").upsert({ user_id: targetUserId, reason, banned_by: user.id, banned_at: new Date().toISOString() });
      if (error) throw error;
    } else if (action === "unban") {
      const { error: authUnbanError } = await admin.auth.admin.updateUserById(targetUserId, { ban_duration: "none" });
      if (authUnbanError) throw authUnbanError;
      const { error } = await admin.from("app_bans").delete().eq("user_id", targetUserId);
      if (error) throw error;
    } else if (action === "promote") {
      const { error } = await admin.from("app_admins").upsert({ user_id: targetUserId, granted_by: user.id });
      if (error) throw error;
    } else if (action === "demote") {
      const { error } = await admin.from("app_admins").delete().eq("user_id", targetUserId);
      if (error) throw error;
    } else {
      return json({ error: "Unknown admin action." }, 400);
    }
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Admin action failed." }, 500);
  }
});
