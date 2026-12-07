const money = (value) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value ?? 0);

const percent = (value) =>
  `${new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value ?? 0) * 100)} %`;

const number = (value) =>
  new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value ?? 0);

function findMaxDrawdown(samples = []) {
  let peak = null;
  let worst = { amount: 0, peak: 0 };

  for (const sample of samples) {
    const value = Number(sample.value);
    if (!Number.isFinite(value)) continue;
    if (peak === null || value > peak) peak = value;
    const amount = peak - value;
    if (amount > worst.amount) worst = { amount, peak };
  }

  return worst;
}

/** Prépare les valeurs et les explications à partir des seules mesures intraday. */
export function buildInsights(session) {
  const totalValue = Number(session?.totalValue) || 0;
  const drawdown = findMaxDrawdown(session?.samples);
  const volatility = session?.volatility;
  const maxDrawdown = session?.maxDrawdown;
  const var95 = session?.var95;
  const sharpeRatio = session?.sharpeRatio;

  return [
    {
      key: "volatility",
      label: "Volatilité de séance",
      available: volatility != null,
      rawValue: volatility,
      display: volatility != null ? percent(volatility) : "—",
      explanation:
        volatility != null
          ? `Les variations observées représentent environ ${money(Math.abs(volatility) * totalValue)} pour une valeur actuelle de ${money(totalValue)}. Une volatilité élevée signifie que la valeur a davantage fluctué.`
          : null,
      pendingHint: "Trois relevés sont nécessaires pour comparer deux variations.",
      formula:
        "Écart-type des rendements entre relevés successifs de la séance. La mesure n’est pas annualisée.",
    },
    {
      key: "maxDrawdown",
      label: "Max drawdown",
      available: maxDrawdown != null,
      rawValue: maxDrawdown,
      display: maxDrawdown != null
        ? maxDrawdown === 0
          ? percent(maxDrawdown)
          : `−${percent(maxDrawdown)}`
        : "—",
      explanation:
        maxDrawdown != null
          ? `Depuis le sommet intraday de ${money(drawdown.peak)}, la baisse maximale observée est d’environ ${money(drawdown.amount)}.`
          : null,
      pendingHint: "Un relevé intraday est nécessaire pour commencer le suivi.",
      formula:
        "Pour chaque relevé, on compare la valeur au plus haut précédent : (sommet − valeur) / sommet. On retient la baisse la plus importante.",
    },
    {
      key: "var95",
      label: "VaR 95 %",
      available: var95 != null,
      rawValue: var95,
      display: var95 != null
        ? var95 === 0
          ? percent(var95)
          : `−${percent(var95)}`
        : "—",
      explanation:
        var95 != null
          ? `D’après les variations déjà observées aujourd’hui, la perte au seuil de 95 % représente environ ${money(Math.abs(var95) * totalValue)} sur ${money(totalValue)}. Ce n’est pas une garantie contre une perte supérieure.`
          : null,
      pendingHint: "Deux relevés sont nécessaires pour observer au moins une variation.",
      formula:
        "VaR historique : opposé du quantile 5 % des rendements observés entre relevés. Elle résume les pertes passées, sans prédire ni plafonner les pertes futures.",
    },
    {
      key: "sharpeRatio",
      label: "Ratio de Sharpe",
      available: sharpeRatio != null,
      rawValue: sharpeRatio,
      display: sharpeRatio != null ? number(sharpeRatio) : "—",
      explanation:
        sharpeRatio != null
          ? sharpeRatio > 0
            ? "Le rendement moyen observé est positif par rapport aux fluctuations de la séance."
            : sharpeRatio < 0
              ? "Le rendement moyen observé est négatif par rapport aux fluctuations de la séance."
              : "Le rendement observé est nul ou très faible au regard des fluctuations de la séance."
          : null,
      pendingHint: "Trois relevés sont nécessaires pour comparer deux variations.",
      formula:
        "Rendement moyen de la séance divisé par son écart-type. Le ratio est sans unité et n’est pas annualisé.",
    },
  ];
}
