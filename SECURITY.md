# Seguridad de PrimaKit

PrimaKit es un proyecto final escolar con costo $0 (plan Spark de Firebase). Lo que el plan gratuito no incluye se
**simula en código** y queda documentado abajo como riesgo aceptado. Todo lo que dice este documento se puede
comprobar en el código y en las pruebas que se indican.

## Reportar una vulnerabilidad

No abras un *issue* público. Usa **Security → Report a vulnerability** en este repositorio de GitHub (reporte
privado). Incluye los pasos para reproducirla y qué datos expone.

## Modelo de amenazas (STRIDE)

| Amenaza | Ejemplo | Defensa | Dónde | Prueba |
|---|---|---|---|---|
| **S**uplantación | Probar contraseñas hasta adivinar | Freno en el teléfono: 5 intentos → espera de 30 s que se duplica (máx. 15 min). Firebase Auth también limita en su servidor | `utils/securityPolicy.ts`, `app/(auth)/login.tsx` | `__tests__/securityPolicy.test.ts` |
| | Saber qué correos tienen cuenta | Mismo mensaje para cualquier error de inicio de sesión y de recuperación | `app/(auth)/login.tsx`, `app/(auth)/recover.tsx` | — |
| | Registrarse solo | No hay registro: el admin invita con `npm run add-user`; una cuenta sin perfil no lee nada | `scripts/add-user.mjs`, `firestore.rules` (`activeUser`) | `rules-tests/roles.test.ts` |
| | Guardar registros a nombre de otro | `userId == request.auth.uid` y `userName == profile().name` | `firestore.rules` (`isOwnNewRecord`) | `rules-tests/records.test.ts` |
| **T**ampering (manipulación) | Editar o borrar un registro | Registros *append-only*: solo `create`; nada se borra en ninguna colección | `firestore.rules` | `rules-tests/records.test.ts` |
| | Campos extra (`role: administrador`) o valores fuera de rango | Lista blanca de campos (`hasOnly`) y límites en el servidor; la misma revisión en el teléfono antes del buzón | `firestore.rules`, `utils/validateOutgoing.ts`, `utils/validateRecord.ts` | `rules-tests/records.test.ts`, `__tests__/validateOutgoing.test.ts`, `__tests__/validateRecord.test.ts` |
| | Fechas falsas | `createdAt` lo pone el servidor; `recordedAt` no puede estar en el futuro (5 min de margen) | `firestore.rules` (`validRecordedAt`) | `rules-tests/records.test.ts` |
| | Editar los datos guardados en el teléfono | Al leerlos se revisan; lo corrupto o raro se ignora | `services/pendingStore.ts`, `utils/securityPolicy.ts` (`parseThrottle`) | `__tests__/outbox.test.ts`, `__tests__/securityPolicy.test.ts` |
| | Insumos que desaparecen sin registro | Detector de merma: conteo anterior − usos + reposiciones vs. conteo nuevo; los conteos con valores inválidos se reportan | `utils/detectShrinkage.ts`, `scripts/alerts.mjs` | `__tests__/detectShrinkage.test.ts` |
| **R**epudio | "Yo no registré eso" | Cada registro lleva autor y hora del servidor y no se puede cambiar; cada corrida de alertas deja huella en `auditLogs` | `firestore.rules`, `scripts/alerts.mjs` | `rules-tests/records.test.ts` |
| **I**nformation disclosure (divulgación) | Leer folios FRAP de otros | Cada quien lee solo sus `movements`; `reports`, `alerts` y `auditLogs` solo el admin | `firestore.rules` | `rules-tests/records.test.ts`, `rules-tests/roles.test.ts` |
| | Robar la sesión o los pendientes del teléfono | Sesión y pendientes cifrados en Android Keystore / iOS Keychain (`expo-secure-store`) **(R1)** | `lib/firebase.native.ts`, `lib/secureStorage.ts`, `lib/deviceStore.native.ts` | — |
| | Teléfono compartido de la brigada | Al cerrar sesión se borran perfil y copias sin conexión; tras 30 min en segundo plano se pide iniciar sesión otra vez | `context/SessionContext.tsx`, `hooks/useInactivityLock.ts` | `__tests__/cachedKitRepository.test.ts`, `__tests__/securityPolicy.test.ts` |
| | Llaves o contraseñas en el repositorio | `.env` y llaves de servicio en `.gitignore`; la llave del admin vive fuera del repo; *push protection* y escaneo de secretos de GitHub | `.gitignore`, `scripts/admin.mjs` | `gitleaks git .` |
| **D**enial of service | Llenar el teléfono o la base con datos | Máximo 50 pendientes; notas ≤ 500, conteos ≤ 100 insumos, cantidades 1–100 | `services/outbox.ts`, `firestore.rules` | `__tests__/outbox.test.ts`, `rules-tests/records.test.ts` |
| | Un dato corrupto que tumbe la app de todos | Lo leído de la base no se cree: un conteo inválido marca el botiquín "Conteo inválido · revisar" | `utils/summarizeKit.ts` | `__tests__/kitRepository.test.ts` |
| **E**levation of privilege | Darse rol de admin | El rol vive en `/users/{uid}` y solo el admin lo escribe; el perfil guardado en el teléfono solo decide qué pantallas se ven **(R2)** | `firestore.rules`, `context/SessionContext.tsx` | `rules-tests/roles.test.ts` |
| | Voluntario que repone | La pantalla lo bloquea y el servidor lo rechaza | `constants/roles.ts`, `firestore.rules` | `rules-tests/roles.test.ts` |
| | Cuenta dada de baja | `active: false`, cuenta deshabilitada y sesiones revocadas | `scripts/deactivate-user.mjs`, `firestore.rules` | `rules-tests/roles.test.ts` |

## Riesgos aceptados

| Riesgo | Por qué se acepta | Qué lo mitiga |
|---|---|---|
| Sin **App Check** | Requiere compilar la app (EAS) con Play Integrity / App Attest; la demo usa Expo Go | La API key de Firebase es pública por diseño; el acceso lo controlan Auth y las Security Rules |
| Sin **Cloud Functions** (plan Spark) | Son de pago | Las alertas de merma las genera el admin con `npm run alerts` en su computadora (lugar de confianza); la lógica es una función pura que se podría mover a una Cloud Function |
| Sin **push** con la app cerrada | Necesita Cloud Functions y un build propio | Los avisos se calculan en el teléfono al abrir la app (`utils/buildNotifications.ts`) |
| Versión **web** sin cifrado | `localStorage` no está cifrado | La web es solo para desarrollo; en Android/iOS se usa el Keystore/Keychain |
| El freno de inicio de sesión vive en el teléfono | En un teléfono *rooteado* se puede borrar | Firebase Auth limita intentos en su servidor |
| Alertas moderadas de `npm audit` en `glob` y `minimatch` | Vienen dentro de herramientas (Jest, ESLint, Expo CLI) y el único arreglo que propone npm es bajar de versión mayor (`npm audit fix --force`), lo que rompería Expo 58 | Solo corren en la computadora de quien desarrolla, no van dentro de la app, y requieren que el atacante controle los patrones de archivos. Dependabot avisará cuando exista un arreglo compatible |
| GitHub Actions fijadas por versión (`@v4`), no por *commit* | Más fácil de mantener para el equipo | Permisos mínimos (`contents: read`) y sin secretos en el flujo |

## Prácticas del repositorio

- **CI** (`.github/workflows/ci.yml`): lint, tipos, pruebas unitarias y pruebas de Security Rules en cada *push* a `main` y en cada *pull request*. Usa el emulador con un proyecto `demo-`, sin llaves.
- **Dependencias**: `overrides` en `package.json` obliga a `firebase` a usar `@grpc/grpc-js` 1.14.7 o mayor, que corrige dos alertas altas (la app de Android/iOS no usa gRPC; lo usan las pruebas y scripts en Node).
- **GitHub**: escaneo de secretos con *push protection* y alertas/actualizaciones de Dependabot (`.github/dependabot.yml`).
- Antes de entregar: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rules`, `npm audit` y `gitleaks git .`.
