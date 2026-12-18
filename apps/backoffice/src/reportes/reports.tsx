import { useEffect, useState } from 'react';
import { BackofficeSelect } from '../compartido/backoffice-select';
import { LoadingStatus } from '../compartido/backoffice-feedback';
import { request } from '../ventas/sales';
import './reports.css';

type Totals = {
  soldCents: number;
  paidCents: number;
  balanceCents: number;
  sales: number;
  units: number;
  averageCents: number;
};
type Period = { from: string; to: string; totals: Totals };
type Report = {
  current: Period & {
    trend: { day: string; soldCents: number; paidCents: number }[];
    channels: {
      channel: string;
      sales: number;
      units: number;
      soldCents: number;
      paidCents: number;
    }[];
    products: { name: string; units: number; cents: number }[];
    sales: {
      id: number;
      channel: string;
      station: number;
      createdAt: string;
      totalCents: number;
      units: number;
      balanceCents: number | null;
    }[];
    payments: {
      saleId: number;
      cents: number;
      createdAt: string;
      method: string;
      sale: { channel: string; station: number };
    }[];
  };
  comparison?: Period;
};
type Range = { from: string; to: string };
const zone = 'America/Argentina/Buenos_Aires';
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const displayDate = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeZone: zone,
});
const displayTime = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: zone,
});
const pesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});
const numbers = new Intl.NumberFormat('es-AR');
const money = (value: number) => pesos.format(value / 100);
const yyyy = (date: Date) => date.toISOString().slice(0, 10);
const asDate = (date: string) => new Date(date + 'T12:00:00Z');
const move = (date: string, days: number) => {
  const result = asDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return yyyy(result);
};
const length = ({ from, to }: Range) =>
  Math.round((+asDate(to) - +asDate(from)) / 86400000) + 1;
const span = ({ from, to }: Range) =>
  displayDate.format(asDate(from)) + ' – ' + displayDate.format(asDate(to));
const channelName = (value: string) =>
  value === 'tiktok'
    ? 'TikTok Live'
    : value === 'pos'
      ? 'Punto de venta'
      : 'Todos';
const metrics: { key: keyof Totals; label: string; currency?: boolean }[] = [
  { key: 'soldCents', label: 'Total vendido', currency: true },
  { key: 'paidCents', label: 'Total cobrado', currency: true },
  { key: 'balanceCents', label: 'Saldo pendiente actual', currency: true },
  { key: 'sales', label: 'Ventas' },
  { key: 'units', label: 'Prendas' },
  { key: 'averageCents', label: 'Ticket promedio', currency: true },
];

function preset(mode: string): Range {
  const to = day.format();
  const weekday = asDate(to).getUTCDay();
  return {
    to,
    from:
      mode === 'week'
        ? move(to, -((weekday + 6) % 7))
        : mode === 'month'
          ? to.slice(0, 7) + '-01'
          : mode === 'year'
            ? to.slice(0, 4) + '-01-01'
            : to,
  };
}

function monthBack(value: string, months: number) {
  const date = asDate(value);
  const number = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(number, last));
  return yyyy(date);
}

function exportReport(
  report: Report['current'],
  scope: { channel: string; station: string },
) {
  const amount = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
  const rows = [
    ['Período', report.from, report.to],
    ['Canal', channelName(scope.channel)],
    ['Puesto', scope.station ? 'POS ' + scope.station : 'Todos'],
    ['Indicador', 'Valor'],
    ...metrics.map(({ key, label, currency }) => [
      label,
      currency ? amount(report.totals[key]) : report.totals[key],
    ]),
    [],
    [
      'Tipo',
      'Ticket',
      'Fecha y hora',
      'Canal',
      'Puesto',
      'Prendas',
      'Total vendido',
      'Saldo actual',
      'Cobrado',
      'Método de pago',
    ],
    ...report.sales.map((sale) => [
      'Venta',
      sale.id,
      displayTime.format(new Date(sale.createdAt)),
      channelName(sale.channel),
      sale.station,
      sale.units,
      amount(sale.totalCents),
      sale.balanceCents === null ? '—' : amount(sale.balanceCents),
      '',
      '',
    ]),
    ...report.payments.map((payment) => [
      'Cobro',
      payment.saleId,
      displayTime.format(new Date(payment.createdAt)),
      channelName(payment.sale.channel),
      payment.sale.station,
      '',
      '',
      '',
      amount(payment.cents),
      payment.method,
    ]),
  ];
  const csv = rows
    .map((row) =>
      row
        .map((value) => '"' + String(value).replace(/"/g, '""') + '"')
        .join(';'),
    )
    .join('\r\n');
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'reporte-ventas-' + report.from + '-a-' + report.to + '.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Reports() {
  const [mode, setMode] = useState('month');
  const [range, setRange] = useState(() => preset('month'));
  const [channel, setChannel] = useState('');
  const [station, setStation] = useState('');
  const [compare, setCompare] = useState('none');
  const [manual, setManual] = useState(() => preset('month'));
  const [applied, setApplied] = useState(() => ({
    range: preset('month'),
    channel: '',
    station: '',
    comparison: undefined as Range | undefined,
  }));
  const [report, setReport] = useState<Report>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [ranking, setRanking] = useState<'units' | 'cents'>('units');
  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({
      ...applied.range,
      channel: applied.channel,
      station: applied.station,
    });
    if (applied.comparison) {
      query.set('compareFrom', applied.comparison.from);
      query.set('compareTo', applied.comparison.to);
    }
    void request<Report>('reports?' + query)
      .then((result) => {
        if (current) setReport(result);
      })
      .catch((cause: Error) => {
        if (current) setError(cause.message);
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [applied]);

  const data = report?.current;
  const previous = report?.comparison;
  const trend = new Map<string, { soldCents: number; paidCents: number }>();
  data?.trend.forEach((point, index) => {
    const label =
      data.trend.length > 92
        ? point.day.slice(0, 7)
        : data.trend.length > 31
          ? (data.trend[index - (index % 7)]?.day ?? point.day)
          : point.day;
    const bucket = trend.get(label) ?? { soldCents: 0, paidCents: 0 };
    bucket.soldCents += point.soldCents;
    bucket.paidCents += point.paidCents;
    trend.set(label, bucket);
  });
  const maximum = Math.max(
    1,
    ...[...trend.values()].flatMap((point) => [
      point.soldCents,
      point.paidCents,
    ]),
  );
  const products = [...(data?.products ?? [])]
    .sort(
      (a, b) =>
        b[ranking] - a[ranking] || a.name.localeCompare(b.name, 'es-AR'),
    )
    .slice(0, 5);

  return (
    <section className="orders-table backoffice-stack sales-reports">
      <form
        className="backoffice-stack report-options"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            range.from > range.to ||
            (compare === 'custom' && manual.from > manual.to)
          ) {
            setError('Revisá el orden de las fechas.');
            return;
          }
          const comparison =
            compare === 'custom'
              ? manual
              : compare === 'year'
                ? {
                    from: monthBack(range.from, 12),
                    to: monthBack(range.to, 12),
                  }
                : compare === 'previous'
                  ? mode === 'month'
                    ? {
                        from: monthBack(range.from, 1),
                        to: monthBack(range.to, 1),
                      }
                    : mode === 'year'
                      ? {
                          from: monthBack(range.from, 12),
                          to: monthBack(range.to, 12),
                        }
                      : {
                          from: move(range.from, -length(range)),
                          to: move(range.from, -1),
                        }
                  : undefined;
          setBusy(true);
          setError('');
          setReport(undefined);
          setApplied({ range, channel, station, comparison });
        }}
      >
        <div className="sales-cart-actions">
          {[
            ['today', 'Hoy'],
            ['week', 'Esta semana'],
            ['month', 'Este mes'],
            ['year', 'Este año'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => {
                setMode(value ?? 'month');
                setRange(preset(value ?? 'month'));
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="sales-summary-filters">
          <label>
            Desde
            <input
              type="date"
              required
              value={range.from}
              onChange={(event) => {
                setMode('custom');
                setRange({ ...range, from: event.target.value });
              }}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              required
              value={range.to}
              onChange={(event) => {
                setMode('custom');
                setRange({ ...range, to: event.target.value });
              }}
            />
          </label>
          <BackofficeSelect
            label="Canal"
            value={channel}
            onChange={setChannel}
            options={['', 'pos', 'tiktok'].map((value) => ({
              value,
              label: channelName(value),
            }))}
          />
          <BackofficeSelect
            label="Puesto"
            value={station}
            onChange={setStation}
            options={['', '1', '2', '3', '4'].map((value) => ({
              value,
              label: value ? 'POS ' + value : 'Todos',
            }))}
          />
          <BackofficeSelect
            label="Comparar con"
            value={compare}
            onChange={setCompare}
            options={[
              { value: 'none', label: 'Sin comparación' },
              { value: 'previous', label: 'Período anterior' },
              { value: 'year', label: 'Mismo período del año pasado' },
              { value: 'custom', label: 'Rango personalizado' },
            ]}
          />
          {compare === 'custom' && (
            <>
              <label>
                Comparación desde
                <input
                  type="date"
                  required
                  value={manual.from}
                  onChange={(event) =>
                    setManual({ ...manual, from: event.target.value })
                  }
                />
              </label>
              <label>
                Comparación hasta
                <input
                  type="date"
                  required
                  value={manual.to}
                  onChange={(event) =>
                    setManual({ ...manual, to: event.target.value })
                  }
                />
              </label>
            </>
          )}
        </div>
        <div className="sales-cart-actions">
          <button className="shipping-primary" type="submit" disabled={busy}>
            Generar reporte
          </button>
          <button type="button" disabled={!data} onClick={() => window.print()}>
            Imprimir resumen
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => {
              if (data) exportReport(data, applied);
            }}
          >
            Descargar CSV para Excel
          </button>
        </div>
      </form>
      {busy && <LoadingStatus>Cargando reporte…</LoadingStatus>}
      {error && <p role="alert">{error}</p>}
      {data && (
        <article className="report-sheet backoffice-stack">
          <header>
            <h2>Reporte de ventas · -Bla +Amor</h2>
            <p>
              {span(data)} · {channelName(applied.channel)}
              {applied.station && ' · POS ' + applied.station}
            </p>
            {previous && <p>Comparado con {span(previous)}</p>}
          </header>
          <dl className="payment-metrics">
            {metrics.map(({ key, label, currency }) => {
              const format = currency ? money : numbers.format;
              const baseline = previous?.totals[key];
              const change =
                baseline === undefined
                  ? undefined
                  : data.totals[key] - baseline;
              return (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{format(data.totals[key])}</dd>
                  {change !== undefined && (
                    <small>
                      {change > 0 ? '+' : ''}
                      {format(change)}
                      {baseline
                        ? ' · ' +
                          (change > 0 ? '+' : '') +
                          ((change / baseline) * 100).toLocaleString('es-AR', {
                            maximumFractionDigits: 1,
                          }) +
                          '%'
                        : ''}
                    </small>
                  )}
                </div>
              );
            })}
          </dl>
          <p className="report-note">
            Las ventas se agrupan por fecha de venta y los cobros por fecha de
            pago. El saldo muestra lo que falta cobrar hoy de las ventas del
            período. Las cancelaciones y reservas TikTok sin verificar quedan
            fuera.
          </p>
          <section>
            <h3>
              Evolución ·{' '}
              {data.trend.length > 92
                ? 'Por mes'
                : data.trend.length > 31
                  ? 'Por bloques de 7 días'
                  : 'Por día'}
            </h3>
            <p className="report-note">
              <span className="report-key" /> Vendido{' '}
              <span className="report-key collected" /> Cobrado
            </p>
            <div className="report-trend">
              {[...trend].map(([label, values]) => (
                <div className="report-trend-row" key={label}>
                  <span>
                    {label.length === 7
                      ? label.slice(5) + '/' + label.slice(0, 4)
                      : displayDate.format(asDate(label))}
                  </span>
                  <div aria-hidden="true">
                    <i
                      style={{
                        width: (values.soldCents / maximum) * 100 + '%',
                      }}
                    />
                    <i
                      className="collected"
                      style={{
                        width: (values.paidCents / maximum) * 100 + '%',
                      }}
                    />
                  </div>
                  <small>
                    {money(values.soldCents)} / {money(values.paidCents)}
                  </small>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h3>Por canal</h3>
            <div className="orders-table-scroll">
              <table className="backoffice-table">
                <thead>
                  <tr>
                    {['Canal', 'Ventas', 'Prendas', 'Vendido', 'Cobrado'].map(
                      (name) => (
                        <th key={name} scope="col">
                          {name}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.channels
                    .filter(
                      (entry) =>
                        !applied.channel || entry.channel === applied.channel,
                    )
                    .map((entry) => (
                      <tr key={entry.channel}>
                        <th scope="row">{channelName(entry.channel)}</th>
                        <td>{entry.sales}</td>
                        <td>{entry.units}</td>
                        <td>{money(entry.soldCents)}</td>
                        <td>{money(entry.paidCents)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h3>Productos más vendidos</h3>
            <div className="sales-cart-actions report-options">
              <button
                type="button"
                aria-pressed={ranking === 'units'}
                onClick={() => setRanking('units')}
              >
                Por prendas
              </button>
              <button
                type="button"
                aria-pressed={ranking === 'cents'}
                onClick={() => setRanking('cents')}
              >
                Por importe
              </button>
            </div>
            {!products.length ? (
              <p>No hay productos vendidos en el período.</p>
            ) : (
              <div className="orders-table-scroll">
                <table className="backoffice-table">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Prendas</th>
                      <th>Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product, index) => (
                      <tr key={index}>
                        <th scope="row">{product.name}</th>
                        <td>{product.units}</td>
                        <td>{money(product.cents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </article>
      )}
    </section>
  );
}
