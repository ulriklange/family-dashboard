
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://ulriklange.github.io",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders,
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === "/api/health") {
      return json({
        status: "ok",
        service: "family-dashboard-api",
        message: "Worker is running",
      });
    }

    if (url.pathname === "/api/leapmotor/connection-test") {
      try {
        const response = await env.LEAPMOTOR_MTLS.fetch(
          "https://appgateway.leapmotor-international.de/",
          { method: "GET", redirect: "manual" }
        );

        return json({
          status: "response_received",
          httpStatus: response.status,
          message: "Leapmotor server responded to the mTLS request",
        });
      } catch (error) {
        return json({
          status: "connection_error",
          message: String(error),
        }, 502);
      }
    }

    return json({ error: "Not found" }, 404);
  },
};
