// arsrates/static/js/ratesComponent.js

const { useState, useEffect } = React;

const RateChangeDisplay = ({ change }) => {
  if (!change && change !== 0) return null;

  const isPositive = change > 0;
  const isFlat = Math.abs(change) < 0.05;

  if (isFlat) {
    return React.createElement(
      "div",
      {
        style: {
          width: "100%",
          paddingLeft: "8px",
        },
      },
      React.createElement(
        "span",
        {
          style: {
            fontSize: "0.8rem",
            whiteSpace: "nowrap",
            display: "inline-block",
            minWidth: "48px",
            textAlign: "left",
          },
          className: "text-muted",
        },
        "−"
      )
    );
  }

  const Arrow = isPositive ? "▲" : "▼";

  return React.createElement(
    "div",
    {
      style: {
        width: "100%",
        paddingLeft: "8px",
      },
    },
    React.createElement(
      "span",
      {
        style: {
          fontSize: "0.8rem",
          whiteSpace: "nowrap",
          display: "inline-block",
          minWidth: "48px",
          textAlign: "left",
        },
        className: isPositive ? "text-success" : "text-danger",
      },
      `${Arrow} ${Math.abs(change).toFixed(1)}%`
    )
  );
};

// A rate updated on every run is flagged when it lags the latest run by more
// than this (runs are 15 min apart by day, hourly at night)
const STALE_AFTER_MS = 90 * 60 * 1000;

// Show the "vs Blue" column (set to false to hide it)
const SHOW_VS_BLUE = true;

// Columns shared by the header and every row: label, rate, 24h[, vs Blue].
// Proportional so the table fits a phone screen.
const GRID_COLUMNS = SHOW_VS_BLUE
  ? "minmax(0, 1.2fr) minmax(0, 1.45fr) minmax(0, 0.8fr) minmax(0, 0.8fr)"
  : "minmax(0, 1.3fr) minmax(0, 1.5fr) minmax(0, 0.9fr)";

// Rows in display order, most useful to a visitor first. Each group starts
// with a grey band carrying its label. Blue stays first: it's the benchmark
// for the "vs Blue" column.
const RATE_GROUPS = [
  { label: "Getting cash pesos", keys: ["BLUE", "OFFICIAL", "WU", "CRYPTO"] },
  { label: "Payment methods without an Argentine bank", keys: ["VISA", "AMEX", "MC", "PEANUT", "WANDER", "CACAO"] },
  { label: "Needs an Argentine bank account", keys: ["TAPTAP", "REMITLY", "WISE", "ARQ"] },
  { label: "Other reference rates", keys: ["MEP", "CCL", "TARJETA", "MAYORISTA"] },
];

// Currency bar: pesos per 1 USD (as scraped) or per 1 EUR/GBP/CAD/AUD, converted at the ECB's daily reference rate (static/data/fx_rates.json, from
// app/services/fx_rates.py). Card and money-transfer rates aren't converted (a
// euro card or a transfer from Europe gets its own rate): they're the providers'
// real rates in that currency ("native" in current_rates.json, from
// app/services/native_rates.py). CacaoCash takes euros and pounds but turns them into
// dollars, so there it shows its dollar rate converted, as an estimate. Apps are
// hidden in currencies they don't take.
// The choice is remembered in localStorage; /euro sets ARSRATES_CURRENCY to open
// in euros.
const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"];
const DOLLAR_APPS = { CACAO: ["EUR", "GBP"] };   // app: currencies it takes
const CONVERTIBLE = ["BLUE", "CRYPTO", "OFFICIAL", "MEP", "CCL", "TARJETA", "MAYORISTA"];
const CURRENCY_KEY = "arsrates_currency";
const readCurrency = () => {
  if (CURRENCIES.includes(window.ARSRATES_CURRENCY)) return window.ARSRATES_CURRENCY;
  try {
    const c = localStorage.getItem(CURRENCY_KEY);
    return CURRENCIES.includes(c) ? c : "USD";
  } catch (e) {
    return "USD";
  }
};
let fxPromise = null;   // fx_rates.json, fetched once, only when needed
const loadFx = () => {
  if (!fxPromise) {
    fxPromise = fetch("/static/data/fx_rates.json")
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch((e) => { fxPromise = null; throw e; });
  }
  return fxPromise;
};

// Pesos per 1 `currency`: divide pesos per USD by (currency per USD)
function convertRates(ratesData, currency, fx) {
  if (currency === "USD" || !fx || !fx.latest[currency]) return ratesData;
  const perUsd = fx.latest[currency];
  const div = (v) => (v == null ? v : v / perUsd);
  const rates = {};
  const apps = Object.keys(DOLLAR_APPS).filter((key) => DOLLAR_APPS[key].includes(currency));
  [...CONVERTIBLE, ...apps].forEach((key) => {
    const r = ratesData.rates[key];
    if (!r) return;
    const converted = { ...r };
    if (apps.includes(key)) converted.projected = true;
    ["buy", "sell", "mid", "rate"].forEach((f) => { if (f in r) converted[f] = div(r[f]); });
    rates[key] = converted;
  });
  // What providers really quote in this currency
  Object.assign(rates, (ratesData.native || {})[currency]);
  return { ...ratesData, rates };
}

// Short labels for the table; the full name from the JSON is the tooltip
const SHORT_LABELS = {
  BLUE: "D. Blue",
  WU: "WU",
  VISA: "Visa",
  MC: "MC",
  AMEX: "AMEX",
  TAPTAP: "TapTap",
  REMITLY: "Remitly",
  WISE: "Wise",
  PEANUT: "Peanut",
  WANDER: "Wander",
  CACAO: "Cacao",
  ARQ: "ARQ",
  CRYPTO: "D. Cripto",
  OFFICIAL: "D. Oficial",
  MEP: "D. MEP",
  CCL: "D. CCL",
  TARJETA: "D. Tarjeta",
  MAYORISTA: "D. Mayorista",
};

// Where each rate comes from, shown in its tooltip as "Source: ...". A null URL
// means we calculate it; those link to the "How we get these rates" page.
// Backups when a source is down are on that page (dh_scraper_manager.py).
const RATE_SOURCES = {
  BLUE: ["DolarHoy", "https://dolarhoy.com/cotizaciondolarblue"],
  OFFICIAL: ["dolarapi.com", "https://dolarapi.com"],
  MEP: ["dolarapi.com", "https://dolarapi.com"],
  CCL: ["dolarapi.com", "https://dolarapi.com"],
  CRYPTO: ["dolarapi.com", "https://dolarapi.com"],
  TARJETA: ["dolarapi.com", "https://dolarapi.com"],
  MAYORISTA: ["BCRA (Central Bank of Argentina)", "https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp"],
  WU: ["Western Union", "https://www.westernunion.com/us/en/currency-converter/usd-to-ars-rate.html"],
  VISA: ["Visa", "https://usa.visa.com/support/consumer/travel-support/exchange-rate-calculator.html"],
  MC: ["Mastercard", "https://www.mastercard.com/global/en/personal/get-support/currency-exchange-rate-converter.html"],
  AMEX: ["Estimated from BCRA's A3500", null],
  WISE: ["Wise", "https://wise.com/us/currency-converter/usd-to-ars-rate"],
  REMITLY: ["Remitly", "https://www.remitly.com/us/en/argentina"],
  TAPTAP: ["TapTap Send", "https://www.taptapsend.com/"],
  PEANUT: ["Peanut", "https://peanut.me/"],
  WANDER: ["Wander Wallet", "https://wanderwallet.io/"],
  CACAO: ["CacaoCash", "https://cacaocash.com/fees"],
  ARQ: ["ARQ", "https://www.arqfinance.com/es-AR"],
};

// Links and wording for the other currencies
const CURRENCY_TEXT = {
  EUR: { one: "euro", many: "euros", from: "Germany", site: "de/en", remitly: "de/en" },
  GBP: { one: "pound", many: "pounds", from: "the UK", site: "gb/en", remitly: "gb/en" },
  CAD: { one: "Canadian dollar", many: "Canadian dollars", from: "Canada", site: "ca/en", remitly: "ca/en" },
  AUD: { one: "Australian dollar", many: "Australian dollars", from: "Australia", site: "au/en", remitly: "au/en" },
};
const nativeSource = (rateType, currency) => {
  const t = CURRENCY_TEXT[currency];
  const code = currency.toLowerCase();
  if (rateType === "WU") {
    return [`Western Union (${t.from})`, currency === "GBP"
      ? "https://www.westernunion.com/gb/en/web/send-money/start"
      : `https://www.westernunion.com/${t.site}/currency-converter/${code}-to-ars-rate.html`];
  }
  if (rateType === "WISE") return ["Wise", `https://wise.com/gb/currency-converter/${code}-to-ars-rate`];
  if (rateType === "REMITLY") {
    return [currency === "EUR" ? "Remitly's rate from Germany, via Wise's comparison" : `Remitly (${t.from})`,
      `https://www.remitly.com/${t.remitly}/argentina`];
  }
  return null;
};

// "How we get these rates" (static page on arsrates.com; local on dev). Read
// when the tooltip opens: this file loads before config.js sets APP_CONFIG.
const methodologyUrl = () =>
  ((window.APP_CONFIG && window.APP_CONFIG.FRONTEND_URL) || "https://arsrates.com") + "/methodology";

// Transfer apps pay into an Argentine bank account (CBU) or wallet (CVU), so
// they're out for most visitors: a bank icon by the name, and a line in the tip.
// (WU is the cash-pickup option.)
const NEEDS_LOCAL_ACCOUNT = ["TAPTAP", "REMITLY", "WISE", "ARQ"];
const LOCAL_ACCOUNT_NOTE = "Needs an Argentine bank account (or a wallet like Mercado Pago) to receive the pesos.";
const bankIcon = () =>
  React.createElement(
    "svg",
    { key: "bank", className: "rate-bank-icon", viewBox: "0 0 16 16", role: "img", "aria-label": "Needs an Argentine bank account" },
    [
      React.createElement("title", { key: "t" }, "Needs an Argentine bank account"),
      React.createElement("path", {
        key: "p",
        fill: "currentColor",
        d: "M8 1 1 4.5V6h14V4.5L8 1zM2.5 7h2v5h-2zM7 7h2v5H7zM11.5 7h2v5h-2zM1 13h14v2H1z",
      }),
    ]
  );

// Rates that have a line on the Charts page (history.html reads ?rates=&currency=)
const CHART_RATES = ["BLUE", "MEP", "CCL", "OFFICIAL", "WU", "VISA", "MC", "AMEX"];
const chartsUrl = (rateType, currency) => {
  const params = new URLSearchParams();
  if (rateType) params.set("rates", rateType);
  if (currency && currency !== "USD") params.set("currency", currency);
  const query = params.toString();
  return ((window.APP_CONFIG && window.APP_CONFIG.FRONTEND_URL) || "https://arsrates.com") + "/history" +
    (query ? "?" + query : "");
};

// Shown when a rate name is hovered or tapped: full name and what the rate is
const RATE_INFO = {
  BLUE: ["Dólar Blue", "Informal (street) market rate: what cuevas pay (buy) and charge (sell) for cash dollars."],
  WU: ["Western Union", "Rate for sending dollars to pesos with Western Union. Doesn't include WU's fees."],
  VISA: ["Visa", "Visa sets one rate per day for all card charges in pesos, unlike market rates, which move during the day. Sunday and Monday use Saturday's rate. It follows the previous day's MEP but runs about 6.5% below it. Assumes no foreign transaction fee."],
  MC: ["Mastercard", "Mastercard sets one rate per day, published around 3 PM ET. Until then it's estimated (Est.) from Visa's rate, which MC matches on weekdays. Saturday and Sunday use Friday's rate. Assumes no foreign transaction fee."],
  AMEX: ["American Express", "AMEX uses one rate per day: BCRA's Mayorista (A3500) from 2 business days earlier, with no markup. The charge shows its final dollar amount right away (AMEX used to charge the official rate and refund the difference later). Shown as an estimate (Est.), typically within 0.1% of real charges, unless we have an actual charge for the day."],
  TAPTAP: ["TapTap Send", "Rate for sending dollars to pesos with TapTap Send (US to Argentina). Doesn't include fees."],
  REMITLY: ["Remitly", "Remitly's standard rate (not the first-transfer promo rate). Doesn't include fees."],
  WISE: ["Wise", "Rate for sending dollars to pesos with Wise. Doesn't include fees."],
  PEANUT: ["Peanut", "App for paying Mercado Pago QR codes from a balance you load with dollars, euros or stablecoins (USDC, USDT); no Argentine bank account needed, but it asks for an ID check. Peanut says the rate includes the conversion and QR payments have no other fee."],
  CACAO: ["CacaoCash", "App for paying Argentine QR codes and sending pesos to an alias, CBU or CVU from a dollar balance; no DNI or Argentine bank account needed, but it checks your passport. This is the rate after its 2.5% fee on every payment. It doesn't count the 0.5% to 1.5% cashback CacaoCash advertises."],
  WANDER: ["Wander Wallet", "App for paying in pesos by QR code or bank transfer from a balance you load by bank transfer (dollars or euros), Revolut or USDC; no Argentine bank account needed. Doesn't include fees: loading from a US bank costs $2 + 0.3%, each payment $0.20."],
  ARQ: ["ARQ", "App (formerly DolarApp) that holds dollars as USDC: the rate for turning them into pesos in your Argentine bank account. Doesn't include fees."],
  CRYPTO: ["Dólar Cripto", "The crypto dollar: what dollar stablecoins (like USDT) cost in pesos on Argentine crypto exchanges."],
  OFFICIAL: ["Dólar Oficial", "Official retail rate at banks."],
  MEP: ["Dólar MEP (Bolsa)", "Legal rate for buying or selling dollars through bonds in a local brokerage account."],
  CCL: ["Dólar CCL (Contado con liquidación)", "Rate for moving dollars into or out of Argentina through securities (bonds, CEDEARs) settled abroad."],
  TARJETA: ["Dólar Tarjeta", "The official rate plus the 30% tax on card spending abroad: roughly what a foreign-currency charge costs on an Argentine card paid in pesos."],
  MAYORISTA: ["Dólar Mayorista (A3500)", "BCRA's wholesale reference rate, published on business days around 4 PM. Shows the latest published value."],
};

// Explanations that differ in the other currencies (null = same as for dollars)
const nativeInfo = (rateType, currency, estimated) => {
  const { one, many, from } = CURRENCY_TEXT[currency];
  if (rateType in DOLLAR_APPS && estimated) {
    const [name, text] = RATE_INFO[rateType];
    return [name, `${text} Estimate: this is the app's dollar rate converted at the ECB rate. Your ${many} are turned into US dollars before you spend them, so you may get about 1% less.`];
  }
  switch (rateType) {
    case "BLUE":
      return [`Dólar Blue in ${many} (estimate)`, `The dólar blue converted at the ECB rate. No one publishes a reliable street price for ${one} bills, and exchange houses may pay less for them than this, so ask before you change.`];
    case "WU":
      return ["Western Union", `Rate for sending ${many} to pesos with Western Union from ${from}.${currency === "EUR" ? " It was the same from the Netherlands, Spain, France and Italy when we checked." : ""} Doesn't include WU's fees.`];
    case "VISA":
      return ["Visa", `Visa's rate for a card billed in ${many}. One rate per day for all card charges in pesos; Sunday and Monday use Saturday's rate. Assumes no foreign transaction fee.`];
    case "MC":
      return ["Mastercard", `Mastercard's rate for a card billed in ${many}, published around 3 PM ET. Until then it's estimated (Est.) from Visa's rate. Saturday and Sunday use Friday's rate. Assumes no foreign transaction fee.`];
    case "TAPTAP":
      return ["TapTap Send", `Rate for sending ${many} to pesos with TapTap Send. Doesn't include fees.`];
    case "REMITLY":
      return ["Remitly", `Remitly's standard rate for sending ${many} from ${from}.${currency === "EUR" ? " Other euro countries can differ by about 0.5%." : ""} Doesn't include fees.`];
    case "WANDER":
      return ["Wander Wallet", "App for paying in pesos by QR code or bank transfer from a euro balance you load by bank transfer or Revolut; no Argentine bank account needed. Doesn't include fees: each payment costs $0.20, and loading may cost something too."];
    case "WISE":
      return ["Wise", `Rate for sending ${many} to pesos with Wise. Doesn't include fees.`];
    default:
      return null;
  }
};

// "vs Blue" compares each row with Blue buy (compra): what a cueva pays for a
// dollar, the benchmark for someone turning dollars into pesos. Buy/sell rows
// use their own buy price so both sides match. Not shown for Blue itself or for
// Tarjeta (what card charges cost in pesos, not a rate you can sell dollars at).
const NO_VS_BLUE = ["BLUE", "TARJETA"];

// Gaps smaller than this stay grey: too small to call better or worse
const VS_BLUE_NEUTRAL_PCT = 0.5;

// Colored by +/- sign only, no arrows: arrows in the 24h column mean the rate
// moved; this column is a gap to Blue right now. Above Blue (green) is a better
// deal for someone turning dollars into pesos.
const VsBlueDisplay = ({ rateType, rateInfo, blueBuy }) => {
  const value = "buy" in rateInfo ? rateInfo.buy : rateInfo.rate;
  let text = "−";
  let className = "text-muted";
  if (NO_VS_BLUE.includes(rateType)) {
    text = "—";
  } else if (value != null && blueBuy) {
    const pct = ((value - blueBuy) / blueBuy) * 100;
    const sign = pct >= 0.05 ? "+" : pct <= -0.05 ? "−" : "";
    text = `${sign}${Math.abs(pct).toFixed(1)}%`;
    // An estimated rate (MC before it's published, AMEX) stays grey
    if (!rateInfo.projected && Math.abs(pct) >= VS_BLUE_NEUTRAL_PCT) {
      className = pct > 0 ? "text-success" : "text-danger";
    }
  }

  return React.createElement(
    "div",
    {
      style: {
        width: "100%",
        paddingLeft: "8px",
        fontSize: "0.8rem",
        whiteSpace: "nowrap",
        // An estimated rate (MC before it's published, AMEX) gives an estimated comparison
        fontStyle: rateInfo.projected ? "italic" : "normal",
      },
      className,
    },
    text
  );
};

const RateDisplay = ({ rateType, rateInfo, label, feedTimestamp, blueBuy, currency }) => {
  // Rate-name tooltip: opens on hover, or on tap (phones have no hover)
  const [showInfo, setShowInfo] = useState(false);
  if (!rateInfo) return null;

  // Only today's values are sent; show the time of one that stopped updating
  const staleAsOf =
    rateInfo.as_of &&
    feedTimestamp &&
    new Date(feedTimestamp) - new Date(rateInfo.as_of) > STALE_AFTER_MS
      ? new Date(rateInfo.as_of).toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
          timeZone: "America/Argentina/Buenos_Aires",
        })
      : null;

  const displayRate = () => {
    // Check if rate is a buy/sell pair
    if ("buy" in rateInfo && "sell" in rateInfo) {
      // Handle null values in buy/sell rates
      if (rateInfo.buy === null && rateInfo.sell === null) {
        return React.createElement(
          "div",
          {
            style: {
              fontSize: "0.95rem",
              whiteSpace: "nowrap",
            },
          },
          "Not Available"
        );
      }

      // Format the buy/sell display
      const buyValue = rateInfo.buy !== null ? rateInfo.buy.toFixed(0) : "-";
      const sellValue = rateInfo.sell !== null ? rateInfo.sell.toFixed(0) : "-";

      return React.createElement(
        "div",
        {
          style: {
            fontSize: "1.2rem",
            fontWeight: "600",
            whiteSpace: "nowrap",
          },
        },
        `${buyValue}/${sellValue}`
      );
    } else {
      // Handle single rate value
      if (rateInfo.rate === null) {
        return React.createElement(
          "div",
          {
            style: {
              fontSize: "0.95rem",
              whiteSpace: "nowrap",
            },
          },
          "Not Available"
        );
      }

      const rateValue = React.createElement(
        "div",
        {
          style: {
            fontSize: "1.2rem",
            fontWeight: "600",
            whiteSpace: "nowrap",
          },
          key: "value",
        },
        rateInfo.rate.toFixed(0)
      );

      if (!staleAsOf) return rateValue;

      return React.createElement("div", null, [
        rateValue,
        React.createElement(
          "div",
          {
            style: {
              fontSize: "0.75rem",
            },
            className: "text-muted",
            key: "asof",
          },
          `as of ${staleAsOf}`
        ),
      ]);
    }
  };

  // null = no link (AMEX); missing = DolarHoy
  const source = (currency !== "USD" && nativeSource(rateType, currency)) || RATE_SOURCES[rateType];
  const info = (currency !== "USD" && nativeInfo(rateType, currency, rateInfo.projected)) || RATE_INFO[rateType];

  return React.createElement(
    "div",
    {
      className: "list-group-item py-1",
      // Keep an open tooltip above the rows below it
      style: showInfo ? { zIndex: 5 } : undefined,
    },
    React.createElement(
      "div",
      {
        style: {
          display: "grid",
          width: "100%",
          gridTemplateColumns: GRID_COLUMNS,
          gap: "0",
          alignItems: "center",
        },
      },
      [
        React.createElement(
          "div",
          {
            key: "label",
            style: {
              width: "100%",
              fontSize: "0.95rem",
              color: "#374151",
              fontWeight: "500",
              paddingLeft: "8px",
              display: "flex",
              alignItems: "center",
              whiteSpace: "nowrap",
            },
            className: info ? "rate-label" : undefined,
            title: info ? undefined : label,
            tabIndex: info ? 0 : undefined,
            onMouseEnter: info ? () => setShowInfo(true) : undefined,
            onMouseLeave: info ? () => setShowInfo(false) : undefined,
            // Not a toggle: a tap fires mouseenter first, which already opened it.
            // Tapping elsewhere (blur) or moving the mouse away closes it.
            onClick: info ? () => setShowInfo(true) : undefined,
            onBlur: info
              ? (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setShowInfo(false); }
              : undefined,
          },
          [
            React.createElement(
              "span",
              { key: "name", className: info ? "rate-label-name" : undefined },
              SHORT_LABELS[rateType] || label
            ),
            NEEDS_LOCAL_ACCOUNT.includes(rateType) && bankIcon(),
            rateInfo.projected &&
              React.createElement(
                "span",
                {
                  key: "proj",
                  style: {
                    fontSize: "0.75rem",
                    fontWeight: "normal",
                    marginLeft: "4px",
                  },
                  className: "text-muted",
                },
                "(Est.)"
              ),
            info &&
              showInfo &&
              React.createElement(
                "div",
                { key: "tip", className: "rate-tip", role: "tooltip" },
                [
                  React.createElement("strong", { key: "n" }, info[0]),
                  React.createElement("div", { key: "d" }, info[1]),
                  NEEDS_LOCAL_ACCOUNT.includes(rateType) &&
                    React.createElement("div", { key: "need", className: "rate-tip-need" }, [
                      bankIcon(),
                      " " + LOCAL_ACCOUNT_NOTE,
                    ]),
                  source &&
                    React.createElement("div", { key: "s", className: "rate-tip-source" }, [
                      "Source: ",
                      source[1]
                        ? React.createElement("a", { key: "a", href: source[1], target: "_blank", rel: "noopener" }, `${source[0]} ↗`)
                        : React.createElement("a", { key: "a", href: methodologyUrl() }, source[0]),
                    ]),
                  CHART_RATES.includes(rateType) &&
                    React.createElement("div", { key: "c", className: "rate-tip-source" },
                      React.createElement("a", { href: chartsUrl(rateType, currency) }, "See chart →")),
                ]
              ),
          ]
        )

        ,
        React.createElement(
          "div",
          {
            key: "rate",
            style: {
              width: "100%",
              textAlign: "right",
              paddingRight: "8px",
            },
          },
          React.createElement("div", { className: "rate-link" }, displayRate())
        ),
        React.createElement(RateChangeDisplay, {
          key: "change",
          change: rateInfo.change_24h,
        }),
        SHOW_VS_BLUE &&
          React.createElement(VsBlueDisplay, {
            key: "vsblue",
            rateType,
            rateInfo,
            blueBuy,
          }),
      ]
    )
  );
};

// "● Updated 4 min ago · Oct 6, 8:00 AM ARG". The dot is green while the data
// is fresh (runs are 15 min apart by day, hourly at night) and grey once stale.
const STALE_DOT_AFTER_MIN = 90;
// Rates run every 15 min from 07:00 to 20:59 ARG and hourly otherwise. Rates
// older than two runs' worth (plus a few minutes for the Pages deploy) mean the
// static file on arsrates.com missed an update: ask the API instead.
const API_FALLBACK_EVERY_MS = 5 * 60 * 1000;
function ratesLookStale(shownMs) {
  if (!shownMs) return true;  // nothing loaded (the static file failed)
  const argHour = Number(new Date(shownMs).toLocaleString("en-US", {
    hour: "numeric", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires",
  }));
  const runEveryMin = argHour >= 7 && argHour <= 20 ? 15 : 60;
  return Date.now() - shownMs > (2 * runEveryMin + 10) * 60 * 1000;
}

function paintFreshness() {
  const el = document.getElementById("last-updated");
  const timestamp = window.__ratesTimestamp;
  if (!el || !timestamp) return;
  const when = new Date(timestamp);
  const mins = Math.max(0, Math.round((Date.now() - when) / 60000));
  const ago = mins < 1 ? "just now"
    : mins < 60 ? `${mins} min ago`
    : mins < 48 * 60 ? `${Math.round(mins / 60)} h ago`
    : `${Math.round(mins / 1440)} days ago`;
  const exact = when.toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const dot = document.createElement("span");
  dot.className = "live-dot" + (mins > STALE_DOT_AFTER_MIN ? " stale" : "");
  el.replaceChildren(dot, `Updated ${ago} · ${exact} ARG`);
}

// "Quick comparison" popup: what a 100,000-peso bill costs in US dollars each way,
// at the rates the table has loaded. Opened by the link next to the currency
// selector, or by any link to the home page with #compare.
const COMPARE_PESOS = 100000;
const WU_TYPICAL_FEE = 0.07; // about $35 on $500 by debit card, the most common fee from the US
const COMPARE_ROWS = [
  // [key, label, rate used]
  ["WU", "Western Union", (r) => r.rate],
  ["AMEX", "AMEX", (r) => r.rate],
  ["BLUE", "Cash dollars (Blue buy)", (r) => r.buy],
  ["VISA", "Visa", (r) => r.rate],
  ["MC", "Mastercard", (r) => r.rate],
];
const formatUsd = (n) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const QuickCompare = ({ rates, onClose }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("modal-open");
    const closeBtn = document.getElementById("compareClose");
    if (closeBtn) closeBtn.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("modal-open");
    };
  }, []);

  const rows = COMPARE_ROWS.map(([key, label, pick]) => {
    const info = rates[key];
    const rate = info ? pick(info) : null;
    const ok = typeof rate === "number" && rate > 0;
    return { key, label, rate: ok ? rate : null, cost: ok ? COMPARE_PESOS / rate : null,
             est: !!(info && info.projected) };
  }).sort((a, b) => (a.cost === null) - (b.cost === null) || a.cost - b.cost);

  const e = React.createElement;
  const body = e("div", { className: "modal-body" }, [
    e("p", { key: "intro", className: "mb-2" },
      "In US dollars at the current rates, cheapest first."),
    e("table", { key: "t", className: "table table-sm mb-3 compare-table" }, [
      e("thead", { key: "h" }, e("tr", null, [
        e("th", { key: "a", scope: "col" }, "How you pay"),
        e("th", { key: "b", scope: "col", className: "text-end" }, "Current rate"),
        e("th", { key: "c", scope: "col", className: "text-end" }, "Cost (US$)"),
      ])),
      e("tbody", { key: "b" }, rows.map((r) => e("tr", { key: r.key }, [
        e("td", { key: "a" }, r.label + (r.est ? " (est.)" : "")),
        e("td", { key: "b", className: "text-end" }, r.rate ? r.rate.toFixed(0) : "-"),
        e("td", { key: "c", className: "text-end" },
          r.cost === null
            ? e("span", { className: "text-muted" }, "not available")
            : r.key === "WU"
            ? [e("span", { key: "v" }, formatUsd(r.cost)),
               e("div", { key: "f", className: "small text-muted" },
                 `(${formatUsd(r.cost * (1 + WU_TYPICAL_FEE))} with 7% fee)`)]
            : formatUsd(r.cost)),
      ]))),
    ]),
    e("ul", { key: "n", className: "small text-muted mb-0 ps-3" }, [
      e("li", { key: "wu" }, [
        "Western Union is shown before its fee. 7% is the usual fee from the US ($35 on $500 by debit card); " +
        "paying in person or from a bank account, or some accounts, cost less. ",
        e("a", { key: "l", href: frontendUrl("/western-union-vs-cash") }, "WU vs cash"),
      ]),
      e("li", { key: "cash" },
        "Cash: US$100 bills in the current design, changed at an exchange house at the Blue buy rate."),
      e("li", { key: "cards" },
        "Cards assume no foreign transaction fee. (est.) means an estimate until the day's rate is out."),
    ]),
  ]);

  return ReactDOM.createPortal(
    e(React.Fragment, null, [
      e("div", { key: "bd", className: "modal-backdrop fade show" }),
      e("div", {
        key: "m",
        className: "modal fade show d-block",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "compareTitle",
        tabIndex: -1,
        onClick: (ev) => { if (ev.target === ev.currentTarget) onClose(); },
      }, e("div", { className: "modal-dialog modal-dialog-centered modal-dialog-scrollable" },
        e("div", { className: "modal-content" }, [
          e("div", { key: "h", className: "modal-header" }, [
            e("h2", { key: "t", className: "modal-title h5", id: "compareTitle" }, "What a 100,000-peso bill costs"),
            e("button", { key: "x", id: "compareClose", type: "button", className: "btn-close",
                          "aria-label": "Close", onClick: onClose }),
          ]),
          body,
        ]))),
    ]),
    document.body
  );
};

const frontendUrl = (path) =>
  ((window.APP_CONFIG && window.APP_CONFIG.FRONTEND_URL) || "https://arsrates.com") + path;

const RatesContainer = () => {
  const [showCompare, setShowCompare] = useState(() => window.location.hash === "#compare");
  const [ratesData, setRatesData] = useState(null);
  const [currency, setCurrency] = useState(readCurrency);
  const [fx, setFx] = useState(null);
  const [fxError, setFxError] = useState(false);

  useEffect(() => {
    const onHash = () => { if (window.location.hash === "#compare") setShowCompare(true); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(CURRENCY_KEY, currency); } catch (e) { /* storage blocked */ }
    // The heading names the currency shown; back to the page's own text for its default
    const title = document.querySelector(".home-title");
    if (title) {
      title.dataset.original = title.dataset.original || title.textContent;
      title.textContent = currency === (window.ARSRATES_CURRENCY || "USD")
        ? title.dataset.original
        : `Current ${currency} to Peso (ARS) Rates`;
    }
    // The "Charts" link under the table opens the charts in the same currency
    const chartsLink = document.getElementById("chartsLink");
    if (chartsLink) chartsLink.href = chartsUrl(null, currency);
    if (currency === "USD" || fx) return;
    loadFx().then((data) => { setFx(data); setFxError(false); }).catch(() => setFxError(true));
  }, [currency]);

  useEffect(() => {
    // On arsrates.com the rates come from the static file that each run publishes
    // to GitHub Pages. If a Pages deploy fails (GitHub outage), that file goes
    // stale, so we also ask the API, at most every API_FALLBACK_EVERY_MS, and
    // show whichever copy is newer. Elsewhere (api.arsrates.com, dev) it's the API.
    const onStaticSite = window.location.hostname === 'arsrates.com';
    const apiUrl = `${window.APP_CONFIG?.API_URL || 'https://api.arsrates.com'}/api/rates`;
    let shownMs = 0;      // timestamp of the rates on screen
    let lastApiTry = 0;

    const getJson = async (url) => {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Failed to fetch rates from ${url}: ${response.status}`);
      return response.json();
    };

    const show = (data) => {
      const ms = Date.parse(data?.timestamp);
      if (!ms || ms <= shownMs) return;  // never replace newer rates with older ones
      shownMs = ms;
      setRatesData(data);
      window.__ratesTimestamp = data.timestamp;
      paintFreshness();
      // Keep "N min ago" current between updates
      if (!window.__freshnessTimer) {
        window.__freshnessTimer = setInterval(paintFreshness, 60 * 1000);
      }
    };

    const fetchRates = async () => {
      if (!onStaticSite) {
        try { show(await getJson(apiUrl)); } catch (error) { console.error("Error loading rates:", error); }
        return;
      }
      try {
        show(await getJson('/static/data/current_rates.json'));
      } catch (error) {
        console.error("Error loading rates:", error);
      }
      if (ratesLookStale(shownMs) && Date.now() - lastApiTry >= API_FALLBACK_EVERY_MS) {
        lastApiTry = Date.now();
        try { show(await getJson(apiUrl)); } catch (error) { console.error("API fallback failed:", error); }
      }
    };

    fetchRates();
    const interval = setInterval(fetchRates, 15000); // Check every 15 seconds
    return () => clearInterval(interval);
  }, []);

  // The rates written into the page at deploy (rates_html.py) stay until the live
  // table is ready, and stay if it can't load
  useEffect(() => {
    const prewritten = document.getElementById("rates-static");
    if (ratesData && prewritten) prewritten.remove();
  }, [ratesData]);

  if (!ratesData) {
    const prewritten = document.getElementById("rates-static");
    if (prewritten && prewritten.children.length) return null;
    return React.createElement(
      "div",
      {
        className: "alert alert-info",
      },
      "Loading rates..."
    );
  }

  const headerCell = (key, text, extraStyle = {}, title) =>
    React.createElement(
      "div",
      {
        key,
        style: {
          width: "100%",
          fontSize: "0.7rem",
          fontWeight: "600",
          letterSpacing: "0.04em",
          color: "inherit",
          whiteSpace: "nowrap",
          ...extraStyle,
        },
        title,
      },
      text
    );

  const headers = React.createElement(
    "div",
    {
      className: "list-group-item py-2 rates-header",
      style: { width: "100%" },
    },
    React.createElement(
      "div",
      {
        style: {
          display: "grid",
          width: "100%",
          gridTemplateColumns: GRID_COLUMNS,
          gap: "0",
          alignItems: "center",
        },
      },
      [
        headerCell("type", "RATE TYPE", { paddingLeft: "8px" }),
        headerCell("value", "BUY/SELL", { textAlign: "right", paddingRight: "8px" }),
        headerCell("change", "VS 24H", { paddingLeft: "8px" }),
        SHOW_VS_BLUE &&
          headerCell("vsblue", "VS BLUE", { paddingLeft: "8px" },
                     "Compared with Dólar Blue buy (compra)"),
      ]
    )
  );

  // Converted copy for another currency (until fx loads, USD stays shown)
  const converting = currency !== "USD" && fx && fx.latest[currency];
  const shown = converting ? convertRates(ratesData, currency, fx) : ratesData;
  const hasNative = !!(converting && (ratesData.native || {})[currency]);
  // In other currencies only the converted and native rows are left; empty groups go
  const groups = converting
    ? RATE_GROUPS.map((g) => ({ ...g, keys: g.keys.filter((k) => shown.rates[k]) })).filter((g) => g.keys.length)
    : RATE_GROUPS;

  const fxDate = converting
    ? new Date(fx.date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    : null;
  const currencyRow = React.createElement(
    "div",
    { className: "list-group-item d-block py-2 small", key: "currency", style: { width: "100%" } },
    React.createElement("div", { key: "bar", className: "currency-bar", role: "group", "aria-label": "Currency" },
      CURRENCIES.map((c) => React.createElement("button", {
        key: c,
        type: "button",
        className: "currency-btn",
        "aria-pressed": c === currency,
        onClick: () => setCurrency(c),
      }, c))),
    React.createElement("div", { key: "info", className: "d-flex flex-wrap align-items-center gap-2 mt-2" }, [
      React.createElement("span", { key: "l" }, `Pesos per 1 ${converting ? currency : "USD"}`),
      currency !== "USD" && !converting && React.createElement(
        "span",
        { key: "n", className: "text-muted" },
        fxError ? "Couldn't load exchange rates; showing USD." : "Loading exchange rates…"
      ),
      // Cards and WU quote US dollars, so the comparison only applies in USD
      currency === "USD" && React.createElement(
        "a",
        {
          key: "compare",
          className: "ms-auto",
          href: "#compare",
          title: "What a 100,000-peso bill costs with each way to pay",
          onClick: (ev) => { ev.preventDefault(); setShowCompare(true); },
        },
        "Quick comparison"
      ),
    ])
  );

  // Under the table: which rates are real in this currency and which are converted
  const currencyNote = converting && React.createElement(
    "div",
    { key: "note", className: "list-group-item d-block py-2 small text-muted currency-note" },
    (hasNative ? `WU, card and transfer rates are real ${currency} rates. ` : "") +
      `D. rates${shown.rates.CACAO ? " and Cacao" : ""} are dollar rates converted at the ECB rate of ${fxDate} (1 ${currency} = ${(1 / fx.latest[currency]).toFixed(4)} USD), with their 24h change in USD terms.`
  );

  const closeCompare = () => {
    setShowCompare(false);
    if (window.location.hash === "#compare") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  };

  const rowFor = (rateType) =>
    React.createElement(RateDisplay, {
      key: rateType,
      rateType,
      rateInfo: shown.rates[rateType],
      label: ratesData.labels[rateType],
      feedTimestamp: ratesData.timestamp,
      blueBuy: shown.rates.BLUE && shown.rates.BLUE.buy,
      currency: converting ? currency : "USD",
    });

  const rows = groups.flatMap((group) => [
    React.createElement("div", { key: `band-${group.label}`, className: "rates-band" }, group.label),
    ...group.keys.map(rowFor),
  ]);

  return React.createElement(
    "div",
    {
      // Fill the column (.rates-wrap sets the width). Auto margins would shrink
      // it to its content inside the list-group's flex layout.
      style: {
        width: "100%",
      },
      className: "rates-container",
    },
    [
      currencyRow,
      headers,
      ...rows,
      currencyNote,
      showCompare && React.createElement(QuickCompare, { key: "compare", rates: ratesData.rates, onClose: closeCompare }),
    ]
  );
};

// Add ErrorBoundary class after RatesContainer
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Rate display error:', error);
  }

  render() {
    if (this.state.hasError) {
      return React.createElement(
        "div",
        { className: "alert alert-warning" },
        "Error displaying rates. Please refresh the page."
      );
    }
    return this.props.children;
  }
}

// Create App component that wraps RatesContainer with ErrorBoundary
const App = () => {
  return React.createElement(
    ErrorBoundary,
    null,
    React.createElement(RatesContainer)
  );
};

// Replace the original export with App
window.RatesContainer = App;