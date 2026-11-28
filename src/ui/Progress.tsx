import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/local";
import type { ISODate } from "../lib/dates";
import { goalPercent, groupPercent, isCompleted } from "../lib/progress";
import { accent } from "./accent";

export function Progress({ today }: { today: ISODate }) {
  const categoriesQ = useLiveQuery(() => db.categories.toArray(), []);
  const goalsQ = useLiveQuery(() => db.goals.toArray(), []);
  const checkinsQ = useLiveQuery(() => db.checkins.toArray(), []);
  if (!categoriesQ || !goalsQ || !checkinsQ) return <div className="screen"><h1 className="title">Progress</h1></div>; // still loading
  const categories = categoriesQ.filter((c) => !c.deleted_at).sort((a, b) => a.sort - b.sort);
  const goals = goalsQ.filter((g) => !g.deleted_at && g.status === "active");
  const checkins = checkinsQ;
  const forGoal = (id: string) => checkins.filter((c) => c.goal_id === id);

  return (
    <div className="screen">
      <h1 className="title">Progress</h1>
      <div className="big">{groupPercent(goals, checkins)}%</div>
      <p className="hint">ticks ÷ total target days, across your goals</p>

      {categories.map((c, i) => {
        const mine = goals.filter((g) => g.category_id === c.id);
        if (!mine.length) return null;
        return (
          <div key={c.id} style={accent(i)}>
            <div className="cat" style={{ cursor: "default" }}>
              <span>{c.name}</span>
              <span>{groupPercent(mine, checkins)}%</span>
            </div>
            <div className="bar"><i style={{ width: `${groupPercent(mine, checkins)}%` }} /></div>
            {mine.map((g) => {
              const pct = goalPercent(g, forGoal(g.id));
              return (
                <div className="goal" key={g.id} style={{ marginTop: 8 }}>
                  <div className="goal-top">
                    <span className="name">{g.name}</span>
                    <span className="pill">{isCompleted(g, today) ? `DONE ${pct}%` : `${pct}%`}</span>
                  </div>
                  <div className="bar"><i style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
