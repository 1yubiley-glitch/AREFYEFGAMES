// ==========================================
// АК БАРС АЭРОХОККЕЙ 2.7
// ONLY YOU — GOLD EDITION 1/1
// By Arefyev | Пост №20
// ==========================================
const PHOTO = "/api/only-you/photo";
const reduced = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;
const wait = ms => new Promise(resolve =>
  setTimeout(resolve, reduced ? Math.min(ms, 450) : ms)
);
let currentDialog = null;

const style = document.createElement("style");
style.textContent = `
#oyGift {
  position:fixed;
  inset:0;
  width:100%;
  height:100%;
  height:100dvh;
  max-width:none;
  max-height:none;
  margin:0;
  padding:0;
  border:0;
  border-radius:0;
  overflow:hidden;
  color:#fff7d9;
  font-family:Arial,sans-serif;
  background:
    radial-gradient(ellipse at 50% 40%,
      #126748 0%,#063527 32%,#021710 62%,#010504 100%);
}
#oyGift::backdrop {
  background:#010504;
}
#oyGift * {
  box-sizing:border-box;
}
#oyGift .oy-stars {
  position:absolute;
  inset:0;
  width:100%;
  height:100%;
  pointer-events:none;
  z-index:2;
}
#oyGift .oy-stage {
  position:relative;
  z-index:3;
  width:100%;
  height:100%;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:safe center;
  text-align:center;
  padding:24px 18px;
  overflow:auto;
  overscroll-behavior:contain;
  perspective:1400px;
}
#oyGift .oy-stage > * {
  flex-shrink:0;
}
#oyGift .oy-rays {
  position:absolute;
  inset:-70%;
  pointer-events:none;
  background:repeating-conic-gradient(
    from 0deg,
    #ffda6410 0deg,
    transparent 7deg,
    transparent 17deg
  );
  animation:oySpin 35s linear infinite;
}
#oyGift .oy-dark {
  position:absolute;
  inset:0;
  background:#000;
  opacity:0;
  transition:opacity 1.5s;
  pointer-events:none;
  z-index:1;
}
#oyGift .oy-flash {
  position:absolute;
  inset:0;
  z-index:5;
  pointer-events:none;
  opacity:0;
  background:radial-gradient(
    circle,
    #fffcee,
    #ffdf76 35%,
    transparent 80%
  );
}
#oyGift .oy-flash.oy-active {
  animation:oyFlash 1.7s ease-out both;
}
#oyGift .oy-brand {
  font-size:11px;
  letter-spacing:4px;
  font-weight:800;
  color:#ffdc84;
  margin-bottom:22px;
}
#oyGift .oy-seal {
  width:104px;
  height:104px;
  margin:0 auto 25px;
  border-radius:50%;
  display:grid;
  place-items:center;
  border:5px double #ffe398;
  background:radial-gradient(
    circle at 30% 20%,
    #ffeaae,#bf7b16 65%,#654006
  );
  color:#3b2500;
  font-size:43px;
  font-weight:1000;
  box-shadow:
    0 0 35px #ffc33977,
    inset 0 0 14px #fff2bd;
  animation:oyFloat 3s ease-in-out infinite;
}
#oyGift .oy-title {
  font-size:clamp(27px,6vw,52px);
  line-height:1.12;
  letter-spacing:.6px;
  font-weight:1000;
  max-width:790px;
  margin:0 auto 20px;
  color:#ffe59c;
  background:linear-gradient(
    115deg,
    #b47a17,
    #ffe294,
    #fffbe5,
    #ffcf56,
    #ae7012
  );
  background-size:220% 100%;
  -webkit-background-clip:text;
  background-clip:text;
  -webkit-text-fill-color:transparent;
  animation:oyGold 5s linear infinite;
  filter:drop-shadow(0 0 16px #f6bf3933);
}
#oyGift .oy-text {
  font-size:clamp(15px,3.6vw,20px);
  max-width:530px;
  line-height:1.55;
  margin:10px auto;
  color:#fff9e9;
}
#oyGift .oy-note {
  max-width:410px;
  margin:18px auto;
  font-size:14px;
  line-height:1.6;
  color:#c4dfd1;
}
#oyGift .oy-line {
  margin:20px auto;
  width:180px;
  height:1px;
  background:linear-gradient(
    90deg,transparent,#ffe29a,transparent
  );
}
#oyGift .oy-button,
.oy-author-button {
  position:relative;
  overflow:hidden;
  border:1px solid #fff1b6;
  border-radius:16px;
  background:linear-gradient(
    135deg,
    #a76a0a,
    #ffe29a 30%,
    #fff2bb 45%,
    #e6ae35 75%,
    #bd8117
  );
  color:#281900;
  font-weight:1000;
  letter-spacing:.6px;
  font-size:15px;
  padding:19px 22px;
  width:min(100%,370px);
  cursor:pointer;
  box-shadow:
    0 5px 0 #805207,
    0 0 30px #ffce5144;
  margin:20px auto;
}
#oyGift .oy-button::after,
.oy-author-button::after {
  content:"";
  position:absolute;
  inset:-50% auto -50% -60%;
  width:35%;
  transform:skewX(-25deg);
  background:linear-gradient(
    90deg,transparent,#ffffff99,transparent
  );
  animation:oyShine 3.5s infinite;
  pointer-events:none;
}
#oyGift .oy-button:active {
  transform:translateY(3px);
}
#oyGift .oy-button:disabled {
  cursor:wait;
  opacity:.7;
}
#oyGift .oy-only {
  color:#ffdc80;
  font-size:12px;
  font-weight:900;
  letter-spacing:7px;
  margin-top:20px;
}
#oyGift .oy-enter {
  width:100%;
  max-width:800px;
  animation:oyEnter 1.2s ease-out both;
}
#oyGift .oy-coin {
  width:145px;
  height:145px;
  display:grid;
  place-items:center;
  border-radius:50%;
  border:8px double #ffefac;
  font-size:61px;
  font-weight:1000;
  color:#694206;
  background:radial-gradient(
    circle at 25% 20%,
    #fff4ba,
    #ffc541,
    #a76500
  );
  box-shadow:
    0 0 65px #ffc93688,
    inset 0 0 22px #fff1a9;
  margin:0 auto 25px;
  animation:oyCoin 2s ease-out both;
}
#oyGift .oy-amount {
  font-size:clamp(70px,16vw,120px);
  font-weight:1000;
  line-height:1;
  color:#ffe38a;
  text-shadow:0 0 30px #ffb00099;
}
.oy-card {
  position:relative;
  isolation:isolate;
  overflow:hidden;
  width:min(85vw,390px,52dvh);
  aspect-ratio: .69;
  margin:0 auto;
  border-radius:25px;
  padding:9px;
  background:linear-gradient(
    135deg,
    #704203,
    #fcd16d 12%,
    #fffbd9 23%,
    #ad6a0e 36%,
    #ffdf80 51%,
    #fff4bd 65%,
    #92600a 80%,
    #ffdc72
  );
  box-shadow:
    0 0 10px #ffe7a2,
    0 0 38px #ffca3699,
    0 0 85px #ffbd2644,
    0 20px 50px #0009;
  container-type:inline-size;
  text-align:center;
}
.oy-card-inner {
  position:relative;
  width:100%;
  height:100%;
  border:2px solid #fff0aa;
  border-radius:18px;
  overflow:hidden;
  background:
    repeating-linear-gradient(
      135deg,
      transparent 0 16px,
      #ffdb7330 16px 17px
    ),
    radial-gradient(
      ellipse at 50% 30%,
      #fff1c0,
      #d5a13c 53%,
      #684008 100%
    );
}
.oy-card-inner::before {
  content:"";
  position:absolute;
  inset:5px;
  border:1px solid #fff0a8;
  border-radius:13px;
  z-index:3;
  pointer-events:none;
}
.oy-card-top {
  position:relative;
  z-index:2;
  padding:7cqw 0 3cqw;
  font-size:6cqw;
  letter-spacing:1.6cqw;
  font-weight:1000;
  color:#4e2b00;
}
.oy-edition {
  display:inline-block;
  border:1px solid #ffe898;
  background:#563100;
  border-radius:50px;
  padding:1.5cqw 5cqw;
  color:#ffeda8;
  font-size:4cqw;
  font-weight:900;
  letter-spacing:1cqw;
}
.oy-photo {
  position:absolute;
  top:24%;
  left:0;
  width:100%;
  height:55%;
  object-fit:cover;
  object-position:50% 5%;
  mix-blend-mode:multiply;
  mask-image:linear-gradient(
    to bottom,
    transparent,
    black 8%,
    black 78%,
    transparent
  );
}
.oy-card-name {
  position:absolute;
  left:0;
  right:0;
  bottom:0;
  z-index:2;
  padding:11cqw 2cqw 7cqw;
  background:linear-gradient(
    transparent,
    #744607 25%,
    #352000 100%
  );
  color:#fff1b1;
}
.oy-card-name span {
  display:block;
  font-size:5cqw;
  letter-spacing:1.1cqw;
  font-weight:800;
}
.oy-card-name strong {
  display:block;
  font-size:8.1cqw;
  line-height:1.3;
  font-weight:1000;
  text-shadow:0 2px 4px #0009;
}
.oy-card-name small {
  display:block;
  font-size:3cqw;
  letter-spacing:.8cqw;
  margin-top:3cqw;
  color:#efc764;
}
.oy-card::after {
  content:"";
  position:absolute;
  z-index:4;
  top:-30%;
  bottom:-30%;
  left:-80%;
  width:38%;
  pointer-events:none;
  transform:skewX(-25deg);
  background:linear-gradient(
    90deg,transparent,#fff9cb88,transparent
  );
  animation:oyFoil 4s infinite;
}
.oy-reveal {
  animation:oyReveal 3.8s cubic-bezier(.15,.75,.25,1) both;
}
.oy-reveal .oy-photo {
  animation:oyPortrait 3.8s ease-out both;
}
.oy-collection {
  text-align:center;
  padding:24px 12px;
  margin:16px 0;
  border-radius:22px;
  border:1px solid #efcb69aa;
  background:radial-gradient(
    ellipse at top,
    #12513b,#031e16
  );
}
.oy-collection .oy-card {
  width:min(68vw,230px);
  cursor:pointer;
  margin:24px auto;
}
.oy-count {
  color:#ffdd83;
  font-size:18px;
  font-weight:900;
  text-align:center;
  padding:12px;
}
.oy-author-button {
  display:block;
  width:100%;
  font-size:13px;
}
.oy-author-status {
  text-align:center;
  font-size:13px;
  padding:6px;
  color:#ffdf85;
}
@keyframes oySpin { to { transform:rotate(360deg); } }
@keyframes oyFloat { 50% { transform:translateY(-10px); } }
@keyframes oyGold { to { background-position:220% 0; } }
@keyframes oyShine { 0%,40% { left:-60%; } 75%,100% { left:150%; } }
@keyframes oyFoil { 0%,20% { left:-80%; } 67%,100% { left:160%; } }
@keyframes oyEnter {
  from { opacity:0; transform:translateY(28px) scale(.94); filter:blur(8px); }
  to { opacity:1; transform:none; filter:blur(0); }
}
@keyframes oyCoin {
  from { opacity:0; transform:rotateY(720deg) scale(.2); }
  to { opacity:1; transform:rotateY(0) scale(1); }
}
@keyframes oyFlash {
  0% { opacity:0; } 24% { opacity:.95; } 100% { opacity:0; }
}
@keyframes oyReveal {
  0% { opacity:0; transform:rotateY(-540deg) rotateZ(-15deg) scale(.12); filter:brightness(4) blur(10px); }
  40% { opacity:1; transform:rotateY(-155deg) rotateZ(6deg) scale(.72); filter:brightness(2.4); }
  75% { transform:rotateY(12deg) rotateZ(-2deg) scale(1.06); filter:brightness(1.25); }
  100% { opacity:1; transform:none; filter:brightness(1); }
}
@keyframes oyPortrait {
  0%,40% { opacity:0; filter:brightness(0); }
  60% { opacity:1; filter:brightness(.15); }
  100% { opacity:1; filter:brightness(1); }
}
@media (prefers-reduced-motion:reduce) {
  #oyGift *, #oyGift *::after, .oy-card, .oy-card::after {
    animation:none !important;
    transition:none !important;
  }
}
`;
document.head.append(style);

function goldCard(reveal = false) {
  return `
    <div class="oy-card ${reveal ? "oy-reveal" : ""}">
      <div class="oy-card-inner">
        <div class="oy-card-top">ONLY YOU</div>
        <div class="oy-edition">✦ 1 / 1 ✦</div>
        <img class="oy-photo" src="${PHOTO}" alt="Радель Замальдинов">
        <div class="oy-card-name">
          <span>РАДЕЛЬ</span>
          <strong>ЗАМАЛЬДИНОВ</strong>
          <small>EXCLUSIVE EDITION</small>
        </div>
      </div>
    </div>
  `;
}
function music(notes, volume = .12, length = 1.1) {
  try {
    if (!audio || !me?.sound || me.volume <= 0) return;
    notes.forEach((frequency, index) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + index * .105;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(.0001, volume * me.volume),
        start + .035
      );
      gain.gain.exponentialRampToValueAtTime(.0001, start + length);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + length + .05);
    });
  } catch {}
}
function particles(canvas) {
  const context = canvas.getContext("2d");
  if (!context || reduced) return { burst() {}, stop() {} };
  let w, h, frame, stopped = false;
  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = w * scale;
    canvas.height = h * scale;
    context.setTransform(scale, 0, 0, scale, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);
  const dots = Array.from({ length: 95 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: Math.random() * 1.8 + .4,
    speed: Math.random() * .7 + .18,
    phase: Math.random() * 10
  }));
  const sparks = [];
  function burst() {
    for (let i = 0; i < 100; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 9 + 2;
      sparks.push({
        x: w / 2,
        y: h / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1
      });
    }
  }
  function draw(time) {
    if (stopped) return;
    context.clearRect(0, 0, w, h);
    context.fillStyle = "#ffe29b";
    context.shadowColor = "#ffc438";
    context.shadowBlur = 7;
    for (const dot of dots) {
      dot.y -= dot.speed;
      dot.x += Math.sin(time / 1500 + dot.phase) * .16;
      if (dot.y < 0) {
        dot.y = h;
        dot.x = Math.random() * w;
      }
      context.globalAlpha = .55 + Math.sin(time / 550 + dot.phase) * .35;
      context.beginPath();
      context.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      context.fill();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i];
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vy += .045;
      spark.life -= .012;
      if (spark.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      context.globalAlpha = spark.life;
      context.fillRect(spark.x, spark.y, 3, 3);
    }
    context.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return {
    burst,
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    }
  };
}
function createWindow() {
  if (currentDialog) return null;
  const dialog = document.createElement("dialog");
  dialog.id = "oyGift";
  dialog.setAttribute("aria-label", "Персональный подарок");
  dialog.setAttribute("closedby", "none");
  dialog.innerHTML = `
    <div class="oy-rays"></div>
    <div class="oy-dark"></div>
    <canvas class="oy-stars"></canvas>
    <div class="oy-stage" aria-live="polite"></div>
    <div class="oy-flash"></div>
  `;
  dialog.addEventListener("cancel", event => event.preventDefault());
  document.body.append(dialog);
  dialog.showModal();
  currentDialog = dialog;
  const stage = dialog.querySelector(".oy-stage");
  const dark = dialog.querySelector(".oy-dark");
  const flash = dialog.querySelector(".oy-flash");
  const dust = particles(dialog.querySelector("canvas"));
  function shine() {
    flash.classList.remove("oy-active");
    void flash.offsetWidth;
    flash.classList.add("oy-active");
    dust.burst();
  }
  function close() {
    dust.stop();
    dialog.close();
    dialog.remove();
    currentDialog = null;
  }
  return { dialog, stage, dark, shine, close };
}
export function openGift(state) {
  const ui = createWindow();
  if (!ui) return;
  const uid = String(me.id);
  const preview = state.author === true;
  const { stage, dark, shine, close } = ui;
  stage.innerHTML = `
    <div class="oy-enter">
      <div class="oy-brand">АК БАРС АЭРОХОККЕЙ</div>
      <div class="oy-seal">20</div>
      <div class="oy-title">ДЛЯ САМОЙ ЛУЧШЕЙ<br>БОЛЕЛЬЩИЦЫ<br>ИЗ ОМСКА</div>
      <div class="oy-line"></div>
      <div class="oy-text">Отдельный подарок от<br><b>АК БАРС АЭРОХОККЕЙ</b></div>
      <div class="oy-note">Некоторые подарки невозможно получить повторно. Этот создан только для тебя.</div>
      <button type="button" class="oy-button" id="oyClaim">ПОЛУЧИТЬ ПОДАРКИ</button>
      <div id="oyError"></div>
      <div class="oy-only">ONLY YOU</div>
    </div>
  `;
  const claim = stage.querySelector("#oyClaim");
  claim.onclick = async () => {
    if (claim.disabled) return;
    claim.disabled = true;
    claim.textContent = "ОТКРЫВАЕМ…";
    unlockAudio();
    music([220, 330, 440, 660]);
    let result;
    try {
      result = await api("only-you/claim", {});
      if (!result.ok) throw new Error("Не удалось получить подарок.");
      if (result.alreadyReceived) {
        close();
        await menu();
        return;
      }
    } catch (error) {
      claim.disabled = false;
      claim.textContent = "ПОПРОБОВАТЬ СНОВА";
      stage.querySelector("#oyError").textContent = error.message;
      return;
    }
    if (String(me?.id) !== uid) {
      close();
      return;
    }
    const photo = new Image();
    photo.src = PHOTO;
    const ready = photo.decode().catch(() => {});
    stage.innerHTML = `
      <div class="oy-enter">
        <div class="oy-title">ТВОЙ ПЕРВЫЙ<br>ПОДАРОК…</div>
      </div>
    `;
    await wait(2300);
    shine();
    music([523, 659, 784, 1047, 1319, 1568]);
    stage.innerHTML = `
      <div class="oy-enter">
        <div class="oy-coin">20</div>
        <div class="oy-amount" id="oyAmount">+0</div>
        <div class="oy-title">БАРС-КОИНОВ</div>
      </div>
    `;
    const counter = stage.querySelector("#oyAmount");
    const start = performance.now();
    function count(now) {
      const progress = Math.min(1, (now - start) / 1500);
      counter.textContent = "+" + Math.round(result.coins * progress);
      if (progress < 1 && counter.isConnected) requestAnimationFrame(count);
    }
    if (reduced) {
      counter.textContent = "+" + result.coins;
    } else {
      requestAnimationFrame(count);
    }
    await wait(3600);
    dark.style.opacity = ".93";
    stage.innerHTML = "";
    await wait(1400);
    music([110, 165, 220, 330], .11, 2);
    stage.innerHTML = `
      <div class="oy-enter">
        <div class="oy-title">НО ЭТО<br>ЕЩЁ НЕ ВСЁ…</div>
      </div>
    `;
    await wait(2900);
    await Promise.race([ready, wait(2500)]);
    dark.style.opacity = ".3";
    stage.innerHTML = "";
    shine();
    music([130, 196, 261, 329, 392, 523, 659, 784, 1047], .13, 2.5);
    await wait(500);
    stage.innerHTML = `
      <div class="oy-brand">GOLD EDITION • 1 OF 1</div>
      ${goldCard(true)}
      <div class="oy-only">ONLY YOU</div>
    `;
    await wait(2700);
    shine();
    music([523, 659, 784, 1047, 1319, 1568, 2093], .085, 2);
    await wait(4500);
    dark.style.opacity = "0";
    stage.innerHTML = `
      <div class="oy-enter">
        <div class="oy-title">ПОЗДРАВЛЯЕМ!</div>
        <div class="oy-line"></div>
        <div class="oy-text">Теперь у тебя есть нечто особенное.</div>
        <div class="oy-text"><b>100 Барс-коинов</b> и уникальная карточка, которой больше ни у кого нет.</div>
        <div class="oy-text">Потому что для самой лучшей болельщицы должен быть особенный подарок.</div>
        <div class="oy-only">ONLY YOU. 💚</div>
        <button type="button" class="oy-button" id="oyReturn">ВЕРНУТЬСЯ В ИГРУ</button>
      </div>
    `;
    music([392, 523, 659, 784], .1, 2);
    stage.querySelector("#oyReturn").onclick = () => {
      close();
      if (!preview) {
        menu().catch(error => notify("Ошибка", error.message));
      }
    };
  };
}
export function showCard() {
  const ui = createWindow();
  if (!ui) return;
  ui.stage.innerHTML = `
    ${goldCard()}
    <div class="oy-text">Эта карточка существует только у тебя.</div>
    <button type="button" class="oy-button">ВЕРНУТЬСЯ В КОЛЛЕКЦИЮ</button>
  `;
  ui.stage.querySelector("button").onclick = ui.close;
}
export function collectionHTML(count) {
  return `
    <section class="oy-collection">
      <div class="oy-count">
        ${Number(count)} + 1<br>Всего: ${Number(count) + 1} карточек
      </div>
      <b style="color:#ffe19a">✦ ЭКСКЛЮЗИВНАЯ КАРТОЧКА ✦</b>
      <div data-oy-card role="button" tabindex="0" aria-label="Открыть эксклюзивную карточку">
        ${goldCard()}
      </div>
      <p style="color:#ffe9af">Эта карточка существует только у тебя.</p>
    </section>
  `;
}
export function authorButton(state) {
  const holder = document.getElementById("oyAuthor");
  if (!holder) return;
  holder.innerHTML = `
    <button type="button" class="oy-author-button">✨ ONLY YOU — ПРЕДПРОСМОТР</button>
    <div class="oy-author-status" id="oyStatus">
      ${state.received ? "💚 Подарок получен!" : "🎁 Подарок ещё не получен"}
    </div>
  `;
  holder.querySelector("button").onclick = () => openGift(state);
}
export function openAvatarModal() {
  const ui = createWindow();
  if (!ui) return;
  const { stage, shine, close } = ui;
  shine();
  music([440, 554, 659, 880]);
  stage.innerHTML = `
    <div class="oy-enter">
      <div class="oy-brand">ЭКСКЛЮЗИВ ДЛЯ ТЕБЯ</div>
      <div style="width:130px;height:130px;margin:0 auto 20px;border-radius:50%;overflow:hidden;border:4px solid #ffe29a;box-shadow:0 0 35px #ffc339aa, inset 0 0 15px #000;background:#021c14;">
        <img src="${PHOTO}" alt="Радель Замальдинов" style="width:100%;height:100%;object-fit:cover;object-position:50% 12%;display:block;">
      </div>
      <div class="oy-title" style="font-size:clamp(22px,5vw,36px);margin-bottom:12px;">ТЕБЕ ДОСТУПНА<br>НОВАЯ АВАТАРКА!</div>
      <div class="oy-text" style="font-size:16px;">Эксклюзивная аватарка с <b>Раделем Замальдиновым</b> создана специально для твоего профиля.</div>
      <button type="button" class="oy-button" id="oySetAvatar">ПОЛУЧИТЬ И ПОСТАВИТЬ НА АВУ</button>
      <button type="button" id="oyLaterAvatar" style="background:transparent;border:none;color:#c4dfd1;cursor:pointer;font-size:14px;text-decoration:underline;margin-top:10px;">ПОЗЖЕ</button>
    </div>
  `;
  stage.querySelector("#oyLaterAvatar").onclick = () => {
    sessionStorage.setItem("oy_avatar_dismissed", "1");
    close();
  };
  stage.querySelector("#oySetAvatar").onclick = async function() {
    this.disabled = true;
    this.textContent = "УСТАНАВЛИВАЕМ…";
    try {
      await api("only-you/avatar", {});
      if (typeof me !== "undefined" && me) me.avatar_id = 99;
      localStorage.setItem("oy_avatar_accepted", "1");
      close();
      notify("💚 АВАТАРКА УСТАНОВЛЕНА!", "Радель Замальдинов теперь в твоём профиле!");
      sound("award");
      await menu();
    } catch (err) {
      this.disabled = false;
      this.textContent = "ПОПРОБОВАТЬ СНОВА";
      notify("Ошибка", err.message);
    }
  };
}
setTimeout(() => {
  if (
    typeof me !== "undefined" &&
    me &&
    String(me.id) === "5" &&
    Number(me.avatar_id) !== 99 &&
    !localStorage.getItem("oy_avatar_accepted") &&
    !sessionStorage.getItem("oy_avatar_dismissed")
  ) {
    api("only-you").then(st => {
      if (st.received) openAvatarModal();
    }).catch(() => {});
  }
}, 1200);
