import { useEffect, useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';

type Event = {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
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
  const [now, setNow] = useState(new Date());

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  // Opdater tidspunktet hvert minut.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);

    return () => window.clearInterval(timer);
  }, []);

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
      const today = new Date();
      const from = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
      );

      const until = new Date(from);
      until.setDate(until.getDate() + 7);

      const results = await Promise.all(
        calendars.map(async (calendar) => {
          const params = new URLSearchParams({
            timeMin: from.toISOString(),
            timeMax: until.toISOString(),
            singleEvents: 'true',
            orderBy: 'startTime',
            maxResults: '50',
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
              // Behold den oprindelige fejltekst.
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

  // Filtrér aftaler, som er afsluttet.
  function isUpcoming(event: Event) {
    const start = event.start?.dateTime
      ? new Date(event.start.dateTime)
      : event.start?.date
        ? new Date(`${event.start.date}T00:00:00`)
        : null;

    if (!start) return false;

    const end = event.end?.dateTime
      ? new Date(event.end.dateTime)
      : event.end?.date
        ? new Date(`${event.end.date}T00:00:00`)
        : start;

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const limit = new Date(today);
    limit.setDate(limit.getDate() + 7);

    return end > now && start < limit;
  }

  const visibleEvents = events.filter(isUpcoming);
  function getEventDate(event: Event) {
  const value = event.start?.dateTime ?? event.start?.date;
  if (!value) return null;

  return event.start?.dateTime
    ? new Date(value)
    : new Date(`${value}T00:00:00`);
}

const groupedEvents = visibleEvents.reduce<Record<string, Event[]>>(
  (groups, event) => {
    const date = getEventDate(event);
    if (!date) return groups;

    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    (groups[key] ??= []).push(event);
    return groups;
  },
  {}
);

function isoWeek(date: Date) {
  const value = new Date(Date.UTC(
    date.getFullYear(), date.getMonth(), date.getDate()
  ));

  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));

  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));

  return Math.ceil(
    (((value.getTime() - yearStart.getTime()) / 86400000) + 1) / 7
  );
}

  function formatDate(event: Event) {
    const value = event.start?.dateTime ?? event.start?.date;

    if (!value) return '';

    const date = event.start?.dateTime
      ? new Date(value)
      : new Date(`${value}T00:00:00`);

    const day = date.toLocaleDateString('da-DK', {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
    });

    if (!event.start?.dateTime) return day;

    const time = date.toLocaleTimeString('da-DK', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return `${day} · ${time}`;
  }

  function isToday(event: Event) {
    const value = event.start?.dateTime ?? event.start?.date;
    if (!value) return false;

    const date = new Date(
      event.start?.dateTime ? value : `${value}T00:00:00`
    );

    return date.toDateString() === now.toDateString();
  }

  return (
    <article className="card">
<div className="calendar-heading">
  <h3>
    <CalendarDays />
    Kalender
  </h3>

  <button
    className="calendar-refresh"
    onClick={signIn}
    disabled={!ready || loading}
    aria-label="Opdater kalender"
    title="Opdater kalender"
  >
    <RefreshCw size={15} className={loading ? 'spinning' : ''} />
  </button>
</div>

{Object.entries(groupedEvents).map(([dayKey, dayEvents]) => {
  const day = getEventDate(dayEvents[0]);
  if (!day) return null;

  const today = day.toDateString() === now.toDateString();

  return (
    <section
      className={`calendar-day ${today ? 'calendar-day-today' : ''}`}
      key={dayKey}
    >
      <div className="calendar-day-heading">
        <strong>
          {day.toLocaleDateString('da-DK', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </strong>
        <span>UGE {isoWeek(day)}</span>
      </div>

      {dayEvents.map((event) => (
        <div
          className={`event ${today ? '' : 'event-future'}`}
          key={`${event.calendarName}-${event.id}`}
        >
          <b>
            {event.start?.dateTime
              ? new Date(event.start.dateTime).toLocaleTimeString(
                  'da-DK',
                  { hour: '2-digit', minute: '2-digit' }
                )
              : 'Hele dagen'}
          </b>
          <span>
            {event.htmlLink ? (
              <a href={event.htmlLink} target="_blank" rel="noreferrer">
                {event.summary || 'Uden titel'}
              </a>
            ) : (
              event.summary || 'Uden titel'
            )}
          </span>
        </div>
      ))}
    </section>
  );
})}
          </span>
        </div>
      ))}

      {!visibleEvents.length && !loading && (
        <p>Ingen kommende aftaler.</p>
      )}

      {loading && <p>Henter kalender…</p>}

      {error && <p role="alert">{error}</p>}
    </article>
  );
}
