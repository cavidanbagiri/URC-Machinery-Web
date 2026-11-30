// src/components/dashboard/EquipmentTypeSiteTables.jsx
//
// Dashboard'un **son satırı**: ekipman tipi × şantiye dağılımı iki tabloda.
// Solda kendi filomuz (URC), sağda kiralık makineler durur. İki tablo aynı
// sütunları (Proje SRU / Proje DCU / Ofis / Diğer) gösterir, böylece yan yana
// okunabilirler; satırlar toplama göre azalan sıralıdır ve "Diğer" sütunu
// yalnızca iki tablodan birinde kayıt varsa görünür.
//
// Kartlar masaüstünde eşit genişlikte ve aynı yüksekliktedir (xl:h-[520px]);
// satır sayısı arttığında tablo gövdesi kendi içinde kayar, sayfa uzamaz.
import { useDispatch, useSelector } from 'react-redux';
import { KeyRound, Table2, Truck } from 'lucide-react';

import { fetchTypeSitePivot } from '../../stores/dashboard_slice';
import { CardError } from './SectionCard';
import { TABLE_CARD, TABLE_HEAD } from '../ui/tableStyles';

/**
 * İki kartın aksan renkleri. Filoda sakin mavi, kiralıkta sıcak amber:
 * iki tablo karışmadan ayırt edilir, sayfanın gri/beyaz dili bozulmaz.
 */
const TONES = {
  fleet: {
    icon: 'bg-blue-50 text-blue-600 ring-blue-100',
    badge: 'bg-blue-50 text-blue-700 ring-blue-100',
    dot: 'bg-blue-400',
    totalHead: 'bg-blue-50 text-blue-700/80',
    totalCell: 'bg-blue-50/50 text-blue-800',
    footerTotal: 'bg-blue-100 text-blue-900',
  },
  rental: {
    icon: 'bg-amber-50 text-amber-600 ring-amber-100',
    badge: 'bg-amber-50 text-amber-700 ring-amber-100',
    dot: 'bg-amber-400',
    totalHead: 'bg-amber-50 text-amber-700/80',
    totalCell: 'bg-amber-50/60 text-amber-800',
    footerTotal: 'bg-amber-100 text-amber-900',
  },
};

function SkeletonTable() {
  return (
    <div className="min-h-0 flex-1 space-y-2 p-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <div
          key={index}
          className="h-8 animate-pulse rounded-lg bg-slate-100"
        />
      ))}
    </div>
  );
}

function EmptyTable() {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Table2 className="h-4.5 w-4.5" />
      </div>
      <p className="mt-2 text-xs font-medium text-slate-600">Kayıt yok</p>
      <p className="mt-1 text-[11px] text-slate-400">
        Makineler eklendiğinde dağılım burada görünür
      </p>
    </div>
  );
}


function DistributionTable({ section, columns, tone }) {
  const rows = section?.rows || [];
  if (!rows.length) return <EmptyTable />;

  const styles = TONES[tone];

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full table-fixed border-separate border-spacing-0">
        <colgroup>
          <col className="w-[34%]" />
          {columns.map((column) => (
            <col key={column.key} />
          ))}
          <col className="w-[17%]" />
        </colgroup>

        <thead>
          <tr>
            <th
              className={`sticky left-0 top-0 z-20 border-b border-slate-200 px-4 py-2.5 text-left backdrop-blur ${TABLE_HEAD}`}
            >
              Ekipman Tipi
            </th>
            {columns.map((column) => (
              <th
                key={column.key}
                className={`sticky top-0 z-10 whitespace-nowrap border-b border-slate-200 px-2 py-2.5 text-center backdrop-blur ${TABLE_HEAD}`}
              >
                {column.name}
              </th>
            ))}
            <th
              className={`sticky top-0 z-10 whitespace-nowrap border-b border-l border-slate-200 px-3 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider backdrop-blur ${styles.totalHead}`}
            >
              Toplam
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.type_id ?? 'unknown'}
              className={`transition-colors hover:bg-slate-50/80 ${
                index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
              }`}
            >
              <td className="border-b border-slate-100 bg-inherit px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`}
                  />
                  <span
                    className="truncate text-[13px] font-medium text-slate-900"
                    title={row.type_name}
                  >
                    {row.type_name}
                  </span>
                </div>
              </td>

              {columns.map((column) => {
                const value = row.counts?.[column.key] ?? 0;
                return (
                  <td
                    key={column.key}
                    className={`whitespace-nowrap border-b border-slate-100 px-2 py-2 text-center text-[13px] tabular-nums ${
                      value > 0
                        ? 'font-semibold text-slate-900'
                        : 'text-slate-300'
                    }`}
                  >
                    {value > 0 ? value : '—'}
                  </td>
                );
              })}

              <td
                className={`whitespace-nowrap border-b border-l border-slate-100 px-3 py-2 text-center text-[13px] font-bold tabular-nums ${styles.totalCell}`}
              >
                {row.total}
              </td>
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr>
            <td className="sticky bottom-0 left-0 z-20 whitespace-nowrap border-t border-slate-200 bg-slate-100 px-4 py-2.5 text-[12px] font-bold text-slate-900">
              Toplam
            </td>
            {columns.map((column) => (
              <td
                key={column.key}
                className="sticky bottom-0 z-10 whitespace-nowrap border-t border-slate-200 bg-slate-100 px-2 py-2.5 text-center text-[13px] font-bold text-slate-900 tabular-nums"
              >
                {section.grand_totals?.[column.key] ?? 0}
              </td>
            ))}
            <td
              className={`sticky bottom-0 right-0 z-20 whitespace-nowrap border-l border-t border-slate-200 px-3 py-2.5 text-center text-[13px] font-bold tabular-nums ${styles.footerTotal}`}
            >
              {section.grand_total ?? 0}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function DistributionCard({
  title,
  subtitle,
  icon: Icon,
  tone,
  section,
  columns,
  loading,
  error,
  onRetry,
}) {
  const styles = TONES[tone];

  return (
    <section
      style={{ fontFamily: 'Inter' }}
      className={`${TABLE_CARD} flex h-full min-h-[420px] flex-col`}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${styles.icon}`}
          >
            <Icon className="h-4 w-4" strokeWidth={2.1} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-900 lg:text-base">
              {title}
            </h2>
            <p className="truncate text-[11px] text-slate-500">{subtitle}</p>
          </div>
        </div>

        {!loading && !error && (
          <div
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ${styles.badge}`}
          >
            Toplam: {section?.grand_total ?? 0}
          </div>
        )}
      </header>

      {loading ? (
        <SkeletonTable />
      ) : error ? (
        <CardError message={error} onRetry={onRetry} />
      ) : (
        <DistributionTable
          section={section}
          columns={columns}
          tone={tone}
        />
      )}
    </section>
  );
}

export default function EquipmentTypeSiteTables() {
  const dispatch = useDispatch();
  const { typeSite, typeSiteLoading, typeSiteError } = useSelector(
    (s) => s.dashboard
  );

  const { columns = [], fleet, rental } = typeSite || {};

  // "Diğer" sütunu iki tablodan birinde bile kayıt taşımıyorsa gizlenir:
  // böylece yan yana duran tablolar her zaman aynı sütunları paylaşır ve
  // boş bir sütun göze batmaz.
  const visibleColumns = columns.filter(
    (column) =>
      column.key !== 'other' ||
      (fleet?.grand_totals?.other ?? 0) > 0 ||
      (rental?.grand_totals?.other ?? 0) > 0
  );

  const retry = () => dispatch(fetchTypeSitePivot());

  return (
    <div className="grid grid-cols-1 gap-6 xl:h-[520px] xl:grid-cols-2">
      <DistributionCard
        title="Kendi Makinelerimiz"
        subtitle="Ekipman tipine göre proje dağılımı"
        icon={Truck}
        tone="fleet"
        section={fleet}
        columns={visibleColumns}
        loading={typeSiteLoading}
        error={typeSiteError}
        onRetry={retry}
      />

      <DistributionCard
        title="Kiralık Makineler"
        subtitle="Ekipman tipine göre şantiye dağılımı"
        icon={KeyRound}
        tone="rental"
        section={rental}
        columns={visibleColumns}
        loading={typeSiteLoading}
        error={typeSiteError}
        onRetry={retry}
      />
    </div>
  );
}

