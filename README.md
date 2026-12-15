# A casa

Bacheca familiare per quattro persone: pranzo, cena e pernottamento, con scelte **A casa**, **Fuori**, **Da confermare**. PWA installabile su Android e iPhone, senza APK e senza Cloudflare.

## Avvio sul PC

Richiede Node.js 22.12+ o 24.

```powershell
npm install
npm run dev
```

Apri l’indirizzo stampato dal comando. La demo separata è disponibile con `?demo=1` oppure dal primo accesso. I dati della demo non vengono salvati come dati della famiglia.

```powershell
npm test
npm run build
npm run preview
```

`dist/` è il sito statico pronto da pubblicare. La build produce manifest, icone PNG e un service worker versionato che conserva solo l’app e non le risposte del database. L’installazione e WebCrypto richiedono HTTPS, salvo localhost sul PC.

## Prima configurazione

1. Crea la bacheca e modifica i quattro nomi di esempio.
2. Conserva il codice di recupero. Non inviarlo in chat e non metterlo nel repository.
3. La bacheca inizialmente esiste solo su questo browser. Compilazione e backup funzionano già, ma gli altri telefoni non vedono ancora le scelte.
4. Per sincronizzarla, crea un progetto Supabase Free da https://supabase.com/dashboard. La creazione dell’account/progetto resta a carico del titolare.
5. In **Famiglia → Collegamento online**, scarica **SQL di attivazione**. Contiene lo schema e l’autorizzazione della sola famiglia: identificatore casuale e hash della capacità di accesso; non contiene la chiave di cifratura né il codice di recupero.
6. Esegui quel file nel SQL Editor del tuo progetto. Usa un progetto dedicato. Il solo `supabase/schema.sql` prepara le funzioni ma non autorizza alcuna famiglia.
7. Inserisci nell’app il Project URL e la chiave **publishable** (oppure la vecchia `anon`). Non inserire mai `secret` o `service_role`: l’app le rifiuta.
8. Collega e sincronizza. Controlla che l’app mostri l’orario di aggiornamento.

Configurazione, cifratura e chiamate sono implementate. Il collegamento a Supabase reale va verificato dopo che il titolare ha creato il progetto: non sono state inventate credenziali o un servizio online già attivo.

## Pubblicazione gratuita senza Cloudflare

Una possibilità è GitHub Pages da repository pubblico: pubblica **solo il codice e la build**, mai codici di recupero, backup o file di configurazione familiari. Il codice pubblico non contiene i dati: questi restano cifrati nel database e nel browser. Non serve acquistare un dominio.

1. Crea un repository del progetto e carica il codice.
2. In Settings → Pages scegli **GitHub Actions**. Il workflow incluso costruisce e pubblica il sito.
3. Apri l’indirizzo HTTPS assegnato da GitHub Pages sul primo telefono.
4. Per conservare una bacheca creata su localhost, scarica prima backup cifrato e codice; sulla versione pubblicata scegli **Ho un codice di recupero**, inserisci configurazione online o backup. Il salvataggio è distinto per origine: localhost e sito pubblico non condividono automaticamente i dati del browser.
5. Dopo aver collegato il database, da **Famiglia → Mostra codice e invito** mostra il QR agli altri telefoni. Il QR dà accesso alla bacheca: trattalo come una password. Il contenuto sensibile è nel frammento URL, eliminato subito dalla cronologia dell’app, e non nei parametri inviati al server; il browser/scanner può comunque conservare il link.
6. Sul sito configurato, basta **Ho un codice di recupero → codice → Apri la bacheca**. Al primo accesso (anche tramite codice/QR), ogni telefono mostra **Chi sei?** senza preselezionare nessuno. La scelta resta sul dispositivo e può essere cambiata da **Famiglia → Questo telefono**. I nomi iniziali sono Barbara, Davide, Matteo e Stefano. Le bacheche precedenti aggiornano Mamma → Barbara e Papà → Davide mantenendo gli ID dei profili e le scelte. I nomi personalizzati non vengono sostituiti.

La home mostra un avviso giallo se ci sono scelte “?” per il giorno corrente (pranzo, cena o notte); al cambio di giorno viene ricalcolato. Il campanello conserva chi ha modificato quali scelte confermate, senza mostrare data/ora della modifica. La cronologia è cifrata insieme alle presenze, parte dalle nuove modifiche e conserva fino a 20 conferme per persona/settimana (solo le ultime 5 nel campanello). Il profilo è selezionabile dai familiari e non costituisce una verifica di identità.

Solo nella settimana del profilo Matteo compare **Anche Martina**, una spunta indipendente per pranzo, cena e notte di ciascun giorno. Parte sempre disattivata e diventa visibile agli altri dopo **Conferma settimana**. Nella riga di Matteo la bacheca mostra **Martina c’è** nelle caselle selezionate e la include nei conteggi di pranzo/cena. Non serve un nuovo profilo o una nuova configurazione Supabase. Le sue presenze seguono cifratura, bozze, backup, sincronizzazione e risoluzione dei conflitti della settimana di Matteo; le modifiche sono riconoscibili nel campanello. Martina può essere indicata a casa anche quando Matteo è fuori.

In **La mia settimana** si apre inizialmente solo il giorno corrente nella settimana attuale. Le altre settimane partono con tutti i giorni chiusi. Quando cambia il giorno l'apertura viene aggiornata; al cambio di settimana l'app passa alla nuova settimana se si stava consultando quella corrente, anche dopo averla lasciata sospesa sul telefono. Le settimane precedenti rimangono consultabili con le frecce e i loro dati non vengono cancellati.

Per ricevere il messaggio generico **Il calendario è stato modificato** anche ad app chiusa, attivare il backend push sul progetto Supabase esistente seguendo [la guida](docs/attivazione-notifiche.md), poi autorizzare il campanello su ogni telefono. Il codice è pronto, ma pubblicare il sito da solo non attiva la funzione server. Nessun dettaglio del calendario viene incluso nel messaggio push.

Sito della famiglia: https://mcernuto.github.io/a-casa/ — codice: https://github.com/mcernuto/a-casa.

La configurazione del sito è `public/config.json`, con i soli campi `url` e `publicKey`: l’indirizzo del progetto Supabase e la chiave **pubblica publishable**. Una volta compilata, gli utenti inseriscono soltanto il codice di recupero. Non aggiungere mai il codice familiare, password, chiavi secret/service_role o dati della bacheca in questo file. Un oggetto vuoto indica che il sito non è ancora preconfigurato; backup e impostazioni manuali restano nelle opzioni avanzate. I codici AC1 già creati continuano a funzionare. La configurazione non viene congelata nella cache offline; i dispositivi già collegati mantengono le proprie impostazioni salvate.

Per passare dalla versione sul PC al sito, dal browser dove il database è già collegato apri **Famiglia → Apri la bacheca sul sito**. L’invito trasferisce codice e configurazione nel frammento dell’indirizzo, senza pubblicarli nel repository o inviarli al server web. Sul sito premi **Apri la bacheca**, scegli il tuo profilo e usa il QR per aggiungere i telefoni. Il pulsante compare nella versione locale dopo aver configurato il collegamento online.

Per aggiungere un telefono non creare una nuova famiglia: usa **Ho un codice di recupero** oppure il QR del PC in **Famiglia → Mostra codice e invito**. Il QR funziona anche dalla versione locale e apre il sito HTTPS; è disponibile anche **Copia link d’invito**. La creazione di una nuova bacheca è riservata alla sezione **Prima configurazione**.

Se sul telefono è già stata creata per errore una bacheca, apri il QR originale oppure **Famiglia → Entra nella bacheca di famiglia**. Il codice viene verificato prima del cambio. La bacheca lasciata resta sul dispositivo, con le scelte non sincronizzate: può essere recuperata da **Famiglia → Bacheche su questo dispositivo → Ripristina la bacheca precedente**. Nessuna autorizzazione del database viene allargata per aggirare un errore di accesso; un telefono nuovo deve entrare nella stessa famiglia già attivata sul PC.

## Installazione

- **iPhone:** apri il sito HTTPS in Safari → Condividi → Aggiungi alla schermata Home → Apri come app web. Le diciture dipendono dalla versione di iOS.
- **Android:** Chrome → menu → Installa app / Aggiungi alla schermata Home. Quando disponibile, l’app mostra anche un pulsante di installazione nelle impostazioni.

Una volta installata si apre dalla propria icona. Gli aggiornamenti si scaricano dal sito; il service worker attiva la nuova versione quando non ci sono più finestre della vecchia app aperte. Serve una prima apertura online per rendere disponibile l’app offline. La sincronizzazione avviene quando l’app è aperta, circa ogni 30 secondi, dopo conferme, al ritorno online e quando torna visibile; non usa processi in background su iPhone.

## Uso quotidiano

- La mamma apre **Bacheca**, cambia giorno e vede chi è presente e quanti pasti sono confermati.
- La home mostra **Profilo attivo** con il proprio nome e il comando **Cambia**. Gli stati sono verdi per A casa, rossi per Fuori e gialli per i dubbi; nella tabella il dubbio appare come **?**, con il nome accessibile Da confermare. Le scelte settimanali usano gli stessi colori.
- Ogni persona apre **La mia settimana**, sceglie i valori e preme **Conferma settimana**. Le bozze restano cifrate sul suo dispositivo e non modificano il riepilogo prima dell’invio.
- La settimana non compilata parte interamente **A casa**, anche nel riepilogo. **Fuori** e **Da confermare** sono scelte esplicite; i dubbi non vengono conteggiati fra i presenti. Le scelte già salvate restano invariate.
- Una conferma può includere dei dubbi. Le scelte restano modificabili dopo l’invio.
- Offline, le conferme restano sul dispositivo fino alla sincronizzazione: la mamma non le vedrà prima.
- Gli aggiornamenti di persone/settimane diverse si uniscono. Due modifiche concorrenti della stessa persona/settimana, o dei nomi, aprono una scelta esplicita: niente sovrascrittura silenziosa. Una modifica online ulteriore richiede una nuova scelta.

## Privacy e limiti

- Cifratura autenticata AES-GCM 256 bit via WebCrypto, nonce casuale di 96 bit per ogni invio, contesto legato all’identificatore della famiglia.
- Il codice contiene un segreto casuale di 256 bit. HKDF-SHA-256 deriva separatamente chiave dei contenuti e capacità di accesso al database. La chiave dei contenuti non viene inviata a Supabase.
- Il database conserva ciphertext, nonce, identificatore casuale, revisione, hash dell’accesso e orario tecnico; nessun nome o scelta in chiaro. Gli indirizzi IP e altri metadati possono restare visibili ai fornitori.
- Tabelle in schema privato, RLS attiva, accesso diretto negato. Due funzioni con `search_path` fisso verificano il token; aggiornamenti con confronto atomico della revisione. Solo il proprietario del progetto può autorizzare una nuova famiglia dal SQL Editor: l’API pubblica non crea stanze.
- Il codice di recupero è memorizzato in IndexedDB sul browser autorizzato per riaprire l’app e mostrare gli inviti. Cifrare i dati locali non protegge da chi controlla quel browser: i telefoni e l’origine web sono parte della fiducia. Nessun PIN locale o protezione hardware è simulato.
- Tutti i dispositivi della famiglia condividono l’accesso a lettura e modifica. Il nome scelto è una preferenza del dispositivo, non un’autenticazione individuale. Non sono implementati ruoli separati, revoca selettiva dei telefoni o rotazione delle chiavi.
- La cifratura non rende infallibile una PWA: codice dell’app compromesso, estensioni, telefoni compromessi o aggiornamenti malevoli possono leggere i dati quando vengono decifrati. Non impedisce al gestore del database di cancellare o riproporre una vecchia versione valida. Non è stato eseguito un audit indipendente.
- Conserva **codice e backup cifrato** separatamente e scarica un backup periodicamente. Il solo codice non ricostruisce dati cancellati dal database. Se perdi tutti i dispositivi e il codice, nessuno può decifrare i dati.
- Supabase Free può sospendere progetti con scarsa attività nell’arco di sette giorni; condizioni e quote possono cambiare. Non è un servizio gratuito garantito per sempre.

## Verifiche

`npm test` verifica date, riepiloghi, crittografia, configurazione, conflitti, retry concorrenti e lo schema su PostgreSQL tramite PGlite: accesso anonimo diretto negato, token sbagliati respinti, scritture autenticate e confronto delle revisioni. La prova locale non sostituisce il test finale sul progetto Supabase reale o sui quattro telefoni.

Design approvato: `docs/design-approvato.png`. Token e componenti: `docs/design-system.md`.

Risultati e confronto visivo: `docs/verifica.md`. Per ripetere anche la prova browser, avvia `npm run preview -- --port 5175` dopo la build, poi `npm run test:browser` in un secondo terminale. La prova richiede Chrome installato e usa browser isolati con dati fittizi e PostgreSQL locale in memoria; non usa credenziali reali. Puoi cambiare l’indirizzo dell’anteprima con la variabile `A_CASA_TEST_URL`.

Le notifiche sul telefono partono solo per differenze effettive nelle scelte confermate, incluse le presenze di Martina. Bozze, nomi, settimane inizialmente tutte a casa e riconferme identiche non generano avvisi. Gli avvisi usano un unico gruppo sul telefono, mentre il campanello mostra solo le ultime cinque modifiche. I telefoni con una versione precedente devono aggiornare l’app per applicare il nuovo filtro.
