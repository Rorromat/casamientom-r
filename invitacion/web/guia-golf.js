// Manual del minigolf. Las ilustraciones siguen la paleta y las formas del tablero.
(() => {
  'use strict';
  const svg=(d,view='0 0 48 48')=>`<svg aria-hidden="true" focusable="false" viewBox="${view}" fill="none" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
  const icon=d=>svg(`<path d="${d}" stroke="currentColor" stroke-width="1.8"/>`,'0 0 24 24');
  const libro=icon('M12 6Q7 2 2 5v14q5-3 10 1 5-4 10-1V5q-5-3-10 1v14M6 9l2 .5M6 13l2 .5M18 9l-2 .5M18 13l-2 .5');
  const flecha=icon('M4 12h16m-7-7 7 7-7 7');
  const cruz=icon('M5 5l14 14M19 5 5 19');
  const repetir=(n,d)=>Array.from({length:n},(_,i)=>`<g transform="rotate(${360*i/n})">${d}</g>`).join('');
  const alianza=`<ellipse cx="25" cy="41" rx="13" ry="3" fill="#17151c28" stroke="none"/>
    <ellipse cx="24" cy="23" rx="12" ry="15" stroke-width="10" stroke="#17151c"/>
    <ellipse cx="24" cy="23" rx="12" ry="15" stroke-width="5.8" stroke="#e2b44e"/>
    <path d="M14 15q2-6 8-7" stroke="#fffdf8" stroke-width="2.5"/>
    <path d="M38 1q0 7-6 7 6 0 6 7 0-7 6-7-6 0-6-7Z" fill="#ffedaa" stroke="#8c5a17" stroke-width="1.2"/>`;
  const eje=`<circle r="16" fill="#dd9c39"/><circle r="13" fill="#343c75" stroke="#fff4b5"/>
    ${repetir(8,'<path d="M-3-5 0-12 3-5Z" fill="#ffdb7a" stroke="none"/>')}
    <circle r="6.5" fill="#8d284f"/><ellipse cx="-2" cy="-2" rx="2.5" ry="1.5" fill="#ffbdc0" stroke="none"/>`;
  const rueda=`<circle r="7" fill="#273b6b" stroke="#15264d" stroke-width="2"/>
     <circle r="6" stroke="#efb648" stroke-width="1.7"/>
     ${repetir(8,'<path d="M0 0Q-1-3 0-5" stroke="#ffd575" stroke-width="1"/>')}
     <circle r="1.5" fill="#ecffff" stroke="#ac6823" stroke-width=".7"/>`;
  function cristal(oscuro,medio,luz){
    return `<g transform="translate(24 24)" stroke="${oscuro}">
      ${repetir(6,`<path d="M-4 0-4-6-3-10-7-14-6-17-2-14 0-21 2-14 6-17 7-14 3-10 4-6 4 0Z" fill="${medio}"/>
      <path d="M0-19-2-10-6-14-2-8 0-5Z" fill="${luz}" stroke="none"/>`)}
      <path d="M0-8 7-4 7 4 0 8-7 4-7-4Z" fill="${medio}"/>
      <path d="m0-6 4 4-4 5-4-5Z" fill="#fff" stroke="none"/></g>`;
  }
  const piezas={
    Alianza:alianza,
    Banda:'<path d="M5 8h38v9H14v22H5Z" fill="#dfceb5"/><path d="M9 12h34M9 12v27M22 9v8m10-8v8M5 23h9M5 31h9" stroke-width="1.15"/><path d="M18 33 32 20l10 10m-6 0h6v-6" stroke="#7a1f38" stroke-dasharray="2 3"/>',
    Muro:'<path d="M5 31h38v3H5Z" fill="#17151c33" stroke="none"/><path d="M4 15h40v15H4Z" fill="#fffdf8"/><path d="M5 25h38v4H5Z" fill="#c3ac8c" stroke="none"/><path d="M4 25h40m-27-9v9m11-9v9" stroke-width="1.3"/><ellipse cx="39" cy="22" rx="5.7" ry="9.4" fill="#fffdf8"/><circle cx="39" cy="22" r="2.3" fill="#7a1f38" stroke-width="1"/>',
    Torre:'<circle cx="23" cy="35" r="9" fill="#fffdf8"/><path d="M23 3v9m0-9 10 3-10 3" fill="#7a1f38"/><path d="M12 29Q21 17 23 10q2 7 11 19-10 3-22 0Z" fill="#d79296"/><path d="M16 28q4-5 6-12" stroke="#9b4153" stroke-width="1.2"/><circle cx="23" cy="36" r="2.6" fill="#7a1f38" stroke-width="1"/>',
    Eje:`<g transform="translate(24 24)">${eje}</g>`,
    Arbusto:'<path d="M7 25Q1 14 13 13q3-11 13-5 10-4 12 6 10 5 3 14 4 11-8 11-8 9-16 1Q4 41 7 32q-6-4 0-7Z" fill="#4c5c53"/><path d="M11 25q3-4 6 0m5-10q3-4 6 0m0 19q3-4 6 0" stroke="#bad7bc" stroke-width="1.5"/><g fill="#d79296" stroke-width="1.4"><circle cx="16" cy="16" r="4"/><circle cx="31" cy="23" r="4"/><circle cx="19" cy="33" r="4"/></g>',
    Nieve:'<ellipse cx="26" cy="34" rx="19" ry="8" fill="#22386a2e" stroke="none"/><path d="M6 29C4 15 14 9 23 9c14 0 22 11 19 20C38 42 9 42 6 29Z" fill="#fbfdff"/><path d="M35 26q-4 10-15 6" stroke="#9cb7d6"/>',
    Turquesa:cristal('#074960','#16e4d2','#acfff1'),
    Azul:cristal('#113976','#14cbff','#aaf7ff'),
    Violeta:cristal('#382170','#ad79ff','#efd3ff'),
    Vapor:'<path d="M7 26V11l-4 2 4 2m4 9V6h4v18m3 0V10h4v14M5 25h39q-2 17-13 17H13Q7 41 5 25Z" fill="#17151c"/><path d="M9 18h17v7H9Zm-2 9h35l-2 5H8Z" fill="#fffdf8" stroke-width="1.4"/><path d="M12 10h2m5 4h2" stroke="#fffdf8"/><path d="M13 21h.4m4 0h.4m4 0h.4M25 29.5h.4m4 0h.4m4 0h.4m4 0h.4" stroke-width="2.5"/><circle cx="15" cy="34" r="6.7" fill="#fffdf8"/><path d="M15 28v12m-6-6h12m-10-4 8 8m-8 0 8-8M30 20h.1q4 0 4-3V9q6 1 4 6" stroke-width="1.5"/><path d="M4 42q3-4 6 0 3-4 6 0 3-4 6 0 3-4 6 0 3-4 6 0 3-4 6 0" fill="#fffdf8" stroke-width="1.4"/>',
    Aguja:`<g transform="translate(14 33) rotate(-42)"><path d="M-10 0h38" stroke-width="7"/><path d="M-10 0h38" stroke="#efbc49" stroke-width="4"/><path d="M23-6 38 0 23 6l3-6Z" fill="#edab3c"/><path d="m27 0 2-2 4 2-4 2Z" fill="#9df1ff" stroke-width=".6"/><g transform="scale(.43)">${eje}</g></g>`,
    Carroza:`<path d="M7 23C7 6 41 6 41 23c0 17-34 17-34 0Z" fill="#8dddf3"/><path d="M8 24q6 11 32 0-4 16-23 10Z" fill="#586ebd" stroke="none"/><path d="M20 12Q6 22 17 32m11-20q13 10 3 20" stroke="#fffdf8" stroke-width="1.6"/><path d="M18 30V22a6 6 0 0 1 12 0v8q-6 3-12 0Z" fill="#202451" stroke="#ffd575"/><path d="M20 28q4-3 8 0" stroke="#c14769" stroke-width="3"/><path d="m18 6 4 2 2-5 2 5 4-2-1 6H19Z" fill="#efb648" stroke-width="1.3"/><g transform="translate(12 37)">${rueda}</g><g transform="translate(36 37)">${rueda}</g>`,
    Patinador:'<path d="M7 40h12m9 0h12m-8-14 11-8m-9 7 9-1M15 26 5 18m8 7-8-1" stroke="#17284d" stroke-width="2.6"/><ellipse cx="24" cy="30" rx="13" ry="11" fill="#e5faff"/><circle cx="24" cy="15" r="10" fill="#fbffff"/><path d="M13 7h22m-17 0V3h12v4" fill="#17284d"/><path d="M15 22q10 4 18-1" stroke="#851d43" stroke-width="4"/><path d="m25 15-8 3h8Z" fill="#ef9738" stroke="#b85323" stroke-width=".8"/><path d="M21 13h.1m6 0h.1M24 29h.1m0 5h.1" stroke-width="3"/>'
  };
  const mini=nombre=>svg(`<g stroke="#171b2b" stroke-width="1.85">${piezas[nombre]}</g>`);
  const dedo=(x,y)=>`<g transform="translate(${x} ${y}) rotate(-19)">
    <path d="M0 28-7 18q-3-6 1-6 2 0 5 4V2q0-6 5-4 2 1 2 4v7q5-2 7 2 4-1 6 2 5-1 5 5v9l-4 8H3Z" fill="#fff9e9" stroke="#243556" stroke-width="1.9"/>
    <path d="M6 9v5m7-3v5m6-3v5" stroke="#243556" stroke-width="1.4"/></g>`;
  const pelota=(x,y)=>`<g transform="translate(${x} ${y})">
    <ellipse cx="2" cy="4" rx="8" ry="5" fill="#263f3233"/><circle r="7.5" fill="#fff" stroke="#17151c" stroke-width="2"/>
    <path d="M-3 0h.1M1-3h.1M3 2h.1" stroke="#807a77" stroke-width="1.6"/></g>`;
  function cuadro(paso){
    // Las cuatro escenas conservan cancha, hoyo y escala. El punto de tiro
    // está separado de la bola para mostrar que se puede tocar en cualquier lugar.
    const apunta=paso===2||paso===3;
    const agarre=paso===2?'65 83':'48 81';
    return svg(`
      <rect width="172" height="116" rx="11" fill="#c9dfb5"/>
      <path d="M0 10 12 0H40L0 40ZM0 70 70 0h28L0 98Zm14 46L130 0h28L42 116Zm58 0 100-100v28L100 116Zm58 0 42-42v28l-14 14Z" fill="#9dbe924d"/>
      <path d="M11 24l2 4 3-6M132 98l3 5 3-5M39 9l2 5 3-6M151 60l2 5 4-6M9 89l2 4 4-6" stroke="#789d6f" stroke-width="1.4"/>
      <ellipse cx="119" cy="36" rx="10.5" ry="6.3" fill="#20342c" stroke="#fff9e9" stroke-width="2"/>
      <path d="M119 36V6" stroke="#17284d" stroke-width="2.7"/><path d="M119 6q14-2 26 6-11 6-26 6Z" fill="#881d3b" stroke="#17284d" stroke-width="1.3"/>
      <path d="m124 11 2-2 2 3 2-2 2 3" stroke="#fff5e6" stroke-width="1.1"/>
      ${paso===1?'<circle cx="78" cy="62" r="14" stroke="#fff9e9" stroke-width="5"/><circle cx="78" cy="62" r="14" stroke="#7a1f38" stroke-width="2.7" stroke-dasharray="5 5"/>':''}
      ${apunta?`<path d="M72 57 ${agarre} 82 69" stroke="#fffdf8" stroke-width="5"/><path d="M72 57 ${agarre} 82 69" stroke="#17284d" stroke-width="1.8"/>
        <circle cx="${paso===2?65:48}" cy="${paso===2?83:81}" r="5" fill="#fffdf8" stroke="#17284d" stroke-width="1.8"/>
        <circle cx="78" cy="62" r="14" stroke="#fffdf8" stroke-width="5"/><circle cx="78" cy="62" r="14" stroke="#8d2944" stroke-width="3" stroke-dasharray="${paso===2?'27':'50'} 90" transform="rotate(-90 78 62)"/>
        <path d="M39 34 ${paso===2?'L26 55':'L9 53'}" stroke="#22386a" stroke-dasharray="3 4" stroke-width="1.6"/><circle cx="39" cy="34" r="4" fill="#fffdf8" stroke="#17284d" stroke-width="1.7"/>`:''}
      ${paso===2?'<path d="m22 26-13 22m-2-10 2 10 9-4" stroke="#fffdf8" stroke-width="6"/><path d="m22 26-13 22m-2-10 2 10 9-4" stroke="#8c2544" stroke-width="2.8"/>':''}
      ${paso===3?'<path d="m94 52 20-13" stroke="#fffdf8" stroke-width="6" stroke-dasharray=".1 8"/><path d="m94 52 20-13" stroke="#7a1f38" stroke-width="3.5" stroke-dasharray=".1 8"/><rect x="78" y="82" width="84" height="23" rx="11" fill="#fffdf8" stroke="#22386a" stroke-width="1.5"/><text x="120" y="97.5" text-anchor="middle" font-family="Figtree,system-ui,sans-serif" font-weight="700" font-size="12.5" fill="#22386a">Fuerza 60%</text>':''}
      ${paso===4?'<path d="M75 65 101 47M91 65l18-12M74 55l18-12" stroke="#fffdf8" stroke-width="3"/><path d="M98 16l6 7m-16 6 11 3m39 6 12-2m-14 10 8 6" stroke="#881d3b" stroke-width="2.8"/>':''}
      ${paso===4?pelota(116,32):pelota(78,62)}
      ${paso===1?'<circle cx="39" cy="34" r="10" fill="#fffdf897" stroke="#7a1f38" stroke-width="2.5"/>'+dedo(39,34):paso===2?dedo(26,55):paso===3?dedo(9,53):''}
    `,'0 0 172 116');
  }
  const pasos=[
    ['Tocá la cancha','Mantené el dedo apoyado en cualquier parte de la cancha.'],
    ['Tirá hacia atrás','Arrastrá en sentido contrario al tiro. Cuanto más estirás, más fuerte sale.'],
    ['Apuntá','Sin soltar, mové el dedo hasta que los puntos señalen hacia donde querés tirar.'],
    ['Soltá y embocá','Levantá el dedo para pegarle. Si no entra, volvé a tirar desde donde quedó.']
  ];
  const grupos=[
    [50,['Banda','Muro']],
    [100,['Torre','Eje','Arbusto','Nieve']],
    [150,['Turquesa','Azul','Violeta']],
    [250,['Vapor','Aguja','Carroza','Patinador']]
  ];
  const estilos=`
    #juego .jf-acciones button.jf-ayuda{display:inline-flex;align-items:center;justify-content:flex-start;gap:6px;flex:0 1 auto;max-width:50%;padding:0 2px;min-height:44px;color:#7a1f38;background:none;box-shadow:none;border:0;cursor:pointer;font:700 14px/1.25 Figtree,system-ui,sans-serif;text-transform:none;letter-spacing:normal;text-align:left}
    #juego .jf-ayuda svg{flex:none;width:18px;height:18px}
    #juego .jf-ayuda:hover{text-decoration:underline;text-underline-offset:4px}
    html:has(#jf-manual[open]){overflow:hidden}
    #juego #jf-manual{--g-azul:#1e345d;--g-vino:#7a1f38;--g-linea:#e4d5c3;--g-papel:#fffdf7;--g-serif:Lora,Georgia,serif;--g-sans:Figtree,system-ui,sans-serif;position:fixed;inset:0;padding:0;margin:auto;width:min(490px,calc(100vw - 24px));max-width:none;max-height:min(850px,calc(100vh - 32px));max-height:min(850px,calc(100dvh - 32px));border:0;border-radius:20px;box-shadow:0 15px 62px #101e3980;color:var(--g-azul);background:var(--g-papel);text-align:left;overflow:hidden;font:500 15px/1.42 var(--g-sans);letter-spacing:normal}
    #juego #jf-manual[open]{display:flex;flex-direction:column}
    #jf-manual::backdrop{background:#112142ad;backdrop-filter:blur(4px)}
    #jf-manual *{box-sizing:border-box;min-width:0}
    #juego #jf-manual [hidden]{display:none!important}
    #juego #jf-manual :is(p,h2,h3,ol,figure,figcaption){margin:0;padding:0;letter-spacing:normal;text-align:left;color:inherit;font:inherit}
    #jf-manual button{display:inline-flex;gap:7px;justify-content:center;align-items:center;border:0;border-radius:999px;padding:8px 14px;min-height:44px;color:inherit;background:none;cursor:pointer;touch-action:manipulation;font:700 15px/1.2 var(--g-sans)}
    #jf-manual button svg{flex:none;width:18px;height:18px}
    #juego :is(.jf-ayuda,#jf-manual button):focus-visible{outline:3px solid #388aad;outline-offset:2px}
    #jf-manual .jg-cab,#jf-manual .jg-pie{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px 20px}
    #jf-manual .jg-cab{border-bottom:1px solid var(--g-linea);background:#faf4e9}
    #jf-manual .jg-cab small{display:flex;align-items:center;gap:7px;font:750 10px/1.2 var(--g-sans);letter-spacing:.14em;text-transform:uppercase;color:var(--g-vino)}
    #jf-manual .jg-cab small::before{content:"";width:6px;height:6px;rotate:45deg;background:#ad7832}
    #juego #jf-manual h2{margin-top:5px;color:var(--g-azul);font:600 clamp(23px,6.5vw,30px)/1.14 var(--g-serif)}
    #jf-manual h2:focus{outline:0}
    #jf-manual [data-guia-cerrar]{background:var(--g-papel);flex:none;width:44px;border:1px solid var(--g-linea)}
    #jf-manual .jg-hojas{min-height:0;overflow:auto;overscroll-behavior:contain;padding:16px 20px 20px;scrollbar-width:thin}
    #jf-manual .jg-hojas:focus-visible{outline:2px solid #388aad;outline-offset:-3px}
    #juego #jf-manual .jg-pasos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 16px;list-style:none;margin-top:16px}
    #jf-manual .jg-pasos svg{display:block;width:100%;max-height:139px}
    #jf-manual .jg-pasos strong{display:flex;gap:6px;align-items:center;margin:9px 0 5px;font:750 15px/1.22 var(--g-sans);color:var(--g-vino)}
    #jf-manual .jg-pasos strong span{display:grid;place-items:center;flex:none;width:21px;height:21px;color:white;border-radius:50%;background:var(--g-vino);font-size:12px}
    #juego #jf-manual .jg-pasos p{font-size:14px;line-height:1.4}
    #juego #jf-manual .jg-teclas{margin-top:16px;font-size:14px}
    #juego #jf-manual h3{font:600 20px/1.2 var(--g-serif);color:var(--g-vino);margin:20px 0 6px}
    #juego #jf-manual h3:first-child{margin-top:0}
    #jf-manual .jg-base{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--g-linea);border:1px solid var(--g-linea);border-radius:12px;overflow:hidden;margin:12px 0}
    #jf-manual .jg-base>div{background:#fbf6ed;padding:9px 3px;text-align:center;font-size:13px}
    #jf-manual .jg-base b{display:block;font-size:18px;color:var(--g-vino);font-variant-numeric:tabular-nums}
    #jf-manual .jg-anillos{display:flex;gap:12px;align-items:center}
    #jf-manual .jg-anillos svg{width:44px;flex:none}
    #jf-manual .jg-objetos{margin-top:12px;border-block:1px solid var(--g-linea)}
    #jf-manual .jg-objetos>div{display:flex;align-items:center;gap:6px;padding:10px 0}
    #jf-manual .jg-objetos>div+div{border-top:1px dashed var(--g-linea)}
    #jf-manual .jg-objetos b{flex:0 0 52px;color:var(--g-vino);font-size:16px;font-variant-numeric:tabular-nums}
    #jf-manual .jg-objetos .jg-fichas{flex:auto;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px}
    #jf-manual .jg-fichas svg{width:100%;max-width:46px;margin:0 auto 3px;display:block}
    #juego #jf-manual figcaption{text-align:center;font-size:12px;line-height:1.2;font-weight:600;overflow-wrap:anywhere}
    #juego #jf-manual .jg-notas p+p{margin-top:10px}
    #jf-manual .jg-notas b{color:var(--g-vino)}
    #jf-manual .jg-pie{border-top:1px solid var(--g-linea);padding-block:12px}
    #jf-manual .jg-pie span{white-space:nowrap;color:#5e6475;font-size:13px}
    #jf-manual :is([data-guia-siguiente],[data-guia-listo]){color:white;background:var(--g-vino);padding-inline:19px}
    #jf-manual [data-guia-anterior]{padding-inline:0}
    #jf-manual [data-guia-anterior] svg{transform:rotate(180deg)}
    @media(max-width:390px){
      #jf-manual .jg-cab,#jf-manual .jg-pie,#jf-manual .jg-hojas{padding-inline:14px}
      #juego #jf-manual .jg-pasos{gap:16px 10px}
      #jf-manual .jg-pasos strong{font-size:14px}
      #jf-manual .jg-objetos b{flex-basis:41px;font-size:14px}
      #juego #jf-manual figcaption{font-size:11px}
      #jf-manual button{font-size:14px}
    }
    @media(max-width:350px){
      #jf-manual .jg-base{grid-template-columns:repeat(2,minmax(0,1fr))}
      #jf-manual .jg-objetos .jg-fichas{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      #jf-manual .jg-pie span{font-size:12px}
    }
    @media(max-height:480px){
      #jf-manual .jg-cab,#jf-manual .jg-pie{padding-block:5px}
      #jf-manual .jg-cab small{display:none}
    }`;
  window.MYRGuiaGolf=raiz=>{
    const fila=raiz.querySelector('.jf-acciones');
    if(!fila||raiz.querySelector('.jf-ayuda'))return;
    const abrir=document.createElement('button');
    abrir.type='button';abrir.className='jf-ayuda';
    abrir.setAttribute('aria-haspopup','dialog');
    abrir.setAttribute('aria-controls','jf-manual');
    abrir.innerHTML=libro+'Cómo jugar';
    const estilo=document.createElement('style');estilo.textContent=estilos;
    const modal=document.createElement('dialog');
    modal.id='jf-manual';
    modal.setAttribute('data-lenis-prevent','');
    modal.setAttribute('aria-labelledby','jf-manual-titulo');
    modal.innerHTML=`
      <div class="jg-cab">
        <div><small>Golf en el castillo</small><h2 id="jf-manual-titulo" tabindex="-1">Cómo jugar</h2></div>
        <button type="button" data-guia-cerrar aria-label="Cerrar guía">${cruz}</button>
      </div>
      <div class="jg-hojas" tabindex="0" autofocus role="region" aria-labelledby="jf-manual-titulo">
        <div data-guia-pagina="1">
          <p>Son tres hoyos, <b>sin límite de golpes</b>. Tocá la cancha para empezar. Cuando emboques, tocá de nuevo para avanzar.</p>
          <ol class="jg-pasos">${pasos.map(([titulo,texto],i)=>`<li>${cuadro(i+1)}<strong><span aria-hidden="true">${i+1}</span>${titulo}</strong><p>${texto}</p></li>`).join('')}</ol>
          <p class="jg-teclas"><b>Con teclado.</b> Seleccioná la cancha con Tab. Usá Enter para empezar y tirar, ← y → para apuntar, ↑ y ↓ para regular la fuerza. Mantené Mayús para ajustar de a poco.</p>
        </div>
        <div data-guia-pagina="2" hidden>
          <h3>Base por hoyo</h3>
          <div class="jg-base">${['10.000','8.000','6.000','4.000','2.000','0'].map((valor,i)=>`<div>${i===5?'6 o más':i+1} ${i?'golpes':'golpe'}<b>${valor}</b></div>`).join('')}</div>
          <p>Desde el sexto golpe, la base queda en cero. <b>Los bonos siguen sumando</b> hasta que emboques.</p>
          <h3>Alianzas</h3>
          <div class="jg-anillos">${mini('Alianza')}<p>Cada una vale <b>250</b>. Si juntás las dos en el mismo hoyo, ganás <b>150</b> extra. En total, <b>650 puntos</b>.</p></div>
          <h3>Rebotes</h3>
          <p>Cada objeto suma una vez por hoyo, hasta un total de <b>600 puntos</b> por rebotes.</p>
          <div class="jg-objetos">${grupos.map(([valor,nombres])=>`<div><b>+${valor}</b><div class="jg-fichas">${nombres.map(n=>`<figure>${mini(n)}<figcaption>${valor===150?'Cristal <br>':''}${n}</figcaption></figure>`).join('')}</div></div>`).join('')}</div>
          <h3>Otros bonos y reglas</h3>
          <div class="jg-notas">
            <p><b>Combo.</b> Encadená rebotes y alianzas en un tiro. El segundo premio suma 50 extra y cada uno de los siguientes agrega 100, hasta 250 por hoyo.</p>
            <p><b>Precisión.</b> Entrar por el centro suma hasta 300 puntos y llegar suave, hasta 100 más.</p>
            <p><b>Agua.</b> Sumás un golpe de penalidad y perdés los premios de ese tiro.</p>
            <p><b>Desempate.</b> Si dos partidas tienen el mismo puntaje, gana la que usó menos golpes.</p>
          </div>
        </div>
      </div>
      <div class="jg-pie">
        <button type="button" data-guia-anterior hidden>${flecha} Atrás</button>
        <span aria-live="polite">Página 1 de 2</span>
        <button type="button" data-guia-siguiente>Ver puntajes ${flecha}</button>
        <button type="button" data-guia-listo hidden>Listo</button>
      </div>`;
    const $=s=>modal.querySelector(s);
    const titulo=$('h2'),hojas=$('.jg-hojas');
    const atras=$('[data-guia-anterior]'),siguiente=$('[data-guia-siguiente]'),listo=$('[data-guia-listo]');
    function mostrar(n){
      const primera=n===1;
      titulo.textContent=primera?'Cómo jugar':'Cómo sumar puntos';
      $('[data-guia-pagina="1"]').hidden=!primera;
      $('[data-guia-pagina="2"]').hidden=primera;
      atras.hidden=listo.hidden=primera;
      siguiente.hidden=!primera;
      $('.jg-pie span').textContent='Página '+n+' de 2';
      hojas.scrollTop=0;
      if(modal.open)hojas.focus({preventScroll:true});
    }
    abrir.onclick=()=>{mostrar(1);modal.showModal()};
    atras.onclick=()=>mostrar(1);
    siguiente.onclick=()=>mostrar(2);
    listo.onclick=$('[data-guia-cerrar]').onclick=()=>modal.close();
    modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
    modal.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();e.stopPropagation();mostrar(e.key==='ArrowLeft'?1:2);
      }
    });
    modal.addEventListener('close',()=>abrir.focus({preventScroll:true}));
    raiz.querySelector('.jf-reglas')?.remove();
    fila.prepend(abrir);
    raiz.append(estilo,modal);
  };
})();
