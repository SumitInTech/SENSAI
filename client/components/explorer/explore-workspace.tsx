"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  ExternalLink,
  Eye,
  FileCode,
  Folder,
  FolderGit2,
  FolderOpen,
  Maximize2,
  MessageSquare,
  Minus,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { CitationCodeDrawer } from "@/components/chat/citation-code-drawer";
import { GitHubIcon } from "@/components/icons/github-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useRepoFile,
  useRepos,
  useRepoTree,
  useStartIndexing,
} from "@/hooks/use-repos";
import type { Citation, RepoTreeEntry, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

const ROOT_PATH = "";

type GraphNode = {
  id: string;
  name: string;
  path: string;
  type: "center" | "folder" | "file" | "external";
  tier: 0 | 1 | 2;
  parentId?: string;
  x: number;
  y: number;
};

type GraphEdge = {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  tier: 1 | 2;
  dashed?: boolean;
};

type GraphLayout = {
  width: number;
  height: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  isMultiLevel: boolean;
};

type FileNode = {
  id: string;
  name: string;
  path: string;
  type: "file" | "folder";
  children?: FileNode[];
  size?: string;
  language?: string;
  related?: string[];
  referencedBy?: string[];
};

function detectLangFromPath(path: string, fallback?: string | null): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    ts: "TypeScript",
    tsx: "TypeScript",
    js: "JavaScript",
    jsx: "JavaScript",
    java: "Java",
    py: "Python",
    go: "Go",
    rs: "Rust",
    css: "CSS",
    html: "HTML",
    json: "JSON",
    md: "Markdown",
    yml: "YAML",
    yaml: "YAML",
    sql: "SQL",
    gradle: "Gradle",
  };
  return map[ext] || fallback || "Text";
}

function formatBytes(bytes?: number): string | undefined {
  if (bytes == null) return undefined;
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function collectFolderPaths(nodes: FileNode[]): string[] {
  const paths: string[] = [];
  for (const node of nodes) {
    if (node.type === "folder") {
      paths.push(node.path);
      if (node.children) {
        paths.push(...collectFolderPaths(node.children));
      }
    }
  }
  return paths;
}

function collectTopExtensions(nodes: FileNode[]): string[] {
  const counts = new Map<string, number>();
  const walk = (list: FileNode[]) => {
    for (const node of list) {
      if (node.type === "file") {
        const dotIdx = node.name.lastIndexOf(".");
        if (dotIdx > 0 && dotIdx < node.name.length - 1) {
          const ext = node.name.slice(dotIdx).toLowerCase();
          counts.set(ext, (counts.get(ext) ?? 0) + 1);
        }
      } else if (node.children) {
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([ext]) => ext);
}

function nodeMatchesTreeFilter(
  node: FileNode,
  query: string,
  extFilter: string
): boolean {
  const q = query.trim().toLowerCase();
  if (node.type === "file") {
    const matchesExt =
      extFilter === "All" || node.name.toLowerCase().endsWith(extFilter);
    const matchesSearch =
      !q ||
      node.name.toLowerCase().includes(q) ||
      node.path.toLowerCase().includes(q);
    return matchesExt && matchesSearch;
  }

  if (
    extFilter === "All" &&
    (!q ||
      node.name.toLowerCase().includes(q) ||
      node.path.toLowerCase().includes(q))
  ) {
    return true;
  }

  return Boolean(
    node.children?.some((child) => nodeMatchesTreeFilter(child, query, extFilter))
  );
}

function resolveRelativeRepoPath(
  fromDirParts: string[],
  specifier: string,
  allPaths: Map<string, FileNode>
): string | null {
  const stack = [...fromDirParts];
  for (const part of specifier.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  const base = stack.join("/");
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.py`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    `${base}/index.js`,
  ];
  for (const c of candidates) {
    if (allPaths.has(c)) return c;
  }
  return null;
}

function extractImportTargets(
  content: string,
  currentPath: string,
  allPaths: Map<string, FileNode>
): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  const dirParts = currentPath.split("/").slice(0, -1);

  const jsMatches = content.matchAll(
    /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g
  );
  for (const m of jsMatches) {
    const spec = m[1] || m[2];
    if (!spec) continue;
    let resolved: string | null = null;
    if (spec.startsWith("./") || spec.startsWith("../")) {
      resolved = resolveRelativeRepoPath(dirParts, spec, allPaths);
    } else if (spec.startsWith("@/")) {
      const trimmed = spec.slice(2);
      for (const path of allPaths.keys()) {
        if (
          path.endsWith(`/${trimmed}.ts`) ||
          path.endsWith(`/${trimmed}.tsx`) ||
          path.endsWith(`/${trimmed}.js`) ||
          path.endsWith(`/${trimmed}.jsx`) ||
          path === `${trimmed}.ts` ||
          path === `${trimmed}.tsx`
        ) {
          resolved = path;
          break;
        }
      }
    }
    if (resolved && resolved !== currentPath && !seen.has(resolved)) {
      seen.add(resolved);
      results.push(resolved);
    }
  }

  const javaMatches = content.matchAll(/^\s*import\s+([a-zA-Z0-9_.]+);/gm);
  for (const m of javaMatches) {
    const classPathSuffix = `${m[1].replaceAll(".", "/")}.java`;
    for (const path of allPaths.keys()) {
      if (path.endsWith(classPathSuffix) && path !== currentPath && !seen.has(path)) {
        seen.add(path);
        results.push(path);
        break;
      }
    }
  }

  return results.slice(0, 10);
}

function buildTreeFromEntries(
  entries: RepoTreeEntry[],
  fallbackLang?: string | null
): FileNode[] {
  const root: FileNode[] = [];
  const dirMap = new Map<string, FileNode>();

  const ensureFolder = (folderPath: string): FileNode => {
    const existing = dirMap.get(folderPath);
    if (existing) return existing;
    const parts = folderPath.split("/");
    const name = parts[parts.length - 1];
    const node: FileNode = {
      id: folderPath,
      name,
      path: folderPath,
      type: "folder",
      children: [],
    };
    dirMap.set(folderPath, node);
    if (parts.length === 1) {
      root.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join("/");
      const parent = ensureFolder(parentPath);
      parent.children = parent.children || [];
      parent.children.push(node);
    }
    return node;
  };

  for (const entry of entries) {
    if (entry.type === "tree") {
      ensureFolder(entry.path);
    } else {
      const parts = entry.path.split("/");
      const name = parts[parts.length - 1];
      const fileNode: FileNode = {
        id: entry.path,
        name,
        path: entry.path,
        type: "file",
        size: formatBytes(entry.size),
        language: detectLangFromPath(entry.path, fallbackLang),
      };
      if (parts.length === 1) {
        root.push(fileNode);
      } else {
        const parentPath = parts.slice(0, -1).join("/");
        const parent = ensureFolder(parentPath);
        parent.children = parent.children || [];
        parent.children.push(fileNode);
      }
    }
  }

  const sortAndLink = (nodes: FileNode[], parentPath?: string) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    const siblingPaths = nodes.map((n) => n.path);
    for (const n of nodes) {
      if (n.type === "file") {
        n.related = siblingPaths.filter((p) => p !== n.path).slice(0, 8);
        n.referencedBy = parentPath ? [parentPath] : [];
      } else {
        const childPaths = (n.children || []).map((c) => c.path).slice(0, 16);
        n.related = childPaths;
        n.referencedBy = parentPath ? [parentPath] : [];
        if (n.children) {
          sortAndLink(n.children, n.path);
        }
      }
    }
  };

  sortAndLink(root);
  return root;
}

// Fallback template while real repository tree is loading
function buildRepoTree(repo: Repository): FileNode[] {
  const isPython = repo.language?.toLowerCase() === "python";
  const isJava = repo.language?.toLowerCase() === "java";

  if (isPython) {
    return [
      {
        id: "src",
        name: "src",
        path: "src",
        type: "folder",
        children: [
          {
            id: "src/agent",
            name: "agent",
            path: "src/agent",
            type: "folder",
            children: [
              {
                id: "src/agent/planner.py",
                name: "planner.py",
                path: "src/agent/planner.py",
                type: "file",
                size: "2.4 KB",
                language: "Python",
                related: ["executor.py", "tools.py", "types.py", "schemas.py"],
                referencedBy: ["executor.py", "main.py", "__init__.py"],
              },
              {
                id: "src/agent/executor.py",
                name: "executor.py",
                path: "src/agent/executor.py",
                type: "file",
                size: "3.8 KB",
                language: "Python",
                related: ["planner.py", "tools.py", "schemas.py"],
                referencedBy: ["main.py"],
              },
              {
                id: "src/agent/tools.py",
                name: "tools.py",
                path: "src/agent/tools.py",
                type: "file",
                size: "5.1 KB",
                language: "Python",
                related: ["toolset.py", "schemas.py"],
                referencedBy: ["planner.py", "executor.py"],
              },
            ],
          },
          {
            id: "src/memory",
            name: "memory",
            path: "src/memory",
            type: "folder",
            children: [
              {
                id: "src/memory/vector_store.py",
                name: "vector_store.py",
                path: "src/memory/vector_store.py",
                type: "file",
                size: "4.2 KB",
                language: "Python",
                related: ["config.py", "models.py"],
                referencedBy: ["planner.py"],
              },
            ],
          },
          {
            id: "src/models",
            name: "models",
            path: "src/models",
            type: "folder",
            children: [
              {
                id: "src/models/schemas.py",
                name: "schemas.py",
                path: "src/models/schemas.py",
                type: "file",
                size: "2.1 KB",
                language: "Python",
                related: ["base.py", "types.py"],
                referencedBy: ["planner.py", "executor.py"],
              },
              {
                id: "src/models/base.py",
                name: "base.py",
                path: "src/models/base.py",
                type: "file",
                size: "1.8 KB",
                language: "Python",
                related: ["types.py"],
                referencedBy: ["schemas.py"],
              },
            ],
          },
          {
            id: "src/utils",
            name: "utils",
            path: "src/utils",
            type: "folder",
            children: [
              {
                id: "src/utils/config.py",
                name: "config.py",
                path: "src/utils/config.py",
                type: "file",
                size: "1.2 KB",
                language: "Python",
                related: ["base.py"],
                referencedBy: ["main.py", "planner.py"],
              },
            ],
          },
        ],
      },
      {
        id: "tests",
        name: "tests",
        path: "tests",
        type: "folder",
        children: [
          {
            id: "tests/test_agent.py",
            name: "test_agent.py",
            path: "tests/test_agent.py",
            type: "file",
            size: "3.0 KB",
            language: "Python",
            related: ["planner.py", "executor.py"],
            referencedBy: [],
          },
        ],
      },
      {
        id: "README.md",
        name: "README.md",
        path: "README.md",
        type: "file",
        size: "3.5 KB",
        language: "Markdown",
        related: [],
        referencedBy: [],
      },
      {
        id: "pyproject.toml",
        name: "pyproject.toml",
        path: "pyproject.toml",
        type: "file",
        size: "1.1 KB",
        language: "TOML",
        related: ["requirements.txt"],
        referencedBy: [],
      },
      {
        id: "requirements.txt",
        name: "requirements.txt",
        path: "requirements.txt",
        type: "file",
        size: "820 B",
        language: "Text",
        related: [],
        referencedBy: [],
      },
    ];
  }

  // TypeScript / JavaScript / Java default structure
  return [
    {
      id: "src",
      name: "src",
      path: "src",
      type: "folder",
      children: [
        {
          id: isJava ? "src/main/java" : "src/components",
          name: isJava ? "main/java" : "components",
          path: isJava ? "src/main/java" : "src/components",
          type: "folder",
          children: [
            {
              id: isJava ? "src/main/java/App.java" : "src/components/App.tsx",
              name: isJava ? "App.java" : "App.tsx",
              path: isJava ? "src/main/java/App.java" : "src/components/App.tsx",
              type: "file",
              size: "4.1 KB",
              language: repo.language || "TypeScript",
              related: ["Router", "Store", "Types"],
              referencedBy: ["Index"],
            },
            {
              id: isJava ? "src/main/java/Service.java" : "src/components/Service.ts",
              name: isJava ? "Service.java" : "Service.ts",
              path: isJava ? "src/main/java/Service.java" : "src/components/Service.ts",
              type: "file",
              size: "3.2 KB",
              language: repo.language || "TypeScript",
              related: ["Api", "Config"],
              referencedBy: ["App"],
            },
          ],
        },
        {
          id: "src/lib",
          name: "lib",
          path: "src/lib",
          type: "folder",
          children: [
            {
              id: "src/lib/api.ts",
              name: "api.ts",
              path: "src/lib/api.ts",
              type: "file",
              size: "2.8 KB",
              language: "TypeScript",
              related: ["config.ts"],
              referencedBy: ["Service.ts"],
            },
            {
              id: "src/lib/config.ts",
              name: "config.ts",
              path: "src/lib/config.ts",
              type: "file",
              size: "1.5 KB",
              language: "TypeScript",
              related: [],
              referencedBy: ["api.ts"],
            },
          ],
        },
      ],
    },
    {
      id: "README.md",
      name: "README.md",
      path: "README.md",
      type: "file",
      size: "2.8 KB",
      language: "Markdown",
      related: [],
      referencedBy: [],
    },
    {
      id: isJava ? "pom.xml" : "package.json",
      name: isJava ? "pom.xml" : "package.json",
      path: isJava ? "pom.xml" : "package.json",
      type: "file",
      size: "1.9 KB",
      language: isJava ? "XML" : "JSON",
      related: [],
      referencedBy: [],
    },
  ];
}

function buildArchitectureGraph(
  selectedFile: FileNode,
  nodeByPath: Map<string, FileNode>,
  graphMode: "neighbors" | "imports",
  importedTargets: string[]
): GraphLayout {
  if (selectedFile.type === "file") {
    const width = 800;
    const height = 440;
    const cx = 400;
    const cy = 220;

    const nodes: GraphNode[] = [
      {
        id: "center",
        name: selectedFile.name,
        path: selectedFile.path,
        type: "center",
        tier: 0,
        x: cx,
        y: cy,
      },
    ];
    const edges: GraphEdge[] = [];

    const siblingPaths = selectedFile.related || [];
    const parentPath = selectedFile.referencedBy?.[0];
    const targets: { path: string; isParent?: boolean }[] =
      graphMode === "imports"
        ? importedTargets.map((p) => ({ path: p }))
        : [
            ...(parentPath ? [{ path: parentPath, isParent: true }] : []),
            ...siblingPaths
              .filter((p) => p !== parentPath)
              .map((p) => ({ path: p })),
          ];

    const total = targets.length;
    targets.forEach((item, i) => {
      const angle = (i / Math.max(total, 1)) * 2 * Math.PI - Math.PI / 2;
      const radius = i % 2 === 0 ? 165 : 200;
      const targetNode = nodeByPath.get(item.path);
      const displayName =
        targetNode?.name || item.path.split("/").pop() || item.path;
      const isFolder =
        item.isParent ||
        (targetNode ? targetNode.type === "folder" : !displayName.includes("."));
      const x = cx + radius * Math.cos(angle);
      const y = cy + radius * Math.sin(angle);
      nodes.push({
        id: `node-${i}`,
        name: displayName,
        path: item.path,
        type: isFolder ? "folder" : "file",
        tier: 1,
        parentId: "center",
        x,
        y,
      });
      edges.push({
        id: `edge-${i}`,
        fromX: cx,
        fromY: cy,
        toX: x,
        toY: y,
        tier: 1,
        dashed: item.isParent,
      });
    });

    return { width, height, nodes, edges, isMultiLevel: false };
  }

  // Root or Folder: 2-tier multi-folder architecture graph
  const width = 1040;
  const height = 620;
  const cx = 520;
  const cy = 310;

  const children = selectedFile.children || [];
  const folders = children.filter((c) => c.type === "folder");
  const files = children.filter((c) => c.type === "file");

  // Prioritize folders first (up to 8), then fill remaining slots with key root/dir files
  const tier1Items: FileNode[] = [
    ...folders.slice(0, 8),
    ...files.slice(0, Math.max(0, 8 - Math.min(folders.length, 8))),
  ];

  // Expand up to 6 folders into Tier-2 branches so architecture is rich immediately
  const expandableCount = tier1Items.filter(
    (c) => c.type === "folder" && (c.children?.length ?? 0) > 0
  ).length;
  const perFolderLimit =
    expandableCount <= 2 ? 5 : expandableCount <= 4 ? 4 : 3;

  let tier2Budget = 18;
  const expandedChildrenMap = new Map<string, FileNode[]>();
  let expandedFoldersUsed = 0;

  for (const item of tier1Items) {
    if (
      item.type !== "folder" ||
      !item.children ||
      item.children.length === 0 ||
      expandedFoldersUsed >= 6 ||
      tier2Budget <= 0
    ) {
      continue;
    }
    const subFolders = item.children.filter((c) => c.type === "folder");
    const subFiles = item.children.filter((c) => c.type === "file");
    const picked = [...subFolders, ...subFiles].slice(
      0,
      Math.min(perFolderLimit, tier2Budget)
    );
    if (picked.length > 0) {
      expandedChildrenMap.set(item.path, picked);
      tier2Budget -= picked.length;
      expandedFoldersUsed++;
    }
  }

  const hasTier2 = expandedChildrenMap.size > 0;
  const nodes: GraphNode[] = [
    {
      id: "center",
      name: selectedFile.name,
      path: selectedFile.path,
      type: "center",
      tier: 0,
      x: cx,
      y: cy,
    },
  ];
  const edges: GraphEdge[] = [];

  const totalTier1 = tier1Items.length;
  const rx1 = hasTier2 ? (totalTier1 <= 3 ? 165 : 188) : 190;
  const ry1 = hasTier2 ? (totalTier1 <= 3 ? 115 : 132) : 145;

  tier1Items.forEach((item, i) => {
    const angle = (i / Math.max(totalTier1, 1)) * 2 * Math.PI - Math.PI / 2;
    const x1 = cx + rx1 * Math.cos(angle);
    const y1 = cy + ry1 * Math.sin(angle);
    const nodeId = `t1-${i}`;

    nodes.push({
      id: nodeId,
      name: item.name,
      path: item.path,
      type: item.type,
      tier: 1,
      parentId: "center",
      x: x1,
      y: y1,
    });
    edges.push({
      id: `e1-${i}`,
      fromX: cx,
      fromY: cy,
      toX: x1,
      toY: y1,
      tier: 1,
    });

    const subChildren = expandedChildrenMap.get(item.path) || [];
    const k = subChildren.length;
    if (k > 0) {
      const sector = (2 * Math.PI) / Math.max(totalTier1, 1);
      const spread = Math.min(sector * 0.82, Math.max(0.28, (k - 1) * 0.30));

      subChildren.forEach((sub, j) => {
        const subAngle =
          k === 1 ? angle : angle - spread / 2 + (j / (k - 1)) * spread;
        const stagger = k >= 3 ? (j % 2 === 0 ? 18 : -16) : 0;
        const rx2 = 375 + stagger;
        const ry2 = 238 + stagger * 0.65;
        const x2 = Math.max(95, Math.min(width - 95, cx + rx2 * Math.cos(subAngle)));
        const y2 = Math.max(42, Math.min(height - 42, cy + ry2 * Math.sin(subAngle)));

        nodes.push({
          id: `t2-${i}-${j}`,
          name: sub.name,
          path: sub.path,
          type: sub.type,
          tier: 2,
          parentId: nodeId,
          x: x2,
          y: y2,
        });
        edges.push({
          id: `e2-${i}-${j}`,
          fromX: x1,
          fromY: y1,
          toX: x2,
          toY: y2,
          tier: 2,
          dashed: sub.type === "file",
        });
      });
    }
  });

  return { width, height, nodes, edges, isMultiLevel: hasTier2 };
}

export function ExploreWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const repoParam = searchParams.get("repo");
  const fileParam = searchParams.get("file");

  const reposQuery = useRepos();
  const indexMutation = useStartIndexing();
  const repos = useMemo(() => reposQuery.data ?? [], [reposQuery.data]);

  // Active repository selection
  const activeRepo = useMemo(() => {
    if (repos.length === 0) return null;
    if (repoParam) {
      const match = repos.find((r) => r.id === repoParam);
      if (match) return match;
    }
    // Prefer first indexed repo
    const indexed = repos.find((r) => r.indexStatus === "READY");
    return indexed || repos[0];
  }, [repos, repoParam]);

  const isIndexed = activeRepo?.indexStatus === "READY";
  const treeQuery = useRepoTree(activeRepo?.id ?? "", Boolean(activeRepo?.id));

  // File tree (real GitHub tree when loaded, fallback otherwise)
  const fileTree = useMemo(() => {
    if (!activeRepo) return [];
    if (treeQuery.data?.entries && treeQuery.data.entries.length > 0) {
      return buildTreeFromEntries(treeQuery.data.entries, activeRepo.language);
    }
    if (treeQuery.isLoading) {
      return [];
    }
    return buildRepoTree(activeRepo);
  }, [activeRepo, treeQuery.data, treeQuery.isLoading]);

  // Initial selected path defaults to repository Root unless ?file= is requested
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    fileParam || ROOT_PATH
  );
  const [fileSearch, setFileSearch] = useState("");
  const [extFilter, setExtFilter] = useState("All");
  const [activeTab, setActiveTab] = useState<"graph" | "tree">("graph");
  const [graphMode, setGraphMode] = useState<"neighbors" | "imports">("neighbors");
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [mobileTab, setMobileTab] = useState<"tree" | "graph" | "details">("graph");
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const hasManualZoomRef = useRef(false);

  const [prevRepoId, setPrevRepoId] = useState<string | undefined>(activeRepo?.id);
  if (activeRepo?.id !== prevRepoId) {
    setPrevRepoId(activeRepo?.id);
    setSelectedFilePath(fileParam || ROOT_PATH);
    setPanOffset({ x: 0, y: 0 });
  }
  const touchRef = useRef<{
    startX: number;
    startY: number;
    initialPanX: number;
    initialPanY: number;
    initialDistance?: number;
    initialZoom?: number;
  } | null>(null);
  const mouseRef = useRef<{
    startX: number;
    startY: number;
    initialPanX: number;
    initialPanY: number;
  } | null>(null);
  const isMouseDownRef = useRef(false);
  const hasMovedRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activeTab !== "graph") return;
    hasMovedRef.current = false;
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      touchRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        initialPanX: panOffset.x,
        initialPanY: panOffset.y,
      };
      setIsDragging(true);
    } else if (e.touches.length === 2) {
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const dist = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY);
      touchRef.current = {
        startX: (touch1.clientX + touch2.clientX) / 2,
        startY: (touch1.clientY + touch2.clientY) / 2,
        initialPanX: panOffset.x,
        initialPanY: panOffset.y,
        initialDistance: dist,
        initialZoom: zoomLevel,
      };
      setIsDragging(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchRef.current) return;
    if (e.touches.length === 1 && !touchRef.current.initialDistance) {
      const touch = e.touches[0];
      const dx = touch.clientX - touchRef.current.startX;
      const dy = touch.clientY - touchRef.current.startY;
      if (Math.hypot(dx, dy) > 5) {
        hasMovedRef.current = true;
      }
      setPanOffset({
        x: Math.round(touchRef.current.initialPanX + dx),
        y: Math.round(touchRef.current.initialPanY + dy),
      });
    } else if (e.touches.length === 2 && touchRef.current.initialDistance && touchRef.current.initialZoom) {
      hasMovedRef.current = true;
      hasManualZoomRef.current = true;
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const dist = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY);
      const scale = dist / touchRef.current.initialDistance;
      const newZoom = Math.min(2.0, Math.max(0.4, Number((touchRef.current.initialZoom * scale).toFixed(2))));
      setZoomLevel(newZoom);

      const midX = (touch1.clientX + touch2.clientX) / 2;
      const midY = (touch1.clientY + touch2.clientY) / 2;
      const dx = midX - touchRef.current.startX;
      const dy = midY - touchRef.current.startY;
      setPanOffset({
        x: Math.round(touchRef.current.initialPanX + dx),
        y: Math.round(touchRef.current.initialPanY + dy),
      });
    }
  };

  const handleTouchEnd = () => {
    touchRef.current = null;
    setIsDragging(false);
    setTimeout(() => {
      hasMovedRef.current = false;
    }, 50);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTab !== "graph") return;
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a")) return;
    isMouseDownRef.current = true;
    hasMovedRef.current = false;
    mouseRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialPanX: panOffset.x,
      initialPanY: panOffset.y,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isMouseDownRef.current || !mouseRef.current) return;
    const dx = e.clientX - mouseRef.current.startX;
    const dy = e.clientY - mouseRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      hasMovedRef.current = true;
    }
    setPanOffset({
      x: Math.round(mouseRef.current.initialPanX + dx),
      y: Math.round(mouseRef.current.initialPanY + dy),
    });
  };

  const handleMouseUp = () => {
    isMouseDownRef.current = false;
    mouseRef.current = null;
    setIsDragging(false);
    setTimeout(() => {
      hasMovedRef.current = false;
    }, 50);
  };

  const handleFitToView = () => {
    hasManualZoomRef.current = false;
    if (canvasContainerRef.current) {
      const containerWidth = canvasContainerRef.current.clientWidth;
      const containerHeight = canvasContainerRef.current.clientHeight;
      const scaleX = (containerWidth - 32) / graphLayout.width;
      const scaleY = (containerHeight - 32) / graphLayout.height;
      const fitZoom = Math.min(1.0, Math.max(0.4, Number(Math.min(scaleX, scaleY).toFixed(2))));
      setZoomLevel(fitZoom);
    } else {
      setZoomLevel(0.65);
    }
    setPanOffset({ x: 0, y: 0 });
  };

  const handleReset = () => {
    hasManualZoomRef.current = true;
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  };
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  // Auto-expand top-level folders when tree loads; keep Root selected unless an invalid ?file= was provided
  useEffect(() => {
    if (!treeQuery.data?.entries || fileTree.length === 0) return;

    setExpandedFolders((prev) => {
      const next = { ...prev };
      for (const node of fileTree) {
        if (node.type === "folder" && next[node.path] === undefined) {
          next[node.path] = true;
        }
      }
      return next;
    });

    if (selectedFilePath === ROOT_PATH) return;

    const hasPath = (nodes: FileNode[], target: string): boolean => {
      for (const n of nodes) {
        if (n.path === target) return true;
        if (n.children && hasPath(n.children, target)) return true;
      }
      return false;
    };

    if (!hasPath(fileTree, selectedFilePath)) {
      setSelectedFilePath(ROOT_PATH);
    }
  }, [treeQuery.data, fileTree, selectedFilePath]);

  const availableExtensions = useMemo(
    () => ["All", ...collectTopExtensions(fileTree)],
    [fileTree]
  );

  const activeExtFilter = availableExtensions.includes(extFilter) ? extFilter : "All";

  const handleExpandAll = () => {
    const allPaths = collectFolderPaths(fileTree);
    const next: Record<string, boolean> = {};
    for (const p of allPaths) next[p] = true;
    setExpandedFolders(next);
  };

  const handleCollapseAll = () => {
    setExpandedFolders({});
  };

  const totalFilesCount = useMemo(() => {
    let count = 0;
    const walk = (nodes: FileNode[]) => {
      for (const n of nodes) {
        if (n.type === "file") count++;
        else if (n.children) walk(n.children);
      }
    };
    walk(fileTree);
    return count;
  }, [fileTree]);

  const rootNode: FileNode = useMemo(() => {
    const topFolders = fileTree.filter((n) => n.type === "folder");
    const topFiles = fileTree.filter((n) => n.type === "file");
    const prioritized = [...topFolders, ...topFiles];
    return {
      id: ROOT_PATH,
      name: activeRepo?.name || "root",
      path: ROOT_PATH,
      type: "folder",
      children: fileTree,
      related: prioritized.slice(0, 16).map((n) => n.path),
      referencedBy: [],
    };
  }, [activeRepo?.name, fileTree]);

  const isRoot = selectedFilePath === ROOT_PATH;

  // Find selected file or folder object (defaults to repository Root)
  const selectedFile = useMemo(() => {
    if (selectedFilePath === ROOT_PATH) {
      return rootNode;
    }
    function searchTree(nodes: FileNode[]): FileNode | null {
      for (const node of nodes) {
        if (node.path === selectedFilePath) return node;
        if (node.children) {
          const res = searchTree(node.children);
          if (res) return res;
        }
      }
      return null;
    }
    return (
      searchTree(fileTree) || {
        id: selectedFilePath,
        name: selectedFilePath.split("/").pop() || activeRepo?.name || "root",
        path: selectedFilePath,
        type: "file" as const,
        size: undefined,
        language: detectLangFromPath(selectedFilePath, activeRepo?.language),
        related: [],
        referencedBy: [],
      }
    );
  }, [fileTree, selectedFilePath, activeRepo, rootNode]);

  function toggleFolder(path: string) {
    setExpandedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  }

  // Node lookup map by full path for accurate Graph & Tree rendering
  const nodeByPath = useMemo(() => {
    const map = new Map<string, FileNode>();
    const walk = (nodes: FileNode[]) => {
      for (const n of nodes) {
        map.set(n.path, n);
        if (n.children) walk(n.children);
      }
    };
    walk(fileTree);
    return map;
  }, [fileTree]);

  const navigateToPath = (path: string) => {
    setSelectedFilePath(path);
    setPanOffset({ x: 0, y: 0 });
    hasManualZoomRef.current = false;
    if (path) {
      const target = nodeByPath.get(path);
      if (target?.type === "folder") {
        setExpandedFolders((prev) => ({ ...prev, [path]: true }));
      }
    }
  };

  const importFileQuery = useRepoFile(
    activeRepo?.id ?? "",
    selectedFile.type === "file" ? selectedFile.path : null,
    Boolean(activeRepo) &&
      activeTab === "graph" &&
      graphMode === "imports" &&
      selectedFile.type === "file"
  );

  const importContent = importFileQuery.data?.content;
  const importedTargets = useMemo(() => {
    if (!importContent || selectedFile.type !== "file") return [];
    return extractImportTargets(importContent, selectedFile.path, nodeByPath);
  }, [importContent, selectedFile.type, selectedFile.path, nodeByPath]);

  // Multi-tier architecture graph for Root/Folders, or neighbor/import graph for Files
  const graphLayout = useMemo(
    () =>
      buildArchitectureGraph(
        selectedFile,
        nodeByPath,
        graphMode,
        importedTargets
      ),
    [selectedFile, nodeByPath, graphMode, importedTargets]
  );

  useEffect(() => {
    hasManualZoomRef.current = false;
  }, [activeRepo?.id]);

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container || activeTab !== "graph") return;

    const applyFitZoom = () => {
      if (hasManualZoomRef.current) return;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      const scaleX = (cw - 32) / graphLayout.width;
      const scaleY = (ch - 32) / graphLayout.height;
      const fitZoom = Math.min(1.0, Math.max(0.4, Number(Math.min(scaleX, scaleY).toFixed(2))));
      setZoomLevel(fitZoom);
    };

    const ro = new ResizeObserver(applyFitZoom);
    ro.observe(container);
    const raf = window.requestAnimationFrame(applyFitZoom);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [activeTab, graphLayout.width, graphLayout.height, isIndexed]);

  // Indexed vs Unindexed repositories for the dropdown selector
  const indexedRepos = useMemo(
    () => repos.filter((r) => r.indexStatus === "READY"),
    [repos]
  );
  const unindexedRepos = useMemo(
    () => repos.filter((r) => r.indexStatus !== "READY"),
    [repos]
  );

  if (reposQuery.isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="space-y-3 text-center">
          <Skeleton className="size-12 rounded-xl mx-auto bg-muted" />
          <Skeleton className="h-4 w-48 mx-auto bg-muted" />
        </div>
      </div>
    );
  }

  if (!activeRepo) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-background text-foreground">
        <Network className="size-10 text-muted-foreground mb-3" />
        <h3 className="text-base font-semibold">No repositories available</h3>
        <p className="text-xs text-muted-foreground mt-1 mb-4">
          Connect a repository to inspect code structure and relationships.
        </p>
        <Button render={<Link href="/dashboard" />}>Go to Repositories</Button>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-61px)] min-h-[calc(100dvh-61px)] max-h-[calc(100dvh-61px)] w-full flex-col overflow-hidden bg-background p-1.5 sm:p-2 text-foreground">
      {/* Floated Main Layout with slight gap matching Chat tab */}
      {!isIndexed ? (
        /* If repository is not indexed yet */
        <div className="flex-1 flex flex-col rounded-xl border border-border bg-card shadow-sm overflow-hidden text-card-foreground">
          {/* Top Floated Header */}
          <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-3.5">
            {/* Repo Selector matching Chat tab */}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1 text-left text-xs font-medium text-foreground hover:border-primary/50 transition-colors group cursor-pointer max-w-60 sm:max-w-xs"
                  />
                }
              >
                <GitHubIcon className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                <div className="min-w-0">
                  <span className="block truncate font-heading font-semibold text-foreground leading-tight">
                    {activeRepo.name}
                  </span>
                  <span className="block text-[10px] text-muted-foreground truncate leading-none">
                    {activeRepo.owner}
                  </span>
                </div>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground ml-1" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-68 max-h-80 overflow-y-auto rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl z-50"
              >
                {/* Indexed Repositories section */}
                {indexedRepos.length > 0 && (
                  <div className="space-y-0.5">
                    <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider">
                      Indexed Repositories
                    </div>
                    {indexedRepos.map((r) => {
                      const isSelected = r.id === activeRepo.id;
                      return (
                        <DropdownMenuItem
                          key={r.id}
                          onClick={() => router.push(`/dashboard/explore?repo=${r.id}`)}
                          className={cn(
                            "flex items-center justify-between gap-2 px-2 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted text-popover-foreground",
                            isSelected && "bg-muted text-primary font-medium"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <div className="min-w-0">
                              <span className="truncate block font-medium">{r.name}</span>
                              <span className="text-[10px] text-muted-foreground truncate block">
                                {r.owner}
                              </span>
                            </div>
                          </div>
                          {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </div>
                )}

                {/* Unindexed Repositories section */}
                {unindexedRepos.length > 0 && (
                  <div
                    className={cn(
                      "space-y-0.5",
                      indexedRepos.length > 0 && "mt-2 pt-2 border-t border-border"
                    )}
                  >
                    <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider">
                      Unindexed Repositories
                    </div>
                    {unindexedRepos.map((r) => {
                      const isSelected = r.id === activeRepo.id;
                      return (
                        <DropdownMenuItem
                          key={r.id}
                          onClick={() => router.push(`/dashboard/explore?repo=${r.id}`)}
                          className={cn(
                            "flex items-center justify-between gap-2 px-2 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted text-popover-foreground",
                            isSelected && "bg-muted text-primary font-medium"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="size-1.5 rounded-full bg-muted-foreground shrink-0" />
                            <div className="min-w-0">
                              <span className="truncate block font-medium">{r.name}</span>
                              <span className="text-[10px] text-muted-foreground truncate block">
                                {r.owner}
                              </span>
                            </div>
                          </div>
                          {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              <span className="size-1 rounded-full bg-primary" />
              Not Indexed
            </span>
          </header>

          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="size-14 rounded-2xl bg-muted border border-border flex items-center justify-center">
              <Network className="size-7 text-primary" />
            </div>
            <div className="max-w-md space-y-2">
              <h3 className="font-heading text-lg font-semibold text-foreground">
                Relationship Graph Unavailable
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The interactive relationship graph requires indexed code embeddings and symbol references. Index{" "}
                <span className="text-foreground font-semibold">{activeRepo.fullName}</span> to unlock the full codebase relationship map.
              </p>
            </div>
            <Button
              onClick={() =>
                indexMutation.mutate(activeRepo.id, {
                  onSuccess: () => router.push(`/chat/${activeRepo.id}`),
                })
              }
              disabled={indexMutation.isPending}
              className="h-8 bg-[#238636] hover:bg-[#2ea043] text-white text-xs font-semibold gap-2"
            >
              {indexMutation.isPending ? <RefreshCw className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
              <span>Index Repository Now</span>
            </Button>
          </div>
        </div>
      ) : (
        /* Indexed 3 Floated Panels Workspace (Left File Tree | Center Graph Canvas | Right File Details) with slight gap */
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-1.5 sm:gap-2 overflow-hidden">
          {/* Mobile Tab Switcher */}
          <div className="flex md:hidden items-center rounded-lg border border-border bg-card p-1 shrink-0">
            <button
              type="button"
              onClick={() => setMobileTab("tree")}
              className={cn(
                "flex-1 py-1.5 text-xs font-medium rounded-md transition-all text-center",
                mobileTab === "tree"
                  ? "bg-muted text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Files
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("graph")}
              className={cn(
                "flex-1 py-1.5 text-xs font-medium rounded-md transition-all text-center",
                mobileTab === "graph"
                  ? "bg-muted text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Graph
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("details")}
              className={cn(
                "flex-1 py-1.5 text-xs font-medium rounded-md transition-all text-center",
                mobileTab === "details"
                  ? "bg-muted text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Details
            </button>
          </div>

          {/* Panel 1 (Left Floated Bar): File Tree & Header with Repo Selector */}
          <aside className={cn(
            "w-full md:w-64 xl:w-72 flex flex-col rounded-xl border border-border bg-card shadow-sm shrink-0 select-none overflow-hidden text-card-foreground",
            mobileTab !== "tree" && "hidden md:flex"
          )}>
            {/* Top Repo Selector matching Chat tab */}
            <div className="p-2.5 border-b border-border space-y-2 bg-card">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <button
                      type="button"
                      className="w-full flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-left text-xs font-medium text-foreground hover:border-primary/50 transition-colors group cursor-pointer"
                    />
                  }
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GitHubIcon className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                    <div className="min-w-0">
                      <span className="block truncate font-heading font-semibold text-foreground">
                        {activeRepo.name}
                      </span>
                      <span className="block text-[10px] text-muted-foreground truncate leading-none">
                        {activeRepo.owner}
                      </span>
                    </div>
                  </div>
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="w-68 max-h-80 overflow-y-auto rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl z-50"
                >
                  {/* Indexed Repositories section */}
                  {indexedRepos.length > 0 && (
                    <div className="space-y-0.5">
                      <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider">
                        Indexed Repositories
                      </div>
                      {indexedRepos.map((r) => {
                        const isSelected = r.id === activeRepo.id;
                        return (
                          <DropdownMenuItem
                            key={r.id}
                            onClick={() => router.push(`/dashboard/explore?repo=${r.id}`)}
                            className={cn(
                              "flex items-center justify-between gap-2 px-2 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted text-popover-foreground",
                              isSelected && "bg-muted text-primary font-medium"
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <div className="min-w-0">
                                <span className="truncate block font-medium">{r.name}</span>
                                <span className="text-[10px] text-muted-foreground truncate block">
                                  {r.owner}
                                </span>
                              </div>
                            </div>
                            {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                          </DropdownMenuItem>
                        );
                      })}
                    </div>
                  )}

                  {/* Unindexed Repositories section */}
                  {unindexedRepos.length > 0 && (
                    <div
                      className={cn(
                        "space-y-0.5",
                        indexedRepos.length > 0 && "mt-2 pt-2 border-t border-border"
                      )}
                    >
                      <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider">
                        Unindexed Repositories
                      </div>
                      {unindexedRepos.map((r) => {
                        const isSelected = r.id === activeRepo.id;
                        return (
                          <DropdownMenuItem
                            key={r.id}
                            onClick={() => router.push(`/dashboard/explore?repo=${r.id}`)}
                            className={cn(
                              "flex items-center justify-between gap-2 px-2 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted text-popover-foreground",
                              isSelected && "bg-muted text-primary font-medium"
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="size-1.5 rounded-full bg-muted-foreground shrink-0" />
                              <div className="min-w-0">
                                <span className="truncate block font-medium">{r.name}</span>
                                <span className="text-[10px] text-muted-foreground truncate block">
                                  {r.owner}
                                </span>
                              </div>
                            </div>
                            {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                          </DropdownMenuItem>
                        );
                      })}
                    </div>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Search files input */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
                <input
                  type="text"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  placeholder="Search files..."
                  className="h-7 w-full rounded-md border border-border bg-background pl-7 pr-2.5 text-[11px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              {/* Language / Extension Filter Pills */}
              {availableExtensions.length > 2 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {availableExtensions.map((ext) => (
                    <button
                      key={ext}
                      type="button"
                      onClick={() => setExtFilter(ext)}
                      className={cn(
                        "rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer",
                        activeExtFilter === ext
                          ? "border-amber-600 bg-[#fef3c7] text-[#b45309] font-semibold dark:bg-[#292318] dark:text-[#fbbf24]"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {ext}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="px-2 py-1.5 border-b border-border flex items-center justify-between gap-2 bg-muted/40 text-[11px]">
              <span className="font-heading font-semibold text-muted-foreground uppercase tracking-wider truncate">
                Files ({activeRepo.defaultBranch || "main"})
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleExpandAll}
                  title="Expand All Folders"
                  className="inline-flex items-center gap-1 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <ChevronsUpDown className="size-2.5" />
                  <span>Expand</span>
                </button>
                <button
                  type="button"
                  onClick={handleCollapseAll}
                  title="Collapse All Folders"
                  className="inline-flex items-center gap-1 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <ChevronsDownUp className="size-2.5" />
                  <span>Collapse</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5 text-xs font-mono">
              {/* Clickable Repository Root entry */}
              <button
                type="button"
                onClick={() => navigateToPath(ROOT_PATH)}
                className={cn(
                  "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors mb-1",
                  isRoot
                    ? "bg-primary text-primary-foreground font-semibold shadow-2xs"
                    : "text-foreground hover:bg-muted"
                )}
              >
                <FolderGit2
                  className={cn(
                    "size-3.5 shrink-0",
                    isRoot ? "text-amber-400" : "text-amber-600 dark:text-amber-400"
                  )}
                />
                <span className="truncate">{activeRepo.name}</span>
                <span
                  className={cn(
                    "ml-auto text-[10px] shrink-0",
                    isRoot ? "opacity-80" : "text-muted-foreground"
                  )}
                >
                  Root
                </span>
              </button>

              {treeQuery.isLoading && fileTree.length === 0 ? (
                <div className="space-y-1.5 px-2 py-2">
                  <Skeleton className="h-5 w-full rounded bg-muted" />
                  <Skeleton className="h-5 w-5/6 rounded bg-muted" />
                  <Skeleton className="h-5 w-4/5 rounded bg-muted" />
                  <Skeleton className="h-5 w-3/4 rounded bg-muted" />
                </div>
              ) : (
                <div className="pl-2 space-y-0.5 border-l border-border ml-2">
                  {fileTree.map(function renderNode(node) {
                    const isFolder = node.type === "folder";
                    const isExpanded = Boolean(expandedFolders[node.path]);
                    const isFiltering =
                      fileSearch.trim().length > 0 || activeExtFilter !== "All";
                    const showChildren = isExpanded || isFiltering;
                    const isSelected = selectedFilePath === node.path;

                    if (!nodeMatchesTreeFilter(node, fileSearch, activeExtFilter)) {
                      return null;
                    }

                    if (isFolder) {
                      return (
                        <div key={node.id} className="space-y-0.5">
                          <button
                            onClick={() => {
                              toggleFolder(node.path);
                              navigateToPath(node.path);
                            }}
                            className={cn(
                              "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors",
                              isSelected
                                ? "bg-primary/10 text-primary font-semibold"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                          >
                            {showChildren ? (
                              <ChevronDown className="size-3 shrink-0" />
                            ) : (
                              <ChevronRight className="size-3 shrink-0" />
                            )}
                            {showChildren ? (
                              <FolderOpen className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            ) : (
                              <Folder className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span className="truncate">{node.name}</span>
                          </button>

                          {showChildren && node.children && (
                            <div className="pl-4 space-y-0.5 border-l border-border ml-2">
                              {node.children.map(renderNode)}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={node.id}
                        onClick={() => {
                          navigateToPath(node.path);
                          setMobileTab("details");
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition-colors truncate",
                          isSelected
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <FileCode className="size-3.5 shrink-0 opacity-80" />
                        <span className="truncate">{node.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          {/* Panel 2 (Center): Interactive Relationship Graph Canvas (Floated Card) */}
          <section className={cn(
            "relative flex-1 rounded-xl border border-border bg-card shadow-sm flex flex-col overflow-hidden select-none text-card-foreground",
            mobileTab !== "graph" && "hidden md:flex"
          )}>
            {/* Center Header: Graph/Tree Switcher & Root/Path Breadcrumb */}
            <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3.5 py-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg border border-border bg-muted/60 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      hasManualZoomRef.current = false;
                      setActiveTab("graph");
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                      activeTab === "graph"
                        ? "bg-card text-primary font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Graph View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("tree");
                      setZoomLevel(1);
                      setPanOffset({ x: 0, y: 0 });
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                      activeTab === "tree"
                        ? "bg-card text-primary font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Tree View
                  </button>
                </div>

                {activeTab === "graph" && selectedFile.type === "file" && (
                  <div className="flex items-center rounded-lg border border-border bg-muted/60 p-0.5">
                    <button
                      type="button"
                      onClick={() => setGraphMode("neighbors")}
                      className={cn(
                        "px-2 py-1 rounded-md text-[11px] font-medium transition-colors",
                        graphMode === "neighbors"
                          ? "bg-card text-foreground font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Folder Neighbors
                    </button>
                    <button
                      type="button"
                      onClick={() => setGraphMode("imports")}
                      className={cn(
                        "px-2 py-1 rounded-md text-[11px] font-medium transition-colors inline-flex items-center gap-1",
                        graphMode === "imports"
                          ? "bg-card text-primary font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span>Import Dependencies</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {importFileQuery.isFetching ? "…" : `(${importedTargets.length})`}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 min-w-0 max-w-90 text-xs text-muted-foreground">
                {!isRoot && (
                  <button
                    type="button"
                    onClick={() => navigateToPath(ROOT_PATH)}
                    title="Back to repository root"
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[10px] font-medium text-foreground hover:border-amber-500/50 hover:text-amber-700 dark:hover:text-amber-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <ArrowUp className="size-2.5" />
                    <span>Root</span>
                  </button>
                )}
                <span
                  className="font-mono text-[11px] text-foreground truncate"
                  title={isRoot ? `${activeRepo.name} (Root)` : selectedFile.path}
                >
                  {isRoot ? `${activeRepo.name} (Root)` : selectedFile.path}
                </span>
              </div>
            </div>

            {/* Canvas Body */}
            <div
              ref={canvasContainerRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onTouchStart={activeTab === "graph" ? handleTouchStart : undefined}
              onTouchMove={activeTab === "graph" ? handleTouchMove : undefined}
              onTouchEnd={activeTab === "graph" ? handleTouchEnd : undefined}
              onTouchCancel={activeTab === "graph" ? handleTouchEnd : undefined}
              className={cn(
                "relative flex-1 w-full h-full flex bg-muted/20 select-none",
                activeTab === "graph"
                  ? cn(
                      "items-center justify-center overflow-hidden touch-none",
                      isDragging ? "cursor-grabbing" : "cursor-grab"
                    )
                  : "items-start justify-center overflow-y-auto pt-6 pb-20"
              )}
            >
              {/* Background subtle radial grid */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)",
                  backgroundSize: "20px 20px",
                }}
              />

              {/* Graph View vs Tree View */}
              {treeQuery.isLoading && fileTree.length === 0 ? (
                <div className="relative z-10 flex flex-col items-center justify-center gap-3 p-8 text-center">
                  <Skeleton className="size-14 rounded-2xl bg-muted" />
                  <p className="font-mono text-xs text-muted-foreground">
                    Mapping {activeRepo.name} folder architecture…
                  </p>
                </div>
              ) : activeTab === "graph" ? (
                <div
                  style={{
                    width: `${graphLayout.width}px`,
                    height: `${graphLayout.height}px`,
                    transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                    transformOrigin: "center center",
                    transition: isDragging ? "none" : "transform 0.15s ease-out",
                  }}
                  className="relative shrink-0 pointer-events-auto"
                >
                  <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    {graphLayout.edges.map((edge) => (
                      <path
                        key={edge.id}
                        d={`M ${edge.fromX} ${edge.fromY} Q ${(edge.fromX + edge.toX) / 2} ${(edge.fromY + edge.toY) / 2 - (edge.tier === 1 ? 18 : 10)} ${edge.toX} ${edge.toY}`}
                        stroke={edge.tier === 1 ? "var(--ring)" : "var(--border)"}
                        strokeOpacity={edge.tier === 1 ? 0.55 : 0.9}
                        strokeWidth={edge.tier === 1 ? 1.8 : 1.3}
                        fill="none"
                        strokeDasharray={edge.dashed ? "4 4" : undefined}
                      />
                    ))}
                  </svg>

                  {/* Render Nodes */}
                  {graphLayout.nodes.map((node) => {
                    const isCenter = node.id === "center";
                    const isFolder = node.type === "folder";
                    const isTier2 = node.tier === 2;
                    const childCount = isFolder
                      ? (node.path === ROOT_PATH ? fileTree.length : nodeByPath.get(node.path)?.children?.length ?? 0)
                      : 0;

                    return (
                      <div
                        key={node.id}
                        style={{
                          left: `${node.x}px`,
                          top: `${node.y}px`,
                          transform: "translate(-50%, -50%)",
                        }}
                        onClick={() => {
                          if (hasMovedRef.current) return;
                          if (!isCenter) {
                            navigateToPath(node.path);
                          }
                        }}
                        title={node.path || `${activeRepo.name} (Root)`}
                        className={cn(
                          "absolute flex items-center gap-1.5 rounded-lg border font-mono transition-all duration-150 cursor-pointer shadow-sm select-none max-w-45",
                          isCenter
                            ? "bg-primary border-primary text-primary-foreground font-bold z-30 px-3.5 py-2 text-xs scale-105 shadow-md"
                            : isFolder
                            ? cn(
                                "bg-card border-amber-500/50 text-amber-700 dark:text-amber-400 hover:border-amber-500 hover:shadow-md z-20",
                                isTier2 ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs font-semibold"
                              )
                            : cn(
                                "bg-card border-border text-foreground hover:border-primary z-10",
                                isTier2 ? "px-2 py-1 text-[10.5px]" : "px-3 py-1.5 text-xs"
                              )
                        )}
                      >
                        {isCenter && isRoot ? (
                          <FolderGit2 className="size-3.5 shrink-0 text-amber-400" />
                        ) : isFolder ? (
                          <Folder className={cn("shrink-0", isCenter ? "size-3.5 text-amber-400" : isTier2 ? "size-3 text-amber-600 dark:text-amber-400" : "size-3.5 text-amber-600 dark:text-amber-400")} />
                        ) : (
                          <FileCode className={cn("shrink-0 opacity-80", isTier2 ? "size-2.5" : "size-3")} />
                        )}
                        <span className="truncate">{node.name}</span>
                        {!isCenter && isFolder && childCount > 0 && !isTier2 && (
                          <span className="rounded bg-amber-500/15 px-1 py-0.2 text-[9px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                            {childCount}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  style={{
                    transform: `scale(${zoomLevel})`,
                    transformOrigin: "top center",
                    transition: "transform 0.15s ease-out",
                  }}
                  className="relative z-10 flex w-full max-w-4xl flex-col items-center px-6 pointer-events-auto"
                >
                  {/* Breadcrumb Ancestor Path */}
                  <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-mono text-muted-foreground shadow-xs">
                    <button
                      type="button"
                      onClick={() => navigateToPath(ROOT_PATH)}
                      className={cn(
                        "transition-colors cursor-pointer",
                        isRoot
                          ? "font-bold text-amber-600 dark:text-amber-400"
                          : "font-semibold text-foreground hover:text-amber-600 dark:hover:text-amber-400"
                      )}
                    >
                      {activeRepo?.name}
                    </button>
                    {selectedFile.path &&
                      selectedFile.path.split("/").map((segment, i, arr) => {
                        const partialPath = arr.slice(0, i + 1).join("/");
                        const isLast = i === arr.length - 1;
                        return (
                          <span key={partialPath} className="flex items-center gap-1.5">
                            <ChevronRight className="size-3 opacity-50" />
                            <button
                              type="button"
                              onClick={() => navigateToPath(partialPath)}
                              className={cn(
                                "hover:text-foreground transition-colors cursor-pointer",
                                isLast ? "font-bold text-amber-600 dark:text-amber-400" : ""
                              )}
                            >
                              {segment}
                            </button>
                          </span>
                        );
                      })}
                  </div>

                  {/* Connector Line */}
                  <div className="h-5 w-px bg-border" />

                  {/* Active Node Card */}
                  <div className="flex items-center gap-2.5 rounded-xl border-2 border-primary bg-primary px-4 py-2.5 text-primary-foreground shadow-sm">
                    {isRoot ? (
                      <FolderGit2 className="size-4 text-amber-400" />
                    ) : selectedFile.type === "folder" ? (
                      <FolderOpen className="size-4 text-amber-400" />
                    ) : (
                      <FileCode className="size-4" />
                    )}
                    <div className="text-left">
                      <div className="font-mono text-xs font-bold">
                        {selectedFile.name}
                      </div>
                      <div className="text-[10px] opacity-80">
                        {isRoot
                          ? `${fileTree.filter((n) => n.type === "folder").length} top-level folders · ${totalFilesCount} files`
                          : selectedFile.type === "folder"
                          ? `${selectedFile.children?.length ?? 0} items inside`
                          : `${selectedFile.language ?? "File"}${selectedFile.size ? ` · ${selectedFile.size}` : ""}`}
                      </div>
                    </div>
                  </div>

                  {/* Child / Sibling Branches */}
                  {selectedFile.type === "folder" ? (
                    (() => {
                      const allChildren = selectedFile.children || [];
                      const childFolders = allChildren.filter((c) => c.type === "folder");
                      const childFiles = allChildren.filter((c) => c.type === "file");
                      if (allChildren.length === 0) return null;

                      return (
                        <>
                          <div className="h-5 w-px bg-border" />
                          <div className="w-full border-t border-border pt-4 space-y-4">
                            {childFolders.length > 0 && (
                              <div>
                                <div className="mb-2.5 text-center text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                  {isRoot ? "Repository Folder Architecture" : "Subdirectories"} ({childFolders.length})
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                  {childFolders.map((folder) => {
                                    const nested = folder.children || [];
                                    const nestedPreview = nested.slice(0, 4);
                                    const extraCount = nested.length - nestedPreview.length;
                                    return (
                                      <div
                                        key={folder.path}
                                        className="flex flex-col rounded-xl border border-amber-500/35 bg-card p-3 shadow-2xs transition-colors hover:border-amber-500/70"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => navigateToPath(folder.path)}
                                          className="flex items-center justify-between gap-2 text-left cursor-pointer group"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <Folder className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                            <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400 group-hover:underline truncate">
                                              {folder.name}/
                                            </span>
                                          </div>
                                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground shrink-0">
                                            {nested.length}
                                          </span>
                                        </button>

                                        {nestedPreview.length > 0 && (
                                          <div className="mt-2.5 flex flex-wrap gap-1 border-t border-border/60 pt-2">
                                            {nestedPreview.map((sub) => (
                                              <button
                                                key={sub.path}
                                                type="button"
                                                onClick={() => navigateToPath(sub.path)}
                                                title={sub.path}
                                                className={cn(
                                                  "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer max-w-full",
                                                  sub.type === "folder"
                                                    ? "border-amber-500/30 bg-[#fef3c7]/60 text-[#b45309] hover:border-amber-500 dark:bg-[#292318]/70 dark:text-[#fbbf24]"
                                                    : "border-border bg-muted/50 text-foreground hover:border-primary/50"
                                                )}
                                              >
                                                {sub.type === "folder" ? (
                                                  <Folder className="size-2.5 shrink-0" />
                                                ) : (
                                                  <FileCode className="size-2.5 shrink-0 opacity-70" />
                                                )}
                                                <span className="truncate max-w-27.5">{sub.name}</span>
                                              </button>
                                            ))}
                                            {extraCount > 0 && (
                                              <button
                                                type="button"
                                                onClick={() => navigateToPath(folder.path)}
                                                className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                                              >
                                                +{extraCount} more
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {childFiles.length > 0 && (
                              <div>
                                <div className="mb-2 text-center text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                  {isRoot ? "Root Files" : "Files in Directory"} ({childFiles.length})
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                  {childFiles.slice(0, 18).map((file) => (
                                    <button
                                      key={file.path}
                                      type="button"
                                      onClick={() => navigateToPath(file.path)}
                                      title={file.path}
                                      className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-xs font-mono text-foreground hover:border-primary/60 transition-colors cursor-pointer"
                                    >
                                      <FileCode className="size-3.5 shrink-0 text-muted-foreground" />
                                      <span className="truncate">{file.name}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </>
                      );
                    })()
                  ) : (
                    (selectedFile.related?.length ?? 0) > 0 && (
                      <>
                        <div className="h-5 w-px bg-border" />
                        <div className="w-full border-t border-border pt-4">
                          <div className="mb-2.5 text-center text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                            Same Directory Siblings
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                            {(selectedFile.related || []).map((relPath) => {
                              const target = nodeByPath.get(relPath);
                              const displayName = target?.name || relPath.split("/").pop() || relPath;
                              const isChildFolder = target ? target.type === "folder" : !displayName.includes(".");
                              return (
                                <button
                                  key={relPath}
                                  type="button"
                                  onClick={() => navigateToPath(relPath)}
                                  title={relPath}
                                  className={cn(
                                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-mono transition-colors bg-card hover:border-primary/60 cursor-pointer",
                                    isChildFolder
                                      ? "border-amber-500/40 text-amber-700 dark:text-amber-400"
                                      : "border-border text-foreground"
                                  )}
                                >
                                  {isChildFolder ? (
                                    <Folder className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                  ) : (
                                    <FileCode className="size-3.5 shrink-0 text-muted-foreground" />
                                  )}
                                  <span className="truncate">{displayName}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )
                  )}
                </div>
              )}

              {/* Legend - Positioned top-3 left-3 on mobile to avoid overlapping with bottom zoom controls, and bottom-4 left-4 on desktop */}
              <div className="absolute top-3 left-3 sm:top-auto sm:bottom-4 sm:left-4 z-20 flex flex-wrap items-center gap-2 sm:gap-3 rounded-lg border border-border bg-card/90 px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-[10px] sm:text-[11px] text-muted-foreground backdrop-blur-md shadow-sm pointer-events-none">
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-primary" />
                  <span>Active / Root</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-amber-500" />
                  <span>Folder</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full border border-border bg-muted-foreground/40" />
                  <span>File</span>
                </div>
                <div className="hidden xs:flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-amber-500/60" />
                  <span>Hierarchy</span>
                </div>
              </div>

              {/* Mobile touch gesture badge */}
              <div className="absolute bottom-3 left-3 sm:hidden z-20 flex items-center gap-1 rounded-md border border-border/60 bg-card/85 px-2 py-1 text-[9px] text-muted-foreground backdrop-blur-sm pointer-events-none">
                <span>Drag to pan • Pinch to zoom</span>
              </div>

              {/* Bottom-Right Zoom & Adjust Controls */}
              <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1 shadow-lg backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    hasManualZoomRef.current = true;
                    setZoomLevel((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))));
                  }}
                  className="flex size-8 sm:size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95 transition-all"
                  title="Zoom Out"
                  aria-label="Zoom Out"
                >
                  <Minus className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2 py-1 text-[11px] sm:text-xs font-mono font-medium text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg transition-all"
                  title="Reset View (100%)"
                >
                  {Math.round(zoomLevel * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hasManualZoomRef.current = true;
                    setZoomLevel((z) => Math.min(2.0, Number((z + 0.1).toFixed(2))));
                  }}
                  className="flex size-8 sm:size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95 transition-all"
                  title="Zoom In"
                  aria-label="Zoom In"
                >
                  <Plus className="size-3.5" />
                </button>
                <div className="h-4 w-px bg-border mx-0.5" />
                <button
                  type="button"
                  onClick={handleFitToView}
                  className="flex size-8 sm:size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95 transition-all"
                  title="Fit to Screen"
                  aria-label="Fit to Screen"
                >
                  <Maximize2 className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPanOffset({ x: 0, y: 0 })}
                  className="flex size-8 sm:size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95 transition-all"
                  title="Center Canvas"
                  aria-label="Center Canvas"
                >
                  <RotateCcw className="size-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Panel 3 (Right Floated Bar): File / Directory Details Panel */}
          <aside className={cn(
            "w-full md:w-64 xl:w-72 flex flex-col rounded-xl border border-border bg-card shadow-sm shrink-0 p-3.5 space-y-4 select-none overflow-y-auto text-card-foreground",
            mobileTab !== "details" && "hidden md:flex"
          )}>
            <h3 className="font-heading text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {isRoot
                ? "Repository Root"
                : selectedFile.type === "folder"
                ? "Directory Details"
                : "File Details"}
            </h3>

            {/* File / Directory identity card */}
            <div className="rounded-xl border border-border bg-background p-3 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  {isRoot ? (
                    <FolderGit2 className="size-4 text-amber-600 dark:text-amber-400" />
                  ) : selectedFile.type === "folder" ? (
                    <FolderOpen className="size-4 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <FileCode className="size-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-heading text-xs font-semibold text-foreground truncate">
                    {selectedFile.name}
                  </h4>
                  <div className="flex items-center gap-1 mt-0.5">
                    <p
                      className="font-mono text-[10px] text-muted-foreground truncate flex-1"
                      title={isRoot ? activeRepo.fullName : selectedFile.path}
                    >
                      {isRoot ? activeRepo.fullName : selectedFile.path}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          isRoot ? activeRepo.fullName : selectedFile.path
                        );
                        setCopiedPath(true);
                        setTimeout(() => setCopiedPath(false), 1800);
                      }}
                      title={copiedPath ? "Copied path" : "Copy path"}
                      className={cn(
                        "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors shrink-0",
                        copiedPath
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                    >
                      <Copy className="size-2.5" />
                      <span>{copiedPath ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Workspace & SENSAI quick actions */}
              <div className="space-y-1.5">
                {selectedFile.type === "file" && (
                  <Button
                    size="sm"
                    type="button"
                    onClick={() =>
                      setActiveCitation({
                        filePath: selectedFile.path,
                        startLine: null,
                        endLine: null,
                        language: selectedFile.language ?? activeRepo.language ?? null,
                      })
                    }
                    className="w-full h-7 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium gap-1.5"
                  >
                    <Eye className="size-3" />
                    <span>Inspect Code</span>
                  </Button>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    render={
                      <Link
                        href={`/chat/${encodeURIComponent(activeRepo.id)}?newSession=true&prompt=${encodeURIComponent(
                          isRoot
                            ? `Explain the overall architecture of ${activeRepo.fullName}, including its top-level directories (${fileTree
                                .filter((n) => n.type === "folder")
                                .slice(0, 6)
                                .map((n) => n.name)
                                .join(", ")}) and how they interact.`
                            : selectedFile.type === "file"
                            ? `Explain ${selectedFile.path} in detail: its role in the architecture, key symbols, data flow, and dependencies.`
                            : `Explain the ${selectedFile.path || selectedFile.name} directory structure and how its files work together.`
                        )}`}
                      />
                    }
                    className="h-7 border-border bg-muted/60 text-foreground hover:bg-muted text-[11px] font-medium gap-1 px-2"
                  >
                    <MessageSquare className="size-3 shrink-0" />
                    <span className="truncate">Explain</span>
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    render={
                      <Link
                        href={`/chat/${encodeURIComponent(activeRepo.id)}?newSession=true&prompt=${encodeURIComponent(
                          isRoot
                            ? `Perform a senior architectural review of ${activeRepo.fullName}. Highlight separation of concerns, security or performance risks, and key improvements.`
                            : selectedFile.type === "file"
                            ? `Perform a senior code review of ${selectedFile.path}. Highlight bugs, edge cases, security or performance risks, and concrete improvements.`
                            : `Review the code organization and separation of concerns inside the ${selectedFile.path || selectedFile.name} directory.`
                        )}`}
                      />
                    }
                    className="h-7 border-border bg-muted/60 text-foreground hover:bg-muted text-[11px] font-medium gap-1 px-2"
                  >
                    <ShieldCheck className="size-3 shrink-0" />
                    <span className="truncate">Review</span>
                  </Button>
                </div>

                {activeRepo.htmlUrl && (
                  <Button
                    size="sm"
                    variant="outline"
                    render={
                      <a
                        href={
                          isRoot
                            ? activeRepo.htmlUrl
                            : `${activeRepo.htmlUrl}/${selectedFile.type === "folder" ? "tree" : "blob"}/${activeRepo.defaultBranch}/${selectedFile.path}`
                        }
                        target="_blank"
                        rel="noreferrer"
                      />
                    }
                    className="w-full h-7 border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/60 text-[11px] font-medium gap-1.5"
                  >
                    <ExternalLink className="size-3" />
                    <span>View on GitHub</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Metadata list */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Type</span>
                <span className="text-foreground font-medium font-mono">
                  {isRoot
                    ? "Repository Root"
                    : selectedFile.type === "folder"
                    ? "Directory"
                    : selectedFile.language || activeRepo.language || "Text"}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">
                  {selectedFile.type === "folder" ? "Contents" : "Size"}
                </span>
                <span className="text-foreground font-medium font-mono">
                  {isRoot
                    ? `${fileTree.filter((n) => n.type === "folder").length} folders · ${totalFilesCount} files`
                    : selectedFile.type === "folder"
                    ? `${selectedFile.children?.length ?? 0} items`
                    : selectedFile.size ?? "—"}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Status</span>
                <span className="text-emerald-600 dark:text-[#3fb950] font-medium">Indexed</span>
              </div>
            </div>

            {/* Related Files / Folder Contents */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {selectedFile.type === "folder" ? "Folder Contents" : "Same Folder Files"}
              </span>
              <div className="space-y-1">
                {(selectedFile.related || []).length > 0 ? (
                  (selectedFile.related || []).map((relPath) => {
                    const target = nodeByPath.get(relPath);
                    const isChildFolder = target
                      ? target.type === "folder"
                      : !relPath.split("/").pop()?.includes(".");
                    return (
                      <button
                        key={relPath}
                        onClick={() => navigateToPath(relPath)}
                        title={relPath}
                        className={cn(
                          "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs font-mono hover:bg-muted truncate cursor-pointer",
                          isChildFolder
                            ? "text-amber-700 dark:text-amber-400 font-medium"
                            : "text-foreground"
                        )}
                      >
                        {isChildFolder ? (
                          <Folder className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <FileCode className="size-3 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate">{relPath.split("/").pop() || relPath}</span>
                      </button>
                    );
                  })
                ) : (
                  <p className="px-2 py-1 text-[11px] text-muted-foreground">
                    No sibling items
                  </p>
                )}
              </div>
            </div>

            {/* Parent Directory */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-semibold text-muted-foreground">
                Parent Directory
              </span>
              <div className="space-y-1">
                {isRoot ? (
                  <p className="px-2 py-1 text-[11px] text-muted-foreground">
                    Repository root
                  </p>
                ) : (selectedFile.referencedBy || []).length > 0 ? (
                  (selectedFile.referencedBy || []).map((parentPath) => (
                    <button
                      key={parentPath}
                      onClick={() => navigateToPath(parentPath)}
                      title={parentPath}
                      className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs font-mono text-muted-foreground hover:text-foreground hover:bg-muted truncate cursor-pointer"
                    >
                      <Folder className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="truncate">{parentPath}</span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateToPath(ROOT_PATH)}
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs font-mono text-muted-foreground hover:text-foreground hover:bg-muted truncate cursor-pointer"
                  >
                    <FolderGit2 className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="truncate">{activeRepo.name} (Root)</span>
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {activeRepo && (
        <CitationCodeDrawer
          repo={activeRepo}
          citation={activeCitation}
          onClose={() => setActiveCitation(null)}
        />
      )}
    </div>
  );
}
