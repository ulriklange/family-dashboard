import { useEffect, useState, type JSX, type ReactNode } from 'react';
import {
  House,
  Users,
  CheckSquare,
  CalendarDays,
  Sun,
  Cloud,
  Car,
  Music,
  SlidersHorizontal,
  Bell,
  Zap,
  ChevronDown,
} from 'lucide-react';

// =====================================================
// 1. TYPER OG KONSTANTER
// =====================================================

type Phase = 'morning' | 'day' | 'evening' | 'night';

const LAT = 56.38;
const LON = 10.5;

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

const [order, setOrder] = useState<string[]>(() =>
  loadLocal('family-dashboard.order', [
    'family',
    'tasks',
    'home',
  ])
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
    'family-dashboard.order',
    JSON.stringify(order)
  );
}, [order]);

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
    calendar: (
      <Card title="Kalender" icon={<CalendarDays />}>
        <div className="event">
          <b>15:30</b>
          <span>Hent Alvin</span>
        </div>

        <div className="event">
          <b>18:00</b>
          <span>Aftensmad</span>
        </div>

        <hr />

        <small>I MORGEN · 10:00</small>
        <p>Besøg hos bedsteforældrene</p>

        <small>MANDAG · 08:00</small>
        <p>Skole og arbejde</p>
      </Card>
    ),

    reminders: (
      <Card title="Påmindelser" icon={<Bell />}>
        <div className="spread">
          <span>Husk idrætstøj</span>
          <small>Livia</small>
        </div>

        <small>I morgen</small>
      </Card>
    ),

    // Dagens gøremål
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

    dinner: (
      <Card title="Aftensmad" icon={<Sun />}>
        <div className="spread">
          <span>Dagens ret</span>
          <small>MadOverblik</small>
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

    car: (
      <Card title="Leapmotor B10" icon={<Car />}>
        <div className="metrics">
          <strong>78%</strong>
          <strong>326 km</strong>
        </div>

        <small>Ikke tilsluttet · Demo</small>
      </Card>
    ),

    music: (
      <Card title="Sonos" icon={<Music />}>
        <div className="spread">
          <span>Ingen afspilning</span>
          <small>0 rum</small>
        </div>
      </Card>
    ),

    weather: (
      <Card title="Vejret · Ryomgård" icon={<Cloud />}>
        <div className="metrics">
          <strong>4°</strong>
          <span>Let skyet</span>
        </div>
      </Card>
    ),
  };

  // ---------------------------------------------------
  // 4.5 Dashboard-kolonner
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
      items: ['calendar', 'reminders'],
    },

    tasks: {
      title: 'Dagens gøremål',
      icon: <CheckSquare />,
      items: ['tasks', 'dinner'],
    },

    home: {
      title: 'Hjemmet',
      icon: <House />,
      items: [
        'climate',
        'energy',
        'car',
        'music',
        'weather',
      ],
    },
  };

  // ---------------------------------------------------
  // 4.6 Flyt kolonner
  // ---------------------------------------------------

  const move = (id: string, delta: number) =>
    setOrder((old) => {
      const a = [...old];
      const i = a.indexOf(id);
      const j = i + delta;

      if (j < 0 || j >= a.length) return old;

      [a[i], a[j]] = [a[j], a[i]];

      return a;
    });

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
            Flyt kolonner eller skjul kort.
            Ændringer gemmes lokalt i denne prototype.
          </p>

          {order.map((id, i) => (
            <div className="editrow" key={id}>
              <b>{sections[id].title}</b>

              <span>
                <button
                  onClick={() => move(id, -1)}
                  disabled={!i}
                >
                  ↑
                </button>

                <button
                  onClick={() => move(id, 1)}
                  disabled={i === 2}
                >
                  ↓
                </button>
              </span>
            </div>
          ))}

          {Object.entries(sections).map(([id, s]) => (
            <div key={id}>
              <small>{s.title}</small>

              {s.items.map((key) => (
                <label className="editrow" key={key}>
                  <span>{key}</span>

                  <input
                    type="checkbox"
                    checked={!hidden.includes(key)}
                    onChange={() =>
                      setHidden((old) =>
                        old.includes(key)
                          ? old.filter((x) => x !== key)
                          : [...old, key]
                      )
                    }
                  />
                </label>
              ))}
            </div>
          ))}

          <button
            className="secondary"
            onClick={() => {
              setOrder(['family', 'tasks', 'home']);
              setHidden([]);
            }}
          >
            Nulstil standard
          </button>
        </div>
      )}

      {/* Dashboard-kolonner */}
      <div className="columns">
        {order.map((id) => (
          <section key={id}>
            <h2>
              {sections[id].icon}
              {sections[id].title}
            </h2>

            {sections[id].items
              .filter((k) => !hidden.includes(k))
              .map((k) => (
                <div key={k}>
                  {cards[k]}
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
