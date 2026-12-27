import { useEffect, useState, type JSX, type ReactNode } from 'react';
import {
  House,
  Users,
  CheckSquare,
  Sun,
  Cloud,
  Car,
  Music,
  SlidersHorizontal,
  Bell,
  Zap,
  ChevronDown,
} from 'lucide-react';
import GoogleCalendarCard from './GoogleCalendarCard';
import WeatherCard from './WeatherCard';
import LeapmotorCard from './LeapmotorCard';

// =====================================================
// 1. TYPER OG KONSTANTER
// =====================================================

type Phase = 'morning' | 'day' | 'evening' | 'night';

const LAT = 56.38;
const LON = 10.5;

const defaultCardOrder: Record<string, string[]> = {
  family: ['calendar', 'reminders', 'tasks'],
  everyday: ['dinner', 'weather', 'music'],
  home: ['climate', 'energy', 'car'],
};

const cardTitles: Record<string, string> = {
  calendar: 'Kalender',
  reminders: 'Påmindelser',
  tasks: 'Opgaver',
  dinner: 'Aftensmad',
  weather: 'Vejr',
  music: 'Sonos',
  climate: 'Indeklima',
  energy: 'Forbrug',
  car: 'Leapmotor',
};

// =====================================================
// 2. SOLTIDER OG AUTOMATISK FARVETEMA
// =====================================================

function solar(date: Date, rise: boolean) {
  const day = Math.floor(
    (
      Date.UTC(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
      ) -
      Date.UTC(date.getFullYear(), 0, 0)
    ) / 86400000
  );

  const lng = LON / 15;
  const t = day + ((rise ? 6 : 18) - lng) / 24;
  const M = 0.9856 * t - 3.289;

  let L =
    (
      M +
      1.916 * Math.sin((M * Math.PI) / 180) +
      0.020 * Math.sin((2 * M * Math.PI) / 180) +
      282.634 +
      360
    ) % 360;

  let ra =
    (Math.atan(0.91764 * Math.tan((L * Math.PI) / 180)) *
      180) /
    Math.PI;

  ra = (ra + 360) % 360;
  ra +=
    Math.floor(L / 90) * 90 -
    Math.floor(ra / 90) * 90;

  ra /= 15;

  const sd = 0.39782 * Math.sin((L * Math.PI) / 180);
  const cd = Math.cos(Math.asin(sd));

  const ch =
    (Math.cos((90.833 * Math.PI) / 180) -
      sd * Math.sin((LAT * Math.PI) / 180)) /
    (cd * Math.cos((LAT * Math.PI) / 180));

  if (ch > 1 || ch < -1) return null;

  const h =
    (rise
      ? 360 - (Math.acos(ch) * 180) / Math.PI
      : (Math.acos(ch) * 180) / Math.PI) / 15;

  const utc = h + ra - 0.06571 * t - 6.622 - lng;
  const mins = ((utc * 60) % 1440 + 1440) % 1440;

  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Math.floor(mins / 60),
    Math.round(mins % 60)
  );
}

function phaseNow(now: Date): Phase {
  const r = solar(now, true);
  const s = solar(now, false);

  if (!r || !s) return 'night';

  const n = now.getTime();

  if (
    n >= r.getTime() - 45 * 60000 &&
    n < r.getTime() + 100 * 60000
  ) {
    return 'morning';
  }

  if (
    n >= r.getTime() + 100 * 60000 &&
    n < s.getTime() - 100 * 60000
  ) {
    return 'day';
  }

  if (
    n >= s.getTime() - 100 * 60000 &&
    n < s.getTime() + 60 * 60000
  ) {
    return 'evening';
  }

  return 'night';
}

// =====================================================
// 3. STARTDATA
// =====================================================

const initialTasks = [
  {
    id: 1,
    label: 'Sæt vask over',
    owner: 'Fælles',
    done: true,
  },
  {
    id: 2,
    label: 'Hent indkøb',
    owner: 'Ulrik',
    done: false,
  },
  {
    id: 3,
    label: 'Husk idrætstøj',
    owner: 'Livia',
    done: false,
  },
];

// =====================================================
// 4. HOVEDKOMPONENT
// =====================================================

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {

  // ---------------------------------------------------
  // 4.1 Tilstand og data
  // ---------------------------------------------------

  const [now, setNow] = useState(new Date());

  const [tasks, setTasks] = useState(() =>
    loadLocal('family-dashboard.tasks', initialTasks)
  );

  const [editing, setEditing] = useState(false);

  const [hidden, setHidden] = useState<string[]>(() =>
    loadLocal('family-dashboard.hidden', [])
  );

  const [cardOrder, setCardOrder] = useState<Record<string, string[]>>(
    () => loadLocal('family-dashboard.cardOrder', defaultCardOrder)
  );

  useEffect(() => {
    localStorage.setItem(
      'family-dashboard.tasks',
      JSON.stringify(tasks)
    );
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(
      'family-dashboard.hidden',
      JSON.stringify(hidden)
    );
  }, [hidden]);

  useEffect(() => {
    localStorage.setItem(
      'family-dashboard.cardOrder',
      JSON.stringify(cardOrder)
    );
  }, [cardOrder]);

  // ---------------------------------------------------
  // 4.2 Ur og automatisk tema
  // ---------------------------------------------------

  useEffect(() => {
    const t = setInterval(
      () => setNow(new Date()),
      60000
    );

    return () => clearInterval(t);
  }, []);

  const phase = phaseNow(now);
  const theme = phase;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // ---------------------------------------------------
  // 4.3 Dato, tid og velkomst
  // ---------------------------------------------------

  const date = now.toLocaleDateString('da-DK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const time = now.toLocaleTimeString('da-DK', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const greeting =
    now.getHours() < 5
      ? 'Godnat'
      : now.getHours() < 10
        ? 'Godmorgen'
        : now.getHours() < 18
          ? 'God eftermiddag'
          : 'Godaften';

  const completed = tasks.filter((t) => t.done).length;

  // ---------------------------------------------------
  // 4.4 Dashboard-kort
  // ---------------------------------------------------

  const cards: Record<string, JSX.Element> = {

    // Familien
    calendar: <GoogleCalendarCard />,

    reminders: (
      <Card title="Påmindelser" icon={<Bell />}>
        <div className="spread">
          <span>Husk idrætstøj</span>
          <small>Livia</small>
        </div>

        <small>I morgen</small>
      </Card>
    ),

    tasks: (
      <Card title="Opgaver" icon={<CheckSquare />}>
        <div className="spread">
          <small>
            {completed}/{tasks.length} udført
          </small>

          <small>
            {Math.round((completed / tasks.length) * 100)}%
          </small>
        </div>

        <div className="progress">
          <i
            style={{
              width: `${(completed / tasks.length) * 100}%`,
            }}
          />
        </div>

        {tasks.map((t) => (
          <label className="task" key={t.id}>
            <input
              type="checkbox"
              checked={t.done}
              onChange={() =>
                setTasks((old) =>
                  old.map((x) =>
                    x.id === t.id
                      ? { ...x, done: !x.done }
                      : x
                  )
                )
              }
            />

            <span className={t.done ? 'done' : ''}>
              {t.label}
            </span>

            <small>{t.owner}</small>
          </label>
        ))}
      </Card>
    ),

    // Hverdagen
    dinner: (
      <Card title="Aftensmad" icon={<Sun />}>
        <div className="spread">
          <span>Dagens ret</span>
          <small>MadOverblik</small>
        </div>
      </Card>
    ),

    weather: <WeatherCard />,

    music: (
      <Card title="Sonos" icon={<Music />}>
        <div className="spread">
          <span>Ingen afspilning</span>
          <small>0 rum</small>
        </div>
      </Card>
    ),

    // Hjemmet
    climate: (
      <Card title="Indeklima" icon={<House />}>
        <div className="metrics">
          <div>
            <strong>21,5°</strong>
            <small>8 rum</small>
          </div>

          <div>
            <strong>4 tændt</strong>
            <small>af 12 lamper</small>
          </div>
        </div>
      </Card>
    ),

    energy: (
      <Card title="Forbrug" icon={<Zap />}>
        <div className="spread">
          <span>El i dag</span>
          <b>8,4 kWh</b>
        </div>

        <div className="spread">
          <span>Fjernvarme</span>
          <b>0,3 MWh</b>
        </div>

        <div className="spread">
          <span>Vand denne måned</span>
          <b>4,2 m³</b>
        </div>

        <small>Eksempeldata · ikke forbundet</small>
      </Card>
    ),

    car: <LeapmotorCard />,
  };

  // ---------------------------------------------------
  // 4.5 Faste dashboard-kolonner
  // ---------------------------------------------------

  const sections: Record<
    string,
    {
      title: string;
      icon: JSX.Element;
      items: string[];
    }
  > = {

    family: {
      title: 'Familien',
      icon: <Users />,
      items: ['calendar', 'reminders', 'tasks'],
    },

    everyday: {
      title: 'Hverdagen',
      icon: <Sun />,
      items: ['dinner', 'weather', 'music'],
    },

    home: {
      title: 'Hjemmet',
      icon: <House />,
      items: ['climate', 'energy', 'car'],
    },
  };

  // ---------------------------------------------------
  // 4.6 Flyt kort inden for egen kolonne
  // ---------------------------------------------------

  const moveCard = (
    sectionId: string,
    cardId: string,
    delta: number
  ) => {
    setCardOrder((old) => {
      const items = [
        ...(old[sectionId] ?? sections[sectionId].items),
      ];

      const currentIndex = items.indexOf(cardId);
      const nextIndex = currentIndex + delta;

      if (
        currentIndex < 0 ||
        nextIndex < 0 ||
        nextIndex >= items.length
      ) {
        return old;
      }

      [items[currentIndex], items[nextIndex]] = [
        items[nextIndex],
        items[currentIndex],
      ];

      return {
        ...old,
        [sectionId]: items,
      };
    });
  };

  // ===================================================
  // 5. VISNING
  // ===================================================

  return (
    <main className="app">

      {/* Topbjælke */}
      <header>
        <div className="brand">
          <span className="brandmark">▦</span>
          <b>Dashboard</b>
        </div>

        <div className="topright">
          <span>{time}</span>
          <Bell size={17} />
          <span className="online">●</span>
          <SlidersHorizontal size={17} />
        </div>
      </header>

      {/* Navigation */}
      <nav>
        {[
          { label: 'Overblik', icon: <House size={15} /> },
          { label: 'Energi', icon: <Zap size={15} /> },
          { label: 'Hus', icon: <House size={15} /> },
          { label: 'Bil', icon: <Car size={15} /> },
          { label: 'Musik', icon: <Music size={15} /> },
          { label: 'Opgaver', icon: <CheckSquare size={15} /> },
          { label: 'Mere', icon: null },
        ].map((item, i) => (
          <button
            className={i === 0 ? 'active' : ''}
            key={item.label}
          >
            {item.icon}
            {item.label}
            {i === 6 ? <ChevronDown size={12} /> : null}
          </button>
        ))}
      </nav>

      {/* Velkomst */}
      <div className="welcome">
        <div>
          <h1>{greeting}</h1>

          <p>
            {date} · 2 aftaler · {tasks.length - completed} opgaver · 1 påmindelse
          </p>
        </div>

        <button
          className="secondary"
          onClick={() => setEditing(!editing)}
        >
          <SlidersHorizontal size={14} />
          {editing ? 'Afslut tilpasning' : 'Tilpas'}
        </button>
      </div>

      {/* Tilpasningspanel */}
      {editing && (
        <div className="editor">
          <b>Tilpas Overblik</b>

          <p>
            Flyt kort op eller ned inden for deres egen kategori,
            eller skjul kort. Kolonnerne kan ikke flyttes.
            Ændringer gemmes lokalt i denne prototype.
          </p>

          {Object.entries(sections).map(([id, section]) => {
            const items = cardOrder[id] ?? section.items;

            return (
              <div key={id}>
                <b>{section.title}</b>

                {items.map((key, index) => (
                  <div className="editrow" key={key}>
                    <span>{cardTitles[key] ?? key}</span>

                    <span>
                      <button
                        onClick={() => moveCard(id, key, -1)}
                        disabled={index === 0}
                        aria-label={`Flyt ${cardTitles[key] ?? key} op`}
                      >
                        ↑
                      </button>

                      <button
                        onClick={() => moveCard(id, key, 1)}
                        disabled={index === items.length - 1}
                        aria-label={`Flyt ${cardTitles[key] ?? key} ned`}
                      >
                        ↓
                      </button>

                      <input
                        type="checkbox"
                        checked={!hidden.includes(key)}
                        aria-label={`Vis ${cardTitles[key] ?? key}`}
                        onChange={() =>
                          setHidden((old) =>
                            old.includes(key)
                              ? old.filter((x) => x !== key)
                              : [...old, key]
                          )
                        }
                      />
                    </span>
                  </div>
                ))}
              </div>
            );
          })}

          <button
            className="secondary"
            onClick={() => {
              setCardOrder(defaultCardOrder);
              setHidden([]);
            }}
          >
            Nulstil standard
          </button>
        </div>
      )}

      {/* Dashboard-kolonner */}
      <div className="columns">
        {Object.entries(sections).map(([id, section]) => (
          <section key={id}>
            <h2>
              {section.icon}
              {section.title}
            </h2>

            {(cardOrder[id] ?? section.items)
              .filter((key) => !hidden.includes(key))
              .map((key) => (
                <div key={key}>
                  {cards[key]}
                </div>
              ))}
          </section>
        ))}
      </div>

      {/* Footer */}
      <footer>
        Prototype · eksempeldata · ingen aktive integrationer
      </footer>

    </main>
  );
}

// =====================================================
// 6. GENBRUGELIGT KORT
// =====================================================

function Card({
  title,
  icon,
  children,
}: {
  title: string;
  icon: JSX.Element;
  children: ReactNode;
}) {
  return (
    <article className="card">
      <h3>
        {icon}
        {title}
      </h3>

      {children}
    </article>
  );
}
