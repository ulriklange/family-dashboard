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

const API_BASE =
  'https://family-dashboard.ulrikh87.workers.dev';

export default function GoogleCalendarCard() {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);

    return () => window.clearInterval(timer);
  }, []);

  async function loadEvents() {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/google/events`, {
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok || !data.connected) {
        setConnected(false);
        setEvents([]);
        throw new Error(
          data.error || 'Google Kalender er ikke forbundet.'
        );
      }

      setConnected(true);
      setEvents(data.events || []);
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

  async function checkConnection() {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/google/status`, {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error('Kunne ikke kontrollere Google-forbindelsen.');
      }

      const data = await response.json();

      if (data.connected) {
        setConnected(true);
        await loadEvents();
      } else {
        setConnected(false);
        setEvents([]);
        setLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Kunne ikke kontrollere Google-forbindelsen.'
      );
      setLoading(false);
    }
  }

  function signIn() {
    window.location.href = `${API_BASE}/api/google/login`;
  }

  useEffect(() => {
    void checkConnection();

    const params = new URLSearchParams(window.location.search);

    if (params.get('google') === 'connected') {
      window.history.replaceState(
        {},
        '',
        window.location.pathname
      );
    }
  }, []);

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

    const today = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const limit = new Date(today);
    limit.setDate(limit.getDate() + 4);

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

      const key = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

      (groups[key] ??= []).push(event);
      return groups;
    },
    {}
  );

  function isoWeek(date: Date) {
    const value = new Date(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
    );

    value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));

    const yearStart = new Date(
      Date.UTC(value.getUTCFullYear(), 0, 1)
    );

    return Math.ceil(
      (((value.getTime() - yearStart.getTime()) / 86400000) + 1) / 7
    );
  }

  // Sortér dagene kronologisk
  const dayEntries = Object.entries(groupedEvents).sort(
    ([a], [b]) => a.localeCompare(b)
  );

  return (
    <article className="card">
      <div className="calendar-heading">
        <h3>
          <CalendarDays />
          Kalender
        </h3>

        <button
          className="calendar-refresh"
          onClick={connected ? loadEvents : signIn}
          disabled={loading}
          aria-label={connected ? 'Opdater kalender' : 'Forbind Google Kalender'}
          title={connected ? 'Opdater kalender' : 'Forbind Google Kalender'}
        >
          <RefreshCw
            size={15}
            className={loading ? 'spinning' : ''}
          />
        </button>
      </div>

      {!connected && !loading && (
        <div>
          <p>Google Kalender er ikke forbundet.</p>
          <button onClick={signIn}>
            Forbind Google Kalender
          </button>
        </div>
      )}

      {dayEntries.map(([dayKey, dayEvents], index) => {
        const day = getEventDate(dayEvents[0]);
        if (!day) return null;

        const today = day.toDateString() === now.toDateString();

        // Find den foregående viste dag
        const previousDay =
          index > 0
            ? getEventDate(dayEntries[index - 1][1][0])
            : null;

        // Vis kun ugenummer ved første viste dag i hver uge
                function getWeekKey(date: Date) {
          const monday = new Date(
            date.getFullYear(),
            date.getMonth(),
            date.getDate()
          );

          const weekday = monday.getDay() || 7;
          monday.setDate(monday.getDate() - weekday + 1);

          return `${monday.getFullYear()}-${monday.getMonth()}-${monday.getDate()}`;
        }

        const showWeekNumber =
          !previousDay || getWeekKey(previousDay) !== getWeekKey(day);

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

              {showWeekNumber && (
                <span>UGE {isoWeek(day)}</span>
              )}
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
                    <a
                      href={event.htmlLink}
                      target="_blank"
                      rel="noreferrer"
                    >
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

      {connected && !visibleEvents.length && !loading && (
        <p>Ingen kommende aftaler.</p>
      )}

      {loading && <p>Henter kalender…</p>}

      {error && <p role="alert">{error}</p>}
    </article>
  );
}
