"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Search, Upload } from "lucide-react";
import {
  ArtworkReportInsights,
  ArtworkWithInsights,
  FilterStatus,
  getArtworkStatus
} from "./components/types";
import {
  fetchArtworks,
  fetchArtworkReportInsights,
  deleteArtwork
} from "./components/api";
import { SearchAndFilters } from "./components/SearchAndFilters";
import { ArtworkCard } from "./components/ArtworkCard";
import { ArtworkDetails } from "./components/ArtworkDetails";
import { DeleteDialog } from "./components/DeleteDialog";
import { EmptyState } from "./components/EmptyState";
import EditArtworkModal from "./components/EditArtworkModal";
import { Button } from "@/src/components/ui/button";
import { UploadModal } from "../dashboard/components/UploadModal";
import { ReportModal } from "../dashboard/components/ReportModal";
import { ScanQuotaNote } from "../dashboard/components/ScanQuotaNote";
import { useScanLauncher } from "@/src/hooks/useScanLauncher";
import { useAuth } from "@/src/components/contexts/authContext";
import { FREE_ARTWORK_LIMIT } from "@vigilart/shared/constants";
import { useTranslation } from "react-i18next";
import React from "react";

export default function ArtworkGalleryPage() {
  const { t } = useTranslation();
  const [artworks, setArtworks] = useState<ArtworkWithInsights[]>([]);
  const [filteredArtworks, setFilteredArtworks] = useState<
    ArtworkWithInsights[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [insightsByArtwork, setInsightsByArtwork] = useState<
    Record<string, ArtworkReportInsights>
  >({});
  const [insightsAvailable, setInsightsAvailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<FilterStatus>("All");
  const [selectedArtwork, setSelectedArtwork] =
    useState<ArtworkWithInsights | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [artworkToDelete, setArtworkToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [artworkToEdit, setArtworkToEdit] =
    useState<ArtworkWithInsights | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { user, loading } = useAuth();
  const loadedCount = useRef(0);
  loadedCount.current = artworks.length;
  // Lives here, not in the details panel: the panel drops its scan button as
  // soon as the artwork is scanned, and would take the results dialog with it.
  const scan = useScanLauncher(() => setRefreshKey((value) => value + 1));

  useEffect(() => {
    const loadArtworks = async () => {
      if (loading) {
        return;
      }

      if (!user?.id) {
        setIsLoading(false);
        return;
      }

      const userId = user.id;

      try {
        const [page, insights] = await Promise.all([
          fetchArtworks(userId),
          fetchArtworkReportInsights(userId)
        ]);

        // A refresh keeps the pages the user had already opened.
        const items = [...page.items];
        let cursor = page.nextCursor;
        while (cursor && items.length < loadedCount.current) {
          const next = await fetchArtworks(userId, cursor);
          items.push(...next.items);
          cursor = next.nextCursor;
        }

        const enrichedArtworks: ArtworkWithInsights[] = items.map(
          (artwork) => ({
            ...artwork,
            reportInsights: insights.insights[artwork.id],
            reportInsightsAvailable: insights.available,
          })
        );

        setInsightsByArtwork(insights.insights);
        setInsightsAvailable(insights.available);
        setArtworks(enrichedArtworks);
        setFilteredArtworks(enrichedArtworks);
        setSelectedArtwork((current) =>
          current && (enrichedArtworks.find(({ id }) => id === current.id) ?? current));
        setNextCursor(cursor);
      } catch {
        // Errors are already surfaced via toast in the fetch helpers.
      } finally {
        setIsLoading(false);
      }
    };

    loadArtworks();
  }, [loading, user?.id, refreshKey]);

  useEffect(() => {
    let filtered = [...artworks];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (artwork) =>
          artwork.id.toLowerCase().includes(query) ||
          artwork.originalFilename?.toLowerCase().includes(query) ||
          artwork.description?.toLowerCase().includes(query) ||
          artwork.reportInsights?.mostRecentSource
            ?.toLowerCase()
            .includes(query) ||
          new Date(artwork.createdAt).toLocaleDateString().includes(searchQuery)
      );
    }

    if (selectedFilter !== "All") {
      filtered = filtered.filter((artwork) => {
        return getArtworkStatus(artwork) === selectedFilter;
      });
    }

    setFilteredArtworks(filtered);
  }, [searchQuery, selectedFilter, artworks]);

  const handleLoadMore = async () => {
    if (!nextCursor || !user?.id) return;
    setIsLoadingMore(true);
    try {
      const page = await fetchArtworks(user.id, nextCursor);
      const enriched = page.items.map((artwork) => ({
        ...artwork,
        reportInsights: insightsByArtwork[artwork.id],
        reportInsightsAvailable: insightsAvailable,
      }));
      setArtworks((prev) => prev.concat(enriched));
      setNextCursor(page.nextCursor);
    } catch {
      // Errors are already surfaced via toast in fetchArtworks.
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleDeleteArtwork = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setArtworkToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleEditArtwork = (
    artwork: ArtworkWithInsights,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    setArtworkToEdit(artwork);
    setEditModalOpen(true);
  };

  React.useEffect(() => {
    const listener = (ev: any) => {
      setArtworkToEdit(ev.detail);
      setEditModalOpen(true);
    };

    window.addEventListener("openEditArtwork", listener as EventListener);
    return () =>
      window.removeEventListener("openEditArtwork", listener as EventListener);
  }, []);

  const confirmDelete = async () => {
    if (!artworkToDelete) return;

    setIsDeleting(true);
    try {
      await deleteArtwork(artworkToDelete);
      setArtworks((prev) => prev.filter((a) => a.id !== artworkToDelete));
      if (selectedArtwork?.id === artworkToDelete) {
        setSelectedArtwork(null);
      }
      setDeleteDialogOpen(false);
      setArtworkToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    // Phones lose 3.5rem to the menu bar (see app-shell).
    <div className="flex h-[calc(100dvh-3.5rem)] overflow-hidden md:h-screen">
      <div
        className="flex-1 p-4 sm:p-8 overflow-y-auto scrollbar-soft"
        onClick={() => setSelectedArtwork(null)}
      >
        <div className="bg-card text-card-foreground border shadow-sm rounded-lg p-4 sm:p-6 mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">
              {t("artwork_gallery_page.artwork_gallery")}
            </h1>
            {/* A free account never has a second page, so the loaded list is the total. */}
            {user?.subscriptionTier === "FREE" && (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("artwork_gallery_page.artworks_count", {
                  count: artworks.length,
                  limit: FREE_ARTWORK_LIMIT,
                })}
              </p>
            )}
          </div>
          <Button
            size="lg"
            className="h-12 px-8 text-base gap-2"
            onClick={() => setUploadModalOpen(true)}
          >
            <Upload className="size-5" />
            {t("dashboard_page.upload.upload_artworks")}
          </Button>
        </div>

        {/* Searching and filtering an empty gallery is noise; the empty state
            below explains what to do instead. */}
        {artworks.length > 0 && (
          <SearchAndFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedFilter={selectedFilter}
            onFilterChange={setSelectedFilter}
            filteredCount={filteredArtworks.length}
          />
        )}

        {filteredArtworks.length === 0 ? (
          <EmptyState
            searchQuery={searchQuery}
            selectedFilter={selectedFilter}
            isGalleryEmpty={artworks.length === 0}
            onUpload={() => setUploadModalOpen(true)}
          />
        ) : (
          <>
            {/* The details panel consumes 384px; keep cards readable beside it. */}
            <div className={`grid gap-4 ${selectedArtwork
              ? "grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3"
              : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}>
              {filteredArtworks.map((artwork) => (
                <ArtworkCard
                  key={artwork.id}
                  artwork={artwork}
                  isSelected={selectedArtwork?.id === artwork.id}
                  onSelect={setSelectedArtwork}
                  onEdit={handleEditArtwork}
                  onDelete={handleDeleteArtwork}
                />
              ))}
            </div>
            {nextCursor && (
              <div className="flex justify-center mt-6">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                >
                  {/* Text in its own element: browser translation swaps bare text nodes, and React then crashes when it inserts the icon next to them. */}
                  {isLoadingMore ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : null}
                  <span>{t("artwork_gallery_page.load_more", "Load more")}</span>
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {selectedArtwork && (
        <ArtworkDetails
          artwork={selectedArtwork}
          onClose={() => setSelectedArtwork(null)}
          scanAction={
            <div className="space-y-2">
              <Button
                size="lg"
                className="w-full text-base"
                onClick={() => void scan.launch()}
                disabled={scan.blocked}
                aria-describedby="scan-covers-all"
              >
                <Search className="size-5" />
                <span>{t(scan.scanning ? "artworks_report_page.view_running_scan" : "artworks_report_page.create_report")}</span>
              </Button>
              <p id="scan-covers-all" className="text-sm font-medium">
                {t("artworks_report_page.scan_covers_all")}
              </p>
              <ScanQuotaNote {...scan.quotaNote} />
            </div>
          }
        />
      )}
      <ReportModal {...scan.modal} />

      <DeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        isDeleting={isDeleting}
      />
      <UploadModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        onUploadComplete={() => setRefreshKey((value) => value + 1)}
      />
      <EditArtworkModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        artwork={artworkToEdit}
        onSaved={(updated) => {
          if (!updated) return;
          setArtworks((prev) =>
            prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a))
          );
          setFilteredArtworks((prev) =>
            prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a))
          );
          if (selectedArtwork?.id === updated.id) {
            setSelectedArtwork((s) => (s ? { ...s, ...updated } : s));
          }
        }}
      />
    </div>
  );
}
