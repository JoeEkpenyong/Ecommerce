
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function normalizePhone(phone: string): string {
  let value = phone.replace(/[^\d+]/g, "");

  if (value.startsWith("+")) {
    value = value.slice(1);
  }

  if (value.startsWith("0")) {
    value = "234" + value.slice(1);
  }

  if (!/^\d{10,15}$/.test(value)) {
    throw new Error("Customer phone number is invalid.");
  }

  return value;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return reply({ error: "Method not allowed." }, 405);
  }

  const auth = req.headers.get("Authorization");

  if (!auth) {
    return reply({ error: "Sign in is required." }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!url || !service || !anonKey) {
    return reply({ error: "Server configuration is incomplete." }, 500);
  }

  const userClient = createClient(url, anonKey, {
    global: {
      headers: { Authorization: auth },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return reply({ error: "Invalid session." }, 401);
  }

  const admin = createClient(url, service);

  try {
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") {
      return reply({ error: "Administrator access required." }, 403);
    }

    const body = await req.json();

    const userId = body.user_id;
    const title = String(body.title ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (
      typeof userId !== "string" ||
      !userId ||
      !title ||
      !message
    ) {
      return reply({
        error: "Recipient, title and message are required.",
      }, 400);
    }

    const safeTitle = title.slice(0, 160);
    const safeMessage = message.slice(0, 2000);

    // Create the in-app notification.
    const { error: notificationError } = await admin
      .from("notifications")
      .insert({
        user_id: userId,
        title: safeTitle,
        message: safeMessage,
      });

    if (notificationError) {
      throw notificationError;
    }

    // Retrieve trusted recipient details from Supabase.
    const [
      { data: recipientProfile, error: profileError },
      { data: recipientAuth, error: recipientAuthError },
    ] = await Promise.all([
      admin
        .from("profiles")
        .select("phone")
        .eq("id", userId)
        .maybeSingle(),

      admin.auth.admin.getUserById(userId),
    ]);

    if (profileError || recipientAuthError) {
      throw new Error("Could not retrieve recipient details.");
    }

    const recipientEmail = recipientAuth.user?.email;
    const recipientPhone = recipientProfile?.phone;

    let emailAttempted = false;
    let smsAttempted = false;

    // Resend email.
    const resendKey = Deno.env.get("RESEND_API_KEY");

    if (resendKey && recipientEmail) {
      emailAttempted = true;

      const response = await fetch(
        "https://api.resend.com/emails",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from:
              Deno.env.get("NOTIFICATION_FROM_EMAIL") ||
              "SHOP.CO <notifications@resend.dev>",
            to: [recipientEmail],
            subject: safeTitle,
            text: safeMessage,
          }),
        },
      );

      if (!response.ok) {
        console.error(
          "Resend rejected notification:",
          await response.text(),
        );
      }
    }

    // Termii SMS.
    const termiiKey = Deno.env.get("TERMII_API_KEY");
    const termiiSender = Deno.env.get("TERMII_SENDER_ID");
    const termiiBaseUrl = (
      Deno.env.get("TERMII_BASE_URL") ||
      "https://v4.api.termii.com"
    ).replace(/\/+$/, "");

    if (termiiKey && termiiSender && recipientPhone) {
      const phone = normalizePhone(recipientPhone);

      smsAttempted = true;

      const response = await fetch(
        `${termiiBaseUrl}/api/sms/send`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            api_key: termiiKey,
            to: phone,
            from: termiiSender,
            sms: `${safeTitle}\n${safeMessage}`,
            type: "plain",
            channel: "dnd",
          }),
        },
      );

      if (!response.ok) {
        console.error(
          "Termii rejected SMS:",
          await response.text(),
        );
      }
    }

    return reply({
      sent: true,
      in_app: true,
      email_attempted: emailAttempted,
      sms_attempted: smsAttempted,
      sms_configured: Boolean(termiiKey && termiiSender),
    });
  } catch (error) {
    console.error("Notification error:", error);

    return reply({
      error:
        error instanceof Error
          ? error.message
          : "Notification failed.",
    }, 500);
  }
});
