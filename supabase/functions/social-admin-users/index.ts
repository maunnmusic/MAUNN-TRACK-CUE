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

    const users = [];
    for (let page = 1; page <= 100; page++) {
      const { data: usersPage, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (listError) throw listError;
      const batch = usersPage.users || [];
      users.push(...batch);
      if (batch.length < 1000) break;
    }
    const ids = users.map((item) => item.id);
    if (!ids.length) return json({ users: [] });

    const [profilesRes, adminsRes, bansRes] = await Promise.all([
      admin.from("profiles").select("id,username,created_at").in("id", ids),
      admin.from("app_admins").select("user_id").in("user_id", ids),
      admin.from("app_bans").select("user_id,reason,banned_at").in("user_id", ids),
    ]);
    if (profilesRes.error) throw profilesRes.error;
    if (adminsRes.error) throw adminsRes.error;
    if (bansRes.error) throw bansRes.error;

    const profiles = new Map((profilesRes.data || []).map((p) => [p.id, p]));
    const adminIds = new Set((adminsRes.data || []).map((p) => p.user_id));
    const bans = new Map((bansRes.data || []).map((p) => [p.user_id, p]));
    return json({
      users: users.map((item) => ({
        id: item.id,
        email: item.email || "",
        username: profiles.get(item.id)?.username || item.user_metadata?.username || "",
        created_at: item.created_at,
        is_admin: adminIds.has(item.id),
        banned: bans.has(item.id),
        ban_reason: bans.get(item.id)?.reason || "",
        banned_at: bans.get(item.id)?.banned_at || null,
      })),
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not load users." }, 500);
  }
});
