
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

export default function LeapmotorCard() {
  const [data, setData] = useState<LeapmotorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      try {
        const response = await fetch(API_URL, {
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error('Bilens data kunne ikke hentes');
        }

        const result: LeapmotorData = await response.json();

        if (active) {
          setData(result);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();

    const timer = window.setInterval(
      loadData,
      5 * 60 * 1000
    );

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <article className="card">
      <div className="leapmotor-heading">
        <h3>
          <Car />
          Leapmotor B10
        </h3>

        <button
          className="leapmotor-refresh"
          onClick={() => window.location.reload()}
          title="Opdater dashboard"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {loading && !data && (
        <p>Henter bildata…</p>
      )}

      {error && !data && (
        <p>Bildata er midlertidigt utilgængelige.</p>
      )}

      {data && (
        <>
          <div className="leapmotor-battery">
            <div>
              <strong>{data.soc}%</strong>
              <small>Batteri</small>
            </div>

            <div className="leapmotor-range">
              <strong>{formatNumber(data.range)} km</strong>
              <small>Rækkevidde</small>
            </div>
          </div>

          <div className="leapmotor-progress">
            <i style={{ width: `${Math.min(100, Math.max(0, data.soc))}%` }} />
          </div>

          <div className="spread leapmotor-status">
            <span>
              <BatteryCharging size={14} />
              {data.isCharging ? 'Lader' : 'Lader ikke'}
            </span>
            <span>
              <Gauge size={14} />
              {formatNumber(data.odometer)} km
            </span>
          </div>

          <div className="leapmotor-tires">
            <div className="leapmotor-tire-heading">
              <strong>Dæktryk</strong>
              <small>bar</small>
            </div>

            <div className="leapmotor-tire-grid">
              <span>Venstre for</span>
              <b>{data.tires.frontLeftBar.toFixed(2)}</b>

              <span>Højre for</span>
              <b>{data.tires.frontRightBar.toFixed(2)}</b>

              <span>Venstre bag</span>
              <b>{data.tires.rearLeftBar.toFixed(2)}</b>

              <span>Højre bag</span>
              <b>{data.tires.rearRightBar.toFixed(2)}</b>
            </div>
          </div>

          <div className="leapmotor-updated">
            Senest opdateret {formatUpdatedAt(data.updatedAt)}
          </div>
        </>
      )}

      {error && data && (
        <small>Kunne ikke hente nyeste data. Viser seneste gemte måling.</small>
      )}
    </article>
  );
}
