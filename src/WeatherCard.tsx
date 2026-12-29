
import { useEffect, useState } from 'react';
import { CloudSun, Wind, Thermometer } from 'lucide-react';

type WeatherData = {
  current: {
    temperature_2m: number;
    apparent_temperature: number;
    wind_speed_10m: number;
    weather_code: number;
  };
  daily: {
    temperature_2m_max: number[];
    temperature_2m_min: number[];
  };
};

function weatherDescription(code: number) {
  if (code === 0) return 'Klart';
  if (code <= 2) return 'Delvist skyet';
  if (code === 3) return 'Overskyet';
  if (code <= 48) return 'Tåge';
  if (code <= 57) return 'Diset regn';
  if (code <= 67) return 'Regn';
  if (code <= 77) return 'Sne';
  if (code <= 82) return 'Regnbyger';
  if (code <= 86) return 'Snebyger';
  if (code >= 95) return 'Tordenvejr';
  return 'Skiftende vejr';
}

function weatherIllustration(code: number) {
  if (code === 0) return 'sun';
  if (code <= 2) return 'partly-cloudy';
  if (code <= 48) return 'cloudy';
  if (code <= 67) return 'rain';
  if (code <= 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

export default function WeatherCard() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const loadWeather = async () => {
      try {
        const response = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=56.383&longitude=10.500&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FCopenhagen&forecast_days=1'
        );

        if (!response.ok) throw new Error('Vejrdata kunne ikke hentes');

        const data = await response.json();
        setWeather(data);
        setError(false);
      } catch {
        setError(true);
      }
    };

    loadWeather();
    const timer = window.setInterval(loadWeather, 15 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  return (
    <article className="card">
      <h3>
        <CloudSun />
        Vejret · Ryomgård
      </h3>

      {weather && (
        <div className="weather-layout">
          <div className="weather-main">
            <div
              className={`weather-illustration weather-illustration--${weatherIllustration(weather.current.weather_code)}`}
              role="img"
              aria-label={weatherDescription(weather.current.weather_code)}
            />

            <strong>
              {Math.round(weather.current.temperature_2m)}°
            </strong>

            <span>
              {weatherDescription(weather.current.weather_code)}
            </span>
          </div>

          <div className="weather-side">
            <div className="weather-details">
              <div>
                <Thermometer size={14} />
                <span>
                  Føles som {Math.round(weather.current.apparent_temperature)}°
                </span>
              </div>

              <div>
                <Wind size={14} />
                <span>
                  Vind {Math.round(weather.current.wind_speed_10m)} km/t
                </span>
              </div>
            </div>

            <div className="weather-range">
              <span>
                Laveste {Math.round(weather.daily.temperature_2m_min[0])}°
              </span>
              <span>
                Højeste {Math.round(weather.daily.temperature_2m_max[0])}°
              </span>
            </div>
          </div>
        </div>
      )}

      {!weather && !error && <p>Henter vejret…</p>}
      {error && <p>Vejrdata er midlertidigt utilgængelige.</p>}
    </article>
  );
}
