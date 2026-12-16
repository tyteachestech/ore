// Local copies belong to this iPhone. None of these stores is in a library or sent through sync.
export function openStore(name: string) {
  return new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
    r.onblocked = () => fail(new Error("The phone’s store is busy."));
  });
}

export function stored<T>(db: IDBDatabase, key: string) {
  return new Promise<T | undefined>((resolve) => {
    const r = db.transaction("files").objectStore("files").get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => resolve(undefined);
  });
}
