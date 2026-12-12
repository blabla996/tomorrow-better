# Mejórate — Guía para Claude

**Mejórate** es una PWA (app web instalable en el móvil) para personas con **Esclerosis Múltiple** (preparada para ampliarse a **ELA**). Ofrece:

1. un registro diario en menos de 30 segundos;
2. una racha amable con una recompensa económica simulada;
3. datos del tiempo automáticos;
4. una agenda propia con lo que hay mañana, para reorganizarse;
5. el coste económico oculto de la enfermedad;
6. privacidad con consentimiento granular;
7. el **riesgo de fatiga de mañana** con sus motivos: modelo base del equipo sobre una pulsera simulada, más una capa personal que cuenta en el historial de cada persona (SPEC §4).

**Fuente de verdad: @SPEC.md.** Si el código y la SPEC no coinciden, manda la SPEC. Cualquier cambio de contrato (tablas, endpoints, reglas de la racha, consentimientos) se escribe **primero en SPEC.md**.

> Estado: MVP construido, predicción incluida. Se prueba en el móvil siguiendo el README.

---

## 0. Contexto del equipo: cómo trabajar

- Es un **MVP de hackathon** con **día y medio** de plazo, no un producto industrial. Se prioriza que funcione la demo de principio a fin. Si algo no cabe, se recorta según SPEC §11.
- **La demo se hace en un móvil Android** (Chrome) con la app instalada como PWA. Todo se prueba también a tamaño de móvil.
- **No hagas commits ni push.** El equipo los hace.
- El equipo es **pequeño y con poca experiencia** en estas tecnologías. Por eso:
  - Escribe **código simple y explícito**. Nada de abstracciones prematuras, metaprogramación ni patrones complejos.
  - Haz **pasos pequeños** que se puedan probar: al terminar cada uno, indica qué comando ejecutar para verlo funcionar.
  - Cuando introduzcas algo nuevo (un hook, una dependencia de FastAPI, una migración), **explícalo en 2–3 frases** en la conversación.
  - Antes de añadir una librería que no esté en la tabla del §1, **pregunta**.
  - Si hay una decisión de producto que no está en la SPEC, **pregunta antes de decidir**.
- Las reglas de frontend están en el §4 (incluido el uso de `rem`). La identidad visual (colores y logo) está en SPEC §13.

---

## 1. Stack

| Capa | Tecnología | Notas |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite | `strict: true` |
| PWA | `vite-plugin-pwa` | Instalable; la app se abre sin conexión |
| Datos en el cliente | TanStack Query | Cola offline del check-in en `localStorage` |
| Rutas | React Router | |
| Estilos | Tailwind CSS + `src/styles/tokens.css` | Colores y tamaños solo desde los tokens; tamaños en `rem` |
| Tipografía | Atkinson Hyperlegible (archivos locales en `public/fonts`) | |
| Textos | `react-i18next` con `src/locales/es.json` | Ningún texto escrito a mano en los componentes |
| Gráficos | Recharts | Siempre acompañados de un texto o una tabla |
| Voz | `speechSynthesis` + `SpeechRecognition` del navegador | Gratis, sin librerías ni keys. Requiere el consentimiento `voice_assistant` (en Chrome, Google transcribe el audio) |
| Backend | Python 3.12 + FastAPI + Pydantic v2 | Gestor de paquetes: `uv` |
| BD | SQLite + SQLModel | Sin Alembic en el MVP: `create_all` + script de *seed* |
| Tiempo | Open-Meteo vía `httpx` | Sin clave de API |
| Calendario | Agenda propia en la BD (tabla `events`) | Sin integraciones externas en el MVP; exportación `.ics` opcional (SPEC §5) |
| Servir la app | FastAPI sirve el build del frontend (`frontend/dist`) | Un solo puerto (8000) para la demo en el móvil |
| Auth | `argon2-cffi` + JWT (`PyJWT`) en cookie httpOnly | |
| Tests | `pytest` (back) · Vitest + Testing Library (front) | |
| Calidad | `ruff` (back) · ESLint + Prettier + `eslint-plugin-jsx-a11y` (front) | |
| ML | Modelo `HRV_6h_XGBoost` del equipo (`model/`) con `scikit-learn`, `xgboost`, `joblib` y `numpy` | **Versiones fijadas** (`==`) en `pyproject.toml`: con otras el `.joblib` puede no cargar. No se reentrena. Sin LLM |

---

## 2. Estructura

```
tomorrow-better/
├── CLAUDE.md · SPEC.md · README.md
├── frontend/
│   ├── public/                 # icons/ (logo.svg, logo-maskable.svg, PNG), fonts/
│   └── src/
│       ├── app/                # router, layout, providers
│       ├── components/ui/      # BigButton, ChoiceList, StepScreen, ConfirmScreen…
│       ├── features/
│       │   ├── onboarding/     # alta, consentimientos, municipio
│       │   ├── checkin/        # registro diario
│       │   ├── streak/         # racha y hucha
│       │   ├── tomorrow/       # pantalla «Mañana»: riesgo de fatiga + tiempo + agenda
│       │   ├── wearable/       # Ajustes → Mi pulsera (simulada)
│       │   ├── calendar/       # agenda: crear/mover/cancelar actividades
│       │   ├── costs/          # gastos, ayudas, coste oculto
│       │   └── privacy/        # consentimientos, exportar, borrar cuenta
│       ├── lib/                # api.ts, offlineQueue.ts, dates.ts, money.ts
│       ├── locales/es.json
│       └── styles/tokens.css
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py · db.py · security.py · consent.py
│   │   ├── models/             # tablas SQLModel
│   │   ├── schemas/            # modelos Pydantic de entrada/salida
│   │   ├── routers/            # auth, checkins, streak, weather, prediction, events, costs, me
│   │   ├── services/           # streak.py, weather.py, costs.py, calendar.py, prediction.py, wearable.py
│   │   └── ml/                 # hrv_model.py: carga el modelo base de model/
│   ├── scripts/seed_demo.py
│   ├── tests/
│   └── pyproject.toml
├── model/                      # modelo base HRV_6h_XGBoost, demo_wearable.csv, build_features.py (ver su README)
├── Dataset.zip                 # dataset de investigación (2,9 GB), en .gitignore; solo para regenerar model/demo_wearable.csv
└── data/                       # en .gitignore: app.db
```

---

## 3. Comandos

```bash
# Backend
cd backend
uv sync
uv run python -m scripts.seed_demo          # crea la BD y el usuario demo
uv run uvicorn app.main:app --reload --port 8000
uv run pytest
uv run ruff check . ; uv run ruff format .

# Frontend
cd frontend
npm install
npm run dev        # http://localhost:5173, proxy /api -> :8000
npm run test
npm run lint
npm run build      # genera frontend/dist, que sirve FastAPI en :8000

# Demo en el móvil (ver README)
cloudflared tunnel --url http://localhost:8000
```

Variables de entorno en `backend/.env` (nunca se sube a git; hay un `.env.example`): `JWT_SECRET`, `COOKIE_SECURE=true|false` (`false` solo para probar por Wi-Fi con `http://`), `DEMO_WEATHER=true|false` (si es `true`, el usuario demo ve un tiempo fijo con una subida de 8 °C mañana, para que la demo no dependa de Open-Meteo) y, opcional, `FRONTEND_DIST` (por defecto `../frontend/dist`).

**Servir la SPA desde FastAPI**: las rutas `/api/v1/*` van primero. Después se montan los archivos estáticos de `frontend/dist`, y cualquier otra ruta GET devuelve `index.html`, para que funcione recargar en rutas como `/manana`. `sw.js` y `manifest.webmanifest` se sirven con su `Content-Type` correcto y sin caché agresiva.

---

## 4. Accesibilidad (obligatoria)

Los usuarios pueden tener temblor, fatiga, visión borrosa o niebla mental. Cada pantalla tiene que poder usarse **con un dedo poco preciso y con poca energía**.

0. **Unidades en `rem`, nunca en `px`**, para tamaños de letra, alturas de controles y espaciados. Así la interfaz crece cuando el usuario sube el tamaño de letra del sistema. El modo «letra grande» de Ajustes solo cambia el `font-size` de `<html>` (p. ej. `125%`). No se fija nunca el `font-size` de `<html>` en `px`. Se admite `px` solo en bordes (`1px`–`3px`) y en el contorno del foco. Las equivalencias de esta sección suponen 1 rem = 16 px.
1. **Objetivos táctiles de `3.5rem` × `3.5rem` (56 px) como mínimo** y **`1rem` (16 px) de separación** entre controles. La acción principal ocupa todo el ancho y está abajo, en la zona del pulgar.
2. **Prohibido**: sliders, *drag & drop*, gestos de deslizar, pulsación larga, doble toque, pellizco y *pickers* de rueda. Las entradas se hacen con **botones grandes de opción**, como máximo 5 por pregunta y en lista vertical.
3. **Contraste ≥ 7:1** en el texto normal y ≥ 4,5:1 en el texto grande y los bordes. Solo se usan los colores de `tokens.css`.
4. **El color nunca es el único canal**: cada estado lleva también texto e icono. El riesgo se dice con palabras.
5. Texto base de **`1.125rem` (18 px)**, nunca menos de `1rem`, interlineado de 1,5 y Atkinson Hyperlegible. La interfaz funciona al 200 % de zoom y con la letra del sistema al máximo.
6. **Check-in con una pregunta por pantalla**, progreso en texto («Pregunta 2 de 6») y botón «Atrás» siempre visible.
7. **Protección frente al temblor**: se ignoran los toques durante 300 ms después de cada cambio de pantalla y se filtran los toques dobles sobre el mismo control.
8. **Sin límites de tiempo** y sin toasts que desaparezcan con información importante.
9. **Lenguaje claro**: frases cortas y sin tecnicismos.
10. **HTML semántico**, `aria-label` en los iconos, foco visible de 3 px y `lang="es"`.
11. Las **acciones destructivas** (borrar, cancelar un evento, revocar un consentimiento) se confirman en una pantalla aparte con dos botones del mismo tamaño y texto explícito.

## 5. Tono

- Amable y sin culpa. La racha **nunca se pierde por un día malo**: el registro de 1 toque «Hoy no tengo fuerzas» cuenta igual, y hay días de margen (SPEC §2).
- Nunca aparece el texto «has perdido tu racha». Si se baja de nivel, se dice en positivo y sin rojo.
- **No es un producto sanitario.** No se dan consejos médicos ni sobre medicación.
- La predicción usa lenguaje **asociativo**: «En tus datos, las subidas fuertes de temperatura suelen ir seguidas de más fatiga». Nunca causal.

## 6. Privacidad (versión MVP)

- Los datos de salud son sensibles: se pide **lo mínimo**.
- **Cada endpoint comprueba en el servidor el consentimiento** que necesita (`Depends(require_consent("scope"))`). Que la UI oculte un botón no basta.
- **Nunca** se escriben en los logs datos de salud, importes, títulos de eventos del calendario, emails ni tokens.
- A Open-Meteo solo se envían **coordenadas redondeadas a 2 decimales**.
- Los títulos de los eventos de la agenda pueden revelar datos de salud («Neurólogo»): se tratan como datos de salud (no aparecen en logs y se borran con la cuenta).
- Las lecturas de la pulsera (`wearable_windows`) y las estimaciones de fatiga son datos de salud: no van a logs y se borran al revocar `wearable` o al borrar la cuenta. `Dataset.zip` (datos de investigación) **nunca** se sube a git.
- El programa de recompensa **no comparte datos de salud**: solo el número de días registrados (SPEC §2.4).

## 7. Convenciones de código

- **Código, identificadores, comentarios y commits en inglés.** La UI, la SPEC y la documentación de producto van en español.
- Dinero: **enteros en céntimos** (`amount_cents`); en el frontend se formatea con `Intl.NumberFormat('es-ES', {style: 'currency', currency: 'EUR'})`. Prohibido usar `float` para dinero.
- Fechas: los días del usuario en formato `YYYY-MM-DD` en su zona horaria (`Europe/Madrid` por defecto). Los timestamps en UTC ISO 8601.
- API bajo `/api/v1`, JSON en `snake_case`, errores con la forma `{"detail": ...}`.
- Python: type hints en todas las funciones. La lógica de negocio va en `services/` como **funciones puras** con tests; los routers solo validan y llaman.
- TypeScript: sin `any`.

## 8. Definición de «hecho»

1. Cumple el criterio de aceptación de la SPEC.
2. `pytest` y `vitest` pasan y el lint está limpio.
3. Respeta el §4 (accesibilidad) y los textos están en `es.json`.
4. Si toca datos personales, comprueba el consentimiento y no los escribe en logs.
5. Se puede enseñar en la demo, en el móvil Android, con el usuario de `seed_demo`.
