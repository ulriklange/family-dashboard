const allowedOrigins = [
  "https://ulriklange.github.io",
  "https://family-dashboard-private.ulrikh87.workers.dev",
];

const DASHBOARD_URL = "https://family-dashboard-private.ulrikh87.workers.dev";
const GOOGLE_REDIRECT_URI = "https://family-dashboard.ulrikh87.workers.dev/api/google/callback";
const SONOS_REDIRECT_URI = "https://family-dashboard.ulrikh87.workers.dev/api/sonos/oauth/callback";
const SPOTIFY_REDIRECT_URI = "https://family-dashboard.ulrikh87.workers.dev/api/spotify/oauth/callback";

const GOOGLE_CALENDARS = [
  {
    id: "lcpjk4r00kfitn72tmo3ovn95o@group.calendar.google.com",
    name: "Ulle og Mille",
  },
  {
    id: "6ff01e72cef1ff98035da7554a4b997658c668a77a88b1fb1671f529bed3e284@group.calendar.google.com",
    name: "Hjælp til Alvin og Livia",
  },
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
      "Cache-Control": "no-store",
      ...getCorsHeaders(request),
    },
  });
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function redirect(url) {
  return Response.redirect(url, 302);
}

function base64UrlEncode(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(value) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded =
    normalized + "=".repeat((4 - normalized.length % 4) % 4);

  const binary = atob(padded);

  return Uint8Array.from(
    binary,
    character => character.charCodeAt(0)
  );
}

async function createSonosState(secret) {
  const payload = `${Date.now()}.${crypto.randomUUID()}`;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload)
  );

  return (
    base64UrlEncode(new TextEncoder().encode(payload)) +
    "." +
    base64UrlEncode(new Uint8Array(signature))
  );
}

async function verifySonosState(state, secret) {
  try {
    const parts = state.split(".");

    if (parts.length !== 2) return false;

    const payload = new TextDecoder().decode(
      base64UrlDecode(parts[0])
    );

    const timestamp = Number(payload.split(".")[0]);
    const age = Date.now() - timestamp;

    if (
      !Number.isFinite(timestamp) ||
      age < 0 ||
      age > 10 * 60 * 1000
    ) {
      return false;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    return await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlDecode(parts[1]),
      new TextEncoder().encode(payload)
    );
  } catch {
    return false;
  }
}

async function getSonosAccessToken(env) {
  let accessToken = await env.GOOGLE_TOKENS.get(
    "sonos:access_token"
  );

  const expiresAt = Number(
    await env.GOOGLE_TOKENS.get("sonos:expires_at")
  );

  // Refresh token 1 minut før udløb.
  if (!accessToken || Date.now() >= expiresAt - 60000) {
    const refreshToken = await env.GOOGLE_TOKENS.get(
      "sonos:refresh_token"
    );

    if (!refreshToken) {
      throw new Error("Sonos refresh token mangler. Log ind igen.");
    }

    const basicAuth = btoa(
      `${env.SONOS_CLIENT_ID}:${env.SONOS_CLIENT_SECRET}`
    );

    const response = await fetch(
      "https://api.sonos.com/login/v3/oauth/access",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || !data.access_token) {
      throw new Error(
        `Sonos token refresh failed: ${data.error_description || data.error || response.status}`
      );
    }

    accessToken = data.access_token;

    await env.GOOGLE_TOKENS.put(
      "sonos:access_token",
      accessToken
    );

    if (data.refresh_token) {
      await env.GOOGLE_TOKENS.put(
        "sonos:refresh_token",
        data.refresh_token
      );
    }

    await env.GOOGLE_TOKENS.put(
      "sonos:expires_at",
      String(Date.now() + (data.expires_in || 86400) * 1000)
    );
  }

  return accessToken;
}


async function getGoogleAccessToken(env) {
  const refreshToken = await env.GOOGLE_TOKENS.get("refresh_token");

  if (!refreshToken) {
    throw new Error("Google account is not connected");
  }

  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    throw new Error("Could not refresh Google access token");
  }

  return data.access_token;
}

export default {
  async scheduled(controller, env, ctx) {
    console.log("Starting scheduled Leapmotor sync...");

    const response = await fetch(
      "https://api.github.com/repos/ulriklange/family-dashboard/actions/workflows/leapmotor-sync.yml/dispatches",
      {
        method: "POST",
        headers: {
          "User-Agent": "Family-Dashboard-Worker",
          Authorization: `Bearer ${env.GITHUB_ACTIONS_TOKEN}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "main",
        }),
      }
    );

    if (!response.ok) {
      const details = await response.text();
      throw new Error(
        `GitHub workflow dispatch failed: ${response.status} ${details}`
      );
    }

    console.log("Leapmotor GitHub workflow successfully triggered.");
  },
  
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: getCorsHeaders(request),
      });
    }

    // Health check
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        status: "ok",
        service: "family-dashboard-api",
        message: "Worker is running",
      }, request);
    }

    // MADOVERBLIK: Retrieve the shared meal plan (read-only)
    if (
      url.pathname === "/api/meals" &&
      request.method === "GET"
    ) {
      if (!env.MADLAGER_CODE) {
        return json({
          connected: false,
          error: "MADLAGER_CODE is not configured",
        }, request, 500);
      }

      try {
        const response = await fetch(
          `https://firestore.googleapis.com/v1/projects/husholdning-8b8f9/databases/(default)/documents/madlager/${encodeURIComponent(env.MADLAGER_CODE)}`
        );

        if (!response.ok) {
          const details = await response.text();

          return json({
            connected: false,
            httpStatus: response.status,
            error: response.status === 403
              ? "Firestore denied access. Check the Firestore security rules."
              : response.status === 404
                ? "No shared meal plan was found."
                : "Could not retrieve the meal plan.",
            details: details.slice(0, 500),
          }, request, response.status === 404 ? 404 : 502);
        }

        const document = await response.json();

        const decodeValue = (value) => {
          if (!value || typeof value !== "object") return null;

          if ("stringValue" in value) return value.stringValue;
          if ("integerValue" in value) return Number(value.integerValue);
          if ("doubleValue" in value) return value.doubleValue;
          if ("booleanValue" in value) return value.booleanValue;
          if ("nullValue" in value) return null;
          if ("timestampValue" in value) return value.timestampValue;

          if ("arrayValue" in value) {
            return (value.arrayValue.values || []).map(decodeValue);
          }

          if ("mapValue" in value) {
            return decodeFields(value.mapValue.fields || {});
          }

          return null;
        };

        const decodeFields = (fields) =>
          Object.fromEntries(
            Object.entries(fields).map(([key, value]) => [
              key,
              decodeValue(value),
            ])
          );

        const data = decodeFields(document.fields || {});

        return json({
          connected: true,
          plan: data.plan || null,
          people: data.people || 2,
          days: data.days || 5,
          updatedAt: new Date().toISOString(),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }    

    // GOOGLE OAUTH: Start login
    if (url.pathname === "/api/google/login" && request.method === "GET") {
      if (
        !env.GOOGLE_CLIENT_ID ||
        !env.GOOGLE_CLIENT_SECRET ||
        !env.GOOGLE_TOKENS
      ) {
        return json({
          error: "Google OAuth is not configured",
        }, request, 500);
      }

      const state = crypto.randomUUID();

      await env.GOOGLE_TOKENS.put(
        `oauth_state:${state}`,
        "valid",
        { expirationTtl: 600 }
      );

      const params = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: GOOGLE_REDIRECT_URI,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/calendar.readonly",
        access_type: "offline",
        prompt: "consent",
        state,
      });

      if (url.searchParams.get("debug") === "1") {
        return json({
          client_id: params.get("client_id"),
          redirect_uri: params.get("redirect_uri"),
        }, request);
      }

      return redirect(
        `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
      );
    }

    // GOOGLE OAUTH: Callback
    if (url.pathname === "/api/google/callback" && request.method === "GET") {
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        return new Response(
          "Google login was cancelled or denied: " + error,
          { status: 400 }
        );
      }

      if (!code || !state) {
        return new Response("Missing OAuth code or state", {
          status: 400,
        });
      }

      const stateKey = `oauth_state:${state}`;
      const storedState = await env.GOOGLE_TOKENS.get(stateKey);

      if (!storedState) {
        return new Response("Invalid or expired OAuth state", {
          status: 400,
        });
      }

      await env.GOOGLE_TOKENS.delete(stateKey);

      const body = new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: GOOGLE_REDIRECT_URI,
        grant_type: "authorization_code",
      });

      const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      });

      const data = await response.json();

      if (!response.ok || !data.access_token) {
        return new Response(
          "Google token exchange failed. Please try again.",
          { status: 502 }
        );
      }

      if (data.refresh_token) {
        await env.GOOGLE_TOKENS.put(
          "refresh_token",
          data.refresh_token
        );
      }

      const dashboard = new URL(DASHBOARD_URL);
      dashboard.searchParams.set("google", "connected");

      return redirect(dashboard.toString());
    }

    // SONOS OAUTH: Start login
    if (url.pathname === "/api/sonos/login" && request.method === "GET") {
      if (!env.SONOS_CLIENT_ID || !env.SONOS_CLIENT_SECRET) {
        return json({
          error: "Sonos OAuth is not configured",
        }, request, 500);
      }

      const state = await createSonosState(
        env.SONOS_CLIENT_SECRET
      );

      const params = new URLSearchParams({
        client_id: env.SONOS_CLIENT_ID,
        response_type: "code",
        state,
        scope: "playback-control-all",
        redirect_uri: SONOS_REDIRECT_URI,
      });

      return redirect(
        `https://api.sonos.com/login/v3/oauth?${params.toString()}`
      );
    }

    // SONOS OAUTH: Callback
    if (
      url.pathname === "/api/sonos/oauth/callback" &&
      request.method === "GET"
    ) {
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        return new Response(
          "Sonos login was cancelled or denied.",
          { status: 400 }
        );
      }

      if (!code || !state) {
        return new Response("Missing Sonos OAuth code or state", {
          status: 400,
        });
      }

      const validState = await verifySonosState(
        state,
        env.SONOS_CLIENT_SECRET
      );

      if (!validState) {
        return new Response(
          "Invalid or expired Sonos OAuth state. Please start login again.",
          { status: 400 }
        );
      }

      const basicAuth = btoa(
        `${env.SONOS_CLIENT_ID}:${env.SONOS_CLIENT_SECRET}`
      );

      const params = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: SONOS_REDIRECT_URI,
      });

      const response = await fetch(
        "https://api.sonos.com/login/v3/oauth/access",
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${basicAuth}`,
            "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
            Accept: "application/json",
          },
          body: params.toString(),
        }
      );

      const responseText = await response.text();

      let data = {};

      try {
        data = JSON.parse(responseText);
      } catch {
        data = {
          error: "non_json_response",
          error_description: responseText.slice(0, 500),
        };
      }

      if (!response.ok || !data.access_token) {
        return new Response(
          JSON.stringify({
            error: "Sonos token exchange failed",
            httpStatus: response.status,
            sonosError: data.error || null,
            description: data.error_description || null,
            responseBody: responseText.slice(0, 1000),
            redirectUri: SONOS_REDIRECT_URI,
            codeLength: code.length,
            responseContentType: response.headers.get("Content-Type"),
          }, null, 2),
          {
            status: 502,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
            },
          }
        );
      }

      await env.GOOGLE_TOKENS.put(
        "sonos:access_token",
        data.access_token
      );

      if (data.refresh_token) {
        await env.GOOGLE_TOKENS.put(
          "sonos:refresh_token",
          data.refresh_token
        );
      }

      await env.GOOGLE_TOKENS.put(
        "sonos:expires_at",
        String(Date.now() + (data.expires_in || 86400) * 1000)
      );

      await env.GOOGLE_TOKENS.put(
        "sonos:scope",
        data.scope || "playback-control-all"
      );

      const dashboard = new URL(DASHBOARD_URL);
      dashboard.searchParams.set("sonos", "connected");

      return redirect(dashboard.toString());
    }

    // SONOS: Discover households, groups and players
    if (
      url.pathname === "/api/sonos/discover" &&
      request.method === "GET"
    ) {
      try {
          const accessToken = await getSonosAccessToken(env);

        const headers = {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        };

        const householdsResponse = await fetch(
          "https://api.ws.sonos.com/control/api/v1/households",
          { headers }
        );

        const householdsText = await householdsResponse.text();
        let householdsData = {};

        try {
          householdsData = JSON.parse(householdsText);
        } catch {
          throw new Error("Invalid response from Sonos households API");
        }

        if (!householdsResponse.ok) {
          return json({
            connected: false,
            step: "households",
            httpStatus: householdsResponse.status,
            sonosResponse: householdsData,
          }, request, 502);
        }

        const households = [];

        for (const household of householdsData.households || []) {
          const groupsResponse = await fetch(
            `https://api.ws.sonos.com/control/api/v1/households/${encodeURIComponent(household.id)}/groups`,
            { headers }
          );

          const groupsText = await groupsResponse.text();
          let groupsData = {};

          try {
            groupsData = JSON.parse(groupsText);
          } catch {
            throw new Error("Invalid response from Sonos groups API");
          }

          if (!groupsResponse.ok) {
            return json({
              connected: false,
              step: "groups",
              httpStatus: groupsResponse.status,
              sonosResponse: groupsData,
            }, request, 502);
          }

          households.push({
            id: household.id,
            groups: groupsData.groups || [],
            players: groupsData.players || [],
          });
        }

        return json({
          connected: true,
          householdCount: households.length,
          households,
          updatedAt: new Date().toISOString(),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // SONOS: Retrieve playback metadata and group volume
    if (
      url.pathname === "/api/sonos/status" &&
      request.method === "GET"
    ) {
      try {
        const accessToken = await getSonosAccessToken(env);

        const headers = {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        };

        const parseResponse = async (response) => {
          const text = await response.text();

          try {
            return JSON.parse(text);
          } catch {
            return { raw: text.slice(0, 500) };
          }
        };

        const householdsResponse = await fetch(
          "https://api.ws.sonos.com/control/api/v1/households",
          { headers }
        );

        const householdsData = await parseResponse(
          householdsResponse
        );

        if (!householdsResponse.ok) {
          return json({
            connected: false,
            step: "households",
            httpStatus: householdsResponse.status,
            sonosResponse: householdsData,
          }, request, 502);
        }

        const households = [];

        for (const household of householdsData.households || []) {
          const groupsResponse = await fetch(
            `https://api.ws.sonos.com/control/api/v1/households/${encodeURIComponent(household.id)}/groups`,
            { headers }
          );

          const groupsData = await parseResponse(groupsResponse);

          if (!groupsResponse.ok) {
            return json({
              connected: false,
              step: "groups",
              httpStatus: groupsResponse.status,
              sonosResponse: groupsData,
            }, request, 502);
          }

          const groups = await Promise.all(
            (groupsData.groups || []).map(async (group) => {
              const groupId = encodeURIComponent(group.id);

              const [metadataResponse, volumeResponse] =
                await Promise.all([
                  fetch(
                    `https://api.ws.sonos.com/control/api/v1/groups/${groupId}/playbackMetadata`,
                    { headers }
                  ),
                  fetch(
                    `https://api.ws.sonos.com/control/api/v1/groups/${groupId}/groupVolume`,
                    { headers }
                  ),
                ]);

              const [metadata, volume] = await Promise.all([
                parseResponse(metadataResponse),
                parseResponse(volumeResponse),
              ]);

              return {
                ...group,
                playbackMetadata: {
                  httpStatus: metadataResponse.status,
                  data: metadata,
                },
                groupVolume: {
                  httpStatus: volumeResponse.status,
                  data: volume,
                },
              };
            })
          );

          households.push({
            id: household.id,
            groups,
            players: groupsData.players || [],
          });
        }

        return json({
          connected: true,
          householdCount: households.length,
          households,
          updatedAt: new Date().toISOString(),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // GOOGLE: Connection status
    if (url.pathname === "/api/google/status" && request.method === "GET") {
      const refreshToken = await env.GOOGLE_TOKENS.get("refresh_token");

      return json({
        connected: Boolean(refreshToken),
      }, request);
    }

    // SONOS: Create a group from selected rooms
    if (
      url.pathname === "/api/sonos/group" &&
      request.method === "POST"
    ) {
      if (!allowedOrigins.includes(request.headers.get("Origin"))) {
        return json({ error: "Origin not allowed" }, request, 403);
      }

      try {
        const body = await request.json();
        const {
          householdId,
          playerIds,
          musicContextGroupId,
        } = body;

        if (
          typeof householdId !== "string" ||
          !/^[A-Za-z0-9_.-]{1,250}$/.test(householdId)
        ) {
          return json({ error: "Invalid household ID" }, request, 400);
        }

        if (
          !Array.isArray(playerIds) ||
          playerIds.length < 1 ||
          playerIds.length > 32 ||
          !playerIds.every(id =>
            typeof id === "string" &&
            /^RINCON_[A-Za-z0-9_]+$/.test(id)
          ) ||
          new Set(playerIds).size !== playerIds.length
        ) {
          return json({ error: "Invalid player IDs" }, request, 400);
        }

        if (
          musicContextGroupId !== undefined &&
          musicContextGroupId !== null &&
          (
            typeof musicContextGroupId !== "string" ||
            !/^[A-Za-z0-9_:-]{1,200}$/.test(musicContextGroupId)
          )
        ) {
          return json({ error: "Invalid music context group ID" }, request, 400);
        }

        const accessToken = await getSonosAccessToken(env);

        if (!accessToken) {
          return json({ error: "Sonos is not connected" }, request, 401);
        }

        const payload = { playerIds };

        if (musicContextGroupId) {
          payload.musicContextGroupId = musicContextGroupId;
        }

        const response = await fetch(
          `https://api.ws.sonos.com/control/api/v1/households/${encodeURIComponent(householdId)}/groups/createGroup`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        );

        const responseText = await response.text();
        let sonosResponse = {};

        try {
          sonosResponse = responseText
            ? JSON.parse(responseText)
            : {};
        } catch {
          sonosResponse = { raw: responseText.slice(0, 500) };
        }

        if (!response.ok) {
          return json({
            success: false,
            sonosHttpStatus: response.status,
            sonosResponse,
          }, request, 502);
        }

        return json({
          success: true,
          sonosResponse,
        }, request);

      } catch (error) {
        return json({
          success: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // SONOS: Control playback and group volume
    if (
      url.pathname === "/api/sonos/control" &&
      request.method === "POST"
    ) {
      if (!allowedOrigins.includes(request.headers.get("Origin"))) {
        return json({ error: "Origin not allowed" }, request, 403);
      }

      try {
        const body = await request.json();
        const { groupId, action, volume } = body;

        if (
          typeof groupId !== "string" ||
          !/^[A-Za-z0-9_:-]{1,200}$/.test(groupId)
        ) {
          return json({ error: "Invalid group ID" }, request, 400);
        }

        const commands = {
          play: "/playback/play",
          pause: "/playback/pause",
          previous: "/playback/skipToPreviousTrack",
          next: "/playback/skipToNextTrack",
          volume: "/groupVolume",
        };

        if (!Object.hasOwn(commands, action)) {
          return json({ error: "Invalid Sonos action" }, request, 400);
        }

        if (
          action === "volume" &&
          (!Number.isInteger(volume) || volume < 0 || volume > 100)
        ) {
          return json({ error: "Volume must be between 0 and 100" }, request, 400);
        }

        const accessToken = await getSonosAccessToken(env);

        if (!accessToken) {
          return json({ error: "Sonos is not connected" }, request, 401);
        }

        const headers = {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        };

        const options = {
          method: "POST",
          headers,
        };

        if (action === "volume") {
          options.headers = {
            ...headers,
            "Content-Type": "application/json",
          };
          options.body = JSON.stringify({ volume });
        }

        const response = await fetch(
          `https://api.ws.sonos.com/control/api/v1/groups/${encodeURIComponent(groupId)}${commands[action]}`,
          options
        );

        const responseText = await response.text();
        let sonosResponse = {};

        try {
          sonosResponse = responseText
            ? JSON.parse(responseText)
            : {};
        } catch {
          sonosResponse = { raw: responseText.slice(0, 500) };
        }

        if (!response.ok) {
          return json({
            success: false,
            action,
            sonosHttpStatus: response.status,
            sonosResponse,
          }, request, 502);
        }

        return json({
          success: true,
          action,
          sonosResponse,
        }, request);

      } catch (error) {
        return json({
          success: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // SPOTIFY OAUTH: Start user login
    if (
      url.pathname === "/api/spotify/login" &&
      request.method === "GET"
    ) {
      if (
        !env.SPOTIFY_CLIENT_ID ||
        !env.SPOTIFY_CLIENT_SECRET ||
        !env.GOOGLE_TOKENS
      ) {
        return json({
          error: "Spotify OAuth is not configured",
        }, request, 500);
      }

      const state = crypto.randomUUID();

      await env.GOOGLE_TOKENS.put(
        `spotify:oauth_state:${state}`,
        "valid",
        { expirationTtl: 600 }
      );

      const params = new URLSearchParams({
        client_id: env.SPOTIFY_CLIENT_ID,
        response_type: "code",
        redirect_uri: SPOTIFY_REDIRECT_URI,
        scope: "user-read-playback-state user-modify-playback-state",
        state,
        show_dialog: "true",
      });

      return redirect(
        `https://accounts.spotify.com/authorize?${params.toString()}`
      );
    }

    // SPOTIFY OAUTH: Callback
    if (
      url.pathname === "/api/spotify/oauth/callback" &&
      request.method === "GET"
    ) {
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const error = url.searchParams.get("error");

      if (error) {
        return new Response(
          "Spotify login was cancelled or denied: " + error,
          { status: 400 }
        );
      }

      if (!code || !state) {
        return new Response(
          "Missing Spotify OAuth code or state",
          { status: 400 }
        );
      }

      const stateKey = `spotify:oauth_state:${state}`;
      const storedState = await env.GOOGLE_TOKENS.get(stateKey);

      if (!storedState) {
        return new Response(
          "Invalid or expired Spotify OAuth state. Please start login again.",
          { status: 400 }
        );
      }

      await env.GOOGLE_TOKENS.delete(stateKey);

      const tokenResponse = await fetch(
        "https://accounts.spotify.com/api/token",
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${btoa(
              `${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`
            )}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: SPOTIFY_REDIRECT_URI,
          }),
        }
      );

      const tokenData = await tokenResponse.json();

      if (!tokenResponse.ok || !tokenData.access_token) {
        return new Response(
          JSON.stringify({
            error: "Spotify token exchange failed",
            httpStatus: tokenResponse.status,
            details: tokenData.error_description || tokenData.error || null,
          }, null, 2),
          {
            status: 502,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
            },
          }
        );
      }

      await env.GOOGLE_TOKENS.put(
        "spotify:user_access_token",
        tokenData.access_token
      );

      if (tokenData.refresh_token) {
        await env.GOOGLE_TOKENS.put(
          "spotify:user_refresh_token",
          tokenData.refresh_token
        );
      }

      await env.GOOGLE_TOKENS.put(
        "spotify:user_expires_at",
        String(Date.now() + tokenData.expires_in * 1000)
      );

      await env.GOOGLE_TOKENS.put(
        "spotify:user_scope",
        tokenData.scope || ""
      );

      const dashboard = new URL(DASHBOARD_URL);
      dashboard.searchParams.set("spotify", "connected");

      return redirect(dashboard.toString());
    }

    // SPOTIFY: Retrieve available Spotify Connect devices
    if (
      url.pathname === "/api/spotify/devices" &&
      request.method === "GET"
    ) {
      try {
        let accessToken = await env.GOOGLE_TOKENS.get(
          "spotify:user_access_token"
        );

        const expiresAt = Number(
          await env.GOOGLE_TOKENS.get("spotify:user_expires_at")
        );

        // Refresh the user token when expired or close to expiry.
        if (!accessToken || Date.now() >= expiresAt - 60000) {
          const refreshToken = await env.GOOGLE_TOKENS.get(
            "spotify:user_refresh_token"
          );

          if (!refreshToken) {
            return json({
              connected: false,
              error: "Spotify account is not connected. Please log in again.",
            }, request, 401);
          }

          const refreshResponse = await fetch(
            "https://accounts.spotify.com/api/token",
            {
              method: "POST",
              headers: {
                Authorization: `Basic ${btoa(
                  `${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`
                )}`,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: refreshToken,
              }),
            }
          );

          const refreshData = await refreshResponse.json();

          if (!refreshResponse.ok || !refreshData.access_token) {
            return json({
              connected: false,
              error: "Spotify token refresh failed",
              details: refreshData.error_description || refreshData.error || null,
            }, request, 401);
          }

          accessToken = refreshData.access_token;

          await env.GOOGLE_TOKENS.put(
            "spotify:user_access_token",
            accessToken
          );

          await env.GOOGLE_TOKENS.put(
            "spotify:user_expires_at",
            String(Date.now() + refreshData.expires_in * 1000)
          );

          if (refreshData.refresh_token) {
            await env.GOOGLE_TOKENS.put(
              "spotify:user_refresh_token",
              refreshData.refresh_token
            );
          }
        }

        const response = await fetch(
          "https://api.spotify.com/v1/me/player/devices",
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          return json({
            connected: false,
            spotifyStatus: response.status,
            error: data.error?.message || "Could not retrieve Spotify devices",
          }, request, 502);
        }

        const devices = (data.devices || []).map(device => ({
          id: device.id,
          name: device.name,
          type: device.type,
          isActive: device.is_active,
          isPrivateSession: device.is_private_session,
          isRestricted: device.is_restricted,
          volumePercent: device.volume_percent,
        }));

        return json({
          connected: true,
          deviceCount: devices.length,
          devices,
          updatedAt: new Date().toISOString(),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // SPOTIFY: Search music catalog
    if (
      url.pathname === "/api/spotify/search" &&
      request.method === "GET"
    ) {
      const query = (url.searchParams.get("q") || "").trim();

      if (query.length < 2 || query.length > 100) {
        return json({
          error: "Search query must be between 2 and 100 characters",
        }, request, 400);
      }

      if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) {
        return json({
          error: "Spotify credentials are not configured",
        }, request, 500);
      }

      try {
        let accessToken = await env.GOOGLE_TOKENS.get(
          "spotify:access_token"
        );

        const expiresAt = Number(
          await env.GOOGLE_TOKENS.get("spotify:expires_at")
        );

        if (!accessToken || Date.now() >= expiresAt - 60000) {
          const tokenResponse = await fetch(
            "https://accounts.spotify.com/api/token",
            {
              method: "POST",
              headers: {
                Authorization: `Basic ${btoa(
                  `${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`
                )}`,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: new URLSearchParams({
                grant_type: "client_credentials",
              }),
            }
          );

          const tokenData = await tokenResponse.json();

          if (!tokenResponse.ok || !tokenData.access_token) {
            throw new Error(
              `Spotify token error (${tokenResponse.status}): ${
                tokenData.error || "Unknown error"
              }`
            );
          }

          accessToken = tokenData.access_token;

          await env.GOOGLE_TOKENS.put(
            "spotify:access_token",
            accessToken,
            { expirationTtl: tokenData.expires_in }
          );

          await env.GOOGLE_TOKENS.put(
            "spotify:expires_at",
            String(Date.now() + tokenData.expires_in * 1000),
            { expirationTtl: tokenData.expires_in }
          );
        }

        const params = new URLSearchParams({
          q: query,
          type: "track,artist,album,playlist",
          market: "DK",
          limit: "5",
        });

        const searchResponse = await fetch(
          `https://api.spotify.com/v1/search?${params}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );

        const searchData = await searchResponse.json();

        if (!searchResponse.ok) {
          return json({
            error: "Spotify search failed",
            spotifyStatus: searchResponse.status,
            details: searchData.error?.message || null,
          }, request, 502);
        }

        const tracks = (searchData.tracks?.items || [])
          .filter(item => item && item.id)
          .map(item => ({
            id: item.id,
            name: item.name,
            type: "track",
            uri: item.uri,
            artist: (item.artists || [])
              .filter(Boolean)
              .map(a => a.name)
              .join(", "),
            album: item.album?.name || null,
            image: item.album?.images?.[0]?.url || null,
            durationMs: item.duration_ms,
            spotifyUrl: item.external_urls?.spotify || null,
          }));

        const artists = (searchData.artists?.items || [])
          .filter(item => item && item.id)
          .map(item => ({
            id: item.id,
            name: item.name,
            type: "artist",
            uri: item.uri,
            image: item.images?.[0]?.url || null,
            spotifyUrl: item.external_urls?.spotify || null,
          }));

        const albums = (searchData.albums?.items || [])
          .filter(item => item && item.id)
          .map(item => ({
            id: item.id,
            name: item.name,
            type: "album",
            uri: item.uri,
            artist: (item.artists || [])
              .filter(Boolean)
              .map(a => a.name)
              .join(", "),
            image: item.images?.[0]?.url || null,
            spotifyUrl: item.external_urls?.spotify || null,
          }));

        const playlists = (searchData.playlists?.items || [])
          .filter(item => item && item.id)
          .map(item => ({
            id: item.id,
            name: item.name,
            type: "playlist",
            uri: item.uri,
            artist: item.owner?.display_name || "Spotify",
            image: item.images?.[0]?.url || null,
            spotifyUrl: item.external_urls?.spotify || null,
          }));

        return json({
          connected: true,
          query,
          results: {
            tracks,
            artists,
            albums,
            playlists,
          },
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // GOOGLE: Calendar events
    if (url.pathname === "/api/google/events" && request.method === "GET") {
      try {
        const accessToken = await getGoogleAccessToken(env);

        const now = new Date();
        const end = new Date(now);
        end.setDate(end.getDate() + 7);

        const allEvents = [];

        for (const calendar of GOOGLE_CALENDARS) {
          const params = new URLSearchParams({
            timeMin: now.toISOString(),
            timeMax: end.toISOString(),
            singleEvents: "true",
            orderBy: "startTime",
            maxResults: "100",
          });

          const calendarUrl =
            `https://www.googleapis.com/calendar/v3/calendars/` +
            `${encodeURIComponent(calendar.id)}/events?${params.toString()}`;

          const response = await fetch(calendarUrl, {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error("Google Calendar API request failed");
          }

          for (const event of data.items || []) {
            allEvents.push({
              id: event.id,
              summary: event.summary || "(Ingen titel)",
              description: event.description || "",
              location: event.location || "",
              start: event.start,
              end: event.end,
              calendarId: calendar.id,
              calendarName: calendar.name,
            });
          }
        }

        allEvents.sort((a, b) => {
          const aStart = a.start.dateTime || a.start.date;
          const bStart = b.start.dateTime || b.start.date;

          return new Date(aStart) - new Date(bStart);
        });

        return json({
          connected: true,
          events: allEvents,
          updatedAt: new Date().toISOString(),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // ELPRIS: Retrieve hourly spot prices for DK1
    if (
      url.pathname === "/api/electricity/prices" &&
      request.method === "GET"
    ) {
      try {
        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Copenhagen",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());

        // Cache successful price data for 15 minutes
        const cache = caches.default;

        const cacheKey = new Request(
          `${url.origin}/__cache/electricity-prices-dk1/${today}`
        );

        const staleCacheKey = new Request(
          `${url.origin}/__cache/electricity-prices-dk1-stale/${today}`
        );

        const cached = await cache.match(cacheKey);

        if (cached) {
          return json(await cached.json(), request);
        }

        const monthStart = `${today.slice(0, 7)}-01`;
        const endDate = new Date(`${today}T12:00:00Z`);
        endDate.setUTCDate(endDate.getUTCDate() + 2);

        const end = endDate.toISOString().slice(0, 10);

        const params = new URLSearchParams({
          start: `${today}T00:00`,
          end: `${end}T00:00`,
          filter: JSON.stringify({
            PriceArea: ["DK1"],
          }),
          columns: "TimeDK,TimeUTC,PriceArea,DayAheadPriceDKK",
          sort: "TimeUTC asc",
          limit: "300",
        });

        const response = await fetch(
          `https://api.energidataservice.dk/dataset/DayAheadPrices?${params}`
        );

        if (!response.ok) {
          throw new Error(
            `Energi Data Service HTTP ${response.status}`
          );
        }

        const data = await response.json();

        const quarters = (data.records || [])
          .filter(record =>
            record &&
            typeof record.TimeDK === "string" &&
            isNumber(record.DayAheadPriceDKK)
          );

        // Group 15-minute prices into hourly averages.
        const hourlyGroups = new Map();

        for (const record of quarters) {
          const hour = record.TimeDK.slice(0, 13);

          if (!hourlyGroups.has(hour)) {
            hourlyGroups.set(hour, []);
          }

          hourlyGroups.get(hour).push(record.DayAheadPriceDKK);
        }

        const prices = Array.from(hourlyGroups.entries())
          .map(([hour, values]) => {
            const year = Number(hour.slice(0, 4));
            const hourOfDay = Number(hour.slice(11, 13));

            // KONSTANT Net C tariffs, including VAT.
            // These are the effective tariffs after the
            // applicable KONSTANT tariff discount.
            let konstantOreInclVat;

            if (year === 2026) {
              if (hourOfDay < 6) {
                konstantOreInclVat = 6.18;
              } else if (hourOfDay < 17) {
                konstantOreInclVat = 18.55;
              } else if (hourOfDay < 21) {
                konstantOreInclVat = 55.66;
              } else {
                konstantOreInclVat = 18.55;
              }
            } else if (year === 2027) {
              if (hourOfDay < 6) {
                konstantOreInclVat = 6.33;
              } else if (hourOfDay < 17) {
                konstantOreInclVat = 18.99;
              } else if (hourOfDay < 21) {
                konstantOreInclVat = 56.99;
              } else {
                konstantOreInclVat = 18.99;
              }
            } else {
              throw new Error(
                `Missing KONSTANT tariff for year ${year}`
              );
            }

            // Energinet tariffs, excl. VAT.
            const energinetOreExclVat =
              year === 2026 ? 11.5 : 10.5;

            // Electricity tax, excl. VAT.
            const electricityTaxOreExclVat = 0.8;

            // Average spot price in DKK/MWh.
            const spotDkkPerMwh =
              values.reduce((sum, value) => sum + value, 0) /
              values.length;

            // Convert spot price to DKK/kWh.
            const spotDkkPerKwh = spotDkkPerMwh / 1000;

            // Convert KONSTANT tariff from incl. VAT to excl. VAT.
            const konstantOreExclVat =
              konstantOreInclVat / 1.25;

            // Total variable price, excl. VAT.
            const totalOreExclVat =
              spotDkkPerKwh * 100 +
              konstantOreExclVat +
              energinetOreExclVat +
              electricityTaxOreExclVat;

            // Total variable price, incl. VAT.
            const totalOreInclVat = totalOreExclVat * 1.25;

            return {
              hour,
              priceArea: "DK1",
              quarterCount: values.length,

              spotDkkPerMwh: Number(spotDkkPerMwh.toFixed(3)),
              spotOrePerKwh: Number(
                (spotDkkPerKwh * 100).toFixed(3)
              ),

              konstantOrePerKwh: Number(
                konstantOreInclVat.toFixed(3)
              ),

              energinetOrePerKwh: Number(
                (energinetOreExclVat * 1.25).toFixed(3)
              ),

              electricityTaxOrePerKwh: Number(
                (electricityTaxOreExclVat * 1.25).toFixed(3)
              ),

              totalOrePerKwhExclVat: Number(
                totalOreExclVat.toFixed(3)
              ),

              totalOrePerKwh: Number(
                totalOreInclVat.toFixed(3)
              ),

              totalDkkPerKwh: Number(
                (totalOreInclVat / 100).toFixed(5)
              ),
            };
          })
          .sort((a, b) => a.hour.localeCompare(b.hour));

        if (prices.length === 0) {
          throw new Error(
            `No DK1 prices returned. API records: ${data.total ?? 0}`
          );
        }

        const result = {
          connected: true,
          priceArea: "DK1",
          currency: "DKK",
          unit: "DKK/kWh",
          source: "Energinet DayAheadPrices",

          calculation: {
            spotPrice: "Nord Pool day-ahead price",
            konstant: "KONSTANT Net C effective tariff",
            energinet: "Energinet system and grid tariffs",
            electricityTax: "Electricity tax",
            vat: 25,
            subscriptionsIncluded: false,
            cleverPowerMarkup: 0,
          },

          dateFrom: today,
          dateTo: end,
          count: prices.length,
          prices,
          updatedAt: new Date().toISOString(),
        };

        // Store fresh price data for 15 minutes
        await cache.put(
          cacheKey,
          new Response(JSON.stringify(result), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=900",
            },
          })
        );

        // Keep a fallback copy for 48 hours
        await cache.put(
          staleCacheKey,
          new Response(JSON.stringify(result), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=172800",
            },
          })
        );

        return json(result, request);

      } catch (error) {
        // If the live price service fails, use the last
        // successfully stored price data for this day.
        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Copenhagen",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());

        const staleCacheKey = new Request(
          `${url.origin}/__cache/electricity-prices-dk1-stale/${today}`
        );

        const stale = await caches.default.match(staleCacheKey);

        if (stale) {
          const staleData = await stale.json();

          return json({
            ...staleData,
            connected: true,
            stale: true,
            warning: String(error.message || error),
          }, request);
        }

        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // ELOVERBLIK: Test connection and find metering points
    if (
      url.pathname === "/api/eloverblik/test" &&
      request.method === "GET"
    ) {
      if (!env.EL_OVERBLIK_TOKEN) {
        return json({
          connected: false,
          error: "ElOverblik token is not configured",
        }, request, 500);
      }

      try {
        const tokenResponse = await fetch(
          "https://api.eloverblik.dk/customerapi/api/token",
          {
            headers: {
              Authorization: `Bearer ${env.EL_OVERBLIK_TOKEN}`,
              "api-version": "1.0",
            },
          }
        );

        const tokenData = await tokenResponse.json();

        if (!tokenResponse.ok || !tokenData.result) {
          return json({
            connected: false,
            error: "Could not obtain ElOverblik access token",
          }, request, 401);
        }

        const pointsResponse = await fetch(
          "https://api.eloverblik.dk/customerapi/api/meteringpoints/meteringpoints?includeAll=true",
          {
            headers: {
              Authorization: `Bearer ${tokenData.result}`,
              "api-version": "1.0",
            },
          }
        );

        const pointsData = await pointsResponse.json();

        if (!pointsResponse.ok) {
          throw new Error("Could not retrieve metering points");
        }

        const points = pointsData.result || [];

        return json({
          connected: true,
          meteringPointCount: points.length,
          points: points.map(point => ({
            hasRelation: point.hasRelation,
            city: point.cityName,
            postcode: point.postcode,
          })),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // ELOVERBLIK: Retrieve and normalize current month's hourly consumption
    if (
      url.pathname === "/api/eloverblik/consumption" &&
      request.method === "GET"
    ) {
      try {
        if (!env.EL_OVERBLIK_TOKEN) {
          throw new Error("ElOverblik token is not configured");
        }

        // Get ElOverblik access token
        const tokenResponse = await fetch(
          "https://api.eloverblik.dk/customerapi/api/token",
          {
            headers: {
              Authorization: `Bearer ${env.EL_OVERBLIK_TOKEN}`,
              "api-version": "1.0",
            },
          }
        );

        const tokenData = await tokenResponse.json();

        if (!tokenResponse.ok || !tokenData.result) {
          throw new Error("Could not obtain ElOverblik access token");
        }

        const accessToken = tokenData.result;

        // Find active metering point
        const pointsResponse = await fetch(
          "https://api.eloverblik.dk/customerapi/api/meteringpoints/meteringpoints?includeAll=false",
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "api-version": "1.0",
            },
          }
        );

        const pointsData = await pointsResponse.json();

        if (!pointsResponse.ok || !pointsData.result?.length) {
          throw new Error("No linked electricity meter found");
        }

        const point = pointsData.result.find(p => p.hasRelation);

        if (!point) {
          throw new Error("No active relation to electricity meter");
        }

        // Current date in Danish time
        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Copenhagen",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());

        const dateFrom = `${today.slice(0, 7)}-01`;

        // Retrieve hourly consumption
        const consumptionResponse = await fetch(
          `https://api.eloverblik.dk/customerapi/api/meterdata/gettimeseries/${dateFrom}/${today}/Hour`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "api-version": "1.0",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              meteringPoints: {
                meteringPoint: [point.meteringPointId],
              },
            }),
          }
        );

        if (!consumptionResponse.ok) {
          const errorText = await consumptionResponse.text();
          throw new Error(
            `ElOverblik HTTP ${consumptionResponse.status}: ${errorText}`
          );
        }

        const consumptionData = await consumptionResponse.json();

        // Convert UTC timestamps to Danish local date and hour
        const localDateTime = (date) => {
          const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Europe/Copenhagen",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          }).formatToParts(date);

          const values = Object.fromEntries(
            parts.map(part => [part.type, part.value])
          );

          return {
            date: `${values.year}-${values.month}-${values.day}`,
            hour: `${values.hour}:${values.minute}`,
          };
        };

        // Flatten Energinet's response into individual hours
        const hours = [];
        const documents = consumptionData.result || [];

        for (const item of documents) {
          const document = item.MyEnergyData_MarketDocument;

          if (!document) continue;

          for (const series of document.TimeSeries || []) {
            for (const period of series.Period || []) {
              const periodStart = new Date(
                period.timeInterval.start
              ).getTime();

              for (const entry of period.Point || []) {
                const position = Number(entry.position);
                const kwh = Number(entry["out_Quantity.quantity"]);

                if (
                  !Number.isFinite(periodStart) ||
                  !Number.isFinite(position) ||
                  !Number.isFinite(kwh)
                ) {
                  continue;
                }

                const start = new Date(
                  periodStart + (position - 1) * 60 * 60 * 1000
                );

                const end = new Date(
                  start.getTime() + 60 * 60 * 1000
                );

                const local = localDateTime(start);

                // Keep only measurements belonging to this month
                if (local.date < dateFrom || local.date > today) {
                  continue;
                }

                hours.push({
                  timestamp: start.toISOString(),
                  date: local.date,
                  hour: local.hour,
                  kwh,
                  quality: entry["out_Quantity.quality"] || null,
                });
              }
            }
          }
        }

        hours.sort((a, b) =>
          a.timestamp.localeCompare(b.timestamp)
        );

        // Calculate monthly and daily totals
        const dailyTotals = {};

        let totalKwh = 0;

        for (const hour of hours) {
          totalKwh += hour.kwh;

          dailyTotals[hour.date] =
            (dailyTotals[hour.date] || 0) + hour.kwh;
        }

        const daily = Object.entries(dailyTotals)
          .map(([date, kwh]) => ({
            date,
            kwh: Number(kwh.toFixed(3)),
          }))
          .sort((a, b) => a.date.localeCompare(b.date));

        const latestHour = hours[hours.length - 1];

        const availableThrough = latestHour
          ? new Date(
              new Date(latestHour.timestamp).getTime() +
              60 * 60 * 1000
            ).toISOString()
          : null;

        return json({
          connected: true,
          meterCity: point.cityName || null,
          dateFrom,
          dateTo: today,
          availableThrough,
          totalKwh: Number(totalKwh.toFixed(3)),
          hourCount: hours.length,
          daily,
          hours,
          updatedAt: new Date().toISOString(),
        }, request);

      } catch (error) {
        return json({
          connected: false,
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // LEAPMOTOR: Trigger a fresh sync through GitHub Actions
    if (
      url.pathname === "/api/leapmotor/refresh" &&
      request.method === "POST"
    ) {
      if (!allowedOrigins.includes(request.headers.get("Origin"))) {
        return json({ error: "Origin not allowed" }, request, 403);
      }

      if (!env.GITHUB_ACTIONS_TOKEN) {
        return json({
          error: "GitHub Actions token is not configured",
        }, request, 500);
      }

      // Prevent repeated refresh requests within 2 minutes
      const lockKey = "leapmotor:refresh-lock";
      const existingLock = await env.LEAPMOTOR_STATUS.get(lockKey);

      if (existingLock) {
        return json({
          status: "already_requested",
          message: "A refresh was recently requested",
        }, request, 429);
      }

      await env.LEAPMOTOR_STATUS.put(
        lockKey,
        new Date().toISOString(),
        { expirationTtl: 120 }
      );

      try {
        const response = await fetch(
          "https://api.github.com/repos/ulriklange/family-dashboard/actions/workflows/leapmotor-sync.yml/dispatches",
          {
            method: "POST",
            headers: {
              "Accept": "application/vnd.github+json",
              "Authorization": `Bearer ${env.GITHUB_ACTIONS_TOKEN}`,
              "X-GitHub-Api-Version": "2022-11-28",
              "User-Agent": "Family-Dashboard",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              ref: "main",
            }),
          }
        );

        if (!response.ok) {
          const details = await response.text();
          await env.LEAPMOTOR_STATUS.delete(lockKey);

          return json({
            error: "Could not start GitHub workflow",
            details,
            httpStatus: response.status,
          }, request, 502);
        }

        return json({
          status: "queued",
          message: "Leapmotor sync started",
        }, request, 202);

      } catch (error) {
        await env.LEAPMOTOR_STATUS.delete(lockKey);

        return json({
          error: String(error.message || error),
        }, request, 502);
      }
    }

    // LEAPMOTOR: Receive vehicle data from GitHub Actions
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

        // Save charging history separately from vehicle status.
        // Merge charging history instead of replacing it.
        let chargingSessionsReceived = 0;
        let chargingSessionsStored = 0;

        if (Array.isArray(body.chargingSessions)) {
          const incomingSessions = body.chargingSessions
            .filter((session) =>
              session &&
              typeof session.start === "string" &&
              typeof session.end === "string" &&
              typeof session.energyKwh === "number" &&
              Number.isFinite(session.energyKwh) &&
              session.energyKwh >= 0
            );

          chargingSessionsReceived = incomingSessions.length;

          // Load previously stored sessions.
          const previousData = await env.LEAPMOTOR_STATUS.get(
            "charging-history"
          );

          let previousSessions = [];

          if (previousData) {
            try {
              const parsed = JSON.parse(previousData);
              if (Array.isArray(parsed.sessions)) {
                previousSessions = parsed.sessions;
              }
            } catch {
              previousSessions = [];
            }
          }

          // Merge by start/end timestamp to avoid duplicates.
          const sessionMap = new Map();

          for (const session of previousSessions) {
            const key = `${session.startTs ?? session.start}|${session.endTs ?? session.end}`;
            sessionMap.set(key, session);
          }

          for (const session of incomingSessions) {
            const key = `${session.startTs ?? session.start}|${session.endTs ?? session.end}`;
            sessionMap.set(key, session);
          }

          const sessions = Array.from(sessionMap.values())
            .sort((a, b) => a.start.localeCompare(b.start));

          chargingSessionsStored = sessions.length;

          await env.LEAPMOTOR_STATUS.put(
            "charging-history",
            JSON.stringify({
              updatedAt: new Date().toISOString(),
              sessions,
            })
          );
        }

        return json({
          status: "ok",
          message: "Vehicle data saved",
          chargingSessionsReceived,
          chargingSessionsStored,
        }, request);
      } catch {
        return json({ error: "Invalid request" }, request, 400);
      }
    }

    // LEAPMOTOR: Return stored charging history
    if (
      url.pathname === "/api/leapmotor/charging-history" &&
      request.method === "GET"
    ) {
      const stored = await env.LEAPMOTOR_STATUS.get("charging-history");

      if (!stored) {
        return json({
          status: "waiting",
          sessions: [],
          message: "No charging history received yet",
        }, request);
      }

      const parsed = JSON.parse(stored);

      const homeLat = Number(env.HOME_LAT);
      const homeLon = Number(env.HOME_LON);

      const hasHomeLocation =
        env.HOME_LAT &&
        env.HOME_LON &&
        Number.isFinite(homeLat) &&
        Number.isFinite(homeLon);

      const toRadians = (value) => value * Math.PI / 180;

      const sessions = (
        Array.isArray(parsed.sessions) ? parsed.sessions : []
      ).map((session) => {
        let location = "unknown";

        const hasCoordinates =
          session.latitude !== null &&
          session.latitude !== undefined &&
          session.latitude !== "" &&
          session.longitude !== null &&
          session.longitude !== undefined &&
          session.longitude !== "";

        const lat = Number(session.latitude);
        const lon = Number(session.longitude);

        if (
          hasHomeLocation &&
          hasCoordinates &&
          Number.isFinite(lat) &&
          Number.isFinite(lon)
        ) {
          const dLat = toRadians(lat - homeLat);
          const dLon = toRadians(lon - homeLon);

          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRadians(homeLat)) *
            Math.cos(toRadians(lat)) *
            Math.sin(dLon / 2) ** 2;

          const distance =
            6371000 * 2 * Math.atan2(
              Math.sqrt(a),
              Math.sqrt(1 - a)
            );

          location = distance <= 200 ? "home" : "public";
        }

        return {
          ...session,
          location,
        };
      });

      return json({
        ...parsed,
        sessions,
      }, request);
    }

    // LEAPMOTOR: Return latest vehicle data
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

    // LEAPMOTOR: Existing mTLS connection test
    if (
      url.pathname === "/api/leapmotor/connection-test" &&
      request.method === "GET"
    ) {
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
