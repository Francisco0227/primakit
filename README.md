# PrimaKit — Control de botiquines

Sistema de administración y trazabilidad de botiquines para **Más Bosque Manu A.C.** (Bosque de La Primavera).
Proyecto de la materia *Integración de seguridad informática en redes y sistemas de software* · Grupo 501 · Equipo 31.

**Equipo:** Andrea Marlene Ramos Tiscareño · Evelyn Samantha Bravo Frausto · Francisco Manuel Alarcon Rodas · César Ramón Verdugo Medina

Este documento tiene dos partes:

- **[Parte 1 — Para el cliente](#parte-1--para-el-cliente):** qué hace PrimaKit, cómo protege la información y qué haría falta para usarlo en producción.
- **[Parte 2 — Para el equipo de desarrollo](#parte-2--para-el-equipo-de-desarrollo):** cómo correrlo, cómo está construido y cómo administrarlo.

---

# Parte 1 — Para el cliente

## ¿Qué es PrimaKit?

Una **app móvil para paramédicos y voluntarios** que lleva el control de los botiquines del bosque: qué contiene cada uno, quién tomó qué y cuándo, qué hay que reponer y si algo desapareció sin explicación.

Está pensada para el lugar donde se usa: **en el cerro, con guantes y muchas veces sin señal**. Por eso funciona sin internet, tiene botones grandes y guarda todo en el teléfono hasta que puede subirlo.

## Qué puede hacer

### 🚦 Estado de todos los botiquines de un vistazo
La pantalla de inicio muestra cada botiquín con un semáforo, que se calcula solo a partir del último conteo:

| Color | Significa |
|---|---|
| 🟢 Completo | Todo lo esperado está ahí |
| 🟡 Bajo | Algún insumo está por debajo de su mínimo |
| 🔴 Crítico | Hay insumos caducados o dañados |
| ⚪ Sin revisar | Nunca se ha contado |

Se puede buscar por nombre y filtrar por estado. Cada botiquín muestra su contenido (actual contra mínimo), su ubicación, quién hizo la última revisión y cuándo.

### 📋 Registro de todo lo que pasa con un botiquín

| Acción | Quién | Qué registra |
|---|---|---|
| **Conteo físico** | Todos | Cuántas unidades hay de cada uno de los 17 insumos. Antes de confirmar se muestran las diferencias contra lo esperado. |
| **Tomar insumos** | Todos | Insumo, cantidad y motivo. En un **accidente exige el folio FRAP**, y no deja tomar más de lo disponible. |
| **Reponer** | Paramédicos y administradores | Insumo, cantidad y **fecha de caducidad** (no acepta insumos ya caducados). |
| **Reportar problema** | Todos | Acceso sospechoso, botiquín dañado u otro, con descripción. Solo el administrador lo lee. |

Cada registro guarda **quién lo hizo y a qué hora**, y **no se puede editar ni borrar**. Para corregir algo se hace un registro nuevo. Así queda un historial confiable para auditoría.

### 📶 Funciona sin internet
- **Guardar sin señal:** todo lo que se registra se guarda primero en el teléfono, **cifrado**, y se sube solo cuando vuelve la señal. Se reintenta al volver a abrir la app y cada 30 segundos.
- **Consultar sin señal:** los botiquines, el historial y los avisos que se vieron con señal se pueden volver a abrir sin ella. Así un paramédico puede contar un botiquín en el cerro.
- **Nunca se registra dos veces lo mismo:** cada registro lleva una etiqueta única. Si se corta la señal a la mitad del envío y se reintenta, el servidor reconoce que ya lo tiene.
- **Lo único que necesita señal** es el primer inicio de sesión en cada teléfono.
- **Hora real:** un conteo hecho a las 10:00 sin señal y subido a las 14:00 queda registrado a las 10:00.
- La pantalla **Sincronización** muestra qué falta por subir, y la etiqueta "Sincronizado / N pendientes" está siempre visible.

### 🔔 Avisos
La pestaña **Notificaciones** muestra, de lo más urgente a lo menos:
1. **Merma no justificada** (solo el administrador; ver abajo).
2. Botiquines en estado **crítico** o **bajo**.
3. **Revisión pendiente:** botiquines que nunca se han contado o que llevan **15 días o más** sin conteo.
4. Registros **sin subir** o que el servidor **rechazó**.

### 🕵️ Detección de merma (insumos que desaparecen)
El sistema compara cada conteo con el anterior, restando los usos registrados y sumando las reposiciones:

> El 1 de octubre había 20 gasas. Se registró un uso de 2. El 12 de octubre se cuentan 12.
> Debería haber 18, así que **faltan 6 sin explicación** y se genera una alerta para el administrador.

Si un conteo trae números imposibles (negativos, decimales, texto), también se marca, porque puede indicar datos manipulados.

### 🕒 Mi historial
Cada persona ve sus propios usos, reposiciones y conteos, con filtros, incluyendo los que aún no se suben (marcados "sin subir").

### 👥 Tres roles

| Rol | Puede |
|---|---|
| **Voluntario** | Ver botiquines, contar, tomar insumos y reportar |
| **Paramédico** | Lo mismo, y además **reponer** |
| **Administrador** | Lo mismo, y además ve en la app las **alertas de merma**. Las reglas le permiten leer los reportes y los registros de todos y editar el catálogo y los botiquines; hoy lo hace desde la consola de Firebase, y invita o da de baja usuarios con scripts (el panel web está pendiente) |

## Cómo protege la información

### Acceso
- **Solo entran personas invitadas.** No hay registro abierto: el administrador crea la cuenta y la persona define su propia contraseña con el enlace de "¿Olvidaste tu contraseña?".
- **Freno contra adivinar contraseñas:** después de 5 intentos fallidos el teléfono bloquea el botón 30 segundos, y el tiempo se duplica con cada nuevo fallo hasta un **máximo de 15 minutos**. Firebase además limita los intentos en su servidor.
- **No revela qué correos existen:** el mensaje de error es el mismo para cualquier cuenta, al iniciar sesión y al recuperar la contraseña.
- **Cierre por inactividad:** si la app pasa **30 minutos** en segundo plano, pide iniciar sesión otra vez. Es importante en teléfonos compartidos de la brigada.
- **Al cerrar sesión se borra** del teléfono la información guardada para uso sin conexión. No deja cerrar sesión si hay registros sin subir, para no perderlos.
- **Dar de baja** a alguien le quita el acceso al instante en todos sus dispositivos, sin borrar su historial.

### Permisos que se revisan en el servidor
La app oculta los botones que un rol no puede usar, pero **la decisión real la toma el servidor** con reglas de seguridad (Firestore Security Rules). Aunque alguien modificara la app, el servidor rechaza:
- registrar algo a nombre de otra persona, o firmar un conteo con otro nombre;
- que un voluntario reponga, o que alguien se dé a sí mismo el rol de administrador;
- leer los registros de otros (incluidos los folios FRAP), los reportes o las alertas sin ser administrador;
- campos extra, cantidades fuera de rango (1 a 100), textos demasiado largos o fechas en el futuro;
- **editar o borrar** cualquier registro.

### Protección contra borrados accidentales
- **Nadie puede borrar** registros, botiquines ni usuarios desde la app: los botiquines y usuarios se "retiran" (`active = false`) y su historial se conserva.
- La base de datos tiene activada la **protección contra eliminación** de Firebase.
- Existen **respaldos** a un archivo y una **restauración que nunca sobrescribe**: solo recupera lo que falte.

### Protocolos y cifrado

| Dónde | Cómo |
|---|---|
| Teléfono ↔ servidor | **HTTPS / TLS** en toda la comunicación con Firebase |
| Identidad | **Firebase Authentication** (correo y contraseña). Las contraseñas no se guardan en la app; Firebase las almacena como *hash*. Cada petición lleva un **token firmado (JWT)** que las reglas verifican. |
| Datos en el teléfono | Sesión y registros pendientes cifrados en el **Android Keystore / iOS Keychain** (`expo-secure-store`) |
| Datos en el servidor | Cloud Firestore de Google, cifrado en reposo por Google |
| Llaves de administración | Fuera del repositorio y fuera de la app; nunca se publican |

### Calidad y revisión continua
- **187 pruebas automáticas:** 147 de la lógica de la app y 40 de las reglas de seguridad, que intentan ataques como suplantar a otro usuario, darse permisos o editar registros.
- Cada cambio que se sube a GitHub pasa por un **robot de integración continua** (GitHub Actions) que corre todas las pruebas.
- GitHub vigila **secretos filtrados** (y bloquea el *push* si detecta uno), **dependencias vulnerables** (Dependabot) y **análisis de código** (CodeQL).
- El análisis de riesgos completo, con cada amenaza, su defensa y su prueba, está en **[SECURITY.md](SECURITY.md)**.

## Qué no incluye todavía

| Falta | Por qué | Qué se hace hoy |
|---|---|---|
| **Panel web del administrador** | Está diseñado, pero no se construyó en este proyecto | El administrador usa la app móvil, la consola de Firebase y scripts |
| **Notificaciones con la app cerrada** (push) | Requiere un servidor de pago (Cloud Functions) y una app compilada propia | Los avisos aparecen al abrir la app |
| **Alertas de merma automáticas** | Requieren Cloud Functions (de pago) | El administrador corre `npm run alerts` en su computadora |
| **Marcar insumos caducados al contar** | El botón existe, pero aún no registra la marca | Los datos de ejemplo sí incluyen un caducado (B03) |
| **Restar los usos al semáforo** | El color sale del último conteo | Los usos sí se cuentan para detectar merma |
| **App Check** (verificar que quien llama es la app oficial) | Requiere compilar la app (Play Integrity / App Attest) | Las reglas y la autenticación protegen los datos |
| **Respaldos automáticos** | Son de pago en Firebase | Respaldo manual con `npm run backup` |
| **Datos definitivos** | Faltan los nombres de 6 de los 11 botiquines y las cantidades oficiales | Hay 5 botiquines de ejemplo y cantidades provisionales |
| **Pruebas en iPhone** | No se contó con equipo | Probado en emulador de Android (Expo Go) y en navegador |

## Qué haría falta (y cuánto costaría) para un uso real

| Necesidad | Servicio | Costo aproximado |
|---|---|---|
| Alertas automáticas, push y respaldos programados | Firebase **plan Blaze** (pago por uso) | Con el volumen de 11 botiquines se espera quedar dentro de la cuota gratuita, pero exige registrar una **tarjeta** y pagar si se excede |
| App instalable sin Expo Go (necesaria para push y App Check) | **EAS Build** de Expo | Plan gratuito con compilaciones limitadas; planes de pago para más |
| Publicar en Google Play | Cuenta de desarrollador de Google | **25 USD**, pago único |
| Publicar en App Store | Apple Developer Program | **99 USD al año** |
| Panel web del administrador | Desarrollo (ya diseñado) y Firebase Hosting | El hosting entra en la cuota gratuita; el costo es el tiempo de desarrollo |

> Los precios de terceros pueden cambiar; conviene confirmarlos al momento de contratar.

---

# Parte 2 — Para el equipo de desarrollo

## Inicio rápido

**Requisitos:** Node.js 24 y npm · la app **Expo Go** en tu teléfono (o un emulador de Android) · para las pruebas de reglas: **Java 21** y **Firebase CLI** (`npm install -g firebase-tools`).

```bash
git clone https://github.com/Francisco0227/primakit.git
cd primakit
npm install
cp .env.example .env    # en PowerShell: Copy-Item .env.example .env
```

Llena `.env` con la configuración pública de Firebase: **Consola de Firebase → Configuración del proyecto → General → Tus apps → app web**. Luego:

```bash
npm start
```

Escanea el QR con Expo Go, o presiona `a` (emulador de Android) o `w` (navegador). Usa `npm start` y no `npx expo start`, porque el script ya define `EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK=1`.

> Trabajamos directo sobre `main`. Antes de empezar haz `git pull`; antes de subir, corre `npm run lint`, `npm run typecheck` y `npm test`. Commits con formato *conventional commits* (`feat(...)`, `fix(...)`, `docs(...)`).

## Tu llave y tu cuenta de administrador

La app no tiene registro: las cuentas se crean con scripts que usan el **Admin SDK** de Firebase. Cada integrante genera **su propia llave de cuenta de servicio**, así puede crear las cuentas y los correos de prueba que necesite sin depender de nadie.

> ⚠️ **La llave da acceso total a la base de datos** (leer, cambiar y borrar todo, sin pasar por las reglas). Es personal: no se sube a GitHub, no se manda por chat y no se comparte. Si crees que se filtró, bórrala (paso 6) y genera otra.

**1. Genera tu llave** (requiere que te hayan agregado al proyecto de Firebase como Owner o Editor)
1. Entra a [console.firebase.google.com](https://console.firebase.google.com) y abre el proyecto **primakit-d779b**.
2. Engrane ⚙️ (junto a "Descripción general del proyecto") → **Configuración del proyecto** → pestaña **Cuentas de servicio**.
3. Deja seleccionado **Node.js** y presiona **Generar nueva clave privada** → **Generar clave**. Se descarga un archivo `.json`.

**2. Guárdala fuera del repositorio**
- Muévela a una carpeta tuya que **no** esté dentro de `primakit/`, por ejemplo `C:\Users\<tú>\primakit-keys\`.
- `.gitignore` ignora los archivos `*firebase-adminsdk*.json`, pero guardarla fuera evita cualquier accidente (como subirla en un zip).

**3. Apúntala desde tu `.env`**

Agrega esta línea con la **ruta completa** al archivo (con su nombre y `.json`, no solo la carpeta):
```
PRIMAKIT_SERVICE_ACCOUNT=C:\Users\<tú>\primakit-keys\primakit-d779b-firebase-adminsdk-xxxxx.json
```
Sin el prefijo `EXPO_PUBLIC_`: con ese prefijo la ruta terminaría dentro de la app.

**4. Crea tu cuenta y entra**
```bash
npm run add-user -- tu-correo@ejemplo.com administrador "Tu Nombre"
```
Debe responder `Created administrador tu-correo@ejemplo.com...`. Luego, en la app:
1. Toca **"¿Olvidaste tu contraseña?"**, escribe tu correo y abre el enlace que llega (revisa spam).
2. Define tu contraseña e inicia sesión. En **Cuenta** debe decir *Rol: Administrador*.

**5. Crea las cuentas de prueba que quieras.** Ve a [Crear y administrar cuentas](#crear-y-administrar-cuentas).

**6. Cuando ya no la necesites, bórrala.** Google Cloud Console → **IAM y administración** → **Cuentas de servicio** → `firebase-adminsdk-...` → pestaña **Claves** → borra la tuya (identifícala por la fecha de creación). Borra también el archivo de tu computadora.

<details>
<summary><b>Si algo falla</b></summary>

| Mensaje | Causa |
|---|---|
| `Set PRIMAKIT_SERVICE_ACCOUNT in .env...` | Falta la línea en `.env`, o el `.env` no está en la raíz del proyecto |
| `ENOENT` / `EISDIR` | La ruta no existe o apunta a la carpeta en lugar del archivo `.json` |
| `The email address is already in use` | Esa cuenta ya existe: usa otro correo o cambia su rol en la consola |
| `Usage: npm run add-user...` | Rol mal escrito: usa `voluntario`, `paramedico` o `administrador` |
| No aparece "Generar nueva clave privada" | Tu usuario de Firebase no tiene rol Owner/Editor; pídeselo a quien te agregó |

El script imprime `Target: REAL project primakit-d779b` cuando va a escribir en la base real. Si ves `Target: emulator`, tienes definida la variable `FIRESTORE_EMULATOR_HOST`.

</details>

## Crear y administrar cuentas

Todas las cuentas se crean igual, con `add-user`. Lo único que cambia es el **rol**, que decide qué puede hacer cada persona:

| Rol | Valor en el comando | Puede |
|---|---|---|
| Voluntario | `voluntario` | Ver botiquines, contar, tomar insumos, reportar |
| Paramédico | `paramedico` (sin acento) | Lo mismo y además **reponer** |
| Administrador | `administrador` | Lo mismo y además ver las **alertas de merma**; con la consola y los scripts, administra todo |

```bash
npm run add-user -- voluntario@ejemplo.com voluntario "Nombre Apellido"
npm run add-user -- paramedico@ejemplo.com paramedico "Nombre Apellido"
npm run add-user -- admin@ejemplo.com administrador "Nombre Apellido"
```

- Lo puede correr cualquier integrante con su propia llave en `.env` (ver [Tu llave y tu cuenta de administrador](#tu-llave-y-tu-cuenta-de-administrador)).
- Escribe el rol **exactamente** como en la tabla: otro valor se rechaza y no se crea nada.
- El **nombre** es el que aparece como "revisado por" en los conteos, y las reglas exigen que coincida con el del perfil. Escríbelo bien desde el inicio.
- Ningún correo se puede registrar dos veces: si la cuenta ya existe, el comando falla.

**Qué hace la persona invitada:**
1. Abre la app y toca **"¿Olvidaste tu contraseña?"**.
2. Escribe su correo y abre el enlace que le llega (revisar spam).
3. Define su contraseña e inicia sesión. Necesita internet solo en este primer inicio.

**Cambiar el rol o el nombre** (no hay script): Consola de Firebase → Firestore → `users` → el documento de la persona (su id es el *UID* que aparece en Authentication) → edita `role` o `name`. Las reglas usan el cambio de inmediato; la app lo muestra la próxima vez que la persona la abra.

**Quitar el acceso:**
```bash
npm run deactivate-user -- correo@ejemplo.com
```
Marca el perfil como inactivo, deshabilita la cuenta y cierra su sesión en todos sus dispositivos. Su historial se conserva.

**Devolver el acceso:** en la consola, pon `active: true` en `users/{uid}` y habilita la cuenta en Authentication → Usuarios → menú ⋮ → Habilitar cuenta.

**Cuentas para probar roles:** si necesitas probar como voluntario o paramédico, crea cuentas con correos tuyos (por ejemplo, `tucorreo+voluntario@gmail.com`; Gmail entrega en tu misma bandeja lo que va después del `+`). Dalas de baja al terminar.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo (Metro) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript sin compilar (`tsc --noEmit`) |
| `npm test` | Pruebas unitarias (Jest) |
| `npm run test:rules` | Pruebas de Security Rules en el emulador de Firestore |
| `npm run e2e` | Flujo E2E con Maestro en un emulador de Android |

**Scripts de administración** (usan `PRIMAKIT_SERVICE_ACCOUNT` y trabajan sobre la **base real**):

| Comando | Qué hace |
|---|---|
| `npm run add-user -- <correo> <rol> "<Nombre>"` | Crea la cuenta con contraseña aleatoria y su perfil con rol |
| `npm run deactivate-user -- <correo>` | Perfil inactivo, cuenta deshabilitada y sesiones cerradas en todos los dispositivos |
| `npm run seed` | Carga el catálogo de 17 insumos, los 5 botiquines de ejemplo, sus conteos y una pequeña historia para la demo. Se puede repetir. |
| `npm run alerts` | Busca merma entre conteos seguidos y escribe en `/alerts`. Cada alerta se crea una sola vez. |
| `npm run backup` | Copia todas las colecciones a `backups/backup-<fecha>.json` (ignorado por git: contiene datos personales) |
| `npm run restore -- backups/<archivo>.json` | Restaura sin sobrescribir: solo crea los documentos que falten |

> Para practicar sin tocar la base real, prende el emulador (`npx firebase emulators:start --only firestore --project demo-primakit`) y en otra terminal define `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` antes de correr `seed`, `backup`, `restore` o `alerts`.

**Desplegar reglas e índices** a Firebase (después de editar `firestore.rules` o `firestore.indexes.json`):

```bash
npx firebase login
npx firebase deploy --only firestore
```

Los índices nuevos tardan unos minutos en construirse; mientras tanto, las consultas que los usan fallan.

## Cómo está construido

**Stack:** Expo SDK 58 (React Native 0.88, React 19.3) · Expo Router · TypeScript · Firebase 13 (Auth + Cloud Firestore) · `expo-secure-store` · Jest · Maestro.

```mermaid
flowchart TD
    UI["Pantallas (app/)"] --> H["Hooks (hooks/)"]
    H --> R["kitRepository (repositories/index.ts)"]
    R --> C["withOfflineCache<br/>copia de lecturas en el teléfono"]
    C --> F["createFirestoreKitRepository<br/>lecturas al servidor"]
    F -->|lee| DB[("Cloud Firestore<br/>+ Security Rules")]
    F -->|escribe| O["outbox<br/>cola cifrada en el teléfono"]
    O -->|sube cuando hay señal| DB
    S["Scripts del admin<br/>(Admin SDK, scripts/)"] --> DB
    L["Lógica pura (utils/)"] -.-> F
    L -.-> UI
```

**Ideas clave:**

- **Las pantallas no hablan con Firestore.** Usan `kitRepository`, que cumple la interfaz `KitRepository`. Hay dos implementaciones: la real (Firestore) y una en memoria (`memoryKitRepository`), que usan las pruebas.
- **La lógica vive en funciones puras** (`utils/`): reciben datos y devuelven un resultado, sin red ni fechas internas (la hora se inyecta). Por eso casi todo se prueba sin emulador.
- **Escribir nunca espera a la red.** Todo registro entra al *outbox* (`services/outbox.ts`): se valida, se guarda cifrado y se sube en orden. Los errores de red se reintentan; los rechazos del servidor se descartan y se cuentan.
- **Leer siempre pregunta al servidor** (`getDocsFromServer`). Si no responde en 8 s, `withOfflineCache` devuelve la última copia guardada.
- **El rol lo decide el servidor.** `SessionContext` lee el perfil de `/users/{uid}`. Sin señal reutiliza el último perfil confirmado, pero solo para decidir qué pantallas mostrar: las reglas revisan el rol real en cada escritura.
- **Archivos `.native.ts`:** Metro elige `lib/firebase.native.ts` y `lib/deviceStore.native.ts` en Android/iOS (Keystore/Keychain) y los `.ts` en la web (solo desarrollo, sin cifrado).

### Así viaja un registro

```mermaid
sequenceDiagram
    participant P as Pantalla
    participant O as Outbox (teléfono)
    participant F as Firestore
    P->>O: add(registro)
    O->>O: validateOutgoing + guardar cifrado
    O-->>P: guardado (al instante)
    O->>F: setDoc(id fijo, recordedAt, createdAt del servidor)
    alt sin señal
        F--xO: unavailable / timeout
        Note over O: queda pendiente, se reintenta
    else aceptado
        F-->>O: ok
        Note over O: sale de la cola
    else rechazado por las reglas (o ya existía)
        F--xO: permission-denied
        Note over O: se descarta y se cuenta
    end
```

## Base de datos (Cloud Firestore)

| Colección | Contenido | Lee | Escribe |
|---|---|---|---|
| `users/{uid}` | `email, name, role, active` | La propia persona y el admin | Admin |
| `kits/{id}` | `name, location, maxCount, active` | Usuarios activos | Admin |
| `items/{slug}` | Catálogo: `name, active` | Usuarios activos | Admin |
| `kitItems/{kit}_{item}` | `expectedQty, minQty` por botiquín | Usuarios activos | Admin |
| `movements/{id}` | Usos y reposiciones: `type, itemName, quantity, frap?, expiry?, note?` | Autor y admin | Autor, solo crear |
| `inventoryChecks/{id}` | Conteos: `userName, counts[], note?` | Usuarios activos (son el semáforo) | Autor, solo crear |
| `reports/{id}` | `type, description` | Admin | Autor, solo crear |
| `alerts/{id}` | Merma detectada por `npm run alerts` | Admin | Solo scripts |
| `auditLogs/{id}` | Cada corrida de `alerts` | Admin | Solo scripts |

Los registros (`movements`, `inventoryChecks`, `reports`) llevan `userId`, `createdAt` (hora del servidor) y `recordedAt` (hora del teléfono, nunca en el futuro). Nada se borra en ninguna colección: lo que se retira queda con `active = false`.

<details>
<summary><b>Reglas e índices: dónde mirar</b></summary>

- `firestore.rules`: deniega todo por defecto. Funciones clave: `activeUser()` (sesión y perfil activo), `hasRole()`, `isOwnNewRecord()` (el autor es quien escribe), `validMovement()`, `validRecordedAt()`. Cada `match` tiene un comentario con su regla.
- `firestore.indexes.json`: tres índices compuestos. `inventoryChecks (kitId, recordedAt desc)` para el último conteo de cada botiquín, y `movements` / `inventoryChecks (userId, recordedAt desc)` para Mi historial.
- Proyecto: `primakit-d779b` (`.firebaserc`), plan Spark, base `(default)` en `nam5`.

</details>

## Mapa de carpetas

```
app/            Pantallas (Expo Router: cada archivo es una ruta; los _layout.tsx definen la navegación)
  (auth)/         Sin sesión: login, error de login, recuperar contraseña
  (main)/         Con sesión: pestañas, detalle de botiquín, reportar, sincronización, guardado
components/     Piezas de interfaz reutilizables (Button, KitCard, Notice, SyncPill, ...)
constants/      Catálogo de 17 insumos, roles y tema de colores
context/        SessionContext: inicio de sesión, perfil y cierre de sesión
data/           Datos de ejemplo que usa `npm run seed` (la app no los lee)
hooks/          Carga de datos por pantalla, estado del outbox, cierre por inactividad
lib/            Conexión a Firebase y almacenamiento seguro (web y nativo)
repositories/   KitRepository: interfaz, versión Firestore, versión en memoria y caché sin conexión
services/       Outbox (cola sin conexión) y dónde se guarda
utils/          Lógica pura: validaciones, semáforo, avisos, merma, historial, política de seguridad
types/          Tipos compartidos
scripts/        Scripts de administración (Admin SDK) y e2e.js
__tests__/      Pruebas unitarias
rules-tests/    Pruebas de Security Rules (emulador)
.maestro/       Flujo E2E
.github/        CI (workflows/ci.yml) y Dependabot
```

<details>
<summary><b>Pantallas (códigos del diseño de la Etapa 2)</b></summary>

| Código | Archivo | Pantalla |
|---|---|---|
| M0 | `app/index.tsx` | Arranque: decide entre login y botiquines |
| M1 / M1e / M1b | `app/(auth)/login.tsx`, `login-error.tsx`, `recover.tsx` | Inicio de sesión, error, recuperar contraseña |
| M2 | `app/(main)/(tabs)/kits.tsx` | Botiquines (semáforo, búsqueda, filtros) |
| M3 | `app/(main)/kit/[id]/index.tsx` | Detalle del botiquín |
| M4 / M4b | `kit/[id]/count.tsx`, `count-summary.tsx` | Conteo físico y resumen antes de confirmar |
| M5 / M5e | `kit/[id]/take.tsx`, `take-error.tsx` | Tomar insumos y error de validación |
| M6 / M6e | `kit/[id]/restock.tsx`, `not-allowed.tsx` | Reponer y acción no permitida |
| M7 | `app/(main)/report.tsx` | Reportar problema |
| M8 | `app/(main)/(tabs)/history.tsx` | Mi historial |
| M9 | `app/(main)/sync.tsx` | Sincronización |
| M10 | `app/(main)/(tabs)/notifications.tsx` | Notificaciones |
| M11 | `app/(main)/saved.tsx` | Registro guardado |
| — | `app/(main)/(tabs)/account.tsx` | Cuenta y cerrar sesión |

</details>

## Pruebas

| Nivel | Comando | Dónde | Cuántas |
|---|---|---|---|
| Unitarias (Jest) | `npm test` | `__tests__/` | 147 |
| Security Rules (emulador) | `npm run test:rules` | `rules-tests/` | 40 |
| E2E (Maestro) | `npm run e2e` | `.maestro/` | 1 flujo |

Cada archivo de pruebas empieza con un comentario que explica qué protege, y cada grupo (`describe`) tiene el suyo.

<details>
<summary><b>Pruebas unitarias, archivo por archivo</b></summary>

| Archivo | Pruebas | Qué comprueba |
|---|---|---|
| `evaluateKitCheck.test.ts` | 15 | Conteo contra lo esperado: el caso TC-02 de Ken (diferencias, bajo mínimo, caducado, negativos) y casos límite |
| `validateUse.test.ts` | 8 | Tomar insumos: cantidad válida, no más de lo disponible, FRAP obligatorio en accidente |
| `validateRestock.test.ts` | 13 | Reponer: cantidad y caducidad `MM/AAAA` (formato, mes válido, no caducado) |
| `validateRecord.test.ts` | 19 | Un registro hostil o mal formado se rechaza con motivo (campos extra, tipos, fechas futuras, duplicados) |
| `validateOutgoing.test.ts` | 18 | Última revisión antes del outbox, con los mismos límites que las reglas |
| `kitRepository.test.ts` | 11 | Semáforo a partir del último conteo, botiquines retirados, conteos corruptos que no tumban la app |
| `cachedKitRepository.test.ts` | 6 | Lecturas sin señal desde la copia, servidor que no responde, borrado de copias al cerrar sesión |
| `outbox.test.ts` | 15 | Cola sin conexión: orden, persistencia al cerrar la app, idempotencia, descartes, límite de 50, validación |
| `history.test.ts` | 4 | Mi historial: solo lo propio, pendientes marcados y sin duplicados |
| `buildNotifications.test.ts` | 10 | Qué avisos se muestran y en qué orden (merma, crítico, bajo, revisión, sincronización) |
| `detectShrinkage.test.ts` | 13 | Merma: usos y reposiciones entre conteos, conteos manipulados |
| `securityPolicy.test.ts` | 15 | Freno de login (30 s → 15 min), datos editados en el teléfono, inactividad de 30 min |

</details>

<details>
<summary><b>Pruebas de Security Rules</b></summary>

Corren con `@firebase/rules-unit-testing` contra el emulador de Firestore, con el proyecto `demo-primakit` (nunca toca la nube).

| Archivo | Pruebas | Qué comprueba |
|---|---|---|
| `deny-all.test.ts` | 2 | Sin sesión no se lee ni se escribe nada |
| `roles.test.ts` | 12 | Permisos por rol, cuentas sin perfil o dadas de baja, nadie se da rol de admin |
| `records.test.ts` | 26 | Registros solo de creación, autor y nombre reales, campos y tamaños, `recordedAt`, historial propio, colecciones solo de servidor |

</details>

<details>
<summary><b>E2E con Maestro</b></summary>

Requisitos: Maestro CLI, `adb` y un emulador de Android con Expo Go.

1. Prende el emulador y espera a que `adb shell getprop sys.boot_completed` responda `1`.
2. `npm start` (deja esa terminal abierta).
3. En otra terminal: `npm run e2e`.

`scripts/e2e.js` detecta la IP de tu red local y se la pasa al flujo `.maestro/abrir-app.yaml`, que abre la app y comprueba la pantalla de inicio de sesión. En el emulador Android API 37, `10.0.2.2` y `127.0.0.1` no funcionaron desde Expo Go; por eso se usa la IP local.

</details>

## Integración continua y seguridad del repositorio

- **CI** (`.github/workflows/ci.yml`): en cada *push* a `main` y en cada *pull request* corre lint, typecheck, pruebas unitarias y pruebas de reglas (Node 24, Java 21, Firebase CLI 15.37). Solo tiene permiso de lectura y no usa llaves. Revisa el resultado en la pestaña **Actions**.
- **GitHub:** escaneo de secretos con *push protection*, alertas y actualizaciones de Dependabot (`.github/dependabot.yml`, semanal, agrupando Expo) y CodeQL.
- **Dependencias:** `overrides` en `package.json` obliga a `firebase` a usar `@grpc/grpc-js` ≥ 1.14.7. Las alertas moderadas restantes (`glob`, `minimatch`) están en herramientas de desarrollo y se explican en [SECURITY.md](SECURITY.md).
- **Nunca subas:** `.env`, llaves `.json` de cuentas de servicio ni la carpeta `backups/` (todo está en `.gitignore`). Para revisar el historial: `gitleaks git .`

## Problemas comunes

| Síntoma | Solución |
|---|---|
| "No se pudieron cargar los botiquines" justo después de un deploy | Los índices se están construyendo; espera unos minutos |
| Un registro aparece como "no se subió" en Sincronización | El servidor lo rechazó (reglas o rol) o ya existía; revisa las reglas y el rol del usuario |
| No puedo cerrar sesión | Hay registros pendientes: conéctate y espera a que se suban |
| `npm run add-user` dice que falta `PRIMAKIT_SERVICE_ACCOUNT` | Agrega la ruta completa de tu llave en `.env` |
| El emulador de Android aparece `offline` | Sigue arrancando; espera `sys.boot_completed = 1` |
| `npm run test:rules` falla al iniciar | Revisa Java 21 y `firebase --version`; cierra otro emulador que use el puerto 8080 |
| Sin acceso tras iniciar sesión | La cuenta no tiene perfil activo en `users/{uid}`; créala con `add-user` |
