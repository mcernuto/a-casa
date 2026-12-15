let database;
function db() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('a-casa-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('vault');
    request.onerror = () => reject(new Error('Impossibile aprire il salvataggio su questo telefono.'));
    request.onsuccess = () => resolve(request.result);
  });
}
export async function getSaved(key = 'current') {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('vault', 'readonly');
    const request = tx.objectStore('vault').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Impossibile leggere il salvataggio.'));
  });
}
export async function saveVault(value, allowReplace = false) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('vault', 'readwrite');
    const vault = tx.objectStore('vault');
    const request = vault.get('current');
    let failure;
    request.onsuccess = () => {
      const previous = request.result;
      if (previous && previous.recovery !== value.recovery) {
        if (!allowReplace) {
          failure = new Error('È stata aperta un’altra bacheca. Ricarica la pagina prima di continuare.');
          tx.abort(); return;
        }
        vault.put(previous, `archive:${previous.recovery.split('.')[1]}`);
        vault.put(previous, 'previous');
      }
      vault.put(value, 'current');
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(failure ?? new Error('Salvataggio non riuscito. Non chiudere questa pagina e riprova.'));
    tx.onabort = tx.onerror;
  });
}
