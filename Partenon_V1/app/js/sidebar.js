document.addEventListener("DOMContentLoaded", () => {
  const sidebar = document.getElementById("sidebar");
  const btnSidebar = document.getElementById("btnSidebar");
  const closeSidebar = document.getElementById("closeSidebar");

  // Abrir / cerrar
  btnSidebar?.addEventListener("click", () => sidebar.classList.add("open"));
  closeSidebar?.addEventListener("click", () => sidebar.classList.remove("open"));

  // Solo marcamos activo, la carga del módulo la gestiona app.js
  document.querySelectorAll("#sidebar [data-module]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#sidebar [data-module]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // Inicializar iconos Lucide
  if (window.lucide) lucide.createIcons();
});
