let database;
function db() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('a-casa-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('vault');
    request.onerror = () => reject(new Error('Impossibile aprire il salvataggio su questo telefono.'));
    request.onsuccess = () => resolve(request.result);
  });
}
export async function getSaved() {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('vault', 'readonly');
    const request = tx.objectStore('vault').get('current');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Impossibile leggere il salvataggio.'));
  });
}
export async function saveVault(value) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('vault', 'readwrite');
    tx.objectStore('vault').put(value, 'current');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Salvataggio non riuscito. Non chiudere questa pagina e riprova.'));
    tx.onabort = tx.onerror;
  });
}
