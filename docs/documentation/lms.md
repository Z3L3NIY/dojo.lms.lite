# LMS Lite: поведінка і API

## Основні правила

Усі публічні курси безкоштовні. Студент реєструється і сам записується на курс;
адміністратор може додати зареєстрованого студента за email або відкликати
доступ. Оскільки каталог відкритий, відкликаний студент може записатися знову;
це не бан. Старий прогрес при відкликанні зберігається.

Чернетки курсів/розділів приховані від студентів. Адміністратор може відкрити
чернетку розділу для попереднього перегляду. Публічний `/courses/:id` показує
тільки published course; його програма не містить приватний текст уроків.
Вміст розділу й файли потребують enrollment або admin role.

Завершення курсу = кожен **опублікований** розділ прочитано + всі його вправи
виконано + усі задані ДЗ мають ACCEPTED. Порожній курс має 0%, не 100%.
Відсоток на `/dashboard` = завершені / опубліковані розділи, округлено до цілого;
доки курс не завершено, він не перевищує 99% (199 із 200 — 99%). Позначка
«Завершено» з’являється лише при 100%, інакше (і для порожнього курсу) — «У процесі».
Новий опублікований розділ/вправа змінює знаменник прогресу. Редагування вправи
скидає результати цієї вправи. Невдала спроба після успіху не скасовує успіх.

QUIZ має 2–8 варіантів і одну правильну відповідь; grading на сервері.
Правильний answer не надходить у студентський player JSON/RSC.
CODE: функція `solve(...input)` повертає JSON-сумісний результат, який
порівнюється з expected; порядок ключів об’єкта не має значення. До 30 тестів,
код до 20 000 символів, timeout 5 секунд. Код виконується в Worker усередині
sandboxed iframe з opaque origin та CSP без мережі, не на Node-сервері.
Результат CODE підтверджує браузер; це навчальний прогрес, а не захищена
атестація — навмисний клієнт може підробити passed. У client не використовуються
Secure Context API, тож виконання працює на звичайному HTTP-домені.

ДЗ: PENDING → REVISION (обов’язковий коментар) → повторна подача PENDING →
ACCEPTED. Прийняте ДЗ не можна переписати студентом. Адміністратор може повернути
його на доопрацювання. У відповідях немає автоматичного GitHub/LLM/SMTP ефекту.

Відео: для прямого mp4/webm/ogg URL — native player, для інших URL — посилання
в новій вкладці. YouTube/Vimeo API, приватний video hosting та embed SDK не потрібні.
Markdown не виконує raw HTML. Вкладення 1 байт–5 MiB: PDF/TXT/MD/CSV/JSON/PNG/JPG/ZIP,
у SQLite BLOB; скачування як octet-stream attachment з nosniff і перевіркою доступу.

Для авторів курсу є окрема [інструкція зі створення quiz і JavaScript-задач із JSON-прикладами](exercises.md).

### Фільтри каталогу

Сторінка `GET /courses` приймає необов’язкові параметри `q` (пошук у назві або
описі) і `category` (точна назва категорії). Разом вони звужують список.
Відсутній або порожній параметр не фільтрує.

Якщо параметр повторюється, діє лише його перше значення, навіть порожнє. Форма
фільтрів використовує те саме значення.

| Запит | HTTP-код | Результат |
| --- | --- | --- |
| `/courses?category=a&category=b` | `200` | Як `/courses?category=a` |
| `/courses?q=a&q=b` | `200` | Як `/courses?q=a` |
| `/courses?category=&category=b` | `200` | Як `/courses`: усі категорії |

Якщо жоден курс не відповідає фільтрам, сторінка повертає `200` і показує текст
`Курсів не знайдено. Спробуйте інший запит.` `GET /api/courses` підтримує лише
`q`; для повторного `q` також діє перше значення.

## HTTP API

JSON mutations мають `Content-Type: application/json` та `Origin: <APP_URL>`.
Сесія — cookie `dojo_session`; роль/ідентифікатор беруться тільки із сесії.
Неавторизований запит — 401; недостатні права — 403; невидимий/відсутній
ресурс — 404; invalid input — 400; duplicate registration/accepted resubmit —
409; body >128 KiB — 413; auth throttle — 429. Відповіді API: private, no-store.

| Метод | URL | Поведінка |
| --- | --- | --- |
| POST | `/api/auth/sign-up` | `{name,email,password}`, автоматичний вхід |
| POST | `/api/auth/sign-in` | `{email,password}` |
| POST | `/api/auth/sign-out` | Відкликати сесію |
| DELETE | `/api/users/:userId` | [Видалення користувача](#видалення-користувача) адміністратором |
| GET | `/api/health` | `{status:"ok"}` — процес відповідає |
| GET | `/api/courses?q=…` | Публічні курси |
| GET | `/api/courses/:courseId` | Опис і назви published розділів |
| POST/PATCH/DELETE | `/api/courses[/:courseId]` | Admin CRUD |
| GET | `/api/admin/courses[/:courseId]` | Admin reads |
| POST | `/api/courses/:courseId/enroll` | Самостійний запис |
| POST/DELETE | `/api/courses/:courseId/students` | Admin grant/revoke `{email}` |
| POST/PATCH/DELETE | `/api/courses/:courseId/chapters[/:chapterId]` | Admin chapter CRUD |
| GET | `/api/courses/:courseId/chapters/:chapterId` | Дозволений player, без quiz answer |
| GET | `/api/admin/courses/:courseId/chapters/:chapterId` | Admin chapter + exercise answers |
| POST | `/api/courses/:courseId/chapters/reorder` | `{ids:[…]}` — усі chapter IDs без повторів |
| POST/PATCH/DELETE | `/api/courses/:courseId/chapters/:chapterId/exercises[/:exerciseId]` | Admin exercise CRUD |
| POST | `…/chapters/:chapterId/exercises/reorder` | `{ids:[…]}` — усі exercise IDs |
| POST | `…/chapters/:chapterId/exercises/:exerciseId/attempt` | Quiz `{answer:0}` або code `{code,passed}` |
| POST | `…/chapters/:chapterId/progress` | `{done:true}` — прочитаний конспект |
| POST | `…/chapters/:chapterId/homework` | `{content:"…"}` |
| PATCH | `/api/courses/:courseId/reviews/:submissionId` | `{status:"ACCEPTED"|"REVISION",feedback}` |
| POST | `/api/courses/:courseId/attachments` | [Завантаження файлу](#завантаження-файлу) адміністратором: multipart, поле `file` |
| GET/DELETE | `/api/courses/:courseId/attachments/:fileId` | Authorized download / [видалення файлу](#видалення-файлу) адміністратором |

Course fields: `title`, `description`, `category`, `published` (boolean).
Chapter: `title`, `notes`, `video_url`, `homework`, `published`.
Exercise: `title`, `kind: QUIZ|CODE`, `prompt`, `options:string[]`, `answer:number`
(index від 0), `starter:string`, `tests:[{input:unknown[],expected:unknown}]`.
PATCH у lite — збереження повної форми: пропущені необов’язкові поля отримують
defaults, тому надсилайте всі поля, які потрібно зберегти.
Default для `starter` — порожній рядок `""`. Редактор наявної вправи показує
збережений `starter`, навіть порожній; приклад коду є лише у формі
**Нова вправа**. Збереження без змін не додає стартового коду.

### Порожнє домашнє завдання

`homework` розділу — Markdown до 10 000 символів, default — порожній рядок `""`.
`""` означає, що розділ не має ДЗ.

| Значення `homework` у POST/PATCH розділу | HTTP-код | Результат |
| --- | --- | --- |
| Порожнє або лише пробіли, табуляції чи переноси рядка | `201` (POST) / `200` (PATCH) | Зберігається `""`. Тіло відповіді — `{"id":"…"}`. |
| Будь-який інший текст | `201` (POST) / `200` (PATCH) | Зберігається без змін, разом із пробілами на початку й у кінці. Тіло відповіді — `{"id":"…"}`. |
| Понад 10 000 символів, навіть якщо це лише пробіли | `400` | Нічого не зберігається. Тіло відповіді — `{"error":"Too big: expected string to have <=10000 characters"}`. |

У розділі без ДЗ студент не бачить вкладки «ДЗ», а для завершення розділу ДЗ не
потрібне. `POST …/chapters/:chapterId/homework` для такого розділу повертає `400`
і `{"error":"Для цього розділу немає ДЗ"}`.

Значення лише з пробілів, збережені до появи цього правила, автоматично не
змінюються: вони вважаються заданим ДЗ, доки адміністратор не збереже розділ знову.

### Завантаження файлу

`POST /api/courses/:courseId/attachments` приймає `multipart/form-data` з файлом у полі `file`. Потрібні сесія адміністратора та заголовок `Origin`. Права перевіряються до читання тіла запиту.

| HTTP-код | Коли | Тіло відповіді |
| --- | --- | --- |
| `201` | Файл збережено. | `{"id":"…"}` |
| `400` | Тіло не є коректною формою (JSON чи інший `Content-Type`, пошкоджений multipart, порожнє тіло) або у формі немає файлу в полі `file`. | `{"error":"Оберіть файл"}` |
| `400` | Файл порожній або більший за 5 MiB. | `{"error":"Файл має бути від 1 байта до 5 MB"}` |
| `400` | Недозволене розширення файлу. | `{"error":"Дозволено PDF, TXT, MD, CSV, JSON, PNG, JPG, ZIP"}` |
| `401` | Сесія відсутня або недійсна. | `{"error":"Увійдіть до облікового запису"}` |
| `403` | Користувач не має ролі адміністратора. | `{"error":"Потрібні права адміністратора"}` |
| `403` | Заголовок `Origin` відсутній або не збігається з джерелом застосунку. | `{"error":"Неприпустиме джерело запиту"}` |
| `404` | Курсу немає, а файл у запиті є. | `{"error":"Курс не знайдено"}` |
| `413` | Усе тіло запиту більше за 5 MiB + 8 KiB. | `{"error":"Завеликий запит"}` |

### Видалення файлу

`DELETE /api/courses/:courseId/attachments/:fileId` остаточно видаляє файл курсу. Потрібні сесія адміністратора та заголовок `Origin`. Тіло запиту не потрібне.

| HTTP-код | Коли | Тіло відповіді |
| --- | --- | --- |
| `200` | Файл видалено. | `{"ok":true}` |
| `401` | Сесія відсутня або недійсна. | `{"error":"Увійдіть до облікового запису"}` |
| `403` | Користувач не має ролі адміністратора. | `{"error":"Потрібні права адміністратора"}` |
| `403` | Заголовок `Origin` відсутній або не збігається з джерелом застосунку. | `{"error":"Неприпустиме джерело запиту"}` |
| `404` | Курсу немає. | `{"error":"Курс не знайдено"}` |
| `404` | Файлу з таким ID у цьому курсі немає: ID невідомий, файл уже видалено або він належить іншому курсу (тоді файл залишається). | `{"error":"Файл не знайдено"}` |

### Видалення користувача

`DELETE /api/users/:userId` остаточно видаляє акаунт за його ідентифікатором разом з усіма сесіями, записами на курси, прогресом, спробами виконання вправ і зданими домашніми завданнями.

Надішліть запит без тіла. У прикладі `APP_URL` — адреса LMS зі схемою та портом (наприклад, `http://localhost:3000`), `USER_ID` — ID користувача для видалення, а `admin.cookies` — файл cookie, збережений через `curl -c admin.cookies` під час входу адміністратора.

```sh
curl -i -X DELETE "$APP_URL/api/users/$USER_ID" \
  -H "Origin: $APP_URL" \
  -b admin.cookies
```

| HTTP-код | Результат |
| --- | --- |
| `200` | Акаунт видалено. Тіло відповіді — `{"ok":true}`. |
| `401` | Сесія відсутня або недійсна. |
| `403` | Користувач не має ролі адміністратора, або заголовок `Origin` відсутній чи не збігається з джерелом застосунку. |
| `404` | Акаунт із таким ID відсутній, зокрема й після успішного видалення. |
| `409` | Адміністратор намагається видалити власний акаунт. |

## Дані та перевірки

SQLite schema: `src/platform/db/server.ts`, foreign keys/cascades увімкнено,
короткі багатокрокові writes — BEGIN IMMEDIATE. Записи перетворюються на plain
objects перед React props; нативний SQLite повертає null-prototype records.
Схема має version 1. Import production MariaDB dump не підтримується.

Перевірки: rules/crypto/http unit; `tests/integration.test.ts` із реальною
тимчасовою SQLite; `tests/e2e/lms.spec.ts` і `tests/api/security.spec.ts`;
`http-resource-smoke.mjs` перевіряє зібраний standalone, HTTP insecure origin,
відсутність сторонніх запитів, RSS та online backup. Докладні фактичні
результати — [verification baseline](../testing/modular-refactoring-baseline.md).
