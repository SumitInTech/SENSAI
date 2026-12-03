import type { RepoTreeEntry } from "@/lib/api";

export type LayerId = "frontend" | "api" | "services" | "data";

export type LayerBucket = {
  id: LayerId;
  code: string;
  title: string;
  subtitle: string;
  roleSummary: string;
  folders: string[];
  files: string[];
  totalFiles: number;
};

export type FolderSummary = {
  folder: string;
  layerId: LayerId;
  count: number;
  sampleFiles: string[];
};

export type ManifestCategory = "runtime" | "build" | "infra" | "env";

export type ManifestEntry = {
  path: string;
  name: string;
  category: ManifestCategory;
};

export type FlowScenarioId = "auth" | "read" | "write";

export type FlowScenario = {
  id: FlowScenarioId;
  label: string;
  badge: string;
  description: string;
  hops: Array<{
    layerId: LayerId;
    verb: string;
    protocol: string;
    detail: string;
    payloadSample: string;
  }>;
};

export const FLOW_SCENARIOS: FlowScenario[] = [
  {
    id: "auth",
    label: "Auth & Session Guard",
    badge: "JWT / RBAC",
    description: "Traces credential submission, token verification, user lookup, and session persistence.",
    hops: [
      {
        layerId: "frontend",
        verb: "POST /auth/login",
        protocol: "HTTPS · JSON",
        detail: "Client form submits credentials and attaches existing session headers.",
        payloadSample: '{ "email": "dev@sensai.dev", "tokenMode": "bearer" }',
      },
      {
        layerId: "api",
        verb: "Verify & Guard",
        protocol: "Middleware · JWT",
        detail: "Route controller and auth middleware validate signature, expiry, and role claims.",
        payloadSample: "Authorization: Bearer eyJhbGciOi... -> role=MEMBER",
      },
      {
        layerId: "services",
        verb: "Issue Session",
        protocol: "Domain Service",
        detail: "Core service hashes/compares secrets and mints scoped access credentials.",
        payloadSample: "sessionTTL=24h, scope=[repo:read, chat:ask]",
      },
      {
        layerId: "data",
        verb: "Persist & Audit",
        protocol: "SQL / Store",
        detail: "Database model records user session state and last-login timestamp.",
        payloadSample: "UPDATE users SET last_active = NOW() WHERE id = $1",
      },
    ],
  },
  {
    id: "read",
    label: "Read / Query Pipeline",
    badge: "GET / CACHE",
    description: "Follows an interactive UI query through route validation, business aggregation, and indexed retrieval.",
    hops: [
      {
        layerId: "frontend",
        verb: "Query Dispatch",
        protocol: "React Query · GET",
        detail: "UI component triggers cached fetch with query parameters and loading state.",
        payloadSample: "GET /api/search?q=auth&limit=20",
      },
      {
        layerId: "api",
        verb: "Parse & Authorize",
        protocol: "Controller",
        detail: "Endpoint sanitizes query params and verifies repository visibility.",
        payloadSample: "validateQuery(q, repoId) -> 200 OK pipeline",
      },
      {
        layerId: "services",
        verb: "Rank & Transform",
        protocol: "Search / Logic",
        detail: "Service layer executes hybrid scoring, filtering, and DTO projection.",
        payloadSample: "mergeScores(lexicalWeight=0.4, vectorWeight=0.6)",
      },
      {
        layerId: "data",
        verb: "Indexed Scan",
        protocol: "DB / Vector",
        detail: "Repository or database layer runs indexed lookup and returns matching rows.",
        payloadSample: "SELECT path, snippet FROM code_chunks ORDER BY score DESC",
      },
    ],
  },
  {
    id: "write",
    label: "Write / Mutation Lifecycle",
    badge: "POST / COMMIT",
    description: "Inspects how state-changing actions validate input, run domain rules, and commit atomically.",
    hops: [
      {
        layerId: "frontend",
        verb: "Optimistic Action",
        protocol: "UI Mutation",
        detail: "User triggers create/update action; client disables duplicate submits.",
        payloadSample: "onSubmit() -> mutation.mutate(payload)",
      },
      {
        layerId: "api",
        verb: "Schema & Guard",
        protocol: "REST Endpoint",
        detail: "Controller validates request body schema and enforces ownership checks.",
        payloadSample: "assertValidBody(dto) && requireOwner(userId)",
      },
      {
        layerId: "services",
        verb: "Orchestrate Rules",
        protocol: "Transactional Core",
        detail: "Service computes side effects, normalizes state, and prepares persistence.",
        payloadSample: "executeDomainTransition(entity, nextState)",
      },
      {
        layerId: "data",
        verb: "Atomic Commit",
        protocol: "ACID Transaction",
        detail: "Storage layer persists updated entity and returns committed record.",
        payloadSample: "BEGIN; INSERT INTO records ...; COMMIT;",
      },
    ],
  },
];

const CONFIG_FILENAMES = new Set([
  "package.json",
  "tsconfig.json",
  "next.config.ts",
  "next.config.js",
  "next.config.mjs",
  "build.gradle",
  "settings.gradle",
  "pom.xml",
  "requirements.txt",
  "pyproject.toml",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  ".env.example",
]);

const NOISE_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "svg",
  "ico",
  "webp",
  "lock",
]);

export function isNoiseFile(path: string): boolean {
  const base = path.split("/").pop()?.toLowerCase() ?? "";
  if (
    base === ".gitignore" ||
    base === "package-lock.json" ||
    base === "yarn.lock" ||
    base === "pnpm-lock.yaml"
  ) {
    return true;
  }
  const ext = base.includes(".") ? base.split(".").pop()?.toLowerCase() ?? "" : "";
  return NOISE_EXTS.has(ext);
}

function detectLayer(lowerPath: string): LayerId {
  if (
    /(^|\/)(client|frontend|app|pages|components|hooks|public|styles|views|ui)(\/|$)/.test(
      lowerPath
    )
  ) {
    return "frontend";
  }
  if (
    /(^|\/)(routes?|controllers?|middleware|security|auth|api|handlers?)(\/|$)/.test(
      lowerPath
    )
  ) {
    return "api";
  }
  if (
    /(^|\/)(models?|entities?|entity|schemas?|repository|repositories|db|database|config|docker|sql|migrations?)(\/|$)/.test(
      lowerPath
    )
  ) {
    return "data";
  }
  return "services";
}

function detectManifestCategory(baseName: string): ManifestCategory {
  if (
    baseName === "package.json" ||
    baseName === "requirements.txt" ||
    baseName === "pyproject.toml" ||
    baseName === "pom.xml" ||
    baseName === "build.gradle"
  ) {
    return "runtime";
  }
  if (baseName.includes("docker")) {
    return "infra";
  }
  if (baseName.startsWith(".env")) {
    return "env";
  }
  return "build";
}

export function classifyRepoTree(entries: RepoTreeEntry[]): {
  layers: LayerBucket[];
  folderCounts: FolderSummary[];
  manifests: ManifestEntry[];
  totalSourceFiles: number;
} {
  const buckets: Record<
    LayerId,
    { folders: Set<string>; files: string[]; totalFiles: number }
  > = {
    frontend: { folders: new Set(), files: [], totalFiles: 0 },
    api: { folders: new Set(), files: [], totalFiles: 0 },
    services: { folders: new Set(), files: [], totalFiles: 0 },
    data: { folders: new Set(), files: [], totalFiles: 0 },
  };

  const folderMap = new Map<
    string,
    { count: number; sampleFiles: string[]; layerVotes: Record<LayerId, number> }
  >();
  const manifests: ManifestEntry[] = [];
  let totalSourceFiles = 0;

  for (const entry of entries) {
    const lower = entry.path.toLowerCase();
    const parts = entry.path.split("/");
    const baseName = parts[parts.length - 1];
    const baseLower = baseName.toLowerCase();
    const target = detectLayer(lower);

    if (entry.type === "blob") {
      totalSourceFiles += 1;
      const moduleKey =
        parts.length > 2
          ? `${parts[0]}/${parts[1]}`
          : parts.length === 2
          ? parts[0]
          : "(root)";
      const existing = folderMap.get(moduleKey) ?? {
        count: 0,
        sampleFiles: [],
        layerVotes: { frontend: 0, api: 0, services: 0, data: 0 },
      };
      existing.count += 1;
      existing.layerVotes[target] += 1;
      if (!isNoiseFile(entry.path) && existing.sampleFiles.length < 5) {
        existing.sampleFiles.push(entry.path);
      }
      folderMap.set(moduleKey, existing);

      if (CONFIG_FILENAMES.has(baseLower)) {
        manifests.push({
          path: entry.path,
          name: baseName,
          category: detectManifestCategory(baseLower),
        });
      }

      buckets[target].totalFiles += 1;
      if (!isNoiseFile(entry.path)) {
        buckets[target].files.push(entry.path);
      }
      if (parts.length > 1) {
        buckets[target].folders.add(
          parts.slice(0, Math.min(2, parts.length - 1)).join("/")
        );
      }
    } else if (parts.length <= 2) {
      buckets[target].folders.add(entry.path);
    }
  }

  const layers: LayerBucket[] = [
    {
      id: "frontend",
      code: "TIER 01",
      title: "Client & UI",
      subtitle: "Views · Components · Hooks",
      roleSummary:
        "Presentation layer handling user interaction, routing, client state, and API requests.",
      folders: Array.from(buckets.frontend.folders).slice(0, 8),
      files: buckets.frontend.files,
      totalFiles: buckets.frontend.totalFiles,
    },
    {
      id: "api",
      code: "TIER 02A",
      title: "API & Auth",
      subtitle: "Routes · Controllers · Guards",
      roleSummary:
        "Ingress boundary enforcing authentication, request validation, and route dispatch.",
      folders: Array.from(buckets.api.folders).slice(0, 8),
      files: buckets.api.files,
      totalFiles: buckets.api.totalFiles,
    },
    {
      id: "services",
      code: "TIER 02B",
      title: "Core Services",
      subtitle: "Business Logic · Utils",
      roleSummary:
        "Domain orchestration, shared helpers, and core computational workflows.",
      folders: Array.from(buckets.services.folders).slice(0, 8),
      files: buckets.services.files,
      totalFiles: buckets.services.totalFiles,
    },
    {
      id: "data",
      code: "TIER 03",
      title: "Data & Infra",
      subtitle: "Models · DB · Docker",
      roleSummary:
        "Persistence schemas, database connectors, migrations, and runtime configuration.",
      folders: Array.from(buckets.data.folders).slice(0, 8),
      files: buckets.data.files,
      totalFiles: buckets.data.totalFiles,
    },
  ];

  const folderCounts: FolderSummary[] = Array.from(folderMap.entries())
    .map(([folder, info]) => {
      const dominantLayer = (
        Object.entries(info.layerVotes) as Array<[LayerId, number]>
      ).sort((a, b) => b[1] - a[1])[0][0];
      return {
        folder,
        layerId: dominantLayer,
        count: info.count,
        sampleFiles: info.sampleFiles,
      };
    })
    .sort((a, b) => b.count - a.count);

  return { layers, folderCounts, manifests, totalSourceFiles };
}

export type ParsedPackageJson = {
  name?: string;
  version?: string;
  scripts: Array<[string, string]>;
  dependencies: Array<[string, string]>;
  devDependencies: Array<[string, string]>;
};

export function tryParsePackageJson(content: string): ParsedPackageJson | null {
  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    const toPairs = (val: unknown): Array<[string, string]> =>
      val && typeof val === "object" && !Array.isArray(val)
        ? Object.entries(val as Record<string, unknown>).map(([k, v]) => [
            k,
            String(v),
          ])
        : [];

    return {
      name: typeof parsed.name === "string" ? parsed.name : undefined,
      version: typeof parsed.version === "string" ? parsed.version : undefined,
      scripts: toPairs(parsed.scripts),
      dependencies: toPairs(parsed.dependencies),
      devDependencies: toPairs(parsed.devDependencies),
    };
  } catch {
    return null;
  }
}

export const LAYER_STYLES: Record<
  LayerId,
  {
    border: string;
    activeRing: string;
    badge: string;
    barBg: string;
    iconText: string;
    strokeHex: string;
  }
> = {
  frontend: {
    border: "border-border hover:border-amber-400/60",
    activeRing: "border-amber-500/80 ring-1 ring-amber-400/25",
    badge:
      "bg-[#fef9c3]/70 text-[#854d0e] border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-200",
    barBg: "bg-amber-300 dark:bg-amber-300/75",
    iconText: "text-amber-700 dark:text-amber-300",
    strokeHex: "#eab308",
  },
  api: {
    border: "border-border hover:border-amber-500/60",
    activeRing: "border-amber-600 dark:border-amber-400 ring-1 ring-amber-500/25",
    badge:
      "bg-[#fef3c7] text-[#b45309] border-amber-500/35 dark:bg-[#292318] dark:text-[#fbbf24]",
    barBg: "bg-amber-500 dark:bg-amber-400",
    iconText: "text-amber-600 dark:text-amber-400",
    strokeHex: "#f59e0b",
  },
  services: {
    border: "border-border hover:border-orange-400/60",
    activeRing: "border-orange-500 dark:border-orange-400 ring-1 ring-orange-500/25",
    badge:
      "bg-[#ffedd5] text-[#c2410c] border-orange-400/35 dark:bg-orange-950/40 dark:text-orange-300",
    barBg: "bg-orange-400 dark:bg-orange-400/90",
    iconText: "text-orange-500 dark:text-orange-400",
    strokeHex: "#fb923c",
  },
  data: {
    border: "border-border hover:border-amber-700/50",
    activeRing: "border-amber-700 dark:border-amber-500 ring-1 ring-amber-600/25",
    badge:
      "bg-[#fde68a]/60 text-[#92400e] border-amber-600/35 dark:bg-amber-900/40 dark:text-amber-300",
    barBg: "bg-amber-700 dark:bg-amber-600",
    iconText: "text-amber-700 dark:text-amber-500",
    strokeHex: "#d97706",
  },
};
