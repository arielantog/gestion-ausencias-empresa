const state = {
  currentUser: null,
  people: [],
  coordinators: [],
  leaveTypes: [],
  requests: [],
  specialDays: [],
  holidaySuggestions: [],
  rejectingRequestId: null,
  deletingSpecialDayId: null,
  activeScreen: "home",
  filters: {
    personId: "",
    status: "",
    mineOnly: false
  }
};

const PANEL_STATE_PREFIX = "psolutions_absence_panel_state_";

const elements = {
  appShell: document.querySelector("#app-shell"),
  loginShell: document.querySelector("#login-shell"),
  loginForm: document.querySelector("#login-form"),
  loginUsername: document.querySelector("#login-username"),
  loginPassword: document.querySelector("#login-password"),
  loginError: document.querySelector("#login-error"),
  requestForm: document.querySelector("#request-form"),
  specialDayForm: document.querySelector("#special-day-form"),
  personId: document.querySelector("#personId"),
  coordinatorId: document.querySelector("#coordinatorId"),
  leaveType: document.querySelector("#leaveType"),
  startDate: document.querySelector("#startDate"),
  endDate: document.querySelector("#endDate"),
  quantity: document.querySelector("#quantity"),
  quantityField: document.querySelector("#quantity-field"),
  quantityLabel: document.querySelector("#quantity-label"),
  filterPerson: document.querySelector("#filterPerson"),
  filterStatus: document.querySelector("#filterStatus"),
  filterMine: document.querySelector("#filterMine"),
  filterPersonWrap: document.querySelector("#filter-person-wrap"),
  filterMineWrap: document.querySelector("#filter-mine-wrap"),
  requestsBody: document.querySelector("#requests-body"),
  requestsActionsHead: document.querySelector("#requests-actions-head"),
  metricsGrid: document.querySelector("#metrics-grid"),
  timeline: document.querySelector("#timeline"),
  specialDaysList: document.querySelector("#special-days-list"),
  holidaySuggestionsList: document.querySelector("#holiday-suggestions-list"),
  metricTemplate: document.querySelector("#metric-card-template"),
  themeToggle: document.querySelector("#themeToggle"),
  brandLogo: document.querySelector("#brandLogo"),
  loginLogo: document.querySelector("#loginLogo"),
  appNav: document.querySelector("#app-nav"),
  navHome: document.querySelector("#nav-home"),
  navSpecialDays: document.querySelector("#nav-special-days"),
  navCollaborators: document.querySelector("#nav-collaborators"),
  sessionName: document.querySelector("#session-name"),
  sessionRole: document.querySelector("#session-role"),
  logoutButton: document.querySelector("#logoutButton"),
  specialDaysPanel: document.querySelector("#special-days-panel"),
  collaboratorsBody: document.querySelector("#collaborators-body"),
  personField: document.querySelector("#person-field"),
  coordinatorField: document.querySelector("#coordinator-field"),
  heroEyebrow: document.querySelector("#hero-eyebrow"),
  heroTitle: document.querySelector("#hero-title"),
  heroDescription: document.querySelector("#hero-description"),
  requestPanelTitle: document.querySelector("#request-panel-title"),
  requestPanelCopy: document.querySelector("#request-panel-copy"),
  requestsPanelTitle: document.querySelector("#requests-panel-title"),
  requestsPanelCopy: document.querySelector("#requests-panel-copy"),
  timelineCopy: document.querySelector("#timeline-copy"),
  rejectModal: document.querySelector("#reject-modal"),
  rejectModalClose: document.querySelector("#reject-modal-close"),
  rejectComment: document.querySelector("#reject-comment"),
  rejectCancel: document.querySelector("#reject-cancel"),
  rejectConfirm: document.querySelector("#reject-confirm"),
  deleteSpecialDayModal: document.querySelector("#delete-special-day-modal"),
  deleteSpecialDayCopy: document.querySelector("#delete-special-day-copy"),
  deleteSpecialDayCancel: document.querySelector("#delete-special-day-cancel"),
  deleteSpecialDayConfirm: document.querySelector("#delete-special-day-confirm")
};

const statusLabels = {
  approved: "Aprobado",
  pending: "Pendiente",
  rejected: "Rechazado"
};

const specialDayLabels = {
  holiday: "Feriado",
  "non-working": "No laborable",
  reduced: "Jornada reducida"
};

const typeClassMap = {
  vacaciones: "type-vacation",
  estudio: "type-study",
  medico: "type-medical",
  tramites: "type-personal"
};

init();

async function init() {
  bindTheme();
  bindForms();
  setupPanelCollapse();
  await restoreSession();
}

function bindTheme() {
  const savedTheme = localStorage.getItem("ps-theme");
  if (savedTheme === "light") {
    document.body.classList.add("theme-light");
  }

  syncLogos();

  elements.themeToggle?.addEventListener("click", () => {
    document.body.classList.toggle("theme-light");
    localStorage.setItem(
      "ps-theme",
      document.body.classList.contains("theme-light") ? "light" : "dark"
    );
    syncLogos();
  });
}

function bindForms() {
  elements.loginForm.addEventListener("submit", handleLoginSubmit);
  elements.logoutButton.addEventListener("click", handleLogout);
  elements.requestForm.addEventListener("submit", handleRequestSubmit);
  elements.specialDayForm.addEventListener("submit", handleSpecialDaySubmit);
  elements.leaveType.addEventListener("change", syncQuantityFieldState);
  elements.personId.addEventListener("change", syncCoordinatorByPerson);
  elements.startDate.addEventListener("change", syncQuantityFieldState);
  elements.endDate.addEventListener("change", syncQuantityFieldState);
  elements.filterPerson.addEventListener("change", handleFilterChange);
  elements.filterStatus.addEventListener("change", handleFilterChange);
  elements.filterMine.addEventListener("change", handleFilterChange);
  elements.navHome?.addEventListener("click", () => setActiveScreen("home"));
  elements.navSpecialDays?.addEventListener("click", () => setActiveScreen("special-days"));
  elements.navCollaborators?.addEventListener("click", () => setActiveScreen("collaborators"));
  elements.rejectModalClose.addEventListener("click", closeRejectModal);
  elements.rejectCancel.addEventListener("click", closeRejectModal);
  elements.rejectConfirm.addEventListener("click", handleRejectConfirm);
  elements.deleteSpecialDayCancel?.addEventListener("click", closeDeleteSpecialDayModal);
  elements.deleteSpecialDayConfirm?.addEventListener("click", handleDeleteSpecialDayConfirm);
  elements.rejectModal.addEventListener("click", (event) => {
    if (event.target === elements.rejectModal) {
      closeRejectModal();
    }
  });
  elements.deleteSpecialDayModal?.addEventListener("click", (event) => {
    if (event.target === elements.deleteSpecialDayModal) {
      closeDeleteSpecialDayModal();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.rejectModal.hidden) {
      closeRejectModal();
    }
    if (event.key === "Escape" && elements.deleteSpecialDayModal && !elements.deleteSpecialDayModal.hidden) {
      closeDeleteSpecialDayModal();
    }
  });
}

function syncLogos() {
  const isLight = document.body.classList.contains("theme-light");
  for (const logo of [elements.brandLogo, elements.loginLogo]) {
    if (!logo) continue;
    logo.src = isLight ? logo.dataset.logoLight : logo.dataset.logoDark;
  }
}

function applyPanelCollapsedState(panel, toggleButton, isCollapsed) {
  panel.classList.toggle("is-collapsed", isCollapsed);
  toggleButton.classList.toggle("is-collapsed", isCollapsed);
  toggleButton.setAttribute("title", isCollapsed ? "Expandir sección" : "Colapsar sección");
  toggleButton.setAttribute("aria-label", isCollapsed ? "Expandir sección" : "Colapsar sección");
  toggleButton.setAttribute("aria-expanded", String(!isCollapsed));
}

function setupPanelCollapse() {
  const panels = document.querySelectorAll(".panel[id]");
  for (const panel of panels) {
    const panelTitle = panel.querySelector(":scope > .panel-title");
    if (!panelTitle) continue;

    if (panelTitle.querySelector(".panel-toggle-btn")) continue;

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "panel-toggle-btn";
    toggleButton.innerHTML = `
      <svg class="panel-toggle-icon" viewBox="0 0 24 24" aria-hidden="true">
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>
    `;

    const storageKey = `${PANEL_STATE_PREFIX}${panel.id}`;
    const isCollapsed = localStorage.getItem(storageKey) === "collapsed";
    applyPanelCollapsedState(panel, toggleButton, isCollapsed);

    toggleButton.addEventListener("click", () => {
      const nextCollapsed = !panel.classList.contains("is-collapsed");
      applyPanelCollapsedState(panel, toggleButton, nextCollapsed);
      localStorage.setItem(storageKey, nextCollapsed ? "collapsed" : "expanded");
    });

    panelTitle.append(toggleButton);
  }
}

async function restoreSession() {
  try {
    const response = await fetch("/api/auth/me");
    if (!response.ok) {
      showLogin();
      return;
    }

    const payload = await response.json();
    state.currentUser = payload.user;
    await loadData();
  } catch (_error) {
    showLogin();
  }
}

function showLogin(message = "") {
  elements.appShell.hidden = true;
  elements.loginShell.hidden = false;
  elements.loginError.hidden = !message;
  elements.loginError.textContent = message;
}

function showApp() {
  elements.loginShell.hidden = true;
  elements.appShell.hidden = false;
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  elements.loginError.hidden = true;

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: elements.loginUsername.value.trim(),
        password: elements.loginPassword.value
      })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: "No se pudo iniciar sesion." }));
      showLogin(error.message);
      return;
    }

    const payload = await response.json();
    state.currentUser = payload.user;
    await loadData();
    elements.loginForm.reset();
  } catch (_error) {
    showLogin("Se inicio sesion, pero no se pudieron cargar tus datos.");
  }
}

async function handleLogout() {
  await fetch("/api/auth/logout", { method: "POST" });
  state.currentUser = null;
  state.people = [];
  state.coordinators = [];
  state.leaveTypes = [];
  state.requests = [];
  state.specialDays = [];
  state.rejectingRequestId = null;
  state.deletingSpecialDayId = null;
  state.activeScreen = "home";
  showLogin();
}

async function loadData() {
  const response = await fetch("/api/bootstrap");

  if (response.status === 401) {
    showLogin("Tu sesion vencio. Volve a ingresar.");
    throw new Error("Sesion vencida");
  }

  if (!response.ok) {
    throw new Error("No se pudo cargar el tablero");
  }

  const payload = await response.json();
  state.currentUser = payload.currentUser;
  state.people = payload.people;
  state.coordinators = payload.coordinators;
  state.leaveTypes = payload.leaveTypes;
  state.requests = payload.requests;
  state.specialDays = payload.specialDays;
  state.holidaySuggestions = [];

  populateSelects();
  renderSession();
  renderAll();
  if (state.currentUser?.role === "coordinator") {
    await loadHolidaySuggestions();
  }
  showApp();
}

function populateSelects() {
  fillOptions(elements.personId, state.people, (item) => ({
    value: item.id,
    label: item.name
  }));

  fillOptions(elements.coordinatorId, state.coordinators, (item) => ({
    value: item.id,
    label: item.name
  }));

  fillOptions(elements.leaveType, state.leaveTypes, (item) => ({
    value: item.id,
    label: item.label
  }));

  if (state.people[0]) {
    elements.personId.value = String(state.people[0].id);
    elements.coordinatorId.value = String(state.people[0].coordinatorId);
  }

  populateRequestFilters();
  syncQuantityFieldState();
}

function fillOptions(select, items, mapper) {
  select.innerHTML = "";
  for (const item of items) {
    const option = document.createElement("option");
    const mapped = mapper(item);
    option.value = String(mapped.value);
    option.textContent = mapped.label;
    select.append(option);
  }
}

function renderSession() {
  const isCoordinator = state.currentUser?.role === "coordinator";
  elements.sessionName.textContent = state.currentUser?.displayName ?? "";
  elements.sessionRole.textContent = "";

  elements.personField.hidden = true;
  elements.coordinatorField.hidden = true;
  elements.specialDaysPanel.hidden = !isCoordinator;
  elements.requestsActionsHead.hidden = !isCoordinator;
  elements.filterPersonWrap.hidden = !isCoordinator;
  elements.filterMineWrap.hidden = !isCoordinator;
  elements.appNav.hidden = !isCoordinator;

  elements.personId.disabled = true;
  elements.coordinatorId.disabled = true;

  elements.heroEyebrow.textContent = isCoordinator ? "COORDINACION" : "MI ESPACIO";
  elements.heroTitle.textContent = isCoordinator
    ? "Aprobaciones, ausencias y calendario laboral del equipo"
    : "Tus solicitudes y el calendario laboral en un solo lugar";
  elements.heroDescription.textContent = isCoordinator
    ? "Revisá solicitudes, aprobá o rechazá pedidos y definí feriados o jornadas especiales para toda la empresa."
    : "Consultá tus solicitudes, cargá nuevas ausencias y seguí el calendario laboral definido por coordinación.";
  elements.requestPanelTitle.textContent = isCoordinator
    ? "Nueva solicitud"
    : "Cargar una nueva solicitud";
  elements.requestPanelCopy.textContent =
    "La solicitud se carga sobre tu propio perfil y se asigna automaticamente a tu coordinacion.";
  elements.requestsPanelTitle.textContent = isCoordinator ? "Solicitudes de toda la empresa" : "Tus solicitudes";
  elements.requestsPanelCopy.textContent = isCoordinator
    ? "Vista operativa para revisar el estado general del equipo."
    : "Seguimiento de tus pedidos y sus aprobaciones.";
  elements.timelineCopy.textContent = isCoordinator
    ? "Resumen de feriados, dias no laborables y jornadas especiales."
    : "Calendario con feriados y jornadas especiales definidos por coordinación.";
  if (!isCoordinator) {
    state.activeScreen = "home";
  }
}

function syncCoordinatorByPerson() {
  const person = state.people.find((item) => item.id === Number(elements.personId.value));
  if (person) {
    elements.coordinatorId.value = String(person.coordinatorId);
  }
}

function syncQuantityFieldState() {
  const startDate = elements.startDate.value;
  const endDate = elements.endDate.value;

  elements.endDate.min = startDate || "";

  if (!startDate || !endDate) {
    elements.quantityLabel.textContent = "Cantidad";
    elements.quantity.disabled = false;
    elements.quantity.step = "0.5";
    elements.quantity.min = "0.5";
    return;
  }

  if (endDate < startDate) {
    elements.endDate.setCustomValidity("La fecha hasta debe ser igual o mayor a la fecha desde.");
    elements.quantityLabel.textContent = "Cantidad";
    return;
  }

  elements.endDate.setCustomValidity("");

  if (startDate === endDate) {
    elements.quantityLabel.textContent = "Cantidad (horas)";
    elements.quantity.disabled = false;
    elements.quantity.step = "0.5";
    elements.quantity.min = "0.5";
    if (!elements.quantity.value || Number(elements.quantity.value) <= 0) {
      elements.quantity.value = "8";
    }
    return;
  }

  const days = getInclusiveDayCount(startDate, endDate);
  elements.quantityLabel.textContent = "Cantidad (dias)";
  elements.quantity.value = String(days);
  elements.quantity.disabled = true;
  elements.quantity.step = "1";
  elements.quantity.min = "1";
}

function renderAll() {
  renderMetrics();
  renderRequestsTable();
  renderHolidaySuggestions();
  renderSpecialDays();
  renderTimeline();
  renderCollaborators();
  syncScreenVisibility();
  setupPanelCollapse();
}

function renderMetrics() {
  const isCoordinator = state.currentUser?.role === "coordinator";
  const pending = state.requests.filter((item) => item.status === "pending").length;
  const approvedHoursOff = state.requests
    .filter((item) => item.unit === "hours" && item.status === "approved")
    .reduce((total, item) => total + Number(item.quantity), 0);

  const cards = isCoordinator
    ? [
        {
          label: "Solicitudes pendientes",
          value: pending,
          helper: "Solicitudes pendientes de aprobacion"
        },
        {
          label: "Vacaciones disponibles",
          value: getAvailableVacationDays(),
          helper: "Dias disponibles segun fecha de ingreso y vacaciones aprobadas"
        }
      ]
    : [
        { label: "Solicitudes pendientes", value: pending, helper: "Tus pedidos esperando respuesta" },
        {
          label: "Vacaciones disponibles",
          value: getAvailableVacationDays(),
          helper: "Dias disponibles segun fecha de ingreso y vacaciones aprobadas"
        },
        {
          label: "Horas off aprobadas",
          value: approvedHoursOff,
          helper: "Medico programado y tramites ya aprobados"
        }
      ];

  elements.metricsGrid.innerHTML = "";

  for (const card of cards) {
    const node = elements.metricTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector(".metric-label").textContent = card.label;
    node.querySelector(".metric-value").textContent = card.value;
    node.querySelector(".metric-helper").textContent = card.helper;
    elements.metricsGrid.append(node);
  }
}

function getAvailableVacationDays() {
  const hireDate = state.currentUser?.hireDate;
  if (!hireDate) {
    return 0;
  }

  const accrued = getVacationEntitlement(hireDate);
  const used = state.requests
    .filter(
      (item) =>
        item.type === "vacaciones" &&
        item.status === "approved" &&
        new Date(item.startDate).getFullYear() === new Date().getFullYear()
    )
    .reduce((total, item) => total + Number(item.quantity), 0);

  return Math.max(accrued - used, 0);
}

function getVacationEntitlement(hireDate) {
  const start = new Date(`${hireDate}T00:00:00`);
  const today = new Date();
  let years = today.getFullYear() - start.getFullYear();
  const beforeAnniversary =
    today.getMonth() < start.getMonth() ||
    (today.getMonth() === start.getMonth() && today.getDate() < start.getDate());

  if (beforeAnniversary) {
    years -= 1;
  }

  if (years < 5) return 14;
  if (years < 10) return 21;
  if (years < 20) return 28;
  return 35;
}

function sumRequestsByUnit(unit) {
  return state.requests
    .filter((item) => item.unit === unit && item.status !== "rejected")
    .reduce((total, item) => total + Number(item.quantity), 0);
}

function renderRequestsTable() {
  const isCoordinator = state.currentUser?.role === "coordinator";
  const requests = getFilteredRequests();
  elements.requestsBody.innerHTML = "";

  for (const request of requests) {
    const row = document.createElement("tr");
    const canAct =
      isCoordinator &&
      request.status === "pending" &&
      request.coordinatorId === state.currentUser?.coordinatorId;
    row.innerHTML = `
      <td>
        <strong>${request.personName}</strong>
      </td>
      <td><span class="type-pill ${typeClassMap[request.type] || ""}">${request.typeLabel}</span></td>
      <td class="requests-date-cell">${formatDate(request.startDate)}${request.startDate !== request.endDate ? ` al ${formatDate(request.endDate)}` : ""}</td>
      <td>${request.quantity} ${request.unit === "days" ? "dia/s" : "hora/s"}</td>
      <td>
        <div class="status-cell">
          <span class="status-pill status-${request.status}">${statusLabels[request.status]}</span>
          ${request.status === "rejected" && request.approverComment ? `
            <button
              class="info-badge"
              type="button"
              title="${escapeHtml(request.approverComment)}"
              aria-label="Ver motivo de rechazo"
            >
              i
            </button>
          ` : ""}
        </div>
      </td>
      <td>${request.coordinatorName}</td>
      <td>${request.reason || "Sin detalle"}</td>
      ${isCoordinator ? `<td>${canAct ? `
        <div class="row-actions">
          <div class="approval-actions compact-actions">
            <button
              class="icon-action icon-approve"
              type="button"
              data-action="approved"
              data-id="${request.id}"
              title="Aprobar"
              aria-label="Aprobar solicitud"
            >
              <span aria-hidden="true">✓</span>
            </button>
            <button
              class="icon-action icon-reject"
              type="button"
              data-action="rejected"
              data-id="${request.id}"
              title="Rechazar"
              aria-label="Rechazar solicitud"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        </div>
      ` : '<span class="muted">Sin acciones</span>'}</td>` : ""}
    `;

    if (canAct) {
      row.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const requestId = Number(button.dataset.id);
        if (button.dataset.action === "approved") {
          await updateRequestStatus(requestId, "approved", "");
          return;
        }

        openRejectModal(requestId);
      });
    }

    elements.requestsBody.append(row);
  }
}

function populateRequestFilters() {
  fillSelectWithPlaceholder(
    elements.filterPerson,
    "Todas",
    state.people.map((item) => ({ value: item.id, label: item.name }))
  );

  elements.filterPerson.value = state.filters.personId;
  elements.filterStatus.value = state.filters.status;
  elements.filterMine.checked = state.filters.mineOnly;
}

function fillSelectWithPlaceholder(select, placeholder, items) {
  select.innerHTML = "";

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = placeholder;
  select.append(defaultOption);

  for (const item of items) {
    const option = document.createElement("option");
    option.value = String(item.value);
    option.textContent = item.label;
    select.append(option);
  }
}

function handleFilterChange() {
  state.filters.personId = elements.filterPerson.value;
  state.filters.status = elements.filterStatus.value;
  state.filters.mineOnly = elements.filterMine.checked;
  renderRequestsTable();
}

function getFilteredRequests() {
  const today = getTodayIso();

  return state.requests.filter((request) => {
    if (request.endDate < today) {
      return false;
    }

    if (state.filters.status && request.status !== state.filters.status) {
      return false;
    }

    if (state.currentUser?.role === "coordinator") {
      if (state.filters.personId && String(request.personId) !== state.filters.personId) {
        return false;
      }

      if (state.filters.mineOnly && request.coordinatorId !== state.currentUser.coordinatorId) {
        return false;
      }
    }

    return true;
  });
}

function setActiveScreen(screen) {
  state.activeScreen = screen;
  syncScreenVisibility();
}

function syncScreenVisibility() {
  const screens = document.querySelectorAll("[data-screen]");
  const isCoordinator = state.currentUser?.role === "coordinator";
  const activeScreen = isCoordinator ? state.activeScreen : "home";

  for (const screen of screens) {
    screen.hidden = screen.dataset.screen !== activeScreen;
  }

  for (const button of [elements.navHome, elements.navSpecialDays, elements.navCollaborators]) {
    button?.classList.remove("is-active");
  }

  if (activeScreen === "home") elements.navHome?.classList.add("is-active");
  if (activeScreen === "special-days") elements.navSpecialDays?.classList.add("is-active");
  if (activeScreen === "collaborators") elements.navCollaborators?.classList.add("is-active");
}

function renderCollaborators() {
  if (!elements.collaboratorsBody) return;

  const collaborators = state.people.filter((person) => !person.isCoordinator);
  elements.collaboratorsBody.innerHTML = "";

  for (const collaborator of collaborators) {
    const row = document.createElement("tr");
    const originalCoordinatorId = String(collaborator.coordinatorId ?? "");
    const coordinatorOptions = state.coordinators
      .map(
        (coordinator) =>
          `<option value="${coordinator.id}" ${String(coordinator.id) === originalCoordinatorId ? "selected" : ""}>${coordinator.name}</option>`
      )
      .join("");

    row.innerHTML = `
      <td><strong>${collaborator.name}</strong></td>
      <td>
        <select class="coordinator-assign-select" data-person-id="${collaborator.id}">
          ${coordinatorOptions}
        </select>
      </td>
      <td>
        <button class="ghost-btn save-row-btn" type="button" data-person-id="${collaborator.id}" hidden>Actualizar</button>
      </td>
    `;

    const saveButton = row.querySelector("button[data-person-id]");
    const select = row.querySelector("select[data-person-id]");
    const syncRowAction = () => {
      if (!saveButton || !select) return;
      saveButton.hidden = select.value === originalCoordinatorId;
    };

    select?.addEventListener("change", syncRowAction);
    syncRowAction();

    saveButton?.addEventListener("click", async () => {
      const response = await fetch(`/api/people/${collaborator.id}/coordinator`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coordinatorId: Number(select.value) })
      });

      if (!response.ok) {
        return;
      }

      await loadData();
    });

    elements.collaboratorsBody.append(row);
  }
}

function renderSpecialDays() {
  if (!elements.specialDaysList) return;

  const upcomingSpecialDays = getUpcomingSpecialDays();
  elements.specialDaysList.innerHTML = "";

  if (!upcomingSpecialDays.length) {
    const emptyState = document.createElement("article");
    emptyState.className = "special-day-item";
    emptyState.innerHTML = '<div class="muted">No hay proximos dias festivos o jornadas especiales configuradas.</div>';
    elements.specialDaysList.append(emptyState);
    return;
  }

  for (const item of upcomingSpecialDays) {
    const card = document.createElement("article");
    card.className = "special-day-item";
    card.innerHTML = `
      <div class="special-day-copy">
        <strong>${formatDate(item.date)} - ${item.name}</strong>
        <div class="muted">${specialDayLabels[item.type]} - ${item.workHours} hora/s</div>
        ${item.notes ? `<div class="muted">${item.notes}</div>` : ""}
      </div>
      <button class="danger-link" type="button" data-id="${item.id}">Eliminar</button>
    `;

    const deleteButton = card.querySelector("button[data-id]");
    deleteButton?.addEventListener("click", () => {
      openDeleteSpecialDayModal(item);
    });

    elements.specialDaysList.append(card);
  }
}

function renderHolidaySuggestions() {
  if (!elements.holidaySuggestionsList) return;

  elements.holidaySuggestionsList.innerHTML = "";

  if (!state.holidaySuggestions.length) {
    const emptyState = document.createElement("article");
    emptyState.className = "special-day-item";
    emptyState.innerHTML = '<div class="muted">No hay sugerencias de feriados para este mes y el proximo.</div>';
    elements.holidaySuggestionsList.append(emptyState);
    return;
  }

  for (const item of state.holidaySuggestions) {
    const card = document.createElement("article");
    card.className = "special-day-item";
    card.innerHTML = `
      <div class="special-day-copy">
        <strong>${formatDate(item.date)} - ${item.name}</strong>
      </div>
      ${
        item.configured
          ? '<span class="status-pill status-approved">Ya cargado</span>'
          : `<button class="ghost-btn save-row-btn" type="button" data-date="${item.date}">Agregar feriado</button>`
      }
    `;

    const addButton = card.querySelector("button[data-date]");
    addButton?.addEventListener("click", async () => {
      const response = await fetch("/api/special-days", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: item.date,
          name: item.name,
          type: "holiday",
          workHours: 0,
          notes: ""
        })
      });

      if (!response.ok) {
        return;
      }

      const specialDay = await response.json();
      state.specialDays.unshift(specialDay);
      state.holidaySuggestions = state.holidaySuggestions.map((suggestion) =>
        suggestion.date === item.date ? { ...suggestion, configured: true } : suggestion
      );
      renderHolidaySuggestions();
      renderSpecialDays();
      renderTimeline();
    });

    elements.holidaySuggestionsList.append(card);
  }
}

function renderTimeline() {
  elements.timeline.innerHTML = "";

  const upcomingSpecialDays = getUpcomingSpecialDays();

  if (!upcomingSpecialDays.length) {
    const item = document.createElement("article");
    item.className = "timeline-item";
    item.innerHTML = '<div class="timeline-note">No hay proximos dias festivos o jornadas especiales configuradas.</div>';
    elements.timeline.append(item);
    return;
  }

  const orderedEntries = upcomingSpecialDays;

  for (const entry of orderedEntries) {
    const item = document.createElement("article");
    item.className = "timeline-item";

    item.innerHTML = `
      <div class="timeline-compact">
        <div class="timeline-heading">
          <strong>${formatDate(entry.date)}</strong>
          <span class="timeline-tag">${specialDayLabels[entry.type]}</span>
        </div>
        <div class="timeline-main">
          <div class="timeline-title">${entry.name}</div>
          ${entry.notes ? `<div class="timeline-note">${entry.notes}</div>` : ""}
        </div>
        <div class="timeline-hours">
          <span class="timeline-hours-label">Jornada</span>
          <strong>${entry.workHours} hora/s</strong>
        </div>
      </div>
    `;

    elements.timeline.append(item);
  }
}

async function handleRequestSubmit(event) {
  event.preventDefault();

  const selectedType = state.leaveTypes.find((item) => item.id === elements.leaveType.value);
  const payload = {
    personId: Number(elements.personId.value),
    type: elements.leaveType.value,
    startDate: elements.startDate.value,
    endDate: elements.endDate.value,
    quantity: Number(elements.quantity.value),
    unit: elements.startDate.value === elements.endDate.value ? "hours" : "days",
    reason: document.querySelector("#reason").value
  };

  const response = await fetch("/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    return;
  }

  const request = await response.json();
  state.requests.unshift(request);
  elements.requestForm.reset();

  if (state.people[0]) {
    elements.personId.value = String(state.people[0].id);
    elements.coordinatorId.value = String(state.people[0].coordinatorId);
  }

  elements.quantity.disabled = false;
  syncQuantityFieldState();
  renderAll();
}

async function handleSpecialDaySubmit(event) {
  event.preventDefault();

  const payload = {
    date: document.querySelector("#specialDate").value,
    name: document.querySelector("#specialName").value,
    type: document.querySelector("#specialType").value,
    workHours: Number(document.querySelector("#specialHours").value),
    notes: document.querySelector("#specialNotes").value
  };

  const response = await fetch("/api/special-days", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    return;
  }

  const specialDay = await response.json();
  state.specialDays.unshift(specialDay);
  elements.specialDayForm.reset();
  state.holidaySuggestions = state.holidaySuggestions.map((item) =>
    item.date === specialDay.date ? { ...item, configured: true } : item
  );
  renderHolidaySuggestions();
  renderSpecialDays();
  renderTimeline();
}

async function updateRequestStatus(id, status, approverComment) {
  const response = await fetch(`/api/requests/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, approverComment })
  });

  if (!response.ok) {
    return;
  }

  const updated = await response.json();
  state.requests = state.requests.map((item) => (item.id === id ? updated : item));
  renderAll();
}

function openRejectModal(requestId) {
  state.rejectingRequestId = requestId;
  elements.rejectComment.value = "";
  elements.rejectModal.hidden = false;
  elements.rejectComment.focus();
}

function closeRejectModal() {
  state.rejectingRequestId = null;
  elements.rejectComment.value = "";
  elements.rejectModal.hidden = true;
}

function openDeleteSpecialDayModal(item) {
  state.deletingSpecialDayId = item.id;
  elements.deleteSpecialDayCopy.textContent = `Se eliminara "${item.name}" del ${formatDate(item.date)}.`;
  elements.deleteSpecialDayModal.hidden = false;
}

function closeDeleteSpecialDayModal() {
  state.deletingSpecialDayId = null;
  if (elements.deleteSpecialDayModal) {
    elements.deleteSpecialDayModal.hidden = true;
  }
}

async function handleRejectConfirm() {
  if (!state.rejectingRequestId) {
    closeRejectModal();
    return;
  }

  const comment = elements.rejectComment.value.trim();
  if (!comment) {
    elements.rejectComment.focus();
    return;
  }

  await updateRequestStatus(state.rejectingRequestId, "rejected", comment);
  closeRejectModal();
}

async function handleDeleteSpecialDayConfirm() {
  if (!state.deletingSpecialDayId) {
    closeDeleteSpecialDayModal();
    return;
  }

  const deletedSpecialDay = state.specialDays.find((entry) => entry.id === state.deletingSpecialDayId);
  await fetch(`/api/special-days/${state.deletingSpecialDayId}`, { method: "DELETE" });
  state.specialDays = state.specialDays.filter((entry) => entry.id !== state.deletingSpecialDayId);
  state.holidaySuggestions = state.holidaySuggestions.map((item) =>
    item.date === deletedSpecialDay?.date
      ? { ...item, configured: false }
      : item
  );
  closeDeleteSpecialDayModal();
  renderHolidaySuggestions();
  renderSpecialDays();
  renderTimeline();
}

async function loadHolidaySuggestions() {
  const response = await fetch("/api/holiday-suggestions");
  if (!response.ok) {
    return;
  }

  const payload = await response.json();
  state.holidaySuggestions = payload.suggestions ?? [];
  renderHolidaySuggestions();
}

function formatDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${value}T00:00:00`));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function getInclusiveDayCount(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const diffMs = end.getTime() - start.getTime();
  return Math.floor(diffMs / 86400000) + 1;
}

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function getUpcomingSpecialDays() {
  const today = getTodayIso();
  return state.specialDays
    .filter((item) => item.date >= today)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
}
