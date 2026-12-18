'use strict';

// Single source for published works, prices, print geometry and order text.
(() => {
  // Public route numbers stay fixed when the exhibition changes.
  const works = [
    { number: 1, id: 'rescuer-03', title: 'Спасатель 03', location: 'Барселона', width: 4000, height: 2666,
      source: 'assets/спасатель_03.jpg', inspectionSource: 'photo-1.jpg',
      alt: 'Спасатель в жёлтой рубашке у вышки 03; в окне отражаются пляж и Барселона',
      description: 'Спасатель у пляжа Барселоны. В окне за его спиной отражаются море, отдыхающие и город. Жёлтая рубашка и красный номер 03 связывают две части кадра.' },
    { number: 4, id: 'kosmaj', title: 'Космай', location: 'Сербия', width: 2898, height: 3864,
      source: 'assets/пост 1.jpg', inspectionSource: 'photo-4.jpg',
      alt: 'Бетонные лучи монумента Космай в зимнем тумане, снег и голые деревья',
      description: 'Зимний Космай: бетонные лучи монумента уходят в туман, вокруг – снег и голые деревья. Почти весь кадр держится на оттенках серого.' },
    { number: 5, "id": "norilsk-snow", "title": "Розовый снег", "location": "Норильск", "width": 3200, "height": 2400, "source": "assets/web/norilsk-snow-3200.jpg", "alt": "Силуэт человека под трубами, розовый снег и освещённые заводские трубы", "description": "Силуэт человека под трубами, розовый снег и освещённые заводские трубы."},
    { number: 6, "id": "norilsk-pipes", "title": "Теплотрассы", "location": "Норильск", "width": 3200, "height": 2133, "source": "assets/web/norilsk-pipes-3200.jpg", "alt": "Заснеженные теплотрассы, пар и огни промышленного Норильска", "description": "Заснеженные теплотрассы, пар и огни промышленного Норильска."},
    { number: 7, "id": "norilsk-night", "title": "Ночной завод", "location": "Норильск", "width": 3200, "height": 2133, "source": "assets/web/norilsk-night-3200.jpg", "alt": "Освещённые трубы завода над тёмным зданием в клубах пара", "description": "Освещённые трубы завода над тёмным зданием в клубах пара."},
    { number: 8, "id": "norilsk-water", "title": "Отражения", "location": "Норильск", "width": 3200, "height": 2400, "source": "assets/web/norilsk-water-3200.jpg", "alt": "Красно-синий фасад и заводские трубы отражаются в ночной воде", "description": "Красно-синий фасад и заводские трубы отражаются в ночной воде."},
    { number: 9, id: 'under-the-towers', title: 'Под башнями', location: 'Москва', width: 3200, height: 2133,
      source: 'assets/web/under-the-towers-3200.jpg',
      alt: 'Поезд на освещённом мосту на фоне башен Москва-Сити',
      description: 'Фары поезда освещают рельсы, жёлтый свет ложится на опоры моста, за ними светятся окна небоскрёбов.' },
    { number: 10, "id": "snow-fence", "title": "Сквозь сетку", "location": "", "width": 3456, "height": 2592, "source": "assets/web/snow-fence-3200.jpg", "alt": "Фигуры на снегу за разорванной сеткой", "description": "Фигуры на снегу за разорванной сеткой."},
    { number: 11, "id": "shadows", "title": "Тени", "location": "", "width": 4022, "height": 3028, "source": "assets/web/shadows-3200.jpg", inspectionSource: "assets/web/shadows-3200.jpg?v=4022", "alt": "Человек сидит у оранжевой стены, по которой движутся тени прохожих", "description": "Человек сидит у оранжевой стены, по которой движутся тени прохожих."},
    { number: 12, "id": "sculpture", "title": "В сумерках", "location": "", "width": 3087, "height": 4116, "source": "assets/web/sculpture-3200.jpg", "alt": "Скульптура головы на заснеженном берегу в синих сумерках", "description": "Скульптура головы на заснеженном берегу в синих сумерках."},
    { number: 13, id: 'in-pursuit', title: 'Вдогонку', location: '', width: 4608, height: 3456,
      source: 'assets/web/in-pursuit-3200.jpg',
      alt: 'Девочка в белом бежит за тёмной фигурой, скрывающейся за бетонной колонной с граффити',
      description: 'Тёплый свет ложится на бетонные колонны. Девочка в белом бежит за фигурой в чёрном.' }
  ];
  const sizes = { small: { short: 40, long: 60, price: 5900 }, large: { short: 60, long: 90, price: 9900 } };
  function dimensions(work, key) {
    const size = sizes[key];
    if (!size) throw new Error('Unknown print size');
    const portrait = work.height > work.width;
    const sheetWidth = portrait ? size.short : size.long;
    const sheetHeight = portrait ? size.long : size.short;
    const scale = Math.min(sheetWidth / work.width, sheetHeight / work.height);
    const imageWidth = work.width * scale;
    const imageHeight = work.height * scale;
    const horizontalMargin = Math.max(0, (sheetWidth - imageWidth) / 2);
    const verticalMargin = Math.max(0, (sheetHeight - imageHeight) / 2);
    return { sheetWidth, sheetHeight, imageWidth, imageHeight, margin: Math.max(horizontalMargin, verticalMargin), marginAxis: horizontalMargin > verticalMargin ? 'слева и справа' : 'сверху и снизу' };
  }
  const formatNumber = (value) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);
  const formatDimensions = (width, height) => `${formatNumber(width)} × ${formatNumber(height)}`;
  const formatPrice = (value) => `${new Intl.NumberFormat('ru-RU').format(value)} ₽`;
  function orderText(work, key, url) {
    const d = dimensions(work, key);
    const fields = d.margin > 0.1 ? `Белые поля ${d.marginAxis}, примерно по ${formatNumber(d.margin)} см.` : 'Изображение практически на весь лист.';
    return `Здравствуйте, Игорь! Хочу обсудить заказ фотографии «${work.title}»${work.location ? ` (${work.location})` : ""}.\nЛист: ${formatDimensions(d.sheetWidth, d.sheetHeight)} см.\nИзображение: ≈ ${formatDimensions(d.imageWidth, d.imageHeight)} см. ${fields}\nFujicolor Crystal Archive DPII Silk, без рамы и паспарту.\nЦена: ${formatPrice(sizes[key].price)}. Упаковка включена, доставка отдельно.\nПодскажите итоговую стоимость, срок и условия заказа.\n${url}`;
  }
  const catalog = { works, sizes, dimensions, formatNumber, formatDimensions, formatPrice, orderText };
  if (typeof module !== 'undefined' && module.exports) module.exports = catalog;
  else globalThis.PrintCatalog = catalog;
})();
