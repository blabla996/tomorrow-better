# SPEC — Mejórate (MVP de hackathon)

Versión 0.5 · 2026-12-12 · Plazo: día y medio · Demo: móvil Android (Chrome, PWA instalada)

---

## 0. Visión

**Problema.** Las personas con Esclerosis Múltiple (EM) tienen síntomas que cambian de un día para otro (fatiga, hormigueo, visión, equilibrio…). Esos cambios dependen de factores que varían entre personas: calor, cambios bruscos de tiempo, sueño, estrés o esfuerzo. Además, asumen gastos que nadie ve mientras esperan las ayudas públicas.

**Propuesta.** Una PWA que:
1. recoge en **menos de 30 s** cómo ha ido el día;
2. premia la constancia con una **racha amable** y una **ayuda económica por constancia** (simulada en el MVP);
3. añade sola los **datos del tiempo**;
4. tiene una **agenda propia** y muestra lo que hay mañana junto al tiempo previsto, para que la persona pueda **mover o cancelar** actividades si mañana pinta mal;
5. **estima el riesgo de fatiga de mañana y sus motivos**, con una pulsera (simulada en el MVP), el historial de la persona y el tiempo previsto (§4);
6. registra **gastos y ayudas** y calcula el coste asumido antes de cobrarlas;
7. protege los datos con **consentimiento granular** y está diseñada para poder donar datos a la investigación.

**Usuarios.** Persona con EM (principal). En el futuro, personas con ELA.

**No es un producto sanitario**, no diagnostica y no sustituye al neurólogo. Se avisa en el onboarding.

**Fuera del MVP**: wearables reales (en el MVP la pulsera es simulada con datos de investigación, §4.3), historia clínica, app nativa, pagos reales, sincronización con Google/Outlook/Apple Calendar, multiusuario familiar, catálogo de ELA (solo se deja preparado).

---

## 1. Registro diario (< 30 s)

### 1.1 Flujo

Desde Inicio, un único botón principal: **«¿Cómo ha ido hoy?»**.

| # | Pantalla | Opciones (botones grandes, lista vertical) | Campo |
|---|---|---|---|
| 0 | Atajos | **«Igual que ayer»** · **«Hoy no tengo fuerzas»** · «Empezar» | `mode` |
| 1 | Estado general | 1 Muy mal · 2 Mal · 3 Regular · 4 Bien · 5 Muy bien | `overall` |
| 2 | Fatiga | 0 Nada · 1 Poca · 2 Moderada · 3 Mucha · 4 Agotador/a | `fatigue` |
| 3 | Sueño anoche | 1 Mal · 2 Regular · 3 Bien | `sleep_quality` |
| 4 | Estrés hoy | 1 Bajo · 2 Medio · 3 Alto | `stress` |
| 5 | Actividad física | 0 Nada · 1 Ligera · 2 Moderada · 3 Intensa | `activity` |
| 6 | Síntomas | Botones de selección múltiple del catálogo (§1.2) + «Ninguno destacado» + «Continuar» | `symptoms[]` |
| 7 | Resumen | Lista editable (cada fila vuelve a su pantalla) + **«Guardar»** | — |

- **«Igual que ayer»** copia el último registro de los 3 días anteriores y abre el Resumen: **2 toques**.
- **«Hoy no tengo fuerzas»** guarda `mode='minimal'` sin más preguntas: **1 toque**. Cuenta para la racha.
- Modo completo: **≤ 8 toques**.
- Al elegir una opción se pasa solo a la siguiente pantalla (tras los 300 ms de protección).
- Cada opción es un `<button aria-pressed>` con texto (y un icono si ayuda).
- Se guardan `duration_ms` y `tap_count` para medir el objetivo de 30 s. No se muestran al usuario.

### 1.2 Catálogo de síntomas (EM v1)

| code | Etiqueta | Condiciones |
|---|---|---|
| `tingling` | Hormigueo o adormecimiento | MS, ALS |
| `vision` | Problemas de visión | MS |
| `balance` | Mareo o equilibrio | MS |
| `weakness` | Debilidad en brazos o piernas | MS, ALS |
| `spasticity` | Rigidez o espasmos | MS, ALS |
| `pain` | Dolor | MS, ALS |
| `bladder` | Urgencia urinaria | MS |
| `cognitive` | Niebla mental o memoria | MS |
| `mood` | Ánimo bajo | MS, ALS |
| `fever` | Fiebre o infección | MS, ALS |

Los síntomas de ELA se añaden como filas nuevas, **sin cambiar el esquema**. Se muestran como máximo 6 a la vez; el resto queda tras «Ver más».

### 1.3 Offline

Si no hay conexión, el check-in se guarda en `localStorage` y se envía al volver la red con `PUT /checkins/{date}`, que es idempotente. La UI dice: «Guardado en tu móvil. Se enviará cuando haya conexión.».

### 1.4 Criterios de aceptación

- [ ] El modo completo se hace en ≤ 8 toques; «Igual que ayer» en ≤ 2; «Hoy no tengo fuerzas» en 1.
- [ ] Guardar dos veces el mismo día sobrescribe el registro, no lo duplica.
- [ ] No hay ningún `input[type=range]` en el frontend.
- [ ] Todos los botones miden ≥ 56×56 px.

---

### 1.5 Asistente de voz (registro sin tocar la pantalla)

Para quien casi no puede moverse. Funciona como el bot de una llamada: **lee cada pregunta con las opciones numeradas** («Pregunta 1 de 6. ¿Cómo te has encontrado hoy? 1: Muy bien. 2: Bien…») y la persona responde con el **número** o con la **palabra**.

- **Gratis y sin librerías**: `speechSynthesis` del navegador lee en voz alta; `SpeechRecognition` (Chrome, Edge, Safari) pasa la voz a texto. En Firefox no existe y el botón no aparece.
- **Entradas** (icono de micrófono): «Registrar con la voz» en Inicio (un toque) y «Responder con la voz» en la pantalla de atajos del registro.
- **Consentimiento `voice_assistant`** (§7), apagado por defecto. En Chrome, **Google transcribe el audio en sus servidores**; la app solo guarda las respuestas, nunca el audio. La primera vez se pide en una pantalla con «Sí, acepto» / «No, gracias».
- **Preguntas**: las 5 escalas de §1.1 en el mismo orden y con las mismas opciones; los **síntomas se dicen libremente** («hormigueo y dolor», «ninguno») y se reconocen por palabras clave del catálogo, sin contar los negados («no tengo dolor»).
- **Órdenes**: «repite», «salta» (la pregunta queda sin responder) y «para» (sigue sin voz). Solo cuentan si son todo lo que se dice: «para mí, bien» es una respuesta.
- **Si no entiende**, vuelve a preguntar; a la segunda vez lo deja sin responder. Una respuesta negada («no he dormido bien») se pregunta otra vez en vez de adivinar.
- **Al terminar** lee el resumen y pregunta «¿Lo guardo? Di sí o no». Con «sí» guarda y dice el mensaje de agradecimiento y lo ganado; con «no», o si falta alguna respuesta, abre el resumen para cambiarlo tocando.
- **Siempre se puede tocar**: las opciones numeradas, «Sí, guardar / No, revisar» y «Parar y seguir sin voz» están en pantalla, con objetivos de 56 px.
- **Tiempos**: escucha hasta 10 s; tras oír algo, 1,3 s de silencio cierran la respuesta (Android a veces no termina solo). No hay límite para el registro: si no oye nada, vuelve a preguntar.
- Lógica en funciones puras con tests: `frontend/src/features/voice/interpret.ts` (`test/voice.test.ts`).

---

## 2. Racha amable y ayuda por constancia

### 2.1 Idea

Cada día registrado suma a la racha. Cuanto más larga es la racha, más dinero se acumula en la **hucha**, que representa una **ayuda del Estado** a las personas con EM por mantener su registro. **Un nivel por año de racha: el año 1 paga 1 € al día, el año 2 paga 2 €… hasta un tope de 10 € al día.**

> En el MVP **no hay pagos reales**: la hucha es una simulación. Lo dicen el consentimiento `reward_program` y el justificante del mes («Documento de simulación»). La pantalla «Mi hucha» ya no muestra el aviso.

### 2.2 Reglas

**Qué cuenta como día registrado.** Cualquier check-in (completo, «Igual que ayer» o «Hoy no tengo fuerzas») de la fecha *D*, guardado el mismo día *D* o el día siguiente *D+1* (antes de las 23:59, hora local). Los registros más antiguos se guardan como datos, pero **no generan recompensa** (así se evita rellenar un mes de golpe). Editar un registro no genera recompensa nueva.

**Niveles** (según `streak_days`, los días registrados en la racha actual). **Un nivel por año (365 días)**:

| Nivel | `streak_days` | Recompensa por día registrado |
|---|---|---|
| 1 | 1 – 365 (año 1) | 1 € (100 céntimos) |
| 2 | 366 – 730 (año 2) | 2 € (200 céntimos) |
| N | `(N−1)·365 + 1` – `N·365` (año N) | N € (N·100 céntimos) |
| 10 | ≥ 3.286 (desde el año 10) | 10 € (1.000 céntimos), **tope** |

**Días de margen (racha amable).**
- Hasta **6 días seguidos sin registrar** **no rompen** la racha. Esos días no suman ni pagan.
- Al **7.º día seguido** sin registrar (`MISSES_TO_DROP = 7`), la racha **baja un nivel**, al **inicio del nivel anterior** (no vuelve a cero):
  - nivel N ≥ 3 → `streak_days = (N−2)·365 + 1` (primer día del nivel N−1). Ejemplo: nivel 3 → día 366;
  - nivel 2 o 1 → `streak_days = 0`.
- Cada 7 días seguidos más sin registrar se baja otro nivel.
- **Lo acumulado en la hucha nunca se pierde.**

**Mensajes** (todos en `es.json`, sin culpa):
- Al guardar: «Gracias por cuidarte hoy.» y «+2,00 € en tu hucha», con el logo de la app.
- Tras «Hoy no tengo fuerzas»: «Registrar un día difícil también cuenta. Gracias.»
- Nunca se dice «has perdido».

### 2.3 Cálculo (`services/streak.py`, función pura)

```
compute_streak(registered_days, today) -> {streak_days, level, grace_left, next_level_at, ledger[]}
```
- Recorre los días en orden desde el primer registro hasta hoy.
- Genera `reward_ledger` con **una fila por fecha recompensada** (`UNIQUE(user_id, date)`), así que es idempotente.
- Constantes configurables: `DAYS_PER_LEVEL = 365`, `MAX_LEVEL = 10`, `CENTS_PER_LEVEL = 100`, `DAILY_CAP_CENTS = 1000`, `MISSES_TO_DROP = 7`.

### 2.4 Pantalla «Mi hucha» y tarjeta de la racha

- **Tarjeta de la racha** (Inicio y «Mi hucha»), sin euros: nivel con icono, `streak_days`, **barra de progreso** dentro del nivel y cuánto falta («Te faltan 331 días para el nivel 3»), con el botón «Ver los niveles».
- **Página «Los niveles»** (`/racha`): nivel actual con lo que paga, la barra de progreso y los 10 niveles con su importe, con el actual marcado («✓ Estás aquí»). Solo aquí se muestran los euros de cada nivel. No se muestran los días de margen.
- «Cómo funciona»: cuánto paga cada año y que 7 días seguidos sin registrar bajan un nivel.
- Total acumulado del mes y total histórico.
- Lista por meses: días registrados e importe.
- Botón **«Ver justificante del mes»**: resumen descargable (JSON o una vista imprimible) con la fecha, el número de días y los días por nivel. **No incluye datos de salud.**
- Requiere el consentimiento `reward_program` (§7). Sin él, la racha se muestra pero no la hucha.

### 2.5 Criterios de aceptación

- [x] Tests de `streak.py`: niveles por año; el año 1 paga 1 € y el año 2 paga 2 €; tope de 10 €; 6 días sin registrar no rompen; 7 días bajan al inicio del nivel anterior; en el nivel 1 o 2 vuelven a 0; huecos sucesivos; registro retroactivo de hace 5 días (no paga).
- [x] Ningún día supera los 1.000 céntimos.
- [ ] El justificante no contiene síntomas, fatiga ni ningún otro dato de salud.

---

## 3. Datos del tiempo (automáticos)

### 3.1 Fuente

[Open-Meteo](https://open-meteo.com): gratis y sin clave. La UI muestra «Datos meteorológicos: Open-Meteo.com» (licencia CC BY 4.0).

| Uso | Endpoint |
|---|---|
| Buscar municipio (onboarding) | `https://geocoding-api.open-meteo.com/v1/search?name={q}&count=5&language=es&countryCode=ES` |
| Previsión + últimos 7 días | `https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,surface_pressure&past_days=7&forecast_days=3&timezone=auto` |
| Histórico (si hace falta rellenar) | `https://archive-api.open-meteo.com/v1/archive?...` |

### 3.2 Privacidad

- El usuario elige su **municipio** con un buscador (sin GPS).
- Se guardan `lat` y `lon` **redondeadas a 2 decimales**, y solo eso se envía a Open-Meteo.
- La caché `weather_daily` se guarda **por ubicación, no por usuario**.

### 3.3 Agregación diaria (`services/weather.py`)

| Campo | Cálculo (sobre los datos horarios del día local) |
|---|---|
| `temp_min`, `temp_max`, `temp_mean` | de `temperature_2m` |
| `apparent_temp_max` | max de `apparent_temperature` |
| `humidity_mean` | media de `relative_humidity_2m` |
| `pressure_mean` | media de `surface_pressure` (hPa) |
| `temp_max_delta` | `temp_max(d) − temp_max(d−1)` |
| `pressure_delta` | `pressure_mean(d) − pressure_mean(d−1)` |
| `abrupt_temp_change` | `1` si `|temp_max_delta| ≥ 5 °C` (`ABRUPT_TEMP_DELTA_C`) |
| `pressure_drop` | `1` si `pressure_delta ≤ −6 hPa` (`PRESSURE_DROP_HPA`) |

- Se actualiza al abrir la pantalla «Mañana» o al guardar un check-in, si la caché tiene más de 3 h.
- Si falla la red, se muestra «Sin datos del tiempo ahora mismo» y la app sigue funcionando.

### 3.4 Lo que se muestra (sin predicción)

En «Mañana»: máxima y mínima, sensación térmica, humedad y **avisos de cambio** en lenguaje claro:
- «Mañana subirá la temperatura 8 °C respecto a hoy.»
- «Mañana bajará la presión atmosférica.»

Son **hechos del tiempo**, no predicciones de salud.

### 3.5 Criterios de aceptación

- [ ] Tests con una respuesta de Open-Meteo guardada en un archivo: agregación, deltas y avisos.
- [ ] Ninguna petición lleva más de 2 decimales en las coordenadas ni ningún identificador de usuario.

---

## 4. Predicción personalizada: riesgo de fatiga de mañana

### 4.1 Objetivo

Mostrar **qué riesgo de fatiga tiene la persona mañana y por qué**, en lenguaje claro y asociativo (nunca causal, sin consejos médicos). Ejemplo real de la demo:

> **Riesgo alto de fatiga.** Tu pulsera hoy: fatiga moderada (4,9 de 10). Mañana sube 8 °C. Cuando sube así, sueles tener más fatiga (el 75 % de las veces).

### 4.2 Arquitectura (tres piezas)

| # | Pieza | Qué da | Dónde |
|---|---|---|---|
| 1 | **Modelo base** `HRV_6h_XGBoost` (lo entrenó el equipo; se usa **sin reentrenar**) | Fatiga estimada **ahora** (escala 1–10) con 99 variables de pulsera de las últimas 6 h | `model/`, `backend/app/ml/hrv_model.py` |
| 2 | **Capa personal** (contar en el historial de la persona, sin ML) | A qué factores es sensible esta persona | `services/prediction.py` |
| 3 | **Combinación** (reglas sencillas) | Riesgo de mañana en 5 niveles (muy bajo · bajo · medio · alto · muy alto), con motivos | `services/prediction.py` |

No se usa ningún LLM ni se envía ningún dato a servicios externos: todo se calcula en el servidor.

### 4.3 Pulsera simulada

En el MVP no hay pulsera real. Se «reproducen» ventanas reales de 6 h de una paciente con EM del dataset de investigación (`model/demo_wearable.csv`, 49 ventanas en 14 días, creado con `model/build_features.py`):
- El día grabado 30/03/2021 pasa a ser «hoy» y se respeta la hora local. Las ventanas que caerían en el futuro no se muestran: la «última lectura» avanza con el reloj, como una pulsera que se sincroniza al abrir la app.
- Cada ventana se guarda en `wearable_windows` con la estimación del modelo base.
- La UI dice siempre «Pulsera simulada para la demostración».
- Requiere el consentimiento `wearable` (§7). Se conecta y se desconecta en Ajustes → Mi pulsera.

### 4.4 Reglas

**Día difícil**: fatiga 3 («Mucha») o 4 («Agotador/a»), o un registro «Hoy no tengo fuerzas». Los días sin registro no cuentan.

**Factores** (los del tiempo usan los umbrales de §3.3):

| Factor | Se da un día D si… |
|---|---|
| `temp_rise` | `temp_max_delta(D) ≥ +5 °C` |
| `temp_drop` | `temp_max_delta(D) ≤ −5 °C` |
| `heat` | `temp_max(D) ≥ 30 °C` |
| `pressure_drop` | `pressure_delta(D) ≤ −6 hPa` |
| `intense_activity` | actividad física «Intensa» el día D−1 |

**Sensibilidad personal** (últimos 120 días): para cada factor se cuentan los días difíciles con el factor y sin él.
- `sensitive` si hay **≥ 5 días con el factor**, la proporción de días difíciles con el factor es **≥ 50 %** y es **≥ 25 puntos mayor** que la de los demás días;
- `not_sensitive` si hay datos suficientes pero no se cumple;
- `not_enough_data` si hay menos de 5 días con el factor.

**Nivel de hoy** (0 muy bajo · 1 bajo · 2 medio · 3 alto · 4 muy alto), el mayor de:
- pulsera, última lectura de las 24 h anteriores: < 3 → 0; 3–3,9 → 1; 4–4,9 → 2; 5–5,9 → 3; ≥ 6 → 4;
- registro de hoy: la respuesta de fatiga tal cual (0 «Nada» … 4 «Agotador/a»); «Hoy no tengo fuerzas» → 4.

**Riesgo de mañana** = nivel de hoy **+ 1 por cada factor previsto mañana al que la persona es sensible**, con un máximo de «muy alto». Los factores previstos sin efecto o sin datos suficientes se explican pero no suben el nivel.

**Sin datos**: si no hay datos de hoy ni ningún factor sensible, la UI dice «Aún no podemos estimar tu riesgo» en lugar de un nivel.

Constantes en `services/prediction.py` y `services/wearable.py`: `HARD_DAY_FATIGUE = 3`, `MIN_EXPOSED_DAYS = 5`, `MIN_RATE_DIFFERENCE = 0.25`, `MIN_EXPOSED_RATE = 0.5`, `BANDS` (umbrales 3, 4, 5 y 6 de la pulsera).

### 4.5 Precisión y límites (se dicen en la UI y en la demo)

- Modelo base, validación cruzada agrupada por persona (5 grupos): **MAE 1,64; R² 0,06**. Es poca precisión, por eso el modelo es **una señal más** y nunca decide solo.
- Las 99 variables se calculan con `build_features.py`, que reimplementa el script original del equipo, que no está en el repo. Comprobado con 6 pacientes: la misma escala que las medianas de entrenamiento y MAE 1,6.
- **En la UI**, el porqué va en frases cortas («Tu pulsera hoy: fatiga moderada (4,9 de 10).» · «Mañana sube 8 °C. Cuando sube así, sueles tener más fatiga (el 75 % de las veces).») y «Lo que vemos en ti» se muestra siempre abierto. Las proporciones se dicen en **porcentaje** («el 75 % de las veces; los demás días, el 20 %»), no como «6 de 8». El aviso «No es un consejo médico» está en el alta y en Ajustes, no en la tarjeta.
- La capa personal necesita semanas de registros. Para la demo, `seed_demo` crea 8 subidas de temperatura en el historial de Lucía, y 6 de ellas coinciden con días difíciles.
- Texto fijo en la UI: «Es una estimación orientativa a partir de tus datos. No es un consejo médico.»

### 4.6 Relación con la agenda

Si el riesgo de mañana es alto, «Mañana» muestra: «Si lo necesitas, puedes mover o cancelar alguna actividad de mañana.» **No se cancela ni se mueve nada automáticamente.**

### 4.7 Criterios de aceptación

- [x] Tests de la capa personal: sensible, sin efecto, sin datos suficientes, «Hoy no tengo fuerzas» como día difícil, actividad del día anterior.
- [x] Tests de la combinación: el factor sensible sube un nivel, el que no tiene efecto no lo sube, el máximo es «muy alto» y se avisa cuando no hay datos.
- [x] El modelo base carga en Windows, Mac y Linux, y estima valores entre 1 y 10.
- [x] La pulsera no muestra lecturas del futuro.
- [x] Al revocar `wearable` o borrar la cuenta se borran todas las lecturas.
- [x] Usuario demo: «Riesgo alto» (o muy alto, según la hora) con el motivo «subida de 8 °C (el 75 % de las veces)».

---

## 5. Agenda propia (calendario de la app)

### 5.1 Objetivo

La persona apunta sus actividades (clases, quedadas, citas, terapias…) y desde la pantalla **«Mañana»** ve qué tiene al día siguiente junto al tiempo previsto. Si prevé un mal día, puede **mover** o **cancelar** actividades con pocos toques para organizarse mejor.

### 5.2 Decisión para el MVP

La agenda es **propia de la app** (tabla `events`) y funciona con cualquier móvil, sin cuentas de Google, Microsoft ni Apple. Así se evita configurar OAuth en día y medio.

**Extra si da tiempo**: botón «Añadir a mi calendario» en cada evento, que descarga un archivo `.ics`. Android lo abre con la app de calendario del móvil, sea cual sea. La sincronización real con calendarios externos queda fuera del MVP.

### 5.3 Funciones

| Acción | Cómo es en la UI |
|---|---|
| Ver mañana | Lista de eventos de mañana (hora, título, tipo) en «Mañana» |
| Ver semana | Lista por días, de hoy a +7, en la pestaña Agenda |
| **Añadir actividad** | Título (teclado del sistema) → tipo (botones: Clase, Quedada, Cita médica, Terapia, Otro) → día (rejilla de botones: Hoy, Mañana y los próximos 7 días) → hora (rejilla de botones cada 30 min, por franjas Mañana 6:00–13:30 / Tarde 14:00–19:30 / Noche 20:00–23:30, o «Todo el día») → duración (rejilla: 15, 30 y 45 min, 1 h, 1 h y media, 2 h, 3 h y 4 h) → Guardar |
| **Mover** | En un evento: «Mover a otro día» → rejilla de días (misma hora) → pantalla de confirmación |
| **Cancelar** | «Cancelar actividad» → pantalla de confirmación con dos botones del mismo tamaño: «Sí, cancelar» / «No, mantener». Queda `status='cancelled'` y se ve tachada con la etiqueta «Cancelada», con un botón «Recuperar» |

Sin eventos recurrentes en el MVP.

### 5.4 Relación con la predicción

«Mañana» muestra **el riesgo de fatiga (§4), el tiempo, los avisos de cambio (§3.4) y la agenda**. Si el riesgo es alto, se ofrece reorganizar (§4.6). Si no, pero hay un aviso de cambio brusco, aparece un mensaje opcional: «Mañana hay un cambio fuerte de tiempo. Si lo necesitas, puedes reorganizar tus actividades.», con el botón «Revisar mi agenda». **No se cancela ni se mueve nada automáticamente.**

### 5.5 Criterios de aceptación

- [ ] Desde el móvil se puede crear, mover, cancelar y recuperar un evento de principio a fin.
- [ ] Cancelar siempre pasa por la pantalla de confirmación.
- [ ] Un usuario no puede ver ni modificar los eventos de otro (test).

---

## 6. Coste oculto

### 6.1 Entidades

**Gasto** (`expenses`): fecha, importe en céntimos, categoría, descripción opcional y ayuda vinculada opcional.

Categorías: `physiotherapy` Fisioterapia · `speech_therapy` Logopedia · `psychology` Psicología · `transport` Desplazamientos · `home_adaptation` Adaptación del hogar · `assistive_products` Productos de apoyo · `medication_uncovered` Medicación no financiada · `professional_care` Cuidados profesionales · `other` Otros.

**Ayuda** (`aid_applications`): tipo, título, **fecha de solicitud**, **fecha de resolución**, **fecha del primer cobro**, estado, importe concedido, periodicidad e importe retroactivo.

Tipos: `disability_certificate` Grado de discapacidad · `dependency` Dependencia · `regional_aid` Autonómica · `municipal_aid` Municipal · `work_incapacity` Incapacidad laboral · `other`.

Estados: `submitted` Solicitada · `in_review` En trámite · `granted` Concedida · `denied` Denegada.

### 6.2 Cálculos (`services/costs.py`, funciones puras, solo enteros)

```
fin_espera(A)          = payment_start_date ?? resolution_date ?? hoy
dias_espera(A)         = fin_espera(A) − application_date
coste_antes_ayuda(A)   = Σ gastos vinculados a A con date < fin_espera(A)
coste_neto_asumido(A)  = max(0, coste_antes_ayuda(A) − retroactive_amount_cents)
```

Resumen de un periodo: total, desglose por categoría y por mes, y gasto vinculado a ayudas aún sin cobrar.

### 6.3 UX

- Añadir un gasto en ≤ 4 toques más el importe: importe con un **teclado numérico propio de botones grandes**, categoría (botones con icono), fecha («Hoy» / «Ayer» / «Otra fecha» en rejilla) y Guardar.
- Mensaje central: **«Has adelantado 2.340 € mientras esperabas tu ayuda de dependencia (412 días).»**
- Un gráfico de barras por mes (Recharts) con su tabla equivalente debajo.

### 6.4 Criterios de aceptación

- [ ] Tests de §6.2: ayuda pendiente, resuelta sin cobro, cobrada, con retroactivo y denegada.
- [ ] No hay `float` en el módulo de costes.

---

## 7. Privacidad y consentimiento

### 7.1 Ámbitos (`scope`)

| scope | Obligatorio | Qué habilita |
|---|---|---|
| `essential` | Sí | Guardar check-ins, agenda, gastos y perfil en el servidor |
| `weather_location` | No | Guardar el municipio y usar datos del tiempo |
| `wearable` | No | Conectar la pulsera (simulada en el MVP) y guardar sus lecturas para estimar la fatiga (§4) |
| `voice_assistant` | No | Usar el asistente de voz del registro (§1.5). En Chrome, Google transcribe el audio; la app no guarda audio |
| `reward_program` | No | Participar en la ayuda por constancia. Solo se comparte el número de días registrados, nunca datos de salud |
| `research_anonymized` | No | Donar datos anonimizados para investigación (**solo se guarda la preferencia en el MVP**; la exportación queda para después) |

### 7.2 Onboarding

1. Una frase por ámbito en lenguaje claro, con un «Más información» que se despliega.
2. Botones **«Sí, acepto»** y **«No, gracias»** del mismo tamaño. Nada viene marcado de antemano.
3. Se puede cambiar en Ajustes → Privacidad. Revocar es igual de fácil que aceptar.
4. Cada cambio añade una fila a `consent_records` (solo se añaden filas, nunca se editan).

### 7.3 En el servidor

- `require_consent(scope)` en cada router. Sin el consentimiento, responde `403 {"detail": "consent_required", "scope": "..."}` y la UI ofrece activarlo.
- Al revocar:
  - `weather_location` → se borran el municipio y las coordenadas;
  - `wearable` → se borran todas las lecturas de la pulsera (`wearable_windows`);
  - `reward_program` → se oculta la hucha (el histórico se conserva hasta borrar la cuenta).

### 7.4 Derechos

- **Exportar mis datos**: `GET /me/export` → JSON completo.
- **Borrar mi cuenta**: `DELETE /me` → borrado real en cascada.

### 7.5 Diseño orientado a la investigación (preparación)

- Las variables están estandarizadas (escalas fijas, códigos de síntomas, unidades meteorológicas) y documentadas en esta SPEC, que hace de diccionario de datos.
- El consentimiento `research_anonymized` queda registrado desde el principio.
- **Futuro**: exportación con identificador aleatorio, fechas desplazadas, municipio → provincia y k-anonimato.

### 7.6 Criterios de aceptación

- [ ] Test: cada endpoint protegido devuelve 403 sin su consentimiento.
- [ ] Test: `DELETE /me` borra todas las filas del usuario.
- [ ] Revisión del código: ningún `logger` recibe datos de salud, importes, títulos de eventos ni tokens.

---

## 8. Esquema de base de datos (SQLite)

Convenciones: IDs de usuario `TEXT` (UUID v4); días `TEXT 'YYYY-MM-DD'`; timestamps `TEXT` UTC ISO 8601; dinero `INTEGER` en céntimos; JSON en `TEXT`. `PRAGMA foreign_keys = ON`.

```sql
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_demo       INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);

CREATE TABLE user_profiles (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name  TEXT,
  condition     TEXT NOT NULL CHECK (condition IN ('MS','ALS','OTHER')),
  municipality  TEXT,
  latitude      REAL,          -- 2 decimales
  longitude     REAL,
  timezone      TEXT NOT NULL DEFAULT 'Europe/Madrid',
  ui_prefs      TEXT NOT NULL DEFAULT '{}',
  updated_at    TEXT NOT NULL
);

CREATE TABLE symptom_catalog (
  code        TEXT PRIMARY KEY,
  label_key   TEXT NOT NULL,
  conditions  TEXT NOT NULL,   -- JSON ["MS","ALS"]
  sort_order  INTEGER NOT NULL
);

CREATE TABLE daily_checkins (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date           TEXT NOT NULL,
  mode           TEXT NOT NULL CHECK (mode IN ('full','same_as_yesterday','minimal')),
  overall        INTEGER CHECK (overall BETWEEN 1 AND 5),
  fatigue        INTEGER CHECK (fatigue BETWEEN 0 AND 4),
  sleep_quality  INTEGER CHECK (sleep_quality BETWEEN 1 AND 3),
  stress         INTEGER CHECK (stress BETWEEN 1 AND 3),
  activity       INTEGER CHECK (activity BETWEEN 0 AND 3),
  duration_ms    INTEGER,
  tap_count      INTEGER,
  first_saved_at TEXT NOT NULL,   -- para la regla de recompensa (§2.2)
  updated_at     TEXT NOT NULL,
  UNIQUE (user_id, date)
);

CREATE TABLE checkin_symptoms (
  checkin_id   INTEGER NOT NULL REFERENCES daily_checkins(id) ON DELETE CASCADE,
  symptom_code TEXT NOT NULL REFERENCES symptom_catalog(code),
  PRIMARY KEY (checkin_id, symptom_code)
);

CREATE TABLE reward_ledger (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date          TEXT NOT NULL,
  streak_days   INTEGER NOT NULL,
  level         INTEGER NOT NULL CHECK (level BETWEEN 1 AND 10),
  amount_cents  INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 1000),
  created_at    TEXT NOT NULL,
  PRIMARY KEY (user_id, date)
);

CREATE TABLE weather_daily (
  lat                REAL NOT NULL,
  lon                REAL NOT NULL,
  date               TEXT NOT NULL,
  kind               TEXT NOT NULL CHECK (kind IN ('observed','forecast')),
  temp_min           REAL, temp_max REAL, temp_mean REAL,
  apparent_temp_max  REAL,
  humidity_mean      REAL,
  pressure_mean      REAL,
  temp_max_delta     REAL,
  pressure_delta     REAL,
  abrupt_temp_change INTEGER,
  pressure_drop      INTEGER,
  fetched_at         TEXT NOT NULL,
  PRIMARY KEY (lat, lon, date, kind)
);

CREATE TABLE events (             -- agenda propia (§5); el título nunca va a logs
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  event_type  TEXT NOT NULL CHECK (event_type IN ('class','meetup','medical','therapy','other')),
  date        TEXT NOT NULL,       -- día local YYYY-MM-DD
  start_time  TEXT,                -- 'HH:MM' local; NULL = todo el día
  duration_min INTEGER,
  status      TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX ix_events_user_date ON events(user_id, date);

CREATE TABLE aid_applications (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id                  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  aid_type                 TEXT NOT NULL CHECK (aid_type IN ('disability_certificate','dependency','regional_aid','municipal_aid','work_incapacity','other')),
  title                    TEXT NOT NULL,
  application_date         TEXT NOT NULL,
  resolution_date          TEXT,
  payment_start_date       TEXT,
  status                   TEXT NOT NULL CHECK (status IN ('submitted','in_review','granted','denied')),
  amount_granted_cents     INTEGER CHECK (amount_granted_cents >= 0),
  amount_period            TEXT CHECK (amount_period IN ('one_off','monthly','yearly')),
  retroactive_amount_cents INTEGER CHECK (retroactive_amount_cents >= 0),
  created_at               TEXT NOT NULL,
  updated_at               TEXT NOT NULL
);

CREATE TABLE expenses (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date               TEXT NOT NULL,
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  category           TEXT NOT NULL CHECK (category IN ('physiotherapy','speech_therapy','psychology','transport','home_adaptation','assistive_products','medication_uncovered','professional_care','other')),
  description        TEXT,
  aid_application_id INTEGER REFERENCES aid_applications(id) ON DELETE SET NULL,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);

CREATE TABLE consent_records (    -- solo se añaden filas
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope          TEXT NOT NULL CHECK (scope IN ('essential','weather_location','wearable','voice_assistant','reward_program','research_anonymized')),
  granted        INTEGER NOT NULL CHECK (granted IN (0,1)),
  policy_version TEXT NOT NULL,
  recorded_at    TEXT NOT NULL
);
-- Consentimiento vigente = la última fila por (user_id, scope).

CREATE TABLE wearable_windows (   -- pulsera (§4.3); datos de salud: nunca van a logs
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  window_end       TEXT NOT NULL,   -- UTC ISO 8601; la ventana son las 6 h anteriores
  source           TEXT NOT NULL,   -- 'demo_replay' = pulsera simulada
  features         TEXT NOT NULL,   -- JSON con las 99 variables (model/features.csv)
  fatigue_estimate REAL NOT NULL,   -- salida del modelo base, escala 1-10
  created_at       TEXT NOT NULL
);
```

La predicción de mañana se calcula al pedirla (no se guarda).

---

## 9. API REST (`/api/v1`)

Sesión con una cookie httpOnly (`access_token`, JWT de 7 días en el MVP). 🌐 = pública.

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| POST | `/auth/register` 🌐 | — | `{email, password}` |
| POST | `/auth/login` 🌐 | — | Abre la sesión |
| POST | `/auth/demo` 🌐 | — | Abre la sesión con el usuario de `seed_demo` (botón «Probar con la cuenta de demostración») |
| POST | `/auth/logout` | — | Cierra la sesión |
| GET | `/me` | essential | Usuario, perfil y consentimientos |
| GET | `/me/export` | essential | Todos los datos en JSON |
| DELETE | `/me` | — | Borra la cuenta |
| GET / PUT | `/profile` | essential | Perfil y preferencias |
| GET | `/consents` | — | Estado vigente |
| PUT | `/consents/{scope}` | — | `{granted, policy_version}` y aplica los efectos de §7.3 |
| GET | `/symptoms/catalog` | essential | Catálogo filtrado por la condición |
| PUT | `/checkins/{date}` | essential | Crear o editar (idempotente). Recalcula la racha |
| GET | `/checkins/previous?date=` | essential | Último registro de los 3 días anteriores a `date` (para «Igual que ayer»; 404 si no hay). El cliente lo copia, abre el Resumen y guarda con `PUT` y `mode='same_as_yesterday'` |
| GET | `/checkins?from=&to=` | essential | Listado |
| GET | `/checkins/{date}` | essential | Registro de un día (404 si no hay) |
| DELETE | `/checkins/{date}` | essential | Borrar |
| GET | `/streak` | essential | `{streak_days, level, grace_left, next_level_at}` |
| GET | `/rewards?from=&to=` | reward_program | Hucha: totales y listado por mes |
| GET | `/rewards/statement?month=YYYY-MM` | reward_program | Justificante sin datos de salud |
| GET | `/geo/search?q=` | weather_location | Proxy a la geocodificación |
| PUT | `/profile/location` | weather_location | `{municipality, latitude, longitude}` |
| GET | `/weather/tomorrow` | weather_location | Previsión agregada y avisos de cambio |
| GET | `/weather?from=&to=` | weather_location | Histórico |
| GET | `/wearable` | wearable | Estado de la pulsera y última lectura (sincroniza las lecturas que ya han «llegado») |
| POST | `/wearable/demo` | wearable | Conecta la pulsera simulada (§4.3) |
| DELETE | `/wearable` | essential | Desconecta la pulsera y borra sus lecturas |
| GET | `/prediction/tomorrow` | essential | Riesgo de fatiga de mañana `{level, has_today_data, reasons[], learned[], sources}` (§4). Usa el tiempo y la pulsera solo con sus consentimientos |
| GET | `/events?from=&to=` | essential | Eventos de la agenda |
| POST | `/events` | essential | Crear actividad |
| PATCH | `/events/{id}` | essential | Mover `{date}` o cambiar `{status}` (cancelar o recuperar) |
| DELETE | `/events/{id}` | essential | Borrar definitivamente |
| GET | `/events/{id}/ics` | essential | *(extra)* Descarga el `.ics` del evento |
| GET / POST | `/expenses` | essential | Listado / crear |
| PUT / DELETE | `/expenses/{id}` | essential | Editar / borrar |
| GET / POST | `/aid-applications` | essential | Ayudas |
| GET / PUT / DELETE | `/aid-applications/{id}` | essential | Detalle con los cálculos de §6.2 |
| GET | `/costs/summary?from=&to=` | essential | Resumen |
| GET | `/health` 🌐 | — | `{status}` |

Ejemplo de `PUT /checkins/2026-12-12`:
```json
{ "mode": "full", "overall": 3, "fatigue": 2, "sleep_quality": 1, "stress": 2, "activity": 1,
  "symptoms": ["tingling", "balance"], "duration_ms": 21000, "tap_count": 8 }
```
Respuesta:
```json
{ "date": "2026-12-12", "streak": {"streak_days": 9, "level": 2, "grace_left": 2},
  "reward_cents": 200, "message_key": "checkin.thanks.2" }
```

---

## 10. Pantallas

1. **Onboarding**: bienvenida con el logo y el aviso de que no es un producto sanitario → cuenta → consentimientos → condición → municipio (si se aceptó `weather_location`). En la bienvenida hay también un botón «Probar con la cuenta de demostración».
2. **Inicio**: botón «¿Cómo ha ido hoy?», nivel de la racha con acceso a «Mi hucha» y tarjeta resumen de «Mañana».
3. **Check-in** (§1).
4. **Mañana**: riesgo de fatiga con sus motivos y «Lo que vemos en ti» (§4), tiempo, avisos de cambio y agenda con «Mover» y «Cancelar». En Inicio, la tarjeta «Mañana» muestra una línea con el riesgo.
5. **Agenda**: semana y «Añadir actividad».
6. **Mi hucha** (§2.4).
7. **Gastos y ayudas** (§6).
8. **Ajustes**: privacidad, exportar, borrar cuenta, tamaño de texto y alto contraste.

Navegación inferior con 5 pestañas grandes (icono + texto, ≥ 56 px de alto): **Inicio · Mañana · Agenda · Gastos · Ajustes**.

---

## 11. Plan del MVP (día y medio)

**Imprescindible** (en este orden; lo que esté hecho debe funcionar en el móvil):

1. **Esqueleto** (~2 h): FastAPI + SQLite + `seed_demo`; Vite PWA con `tokens.css`, logo, `BigButton`, `ChoiceList`, `StepScreen` y `ConfirmScreen`; FastAPI sirve `frontend/dist`; se prueba en el Android con el túnel (README).
2. **Auth + onboarding + consentimientos** (~2 h). Pantallas sencillas; consentimientos con «Sí, acepto» / «No, gracias».
3. **Check-in** completo + atajos (~3 h).
4. **Racha y hucha** con tests (~2 h).
5. **Tiempo + pantalla «Mañana»** con avisos de cambio (~2 h).
6. **Agenda**: crear, mover y cancelar (~2 h).
7. **Gastos y ayudas** con el mensaje del coste adelantado (~3 h).
8. **Demo** (~1 h): `seed_demo` crea un usuario con 400 días de registros, la racha en el nivel 2 (año 2, 2 € al día), eventos para mañana, una ayuda de dependencia pendiente desde hace más de un año con gastos de fisioterapia vinculados y un día de mañana con una subida fuerte de temperatura (con un tiempo de respaldo por si falla Open-Meteo).

**Si sobra tiempo** (en este orden): cola offline del check-in · exportar y borrar la cuenta · gráfico mensual de gastos · `.ics` por evento · modo de alto contraste.

**Se recorta primero, si no da tiempo**: tests de frontend (se mantienen los de backend de racha y costes), modo oscuro y «Ver más» síntomas (se muestran todos).

9. **Predicción** (§4): modelo base del equipo + pulsera simulada + capa personal + pantalla «Mañana». Hecho.

---

## 12. Decisiones

**Cerradas**
- Racha: **un nivel por año** (año N = N € al día, tope 10 €) y **bajar un nivel**, al inicio del anterior, tras 7 días seguidos sin registrar (§2.2).
- Riesgo de fatiga en **5 niveles** (§4.4).
- Agenda **propia de la app**, sin integración con calendarios externos en el MVP (§5).
- Nombre de la app: **Mejórate**.
- **Predicción** (§4): se usa el modelo `HRV_6h_XGBoost` del equipo **sin reentrenar**, con una **pulsera simulada** que reproduce datos reales del dataset de investigación. El clima no entra en el modelo base: se personaliza contando en el historial de cada persona. Sin LLM.

**Abiertas**
1. **Pulsera real**: qué modelo de pulsera y cómo calcular las 99 variables en tiempo real. Conviene conseguir el `feature_engineering.py` original del equipo.
2. **Incentivo económico y calidad de los datos**: ¿limitamos cuántos «Igual que ayer» seguidos cuentan para la recompensa? (De momento no hay límite.)
3. **Hucha y Gastos**: ¿la ayuda por constancia aparece también como ingreso en el módulo de costes?
4. **Agenda como dato del modelo**: ¿usar en el futuro la carga de actividades como factor de predicción? Necesitaría un consentimiento específico.

---

## 13. Identidad visual

### 13.1 Nombre y logo

- Nombre: **Mejórate** (con tilde). `manifest`: `name: "Mejórate"`, `short_name: "Mejórate"`, `lang: "es"`, `theme_color: "#1F4E79"`, `background_color: "#FBF8F3"`, `display: "standalone"`.
- Logo: un brote de dos hojas que sale de un sol naciente. Representa mañana y crecer, sin ninguna referencia médica.
  - `frontend/public/icons/logo.svg`: icono con esquinas redondeadas (UI y favicon).
  - `frontend/public/icons/logo-maskable.svg`: fondo completo y dibujo dentro de la zona segura del 80 % (icono adaptable de Android).
  - Para la instalación en Android se generan PNG de 192 y 512 px (normal y maskable) a partir de los SVG durante el paso 1 del plan.

### 13.2 Paleta (contrastes AAA comprobados)

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--color-bg` | `#FBF8F3` | `#121722` | Fondo |
| `--color-surface` | `#FFFFFF` | `#1C2331` | Tarjetas y botones de opción |
| `--color-text` | `#1B1F2A` | `#F2F4F8` | Texto principal (≥ 15:1) |
| `--color-text-muted` | `#3F4656` | `#C9CFDA` | Texto secundario (≥ 7:1) |
| `--color-primary` | `#1F4E79` | `#9CC3F0` | Botón principal, foco y enlaces (≥ 8:1 sobre el fondo) |
| `--color-on-primary` | `#FFFFFF` | `#121722` | Texto sobre el primario |
| `--color-growth` | `#0E5E58` | `#8FD3C8` | Racha, jardín y estados positivos (siempre con texto) |
| `--color-coin` | `#F2B544` | `#F2B544` | Hucha y monedas (siempre con texto `--color-text` encima en claro) |
| `--color-border` | `#3F4656` | `#C9CFDA` | Bordes de los controles (≥ 4,5:1) |

- Sin rojo ni verde con significado de «malo» o «bueno». Los avisos usan `--color-primary` + icono + texto.
- Opción seleccionada: borde de 3 px `--color-primary`, fondo `--color-primary` al 12 % e icono ✓ con texto «Seleccionado» para el lector de pantalla.
