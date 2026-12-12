/*
  mapa-academias.js — motor do mapa customizado do BuscaAcademias.
  Usa Leaflet + OpenStreetMap (gratuito, sem chave de API, sem
  cartão de crédito).

  Cada academia vira um "pino" circular com a própria foto dentro,
  e ao clicar mostra um balão com nome, bairro, nota e um link pra
  página de perfil completa.

  Espera academias no formato:
  { id, nome, bairro, foto, avaliacao, coordenadas: {lat, lng} | null }

  Academias sem coordenadas são ignoradas (não aparecem no mapa).
*/

// Imagem padrão (SVG embutido, não depende de arquivo) usada quando a
// academia ainda não tem foto cadastrada.
window.FOTO_PADRAO = window.FOTO_PADRAO || "data:image/svg+xml;utf8," + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 260'><rect width='400' height='260' fill='#0A1E3D'/>" +
  "<g fill='none' stroke='#2C4A78' stroke-width='10' stroke-linecap='round'><path d='M140 122h120'/><path d='M122 92v60M102 102v40M278 92v60M298 102v40'/></g>" +
  "<text x='200' y='200' font-family='Arial,sans-serif' font-size='16' text-anchor='middle' fill='#4E6A96'>Foto em breve</text></svg>"
);

function escaparHtmlMapa(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[caractere]));
}

function urlImagemSegura(valor) {
  const texto = String(valor || "").trim();
  if (/^data:image\/svg\+xml[;,]/i.test(texto)) return texto;
  try {
    const url = new URL(texto, window.location.href);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch (_) {
    // Usa a imagem padrão quando a URL não for válida.
  }
  return FOTO_PADRAO;
}

function criarMapaAcademias(containerId, academias) {
  // Centros municipais servem apenas para enquadrar o mapa quando ainda
  // não há coordenadas de estabelecimentos. Nunca são usados como pinos.
  const centrosPorCidade = {
    "montes-claros": [-16.7282, -43.8578],
    "janauba": [-15.797222, -43.308611]
  };
  const cidade = document.body?.dataset?.cidade || "montes-claros";
  const CENTRO_PADRAO = centrosPorCidade[cidade] || centrosPorCidade["montes-claros"];

  const academiasComCoordenadas = (academias || []).filter((academia) => {
    const coordenadas = academia && academia.coordenadas;
    return coordenadas &&
      Number.isFinite(Number(coordenadas.lat)) &&
      Number.isFinite(Number(coordenadas.lng)) &&
      Math.abs(Number(coordenadas.lat)) <= 90 &&
      Math.abs(Number(coordenadas.lng)) <= 180;
  });

  const mapa = L.map(containerId).setView(CENTRO_PADRAO, 13);

  // Os estabelecimentos sem coordenadas continuam acessíveis por endereço,
  // mas nunca recebem um pino artificial no centro da cidade.
  const painelSemPino = document.getElementById("academiasSemPino");
  if (painelSemPino) {
    const semCoordenadas = (academias || []).filter((academia) => {
      const c = academia && academia.coordenadas;
      return !c || !Number.isFinite(Number(c.lat)) || !Number.isFinite(Number(c.lng));
    });
    if (semCoordenadas.length) {
      painelSemPino.hidden = false;
      painelSemPino.innerHTML = `
        <details class="mapaSemPinoLista">
          <summary>${semCoordenadas.length} estabelecimento(s) sem pino exato — consultar endereço no Maps</summary>
          <ul>
            ${semCoordenadas.map((academia) => {
              const nome = escaparHtmlMapa(academia.nome || "Estabelecimento");
              const endereco = escaparHtmlMapa(academia.endereco || academia.bairro || "Endereço cadastrado");
              const maps = String(academia.mapsUrl || "");
              let href = "";
              try {
                const destino = new URL(maps);
                if (destino.protocol === "https:" || destino.protocol === "http:") href = destino.href;
              } catch (_) {}
              return `<li><span><strong>${nome}</strong><small>${endereco}</small></span>${href ? `<a href="${escaparHtmlMapa(href)}" target="_blank" rel="noopener noreferrer">Abrir Maps ↗</a>` : ""}</li>`;
            }).join("")}
          </ul>
        </details>`;
    } else {
      painelSemPino.hidden = true;
      painelSemPino.innerHTML = "";
    }
  }

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19
  }).addTo(mapa);

  if (academiasComCoordenadas.length === 0) {
    return mapa;
  }

  const marcadores = academiasComCoordenadas.map((academia) => {
    const usaLogo = !!academia.logo;
    const imagemPino = urlImagemSegura(academia.logo || academia.foto || FOTO_PADRAO);
    const nome = String(academia.nome || "Academia");
    const bairro = String(academia.bairro || "");
    const academiaId = encodeURIComponent(String(academia.id ?? ""));
    const notaValor = Number(academia.avaliacao);
    const nota = Number.isFinite(notaValor) && notaValor > 0
      ? `⭐ ${notaValor.toFixed(1).replace(".", ",")}`
      : "";

    const icone = L.divIcon({
      className: "pinAcademiaWrapper",
      html: `
        <div class="pinAcademia${usaLogo ? " pinComLogo" : ""}">
          <img src="${escaparHtmlMapa(imagemPino)}" alt="${escaparHtmlMapa(nome)}">
        </div>
      `,
      iconSize: [48, 58],
      iconAnchor: [24, 58],
      popupAnchor: [0, -56]
    });

    const marcador = L.marker(
      [Number(academia.coordenadas.lat), Number(academia.coordenadas.lng)],
      { icon: icone }
    ).addTo(mapa);

    marcador.bindPopup(`
      <div class="popupAcademia">
        <strong>${escaparHtmlMapa(nome)}</strong>
        <p>${escaparHtmlMapa(bairro)}${nota ? " · " + nota : ""}</p>
        <a href="academia.html?id=${academiaId}">Ver detalhes →</a>
      </div>
    `);

    return marcador;
  });

  if (marcadores.length === 1) {
    mapa.setView(marcadores[0].getLatLng(), 16);
  } else {
    const grupo = L.featureGroup(marcadores);
    mapa.fitBounds(grupo.getBounds().pad(0.2));
  }

  return mapa;
}
