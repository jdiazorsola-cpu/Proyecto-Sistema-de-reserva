# 🗓️ Sistema de Reservas — Tipo Calendly

Sistema web completo de reservas con integración a **Google Calendar API**. Permite a los usuarios agendar citas seleccionando fecha y horario, con creación automática de eventos en Google Calendar y enlace a Google Meet.

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![Google Calendar](https://img.shields.io/badge/Google_Calendar-API_v3-4285F4?logo=google-calendar&logoColor=white)

---

## ✨ Características

- 📅 **Calendario mensual navegable** con vista de lunes a viernes
- ⏰ **Slots horarios** de 30 minutos (configurable)
- 🟢 **Disponibilidad en tiempo real** sincronizada con Google Calendar
- 🔒 **Prevención de doble reserva** con sistema de locks optimistas
- 📧 **Creación automática** de eventos en Google Calendar
- 🎥 **Link de Google Meet** generado automáticamente
- 📱 **Diseño responsive** mobile-first
- 🌙 **Dark mode** con estética premium
- ⚡ **Rollback automático** si falla la API de Google

---

## 📁 Estructura del Proyecto

```
reservas-app/
├── public/
│   ├── index.html          # Vista pública con calendario
│   ├── styles.css           # Estilos modernos (CSS variables, grid)
│   └── app.js               # Lógica frontend (fetch, validaciones)
├── server/
│   ├── index.js             # Servidor Express + rutas API
│   ├── googleCalendar.js    # Wrapper de Google Calendar API
│   ├── bookings.js          # Lógica de reservas y locks
│   └── db.json              # Base de datos local (JSON)
├── .env.example             # Template de variables de entorno
├── .gitignore               # Archivos ignorados por Git
├── get-refresh-token.js     # Script auxiliar para OAuth2
├── package.json             # Dependencias y scripts npm
└── README.md                # Este archivo
```

---

## 🚀 Instalación

### Requisitos previos

- **Node.js** v18 o superior
- **npm** (incluido con Node.js)
- **Cuenta de Google** con acceso a Google Cloud Console

### Paso 1: Clonar e instalar dependencias

```bash
git clone <tu-repositorio>
cd reservas-app
npm install
```

### Paso 2: Configurar credenciales de Google Cloud

#### 2.1 Crear proyecto en Google Cloud Console

1. Ve a [Google Cloud Console](https://console.cloud.google.com/)
2. Crea un nuevo proyecto (o selecciona uno existente)
3. Ponle un nombre descriptivo, ej: "Sistema de Reservas"

#### 2.2 Habilitar Google Calendar API

1. En el menú lateral, ve a **APIs y servicios** → **Biblioteca**
2. Busca **"Google Calendar API"**
3. Haz clic en **Habilitar**

#### 2.3 Crear credenciales OAuth2

1. Ve a **APIs y servicios** → **Credenciales**
2. Haz clic en **"Crear credenciales"** → **"ID de cliente de OAuth"**
3. Si es la primera vez, configura la **Pantalla de consentimiento OAuth**:
   - Tipo de usuario: **Externo** (para pruebas)
   - Completa nombre de la app y email de contacto
   - En **Permisos**, agrega: `https://www.googleapis.com/auth/calendar`
   - En **Usuarios de prueba**, agrega tu email de Google
4. Vuelve a **Credenciales** → **Crear credenciales** → **ID de cliente de OAuth**:
   - Tipo de aplicación: **Aplicación de escritorio**
   - Nombre: "Reservas App"
5. Descarga o copia el **Client ID** y **Client Secret**

### Paso 3: Configurar variables de entorno

```bash
# Copiar template
cp .env.example .env

# Editar .env con tus credenciales
# En Windows: notepad .env
# En Linux/Mac: nano .env
```

Completa estas variables en tu `.env`:

```env
GOOGLE_CLIENT_ID=123456789-abcdef.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-abcdefghijk
GOOGLE_REFRESH_TOKEN=  # (se genera en el paso 4)
GOOGLE_CALENDAR_ID=primary
TIMEZONE=America/Santiago
```

### Paso 4: Obtener el Refresh Token

```bash
npm run get-token
```

Este script te guiará paso a paso:

1. Te mostrará una URL → ábrela en tu navegador
2. Inicia sesión con tu cuenta de Google
3. Autoriza los permisos de Google Calendar
4. Google te dará un **código de autorización** → cópialo
5. Pégalo en la consola
6. El script te mostrará tu **Refresh Token**
7. Copia el Refresh Token a tu archivo `.env`

> **⚠️ IMPORTANTE:** Si la pantalla de consentimiento dice "app no verificada", haz clic en "Continuar" (es normal en modo de desarrollo).

### Paso 5: Ejecutar la aplicación

```bash
# Modo producción
npm start

# Modo desarrollo (auto-reload)
npm run dev
```

Abre tu navegador en: **http://localhost:3000**

---

## 🔧 API Endpoints

### `GET /api/availability?date=YYYY-MM-DD`

Devuelve los slots disponibles para una fecha específica.

**Ejemplo de respuesta:**
```json
{
  "success": true,
  "data": {
    "date": "2026-06-02",
    "timezone": "America/Santiago",
    "workHours": { "start": "09:00", "end": "18:00" },
    "slotDuration": 30,
    "slots": [
      { "time": "09:00", "available": true, "reason": null },
      { "time": "09:30", "available": false, "reason": "Ya reservado" },
      { "time": "10:00", "available": true, "reason": null }
    ]
  },
  "error": null
}
```

### `POST /api/bookings`

Crea una nueva reserva.

**Body:**
```json
{
  "nombre": "María González",
  "email": "maria@ejemplo.com",
  "motivo": "Consulta inicial sobre el proyecto",
  "fecha": "2026-06-02",
  "hora": "10:00"
}
```

**Respuesta exitosa:**
```json
{
  "success": true,
  "data": {
    "bookingId": "booking_1717200000_abc123",
    "eventId": "google_event_id_here",
    "meetLink": "https://meet.google.com/xxx-yyyy-zzz",
    "fecha": "2026-06-02",
    "hora": "10:00"
  },
  "error": null
}
```

### `GET /api/bookings`

Lista todas las reservas (endpoint admin).

### `GET /api/config`

Devuelve la configuración pública del sistema.

---

## 🔒 Prevención de Doble Reserva

El sistema implementa un mecanismo de **lock optimista** para prevenir condiciones de carrera:

```
Usuario solicita reserva
  │
  ├── 1. Validar datos del formulario (backend)
  ├── 2. Adquirir LOCK en la franja horaria
  │      └── Si ya está bloqueada → Error 409
  ├── 3. Verificar disponibilidad en Google Calendar
  │      └── Si está ocupada → Liberar lock + Error 409
  ├── 4. Crear evento en Google Calendar
  │      └── Si falla → Liberar lock + Error 502
  ├── 5. Persistir reserva en db.json
  │      └── Si falla → Eliminar evento Google + Liberar lock
  └── 6. Liberar LOCK → Responder con éxito (201)
```

- Los locks expiran automáticamente después de **30 segundos**
- Toda validación se realiza en el backend (nunca confiar en frontend)
- Si Google Calendar falla, se ejecuta **rollback automático**

---

## ⚙️ Configuración

| Variable | Descripción | Default |
|----------|-------------|---------|
| `PORT` | Puerto del servidor | `3000` |
| `GOOGLE_CLIENT_ID` | ID de cliente OAuth2 | — |
| `GOOGLE_CLIENT_SECRET` | Secreto del cliente OAuth2 | — |
| `GOOGLE_REFRESH_TOKEN` | Token de refresco para acceso persistente | — |
| `GOOGLE_CALENDAR_ID` | ID del calendario (`primary` = principal) | `primary` |
| `TIMEZONE` | Zona horaria para los eventos | `America/Santiago` |
| `SLOT_DURATION_MINUTES` | Duración de cada slot en minutos | `30` |
| `WORK_HOURS_START` | Hora de inicio laboral | `09:00` |
| `WORK_HOURS_END` | Hora de fin laboral | `18:00` |

---

## 🧪 Probar la Aplicación

1. **Abre** http://localhost:3000 en tu navegador
2. **Selecciona** una fecha en el calendario (solo días laborales futuros)
3. **Elige** un horario disponible (verde)
4. **Completa** el formulario con nombre, email y motivo
5. **Confirma** la reserva
6. **Verifica** que el evento aparezca en tu Google Calendar

### Prueba de doble reserva

Abre dos pestañas del navegador, selecciona el mismo slot en ambas y envía la reserva simultáneamente. Solo una debería tener éxito.

---

## 📦 Dependencias

| Paquete | Versión | Uso |
|---------|---------|-----|
| `express` | ^4.21.0 | Servidor HTTP y routing |
| `googleapis` | ^144.0.0 | Cliente oficial de Google Calendar API |
| `dotenv` | ^16.4.5 | Carga de variables de entorno |
| `cors` | ^2.8.5 | Cross-Origin Resource Sharing |
| `body-parser` | ^1.20.2 | Parseo de JSON en requests |

---

## 📝 Licencia

MIT
