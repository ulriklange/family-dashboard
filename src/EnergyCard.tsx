
import { useEffect, useState } from 'react';
import { Zap, RefreshCw, TrendingUp, Wallet } from 'lucide-react';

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
  daily: { date: string; kwh: number }[];
  hours: EnergyHour[];
  updatedAt: string;
};

type PriceHour = {
  hour: string;
  spotOrePerKwh: number;
  totalOrePerKwh: number;
  totalDkkPerKwh: number;
};

type PriceData = {
  connected: boolean;
  priceArea: string;
  prices: PriceHour[];
  updatedAt: string;
};

type ChargingSession = {
  start: string;
  end: string;
  energyKwh: number;
  location: 'home' | 'public' | 'unknown';
};

type ChargingData = {
  sessions: ChargingSession[];
};

const BASE_URL =
  'https://family-dashboard.ulrikh87.workers.dev';

const CONSUMPTION_URL = `${BASE_URL}/api/eloverblik/consumption`;
const PRICES_URL = `${BASE_URL}/api/electricity/prices`;
const CHARGING_URL = `${BASE_URL}/api/leapmotor/charging-history`;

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

function getYesterday(date: string) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() - 1);

  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0'),
  ].join('-');
}

function getHourKey(date: string, hour: string) {
  return `${date}T${hour.slice(0, 2)}`;
}

export default function EnergyCard() {
  const [data, setData] = useState<EnergyData | null>(null);
  const [prices, setPrices] = useState<PriceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [priceError, setPriceError] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [chargingData, setChargingData] = useState<ChargingData | null>(null);
  const [includeCar, setIncludeCar] = useState(() => {
  const saved = localStorage.getItem('energy-include-car');
  return saved === null ? true : saved === 'true';
});

  useEffect(() => {
  localStorage.setItem('energy-include-car', String(includeCar));
  }, [includeCar]);

  async function loadData() {
    setRefreshing(true);

const results = await Promise.allSettled([
  fetch(CONSUMPTION_URL, { cache: 'no-store' }),
  fetch(PRICES_URL, { cache: 'no-store' }),
  fetch(CHARGING_URL, { cache: 'no-store' }),
]);

    try {
      const consumptionResult = results[0];

      if (consumptionResult.status === 'fulfilled') {
        const response = consumptionResult.value;

        if (!response.ok) {
          throw new Error('Elforbruget kunne ikke hentes');
        }

        const result = await response.json() as EnergyData;

        if (!result.connected) {
          throw new Error('Forbindelsen til ElOverblik fejlede');
        }

        setData(result);
        setError('');
      } else {
        throw consumptionResult.reason;
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ukendt fejl ved hentning af elforbrug'
      );
    }

    try {
      const priceResult = results[1];

      if (priceResult.status === 'fulfilled') {
        const response = priceResult.value;

        if (!response.ok) {
          throw new Error('Elpriserne kunne ikke hentes');
        }

        const result = await response.json() as PriceData;

        if (!result.connected) {
          throw new Error('Forbindelsen til elpriser fejlede');
        }

        setPrices(result);
        setPriceError('');
      } else {
        throw priceResult.reason;
      }
    } catch (err) {
      setPriceError(
        err instanceof Error
          ? err.message
          : 'Ukendt fejl ved hentning af elpriser'
      );
    }

    try {
  const chargingResult = results[2];

  if (chargingResult.status === 'fulfilled') {
    const response = chargingResult.value;

    if (!response.ok) {
      throw new Error('Ladehistorikken kunne ikke hentes');
    }

    const result = await response.json() as ChargingData;
    setChargingData(result);
  }
} catch (err) {
  console.error('Fejl ved hentning af ladehistorik:', err);
}

    setUpdatedAt(new Date().toISOString());
    setLoading(false);
    setRefreshing(false);
  }

  useEffect(() => {
    void loadData();

    const timer = window.setInterval(() => {
      void loadData();
    }, 30 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  const today = getDanishDate();

  // Seneste dato med faktiske timedata.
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
      : latestDate === getYesterday(today)
        ? 'I går'
        : formatDate(latestDate)
    : 'Ingen data';

  const maxKwh = Math.max(
    0.1,
    ...latestHours.map(hour => hour.kwh)
  );

  // Prisopslag pr. dansk dato og time.
  const priceMap = new Map(
    (prices?.prices ?? []).map(price => [
      price.hour,
      price,
    ])
  );

  // Beregn faktisk pris for de timer, hvor der findes både
  // målerdata og en offentliggjort timepris.
  let monthCost = 0;
  let pricedKwh = 0;
  let pricedHours = 0;

  for (const hour of data?.hours ?? []) {
    const key = getHourKey(hour.date, hour.hour);
    const price = priceMap.get(key);

    if (!price) continue;

    monthCost += hour.kwh * price.totalDkkPerKwh;
    pricedKwh += hour.kwh;
    pricedHours++;
  }

  const todayPrices = (prices?.prices ?? [])
    .filter(price => price.hour.startsWith(today))
    .sort((a, b) => a.hour.localeCompare(b.hour));

  const tomorrow = getYesterday(
    getYesterday(today)
  );

  const tomorrowDate = new Date(`${today}T12:00:00`);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);

  const tomorrowKey = [
    tomorrowDate.getFullYear(),
    String(tomorrowDate.getMonth() + 1).padStart(2, '0'),
    String(tomorrowDate.getDate()).padStart(2, '0'),
  ].join('-');

  const tomorrowPrices = (prices?.prices ?? [])
    .filter(price => price.hour.startsWith(tomorrowKey))
    .sort((a, b) => a.hour.localeCompare(b.hour));

  const visiblePrices = todayPrices.length > 0
    ? todayPrices
    : [];

  const maxPrice = Math.max(
    0.1,
    ...visiblePrices.map(price => price.totalOrePerKwh)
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
          disabled={refreshing}
          title="Opdater elforbrug og elpriser"
          aria-label="Opdater elforbrug og elpriser"
        >
          <RefreshCw
            size={14}
            className={refreshing ? 'spinning' : ''}
          />
        </button>
      </div>

      {loading && !data && <p>Henter eldata…</p>}

      {error && !data && <p>{error}</p>}

      {data && (
        <>
          <div className="energy-car-toggle">
  <button
    className={includeCar ? 'active' : ''}
    onClick={() => setIncludeCar(true)}
  >
    Med bil
  </button>

  <button
    className={!includeCar ? 'active' : ''}
    onClick={() => setIncludeCar(false)}
  >
    Uden bil
  </button>
</div>
          <div className="energy-summary">
            <div>
              <strong>{formatNumber(data.totalKwh)} kWh</strong>
              <small>Elmåler · denne måned</small>
            </div>

            <div>
              <strong>{formatNumber(latestKwh)} kWh</strong>
              <small>Seneste døgn · {latestDateLabel}</small>
            </div>
          </div>

          <div className="energy-cost">
            <div className="energy-cost-heading">
              <span>
                <Wallet size={14} />
                Beregnet elpris
              </span>
              <small>Inkl. moms</small>
            </div>

            <strong>{formatNumber(monthCost, 2)} kr.</strong>

            <small>
              {formatNumber(pricedKwh)} kWh prissat · {pricedHours} timer
            </small>

            <small>
              Kun timer med både målerdata og offentliggjort pris.
            </small>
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

      <div className="energy-prices">
        <div className="energy-chart-heading">
          <span>
            <Zap size={13} />
            Elpris · i dag
          </span>
          <small>DK1 · øre/kWh</small>
        </div>

        {visiblePrices.length > 0 ? (
          <div className="energy-price-chart">
            {visiblePrices.map(price => {
              const hourLabel = price.hour.slice(11, 13);
              const height = Math.max(
                3,
                (price.totalOrePerKwh / maxPrice) * 100
              );

              return (
                <div
                  className="energy-price-hour"
                  key={price.hour}
                  title={`${hourLabel}:00 – ${formatNumber(price.totalOrePerKwh, 1)} øre/kWh`}
                >
                  <div className="energy-price-bar">
                    <i
                      style={{
                        height: `${height}%`,
                        opacity: price.totalOrePerKwh < 0 ? 0.45 : 1,
                      }}
                    />
                  </div>

                  {Number(hourLabel) % 3 === 0 && (
                    <small>{hourLabel}</small>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p>Ingen priser for i dag endnu.</p>
        )}

        {tomorrowPrices.length > 0 && (
          <>
            <div className="energy-chart-heading energy-tomorrow-heading">
              <span>
                Elpris · i morgen
              </span>
              <small>{tomorrowPrices.length} timer</small>
            </div>

            <div className="energy-price-chart">
              {tomorrowPrices.map(price => {
                const hourLabel = price.hour.slice(11, 13);
                const tomorrowMax = Math.max(
                  0.1,
                  ...tomorrowPrices.map(item => item.totalOrePerKwh)
                );
                const height = Math.max(
                  3,
                  (price.totalOrePerKwh / tomorrowMax) * 100
                );

                return (
                  <div
                    className="energy-price-hour"
                    key={price.hour}
                    title={`${hourLabel}:00 – ${formatNumber(price.totalOrePerKwh, 1)} øre/kWh`}
                  >
                    <div className="energy-price-bar">
                      <i style={{ height: `${height}%` }} />
                    </div>

                    {Number(hourLabel) % 3 === 0 && (
                      <small>{hourLabel}</small>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {priceError && (
          <small className="energy-error">
            {priceError} Viser eventuelt senest hentede priser.
          </small>
        )}
      </div>

      {error && data && (
        <small className="energy-error">
          {error} Viser senest hentede forbrugsdata.
        </small>
      )}

      {updatedAt && (
        <small className="energy-fetch-time">
          Hentet {formatUpdatedAt(updatedAt)}
        </small>
      )}
    </article>
  );
}
