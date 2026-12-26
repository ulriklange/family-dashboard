import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';

type Event = {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  htmlLink?: string;
  calendarName: string;
};

const calendars = [
  {
    id: 'lcpjk4r00kfitn72tmo3ovn95o@group.calendar.google.com',
    name: 'Ulle og Mille',
  },
  {
    id: '6ff01e72cef1ff98035da7554a4b997658c668a77a88b1fb1671f529bed3e284@group.calendar.google.com',
    name: 'Hjælp til Alvin og Livia',
  },
];

export default function GoogleCalendarCard() {
  const [ready, setReady] = useState(false);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    const src = 'https://accounts.google.com/gsi/client';

    if ((window as any).google?.accounts?.oauth2) {
      setReady(true);
      return;
    }

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${src}"]`
    );

    if (!script) {
      script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.onload = () => setReady(true);
    script.onerror = () =>
      setError('Google-login kunne ikke indlæses.');
  }, []);

  async function loadEvents(token: string) {
    setLoading(true);
    setError('');

    try {
      const now = new Date();
      const until = new Date();
      until.setDate(until.getDate() + 14);

      const results = await Promise.all(
        calendars.map(async (calendar) => {
          const params = new URLSearchParams({
            timeMin: now.toISOString(),
            timeMax: until.toISOString(),
            singleEvents: 'true',
            orderBy: 'startTime',
            maxResults: '30',
          });

          const response = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.id)}/events?${params}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

if (!response.ok) {
  const errorBody = await response.text();
  let detail = errorBody;

  try {
    const parsed = JSON.parse(errorBody);
    detail = parsed.error?.message ?? errorBody;
  } catch {
    // Behold den oprindelige fejltekst
  }

  throw new Error(
    `${calendar.name}: Google API ${response.status} – ${detail}`
  );
}

          const data = await response.json();

          return (data.items ?? []).map((event: any) => ({
            ...event,
            calendarName: calendar.name,
          }));
        })
      );

      setEvents(
        results.flat().sort((a, b) => {
          const startA = a.start?.dateTime ?? a.start?.date ?? '';
          const startB = b.start?.dateTime ?? b.start?.date ?? '';
          return startA.localeCompare(startB);
        })
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Der opstod en kalenderfejl.'
      );
    } finally {
      setLoading(false);
    }
  }

  function signIn() {
    if (!clientId) {
      setError('Google Client ID mangler. Kontrollér GitHub-variablen.');
      return;
    }

    const google = (window as any).google;

    if (!google?.accounts?.oauth2) {
      setError('Google-login er ikke klar endnu.');
      return;
    }

    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/calendar.readonly',
      callback: (response: any) => {
        if (response.error || !response.access_token) {
          setError('Google-login blev ikke gennemført.');
          return;
        }

        void loadEvents(response.access_token);
      },
    });

    client.requestAccessToken();
  }

  function formatDate(event: Event) {
    const value = event.start?.dateTime ?? event.start?.date;

    if (!value) return '';

    const date = event.start?.dateTime
      ? new Date(value)
      : new Date(`${value}T00:00:00`);

    return event.start?.dateTime
      ? date.toLocaleString('da-DK', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : date.toLocaleDateString('da-DK', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        });
  }

  return (
    <article className="card">
      <h3>
        <CalendarDays />
        Kalender
      </h3>

      {events.map((event) => (
        <div className="event" key={`${event.calendarName}-${event.id}`}>
          <b>{formatDate(event)}</b>
          <span>
            {event.htmlLink ? (
              <a href={event.htmlLink} target="_blank" rel="noreferrer">
                {event.summary || 'Uden titel'}
              </a>
            ) : (
              event.summary || 'Uden titel'
            )}
            <small style={{ display: 'block', opacity: 0.7 }}>
              {event.calendarName}
            </small>
          </span>
        </div>
      ))}

      {!events.length && !loading && (
        <p>Log ind for at hente familiens aftaler.</p>
      )}

      {loading && <p>Henter kalender…</p>}

      {error && <p role="alert">{error}</p>}

      <button
        className="secondary"
        onClick={signIn}
        disabled={!ready || loading}
      >
        {loading
          ? 'Henter kalender…'
          : events.length
            ? 'Opdater kalender'
            : 'Log ind med Google'}
      </button>

      {events.length > 0 && (
        <small style={{ display: 'block', marginTop: 10 }}>
          Næste 14 dage · {events.length} aftaler
        </small>
      )}
    </article>
  );
}
