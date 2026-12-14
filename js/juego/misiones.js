// Misiones por oficio. Contenido basado en el mapa de salidas (GAME_DESIGN.md §6) y el plan (PLAN.md §2).
// Solo las misiones con `activa: true` salen en el mapa; el resto queda aquí preparado para más adelante.
//
// Cada misión activa dice qué escena de trabajo usa (`escena`, ver main.js) y trae sus textos:
//   encargo (Lucía en la base, una sola frase: un toque) · entrar (objetivo en la puerta) · enSitio (Lucía al llegar)
//   completado (rótulo del gran final) · acciones (texto de cada pieza) · tarjeta (salida profesional)
// `objetos` va en el orden en que se montan en la escena.
//
// Pendiente de validar con el profesorado de Academia (objetos y textos; sobre todo el título de fontanería).

export const MISIONES = {
  electricista: [
    {
      id: "farola", sitio: "farola", etiqueta: "FAROLA", titulo: "la farola", foto: "luminaria-led", activa: false, trabajo: "la reparación",
      objetos: ["arnes", "comprobador", "luminaria-led"], salida: "E7",
    },
    {
      id: "solar", sitio: "solar", escena: "solar", etiqueta: "PLACAS SOLARES", titulo: "placas solares", foto: "panel-solar", activa: true, trabajo: "la instalación",
      encargo: ["La comunidad quiere <b>producir su propia luz</b> con placas en la azotea. ¡Carga la furgoneta!"],
      entrar: "Entra en el <b>edificio</b>",
      enSitio: "Ya estás en la azotea. Toca cada pieza para <b>montarla</b>.",
      completado: "¡INSTALACIÓN<br>COMPLETADA!",
      objetos: ["estructura", "panel-solar", "inversor"], salida: "E3",
      acciones: ["Montando la estructura…", "Colocando las placas solares…", "Conectando el inversor…"], // lo que se ve en el centro mientras se monta cada pieza
      // Ruta desde la base de Kämpe (nodos de la cuadrícula); pasa por la rotonda.
      // Unos 50 s de paseo con 5 decisiones: tres a la izquierda, una a la derecha y la rotonda.
      ruta: ["1,4", "1,5", "2,5", "3,5", "4,5", "4,4", "3,4", "3,3", "3,2", "3,1"],
      tarjeta: {
        titulo: "Placas solares y autoconsumo",
        texto: "Con el título de electricista puedes montar y conectar placas solares en casas, empresas y comunidades de vecinos.",
        curso: "Curso Kämpe relacionado: Instalaciones generadoras de baja tensión (ITC-BT-40).",
      },
    },
    {
      id: "cargador", sitio: "cargador", etiqueta: "CARGADOR", titulo: "el cargador de coche", foto: "wallbox", activa: false, trabajo: "la instalación",
      objetos: ["diferencial", "manguera", "wallbox"], salida: "E2",
    },
    {
      id: "hospital", sitio: "hospital", etiqueta: "HOSPITAL", titulo: "el hospital", foto: "sai", activa: false, trabajo: "el mantenimiento",
      objetos: ["termografica", "magnetotermico", "sai"], salida: "E5",
    },
    {
      id: "datos", sitio: "datos", escena: "datos", etiqueta: "CENTRO DE DATOS", titulo: "el centro de datos", foto: "pdu", activa: true, trabajo: "la instalación",
      encargo: ["Un <b>centro de datos</b> amplía su sala: hay que <b>tender cable</b> y dar energía a los racks."],
      entrar: "Entra en el <b>centro de datos</b>",
      enSitio: "Esta es la sala de servidores. Toca cada pieza para <b>instalarla</b>.",
      completado: "¡INSTALACIÓN<br>COMPLETADA!",
      objetos: ["bandeja", "cable-red", "pdu"], salida: "E6",
      acciones: ["Instalando la bandeja portacables…", "Tendiendo el cable de red…", "Conectando las regletas…"], // lo que se ve en el centro mientras se monta cada pieza
      // Por el sur de la ciudad y la orilla del río: unos 35 s, tres giros.
      ruta: ["1,4", "1,5", "2,5", "3,5", "4,5", "4,4", "4,3", "5,3"],
      tarjeta: {
        titulo: "Redes y centros de datos",
        texto: "Con el título de electricista puedes cablear y dar energía a salas de servidores, oficinas y centros de datos. Todo se conecta a la red.",
        curso: "Cursos Kämpe relacionados: Montaje y Mantenimiento de redes locales de datos.",
      },
    },
  ],
  fontanero: [
    {
      id: "fuga", sitio: "fuga", escena: "fuga", etiqueta: "FUGA DE AGUA", titulo: "la fuga", foto: "detector-fugas", activa: true, trabajo: "la reparación",
      encargo: ["Aviso del seguro: una <b>mancha de humedad</b> en un baño. Hay que <b>encontrar la fuga</b> sin romper la pared."],
      entrar: "Entra en el <b>portal</b>",
      enSitio: "Este es el baño. Toca cada pieza para <b>arreglar la fuga</b>.",
      completado: "¡FUGA<br>REPARADA!",
      objetos: ["detector-fugas", "llave-grifa", "tubo-multicapa"], salida: "F6",
      acciones: ["Buscando la fuga…", "Cerrando la llave de paso…", "Cambiando el tubo…"], // lo que se ve en el centro mientras se monta cada pieza
      // Por el parque y el puente hasta la orilla norte del río: unos 30 s.
      ruta: ["1,4", "1,5", "2,5", "2,4", "2,3", "2,2", "1,2"],
      tarjeta: {
        titulo: "Fugas y aseguradoras",
        texto: "Las aseguradoras atienden fugas de agua todos los días. Con formación en fontanería encuentras la fuga sin romper la pared y la arreglas.",
        curso: "Formación Kämpe relacionada: Bootkämp de Instalaciones (Manipulación y ensamblaje de tuberías, UF0409).",
      },
    },
    {
      id: "piscina", sitio: "piscina", escena: "piscina", etiqueta: "PISCINA", titulo: "la piscina", foto: "bomba", activa: true, trabajo: "la puesta a punto",
      encargo: ["Empieza el verano y la <b>piscina de la comunidad</b> está verde: hay que <b>ponerla a punto</b>."],
      entrar: "Entra en el <b>portal</b>",
      enSitio: "La depuradora está en el patio. Toca cada pieza para <b>montarla</b>.",
      completado: "¡PISCINA<br>LISTA!",
      objetos: ["bomba", "filtro-arena", "clorador"], salida: "F5",
      acciones: ["Instalando la bomba…", "Montando el filtro de arena…", "Conectando el clorador salino…"], // lo que se ve en el centro mientras se monta cada pieza
      // Por el sur, la orilla del río y el puente: unos 40 s.
      ruta: ["1,4", "1,5", "2,5", "3,5", "4,5", "4,4", "4,3", "4,2", "4,1"],
      tarjeta: {
        titulo: "Piscinas y riego",
        texto: "Con formación en fontanería montas y mantienes la depuración de piscinas de comunidades, hoteles y polideportivos. Cada temporada hay que ponerlas a punto.",
        curso: "Formación Kämpe relacionada: Bootkämp de Instalaciones (Manipulación y ensamblaje de tuberías, UF0409).",
      },
    },
  ],
  climatizacion: [
    {
      id: "super", sitio: "super", escena: "frio", etiqueta: "SUPERMERCADO", titulo: "el supermercado", foto: "compresor", activa: true, trabajo: "la reparación",
      encargo: ["Las <b>vitrinas de frío</b> del súper se calientan: si no bajamos la temperatura, <b>se estropea el producto</b>."],
      entrar: "Entra en el <b>supermercado</b>",
      enSitio: "Estas son las vitrinas. Toca cada pieza para <b>repararlas</b>.",
      completado: "¡FRÍO<br>RECUPERADO!",
      objetos: ["compresor", "gas-refrigerante", "termostato"], salida: "C8",
      acciones: ["Instalando el compresor…", "Cargando el gas refrigerante…", "Ajustando el termostato…"], // lo que se ve en el centro mientras se monta cada pieza
      // Corta: por el parque hasta el polígono, unos 25 s.
      ruta: ["1,4", "1,5", "2,5", "2,4", "3,4", "4,4"],
      tarjeta: {
        titulo: "Frío comercial",
        texto: "Mantienes las cámaras y vitrinas de supermercados y de toda la cadena de alimentación. Necesitas el carné RITE y, aparte, el carné de frigorista.",
        curso: "Curso Kämpe relacionado: RITE: Carnet Instalador Térmico.",
      },
    },
    {
      id: "aerotermia", sitio: "aerotermia", escena: "aerotermia", etiqueta: "AEROTERMIA", titulo: "la aerotermia", foto: "bomba-calor", activa: true, trabajo: "la instalación",
      encargo: ["Una familia quiere cambiar su <b>caldera de gasoil</b> por una <b>bomba de calor</b> que saca la energía del aire."],
      entrar: "Ve a la <b>casa</b>",
      enSitio: "La instalación va en el jardín. Toca cada pieza para <b>montarla</b>.",
      completado: "¡ADIÓS<br>GASOIL!",
      objetos: ["bomba-calor", "deposito-acs", "vaso-expansion"], salida: "C2",
      acciones: ["Instalando la bomba de calor…", "Colocando el depósito de agua…", "Montando el vaso de expansión…"], // lo que se ve en el centro mientras se monta cada pieza
      // Por el parque, el puente y la orilla norte hasta el barrio de casas: unos 40 s.
      ruta: ["1,4", "1,5", "2,5", "2,4", "2,3", "2,2", "1,2", "0,2"],
      tarjeta: {
        titulo: "Aerotermia y bomba de calor",
        texto: "Con el carné RITE cambias calderas de gasoil por bombas de calor que sacan la energía del aire. Gastan mucha menos energía y hay ayudas para instalarlas.",
        curso: "Cursos Kämpe relacionados: Descubre la Aerotermia by Nido y RITE: Carnet Instalador Térmico.",
      },
    },
  ],
};

// Nombre de cada objeto (foto en assets/items/<id>.jpg).
export const OBJETOS = {
  "luminaria-led": "Luminaria LED", arnes: "Arnés de seguridad", comprobador: "Comprobador de tensión",
  "panel-solar": "Paneles solares", estructura: "Estructura de aluminio", inversor: "Inversor",
  wallbox: "Cargador (wallbox)", diferencial: "Diferencial", manguera: "Manguera de cable",
  termografica: "Cámara termográfica", sai: "SAI (baterías)", magnetotermico: "Interruptor automático",
  bandeja: "Bandeja portacables", "cable-red": "Cable de red", pdu: "Regleta de rack (PDU)",
  bomba: "Bomba de agua", "filtro-arena": "Filtro de arena", clorador: "Clorador salino",
  compresor: "Compresor", "gas-refrigerante": "Gas refrigerante", termostato: "Termostato",
  "detector-fugas": "Detector de fugas", "llave-grifa": "Llave de corte", "tubo-multicapa": "Tubo multicapa",
  "bomba-calor": "Bomba de calor", "deposito-acs": "Depósito de agua caliente", "vaso-expansion": "Vaso de expansión",
};

// Lo que dice Lucía al llegar a la ciudad y después de cada misión, por oficio.
export const TEXTOS = {
  electricista: {
    bienvenida: "Hoy tienes dos avisos: <b>placas solares</b> en una azotea y un <b>centro de datos</b> que crece.",
    otra: "¡Buen trabajo! Con tu título también se trabaja <b>en lo alto de la ciudad</b> y en las salas que mueven internet.",
  },
  fontanero: {
    bienvenida: "Hoy tienes dos avisos: una <b>fuga</b> escondida en un baño y la <b>piscina</b> de una comunidad.",
    otra: "¡Buen trabajo! Con la fontanería también se trabaja para <b>aseguradoras, piscinas y hoteles</b>.",
  },
  climatizacion: {
    bienvenida: "Hoy tienes dos avisos: las <b>vitrinas de frío</b> de un supermercado y una casa que se pasa a la <b>aerotermia</b>.",
    otra: "¡Buen trabajo! Con la climatización también se trabaja en <b>supermercados y en la aerotermia</b>.",
  },
};
