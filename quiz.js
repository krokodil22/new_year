const questions = [
  ['Зачем в Колумбии в новогоднюю ночь выходят на улицу с чемоданом?', ['Чтобы обменяться подарками', 'Чтобы в новом году больше путешествовать', 'Чтобы спрятать угощения', 'Чтобы собрать пожелания соседей'], 1],
  ['Что в Испании стараются съесть под 12 ударов часов в полночь?', ['12 долек мандарина', '12 орехов', '12 шоколадных монет', '12 виноградин'], 3],
  ['Сколько дней будет в феврале 2027 года?', ['28', '29', '30', '31'], 0],
  ['В Японии в новогоднюю ночь в буддийских храмах звонят в колокол. Сколько раз?', ['12', '24', '108', '365'], 2],
  ['Как в Дании можно буквально «впрыгнуть» в Новый год?', ['Перепрыгнуть через порог', 'Спрыгнуть со стула', 'Прыгнуть в сугроб', 'Перепрыгнуть через лужу'], 1],
  ['Когда в России встречали Новый год прямо перед тем, как Пётр I перенёс его на 1 января?', ['1 июня', '1 декабря', '1 апреля', '1 сентября'], 3],
  ['Где из этих мест 2027 год наступит раньше всего?', ['На острове Киритимати', 'На Камчатке', 'В Японии', 'На Гавайях'], 0],
  ['Что в Шотландии должен принести после полуночи первый гость, чтобы в доме весь год было тепло?', ['Свечу', 'Шерстяные носки', 'Кусочек угля', 'Горсть сосновых шишек'], 2],
  ['Что смогут увидеть жители некоторых районов Египта днём 2 августа 2027 года?', ['Полное лунное затмение', 'Полное солнечное затмение', 'Полярное сияние', 'Два солнца на небе'], 1],
  ['Какое животное сменит Лошадь в китайском календаре в феврале 2027 года?', ['Дракон', 'Кролик', 'Обезьяна', 'Коза'], 3],
];

const queue = [...questions];
let selectedAnswer = null;
let saving = false;

export async function drawDiploma(name) {
  const background = new Image();
  background.src = new URL('./assets/diploma.webp', import.meta.url);
  await background.decode();
  const canvas = document.createElement('canvas');
  canvas.width = background.naturalWidth;
  canvas.height = background.naturalHeight;
  const context = canvas.getContext('2d');
  context.drawImage(background, 0, 0);
  context.scale(canvas.width / 1500, canvas.height / 1000);
  context.textAlign = 'center';
  context.fillStyle = '#855822';
  context.font = 'bold 88px Georgia, serif';
  context.fillText('ДИПЛОМ', 750, 328, 820);
  context.fillStyle = '#163f33';
  context.font = 'bold 46px Georgia, serif';
  context.fillText('Официальный помощник Деда Мороза', 750, 426, 1010);
  for (let size = 84; size >= 30; size -= 2) {
    context.font = 'bold ' + size + 'px Georgia, serif';
    if (context.measureText(name).width <= 1000) break;
  }
  context.fillText(name, 750, 558, 1000);
  context.strokeStyle = '#b68943';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(435, 595);
  context.lineTo(1065, 595);
  context.stroke();
  context.font = '40px Georgia, serif';
  context.fillText('профессионально разбирается', 750, 670, 1000);
  context.fillText('в празднике Нового года', 750, 726, 1000);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Diploma export failed')), 'image/png');
  });
}

export function renderQuiz(container, onSave) {
  if (!queue.length) {
    container.innerHTML = `
      <h3>Квиз пройден!</h3>
      <form class="quiz-name">
        <label for="diploma-name">Впиши своё имя для диплома</label>
        <input id="diploma-name" type="text" autocomplete="name" maxlength="80" required>
        <button class="button primary" type="submit">Сохранить имя и получить диплом</button>
        <p class="quiz-message" role="status"></p>
      </form>`;
    const form = container.querySelector('form');
    const field = form.querySelector('input');
    const button = form.querySelector('button');
    const feedback = form.querySelector('[role="status"]');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saving) return;
      const name = field.value.trim().replace(/\s+/g, ' ');
      if (!name) {
        feedback.textContent = 'Впиши своё имя.';
        field.focus();
        return;
      }
      saving = true;
      field.disabled = button.disabled = true;
      feedback.textContent = 'Готовим диплом…';
      try {
        if (!await onSave(name)) feedback.textContent = 'Сохранение доступно после открытия задания.';
      } catch {
        feedback.textContent = 'Не удалось сохранить диплом. Попробуй ещё раз.';
      } finally {
        saving = false;
        field.disabled = button.disabled = false;
      }
    });
    return;
  }

  const [question, answers, correctAnswer] = queue[0];
  container.innerHTML = `
    <p class="quiz-progress"></p>
    <h3 class="quiz-question" tabindex="-1"></h3>
    <div class="quiz-answers"></div>
    <p class="quiz-message" role="status"></p>
    <button class="button primary quiz-next" type="button" hidden>Дальше</button>`;
  container.querySelector('.quiz-progress').textContent = 'Верных ответов: ' + (questions.length - queue.length) + ' из ' + questions.length;
  container.querySelector('h3').textContent = question;
  const feedback = container.querySelector('[role="status"]');
  const next = container.querySelector('.quiz-next');
  const options = container.querySelector('.quiz-answers');
  const buttons = answers.map((answer, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiz-answer';
    button.textContent = 'АБВГ'[index] + '. ' + answer;
    button.addEventListener('click', () => {
      selectedAnswer = index;
      showFeedback();
      next.focus();
    });
    options.append(button);
    return button;
  });

  function showFeedback() {
    if (selectedAnswer === null) return;
    const correct = selectedAnswer === correctAnswer;
    buttons.forEach((button) => { button.disabled = true; });
    buttons[selectedAnswer].classList.add(correct ? 'answer-correct' : 'answer-incorrect');
    feedback.textContent = correct ? 'Правильно!' : 'Неправильно. Этот вопрос встретится ещё раз.';
    next.hidden = false;
  }

  next.addEventListener('click', () => {
    const answered = queue.shift();
    if (selectedAnswer !== correctAnswer) queue.push(answered);
    selectedAnswer = null;
    renderQuiz(container, onSave);
    container.querySelector('.quiz-question, input')?.focus();
  });
  showFeedback();
}
