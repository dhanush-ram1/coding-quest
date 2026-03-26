/* ============================================================
   main.js
   Game engine — all functions that power Code Quest.

   Depends on (must load first):
     translations.js  →  T object
     steps.js         →  STEPS object
   ============================================================ */

/* ── GAME STATE ─────────────────────────────────────────── */
let lang = "en"; // active language: 'en' | 'ta'
let ageMode = "young"; // hint level:      'young' | 'older'
let currentStep = 0; // index into STEPS[lang]
let xp = 0; // accumulated XP
let answered = false; // has the player answered the current challenge?
let challengeIdx = 0; // which progress dot we're on

/* ============================================================
   LANGUAGE & AGE SELECTORS
   ============================================================ */

/**
 * Switch the active language.
 * Swaps button styles, toggles the Tamil font class on <body>,
 * then re-renders all static UI text.
 */
function setLang(l) {
  lang = l;
  document.getElementById("btn-lang-en").classList.toggle("active", l === "en");
  document.getElementById("btn-lang-ta").classList.toggle("active", l === "ta");
  document.body.classList.toggle("tamil-mode", l === "ta");
  document.documentElement.lang = l === "ta" ? "ta" : "en";
  applyUI();
}

/**
 * Switch the age / difficulty mode.
 * Affects which hint variant is shown on challenges.
 */
function setAge(a) {
  ageMode = a;
  document
    .getElementById("age-young")
    .classList.toggle("active", a === "young");
  document
    .getElementById("age-older")
    .classList.toggle("active", a === "older");
}

/**
 * Write all translated strings from T[lang] into the DOM.
 * Called once on page load and again whenever the language changes.
 */
function applyUI() {
  const t = T[lang];
  document.getElementById("title-subtitle").textContent = t.subtitle;
  document.getElementById("title-lore").innerHTML = t.lore;
  document.getElementById("btn-start").textContent = t.btnStart;
  document.getElementById("badge1").textContent = t.badge1;
  document.getElementById("badge2").textContent = t.badge2;
  document.getElementById("badge3").textContent = t.badge3;
  document.getElementById("hud-chapter").textContent = t.hudChapter;
  document.getElementById("codex-label").textContent = t.codexLabel;
  document.getElementById("challenge-label").textContent = t.challengeLabel;
  document.getElementById("hint-btn-text").textContent = t.hintBtn;
  document.getElementById("young-label").textContent = t.youngLabel;
  document.getElementById("older-label").textContent = t.mageLabel;
}

/* ============================================================
   GAME FLOW
   ============================================================ */

/**
 * Hide the title screen, build the progress dots, and start Step 0.
 */
function startGame() {
  document.getElementById("screen-title").style.display = "none";

  const gameScreen = document.getElementById("screen-game");
  gameScreen.style.display = "flex";

  // Build one dot per challenge step
  const dotsContainer = document.getElementById("progress-dots");
  dotsContainer.innerHTML = "";
  STEPS[lang]
    .filter((s) => s.type === "challenge")
    .forEach((_, i) => {
      const dot = document.createElement("div");
      dot.className = "progress-dot";
      dot.id = `dot-${i}`;
      dotsContainer.appendChild(dot);
    });

  // Reset state
  currentStep = 0;
  xp = 0;
  challengeIdx = 0;
  updateXP(0);
  renderStep();
}

/**
 * Render the current step.
 * Decides which panels to show based on step.type.
 */
function renderStep() {
  const steps = STEPS[lang];

  // All steps done → show victory
  if (currentStep >= steps.length) {
    showVictory();
    return;
  }

  const step = steps[currentStep];
  const t = T[lang];

  // ── Reset UI state ──────────────────────────────────────
  answered = false;

  document.getElementById("concept-scroll").style.display = "none";
  document.getElementById("challenge-panel").style.display = "none";
  document.getElementById("btn-continue").style.display = "none";

  const feedbackBox = document.getElementById("feedback-box");
  feedbackBox.className = "feedback-box";
  feedbackBox.innerHTML = "";

  const hintBubble = document.getElementById("hint-bubble");
  hintBubble.className = "hint-bubble";
  hintBubble.innerHTML = "";

  document.getElementById("hint-row").style.display = "none";

  const hintBtn = document.getElementById("btn-hint");
  hintBtn.disabled = false;
  document.getElementById("hint-btn-text").textContent = t.hintBtn;

  // ── Always update scene header ───────────────────────────
  document.getElementById("scene-icon").textContent = step.icon;
  document.getElementById("scene-title").textContent = step.title;

  // ── Render by type ───────────────────────────────────────
  if (step.type === "story") {
    document.getElementById("story-text").innerHTML = step.text;
    showChallengePanel(false);
    document.getElementById("btn-continue").style.display = "block";
    document.getElementById("btn-continue").textContent = t.continueStory;
  } else if (step.type === "concept") {
    document.getElementById("story-text").innerHTML = step.text;

    // Show Codex panel
    document.getElementById("concept-scroll").style.display = "block";
    document.getElementById("concept-title").textContent = step.conceptTitle;
    document.getElementById("concept-explanation").textContent =
      step.conceptExplanation;
    document.getElementById("code-block").innerHTML =
      getCodeHtml(currentStep) || step.codeHtml;

    showChallengePanel(false);
    document.getElementById("btn-continue").style.display = "block";
    document.getElementById("btn-continue").textContent = t.gotIt;
  } else if (step.type === "challenge") {
    document.getElementById("story-text").innerHTML = t.trialAppear;
    showChallengePanel(true);
    document.getElementById("challenge-question").innerHTML = step.text;
    document.getElementById("hint-row").style.display = "flex";
    renderChoices(step);
  }

  // ── Animate the story panel in ───────────────────────────
  const storyPanel = document.getElementById("story-panel");
  storyPanel.style.animation = "none";
  requestAnimationFrame(() => {
    storyPanel.style.animation = "popIn 0.4s ease";
  });
}

/**
 * Show or hide the challenge panel's question + choices.
 * The panel itself is always shown; only its contents toggle.
 */
function showChallengePanel(withQuestion) {
  document.getElementById("challenge-panel").style.display = "block";
  document.getElementById("challenge-label").style.display = withQuestion
    ? "block"
    : "none";
  document.getElementById("challenge-question").style.display = withQuestion
    ? "block"
    : "none";
  document.getElementById("choice-grid").style.display = withQuestion
    ? "grid"
    : "none";
}

/** Advance to the next step when the player clicks Continue. */
function nextStep() {
  currentStep++;
  renderStep();
}

/* ============================================================
   HINT SYSTEM
   ============================================================ */

/**
 * Reveal the hint bubble for the current challenge.
 * Younger players see hintYoung; older players see hint.
 */
function showHint() {
  const step = STEPS[lang][currentStep];
  const hintText =
    ageMode === "young" && step.hintYoung ? step.hintYoung : step.hint;

  const bubble = document.getElementById("hint-bubble");
  bubble.innerHTML = hintText;
  bubble.classList.add("shown");

  // Disable button so it can only be used once per question
  document.getElementById("btn-hint").disabled = true;
  document.getElementById("hint-btn-text").textContent = T[lang].hintUsed;
}

/* ============================================================
   ANSWER CHOICES
   ============================================================ */

/**
 * Build shuffled answer buttons for a challenge step.
 */
function renderChoices(step) {
  const grid = document.getElementById("choice-grid");
  grid.innerHTML = "";

  // Shuffle a copy so the correct answer isn't always in position 0
  const shuffled = [...step.choices].sort(() => Math.random() - 0.5);

  shuffled.forEach((choice) => {
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.textContent = choice.label;
    // Pass the live NodeList so handleChoice can highlight the correct one
    btn.onclick = () =>
      handleChoice(btn, choice, step, grid.querySelectorAll(".choice-btn"));
    grid.appendChild(btn);
  });
}

/**
 * Handle a player's answer selection.
 * Locks all buttons, shows feedback, awards XP, updates dot.
 */
function handleChoice(btn, choice, step, allBtns) {
  if (answered) return; // Prevent double-clicks
  answered = true;

  // Disable every button
  allBtns.forEach((b) => (b.disabled = true));
  document.getElementById("btn-hint").disabled = true;

  const feedbackBox = document.getElementById("feedback-box");

  if (choice.correct) {
    btn.classList.add("correct");
    feedbackBox.className = "feedback-box correct";
    feedbackBox.innerHTML = step.feedbackCorrect;
    updateXP(step.xp);
    setDot(challengeIdx, true);
  } else {
    btn.classList.add("wrong");
    feedbackBox.className = "feedback-box wrong";
    feedbackBox.innerHTML = step.feedbackWrong;

    // Highlight the correct answer so the player learns
    allBtns.forEach((b) => {
      const match = STEPS[lang][currentStep].choices.find(
        (c) => c.label === b.textContent,
      );
      if (match && match.correct) b.classList.add("correct");
    });
    setDot(challengeIdx, false);
  }

  challengeIdx++;

  // Show the Continue button
  const isLastStep = currentStep >= STEPS[lang].length - 1;
  document.getElementById("btn-continue").style.display = "block";
  document.getElementById("btn-continue").textContent = isLastStep
    ? T[lang].finalContinue
    : T[lang].continueQuest;
}

/* ============================================================
   PROGRESS DOTS & XP
   ============================================================ */

/**
 * Mark a progress dot as correct (green) or wrong (red).
 */
function setDot(index, correct) {
  const dot = document.getElementById(`dot-${index}`);
  if (!dot) return;
  dot.className = "progress-dot " + (correct ? "done" : "wrong-dot");
}

/**
 * Add XP to the running total and update the HUD display.
 */
function updateXP(gained) {
  xp += gained;
  document.getElementById("xp-counter").textContent = `✨ ${xp} XP`;
}

/* ============================================================
   VICTORY SCREEN
   ============================================================ */

/** Hide the game screen and show the victory screen. */
function showVictory() {
  document.getElementById("screen-game").style.display = "none";

  const victoryScreen = document.getElementById("screen-victory");
  victoryScreen.style.display = "flex";

  const t = T[lang];
  document.getElementById("victory-title").textContent = t.victoryTitle;
  document.getElementById("victory-sub").textContent = t.victorySub;
  document.getElementById("final-xp").textContent = `✨ ${xp} XP`;
  document.getElementById("btn-replay").textContent = t.replayBtn;

  // Build the "Spells Mastered" checklist
  document.getElementById("victory-concepts").innerHTML =
    `<h3>${t.spellsMastered}</h3>` +
    t.learned
      .map(
        (item) =>
          `<div class="learned-item"><span class="check">✓</span>${item}</div>`,
      )
      .join("");
}

/** Reset all state and restart from the title screen. */
function restartGame() {
  document.getElementById("screen-victory").style.display = "none";
  xp = 0;
  currentStep = 0;
  challengeIdx = 0;
  startGame();
}

/* ============================================================
   INIT — run on page load
   ============================================================ */
applyUI();
function goBack() {
  const confirm = window.confirm("Exit the quest? Your progress will be lost.");
  if (confirm) {
    // Hide game screen
    document.getElementById("screen-game").style.display = "none";
    // Show title screen
    document.getElementById("screen-title").style.display = "flex";
    // Reset state
    xp = 0;
    currentStep = 0;
    challengeIdx = 0;
    applyUI();
  }
}
/* ============================================================
   PROGRAMMING LANGUAGE SELECTOR
   ============================================================ */

// Stores which programming language the player chose
let progLang = "javascript";

// Code examples for each language
const LANG_CODE = {
  javascript: {
    name: "JavaScript",
    concept1: `<span class="kw">let</span> <span class="var">heroName</span>  = <span class="str">"Sera"</span>;   <span class="cmt">// stores text</span>
<span class="kw">let</span> <span class="var">heroLevel</span> = <span class="num">1</span>;       <span class="cmt">// stores a number</span>
<span class="kw">let</span> <span class="var">isHero</span>   = <span class="num">true</span>;    <span class="cmt">// stores true or false</span>

<span class="fn">console</span>.<span class="fn">log</span>(<span class="var">heroName</span>);  <span class="cmt">// prints: Sera</span>`,

    concept2: `<span class="cmt">// 🔤 STRING — text in quotes</span>
<span class="kw">let</span> <span class="var">spellName</span> = <span class="str">"Fireball"</span>;

<span class="cmt">// 🔢 NUMBER — no quotes</span>
<span class="kw">let</span> <span class="var">manaCost</span> = <span class="num">42</span>;

<span class="cmt">// ✅ BOOLEAN — true or false</span>
<span class="kw">let</span> <span class="var">isEnchanted</span> = <span class="num">true</span>;`,

    concept3: `<span class="kw">let</span> <span class="var">heroLevel</span> = <span class="num">1</span>;
<span class="var">heroLevel</span> = <span class="num">2</span>;          <span class="cmt">// update (no 'let'!)</span>
<span class="var">heroLevel</span> = <span class="var">heroLevel</span> + <span class="num">1</span>;  <span class="cmt">// grow using itself!</span>
<span class="fn">console</span>.<span class="fn">log</span>(<span class="var">heroLevel</span>); <span class="cmt">// → 3</span>`,
  },

  python: {
    name: "Python",
    concept1: `<span class="var">hero_name</span>  = <span class="str">"Sera"</span>   <span class="cmt"># stores text</span>
<span class="var">hero_level</span> = <span class="num">1</span>        <span class="cmt"># stores a number</span>
<span class="var">is_hero</span>    = <span class="num">True</span>     <span class="cmt"># stores True or False</span>

<span class="fn">print</span>(<span class="var">hero_name</span>)       <span class="cmt"># prints: Sera</span>`,

    concept2: `<span class="cmt"># 🔤 STRING — text in quotes</span>
<span class="var">spell_name</span> = <span class="str">"Fireball"</span>

<span class="cmt"># 🔢 NUMBER — no quotes</span>
<span class="var">mana_cost</span> = <span class="num">42</span>

<span class="cmt"># ✅ BOOLEAN — True or False</span>
<span class="var">is_enchanted</span> = <span class="num">True</span>`,

    concept3: `<span class="var">hero_level</span> = <span class="num">1</span>
<span class="var">hero_level</span> = <span class="num">2</span>             <span class="cmt"># update it</span>
<span class="var">hero_level</span> = <span class="var">hero_level</span> + <span class="num">1</span>  <span class="cmt"># grow using itself!</span>
<span class="fn">print</span>(<span class="var">hero_level</span>)          <span class="cmt"># → 3</span>`,
  },

  java: {
    name: "Java",
    concept1: `<span class="kw">String</span>  <span class="var">heroName</span>  = <span class="str">"Sera"</span>;   <span class="cmt">// stores text</span>
<span class="kw">int</span>     <span class="var">heroLevel</span> = <span class="num">1</span>;        <span class="cmt">// stores a number</span>
<span class="kw">boolean</span> <span class="var">isHero</span>    = <span class="num">true</span>;     <span class="cmt">// stores true or false</span>

<span class="fn">System</span>.<span class="fn">out</span>.<span class="fn">println</span>(<span class="var">heroName</span>); <span class="cmt">// prints: Sera</span>`,

    concept2: `<span class="cmt">// 🔤 STRING — text in quotes</span>
<span class="kw">String</span> <span class="var">spellName</span> = <span class="str">"Fireball"</span>;

<span class="cmt">// 🔢 NUMBER — int or double</span>
<span class="kw">int</span>    <span class="var">manaCost</span> = <span class="num">42</span>;
<span class="kw">double</span> <span class="var">damage</span>   = <span class="num">8.5</span>;

<span class="cmt">// ✅ BOOLEAN — true or false</span>
<span class="kw">boolean</span> <span class="var">isEnchanted</span> = <span class="num">true</span>;`,

    concept3: `<span class="kw">int</span> <span class="var">heroLevel</span> = <span class="num">1</span>;
<span class="var">heroLevel</span> = <span class="num">2</span>;               <span class="cmt">// update it</span>
<span class="var">heroLevel</span> = <span class="var">heroLevel</span> + <span class="num">1</span>;   <span class="cmt">// grow using itself!</span>
<span class="fn">System</span>.<span class="fn">out</span>.<span class="fn">println</span>(<span class="var">heroLevel</span>); <span class="cmt">// → 3</span>`,
  },

  cpp: {
    name: "C++",
    concept1: `<span class="kw">string</span>  <span class="var">heroName</span>  = <span class="str">"Sera"</span>;   <span class="cmt">// stores text</span>
<span class="kw">int</span>     <span class="var">heroLevel</span> = <span class="num">1</span>;        <span class="cmt">// stores a number</span>
<span class="kw">bool</span>    <span class="var">isHero</span>    = <span class="num">true</span>;     <span class="cmt">// stores true or false</span>

<span class="fn">cout</span> << <span class="var">heroName</span>;            <span class="cmt">// prints: Sera</span>`,

    concept2: `<span class="cmt">// 🔤 STRING — text in quotes</span>
<span class="kw">string</span> <span class="var">spellName</span> = <span class="str">"Fireball"</span>;

<span class="cmt">// 🔢 NUMBER — int or float</span>
<span class="kw">int</span>   <span class="var">manaCost</span> = <span class="num">42</span>;
<span class="kw">float</span> <span class="var">damage</span>   = <span class="num">8.5</span>;

<span class="cmt">// ✅ BOOLEAN — true or false</span>
<span class="kw">bool</span> <span class="var">isEnchanted</span> = <span class="num">true</span>;`,

    concept3: `<span class="kw">int</span> <span class="var">heroLevel</span> = <span class="num">1</span>;
<span class="var">heroLevel</span> = <span class="num">2</span>;            <span class="cmt">// update it</span>
<span class="var">heroLevel</span> = <span class="var">heroLevel</span> + <span class="num">1</span>;  <span class="cmt">// grow using itself!</span>
<span class="fn">cout</span> << <span class="var">heroLevel</span>;        <span class="cmt">// → 3</span>`,
  },
};

// Called when player selects a radio button
function setProgLang(pl) {
  progLang = pl;

  // Update the selector title to confirm choice
  const titles = {
    en: {
      javascript: "🟨 Learning: JavaScript Variables",
      python: "🐍 Learning: Python Variables",
      java: "☕ Learning: Java Variables",
      cpp: "⚙️ Learning: C++ Variables",
    },
    ta: {
      javascript: "🟨 கற்கிறோம்: JavaScript மாறிகள்",
      python: "🐍 கற்கிறோம்: Python மாறிகள்",
      java: "☕ கற்கிறோம்: Java மாறிகள்",
      cpp: "⚙️ கற்கிறோம்: C++ மாறிகள்",
    },
  };
  document.getElementById("lang-select-title").textContent = titles[lang][pl];
}

// Override the code block content based on selected language
// Call this inside renderStep() when type === 'concept'
function getCodeHtml(stepIndex) {
  const code = LANG_CODE[progLang];
  // concept steps are at index 1, 4, 7 in the steps array
  if (stepIndex === 1) return code.concept1;
  if (stepIndex === 4) return code.concept2;
  if (stepIndex === 7) return code.concept3;
  return null;
}
