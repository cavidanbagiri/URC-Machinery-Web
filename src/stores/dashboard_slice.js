// src/store/slices/dashboard_slice.js
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import DashboardService from '../services/DashboardService';
import RepairService from '../services/RepairService';
import MaintenanceService from '../services/MaintenanceService';
import PurchaseRequestService from '../services/PurchaseRequestService';
import DailyFaultService from '../services/DailyFaultService';
import ForumService from '../services/ForumService';
import TireService from '../services/TireService';

// Liste widget'larının satır sayıları — Dashboard'daki kart yükseklikleriyle eşleşir.
const LIST_LIMIT = 5; // alt sıradaki üç liste widget'ı
const COMPACT_LIMIT = 3; // sağ kolondaki kompakt liste widget'ları

// Ambar modülü devre dışı: alanlar arayüz uyumu için duruyor, sorgu atılmıyor.
const EMPTY_WAREHOUSE = { data: null, error: null };
const EMPTY_LOW_STOCK = { items: [], total: 0, error: null };

// Operasyon widget'ları kendi hata durumlarını taşır; biri patlarsa diğerleri
// çalışmaya devam eder (Promise.allSettled).
const emptyOverview = {
  repair: { data: null, error: null },
  maintenance: { data: null, error: null },
  warehouse: { data: null, error: null },
  // `total` = firma teslimi bekleyen talepler (kartın listesi),
  // `openTotal` = durumdan bağımsız tüm açık yedek parça talepleri (alt başlık).
  spareParts: { items: [], total: 0, openTotal: null, error: null },
  dailyFaults: { recent: [], monthCount: 0, error: null },
  overdueMaintenance: { items: [], total: 0, error: null },
  overdueRepairs: { items: [], total: 0, error: null },
  forum: { items: [], total: 0, error: null },
  lowStock: { items: [], total: 0, error: null },
  // Mazot dağılımı grafiği (SRU / DCU / kiralık, son 10 gün).
  fuel: { data: null, error: null },
  // Bu ay yapılan lastik değişimleri (liste + aylık toplam sayı).
  tireChanges: { items: [], total: 0, error: null },
};

// Dashboard'un son satırındaki iki tablo (kendi filo + kiralık). Yüklenene
// kadar boş iskelet gösterilir; sütunlar backend'den gelir.
const emptyTypeSiteSection = {
  rows: [],
  grand_totals: {},
  grand_total: 0,
};
const emptyTypeSite = {
  columns: [],
  fleet: emptyTypeSiteSection,
  rental: emptyTypeSiteSection,
};

// Dashboard'daki mazot grafiğinin penceresi (gün).
const FUEL_DISTRIBUTION_DAYS = 10;

/** İçinde bulunulan ayın ilk günü (`YYYY-MM-01`) — "bu ay arıza" sayacı için. */
export function monthStartISO(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-01`;
}

function failureMessage(result) {
  const reason = result?.reason;
  return String(
    reason?.response?.data?.detail || reason?.message || 'Veri yüklenemedi'
  );
}

/** Tek nesne döndüren çağrılar (`/repair/summary`, `/warehouse/summary`, ...). */
function settledData(result) {
  if (result.status !== 'fulfilled') {
    return { data: null, error: failureMessage(result) };
  }
  return { data: result.value, error: null };
}

/** Sayfalı liste döndüren çağrılar (`{ total, limit, offset, items }`). */
function settledList(result) {
  if (result.status !== 'fulfilled') {
    return { items: [], total: 0, error: failureMessage(result) };
  }
  return {
    items: result.value?.items || [],
    total: result.value?.total ?? 0,
    error: null,
  };
}

const initialState = {
  total: 0,
  byStatus: [],
  // KPI kartları: kiralık makine toplamı ve şantiye (proje) bazlı filo+kiralık.
  rentalTotal: 0,
  byTerritory: [],
  pivot: {
    territories: [],
    rows: [],
    grand_totals: {},
    grand_total: 0,
  },
  loading: false,
  pivotLoading: false,
  error: null,

  // --- Ekipman tipi × şantiye tabloları (Dashboard son satırı) ---
  typeSite: emptyTypeSite,
  typeSiteLoading: false,
  typeSiteError: null,

  // --- Operasyon katmanı (tamir / bakım / depo / talep / arıza / forum / lastik) ---
  overview: emptyOverview,
  overviewLoading: false,
  overviewError: null,
  overviewUpdatedAt: null,
};

export const fetchStatusStatistics = createAsyncThunk(
  'dashboard/fetchStatusStatistics',
  async (_, { rejectWithValue }) => {
    try {
      return await DashboardService.fetchStatusStatistics();
    } catch (err) {
      const message =
        err?.response?.data?.detail ||
        err?.message ||
        'İstatistikler yüklenemedi';
      return rejectWithValue(String(message));
    }
  }
);

// YENİ
export const fetchPivotStatistics = createAsyncThunk(
  'dashboard/fetchPivotStatistics',
  async (_, { rejectWithValue }) => {
    try {
      return await DashboardService.fetchPivotStatistics();
    } catch (err) {
      return rejectWithValue(String(err?.message || 'Pivot verileri yüklenemedi'));
    }
  }
);

// Dashboard'un son satırı: kendi filo + kiralık makineler için ekipman tipi ×
// şantiye tabloları. Pivot thunk'ından ayrıdır; bu tablo yalnızca SRU / DCU /
// Ofis / Diğer sütunlarını taşır.
export const fetchTypeSitePivot = createAsyncThunk(
  'dashboard/fetchTypeSitePivot',
  async (_, { rejectWithValue }) => {
    try {
      return await DashboardService.fetchTypeSitePivot();
    } catch (err) {
      const message =
        err?.response?.data?.detail ||
        err?.message ||
        'Ekipman tipi dağılımı yüklenemedi';
      return rejectWithValue(String(message));
    }
  }
);

// Tüm operasyon widget'ları tek thunk içinde paralel çağrılır; böylece sayfa tek
// bir "Yenile" ile tazelenir ve her widget kendi hata durumunu gösterir.
export const fetchDashboardOverview = createAsyncThunk(
  'dashboard/fetchDashboardOverview',
  async (_, { rejectWithValue }) => {
    try {
      const monthStart = monthStartISO();

      const [
        repair,
        maintenance,
        spareParts,
        openSpareParts,
        recentFaults,
        monthFaults,
        overdueMaintenance,
        overdueRepairs,
        forum,
        fuel,
        tireChanges,
      ] = await Promise.allSettled([
        RepairService.fetchSummary(),
        MaintenanceService.fetchSummary(),
        PurchaseRequestService.fetchSpareParts({
          // What the dashboard calls "bekleyen": still waiting for the firm to
          // deliver (the old ``bekleniyor`` state).
          status: 'firma_bekleniyor',
          limit: COMPACT_LIMIT,
          offset: 0,
        }),
        // Kartın alt başlığı: durumdan bağımsız **tüm açık talepler**. Yeni
        // talep açık başlar; onay / ödeme / firma bekleyen hepsi açıktır, bu
        // yüzden toplam, filtresiz listenin `total` değeridir. Tek satır
        // yeterli olduğu için `limit: 1` ile çağrılır.
        PurchaseRequestService.fetchSpareParts({ limit: 1, offset: 0 }),
        DailyFaultService.fetchFaults({ limit: LIST_LIMIT, offset: 0 }),
        DailyFaultService.fetchFaults({
          limit: 1,
          offset: 0,
          date_from: monthStart,
        }),
        MaintenanceService.fetchMaintenance({
          status: 'gecikmis',
          sort_by: 'remaining',
          sort_order: 'asc',
          limit: LIST_LIMIT,
          offset: 0,
        }),
        RepairService.fetchRepairs({
          overdue: true,
          limit: LIST_LIMIT,
          offset: 0,
        }),
        ForumService.fetchTopics({
          status: 'open',
          limit: COMPACT_LIMIT,
          offset: 0,
        }),
        DashboardService.fetchFuelDistribution(FUEL_DISTRIBUTION_DAYS),
        // Ayın 1'inden bugüne lastik değişimleri. `date_from` verildiği için
        // dönen `total` doğrudan **aylık değişim sayısı**dır (Lastik Takibi
        // sayfasındaki "Aylık Toplam" kartıyla aynı tanım: `change_date`).
        TireService.fetchTires({
          date_from: monthStart,
          limit: LIST_LIMIT,
          offset: 0,
        }),
      ]);

      const recent = settledList(recentFaults);
      const monthly = settledList(monthFaults);
      const pending = settledList(spareParts);
      const openPending = settledList(openSpareParts);

      return {
        overview: {
          repair: settledData(repair),
          maintenance: settledData(maintenance),
          warehouse: EMPTY_WAREHOUSE,
          spareParts: {
            ...pending,
            // Açık talep sayacı ayrı bir çağrıdan gelir; o çağrı düşerse
            // `null` kalır ve kart eski ("teslim bekliyor") metnine döner.
            openTotal: openPending.error ? null : openPending.total,
          },
          dailyFaults: {
            recent: recent.items,
            monthCount: monthly.total,
            error: recent.error || monthly.error,
          },
          overdueMaintenance: settledList(overdueMaintenance),
          overdueRepairs: settledList(overdueRepairs),
          forum: settledList(forum),
          lowStock: EMPTY_LOW_STOCK,
          fuel: settledData(fuel),
          tireChanges: settledList(tireChanges),
        },
        updatedAt: new Date().toISOString(),
      };
    } catch (err) {
      return rejectWithValue(
        String(err?.message || 'Operasyon verileri yüklenemedi')
      );
    }
  }
);

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    // Status
    builder
      .addCase(fetchStatusStatistics.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchStatusStatistics.fulfilled, (state, action) => {
        state.loading = false;
        state.total = action.payload.total ?? 0;
        state.byStatus = action.payload.by_status ?? [];
        state.rentalTotal = action.payload.rental_total ?? 0;
        state.byTerritory = action.payload.by_territory ?? [];
      })
      .addCase(fetchStatusStatistics.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      // PIVOT
      .addCase(fetchPivotStatistics.pending, (state) => {
        state.pivotLoading = true;
        state.error = null;
      })
      .addCase(fetchPivotStatistics.fulfilled, (state, action) => {
        state.pivotLoading = false;
        state.pivot = action.payload;
      })
      .addCase(fetchPivotStatistics.rejected, (state, action) => {
        state.pivotLoading = false;
        state.error = action.payload;
      })

      // EKİPMAN TİPİ × ŞANTİYE TABLOLARI
      .addCase(fetchTypeSitePivot.pending, (state) => {
        state.typeSiteLoading = true;
        state.typeSiteError = null;
      })
      .addCase(fetchTypeSitePivot.fulfilled, (state, action) => {
        state.typeSiteLoading = false;
        state.typeSite = action.payload;
      })
      .addCase(fetchTypeSitePivot.rejected, (state, action) => {
        state.typeSiteLoading = false;
        state.typeSiteError = action.payload;
      })

      // OPERASYON KATMANI
      .addCase(fetchDashboardOverview.pending, (state) => {
        state.overviewLoading = true;
        state.overviewError = null;
      })
      .addCase(fetchDashboardOverview.fulfilled, (state, action) => {
        state.overviewLoading = false;
        state.overview = action.payload.overview;
        state.overviewUpdatedAt = action.payload.updatedAt;
      })
      .addCase(fetchDashboardOverview.rejected, (state, action) => {
        state.overviewLoading = false;
        state.overviewError = action.payload;
      });
  },
});

export default dashboardSlice.reducer;