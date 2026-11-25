import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  BarChart3,
  History,
  Inbox,
  ListFilter,
  Mail,
  MapPin,
  PhoneCall,
  Radio,
  SearchX,
} from "lucide-react";
import AreaStatusChecker from "./components/AreaStatusChecker.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import FavoriteAreasPanel from "./components/FavoriteAreasPanel.jsx";
import FilterBar from "./components/FilterBar.jsx";
import Header from "./components/Header.jsx";
import OfflineIndicator from "./components/OfflineIndicator.jsx";
import OutageCard from "./components/OutageCard.jsx";
import OutageDurationStatsDashboard from "./components/OutageDurationStatsDashboard.jsx";
import PreparednessChecklist from "./components/PreparednessChecklist.jsx";
import RealTimeStatusBanner from "./components/RealTimeStatusBanner.jsx";
import RiwayatPemadamanView from "./components/RiwayatPemadamanView.jsx";
import SamarindaMap from "./components/SamarindaMap.jsx";
import ScheduleTimeline from "./components/ScheduleTimeline.jsx";
import SummaryCards from "./components/SummaryCards.jsx";
import UlpOutageFrequencyChart from "./components/UlpOutageFrequencyChart.jsx";

const AnnouncementModal = lazy(() =>
  import("./components/AnnouncementModal.jsx")
);
const CitizenVerificationModal = lazy(() =>
  import("./components/CitizenVerificationModal.jsx")
);
import { INITIAL_OUTAGES } from "./data/outages.js";
import { useOutageNotifications } from "./hooks/useOutageNotifications.ts";
import { getAreaMarkerCoordinate } from "./services/geocodingService.js";
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
} from "./firebase.js";
import {
  deleteOutage,
  getExpiredActiveOutages,
  loadCachedOutages,
  markExpiredOutagesCompleted,
  seedInitialOutages,
  subscribeToOutages,
  updateOutageRestorationStage,
  updateOutageStatus,
} from "./services/outageService.js";
import {
  deleteCitizenVerification,
  loadCachedVerifications,
  subscribeToVerifications,
  updateCitizenVerification,
} from "./services/verificationService.js";
import { outageMatchesDistrict } from "./utils/districtMatcher.js";

const FAVORITE_AREAS_KEY = "pls_favorite_areas_v1";

function loadFavoriteAreas() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FAVORITE_AREAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === "string" && item.trim()).slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

const EMPTY_TAB_MESSAGES = {
  completed: {
    title: "Belum ada pemadaman berstatus selesai",
    description:
      "Pengumuman yang telah ditandai selesai oleh pengelola akan muncul di sini.",
  },
  all: {
    title: "Belum ada pengumuman tersedia",
    description: "Belum ada data pengumuman yang dapat ditampilkan saat ini.",
  },
};

function enrichInitialOutages() {
  return INITIAL_OUTAGES.map((item) => ({
    ...item,
    areaPins: item.areas
      .map((area) => getAreaMarkerCoordinate(area))
      .filter(Boolean),
  }));
}

export default function App() {
  const [user, setUser] = useState(null);
  const [isExtraAdmin, setIsExtraAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [firestoreOutages, setFirestoreOutages] = useState([]);
  const [cachedOutages] = useState(() => loadCachedOutages());
  const [hasLoadedFirestore, setHasLoadedFirestore] = useState(false);
  const [firestoreVerifications, setFirestoreVerifications] = useState([]);
  const [cachedVerifications] = useState(() => loadCachedVerifications());
  const [hasLoadedVerifications, setHasLoadedVerifications] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [isSeeding, setIsSeeding] = useState(false);
  const hasAutoSeededRef = useRef(false);

  const [activeView, setActiveView] = useState("pantauan"); // "pantauan" | "riwayat"
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [favoriteAreas, setFavoriteAreas] = useState(loadFavoriteAreas);
  const [mobilePane, setMobilePane] = useState("list");
  const [isCompletingExpired, setIsCompletingExpired] = useState(false);
  const [isInputModalOpen, setIsInputModalOpen] = useState(false);
  const [hasOpenedModal, setHasOpenedModal] = useState(false);
  const [editingOutage, setEditingOutage] = useState(null);
  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
  const [hasOpenedVerificationModal, setHasOpenedVerificationModal] = useState(false);
  const [verificationPreset, setVerificationPreset] = useState(null);
  const [focusedVerificationId, setFocusedVerificationId] = useState(null);
  const [focusedPinRequest, setFocusedPinRequest] = useState(null);
  const [selectedTimelineId, setSelectedTimelineId] = useState(null);
  const [nowDate, setNowDate] = useState(() => new Date());

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNowDate(new Date());
    }, 30000);
    return () => window.clearInterval(timerId);
  }, []);

  const isAdmin = Boolean(
    user?.emailVerified &&
      (user?.email === BOOTSTRAPPED_ADMIN_EMAIL || isExtraAdmin)
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setIsExtraAdmin(false);
      if (currentUser) {
        setAuthError("");
      }

      if (
        currentUser &&
        currentUser.emailVerified &&
        currentUser.email !== BOOTSTRAPPED_ADMIN_EMAIL
      ) {
        try {
          const adminSnap = await getDoc(doc(db, "admins", currentUser.uid));
          if (adminSnap.exists()) {
            setIsExtraAdmin(true);
          }
        } catch {
          setIsExtraAdmin(false);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToOutages(
      (items) => {
        setFirestoreOutages(items);
        setHasLoadedFirestore(true);
        setLoadError("");
      },
      () => {
        setHasLoadedFirestore(true);
        setLoadError(
          "Tidak dapat membaca pembaruan real-time dari server database. Menampilkan jadwal tersimpan lokal."
        );
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToVerifications(
      (items) => {
        setFirestoreVerifications(items);
        setHasLoadedVerifications(true);
      },
      () => {
        setHasLoadedVerifications(true);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (
      hasLoadedFirestore &&
      firestoreOutages.length === 0 &&
      isAdmin &&
      user &&
      !hasAutoSeededRef.current
    ) {
      hasAutoSeededRef.current = true;
      setIsSeeding(true);
      seedInitialOutages(user)
        .catch(() => {
          hasAutoSeededRef.current = false;
        })
        .finally(() => setIsSeeding(false));
    }
  }, [hasLoadedFirestore, firestoreOutages.length, isAdmin, user]);

  useEffect(() => {
    function handleShortcutKeyDown(event) {
      if (
        !event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "c"
      ) {
        return;
      }

      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isEditable) return;

      const selectedText = window.getSelection()?.toString().trim();
      if (selectedText) return;

      event.preventDefault();
      setEditingOutage(null);
      setHasOpenedModal(true);
      setIsInputModalOpen((prev) => !prev);
    }

    window.addEventListener("keydown", handleShortcutKeyDown);
    return () => window.removeEventListener("keydown", handleShortcutKeyDown);
  }, []);

  const isSyncedFromFirestore = firestoreOutages.length > 0;
  const outages = useMemo(() => {
    if (isSyncedFromFirestore) return firestoreOutages;
    if (cachedOutages.length > 0) return cachedOutages;
    return enrichInitialOutages();
  }, [isSyncedFromFirestore, firestoreOutages, cachedOutages]);

  const verifications = useMemo(() => {
    if (hasLoadedVerifications) return firestoreVerifications;
    return cachedVerifications;
  }, [hasLoadedVerifications, firestoreVerifications, cachedVerifications]);

  const userVerifications = useMemo(() => {
    if (!user?.uid) return [];
    return verifications.filter((item) => item.createdBy === user.uid);
  }, [verifications, user?.uid]);

  const notifications = useOutageNotifications(outages, favoriteAreas, nowDate);

  const expiredActiveCount = useMemo(
    () => getExpiredActiveOutages(outages, nowDate).length,
    [outages, nowDate]
  );

  const counts = useMemo(() => {
    return {
      all: outages.length,
      scheduled: outages.filter((item) => item.status === "scheduled").length,
      citizen_report: outages.filter((item) => item.status === "citizen_report")
        .length,
      completed: outages.filter((item) => item.status === "completed").length,
    };
  }, [outages]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOutages = useMemo(() => {
    return outages.filter((item) => {
      const matchesTab =
        activeFilter === "all" || item.status === activeFilter;

      if (!matchesTab) return false;
      if (!outageMatchesDistrict(item, selectedDistrict)) return false;
      if (!normalizedQuery) return true;

      const matchesArea = item.areas.some((area) =>
        area.toLowerCase().includes(normalizedQuery)
      );
      const matchesUnit = (item.unit || "")
        .toLowerCase()
        .includes(normalizedQuery);
      const matchesTitle = (item.title || "")
        .toLowerCase()
        .includes(normalizedQuery);

      return matchesArea || matchesUnit || matchesTitle;
    });
  }, [outages, activeFilter, selectedDistrict, normalizedQuery]);

  const areaStats = useMemo(() => {
    const totalAreasCount = outages.reduce(
      (sum, item) => sum + item.areas.length,
      0
    );
    const totalPinsCount = outages.reduce(
      (sum, item) =>
        item.status === "completed"
          ? sum
          : sum + (item.areaPins?.length || 0),
      0
    );
    const matchedAreasCount = filteredOutages.reduce((sum, item) => {
      if (!normalizedQuery) return sum + item.areas.length;
      const areaMatches = item.areas.filter((area) =>
        area.toLowerCase().includes(normalizedQuery)
      ).length;
      return sum + (areaMatches > 0 ? areaMatches : item.areas.length);
    }, 0);

    return { totalAreasCount, matchedAreasCount, totalPinsCount };
  }, [outages, filteredOutages, normalizedQuery]);

  async function handleSignIn() {
    setAuthLoading(true);
    setAuthError("");
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = error?.code || "";
      if (code === "auth/network-request-failed") {
        setAuthError(
          "Tidak dapat menghubungi layanan autentikasi Google. Periksa koneksi internet atau matikan pemblokir skrip/iklan untuk identitytoolkit.googleapis.com, lalu coba lagi."
        );
      } else if (code === "auth/popup-blocked") {
        setAuthError(
          "Jendela pop-up login diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba masuk kembali."
        );
      } else if (code === "auth/popup-closed-by-user") {
        setAuthError("Proses masuk dibatalkan sebelum selesai.");
      } else if (code === "auth/unauthorized-domain") {
        setAuthError(
          "Domain pratinjau ini belum diotorisasi pada Firebase Auth."
        );
      } else {
        setAuthError(
          "Gagal masuk dengan Google. Silakan coba beberapa saat lagi."
        );
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    setAuthError("");
    await signOut(auth);
  }

  async function handleSeedInitialData() {
    if (!user) return;
    setIsSeeding(true);
    try {
      await seedInitialOutages(user);
    } finally {
      setIsSeeding(false);
    }
  }

  function handleJumpToMap() {
    setActiveView("pantauan");
    setMobilePane("map");
    window.setTimeout(() => {
      const mapElement = document.getElementById("peta-samarinda");
      if (mapElement) {
        mapElement.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  }

  function handleFocusPin(key) {
    setFocusedPinRequest({ key, ts: Date.now() });
    if (window.innerWidth < 1024) {
      handleJumpToMap();
    }
  }

  function handleSelectTimelineOutage(outageId) {
    setActiveView("pantauan");
    setSelectedTimelineId(outageId);
    setActiveFilter("all");
    setSelectedDistrict("all");
    setSearchQuery("");
    setMobilePane("list");
    window.setTimeout(() => {
      const el = document.getElementById(`outage-${outageId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 80);
  }

  function handleEditOutage(outage) {
    setEditingOutage(outage);
    setHasOpenedModal(true);
    setIsInputModalOpen(true);
  }

  function handleOpenVerificationModal(preset = null) {
    setVerificationPreset(preset);
    setHasOpenedVerificationModal(true);
    setIsVerificationModalOpen(true);
  }

  function handleVerificationCreated(docId) {
    setFocusedVerificationId(docId);
    handleJumpToMap();
  }

  async function handleToggleVerificationCondition(item) {
    const nextCondition = item.condition === "outage" ? "power_on" : "outage";
    await updateCitizenVerification(item.id, nextCondition, item.note || "");
  }

  async function handleDeleteVerification(id) {
    await deleteCitizenVerification(id);
    if (focusedVerificationId === id) {
      setFocusedVerificationId(null);
    }
  }

  function persistFavorites(nextList) {
    setFavoriteAreas(nextList);
    try {
      window.localStorage.setItem(FAVORITE_AREAS_KEY, JSON.stringify(nextList));
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }

  function handleAddFavoriteArea(rawName) {
    const cleaned = String(rawName || "").trim().slice(0, 80);
    if (cleaned.length < 2) {
      return { error: "Nama wilayah terlalu pendek." };
    }
    if (
      favoriteAreas.some((item) => item.toLowerCase() === cleaned.toLowerCase())
    ) {
      return { error: `"${cleaned}" sudah tersimpan di Wilayah Saya.` };
    }
    if (favoriteAreas.length >= 5) {
      return { error: "Maksimal 5 wilayah favorit yang dapat disimpan." };
    }
    persistFavorites([...favoriteAreas, cleaned]);
    return { ok: true };
  }

  function handleRemoveFavoriteArea(areaName) {
    persistFavorites(
      favoriteAreas.filter(
        (item) => item.toLowerCase() !== String(areaName).toLowerCase()
      )
    );
  }

  function handleToggleFavoriteArea(areaName) {
    const exists = favoriteAreas.some(
      (item) => item.toLowerCase() === String(areaName).toLowerCase()
    );
    if (exists) {
      handleRemoveFavoriteArea(areaName);
    } else {
      handleAddFavoriteArea(areaName);
    }
  }

  async function handleCompleteExpiredOutages() {
    if (!isAdmin || !isSyncedFromFirestore) return;
    setIsCompletingExpired(true);
    try {
      await markExpiredOutagesCompleted(outages);
      setFocusedPinRequest(null);
    } catch {
      setLoadError("Gagal menandai jadwal lewat waktu sebagai selesai.");
    } finally {
      setIsCompletingExpired(false);
    }
  }

  function handleResetFilters() {
    setSearchQuery("");
    setActiveFilter("all");
    setSelectedDistrict("all");
    setFocusedPinRequest(null);
  }

  function handleSelectUlpFilter({ status = "all", keyword = "" }) {
    setActiveFilter(status);
    setSearchQuery(keyword);
    setFocusedPinRequest(null);
  }

  function handleSearchChange(value) {
    setSearchQuery(value);
    setFocusedPinRequest(null);
  }

  function handleFilterChange(nextFilter) {
    setActiveFilter(nextFilter);
    setFocusedPinRequest(null);
  }

  function handleDistrictChange(nextDistrict) {
    setSelectedDistrict(nextDistrict);
    setFocusedPinRequest(null);
  }

  const emptyTabInfo =
    EMPTY_TAB_MESSAGES[activeFilter] || EMPTY_TAB_MESSAGES.all;

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen flex-col bg-[#F4F8FA] text-slate-900">
        {/* Latar atmosferik halus agar kartu tetap kontras dan nyaman dibaca */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-gradient-to-b from-cyan-100/45 via-sky-50/30 to-transparent"
        />

        <Header
          activeView={activeView}
          onChangeView={setActiveView}
          onOpenInputModal={() => {
            setEditingOutage(null);
            setHasOpenedModal(true);
            setIsInputModalOpen(true);
          }}
          onOpenVerificationModal={handleOpenVerificationModal}
          onJumpToMap={handleJumpToMap}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3.5 py-4 sm:space-y-5 sm:px-6 sm:py-5">
          {authError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/95 px-4 py-3 text-xs text-red-900 sm:text-sm"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError("")}
                className="shrink-0 font-semibold text-red-800 underline hover:text-red-950"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Pengalih tampilan pada layar kecil (pada desktop tersedia di header) */}
          <nav
            aria-label="Navigasi tampilan mobile"
            className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-xs md:hidden"
          >
            <button
              type="button"
              onClick={() => setActiveView("pantauan")}
              aria-current={activeView === "pantauan" ? "page" : undefined}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeView === "pantauan"
                  ? "bg-[#007A91] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Pantauan &amp; Peta</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("riwayat")}
              aria-current={activeView === "riwayat" ? "page" : undefined}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeView === "riwayat"
                  ? "bg-[#007A91] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Riwayat 30 Hari</span>
            </button>
          </nav>

          <RealTimeStatusBanner
            isSyncedFromFirestore={isSyncedFromFirestore}
            nowDate={nowDate}
            outages={outages}
            verifications={verifications}
            onJumpToMap={handleJumpToMap}
            onOpenVerificationModal={handleOpenVerificationModal}
          />

          {activeView === "riwayat" ? (
            <RiwayatPemadamanView
              outages={outages}
              isSyncedFromFirestore={isSyncedFromFirestore}
              hasLoadedFirestore={hasLoadedFirestore}
              nowDate={nowDate}
              onSelectOutageInMain={handleSelectTimelineOutage}
              onSelectAreaInMain={(areaName) => {
                setActiveView("pantauan");
                setSearchQuery(areaName);
                setActiveFilter("all");
                setSelectedDistrict("all");
                setFocusedPinRequest(null);
                setMobilePane("list");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          ) : (
            <>
          <SummaryCards
            outages={outages}
            verifications={verifications}
            nowDate={nowDate}
            totalAnnouncements={outages.length}
            scheduledCount={counts.scheduled}
            completedCount={counts.completed}
            totalAreasCount={areaStats.totalAreasCount}
            matchedAreasCount={areaStats.matchedAreasCount}
            hasSearchQuery={Boolean(normalizedQuery)}
            activeFilter={activeFilter}
            onQuickFilter={handleFilterChange}
            onJumpToMap={handleJumpToMap}
          />

          <AreaStatusChecker
            outages={outages}
            verifications={verifications}
            nowDate={nowDate}
            favoriteAreas={favoriteAreas}
            onAddFavoriteArea={handleAddFavoriteArea}
            onFocusPin={handleFocusPin}
            onOpenVerificationModal={handleOpenVerificationModal}
          />

          <FavoriteAreasPanel
            favoriteAreas={favoriteAreas}
            onAddFavoriteArea={handleAddFavoriteArea}
            onRemoveFavoriteArea={handleRemoveFavoriteArea}
            onFilterByArea={(area) => {
              setSearchQuery(area);
              setActiveFilter("all");
              setSelectedDistrict("all");
              setFocusedPinRequest(null);
              setMobilePane("list");
            }}
            outages={outages}
            nowDate={nowDate}
            notifications={notifications}
          />

          <PreparednessChecklist outages={outages} nowDate={nowDate} />

          {/* Area Kerja Utama: Daftar Jadwal & Peta Sebaran Samarinda */}
          <div className="space-y-4">
            <FilterBar
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              activeFilter={activeFilter}
              onFilterChange={handleFilterChange}
              selectedDistrict={selectedDistrict}
              onDistrictChange={handleDistrictChange}
              counts={counts}
              filteredCount={filteredOutages.length}
              onResetFilters={handleResetFilters}
            />

            {/* Sakelar cepat Daftar vs Peta pada tampilan HP */}
            <div
              role="tablist"
              aria-label="Pilih tampilan daftar atau peta di layar kecil"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 p-1 lg:hidden"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobilePane === "list"}
                onClick={() => setMobilePane("list")}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mobilePane === "list"
                    ? "bg-[#007A91] text-white shadow-xs"
                    : "text-slate-600 hover:text-cyan-950"
                }`}
              >
                <ListFilter className="h-4 w-4" aria-hidden="true" />
                <span>Daftar Jadwal ({filteredOutages.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePane === "map"}
                onClick={() => setMobilePane("map")}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mobilePane === "map"
                    ? "bg-[#007A91] text-white shadow-xs"
                    : "text-slate-600 hover:text-cyan-950"
                }`}
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Peta Wilayah</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12 lg:items-start">
              <div
                className={`space-y-4 lg:col-span-7 ${
                  mobilePane === "map" ? "hidden lg:block" : "block"
                }`}
              >
                {loadError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900 backdrop-blur-md"
                  >
                    {loadError}
                  </div>
                )}

                {!hasLoadedFirestore ? (
                  <div
                    aria-busy="true"
                    className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
                  >
                    <div className="h-5 w-44 rounded bg-slate-200" />
                    <div className="h-6 w-2/3 rounded bg-slate-200" />
                    <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                      <div className="h-14 rounded-lg bg-slate-100" />
                      <div className="h-14 rounded-lg bg-slate-100" />
                    </div>
                  </div>
                ) : filteredOutages.length > 0 ? (
                  <div className="space-y-4">
                    <AnimatePresence mode="popLayout">
                      {filteredOutages.map((outage) => {
                        const canManageCard = Boolean(
                          isAdmin ||
                            (user?.uid &&
                              outage.createdBy === user.uid &&
                              outage.status === "citizen_report")
                        );
                        return (
                          <OutageCard
                            key={outage.id}
                            outage={outage}
                            verifications={verifications}
                            nowDate={nowDate}
                            searchQuery={searchQuery}
                            canManage={canManageCard}
                            isFromFirestore={isSyncedFromFirestore}
                            isHighlighted={selectedTimelineId === outage.id}
                            favoriteAreas={favoriteAreas}
                            onToggleFavoriteArea={handleToggleFavoriteArea}
                            onFocusPin={handleFocusPin}
                            onEditOutage={handleEditOutage}
                            onChangeRestorationStage={(id, stage) =>
                              updateOutageRestorationStage(id, stage)
                            }
                            onMarkCompleted={async (id) => {
                              await updateOutageStatus(id, "completed");
                              setFocusedPinRequest((prev) =>
                                prev?.key?.startsWith(`${id}::`) ? null : prev
                              );
                            }}
                            onDeleteOutage={(id) => deleteOutage(id)}
                            onOpenVerification={handleOpenVerificationModal}
                          />
                        );
                      })}
                    </AnimatePresence>
                  </div>
                ) : normalizedQuery || selectedDistrict !== "all" ? (
                  <div className="rounded-2xl border border-slate-200/85 bg-white p-8 text-center">
                    <SearchX
                      className="mx-auto h-8 w-8 text-slate-400"
                      aria-hidden="true"
                    />
                    <h2 className="mt-3 text-base font-semibold text-slate-900">
                      {normalizedQuery
                        ? `Lokasi “${searchQuery.trim()}” tidak ditemukan`
                        : "Tidak ada jadwal pada kecamatan ini"}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Tidak ada nama jalan atau perumahan yang cocok pada filter
                      saat ini. Coba kata kunci lain atau tampilkan semua
                      pengumuman.
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
                    >
                      Reset pencarian dan filter
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/85 bg-white p-8 text-center">
                    <Inbox
                      className="mx-auto h-8 w-8 text-slate-400"
                      aria-hidden="true"
                    />
                    <h2 className="mt-3 text-base font-semibold text-slate-900">
                      {emptyTabInfo.title}
                    </h2>
                    <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-slate-600">
                      {emptyTabInfo.description}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {activeFilter !== "all" && (
                        <button
                          type="button"
                          onClick={() => setActiveFilter("all")}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
                        >
                          Lihat semua pengumuman
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <aside
                className={`lg:sticky lg:top-20 lg:col-span-5 ${
                  mobilePane === "list" ? "hidden lg:block" : "block"
                }`}
              >
                <SamarindaMap
                  outages={filteredOutages}
                  verifications={verifications}
                  focusedPinRequest={focusedPinRequest}
                  focusedVerificationId={focusedVerificationId}
                  nowDate={nowDate}
                  onOpenVerificationModal={handleOpenVerificationModal}
                  currentUserUid={user?.uid || null}
                  isAdmin={isAdmin}
                  onToggleVerificationCondition={handleToggleVerificationCondition}
                  onDeleteVerification={handleDeleteVerification}
                />
              </aside>
            </div>
          </div>

          {/* Analitik & Lini Masa Pendukung (Di bawah fokus utama agar tidak membebani guliran awal) */}
          <section aria-label="Analitik dan lini masa pemadaman 30 hari" className="pt-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#007A91]" aria-hidden="true" />
                <span>Lini Masa Harian &amp; Statistik ULP (30 Hari)</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveView("riwayat");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#007A91] underline decoration-cyan-300 underline-offset-2 hover:text-cyan-950"
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Buka Riwayat Pemadaman per Kecamatan</span>
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12 xl:items-stretch">
              <div className="xl:col-span-5">
                <ScheduleTimeline
                  outages={outages}
                  nowDate={nowDate}
                  activeOutageId={selectedTimelineId}
                  onSelectOutage={handleSelectTimelineOutage}
                />
              </div>
              <div className="xl:col-span-7">
                <UlpOutageFrequencyChart
                  outages={outages}
                  activeSearchQuery={searchQuery}
                  onSelectUlpFilter={handleSelectUlpFilter}
                />
              </div>
            </div>

            <div className="mt-4 sm:mt-5">
              <OutageDurationStatsDashboard
                outages={outages}
                isSyncedFromFirestore={isSyncedFromFirestore}
                hasLoadedFirestore={hasLoadedFirestore}
                nowDate={nowDate}
              />
            </div>
          </section>
            </>
          )}
        </main>

        <footer className="border-t border-slate-200/85 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs leading-relaxed text-slate-600 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="font-semibold text-slate-800">
                Pantau Listrik Samarinda — Info Pemadaman &amp; Peta Wilayah (WITA)
              </p>
              <p className="text-slate-500">
                Tetap verifikasi jadwal resmi melalui aplikasi PLN Mobile atau
                kanal pengaduan resmi PT PLN (Persero).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <a
                href="tel:0541741531"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/75 px-3 py-1.5 font-mono font-semibold text-cyan-950 transition-colors hover:bg-cyan-100"
              >
                <PhoneCall className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                <span>Pengaduan PLN: 0541-741531</span>
              </a>
              <a
                href="tel:123"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <span>PLN 123</span>
              </a>
              <a
                href="mailto:pln123@pln.co.id"
                className="inline-flex min-h-[38px] items-center gap-1.5 text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-cyan-900"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>pln123@pln.co.id</span>
              </a>
            </div>
          </div>
        </footer>

        {hasOpenedModal && (
          <Suspense fallback={null}>
            <AnnouncementModal
              isOpen={isInputModalOpen}
              onClose={() => {
                setIsInputModalOpen(false);
                setEditingOutage(null);
              }}
              editingOutage={editingOutage}
              user={user}
              isAdmin={isAdmin}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              authLoading={authLoading}
              authError={authError}
              isSyncedFromFirestore={isSyncedFromFirestore}
              onSeedInitialData={handleSeedInitialData}
              isSeeding={isSeeding}
              expiredActiveCount={expiredActiveCount}
              onCompleteExpired={handleCompleteExpiredOutages}
              isCompletingExpired={isCompletingExpired}
              allOutages={outages}
            />
          </Suspense>
        )}

        {hasOpenedVerificationModal && (
          <Suspense fallback={null}>
            <CitizenVerificationModal
              isOpen={isVerificationModalOpen}
              onClose={() => {
                setIsVerificationModalOpen(false);
                setVerificationPreset(null);
              }}
              preset={verificationPreset}
              activeOutages={outages}
              user={user}
              onSignIn={handleSignIn}
              authLoading={authLoading}
              authError={authError}
              userVerifications={userVerifications}
              onVerificationCreated={handleVerificationCreated}
            />
          </Suspense>
        )}
        <OfflineIndicator />
      </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
