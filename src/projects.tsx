import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Check,
  CircleCheck,
  Clock,
  Copy,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  HardDrive,
  History,
  Inbox,
  Info,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { Editor, saveBlob } from "./editor";
import { uid } from "./project";
import "./projects.css";

const DB_NAME = "aurora-projects-library-v1";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_VERSIONS = "versions";
const STORE_FOLDERS = "folders";
const INDEX_BY_PROJECT = "byProject";
const MAX_VERSIONS_PER_PROJECT = 25;

type StoredProject = {
  id: string;
  name: string;
  folderId: string | null;
  createdAt: number;
  updatedAt: number;
  trashedAt: number | null;
  latestVersionId: string;
  versionCount: number;
  pageCount: number;
  width: number;
  height: number;
  bytes: number;
  thumb: string;
};

type StoredVersion = {
  id: string;
  projectId: string;
  label: string;
  createdAt: number;
  bytes: number;
  pageCount: number;
  width: number;
  height: number;
  thumb: string;
  data: string;
};

type StoredFolder = {
  id: string;
  name: string;
  createdAt: number;
};

type StorageStats = {
  totalBytes: number;
  versionCount: number;
  trashBytes: number;
  browserUsage?: number;
  browserQuota?: number;
};

type FilterMode = string; // "all" | "unfiled" | "trash" | `folder:${id}`
type SortMode = "updated" | "name" | "size";
type SaveMode = "new" | "existing";

type PendingOpen = {
  project: StoredProject;
  version?: StoredVersion;
};

type BannerTone = "ok" | "warn" | "danger";

type BannerState = {
  tone: BannerTone;
  message: string;
  quota?: boolean;
};

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22
  );
}

function isIdbUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; message?: string };
  if (e.name === "SecurityError" || e.name === "InvalidStateError") return true;
  return (
    typeof e.message === "string" &&
    /indexeddb|not available|blocked|private/i.test(e.message)
  );
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function openLibraryDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("IndexedDB is unavailable in this browser context."),
    );
  }
  return new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_VERSIONS)) {
        const versions = db.createObjectStore(STORE_VERSIONS, {
          keyPath: "id",
        });
        versions.createIndex(INDEX_BY_PROJECT, "projectId", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Could not open local project library."));
    req.onblocked = () =>
      reject(
        new Error(
          "Local project database is blocked by another open tab. Close other tabs and retry.",
        ),
      );
  });
}

async function withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openLibraryDb();
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Local storage request failed."));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("Local storage transaction was aborted."));
    tx.onerror = () =>
      reject(tx.error ?? new Error("Local storage transaction failed."));
  });
}

async function dbLoadLibrary(): Promise<{
  projects: StoredProject[];
  folders: StoredFolder[];
}> {
  return withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_FOLDERS], "readonly");
    const projects = (await reqPromise(
      tx.objectStore(STORE_PROJECTS).getAll(),
    )) as StoredProject[];
    const folders = (await reqPromise(
      tx.objectStore(STORE_FOLDERS).getAll(),
    )) as StoredFolder[];
    await txDone(tx);
    projects.sort((a, b) => b.updatedAt - a.updatedAt);
    folders.sort((a, b) => a.name.localeCompare(b.name));
    return { projects, folders };
  });
}

async function dbCreateProject(params: {
  name: string;
  folderId: string | null;
  label: string;
  data: string;
  bytes: number;
  pageCount: number;
  width: number;
  height: number;
  thumb: string;
}): Promise<StoredProject> {
  const now = Date.now();
  const projectId = uid();
  const versionId = uid();
  const version: StoredVersion = {
    id: versionId,
    projectId,
    label: params.label.trim() || "Initial snapshot",
    createdAt: now,
    bytes: params.bytes,
    pageCount: params.pageCount,
    width: params.width,
    height: params.height,
    thumb: params.thumb,
    data: params.data,
  };
  const project: StoredProject = {
    id: projectId,
    name: params.name.trim() || "Untitled design",
    folderId: params.folderId,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    latestVersionId: versionId,
    versionCount: 1,
    pageCount: params.pageCount,
    width: params.width,
    height: params.height,
    bytes: params.bytes,
    thumb: params.thumb,
  };
  return withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_VERSIONS], "readwrite");
    tx.objectStore(STORE_VERSIONS).put(version);
    tx.objectStore(STORE_PROJECTS).put(project);
    await txDone(tx);
    return project;
  });
}

async function dbSaveNewVersion(params: {
  projectId: string;
  label: string;
  data: string;
  bytes: number;
  pageCount: number;
  width: number;
  height: number;
  thumb: string;
}): Promise<{ project: StoredProject; version: StoredVersion }> {
  return withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_VERSIONS], "readwrite");
    const projectStore = tx.objectStore(STORE_PROJECTS);
    const versionStore = tx.objectStore(STORE_VERSIONS);
    const existing = (await reqPromise(projectStore.get(params.projectId))) as
      StoredProject | undefined;
    if (!existing) {
      tx.abort();
      throw new Error("Target project no longer exists.");
    }
    if (existing.trashedAt !== null) {
      tx.abort();
      throw new Error(
        "Restore this project from Trash before saving a version.",
      );
    }
    const count = await reqPromise(
      versionStore.index(INDEX_BY_PROJECT).count(params.projectId),
    );
    if (count >= MAX_VERSIONS_PER_PROJECT) {
      tx.abort();
      throw new Error(
        `This project reached the ${MAX_VERSIONS_PER_PROJECT}-version limit. Delete an older version in Version History or save as a new project.`,
      );
    }
    const now = Date.now();
    const versionId = uid();
    const version: StoredVersion = {
      id: versionId,
      projectId: existing.id,
      label: params.label.trim() || `Version ${count + 1}`,
      createdAt: now,
      bytes: params.bytes,
      pageCount: params.pageCount,
      width: params.width,
      height: params.height,
      thumb: params.thumb,
      data: params.data,
    };
    const updated: StoredProject = {
      ...existing,
      updatedAt: now,
      latestVersionId: versionId,
      versionCount: count + 1,
      pageCount: params.pageCount,
      width: params.width,
      height: params.height,
      bytes: existing.bytes + params.bytes,
      thumb: params.thumb,
    };
    versionStore.put(version);
    projectStore.put(updated);
    await txDone(tx);
    return { project: updated, version };
  });
}

async function dbGetVersion(
  versionId: string,
): Promise<StoredVersion | undefined> {
  return withDb(async (db) => {
    const tx = db.transaction(STORE_VERSIONS, "readonly");
    const ver = (await reqPromise(
      tx.objectStore(STORE_VERSIONS).get(versionId),
    )) as StoredVersion | undefined;
    await txDone(tx);
    return ver;
  });
}

async function dbListVersions(projectId: string): Promise<StoredVersion[]> {
  return withDb(async (db) => {
    const tx = db.transaction(STORE_VERSIONS, "readonly");
    const list = (await reqPromise(
      tx.objectStore(STORE_VERSIONS).index(INDEX_BY_PROJECT).getAll(projectId),
    )) as StoredVersion[];
    await txDone(tx);
    list.sort((a, b) => b.createdAt - a.createdAt);
    return list;
  });
}

async function dbRenameProject(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await withDb(async (db) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    const store = tx.objectStore(STORE_PROJECTS);
    const project = (await reqPromise(store.get(id))) as
      StoredProject | undefined;
    if (!project) {
      tx.abort();
      throw new Error("Project not found.");
    }
    store.put({ ...project, name: trimmed, updatedAt: Date.now() });
    await txDone(tx);
  });
}

async function dbMoveProject(
  id: string,
  folderId: string | null,
): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    const store = tx.objectStore(STORE_PROJECTS);
    const project = (await reqPromise(store.get(id))) as
      StoredProject | undefined;
    if (!project) {
      tx.abort();
      throw new Error("Project not found.");
    }
    store.put({ ...project, folderId });
    await txDone(tx);
  });
}

async function dbSetProjectTrashed(
  id: string,
  trashed: boolean,
): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    const store = tx.objectStore(STORE_PROJECTS);
    const project = (await reqPromise(store.get(id))) as
      StoredProject | undefined;
    if (!project) {
      tx.abort();
      throw new Error("Project not found.");
    }
    store.put({ ...project, trashedAt: trashed ? Date.now() : null });
    await txDone(tx);
  });
}

async function dbDuplicateProject(sourceId: string): Promise<StoredProject> {
  return withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_VERSIONS], "readwrite");
    const projectStore = tx.objectStore(STORE_PROJECTS);
    const versionStore = tx.objectStore(STORE_VERSIONS);
    const source = (await reqPromise(projectStore.get(sourceId))) as
      StoredProject | undefined;
    if (!source) {
      tx.abort();
      throw new Error("Project not found.");
    }
    const latest = (await reqPromise(
      versionStore.get(source.latestVersionId),
    )) as StoredVersion | undefined;
    if (!latest) {
      tx.abort();
      throw new Error("Latest snapshot data is missing for this project.");
    }
    const now = Date.now();
    const newProjectId = uid();
    const newVersionId = uid();
    const copyVersion: StoredVersion = {
      id: newVersionId,
      projectId: newProjectId,
      label: `Duplicated from ${source.name}`,
      createdAt: now,
      bytes: latest.bytes,
      pageCount: latest.pageCount,
      width: latest.width,
      height: latest.height,
      thumb: latest.thumb,
      data: latest.data,
    };
    const copyProject: StoredProject = {
      id: newProjectId,
      name: `${source.name} (Copy)`,
      folderId: source.folderId,
      createdAt: now,
      updatedAt: now,
      trashedAt: null,
      latestVersionId: newVersionId,
      versionCount: 1,
      pageCount: latest.pageCount,
      width: latest.width,
      height: latest.height,
      bytes: latest.bytes,
      thumb: latest.thumb,
    };
    versionStore.put(copyVersion);
    projectStore.put(copyProject);
    await txDone(tx);
    return copyProject;
  });
}

async function dbDeleteVersion(
  projectId: string,
  versionId: string,
): Promise<{ project: StoredProject; versions: StoredVersion[] }> {
  return withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_VERSIONS], "readwrite");
    const projectStore = tx.objectStore(STORE_PROJECTS);
    const versionStore = tx.objectStore(STORE_VERSIONS);
    const project = (await reqPromise(projectStore.get(projectId))) as
      StoredProject | undefined;
    if (!project) {
      tx.abort();
      throw new Error("Project not found.");
    }
    const allVersions = (await reqPromise(
      versionStore.index(INDEX_BY_PROJECT).getAll(projectId),
    )) as StoredVersion[];
    if (allVersions.length <= 1) {
      tx.abort();
      throw new Error(
        "Cannot delete the only remaining version. Move the project to Trash instead.",
      );
    }
    const remaining = allVersions
      .filter((v) => v.id !== versionId)
      .sort((a, b) => b.createdAt - a.createdAt);
    if (remaining.length === allVersions.length) {
      tx.abort();
      throw new Error("Version not found.");
    }
    versionStore.delete(versionId);
    const totalBytes = remaining.reduce((sum, v) => sum + v.bytes, 0);
    const newest = remaining[0];
    const updated: StoredProject =
      project.latestVersionId === versionId
        ? {
            ...project,
            latestVersionId: newest.id,
            versionCount: remaining.length,
            pageCount: newest.pageCount,
            width: newest.width,
            height: newest.height,
            bytes: totalBytes,
            thumb: newest.thumb,
            updatedAt: newest.createdAt,
          }
        : {
            ...project,
            versionCount: remaining.length,
            bytes: totalBytes,
          };
    projectStore.put(updated);
    await txDone(tx);
    return { project: updated, versions: remaining };
  });
}

async function dbDeleteProjectForever(id: string): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_VERSIONS], "readwrite");
    const versionStore = tx.objectStore(STORE_VERSIONS);
    const keys = await reqPromise(
      versionStore.index(INDEX_BY_PROJECT).getAllKeys(id),
    );
    for (const key of keys) {
      versionStore.delete(key);
    }
    tx.objectStore(STORE_PROJECTS).delete(id);
    await txDone(tx);
  });
}

async function dbEmptyTrash(): Promise<number> {
  return withDb(async (db) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_VERSIONS], "readwrite");
    const projectStore = tx.objectStore(STORE_PROJECTS);
    const versionStore = tx.objectStore(STORE_VERSIONS);
    const projects = (await reqPromise(
      projectStore.getAll(),
    )) as StoredProject[];
    const trashed = projects.filter((p) => p.trashedAt !== null);
    for (const p of trashed) {
      const keys = await reqPromise(
        versionStore.index(INDEX_BY_PROJECT).getAllKeys(p.id),
      );
      for (const key of keys) {
        versionStore.delete(key);
      }
      projectStore.delete(p.id);
    }
    await txDone(tx);
    return trashed.length;
  });
}

async function dbCreateFolder(name: string): Promise<StoredFolder> {
  const folder: StoredFolder = {
    id: uid(),
    name: name.trim(),
    createdAt: Date.now(),
  };
  await withDb(async (db) => {
    const tx = db.transaction(STORE_FOLDERS, "readwrite");
    tx.objectStore(STORE_FOLDERS).put(folder);
    await txDone(tx);
  });
  return folder;
}

async function dbRenameFolder(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await withDb(async (db) => {
    const tx = db.transaction(STORE_FOLDERS, "readwrite");
    const store = tx.objectStore(STORE_FOLDERS);
    const existing = (await reqPromise(store.get(id))) as
      StoredFolder | undefined;
    if (!existing) {
      tx.abort();
      throw new Error("Folder not found.");
    }
    store.put({ ...existing, name: trimmed });
    await txDone(tx);
  });
}

async function dbDeleteFolder(id: string): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction([STORE_FOLDERS, STORE_PROJECTS], "readwrite");
    const projectStore = tx.objectStore(STORE_PROJECTS);
    const projects = (await reqPromise(
      projectStore.getAll(),
    )) as StoredProject[];
    for (const p of projects) {
      if (p.folderId === id) {
        projectStore.put({ ...p, folderId: null });
      }
    }
    tx.objectStore(STORE_FOLDERS).delete(id);
    await txDone(tx);
  });
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 120);
  return cleaned || "untitled-design";
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year:
      new Date(ts).getFullYear() === new Date().getFullYear()
        ? undefined
        : "numeric",
  });
}

function formatFullTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function makeThumbnail(ed: Editor): string {
  try {
    const scale = Math.max(
      0.01,
      Math.min(0.25, 280 / Math.max(1, ed.w), 180 / Math.max(1, ed.h)),
    );
    const canvas = ed.bitmap(scale);
    const webp = canvas.toDataURL("image/webp", 0.72);
    if (webp.startsWith("data:image/webp")) return webp;
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

function captureSnapshot(ed: Editor) {
  ed.capture(true);
  const data = ed.pack();
  const bytes = new Blob([data]).size;
  const thumb =
    (ed.suite.movie as import("./movie-types").Movie | undefined)?.assets.find(
      (a) => a.thumb,
    )?.thumb || makeThumbnail(ed);
  return {
    data,
    bytes,
    thumb,
    pageCount: ed.pages.length,
    width: ed.w,
    height: ed.h,
  };
}

export function Projects({
  ed,
  close,
}: {
  ed: Editor;
  close: () => void;
}): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const composerNameRef = useRef<HTMLInputElement>(null);
  const composerNoteRef = useRef<HTMLInputElement>(null);
  const dirtyCancelRef = useRef<HTMLButtonElement>(null);
  const bannerTimerRef = useRef<number>(0);
  const historyReqRef = useRef<number>(0);
  const pointerDownOnBackdropRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [idbUnavailable, setIdbUnavailable] = useState<string | null>(null);
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [folders, setFolders] = useState<StoredFolder[]>([]);
  const [quotaEstimate, setQuotaEstimate] = useState<{
    usage?: number;
    quota?: number;
  }>({});

  const [filter, setFilter] = useState<FilterMode>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("updated");

  const [banner, setBanner] = useState<BannerState | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  // Save snapshot composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<SaveMode>("new");
  const [draftName, setDraftName] = useState(ed.title || "Untitled design");
  const [draftFolderId, setDraftFolderId] = useState<string>("");
  const [draftTargetId, setDraftTargetId] = useState<string>("");
  const [draftNote, setDraftNote] = useState("");

  // Folder UI state
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [folderRenameDraft, setFolderRenameDraft] = useState("");
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<
    string | null
  >(null);

  // Project inline UI state
  const [renamingProjectId, setRenamingProjectId] = useState<string | null>(
    null,
  );
  const [projectRenameDraft, setProjectRenameDraft] = useState("");
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<
    string | null
  >(null);

  // Version history drawer state
  const [historyProjectId, setHistoryProjectId] = useState<string | null>(null);
  const [versions, setVersions] = useState<StoredVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [quickVerLabel, setQuickVerLabel] = useState("");
  const [confirmDeleteVersionId, setConfirmDeleteVersionId] = useState<
    string | null
  >(null);

  // Modal confirmation overlays
  const [pendingOpen, setPendingOpen] = useState<PendingOpen | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const showBanner = useCallback((next: BannerState, autoClearMs = 0) => {
    window.clearTimeout(bannerTimerRef.current);
    setBanner(next);
    setLiveStatus(next.message);
    if (autoClearMs > 0) {
      bannerTimerRef.current = window.setTimeout(() => {
        setBanner((cur) => (cur === next ? null : cur));
      }, autoClearMs);
    }
  }, []);

  const handleStorageError = useCallback(
    (err: unknown, fallback: string) => {
      if (isQuotaError(err)) {
        showBanner({
          tone: "danger",
          quota: true,
          message:
            "Browser storage is full. Empty Trash, remove older versions from Version History, or download .aurora backups to free space.",
        });
        return;
      }
      if (isIdbUnavailableError(err)) {
        const msg = errorMessage(
          err,
          "Local browser storage is unavailable in this session.",
        );
        setIdbUnavailable(msg);
        setLiveStatus(msg);
        return;
      }
      showBanner({ tone: "danger", message: errorMessage(err, fallback) });
    },
    [showBanner],
  );

  const refreshEstimate = useCallback(async () => {
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        setQuotaEstimate({ usage: est.usage, quota: est.quota });
      }
    } catch {
      // Storage estimate is optional.
    }
  }, []);

  const refreshLibrary = useCallback(async () => {
    const { projects: nextProjects, folders: nextFolders } =
      await dbLoadLibrary();
    setProjects(nextProjects);
    setFolders(nextFolders);
    setIdbUnavailable(null);
    void refreshEstimate();
  }, [refreshEstimate]);

  // Open <dialog> cleanly on mount & cleanup timers on unmount
  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) {
      el.showModal();
    }
    const focusTimer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(bannerTimerRef.current);
      if (el?.open) el.close();
    };
  }, []);

  // Initial load from IndexedDB
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { projects: nextProjects, folders: nextFolders } =
          await dbLoadLibrary();
        if (!active) return;
        setProjects(nextProjects);
        setFolders(nextFolders);
        setIdbUnavailable(null);
        await refreshEstimate();
      } catch (err) {
        if (!active) return;
        handleStorageError(err, "Could not load local projects.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [handleStorageError, refreshEstimate]);

  // Focus dirty confirm cancel button when opened
  useEffect(() => {
    if (pendingOpen) {
      dirtyCancelRef.current?.focus();
    }
  }, [pendingOpen]);

  // Focus appropriate input when save composer opens
  useEffect(() => {
    if (!composerOpen) return;
    if (saveMode === "new") {
      composerNameRef.current?.focus();
      composerNameRef.current?.select();
    } else {
      composerNoteRef.current?.focus();
    }
  }, [composerOpen, saveMode]);

  const folderMap = useMemo(() => {
    const map = new Map<string, StoredFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.trashedAt === null),
    [projects],
  );

  const trashedProjects = useMemo(
    () => projects.filter((p) => p.trashedAt !== null),
    [projects],
  );

  const counts = useMemo(() => {
    const byFolder = new Map<string, number>();
    let unfiled = 0;
    for (const p of activeProjects) {
      if (p.folderId && folderMap.has(p.folderId)) {
        byFolder.set(p.folderId, (byFolder.get(p.folderId) ?? 0) + 1);
      } else {
        unfiled++;
      }
    }
    return {
      all: activeProjects.length,
      unfiled,
      trash: trashedProjects.length,
      byFolder,
    };
  }, [activeProjects, trashedProjects, folderMap]);

  const stats: StorageStats = useMemo(() => {
    let totalBytes = 0;
    let versionCount = 0;
    let trashBytes = 0;
    for (const p of projects) {
      totalBytes += p.bytes;
      versionCount += p.versionCount;
      if (p.trashedAt !== null) trashBytes += p.bytes;
    }
    return {
      totalBytes,
      versionCount,
      trashBytes,
      browserUsage: quotaEstimate.usage,
      browserQuota: quotaEstimate.quota,
    };
  }, [projects, quotaEstimate]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list =
      filter === "trash"
        ? trashedProjects
        : filter === "unfiled"
          ? activeProjects.filter(
              (p) => !p.folderId || !folderMap.has(p.folderId),
            )
          : filter.startsWith("folder:")
            ? activeProjects.filter(
                (p) => p.folderId === filter.slice("folder:".length),
              )
            : activeProjects;

    if (q) {
      list = list.filter((p) => {
        const folderName = p.folderId
          ? (folderMap.get(p.folderId)?.name ?? "")
          : "";
        return (
          p.name.toLowerCase().includes(q) ||
          folderName.toLowerCase().includes(q)
        );
      });
    }

    const sorted = [...list];
    if (sort === "name") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === "size") {
      sorted.sort((a, b) => b.bytes - a.bytes || b.updatedAt - a.updatedAt);
    } else {
      sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return sorted;
  }, [activeProjects, trashedProjects, filter, folderMap, query, sort]);

  const historyProject = useMemo(
    () =>
      historyProjectId
        ? (projects.find((p) => p.id === historyProjectId) ?? null)
        : null,
    [historyProjectId, projects],
  );

  const activeFolderIdFromFilter = filter.startsWith("folder:")
    ? filter.slice("folder:".length)
    : "";

  const currentViewTitle = useMemo(() => {
    if (filter === "trash") return "Trash";
    if (filter === "unfiled") return "Unfiled";
    if (filter.startsWith("folder:")) {
      return folderMap.get(filter.slice("folder:".length))?.name ?? "Folder";
    }
    return "All projects";
  }, [filter, folderMap]);

  const openSaveComposer = useCallback(
    (mode: SaveMode = "new", targetProjectId?: string) => {
      if (ed.home || idbUnavailable) return;
      setSaveMode(
        mode === "existing" && activeProjects.length > 0 ? "existing" : "new",
      );
      setDraftName(ed.title.trim() || "Untitled design");
      setDraftFolderId(activeFolderIdFromFilter);
      setDraftTargetId(targetProjectId || activeProjects[0]?.id || "");
      setDraftNote("");
      setComposerOpen(true);
    },
    [
      ed.home,
      ed.title,
      idbUnavailable,
      activeProjects,
      activeFolderIdFromFilter,
    ],
  );

  const openHistoryDrawer = useCallback(
    async (projectId: string) => {
      const reqId = ++historyReqRef.current;
      setHistoryProjectId(projectId);
      setQuickVerLabel("");
      setConfirmDeleteVersionId(null);
      setVersionsLoading(true);
      try {
        const list = await dbListVersions(projectId);
        if (historyReqRef.current !== reqId) return;
        setVersions(list);
      } catch (err) {
        if (historyReqRef.current !== reqId) return;
        handleStorageError(err, "Could not load version history.");
        setVersions([]);
      } finally {
        if (historyReqRef.current === reqId) {
          setVersionsLoading(false);
        }
      }
    },
    [handleStorageError],
  );

  const performOpen = useCallback(
    async (project: StoredProject, explicitVersion?: StoredVersion) => {
      if (ed.busy) {
        showBanner({
          tone: "warn",
          message: "Aurora is busy right now. Try opening again in a moment.",
        });
        return;
      }
      setBusy(true);
      try {
        const version =
          explicitVersion ?? (await dbGetVersion(project.latestVersionId));
        if (!version) {
          showBanner({
            tone: "danger",
            message: "Snapshot data for this project could not be found.",
          });
          return;
        }
        const file = new File(
          [version.data],
          `${sanitizeFilename(project.name)}.aurora`,
          { type: "application/json" },
        );
        let opened = false;
        await ed.run(async () => {
          await ed.open(file);
          opened = true;
        });
        if (opened) {
          close();
        } else {
          showBanner({
            tone: "danger",
            message:
              "Could not open this snapshot. It may be corrupted or use unsupported features.",
          });
        }
      } catch (err) {
        handleStorageError(err, "Could not read this snapshot from storage.");
      } finally {
        setBusy(false);
      }
    },
    [ed, close, showBanner, handleStorageError],
  );

  const requestOpen = useCallback(
    (project: StoredProject, version?: StoredVersion) => {
      if (!ed.home && ed.dirty) {
        setPendingOpen({ project, version });
        return;
      }
      void performOpen(project, version);
    },
    [ed.home, ed.dirty, performOpen],
  );

  const handleSaveSnapshotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ed.home || busy) return;
    setBusy(true);
    try {
      const snap = captureSnapshot(ed);
      if (saveMode === "new") {
        const folderId =
          draftFolderId && folderMap.has(draftFolderId) ? draftFolderId : null;
        const created = await dbCreateProject({
          name: draftName.trim() || ed.title.trim() || "Untitled design",
          folderId,
          label: draftNote.trim() || "Initial snapshot",
          ...snap,
        });
        await refreshLibrary();
        setComposerOpen(false);
        setDraftNote("");
        if (filter === "trash") setFilter("all");
        showBanner(
          { tone: "ok", message: `Snapshot saved as "${created.name}".` },
          4500,
        );
      } else {
        if (!draftTargetId) {
          showBanner({
            tone: "warn",
            message: "Choose a target project to save a new version.",
          });
          return;
        }
        const { project: updated } = await dbSaveNewVersion({
          projectId: draftTargetId,
          label: draftNote.trim(),
          ...snap,
        });
        await refreshLibrary();
        if (historyProjectId === updated.id) {
          const list = await dbListVersions(updated.id);
          setVersions(list);
        }
        setComposerOpen(false);
        setDraftNote("");
        showBanner(
          {
            tone: "ok",
            message: `Saved new version (v${updated.versionCount}) to "${updated.name}".`,
          },
          4500,
        );
      }
    } catch (err) {
      handleStorageError(err, "Could not save snapshot.");
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!historyProject || historyProject.trashedAt !== null || ed.home || busy)
      return;
    setBusy(true);
    try {
      const snap = captureSnapshot(ed);
      const { project: updated } = await dbSaveNewVersion({
        projectId: historyProject.id,
        label: quickVerLabel.trim(),
        ...snap,
      });
      await refreshLibrary();
      const list = await dbListVersions(updated.id);
      setVersions(list);
      setQuickVerLabel("");
      showBanner(
        {
          tone: "ok",
          message: `Snapshot saved (v${updated.versionCount}) to "${updated.name}".`,
        },
        4500,
      );
    } catch (err) {
      handleStorageError(err, "Could not save new version.");
    } finally {
      setBusy(false);
    }
  };

  const handleBackupAndOpen = async () => {
    if (!pendingOpen || busy) return;
    setBusy(true);
    try {
      const snap = captureSnapshot(ed);
      await dbCreateProject({
        name: ed.title.trim() || "Untitled design",
        folderId: null,
        label: `Backup before opening "${pendingOpen.project.name}"`,
        ...snap,
      });
      await refreshLibrary();
      const target = pendingOpen;
      setPendingOpen(null);
      setBusy(false);
      await performOpen(target.project, target.version);
    } catch (err) {
      setBusy(false);
      handleStorageError(
        err,
        "Backup snapshot failed. Current design was kept open.",
      );
    }
  };

  const handleDownloadProject = async (
    project: StoredProject,
    explicitVersion?: StoredVersion,
  ) => {
    setBusy(true);
    try {
      const version =
        explicitVersion ?? (await dbGetVersion(project.latestVersionId));
      if (!version) {
        showBanner({
          tone: "danger",
          message: "Snapshot data is missing and cannot be downloaded.",
        });
        return;
      }
      const suffix = explicitVersion
        ? ` - ${sanitizeFilename(explicitVersion.label)}`
        : "";
      const filename = `${sanitizeFilename(project.name)}${suffix}.aurora`;
      saveBlob(
        new Blob([version.data], { type: "application/json" }),
        filename,
      );
      showBanner({ tone: "ok", message: `Downloaded "${filename}".` }, 3500);
    } catch (err) {
      handleStorageError(err, "Could not download snapshot.");
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicateProject = async (project: StoredProject) => {
    setBusy(true);
    try {
      const copy = await dbDuplicateProject(project.id);
      await refreshLibrary();
      showBanner(
        { tone: "ok", message: `Duplicated as "${copy.name}".` },
        3500,
      );
    } catch (err) {
      handleStorageError(err, "Could not duplicate project.");
    } finally {
      setBusy(false);
    }
  };

  const handleCommitRenameProject = async (id: string) => {
    const trimmed = projectRenameDraft.trim();
    setRenamingProjectId(null);
    if (!trimmed) return;
    setBusy(true);
    try {
      await dbRenameProject(id, trimmed);
      await refreshLibrary();
      showBanner({ tone: "ok", message: `Renamed to "${trimmed}".` }, 3000);
    } catch (err) {
      handleStorageError(err, "Could not rename project.");
    } finally {
      setBusy(false);
    }
  };

  const handleMoveProject = async (id: string, value: string) => {
    setBusy(true);
    try {
      await dbMoveProject(id, value || null);
      await refreshLibrary();
      const dest = value ? (folderMap.get(value)?.name ?? "folder") : "Unfiled";
      showBanner({ tone: "ok", message: `Moved to ${dest}.` }, 2500);
    } catch (err) {
      handleStorageError(err, "Could not move project.");
    } finally {
      setBusy(false);
    }
  };

  const handleTrashProject = async (project: StoredProject) => {
    setBusy(true);
    try {
      await dbSetProjectTrashed(project.id, true);
      if (historyProjectId === project.id) setHistoryProjectId(null);
      await refreshLibrary();
      showBanner(
        { tone: "ok", message: `Moved "${project.name}" to Trash.` },
        3500,
      );
    } catch (err) {
      handleStorageError(err, "Could not move project to Trash.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreProject = async (project: StoredProject) => {
    setBusy(true);
    try {
      await dbSetProjectTrashed(project.id, false);
      await refreshLibrary();
      showBanner({ tone: "ok", message: `Restored "${project.name}".` }, 3500);
    } catch (err) {
      handleStorageError(err, "Could not restore project.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProjectForever = async (project: StoredProject) => {
    setConfirmDeleteProjectId(null);
    setBusy(true);
    try {
      await dbDeleteProjectForever(project.id);
      if (historyProjectId === project.id) setHistoryProjectId(null);
      await refreshLibrary();
      showBanner(
        { tone: "ok", message: `Permanently deleted "${project.name}".` },
        3500,
      );
    } catch (err) {
      handleStorageError(err, "Could not delete project.");
    } finally {
      setBusy(false);
    }
  };

  const handleEmptyTrash = async () => {
    setConfirmEmptyTrash(false);
    setBusy(true);
    try {
      const removed = await dbEmptyTrash();
      if (historyProject && historyProject.trashedAt !== null) {
        setHistoryProjectId(null);
      }
      await refreshLibrary();
      showBanner(
        {
          tone: "ok",
          message:
            removed === 1
              ? "Emptied Trash (1 project removed)."
              : `Emptied Trash (${removed} projects removed).`,
        },
        4000,
      );
    } catch (err) {
      handleStorageError(err, "Could not empty Trash.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVersion = async (projectId: string, versionId: string) => {
    setConfirmDeleteVersionId(null);
    setBusy(true);
    try {
      const { versions: nextVersions } = await dbDeleteVersion(
        projectId,
        versionId,
      );
      setVersions(nextVersions);
      await refreshLibrary();
      showBanner({ tone: "ok", message: "Version deleted." }, 3000);
    } catch (err) {
      handleStorageError(err, "Could not delete version.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setAddingFolder(false);
      return;
    }
    setBusy(true);
    try {
      const created = await dbCreateFolder(trimmed);
      setNewFolderName("");
      setAddingFolder(false);
      await refreshLibrary();
      setFilter(`folder:${created.id}`);
      showBanner(
        { tone: "ok", message: `Created folder "${created.name}".` },
        3000,
      );
    } catch (err) {
      handleStorageError(err, "Could not create folder.");
    } finally {
      setBusy(false);
    }
  };

  const handleRenameFolder = async (id: string) => {
    const trimmed = folderRenameDraft.trim();
    setRenamingFolderId(null);
    if (!trimmed) return;
    setBusy(true);
    try {
      await dbRenameFolder(id, trimmed);
      await refreshLibrary();
      showBanner(
        { tone: "ok", message: `Folder renamed to "${trimmed}".` },
        3000,
      );
    } catch (err) {
      handleStorageError(err, "Could not rename folder.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFolder = async (id: string) => {
    setConfirmDeleteFolderId(null);
    setBusy(true);
    try {
      await dbDeleteFolder(id);
      if (filter === `folder:${id}`) setFilter("all");
      await refreshLibrary();
      showBanner(
        {
          tone: "ok",
          message: "Folder deleted. Its projects were moved to Unfiled.",
        },
        4000,
      );
    } catch (err) {
      handleStorageError(err, "Could not delete folder.");
    } finally {
      setBusy(false);
    }
  };

  // Priority-ordered Escape handling via <dialog onCancel>
  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    if (pendingOpen) {
      setPendingOpen(null);
      return;
    }
    if (confirmEmptyTrash) {
      setConfirmEmptyTrash(false);
      return;
    }
    if (confirmDeleteVersionId) {
      setConfirmDeleteVersionId(null);
      return;
    }
    if (confirmDeleteProjectId) {
      setConfirmDeleteProjectId(null);
      return;
    }
    if (confirmDeleteFolderId) {
      setConfirmDeleteFolderId(null);
      return;
    }
    if (renamingProjectId) {
      setRenamingProjectId(null);
      return;
    }
    if (renamingFolderId) {
      setRenamingFolderId(null);
      return;
    }
    if (addingFolder) {
      setAddingFolder(false);
      setNewFolderName("");
      return;
    }
    if (composerOpen) {
      setComposerOpen(false);
      return;
    }
    if (historyProjectId) {
      setHistoryProjectId(null);
      return;
    }
    close();
  };

  const retryLoad = async () => {
    setLoading(true);
    setIdbUnavailable(null);
    try {
      await refreshLibrary();
    } catch (err) {
      handleStorageError(err, "Could not access local project storage.");
    } finally {
      setLoading(false);
    }
  };

  const targetProjectForSave = useMemo(
    () => activeProjects.find((p) => p.id === draftTargetId) ?? null,
    [activeProjects, draftTargetId],
  );

  const storagePercent =
    stats.browserQuota && stats.browserQuota > 0 && stats.browserUsage != null
      ? Math.min(100, (stats.browserUsage / stats.browserQuota) * 100)
      : null;

  return (
    <dialog
      ref={dialogRef}
      className="proj-dialog"
      aria-label="Local projects library"
      onCancel={handleDialogCancel}
      onPointerDown={(e) => {
        pointerDownOnBackdropRef.current = e.target === dialogRef.current;
      }}
      onClick={(e) => {
        if (
          e.target === dialogRef.current &&
          pointerDownOnBackdropRef.current
        ) {
          close();
        }
        pointerDownOnBackdropRef.current = false;
      }}
    >
      <div className="proj-shell">
        <div className="proj-sr-only" role="status" aria-live="polite">
          {liveStatus}
        </div>

        {/* Top Bar */}
        <div className="proj-topbar">
          <div className="proj-title-group">
            <div className="proj-title-icon" aria-hidden="true">
              <Layers size={18} />
            </div>
            <div className="proj-title-text">
              <h2 className="proj-heading">Local Projects</h2>
              <p className="proj-subtitle">
                Manual snapshots &amp; version history stored locally in this
                browser
              </p>
            </div>
          </div>

          <div className="proj-topbar-actions">
            <button
              type="button"
              className="proj-btn-primary"
              disabled={ed.home || !!idbUnavailable || busy}
              title={
                ed.home
                  ? "Open or create a design to save a snapshot"
                  : "Save a manual snapshot of the current design"
              }
              onClick={() => openSaveComposer("new")}
            >
              <Save size={15} />
              <span className="proj-topbar-save-label">Save snapshot</span>
            </button>
            <button
              type="button"
              className="proj-btn-icon"
              aria-label="Close local projects"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Split Body */}
        <div className="proj-body">
          {/* Sidebar */}
          <div
            className="proj-sidebar"
            role="navigation"
            aria-label="Project folders and filters"
          >
            <div className="proj-nav">
              <button
                type="button"
                className={`proj-nav-item ${filter === "all" ? "proj-active" : ""}`}
                aria-current={filter === "all" ? "true" : undefined}
                onClick={() => setFilter("all")}
              >
                <Layers size={15} />
                <span className="proj-nav-label">All projects</span>
                <span className="proj-nav-count">{counts.all}</span>
              </button>

              <button
                type="button"
                className={`proj-nav-item ${filter === "unfiled" ? "proj-active" : ""}`}
                aria-current={filter === "unfiled" ? "true" : undefined}
                onClick={() => setFilter("unfiled")}
              >
                <Inbox size={15} />
                <span className="proj-nav-label">Unfiled</span>
                <span className="proj-nav-count">{counts.unfiled}</span>
              </button>

              <div className="proj-folder-header">
                <span className="proj-folder-heading">Folders</span>
                <button
                  type="button"
                  className="proj-btn-icon-sm"
                  aria-label="Create new folder"
                  title="New folder"
                  disabled={!!idbUnavailable || busy}
                  onClick={() => {
                    setAddingFolder(true);
                    setNewFolderName("");
                  }}
                >
                  <FolderPlus size={14} />
                </button>
              </div>

              {addingFolder && (
                <form
                  className="proj-folder-edit"
                  onSubmit={handleCreateFolder}
                >
                  <input
                    autoFocus
                    type="text"
                    placeholder="Folder name"
                    aria-label="New folder name"
                    maxLength={60}
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        setAddingFolder(false);
                        setNewFolderName("");
                      }
                    }}
                  />
                  <button
                    type="submit"
                    className="proj-btn-icon-sm"
                    aria-label="Save folder"
                    disabled={!newFolderName.trim() || busy}
                  >
                    <Check size={14} />
                  </button>
                </form>
              )}

              {folders.map((folder) => {
                const isSelected = filter === `folder:${folder.id}`;
                const folderCount = counts.byFolder.get(folder.id) ?? 0;

                if (renamingFolderId === folder.id) {
                  return (
                    <form
                      key={folder.id}
                      className="proj-folder-edit"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRenameFolder(folder.id);
                      }}
                    >
                      <input
                        autoFocus
                        type="text"
                        aria-label="Rename folder"
                        maxLength={60}
                        value={folderRenameDraft}
                        onChange={(e) => setFolderRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            e.stopPropagation();
                            setRenamingFolderId(null);
                          }
                        }}
                      />
                      <button
                        type="submit"
                        className="proj-btn-icon-sm"
                        aria-label="Confirm folder rename"
                      >
                        <Check size={14} />
                      </button>
                    </form>
                  );
                }

                return (
                  <div key={folder.id}>
                    <div className="proj-folder-row">
                      <button
                        type="button"
                        className={`proj-nav-item ${isSelected ? "proj-active" : ""}`}
                        aria-current={isSelected ? "true" : undefined}
                        onClick={() => setFilter(`folder:${folder.id}`)}
                      >
                        {isSelected ? (
                          <FolderOpen size={15} />
                        ) : (
                          <Folder size={15} />
                        )}
                        <span className="proj-nav-label">{folder.name}</span>
                        <span className="proj-nav-count">{folderCount}</span>
                      </button>
                      <div className="proj-folder-actions">
                        <button
                          type="button"
                          className="proj-btn-icon-sm"
                          aria-label={`Rename folder ${folder.name}`}
                          title="Rename folder"
                          onClick={() => {
                            setConfirmDeleteFolderId(null);
                            setRenamingFolderId(folder.id);
                            setFolderRenameDraft(folder.name);
                          }}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          className="proj-btn-icon-sm proj-btn-icon-danger"
                          aria-label={`Delete folder ${folder.name}`}
                          title="Delete folder (keeps projects in Unfiled)"
                          onClick={() =>
                            setConfirmDeleteFolderId((cur) =>
                              cur === folder.id ? null : folder.id,
                            )
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {confirmDeleteFolderId === folder.id && (
                      <div
                        className="proj-folder-confirm"
                        role="alertdialog"
                        aria-label={`Delete folder ${folder.name}`}
                      >
                        <span>
                          Delete folder “{folder.name}”? Projects inside move to
                          Unfiled.
                        </span>
                        <div className="proj-folder-confirm-actions">
                          <button
                            type="button"
                            className="proj-btn-sm proj-btn-outline"
                            onClick={() => setConfirmDeleteFolderId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="proj-btn-sm proj-btn-danger"
                            disabled={busy}
                            onClick={() => void handleDeleteFolder(folder.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {!folders.length && !addingFolder && (
                <div className="proj-folder-empty">No folders yet</div>
              )}

              <div className="proj-nav-divider" />

              <button
                type="button"
                className={`proj-nav-item ${filter === "trash" ? "proj-active" : ""}`}
                aria-current={filter === "trash" ? "true" : undefined}
                onClick={() => setFilter("trash")}
              >
                <Trash2 size={15} />
                <span className="proj-nav-label">Trash</span>
                <span className="proj-nav-count">{counts.trash}</span>
              </button>
            </div>

            {/* Storage Meter */}
            <div className="proj-storage">
              <div className="proj-storage-head">
                <HardDrive size={13} />
                <span>Browser storage</span>
                <span className="proj-storage-size">
                  {formatBytes(stats.totalBytes)}
                </span>
              </div>
              {storagePercent !== null && (
                <div
                  className="proj-storage-bar"
                  role="progressbar"
                  aria-label="Browser storage usage"
                  aria-valuenow={Math.round(storagePercent)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`proj-storage-fill ${
                      storagePercent >= 90
                        ? "proj-danger"
                        : storagePercent >= 70
                          ? "proj-warn"
                          : ""
                    }`}
                    style={{
                      width: `${Math.max(storagePercent > 0 ? 3 : 0, storagePercent)}%`,
                    }}
                  />
                </div>
              )}
              <div className="proj-storage-meta">
                {stats.versionCount}{" "}
                {stats.versionCount === 1 ? "snapshot" : "snapshots"}
                {stats.trashBytes > 0
                  ? ` · ${formatBytes(stats.trashBytes)} in Trash`
                  : ""}
                {storagePercent !== null
                  ? ` · ${storagePercent.toFixed(storagePercent < 1 ? 2 : 0)}% of browser quota`
                  : ""}
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="proj-content">
            {/* Search & Sort Toolbar */}
            <div className="proj-toolbar">
              <div className="proj-search">
                <Search size={14} />
                <input
                  ref={searchRef}
                  type="text"
                  placeholder="Search projects or folders..."
                  aria-label="Search local projects"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="proj-btn-icon-sm"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      searchRef.current?.focus();
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="proj-sort-wrap">
                <ArrowUpDown size={13} aria-hidden="true" />
                <select
                  aria-label="Sort projects"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortMode)}
                >
                  <option value="updated">Last updated</option>
                  <option value="name">Name A–Z</option>
                  <option value="size">Size</option>
                </select>
              </div>
            </div>

            {/* Banners */}
            {(ed.home || idbUnavailable || banner) && (
              <div className="proj-banners">
                {idbUnavailable && (
                  <div className="proj-banner proj-banner-danger" role="alert">
                    <TriangleAlert size={16} />
                    <div className="proj-banner-body">
                      <div className="proj-banner-title">
                        Local browser storage unavailable
                      </div>
                      <div>{idbUnavailable}</div>
                      <div className="proj-banner-actions">
                        <button
                          type="button"
                          className="proj-btn-sm proj-btn-outline"
                          onClick={() => void retryLoad()}
                        >
                          Retry
                        </button>
                        {!ed.home && (
                          <button
                            type="button"
                            className="proj-btn-sm proj-btn-outline"
                            onClick={() => ed.save()}
                          >
                            <Download size={13} />
                            Download .aurora backup
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {banner && (
                  <div
                    className={`proj-banner ${
                      banner.tone === "ok"
                        ? "proj-banner-ok"
                        : banner.tone === "warn"
                          ? "proj-banner-warn"
                          : "proj-banner-danger"
                    }`}
                    role={banner.tone === "danger" ? "alert" : "status"}
                  >
                    {banner.tone === "ok" ? (
                      <CircleCheck size={16} />
                    ) : (
                      <TriangleAlert size={16} />
                    )}
                    <div className="proj-banner-body">
                      {banner.quota && (
                        <div className="proj-banner-title">
                          Browser storage quota exceeded
                        </div>
                      )}
                      <div>{banner.message}</div>
                      {banner.quota && (
                        <div className="proj-banner-actions">
                          {counts.trash > 0 && (
                            <button
                              type="button"
                              className="proj-btn-sm proj-btn-outline"
                              onClick={() => setFilter("trash")}
                            >
                              Open Trash ({counts.trash})
                            </button>
                          )}
                          {!ed.home && (
                            <button
                              type="button"
                              className="proj-btn-sm proj-btn-outline"
                              onClick={() => ed.save()}
                            >
                              <Download size={13} />
                              Download .aurora backup
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="proj-btn-icon-sm"
                      aria-label="Dismiss message"
                      onClick={() => setBanner(null)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                {ed.home && !idbUnavailable && (
                  <div className="proj-banner proj-banner-info">
                    <Info size={16} />
                    <div className="proj-banner-body">
                      Open or create a design to save a snapshot. You can still
                      browse, manage, download, or open saved projects below.
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Save Snapshot Composer */}
            {composerOpen && !ed.home && (
              <form
                className="proj-composer"
                onSubmit={handleSaveSnapshotSubmit}
              >
                <div className="proj-composer-head">
                  <div className="proj-composer-title">
                    <Save size={15} />
                    Save manual snapshot
                  </div>
                  <button
                    type="button"
                    className="proj-btn-icon-sm"
                    aria-label="Cancel saving snapshot"
                    onClick={() => setComposerOpen(false)}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div
                  className="proj-mode-tabs"
                  role="tablist"
                  aria-label="Snapshot destination"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={saveMode === "new"}
                    className={`proj-mode-tab ${saveMode === "new" ? "proj-active" : ""}`}
                    onClick={() => setSaveMode("new")}
                  >
                    New project
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={saveMode === "existing"}
                    className={`proj-mode-tab ${saveMode === "existing" ? "proj-active" : ""}`}
                    disabled={!activeProjects.length}
                    onClick={() => {
                      if (!draftTargetId && activeProjects[0]) {
                        setDraftTargetId(activeProjects[0].id);
                      }
                      setSaveMode("existing");
                    }}
                  >
                    New version on existing
                  </button>
                </div>

                {saveMode === "new" ? (
                  <div className="proj-composer-grid">
                    <div className="proj-field">
                      <label htmlFor="proj-draft-name">Project name</label>
                      <input
                        id="proj-draft-name"
                        ref={composerNameRef}
                        type="text"
                        maxLength={120}
                        placeholder="Untitled design"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                      />
                    </div>
                    <div className="proj-field">
                      <label htmlFor="proj-draft-folder">Folder</label>
                      <select
                        id="proj-draft-folder"
                        value={draftFolderId}
                        onChange={(e) => setDraftFolderId(e.target.value)}
                      >
                        <option value="">Unfiled</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="proj-field">
                      <label htmlFor="proj-draft-note">
                        Snapshot note (optional)
                      </label>
                      <input
                        id="proj-draft-note"
                        type="text"
                        maxLength={100}
                        placeholder="Initial snapshot"
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="proj-composer-grid proj-composer-grid-2">
                    <div className="proj-field">
                      <label htmlFor="proj-draft-target">Target project</label>
                      <select
                        id="proj-draft-target"
                        value={draftTargetId}
                        onChange={(e) => setDraftTargetId(e.target.value)}
                      >
                        {activeProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.versionCount}/
                            {MAX_VERSIONS_PER_PROJECT})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="proj-field">
                      <label htmlFor="proj-draft-note-ver">
                        Version label (optional)
                      </label>
                      <input
                        id="proj-draft-note-ver"
                        ref={composerNoteRef}
                        type="text"
                        maxLength={100}
                        placeholder="e.g. Before layout tweak"
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {saveMode === "existing" &&
                  targetProjectForSave &&
                  targetProjectForSave.versionCount >=
                    MAX_VERSIONS_PER_PROJECT && (
                    <div className="proj-drawer-limit">
                      This project has {MAX_VERSIONS_PER_PROJECT} versions (the
                      limit). Open Version History to delete an older version,
                      or save as a new project instead.
                    </div>
                  )}

                <div className="proj-composer-foot">
                  <span className="proj-composer-meta">
                    Current canvas: {ed.pages.length}{" "}
                    {ed.pages.length === 1 ? "page" : "pages"} · {ed.w}×{ed.h}{" "}
                    px
                    {ed.dirty ? " · Unsaved edits included" : ""}
                  </span>
                  <div className="proj-composer-actions">
                    <button
                      type="button"
                      className="proj-btn-outline"
                      onClick={() => setComposerOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="proj-btn-primary"
                      disabled={
                        busy ||
                        (saveMode === "existing" &&
                          (!targetProjectForSave ||
                            targetProjectForSave.versionCount >=
                              MAX_VERSIONS_PER_PROJECT))
                      }
                    >
                      <Save size={14} />
                      {saveMode === "new" ? "Save project" : "Append version"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Trash Action Bar */}
            {filter === "trash" && trashedProjects.length > 0 && (
              <div className="proj-trash-bar">
                <span className="proj-trash-note">
                  Items in Trash stay stored locally until deleted forever.
                </span>
                <button
                  type="button"
                  className="proj-btn-sm proj-btn-danger"
                  disabled={busy}
                  onClick={() => setConfirmEmptyTrash(true)}
                >
                  <Trash2 size={13} />
                  Empty Trash ({trashedProjects.length})
                </button>
              </div>
            )}

            {/* Scrollable Project List */}
            <div className="proj-scroll">
              {loading ? (
                <div className="proj-empty">
                  <p>Loading local projects…</p>
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="proj-empty">
                  <div className="proj-empty-icon" aria-hidden="true">
                    {filter === "trash" ? (
                      <Trash2 size={22} />
                    ) : query.trim() ? (
                      <Search size={22} />
                    ) : (
                      <Layers size={22} />
                    )}
                  </div>
                  <h3>
                    {query.trim()
                      ? "No matching projects"
                      : filter === "trash"
                        ? "Trash is empty"
                        : filter === "unfiled"
                          ? "No unfiled projects"
                          : filter.startsWith("folder:")
                            ? "This folder is empty"
                            : "No saved projects yet"}
                  </h3>
                  <p>
                    {query.trim()
                      ? `Nothing matched “${query.trim()}”. Try another search term or clear your filter.`
                      : filter === "trash"
                        ? "Projects you move to Trash will appear here so you can restore them anytime."
                        : "Save manual snapshots of your designs with full version history, stored privately in this browser."}
                  </p>
                  {!query.trim() &&
                    filter !== "trash" &&
                    !ed.home &&
                    !idbUnavailable && (
                      <button
                        type="button"
                        className="proj-btn-primary"
                        onClick={() => openSaveComposer("new")}
                      >
                        <Plus size={15} />
                        Save first snapshot
                      </button>
                    )}
                  {query.trim() && (
                    <button
                      type="button"
                      className="proj-btn-outline"
                      onClick={() => setQuery("")}
                    >
                      Clear search
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="proj-view-heading">
                    <h3 className="proj-view-title">{currentViewTitle}</h3>
                    <span className="proj-view-count">
                      {filteredProjects.length}{" "}
                      {filteredProjects.length === 1 ? "project" : "projects"}
                    </span>
                  </div>

                  <div
                    className="proj-grid"
                    role="list"
                    aria-label={currentViewTitle}
                  >
                    {filteredProjects.map((project) => {
                      const isTrashed = project.trashedAt !== null;
                      const isHistoryOpen = historyProjectId === project.id;
                      const folderName = project.folderId
                        ? (folderMap.get(project.folderId)?.name ?? null)
                        : null;

                      return (
                        <div
                          key={project.id}
                          role="listitem"
                          className={`proj-card ${isHistoryOpen ? "proj-selected" : ""}`}
                        >
                          <div className="proj-card-thumb">
                            <button
                              type="button"
                              className="proj-card-thumb-btn"
                              aria-label={`Open ${project.name}`}
                              onClick={() => requestOpen(project)}
                            >
                              {project.thumb ? (
                                <img src={project.thumb} alt={project.name} />
                              ) : (
                                <div className="proj-thumb-placeholder">
                                  <Layers size={22} />
                                  <span>No preview</span>
                                </div>
                              )}
                            </button>
                            <div className="proj-card-badges">
                              <button
                                type="button"
                                className="proj-badge-btn"
                                aria-label={`View ${project.versionCount} ${project.versionCount === 1 ? "version" : "versions"} of ${project.name}`}
                                title="Open version history"
                                onClick={() =>
                                  void openHistoryDrawer(project.id)
                                }
                              >
                                <GitBranch size={11} />v{project.versionCount}
                              </button>
                            </div>
                          </div>

                          <div className="proj-card-body">
                            {renamingProjectId === project.id ? (
                              <form
                                className="proj-card-rename"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void handleCommitRenameProject(project.id);
                                }}
                              >
                                <input
                                  autoFocus
                                  type="text"
                                  aria-label="Rename project"
                                  maxLength={120}
                                  value={projectRenameDraft}
                                  onChange={(e) =>
                                    setProjectRenameDraft(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setRenamingProjectId(null);
                                    }
                                  }}
                                />
                                <button
                                  type="submit"
                                  className="proj-btn-icon-sm"
                                  aria-label="Save project name"
                                >
                                  <Check size={14} />
                                </button>
                              </form>
                            ) : (
                              <h3
                                className="proj-card-name"
                                title={project.name}
                              >
                                {project.name}
                              </h3>
                            )}

                            <div className="proj-card-meta">
                              <span>
                                {project.pageCount}{" "}
                                {project.pageCount === 1 ? "page" : "pages"} ·{" "}
                                {project.width}×{project.height}
                              </span>
                              <span
                                title={
                                  project.versionCount > 1
                                    ? `Total across ${project.versionCount} versions`
                                    : "Snapshot size"
                                }
                              >
                                {formatBytes(project.bytes)}
                              </span>
                            </div>

                            <div className="proj-card-meta">
                              <span
                                title={formatFullTime(
                                  isTrashed
                                    ? project.trashedAt!
                                    : project.updatedAt,
                                )}
                              >
                                <Clock size={11} className="proj-meta-clock" />
                                {isTrashed
                                  ? `Trashed ${formatRelativeTime(project.trashedAt!)}`
                                  : formatRelativeTime(project.updatedAt)}
                              </span>
                            </div>

                            <div className="proj-card-folder-row">
                              {isTrashed ? (
                                folderName && (
                                  <span className="proj-folder-pill">
                                    <Folder size={11} />
                                    {folderName}
                                  </span>
                                )
                              ) : (
                                <select
                                  className="proj-folder-select"
                                  aria-label={`Move ${project.name} to folder`}
                                  value={
                                    project.folderId &&
                                    folderMap.has(project.folderId)
                                      ? project.folderId
                                      : ""
                                  }
                                  onChange={(e) =>
                                    void handleMoveProject(
                                      project.id,
                                      e.target.value,
                                    )
                                  }
                                >
                                  <option value="">Unfiled</option>
                                  {folders.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>

                          {/* Card Footer Actions */}
                          {isTrashed ? (
                            confirmDeleteProjectId === project.id ? (
                              <div
                                className="proj-card-confirm"
                                role="alertdialog"
                                aria-label={`Delete ${project.name} permanently`}
                              >
                                <span>
                                  Delete forever ({project.versionCount}{" "}
                                  {project.versionCount === 1
                                    ? "version"
                                    : "versions"}
                                  , {formatBytes(project.bytes)})?
                                </span>
                                <div className="proj-card-confirm-btns">
                                  <button
                                    type="button"
                                    className="proj-btn-sm proj-btn-outline"
                                    onClick={() =>
                                      setConfirmDeleteProjectId(null)
                                    }
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    className="proj-btn-sm proj-btn-danger-solid"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleDeleteProjectForever(project)
                                    }
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="proj-card-actions">
                                <div className="proj-card-primary-row">
                                  <button
                                    type="button"
                                    className="proj-open-btn proj-btn-outline"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleRestoreProject(project)
                                    }
                                  >
                                    <RotateCcw size={13} />
                                    Restore
                                  </button>
                                </div>
                                <div className="proj-card-icon-row">
                                  <button
                                    type="button"
                                    className="proj-btn-icon-sm"
                                    aria-label={`Version history for ${project.name}`}
                                    title="Version history"
                                    onClick={() =>
                                      void openHistoryDrawer(project.id)
                                    }
                                  >
                                    <History size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="proj-btn-icon-sm"
                                    aria-label={`Download ${project.name}`}
                                    title="Download .aurora"
                                    onClick={() =>
                                      void handleDownloadProject(project)
                                    }
                                  >
                                    <Download size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="proj-btn-icon-sm proj-btn-icon-danger"
                                    aria-label={`Delete ${project.name} forever`}
                                    title="Delete forever"
                                    onClick={() =>
                                      setConfirmDeleteProjectId(project.id)
                                    }
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            )
                          ) : (
                            <div className="proj-card-actions">
                              <div className="proj-card-primary-row">
                                <button
                                  type="button"
                                  className="proj-open-btn proj-btn-outline"
                                  disabled={busy}
                                  onClick={() => requestOpen(project)}
                                >
                                  Open
                                </button>
                                {!ed.home && (
                                  <button
                                    type="button"
                                    className="proj-btn-sm proj-btn-outline"
                                    aria-label={`Save current design as new version of ${project.name}`}
                                    title="Save current design as new version"
                                    disabled={busy}
                                    onClick={() =>
                                      openSaveComposer("existing", project.id)
                                    }
                                  >
                                    <Save size={12} />
                                    New ver
                                  </button>
                                )}
                              </div>
                              <div className="proj-card-icon-row">
                                <button
                                  type="button"
                                  className="proj-btn-icon-sm"
                                  aria-label={`Version history for ${project.name}`}
                                  title="Version history"
                                  onClick={() =>
                                    void openHistoryDrawer(project.id)
                                  }
                                >
                                  <History size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="proj-btn-icon-sm"
                                  aria-label={`Rename ${project.name}`}
                                  title="Rename"
                                  onClick={() => {
                                    setRenamingProjectId(project.id);
                                    setProjectRenameDraft(project.name);
                                  }}
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="proj-btn-icon-sm"
                                  aria-label={`Duplicate ${project.name}`}
                                  title="Duplicate project"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleDuplicateProject(project)
                                  }
                                >
                                  <Copy size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="proj-btn-icon-sm"
                                  aria-label={`Download ${project.name}`}
                                  title="Download .aurora"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleDownloadProject(project)
                                  }
                                >
                                  <Download size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="proj-btn-icon-sm proj-btn-icon-danger"
                                  aria-label={`Move ${project.name} to Trash`}
                                  title="Move to Trash"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleTrashProject(project)
                                  }
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Version History Drawer */}
          {historyProject && (
            <div
              className="proj-drawer-scrim"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setHistoryProjectId(null);
                  setConfirmDeleteVersionId(null);
                }
              }}
            >
              <div
                className="proj-drawer"
                role="region"
                aria-label={`Version history for ${historyProject.name}`}
              >
                <div className="proj-drawer-head">
                  <div className="proj-drawer-title-group">
                    <span className="proj-drawer-kicker">Version history</span>
                    <h3
                      className="proj-drawer-title"
                      title={historyProject.name}
                    >
                      {historyProject.name}
                    </h3>
                    <span className="proj-drawer-sub">
                      {versions.length}/{MAX_VERSIONS_PER_PROJECT} snapshots ·{" "}
                      {formatBytes(historyProject.bytes)} total
                    </span>
                  </div>
                  <button
                    type="button"
                    className="proj-btn-icon"
                    aria-label="Close version history"
                    onClick={() => {
                      setHistoryProjectId(null);
                      setConfirmDeleteVersionId(null);
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {!ed.home && historyProject.trashedAt === null && (
                  <form
                    className="proj-drawer-quick-save"
                    onSubmit={handleQuickSaveVersion}
                  >
                    {versions.length >= MAX_VERSIONS_PER_PROJECT ? (
                      <div className="proj-drawer-limit">
                        Version limit reached ({MAX_VERSIONS_PER_PROJECT}).
                        Delete an older version below to append a new snapshot.
                      </div>
                    ) : (
                      <div className="proj-drawer-quick-row">
                        <input
                          type="text"
                          placeholder="Version note (optional)"
                          aria-label="New version note"
                          maxLength={100}
                          value={quickVerLabel}
                          onChange={(e) => setQuickVerLabel(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="proj-btn-primary proj-btn-sm"
                          disabled={busy}
                        >
                          <Save size={13} />
                          Save new
                        </button>
                      </div>
                    )}
                  </form>
                )}

                <div className="proj-drawer-list">
                  {versionsLoading ? (
                    <p className="proj-drawer-loading">Loading snapshots…</p>
                  ) : (
                    versions.map((ver, idx) => {
                      const isLatest =
                        ver.id === historyProject.latestVersionId || idx === 0;
                      const isOnlyVersion = versions.length <= 1;

                      return (
                        <div
                          key={ver.id}
                          className={`proj-ver-card ${isLatest ? "proj-ver-latest" : ""}`}
                        >
                          <div className="proj-ver-top">
                            <div className="proj-ver-thumb">
                              {ver.thumb ? (
                                <img src={ver.thumb} alt={ver.label} />
                              ) : (
                                <Layers
                                  size={16}
                                  className="proj-ver-fallback-icon"
                                />
                              )}
                            </div>
                            <div className="proj-ver-info">
                              <div className="proj-ver-label-row">
                                <span
                                  className="proj-ver-label"
                                  title={ver.label}
                                >
                                  {ver.label}
                                </span>
                                {isLatest && (
                                  <span className="proj-ver-tag">Latest</span>
                                )}
                              </div>
                              <div
                                className="proj-ver-meta"
                                title={formatFullTime(ver.createdAt)}
                              >
                                {formatRelativeTime(ver.createdAt)} ·{" "}
                                {formatFullTime(ver.createdAt)}
                              </div>
                              <div className="proj-ver-meta">
                                {ver.pageCount}{" "}
                                {ver.pageCount === 1 ? "page" : "pages"} ·{" "}
                                {ver.width}×{ver.height} ·{" "}
                                {formatBytes(ver.bytes)}
                              </div>
                            </div>
                          </div>

                          {confirmDeleteVersionId === ver.id ? (
                            <div
                              className="proj-folder-confirm proj-ver-confirm"
                              role="alertdialog"
                              aria-label={`Delete version ${ver.label}`}
                            >
                              <span>Delete this snapshot permanently?</span>
                              <div className="proj-folder-confirm-actions">
                                <button
                                  type="button"
                                  className="proj-btn-sm proj-btn-outline"
                                  onClick={() =>
                                    setConfirmDeleteVersionId(null)
                                  }
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  className="proj-btn-sm proj-btn-danger-solid"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleDeleteVersion(
                                      historyProject.id,
                                      ver.id,
                                    )
                                  }
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="proj-ver-actions">
                              <button
                                type="button"
                                className="proj-btn-sm proj-btn-outline"
                                disabled={busy}
                                onClick={() => requestOpen(historyProject, ver)}
                              >
                                <RotateCcw size={12} />
                                {isLatest ? "Open" : "Restore version"}
                              </button>
                              <button
                                type="button"
                                className="proj-btn-icon-sm"
                                aria-label={`Download version ${ver.label}`}
                                title="Download .aurora"
                                disabled={busy}
                                onClick={() =>
                                  void handleDownloadProject(
                                    historyProject,
                                    ver,
                                  )
                                }
                              >
                                <Download size={13} />
                              </button>
                              <button
                                type="button"
                                className="proj-btn-icon-sm proj-btn-icon-danger"
                                aria-label={`Delete version ${ver.label}`}
                                title={
                                  isOnlyVersion
                                    ? "Cannot delete the only remaining version"
                                    : "Delete version"
                                }
                                disabled={isOnlyVersion || busy}
                                onClick={() =>
                                  setConfirmDeleteVersionId(ver.id)
                                }
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Dirty Unsaved Changes Confirmation Overlay */}
          {pendingOpen && (
            <div className="proj-overlay">
              <div
                className="proj-confirm-box"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="proj-dirty-title"
                aria-describedby="proj-dirty-desc"
              >
                <div className="proj-confirm-head">
                  <div className="proj-confirm-icon" aria-hidden="true">
                    <TriangleAlert size={18} />
                  </div>
                  <div>
                    <h3 id="proj-dirty-title" className="proj-confirm-title">
                      Unsaved changes
                    </h3>
                    <p id="proj-dirty-desc" className="proj-confirm-desc">
                      Current design “{ed.title}” has unsaved changes. Save a
                      local backup snapshot before opening “
                      {pendingOpen.project.name}
                      {pendingOpen.version
                        ? ` (${pendingOpen.version.label})`
                        : ""}
                      ”?
                    </p>
                  </div>
                </div>
                <div className="proj-confirm-actions">
                  <button
                    ref={dirtyCancelRef}
                    type="button"
                    className="proj-btn-outline"
                    disabled={busy}
                    onClick={() => setPendingOpen(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="proj-btn-danger"
                    disabled={busy}
                    onClick={() => {
                      const target = pendingOpen;
                      setPendingOpen(null);
                      void performOpen(target.project, target.version);
                    }}
                  >
                    Discard changes &amp; open
                  </button>
                  <button
                    type="button"
                    className="proj-btn-primary"
                    disabled={busy || !!idbUnavailable}
                    onClick={() => void handleBackupAndOpen()}
                  >
                    <Save size={14} />
                    Save snapshot &amp; open
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Empty Trash Confirmation Overlay */}
          {confirmEmptyTrash && (
            <div className="proj-overlay">
              <div
                className="proj-confirm-box"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="proj-trash-title"
                aria-describedby="proj-trash-desc"
              >
                <div className="proj-confirm-head">
                  <div
                    className="proj-confirm-icon proj-danger"
                    aria-hidden="true"
                  >
                    <Trash2 size={18} />
                  </div>
                  <div>
                    <h3 id="proj-trash-title" className="proj-confirm-title">
                      Empty Trash?
                    </h3>
                    <p id="proj-trash-desc" className="proj-confirm-desc">
                      Permanently delete {trashedProjects.length}{" "}
                      {trashedProjects.length === 1 ? "project" : "projects"}{" "}
                      and all their snapshots ({formatBytes(stats.trashBytes)})?
                      This cannot be undone.
                    </p>
                  </div>
                </div>
                <div className="proj-confirm-actions">
                  <button
                    type="button"
                    className="proj-btn-outline"
                    onClick={() => setConfirmEmptyTrash(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="proj-btn-danger-solid"
                    disabled={busy}
                    onClick={() => void handleEmptyTrash()}
                  >
                    Empty Trash
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
