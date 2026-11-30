// src/components/repair/RepairArchiveTrend.jsx
//
// "Arşiv" sekmesindeki üç karttan sağdaki: son 4 hafta / son 4 ay arıza
// sayısı (bar grafik). Diğer iki kartla aynı satırda durur ve grid gereği aynı
// yüksekliğe uzar. Veri
// `GET /api/repair/summary` → `trend.weekly` / `trend.monthly` alanından gelir
// (backend: `build_fault_trend`). Her seri son 4 dönemi gösterir; en eski barın
// da karşılaştırması olabilsin diye backend bir önceki dönemi de hesaplar, bu
// yüzden her barın üstünde bir önceki döneme göre % değişim + ok (▲/▼) görünür.
//
// Sayım kuralı: arıza giriş tarihi (`entry_date`) esastır ve iptal edilen
// kayıtlar sayılmaz — yanındaki "Tamir Türüne Göre İstatistik" paneliyle aynı
// tanım, böylece iki panel birbirini yalanlamaz.
import { useMemo, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChartBarIcon,
  MinusIcon,
} from '@heroicons/react/24/outline';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import SegmentedTabs from '../ui/SegmentedTabs';

const PANEL = 'rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm';

const MODE_TABS = [
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly', label: 'Aylık' },
];

const MONTHS_SHORT = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

const MONTHS_LONG = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

// Bar renkleri: seçili/aktüel dönem koyu, geçmiş dönemler soluk.
const BAR_CURRENT = '#2563eb';
const BAR_SELECTED = '#3b82f6';
const BAR_MUTED = '#bfdbfe';

// Artış kötü (kırmızı), azalış iyi (yeşil) — arıza sayısı bağlamında.
const DIRECTION_TONES = {
  up: { chip: 'bg-rose-50 text-rose-700', value: '#e11d48', glyph: '▲' },
  down: { chip: 'bg-emerald-50 text-emerald-700', value: '#059669', glyph: '▼' },
  flat: { chip: 'bg-slate-100 text-slate-600', value: '#94a3b8', glyph: '=' },
  new: { chip: 'bg-rose-50 text-rose-700', value: '#e11d48', glyph: '▲' },
};

const DIRECTION_ICONS = {
  up: ArrowUpIcon,
  down: ArrowDownIcon,
  flat: MinusIcon,
  new: ArrowUpIcon,
};

// "2026-11-24" → { year, month, day }. `new Date()` yerine elle ayrıştırma:
// saat dilimi kayması etiketi bir gün kaydırmasın.
function parseIsoDate(value) {
  const [year, month, day] = String(value ?? '')
    .split('-')
    .map(Number);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function monthName(index, long = false) {
  return (long ? MONTHS_LONG : MONTHS_SHORT)[index - 1] ?? '';
}

// X ekseni etiketi: aylık için "Kas 26", haftalık için "18–24 Kas" / "30 Kas–6 Ara".
function bucketTickLabel(bucket, mode) {
  const start = parseIsoDate(bucket?.start);
  const end = parseIsoDate(bucket?.end);
  if (!start || !end) return bucket?.key ?? '—';

  if (mode === 'monthly') {
    return `${monthName(start.month)} ${String(start.year).slice(2)}`;
  }

  const endText = `${end.day} ${monthName(end.month)}`;
  if (start.month === end.month) {
    return `${start.day}–${endText}`;
  }
  return `${start.day} ${monthName(start.month)}–${endText}`;
}

// Tooltip / seçim rozeti için uzun dönem adı.
function bucketTitle(bucket, mode) {
  const start = parseIsoDate(bucket?.start);
  const end = parseIsoDate(bucket?.end);
  if (!start || !end) return bucket?.key ?? '—';

  if (mode === 'monthly') {
    return `${monthName(start.month, true)} ${start.year}`;
  }
  if (start.month === end.month) {
    return `${start.day} – ${end.day} ${monthName(start.month, true)} ${start.year}`;
  }
  return `${start.day} ${monthName(start.month, true)} – ${end.day} ${monthName(
    end.month,
    true
  )} ${end.year}`;
}

function formatPercent(value) {
  const abs = Math.abs(Number(value) || 0);
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return text.replace('.', ',');
}

// "%25" / "%0" / "yeni" / "—"
function deltaText(bucket) {
  if (!bucket) return '—';
  if (bucket.direction === 'new') return 'yeni';
  if (bucket.change_percent === null || bucket.change_percent === undefined) {
    return '—';
  }
  if (bucket.direction === 'flat') return '%0';
  return `%${formatPercent(bucket.change_percent)}`;
}

function deltaSentence(bucket, mode) {
  const subject = mode === 'weekly' ? 'Önceki hafta' : 'Önceki ay';
  const target = mode === 'weekly' ? 'Önceki haftaya' : 'Önceki aya';
  if (!bucket) return 'Karşılaştırma yok';
  if (bucket.direction === 'new') return `${subject} kayıt yok`;
  if (bucket.direction === 'flat') return `${target} göre değişmedi`;
  const word = bucket.direction === 'up' ? 'arttı' : 'azaldı';
  return `${target} göre %${formatPercent(bucket.change_percent)} ${word}`;
}

function TrendTooltip({ active, payload, mode }) {
  if (!active || !payload?.length) return null;

  const bucket = payload[0]?.payload || {};
  const tone = DIRECTION_TONES[bucket.direction] || DIRECTION_TONES.flat;
  const previous = bucket.previous_count;

  return (
    <div className="rounded-xl border border-gray-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-sm">
      <p className="text-xs font-medium text-gray-700">{bucket.title}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-sm font-bold text-gray-900">{bucket.count}</span>
        <span className="text-[11px] font-normal text-gray-500">arıza</span>
      </p>
      <p className="mt-0.5 text-[10px] text-gray-500">
        Önceki {mode === 'weekly' ? 'hafta' : 'ay'}:{' '}
        {previous === null || previous === undefined ? '—' : previous}
        <span className="ml-1 font-semibold" style={{ color: tone.value }}>
          {tone.glyph} {deltaText(bucket)}
        </span>
      </p>
    </div>
  );
}

function SkeletonBars() {
  return (
    <div className="flex min-h-[180px] flex-1 items-end gap-4 px-2 pb-6">
      {[62, 84, 46, 72].map((height, index) => (
        <div
          key={index}
          className="flex-1 animate-pulse rounded-t-lg bg-slate-100"
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  );
}

export default function RepairArchiveTrend({ summary, loading }) {
  const [mode, setMode] = useState('weekly');
  const [selectedKey, setSelectedKey] = useState(null);

  const series = summary?.trend?.[mode] || null;

  const buckets = useMemo(
    () =>
      (series?.buckets || []).map((bucket) => ({
        ...bucket,
        label: bucketTickLabel(bucket, mode),
        title: bucketTitle(bucket, mode),
        delta: deltaText(bucket),
      })),
    [series, mode]
  );

  const total = series?.total ?? 0;
  const currentKey = buckets.length ? buckets[buckets.length - 1].key : null;
  const activeKey = selectedKey ?? currentKey;
  const activeBucket =
    buckets.find((bucket) => bucket.key === activeKey) ||
    buckets[buckets.length - 1] ||
    null;

  const activeTone =
    DIRECTION_TONES[activeBucket?.direction] || DIRECTION_TONES.flat;
  const ActiveIcon = DIRECTION_ICONS[activeBucket?.direction] || MinusIcon;

  const isEmpty = total === 0;

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    setSelectedKey(null);
  };

  const handleBarClick = (entry, index) => {
    const key = buckets[index]?.key ?? entry?.payload?.key ?? entry?.key;
    if (!key) return;
    setSelectedKey((previous) => (previous === key ? null : key));
  };

  const renderBarLabel = (props) => {
    const bucket = buckets[props.index ?? props.payload?.index];
    if (!bucket) return null;

    const tone = DIRECTION_TONES[bucket.direction] || DIRECTION_TONES.flat;
    // Recharts `position="top"` ile content'e bar merkezini (x) ve bar üstünü
    // (y, 5px offset düşülmüş) verir; iki satırı bu noktadan yukarı yazıyoruz.
    const centerX = props.x ?? 0;
    const topY = props.y ?? 0;

    return (
      <g>
        <text
          x={centerX}
          y={topY - 16}
          textAnchor="middle"
          fontSize={12}
          fontWeight={700}
          fill="#111827"
        >
          {props.value ?? bucket.count}
        </text>
        <text
          x={centerX}
          y={topY - 3}
          textAnchor="middle"
          fontSize={9.5}
          fontWeight={600}
          fill={tone.value}
        >
          {`${tone.glyph} ${bucket.delta}`}
        </text>
      </g>
    );
  };

  return (
    <section
      className={`${PANEL} flex h-full flex-col`}
      aria-label="Haftalık ve aylık arıza sayısı"
    >
      <div className="flex shrink-0 items-start gap-2">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
          <ChartBarIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-gray-900">
            Haftalık | Aylık arıza sayısı
          </h2>
          <p className="text-[11px] text-gray-500">
            Toplam {mode === 'weekly' ? 'haftalık' : 'aylık'} = {total} arıza
            {' · '}son 4 {mode === 'weekly' ? 'hafta' : 'ay'}
          </p>
        </div>
      </div>

      {/* Kontrol satırı (`min-h-10`): üç kolonlu düzende sekmeler başlığın
          sağına sığmadığı için başlığın altında durur. */}
      <div className="mt-2 flex min-h-10 shrink-0 flex-wrap items-center gap-1.5">
        <SegmentedTabs
          ariaLabel="Arıza sayısı görünümü"
          value={mode}
          onChange={handleModeChange}
          tabs={MODE_TABS}
        />
      </div>

      <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-slate-100 pt-3">
        {loading && !summary ? (
          <SkeletonBars />
        ) : isEmpty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center">
            <ChartBarIcon className="h-5 w-5 text-slate-400" />
            <p className="text-sm font-medium text-gray-700">
              Bu dönemlerde arıza kaydı yok
            </p>
            <p className="text-[11px] text-gray-500">
              Son 4 {mode === 'weekly' ? 'hafta' : 'ay'} için arıza girişi
              yapıldığında sayılar burada bar olarak görünür.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-1 flex shrink-0 flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${activeTone.chip}`}
              >
                <ActiveIcon className="h-3.5 w-3.5" />
                {deltaSentence(activeBucket, mode)}
              </span>
              <span className="text-[11px] text-gray-500">
                {activeBucket?.title ?? ''}
              </span>
            </div>

            <div className="min-h-[190px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={buckets}
                  margin={{ top: 30, right: 8, bottom: 0, left: 8 }}
                  barCategoryGap="24%"
                >
                  <CartesianGrid vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    tick={{ fontSize: 10.5, fill: '#4b5563' }}
                  />
                  <YAxis hide />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    content={<TrendTooltip mode={mode} />}
                  />
                  <Bar
                    dataKey="count"
                    radius={[6, 6, 0, 0]}
                    barSize={46}
                    className="cursor-pointer"
                    onClick={handleBarClick}
                  >
                    {buckets.map((bucket) => (
                      <Cell
                        key={bucket.key}
                        fill={
                          bucket.key === activeKey
                            ? bucket.is_current
                              ? BAR_CURRENT
                              : BAR_SELECTED
                            : BAR_MUTED
                        }
                      />
                    ))}
                    <LabelList
                      dataKey="count"
                      position="top"
                      content={renderBarLabel}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      <p className="mt-2 shrink-0 text-[11px] text-gray-400">
        Arıza giriş tarihine göre sayılır; iptal edilen kayıtlar sayılmaz. Bir
        bara tıklayarak o dönemin değişimini görün.
      </p>
    </section>
  );
}

