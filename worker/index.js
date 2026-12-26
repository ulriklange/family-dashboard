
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
      return new Response(null, {
        headers: corsHeaders,
      });
    }

    if (url.pathname === "/api/health") {
      return json({
        status: "ok",
        service: "family-dashboard-api",
        message: "Worker is running",
      });
    }

    return json({
      error: "Not found",
    }, 404);
  },
};
