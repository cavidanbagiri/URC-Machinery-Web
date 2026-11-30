// src/components/dashboard/PendingSpareParts.jsx
//
// Firmadan gelmesi beklenen yedek parça talepleri.
// Kaynak: GET /purchase-requests/spare-parts?status=firma_bekleniyor (liste)
//         GET /purchase-requests/spare-parts (filtresiz → açık talep sayısı)
//
// Alt başlık **tüm açık taleplerin** sayısını yazar. Yeni talep açık başlar ve
// hiçbir durum "kapandı" değildir (onay / ödeme / firma bekliyor), bu yüzden
// açık toplam = filtresiz listenin `total` değeridir. Listede yalnızca firma
// teslimi bekleyenler gösterildiği için ikinci sayı ("N teslim bekliyor") ayrı
// yazılır, böylece karttaki üç satır ile toplam birbirini tutar.
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ShoppingCart } from 'lucide-react';
import SectionCard from './SectionCard';
import WidgetList from './WidgetList';
import { formatDate } from '../../utils/repair';

export default function PendingSpareParts() {
  const navigate = useNavigate();
  const { overview, overviewLoading } = useSelector((s) => s.dashboard);
  const { items, total, openTotal, error } = overview.spareParts;

  // `openTotal` ayrı çağrıdan gelir; düşerse eski metne dönülür.
  const open = openTotal ?? total;
  const subtitle =
    open === total
      ? `${open} açık talep`
      : `${open} açık talep · ${total} teslim bekliyor`;

  const rows = (items || []).map((request) => {
    const machines = (request.machine_labels || []).join(', ');

    return {
      key: request.id,
      icon: ShoppingCart,
      title: request.title,
      meta: `${machines || 'Makine seçilmemiş'} · ${formatDate(
        request.request_date
      )}`,
      value: `${request.item_count} kalem`,
      tone: 'amber',
      onClick: () => navigate('/purchase_requests?status=firma_bekleniyor'),
    };
  });

  return (
    <SectionCard
      title="Bekleyen Yedek Parça Talepleri"
      subtitle={subtitle}
      icon={ShoppingCart}
      action={{
        label: 'Ayrıntıları gör',
        onClick: () => navigate('/purchase_requests?status=firma_bekleniyor'),
      }}
      loading={overviewLoading}
      error={error}
      empty={rows.length === 0}
      emptyIcon={ShoppingCart}
      emptyText="Bekleyen talep yok"
      emptyHint="Tüm yedek parça talepleri teslim alınmış"
      bodyClassName="overflow-y-auto"
    >
      <WidgetList rows={rows} />
    </SectionCard>
  );
}
