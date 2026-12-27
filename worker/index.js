
const allowedOrigins = [
  "https://ulriklange.github.io",
  "https://family-dashboard-private.ulrikh87.workers.dev",
];

function getCorsHeaders(request) {
  const origin = request.headers.get("Origin");

  return {
    "Access-Control-Allow-Origin": allowedOrigins.includes(origin)
      ? origin
      : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
  };
}

function json(data, request, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...getCorsHeaders(request),
    },
  });
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: getCorsHeaders(request),
      });
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        status: "ok",
        service: "family-dashboard-api",
        message: "Worker is running",
      }, request);
    }

    // Receive vehicle data from GitHub Actions
    if (url.pathname === "/api/leapmotor/ingest" && request.method === "POST") {
      const auth = request.headers.get("Authorization");
      const expected = `Bearer ${env.LEAPMOTOR_INGEST_TOKEN}`;

      if (!env.LEAPMOTOR_INGEST_TOKEN) {
        return json({
          error: "Server token not configured",
          secretExists: Boolean(env.LEAPMOTOR_INGEST_TOKEN),
          secretType: typeof env.LEAPMOTOR_INGEST_TOKEN,
        }, request, 500);
      }

      if (auth !== expected) {
        return json({ error: "Invalid token" }, request, 401);
      }

      try {
        const body = await request.json();

        const fields = [
          body.soc,
          body.range,
          body.chargeState,
          body.odometer,
          body.frontLeftBar,
          body.frontRightBar,
          body.rearLeftBar,
          body.rearRightBar,
        ];

        if (
          !fields.every(isNumber) ||
          typeof body.isCharging !== "boolean"
        ) {
          return json({ error: "Invalid vehicle data" }, request, 400);
        }

        const status = {
          updatedAt: new Date().toISOString(),
          soc: body.soc,
          range: body.range,
          chargeState: body.chargeState,
          isCharging: body.isCharging,
          odometer: body.odometer,
          tires: {
            frontLeftBar: body.frontLeftBar,
            frontRightBar: body.frontRightBar,
            rearLeftBar: body.rearLeftBar,
            rearRightBar: body.rearRightBar,
          },
        };

        await env.LEAPMOTOR_STATUS.put(
          "latest",
          JSON.stringify(status)
        );

        return json({
          status: "ok",
          message: "Vehicle data saved",
        }, request);
      } catch {
        return json({ error: "Invalid request" }, request, 400);
      }
    }

    // Return latest vehicle data to the dashboard
    if (url.pathname === "/api/leapmotor/status" && request.method === "GET") {
      const stored = await env.LEAPMOTOR_STATUS.get("latest");

      if (!stored) {
        return json({
          status: "waiting",
          message: "No vehicle data yet",
        }, request, 404);
      }

      return new Response(stored, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          ...getCorsHeaders(request),
        },
      });
    }

    // Existing mTLS connection test
    if (url.pathname === "/api/leapmotor/connection-test" && request.method === "GET") {
      try {
        const response = await env.LEAPMOTOR_MTLS.fetch(
          "https://appgateway.leapmotor-international.de/",
          { method: "GET", redirect: "manual" }
        );

        return json({
          status: "response_received",
          httpStatus: response.status,
          message: "Leapmotor server responded to the mTLS request",
        }, request);
      } catch (error) {
        return json({
          status: "connection_error",
          message: String(error),
        }, request, 502);
      }
    }

    return json({ error: "Not found" }, request, 404);
  },
};
