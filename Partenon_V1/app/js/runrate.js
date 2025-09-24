/*
 * runrate.js
 *
 * This script implements the MVP functionality for the Run&Rate module of
 * Partenon V2.  It handles data retrieval from the backend API, renders a
 * dynamic table with basic filtering and search, and provides CRUD operations
 * via modals.  The module is designed to load lazily when the corresponding
 * HTML is injected into the SPA.  All variables are scoped to an IIFE to
 * avoid polluting the global namespace.
 */

(() => {
  // Base URL for the Run&Rate API.  Adjust if the backend exposes a
  // different path.  Relative paths are resolved against the SPA origin.
  const apiUrl = '/api/runrate';

  // Local copy of fetched Run&Rate entries.  Each entry is expected to have
  // the following shape:
  // {
  //   id: string|number,
  //   project: string,
  //   client: string,
  //   reference: string,
  //   responsible: string,
  //   date: string (ISO format),
  //   status: string ('OK' or 'KO'),
  //   remarks: string
  // }
  let entries = [];
  let editingId = null;
  let deleteId = null;

  // Cache DOM elements
  const tableBody = () => document.querySelector('#runrateTable tbody');
  const searchInput = () => document.getElementById('searchInput');
  const filterClient = () => document.getElementById('filterClient');
  const filterProject = () => document.getElementById('filterProject');
  const filterStatus = () => document.getElementById('filterStatus');
  const addBtn = () => document.getElementById('addRunRateBtn');
  const modal = () => document.getElementById('runrateModal');
  const modalTitle = () => document.getElementById('modalTitle');
  const form = () => document.getElementById('runrateForm');
  const projectInput = () => document.getElementById('projectInput');
  const clientInput = () => document.getElementById('clientInput');
  const referenceInput = () => document.getElementById('referenceInput');
  const responsibleInput = () => document.getElementById('responsibleInput');
  const dateInput = () => document.getElementById('dateInput');
  const statusInput = () => document.getElementById('statusInput');
  const remarksInput = () => document.getElementById('remarksInput');
  const closeModalBtn = () => document.getElementById('closeModalBtn');
  const cancelModalBtn = () => document.getElementById('cancelModalBtn');
  const deleteModal = () => document.getElementById('deleteModal');
  const closeDeleteModalBtn = () => document.getElementById('closeDeleteModalBtn');
  const cancelDeleteBtn = () => document.getElementById('cancelDeleteBtn');
  const confirmDeleteBtn = () => document.getElementById('confirmDeleteBtn');

  /**
   * Injects minimal styling definitions into the document head.  These rules
   * guarantee that modal dialogs and layout helpers render correctly even if
   * the parent application does not provide corresponding classes.  The
   * definitions use scoped class selectors to avoid interfering with global
   * styles.
   */
  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      /* Layout helpers */
      .runrate-module .d-flex { display: flex; }
      .runrate-module .justify-between { justify-content: space-between; }
      .runrate-module .justify-end { justify-content: flex-end; }
      .runrate-module .align-center { align-items: center; }
      .runrate-module .gap-2 { gap: 0.5rem; }
      .runrate-module .mb-3 { margin-bottom: 1rem; }
      .runrate-module .py-4 { padding-top: 1.5rem; padding-bottom: 1.5rem; }
      .runrate-module .w-100 { width: 100%; }

      /* Table responsive wrapper */
      .runrate-module .table-responsive { overflow-x: auto; }

      /* Modal base styles */
      .runrate-module .modal {
        position: fixed;
        z-index: 1050;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        overflow-y: auto;
        background-color: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .runrate-module .modal-dialog {
        background: #fff;
        border-radius: 0.5rem;
        max-width: 600px;
        width: 90%;
        box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.1);
      }
      .runrate-module .modal-header,
      .runrate-module .modal-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem;
        border-bottom: 1px solid #dee2e6;
      }
      .runrate-module .modal-footer { border-top: none; }
      .runrate-module .modal-title { margin: 0; font-size: 1.25rem; }
      .runrate-module .modal-body { padding: 1rem; }
      .runrate-module .btn-close {
        border: none;
        background: transparent;
        font-size: 1.25rem;
        line-height: 1;
        cursor: pointer;
      }
      /* Default buttons fallback */
      .runrate-module .btn { cursor: pointer; padding: 0.375rem 0.75rem; border-radius: 0.25rem; border: 1px solid transparent; }
      .runrate-module .btn-primary { background-color: #0d6efd; color: #fff; }
      .runrate-module .btn-secondary { background-color: #6c757d; color: #fff; }
      .runrate-module .btn-danger { background-color: #dc3545; color: #fff; }
      .runrate-module .btn:hover { opacity: 0.9; }
      /* Form controls */
      .runrate-module .form-control,
      .runrate-module .form-select { width: 100%; padding: 0.375rem 0.75rem; border: 1px solid #ced4da; border-radius: 0.25rem; }
      .runrate-module .form-label { display: block; margin-bottom: 0.25rem; }
      .runrate-module .text-danger { color: #dc3545; }
      .runrate-module .table { width: 100%; border-collapse: collapse; }
      .runrate-module .table th, .runrate-module .table td { padding: 0.75rem; border-bottom: 1px solid #dee2e6; text-align: left; }
      .runrate-module .table th { background-color: #f8f9fa; font-weight: 600; }
      .runrate-module .text-center { text-align: center; }
    `;
    document.head.appendChild(style);
  }

  /**
   * Fetches the list of Run&Rate entries from the backend API.  If the
   * request fails (e.g. network error or 404), an empty list is used and
   * logged to the console.  After loading, the table and filter controls
   * are populated.
   */
  async function loadEntries() {
    try {
      const res = await fetch(apiUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      entries = Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('No se pudo obtener la lista de pruebas Run&Rate:', err);
      entries = [];
    }
    renderTable();
    populateFilters();
  }

  /**
   * Populates the client and project filter select elements based on unique
   * values present in the loaded entries.  Existing options are cleared
   * before new ones are added.
   */
  function populateFilters() {
    // Helper to clear and add unique options
    const setOptions = (selectElement, list) => {
      const el = selectElement();
      // Preserve the first placeholder option
      const placeholder = el.options[0];
      el.innerHTML = '';
      el.appendChild(placeholder);
      const uniques = Array.from(new Set(list.filter(Boolean)));
      uniques.forEach(value => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = value;
        el.appendChild(opt);
      });
    };
    setOptions(filterClient, entries.map(e => e.client));
    setOptions(filterProject, entries.map(e => e.project));
  }

  /**
   * Renders the Run&Rate table.  Entries are filtered and sorted before
   * rendering.  Filtering criteria are taken from the search input and
   * select elements.  Sorting is optional and left for future iterations.
   */
  function renderTable() {
    const tbody = tableBody();
    tbody.innerHTML = '';
    const search = searchInput().value.trim().toLowerCase();
    const clientFilter = filterClient().value;
    const projectFilter = filterProject().value;
    const statusFilter = filterStatus().value;
    // Filter entries
    const filtered = entries.filter(item => {
      // Search across multiple fields
      const term = [item.project, item.client, item.reference, item.responsible].join(' ').toLowerCase();
      const matchesSearch = !search || term.includes(search);
      const matchesClient = !clientFilter || item.client === clientFilter;
      const matchesProject = !projectFilter || item.project === projectFilter;
      const matchesStatus = !statusFilter || item.status === statusFilter;
      return matchesSearch && matchesClient && matchesProject && matchesStatus;
    });
    // Render rows
    filtered.forEach(item => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(item.project)}</td>
        <td>${escapeHtml(item.client)}</td>
        <td>${escapeHtml(item.reference)}</td>
        <td>${escapeHtml(item.responsible)}</td>
        <td>${formatDate(item.date)}</td>
        <td>${escapeHtml(item.status)}</td>
        <td>${escapeHtml(item.remarks || '')}</td>
        <td class="text-center">
          <button class="btn btn-sm btn-secondary edit-btn" data-id="${item.id}">Editar</button>
          <button class="btn btn-sm btn-danger delete-btn" data-id="${item.id}">Eliminar</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
    // Initialise icons (Lucide) after rows are inserted.  The library
    // transforms elements with the `lucide-*` class into SVG icons.  If
    // lucide is not loaded or fails, this call is ignored.
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /**
   * Escapes HTML special characters to avoid XSS when rendering untrusted
   * strings inside the table.  This function converts &, <, >, " and ' to
   * their corresponding HTML entities.
   * @param {string} unsafe - Raw string to escape
   * @returns {string}
   */
  function escapeHtml(unsafe) {
    return String(unsafe)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Formats a date string into DD/MM/YYYY for display.  If the input is
   * falsy or cannot be parsed, an empty string is returned.
   * @param {string} dateStr
   */
  function formatDate(dateStr) {
    if (!dateStr) return '';
    const dt = new Date(dateStr);
    if (isNaN(dt)) return '';
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = dt.getFullYear();
    return `${day}/${month}/${year}`;
  }

  /**
   * Opens the modal for creating or editing a Run&Rate entry.  When
   * `id` is provided, the form is populated with existing values; otherwise,
   * the form is cleared for a new entry.  The modal overlay is made
   * visible by setting its `display` style.
   * @param {string|number|null} id
   */
  function openFormModal(id = null) {
    editingId = id;
    if (editingId) {
      // Populate form with existing data
      const entry = entries.find(e => String(e.id) === String(editingId));
      if (entry) {
        modalTitle().textContent = 'Editar prueba Run&Rate';
        projectInput().value = entry.project || '';
        clientInput().value = entry.client || '';
        referenceInput().value = entry.reference || '';
        responsibleInput().value = entry.responsible || '';
        dateInput().value = entry.date ? new Date(entry.date).toISOString().substr(0, 10) : '';
        statusInput().value = entry.status || '';
        remarksInput().value = entry.remarks || '';
      }
    } else {
      // Reset form for new entry
      modalTitle().textContent = 'Nueva prueba Run&Rate';
      form().reset();
    }
    modal().style.display = 'flex';
  }

  /**
   * Closes the form modal and resets form/flags.  The modal overlay is
   * hidden by setting its `display` style.
   */
  function closeFormModal() {
    form().reset();
    editingId = null;
    modal().style.display = 'none';
  }

  /**
   * Opens the delete confirmation modal.  Stores the entry id to be
   * removed in `deleteId` so it can be used when confirming.
   * @param {string|number} id
   */
  function openDeleteModal(id) {
    deleteId = id;
    deleteModal().style.display = 'flex';
  }

  /**
   * Closes the delete confirmation modal and clears the cached id.
   */
  function closeDeleteModal() {
    deleteId = null;
    deleteModal().style.display = 'none';
  }

  /**
   * Handles creation or updating of a Run&Rate entry.  Values are read from
   * the form.  Depending on whether `editingId` is set, a POST or PUT
   * request is issued.  When successful, the list is reloaded and the
   * modal closed.  Basic validation is enforced via HTML `required`.
   * The data is trimmed to remove extraneous whitespace.
   * @param {Event} e
   */
  async function handleFormSubmit(e) {
    e.preventDefault();
    const payload = {
      project: projectInput().value.trim(),
      client: clientInput().value.trim(),
      reference: referenceInput().value.trim(),
      responsible: responsibleInput().value.trim(),
      date: dateInput().value,
      status: statusInput().value,
      remarks: remarksInput().value.trim(),
    };
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (editingId) {
        // Update existing entry
        await fetch(`${apiUrl}/${editingId}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(payload),
        });
      } else {
        // Create new entry
        await fetch(apiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
      }
      await loadEntries();
      closeFormModal();
    } catch (err) {
      console.error('Error al guardar la prueba:', err);
    }
  }

  /**
   * Sends a DELETE request for the currently selected entry.  After
   * deletion, the list is refreshed and the modal closed.
   */
  async function confirmDelete() {
    if (!deleteId) return;
    try {
      await fetch(`${apiUrl}/${deleteId}`, { method: 'DELETE' });
      await loadEntries();
    } catch (err) {
      console.error('Error al eliminar la prueba:', err);
    }
    closeDeleteModal();
  }

  /**
   * Wires up event listeners after the DOM content is loaded.  This ensures
   * that all elements exist before referencing them.  Listeners are added
   * for search/filter inputs, add/edit/delete buttons and modal controls.
   */
  function initEventListeners() {
    // Search and filters re-render table on input/change
    searchInput().addEventListener('input', renderTable);
    filterClient().addEventListener('change', renderTable);
    filterProject().addEventListener('change', renderTable);
    filterStatus().addEventListener('change', renderTable);
    // Add new entry
    addBtn().addEventListener('click', () => openFormModal());
    // Table event delegation for edit/delete buttons
    tableBody().addEventListener('click', (e) => {
      const target = e.target;
      if (target.classList.contains('edit-btn')) {
        const id = target.getAttribute('data-id');
        openFormModal(id);
      } else if (target.classList.contains('delete-btn')) {
        const id = target.getAttribute('data-id');
        openDeleteModal(id);
      }
    });
    // Modal control buttons
    closeModalBtn().addEventListener('click', closeFormModal);
    cancelModalBtn().addEventListener('click', closeFormModal);
    form().addEventListener('submit', handleFormSubmit);
    closeDeleteModalBtn().addEventListener('click', closeDeleteModal);
    cancelDeleteBtn().addEventListener('click', closeDeleteModal);
    confirmDeleteBtn().addEventListener('click', confirmDelete);
  }

  // Initialise the module when the DOM is ready.  We inject fallback
  // styles, fetch existing entries and wire up listeners.  Using
  // requestAnimationFrame ensures that code runs after the browser paints
  // the initial layout.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      injectStyles();
      initEventListeners();
      loadEntries();
    });
  } else {
    // Document already loaded
    injectStyles();
    initEventListeners();
    loadEntries();
  }
})();