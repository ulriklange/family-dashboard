
import { useEffect, useState } from 'react';
import { Car, BatteryCharging, Gauge, RefreshCw } from 'lucide-react';

type LeapmotorData = {
  updatedAt: string;
  soc: number;
  range: number;
  chargeState: number;
  isCharging: boolean;
  odometer: number;
  tires: {
    frontLeftBar: number;
    frontRightBar: number;
    rearLeftBar: number;
    rearRightBar: number;
  };
};

const API_URL =
  'https://family-dashboard.ulrikh87.workers.dev/api/leapmotor/status';

const REFRESH_URL =
  'https://family-dashboard.ulrikh87.workers.dev/api/leapmotor/refresh';

const CAR_IMAGE =
  'https://leapmotor.dk/wp-content/uploads/2025/10/starry-night-blue_16x9.png';

function formatNumber(value: number) {
  return new Intl.NumberFormat('da-DK').format(value);
}

function formatUpdatedAt(value: string) {
  return new Date(value).toLocaleString('da-DK', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function delay(ms: number) {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

export default function LeapmotorCard() {
  const [data, setData] = useState<LeapmotorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [refreshMessage, setRefreshMessage] = useState('');

  async function fetchVehicleData() {
    const response = await fetch(API_URL, {
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Bildata kunne ikke hentes');
    }

    return await response.json() as LeapmotorData;
  }

  async function loadData() {
    try {
      const result = await fetchVehicleData();
      setData(result);
      setError('');
    } catch {
      setError('Kunne ikke hente bildata.');
    } finally {
      setLoading(false);
    }
  }

  async function refreshData() {
    if (refreshing) return;

    setRefreshing(true);
    setError('');
    setRefreshMessage('Starter synkronisering…');

    const previousUpdatedAt = data?.updatedAt;

    try {
      const response = await fetch(REFRESH_URL, {
        method: 'POST',
        cache: 'no-store',
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error(
            'En synkronisering er allerede startet. Vent lidt og prøv igen.'
          );
        }

        throw new Error(
          [
            result.error || 'Kunne ikke starte synkroniseringen.',
            result.httpStatus ? `HTTP ${result.httpStatus}` : '',
            result.details || '',
          ].filter(Boolean).join(' – ')
        );
      }

      setRefreshMessage('Henter nye bildata fra Leapmotor…');

      // Vent på at GitHub Actions gemmer en ny måling.
      for (let attempt = 0; attempt < 60; attempt++) {
        await delay(5000);

        const latest = await fetchVehicleData();

        if (
          !previousUpdatedAt ||
          new Date(latest.updatedAt).getTime() >
            new Date(previousUpdatedAt).getTime()
        ) {
          setData(latest);
          setError('');
          setRefreshMessage('Bildata er opdateret.');
          return;
        }
      }

      throw new Error(
        'Synkroniseringen tager længere tid end forventet. Prøv at opdatere igen om lidt.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Synkroniseringen fejlede.'
      );
      setRefreshMessage('');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData();

    const timer = window.setInterval(() => {
      loadData();
    }, 5 * 60 * 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return (
    <article className="card leapmotor-card">
      <div className="leapmotor-heading">
        <h3>
          <Car />
          Leapmotor B10
        </h3>

        <button
          className="leapmotor-refresh"
          onClick={() => void refreshData()}
          disabled={refreshing || loading}
          title="Hent nye bildata"
          aria-label="Hent nye bildata"
        >
          <RefreshCw
            size={14}
            className={refreshing ? 'spinning' : ''}
          />
        </button>
      </div>

      <img
        className="leapmotor-image"
        src={CAR_IMAGE}
        alt="Leapmotor B10 i Starry Night Blue"
      />

      {loading && !data && <p>Henter bildata…</p>}

      {error && !data && <p>{error}</p>}

      {data && (
        <>
          <div className="leapmotor-battery">
            <div>
              <strong>{data.soc}%</strong>
              <small>Batteri</small>
            </div>

            <div>
              <strong>{formatNumber(data.range)} km</strong>
              <small>Rækkevidde</small>
            </div>
          </div>

          <div className="leapmotor-progress">
            <i
              style={{
                width: `${Math.min(100, Math.max(0, data.soc))}%`,
              }}
            />
          </div>

          <div className="leapmotor-status">
            <span>
              <BatteryCharging size={15} />
              {data.isCharging ? 'Lader' : 'Lader ikke'}
            </span>

            <span>
              <Gauge size={15} />
              {formatNumber(data.odometer)} km
            </span>
          </div>

          <div className="leapmotor-tires">
            <strong>Dæktryk</strong>

            <div className="leapmotor-tire-grid">
              <div>
                <small>Venstre for</small>
                <b>{data.tires.frontLeftBar.toFixed(2)} bar</b>
              </div>

              <div>
                <small>Højre for</small>
                <b>{data.tires.frontRightBar.toFixed(2)} bar</b>
              </div>

              <div>
                <small>Venstre bag</small>
                <b>{data.tires.rearLeftBar.toFixed(2)} bar</b>
              </div>

              <div>
                <small>Højre bag</small>
                <b>{data.tires.rearRightBar.toFixed(2)} bar</b>
              </div>
            </div>
          </div>

          <div className="leapmotor-updated">
            Senest opdateret {formatUpdatedAt(data.updatedAt)}
          </div>
        </>
      )}

      {refreshMessage && (
        <small>{refreshMessage}</small>
      )}

      {error && data && (
        <small>{error} Viser seneste gemte måling.</small>
      )}
    </article>
  );
}
