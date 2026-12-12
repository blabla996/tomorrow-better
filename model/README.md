# Modelo base: HRV_6h_XGBoost

Modelo que **estima la fatiga actual (escala 1–10)** a partir de los datos de una pulsera
en las **últimas 6 horas**: pulso, variabilidad cardiaca (HRV), movimiento y tipo de actividad.
Lo entrenó el equipo con el dataset de investigación (78 personas, 4.024 valoraciones de
fatiga). La app lo usa **tal cual, sin reentrenarlo** (SPEC §4).

> No es un producto sanitario. Su precisión es baja (validación por persona: MAE 1,64,
> R² 0,06), así que en la app es **una señal más**, nunca la única.

## Archivos

| Archivo | Qué es | ¿Lo usa la app? |
|---|---|---|
| `hrv_6h_xgb.joblib` | El modelo entrenado (recorte del acelerómetro → relleno de huecos → XGBoost) | Sí |
| `model_pipeline.py` | Clase `AccelerationClip`, necesaria para cargar el `.joblib` | Sí |
| `features.csv` | Las 99 variables de entrada, en orden | Sí (`build_features.py`) |
| `demo_wearable.csv` | 49 ventanas reales de 6 h de una persona con EM del dataset (`prato`), para la **pulsera simulada** | Sí |
| `build_features.py` | Calcula las 99 variables desde `Dataset.zip` | Solo para regenerar `demo_wearable.csv` |
| `predict.py`, `requirements.txt` | Script y versiones originales del equipo que entrenó | No (referencia) |
| `ORIGINAL_README.md` | README original del modelo (en chino) | No (referencia) |

## Cómo lo usa la app

1. **Pulsera simulada** (`backend/app/services/wearable.py`): «reproduce» las ventanas de
   `demo_wearable.csv` como si fueran de la persona usuaria. El día grabado 30/03/2021 pasa a
   ser «hoy» y se respeta la hora. Las ventanas que todavía no han llegado no se muestran.
2. **Modelo base** (`backend/app/ml/hrv_model.py`): estima la fatiga de cada ventana.
3. **Capa personal y combinación** (`backend/app/services/prediction.py`): cuenta en el
   historial de la persona cómo le afectan la subida de temperatura, el calor, la bajada de
   presión y la actividad intensa, y calcula el **riesgo de fatiga de mañana** con sus motivos.

## Detalle técnico: cargar el modelo en Windows

El `.joblib` se guardó en un Mac. XGBoost guarda dentro el estado de su generador aleatorio
(`rng_state`) en un formato de texto que **cambia según el sistema operativo**, y en Windows
falla al cargar («input stream corrupted»). Ese estado solo sirve para entrenar, así que
`hrv_model.py` lo sustituye por el del ordenador actual antes de cargar. Los árboles, y por
tanto las predicciones, no cambian. El archivo `.joblib` no se modifica.

Las versiones de `scikit-learn`, `xgboost`, `joblib` y `numpy` están fijadas en
`backend/pyproject.toml` a las mismas que `requirements.txt`: con otra versión el archivo
podría no cargar.

## Regenerar `demo_wearable.csv` (opcional)

Hace falta `Dataset.zip` (2,9 GB) en la raíz del repo. **No se sube a git**: son datos de
salud de investigación.

```bash
cd backend
uv run python ../model/build_features.py prato --out ../model/demo_wearable.csv
```

Tarda unos 5 segundos por persona. El script original de variables del equipo
(`feature_engineering.py`) no está en el repo; `build_features.py` lo reimplementa siguiendo
`ORIGINAL_README.md`. Comprobación hecha con 6 pacientes: las 99 variables tienen la misma
escala que las medianas guardadas en el modelo, y el error es el esperado (MAE 1,6; con
datos de entrenamiento, así que es optimista). Si el equipo encuentra el script original,
se puede sustituir.

## Por qué `prato`

Es una paciente con EM remitente-recurrente en la que la estimación del modelo sigue mejor
su fatiga real (correlación 0,68 frente a 0,2–0,55 en otros pacientes probados). Así la
demo muestra cómo cambia la estimación a lo largo del día.
