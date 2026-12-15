# Attivare le notifiche su Supabase

La home, la rinomina dei profili e il campanello con la cronologia funzionano senza nuovi servizi. Le notifiche a telefono chiuso richiedono l'attivazione seguente sul progetto esistente, una sola volta. Non creare un'altra bacheca.

1. Dalla cartella del progetto eseguire `node scripts/setup-push.mjs`. Genera i file in `.local/notifiche/`, esclusi dalla repository. Rieseguire lo script conserva le stesse chiavi.
2. Nel pannello Supabase → Edge Functions → Secrets, importare il contenuto di `.local/notifiche/supabase-secrets.env`. Sono tre segreti: chiave VAPID pubblica, chiave VAPID privata e segreto del webhook. Non copiarli nel sito o nella repository.
3. Creare la funzione **ac-push**, incollando `.local/notifiche/index.ts`. Impostare `verify_jwt = false` per questa sola funzione: l'app non usa JWT di Supabase Auth; il codice controlla il token della famiglia per le iscrizioni e il segreto del webhook per gli invii. La funzione rifiuta entrambe le operazioni senza la rispettiva autorizzazione. Distribuire la funzione.
4. Nel SQL Editor eseguire `.local/notifiche/attiva-notifiche.sql`. Aggiunge le iscrizioni private e il trigger senza modificare bacheche o presenze. Richiede Vault e pg_net sul progetto Supabase. Il file generato contiene il segreto del webhook: trattarlo come privato.
5. In ogni telefono aprire il campanello → **Attiva su questo telefono**, quindi accettare il permesso. Su iPhone serve aprire l'app aggiunta alla schermata Home da Safari (iOS 16.4+); non basta una normale scheda del browser.

Con il CLI Supabase già autenticato si possono usare i file versionati `supabase/functions/ac-push/` e `supabase/config.toml` invece dell'editor web. Verificare i comandi e i flag con `--help` della versione installata prima di distribuire.

## Verifica reale

Attivare su due telefoni. Chiudere l'app sul secondo, cambiare una scelta sul primo e confermare la settimana. Il secondo deve ricevere soltanto **Il calendario è stato modificato**. Toccando l'avviso si apre il campanello con persona, giorno del calendario, pasto/notte e prima/dopo; nessuna data o ora della modifica viene mostrata. Il sistema operativo può aggiungere autonomamente l'orario di ricezione sulla schermata di blocco.

Le notifiche partono solo quando le scelte confermate online cambiano davvero, incluse quelle di Martina. Bozze, nomi e riconferme identiche non generano avvisi. Il telefono trasmette solo un indicatore booleano di cambiamento insieme al contenitore cifrato; il server non vede le scelte. Per compatibilità, i salvataggi da vecchie versioni senza questo indicatore mantengono il comportamento precedente. Anche il telefono autore riceve l'avviso se è iscritto. Più modifiche possono essere raggruppate dal telefono. Non è un sistema di allarmi garantiti: risparmio energetico, autorizzazioni e disponibilità del provider possono ritardare o perdere una notifica.

## Privacy e limiti

Il calendario e la cronologia sono cifrati dal telefono con la chiave della famiglia. I dettagli non arrivano alla funzione né ai provider push. Supabase conserva indirizzi e chiavi tecniche delle iscrizioni in una tabella privata con RLS, senza accesso diretto anon/authenticated; il token famiglia viene verificato prima di iscrivere o rimuovere un dispositivo. Il server può conoscere che una bacheca è stata modificata e quando. I provider Google/Apple/Mozilla ricevono solo il messaggio generico e i metadati tecnici necessari alla consegna.

La cronologia parte dalle nuove conferme effettuate con questa versione: non ricostruisce modifiche passate. Conserva fino a 20 conferme con modifiche per persona/settimana; il campanello ne mostra solo le ultime 5. I conflitti conservano la cronologia della versione scelta. Un vecchio telefono con il codice precedente può ancora salvare le scelte, ma deve aggiornare l'app per registrare la nuova cronologia. Il profilo indica chi sta compilando e non è un'identità verificata: i familiari condividono l'accesso e possono cambiare profilo.

## Manutenzione

`net._http_response` contiene gli esiti recenti di pg_net: controllare gli stati HTTP non 2xx o `timed_out` se manca una notifica. Il trigger non impedisce mai il salvataggio del calendario. La prima versione non ritenta automaticamente una consegna fallita: la modifica resta comunque nel campanello dopo la sincronizzazione. Le iscrizioni scadute (404/410) vengono rimosse; gli errori temporanei sono segnalati come 502 dalla funzione.

Tenere una copia privata delle chiavi VAPID. Non rigenerarle a ogni pubblicazione: cambiarle richiede una nuova iscrizione dei telefoni. Per disattivare un telefono usare il campanello o revocare il permesso nelle impostazioni del sistema operativo.

Riferimenti: [Web Push su iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [segreti Supabase](https://supabase.com/docs/guides/functions/secrets), [pg_net](https://supabase.com/docs/guides/database/extensions/pg_net), [Vault](https://supabase.com/docs/guides/database/vault).
