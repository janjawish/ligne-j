import { useState } from "react";
import logo from "./assets/logo.svg";
import data from "./data/ponctualite.json";
import { difference, formatGap, formatMonth, formatRate, getDashboard } from "./dashboard-data";
import type { Period } from "./dashboard-data";
import { TrendChart } from "./TrendChart";
import "./styles/dashboard.css";

const periods = [12, 24] as const;

export function App() {
  const [period, setPeriod] = useState<Period>(12);
  const dashboard = getDashboard(data, period);
  const { rows, latest, worst, ranking } = dashboard;
  const firstMonth = rows[0].month;
  const metrics = [
    { label: "Moyenne ligne J", value: formatRate(dashboard.lineMean), tone: "text-line" },
    { label: "Moyenne des autres lignes", value: formatRate(dashboard.othersMean) },
    { label: "Écart moyen", value: formatGap(dashboard.gap) },
    { label: "Dernier mois", value: formatRate(latest.line) },
    { label: "Pire mois", value: formatRate(worst[0]?.line ?? null), tone: "text-danger" },
    {
      label: "Rang Transilien",
      value: dashboard.rankJ === null ? "n. d." : `${dashboard.rankJ} / ${ranking.length}`,
    },
  ];

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="brand">
          <h1>
            <img src={logo} alt="" width={32} height={32} />
            Ligne J
          </h1>
          <span className="line-name">{dashboard.lineName}</span>
        </div>
        <fieldset className="period-picker">
          <legend className="visually-hidden">Période</legend>
          <span className="period-label" aria-hidden="true">Période</span>
          <div className="period-options">
            {periods.map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="period"
                  value={value}
                  checked={period === value}
                  onChange={() => setPeriod(value)}
                />
                <span>{value} mois</span>
              </label>
            ))}
          </div>
        </fieldset>
      </header>

      <main className="dashboard-main">
        <dl className="metrics" aria-label="Indicateurs de ponctualité">
          {metrics.map((metric) => (
            <div className="metric" key={metric.label}>
              <dt>{metric.label}</dt>
              <dd className={metric.tone}>{metric.value}</dd>
            </div>
          ))}
        </dl>

        <section className="panel trend" aria-labelledby="trend-title">
          <div className="trend-header">
            <div>
              <h2 id="trend-title">Ponctualité mensuelle</h2>
              <p className="trend-range">
                <time dateTime={firstMonth}>{formatMonth(firstMonth)}</time>
                {" à "}
                <time dateTime={latest.month}>{formatMonth(latest.month)}</time>
              </p>
            </div>
            <ul className="legend" aria-label="Légende">
              <li><span className="legend-line" aria-hidden="true" />Ligne J</li>
              <li><span className="legend-mean" aria-hidden="true" />Moyenne des autres lignes</li>
              <li><span className="legend-worst" aria-hidden="true" />Pires mois</li>
            </ul>
          </div>
          <TrendChart key={period} rows={rows} worst={worst} />
        </section>

        <div className="tables">
          <section className="panel" aria-labelledby="worst-title">
            <h2 className="table-title" id="worst-title">Pires mois</h2>
            <table aria-labelledby="worst-title">
              <thead>
                <tr>
                  <th scope="col">Mois</th>
                  <th scope="col" className="numeric">Ligne J</th>
                  <th scope="col" className="numeric">Moyenne autres lignes</th>
                  <th scope="col" className="numeric">Écart</th>
                </tr>
              </thead>
              <tbody>
                {worst.map(({ month, line, mean }) => (
                  <tr key={month}>
                    <th scope="row"><time dateTime={month}>{formatMonth(month)}</time></th>
                    <td className="numeric text-danger">{formatRate(line)}</td>
                    <td className="numeric">{formatRate(mean)}</td>
                    <td className="numeric">{formatGap(difference(line, mean))}</td>
                  </tr>
                ))}
                {!worst.length && <tr><td colSpan={4}>Aucune donnée sur la période</td></tr>}
              </tbody>
            </table>
          </section>

          <section className="panel" aria-labelledby="ranking-title">
            <h2 className="table-title" id="ranking-title">Classement Transilien</h2>
            <table aria-labelledby="ranking-title">
              <thead>
                <tr>
                  <th scope="col" className="rank-column">Rang</th>
                  <th scope="col">Ligne</th>
                  <th scope="col">Nom</th>
                  <th scope="col" className="numeric">Moyenne</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((line) => (
                  <tr key={line.id} className={line.id === "J" ? "current-line" : undefined}>
                    <td className="rank-column">{line.rank ?? "n. d."}</td>
                    <th scope="row">{line.id}</th>
                    <td className="ranking-name">{line.name}</td>
                    <td className="numeric">{formatRate(line.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </main>

      <footer className="dashboard-footer">
        <div className="source">
          <a href={data.source.url} title={data.source.title}>data.gouv.fr</a>
          <span>{data.source.producer}, {data.source.license}</span>
        </div>
        <span>Dernière donnée <time dateTime={latest.month}>{formatMonth(latest.month)}</time></span>
        <span className="author">Jan Jawish</span>
      </footer>
    </div>
  );
}
