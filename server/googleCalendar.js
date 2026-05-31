/**
 * googleCalendar.js — Wrapper para Google Calendar API v3
 * Maneja autenticación OAuth2 y operaciones CRUD de eventos.
 */

const { google } = require('googleapis');

// ─── Configuración OAuth2 ───────────────────────────────────────────
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  'http://localhost:3000/oauth2callback'
);

// Seteamos el refresh token para obtener access tokens automáticamente
oauth2Client.setCredentials({
  refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
});

const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || 'primary';
const TIMEZONE = process.env.TIMEZONE || 'America/Santiago';

/**
 * Obtiene los eventos de Google Calendar para una fecha específica.
 * @param {string} date - Fecha en formato YYYY-MM-DD
 * @returns {Array} Lista de eventos con start y end
 */
async function getEventsForDate(date) {
  try {
    const timeMin = new Date(`${date}T00:00:00`);
    const timeMax = new Date(`${date}T23:59:59`);

    const response = await calendar.events.list({
      calendarId: CALENDAR_ID,
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      timeZone: TIMEZONE,
    });

    const events = response.data.items || [];

    return events.map((event) => ({
      id: event.id,
      summary: event.summary || 'Sin título',
      start: event.start.dateTime || event.start.date,
      end: event.end.dateTime || event.end.date,
    }));
  } catch (error) {
    console.error('[GoogleCalendar] Error al obtener eventos:', error.message);
    throw new Error('No se pudieron obtener los eventos de Google Calendar.');
  }
}

/**
 * Crea un evento en Google Calendar.
 * @param {Object} bookingData - Datos de la reserva
 * @param {string} bookingData.nombre - Nombre del cliente
 * @param {string} bookingData.email - Email del cliente
 * @param {string} bookingData.motivo - Motivo de la reunión
 * @param {string} bookingData.fecha - Fecha YYYY-MM-DD
 * @param {string} bookingData.hora - Hora HH:MM
 * @param {number} durationMinutes - Duración en minutos
 * @returns {Object} Evento creado con id y htmlLink
 */
async function createEvent(bookingData, durationMinutes = 30) {
  try {
    const { nombre, email, motivo, fecha, hora } = bookingData;

    const startDateTime = new Date(`${fecha}T${hora}:00`);
    const endDateTime = new Date(startDateTime.getTime() + durationMinutes * 60000);

    const event = {
      summary: `Reserva: ${nombre}`,
      description: `Motivo: ${motivo}\nCliente: ${nombre}\nEmail: ${email}`,
      start: {
        dateTime: startDateTime.toISOString(),
        timeZone: TIMEZONE,
      },
      end: {
        dateTime: endDateTime.toISOString(),
        timeZone: TIMEZONE,
      },
      attendees: [{ email }],
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 60 },
          { method: 'popup', minutes: 15 },
        ],
      },
      conferenceData: {
        createRequest: {
          requestId: `reserva-${Date.now()}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    };

    const response = await calendar.events.insert({
      calendarId: CALENDAR_ID,
      resource: event,
      conferenceDataVersion: 1,
      sendUpdates: 'all',
    });

    console.log(`[GoogleCalendar] Evento creado: ${response.data.id}`);

    return {
      eventId: response.data.id,
      htmlLink: response.data.htmlLink,
      meetLink: response.data.hangoutLink || null,
    };
  } catch (error) {
    console.error('[GoogleCalendar] Error al crear evento:', error.message);
    throw new Error('No se pudo crear el evento en Google Calendar.');
  }
}

/**
 * Elimina un evento de Google Calendar (para rollback).
 * @param {string} eventId - ID del evento a eliminar
 */
async function deleteEvent(eventId) {
  try {
    await calendar.events.delete({
      calendarId: CALENDAR_ID,
      eventId: eventId,
    });
    console.log(`[GoogleCalendar] Evento eliminado (rollback): ${eventId}`);
  } catch (error) {
    console.error('[GoogleCalendar] Error al eliminar evento:', error.message);
    // No lanzamos error aquí, es un best-effort cleanup
  }
}

module.exports = {
  getEventsForDate,
  createEvent,
  deleteEvent,
};
