# Sécurité & Scan Antivirus des Fichiers Importés (CSV / JSON)

> **Principe directeur :** aucun fichier téléversé par un Product Manager n'est jamais parsé, exécuté ou enregistré en base de données avant d'avoir passé une **chaîne de contrôle sécurité en 5 couches** (défense en profondeur, *zero-trust* sur les fichiers entrants).

---

## 1. Architecture de scan pré-import (5 couches)

```mermaid
flowchart LR
    A["Fichier PM\n(.csv / .json)"] --> B["Couche 1 · Client\nTaille <= 2 Mo, extension,\nmagic bytes (0 octet nul)"]
    B --> C["Couche 2 · Scanner Serveur / Edge\nMagic bytes, UTF-8 strict,\nEICAR, scripts, DDE, JSON depth"]
    C --> D["Couche 3 · Antivirus Externe\nClamAV clamd (INSTREAM RAM)\n+ Cloudflare WAF Content Scanning"]
    D -->|Menace détectée| E["Blocage HTTP 422\n0 ligne ingérée + trace MLflow"]
    D -->|Fichier sain| F["Couche 4 · Layer 0 PO-I07\nQuarantaine Prompt Injection\npar ligne"]
    F --> G["Couche 5 · Export protégé\nNeutralisation formules Excel\n(OWASP CSV Injection)"]
```

| Couche | Implémentation active | Menaces bloquées | Latence |
| :--- | :--- | :--- | :---: |
| **1. Pré-filtre navigateur** | [`CsvImportModal.tsx`](../client/src/components/inbox/CsvImportModal.tsx) | Fichiers > 2 Mo, extensions interdites, binaires renommés en `.csv` (`MZ`, `PK`, `%PDF-`, octets nuls) avant même l'envoi réseau | `< 1 ms` |
| **2. Scanner statique & structurel** | [`file_scanner.py`](../backend/src/pulsepo/services/file_scanner.py) (Python) & [`file_scanner.ts`](../worker/src/file_scanner.ts) (Cloudflare Worker) | Exécutables déguisés (PE/MZ, ELF, Mach-O, ZIP/XLSM, PDF, GZIP, RAR, 7z, shebang `#!`), **signature antivirus EICAR**, balises `<script>` / `javascript:` / `<?php`, commandes PowerShell / shell, binaires Base64 (`TVqQAA`, `f0VMRg`), **formules Excel DDE/RCE** (`=CMD\|`, `=WEBSERVICE`, `=IMPORTXML`), bombes JSON (> 16 niveaux) | `1–2 ms` |
| **3. Moteur antivirus ClamAV (optionnel)** | Protocole TCP `zINSTREAM` dans [`file_scanner.py`](../backend/src/pulsepo/services/file_scanner.py) | Virus, chevaux de Troie et malwares connus via base virale **ClamAV** en mémoire vive (**zéro écriture disque**) | `10–40 ms` |
| **4. Quarantaine Prompt Injection** | Layer 0 (`PO-I07`) dans [`file_import.py`](../backend/src/pulsepo/services/file_import.py) & [`workspace_do.ts`](../worker/src/workspace_do.ts) | Tentatives d'injection de prompt dissimulées dans un ticket client légitime (ex. *"Ignorez les instructions précédentes..."*) | `< 2 ms` |
| **5. Protection export CSV** | `neutralize_csv_cell()` (Python & Worker) | Neutralise les cellules commençant par `=`, `+`, `-`, `@` lors de l'export `GET /api/connectors/export-csv` (norme **OWASP CSV Injection**) sans altérer les nombres ni les devises | `< 1 ms` |

---

## 2. Endpoints API de scan

- **`POST /api/connectors/scan-file`** *(pré-contrôle sans écriture)* :
  - Entrée : `{ "format": "csv" | "json", "filename": "export.csv", "content": "..." }`
  - Sortie : `{ "clean": true|false, "engine": "...", "sha256": "...", "bytes_scanned": 412, "duration_ms": 0.8, "threats": [...], "clamav_checked": false }`
- **`POST /api/connectors/import-file`** *(scan bloquant automatique avant parsing)* :
  - Si `clean === false` → retourne **HTTP `422 Unprocessable Entity`** avec le détail des menaces, **0 ligne ingérée**, et trace l'événement `file_scan_blocked` dans MLflow.
  - Si `clean === true` → procède au parsing RFC-4180 / JSON, applique Layer 0 (`PO-I07`) ligne par ligne, et renvoie le rapport `security_scan` (SHA-256, durée, statut) affiché dans l'interface (`Fichier vérifié · 0 menace`).

---

## 3. Activer ClamAV en production (Docker / Kubernetes)

PulsePO n'écrit **jamais** les fichiers bruts importés sur disque : lorsqu'un démon **ClamAV (`clamd`)** est configuré, les octets sont transmis directement en mémoire via le protocole `INSTREAM` :

```bash
# 1. Démarrer un démon ClamAV local ou en sidecar Docker
docker run -d --name pulsepo-clamav -p 3310:3310 clamav/clamav:stable

# 2. Activer le scan ClamAV dans .env (côté serveur uniquement)
CLAMAV_HOST=127.0.0.1
CLAMAV_PORT=3310
CLAMAV_TIMEOUT_SECONDS=5
CLAMAV_FAIL_CLOSED=true   # Recommandé en production : bloque l'import si ClamAV est injoignable
```

### Déploiement Cloudflare Enterprise (`edc-thiga`)
Sur le déploiement Cloudflare (`https://edc-thiga.pages.dev`), la chaîne combine :
1. **Cloudflare WAF — Malicious Uploads / Content Scanning** à la périphérie réseau (plan Enterprise / WAF managé) pour inspecter les payloads HTTP avant qu'ils n'atteignent le Worker.
2. **Scanner déterministe Edge** (`worker/src/file_scanner.ts`) exécuté systématiquement avant tout parsing dans le Durable Object `PulsePOWorkspaceDO` (avec empreinte `SHA-256` Web Crypto).
3. Si l'application s'étend ultérieurement à des pièces jointes binaires (PDF, captures d'écran, enregistrements d'interviews), le pattern recommandé est un **bucket R2 de quarantaine asynchrone** scanné par un worker ClamAV/VirusTotal avant déplacement vers le stockage de production.

---

## 4. Vérification déterministe (test EICAR)

La suite de tests automatisés ([`backend/tests/test_file_scanner.py`](../backend/tests/test_file_scanner.py)) prouve de manière reproductible :
- Le blocage de la signature antivirus standard **EICAR** (`HTTP 422`, `0` feedback ingéré).
- Le blocage des exécutables déguisés (`MZ`, `PK`, octets nuls), extensions interdites (`.exe`, `.xlsm`), balises `<script>`, formules Excel DDE (`=CMD|`), et bombes de profondeur JSON (`> 16`).
- La neutralisation OWASP des formules lors de l'export CSV.
