# Mañana, mejor — Guía del proyecto para Claude

PWA para personas con enfermedades neurodegenerativas (foco inicial: **Esclerosis Múltiple**, diseñada para escalar a **ELA**). Combina un registro diario de menos de 30 segundos con datos meteorológicos automáticos para generar **predicciones individuales y explicables** del día de mañana, y hace visible el **coste económico oculto** de la enfermedad.

**Fuente de verdad funcional: @SPEC.md.** Si el código y la SPEC no coinciden, manda la SPEC. Cualquier cambio de contrato (esquema de BD, endpoints, features del modelo, ámbitos de consentimiento) se hace **primero en SPEC.md** y después en el código.

> Estado actual: fase de especificación. Todavía no hay código de la aplicación.

---

## 1. Stack tecnológico

| Capa | Tecnología | Notas |
|---|---|---|
| Frontend | React 18 + TypeScript (strict) + Vite | SPA instalable |
| PWA | `vite-plugin-pwa` (Workbox) | Funciona offline; el check-in se guarda en cola local |
| Estado / datos | TanStack Query + Dexie (IndexedDB) | Dexie solo para la cola offline y la caché |
| Estilos | Tailwind CSS con tokens propios en `tokens.css` | Prohibido usar colores o tamaños fuera de los tokens |
| Tipografía | Atkinson Hyperlegible, alojada en el propio proyecto | Sin dependencia de CDN, para que funcione offline |
| Gráficos | Recharts | Siempre acompañados de una tabla o un resumen en texto |
| i18n | `i18next` | `es` por defecto; preparado para `ca`, `eu`, `gl` y `en` |
| Backend | Python 3.12 + FastAPI + Pydantic v2 | Gestor de paquetes: `uv` |
| ORM / BD | SQLModel (SQLAlchemy 2) + **SQLite** | Migraciones con Alembic |
| Meteorología | Open-Meteo (forecast, archive y geocoding) mediante `httpx` | Sin clave de API; atribución CC BY 4.0 visible en la UI |
| ML | scikit-learn (RandomForest + calibración) + **SHAP** (TreeExplainer) | pandas y numpy; modelos guardados con `joblib` |
| Exportación | `reportlab` (PDF) + JSON + CSV | |
| Autenticación | `argon2-cffi` + JWT (PyJWT) en cookie httpOnly | |
| Tests | `pytest` (back) · Vitest + Testing Library + `jest-axe` (front) · Playwright (e2e) | |
| Calidad | `ruff` (lint y formato) · ESLint + Prettier + `eslint-plugin-jsx-a11y` | |

No añadas dependencias fuera de esta tabla sin justificarlo en el PR o en la conversación.

---

## 2. Estructura de carpetas

```
tomorrow-better/
├── CLAUDE.md
├── SPEC.md
├── README.md
├── frontend/
│   ├── public/                  # iconos PWA, fuentes locales
│   ├── src/
│   │   ├── app/                 # router, providers, layout, service worker
│   │   ├── components/ui/       # BigButton, ChoiceList, StepScreen, RiskCard… (accesibles)
│   │   ├── features/
│   │   │   ├── onboarding/      # alta, consentimiento por capas, localidad
│   │   │   ├── checkin/         # registro diario (módulo 1)
│   │   │   ├── progress/        # jardín / gamificación amable
│   │   │   ├── prediction/      # "Mañana" + factores explicados (módulo 3)
│   │   │   ├── insights/        # "Lo que he aprendido de ti"
│   │   │   ├── costs/           # gastos, expedientes, coste oculto (módulo 4)
│   │   │   └── privacy/         # consentimientos, exportación, borrado (módulo 5)
│   │   ├── lib/                 # cliente API, cola offline, fechas, formato €
│   │   ├── locales/es.json      # TODOS los textos de la UI
│   │   └── styles/tokens.css    # colores, tamaños, espaciados (única fuente)
│   ├── tests/
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/                # config, db, seguridad, dependencias de consentimiento
│   │   ├── models/              # tablas SQLModel
│   │   ├── schemas/             # DTOs Pydantic (request / response)
│   │   ├── api/v1/              # routers: auth, checkins, weather, predictions, costs, consents, exports
│   │   ├── services/            # weather, burden, gamification, costs, exports, anonymizer
│   │   └── ml/                  # features.py, labels.py, train.py, predict.py, explain.py, insights.py, registry.py
│   ├── synthetic/               # profiles.py, weather_source.py, generator.py, load_db.py
│   ├── alembic/
│   ├── tests/
│   └── pyproject.toml
├── data/                        # .gitignore: app.db, models/, synthetic/, weather_cache/
└── scripts/                     # utilidades de desarrollo y demo
```

---

## 3. Comandos (previstos)

```bash
# Backend
cd backend && uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
uv run pytest
uv run ruff check . && uv run ruff format --check .

# Datos sintéticos + modelo global
uv run python -m synthetic.generator --patients 200 --days 365 --seed 42
uv run python -m synthetic.load_db --demo-user demo@manana.local --profile heat_sensitive
uv run python -m app.ml.train --scope global

# Frontend
cd frontend && npm install
npm run dev            # proxy /api -> localhost:8000
npm run test
npm run lint
npx playwright test
```

---

## 4. Reglas de accesibilidad UI/UX (obligatorias, sin excepciones)

Los usuarios pueden tener **temblor, espasticidad, fatiga cognitiva, visión borrosa, nistagmo o neuritis óptica**. Cada pantalla tiene que poder usarse con un solo dedo poco preciso y con poca energía.

1. **Objetivos táctiles de 56×56 px como mínimo** (CSS px) y **16 px de separación como mínimo** entre controles interactivos. Las acciones principales ocupan todo el ancho y se colocan en la zona del pulgar, en la parte inferior.
2. **Cero sliders.** Tampoco se permiten *drag & drop*, gestos que solo funcionen deslizando, pulsación larga, doble toque, pellizco ni controles giratorios. Todas las entradas son **botones grandes de opción discreta** (máximo 5 opciones por pregunta, en lista vertical).
3. **Contraste AAA**: texto normal ≥ 7:1; texto grande y bordes de controles ≥ 4,5:1. Las parejas de colores válidas están definidas en `tokens.css`; no se inventan colores nuevos.
4. **El color nunca es el único canal.** Cada estado (seleccionado, riesgo, error) lleva también texto, icono y forma o borde. No se usa la semántica rojo/verde; el riesgo se expresa con palabras.
5. **Tipografía**: base de 18 px, nunca menos de 16 px, interlineado de 1,5 y Atkinson Hyperlegible. La interfaz debe seguir funcionando al 200 % de zoom y con el tamaño de letra grande del sistema.
6. **Una pregunta por pantalla** en el check-in, con un indicador de progreso en texto («Pregunta 2 de 6»). El botón «Atrás» está siempre visible.
7. **Protección frente al temblor**: se ignoran los toques durante 300 ms después de cada cambio de pantalla y se filtran los toques repetidos sobre el mismo control. El avance automático tras elegir una opción es configurable, y antes de guardar se muestra un resumen editable.
8. **Sin límites de tiempo.** No hay temporizadores, el contenido no avanza solo sin acción del usuario y no hay toasts que desaparezcan con información crítica. «Deshacer» está disponible al menos 10 s y también desde el historial.
9. **Lenguaje claro** (lectura fácil): frases cortas, sin tecnicismos ni jerga estadística. Para la probabilidad se usan palabras («baja / media / alta»), no decimales.
10. **Lector de pantalla**: HTML semántico, `aria-label` en todos los iconos, foco visible de al menos 3 px, orden de foco lógico y `lang="es"`. Cada gráfico tiene una alternativa en texto o tabla.
11. Se respetan `prefers-reduced-motion` y `prefers-color-scheme`, y existe un modo de alto contraste propio en Ajustes.
12. Las **acciones destructivas** (borrar un registro, revocar un consentimiento, borrar la cuenta) se confirman en una pantalla aparte con botones de igual tamaño y texto explícito.
13. Los **textos nunca se escriben a mano en los componentes**: todos viven en `locales/es.json`.

Verificación: `jest-axe` en cada componente de `components/ui/`, un test e2e del check-in (≤ 8 toques y < 30 s) y Lighthouse Accessibility ≥ 95.

## 5. Tono y gamificación amable

- **Nunca punitiva.** No hay rachas que se pierdan, ni contadores en rojo, ni mensajes de culpa. Se cuentan los días registrados en total o en el mes, no los consecutivos.
- La metáfora del **jardín** solo crece: una planta nunca se marchita. Existe un registro mínimo de 1 toque («Hoy no tengo fuerzas») que cuenta igual.
- Como máximo un recordatorio al día, a la hora que elija el usuario, y se puede desactivar.
- Las predicciones usan **lenguaje asociativo, no causal**: «En tus datos, los días de calor suelen ir seguidos de más fatiga», nunca «El calor te causa fatiga».
- **No es un producto sanitario ni da diagnósticos.** No se dan recomendaciones clínicas ni sobre medicación. Las sugerencias solo hablan de factores modificables (descanso, planificar actividad, evitar el calor) y siempre de forma opcional.

## 6. Reglas de ML

- **Sin fuga temporal**: las features del día *t+1* usan datos hasta *t* más la **previsión** meteorológica para *t+1*. En entrenamiento se usa la observación de *t+1* como sustituto de la previsión y queda documentado.
- La validación siempre es temporal (`TimeSeriesSplit`) para los modelos personales y **por paciente** (`GroupKFold`) para el global. No se hace *shuffle* aleatorio.
- Toda predicción mostrada lleva sus **3 factores principales según SHAP**, la **confianza** (en función de los días de datos) y si viene del modelo global o del personal.
- El modelo global se entrena **solo con datos sintéticos** en el MVP, y la UI lo indica. Los datos sintéticos (`source='synthetic'`) nunca se mezclan con datos reales en el entrenamiento personal.
- Las features y sus frases en lenguaje natural se versionan (`FEATURE_SET_VERSION`) junto con el modelo.

## 7. Privacidad y seguridad

- Los datos de salud son categoría especial (art. 9 RGPD): **minimización por defecto**.
- **Cada endpoint que use datos comprueba en el servidor el consentimiento correspondiente** (dependencia FastAPI `require_consent(scope)`). Que la UI oculte un botón no es suficiente.
- **Nunca** se escriben en los logs datos de salud, importes, notas libres ni el email. Los logs solo llevan IDs y códigos de evento.
- A Open-Meteo solo se envían **coordenadas redondeadas a 2 decimales**, sin ningún identificador del usuario. El tiempo se cachea por ubicación, no por usuario.
- No hay analítica de terceros, píxeles ni CDNs en tiempo de ejecución.
- Exportaciones, enlaces compartidos y cambios de consentimiento se registran en `audit_log`.
- El borrado de cuenta es real (`ON DELETE CASCADE` + borrado de los modelos personales en disco).

## 8. Convenciones de código

- **Código, identificadores, commits y comentarios en inglés.** La UI, la documentación de producto y la SPEC van en español.
- Dinero: **enteros en céntimos** (`amount_cents`) y formato `Intl.NumberFormat('es-ES', {style:'currency', currency:'EUR'})`.
- Fechas: el check-in usa la **fecha local** `YYYY-MM-DD` según la zona horaria del usuario. Los timestamps se guardan en UTC ISO 8601.
- La API vive bajo `/api/v1`, en JSON y `snake_case`, con errores `{"detail": ...}`. Los tipos TS del cliente se generan desde OpenAPI (`openapi-typescript`).
- Python: type hints obligatorios y funciones puras en `ml/` y `services/`, sin acceso a FastAPI.
- TypeScript: `strict`, sin `any`. Cada componente de `components/ui/` tiene su test de accesibilidad.

## 9. Definición de «hecho»

Un cambio está terminado cuando:
1. cumple su criterio de aceptación en SPEC.md;
2. los tests pasan (`pytest`, `vitest`) y lint está limpio;
3. no rompe ninguna regla de la §4;
4. no añade textos fuera de `locales/`;
5. si toca datos personales, comprueba el consentimiento y no los escribe en logs.
