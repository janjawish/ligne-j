export type Period = 12 | 24;
export type Rate = number | null;

export interface MonthlyRates {
  month: string;
  line: Rate;
  reference: Rate;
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

function shiftMonth(key: string, offset: number) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
}

function rankLines(data: Dataset, indices: number[]) {
  const sorted = data.lines
    .map((line) => ({
      id: line.id,
      name: line.name.replaceAll(" - ", " · "),
      rate: average(indices.map((index) => line.values[index] ?? null)),
    }))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.id.localeCompare(b.id));
  let rank = 0;
  return sorted.map((line, index) => {
    if (line.rate !== sorted[index - 1]?.rate) rank = index + 1;
    return { ...line, rank: line.rate === null ? null : rank };
  });
}

export function getDashboard(data: Dataset, period: Period, referenceId: string | null = null, offset = 0) {
  const endMonth = shiftMonth(data.months.at(-1)!, -offset);
  const indices = new Map(data.months.map((key, index) => [key, index]));
  const lineJ = data.lines.find((line) => line.id === "J")!;
  const reference = data.lines.find((line) => line.id === referenceId)?.values ?? data.mean;
  const rows = Array.from({ length: period }, (_, i): MonthlyRates => {
    const key = shiftMonth(endMonth, i - period + 1);
    const index = indices.get(key) ?? -1;
    return { month: key, line: lineJ.values[index] ?? null, reference: reference[index] ?? null };
  });

  const lineMean = average(rows.map((row) => row.line));
  const referenceMean = average(rows.map((row) => row.reference));
  const worst = rows
    .filter((row): row is MonthlyRates & { line: number } => row.line !== null)
    .sort((a, b) => a.line - b.line || a.month.localeCompare(b.month))
    .slice(0, 3);

  const ranking = rankLines(data, rows.map((row) => indices.get(row.month) ?? -1));

  return {
    rows,
    lineMean,
    referenceMean,
    gap: difference(lineMean, referenceMean),
    latest: rows[rows.length - 1],
    worst,
    ranking,
    rankJ: ranking.find((line) => line.id === "J")?.rank ?? null,
    lineName: lineJ.name,
  };
}

export function getMonthDetails(data: Dataset, month: string) {
  const ranking = rankLines(data, [data.months.indexOf(month)]);
  const previousMonth = shiftMonth(month, -12);
  const previousIndex = data.months.indexOf(previousMonth);
  const previousRate = data.lines.find((line) => line.id === "J")?.values[previousIndex] ?? null;
  return {
    rank: ranking.find((line) => line.id === "J")?.rank ?? null,
    rankedCount: ranking.filter((line) => line.rank !== null).length,
    previousMonth,
    previousRate,
  };
}
