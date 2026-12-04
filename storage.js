let connection;

function swapTaskWorks(store) {
  const request = store.getAll(IDBKeyRange.bound(3, 5));
  request.onsuccess = () => {
    const works = request.result.filter((work) => work.id === 3 || work.id === 5);
    for (const work of works) store.delete(work.id);
    for (const work of works) store.put({ ...work, id: work.id === 3 ? 5 : 3 });
  };
}

function openDatabase() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('tetrika-new-year-2026', 2);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        request.result.createObjectStore('works', { keyPath: 'id' });
      } else if (event.oldVersion === 1) {
        swapTaskWorks(request.transaction.objectStore('works'));
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        connection = undefined;
      };
      resolve(database);
    };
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
