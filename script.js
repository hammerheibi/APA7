/* לוגיקת המשחק */
(() => {
  'use strict';

  /*** הגדרות ברירת מחדל (ניתן לשנות) ***/
  const CONFIG = {
    QUESTIONS_PER_QUIZ: 5,     // מספר שאלות בברירת מחדל
    QUESTION_SECONDS: 30,       // זמן לשאלה בברירת מחדל
    POINTS_CORRECT: 10,         // נקודות לתשובה נכונה
    HINT_PENALTY: 5,            // ענישה על שימוש ברמז
    TIME_BONUS: 0.05             // בונוס נקודות לכל שניה שנותרה (מוכפל ב-POINTS_CORRECT)
  };

  /*** אלמנטים ***/
  const $ = sel => document.querySelector(sel);
  const startScreen = $('#start-screen');
  const quizScreen = $('#quiz-screen');
  const endScreen = $('#end-screen');
  const howto = $('#howto');
  const startBtn = $('#start-btn');
  const howtoBtn = $('#howto-btn');
  const backToStartBtn = $('#back-to-start');
  const restartBtn = $('#restart-btn');
  const toStartBtn = $('#to-start-btn');
  const openHighscoresBtn = $('#open-highscores');
  const timeSelect = $('#time-select');
  const countSelect = $('#count-select');

  const qCounter = $('#q-counter');
  const scoreEl = $('#score');
  const timeEl = $('#time');
  const timeBar = $('#time-bar');
  const questionEl = $('#question');
  const optionsEl = $('#options');
  const hintBtn = $('#hint-btn');
  const nextBtn = $('#next-btn');
  const hintEl = $('#hint');
  const explanationEl = $('#explanation');

  const finalScoreEl = $('#final-score');
  const saveForm = $('#save-score-form');
  const playerNameInput = $('#player-name');
  const highscoresContainer = $('#highscores');
  const highscoresDialog = $('#highscores-dialog');
  const dialogHighscores = $('#dialog-highscores');
  const clearHighscoresBtn = $('#clear-highscores');

  /*** יציאה מהמשחק ***/
  const exitBtn = document.getElementById('exit-btn');
  if (exitBtn){
    exitBtn.addEventListener('click', ()=>{
      if (confirm('לצאת מהמשחק? ההתקדמות לא תישמר.')){
        clearInterval(timer);
        showScreen('start');
      }
    });
  }

  // Escape closes game while in quiz screen
  document.addEventListener('keydown', (e)=>{
    if (e.key === 'Escape' && !quizScreen.classList.contains('hidden')){
      if (confirm('לצאת מהמשחק?')){
        clearInterval(timer);
        showScreen('start');
      }
    }
  });


  // קרדיט שנה
  document.getElementById('year').textContent = new Date().getFullYear();

  /*** סטייט ***/
  let pool = [];               // מאגר אקראי למשחק הנוכחי
  let index = 0;               // אינדקס שאלה
  let score = 0;               // ניקוד נוכחי
  let usedHint = false;        // האם נעשה שימוש ברמז
  let timer = null;            // setInterval
  let timeLeft = CONFIG.QUESTION_SECONDS;   // זמן נותר לשאלה
  let settings = { ...CONFIG };

  /*** עזר ***/
  function shuffle(arr) {
    return arr.map(v => ({sort: Math.random(), value: v}))
              .sort((a,b)=>a.sort-b.sort)
              .map(({value})=>value);
  }

  function chooseRandom(arr, n) {
    return shuffle(arr).slice(0, Math.min(n, arr.length));
  }

  function setHidden(el, hidden=true){
    el.classList.toggle('hidden', hidden);
  }

  function speak(text){
    try{
      if (!('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'he-IL';
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }catch(e){}
  }

  
  /*** ניווט מסכים עם אנימציית מעבר ***/
  const __fader = document.createElement('div');
  __fader.id = 'screen-fader';
  document.body.appendChild(__fader);

  function showScreen(name){
    // Fade in overlay
    __fader.classList.add('show');
    setTimeout(()=>{
      setHidden(startScreen, name !== 'start');
      setHidden(quizScreen, name !== 'quiz');
      setHidden(endScreen, name !== 'end');
      setHidden(howto, name !== 'howto');
      // Fade out overlay
      setTimeout(()=>{ __fader.classList.remove('show'); }, 50);
    }, 180);
  }


  /*** טבלת שיאים ***/
  const LS_KEY = 'quiz-highscores-v1';
  function getHighscores(){
    try{ return JSON.parse(localStorage.getItem(LS_KEY)) ?? []; }
    catch{ return []; }
  }
  function setHighscores(rows){
    localStorage.setItem(LS_KEY, JSON.stringify(rows));
  }
  function renderHighscores(el, rows){
    if (!rows.length){
      el.innerHTML = '<p class="muted">אין עדיין שיאים. היו הראשונים! 🏆</p>';
      return;
    }
    const table = document.createElement('table');
    table.innerHTML = `
      <thead>
        <tr><th>#</th><th>כינוי</th><th>ניקוד</th><th>שאלות</th><th>תאריך</th></tr>
      </thead>
      <tbody>
        ${rows.map((r,i)=>`
          <tr>
            <td>${i+1}</td>
            <td>${escapeHtml(r.name)}</td>
            <td>${r.score}</td>
            <td>${r.total}</td>
            <td>${new Date(r.date).toLocaleDateString('he-IL')}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
    el.innerHTML = '';
    el.appendChild(table);
  }
  function escapeHtml(s){ return s.replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }

  openHighscoresBtn.addEventListener('click', ()=>{
    renderHighscores(dialogHighscores, getHighscores());
    highscoresDialog.showModal();
  });
  clearHighscoresBtn.addEventListener('click', ()=>{
    if(confirm('לנקות את טבלת השיאים?')){ setHighscores([]); renderHighscores(dialogHighscores, []); }
  });

  /*** התחלת משחק ***/
  startBtn.addEventListener('click', () => {
    // הגדרות מהמסך
    settings.QUESTION_SECONDS = parseInt(timeSelect.value, 10);
    settings.QUESTIONS_PER_QUIZ = parseInt(countSelect.value, 10);
    // הכפלת בטחון: רק 5 או 10 שאלות מותרות
    if (![5,10].includes(settings.QUESTIONS_PER_QUIZ)) {
      settings.QUESTIONS_PER_QUIZ = 10;
      try { countSelect.value = '10'; } catch(e){}
    }


    // הרכבת מאגר אקראי
    if (!Array.isArray(window.questions) || !window.questions.length){
      alert('לא נמצאו שאלות ב-questions.js');
      return;
    }
    pool = chooseRandom(window.questions, settings.QUESTIONS_PER_QUIZ);
    index = 0;
    score = 0;
    scoreEl.textContent = score;
    showScreen('quiz');
    renderQuestion();
  });

  howtoBtn.addEventListener('click', ()=>showScreen('howto'));
  backToStartBtn.addEventListener('click', ()=>showScreen('start'));

  restartBtn.addEventListener('click', ()=>{
    showScreen('start');
  });
  toStartBtn.addEventListener('click', ()=>showScreen('start'));

  /*** ציור שאלה ***/
  function renderQuestion(){
    // נקה מצב קודם
    clearInterval(timer);
    usedHint = false;
    hintBtn.disabled = false;
    hintBtn.setAttribute('aria-expanded', 'false');
    hintEl.textContent = '';
    setHidden(hintEl, true);
    explanationEl.textContent = '';
    setHidden(explanationEl, true);
    nextBtn.disabled = true;

    const q = pool[index];
    qCounter.textContent = `${index+1}/${pool.length}`;
    questionEl.textContent = q.question;

    // אפשרויות
    optionsEl.innerHTML = '';
    const opts = shuffle(q.options.slice());
    opts.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'option';
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.textContent = opt;
      btn.addEventListener('click', ()=>selectAnswer(btn, opt, q));
      optionsEl.appendChild(btn);
    });

    // טיימר
    timeLeft = settings.QUESTION_SECONDS;
    timeEl.textContent = timeLeft;
    timeBar.style.transform = 'scaleX(1)';
    timer = setInterval(()=>{
      timeLeft--;
      timeEl.textContent = timeLeft;
      const scale = Math.max(timeLeft / settings.QUESTION_SECONDS, 0);
      timeBar.style.transform = `scaleX(${scale})`;
      if (timeLeft <= 0){
        clearInterval(timer);
        lockOptions();
        showResult(false, q);
      }
    }, 1000);
  }

  /*** בחירה ובדיקה ***/
  function selectAnswer(btn, chosen, q){
    if (nextBtn.disabled === false) return; // כבר נענתה
    clearInterval(timer);
    const correct = chosen === q.correctAnswer;

    // סימון ויזואלי
    Array.from(optionsEl.children).forEach(el=>{
      const val = el.textContent;
      if (val === q.correctAnswer) el.classList.add('correct');
      if (val === chosen && !correct) el.classList.add('wrong');
      el.classList.add('disabled');
    });

    // ניקוד
    if (correct){
      let delta = settings.POINTS_CORRECT;
      if (usedHint) delta -= settings.HINT_PENALTY;
      delta += Math.round(settings.TIME_BONUS * timeLeft);
      score += Math.max(delta, 0);
    }
    scoreEl.textContent = score;

    showResult(correct, q);
  }

  function lockOptions(){
    Array.from(optionsEl.children).forEach(el=>{
      el.classList.add('disabled');
    });
  }

  function showResult(correct, q){
    explanationEl.textContent = q.explanation || '';
    setHidden(explanationEl, !q.explanation);

    nextBtn.disabled = false;
    nextBtn.focus();
    // קריינות קלה
    speak(correct ? 'תשובה נכונה!' : 'תשובה שגויה');
  }

  /*** רמז ***/
  hintBtn.addEventListener('click', ()=>{
    if (hintBtn.disabled) return;
    usedHint = true;
    hintBtn.disabled = true;
    hintBtn.setAttribute('aria-expanded', 'true');
    hintEl.textContent = window.poolHintOverride?.[index] ?? pool[index].hint ?? 'אין רמז לשאלה זו.';
    setHidden(hintEl, false);

    // אופציונלי: אלימינציה של אפשרות אחת שגויה
    const q = pool[index];
    const wrongs = Array.from(optionsEl.children).filter(b => b.textContent !== q.correctAnswer && !b.classList.contains('disabled'));
    if (wrongs.length){
      const toDim = wrongs[Math.floor(Math.random() * wrongs.length)];
      toDim.style.opacity = .55;
    }
  });

  /*** שאלה הבאה / סיום משחק ***/
  nextBtn.addEventListener('click', ()=>{
    index++;
    if (index >= pool.length){
      endGame();
    }else{
      renderQuestion();
    }
  });

  function endGame(){
    clearInterval(timer);
    showScreen('end');
    finalScoreEl.textContent = `הניקוד שלך: ${score} נקודות מתוך ${pool.length * CONFIG.POINTS_CORRECT} אפשריות.`;
    renderHighscores(highscoresContainer, getHighscores().slice(0, 10));
    playerNameInput.value = '';
    playerNameInput.focus();
  }

  /*** שמירת שיא ***/
  saveForm.addEventListener('submit', (e)=>{
    e.preventDefault();
    const name = playerNameInput.value.trim() || 'ללא שם';
    const rows = getHighscores();
    rows.push({
      name,
      score,
      total: pool.length,
      date: new Date().toISOString()
    });
    rows.sort((a,b)=>b.score - a.score);
    setHighscores(rows.slice(0, 50));
    renderHighscores(highscoresContainer, rows.slice(0, 10));
    renderHighscores(dialogHighscores, rows.slice(0, 10));
    highscoresDialog.open && highscoresDialog.close();
    alert('השיא נשמר! 🎉');
  });

  /*** נגישות מקלדת ***/
  optionsEl.addEventListener('keydown', (e)=>{
    const items = Array.from(optionsEl.querySelectorAll('.option'));
    const idx = items.indexOf(document.activeElement);
    if (idx === -1) return;
    if (['ArrowUp','ArrowRight'].includes(e.key)){
      e.preventDefault(); items[(idx - 1 + items.length) % items.length].focus();
    }else if (['ArrowDown','ArrowLeft'].includes(e.key)){
      e.preventDefault(); items[(idx + 1) % items.length].focus();
    }else if (e.key === 'Enter' || e.key === ' '){
      e.preventDefault(); document.activeElement.click();
    }
  });


  /*** חסימת קליקים ימניים וקיצורי דרך לדפדפן/קוד מקור (הרתעה בסיסית) ***/
  window.addEventListener('contextmenu', (e)=>{ e.preventDefault(); });
  window.addEventListener('keydown', (e)=>{
    const k = e.key.toLowerCase();
    if (k === 'f12') { e.preventDefault(); e.stopPropagation(); return false; }
    if (e.ctrlKey && e.shiftKey && ['i','j','c'].includes(k)) { e.preventDefault(); e.stopPropagation(); return false; }
    if (e.ctrlKey && k === 'u') { e.preventDefault(); e.stopPropagation(); return false; }
  }, true);

  // התחלה
  showScreen('start');
})();
