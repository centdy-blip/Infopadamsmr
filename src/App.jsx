import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  CalendarClock,
  Inbox,
  LocateFixed,
  Mail,
  Map as MapIcon,
  PhoneCall,
  Radio,
  SearchX,
  ShieldCheck,
} from "lucide-react";
import AreaStatusChecker from "./components/AreaStatusChecker.jsx";
import DistrictImpactOverview from "./components/DistrictImpactOverview.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import FavoriteAreasPanel from "./components/FavoriteAreasPanel.jsx";
import FilterBar from "./components/FilterBar.jsx";
import Header from "./components/Header.jsx";
import OfflineIndicator from "./components/OfflineIndicator.jsx";
import OutageCard from "./components/OutageCard.jsx";
import PreparednessChecklist from "./components/PreparednessChecklist.jsx";
import RealTimeStatusBanner from "./components/RealTimeStatusBanner.jsx";
import SamarindaMap from "./components/SamarindaMap.jsx";
import ScheduleTimeline from "./components/ScheduleTimeline.jsx";
import SummaryCards from "./components/SummaryCards.jsx";
import ThemeSwitcher from "./components/ThemeSwitcher.jsx";

const AnnouncementModal = lazy(() =>
  import("./components/AnnouncementModal.jsx")
);
const CitizenVerificationModal = lazy(() =>
  import("./components/CitizenVerificationModal.jsx")
);
const AdminPortalView = lazy(() =>
  import("./components/AdminPortalView.jsx")
);

import { INITIAL_OUTAGES } from "./data/outages.js";
import { useAppTheme } from "./hooks/useAppTheme.ts";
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
  getReadableFirestoreError,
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
  moderateCitizenVerification,
  subscribeToVerifications,
  updateCitizenVerification,
} from "./services/verificationService.js";
import { getWitaClockInfo, getWitaTodayIso } from "./utils/dateFormatter.js";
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
  all: {
    title: "Tidak ada jadwal pemadaman aktif",
    description:
      "Saat ini tidak ada jadwal pemadaman listrik aktif untuk wilayah PLN ULP Samarinda Ilir.",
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

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState("all");
  const [favoriteAreas, setFavoriteAreas] = useState(loadFavoriteAreas);
  const [mobileTab, setMobileTab] = useState("schedule");
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [isAdminView, setIsAdminView] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#admin"
  );
  const [isCompletingExpired, setIsCompletingExpired] = useState(false);
  const [isInputModalOpen, setIsInputModalOpen] = useState(false);
  const [hasOpenedModal, setHasOpenedModal] = useState(false);
  const [editingOutage, setEditingOutage] = useState(null);
  const promotingVerificationRef = useRef(null);

  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
  const [hasOpenedVerificationModal, setHasOpenedVerificationModal] = useState(false);
  const [verificationPreset, setVerificationPreset] = useState(null);
  const [focusedVerificationId, setFocusedVerificationId] = useState(null);
  const [focusedPinRequest, setFocusedPinRequest] = useState(null);
  const [selectedTimelineId, setSelectedTimelineId] = useState(null);
  const [nowDate, setNowDate] = useState(() => new Date());
  const { themeMode, resolvedTheme, isDark, setThemeMode } = useAppTheme(nowDate);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNowDate(new Date());
    }, 30000);
    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    function handleHashChange() {
      setIsAdminView(window.location.hash === "#admin");
    }
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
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

  function openAdminPortal() {
    setIsAdminView(true);
    if (typeof window !== "undefined") {
      if (window.location.hash !== "#admin") {
        window.history.replaceState(null, "", "#admin");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function closeAdminPortal() {
    setIsAdminView(false);
    if (typeof window !== "undefined") {
      if (window.location.hash === "#admin") {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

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
      if (isAdminView) {
        closeAdminPortal();
      } else {
        openAdminPortal();
      }
    }

    window.addEventListener("keydown", handleShortcutKeyDown);
    return () => window.removeEventListener("keydown", handleShortcutKeyDown);
  }, [isAdminView]);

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

  const publicVerifications = useMemo(
    () => verifications.filter((v) => v && v.adminStatus !== "rejected"),
    [verifications]
  );

  const pendingVerificationsCount = useMemo(
    () =>
      verifications.filter(
        (v) => v?.adminStatus !== "verified" && v?.adminStatus !== "rejected"
      ).length,
    [verifications]
  );

  const userVerifications = useMemo(() => {
    if (!user?.uid) return [];
    return verifications.filter((item) => item.createdBy === user.uid);
  }, [verifications, user?.uid]);

  const activeOutages = useMemo(
    () => outages.filter((item) => item && item.status !== "completed"),
    [outages]
  );

  const notifications = useOutageNotifications(
    activeOutages,
    favoriteAreas,
    nowDate
  );

  const expiredActiveCount = useMemo(
    () => getExpiredActiveOutages(activeOutages, nowDate).length,
    [activeOutages, nowDate]
  );

  const counts = useMemo(() => {
    return {
      all: activeOutages.length,
      scheduled: activeOutages.filter((item) => item.status === "scheduled")
        .length,
      citizen_report: activeOutages.filter(
        (item) => item.status === "citizen_report"
      ).length,
    };
  }, [activeOutages]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOutages = useMemo(() => {
    return activeOutages.filter((item) => {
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
  }, [activeOutages, activeFilter, selectedDistrict, normalizedQuery]);

  const areaStats = useMemo(() => {
    const totalAreasCount = activeOutages.reduce(
      (sum, item) => sum + item.areas.length,
      0
    );
    const totalPinsCount = activeOutages.reduce(
      (sum, item) => sum + (item.areaPins?.length || 0),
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
  }, [activeOutages, filteredOutages, normalizedQuery]);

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
    setLoadError("");
    try {
      await seedInitialOutages(user);
    } catch (error) {
      setLoadError(
        getReadableFirestoreError(
          error,
          "Gagal menyinkronkan jadwal awal ke server database."
        )
      );
    } finally {
      setIsSeeding(false);
    }
  }

  function switchMobileTab(nextTab) {
    setMobileTab(nextTab);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleNavigateSection(tabId, targetId) {
    closeAdminPortal();
    setMobileTab(tabId);
    window.setTimeout(() => {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 50);
  }

  function handleJumpToMap() {
    closeAdminPortal();
    setMobileTab("map");
    window.setTimeout(() => {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const mapElement = document.getElementById("peta-samarinda");
      if (mapElement) {
        mapElement.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  }

  function handleFocusPin(key) {
    setFocusedPinRequest({ key, ts: Date.now() });
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      handleJumpToMap();
    }
  }

  function handleSelectTimelineOutage(outageId) {
    setSelectedTimelineId(outageId);
    setActiveFilter("all");
    setSelectedDistrict("all");
    setSearchQuery("");
    setMobileTab("schedule");
    window.setTimeout(() => {
      const el = document.getElementById(`outage-${outageId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 80);
  }

  function handleEditOutage(outage) {
    promotingVerificationRef.current = null;
    setEditingOutage(outage);
    setHasOpenedModal(true);
    setIsInputModalOpen(true);
  }

  function handleOpenNewAnnouncementModal() {
    promotingVerificationRef.current = null;
    setEditingOutage(null);
    setHasOpenedModal(true);
    setIsInputModalOpen(true);
  }

  function handlePromoteVerificationToOutage(verification) {
    if (!verification) return;
    const clock = getWitaClockInfo(new Date());
    const startH = Math.floor(clock.minutesOfDay / 60);
    const startM = Math.floor((clock.minutesOfDay % 60) / 15) * 15;
    const endTotalMins = Math.min(24 * 60 - 1, startH * 60 + startM + 120);
    const endH = Math.floor(endTotalMins / 60);
    const endM = endTotalMins % 60;

    promotingVerificationRef.current = verification;
    setEditingOutage({
      title: `Gangguan listrik terkonfirmasi warga — ${verification.areaName}`,
      status: "scheduled",
      category: "emergency",
      unit: "PLN ULP Samarinda Ilir · Manager PLN UP3 Samarinda",
      date: getWitaTodayIso(new Date()),
      start_time: `${String(startH).padStart(2, "0")}:${String(startM).padStart(2, "0")}`,
      end_time: `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`,
      areas: [verification.areaName],
      areaPins: [
        {
          name: verification.areaName,
          lat: verification.lat,
          lng: verification.lng,
          displayName: verification.areaName,
          source: verification.coordinateSource || "Laporan Warga",
        },
      ],
      reason:
        verification.note ||
        `Laporan padam terverifikasi warga di sekitar ${verification.areaName}${
          verification.district ? ` (${verification.district})` : ""
        }.`,
      advisory: "Mohon berhati-hati dan cabut perangkat elektronik sensitif hingga suplai kembali stabil.",
    });
    setHasOpenedModal(true);
    setIsInputModalOpen(true);
  }

  async function handleOutageSaved(savedOutageId) {
    const promotedVerification = promotingVerificationRef.current;
    promotingVerificationRef.current = null;
    if (promotedVerification && user && isAdmin) {
      try {
        await moderateCitizenVerification(
          promotedVerification.id,
          {
            adminStatus: "verified",
            adminNote:
              promotedVerification.adminNote ||
              "Diverifikasi dan diterbitkan ke jadwal resmi",
            promotedOutageId: savedOutageId,
          },
          user
        );
      } catch {
        // Jadwal sudah tersimpan; biarkan admin lanjut tanpa memecah alur
      }
    }
  }

  function handleFocusVerificationFromAdmin(verificationId) {
    setFocusedVerificationId(verificationId);
    handleJumpToMap();
  }

  function handleOpenVerificationModal(preset = null) {
    closeAdminPortal();
    setVerificationPreset(preset);
    setHasOpenedVerificationModal(true);
    setIsVerificationModalOpen(true);

    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileTab((prev) =>
        prev === "schedule" || prev === "map" ? prev : "map"
      );
    }

    window.setTimeout(() => {
      const formEl = document.getElementById("form-lapor-kondisi");
      if (formEl) {
        formEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 90);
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
    setLoadError("");
    try {
      await markExpiredOutagesCompleted(outages);
      setFocusedPinRequest(null);
    } catch (error) {
      setLoadError(
        getReadableFirestoreError(
          error,
          "Gagal menandai jadwal lewat waktu sebagai selesai."
        )
      );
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

  const mobileNavItems = [
    {
      id: "schedule",
      label: "Jadwal",
      icon: CalendarClock,
      badge: activeOutages.length > 0 ? activeOutages.length : null,
    },
    {
      id: "map",
      label: "Peta",
      icon: MapIcon,
      badge: null,
    },
    {
      id: "tools",
      label: "Cek Lokasi",
      icon: LocateFixed,
      badge: favoriteAreas.length > 0 ? favoriteAreas.length : null,
    },
    {
      id: "guide",
      label: "Siaga",
      icon: ShieldCheck,
      badge: null,
    },
  ];

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="relative flex min-h-screen flex-col bg-[var(--pls-bg)] text-[var(--pls-text)] transition-colors">
          <div
            aria-hidden="true"
            style={{
              backgroundImage:
                "radial-gradient(ellipse 80% 45% at 50% 0%, var(--pls-glow-primary), transparent), radial-gradient(ellipse 50% 35% at 85% 5%, var(--pls-glow-secondary), transparent)",
            }}
            className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-96 transition-all"
          />

          <Header
            onOpenAdminPortal={openAdminPortal}
            onOpenVerificationModal={handleOpenVerificationModal}
            onNavigateSection={handleNavigateSection}
            activeMobileTab={mobileTab}
            isAdmin={isAdmin}
            isAdminView={isAdminView}
            pendingVerificationsCount={pendingVerificationsCount}
          />

          <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3.5 pt-4 pb-24 sm:space-y-5 sm:px-6 sm:pt-5 lg:pb-10">
            <ThemeSwitcher
              themeMode={themeMode}
              resolvedTheme={resolvedTheme}
              onChangeTheme={setThemeMode}
            />

            {isAdminView ? (
              <Suspense
                fallback={
                  <div className="rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-8 text-center text-sm text-[var(--pls-text-muted)]">
                    Memuat Portal Admin...
                  </div>
                }
              >
                <AdminPortalView
                  user={user}
                  isAdmin={isAdmin}
                  isDarkTheme={isDark}
                  onSignIn={handleSignIn}
                  onSignOut={handleSignOut}
                  authLoading={authLoading}
                  authError={authError}
                  firestoreOutages={firestoreOutages}
                  isSyncedFromFirestore={isSyncedFromFirestore}
                  verifications={verifications}
                  nowDate={nowDate}
                  expiredActiveCount={expiredActiveCount}
                  onCompleteExpired={handleCompleteExpiredOutages}
                  isCompletingExpired={isCompletingExpired}
                  onSeedInitialData={handleSeedInitialData}
                  isSeeding={isSeeding}
                  onOpenNewAnnouncementModal={handleOpenNewAnnouncementModal}
                  onEditOutage={handleEditOutage}
                  onMarkCompleted={async (id) => {
                    await updateOutageStatus(id, "completed");
                  }}
                  onDeleteOutage={(id) => deleteOutage(id)}
                  onPromoteVerificationToOutage={handlePromoteVerificationToOutage}
                  onFocusVerificationOnMap={handleFocusVerificationFromAdmin}
                  onExitAdmin={closeAdminPortal}
                />
              </Suspense>
            ) : (
              <>
                {authError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/95 px-4 py-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200 sm:text-sm"
                  >
                    <span>{authError}</span>
                    <button
                      type="button"
                      onClick={() => setAuthError("")}
                      className="shrink-0 font-semibold text-red-800 underline hover:text-red-950 dark:text-red-200 dark:hover:text-white"
                    >
                      Tutup
                    </button>
                  </div>
                )}

                {/* Hero Situasi & KPI Ringkas: tampil di tab Jadwal pada HP & selalu tampil di desktop */}
                <div
                  className={
                    mobileTab === "schedule" ? "space-y-4 sm:space-y-5" : "hidden lg:block lg:space-y-5"
                  }
                >
                  <RealTimeStatusBanner
                    isSyncedFromFirestore={isSyncedFromFirestore}
                    nowDate={nowDate}
                    outages={activeOutages}
                    verifications={publicVerifications}
                    onJumpToMap={handleJumpToMap}
                    onOpenVerificationModal={handleOpenVerificationModal}
                  />

                  <SummaryCards
                    outages={activeOutages}
                    verifications={publicVerifications}
                    nowDate={nowDate}
                    scheduledCount={counts.scheduled}
                    totalAreasCount={areaStats.totalAreasCount}
                    matchedAreasCount={areaStats.matchedAreasCount}
                    hasSearchQuery={Boolean(normalizedQuery)}
                    activeFilter={activeFilter}
                    onQuickFilter={handleFilterChange}
                    onJumpToMap={handleJumpToMap}
                  />

                  <DistrictImpactOverview
                    outages={activeOutages}
                    selectedDistrict={selectedDistrict}
                    onSelectDistrict={handleDistrictChange}
                  />
                </div>

                {/* Hub Cek Lokasi & Wilayah Pantauan: tab Cek Lokasi di HP, 2-kolom berdampingan di desktop */}
                <section
                  id="cek-lokasi"
                  aria-label="Cek lokasi GPS dan wilayah pantauan favorit"
                  className={
                    mobileTab === "tools"
                      ? "grid grid-cols-1 gap-4 lg:grid-cols-12"
                      : "hidden lg:grid lg:grid-cols-12 lg:gap-5"
                  }
                >
                  <div className="lg:col-span-6">
                    <AreaStatusChecker
                      outages={activeOutages}
                      verifications={publicVerifications}
                      nowDate={nowDate}
                      favoriteAreas={favoriteAreas}
                      onAddFavoriteArea={handleAddFavoriteArea}
                      onFocusPin={handleFocusPin}
                      onOpenVerificationModal={handleOpenVerificationModal}
                    />
                  </div>

                  <div className="lg:col-span-6">
                    <FavoriteAreasPanel
                      favoriteAreas={favoriteAreas}
                      onAddFavoriteArea={handleAddFavoriteArea}
                      onRemoveFavoriteArea={handleRemoveFavoriteArea}
                      onFilterByArea={(area) => {
                        setSearchQuery(area);
                        setActiveFilter("all");
                        setSelectedDistrict("all");
                        setFocusedPinRequest(null);
                        switchMobileTab("schedule");
                      }}
                      outages={activeOutages}
                      nowDate={nowDate}
                      notifications={notifications}
                    />
                  </div>
                </section>

                {/* Area Kerja Utama: Form Lapor Kondisi (bila dibuka), Daftar Jadwal, & Peta Satelit tanpa bertumpuk */}
                <section
                  id="jadwal-utama"
                  aria-label="Daftar jadwal pemadaman dan peta wilayah Samarinda"
                  className={
                    mobileTab === "schedule" || mobileTab === "map"
                      ? "grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12 lg:items-start"
                      : "hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-5"
                  }
                >
                  {hasOpenedVerificationModal && isVerificationModalOpen && (
                    <div
                      className={`order-2 ${
                        isMapExpanded
                          ? "lg:order-2 lg:col-span-12"
                          : "lg:col-start-1 lg:col-span-6 lg:row-start-1"
                      }`}
                    >
                      <Suspense
                        fallback={
                          <div className="rounded-3xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-6 text-center text-xs font-medium text-[var(--pls-text-muted)]">
                            Memuat formulir verifikasi kondisi listrik...
                          </div>
                        }
                      >
                        <CitizenVerificationModal
                          isOpen={isVerificationModalOpen}
                          onClose={() => {
                            setIsVerificationModalOpen(false);
                            setVerificationPreset(null);
                          }}
                          preset={verificationPreset}
                          activeOutages={activeOutages}
                          user={user}
                          onSignIn={handleSignIn}
                          authLoading={authLoading}
                          authError={authError}
                          userVerifications={userVerifications}
                          onVerificationCreated={handleVerificationCreated}
                        />
                      </Suspense>
                    </div>
                  )}

                  <div
                    className={`order-3 space-y-4 ${
                      isMapExpanded
                        ? "lg:order-3 lg:col-span-12"
                        : isVerificationModalOpen
                          ? "lg:col-start-1 lg:col-span-6 lg:row-start-2"
                          : "lg:col-start-1 lg:col-span-6 lg:row-start-1"
                    } ${mobileTab === "schedule" ? "block" : "hidden lg:block"}`}
                  >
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

                    {loadError && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-amber-200 bg-amber-50/95 p-4 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/55 dark:text-amber-200"
                      >
                        {loadError}
                      </div>
                    )}

                    {!hasLoadedFirestore ? (
                      <div
                        aria-busy="true"
                        className="space-y-3 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-6"
                      >
                        <div className="h-5 w-44 rounded bg-slate-200 dark:bg-slate-700" />
                        <div className="h-6 w-2/3 rounded bg-slate-200 dark:bg-slate-700" />
                        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                          <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
                          <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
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
                                verifications={publicVerifications}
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
                      <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-8 text-center">
                        <SearchX
                          className="mx-auto h-8 w-8 text-[var(--pls-text-subtle)]"
                          aria-hidden="true"
                        />
                        <h2 className="mt-3 text-base font-semibold text-[var(--pls-text)]">
                          {normalizedQuery
                            ? `Lokasi “${searchQuery.trim()}” tidak ditemukan`
                            : "Tidak ada jadwal pada kecamatan ini"}
                        </h2>
                        <p className="mt-1 text-sm text-[var(--pls-text-muted)]">
                          Tidak ada nama jalan atau perumahan yang cocok pada filter
                          saat ini. Coba kata kunci lain atau tampilkan semua
                          pengumuman.
                        </p>
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-4 py-2 text-sm font-medium text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
                        >
                          Reset pencarian dan filter
                        </button>
                      </div>
                    ) : (
                      <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-8 text-center">
                        <Inbox
                          className="mx-auto h-8 w-8 text-[var(--pls-text-subtle)]"
                          aria-hidden="true"
                        />
                        <h2 className="mt-3 text-base font-semibold text-[var(--pls-text)]">
                          {emptyTabInfo.title}
                        </h2>
                        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[var(--pls-text-muted)]">
                          {emptyTabInfo.description}
                        </p>
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                          {activeFilter !== "all" && (
                            <button
                              type="button"
                              onClick={() => setActiveFilter("all")}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-4 py-2 text-sm font-medium text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
                            >
                              Lihat semua pengumuman
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <aside
                    id="peta-samarinda"
                    className={`order-1 ${
                      isMapExpanded
                        ? "lg:order-1 lg:col-span-12"
                        : isVerificationModalOpen
                          ? "lg:sticky lg:top-20 lg:col-start-7 lg:col-span-6 lg:row-start-1 lg:row-span-2"
                          : "lg:sticky lg:top-20 lg:col-start-7 lg:col-span-6 lg:row-start-1"
                    } ${mobileTab === "map" ? "block" : "hidden lg:block"}`}
                  >
                    <SamarindaMap
                      outages={filteredOutages}
                      verifications={publicVerifications}
                      focusedPinRequest={focusedPinRequest}
                      focusedVerificationId={focusedVerificationId}
                      nowDate={nowDate}
                      onOpenVerificationModal={handleOpenVerificationModal}
                      currentUserUid={user?.uid || null}
                      isAdmin={isAdmin}
                      onToggleVerificationCondition={handleToggleVerificationCondition}
                      onDeleteVerification={handleDeleteVerification}
                      isExpanded={isMapExpanded}
                      onToggleExpand={() => setIsMapExpanded((prev) => !prev)}
                    />
                  </aside>
                </section>

                {/* Lini Masa Jadwal Aktif (WITA) */}
                {activeOutages.length > 0 && (
                  <section
                    aria-label="Lini masa jadwal pemadaman aktif"
                    className={mobileTab === "schedule" ? "block" : "hidden lg:block"}
                  >
                    <ScheduleTimeline
                      outages={activeOutages}
                      nowDate={nowDate}
                      activeOutageId={selectedTimelineId}
                      onSelectOutage={handleSelectTimelineOutage}
                    />
                  </section>
                )}

                {/* Panduan Siaga & Kontak Pengaduan Cepat PLN ULP Samarinda Ilir */}
                <section
                  id="panduan-siaga"
                  aria-label="Panduan kesiapsiagaan dan layanan pengaduan resmi"
                  className={
                    mobileTab === "guide" ? "space-y-4" : "hidden lg:block lg:space-y-4"
                  }
                >
                  <PreparednessChecklist
                    outages={activeOutages}
                    nowDate={nowDate}
                    defaultOpen={mobileTab === "guide"}
                  />

                  {mobileTab === "guide" && (
                    <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 lg:hidden">
                      <h2 className="text-sm font-bold text-[var(--pls-text)]">
                        Layanan Pengaduan PLN ULP Samarinda Ilir
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--pls-text-muted)]">
                        Hubungi kontak resmi PT PLN (Persero) bila terjadi gangguan mendadak atau pohon menyentuh kabel jaringan.
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <a
                          href="tel:0541741531"
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 font-mono text-xs font-bold text-slate-950"
                        >
                          <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Pengaduan Samarinda: 0541-741531</span>
                        </a>
                        <a
                          href="tel:123"
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-4 py-2 font-mono text-xs font-semibold text-[var(--pls-text)]"
                        >
                          <span>Contact Center PLN 123</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleOpenVerificationModal(null)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-4 py-2 text-xs font-semibold text-white"
                        >
                          <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Kirim Konfirmasi Kondisi Listrik</span>
                        </button>
                        <button
                          type="button"
                          onClick={openAdminPortal}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-4 py-2 text-xs font-semibold text-[var(--pls-text)]"
                        >
                          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--pls-brand)]" aria-hidden="true" />
                          <span>Portal Khusus Admin</span>
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </main>

          <footer className="hidden border-t border-[var(--pls-border)] bg-[var(--pls-surface)] transition-colors lg:block">
            <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs leading-relaxed text-[var(--pls-text-muted)] sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <p className="font-semibold text-[var(--pls-text)]">
                  Pantau Listrik Samarinda — Info Pemadaman PLN ULP Samarinda Ilir (WITA)
                </p>
                <p className="text-[var(--pls-text-subtle)]">
                  Tetap verifikasi jadwal resmi melalui aplikasi PLN Mobile atau
                  kanal pengaduan resmi PT PLN (Persero). Laporan warga dilindungi autentikasi terverifikasi tanpa menampilkan email atau nomor kontak pelapor.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <a
                  href="tel:0541741531"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/75 px-3 py-1.5 font-mono font-semibold text-cyan-950 transition-colors hover:bg-cyan-100 dark:border-cyan-800/70 dark:bg-cyan-950/60 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
                  <span>Pengaduan PLN: 0541-741531</span>
                </a>
                <a
                  href="tel:123"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3 py-1.5 font-mono font-medium text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
                >
                  <span>PLN 123</span>
                </a>
                <a
                  href="mailto:pln123@pln.co.id"
                  className="inline-flex min-h-[38px] items-center gap-1.5 text-[var(--pls-text-muted)] underline decoration-[var(--pls-border)] underline-offset-2 hover:text-[var(--pls-brand)]"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>pln123@pln.co.id</span>
                </a>
                <button
                  type="button"
                  onClick={isAdminView ? closeAdminPortal : openAdminPortal}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3 py-1.5 font-semibold text-[var(--pls-text)] transition-colors hover:border-[var(--pls-brand)]/60 hover:bg-[var(--pls-brand-soft)] hover:text-[var(--pls-brand)]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
                  <span>{isAdminView ? "Halaman Publik" : "Portal Admin"}</span>
                </button>
              </div>
            </div>
          </footer>

          {/* Navigasi Bawah Ergonomis Khusus Mobile (< lg) */}
          {!isAdminView && (
            <nav
              aria-label="Navigasi cepat tampilan ponsel"
              className="pb-safe fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--pls-border)] bg-[var(--pls-header-bg)] backdrop-blur-xl transition-colors lg:hidden"
            >
              <div className="mx-auto grid h-14 max-w-lg grid-cols-4 items-center">
                {mobileNavItems.map((tab) => {
                  const IconComponent = tab.icon;
                  const isActive = mobileTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => switchMobileTab(tab.id)}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                        isActive
                          ? "text-[var(--pls-brand)]"
                          : "text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
                      }`}
                    >
                      <div className="relative flex items-center justify-center">
                        <IconComponent
                          className={`h-5 w-5 ${isActive ? "stroke-[2.2]" : ""}`}
                          aria-hidden="true"
                        />
                        {tab.badge !== null && (
                          <span
                            className={`absolute -top-1 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums ${
                              isActive
                                ? "bg-[var(--pls-brand)] text-white dark:text-slate-950"
                                : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] tracking-tight ${
                          isActive ? "font-bold" : "font-medium"
                        }`}
                      >
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          )}

          {hasOpenedModal && (
            <Suspense fallback={null}>
              <AnnouncementModal
                isOpen={isInputModalOpen}
                onClose={() => {
                  setIsInputModalOpen(false);
                  setEditingOutage(null);
                  promotingVerificationRef.current = null;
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
                onOutageSaved={handleOutageSaved}
              />
            </Suspense>
          )}

          <OfflineIndicator />
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
