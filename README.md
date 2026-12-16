# Gestione Carichi Magazzino

Registro delle spedizioni e dei carichi in uscita da un deposito.
L'app è un frontend Next.js. Il registro sta sul computer che esegue il server
(`data/registro.json`), così gli altri dispositivi vedono le stesse spedizioni.

## Avvio

Serve Node.js 20.9 o successivo.

```bash
npm install
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000).

| Script | Cosa fa |
| --- | --- |
| `npm run dev` | Server di sviluppo |
| `npm run build` | Build di produzione |
| `npm start` | Avvia la build (`npm run build` prima) |

Alla prima apertura vengono caricate tre spedizioni di esempio, se il registro è ancora vuoto.
Ogni scheda ha un nome progetto, scritto a mano, al posto del numero progressivo.
Le date si scrivono e si leggono sempre come gg/mm/aaaa.

## Più dispositivi

Apri l'app dal telefono o da un altro computer usando l'indirizzo di rete indicato in fondo
alla pagina, per esempio `http://192.168.1.23:3000`. `localhost` sul telefono è il telefono
stesso e non vede i dati del Mac. Il computer che esegue `npm run dev` deve restare acceso.

## Deploy su Vercel

Nella root del caricamento deve esserci `package.json` (non una cartella che lo contiene).
Non includere `node_modules` né `.next`: sono file del Mac e su Vercel la build fallisce
perché mancano i binari Linux di Tailwind (`lightningcss`).

1. Framework: **Next.js**.
2. Node.js: **22.x** (è indicato in `package.json` e in `.node-version`).
3. Install command: `rm -rf node_modules && npm install` (già in `vercel.json`).
4. Build command: `npm run build`.
5. Nessuna variabile d'ambiente. Non impostare `NODE_ENV` a mano.
6. Output directory: lasciala vuota. Non usare `out` né `.next`.

Su Vercel il disco non è permanente: il registro condiviso resta affidabile sul computer
del magazzino, acceso con `npm run dev` o `npm start`. Per spostare una copia usa
**Esporta tutto in JSON**.

## Funzioni

- Elenco a schede con ricerca, filtro per stato e intervallo date, ordinamento.
- Scheda spedizione: clienti, articoli (per cliente o generali), note, allegati.
- Stati: In carico, Pronto, Spedito, Consegnato.
- Allegati nel registro condiviso, massimo 5 MB per file.
- Stampa scheda e conferma prima dell'eliminazione.

## Limite degli allegati

Ogni file può pesare al massimo 5 MB. Nel registro è salvato in base64, quindi occupa
più spazio del file originale. Se il salvataggio fallisce, togli qualche allegato e riprova.
L'esportazione JSON include anche i file.

## Struttura

```
app/                  pagine (App Router) e stile globale
components/           interfaccia: elenco, scheda, form, toast
lib/                  modello, validazione, filtri, registro condiviso, esempi
data/                 registro.json, creato al primo salvataggio e non pubblicato
```

I commenti nel codice spiegano le regole non ovvie: nome progetto, date gg/mm/aaaa, registro condiviso.
