/*
  academia-perfil.js — lógica da página de perfil único de uma
  academia (academia.html). A mesma página serve pra QUALQUER
  academia: ela lê o "id" na URL (ex: academia.html?id=2), busca
  os dados no Supabase e monta a página automaticamente.

  Depende de site.js já carregado antes (pro menu/dropdown de
  cidade funcionar igual nas outras páginas).
*/

const SUPABASE_URL = "https://bsihmwcnixszgiaovbnf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_lNPnVij18jTBa1R8QG_TAA_eCizvL9F";
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const DIAS_SEMANA = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

// Imagem padrão (SVG embutido, não depende de arquivo) usada quando a
// academia ainda não tem foto cadastrada.
window.FOTO_PADRAO = window.FOTO_PADRAO || "data:image/svg+xml;utf8," + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 260'><rect width='400' height='260' fill='#0A1E3D'/>" +
  "<g fill='none' stroke='#2C4A78' stroke-width='10' stroke-linecap='round'><path d='M140 122h120'/><path d='M122 92v60M102 102v40M278 92v60M298 102v40'/></g>" +
  "<text x='200' y='200' font-family='Arial,sans-serif' font-size='16' text-anchor='middle' fill='#4E6A96'>Foto em breve</text></svg>"
);

function escaparHtml(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function formatarReais(valor) {
  const n = Number(valor);
  return n.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2
  });
}

function urlHttpSegura(valor) {
  try {
    const url = new URL(String(valor || ""), window.location.href);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch (_) {
    return "";
  }
}

function urlImagemPerfilSegura(valor) {
  const texto = String(valor || "").trim();
  if (/^data:image\/svg\+xml[;,]/i.test(texto)) return texto;
  return urlHttpSegura(texto) || FOTO_PADRAO;
}

function urlInstagramSegura(valor) {
  const texto = String(valor || "").trim();
  if (!texto) return "";
  if (/^https?:\/\//i.test(texto)) {
    const url = urlHttpSegura(texto);
    if (!url) return "";
    try {
      const host = new URL(url).hostname.toLowerCase();
      return host === "instagram.com" || host === "www.instagram.com" ? url : "";
    } catch (_) {
      return "";
    }
  }
  const usuario = texto.replace(/^@+/, "").replace(/[^a-zA-Z0-9._]/g, "");
  return usuario ? `https://www.instagram.com/${encodeURIComponent(usuario)}/` : "";
}

const NOMES_ESTRUTURA = {
  estacionamento: "Estacionamento",
  piscina: "Piscina",
  vestiario: "Vestiário",
  chuveiro: "Chuveiro",
  ar_condicionado: "Ar-condicionado",
  cardio: "Área de cardio",
  musculacao: "Área de musculação",
  wifi: "Wi-Fi",
  armarios: "Armários",
  bebedouro: "Bebedouro",
  acessibilidade: "Acessibilidade",
  portas_adaptadas_cadeirantes: "Entrada acessível para cadeirantes",
  banheiro: "Banheiro",
  banheiro_adulto: "Banheiro",
  banheiro_acessivel: "Banheiro acessível",
  area_alongamento: "Área de alongamento",
  area_funcional: "Área de treinamento funcional",
  pesos_livres: "Área de pesos livres",
  personal_trainer: "Personal trainer",
  nutricionista: "Nutricionista",
  fisioterapeuta: "Fisioterapeuta",
  loja_artigos_esportivos: "Loja de artigos esportivos",
  mini_bar: "Minibar",
  cafeteria: "Cafeteria",
  toalhas_banho: "Toalhas de banho",
  toalhas_treino: "Toalhas de treino",
  higiene_pessoal: "Itens de higiene pessoal",
  itens_higiene_pessoal: "Itens de higiene pessoal",
  elevador: "Elevador",
  infantil: "Espaço infantil",
  espaco_infantil: "Espaço infantil",
  avaliacao_bioimpedancia: "Avaliação por bioimpedância",
  bioimpedancia: "Avaliação por bioimpedância",
  climatizador: "Climatização",
  ar_livre: "Área ao ar livre",
  sala_aulas: "Sala de aulas"
};

let academiaIdAtual = null;
let mapaPerfil = null; // guarda o mapa pra não recriar (o Leaflet dá erro se iniciar 2x)
let notaSelecionada = 0;

document.addEventListener("DOMContentLoaded", async () => {
  const id = new URLSearchParams(window.location.search).get("id");

  if (!id) {
    mostrarErro("Academia não encontrada. Volte e tente de novo.");
    return;
  }

  academiaIdAtual = id;

  const { data: academia, error } = await supabaseClient
    .from("academias")
    .select("*")
    .eq("id", id)
    .eq("publicado", true)
    .single();

  if (error || !academia) {
    mostrarErro("Não foi possível carregar essa academia agora.");
    return;
  }

  renderizarPerfil(academia);
  configurarFormularioAvaliacao(id);
  carregarAvaliacoes(id);
  escutarAtualizacoesEmTempoReal(id);
});

/* =====================================================
   TEMPO REAL — quando alguém avalia essa academia (mesmo
   sendo outra pessoa, em outro celular/computador), a nota
   e a lista de avaliações atualizam sozinhas nesta tela,
   sem precisar recarregar a página.
===================================================== */
function escutarAtualizacoesEmTempoReal(academiaId) {
  supabaseClient
    .channel(`academia-${academiaId}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "academias", filter: `id=eq.${academiaId}` },
      (payload) => {
        renderizarPerfil(payload.new);
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "avaliacoes", filter: `academia_id=eq.${academiaId}` },
      () => {
        carregarAvaliacoes(academiaId);
      }
    )
    .subscribe();
}

function mostrarErro(mensagem) {
  document.getElementById("perfilConteudo").innerHTML = `<p class="semResultado"><strong>${mensagem}</strong></p>`;
}

/* =====================================================
   HORÁRIOS (mesma lógica usada na listagem, em academias.js)
===================================================== */
function obterPeriodos(horarioDia) {
  if (!horarioDia) return [];
  const periodos = Array.isArray(horarioDia) ? horarioDia : [horarioDia];
  return periodos.slice().sort((a, b) => a.abre.localeCompare(b.abre));
}

function calcularStatus(horarios) {
  if (!horarios || typeof horarios !== "object" || Object.keys(horarios).length === 0) {
    return { aberta: false, texto: "Horário não informado", desconhecida: true };
  }

  const agora = new Date();
  const diaSemana = agora.getDay();
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();
  const chaveHoje = String(diaSemana);

  // Dia ausente = informação não cadastrada; null/[] = fechado.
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

/* =====================================================
   RENDERIZA A PÁGINA INTEIRA A PARTIR DOS DADOS
===================================================== */
function renderizarPerfil(academia) {
  document.title = `${academia.nome} | BuscaAcademias`;

  document.getElementById("breadcrumbPerfil").innerHTML =
    `<a href="index.html">Início</a> &nbsp;›&nbsp; ${escaparHtml(academia.nome)}`;

  document.getElementById("nomeAcademia").textContent = academia.nome;
  document.getElementById("enderecoAcademia").textContent =
    academia.endereco || `${academia.bairro || ""}`.trim() || "Endereço não informado";

  const fotoCapa = document.getElementById("fotoCapa");
  fotoCapa.src = urlImagemPerfilSegura(academia.foto);
  fotoCapa.alt = String(academia.nome || "Academia");
  fotoCapa.addEventListener("error", () => {
    if (fotoCapa.src !== window.FOTO_PADRAO) {
      fotoCapa.src = window.FOTO_PADRAO;
    }
  }, { once: true });

  const status = calcularStatus(academia.horarios);
  const statusEl = document.getElementById("statusAcademia");
  statusEl.textContent = status.texto;
  statusEl.classList.toggle("fechada", !status.aberta && !status.desconhecida);
  statusEl.classList.toggle("semHorario", Boolean(status.desconhecida));

  const nota = academia.avaliacao != null ? Number(academia.avaliacao) : NaN;
  const temNota = !isNaN(nota) && nota > 0;
  const qtdAvaliacoes = academia.numero_avaliacoes || 0;
  document.getElementById("notaAcademia").textContent =
    temNota ? `⭐ ${nota.toFixed(1).replace(".", ",")}` : "Sem avaliações ainda";
  document.getElementById("numAvaliacoes").textContent =
    temNota && qtdAvaliacoes ? `(${qtdAvaliacoes} ${qtdAvaliacoes === 1 ? "avaliação" : "avaliações"})` : "";

  document.getElementById("modalidadesAcademia").innerHTML =
    (academia.modalidades || []).map((m) => `<span class="tag">${escaparHtml(m)}</span>`).join("");

  const selos = [];
  if (academia.aceita_wellhub) {
    selos.push('<img class="planoLogo" src="assets/img/wellhub-logo.png" alt="Aceita Wellhub" title="Aceita Wellhub">');
  }
  if (academia.aceita_totalpass) {
    selos.push('<img class="planoLogo" src="assets/img/totalpass-logo.png" alt="Aceita TotalPass" title="Aceita TotalPass">');
  }
  document.getElementById("planosAcademia").innerHTML = selos.join("");

  // Mapa embutido com o pino dessa academia
  const secaoLocalizacao = document.getElementById("mapaAcademiaUnica");
  const linkGoogleMaps = document.getElementById("linkGoogleMaps");

  if (academia.latitude != null && academia.longitude != null) {
    if (!mapaPerfil) {
      mapaPerfil = criarMapaAcademias("mapaAcademiaUnica", [{
        id: academia.id,
        nome: academia.nome,
        bairro: academia.bairro,
        foto: academia.foto || FOTO_PADRAO,
        logo: academia.logo || null,
        avaliacao: Number(academia.avaliacao),
        coordenadas: { lat: academia.latitude, lng: academia.longitude }
      }]);
    }
  } else {
    secaoLocalizacao.innerHTML = "<p>Localização exata ainda não cadastrada.</p>";
  }

  const mapsUrlSegura = urlHttpSegura(academia.maps_url);
  if (mapsUrlSegura) {
    linkGoogleMaps.href = mapsUrlSegura;
    linkGoogleMaps.target = "_blank";
    linkGoogleMaps.rel = "noopener noreferrer";
    linkGoogleMaps.style.display = "inline-flex";
  } else {
    linkGoogleMaps.removeAttribute("href");
    linkGoogleMaps.style.display = "none";
  }

  // Botões de ação
  const btnMapa = document.getElementById("btnMapa");

  const btnTelefone = document.getElementById("btnTelefone");
  if (academia.telefone) {
    btnTelefone.href = `tel:${String(academia.telefone).replace(/[^0-9+]/g, "")}`;
    btnTelefone.style.display = "inline-flex";
  }

  const btnWhatsapp = document.getElementById("btnWhatsapp");
  if (academia.whatsapp) {
    const numeroWhatsapp = String(academia.whatsapp).replace(/\D/g, "");
    const numeroInternacional = numeroWhatsapp.startsWith("55")
      ? numeroWhatsapp
      : `55${numeroWhatsapp}`;
    if (numeroInternacional.length >= 12 && numeroInternacional.length <= 13) {
      btnWhatsapp.href = `https://wa.me/${numeroInternacional}`;
      btnWhatsapp.target = "_blank";
      btnWhatsapp.rel = "noopener noreferrer";
      btnWhatsapp.style.display = "inline-flex";
    } else {
      btnWhatsapp.style.display = "none";
    }
  }

  const btnInstagram = document.getElementById("btnInstagram");
  const linkInstagram = urlInstagramSegura(academia.instagram);
  if (linkInstagram) {
    btnInstagram.href = linkInstagram;
    btnInstagram.rel = "noopener noreferrer";
    btnInstagram.target = "_blank";
    btnInstagram.style.display = "inline-flex";
  } else {
    btnInstagram.removeAttribute("href");
    btnInstagram.style.display = "none";
  }

  const btnSite = document.getElementById("btnSite");
  const siteUrlSegura = urlHttpSegura(academia.site);
  if (siteUrlSegura) {
    btnSite.href = siteUrlSegura;
    btnSite.rel = "noopener noreferrer";
    btnSite.target = "_blank";
    btnSite.style.display = "inline-flex";
  } else {
    btnSite.removeAttribute("href");
    btnSite.style.display = "none";
  }

  // Horários (todos os dias da semana)
  const temHorarios = academia.horarios &&
    typeof academia.horarios === "object" &&
    Object.keys(academia.horarios).length > 0;

  document.getElementById("horariosAcademia").innerHTML = DIAS_SEMANA.map((dia, i) => {
    const chaveDia = String(i);
    const diaInformado = Boolean(academia.horarios) &&
      Object.prototype.hasOwnProperty.call(academia.horarios, chaveDia);
    const periodos = obterPeriodos(diaInformado ? academia.horarios[chaveDia] : null);
    const texto = periodos.length
      ? periodos.map((p) => `${escaparHtml(p.abre)} às ${escaparHtml(p.fecha)}`).join(" e ")
      : (!temHorarios || !diaInformado ? "Horário não informado" : "Fechado");
    return `<li><strong>${dia}:</strong> ${texto}</li>`;
  }).join("");

  // Preços
  const precos = academia.precos || {};
  const itensPreco = [];
  if (precos.mensalidade) itensPreco.push(`<li>Mensalidade: <strong>${formatarReais(precos.mensalidade)}</strong></li>`);
  if (precos.matricula) itensPreco.push(`<li>Matrícula: <strong>${formatarReais(precos.matricula)}</strong></li>`);
  document.getElementById("precosAcademia").innerHTML =
    itensPreco.length ? itensPreco.join("") : "<li>Preço não informado — entre em contato</li>";

  // Estrutura
  const estrutura = academia.estrutura || {};
  const itensEstrutura = Object.entries(estrutura)
    .filter(([, temItem]) => temItem)
    .map(([chave]) => `<li>✅ ${escaparHtml(NOMES_ESTRUTURA[chave] || chave)}</li>`);
  document.getElementById("estruturaAcademia").innerHTML =
    itensEstrutura.length ? itensEstrutura.join("") : "<li>Estrutura ainda não informada</li>";

  // Galeria de fotos extras
  const galeriaEl = document.getElementById("galeriaAcademia");
  const fotosExtras = Array.isArray(academia.fotos) ? academia.fotos : [];
  const imagensSeguras = fotosExtras
    .map(urlImagemPerfilSegura)
    .filter(Boolean);

  galeriaEl.replaceChildren();
  if (imagensSeguras.length > 0) {
    imagensSeguras.forEach((url) => {
      const imagem = document.createElement("img");
      imagem.src = url;
      imagem.alt = String(academia.nome || "Academia");
      imagem.loading = "lazy";
      imagem.addEventListener("error", () => {
        if (imagem.src !== window.FOTO_PADRAO) imagem.src = window.FOTO_PADRAO;
      }, { once: true });
      galeriaEl.appendChild(imagem);
    });
  } else {
    document.getElementById("secaoGaleria").style.display = "none";
  }
}


/* =====================================================
   AVALIAÇÕES (estrelas + comentário)
===================================================== */
const ROTULOS_NOTA = { 1: "Ruim", 2: "Regular", 3: "Bom", 4: "Muito bom", 5: "Excelente" };

function configurarFormularioAvaliacao(academiaId) {
  const jaAvaliou = localStorage.getItem(`avaliou_academia_${academiaId}`);
  if (jaAvaliou) {
    document.getElementById("blocoFormularioAvaliacao").innerHTML =
      "<h2>Você já avaliou essa academia. Obrigado! 🙌</h2>";
    return;
  }

  const estrelas = Array.from(document.querySelectorAll("#estrelasEscolha .estrela"));
  const notaTexto = document.getElementById("notaTexto");
  const container = document.getElementById("estrelasEscolha");

  function pintarEstrelas(ate) {
    estrelas.forEach((estrela) => {
      estrela.classList.toggle("selecionada", Number(estrela.dataset.nota) <= ate);
    });
  }

  estrelas.forEach((estrela) => {
    estrela.addEventListener("mouseenter", () => pintarEstrelas(Number(estrela.dataset.nota)));

    estrela.addEventListener("click", () => {
      notaSelecionada = Number(estrela.dataset.nota);
      notaTexto.textContent = `${notaSelecionada} de 5 — ${ROTULOS_NOTA[notaSelecionada]}`;
    });
  });

  container.addEventListener("mouseleave", () => pintarEstrelas(notaSelecionada));

  document.getElementById("btnEnviarAvaliacao").addEventListener("click", () => {
    enviarAvaliacao(academiaId);
  });
}

async function enviarAvaliacao(academiaId) {
  const feedbackEl = document.getElementById("feedbackAvaliacao");

  if (notaSelecionada < 1) {
    feedbackEl.textContent = "Escolha de 1 a 5 estrelas antes de enviar.";
    return;
  }

  const nota = notaSelecionada;
  const comentario = document.getElementById("comentarioAvaliacao").value.trim().slice(0, 500);
  const botao = document.getElementById("btnEnviarAvaliacao");
  botao.disabled = true;
  feedbackEl.textContent = "Enviando...";

  const { error } = await supabaseClient.from("avaliacoes").insert({
    academia_id: academiaId,
    nota: nota,
    comentario: comentario || null
  });

  if (error) {
    feedbackEl.textContent = "Não foi possível enviar sua avaliação. Tenta de novo em instantes.";
    botao.disabled = false;
    return;
  }

  localStorage.setItem(`avaliou_academia_${academiaId}`, "true");
  document.getElementById("blocoFormularioAvaliacao").innerHTML =
    "<h2>Valeu pela avaliação! 🙌</h2>";

  // Recarrega os dados da academia pra já mostrar a nota atualizada
  const { data: academiaAtualizada } = await supabaseClient
    .from("academias")
    .select("*")
    .eq("id", academiaId)
    .single();

  if (academiaAtualizada) renderizarPerfil(academiaAtualizada);
  carregarAvaliacoes(academiaId);
}

async function carregarAvaliacoes(academiaId) {
  const { data: avaliacoes, error } = await supabaseClient
    .from("avaliacoes")
    .select("nota, comentario, criado_em")
    .eq("academia_id", academiaId)
    .order("criado_em", { ascending: false });

  const listaEl = document.getElementById("listaAvaliacoes");
  if (!listaEl) return;

  if (error || !avaliacoes || avaliacoes.length === 0) {
    listaEl.innerHTML = "<p>Ainda não tem avaliações. Seja o primeiro!</p>";
    return;
  }

  listaEl.innerHTML = avaliacoes.map((av) => `
    <div class="avaliacaoItem">
      <div class="avaliacaoEstrelas">${"★".repeat(av.nota)}${"☆".repeat(5 - av.nota)}</div>
      ${av.comentario ? `<p>${escaparHtml(av.comentario)}</p>` : ""}
    </div>
  `).join("");
}
