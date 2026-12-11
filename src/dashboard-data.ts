export type Period = 12 | 24;
export type Rate = number | null;

export interface MonthlyRates {
  month: string;
  line: Rate;
  mean: Rate;
}

interface Dataset {
  months: string[];
  lines: { id: string; name: string; values: Rate[] }[];
  mean: Rate[];
}

const monthFormat = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortMonthFormat = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});
const rateFormat = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const tickFormat = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const gapFormat = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

export function formatMonth(month: string, short = false) {
  return (short ? shortMonthFormat : monthFormat).format(new Date(`${month}-01T00:00:00Z`));
}

export function formatRate(rate: Rate) {
  return rate === null ? "n. d." : rateFormat.format(rate / 100);
}

export function formatTick(rate: number) {
  return tickFormat.format(rate / 100);
}

export function formatGap(gap: Rate) {
  return gap === null ? "n. d." : `${gapFormat.format(gap).replace("-", "−")}\u00a0pt`;
}

export function difference(line: Rate, mean: Rate): Rate {
  return line === null || mean === null ? null : line - mean;
}

function average(values: Rate[]): Rate {
  const rates = values.filter((value) => value !== null);
  return rates.length ? rates.reduce((sum, value) => sum + value, 0) / rates.length : null;
}

export function getDashboard(data: Dataset, period: Period) {
  const latestMonth = data.months.at(-1)!;
  const [year, month] = latestMonth.split("-").map(Number);
  const indices = new Map(data.months.map((key, index) => [key, index]));
  const lineJ = data.lines.find((line) => line.id === "J")!;
  const rows = Array.from({ length: period }, (_, i): MonthlyRates => {
    const date = new Date(Date.UTC(year, month - period + i, 1));
    const key = date.toISOString().slice(0, 7);
    const index = indices.get(key) ?? -1;
    return { month: key, line: lineJ.values[index] ?? null, mean: data.mean[index] ?? null };
  });

  const lineMean = average(rows.map((row) => row.line));
  const othersMean = average(rows.map((row) => row.mean));
  const worst = rows
    .filter((row): row is MonthlyRates & { line: number } => row.line !== null)
    .sort((a, b) => a.line - b.line || a.month.localeCompare(b.month))
    .slice(0, 3);

  const ranked = data.lines
    .map((line) => ({
      id: line.id,
      name: line.name.replaceAll(" - ", " · "),
      rate: average(rows.map((row) => line.values[indices.get(row.month) ?? -1] ?? null)),
    }))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.id.localeCompare(b.id));
  let rank = 0;
  const ranking = ranked.map((line, index) => {
    if (line.rate !== ranked[index - 1]?.rate) rank = index + 1;
    return { ...line, rank: line.rate === null ? null : rank };
  });

  return {
    rows,
    lineMean,
    othersMean,
    gap: difference(lineMean, othersMean),
    latest: rows[rows.length - 1],
    worst,
    ranking,
    rankJ: ranking.find((line) => line.id === "J")?.rank ?? null,
    lineName: lineJ.name,
  };
}
