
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

export default function LeapmotorCard() {
  const [data, setData] = useState<LeapmotorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  async function loadData() {
    setLoading(true);

    try {
      const response = await fetch(API_URL, {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error('Bilens data kunne ikke hentes');
      }

      const result: LeapmotorData = await response.json();

      setData(result);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();

    const timer = window.setInterval(() => {
      void loadData();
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
          onClick={() => void loadData()}
          disabled={loading}
          title="Opdater bildata"
          aria-label="Opdater bildata"
        >
          <RefreshCw
            size={14}
            className={loading ? 'spinning' : ''}
          />
        </button>
      </div>

      <img
        className="leapmotor-image"
        src={CAR_IMAGE}
        alt="Leapmotor B10 i Starry Night Blue"
      />

      {loading && !data && <p>Henter bildata…</p>}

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

      {error && data && (
        <small>
          Kunne ikke hente nyeste data. Viser seneste gemte måling.
        </small>
      )}
    </article>
  );
}
