import './assets/vendor/pdf-lib.min.js';

const { PDFDocument } = globalThis.PDFLib;
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const SCALE = 2;
const MARGIN = 44;
const MAX_LINE_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const LINE_HEIGHT = 19;
const BODY_START = 134;
const LINES_PER_PAGE = Math.floor((PAGE_HEIGHT - MARGIN - BODY_START) / LINE_HEIGHT);

function pageCanvas(title, subtitle) {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_WIDTH * SCALE;
  canvas.height = PAGE_HEIGHT * SCALE;
  const context = canvas.getContext('2d');
  context.scale(SCALE, SCALE);
  context.fillStyle = '#fffdf7';
  context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
  context.fillStyle = '#123c32';
  context.font = 'bold 24px sans-serif';
  context.fillText(title, MARGIN, 66, MAX_LINE_WIDTH);
  context.font = '13px sans-serif';
  context.fillText(subtitle, MARGIN, 92, MAX_LINE_WIDTH);
  return { canvas, context };
}

async function addCanvas(pdf, canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const image = await pdf.embedPng(await blob.arrayBuffer());
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawImage(image, { x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT });
}

async function addImage(pdf, work, source = work.file) {
  const { canvas, context } = pageCanvas('Задание ' + work.id, work.file.name);
  const bitmap = await createImageBitmap(source);
  try {
    const scale = Math.min(MAX_LINE_WIDTH / bitmap.width, (PAGE_HEIGHT - BODY_START - MARGIN) / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    context.drawImage(bitmap, (PAGE_WIDTH - width) / 2, BODY_START, width, height);
  } finally {
    bitmap.close();
  }
  await addCanvas(pdf, canvas);
}

function* wrapText(context, text) {
  for (const paragraph of text.replaceAll('\t', '    ').split(/\r\n|\n|\r/)) {
    let line = '';
    for (const token of paragraph.match(/\S+|\s+/gu) ?? []) {
      if (context.measureText(line + token).width <= MAX_LINE_WIDTH) {
        line += token;
        continue;
      }
      if (line) yield line.trimEnd();
      line = token.trimStart();
      if (context.measureText(line).width > MAX_LINE_WIDTH) {
        const word = line;
        line = '';
        for (const character of word) {
          if (context.measureText(line + character).width > MAX_LINE_WIDTH) {
            yield line;
            line = '';
          }
          line += character;
        }
      }
    }
    yield line;
  }
}

async function addText(pdf, work) {
  const createPage = () => {
    const page = pageCanvas('Задание ' + work.id, work.file.name);
    page.context.font = '13px sans-serif';
    return page;
  };
  let page = createPage();
  let row = 0;
  for (const line of wrapText(page.context, await work.file.text())) {
    if (row === LINES_PER_PAGE) {
      await addCanvas(pdf, page.canvas);
      page = createPage();
      row = 0;
    }
    page.context.fillText(line, MARGIN, BODY_START + row * LINE_HEIGHT);
    row++;
  }
  await addCanvas(pdf, page.canvas);
}

async function addAttachmentPage(pdf, work, message) {
  const { canvas, context } = pageCanvas('Задание ' + work.id, work.file.name);
  context.fillText(message, MARGIN, BODY_START, MAX_LINE_WIDTH);
  context.fillText('Оригинал доступен во вложениях PDF.', MARGIN, BODY_START + LINE_HEIGHT);
  await addCanvas(pdf, canvas);
}

async function addDiplomaPage(pdf, bytes) {
  const image = await pdf.embedPng(bytes);
  const page = pdf.addPage([PAGE_HEIGHT, PAGE_WIDTH]);
  const scale = Math.min(PAGE_HEIGHT / image.width, PAGE_WIDTH / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, { x: (PAGE_HEIGHT - width) / 2, y: (PAGE_WIDTH - height) / 2, width, height });
}

export async function makeDiplomaPdf(file) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Диплом помощника Деда Мороза');
  await addDiplomaPage(pdf, await file.arrayBuffer());
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}

export async function makeCollection(works) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Новогодний сборник работ');
  const cover = pageCanvas('Новогодний сборник работ', 'Адвент-календарь · 2026–2027');
  const sorted = [...works].sort((first, second) => first.id - second.id);
  sorted.forEach((work, index) => {
    cover.context.fillText('Задание ' + work.id + '  ·  ' + work.file.name, MARGIN, BODY_START + index * 27, MAX_LINE_WIDTH);
  });
  await addCanvas(pdf, cover.canvas);

  for (const work of sorted) {
    const bytes = new Uint8Array(await work.file.arrayBuffer());
    await pdf.attach(bytes, work.id + " - " + work.file.name, {
      mimeType: work.file.type || 'application/octet-stream',
      description: 'Задание ' + work.id,
    });

    if (work.diplomaName) {
      await addDiplomaPage(pdf, bytes);
      continue;
    }
    switch (work.extension) {
      case 'png':
      case 'gif':
      case 'jpg':
      case 'jpeg':
      case 'webp':
        await addImage(pdf, work);
        break;
      case 'txt':
        await addText(pdf, work);
        break;
      case 'json':
        if (work.modelImage) await addImage(pdf, work, work.modelImage);
        else await addAttachmentPage(pdf, work, 'Для этой 3D-модели не сохранён ракурс.');
        break;
      case 'pdf': {
        let pages;
        try {
          const source = await PDFDocument.load(bytes);
          pages = await pdf.copyPages(source, source.getPageIndices());
        } catch {
          pages = [];
        }
        await addAttachmentPage(pdf, work, pages.length ? 'Страницы работы идут далее.' : 'Страницы этого PDF не удалось прочитать.');
        pages.forEach((page) => pdf.addPage(page));
        break;
      }
      default:
        await addAttachmentPage(pdf, work, 'Презентация приложена в исходном формате.');
    }
  }
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
