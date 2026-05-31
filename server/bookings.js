/**
 * bookings.js — Lógica de reservas con sistema de locks optimistas.
 * Previene doble reserva mediante bloqueo atómico de franjas horarias.
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'db.json');
const LOCK_TIMEOUT_MS = 30000; // 30 segundos de timeout para locks

// ─── Utilidades de lectura/escritura ────────────────────────────────

function readDB() {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    console.error('[DB] Error al leer db.json:', error.message);
    return { bookings: [], locks: [] };
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    console.error('[DB] Error al escribir db.json:', error.message);
    throw new Error('Error de persistencia en base de datos.');
  }
}

// ─── Limpieza de locks expirados ────────────────────────────────────

function cleanExpiredLocks(db) {
  const now = Date.now();
  const before = db.locks.length;
  db.locks = db.locks.filter((lock) => now - lock.createdAt < LOCK_TIMEOUT_MS);
  const cleaned = before - db.locks.length;
  if (cleaned > 0) {
    console.log(`[Locks] Limpiados ${cleaned} lock(s) expirado(s).`);
    writeDB(db);
  }
  return db;
}

// ─── Verificar si un slot está ocupado ──────────────────────────────

/**
 * Verifica si un slot específico ya está reservado o bloqueado.
 * @param {string} fecha - Fecha YYYY-MM-DD
 * @param {string} hora - Hora HH:MM
 * @returns {{ available: boolean, reason?: string }}
 */
function checkSlotAvailability(fecha, hora) {
  let db = readDB();
  db = cleanExpiredLocks(db);

  // Verificar si hay una reserva confirmada
  const isBooked = db.bookings.some(
    (b) => b.fecha === fecha && b.hora === hora && b.status === 'confirmed'
  );

  if (isBooked) {
    return { available: false, reason: 'Este horario ya tiene una reserva confirmada.' };
  }

  // Verificar si hay un lock activo
  const isLocked = db.locks.some((l) => l.fecha === fecha && l.hora === hora);

  if (isLocked) {
    return {
      available: false,
      reason: 'Este horario está siendo procesado por otro usuario.',
    };
  }

  return { available: true };
}

// ─── Adquirir lock ──────────────────────────────────────────────────

/**
 * Intenta adquirir un lock optimista sobre un slot.
 * @param {string} fecha - Fecha YYYY-MM-DD
 * @param {string} hora - Hora HH:MM
 * @returns {{ locked: boolean, lockId?: string, reason?: string }}
 */
function acquireLock(fecha, hora) {
  let db = readDB();
  db = cleanExpiredLocks(db);

  // Verificar disponibilidad primero
  const availability = checkSlotAvailability(fecha, hora);
  if (!availability.available) {
    return { locked: false, reason: availability.reason };
  }

  // Crear lock
  const lockId = `lock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const lock = {
    id: lockId,
    fecha,
    hora,
    createdAt: Date.now(),
  };

  db.locks.push(lock);
  writeDB(db);

  console.log(`[Locks] Lock adquirido: ${lockId} para ${fecha} ${hora}`);
  return { locked: true, lockId };
}

// ─── Liberar lock ───────────────────────────────────────────────────

/**
 * Libera un lock específico.
 * @param {string} lockId - ID del lock a liberar
 */
function releaseLock(lockId) {
  const db = readDB();
  db.locks = db.locks.filter((l) => l.id !== lockId);
  writeDB(db);
  console.log(`[Locks] Lock liberado: ${lockId}`);
}

// ─── Crear reserva ──────────────────────────────────────────────────

/**
 * Persiste una reserva confirmada en db.json.
 * @param {Object} bookingData - Datos de la reserva
 * @param {string} eventId - ID del evento de Google Calendar
 * @param {string|null} meetLink - Link de Google Meet
 * @returns {Object} La reserva creada
 */
function createBooking(bookingData, eventId, meetLink) {
  const db = readDB();

  const booking = {
    id: `booking_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    nombre: bookingData.nombre,
    email: bookingData.email,
    motivo: bookingData.motivo,
    fecha: bookingData.fecha,
    hora: bookingData.hora,
    status: 'confirmed',
    googleEventId: eventId,
    meetLink: meetLink,
    createdAt: new Date().toISOString(),
  };

  db.bookings.push(booking);
  writeDB(db);

  console.log(`[Bookings] Reserva creada: ${booking.id}`);
  return booking;
}

// ─── Rollback de reserva ────────────────────────────────────────────

/**
 * Elimina una reserva local (para rollback).
 * @param {string} bookingId - ID de la reserva a eliminar
 */
function rollbackBooking(bookingId) {
  const db = readDB();
  db.bookings = db.bookings.filter((b) => b.id !== bookingId);
  writeDB(db);
  console.log(`[Bookings] Reserva eliminada (rollback): ${bookingId}`);
}

// ─── Obtener reservas de un día ─────────────────────────────────────

/**
 * Obtiene todas las reservas confirmadas para una fecha.
 * @param {string} fecha - Fecha YYYY-MM-DD
 * @returns {Array} Lista de reservas
 */
function getBookingsForDate(fecha) {
  const db = readDB();
  return db.bookings.filter((b) => b.fecha === fecha && b.status === 'confirmed');
}

// ─── Obtener todas las reservas ─────────────────────────────────────

/**
 * Obtiene todas las reservas (para panel admin).
 * @returns {Array} Todas las reservas
 */
function getAllBookings() {
  const db = readDB();
  return db.bookings;
}

module.exports = {
  checkSlotAvailability,
  acquireLock,
  releaseLock,
  createBooking,
  rollbackBooking,
  getBookingsForDate,
  getAllBookings,
};
