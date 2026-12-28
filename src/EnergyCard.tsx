
import { useEffect, useState } from 'react';
import { Zap, RefreshCw, TrendingUp } from 'lucide-react';

type EnergyHour = {
  timestamp: string;
  date: string;
  hour: string;
  kwh: number;
};

type EnergyData = {
  connected: boolean;
  meterCity?: string;
  dateFrom: string;
  dateTo: string;
  availableThrough: string | null;
  totalKwh: number;
  hourCount: number;
  daily: {
    date: string;
    kwh: number;
  }[];
  hours: EnergyHour[];
  updatedAt: string;
};

const API_URL =
  'https://family-dashboard.ulrikh87.workers.dev/api/eloverblik/consumption';

function formatNumber(value: number, decimals = 1) {
  return new Intl.NumberFormat('da-DK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function getDanishDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function formatDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
  });
}

function formatUpdatedAt(value: string | null) {
  if (!value) return 'Afventer målerdata';

  return new Date(value).toLocaleString('da-DK', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function EnergyCard() {
  const [data, setData] = useState<EnergyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');

  async function loadData() {
    try {
      const response = await fetch(API_URL, {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error('Elforbruget kunne ikke hentes');
      }

      const result = await response.json() as EnergyData;

      if (!result.connected) {
        throw new Error('Forbindelsen til ElOverblik fejlede');
      }

      setData(result);
      setUpdatedAt(new Date().toISOString());
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ukendt fejl ved hentning af elforbrug'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();

    const timer = window.setInterval(loadData, 15 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  const today = getDanishDate();

  // Find den seneste dato med faktiske timedata.
  const availableDates = [...new Set(
    (data?.hours ?? []).map(hour => hour.date)
  )].sort();

  const latestDate = availableDates.at(-1) ?? null;

  const latestHours = latestDate
    ? (data?.hours ?? [])
        .filter(hour => hour.date === latestDate)
        .sort((a, b) => a.hour.localeCompare(b.hour))
    : [];

  const latestKwh = latestHours.reduce(
    (sum, hour) => sum + hour.kwh,
    0
  );

  const latestDateLabel = latestDate
    ? latestDate === today
      ? 'I dag'
      : latestDate === new Date(
          new Date(`${today}T12:00:00`).getTime() - 86400000
        ).toLocaleDateString('en-CA')
        ? 'I går'
        : formatDate(latestDate)
    : 'Ingen data';

  const maxKwh = Math.max(
    0.1,
    ...latestHours.map(hour => hour.kwh)
  );

  return (
    <article className="card energy-card">
      <div className="energy-heading">
        <h3>
          <Zap />
          Elforbrug
        </h3>

        <button
          className="energy-refresh"
          onClick={() => void loadData()}
          disabled={loading}
          title="Opdater elforbrug"
          aria-label="Opdater elforbrug"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {loading && !data && <p>Henter elforbrug…</p>}

      {error && !data && <p>{error}</p>}

      {data && (
        <>
          <div className="energy-summary">
            <div>
              <strong>{formatNumber(data.totalKwh)} kWh</strong>
              <small>Forbrug i denne måned</small>
            </div>

            <div>
              <strong>{formatNumber(latestKwh)} kWh</strong>
              <small>Seneste døgn · {latestDateLabel}</small>
            </div>
          </div>

          <div className="energy-chart-heading">
            <span>
              <TrendingUp size={13} />
              Timeforbrug · {latestDateLabel}
            </span>
            <small>{latestHours.length} timer</small>
          </div>

          {latestHours.length > 0 ? (
            <div className="energy-hour-chart">
              {latestHours.map(hour => {
                const height = Math.max(
                  3,
                  (hour.kwh / maxKwh) * 100
                );

                const hourLabel = hour.hour.slice(0, 2);

                return (
                  <div
                    className="energy-hour"
                    key={hour.timestamp}
                    title={`${hourLabel}:00 – ${formatNumber(hour.kwh, 2)} kWh`}
                  >
                    <div className="energy-hour-bar">
                      <i style={{ height: `${height}%` }} />
                    </div>

                    {Number(hourLabel) % 3 === 0 && (
                      <small>{hourLabel}</small>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p>Der er endnu ikke modtaget timedata.</p>
          )}

          <div className="energy-updated">
            Data senest tilgængelig {formatUpdatedAt(data.availableThrough)}
          </div>
        </>
      )}

      {error && data && (
        <small>{error} Viser senest hentede data.</small>
      )}

      {updatedAt && (
        <small className="energy-fetch-time">
          Hentet {formatUpdatedAt(updatedAt)}
        </small>
      )}
    </article>
  );
}
