/**
 * index.js — Servidor Express principal.
 * Sistema de reservas con integración Google Calendar API.
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const googleCalendar = require('./googleCalendar');
const bookings = require('./bookings');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Configuración del servidor ─────────────────────────────────────
const SLOT_DURATION = parseInt(process.env.SLOT_DURATION_MINUTES) || 30;
const WORK_START = process.env.WORK_HOURS_START || '09:00';
const WORK_END = process.env.WORK_HOURS_END || '18:00';
const TIMEZONE = process.env.TIMEZONE || 'America/Santiago';

// ─── Middleware ─────────────────────────────────────────────────────
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── Utilidades ─────────────────────────────────────────────────────

/**
 * Genera todos los slots posibles para un día laboral.
 * @returns {string[]} Array de horas en formato HH:MM
 */
function generateTimeSlots() {
  const slots = [];
  const [startH, startM] = WORK_START.split(':').map(Number);
  const [endH, endM] = WORK_END.split(':').map(Number);

  let currentMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  while (currentMinutes + SLOT_DURATION <= endMinutes) {
    const h = Math.floor(currentMinutes / 60);
    const m = currentMinutes % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    currentMinutes += SLOT_DURATION;
  }

  return slots;
}

/**
 * Verifica si un slot está ocupado por un evento de Google Calendar.
 * @param {string} slotTime - Hora del slot HH:MM
 * @param {string} date - Fecha YYYY-MM-DD
 * @param {Array} googleEvents - Eventos de Google Calendar
 * @returns {boolean}
 */
function isSlotOccupiedByGoogle(slotTime, date, googleEvents) {
  const slotStart = new Date(`${date}T${slotTime}:00`);
  const slotEnd = new Date(slotStart.getTime() + SLOT_DURATION * 60000);

  return googleEvents.some((event) => {
    const eventStart = new Date(event.start);
    const eventEnd = new Date(event.end);
    // Hay solapamiento si el slot empieza antes de que termine el evento
    // Y el slot termina después de que empiece el evento
    return slotStart < eventEnd && slotEnd > eventStart;
  });
}

/**
 * Validaciones de datos del formulario de reserva.
 */
function validateBookingData(data) {
  const errors = [];

  if (!data.nombre || typeof data.nombre !== 'string' || data.nombre.trim().length < 2) {
    errors.push('El nombre es obligatorio y debe tener al menos 2 caracteres.');
  }

  if (!data.email || typeof data.email !== 'string') {
    errors.push('El email es obligatorio.');
  } else {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(data.email)) {
      errors.push('El formato del email no es válido.');
    }
  }

  if (!data.motivo || typeof data.motivo !== 'string' || data.motivo.trim().length === 0) {
    errors.push('El motivo es obligatorio.');
  } else if (data.motivo.length > 500) {
    errors.push('El motivo no puede exceder 500 caracteres.');
  }

  if (!data.fecha || !/^\d{4}-\d{2}-\d{2}$/.test(data.fecha)) {
    errors.push('La fecha es obligatoria y debe tener formato YYYY-MM-DD.');
  }

  if (!data.hora || !/^\d{2}:\d{2}$/.test(data.hora)) {
    errors.push('La hora es obligatoria y debe tener formato HH:MM.');
  }

  // Validar que la fecha no sea en el pasado
  if (data.fecha) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const bookingDate = new Date(data.fecha + 'T00:00:00');
    if (bookingDate < today) {
      errors.push('No se pueden hacer reservas en fechas pasadas.');
    }
  }

  // Validar que la hora esté dentro del horario laboral
  if (data.hora) {
    const allSlots = generateTimeSlots();
    if (!allSlots.includes(data.hora)) {
      errors.push(`La hora debe estar dentro del horario laboral (${WORK_START} - ${WORK_END}).`);
    }
  }

  return errors;
}

// ─── RUTAS API ──────────────────────────────────────────────────────

/**
 * GET /api/availability?date=YYYY-MM-DD
 * Devuelve los slots del día con su estado (available / booked).
 */
app.get('/api/availability', async (req, res) => {
  try {
    const { date } = req.query;

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        success: false,
        data: null,
        error: 'Parámetro "date" requerido en formato YYYY-MM-DD.',
      });
    }

    // Validar que no sea una fecha pasada
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const queryDate = new Date(date + 'T00:00:00');

    if (queryDate < today) {
      return res.status(400).json({
        success: false,
        data: null,
        error: 'No se puede consultar disponibilidad de fechas pasadas.',
      });
    }

    // Obtener eventos de Google Calendar
    let googleEvents = [];
    try {
      googleEvents = await googleCalendar.getEventsForDate(date);
    } catch (err) {
      console.warn('[API] No se pudieron obtener eventos de Google Calendar:', err.message);
      // Continuamos con solo las reservas locales
    }

    // Obtener reservas locales
    const localBookings = bookings.getBookingsForDate(date);

    // Generar todos los slots posibles
    const allSlots = generateTimeSlots();

    // Marcar disponibilidad
    const slots = allSlots.map((time) => {
      const isGoogleOccupied = isSlotOccupiedByGoogle(time, date, googleEvents);
      const isLocallyBooked = localBookings.some((b) => b.hora === time);
      const localAvailability = bookings.checkSlotAvailability(date, time);

      const available = !isGoogleOccupied && !isLocallyBooked && localAvailability.available;

      return {
        time,
        available,
        reason: !available
          ? isGoogleOccupied
            ? 'Ocupado en Google Calendar'
            : isLocallyBooked
            ? 'Ya reservado'
            : localAvailability.reason || 'No disponible'
          : null,
      };
    });

    console.log(`[API] Disponibilidad consultada para ${date}: ${slots.filter((s) => s.available).length} slots libres`);

    return res.json({
      success: true,
      data: {
        date,
        timezone: TIMEZONE,
        workHours: { start: WORK_START, end: WORK_END },
        slotDuration: SLOT_DURATION,
        slots,
      },
      error: null,
    });
  } catch (error) {
    console.error('[API] Error en /api/availability:', error);
    return res.status(500).json({
      success: false,
      data: null,
      error: 'Error interno al consultar disponibilidad.',
    });
  }
});

/**
 * POST /api/bookings
 * Crea una nueva reserva con validación atómica y lock optimista.
 * Flujo: validar → lock → crear evento Google → persistir → liberar lock
 */
app.post('/api/bookings', async (req, res) => {
  let lockId = null;
  let googleEventId = null;
  let localBookingId = null;

  try {
    const { nombre, email, motivo, fecha, hora } = req.body;

    // ── 1. Validar datos del formulario ──
    const validationErrors = validateBookingData(req.body);
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        data: null,
        error: validationErrors.join(' '),
      });
    }

    console.log(`[API] Nueva reserva solicitada: ${fecha} ${hora} por ${nombre}`);

    // ── 2. Adquirir lock optimista ──
    const lockResult = bookings.acquireLock(fecha, hora);
    if (!lockResult.locked) {
      return res.status(409).json({
        success: false,
        data: null,
        error: lockResult.reason || 'No se pudo reservar esta franja horaria.',
      });
    }
    lockId = lockResult.lockId;

    // ── 3. Doble verificación con Google Calendar ──
    let googleEvents = [];
    try {
      googleEvents = await googleCalendar.getEventsForDate(fecha);
    } catch (err) {
      console.warn('[API] No se pudieron verificar eventos de Google:', err.message);
      // Si no podemos verificar Google, continuamos con la reserva local
    }

    if (isSlotOccupiedByGoogle(hora, fecha, googleEvents)) {
      bookings.releaseLock(lockId);
      return res.status(409).json({
        success: false,
        data: null,
        error: 'Este horario ya está ocupado en Google Calendar.',
      });
    }

    // ── 4. Crear evento en Google Calendar ──
    let googleResult = { eventId: null, meetLink: null };
    try {
      googleResult = await googleCalendar.createEvent(
        { nombre, email, motivo, fecha, hora },
        SLOT_DURATION
      );
      googleEventId = googleResult.eventId;
    } catch (err) {
      console.error('[API] Error al crear evento en Google Calendar:', err.message);
      bookings.releaseLock(lockId);
      return res.status(502).json({
        success: false,
        data: null,
        error: 'No se pudo crear el evento en Google Calendar. Intente nuevamente.',
      });
    }

    // ── 5. Persistir reserva en db.json ──
    let booking;
    try {
      booking = bookings.createBooking(
        { nombre, email, motivo, fecha, hora },
        googleResult.eventId,
        googleResult.meetLink
      );
      localBookingId = booking.id;
    } catch (err) {
      // Rollback: eliminar evento de Google
      console.error('[API] Error al persistir reserva, ejecutando rollback...');
      if (googleEventId) {
        await googleCalendar.deleteEvent(googleEventId);
      }
      bookings.releaseLock(lockId);
      return res.status(500).json({
        success: false,
        data: null,
        error: 'Error al guardar la reserva. Se revirtió el evento de Google Calendar.',
      });
    }

    // ── 6. Liberar lock ──
    bookings.releaseLock(lockId);

    console.log(`[API] ✅ Reserva confirmada: ${booking.id}`);

    return res.status(201).json({
      success: true,
      data: {
        bookingId: booking.id,
        eventId: googleResult.eventId,
        meetLink: googleResult.meetLink,
        fecha: booking.fecha,
        hora: booking.hora,
      },
      error: null,
    });
  } catch (error) {
    console.error('[API] Error inesperado en POST /api/bookings:', error);

    // Cleanup en caso de error inesperado
    if (lockId) bookings.releaseLock(lockId);
    if (googleEventId && !localBookingId) {
      await googleCalendar.deleteEvent(googleEventId);
    }

    return res.status(500).json({
      success: false,
      data: null,
      error: 'Error interno del servidor al procesar la reserva.',
    });
  }
});

/**
 * GET /api/bookings
 * Lista todas las reservas (panel admin).
 */
app.get('/api/bookings', (req, res) => {
  try {
    const allBookings = bookings.getAllBookings();

    return res.json({
      success: true,
      data: allBookings,
      error: null,
    });
  } catch (error) {
    console.error('[API] Error en GET /api/bookings:', error);
    return res.status(500).json({
      success: false,
      data: null,
      error: 'Error al obtener las reservas.',
    });
  }
});

/**
 * GET /api/config
 * Devuelve configuración pública del sistema.
 */
app.get('/api/config', (req, res) => {
  res.json({
    success: true,
    data: {
      slotDuration: SLOT_DURATION,
      workHoursStart: WORK_START,
      workHoursEnd: WORK_END,
      timezone: TIMEZONE,
    },
    error: null,
  });
});

// ─── Fallback para SPA ─────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── Iniciar servidor ───────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║      🗓️  SISTEMA DE RESERVAS — ACTIVO           ║');
  console.log('╠══════════════════════════════════════════════════╣');
  console.log(`║  🌐 URL:       http://localhost:${PORT}             ║`);
  console.log(`║  ⏰ Horario:   ${WORK_START} - ${WORK_END}              ║`);
  console.log(`║  📅 Slot:      ${SLOT_DURATION} minutos                   ║`);
  console.log(`║  🌎 Timezone:  ${TIMEZONE}            ║`);
  console.log('╚══════════════════════════════════════════════════╝');
});
