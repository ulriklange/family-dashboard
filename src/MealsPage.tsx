
import { useEffect, useState } from 'react';
import { Utensils, RefreshCw, Clock, Users, X } from 'lucide-react';

const API_URL =
  'https://family-dashboard.ulrikh87.workers.dev/api/meals';

type Ingredient = {
  navn: string;
  maengde: string;
};

type Recipe = {
  personer?: number;
  ingredienser?: Ingredient[];
  trin?: string[];
};

type Meal = {
  dag: string;
  ret: string;
  opskrift?: Recipe;
};

type MealData = {
  connected: boolean;
  plan: {
    dage: Meal[];
    tip?: string;
  } | null;
  people?: number;
};

const weekdays = [
  'søndag',
  'mandag',
  'tirsdag',
  'onsdag',
  'torsdag',
  'fredag',
  'lørdag',
];

function todayName() {
  return new Intl.DateTimeFormat('da-DK', {
    timeZone: 'Europe/Copenhagen',
    weekday: 'long',
  }).format(new Date()).toLowerCase();
}

export default function MealsPage() {
  const [data, setData] = useState<MealData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Meal | null>(null);

  async function loadMeals() {
    setLoading(true);

    try {
      const response = await fetch(API_URL, { cache: 'no-store' });

      if (!response.ok) {
        throw new Error('Madplanen kunne ikke hentes');
      }

      const result = await response.json() as MealData;

      if (!result.connected) {
        throw new Error('Forbindelsen til Madoverblik fejlede');
      }

      setData(result);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Ukendt fejl'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMeals();

    const timer = window.setInterval(() => {
      void loadMeals();
    }, 5 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  const meals = data?.plan?.dage ?? [];
  const today = todayName();
  const todayMeal = meals.find(
    meal => meal.dag.toLowerCase() === today
  );

  const orderedMeals = [...meals].sort(
    (a, b) =>
      weekdays.indexOf(a.dag.toLowerCase()) -
      weekdays.indexOf(b.dag.toLowerCase())
  );

  return (
    <div className="meals-page">
      <div className="meals-heading">
        <div>
          <h2>Madplan</h2>
          <p>Ugens retter og opskrifter</p>
        </div>

        <button
          className="meals-refresh"
          onClick={() => void loadMeals()}
          disabled={loading}
          aria-label="Opdater madplan"
        >
          <RefreshCw className={loading ? 'spinning' : ''} size={17} />
        </button>
      </div>

      {loading && !data && (
        <div className="meals-message">Henter madplan …</div>
      )}

      {error && (
        <div className="meals-message meals-error">
          {error}
          <button onClick={() => void loadMeals()}>Prøv igen</button>
        </div>
      )}

      {!loading && !error && meals.length === 0 && (
        <div className="meals-message">
          Der er endnu ingen retter i madplanen.
        </div>
      )}

      {todayMeal && (
        <section className="meal-today">
          <div className="meal-today-label">
            <Utensils size={16} />
            Dagens ret
          </div>

          <h3>{todayMeal.ret}</h3>

          <button onClick={() => setSelected(todayMeal)}>
            Se opskrift
          </button>
        </section>
      )}

      {orderedMeals.length > 0 && (
        <section className="meal-week">
          <h3>Ugens retter</h3>

          <div className="meal-list">
            {orderedMeals.map((meal, index) => {
              const isToday = meal.dag.toLowerCase() === today;

              return (
                <button
                  className={`meal-item ${isToday ? 'meal-item-today' : ''}`}
                  key={`${meal.dag}-${index}`}
                  onClick={() => setSelected(meal)}
                >
                  <span className="meal-day">{meal.dag}</span>
                  <span className="meal-name">{meal.ret}</span>
                  <span className="meal-arrow">›</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {data?.plan?.tip && (
        <div className="meal-tip">
          <strong>Madtip</strong>
          <p>{data.plan.tip}</p>
        </div>
      )}

      {selected && (
        <div
          className="recipe-overlay"
          onClick={() => setSelected(null)}
        >
          <section
            className="recipe-popup"
            role="dialog"
            aria-modal="true"
            aria-label={`Opskrift: ${selected.ret}`}
            onClick={event => event.stopPropagation()}
          >
            <div className="recipe-header">
              <div>
                <small>{selected.dag}</small>
                <h2>{selected.ret}</h2>
              </div>

              <button
                className="recipe-close"
                onClick={() => setSelected(null)}
                aria-label="Luk opskrift"
              >
                <X size={20} />
              </button>
            </div>

            {selected.opskrift ? (
              <>
                <div className="recipe-meta">
                  <span>
                    <Users size={15} />
                    {selected.opskrift.personer ?? data?.people ?? 2} personer
                  </span>
                </div>

                <h3>Ingredienser</h3>

                <ul className="recipe-ingredients">
                  {(selected.opskrift.ingredienser ?? []).map(
                    (ingredient, index) => (
                      <li key={`${ingredient.navn}-${index}`}>
                        <span>{ingredient.navn}</span>
                        <strong>{ingredient.maengde}</strong>
                      </li>
                    )
                  )}
                </ul>

                <h3>Sådan gør du</h3>

                <ol className="recipe-steps">
                  {(selected.opskrift.trin ?? []).map(
                    (step, index) => (
                      <li key={index}>
                        <span>{index + 1}</span>
                        <p>{step}</p>
                      </li>
                    )
                  )}
                </ol>
              </>
            ) : (
              <p>Der er endnu ikke tilføjet en opskrift til denne ret.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
