<p align="center">
  <img src="frontend/public/icons/logo.svg" alt="Logo de Mejórate" width="120">
</p>

# Mejórate

App para personas con Esclerosis Múltiple: registro diario en menos de 30 segundos, racha con hucha, tiempo de mañana, riesgo de fatiga de mañana con sus motivos, agenda y coste oculto de la enfermedad.

- Qué hace la app: [SPEC.md](SPEC.md)
- Reglas para desarrollar: [CLAUDE.md](CLAUDE.md)
- Modelo de fatiga y pulsera simulada: [model/README.md](model/README.md)

> **Estado:** MVP de hackathon completo, con la predicción incluida. `Dataset.zip` **no** hace falta para ejecutar la app: los datos de la pulsera simulada ya están en `model/demo_wearable.csv`.

---

## Probar la app en tu móvil Android

La app es una **PWA**: se abre en Chrome y se instala como si fuera una app normal. El ordenador hace de servidor y el móvil se conecta a él.

Para que Android permita **instalarla**, la dirección tiene que empezar por `https://`. Hay tres formas de conseguirlo:

| Forma | Cuándo usarla | Necesita |
|---|---|---|
| **A. Túnel (recomendada)** | Siempre que el ordenador tenga internet | `cloudflared` |
| **B. Cable USB** | Si en el sitio de la demo no hay internet o el túnel falla | Cable USB y depuración USB |
| **C. Misma wifi** | Solo para echar un vistazo rápido (no se puede instalar) | Móvil y ordenador en la misma wifi |

### 0. Preparar el ordenador (solo la primera vez)

Abre una terminal de **PowerShell** y ejecuta:

```powershell
# Comprueba que están instalados
node --version      # v20 o superior
uv --version

# Si falta alguno:
winget install --id OpenJS.NodeJS.LTS -e
winget install --id astral-sh.uv -e

# Para la forma A (túnel):
winget install --id Cloudflare.cloudflared -e
```

Después de instalar algo, **cierra y vuelve a abrir la terminal** (y VS Code) para que se reconozcan los comandos nuevos.

### 1. Preparar la app (la primera vez y después de cada cambio en el frontend)

```powershell
# Backend: dependencias, configuración y datos de demo
cd backend
uv sync
copy .env.example .env
uv run python -m scripts.seed_demo
cd ..

# Frontend: dependencias y versión final de la app
cd frontend
npm install
npm run build
cd ..
```

`npm run build` crea la carpeta `frontend/dist`, que sirve el backend. **Si cambias algo del frontend, repite `npm run build`.**

### 2. Arrancar el servidor

```powershell
cd backend
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Deja esta terminal abierta. Para comprobar que funciona, abre <http://localhost:8000> en el navegador del ordenador.

---

### Forma A — Túnel con `cloudflared` (recomendada)

1. Abre **otra** terminal y ejecuta:
   ```powershell
   cloudflared tunnel --url http://localhost:8000
   ```
2. Al cabo de unos segundos aparece una dirección como esta:
   ```
   https://palabras-al-azar.trycloudflare.com
   ```
3. En el móvil, abre esa dirección en **Chrome**. Para no teclearla, puedes enviártela por WhatsApp o Telegram.
4. Entra con el usuario de demo (ver abajo).
5. Instala la app: menú **⋮** → **«Añadir a pantalla de inicio»** o **«Instalar aplicación»** → **Instalar**.
6. El icono de **Mejórate** aparece en el móvil. Ábrelo desde ahí: se ve a pantalla completa, sin la barra del navegador.

**Ten en cuenta:**
- **La dirección cambia cada vez** que arrancas `cloudflared`. Si cambia, la app instalada deja de funcionar: desinstálala y repite los pasos 3 a 5. Para la demo, arranca el túnel **una vez** antes de empezar y no lo cierres.
- Cualquiera que tenga la dirección puede abrir la app. Usa solo los datos de demo y cierra el túnel (`Ctrl + C`) al terminar.

### Forma B — Cable USB (sin internet)

Es el plan B para la demo: no depende de la wifi.

1. **En el móvil**, activa las opciones de desarrollador: Ajustes → Información del teléfono → pulsa 7 veces «Número de compilación». Después, en Ajustes → Sistema → Opciones de desarrollador, activa **«Depuración USB»**.
2. **En el ordenador**, instala las herramientas de Android (solo la primera vez):
   ```powershell
   winget install --id Google.PlatformTools -e
   ```
3. Conecta el móvil por USB y acepta el aviso «¿Permitir depuración USB?».
4. Ejecuta:
   ```powershell
   adb devices                        # debe aparecer tu móvil como "device"
   adb reverse tcp:8000 tcp:8000
   ```
5. En el móvil, abre en Chrome **<http://localhost:8000>**. Android trata `localhost` como seguro, así que la app **se puede instalar** igual que en la forma A.

Si desconectas el cable, repite `adb reverse tcp:8000 tcp:8000` al volver a conectarlo.

### Forma C — Misma wifi (solo para mirar)

1. Arranca el servidor escuchando en la red:
   ```powershell
   uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
2. En `backend/.env`, pon `COOKIE_SECURE=false` (sin HTTPS, el inicio de sesión no funciona si no).
3. Busca la IP del ordenador con `ipconfig` (línea «Dirección IPv4», por ejemplo `192.168.1.40`).
4. En el móvil, abre `http://192.168.1.40:8000`.
5. Si Windows pregunta por el firewall, permite el acceso en **redes privadas**.

Así la app funciona, pero **no se puede instalar** ni funciona sin conexión. Vuelve a poner `COOKIE_SECURE=true` al terminar.

---

## Usuario de demo

| Email | Contraseña |
|---|---|
| `demo@example.com` | `mejorate-demo` |

Lo crea `seed_demo` con 400 días de registros, la racha en el nivel 2 (2 € al día, le faltan 331 días para el nivel 3), actividades para mañana, una ayuda de dependencia pendiente desde hace más de un año, un mañana con subida fuerte de temperatura y la **pulsera simulada conectada**.

Para empezar de cero, borra `data/app.db` y vuelve a ejecutar `uv run python -m scripts.seed_demo`. **Ejecútalo también el día de la demo**: las fechas de los datos se calculan desde el día en que se ejecuta.

### Qué enseñar de la predicción

1. **Mañana**, arriba: «Riesgo alto de fatiga» (nivel 4 de 5). Los motivos dicen lo que indica la pulsera hoy y que, cuando sube la temperatura así, Lucía suele tener más fatiga (el 75 % de las veces).
2. Debajo, **«Lo que vemos en ti»**: el 75 % de las veces frente al 20 % de los demás días.
3. La pulsera sigue el ritmo real de la paciente del estudio: por la mañana marca fatiga moderada (unos 4,9 de 10) y a partir de las 16:30 sube a muy alta (6 de 10): el riesgo de mañana pasa a «muy alto».
4. Si haces el registro de hoy con fatiga «Agotador/a» o pulsas «Hoy no tengo fuerzas», el riesgo de mañana sube a «muy alto».
5. **Ajustes → Mi pulsera**: conectar o desconectar la pulsera simulada (con confirmación). Un usuario nuevo ve el permiso «Datos de tu pulsera» en el alta.

### Registro con la voz

En Inicio, **«Registrar con la voz»** (icono de micrófono). La primera vez pide el permiso «Asistente de voz». Después lee cada pregunta con sus opciones numeradas: responde con el número («dos») o la palabra («agotada»). Puedes decir «repite», «salta» o «para». Al final dice el resumen y pregunta «¿Lo guardo?»: di «sí».

- Necesita **Chrome** y que el móvil dé permiso al micrófono (la primera vez lo pregunta). Funciona con `https` (túnel) o `localhost` (cable).
- En Chrome, Google pasa la voz a texto; la app no guarda audio.
- Las opciones se pueden tocar también si la voz falla.

`seed_demo` deja a Lucía sin registro de hoy, para hacerlo en directo. Hasta entonces, la estimación usa la pulsera y el patrón de temperatura.

---

## Problemas frecuentes

| Problema | Solución |
|---|---|
| `node`, `uv` o `cloudflared` «no se reconoce» | Cierra y vuelve a abrir la terminal y VS Code después de instalarlos. |
| No aparece «Instalar aplicación» | Comprueba que la dirección empieza por `https://` (forma A) o es `http://localhost:8000` (forma B). Recarga la página y espera unos segundos. |
| La app instalada se queda en blanco | La dirección del túnel ha cambiado. Desinstala la app y vuelve a instalarla con la dirección nueva. |
| No veo mis últimos cambios | Repite `npm run build` y, en el móvil, cierra la app del todo y vuelve a abrirla (a veces hay que abrirla dos veces porque guarda la versión anterior). |
| No puedo iniciar sesión en la forma C | Revisa que `COOKIE_SECURE=false` está en `backend/.env` y reinicia el servidor. |
| «Sin datos del tiempo ahora mismo» | El ordenador no llega a Open-Meteo. La app sigue funcionando; la demo usa un tiempo de respaldo. |

---

## Para desarrollar (con recarga automática)

Mientras programáis, es más cómodo usar dos terminales y probar en el ordenador con la vista de móvil de Chrome (`F12` → icono de móvil):

```powershell
# Terminal 1
cd backend
uv run uvicorn app.main:app --reload --port 8000

# Terminal 2
cd frontend
npm run dev        # http://localhost:5173
```

Cuando queráis verlo en el Android, haced `npm run build` y seguid la forma A o B.

Datos meteorológicos: [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0).
