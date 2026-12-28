import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import {
  House,
  CheckSquare,
  Sun,
  Car,
  Music,
  SlidersHorizontal,
  Bell,
  Zap,
  ChevronDown,
  GripVertical,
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

const defaultLayout = [
  ['calendar', 'reminders', 'tasks'],
  ['dinner', 'weather', 'music'],
  ['climate', 'energy', 'car'],
];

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

const allCardIds = Object.keys(cardTitles);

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

  const L =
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

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Henter den nye opsætning.
// Hvis den ikke findes endnu, videreføres den gamle opsætning.

function loadInitialLayout(): string[][] {
  const saved = loadLocal<string[][] | null>(
    'family-dashboard.layout',
    null
  );

  if (saved && Array.isArray(saved) && saved.length === 3) {
    const flattened = saved.flat();
    const valid = allCardIds.filter((id) => flattened.includes(id));

    const missing = allCardIds.filter((id) => !flattened.includes(id));

    if (valid.length + missing.length === allCardIds.length) {
      return [
        ...saved.map((column) =>
          column.filter((id) => allCardIds.includes(id))
        ),
        [],
      ].slice(0, 3).map((column, index, columns) => {
        if (index === 2) {
          return [...column, ...missing];
        }
        return column;
      });
    }
  }

  const oldOrder = loadLocal<Record<string, string[]>>(
    'family-dashboard.cardOrder',
    {
      family: defaultLayout[0],
      everyday: defaultLayout[1],
      home: defaultLayout[2],
    }
  );

  return [
    oldOrder.family ?? defaultLayout[0],
    oldOrder.everyday ?? defaultLayout[1],
    oldOrder.home ?? defaultLayout[2],
  ];
}

// =====================================================
// 4. HOVEDKOMPONENT
// =====================================================

export default function App() {
  const [now, setNow] = useState(new Date());

  const [tasks, setTasks] = useState(() =>
    loadLocal('family-dashboard.tasks', initialTasks)
  );

  const [editing, setEditing] = useState(false);

  const [hidden, setHidden] = useState<string[]>(() =>
    loadLocal('family-dashboard.hidden', [])
  );

  const [layout, setLayout] = useState<string[][]>(
    loadInitialLayout
  );

  const [dragging, setDragging] = useState<string | null>(null);

  const draggingRef = useRef<string | null>(null);

  // Gem data lokalt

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
      'family-dashboard.layout',
      JSON.stringify(layout)
    );
  }, [layout]);

  // Ur

  useEffect(() => {
    const t = setInterval(
      () => setNow(new Date()),
      60000
    );

    return () => clearInterval(t);
  }, []);

  const phase = phaseNow(now);

  useEffect(() => {
    document.documentElement.dataset.theme = phase;
  }, [phase]);

  // Dato og tid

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
  const taskProgress = tasks.length
    ? Math.round((completed / tasks.length) * 100)
    : 0;

  // ===================================================
  // 5. DRAG AND DROP
  // ===================================================

  const startDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    cardId: string
  ) => {
    event.preventDefault();

    draggingRef.current = cardId;
    setDragging(cardId);
  };

  const stopDrag = () => {
    draggingRef.current = null;
    setDragging(null);
  };

  useEffect(() => {
    if (!dragging) return;

    const handlePointerUp = (event: PointerEvent) => {
      const cardId = draggingRef.current;

      if (!cardId) return;

      const target = document.elementFromPoint(
        event.clientX,
        event.clientY
      ) as HTMLElement | null;

      const targetCard = target?.closest<HTMLElement>(
        '[data-card-id]'
      );

      const targetColumn = target?.closest<HTMLElement>(
        '[data-column-index]'
      );

      if (!targetCard && !targetColumn) {
        stopDrag();
        return;
      }

      const sourceColumnIndex = layout.findIndex((column) =>
        column.includes(cardId)
      );

      if (sourceColumnIndex < 0) {
        stopDrag();
        return;
      }

      let destinationColumnIndex = targetColumn
        ? Number(targetColumn.dataset.columnIndex)
        : layout.findIndex((column) =>
            column.includes(targetCard?.dataset.cardId ?? '')
          );

      if (
        destinationColumnIndex < 0 ||
        destinationColumnIndex > 2
      ) {
        stopDrag();
        return;
      }

      const targetId = targetCard?.dataset.cardId;

      if (targetId === cardId) {
        stopDrag();
        return;
      }

      setLayout((old) => {
        const next = old.map((column) => [...column]);

        const sourceIndex = next[sourceColumnIndex].indexOf(cardId);

        if (sourceIndex < 0) return old;

        next[sourceColumnIndex].splice(sourceIndex, 1);

        const destination = next[destinationColumnIndex];

        let insertIndex = destination.length;

        if (targetId) {
          const targetIndex = destination.indexOf(targetId);

          if (targetIndex >= 0) {
            const rect = targetCard!.getBoundingClientRect();
            const after = event.clientY > rect.top + rect.height / 2;

            insertIndex = targetIndex + (after ? 1 : 0);
          }
        }

        if (
          sourceColumnIndex === destinationColumnIndex &&
          sourceIndex < insertIndex
        ) {
          insertIndex--;
        }

        destination.splice(
          Math.max(0, Math.min(insertIndex, destination.length)),
          0,
          cardId
        );

        return next;
      });

      stopDrag();
    };

    const handlePointerCancel = () => stopDrag();

    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [dragging, layout]);

  // ===================================================
  // 6. DASHBOARD-KORT
  // ===================================================

  const cards: Record<string, JSX.Element> = {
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
          <small>{taskProgress}%</small>
        </div>

        <div className="progress">
          <i style={{ width: `${taskProgress}%` }} />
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

    weather: <WeatherCard />,

    music: (
      <Card title="Sonos" icon={<Music />}>
        <div className="spread">
          <span>Ingen afspilning</span>
          <small>0 rum</small>
        </div>
      </Card>
    ),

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

  // ===================================================
  // 7. VISNING
  // ===================================================

  return (
    <main className="app">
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
            Træk kategorierne rundt mellem kolonnerne.
            Brug håndtaget på hvert kort. Du kan også skjule
            kategorier, du ikke ønsker at se.
          </p>

          {allCardIds.map((key) => (
            <div className="editrow" key={key}>
              <span>{cardTitles[key]}</span>

              <input
                type="checkbox"
                checked={!hidden.includes(key)}
                aria-label={`Vis ${cardTitles[key]}`}
                onChange={() =>
                  setHidden((old) =>
                    old.includes(key)
                      ? old.filter((x) => x !== key)
                      : [...old, key]
                  )
                }
              />
            </div>
          ))}

          <button
            className="secondary"
            onClick={() => {
              setLayout(defaultLayout.map((column) => [...column]));
              setHidden([]);
            }}
          >
            Nulstil standard
          </button>
        </div>
      )}

      {/* Tre frie kolonner */}

      <div className="columns">
        {layout.map((column, columnIndex) => (
          <section
            key={columnIndex}
            data-column-index={columnIndex}
            className="dashboard-column"
          >
            {column
              .filter((key) => !hidden.includes(key))
              .map((key) => (
                <div
                  key={key}
                  data-card-id={key}
                  className={`dashboard-card ${
                    dragging === key ? 'is-dragging' : ''
                  }`}
                >
                  {editing && (
                    <button
                      className="drag-handle"
                      aria-label={`Flyt ${cardTitles[key]}`}
                      title="Træk for at flytte"
                      onPointerDown={(event) =>
                        startDrag(event, key)
                      }
                    >
                      <GripVertical size={18} />
                    </button>
                  )}

                  {cards[key]}
                </div>
              ))}
          </section>
        ))}
      </div>

      <footer>
        Prototype · eksempeldata · ingen aktive integrationer
      </footer>
    </main>
  );
}

// =====================================================
// 8. GENBRUGELIGT KORT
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
