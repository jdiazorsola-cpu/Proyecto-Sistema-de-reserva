/**
 * app.js — Lógica frontend del sistema de reservas.
 * Maneja calendario, slots, formulario de reserva y comunicación con API.
 */

(function () {
  'use strict';

  // ─── Estado de la aplicación ────────────────────────────────────
  const state = {
    currentMonth: new Date().getMonth(),
    currentYear: new Date().getFullYear(),
    selectedDate: null,
    selectedSlot: null,
    slots: [],
    isLoading: false,
  };

  // ─── Nombres en español ─────────────────────────────────────────
  const MONTHS = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];

  const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  // ─── Elementos del DOM ──────────────────────────────────────────
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => document.querySelectorAll(selector);

  const elements = {
    monthTitle: $('#month-title'),
    calendarGrid: $('#calendar-grid'),
    prevMonth: $('#prev-month'),
    nextMonth: $('#next-month'),
    calendarSection: $('#calendar-section'),
    slotsSection: $('#slots-section'),
    slotsGrid: $('#slots-grid'),
    slotsLoading: $('#slots-loading'),
    selectedDateText: $('#selected-date-text'),
    backToCalendar: $('#back-to-calendar'),
    modalOverlay: $('#modal-overlay'),
    bookingModal: $('#booking-modal'),
    modalClose: $('#modal-close'),
    modalSubtitle: $('#modal-subtitle'),
    bookingForm: $('#booking-form'),
    btnSubmit: $('#btn-submit'),
    modalSuccess: $('#modal-success'),
    modalError: $('#modal-error'),
    successDetails: $('#success-details'),
    successMeet: $('#success-meet'),
    meetLink: $('#meet-link'),
    errorDetails: $('#error-details'),
    btnCloseSuccess: $('#btn-close-success'),
    btnRetry: $('#btn-retry'),
    inputNombre: $('#input-nombre'),
    inputEmail: $('#input-email'),
    inputMotivo: $('#input-motivo'),
    motivoCounter: $('#motivo-counter'),
    toastContainer: $('#toast-container'),
  };

  // ─── Utilidades ─────────────────────────────────────────────────

  /**
   * Formatea una fecha para mostrar al usuario.
   * @param {string} dateStr - Fecha YYYY-MM-DD
   * @returns {string} Ej: "Lunes 15 de Junio, 2026"
   */
  function formatDateDisplay(dateStr) {
    const date = new Date(dateStr + 'T12:00:00');
    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const dayName = dayNames[date.getDay()];
    const day = date.getDate();
    const month = MONTHS[date.getMonth()];
    const year = date.getFullYear();
    return `${dayName} ${day} de ${month}, ${year}`;
  }

  /**
   * Formatea una fecha para la API.
   * @param {number} year
   * @param {number} month - 0-indexed
   * @param {number} day
   * @returns {string} YYYY-MM-DD
   */
  function formatDateAPI(year, month, day) {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  /**
   * Verifica si una fecha es hoy.
   */
  function isToday(year, month, day) {
    const today = new Date();
    return today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
  }

  /**
   * Verifica si una fecha está en el pasado.
   */
  function isPast(year, month, day) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(year, month, day);
    return date < today;
  }

  /**
   * Verifica si una fecha cae en fin de semana.
   */
  function isWeekend(year, month, day) {
    const date = new Date(year, month, day);
    const dow = date.getDay();
    return dow === 0 || dow === 6;
  }

  // ─── Toast Notifications ────────────────────────────────────────

  function showToast(message, type = 'info', duration = 4000) {
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;

    const icons = {
      success: '✅',
      error: '❌',
      info: 'ℹ️',
    };

    toast.innerHTML = `<span>${icons[type] || ''}</span> ${message}`;
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast--removing');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  // ─── Renderizar Calendario ──────────────────────────────────────

  function renderCalendar() {
    const { currentYear, currentMonth } = state;

    // Actualizar título
    elements.monthTitle.textContent = `${MONTHS[currentMonth]} ${currentYear}`;

    // Calcular días del mes
    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay = new Date(currentYear, currentMonth + 1, 0);
    const daysInMonth = lastDay.getDate();

    // Día de la semana del primer día (0=Dom, queremos 0=Lun)
    let startDay = firstDay.getDay() - 1;
    if (startDay < 0) startDay = 6;

    // Limpiar grid
    elements.calendarGrid.innerHTML = '';

    // Espacios vacíos antes del primer día
    for (let i = 0; i < startDay; i++) {
      const empty = document.createElement('div');
      empty.className = 'calendar__day calendar__day--empty';
      elements.calendarGrid.appendChild(empty);
    }

    // Días del mes
    for (let day = 1; day <= daysInMonth; day++) {
      const dayEl = document.createElement('div');
      dayEl.className = 'calendar__day';
      dayEl.textContent = day;

      const dateStr = formatDateAPI(currentYear, currentMonth, day);

      if (isToday(currentYear, currentMonth, day)) {
        dayEl.classList.add('calendar__day--today');
      }

      if (isPast(currentYear, currentMonth, day)) {
        dayEl.classList.add('calendar__day--disabled');
      } else if (isWeekend(currentYear, currentMonth, day)) {
        dayEl.classList.add('calendar__day--weekend');
      } else {
        // Día clickeable
        dayEl.addEventListener('click', () => selectDate(dateStr, dayEl));
      }

      if (state.selectedDate === dateStr) {
        dayEl.classList.add('calendar__day--selected');
      }

      elements.calendarGrid.appendChild(dayEl);
    }
  }

  // ─── Navegación de Meses ────────────────────────────────────────

  function prevMonth() {
    if (state.currentMonth === 0) {
      state.currentMonth = 11;
      state.currentYear--;
    } else {
      state.currentMonth--;
    }
    renderCalendar();
  }

  function nextMonth() {
    if (state.currentMonth === 11) {
      state.currentMonth = 0;
      state.currentYear++;
    } else {
      state.currentMonth++;
    }
    renderCalendar();
  }

  // ─── Selección de Fecha ─────────────────────────────────────────

  async function selectDate(dateStr, dayEl) {
    state.selectedDate = dateStr;

    // Actualizar visual del calendario
    $$('.calendar__day--selected').forEach((el) => el.classList.remove('calendar__day--selected'));
    if (dayEl) dayEl.classList.add('calendar__day--selected');

    // Mostrar sección de slots
    elements.calendarSection.style.display = 'none';
    elements.slotsSection.style.display = 'block';
    elements.selectedDateText.textContent = formatDateDisplay(dateStr);

    // Cargar disponibilidad
    await loadAvailability(dateStr);
  }

  // ─── Cargar Disponibilidad ──────────────────────────────────────

  async function loadAvailability(date) {
    state.isLoading = true;
    elements.slotsGrid.innerHTML = '';
    elements.slotsLoading.style.display = 'flex';

    try {
      const response = await fetch(`/api/availability?date=${date}`);
      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error || 'Error al cargar disponibilidad.');
      }

      state.slots = result.data.slots;
      renderSlots(result.data.slots);
    } catch (error) {
      console.error('[Frontend] Error al cargar disponibilidad:', error);
      showToast('Error al cargar horarios disponibles.', 'error');

      elements.slotsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: var(--text-tertiary);">
          <p>⚠️ No se pudieron cargar los horarios.</p>
          <button class="btn btn--ghost" style="margin-top: 1rem;" onclick="location.reload()">Reintentar</button>
        </div>
      `;
    } finally {
      state.isLoading = false;
      elements.slotsLoading.style.display = 'none';
    }
  }

  // ─── Renderizar Slots ───────────────────────────────────────────

  function renderSlots(slots) {
    elements.slotsGrid.innerHTML = '';

    if (!slots || slots.length === 0) {
      elements.slotsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: var(--text-tertiary);">
          <p>No hay horarios configurados para este día.</p>
        </div>
      `;
      return;
    }

    const availableCount = slots.filter((s) => s.available).length;

    if (availableCount === 0) {
      elements.slotsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: var(--text-tertiary);">
          <p>😕 No hay horarios disponibles para este día.</p>
          <p style="font-size: 0.8rem; margin-top: 0.5rem;">Prueba con otra fecha.</p>
        </div>
      `;
      return;
    }

    slots.forEach((slot, index) => {
      const slotEl = document.createElement('div');
      slotEl.className = `slot ${slot.available ? 'slot--available' : 'slot--unavailable'}`;
      slotEl.textContent = slot.time;
      slotEl.style.animationDelay = `${index * 30}ms`;
      slotEl.style.animation = `slotAppear 0.3s ease ${index * 30}ms both`;

      if (slot.available) {
        slotEl.addEventListener('click', () => openBookingModal(slot.time));
        slotEl.title = 'Click para reservar';
      } else {
        slotEl.title = slot.reason || 'No disponible';
      }

      elements.slotsGrid.appendChild(slotEl);
    });
  }

  // ─── Modal de Reserva ───────────────────────────────────────────

  function openBookingModal(time) {
    state.selectedSlot = time;

    // Resetear formulario
    elements.bookingForm.reset();
    elements.bookingForm.style.display = 'flex';
    elements.modalSuccess.style.display = 'none';
    elements.modalError.style.display = 'none';
    clearFormErrors();
    updateCharCounter();

    // Actualizar subtítulo
    elements.modalSubtitle.textContent = `${formatDateDisplay(state.selectedDate)} • ${time}`;

    // Resetear botón
    const btnText = elements.btnSubmit.querySelector('.btn__text');
    const btnLoader = elements.btnSubmit.querySelector('.btn__loader');
    btnText.style.display = 'inline';
    btnLoader.style.display = 'none';
    elements.btnSubmit.disabled = false;

    // Mostrar modal
    elements.modalOverlay.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Focus al primer campo
    setTimeout(() => elements.inputNombre.focus(), 300);
  }

  function closeModal() {
    elements.modalOverlay.classList.remove('active');
    document.body.style.overflow = '';

    // Si se confirmó una reserva, recargar slots
    if (elements.modalSuccess.style.display === 'block') {
      loadAvailability(state.selectedDate);
    }
  }

  // ─── Validación del Formulario ──────────────────────────────────

  function clearFormErrors() {
    $$('.form-error').forEach((el) => (el.textContent = ''));
    $$('.form-input').forEach((el) => el.classList.remove('error'));
  }

  function setFieldError(fieldId, message) {
    const input = $(`#input-${fieldId}`);
    const error = $(`#error-${fieldId}`);
    if (input) input.classList.add('error');
    if (error) error.textContent = message;
  }

  function validateForm() {
    clearFormErrors();
    let isValid = true;

    const nombre = elements.inputNombre.value.trim();
    const email = elements.inputEmail.value.trim();
    const motivo = elements.inputMotivo.value.trim();

    if (!nombre || nombre.length < 2) {
      setFieldError('nombre', 'El nombre debe tener al menos 2 caracteres.');
      isValid = false;
    }

    if (!email) {
      setFieldError('email', 'El correo electrónico es obligatorio.');
      isValid = false;
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        setFieldError('email', 'Formato de email no válido.');
        isValid = false;
      }
    }

    if (!motivo || motivo.length === 0) {
      setFieldError('motivo', 'El motivo es obligatorio.');
      isValid = false;
    } else if (motivo.length > 500) {
      setFieldError('motivo', 'El motivo no puede exceder 500 caracteres.');
      isValid = false;
    }

    return isValid;
  }

  // ─── Enviar Reserva ─────────────────────────────────────────────

  async function submitBooking(e) {
    e.preventDefault();

    if (!validateForm()) return;

    const btnText = elements.btnSubmit.querySelector('.btn__text');
    const btnLoader = elements.btnSubmit.querySelector('.btn__loader');

    // Mostrar loading
    btnText.style.display = 'none';
    btnLoader.style.display = 'inline-flex';
    elements.btnSubmit.disabled = true;

    const bookingData = {
      nombre: elements.inputNombre.value.trim(),
      email: elements.inputEmail.value.trim(),
      motivo: elements.inputMotivo.value.trim(),
      fecha: state.selectedDate,
      hora: state.selectedSlot,
    };

    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error || 'Error al crear la reserva.');
      }

      // Éxito
      showBookingSuccess(result.data, bookingData);
      showToast('¡Reserva confirmada exitosamente!', 'success');
    } catch (error) {
      console.error('[Frontend] Error al enviar reserva:', error);
      showBookingError(error.message);
    } finally {
      btnText.style.display = 'inline';
      btnLoader.style.display = 'none';
      elements.btnSubmit.disabled = false;
    }
  }

  function showBookingSuccess(data, bookingData) {
    elements.bookingForm.style.display = 'none';
    elements.modalError.style.display = 'none';
    elements.modalSuccess.style.display = 'block';

    elements.successDetails.innerHTML = `
      Tu cita para el <strong>${formatDateDisplay(bookingData.fecha)}</strong>
      a las <strong>${bookingData.hora}</strong> ha sido confirmada.<br/>
      Recibirás una invitación en <strong>${bookingData.email}</strong>.
    `;

    // Mostrar link de Meet si existe
    if (data.meetLink) {
      elements.successMeet.style.display = 'block';
      elements.meetLink.href = data.meetLink;
    } else {
      elements.successMeet.style.display = 'none';
    }
  }

  function showBookingError(message) {
    elements.bookingForm.style.display = 'none';
    elements.modalSuccess.style.display = 'none';
    elements.modalError.style.display = 'block';

    elements.errorDetails.textContent = message || 'Ha ocurrido un error inesperado.';
  }

  // ─── Character Counter ──────────────────────────────────────────

  function updateCharCounter() {
    const length = elements.inputMotivo.value.length;
    elements.motivoCounter.textContent = `${length} / 500`;

    if (length > 450) {
      elements.motivoCounter.style.color = length > 500 ? 'var(--accent-danger)' : 'var(--accent-warning)';
    } else {
      elements.motivoCounter.style.color = 'var(--text-tertiary)';
    }
  }

  // ─── Event Listeners ───────────────────────────────────────────

  function initEventListeners() {
    // Navegación del calendario
    elements.prevMonth.addEventListener('click', prevMonth);
    elements.nextMonth.addEventListener('click', nextMonth);

    // Volver al calendario
    elements.backToCalendar.addEventListener('click', () => {
      elements.slotsSection.style.display = 'none';
      elements.calendarSection.style.display = 'block';
    });

    // Modal
    elements.modalClose.addEventListener('click', closeModal);
    elements.modalOverlay.addEventListener('click', (e) => {
      if (e.target === elements.modalOverlay) closeModal();
    });

    // Cerrar modal con Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && elements.modalOverlay.classList.contains('active')) {
        closeModal();
      }
    });

    // Formulario
    elements.bookingForm.addEventListener('submit', submitBooking);

    // Contador de caracteres
    elements.inputMotivo.addEventListener('input', updateCharCounter);

    // Botones de estados del modal
    elements.btnCloseSuccess.addEventListener('click', closeModal);
    elements.btnRetry.addEventListener('click', () => {
      elements.modalError.style.display = 'none';
      elements.bookingForm.style.display = 'flex';
    });

    // Limpiar errores al escribir
    elements.inputNombre.addEventListener('input', () => {
      elements.inputNombre.classList.remove('error');
      $('#error-nombre').textContent = '';
    });

    elements.inputEmail.addEventListener('input', () => {
      elements.inputEmail.classList.remove('error');
      $('#error-email').textContent = '';
    });

    elements.inputMotivo.addEventListener('input', () => {
      elements.inputMotivo.classList.remove('error');
      $('#error-motivo').textContent = '';
    });
  }

  // ─── Inicialización ─────────────────────────────────────────────

  function init() {
    renderCalendar();
    initEventListeners();
    console.log('[Reservas] App inicializada correctamente.');
  }

  // Ejecutar al cargar el DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
