// One explicitly enabled checkpoint, local to this browser.
export async function checkpoint(
  op: "read" | "save" | "clear",
  project?: string,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("aurora-local-v2", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("recovery");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(
        "recovery",
        op === "read" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("recovery");
      const req =
        op === "read"
          ? store.get("latest")
          : op === "save"
            ? store.put(project, "latest")
            : store.delete("latest");
      tx.oncomplete = () => resolve(req.result as string | undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
