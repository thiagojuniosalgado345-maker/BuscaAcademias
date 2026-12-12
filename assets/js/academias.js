/*
  academias.js — lógica das páginas de listagem de academias por cidade.
  Depende da biblioteca Supabase JS e de site.js já carregadas antes.
  Os registros publicados são consultados diretamente no Supabase.

  Cada página de cidade precisa ter:
  <body data-cidade="montes-claros">
  ...e um elemento <section id="listaAcademias">.
*/

const DIAS_SEMANA = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

// Imagem padrão (SVG embutido, não depende de arquivo) usada quando a
// academia ainda não tem foto cadastrada.
window.FOTO_PADRAO = window.FOTO_PADRAO || "data:image/svg+xml;utf8," + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 460'><defs><linearGradient id='f' x1='0' y1='0' x2='1' y2='1'><stop stop-color='#122f59'/><stop offset='.55' stop-color='#174d77'/><stop offset='1' stop-color='#101c3d'/></linearGradient><linearGradient id='y' x1='0' y1='0' x2='1' y2='0'><stop stop-color='#ffd66b'/><stop offset='1' stop-color='#ff9d3d'/></linearGradient></defs><rect width='800' height='460' fill='url(#f)'/><circle cx='680' cy='55' r='210' fill='#33a6c7' opacity='.13'/><circle cx='85' cy='420' r='220' fill='#f5b942' opacity='.10'/><path d='M0 340 Q210 210 390 340 T800 280' fill='none' stroke='#7bd4e8' stroke-opacity='.17' stroke-width='3'/><g transform='translate(400 170)' fill='none' stroke='url(#y)' stroke-width='18' stroke-linecap='round' stroke-linejoin='round'><path d='M-100 0 H100'/><path d='M-132 -54 V54 M-164 -34 V34 M132 -54 V54 M164 -34 V34'/><path d='M-100 -38 V38 M100 -38 V38'/></g><text x='400' y='315' text-anchor='middle' font-family='Arial,sans-serif' font-size='31' font-weight='700' fill='#fff'>FOTO DA UNIDADE</text><text x='400' y='358' text-anchor='middle' font-family='Arial,sans-serif' font-size='21' fill='#d2e1f2'>ainda não disponibilizada</text><text x='400' y='412' text-anchor='middle' font-family='Arial,sans-serif' font-size='15' letter-spacing='3' fill='#ffd66b'>BUSCAACADEMIAS</text></svg>"
);


// Dados de conexão do Supabase. A "publishable key" é segura pra
// ficar exposta no código do site — não dá acesso de escrita,
// só permite o que as regras (RLS) da tabela liberarem.
const SUPABASE_URL = "https://bsihmwcnixszgiaovbnf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_lNPnVij18jTBa1R8QG_TAA_eCizvL9F";
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let academiasDaCidade = [];
let academiaEmExibicao = [];
let localizacaoUsuario = null; // { lat, lng } — preenchido depois que a pessoa autoriza a localização

document.addEventListener("DOMContentLoaded", async () => {
  const cidadeSlug = document.body.dataset.cidade;
  academiasDaCidade = await buscarAcademiasDoSupabase(cidadeSlug);
  academiaEmExibicao = academiasDaCidade.slice();

  renderizarLista(academiaEmExibicao);
  const botaoLocalizacao = document.getElementById("btnUsarLocalizacao");
  if (botaoLocalizacao) botaoLocalizacao.addEventListener("click", obterLocalizacaoUsuario);
  atualizarEstadoLocalizacao();

  // Recalcula o status "aberta/fechada" a cada minuto, sem precisar
  // recarregar a página — assim, se alguém deixar a aba aberta bem
  // no horário de fechar, o badge atualiza sozinho.
  setInterval(() => renderizarLista(academiaEmExibicao), 60000);
});

/* =====================================================
   BUSCA AS ACADEMIAS NO SUPABASE
   Converte os nomes de coluna do banco (snake_case) pro
   formato que o resto do código já espera (camelCase).
===================================================== */
async function buscarAcademiasDoSupabase(cidadeSlug) {
  const { data, error } = await supabaseClient
    .from("academias")
    .select("*")
    .eq("cidade", cidadeSlug)
    .eq("publicado", true);

  if (error) {
    console.error("Erro ao buscar academias no Supabase:", error);
    return [];
  }

  return data.map(converterLinhaDoSupabase);
}

function converterLinhaDoSupabase(linha) {
  return {
    id: linha.id,
    nome: linha.nome,
    categoria: linha.categoria || "Academia",
    bairro: linha.bairro || "",
    endereco: linha.endereco || "",
    foto: linha.foto || FOTO_PADRAO,
    logo: linha.logo || null,
    avaliacao: linha.avaliacao != null ? Number(linha.avaliacao) : null,
    modalidades: linha.modalidades || [],
    whatsapp: linha.whatsapp || "",
    instagram: linha.instagram || "",
    aceitaWellhub: linha.aceita_wellhub,
    aceitaTotalPass: linha.aceita_totalpass,
    detalhesUrl: linha.detalhes_url,
    mapsUrl: linha.maps_url,
    coordenadas:
      linha.latitude != null && linha.longitude != null
        ? { lat: linha.latitude, lng: linha.longitude }
        : null,
    horarios: linha.horarios || {}
  };
}

/* =====================================================
   NORMALIZA O HORÁRIO DE UM DIA EM UMA LISTA DE PERÍODOS,
   ORDENADA DO MAIS CEDO PARA O MAIS TARDE.

   Aceita tanto o formato antigo — um único objeto
   { abre, fecha } — quanto o novo, com vários períodos no
   mesmo dia: [{ abre, fecha }, { abre, fecha }]. Isso é o
   que permite academias como a Fox Trainer, que fecham pro
   almoço no sábado e reabrem à tarde.
===================================================== */
function obterPeriodos(horarioDia) {
  if (!horarioDia) return [];
  const periodos = Array.isArray(horarioDia) ? horarioDia : [horarioDia];
  return periodos.slice().sort((a, b) => a.abre.localeCompare(b.abre));
}

/* =====================================================
   LOCALIZAÇÃO E DISTÂNCIA
   Pede a localização da pessoa (com permissão do navegador)
   e calcula a distância em linha reta até cada academia,
   usando as coordenadas cadastradas em cada uma.
===================================================== */
function atualizarEstadoLocalizacao(mensagem) {
  const status = document.getElementById("statusLocalizacao");
  const botao = document.getElementById("btnUsarLocalizacao");
  if (status && mensagem) status.textContent = mensagem;
  else if (status && localizacaoUsuario) {
    status.textContent = "Distâncias em linha reta calculadas a partir da sua localização.";
  } else if (status) {
    status.textContent = "Compartilhe sua localização para comparar a distância. Sua posição não é salva.";
  }
  if (botao) botao.textContent = localizacaoUsuario ? "Atualizar localização" : "Usar minha localização";
}

function obterLocalizacaoUsuario() {
  const status = document.getElementById("statusLocalizacao");
  const botao = document.getElementById("btnUsarLocalizacao");
  if (!navigator.geolocation) {
    atualizarEstadoLocalizacao("Este navegador não disponibiliza localização. Use o botão Como chegar.");
    return;
  }
  if (status) status.textContent = "Aguardando autorização do navegador…";
  if (botao) botao.disabled = true;

  navigator.geolocation.getCurrentPosition(
    (posicao) => {
      localizacaoUsuario = {
        lat: posicao.coords.latitude,
        lng: posicao.coords.longitude
      };
      atualizarEstadoLocalizacao();
      renderizarLista(academiaEmExibicao);
      if (document.getElementById("ordenar")?.value === "distancia") ordenarAcademias();
      if (botao) botao.disabled = false;
    },
    (erro) => {
      const mensagens = {
        1: "Permissão não concedida. Você ainda pode abrir a rota de cada academia no Maps.",
        2: "Não foi possível determinar sua localização neste momento.",
        3: "A solicitação expirou. Tente novamente."
      };
      atualizarEstadoLocalizacao(mensagens[erro.code] || "Localização indisponível. Use o Maps para ver a rota.");
      if (botao) botao.disabled = false;
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }
  );
}

function grausParaRad(graus) {
  return (graus * Math.PI) / 180;
}

function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // raio da Terra, em km
  const dLat = grausParaRad(lat2 - lat1);
  const dLon = grausParaRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(grausParaRad(lat1)) * Math.cos(grausParaRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function obterDistanciaKm(academia) {
  if (!localizacaoUsuario || !academia.coordenadas) return null;
  return calcularDistanciaKm(
    localizacaoUsuario.lat,
    localizacaoUsuario.lng,
    academia.coordenadas.lat,
    academia.coordenadas.lng
  );
}

function obterTextoDistancia(academia) {
  if (!academia.coordenadas) return "Coordenadas exatas pendentes";
  const distanciaKm = obterDistanciaKm(academia);
  if (distanciaKm === null) return "Ative a localização para ver a distância";
  return `${distanciaKm.toFixed(1).replace(".", ",")} km em linha reta`;
}

function urlComoChegar(academia) {
  const destino = academia.coordenadas
    ? `${academia.coordenadas.lat},${academia.coordenadas.lng}`
    : [academia.nome, academia.endereco, nomeCidadeAtual(), "MG", "Brasil"].filter(Boolean).join(", ");
  return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(destino);
}

function nomeCidadeAtual() {
  return document.body.dataset.cidade === "janauba" ? "Janaúba" : "Montes Claros";
}

function urlBuscaInstagram(academia) {
  const busca = `site:instagram.com ${academia.nome} ${nomeCidadeAtual()} academia`;
  return "https://www.google.com/search?q=" + encodeURIComponent(busca);
}

/* =====================================================
   CALCULA SE ESTÁ ABERTA AGORA, COM BASE NO HORÁRIO
   INFORMADO PELA PRÓPRIA ACADEMIA (sem imprevistos)
===================================================== */
function calcularStatus(horarios) {
  if (!horarios || typeof horarios !== "object" || Object.keys(horarios).length === 0) {
    return { aberta: false, texto: "Horário não informado", desconhecida: true };
  }

  const agora = new Date();
  const diaSemana = agora.getDay();
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();
  const chaveHoje = String(diaSemana);

  if (!Object.prototype.hasOwnProperty.call(horarios, chaveHoje)) {
    return { aberta: false, texto: "Horário não informado", desconhecida: true };
  }

  const periodosHoje = obterPeriodos(horarios[chaveHoje]);

  for (const periodo of periodosHoje) {
    const [horaAbre, minAbre] = periodo.abre.split(":").map(Number);
    const [horaFecha, minFecha] = periodo.fecha.split(":").map(Number);
    const minutosAbre = horaAbre * 60 + minAbre;
    const minutosFecha = horaFecha * 60 + minFecha;

    if (minutosAgora >= minutosAbre && minutosAgora < minutosFecha) {
      return { aberta: true, texto: `Aberta até ${periodo.fecha}` };
    }
  }

  const proximoPeriodoHoje = periodosHoje.find((periodo) => {
    const [horaAbre, minAbre] = periodo.abre.split(":").map(Number);
    return minutosAgora < horaAbre * 60 + minAbre;
  });

  if (proximoPeriodoHoje) {
    return { aberta: false, texto: `Abre hoje às ${proximoPeriodoHoje.abre}` };
  }

  // Só informa a próxima abertura quando todos os dias intermediários foram cadastrados.
  for (let i = 1; i <= 7; i++) {
    const proximoDia = (diaSemana + i) % 7;
    const chaveProximoDia = String(proximoDia);
    if (!Object.prototype.hasOwnProperty.call(horarios, chaveProximoDia)) {
      return { aberta: false, texto: "Horário não informado", desconhecida: true };
    }
    const periodosProximoDia = obterPeriodos(horarios[chaveProximoDia]);
    if (periodosProximoDia.length > 0) {
      const rotulo = i === 1 ? "amanhã" : DIAS_SEMANA[proximoDia];
      return { aberta: false, texto: `Fechada · abre ${rotulo} às ${periodosProximoDia[0].abre}` };
    }
  }

  return { aberta: false, texto: "Fechada", desconhecida: false };
}

function horarioDeHojeTexto(horarios) {
  if (!horarios || typeof horarios !== "object" || Object.keys(horarios).length === 0) {
    return "Horário não informado";
  }

  const chaveHoje = String(new Date().getDay());
  if (!Object.prototype.hasOwnProperty.call(horarios, chaveHoje)) {
    return "Horário não informado";
  }
  const periodosHoje = obterPeriodos(horarios[chaveHoje]);
  if (periodosHoje.length === 0) return "Fechada hoje";
  return periodosHoje.map((p) => `${p.abre} às ${p.fecha}`).join(" e ");
}

/* =====================================================
   SELOS DE PLANOS (Wellhub / TotalPass)
   Só mostra o selo quando a academia CONFIRMOU que aceita.
   Se for false ou null (não confirmado), não aparece nada —
   pra não afirmar algo que ainda não foi checado.
===================================================== */
function gerarSelosDePlanos(academia) {
  const selos = [];

  if (academia.aceitaWellhub) {
    selos.push('<img class="planoLogo" src="assets/img/wellhub-logo.png" alt="Aceita Wellhub" title="Aceita Wellhub">');
  }
  if (academia.aceitaTotalPass) {
    selos.push('<img class="planoLogo" src="assets/img/totalpass-logo.png" alt="Aceita TotalPass" title="Aceita TotalPass">');
  }

  if (selos.length === 0) return "";

  return `<div class="planos">${selos.join("")}</div>`;
}

/* =====================================================
   RENDERIZA OS CARDS
===================================================== */
function escaparHtmlAcademia(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[caractere]));
}

function urlImagemAcademiaSegura(valor) {
  const texto = String(valor || "").trim();
  if (/^data:image\/svg\+xml[;,]/i.test(texto)) return texto;
  try {
    const url = new URL(texto, window.location.href);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch (_) {
    // Usa a imagem padrão para valores inválidos.
  }
  return FOTO_PADRAO;
}

function urlExternaAcademiaSegura(valor) {
  try {
    const url = new URL(String(valor || ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch (_) {
    return "";
  }
}

function urlInstagramAcademiaSegura(valor) {
  const texto = String(valor || "").trim();
  if (!texto) return "";
  const usuario = texto.replace(/^@+/, "");
  if (/^[A-Za-z0-9._]{1,30}$/.test(usuario)) {
    return "https://www.instagram.com/" + encodeURIComponent(usuario) + "/";
  }
  const url = urlExternaAcademiaSegura(texto);
  if (!url) return "";
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "instagram.com" || host === "www.instagram.com" ? url : "";
  } catch (_) {
    return "";
  }
}

/* =====================================================
   RENDERIZA OS CARDS
   Textos e URLs vindos do banco são tratados como dados,
   nunca como HTML confiável.
===================================================== */
function renderizarLista(lista) {
  const container = document.getElementById("listaAcademias");
  if (!container) return;

  const semResultado = document.getElementById("semResultado");
  container.querySelectorAll(".academia").forEach((elemento) => elemento.remove());

  lista.forEach((academia) => {
    const status = calcularStatus(academia.horarios);
    const classeStatus = status.desconhecida
      ? "status semHorario"
      : `status ${status.aberta ? "" : "fechada"}`;
    const nome = String(academia.nome || "Academia");
    const bairro = String(academia.bairro || "");
    const categoria = String(academia.categoria || "Academia");
    const foto = urlImagemAcademiaSegura(academia.foto);
    const id = encodeURIComponent(String(academia.id ?? ""));
    const nota = Number(academia.avaliacao);
    const notaTexto = Number.isFinite(nota) && nota > 0
      ? `⭐ ${nota.toFixed(1).replace(".", ",")}`
      : "Novo";
    const modalidades = Array.isArray(academia.modalidades) ? academia.modalidades : [];
    const instagramUrl = urlInstagramAcademiaSegura(academia.instagram);
    const instagramLink = instagramUrl
      ? `<a class="instagramCardLink" href="${escaparHtmlAcademia(instagramUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir Instagram de ${escaparHtmlAcademia(nome)}">◎ Instagram oficial</a>`
      : `<a class="instagramCardLink instagramBuscaLink" href="${escaparHtmlAcademia(urlBuscaInstagram(academia))}" target="_blank" rel="noopener noreferrer">⌕ Procurar Instagram</a>`;
    const localizacao = `<a class="secondaryBtn" href="${escaparHtmlAcademia(urlComoChegar(academia))}" target="_blank" rel="noopener noreferrer">📍 Como chegar</a>`;

    const card = document.createElement("article");
    card.className = "academia";
    card.dataset.rating = Number.isFinite(nota) ? String(nota) : "";
    card.dataset.open = status.aberta ? "true" : "false";
    card.dataset.name = nome;

    card.innerHTML = `
      <div class="fotoAcademia">
        <img src="${escaparHtmlAcademia(foto)}" alt="${escaparHtmlAcademia(nome)}" loading="lazy">
        <span class="${classeStatus}">${escaparHtmlAcademia(status.texto)}</span>
        <button type="button" class="coracao" onclick="favoritar(this)" aria-label="Favoritar ${escaparHtmlAcademia(nome)}">♡</button>
        <span class="notaFoto">${notaTexto}</span>
      </div>
      <div class="academiaConteudo">
        <h3>${escaparHtmlAcademia(nome)}</h3>
        <div class="modalidades categoriaEstabelecimento">
          <span class="tag">${escaparHtmlAcademia(categoria)}</span>
        </div>
        <div class="local">
          <strong>📍</strong> ${bairro ? escaparHtmlAcademia(bairro) + " · " : ""}<strong>${escaparHtmlAcademia(obterTextoDistancia(academia))}</strong>
        </div>
        <div class="socialLinks">${instagramLink}</div>
        <div class="modalidades">
          ${modalidades.map((modalidade) => `<span class="tag">${escaparHtmlAcademia(modalidade)}</span>`).join("")}
        </div>
        ${gerarSelosDePlanos(academia)}
        <div class="horario">
          🕐 Hoje: <strong>${escaparHtmlAcademia(horarioDeHojeTexto(academia.horarios))}</strong>
        </div>
        <div class="cardBottom">
          <a class="primaryBtn" href="academia.html?id=${id}">Ver detalhes</a>
          ${localizacao}
        </div>
      </div>
    `;

    const imagemCapa = card.querySelector(".fotoAcademia img");
    imagemCapa?.addEventListener("error", () => {
      if (imagemCapa.src !== window.FOTO_PADRAO) {
        imagemCapa.src = window.FOTO_PADRAO;
        imagemCapa.dataset.placeholder = "true";
      }
    }, { once: true });

    container.insertBefore(card, semResultado);
  });

  atualizarContador(lista.length);
  if (semResultado) semResultado.style.display = lista.length === 0 ? "block" : "none";
}

/* =====================================================
   BUSCA / FILTROS / ORDENAÇÃO
===================================================== */
function buscarAcademia() {
  const texto = document.getElementById("campoBusca").value.toLowerCase().trim();
  const filtradas = academiasDaCidade.filter((a) =>
    a.nome.toLowerCase().includes(texto) ||
    a.bairro.toLowerCase().includes(texto) ||
    (a.categoria || "").toLowerCase().includes(texto) ||
    a.modalidades.some((m) => m.toLowerCase().includes(texto))
  );
  academiaEmExibicao = filtradas;
  renderizarLista(filtradas);
}

function mostrarTodas(botao) {
  ativarFiltro(botao);
  document.getElementById("campoBusca").value = "";
  academiaEmExibicao = academiasDaCidade.slice();
  renderizarLista(academiaEmExibicao);
}

function filtrarAvaliadas(botao) {
  ativarFiltro(botao);
  academiaEmExibicao = academiasDaCidade.filter((a) => a.avaliacao >= 4.5);
  renderizarLista(academiaEmExibicao);
}

function filtrarAbertas(botao) {
  ativarFiltro(botao);
  academiaEmExibicao = academiasDaCidade.filter((a) => calcularStatus(a.horarios).aberta);
  renderizarLista(academiaEmExibicao);
}

function filtrarWellhub(botao) {
  ativarFiltro(botao);
  academiaEmExibicao = academiasDaCidade.filter((a) => a.aceitaWellhub === true);
  renderizarLista(academiaEmExibicao);
}

function filtrarTotalPass(botao) {
  ativarFiltro(botao);
  academiaEmExibicao = academiasDaCidade.filter((a) => a.aceitaTotalPass === true);
  renderizarLista(academiaEmExibicao);
}

function ativarFiltro(botao) {
  document.querySelectorAll(".filtro").forEach((f) => f.classList.remove("ativo"));
  botao.classList.add("ativo");
}

function ordenarAcademias() {
  const tipo = document.getElementById("ordenar").value;
  const lista = academiaEmExibicao.slice();

  if (tipo === "rating") lista.sort((a, b) => (b.avaliacao || 0) - (a.avaliacao || 0));
  if (tipo === "nome") lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  if (tipo === "distancia") lista.sort((a, b) => {
    const da = obterDistanciaKm(a);
    const db = obterDistanciaKm(b);
    if (da === null && db === null) return a.nome.localeCompare(b.nome, "pt-BR");
    if (da === null) return 1;
    if (db === null) return -1;
    return da - db;
  });

  academiaEmExibicao = lista;
  renderizarLista(lista);
}

function atualizarContador(quantidade) {
  const contador = document.getElementById("contador");
  if (!contador) return;
  contador.innerText = quantidade === 1
    ? "1 estabelecimento encontrado"
    : `${quantidade} estabelecimentos encontrados`;
}

function favoritar(botao) {
  const favoritado = botao.innerText === "♥";
  botao.innerText = favoritado ? "♡" : "♥";
  botao.style.color = favoritado ? "#fff" : "var(--yellow)";
}

/* =====================================================
   ALTERNAR ENTRE VISÃO "LISTA" E "MAPA"
   Usado no toggle da página de listagem por cidade.
===================================================== */
let mapaInstancia = null;

function mostrarVisaoLista() {
  document.getElementById("academias").style.display = "";
  document.getElementById("blocoMapa").style.display = "none";
  document.getElementById("btnVisaoLista").classList.add("ativo");
  document.getElementById("btnVisaoMapa").classList.remove("ativo");
}

function mostrarVisaoMapa() {
  document.getElementById("academias").style.display = "none";
  document.getElementById("blocoMapa").style.display = "";
  document.getElementById("btnVisaoMapa").classList.add("ativo");
  document.getElementById("btnVisaoLista").classList.remove("ativo");

  if (!mapaInstancia) {
    mapaInstancia = criarMapaAcademias("mapaAcademias", academiasDaCidade);
  }

  // O Leaflet calcula o tamanho do mapa no momento em que é criado.
  // Como o container estava escondido (display:none) até agora, sem
  // isso o mapa aparece cinza/cortado. invalidateSize() corrige.
  setTimeout(() => mapaInstancia.invalidateSize(), 100);
}
