
import { useEffect, useState } from 'react';
import {
  Car,
  BatteryCharging,
  Gauge,
  RefreshCw,
  Home,
  Zap,
  MapPin,
} from 'lucide-react';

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

type ChargingSession = {
  start: string;
  end: string;
  energyKwh: number;
  chargeType: string;
  location: 'home' | 'public' | 'unknown';
};

type ChargingHistory = {
  updatedAt: string;
  sessions: ChargingSession[];
};

const API_URL =
  'https://family-dashboard.ulrikh87.workers.dev/api/leapmotor/status';

const HISTORY_URL =
  'https://family-dashboard.ulrikh87.workers.dev/api/leapmotor/charging-history';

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

function formatSessionDate(value: string) {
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
  const [history, setHistory] = useState<ChargingHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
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

  async function fetchChargingHistory() {
    const response = await fetch(HISTORY_URL, {
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Ladehistorikken kunne ikke hentes');
    }

    return await response.json() as ChargingHistory;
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

  async function loadChargingHistory() {
    try {
      const result = await fetchChargingHistory();
      setHistory(result);
      setHistoryError('');
    } catch {
      setHistoryError('Ladehistorikken kunne ikke hentes.');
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
          await loadChargingHistory();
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
    loadChargingHistory();

    const timer = window.setInterval(() => {
      loadData();
      loadChargingHistory();
    }, 5 * 60 * 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, '0')}`;

  const monthlySessions = (history?.sessions ?? []).filter(
    session => session.start.startsWith(currentMonth)
  );

  const homeKwh = monthlySessions
    .filter(session => session.location === 'home')
    .reduce((sum, session) => sum + session.energyKwh, 0);

  const publicKwh = monthlySessions
    .filter(session => session.location === 'public')
    .reduce((sum, session) => sum + session.energyKwh, 0);

  const totalKwh = homeKwh + publicKwh;

  const recentSessions = [...(history?.sessions ?? [])]
    .sort((a, b) => b.start.localeCompare(a.start))
    .slice(0, 5);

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

          <div className="leapmotor-charging">
            <strong>
              Opladning i {now.toLocaleDateString('da-DK', {
                month: 'long',
              })}
            </strong>

            {historyError && <p>{historyError}</p>}

            {!history && !historyError && (
              <p>Henter ladehistorik…</p>
            )}

            {history && (
              <>
                <div className="leapmotor-charging-total">
                  <strong>{formatNumber(totalKwh)} kWh</strong>
                  <small>{monthlySessions.length} opladninger</small>
                </div>

                <div className="leapmotor-charging-split">
                  <div>
                    <span>
                      <Home size={14} />
                      Hjemme
                    </span>
                    <b>{formatNumber(homeKwh)} kWh</b>
                  </div>

                  <div>
                    <span>
                      <Zap size={14} />
                      Offentligt
                    </span>
                    <b>{formatNumber(publicKwh)} kWh</b>
                  </div>
                </div>

                <div className="leapmotor-charging-bar">
                  <i
                    style={{
                      width: totalKwh > 0
                        ? `${(homeKwh / totalKwh) * 100}%`
                        : '0%',
                    }}
                  />
                </div>

                <div className="leapmotor-sessions-heading">
                  Seneste opladninger
                </div>

                {recentSessions.length === 0 && (
                  <p>Ingen opladninger registreret endnu.</p>
                )}

                {recentSessions.map((session, index) => (
                  <div
                    className="leapmotor-session"
                    key={`${session.start}-${index}`}
                  >
                    <div className="leapmotor-session-info">
                      <strong>{formatSessionDate(session.start)}</strong>
                      <small>
                        {session.location === 'home' && (
                          <>
                            <Home size={11} /> Hjemme
                          </>
                        )}
                        {session.location === 'public' && (
                          <>
                            <MapPin size={11} /> Offentligt
                          </>
                        )}
                        {session.location === 'unknown' && 'Ukendt placering'}
                        {' · '}
                        {session.chargeType === 'QUICK'
                          ? 'Hurtigladning'
                          : 'Normalladning'}
                      </small>
                    </div>

                    <b>{formatNumber(session.energyKwh)} kWh</b>
                  </div>
                ))}
              </>
            )}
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
