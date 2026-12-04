import { calendar, defaultFormats, moscowOpening } from './schedule.js';
import { listWorks, saveWork } from './storage.js';

const windows = document.querySelector('#windows');
const dialog = document.querySelector('#window-dialog');
const heading = document.querySelector('#window-title');
const dateLine = document.querySelector('#window-date');
const content = document.querySelector('#window-content');
const status = document.querySelector('#window-status');
const devStatus = document.querySelector('#dev-status');
const download = document.querySelector('#download-collection');
const collectionStatus = document.querySelector('#collection-status');
const collectionHint = document.querySelector('#collection-hint');
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' });
const fullDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Moscow' });
const works = new Map();
const selectedThemes = new Map();
let developerDate = null;
let activeEntry = null;
let viewVersion = 0;
let openingTimer;
let exporting = false;
let previewUrl;

const now = () => developerDate === 'all' ? Infinity : developerDate ?? Date.now();
const isOpen = (entry) => now() >= moscowOpening(entry.date);
const tileLabel = (entry) => 'Задание ' + entry.id;
const imageFormats = ['png', 'gif', 'jpg', 'jpeg', 'webp'];
const cardSignatures = {
  png: [[137, 80, 78, 71, 13, 10, 26, 10]],
  gif: ['GIF87a', 'GIF89a'].map((signature) => [...signature].map((character) => character.charCodeAt(0))),
};

async function validateImage(file, extension) {
  const signatures = cardSignatures[extension];
  if (signatures) {
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (!signatures.some((signature) => signature.every((byte, index) => header[index] === byte))) {
      throw new Error('Invalid image signature');
    }
  }
  const image = await createImageBitmap(file);
  image.close();
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function externalLink(url, text) {
  const link = element('a', '', text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

const tiles = calendar.map((entry) => {
  const tile = element('button', 'tile');
  tile.type = 'button';
  tile.style.setProperty('--tile', entry.color);
  tile.setAttribute('aria-haspopup', 'dialog');
  const date = element('time', 'tile-date');
  date.dateTime = entry.date + 'T10:00:00+03:00';
  const [day, month] = dateFormat.format(moscowOpening(entry.date)).split(' ');
  date.append(element('strong', '', day), element('small', '', month));
  const icon = element('span', 'tile-icon', entry.icon);
  icon.setAttribute('aria-hidden', 'true');
  const state = element('span', 'tile-state');
  tile.append(element('span', 'tile-label', tileLabel(entry)), date, icon, state);
  tile.addEventListener('click', () => {
    activeEntry = entry;
    renderDialog(entry);
    dialog.showModal();
  });
  windows.append(tile);
  return { entry, tile, state };
});

function refreshCalendar() {
  for (const { entry, tile, state } of tiles) {
    const open = isOpen(entry);
    const completed = open && works.has(entry.id);
    tile.classList.toggle('tile-completed', completed);
    if (!open) {
      const lock = element('span', 'state-icon');
      lock.setAttribute('aria-hidden', 'true');
      state.replaceChildren(lock, 'Скоро откроется');
    } else {
      state.textContent = completed ? '✓ Выполнено' : 'Открыть →';
    }
  }
  const collectionOpen = isOpen(calendar[0]);
  download.disabled = !collectionOpen || exporting;
  collectionHint.hidden = collectionOpen;
  if (!collectionOpen) collectionStatus.textContent = '';
  clearTimeout(openingTimer);
  const next = calendar.find((entry) => !isOpen(entry));
  if (developerDate === null && next) {
    openingTimer = setTimeout(refreshTime, Math.min(2147483647, Math.max(0, moscowOpening(next.date) - Date.now())));
  }
}

function refreshTime() {
  refreshCalendar();
  if (dialog.open && activeEntry && dialog.dataset.open !== String(isOpen(activeEntry))) {
    renderDialog(activeEntry);
  }
}

function renderDialog(entry) {
  const version = ++viewVersion;
  const open = isOpen(entry);
  dialog.dataset.open = String(open);
  dateLine.textContent = fullDate.format(moscowOpening(entry.date)) + ' МСК';
  heading.textContent = tileLabel(entry);
  clearWorkPreview();
  content.replaceChildren();
  status.textContent = '';

  if (!open) {
    const message = element('p', '', 'Это окошко откроется в указанное время.');
    message.append(element('br'), 'Загляни сюда позже!');
    content.append(message);
  } else {
    renderTask(entry, version);
  }
}

function clearWorkPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
}

function showWorkPreview(work) {
  const preview = content.querySelector('.work-preview');
  clearWorkPreview();
  const { file, extension } = work;
  const size = file.size < 1024
    ? file.size + ' Б'
    : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })
      .format(file.size < 1024 ** 2 ? file.size / 1024 : file.size / 1024 ** 2)
      + (file.size < 1024 ** 2 ? ' КБ' : ' МБ');
  preview.replaceChildren(
    element('h3', '', 'Загруженная работа'),
    element('p', 'work-name', file.name),
    element('p', 'file-hint', extension.toUpperCase() + ' · ' + size),
  );
  preview.hidden = false;

  const previewFile = extension === 'pdf' ? file.slice(0, file.size, 'application/pdf') : file;
  previewUrl = URL.createObjectURL(previewFile);
  const original = element('a', 'work-original', 'Скачать исходный файл');
  original.href = previewUrl;
  original.download = file.name;
  preview.append(original);

  if (imageFormats.includes(extension)) {
    const image = element('img', 'work-media');
    image.alt = 'Превью загруженной работы';
    image.src = previewUrl;
    preview.insertBefore(image, original);
  } else if (extension === 'txt') {
    const text = element('pre', 'work-text', 'Загружаем превью…');
    preview.insertBefore(text, original);
    const excerpt = file.slice(0, 4096);
    excerpt.text().then((value) => {
      text.textContent = value + (excerpt.size < file.size ? '\n…' : '');
    }).catch(() => {
      text.textContent = 'Не удалось показать текст файла.';
    });
  } else if (extension === 'pdf' && navigator.pdfViewerEnabled) {
    const pdf = element('object', 'work-media work-pdf');
    pdf.type = 'application/pdf';
    pdf.data = previewUrl;
    pdf.setAttribute('aria-label', 'Превью PDF');
    preview.insertBefore(pdf, original);
  }
}

function renderTask(entry, version) {
  if (entry.minPoemLines) {
    renderPoemTask(entry, version);
    return;
  }
  if (entry.title) content.append(element('p', '', entry.title));
  else content.append(element('p', '', 'Условие задания появится позже.'));
  if (entry.themes?.length) {
    const storageKey = 'tetrika-new-year-2026:theme:' + entry.id;
    let selection = selectedThemes.get(entry.id);
    if (!selection) {
      try {
        selection = localStorage.getItem(storageKey);
      } catch {
        // Theme selection remains available when browser storage is disabled.
      }
    }
    const chooseTheme = element('button', 'button theme-button', 'получить тему');
    chooseTheme.type = 'button';
    const theme = element('p', 'task-theme', selection);
    theme.setAttribute('role', 'status');
    chooseTheme.addEventListener('click', () => {
      const options = entry.themes.length > 1
        ? entry.themes.filter((option) => option !== selection)
        : entry.themes;
      selection = options[Math.floor(Math.random() * options.length)];
      selectedThemes.set(entry.id, selection);
      theme.textContent = selection;
      try {
        localStorage.setItem(storageKey, selection);
      } catch {
        status.textContent = 'Браузер не сохранил тему. После перезагрузки она пропадёт.';
      }
    });
    content.append(chooseTheme, theme);
  }
  if (entry.exampleImage) {
    const example = element('img', 'task-example');
    example.src = entry.exampleImage;
    example.alt = 'Пример новогодней открытки';
    content.append(example);
  }
  if (entry.link) {
    if (entry.linkPrompt) content.append(element('p', 'task-link-prompt', entry.linkPrompt));
    const link = externalLink(entry.link, entry.linkLabel);
    link.classList.add('button', 'primary', 'task-link');
    content.append(link);
  }

  const formats = entry.formats ?? defaultFormats;
  const upload = element('div', 'upload');
  const label = element('label', '', 'Загрузи свою работу');
  label.htmlFor = 'work-file';
  const input = element('input');
  input.id = 'work-file';
  input.type = 'file';
  input.accept = formats.map((format) => '.' + format).join(',');
  input.setAttribute('aria-describedby', 'file-hint');
  const hint = element('p', 'file-hint', formats.map((format) => format.toUpperCase()).join(', ') + ' · до 25 МБ. Новый файл заменит предыдущий.');
  hint.id = 'file-hint';
  upload.append(label, input, hint);
  const preview = element('section', 'work-preview');
  preview.hidden = true;
  content.append(upload, preview);
  if (works.has(entry.id)) {
    const work = works.get(entry.id);
    showWorkPreview(work);
    status.textContent = 'Сохранено: ' + work.file.name;
  }

  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file || !isOpen(entry)) return;
    input.value = '';
    const extension = file.name.split('.').pop().toLowerCase();
    if (!file.name.includes('.') || !formats.includes(extension) || file.size === 0 || file.size > 25 * 1024 * 1024) {
      status.textContent = 'Выбери непустой файл в одном из указанных форматов размером до 25 МБ.';
      return;
    }

    input.disabled = true;
    status.textContent = 'Сохраняем работу…';
    try {
      if (imageFormats.includes(extension)) {
        await validateImage(file, extension);
      }
      if (!isOpen(entry)) return;
      const work = { id: entry.id, file, extension };
      await saveWork(work);
      works.set(entry.id, work);
      refreshCalendar();
      if (dialog.open && activeEntry === entry && isOpen(entry)) showWorkPreview(work);
      if (version === viewVersion) status.textContent = 'Сохранено: ' + file.name;
    } catch {
      if (version === viewVersion) status.textContent = 'Не удалось сохранить файл. Проверь, открывается ли он и есть ли свободное место в браузере.';
    } finally {
      input.disabled = false;
    }
  });
}

function renderPoemTask(entry, version) {
  const instruction = element('p', '', 'Придумай стихотворение про Новый год или найди его в книге или интернете. Впиши в поле ниже ');
  instruction.append(element('strong', '', 'не меньше четырёх строк'), '.');
  instruction.id = 'poem-instruction';

  const form = element('form', 'upload poem-form');
  const label = element('label', '', 'Стихотворение');
  label.htmlFor = 'poem-text';
  const field = element('textarea');
  field.id = 'poem-text';
  field.rows = 6;
  field.setAttribute('aria-describedby', instruction.id);
  const save = element('button', 'button primary', 'Сохранить стихотворение');
  save.type = 'submit';
  field.disabled = save.disabled = true;
  form.append(label, field, save);
  content.append(instruction, form);

  loadedWorks.then(async () => {
    const work = works.get(entry.id);
    if (work?.extension === 'txt') {
      try {
        field.value = await work.file.text();
      } catch {
        if (version === viewVersion) status.textContent = 'Не удалось прочитать сохранённое стихотворение.';
      }
    }
    field.disabled = save.disabled = false;
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled || !isOpen(entry)) return;
    const poem = field.value.trim();
    const lines = poem.split('\n').filter((line) => line.trim());
    if (lines.length < entry.minPoemLines) {
      status.textContent = 'Впиши не меньше четырёх непустых строк.';
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }

    field.removeAttribute('aria-invalid');
    field.disabled = save.disabled = true;
    status.textContent = 'Сохраняем стихотворение…';
    const file = new File([poem], 'Новогоднее стихотворение.txt', { type: 'text/plain;charset=utf-8' });
    try {
      const work = { id: entry.id, file, extension: 'txt' };
      await saveWork(work);
      works.set(entry.id, work);
      refreshCalendar();
      if (version === viewVersion) status.textContent = 'Стихотворение сохранено.';
    } catch {
      if (version === viewVersion) status.textContent = 'Не удалось сохранить стихотворение. Попробуй ещё раз.';
    } finally {
      field.disabled = save.disabled = false;
    }
  });
}

download.addEventListener('click', async () => {
  if (!isOpen(calendar[0]) || exporting) return;
  exporting = true;
  download.disabled = true;
  collectionStatus.textContent = 'Собираем PDF…';
  try {
    const saved = await listWorks();
    if (!saved.length) {
      if (isOpen(calendar[0])) collectionStatus.textContent = 'Сначала загрузи хотя бы одну работу.';
      return;
    }
    const { makeCollection } = await import('./pdf.js');
    const pdf = await makeCollection(saved);
    if (!isOpen(calendar[0])) return;
    const url = URL.createObjectURL(pdf);
    const link = element('a');
    link.href = url;
    link.download = 'Сборник работ.pdf';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    collectionStatus.textContent = 'Сборник готов.';
  } catch {
    if (isOpen(calendar[0])) collectionStatus.textContent = 'Не удалось собрать PDF. Попробуй ещё раз.';
  } finally {
    exporting = false;
    download.disabled = !isOpen(calendar[0]);
  }
});

window.adventDev = Object.freeze({
  openAll() {
    developerDate = 'all';
    devStatus.hidden = false;
    devStatus.textContent = 'Режим разработчика · все окошки открыты';
    refreshTime();
  },
  setDate(isoDate) {
    if (typeof isoDate !== 'string' || !/T.*(Z|[+-]\d{2}:\d{2})$/.test(isoDate) || !Number.isFinite(Date.parse(isoDate))) {
      throw new TypeError('Укажи дату ISO с часовым поясом, например 2026-12-29T10:00:00+03:00');
    }
    developerDate = Date.parse(isoDate);
    devStatus.hidden = false;
    devStatus.textContent = 'Режим разработчика · ' + fullDate.format(developerDate) + ' МСК';
    refreshTime();
  },
  reset() {
    developerDate = null;
    devStatus.hidden = true;
    refreshTime();
  },
});

dialog.addEventListener('close', () => {
  clearWorkPreview();
  activeEntry = null;
  viewVersion++;
});
window.addEventListener('focus', refreshTime);
document.addEventListener('visibilitychange', refreshTime);
refreshCalendar();
const loadedWorks = listWorks().then((saved) => {
  for (const work of saved) {
    if (!works.has(work.id)) works.set(work.id, work);
  }
  refreshCalendar();
  if (dialog.open && works.has(activeEntry?.id) && isOpen(activeEntry) && !activeEntry.minPoemLines) {
    const work = works.get(activeEntry.id);
    showWorkPreview(work);
    if (!status.textContent) status.textContent = 'Сохранено: ' + work.file.name;
  }
}).catch(() => {
  document.querySelector('.storage-note').textContent = 'Хранилище браузера недоступно. Проверь настройки хранения данных сайта.';
});
