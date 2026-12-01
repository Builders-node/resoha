/*
 * Каталог «пам'ятає», де ви були: відкрили оголошення і повернулись «Назад» —
 * карта стоїть там само (центр і зум), список прокручений туди ж, фільтри й
 * режим «Карта / Список» на телефоні — ті самі. Як на Airbnb.
 *
 * Знімок живе в sessionStorage (лише ця вкладка) і відновлюється тільки при
 * поверненні в історії (кнопка «Назад» / «Вперед» або перезавантаження), а не
 * коли людина свідомо заходить у каталог заново з меню.
 */

/** Положення камери карти */
export type MapCam = { lng: number; lat: number; zoom: number };

/** Знімок старший за годину — уже не «щойно звідси пішли» */
const TTL = 60 * 60 * 1000;
/** Скільки після popstate чекаємо, поки змонтується сторінка, на яку повернулись */
const POP_WINDOW = 5_000;
const PREFIX = 'resoha:view:';

let poppedAt = 0;
let firstMount = true;
if (typeof window !== 'undefined') {
  // capture: роутер Next перемальовує сторінку прямо у своєму обробнику popstate,
  // тож звичайний слухач спрацював би вже після монтування каталогу
  window.addEventListener('popstate', () => { poppedAt = Date.now(); }, { capture: true });
}

/** Чи прийшли ми на сторінку кнопкою «Назад» / «Вперед» або перезавантаженням */
function cameBack(): boolean {
  const first = firstMount;
  firstMount = false;
  // монтуємось синхронно всередині обробки popstate — це й є «Назад»
  const inPop = typeof window !== 'undefined' && window.event?.type === 'popstate';
  if (inPop || Date.now() - poppedAt < POP_WINDOW) {
    poppedAt = 0;
    return true;
  }
  // повне завантаження документа: дивимось, як браузер сюди потрапив (лише для першого монтування)
  if (!first) return false;
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === 'back_forward' || nav?.type === 'reload';
  } catch {
    return false;
  }
}

/** Знімок для цієї сторінки, якщо на неї повернулись в історії; інакше null */
export function restoreView<T>(key: string): T | null {
  if (!cameBack()) return null;
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { at, data } = JSON.parse(raw) as { at: number; data: T };
    return Date.now() - at < TTL ? data : null;
  } catch {
    return null; /* приватне вікно або зіпсований запис */
  }
}

export function saveView<T>(key: string, data: T) {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data }));
  } catch { /* приватне вікно або переповнене сховище — просто не памʼятаємо */ }
}
