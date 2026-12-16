const STORAGE_KEY = "clube-maratona-api";

const state = {
  api: localStorage.getItem(STORAGE_KEY) || "http://localhost:8080",
  series: [],
  editingId: null,
  confirmingId: null,
  filtro: "",
  offline: "",
  busy: false,
};

const els = {
  apiForm: document.querySelector("#api-form"),
  apiUrl: document.querySelector("#api-url"),
  apiStatus: document.querySelector("#api-status"),
  stage: document.querySelector("#stage"),
  form: document.querySelector("#serie-form"),
  formTitle: document.querySelector("#form-title"),
  formError: document.querySelector("#form-error"),
  cancelEdit: document.querySelector("#cancelar-edicao"),
  submit: document.querySelector("[data-submit]"),
  filtro: document.querySelector("#filtro"),
  fila: document.querySelector("#fila"),
  creditos: document.querySelector("#creditos"),
  filaCount: document.querySelector("#fila-count"),
  creditosCount: document.querySelector("#creditos-count"),
  quantidade: document.querySelector("#quantidadeEpisodios"),
  toasts: document.querySelector("#toasts"),
};

els.apiUrl.value = state.api;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function hue(text) {
  let hash = 0;
  for (const char of String(text)) hash = (hash * 33 + char.charCodeAt(0)) % 360;
  return hash;
}

function normalize(serie) {
  return {
    id: Number(serie.id),
    titulo: String(serie.titulo ?? "").trim(),
    genero: String(serie.genero ?? "").trim(),
    quantidadeEpisodios: Number(serie.quantidadeEpisodios ?? 0),
    episodio: Number(serie.episodio ?? 0),
    status: serie.status,
  };
}

function byId(a, b) {
  return a.id - b.id;
}

function explain(error) {
  if (error instanceof TypeError) {
    return "Não consegui falar com a API. Confira se ela está no ar e se a controller tem @CrossOrigin.";
  }
  return error.message || "Algo deu errado";
}

function toast(message, kind) {
  const item = document.createElement("p");
  item.className = kind === "err" ? "toast err" : "toast";
  item.textContent = message;
  els.toasts.appendChild(item);
  setTimeout(() => item.remove(), 4600);
}

async function request(path, options = {}) {
  const headers = { Accept: "application/json" };
  if (options.body) headers["Content-Type"] = "application/json";

  const response = await fetch(`${state.api}${path}`, { ...options, headers });
  if (response.status === 204) return null;

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    throw new Error(data?.message || data?.error || `Erro ${response.status}`);
  }
  return data;
}

async function load() {
  try {
    const data = await request("/series");
    state.series = Array.isArray(data) ? data.map(normalize).sort(byId) : [];
    state.offline = "";
  } catch (error) {
    state.series = [];
    state.offline = explain(error);
  }
  render();
}

async function run(action, success) {
  if (state.busy) return false;
  state.busy = true;
  document.body.classList.add("is-busy");
  try {
    await action();
    state.confirmingId = null;
    await load();
    if (success) toast(success);
    return true;
  } catch (error) {
    toast(explain(error), "err");
    return false;
  } finally {
    state.busy = false;
    document.body.classList.remove("is-busy");
  }
}

function groups() {
  const query = state.filtro.trim().toLowerCase();
  const matches = (serie) => serie.titulo.toLowerCase().includes(query);
  const maratona = state.series.filter((serie) => serie.status === "MARATONANDO");
  const palco = maratona[0] || null;
  return {
    palco,
    fila: state.series.filter((serie) => matches(serie) && (serie.status === "QUERO_VER" || (serie.status === "MARATONANDO" && serie !== palco))),
    creditos: state.series.filter((serie) => matches(serie) && serie.status === "CONCLUIDA"),
  };
}

function progressLabel(serie) {
  if (serie.episodio <= 0) return `Nenhum episódio ainda, de ${serie.quantidadeEpisodios}`;
  return `Episódio ${serie.episodio} de ${serie.quantidadeEpisodios}`;
}

function reachedEnd(serie) {
  return serie.quantidadeEpisodios > 0 && serie.episodio >= serie.quantidadeEpisodios;
}

function card(serie, actions) {
  const percent = serie.quantidadeEpisodios > 0
    ? Math.min(100, Math.round((serie.episodio / serie.quantidadeEpisodios) * 100))
    : 0;

  return `
    <article class="card ${serie.status === "CONCLUIDA" ? "done" : ""}">
      <p class="genre">${escapeHtml(serie.genero)}</p>
      <h3>${escapeHtml(serie.titulo)}</h3>
      <p class="progress">${escapeHtml(progressLabel(serie))}</p>
      <div class="meter" style="--p: ${percent}%"><span></span></div>
      <div class="card-actions">${actions}</div>
    </article>
  `;
}

function actionButtons(serie) {
  const removing = state.confirmingId === serie.id;
  const remove = removing
    ? `<button type="button" class="btn" data-action="remover" data-id="${serie.id}">Confirmar</button>
       <button type="button" class="text-btn" data-action="cancelar-remocao" data-id="${serie.id}">Cancelar</button>`
    : `<button type="button" class="text-btn" data-action="pedir-remocao" data-id="${serie.id}">Remover</button>`;

  const edit = `<button type="button" class="ghost" data-action="editar" data-id="${serie.id}">Editar</button>`;

  if (serie.status === "QUERO_VER") {
    return `<button type="button" class="btn" data-action="comecar" data-id="${serie.id}">Começar</button>${edit}${remove}`;
  }

  return `${edit}${remove}`;
}

function renderStage(palco) {
  if (state.offline) {
    els.stage.innerHTML = `
      <p class="stage-empty">A sala não achou a API.<small>${escapeHtml(state.offline)}</small></p>
    `;
    return;
  }

  if (!palco) {
    els.stage.innerHTML = `
      <p class="stage-empty">O palco está apagado.<small>Cadastre uma série e aperte Começar na fila.</small></p>
    `;
    return;
  }

  const percent = palco.quantidadeEpisodios > 0
    ? Math.min(100, Math.round((palco.episodio / palco.quantidadeEpisodios) * 100))
    : 0;
  const noFim = reachedEnd(palco);
  const removing = state.confirmingId === palco.id;

  els.stage.innerHTML = `
    <div class="stage-layout">
      <div class="poster" style="--poster: hsl(${hue(palco.titulo)} 62% 42%)">
        <span>${escapeHtml(palco.titulo)}</span>
      </div>
      <div>
        <p class="stage-kicker">No palco agora</p>
        <h2>${escapeHtml(palco.titulo)}</h2>
        <p class="stage-meta">${escapeHtml(palco.genero)}</p>
        <div class="meter" style="--p: ${percent}%"><span></span></div>
        <p class="meter-label">${escapeHtml(progressLabel(palco))}</p>
        <p class="hint">${noFim ? "Chegou no último episódio. Já pode concluir." : "Concluir libera quando o episódio alcançar a quantidade."}</p>
        <div class="actions">
          <button type="button" class="btn" data-action="proximo" data-id="${palco.id}" ${noFim ? "disabled" : ""}>Próximo episódio</button>
          <button type="button" class="ghost" data-action="concluir" data-id="${palco.id}" ${noFim ? "" : "disabled"}>Concluir</button>
          <button type="button" class="ghost" data-action="editar" data-id="${palco.id}">Editar</button>
          ${removing
            ? `<button type="button" class="btn" data-action="remover" data-id="${palco.id}">Confirmar remoção</button>
               <button type="button" class="ghost" data-action="cancelar-remocao" data-id="${palco.id}">Cancelar</button>`
            : `<button type="button" class="ghost" data-action="pedir-remocao" data-id="${palco.id}">Remover</button>`}
        </div>
      </div>
    </div>
  `;
}

function renderShelves() {
  const { fila, creditos } = groups();
  els.filaCount.textContent = fila.length ? String(fila.length) : "";
  els.creditosCount.textContent = creditos.length ? String(creditos.length) : "";

  els.fila.innerHTML = fila.length
    ? fila.map((serie) => card(serie, actionButtons(serie))).join("")
    : `<p class="empty">${state.filtro ? "Nenhuma série da fila com esse título." : "A fila está vazia."}</p>`;

  els.creditos.innerHTML = creditos.length
    ? creditos.map((serie) => card(serie, actionButtons(serie))).join("")
    : `<p class="empty">${state.filtro ? "Nenhum crédito com esse título." : "Ninguém chegou nos créditos ainda."}</p>`;
}

function renderStatus() {
  els.apiStatus.className = state.offline ? "status err" : "status ok";
  els.apiStatus.textContent = state.offline ? "API sem resposta" : `API no ar, ${state.series.length} série(s)`;
}

function showFormError(message) {
  els.formError.hidden = !message;
  els.formError.textContent = message || "";
}

function fillForm(serie) {
  state.editingId = serie ? serie.id : null;
  els.form.titulo.value = serie?.titulo ?? "";
  els.form.genero.value = serie?.genero ?? "";
  els.quantidade.value = serie?.quantidadeEpisodios || "";
  els.quantidade.min = serie ? String(Math.max(1, serie.episodio)) : "1";
  els.formTitle.textContent = serie ? "Editar série" : "Nova série";
  els.submit.textContent = serie ? "Salvar" : "Cadastrar";
  els.cancelEdit.hidden = !serie;
  showFormError("");
}

function render() {
  const { palco } = groups();
  renderStage(palco);
  renderShelves();
  renderStatus();
}

function editingSerie() {
  return state.series.find((serie) => serie.id === state.editingId) || null;
}

els.apiForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.api = els.apiUrl.value.trim().replace(/\/$/, "");
  localStorage.setItem(STORAGE_KEY, state.api);
  load();
});

els.filtro.addEventListener("input", () => {
  state.filtro = els.filtro.value;
  renderShelves();
  renderStage(groups().palco);
});

els.cancelEdit.addEventListener("click", () => fillForm(null));

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const titulo = els.form.titulo.value.trim();
  const genero = els.form.genero.value.trim();
  const quantidadeEpisodios = Number(els.quantidade.value);
  const atual = editingSerie();

  if (!titulo) return showFormError("Título obrigatório");
  if (!genero) return showFormError("Gênero obrigatório");
  if (!Number.isInteger(quantidadeEpisodios) || quantidadeEpisodios < 1) {
    return showFormError("Quantidade de episódios deve ser maior que zero");
  }
  if (atual && quantidadeEpisodios < atual.episodio) {
    return showFormError("Quantidade de episódios não pode ser menor que o episódio atual");
  }

  const body = JSON.stringify({ titulo, genero, quantidadeEpisodios });
  showFormError("");

  const path = atual ? `/series/${atual.id}` : "/series";
  const method = atual ? "PUT" : "POST";
  const success = atual ? "Série atualizada" : "Série cadastrada";
  run(() => request(path, { method, body }), success).then((ok) => {
    if (ok) fillForm(null);
  });
});

document.body.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  if (action === "pedir-remocao") {
    state.confirmingId = id;
    render();
    return;
  }

  if (action === "cancelar-remocao") {
    state.confirmingId = null;
    render();
    return;
  }

  if (action === "editar") {
    const serie = state.series.find((item) => item.id === id);
    if (!serie) return;
    fillForm(serie);
    els.form.scrollIntoView({ behavior: "smooth", block: "center" });
    els.form.titulo.focus();
    return;
  }

  if (action === "comecar") {
    run(() => request(`/series/${id}/comecar`, { method: "PUT" }), "A maratona começou");
  } else if (action === "proximo") {
    run(() => request(`/series/${id}/proximo-episodio`, { method: "POST" }), "Episódio avançou");
  } else if (action === "concluir") {
    run(() => request(`/series/${id}/concluir`, { method: "PUT" }), "Maratona concluída");
  } else if (action === "remover") {
    run(() => request(`/series/${id}`, { method: "DELETE" }), "Série removida");
  }
});

load();
