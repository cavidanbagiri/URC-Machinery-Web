// src/components/dashboard/TireChangesCard.jsx
//
// Bu ay değişen lastikler (Lastik Takibi modülü).
// Kaynak: GET /tires/fetch_tires?date_from=<ayın 1'i>&limit=5
//
// Alt başlıktaki sayı ile liste **aynı sorgudan** gelir: `date_from` ayın ilk
// günü olduğu için dönen `total` aylık değişim sayısıdır (Lastik Takibi
// sayfasındaki "Aylık Toplam" kartıyla aynı tanım — `change_date`, `created_at`
// değil). Böylece kartın listesi ile alt başlık asla çelişmez.
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { LifeBuoy } from 'lucide-react';
import SectionCard from './SectionCard';
import WidgetList from './WidgetList';
import { formatDate } from '../../utils/repair';

/** "Kasım 2026" — alt başlıkta ay penceresini adıyla gösterir. */
function monthLabel(date = new Date()) {
  return date.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
}

export default function TireChangesCard() {
  const navigate = useNavigate();
  const { overview, overviewLoading } = useSelector((s) => s.dashboard);
  const { items, total, error } = overview.tireChanges;

  const rows = (items || []).map((change) => ({
    key: change.id,
    icon: LifeBuoy,
    // Makine ID No (yoksa plaka / iç kimlik) — kartın birincil bilgisi.
    title:
      change.identification_no ||
      change.plate_no ||
      `Makine #${change.machine_id}`,
    // Ekipman tipi ("Ekskavatör", "Kamyon") + değişim tarihi.
    meta: `${change.type_name || 'Ekipman tipi yok'} · ${formatDate(
      change.change_date
    )}`,
    // Sağdaki rozet: lastiğin değiştiği konum ("Sol Ön", "Sağ Arka 2").
    value: change.position,
    tone: 'indigo',
    titleAttr: `${change.identification_no || ''} ${
      change.brand_model || ''
    } ${change.size || ''}`.trim(),
    onClick: () => navigate('/tires'),
  }));

  return (
    <SectionCard
      title="Değişen Yeni Lastikler"
      subtitle={`Aylık toplam ${total} değişim · ${monthLabel()}`}
      icon={LifeBuoy}
      action={{ label: 'Ayrıntıları gör', onClick: () => navigate('/tires') }}
      loading={overviewLoading}
      error={error}
      empty={rows.length === 0}
      emptyIcon={LifeBuoy}
      emptyText="Bu ay lastik değişimi yok"
      emptyHint="Yeni değişimler Lastik Takibi'nden girilir"
      bodyClassName="overflow-y-auto"
    >
      <WidgetList rows={rows} />
    </SectionCard>
  );
}
