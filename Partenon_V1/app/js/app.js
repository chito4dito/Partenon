async function loadModule(name) {
  const html = await fetch(`modules/${name}/${name}.html`).then(r => r.text());
  document.getElementById("app").innerHTML = html;
  if (window.lucide) lucide.createIcons();
  import(`../modules/${name}/${name}.js`).then(mod => mod.init?.());
}
