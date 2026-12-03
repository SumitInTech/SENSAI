"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ChevronRight,
  Crosshair,
  Database,
  FileCode,
  Folder,
  Globe,
  Layers,
  Lock,
  MessageSquare,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Server,
  Terminal,
  Wrench,
  X,
} from "lucide-react";

import { CitationCodeDrawer } from "@/components/chat/citation-code-drawer";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRepoFile, useRepository, useRepoTree } from "@/hooks/use-repos";
import type { Citation } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  classifyRepoTree,
  FLOW_SCENARIOS,
  LAYER_STYLES,
  tryParsePackageJson,
  type FlowScenarioId,
  type LayerBucket,
  type LayerId,
  type ManifestCategory,
} from "./architecture-model";

type TabId = "diagram" | "flow" | "dependencies";

const MANIFEST_CATEGORY_LABELS: Record<ManifestCategory, string> = {
  runtime: "Runtime & Packages",
  build: "Build & Tooling",
  infra: "Containers & Infra",
  env: "Environment",
};

function LayerIcon({ layerId, className }: { layerId: LayerId; className?: string }) {
  if (layerId === "frontend") return <Globe className={className} />;
  if (layerId === "api") return <Lock className={className} />;
  if (layerId === "services") return <Server className={className} />;
  return <Database className={className} />;
}

export function ArchitectureView({ repoId }: { repoId?: string }) {
  const repoQuery = useRepository(repoId ?? "");
  const repo = repoQuery.data;
  const treeQuery = useRepoTree(repoId ?? "", Boolean(repoId));

  const [activeTab, setActiveTab] = useState<TabId>("diagram");
  const [selectedLayerId, setSelectedLayerId] = useState<LayerId>("api");
  const [hoveredLayerId, setHoveredLayerId] = useState<LayerId | null>(null);
  const [traceFocusMode, setTraceFocusMode] = useState(false);
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);

  const [scenarioId, setScenarioId] = useState<FlowScenarioId>("auth");
  const [flowStep, setFlowStep] = useState(0);
  const [isPlayingFlow, setIsPlayingFlow] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");

  const [selectedManifestPath, setSelectedManifestPath] = useState<string | null>(null);
  const [manifestRawMode, setManifestRawMode] = useState(false);

  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  const analysis = useMemo(() => {
    const entries = treeQuery.data?.entries ?? [];
    return classifyRepoTree(entries);
  }, [treeQuery.data]);

  const activeManifestPath =
    selectedManifestPath &&
    analysis.manifests.some((m) => m.path === selectedManifestPath)
      ? selectedManifestPath
      : analysis.manifests[0]?.path ?? null;

  const manifestFileQuery = useRepoFile(
    repoId ?? "",
    activeManifestPath,
    activeTab === "dependencies" && Boolean(activeManifestPath)
  );

  useEffect(() => {
    if (!isPlayingFlow || activeTab !== "flow") return;
    const timer = window.setInterval(() => {
      setFlowStep((prev) => (prev + 1) % 4);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isPlayingFlow, activeTab]);

  const selectedLayer =
    analysis.layers.find((l) => l.id === selectedLayerId) ?? analysis.layers[0];

  const activeWireFocus = hoveredLayerId ?? (traceFocusMode ? selectedLayerId : null);

  const openFile = (filePath: string) => {
    if (!repo) return;
    setActiveCitation({
      filePath,
      startLine: null,
      endLine: null,
      language: repo.language,
    });
  };

  const quickSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const allFiles = analysis.layers.flatMap((l) =>
      l.files.map((path) => ({ path, layerId: l.id, layerTitle: l.title }))
    );
    return allFiles.filter((f) => f.path.toLowerCase().includes(q)).slice(0, 8);
  }, [searchQuery, analysis.layers]);

  const filteredInspectorFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedLayer.files.filter((filePath) => {
      const matchesFolder =
        !selectedFolderFilter || filePath.startsWith(`${selectedFolderFilter}/`);
      const matchesSearch = !q || filePath.toLowerCase().includes(q);
      return matchesFolder && matchesSearch;
    });
  }, [selectedLayer.files, selectedFolderFilter, searchQuery]);

  const activeScenario =
    FLOW_SCENARIOS.find((s) => s.id === scenarioId) ?? FLOW_SCENARIOS[0];
  const activeHop = activeScenario.hops[flowStep] ?? activeScenario.hops[0];
  const activeHopLayer =
    analysis.layers.find((l) => l.id === activeHop.layerId) ?? analysis.layers[0];

  const manifestContent = manifestFileQuery.data?.content;
  const parsedPkg = useMemo(() => {
    if (
      !activeManifestPath?.toLowerCase().endsWith("package.json") ||
      !manifestContent
    ) {
      return null;
    }
    return tryParsePackageJson(manifestContent);
  }, [activeManifestPath, manifestContent]);

  const isWireActive = (from: LayerId, to: LayerId) => {
    if (!activeWireFocus) return true;
    return activeWireFocus === from || activeWireFocus === to;
  };

  const renderBlueprintNode = (layer: LayerBucket) => {
    const style = LAYER_STYLES[layer.id];
    const isSelected = selectedLayerId === layer.id;
    const isDimmed = Boolean(activeWireFocus && activeWireFocus !== layer.id);

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          setSelectedLayerId(layer.id);
          setSelectedFolderFilter(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSelectedLayerId(layer.id);
            setSelectedFolderFilter(null);
          }
        }}
        onMouseEnter={() => setHoveredLayerId(layer.id)}
        onMouseLeave={() => setHoveredLayerId(null)}
        className={cn(
          "group relative w-full rounded-xl border bg-card p-3.5 text-left transition-all duration-150 cursor-pointer select-none",
          isSelected ? style.activeRing : style.border,
          isSelected ? "shadow-sm" : "hover:shadow-xs",
          isDimmed ? "opacity-45" : "opacity-100"
        )}
      >
        {/* Top Port Bar */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider",
              style.badge
            )}
          >
            {layer.code}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
            {layer.totalFiles} files
          </span>
        </div>

        {/* Title */}
        <div className="mt-2.5 flex items-center gap-2">
          <LayerIcon layerId={layer.id} className={cn("size-4 shrink-0", style.iconText)} />
          <h4 className="font-heading text-sm font-bold text-foreground truncate">
            {layer.title}
          </h4>
        </div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{layer.subtitle}</p>

        {/* Interactive Folder Chips */}
        <div className="mt-2.5 flex flex-wrap gap-1 border-t border-border pt-2.5">
          {layer.folders.length > 0 ? (
            layer.folders.slice(0, 3).map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedLayerId(layer.id);
                  setSelectedFolderFilter((curr) => (curr === folder ? null : folder));
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer",
                  isSelected && selectedFolderFilter === folder
                    ? "border-amber-600 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]"
                    : "border-transparent bg-muted text-foreground hover:border-border"
                )}
              >
                <Folder className={cn("size-2.5 shrink-0", style.iconText)} />
                <span className="truncate max-w-25">{folder}</span>
              </button>
            ))
          ) : (
            <span className="font-mono text-[10px] text-muted-foreground">
              Click to inspect
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-background text-foreground">
      {/* Top Engineering Command Bar */}
      <div className="flex flex-wrap min-h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-4 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "diagram", label: "Architecture" },
              { id: "flow", label: "Data Flow" },
              { id: "dependencies", label: `Tech Stack (${analysis.manifests.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rounded-md px-3 py-1.5 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Quick File Search + Repo Telemetry */}
        <div className="relative flex items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Jump to file or folder..."
              className="h-8 w-44 sm:w-56 rounded-md border border-border bg-background pl-8 pr-7 font-mono text-[11px] text-foreground placeholder:text-muted-foreground focus:border-amber-600 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="size-3" />
              </button>
            )}

            {/* Instant Jump Dropdown */}
            {quickSearchResults.length > 0 && (
              <div className="absolute right-0 top-9 z-40 w-72 rounded-xl border border-border bg-card p-1.5 shadow-lg">
                <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Quick Jump
                </div>
                {quickSearchResults.map((hit) => (
                  <button
                    key={hit.path}
                    type="button"
                    onClick={() => {
                      setSelectedLayerId(hit.layerId);
                      openFile(hit.path);
                      setSearchQuery("");
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-[11px] text-foreground hover:bg-[#fef3c7]/50 dark:hover:bg-[#292318]/60 cursor-pointer"
                  >
                    <span className="truncate">{hit.path}</span>
                    <span className="shrink-0 text-[9.5px] text-amber-600 dark:text-amber-400">
                      {hit.layerTitle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="hidden lg:inline-block border-l border-border pl-2.5 font-mono text-[11px] text-muted-foreground tabular-nums">
            {repo?.fullName ?? "Repository"} ·{" "}
            <strong className="text-foreground">{analysis.totalSourceFiles}</strong> files
          </span>
        </div>
      </div>

      {/* Main Workbench Canvas */}
      <div className="relative flex-1 overflow-auto p-4 sm:p-5">
        {/* Crisp SVG Dot Grid (Zero Gradients) */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
        >
          <defs>
            <pattern
              id="blueprint-dot-grid"
              width="22"
              height="22"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1.5" cy="1.5" r="1" fill="currentColor" className="text-border" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#blueprint-dot-grid)" />
        </svg>

        {treeQuery.isLoading ? (
          <div className="relative z-10 flex h-64 items-center justify-center gap-2.5 text-xs text-muted-foreground">
            <Spinner className="size-4" />
            <span>Mapping {repo?.fullName ?? "repository"} architecture…</span>
          </div>
        ) : activeTab === "diagram" ? (
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 lg:grid-cols-12 gap-4 pb-12">
            {/* Left/Main 2D Spatial Canvas (7 cols) */}
            <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-amber-600 dark:text-amber-400" />
                  <span className="font-heading text-xs sm:text-sm font-bold text-foreground">
                    System Overview
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTraceFocusMode((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[10.5px] transition-colors cursor-pointer",
                      traceFocusMode
                        ? "border-amber-600 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Crosshair className="size-3" />
                    <span>{traceFocusMode ? "Trace: Focused" : "Trace Wires"}</span>
                  </button>

                  <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.max(0.8, z - 0.1))}
                      className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label="Zoom out"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="px-1.5 font-mono text-[10px] tabular-nums">
                      {Math.round(zoomLevel * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.min(1.15, z + 0.1))}
                      className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label="Zoom in"
                    >
                      <Plus className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomLevel(1)}
                      className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label="Reset zoom"
                    >
                      <RotateCcw className="size-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Zoomable Blueprint Frame with SVG Bézier Wire Harness */}
              <div className="overflow-auto rounded-2xl border border-border bg-card/75 p-4 sm:p-6 shadow-xs">
                <div
                  style={{
                    transform: `scale(${zoomLevel})`,
                    transformOrigin: "top center",
                    transition: "transform 0.15s ease-out",
                  }}
                  className="relative"
                >
                  {/* Desktop SVG Bézier Wires */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 800 320"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 hidden lg:block h-full w-full"
                  >
                    {/* Client -> API (top curve) */}
                    <path
                      d="M 235 160 C 280 160, 275 82, 315 82"
                      fill="none"
                      stroke={isWireActive("frontend", "api") ? "#f59e0b" : "currentColor"}
                      strokeWidth={isWireActive("frontend", "api") ? "2.5" : "1.2"}
                      strokeDasharray={isWireActive("frontend", "api") ? "6 4" : undefined}
                      className={cn(
                        "transition-all duration-200",
                        !isWireActive("frontend", "api") && "text-border opacity-35"
                      )}
                    />
                    {/* Client -> Services (bottom curve) */}
                    <path
                      d="M 235 160 C 280 160, 275 238, 315 238"
                      fill="none"
                      stroke={isWireActive("frontend", "services") ? "#fb923c" : "currentColor"}
                      strokeWidth={isWireActive("frontend", "services") ? "2" : "1.2"}
                      strokeDasharray="4 4"
                      className={cn(
                        "transition-all duration-200",
                        !isWireActive("frontend", "services") && "text-border opacity-35"
                      )}
                    />
                    {/* API -> Services (vertical link) */}
                    <path
                      d="M 400 138 L 400 182"
                      fill="none"
                      stroke={isWireActive("api", "services") ? "#fb923c" : "currentColor"}
                      strokeWidth={isWireActive("api", "services") ? "2.5" : "1.2"}
                      className={cn(
                        "transition-all duration-200",
                        !isWireActive("api", "services") && "text-border opacity-35"
                      )}
                    />
                    {/* API -> Data */}
                    <path
                      d="M 485 82 C 525 82, 520 160, 565 160"
                      fill="none"
                      stroke={isWireActive("api", "data") ? "#d97706" : "currentColor"}
                      strokeWidth={isWireActive("api", "data") ? "2" : "1.2"}
                      strokeDasharray="4 4"
                      className={cn(
                        "transition-all duration-200",
                        !isWireActive("api", "data") && "text-border opacity-35"
                      )}
                    />
                    {/* Services -> Data */}
                    <path
                      d="M 485 238 C 525 238, 520 160, 565 160"
                      fill="none"
                      stroke={isWireActive("services", "data") ? "#d97706" : "currentColor"}
                      strokeWidth={isWireActive("services", "data") ? "2.5" : "1.2"}
                      strokeDasharray={isWireActive("services", "data") ? "6 4" : undefined}
                      className={cn(
                        "transition-all duration-200",
                        !isWireActive("services", "data") && "text-border opacity-35"
                      )}
                    />
                  </svg>

                  {/* 3-Column Node Topology */}
                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-11 items-center gap-4 lg:gap-2">
                    <div className="lg:col-span-3">
                      {renderBlueprintNode(analysis.layers[0])}
                    </div>
                    <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
                      <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                        HTTP
                      </span>
                    </div>
                    <div className="lg:col-span-3 flex flex-col gap-5">
                      {renderBlueprintNode(analysis.layers[1])}
                      {renderBlueprintNode(analysis.layers[2])}
                    </div>
                    <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
                      <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                        ORM
                      </span>
                    </div>
                    <div className="lg:col-span-3">
                      {renderBlueprintNode(analysis.layers[3])}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Dock: Live Layer Inspector (5 cols) */}
            <div className="lg:col-span-5 xl:col-span-4 flex flex-col rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold",
                        LAYER_STYLES[selectedLayer.id].badge
                      )}
                    >
                      {selectedLayer.code}
                    </span>
                    <h3 className="font-heading text-sm font-bold text-foreground">
                      {selectedLayer.title}
                    </h3>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                    {selectedLayer.roleSummary}
                  </p>
                </div>
              </div>

              {/* Folder Filter Chips */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedFolderFilter(null)}
                  className={cn(
                    "rounded-md border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer",
                    selectedFolderFilter === null
                      ? "border-foreground bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  All ({selectedLayer.files.length})
                </button>
                {selectedLayer.folders.map((folder) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() =>
                      setSelectedFolderFilter((curr) => (curr === folder ? null : folder))
                    }
                    className={cn(
                      "rounded-md border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer",
                      selectedFolderFilter === folder
                        ? "border-amber-600 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {folder}/
                  </button>
                ))}
              </div>

              {/* Clickable Source Files */}
              <div className="mt-3 flex-1 overflow-y-auto max-h-85 space-y-1.5 pr-1">
                {filteredInspectorFiles.length > 0 ? (
                  filteredInspectorFiles.slice(0, 30).map((filePath) => (
                    <button
                      key={filePath}
                      type="button"
                      onClick={() => openFile(filePath)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-left font-mono text-[11px] text-foreground hover:border-amber-500/60 hover:bg-[#fef3c7]/35 dark:hover:bg-[#292318]/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileCode
                          className={cn(
                            "size-3.5 shrink-0",
                            LAYER_STYLES[selectedLayer.id].iconText
                          )}
                        />
                        <span className="truncate">{filePath}</span>
                      </div>
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No matching files in this filter.
                  </p>
                )}
              </div>

              {/* Ask SENSAI CTA */}
              {repo && (
                <div className="mt-3 border-t border-border pt-3">
                  <Link
                    href={`/chat/${encodeURIComponent(
                      repo.id
                    )}?newSession=true&prompt=${encodeURIComponent(
                      `Explain how the ${selectedLayer.title} layer (${selectedLayer.folders
                        .slice(0, 3)
                        .join(", ")}) works in ${repo.fullName}.`
                    )}`}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                  >
                    <MessageSquare className="size-3.5" />
                    <span>Ask SENSAI about {selectedLayer.title}</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : activeTab === "flow" ? (
          <div className="relative z-10 mx-auto max-w-5xl space-y-4 pb-12">
            {/* Scenario Switcher & Playback Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {FLOW_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setScenarioId(sc.id);
                      setFlowStep(0);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      scenarioId === sc.id
                        ? "border-amber-600 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24] font-semibold"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Activity className="size-3.5" />
                    <span>{sc.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsPlayingFlow((p) => !p)}
                  className="h-8 gap-1.5 text-xs"
                >
                  {isPlayingFlow ? <Pause className="size-3" /> : <Play className="size-3" />}
                  <span>{isPlayingFlow ? "Pause" : "Play Flow"}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setFlowStep((s) => (s + 1) % 4)}
                  className="h-8 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 text-xs"
                >
                  <span>Next Step ({flowStep + 1}/4)</span>
                  <ArrowRight className="size-3" />
                </Button>
              </div>
            </div>

            {/* Horizontal Signal Pipeline Track */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
              <p className="mb-4 text-xs text-muted-foreground">{activeScenario.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                {activeScenario.hops.map((hop, idx) => {
                  const layer =
                    analysis.layers.find((l) => l.id === hop.layerId) ?? analysis.layers[0];
                  const style = LAYER_STYLES[hop.layerId];
                  const isActive = flowStep === idx;
                  const isPassed = idx < flowStep;

                  return (
                    <button
                      key={hop.layerId}
                      type="button"
                      onClick={() => {
                        setIsPlayingFlow(false);
                        setFlowStep(idx);
                      }}
                      className={cn(
                        "relative flex flex-col rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                        isActive
                          ? cn("bg-background shadow-sm", style.activeRing)
                          : isPassed
                          ? "border-amber-500/40 bg-background/70"
                          : "border-border bg-background/40 opacity-70 hover:opacity-100"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold",
                            style.badge
                          )}
                        >
                          Step {idx + 1}
                        </span>
                        {isActive && (
                          <span className="font-mono text-[9.5px] font-semibold text-amber-600 dark:text-amber-400">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-2 font-heading text-xs font-bold text-foreground">
                        {hop.verb}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {layer.title} · {hop.protocol}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Step Details & Source Files */}
              <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 border-t border-border pt-4">
                <div className="md:col-span-6 space-y-2.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    What happens at this step
                  </div>
                  <p className="text-xs text-foreground leading-relaxed">{activeHop.detail}</p>
                  <pre className="overflow-x-auto rounded-lg border border-border bg-muted/60 p-3 font-mono text-[11px] text-foreground">
                    {activeHop.payloadSample}
                  </pre>
                </div>

                <div className="md:col-span-6 space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Related files in {activeHopLayer.title}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {activeHopLayer.files.slice(0, 5).map((filePath) => (
                      <button
                        key={filePath}
                        type="button"
                        onClick={() => openFile(filePath)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left font-mono text-[11px] text-foreground hover:border-amber-500/60 cursor-pointer"
                      >
                        <span className="truncate">{filePath}</span>
                        <span className="shrink-0 text-[10px] text-amber-600 dark:text-amber-400">
                          Inspect
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Tab 3: Split-Pane Tech Stack & Config Inspector */
          <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 lg:grid-cols-12 gap-4 pb-12">
            {/* Left Manifest List */}
            <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
              <div className="border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Wrench className="size-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="font-heading text-sm font-bold text-foreground">
                    Tech Stack &amp; Manifests
                  </h3>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Inspect dependencies, run scripts, and container setup in one place.
                </p>
              </div>

              {analysis.manifests.length > 0 ? (
                (["runtime", "build", "infra", "env"] as const).map((cat) => {
                  const items = analysis.manifests.filter((m) => m.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {MANIFEST_CATEGORY_LABELS[cat]}
                      </div>
                      {items.map((item) => {
                        const isSelected = activeManifestPath === item.path;
                        return (
                          <button
                            key={item.path}
                            type="button"
                            onClick={() => {
                              setSelectedManifestPath(item.path);
                              setManifestRawMode(false);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left font-mono text-[11px] transition-colors cursor-pointer",
                              isSelected
                                ? "border-amber-600 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24] font-semibold"
                                : "border-border bg-background text-foreground hover:border-amber-500/50"
                            )}
                          >
                            <span className="truncate">{item.path}</span>
                            <ChevronRight className="size-3.5 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-muted-foreground">
                  No standard manifest files found.
                </p>
              )}
            </div>

            {/* Right Live Manifest Inspector */}
            <div className="lg:col-span-8 rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col">
              {activeManifestPath ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Terminal className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="truncate font-mono text-xs font-bold text-foreground">
                        {activeManifestPath}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {parsedPkg && (
                        <button
                          type="button"
                          onClick={() => setManifestRawMode((r) => !r)}
                          className="rounded-md border border-border bg-background px-2.5 py-1 font-mono text-[10.5px] text-foreground hover:bg-muted cursor-pointer"
                        >
                          {manifestRawMode ? "Parsed Stack" : "Raw JSON"}
                        </button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openFile(activeManifestPath)}
                        className="h-7 text-[11px]"
                      >
                        Open Drawer
                      </Button>
                    </div>
                  </div>

                  {manifestFileQuery.isLoading ? (
                    <div className="flex h-48 items-center justify-center gap-2 text-xs text-muted-foreground">
                      <Spinner className="size-4" />
                      <span>Loading manifest…</span>
                    </div>
                  ) : parsedPkg && !manifestRawMode ? (
                    <div className="mt-4 space-y-5">
                      {parsedPkg.scripts.length > 0 && (
                        <div>
                          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            Scripts ({parsedPkg.scripts.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {parsedPkg.scripts.map(([name, cmd]) => (
                              <div
                                key={name}
                                className="rounded-lg border border-border bg-background p-2.5 font-mono text-[11px]"
                              >
                                <div className="font-bold text-amber-600 dark:text-amber-400">
                                  {name}
                                </div>
                                <div className="mt-0.5 truncate text-muted-foreground">{cmd}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {parsedPkg.dependencies.length > 0 && (
                        <div>
                          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            Dependencies ({parsedPkg.dependencies.length})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {parsedPkg.dependencies.map(([pkg, ver]) => (
                              <span
                                key={pkg}
                                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 font-mono text-[11px]"
                              >
                                <span className="font-semibold text-foreground">{pkg}</span>
                                <span className="text-orange-600 dark:text-orange-400">{ver}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {parsedPkg.devDependencies.length > 0 && (
                        <div>
                          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            Dev Dependencies ({parsedPkg.devDependencies.length})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {parsedPkg.devDependencies.map(([pkg, ver]) => (
                              <span
                                key={pkg}
                                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2.5 py-1 font-mono text-[11px]"
                              >
                                <span className="text-foreground">{pkg}</span>
                                <span className="text-muted-foreground">{ver}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <pre className="mt-4 max-h-105 overflow-auto rounded-xl border border-border bg-background p-4 font-mono text-[11px] leading-relaxed text-foreground">
                      {manifestFileQuery.data?.content ?? "Preview unavailable."}
                    </pre>
                  )}
                </>
              ) : (
                <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
                  Select a manifest file on the left to inspect its stack.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {repo && (
        <CitationCodeDrawer
          repo={repo}
          citation={activeCitation}
          onClose={() => setActiveCitation(null)}
        />
      )}
    </div>
  );
}
