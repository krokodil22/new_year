let connection;

function openDatabase() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('tetrika-new-year-2026', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('works', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function listWorks() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction('works').objectStore('works').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveWork(work) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('works', 'readwrite');
    transaction.objectStore('works').put(work);
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
}
