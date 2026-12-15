function openMeasurementDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nurigill", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("measurements", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readMeasurements(database) {
  return new Promise((resolve, reject) => {
    const request = database.transaction("measurements").objectStore("measurements").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveMeasurement(database, measurement) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("measurements", "readwrite");
    const store = transaction.objectStore("measurements");
    const existing = store.get(measurement.id);
    let saved;
    existing.onsuccess = () => {
      saved = { ...existing.result, ...measurement };
      store.put(saved);
    };
    transaction.oncomplete = () => resolve(saved);
    transaction.onabort = () => reject(transaction.error);
  });
}
