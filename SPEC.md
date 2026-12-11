# SPEC — Mañana, mejor

Versión 0.1 · Borrador para revisión antes del MVP

---

## 0. Visión y alcance

**Problema.** Las personas con Esclerosis Múltiple (EM) tienen síntomas fluctuantes: fatiga, alteraciones sensitivas, visión, equilibrio, cognición. Esa variabilidad depende de factores que **cambian de una persona a otra** (calor, sueño, estrés, sobreesfuerzo, infecciones). Además, asumen un **coste económico** importante que nadie ve, sobre todo mientras esperan la resolución de las ayudas públicas.

**Propuesta.** Una PWA que:
1. recoge en menos de 30 s cómo ha ido el día;
2. añade sola el contexto meteorológico;
3. aprende los patrones de **esa persona** y explica qué factores pesan en la previsión de mañana;
4. registra gastos y expedientes de ayudas para calcular el coste asumido antes de cobrar;
5. permite compartir un resumen con el equipo médico o donar datos anonimizados para investigación, siempre con consentimiento granular.

**Usuarios.**
- Persona con EM (principal). Puede tener temblor, fatiga, visión reducida o deterioro cognitivo leve.
- Familiar o cuidador (secundario): ayuda a registrar gastos y horas de cuidado.
- Equipo médico (consumidor pasivo): recibe un resumen exportado o un enlace temporal.

**Fuera de alcance del MVP.** Wearables, integración con historia clínica (HL7/FHIR), multiusuario familiar con roles, sincronización cifrada de extremo a extremo, app nativa y catálogo completo de ELA (solo se prepara la extensibilidad).

**Naturaleza del producto.** Herramienta de autoconocimiento y registro. **No es un producto sanitario, no diagnostica y no sustituye al neurólogo.** Este aviso aparece en el onboarding y en la pantalla de predicción.

---

## 1. Módulo 1 — Registro diario (< 30 segundos)

### 1.1 Flujo

Entrada desde Inicio con un único botón principal: **«¿Cómo ha ido hoy?»**.

| # | Pantalla | Opciones (botones grandes, lista vertical) | Campo |
|---|---|---|---|
| 0 | Atajo | **«Igual que ayer»** · **«Hoy no tengo fuerzas»** · «Empezar» | `mode` |
| 1 | Estado general | 1 Muy mal · 2 Mal · 3 Regular · 4 Bien · 5 Muy bien | `overall` |
| 2 | Fatiga | 0 Nada · 1 Poca · 2 Moderada · 3 Mucha · 4 Agotador/a | `fatigue` |
| 3 | Sueño anoche | 1 Mal · 2 Regular · 3 Bien | `sleep_quality` |
| 4 | Estrés hoy | 1 Bajo · 2 Medio · 3 Alto | `stress` |
| 5 | Actividad física | 0 Nada · 1 Ligera (paseo corto) · 2 Moderada · 3 Intensa | `activity` |
| 6 | Síntomas destacados | Chips multiselección del catálogo, más un botón grande «Ninguno destacado» | `symptoms[]` |
| 6b | ¿Fiebre o infección? | No · Sí (pregunta opcional y compacta en la misma pantalla 6) | `feeling_ill` |
| 7 | Resumen | Lista editable (cada fila lleva a su pantalla) y botón **«Guardar»** | — |

- **«Igual que ayer»** copia el último registro (de los últimos 3 días) y abre el Resumen: **2 toques** en total.
- **«Hoy no tengo fuerzas»** guarda `mode='minimal'` sin más preguntas y cuenta como día difícil autoinformado (el cálculo toma `overall=1` y `fatigue=4`, ver §1.3 y §3.2): **1 toque**. Cuenta para el jardín.
- Modo completo: **≤ 8 toques** (6 respuestas, la opción de síntomas y Guardar).
- Cada icono lleva texto. Cada opción es un `<button>` con `aria-pressed`.
- Se guardan `started_at`, `completed_at`, `duration_ms` y `tap_count` para medir el objetivo de 30 s (métrica de producto que no se muestra al usuario).

### 1.2 Catálogo de síntomas (EM, v1)

La fatiga no forma parte del catálogo porque tiene su propia pregunta. Catálogo v1:

| code | Etiqueta (es) | Condiciones |
|---|---|---|
| `tingling` | Hormigueo o adormecimiento | EM, ELA |
| `vision` | Problemas de visión | EM |
| `balance` | Mareo o equilibrio | EM |
| `weakness` | Debilidad en brazos o piernas | EM, ELA |
| `spasticity` | Rigidez o espasmos | EM, ELA |
| `pain` | Dolor | EM, ELA |
| `bladder` | Urgencia urinaria | EM |
| `cognitive` | Niebla mental o memoria | EM |
| `mood` | Ánimo bajo | EM, ELA |

Los síntomas de ELA (habla, deglución, respiración…) se añadirán como filas nuevas del catálogo **sin cambiar el esquema**. El frontend muestra solo los síntomas cuya condición coincide con el perfil del usuario y como máximo 6 chips en pantalla; el resto queda tras «Ver más».

### 1.3 Índice de carga sintomática (derivado, servidor)

```
symptom_burden (0–100) =
    40 · (5 − overall) / 4
  + 35 · fatigue / 4
  + 25 · min(n_symptoms, 5) / 5
```

En `mode='minimal'` se toma `overall=1` y `fatigue=4` (burden ≥ 75). El cálculo está en `services/burden.py` y se versiona con `BURDEN_VERSION`.

### 1.4 Offline

El check-in se guarda primero en IndexedDB (Dexie) y se sincroniza al recuperar la conexión con `PUT /checkins/{date}`, que es idempotente por `(user_id, date)`. La UI dice «Guardado en tu móvil. Se enviará cuando haya conexión.».

### 1.5 Gamificación amable

- **Jardín**: cada registro (en cualquier modo) hace crecer el jardín. Las fases dependen de los **días totales registrados** (1, 3, 7, 14, 30, 60, 100, 200, 365). **Nunca retrocede.**
- **Hitos** (`milestones`): «Primer registro», «Primera semana con datos», «Tu primer factor descubierto» (al aparecer la primera sensibilidad personal), «Primer resumen para tu neurólogo/a».
- Mensajes tras guardar, elegidos al azar de un pool en `es.json` y sin juicios: «Gracias por cuidarte hoy.» Tras un día difícil: «Registrar un día malo también ayuda a entenderte mejor.»
- **Prohibido**: rachas consecutivas, «has perdido…», rankings, notificaciones repetidas.
- Recordatorio: notificación local opcional a la hora `reminder_time`, como máximo 1 al día y nunca si ya se registró ese día.

### 1.6 Criterios de aceptación

- [ ] Test e2e (Playwright): el modo completo se hace en ≤ 8 toques; «Igual que ayer» en ≤ 2; «Hoy no tengo fuerzas» en 1.
- [ ] Ningún `input[type=range]` en todo el bundle (test de lint o de grep en CI).
- [ ] `jest-axe` sin violaciones en todas las pantallas del flujo.
- [ ] Todos los botones miden ≥ 56×56 px con ≥ 16 px de separación (test de layout en Playwright).
- [ ] Editar el registro de un día ya guardado sobrescribe el anterior, no crea un duplicado.

---

## 2. Módulo 2 — Integración ambiental automática

### 2.1 Fuente

[Open-Meteo](https://open-meteo.com), gratuita y sin clave (licencia CC BY 4.0: la UI muestra «Datos meteorológicos: Open-Meteo.com»).

| Uso | Endpoint |
|---|---|
| Buscar localidad (onboarding) | `https://geocoding-api.open-meteo.com/v1/search?name={q}&count=5&language=es&countryCode=ES` |
| Previsión + días pasados recientes | `https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,surface_pressure&past_days=7&forecast_days=2&timezone=auto` |
| Histórico (datos sintéticos y relleno de huecos) | `https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}&start_date=…&end_date=…&hourly=…&timezone=auto` |

### 2.2 Privacidad de la ubicación

- El usuario elige **municipio** (buscador). No se usa GPS por defecto.
- Se guardan `lat` y `lon` **redondeadas a 2 decimales** (~1 km). Solo esas coordenadas salen hacia Open-Meteo.
- La caché `weather_daily` se indexa por `(lat, lon, date, kind)`, **no por usuario**: varios usuarios del mismo municipio comparten registros.
- Si se revoca `weather_location`, se borran las coordenadas del perfil y el modelo funciona sin features meteorológicas.

### 2.3 Agregación diaria (servidor, `services/weather.py`)

A partir de los datos horarios en la zona horaria local:

| Campo | Cálculo |
|---|---|
| `temp_min`, `temp_max`, `temp_mean` | min, max y media de `temperature_2m` |
| `apparent_temp_max` | max de `apparent_temperature` |
| `humidity_mean` | media de `relative_humidity_2m` |
| `pressure_mean` | media de `surface_pressure` (hPa) |
| `temp_max_delta_24h` | `temp_max(d) − temp_max(d−1)` |
| `pressure_delta_24h` | `pressure_mean(d) − pressure_mean(d−1)` |
| `abrupt_temp_change` | `1` si `|temp_max_delta_24h| ≥ 5 °C` (constante `ABRUPT_TEMP_DELTA_C`) |

### 2.4 Sincronización

- **Al guardar un check-in** y **al pedir la predicción** se asegura que existan los datos observados de los últimos 7 días y la previsión de mañana. Si ya están en caché y tienen menos de 3 h (`fetched_at`), no se vuelven a pedir.
- Tarea diaria (APScheduler dentro del proceso, 06:00 Europe/Madrid): actualiza las previsiones de todas las ubicaciones activas.
- Cuando llega el dato observado del día *d*, sustituye al registro `kind='forecast'` en las features de entrenamiento. La previsión se conserva para medir el error.
- Si falla la red, se reintenta con *backoff* y la predicción se muestra igualmente, con el aviso «Sin datos del tiempo para mañana». El usuario no tiene que hacer nada.

### 2.5 Criterios de aceptación

- [ ] Tests con respuestas de Open-Meteo grabadas (`respx`) que cubren la agregación, los deltas y `abrupt_temp_change`.
- [ ] Ninguna petición a Open-Meteo incluye un identificador de usuario ni coordenadas con más de 2 decimales.
- [ ] Sin conexión, la app no se bloquea y el check-in se guarda.

---

## 3. Módulo 3 — Predicción personalizada y explicable

### 3.1 Qué se predice

**Probabilidad de que mañana sea un «día difícil»** para *esa persona*.

### 3.2 Etiqueta (`ml/labels.py`)

```
baseline_28d(t) = mediana de symptom_burden en [t−28, t−1] (mín. 7 registros; si no, mediana global del usuario)
hard_day(t)     = 1  si  symptom_burden(t) ≥ baseline_28d(t) + 15   ó   overall(t) ≤ 2   ó   mode(t) = 'minimal'
                  0  en otro caso
```

Las constantes `HARD_DAY_MARGIN=15` y `HARD_DAY_OVERALL_MAX=2` son configurables. Que la etiqueta sea **relativa a la persona** evita que alguien con una carga alta pero estable salga siempre en «riesgo alto».

### 3.3 Features (`FEATURE_SET_VERSION = "v1"`)

Una fila por usuario y día *t*, con el objetivo `hard_day(t+1)`. Solo se crean filas si existe el check-in de *t+1* (entrenamiento) o si *t* es hoy (inferencia).

| Feature | Grupo | Fuente / cálculo | Frase (plantilla i18n) |
|---|---|---|---|
| `burden_t` | Estado reciente | check-in *t* | «Cómo te has encontrado hoy» |
| `burden_mean_3d` | Estado reciente | media *t−2..t* | «Cómo has estado los últimos días» |
| `burden_baseline_28d` | Estado reciente | §3.2 | *(no se muestra; da contexto al modelo global)* |
| `fatigue_t` | Fatiga | check-in *t* | «Tu nivel de fatiga hoy» |
| `fatigue_trend_3d` | Fatiga | pendiente lineal *t−2..t* | «Cómo ha evolucionado tu fatiga» |
| `sleep_t` | Sueño | check-in *t* | «Cómo dormiste anoche» |
| `sleep_mean_3d` | Sueño | media *t−2..t* | «Tu descanso de los últimos días» |
| `stress_t` | Estrés | check-in *t* | «Tu estrés de hoy» |
| `activity_t` | Actividad | check-in *t* | «Tu actividad física de hoy» |
| `activity_sum_2d` | Actividad | `activity_{t−1} + activity_t` | «El esfuerzo acumulado de ayer y hoy» |
| `feeling_ill_t` | Infección | check-in *t* | «Que te encuentres con fiebre o infección» |
| `temp_max_t1` | Calor | previsión *t+1* | «La temperatura máxima prevista para mañana ({value} °C)» |
| `apparent_temp_max_t1` | Calor | previsión *t+1* | «La sensación térmica de mañana» |
| `temp_delta_t1` | Cambio brusco | `temp_max_t1 − temp_max_t` | «El cambio de temperatura respecto a hoy» |
| `humidity_mean_t1` | Humedad | previsión *t+1* | «La humedad prevista» |
| `pressure_delta_t1` | Presión | `pressure_mean_t1 − pressure_mean_t` | «El cambio de presión atmosférica» |
| `abrupt_change_t1` | Cambio brusco | flag | «Un cambio brusco de tiempo» |

**Datos ausentes**: los valores del día *t* que falten se imputan con el último valor disponible de los 2 días anteriores. Si no hay, se usa la mediana personal y se añade la columna indicadora `{feature}_missing`. En la explicación, los indicadores de ausencia se agrupan como «Faltan registros recientes».

**Fuga temporal**: en entrenamiento, `*_t1` toma el dato **observado** de *t+1*; en inferencia, la **previsión**. Es una aproximación aceptada que queda documentada; el error de previsión se mide en §2.4.

### 3.4 Modelos

| Modelo | Datos | Algoritmo | Cuándo |
|---|---|---|---|
| **Global** | Población sintética (§8), 160 pacientes de train | `RandomForestClassifier(n_estimators=300, max_depth=8, min_samples_leaf=20, class_weight='balanced')` + `CalibratedClassifierCV(method='isotonic', cv=GroupKFold(5))` | Siempre disponible (arranque en frío) |
| **Personal** | Solo los datos reales del usuario | `RandomForestClassifier(n_estimators=200, max_depth=4, min_samples_leaf=5, class_weight='balanced')` + calibración `sigmoid` con `TimeSeriesSplit(3)` | Con ≥ 30 filas etiquetadas y ≥ 5 días difíciles. Se reentrena cada 7 registros nuevos (en segundo plano) |

**Mezcla**:
```
w = clip((n_labeled_days − 30) / 60, 0, 1)        # 0 con 30 días, 1 con 90 o más
p = w · p_personal + (1 − w) · p_global
shap = w · shap_personal + (1 − w) · shap_global   # el mismo feature set, aditivo en espacio de probabilidad
```
Para `RandomForestClassifier`, `shap.TreeExplainer` devuelve contribuciones en unidades de probabilidad (clase 1), así que la mezcla lineal es coherente. Las explicaciones se calculan sobre el estimador base sin calibrar, porque la calibración es monótona y no altera el orden de los factores.

> Alternativa evaluada: XGBoost. Se deja como mejora si el RF no alcanza las métricas de §3.7; el pipeline es agnóstico al algoritmo (`ml/registry.py`).

### 3.5 Lo que ve el usuario

**Tarjeta «Mañana»**:

- Banda de probabilidad: `< 0,33` → **«Probabilidad baja de un día difícil»** · `0,33–0,60` → **«Probabilidad media»** · `≥ 0,60` → **«Probabilidad alta»**. Texto, icono y patrón, nunca solo color. Los decimales no se muestran.
- **Los 3 factores principales** (|SHAP| mayor, agrupados por *Grupo* de §3.3 cuando hay varios del mismo grupo):
  - ↑ «Aumenta: La temperatura máxima prevista para mañana (31 °C)»
  - ↓ «Reduce: Cómo dormiste anoche»
  - Intensidad en palabras («influye mucho / algo / poco») según los terciles de |SHAP| del usuario.
- **Confianza**: «Aún estoy aprendiendo de ti» (< 30 días) · «Confianza moderada» (30–89) · «Buena confianza» (≥ 90). Se acompaña de «Basado en N días de tus datos».
- **Origen**: «Estimación general» (w = 0) / «Personalizado para ti en un X %».
- **Sugerencia opcional**, solo si el factor principal es modificable (sueño, actividad, calor): frases fijas de `es.json`, sin indicaciones médicas. Por ejemplo: «Si puedes, planifica un rato de descanso por la tarde».
- Aviso fijo: «Esto es una estimación basada en tus registros, no un diagnóstico.»

Al día siguiente, cuando el usuario registra, se rellena `predictions.observed_hard_day` para calcular el acierto y mostrarlo en Insights («En el último mes, 21 de 28 previsiones coincidieron con cómo te sentiste»).

### 3.6 «Lo que he aprendido de ti» (sensibilidades personales)

Se calcula al reentrenar el modelo personal (`ml/insights.py`):

1. Por **grupo de factores** (Calor, Presión, Cambio brusco, Sueño, Estrés, Actividad, Infección): importancia = media de |SHAP| sobre el histórico.
2. Dirección = signo de la correlación de Spearman entre el valor de la feature y su SHAP.
3. Umbral (en variables continuas como la temperatura) = el valor a partir del cual el SHAP medio pasa a ser positivo, calculado con *binning* por cuantiles.
4. Estabilidad = proporción de 20 *bootstraps* temporales en los que el grupo sigue en el top 3.
5. Se publica solo si hay **≥ 45 días** y la **estabilidad es ≥ 0,6**.

Ejemplo: «En tus datos, los días por encima de **28 °C** suelen ir seguidos de un día más difícil. *Confianza: moderada.*»

También se explican las **diferencias entre personas**: el texto de ayuda dice que en otras personas el calor puede no influir, para reforzar que las conclusiones son individuales.

### 3.7 Evaluación (offline, `ml/train.py --evaluate`)

| Métrica | Global (pacientes de test) | Personal (últimos 20 % de días) |
|---|---|---|
| ROC-AUC | ≥ 0,70 | ≥ 0,70 con 180 días |
| Brier score | ≤ 0,20 | ≤ 0,20 |
| Calibración | curva de fiabilidad guardada en `metrics_json` | ídem |
| **Recuperación del perfil real** | — | En ≥ 70 % de los pacientes sintéticos de test, el grupo dominante real (§8.2) aparece en el top 2 de §3.6 tras 180 días |
| **Valor de la personalización** | — | AUC mezcla > AUC global en ≥ 60 % de los pacientes con 180 días |

Las dos últimas métricas son la **demostración central** del hackathon: el mismo calor afecta a unos pacientes y a otros no, y el modelo lo descubre.

### 3.8 Criterios de aceptación

- [ ] `GET /predictions/tomorrow` responde en < 500 ms con el modelo cargado.
- [ ] Ninguna feature usa datos de *t+1* salvo los meteorológicos (test unitario sobre `features.py`).
- [ ] Todas las predicciones guardan `model_id`, `personal_weight`, `features_json` y sus factores.
- [ ] Las métricas de §3.7 se cumplen sobre el dataset sintético con `seed=42`.

---

## 4. Módulo 4 — Coste oculto y registro de pagos

### 4.1 Entidades

**Gasto (`expenses`)**: fecha, importe (céntimos), categoría, descripción, proveedor (opcional) y **expediente vinculado** (opcional).

Categorías: `physiotherapy` (Fisioterapia) · `speech_therapy` (Logopedia) · `psychology` (Psicología) · `occupational_therapy` (Terapia ocupacional) · `transport` (Desplazamientos y aparcamiento) · `home_adaptation` (Adaptaciones del hogar) · `vehicle_adaptation` (Adaptación del vehículo) · `assistive_products` (Productos de apoyo: andador, silla…) · `medication_uncovered` (Medicación o productos no financiados) · `professional_care` (Cuidados profesionales) · `other` (Otros).

**Gasto recurrente (`recurring_expenses`)**: plantilla con frecuencia `weekly` / `biweekly` / `monthly`. La app **propone** las instancias pendientes («¿Pagaste la fisioterapia de esta semana?» → Sí / No) y no las crea solas.

**Expediente de ayuda (`aid_applications`)**: tipo, organismo, referencia, **fecha de solicitud**, **fecha de resolución**, **fecha del primer cobro**, estado, importe concedido (y su periodicidad), importe retroactivo y plazo legal de resolución en días (lo introduce el usuario o viene de un valor por defecto editable).

Tipos: `disability_certificate` (Reconocimiento del grado de discapacidad) · `dependency` (Ley de Dependencia, Ley 39/2006) · `orthoprosthetic` (Prestación ortoprotésica) · `regional_aid` (Ayuda autonómica) · `municipal_aid` (Ayuda municipal) · `work_incapacity` (Incapacidad laboral) · `tax_benefit` (Beneficio fiscal) · `association` (Asociación o fundación) · `other`.

Estados: `draft` → `submitted` → `in_review` → `granted` | `partially_granted` | `denied` → (`appealed`) · `withdrawn`.

**Tiempo de cuidado informal (`care_time_logs`)**: fecha, horas, quién cuida (relación) y actividad. Se valora con una tarifa €/h **que define el usuario** (`care_hour_value_cents`, sin valor oficial por defecto) y se muestra **separado** de los gastos reales como «valor estimado del cuidado no remunerado».

### 4.2 Cálculos (`services/costs.py`)

Para un expediente *A*:

```
fecha_fin_espera(A)   = payment_start_date  ?? resolution_date  ?? hoy
dias_espera(A)        = fecha_fin_espera(A) − application_date
coste_antes_ayuda(A)  = Σ amount_cents de gastos vinculados a A con date < fecha_fin_espera(A)
coste_neto_asumido(A) = max(0, coste_antes_ayuda(A) − retroactive_amount_cents)
retraso_sobre_plazo(A)= max(0, dias_espera(A) − legal_deadline_days)    # si hay plazo
```

> Los gastos vinculados **anteriores** a la solicitud también cuentan: reflejan el coste asumido antes incluso de poder pedir la ayuda. La UI lo separa en «antes de solicitar» y «durante la espera».

**Resumen global (periodo)**:
- Total de gastos y desglose por categoría y por mes.
- % cubierto por ayudas = Σ importes cobrados efectivamente en el periodo / Σ gastos del periodo (el usuario registra los cobros como importe concedido + periodicidad desde `payment_start_date`).
- Proyección anual de los gastos recurrentes activos.
- Horas de cuidado informal y su valor estimado, aparte.
- Línea temporal por expediente: solicitud → resolución → cobro, con los gastos acumulados como área (Recharts más su tabla equivalente).

### 4.3 UX

- Añadir gasto en ≤ 4 toques: importe con **teclado numérico grande propio** (botones de 56 px; no el teclado nativo con sliders ni *pickers* de rueda), categoría (botones con icono), fecha («Hoy», «Ayer» u «Otra fecha»: calendario en rejilla de botones grandes) y Guardar.
- Vincular a un expediente: lista de botones con los expedientes abiertos y «Ninguno».
- Mensaje central de la pantalla de Costes: **«Has adelantado 2.340 € mientras esperabas la resolución de tu ayuda de dependencia (412 días).»**

### 4.4 Criterios de aceptación

- [ ] Tests unitarios de §4.2 con expedientes pendientes, resueltos sin cobro, con cobro, con retroactivo y denegados.
- [ ] Los importes siempre son enteros en céntimos; no hay `float` en el módulo de costes.
- [ ] El valor del cuidado informal nunca se suma al total de gastos reales.

---

## 5. Módulo 5 — Privacidad, consentimiento y exportación

### 5.1 Ámbitos de consentimiento (`scope`)

| scope | Obligatorio | Qué habilita | Por defecto |
|---|---|---|---|
| `essential` | Sí (sin él no hay servicio) | Guardar check-ins, gastos y perfil en el servidor | — (se pide) |
| `weather_location` | No | Guardar el municipio y usar la meteorología | Desactivado |
| `ml_personalization` | No | Entrenar un modelo personal con tus datos | Desactivado |
| `share_clinical` | No | Generar exportaciones o enlaces para el equipo médico. Lleva **categorías**: `checkins`, `predictions`, `insights`, `costs`, `notes` | Desactivado |
| `research_anonymized` | No | Incluir tus datos anonimizados en conjuntos para investigación. Lleva **categorías**: `checkins`, `weather`, `costs` | Desactivado |
| `reminders` | No | Notificación diaria | Desactivado |

Sin `ml_personalization`, solo se usa el modelo global, que se ejecuta con los datos del usuario pero sin entrenarse con ellos.

### 5.2 Onboarding por capas

1. Una frase por ámbito, en lectura fácil, con «Más información» que se despliega.
2. Botones **«Sí, acepto»** y **«No, gracias»** con **igual tamaño y peso visual**. Nada viene marcado de antemano.
3. Se puede cambiar en cualquier momento en Ajustes → Privacidad. Revocar es tan fácil como aceptar.
4. Cada cambio añade una fila a `consent_records` (registro inmutable con `policy_version`) y otra a `audit_log`.

### 5.3 Aplicación en el servidor

Dependencia `require_consent(scope, category=None)` en cada router. Si no hay consentimiento, responde `403 {"detail": "consent_required", "scope": "..."}` y la UI ofrece activarlo.

Efectos al revocar:
- `ml_personalization` → se borra el modelo personal del disco y de `model_registry`, y vuelve el modelo global.
- `weather_location` → se borran lat/lon/municipio del perfil.
- `share_clinical` → se revocan todos los `share_links` activos.
- `research_anonymized` → se excluye de las exportaciones futuras (las ya entregadas no se pueden recuperar; se avisa antes de aceptar).

### 5.4 Resumen clínico longitudinal

`GET /exports/clinical-summary?from=&to=&format=pdf|json|csv` (requiere `share_clinical` y respeta sus categorías).

Contenido (PDF de 1–2 páginas pensado para leerlo en 2 minutos en consulta):
1. Datos básicos: condición, años desde el diagnóstico, periodo y **adherencia** (días registrados / días del periodo).
2. Evolución semanal: media de `overall`, `fatigue` y `symptom_burden` (tabla y gráfico).
3. Frecuencia de cada síntoma (% de días).
4. Días difíciles: número y distribución.
5. Brotes registrados por el usuario (`relapse_events`).
6. Sensibilidades personales detectadas (§3.6), con su confianza y el aviso de que son asociaciones.
7. Episodios de fiebre o infección.
8. *(si se elige la categoría `costs`)* Resumen de costes y expedientes.
9. Pie de página: «Generado por el paciente con Mañana, mejor. No es un informe clínico.»

**Enlace temporal** (`share_links`): token aleatorio de 32 bytes (se guarda solo su hash), caducidad por defecto de 7 días (máximo 30), revocable, y registro de cada acceso en `audit_log`. Da acceso de solo lectura al mismo resumen, sin cuenta.

### 5.5 Exportación anonimizada para investigación

`services/anonymizer.py`, solo con usuarios que tengan `research_anonymized`:
- Se elimina: email, nombre, notas libres, descripciones y proveedores de gastos, coordenadas.
- `research_id` aleatorio por exportación (no se puede enlazar entre exportaciones).
- **Desplazamiento de fechas** aleatorio por usuario (±180 días) que conserva el día de la semana y el orden. La meteorología se adjunta ya agregada antes del desplazamiento.
- Generalización: municipio → provincia; año de nacimiento → franja de 10 años; año de diagnóstico → franja de 5 años.
- **k-anonimato ≥ 5** sobre (provincia, franja de edad, condición). Los grupos más pequeños se suprimen.
- Formato CSV + diccionario de datos. Cada exportación queda en `audit_log`.

### 5.6 Derechos

- **Exportar todos mis datos** (portabilidad): `GET /me/export` → JSON completo.
- **Borrar mi cuenta**: `DELETE /me` → borrado real en cascada, borrado del modelo personal y de los enlaces, y una entrada anónima en `audit_log` (sin user_id).

### 5.7 Criterios de aceptación

- [ ] Test: cada endpoint protegido devuelve 403 sin el consentimiento correspondiente.
- [ ] Test: revocar `ml_personalization` borra el archivo del modelo personal.
- [ ] Test: la exportación de investigación no contiene ningún email, coordenada, texto libre ni fecha real (se comprueba con un usuario sintético de fechas conocidas).
- [ ] Test: el filtro de k-anonimato suprime los grupos con k < 5.

---

## 6. Esquema de base de datos (SQLite)

Convenciones: IDs de usuario `TEXT` (UUID v4); fechas locales `TEXT 'YYYY-MM-DD'`; timestamps `TEXT` ISO 8601 en UTC; dinero `INTEGER` en céntimos; JSON en `TEXT`. Se activa `PRAGMA foreign_keys = ON` y `PRAGMA journal_mode = WAL`.

```sql
-- ── Usuarios y perfil ──────────────────────────────────────────────
CREATE TABLE users (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  is_synthetic   INTEGER NOT NULL DEFAULT 0,          -- usuarios demo/sintéticos
  created_at     TEXT NOT NULL
);

CREATE TABLE user_profiles (
  user_id               TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name          TEXT,
  condition             TEXT NOT NULL CHECK (condition IN ('MS_RR','MS_SP','MS_PP','MS_UNKNOWN','ALS','OTHER')),
  diagnosis_year        INTEGER,
  birth_year            INTEGER,
  municipality          TEXT,
  province              TEXT,
  latitude              REAL,                            -- redondeada a 2 decimales
  longitude             REAL,
  timezone              TEXT NOT NULL DEFAULT 'Europe/Madrid',
  reminder_time         TEXT,                            -- 'HH:MM' local; NULL = desactivado
  care_hour_value_cents INTEGER,                         -- valor €/h del cuidado informal (opcional)
  ui_prefs              TEXT NOT NULL DEFAULT '{}',      -- {"font_scale":1.25,"high_contrast":true,"auto_advance":true}
  updated_at            TEXT NOT NULL
);

-- ── Módulo 1: registro diario ──────────────────────────────────────
CREATE TABLE symptom_catalog (
  code        TEXT PRIMARY KEY,
  label_key   TEXT NOT NULL,                             -- clave i18n
  conditions  TEXT NOT NULL,                             -- JSON: ["MS","ALS"]
  sort_order  INTEGER NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE daily_checkins (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date            TEXT NOT NULL,
  mode            TEXT NOT NULL DEFAULT 'full' CHECK (mode IN ('full','same_as_yesterday','minimal')),
  overall         INTEGER CHECK (overall BETWEEN 1 AND 5),
  fatigue         INTEGER CHECK (fatigue BETWEEN 0 AND 4),
  sleep_quality   INTEGER CHECK (sleep_quality BETWEEN 1 AND 3),
  stress          INTEGER CHECK (stress BETWEEN 1 AND 3),
  activity        INTEGER CHECK (activity BETWEEN 0 AND 3),
  feeling_ill     INTEGER CHECK (feeling_ill IN (0,1)),
  symptom_burden  REAL,                                  -- derivado (§1.3)
  burden_version  TEXT NOT NULL,
  started_at      TEXT,
  completed_at    TEXT,
  duration_ms     INTEGER,
  tap_count       INTEGER,
  source          TEXT NOT NULL DEFAULT 'app' CHECK (source IN ('app','synthetic','import')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  UNIQUE (user_id, date)
);

CREATE TABLE checkin_symptoms (
  checkin_id    INTEGER NOT NULL REFERENCES daily_checkins(id) ON DELETE CASCADE,
  symptom_code  TEXT NOT NULL REFERENCES symptom_catalog(code),
  PRIMARY KEY (checkin_id, symptom_code)
);

CREATE TABLE relapse_events (                            -- brotes autoinformados
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date         TEXT NOT NULL,
  end_date           TEXT,
  confirmed_by_doctor INTEGER NOT NULL DEFAULT 0,
  notes              TEXT,
  created_at         TEXT NOT NULL
);

CREATE TABLE milestones (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code         TEXT NOT NULL,
  achieved_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, code)
);

-- ── Módulo 2: meteorología (por ubicación, no por usuario) ─────────
CREATE TABLE weather_daily (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  lat                 REAL NOT NULL,
  lon                 REAL NOT NULL,
  date                TEXT NOT NULL,
  kind                TEXT NOT NULL CHECK (kind IN ('observed','forecast')),
  temp_min            REAL,
  temp_max            REAL,
  temp_mean           REAL,
  apparent_temp_max   REAL,
  humidity_mean       REAL,
  pressure_mean       REAL,
  temp_max_delta_24h  REAL,
  pressure_delta_24h  REAL,
  abrupt_temp_change  INTEGER,
  source              TEXT NOT NULL DEFAULT 'open-meteo',  -- 'open-meteo' | 'synthetic'
  fetched_at          TEXT NOT NULL,
  UNIQUE (lat, lon, date, kind)
);

-- ── Módulo 3: modelos y predicciones ───────────────────────────────
CREATE TABLE model_registry (
  id                   TEXT PRIMARY KEY,                -- UUID
  scope                TEXT NOT NULL CHECK (scope IN ('global','personal')),
  user_id              TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL si global
  algorithm            TEXT NOT NULL,                   -- 'random_forest'
  feature_set_version  TEXT NOT NULL,
  n_samples            INTEGER NOT NULL,
  n_positive           INTEGER NOT NULL,
  metrics_json         TEXT NOT NULL,
  artifact_path        TEXT NOT NULL,
  is_active            INTEGER NOT NULL DEFAULT 1,
  trained_at           TEXT NOT NULL
);

CREATE TABLE predictions (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_date        TEXT NOT NULL,
  probability        REAL NOT NULL,
  risk_band          TEXT NOT NULL CHECK (risk_band IN ('low','medium','high')),
  confidence         TEXT NOT NULL CHECK (confidence IN ('learning','moderate','good')),
  personal_weight    REAL NOT NULL,
  global_model_id    TEXT REFERENCES model_registry(id),
  personal_model_id  TEXT REFERENCES model_registry(id),
  n_labeled_days     INTEGER NOT NULL,
  weather_available  INTEGER NOT NULL,
  features_json      TEXT NOT NULL,
  observed_hard_day  INTEGER,                           -- se rellena al registrar target_date
  created_at         TEXT NOT NULL,
  UNIQUE (user_id, target_date)
);

CREATE TABLE prediction_factors (
  prediction_id  INTEGER NOT NULL REFERENCES predictions(id) ON DELETE CASCADE,
  rank           INTEGER NOT NULL,                      -- 1..3
  feature_group  TEXT NOT NULL,
  feature        TEXT NOT NULL,
  value          REAL,
  shap_value     REAL NOT NULL,
  direction      TEXT NOT NULL CHECK (direction IN ('up','down')),
  strength       TEXT NOT NULL CHECK (strength IN ('low','medium','high')),
  PRIMARY KEY (prediction_id, rank)
);

CREATE TABLE personal_sensitivities (
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  feature_group  TEXT NOT NULL,
  importance     REAL NOT NULL,
  direction      TEXT NOT NULL CHECK (direction IN ('up','down','mixed')),
  threshold      REAL,
  stability      REAL NOT NULL,
  n_days         INTEGER NOT NULL,
  model_id       TEXT NOT NULL REFERENCES model_registry(id) ON DELETE CASCADE,
  computed_at    TEXT NOT NULL,
  PRIMARY KEY (user_id, feature_group)
);

-- ── Módulo 4: costes ───────────────────────────────────────────────
CREATE TABLE aid_applications (
  id                        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id                   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  aid_type                  TEXT NOT NULL CHECK (aid_type IN ('disability_certificate','dependency','orthoprosthetic','regional_aid','municipal_aid','work_incapacity','tax_benefit','association','other')),
  title                     TEXT NOT NULL,
  organism                  TEXT,
  reference_code            TEXT,
  application_date          TEXT NOT NULL,
  resolution_date           TEXT,
  payment_start_date        TEXT,
  status                    TEXT NOT NULL CHECK (status IN ('draft','submitted','in_review','granted','partially_granted','denied','appealed','withdrawn')),
  amount_granted_cents      INTEGER CHECK (amount_granted_cents >= 0),
  amount_period             TEXT CHECK (amount_period IN ('one_off','monthly','yearly')),
  retroactive_amount_cents  INTEGER CHECK (retroactive_amount_cents >= 0),
  legal_deadline_days       INTEGER,
  notes                     TEXT,
  created_at                TEXT NOT NULL,
  updated_at                TEXT NOT NULL,
  CHECK (resolution_date IS NULL OR resolution_date >= application_date)
);

CREATE TABLE recurring_expenses (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category            TEXT NOT NULL,
  amount_cents        INTEGER NOT NULL CHECK (amount_cents > 0),
  description         TEXT,
  frequency           TEXT NOT NULL CHECK (frequency IN ('weekly','biweekly','monthly')),
  start_date          TEXT NOT NULL,
  end_date            TEXT,
  aid_application_id  INTEGER REFERENCES aid_applications(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL
);

CREATE TABLE expenses (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id               TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date                  TEXT NOT NULL,
  amount_cents          INTEGER NOT NULL CHECK (amount_cents > 0),
  category              TEXT NOT NULL CHECK (category IN ('physiotherapy','speech_therapy','psychology','occupational_therapy','transport','home_adaptation','vehicle_adaptation','assistive_products','medication_uncovered','professional_care','other')),
  description           TEXT,
  provider              TEXT,
  aid_application_id    INTEGER REFERENCES aid_applications(id) ON DELETE SET NULL,
  recurring_expense_id  INTEGER REFERENCES recurring_expenses(id) ON DELETE SET NULL,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL
);
CREATE INDEX ix_expenses_user_date ON expenses(user_id, date);
CREATE INDEX ix_expenses_aid ON expenses(aid_application_id);

CREATE TABLE care_time_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date        TEXT NOT NULL,
  hours       REAL NOT NULL CHECK (hours > 0 AND hours <= 24),
  caregiver   TEXT NOT NULL CHECK (caregiver IN ('partner','child','parent','other_family','friend','other')),
  activity    TEXT,
  created_at  TEXT NOT NULL
);

-- ── Módulo 5: consentimiento, compartición, auditoría ──────────────
CREATE TABLE consent_records (                          -- append-only
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope            TEXT NOT NULL CHECK (scope IN ('essential','weather_location','ml_personalization','share_clinical','research_anonymized','reminders')),
  granted          INTEGER NOT NULL CHECK (granted IN (0,1)),
  categories       TEXT NOT NULL DEFAULT '[]',           -- JSON, p. ej. ["checkins","insights"]
  policy_version   TEXT NOT NULL,
  method           TEXT NOT NULL CHECK (method IN ('onboarding','settings')),
  recorded_at      TEXT NOT NULL
);

CREATE VIEW current_consents AS
SELECT c.* FROM consent_records c
JOIN (SELECT user_id, scope, MAX(id) AS max_id FROM consent_records GROUP BY user_id, scope) last
  ON c.id = last.max_id;

CREATE TABLE share_links (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash        TEXT NOT NULL UNIQUE,                 -- SHA-256 del token
  categories        TEXT NOT NULL,                        -- JSON
  period_from       TEXT NOT NULL,
  period_to         TEXT NOT NULL,
  created_at        TEXT NOT NULL,
  expires_at        TEXT NOT NULL,
  revoked_at        TEXT,
  last_accessed_at  TEXT
);

CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,     -- consent_changed | clinical_export | share_link_created | share_link_accessed | share_link_revoked | research_export | data_export | account_deleted
  details     TEXT NOT NULL DEFAULT '{}',   -- JSON sin datos de salud
  created_at  TEXT NOT NULL
);
```

---

## 7. API REST (`/api/v1`)

Autenticación con cookie httpOnly `access_token` (JWT, 30 min) + `refresh_token` (14 días). Todas las rutas requieren sesión salvo las marcadas como 🌐. La columna **Consent** indica la dependencia `require_consent`.

### 7.1 Auth y cuenta

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| POST | `/auth/register` 🌐 | — | `{email, password}` → crea el usuario. El consentimiento `essential` se registra en el mismo paso del onboarding |
| POST | `/auth/login` 🌐 | — | Abre la sesión (cookies) |
| POST | `/auth/refresh` 🌐 | — | Renueva el access token |
| POST | `/auth/logout` | — | Cierra la sesión |
| GET | `/me` | essential | Usuario + perfil + consentimientos vigentes |
| GET | `/me/export` | essential | Portabilidad: todos los datos en JSON |
| DELETE | `/me` | — | Borrado total de la cuenta |

### 7.2 Perfil y ubicación

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| GET / PUT | `/profile` | essential | Condición, año de diagnóstico, preferencias de UI, recordatorio, €/h del cuidado |
| GET | `/geo/search?q=` | weather_location | Proxy a la geocodificación de Open-Meteo (devuelve nombre, provincia, lat/lon redondeadas) |
| PUT | `/profile/location` | weather_location | `{municipality, province, latitude, longitude}` |

### 7.3 Check-ins (módulo 1)

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| GET | `/symptoms/catalog` | essential | Catálogo filtrado por la condición del usuario |
| PUT | `/checkins/{date}` | essential | Upsert idempotente (crear o editar). Calcula `symptom_burden`, dispara la sincronización meteorológica y rellena `observed_hard_day` en la predicción de esa fecha |
| POST | `/checkins/same-as-yesterday` | essential | Copia el último registro de los 3 días anteriores al día de hoy |
| GET | `/checkins?from=&to=` | essential | Listado |
| GET | `/checkins/{date}` | essential | Detalle |
| DELETE | `/checkins/{date}` | essential | Borrar |
| GET / POST / PUT / DELETE | `/relapses[/{id}]` | essential | Brotes autoinformados |
| GET | `/progress` | essential | `{total_days, days_this_month, garden_stage, next_stage_at, milestones[]}` |

Ejemplo `PUT /checkins/2026-12-11`:
```json
{
  "mode": "full",
  "overall": 3, "fatigue": 2, "sleep_quality": 1, "stress": 2, "activity": 1,
  "feeling_ill": false,
  "symptoms": ["tingling", "balance"],
  "started_at": "2026-12-11T19:02:10Z", "completed_at": "2026-12-11T19:02:31Z",
  "tap_count": 8
}
```
Respuesta `200`:
```json
{ "date": "2026-12-11", "symptom_burden": 47.5, "garden_stage": 4, "new_milestones": [], "message_key": "checkin.thanks.3" }
```

### 7.4 Meteorología (módulo 2)

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| GET | `/weather?from=&to=` | weather_location | Días observados de la ubicación del usuario |
| GET | `/weather/tomorrow` | weather_location | Previsión agregada de mañana |
| POST | `/admin/weather/sync` | (admin) | Fuerza la sincronización (desarrollo y demo) |

### 7.5 Predicción e insights (módulo 3)

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| GET | `/predictions/tomorrow` | essential (+ ml_personalization para el componente personal) | La calcula si no existe o si cambió el check-in de hoy |
| GET | `/predictions?from=&to=` | essential | Histórico con `observed_hard_day` |
| GET | `/insights/sensitivities` | ml_personalization | Sensibilidades publicables (§3.6) |
| GET | `/insights/accuracy?days=30` | essential | Aciertos / total de los últimos N días |
| GET | `/model/status` | essential | `{n_labeled_days, personal_weight, last_trained_at, next_retrain_in_checkins}` |
| POST | `/model/retrain` | ml_personalization | Reentreno manual (en segundo plano, `202`) |

Ejemplo de respuesta `GET /predictions/tomorrow`:
```json
{
  "target_date": "2026-12-12",
  "risk_band": "medium",
  "confidence": "moderate",
  "n_labeled_days": 52,
  "personal_weight": 0.37,
  "weather_available": true,
  "factors": [
    {"rank": 1, "feature_group": "heat",  "feature": "temp_max_t1", "value": 31.2, "direction": "up",   "strength": "high",   "phrase_key": "factor.temp_max_t1"},
    {"rank": 2, "feature_group": "sleep", "feature": "sleep_t",     "value": 1,    "direction": "up",   "strength": "medium", "phrase_key": "factor.sleep_t"},
    {"rank": 3, "feature_group": "activity", "feature": "activity_t", "value": 1,  "direction": "down", "strength": "low",    "phrase_key": "factor.activity_t"}
  ],
  "suggestion_key": "suggestion.heat.1",
  "disclaimer_key": "prediction.disclaimer"
}
```
*(La probabilidad numérica se guarda en la BD, pero la API pública no la expone a la UI; solo la banda.)*

### 7.6 Costes (módulo 4)

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| GET / POST | `/expenses` | essential | Listado (filtros `from`, `to`, `category`, `aid_application_id`) / crear |
| PUT / DELETE | `/expenses/{id}` | essential | Editar / borrar |
| GET / POST | `/recurring-expenses` | essential | Plantillas recurrentes |
| PUT / DELETE | `/recurring-expenses/{id}` | essential | |
| GET | `/recurring-expenses/pending` | essential | Instancias propuestas pendientes de confirmar |
| POST | `/recurring-expenses/{id}/confirm` | essential | `{date, paid: true/false}` → crea el gasto o lo descarta |
| GET / POST | `/aid-applications` | essential | Expedientes |
| GET / PUT / DELETE | `/aid-applications/{id}` | essential | Detalle con métricas de §4.2 |
| GET | `/aid-applications/{id}/timeline` | essential | Serie temporal del coste acumulado y los hitos |
| GET / POST | `/care-time` | essential | Horas de cuidado informal |
| DELETE | `/care-time/{id}` | essential | |
| GET | `/costs/summary?from=&to=` | essential | Totales, por categoría, por mes, % cubierto, proyección anual, cuidado estimado |

### 7.7 Consentimiento, compartición y exportación (módulo 5)

| Método | Ruta | Consent | Descripción |
|---|---|---|---|
| GET | `/consents` | — | Estado vigente por ámbito |
| PUT | `/consents/{scope}` | — | `{granted, categories[], policy_version}` → añade un registro y aplica los efectos de §5.3 |
| GET | `/consents/history` | — | Historial completo |
| GET | `/exports/clinical-summary?from=&to=&format=` | share_clinical | PDF / JSON / CSV |
| POST | `/share-links` | share_clinical | `{categories[], from, to, expires_in_days}` → `{url, expires_at}` (el token solo se muestra una vez) |
| GET | `/share-links` | share_clinical | Enlaces activos |
| DELETE | `/share-links/{id}` | — | Revocar |
| GET | `/shared/{token}` 🌐 | (el del propietario) | Vista de solo lectura del resumen |
| POST | `/admin/exports/research` | (admin) | Genera el dataset anonimizado (§5.5) |
| GET | `/audit-log` | essential | Actividad de la propia cuenta |

### 7.8 Sistema

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` 🌐 | `{status, db, global_model_loaded}` |

---

## 8. Estrategia de datos sintéticos

### 8.1 Objetivo

1. Entrenar el **modelo global** de arranque en frío.
2. **Validar que el pipeline recupera sensibilidades individuales** conocidas (*ground truth*), que es la prueba de que la personalización funciona.
3. Poblar **usuarios demo** con historia realista para el hackathon.

Los datos sintéticos se marcan siempre (`users.is_synthetic=1`, `source='synthetic'`) y nunca se mezclan con datos reales en los modelos personales.

### 8.2 Perfiles de sensibilidad

Cada paciente tiene **1 perfil dominante** (efecto fuerte) y **efectos secundarios pequeños y aleatorios** en el resto de factores (nadie es «puro»).

| Perfil (`profile`) | % | Mecanismo dominante | Parámetros (rango de muestreo) |
|---|---|---|---|
| `heat_sensitive` | 20 % | Empeora con calor (fenómeno de Uhthoff) | `θ_heat ∈ [24, 29] °C`, `β_heat ∈ [1.5, 3.0]` por °C sobre θ |
| `cold_sensitive` | 5 % | Empeora con frío (espasticidad) | `θ_cold ∈ [4, 10] °C`, `β_cold ∈ [1.0, 2.0]` por °C bajo θ |
| `pressure_sensitive` | 15 % | Caídas de presión y cambios bruscos | `β_pdrop ∈ [1.0, 2.5]` por hPa de caída; `β_abrupt ∈ [5, 10]` |
| `sleep_driven` | 15 % | El mal sueño empeora el día siguiente | `β_sleep ∈ [8, 15]` por nivel por debajo de «Bien» |
| `stress_reactive` | 15 % | El estrés empeora el día siguiente | `β_stress ∈ [6, 12]` por nivel sobre «Bajo» |
| `activity_protective` | 10 % | La actividad moderada protege y la intensa perjudica (curva en U) | `β_mod ∈ [−10, −5]`, `β_int ∈ [3, 8]` |
| `overexertion` | 10 % | Fatiga post-esfuerzo con retardo de 1–2 días | `β_exert ∈ [5, 10]` × `activity_{t}` + `0.5·β_exert` × `activity_{t−1}` (solo niveles ≥ 2) |
| `stable_low_reactivity` | 10 % | Efectos pequeños; la variación es casi solo ruido | todos los β × 0,2 |

Efectos secundarios: el resto de β se muestrean en el 0–25 % de su rango. Comunes a todos: `β_ill ∈ [15, 30]` (fiebre/infección → pseudobrote).

### 8.3 Modelo generativo (`synthetic/generator.py`)

Carga latente diaria `L_t ∈ [0, 100]` por paciente *i*:

```
L_{t+1} = μ_i + φ_i · (L_t − μ_i)
        + β_heat  · max(0, Tmax_{t+1} − θ_heat)
        + β_cold  · max(0, θ_cold − Tmin_{t+1})
        + β_pdrop · max(0, −Δp_{t+1}) + β_abrupt · abrupt_{t+1}
        + β_sleep · (3 − sleep_t)
        + β_stress· (stress_t − 1)
        + f_activity(activity_t, activity_{t−1})
        + β_ill   · ill_t
        + R_{t+1}                       # brote
        + ε,   ε ~ N(0, σ_i)
```

| Parámetro | Rango |
|---|---|
| `μ_i` (basal) | 15 – 55 |
| `φ_i` (inercia) | 0,4 – 0,8 |
| `σ_i` (ruido) | 4 – 10 |
| Brotes `R` | Poisson λ ∈ [0,3, 1,5]/año (EM-RR; 0 en EM-PP). Salto de +20–40 que decae exponencialmente en 14–42 días |
| Infecciones `ill_t` | 2–4 episodios/año con más peso en invierno; duración de 3–7 días |

**Comportamiento simulado** (incluye confusores realistas):
- `stress_t`: paseo aleatorio discreto, más alto entre semana.
- `sleep_t`: empeora con `stress_t`, con `L_t` alto y con noches calurosas (`Tmin > 20 °C`).
- `activity_t`: baja cuando `L_t` es alto (**causalidad inversa** deliberada, para que el modelo no aprenda «actividad = bueno» de forma ingenua); más actividad los fines de semana y con buen tiempo.

**Observación (discretización a las respuestas del check-in)**:
- `overall = 5 − bin(L_t + N(0,5), cortes [20, 40, 60, 80])`.
- `fatigue = bin(α_i·L_t + N(0,6), cortes [20, 40, 60, 80])`, con `α_i ∈ [0,8, 1,2]`.
- Síntomas: cada paciente tiene 2–4 síntomas «propios» del catálogo; `P(síntoma) = sigmoid((L_t − 50)/10 + b_s)`.
- `symptom_burden` se recalcula con la fórmula real de §1.3 (no se usa `L_t` directamente).

**Datos ausentes (adherencia)**:
- Adherencia base `p_i ∈ [0,60, 0,95]`.
- **MNAR**: `P(no registrar) = 1 − p_i + γ·max(0, L_t − 60)/40` con `γ ∈ [0,1, 0,3]` (los días malos se registran menos).
- 1–2 huecos largos de 5–15 días por año (vacaciones, hospital).
- El 10 % de los días registrados usan `same_as_yesterday` y un 3 % `minimal` cuando `L_t > 75`.

### 8.4 Meteorología para los sintéticos (`synthetic/weather_source.py`)

1. **Preferente**: histórico real de Open-Meteo (archive) **2023-01-01 → 2025-12-31** para 6 ciudades con climas distintos: **Sevilla, Madrid, Valencia, Barcelona, Bilbao, A Coruña**. Se descarga una vez y se cachea en `data/weather_cache/{city}.csv`. Los pacientes se asignan a las ciudades al azar.
2. **Alternativa sin red**: serie sintética con estacionalidad senoidal por ciudad + ruido AR(1) + **frentes** aleatorios (caída de presión de 8–15 hPa junto con caída de temperatura de 4–8 °C, 1–3 al mes).

Esto garantiza variabilidad real de calor (Sevilla en verano) y de cambios de presión (Bilbao, A Coruña), necesaria para que los perfiles se distingan.

### 8.5 Salidas y uso

| Archivo | Contenido |
|---|---|
| `data/synthetic/patients.csv` | `patient_id, profile, city, condition, all_params…` (**ground truth**: nunca se usa como feature) |
| `data/synthetic/checkins.csv` | Registros observados (con huecos) |
| `data/synthetic/latent.csv` | `L_t` real (solo para depurar) |
| `data/synthetic/weather_{city}.csv` | Meteorología diaria agregada |

- **Tamaño por defecto**: 200 pacientes × 365 días, `seed=42`. División **160 train / 40 test por paciente** (estratificada por perfil).
- `synthetic.load_db` carga en SQLite los pacientes que se pidan como usuarios `is_synthetic=1`.
- **Usuarios demo** (`--demo-user`): 3 cuentas preparadas para la presentación (`heat_sensitive` en Sevilla, `sleep_driven` en Madrid y `stable_low_reactivity` en Bilbao), con 120 días de historia, expedientes de ayuda (uno de dependencia pendiente desde hace más de un año con gastos de fisioterapia semanales vinculados) y consentimientos activos. Sirven para enseñar en directo que **el mismo día caluroso da previsiones y explicaciones distintas a cada persona**.

### 8.6 Tests sobre los datos sintéticos

- [ ] Reproducibilidad: el mismo `seed` produce CSVs idénticos (hash).
- [ ] La prevalencia de `hard_day` está entre el 15 % y el 35 % por paciente (si no, se ajustan las constantes).
- [ ] Recuperación del perfil y valor de la personalización (§3.7).

---

## 9. Requisitos no funcionales

| Área | Requisito |
|---|---|
| Rendimiento | Primera carga < 3 s en 4G lenta (Lighthouse móvil); check-in sin esperas perceptibles (< 100 ms por toque) |
| PWA | Instalable, `manifest` con iconos maskable, *offline-first* para el check-in y la última predicción |
| Accesibilidad | WCAG 2.2 AA como mínimo y AAA en contraste y objetivos táctiles (ver CLAUDE.md §4). Lighthouse a11y ≥ 95 |
| Seguridad | Argon2id, cookies `Secure; HttpOnly; SameSite=Strict`, CORS restringido, límite de peticiones en el login, validación Pydantic estricta |
| Privacidad | §5; sin analítica de terceros; logs sin datos personales |
| Idioma | Español (España) por defecto; arquitectura i18n preparada |

---

## 10. Plan del MVP (orden sugerido)

1. **Esqueleto**: backend FastAPI + SQLite + Alembic con el esquema de §6; frontend Vite PWA con tokens, `BigButton`, `ChoiceList` y `StepScreen`, y tests de accesibilidad.
2. **Onboarding + consentimiento** (§5.1–5.3) y autenticación.
3. **Check-in** completo con offline, jardín e hitos (§1).
4. **Meteorología** (§2).
5. **Generador sintético** + **modelo global** + evaluación (§8, §3.7).
6. **Predicción** de mañana con SHAP y la tarjeta explicada (§3.4–3.5); modelo personal y mezcla.
7. **Costes**: gastos, expedientes, cálculo y pantalla resumen (§4).
8. **Exportación clínica** en PDF + enlace temporal (§5.4).
9. **Insights** de sensibilidad (§3.6) + usuarios demo (§8.5).
10. *(si da tiempo)* Exportación anonimizada (§5.5).

---

## 11. Decisiones abiertas para revisar

1. **Etiqueta «día difícil»**: ¿os sirve el umbral relativo (`baseline + 15`) o preferís que el usuario marque explícitamente «¿Ha sido un día difícil?» como pregunta extra (añadiría 1 toque)?
2. **Granularidad de las escalas**: sueño y estrés con 3 opciones para ganar velocidad. ¿Las subimos a 5 para tener más señal en el modelo?
3. **Almacenamiento**: ¿servidor con SQLite (como se especifica) o *local-first* con los datos solo en el dispositivo y el ML en el servidor sin persistencia? Lo segundo es más privado pero complica el modelo personal.
4. **Autenticación en la demo**: ¿email + contraseña, o enlace mágico/PIN más accesible (las contraseñas son una barrera para usuarios con temblor)?
5. **Cuidado informal**: ¿mantenemos que la tarifa €/h la ponga el usuario, o proponemos una de referencia con su fuente citada?
6. **Plazos legales de las ayudas**: se dejan como un campo editable sin valores precargados. ¿Queréis precargar los plazos generales por tipo de expediente (después de verificar la normativa vigente)?
