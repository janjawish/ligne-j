import { difference, formatGap, formatMonth, formatRate } from "./dashboard-data";
import type { MonthlyRates } from "./dashboard-data";
import type { getDashboard, getMonthDetails } from "./dashboard-data";

type Dashboard = ReturnType<typeof getDashboard>;

export function AnnualComparison({ current, previous }: { current: Dashboard; previous: Dashboard }) {
  const rows = [
    { label: "Ligne J", before: previous.lineMean, after: current.lineMean, format: formatRate },
    { label: "Moyenne des autres lignes", before: previous.referenceMean, after: current.referenceMean, format: formatRate },
    { label: "Écart", before: previous.gap, after: current.gap, format: formatGap },
  ];
  const gapChange = current.gap === null || previous.gap === null
    ? null
    : Math.abs(current.gap) - Math.abs(previous.gap);
  let summary = "";
  if (current.gap !== null && previous.gap !== null) {
    if (previous.gap >= 0.05 && current.gap <= -0.05) {
      summary = "La ligne J est passée sous la moyenne des autres lignes.";
    } else if (previous.gap <= -0.05 && current.gap >= 0.05) {
      summary = "La ligne J a dépassé la moyenne des autres lignes.";
    } else if (gapChange !== null && Math.abs(gapChange) >= 0.05) {
      const direction = gapChange > 0 ? "Écart creusé" : "Écart resserré";
      summary = `${direction} de ${formatGap(Math.abs(gapChange)).replace(/^\+/, "")}`;
    }
  }

  return (
    <section className="chart-detail" aria-labelledby="annual-title">
      <h3 id="annual-title">Comparaison annuelle</h3>
      <table aria-labelledby="annual-title">
        <thead>
          <tr>
            <th scope="col">Indicateur</th>
            <th scope="col" className="numeric">12 mois précédents</th>
            <th scope="col" className="numeric">12 derniers mois</th>
            <th scope="col" className="numeric">Évolution</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, before, after, format }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className="numeric">{format(before)}</td>
              <td className="numeric">{format(after)}</td>
              <td className="numeric">{formatGap(difference(after, before))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {summary && <p className="annual-result">{summary}</p>}
    </section>
  );
}

export function MonthDetails({
  row,
  referenceLabel,
  details,
  onClear,
}: {
  row: MonthlyRates;
  referenceLabel: string;
  details: ReturnType<typeof getMonthDetails>;
  onClear: () => void;
}) {
  return (
    <section className="chart-detail month-detail" aria-labelledby="month-detail-title">
      <div className="month-detail-header">
        <h3 id="month-detail-title"><time dateTime={row.month}>{formatMonth(row.month)}</time></h3>
        <button type="button" className="text-button" onClick={onClear}>Effacer la sélection</button>
      </div>
      <dl>
        <div><dt>Ligne J</dt><dd className="text-line">{formatRate(row.line)}</dd></div>
        <div><dt>{referenceLabel}</dt><dd>{formatRate(row.reference)}</dd></div>
        <div><dt>Écart du mois</dt><dd>{formatGap(difference(row.line, row.reference))}</dd></div>
        <div><dt>Rang du mois</dt><dd>{details.rank === null ? "n. d." : `${details.rank} / ${details.rankedCount}`}</dd></div>
        <div>
          <dt>Ligne J en <time dateTime={details.previousMonth}>{formatMonth(details.previousMonth)}</time></dt>
          <dd>{formatRate(details.previousRate)}</dd>
        </div>
      </dl>
    </section>
  );
}
