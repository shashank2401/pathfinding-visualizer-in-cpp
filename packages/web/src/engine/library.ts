import type { Scenario } from "./scenario";
export type Item = { name: string; scenario: Scenario };
const key = "pathlab.library";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("pathlab", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("scenarios", { keyPath: "name" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error("Library is busy"));
  });
}
export async function library(change?: Item | string): Promise<Item[]> {
  const db = await open().catch(() => null);
  if (!db) {
    let list: Item[] = JSON.parse(localStorage.getItem(key) || "[]");
    if (change) {
      list = list.filter(
        (i) => i.name !== (typeof change === "string" ? change : change.name),
      );
      if (typeof change !== "string") list.push(change);
      if (list.length > 50)
        throw Error("Remove a scenario first. The library holds 50.");
      localStorage.setItem(key, JSON.stringify(list));
    }
    return list;
  }
  try {
    return await new Promise<Item[]>((resolve, reject) => {
      const tx = db.transaction("scenarios", "readwrite"),
        store = tx.objectStore("scenarios");
      if (typeof change === "string") store.delete(change);
      else if (change) store.put(change);
      const request = store.getAll();
      request.onsuccess = () => {
        if (request.result.length > 50) tx.abort();
      };
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () =>
        reject(
          tx.error ?? Error("Remove a scenario first. The library holds 50."),
        );
    });
  } finally {
    db.close();
  }
}
