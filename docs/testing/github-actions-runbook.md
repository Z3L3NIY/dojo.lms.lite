# Як налаштувати GitHub Actions у Dojo LMS Lite

Цей runbook веде від копії LMS на GitHub до першого перевіреного деморелізу. Ви зберете один workflow **CI and Linux release**, побачите результат у pull request (PR), перевірите блокування злиття, а після злиття запустите Playwright на Linux-архіві й пройдете ручне схвалення.

**Якщо файли вже є**, пройдіть кроки 1–3, звірте конфігурацію з кроками 4–16 і [перейдіть до першого PR](#first-pr). **Якщо додаєте CI до копії LMS**, вставляйте блоки YAML за порядком. Потрібен вихідний код цього проєкту разом із [package.json](../../package.json), lockfile, скриптами та тестами. В іншому застосунку команди й пороги доведеться підібрати окремо.

[Схема Excalidraw](#excalidraw) · [Підготовка](#setup) · [Блоки YAML](#ci) · [Граф завдань](#graph) · [Реліз і Playwright](#release) · [Перший PR](#first-pr) · [Захист main](#protection) · [Перше злиття](#first-merge) · [Діагностика](#troubleshooting)

<a name="excalidraw"></a>

## Як зібрати схему в Excalidraw

[Завантажте редаговану схему `check.excalidraw`](workflow/check.excalidraw). Якщо GitHub відкрив JSON, скористайтеся **Download raw file**. Відкрийте завантажений файл через **Open** в [Excalidraw](https://excalidraw.com/). На одному полотні розміщено три кадри згори вниз. Підписи, фігури та зв’язки можна редагувати окремо.

| Кадр                              | На яке питання відповідає                             | Як побудувати з нуля                                                                                                      |
| --------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [01 · Будова YAML](#ci)           | Що входить до одного workflow?                        | Намалюйте загальну рамку. Відступ у YAML підказує, який елемент має бути всередині якого.                                 |
| [02 · Залежності завдань](#graph) | Що має завершитися перед стартом наступного завдання? | Перетворіть ID завдань на прямокутники. Від кожного ID у `needs` проведіть суцільну стрілку до завдання, де його згадано. |
| [03 · Дані релізу](#data-flow)    | Як Playwright та демодеплой отримують ту саму збірку? | Залиште тільки виробника й споживачів даних. Синім пунктиром покажіть рух файла, зеленими крапками — контрольну суму.     |

Спробуйте прочитати три кадри на прикладі одного завдання. У YAML `browser` лежить у `jobs`. На графі до нього веде лише одна залежність від `demo_test_deploy`. На схемі даних він отримує **два входи** — файл зі сховища артефактів і контрольну суму через `outputs`.

## Як ухвалюються рішення в цьому workflow

Quality gate — перевірка з умовою проходження. Наприклад, якщо всі модульні тести пройшли, але покриття гілок нижче за 89%, завдання `tests` і підсумкова перевірка `Quality gates` завершаться помилкою. [На графі завдань](#graph) видно, куди передається цей результат.

| Рішення                        | Що має відбутися                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Чи пройшов CI?                 | `build` і всі п’ять наступних jobs повернули `success`. Підсумок видно в **Quality gates**.                                                                       |
| Чи заблокує GitHub злиття?     | Для `main` діє правило, що вимагає **Quality gates**. Сам файл YAML цього правила не створює.                                                                     |
| Чи з’явиться архів?            | Після успішного CI на `push` у `main` GitHub API підтвердив злитий PR з відповідним SHA.                                                                          |
| Чи можна розпочати демодеплой? | Після успішного `demo_test_deploy` рев’юер схвалює `demo-release`. Playwright стартує паралельно. Його збій робить workflow невдалим, але не забороняє схвалення. |

**Межа демо.** Реально виконуються збірка, аналіз, тести, передавання й перевірка архіву. Усі кроки з `[DEMO]`, що зображають запуск застосунку на стенді, перезапуск або HTTP-відповідь сервера, лише пишуть повідомлення в журнал. [Деплой на VPS](../deploy.md) виконується окремо.

### Які перевірки входять у Quality gates

| Job у YAML      | Умова проходження                                                                   | Як налаштувати           |
| --------------- | ----------------------------------------------------------------------------------- | ------------------------ |
| `build`         | Next.js збирається разом із ресурсами для standalone-сервера                        | [Крок 4](#ci)            |
| `tests`         | Модульні та інтеграційні тести проходять, покрито ≥98% рядків і ≥89% гілок правил   | [Крок 5](#tests)         |
| `static_checks` | Oxlint, TypeScript, Prettier, межі модулів та відповідальність за тести без помилок | [Крок 6](#static-checks) |
| `dependencies`  | npm завершив аудит без знахідок рівня high або critical                             | [Крок 7](#dependencies)  |
| `secrets`       | Gitleaks перевірив історію Git і не знайшов секретів поза відомим винятком          | [Крок 8](#secrets)       |
| `sast`          | Обидва сканування Semgrep завершилися без знахідок і помилок                        | [Крок 9](#sast)          |

[Крок 10](#aggregate) зводить ці результати в один статус. Dependabot пропонує оновлення окремо. Playwright та ручне схвалення належать до етапу після злиття.

<a name="setup"></a>

## 1. Підготуйте репозиторій і робочу гілку

1. Для навчання створіть власну копію через **Fork → Create fork** або відкрийте репозиторій команди з правами на зміни. Виберіть репозиторій, де будете відкривати PR, змінювати правила й перевіряти реліз. Базова гілка в цьому прикладі — `main`.
2. Встановіть Git, Node.js **22.x від 22.17.0**, npm і [GitHub CLI](https://github.com/cli/cli#installation). Команди нижче розраховані на Bash або Zsh. У Windows підійде WSL. Файли редагуйте у звичайному редакторі.
3. Укажіть свій `OWNER/REPO`, наприклад `my-login/dojo.lms.lite`. Перевірте, під яким обліковим записом працює CLI. Якщо вхід потрібен, виконайте `gh auth login --hostname github.com --web` і повторіть перевірку.

```bash
REPO="OWNER/REPO"
git --version
node --version
npm --version
gh --version
gh api user --jq .login
gh repo view "$REPO" --json nameWithOwner,defaultBranchRef,viewerPermission
```

4. Для нової копії виконайте дві команди нижче. Якщо вже маєте локальний репозиторій, відкрийте його корінь. Переконайтеся, що `origin` вказує на вибраний репозиторій. У форку надалі явно вказуйте `-R "$REPO"`, щоб спрямувати PR у свою копію.

```bash
git clone "https://github.com/$REPO.git" dojo-ci
cd dojo-ci
```

5. Переконайтеся, що робоча копія чиста, і створіть гілку від актуального `main`. Виконуйте наступні команди з кореня проєкту в тому самому терміналі.

```bash
git status --short --branch
git fetch origin main
git switch --no-track -c ci/quality-gates origin/main
npm pkg get name
npm ci --no-audit
```

**Перевірка.** Очікуйте `"dojo.lms.lite"` і успішне встановлення залежностей за `package-lock.json`. Для цього сценарію не потрібні `npm run dev`, `npm run db:seed`, `.env` чи окремий сервер БД. Тести самі створюють тимчасові SQLite. Залиште `data/dojo.sqlite` поза тестами.

## 2. Дозвольте запуск GitHub Actions

1. У цільовому репозиторії відкрийте **Settings → Actions → General → Actions permissions**. Переконайтеся, що політика [дозволяє потрібні actions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository). Тут використовуються `actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-artifact@v4` та `actions/download-artifact@v4`. Збережіть дозволені командою зміни через **Save**.
2. Відкрийте **Actions**. У новому форку ознайомтеся з workflow і ввімкніть їх, якщо GitHub показує такий запит. Якщо **CI and Linux release** вимкнено окремо, відкрийте його й оберіть **Enable workflow**.
3. Якщо `check.yml` уже на GitHub, перевірте його стан. Для нового файлу поверніться до цієї команди після публікації.

```bash
gh api "repos/$REPO/actions/workflows/check.yml" --jq '{name, path, state}'
```

**Перевірка.** Очікуйте `state: active`. Для Ubuntu runner потрібен доступ до npm, контейнерних реєстрів, Semgrep Registry та завантажень Playwright. GitHub надає `github.token` для кожного job. Персональний токен, ключі VPS і секрети середовища в YAML додавати не потрібно.

## 3. Створіть середовище для схвалення до першого злиття

Цей крок виконує власник або адміністратор репозиторію. Перевірте [доступність Required reviewers](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) для вашого тарифу й видимості репозиторію. Якщо опції немає, можна пройти весь CI. Реліз зупиниться на перевірці середовища у кроці 12.

1. У **Settings → Environments** відкрийте `demo-release`. Якщо його немає, натисніть **New environment**, введіть `demo-release` і натисніть **Configure environment**.
2. Увімкніть **Required reviewers**, додайте щонайменше одну людину або команду й натисніть **Save protection rules**. Для продовження достатньо одного схвалення.
3. Якщо ввімкнено **Prevent self-review**, запуск має схвалити інший рев’юер. Для одноосібної демонстрації у власній копії можна залишити цю опцію вимкненою. Якщо навіть адміністратор має чекати на рішення, вимкніть **Allow administrators to bypass configured protection rules**. Збережіть правила. Якщо є обмеження гілок, перевірте, що вони дозволяють `main`.
4. Зчитайте збережене правило тим самим способом, яким його перевірятиме CI.

```bash
gh api "repos/$REPO/environments/demo-release" \
  --jq '.protection_rules[]? | select(.type == "required_reviewers") | .reviewers | length'
```

**Перевірка.** Результат — число від 1. Порожня відповідь або 0 означає, що потрібного списку немає. За 403/404 спершу перевірте власника, репозиторій, доступ і назву середовища.

<a name="ci"></a>

## 4. Складіть workflow з окремих блоків YAML

Виконайте `mkdir -p .github/workflows` і відкрийте [`.github/workflows/check.yml`](../../.github/workflows/check.yml). Шість ключів верхнього рівня описують **один workflow**. Лише всередині `jobs` з’являться завдання, які виконує GitHub. Порядок ключів у файлі зручний для читання. Порядок роботи визначають події, залежності, умови й послідовність кроків.

![Кадр 01. Назва, події та спільні налаштування оточують jobs. Усередині build послідовно виконуються чотири кроки.](workflow/structure.webp)

**Як складати файл.** Копіюйте блоки з позначкою **check.yml** із кроків 4–16 в один файл, зберігаючи відступи. Між ключами верхнього рівня й між завданнями залишайте порожній рядок. Частини одного завдання вставляйте впритул. Три блоки з підписом **Окремий файл** зберігайте за вказаними шляхами. Якщо конфігурація вже є, просто звірте її.

### 4.1. `name` — як знайти workflow

**check.yml · назва**

```yaml
name: CI and Linux release
```

GitHub показує цю назву на вкладці **Actions**. Усі запуски з різними комітами, подіями та результатами можна знайти під одним заголовком. Усередині завдання теж є `name`. Наприклад, **Quality gates** — назва конкретної перевірки, яку згодом вимагатиме правило для `main`.

**На схемі** напишіть `CI and Linux release` у верхньому лівому куті загальної рамки. До назви не ведуть стрілки.

### 4.2. `on` — що створює запуск

**check.yml · події**

```yaml
on:
  pull_request:
  merge_group:
  push:
    branches: [main]
  workflow_dispatch:
```

Достатньо однієї відповідної події. Наприклад, PR відкрили, додали в нього коміт і злили в `main`. Для цих дій GitHub може створити три запуски того самого workflow. У кожного буде свій стан перевірок.

| Подія               | Коли спрацьовує в цьому файлі                          | Куди може дійти запуск                          |
| ------------------- | ------------------------------------------------------ | ----------------------------------------------- |
| `pull_request`      | Відкрили, повторно відкрили PR або оновили його гілку  | До `quality_gates`                              |
| `merge_group`       | Черга злиття просить перевірити групу змін             | До `quality_gates`                              |
| `push`              | Оновили `main`. Ключ `branches` вкладено саме в `push` | До перевірки злиття, а за збігу SHA — до релізу |
| `workflow_dispatch` | Людина запускає workflow через Actions або CLI         | До `quality_gates`                              |

**На схемі** розмістіть чотири альтернативні входи зліва в блоці `on`. Від групи проведіть одну стрілку «старт» до `jobs`. Не з’єднуйте події між собою. Злиття створює новий запуск через `push`.

### 4.3. `permissions` — що може токен завдання

**check.yml · права за замовчуванням**

```yaml
permissions:
  contents: read
```

`contents: read` дає вбудованому `GITHUB_TOKEN` доступ на читання вмісту репозиторію. Цього вистачає, наприклад, для `checkout`. Якщо завдання задає свій список `permissions`, GitHub вимикає невказані в ньому дозволи. Саме тому в `release_build` явно повторено `contents: read`.

| Де діє                                                       | Навіщо                                                                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `build`, `tests` та інші завдання без власного `permissions` | Використовують загальний дозвіл для читання коду                            |
| `merged_pr`                                                  | `pull-requests: read` дозволяє знайти злитий PR за комітом                  |
| `release_build`                                              | `contents: read` для коду й `actions: read` для перевірки правил середовища |
| `quality_gates` та чотири завдання з `[DEMO]` у назві        | `permissions: {}` вимикає дозволи токена для цих завдань                    |

**На схемі** розмістіть базові права в пунктирній рамці «Спільні правила запуску». Якщо деталізуєте окреме завдання, позначте його власні права в куті прямокутника.

### 4.4. `concurrency` — які запуски можуть заважати один одному

**check.yml · керування одночасними запусками**

```yaml
concurrency:
  # A release awaiting approval must not block CI for the next merge.
  group: quality-${{ github.event_name }}-${{ github.event_name == 'push' && github.run_id || github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

`group` формує ключ, за яким GitHub об’єднує запуски. У виразі `github.event_name` — тип події, `github.ref` — Git-посилання, `github.run_id` — унікальний номер запуску. `cancel-in-progress` визначає, чи скасовувати поточний запуск у тій самій групі.

- **Два коміти одного PR.** Тип події й `ref` однакові. Новіший запуск скасовує попередній, якщо той ще працює.
- **Два злиття в main.** Для `push` ключ містить `run_id`. Різні групи дозволяють наступному CI працювати, поки попередній демореліз чекає на рішення.
- **Ручний запуск або черга.** Ключ використовує тип події та `ref`. Умова скасування активного запуску повертає `false`.

Наприклад, два оновлення PR №42 отримають одну групу `quality-pull_request-refs/pull/42/merge`. Два push із номерами запусків 101 і 102 отримають різні групи `quality-push-101` та `quality-push-102`.

**На схемі** поставте `concurrency` біля рамки всього запуску. Для прикладу намалюйте дві копії рамки одного PR і перекресліть старішу. Паралельність завдань **усередині** однієї рамки визначається через `needs`.

### 4.5. `env` — які значення бачать команди

**check.yml · змінні середовища**

```yaml
env:
  NEXT_TELEMETRY_DISABLED: "1"
```

Значення `"1"` вимикає телеметрію Next.js під час запуску команд. Область дії залежить від відступу. Якщо змінна з тим самим іменем задана кілька разів, для конкретного кроку переважає найближче визначення.

| Рівень   | Приклад у файлі                                | Хто отримує значення       |
| -------- | ---------------------------------------------- | -------------------------- |
| Workflow | `NEXT_TELEMETRY_DISABLED`                      | Кроки всіх завдань         |
| Job      | `jobs.sast.env.SEMGREP_IMAGE`                  | Кроки сканування Semgrep   |
| Step     | `PLAYWRIGHT_HTML_OUTPUT_DIR` у `Browser smoke` | Лише цей запуск Playwright |

**На схемі** пишіть змінні всередині тієї рамки, у якій вони діють. `environment: demo-release` у кроці 16 має інше призначення. Воно підключає правила схвалення GitHub перед стартом завдання.

### 4.6. `jobs` — де описані завдання

**check.yml · контейнер для всіх 14 завдань**

```yaml
jobs:
```

Після `jobs:` починається набір іменованих завдань. Кожен ключ з відступом **два пробіли** під `jobs:` — ідентифікатор завдання. Наприклад, `build`, `tests` та `browser` перебувають на одному рівні вкладеності, хоча стартують у різний час. Вставте наступний блок одразу під `jobs:`.

**На схемі** намалюйте спільну рамку `jobs`. На першому кадрі розкриємо в ній `build`. На другому кадрі той самий `build` стане одним із 14 прямокутників.

### 4.7. `jobs.build` — де і скільки часу виконується збірка

**check.yml · параметри першого завдання**

<!-- prettier-ignore -->
```yaml
  build:
    name: Build
    runs-on: ubuntu-latest
    timeout-minutes: 15
```

- `build` — ID, на який посилаються інші завдання через `needs: build`. Поле `name: Build` визначає видимий підпис в Actions.
- `runs-on` вибирає runner, тобто машину, на якій виконуватимуться кроки. Тут GitHub виділяє окрему машину з Ubuntu.
- `timeout-minutes: 15` обмежує тривалість усього завдання. Після вичерпання ліміту GitHub зупинить його.
- У `build` немає `needs`. Це єдине завдання, готове стартувати одразу після створення запуску.

**На схемі** намалюйте прямокутник `build` з підписом `ubuntu-latest · 15 хв`. Машина і ліміт часу — властивості цього прямокутника.

### 4.8. `steps`, `uses` і `with` — як підготувати машину

**check.yml · перші два кроки build**

<!-- prettier-ignore -->
```yaml
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
```

`steps` — впорядкований список. Кожен дефіс на рівні кроку починає новий елемент. Кроки одного завдання працюють на тій самій машині й бачать створені раніше файли.

1. `uses` викликає готову action. `actions/checkout@v4` отримує код. Через `with` передаються параметри саме цієї action. `persist-credentials: false` вимикає збереження облікових даних у Git після checkout.
2. `actions/setup-node@v4` готує Node.js 22. Параметр `cache: npm` дозволяє повторно використати кеш завантажень npm. Залежності проєкту ще треба встановити.

**На схемі** всередині `build` поставте два менші прямокутники `checkout → setup-node`. Параметри `with` можна дописати під назвою відповідної action.

### 4.9. `run` — як виконати власні команди

**check.yml · завершення build**

<!-- prettier-ignore -->
```yaml
      - run: npm ci --no-audit
      - run: npm run build
```

Крок `run` виконує команду в оболонці runner. Спочатку `npm ci --no-audit` встановлює залежності з lockfile. Аудит винесено в `dependencies`. Потім `npm run build` збирає застосунок. За стандартною поведінкою, якщо встановлення поверне помилку, крок збірки буде пропущено.

У наступних завданнях трапиться `shell: bash`, що явно обирає оболонку. Запис `run: |` об’єднує кілька рядків скрипту в **один крок**. Це важливо, коли попередній рядок задає змінну для наступного.

**На схемі** продовжте ланцюжок до `checkout → setup-node → npm ci → npm run build`. Тут стрілки означають порядок елементів списку `steps`. На рівні завдань для порядку використовуємо `needs`.

**Контрольна точка.** У вас уже є повний workflow з одним завданням. Звірте відступи з [описом синтаксису GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax).

```text
jobs:                              рівень workflow
  build:                           ID завдання
    steps:                         список кроків завдання
      - uses: actions/checkout@v4   перший крок
        with:                      параметри action
          persist-credentials: false
```

**Перевірте локально.** [Конфігурація Next.js](../../next.config.ts) вмикає `output: "standalone"`. Команда `build` виконує `next build --webpack`, потім [скрипт підготовки](../../scripts/prepare-standalone.mjs) додає статичні файли.

```bash
npm run build
test -s .next/standalone/server.js &&
  test -d .next/standalone/.next/static &&
  test -d .next/standalone/public && echo "Standalone OK"
```

Очікуйте `Standalone OK`. Наступні п’ять jobs мають `needs: build`. Вони чекають на успіх збірки й потім можуть працювати паралельно. Кожен отримує окрему машину, тому повторюються checkout та підготовка інструментів. `needs` не копіює файли між машинами.

<a name="tests"></a>

## 5. Об’єднайте модульні тести, покриття й інтеграцію з SQLite

1. Виконайте `npm run test:unit`. Node запускає `src/modules/*/*.test.ts` і `src/platform/*.test.ts` через `tsx` з умовою `react-server`. Наприклад, [тести accounts](../../src/modules/accounts/rules.test.ts) перевіряють, що студент не має прав адміністратора.
2. Виконайте `npm run coverage:unit`. Скрипт обгортає **ту саму** команду в `c8`. Тому в CI достатньо одного запуску через coverage. Опція `--all` враховує навіть файли, яких тести не імпортували. Вимірюються лише `src/modules/*/rules.ts`.
3. Перевірте рядок `All files` і виконайте `test -s coverage/lcov.info && echo "LCOV OK"`. Пороги для сукупного покриття — **98% рядків і 89% гілок**. Недосягнення будь-якого порога завершує команду помилкою навіть за успішних тестів.
4. Виконайте `npm run test:integration`. [Основний сценарій](../../tests/integration.test.ts) та [перевірки навчання](../../tests/integration/learning.test.ts) працюють із тимчасовими файлами через `DATABASE_PATH`. Наприклад, після двох записів студента на один курс перевіряється, що в списку залишився один запис. HTTP-тести підключимо у кроці 14.

### 5.1. `needs` — від якого завдання залежить старт

**check.yml · початок tests**

<!-- prettier-ignore -->
```yaml
  tests:
    name: Unit coverage and integration
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
```

Почніть на тому самому рівні відступу, що й `build`. Рядок `needs: build` означає, що `tests` чекає на завершення `build`. За замовчуванням потрібен успіх попередника. Наступний блок підготує нову машину для тестів.

**На схемі** проведіть стрілку `build → tests`. Саме `needs` визначає її напрямок, навіть якщо переставити блоки у файлі.

### 5.2. `id` — як звернутися до конкретного кроку

**check.yml · підготовка та встановлення**

<!-- prettier-ignore -->
```yaml
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
      - id: install
        run: npm ci --no-audit
```

Останній елемент має `id: install`. У наступних кроках цього завдання GitHub може звернутися до результату встановлення через `steps.install.outcome`. Поле `name` допомагає знайти крок у журналі, `id` дає змогу послатися на нього у виразі.

### 5.3. `if` — за якої умови виконувати крок

**check.yml · покриття та інтеграція**

<!-- prettier-ignore -->
```yaml
      - name: Run unit tests and enforce coverage
        run: npm run coverage:unit
      - name: Run SQLite integration tests
        if: ${{ !cancelled() && steps.install.outcome == 'success' }}
        run: npm run test:integration
```

GitHub обчислює умову між `${{` і `}}` перед початком кроку. Тут обидві частини мають бути істинними. Запуск ще не скасовано, а встановлення завершилося успішно. Тому після невдалого coverage інтеграція все ще може виконатися. На рівні цілого завдання `if` працює аналогічно. Приклад є у `merged_pr` на кроці 11.

**На схемі** підпишіть умову біля входу в інтеграційний крок усередині `tests`. Для докладного розбору покажіть дві гілки відповіді на запитання «Встановлено залежності та немає скасування?». За «так» запустіть інтеграцію, за «ні» пропустіть її.

### 5.4. `uses` і `with` — куди потрапляє результат

**check.yml · завершення tests**

<!-- prettier-ignore -->
```yaml
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: unit-coverage
          path: coverage/lcov.info
          if-no-files-found: ignore
          retention-days: 7
```

**На схемі** додайте збоку від `tests` файл `unit-coverage`. Це артефакт для перегляду результатів. `if` допускає завантаження після помилки, якщо запуск не скасовано. Звіт LCOV зберігається 7 днів, відсутність файла ігнорується. Завантаження звіту не змінить попередню помилку на успіх.

**Орієнтир для першого запуску.** На ревізії `8add71b` проходять 68 модульних і 21 інтеграційний тест. Покриття рядків становить 99,19%, гілок — 89,61%. Кількість тестів може змінюватися. Ці значення допоможуть помітити, якщо частина тестів не потрапила до запуску.

<a name="static-checks"></a>

## 6. Додайте перевірки коду та відповідальності за тести

**check.yml · `static_checks`**

<!-- prettier-ignore -->
```yaml
  static_checks:
    name: Lint, types and boundaries
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
      - run: npm ci --no-audit
      - run: npm run lint
      - run: npm run format:check
      - run: npm run check:boundaries
      - run: npm run check:test-ownership
```

**Перевірте локально в тому самому порядку.** Перший ненульовий код виходу в цих кроках зупинить job.

| Команда                        | Що перевіряє                                                                                                | Де шукати причину збою                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                 | Oxlint вимагає нуль попереджень, потім `tsc --noEmit` перевіряє типи.                                       | [Правила Oxlint](../../.oxlintrc.json) і [tsconfig.json](../../tsconfig.json). Окремо запустіть `npm run typecheck`.        |
| `npm run format:check`         | Prettier перевіряє `.github/**/*.yml`, `tests/e2e/accessibility.spec.ts` і `docs/testing/quality-gates.md`. | Виправте названий файл і повторіть команду. CI лише читає файли.                                                            |
| `npm run check:boundaries`     | Залежності між модулями, серверним і клієнтським кодом.                                                     | Перевірте [публічні точки входу](../architecture/module-boundaries-and-ownership.md) `server`, `client`, `types` і `rules`. |
| `npm run check:test-ownership` | Кожен `*.spec.ts` у `tests/api` та `tests/e2e` має непорожній список власників.                             | Звірте шлях і відповідальні модулі у [test-ownership.json](../../scripts/test-ownership.json).                              |

<a name="dependencies"></a>

## 7. Налаштуйте аудит залежностей та оновлення

**check.yml · `dependencies`**

<!-- prettier-ignore -->
```yaml
  dependencies:
    name: Dependency audit
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - run: npm audit --audit-level=high
```

Виконайте `npm audit --audit-level=high` у корені з `package-lock.json`. Аудит працює з деревом залежностей із lockfile. Окремий `npm ci` в цьому job відсутній. Знахідки `high` та `critical` блокують CI. Звіт із самими `moderate` може завершитися з кодом 0. Помилка мережі, авторизації або реєстру також зупинить job, бо сканування не завершилося.

**Окремий файл [`.github/dependabot.yml`](../../.github/dependabot.yml)**

```yaml
version: 2
multi-ecosystem-groups:
  all-dependencies:
    schedule:
      interval: weekly

updates:
  - package-ecosystem: npm
    directory: /
    patterns: ["*"]
    multi-ecosystem-group: all-dependencies
  - package-ecosystem: github-actions
    directory: /
    patterns: ["*"]
    multi-ecosystem-group: all-dependencies
```

1. Збережіть файл у `.github/` поруч із каталогом `workflows/`. Розклад `weekly` і спільна група `all-dependencies` охоплюють npm і GitHub Actions у корені.
2. У форку [окремо ввімкніть оновлення](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-version-updates#enabling-version-updates-on-forks) через **Settings → Advanced Security → Dependabot version updates → Enable**.
3. Після потрапляння конфігурації в основну гілку перевірте **Insights → Dependency graph → Dependabot → [Recent update jobs](https://docs.github.com/en/code-security/how-tos/view-and-interpret-data/view-dependabot-logs)**. Dependabot пропонує зміни через PR за розкладом. Рішення щодо поточного коміту приймає `npm audit`.

<a name="secrets"></a>

## 8. Перевірте історію Git на секрети

**check.yml · `secrets`**

<!-- prettier-ignore -->
```yaml
  secrets:
    name: Git history secret scan
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
          persist-credentials: false
      - name: Scan commits with Gitleaks
        env:
          BASE_SHA: ${{ github.event.pull_request.base.sha || github.event.merge_group.base_sha || github.event.before }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha || github.event.merge_group.head_sha || github.sha }}
        shell: bash
        run: |
          git rev-parse --verify "$HEAD_SHA^{commit}" >/dev/null
          range=$HEAD_SHA
          if [[ -n "$BASE_SHA" && "$BASE_SHA" != 0000000000000000000000000000000000000000 ]]; then
            git merge-base "$BASE_SHA" "$HEAD_SHA" >/dev/null
            range="$BASE_SHA..$HEAD_SHA"
          fi

          report_dir=$(mktemp -d "$RUNNER_TEMP/gitleaks.XXXXXX")
          trap 'rm -rf "$report_dir"' EXIT
          printf '[extend]\nuseDefault = true\n' > "$report_dir/config.toml"
          # One historic synthetic password used only with an isolated SQLite test database.
          printf '%s\n' '7ba87203cbb02a96391439942545379dcb790689:tests/integration/learning.test.ts:generic-api-key:52' > "$report_dir/ignore"
          scan_status=0
          docker run --rm --network none --user "$(id -u):$(id -g)" \
            -v "$PWD:/repo:ro" -w /repo \
            -v "$report_dir:/scan" \
            -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=/repo \
            ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f \
            git --config /scan/config.toml --ignore-gitleaks-allow --gitleaks-ignore-path /scan/ignore \
            --redact=100 --log-opts="--diff-merges=first-parent $range" \
            --report-format json --report-path /scan/results.json . || scan_status=$?
          if [[ -s "$report_dir/results.json" ]]; then
            jq -r '.[] | [.RuleID, .File, .StartLine, .Commit] | @tsv' "$report_dir/results.json"
          fi
          exit "$scan_status"
```

1. `fetch-depth: 0` завантажує історію для порівняння комітів. У PR беруться `base.sha` і `head.sha`, у черзі — `base_sha` та `head_sha`, для push — `before` та `github.sha`.
2. `git rev-parse` перевіряє існування кінцевого коміту. Для ненульової бази `git merge-base` підтверджує спільного предка. Діапазон `BASE_SHA..HEAD_SHA` охоплює також проміжні коміти. Ручний запуск або відсутня чи нульова база означає перевірку всієї історії, досяжної з `HEAD_SHA`.
3. Gitleaks запускається з образу, зафіксованого за SHA-256. Репозиторій змонтований лише для читання, мережа контейнера вимкнена. `--diff-merges=first-parent` включає зміни merge-комітів відносно першого батька. Коментарі `gitleaks:allow` ігноруються. Є один виняток за точним відбитком історичної синтетичної фікстури LMS.
4. `--redact=100` приховує значення. Із тимчасового JSON у журнал виводяться ID правила, шлях, рядок і коміт. `trap` прибирає звіт, а `exit "$scan_status"` повертає результат сканера.

**Перевірка.** У **Git history secret scan** перевірте завершення сканера з кодом 0. За знахідки передайте відповідальному місце в коді без самого значення. Справжній ключ потрібно відкликати й замінити. Видалення рядка наступним комітом залишає його в історії, яку читає Gitleaks.

<a name="sast"></a>

## 9. Додайте статичний аналіз безпеки з Semgrep

Спочатку збережіть два файли правил. Кожен починається власним ключем `rules:`.

**Окремий файл [`.github/semgrep.yml`](../../.github/semgrep.yml)**

```yaml
rules:
  - id: direct-eval
    languages: [typescript, javascript]
    severity: ERROR
    message: Keep JavaScript evaluation inside the dedicated exercise worker.
    pattern-either:
      - pattern: eval(...)
      - pattern: new Function(...)
      - pattern: Function(...)
  - id: raw-react-html
    languages: [typescript, javascript]
    severity: ERROR
    message: Use the shared Markdown renderer for user-provided content.
    pattern-either:
      - pattern: "<$TAG ... dangerouslySetInnerHTML={...} ... />"
      - pattern: "<$TAG ... dangerouslySetInnerHTML={...} ...>...</$TAG>"
```

Правило `direct-eval` шукає пряме виконання коду, а `raw-react-html` — вставлення HTML у React без спільного рендерера. Перший прохід охоплює `src`.

**Окремий файл [`.github/semgrep-nextjs.yml`](../../.github/semgrep-nextjs.yml)**

```yaml
rules:
  - id: nextjs-redirect-from-request-query
    languages: [typescript, javascript]
    severity: WARNING
    message: Validate the requested redirect target against an allowlist before redirecting.
    mode: taint
    pattern-sources:
      - pattern-either:
          - pattern: $REQUEST.nextUrl.searchParams.get(...)
          - pattern: new URL($REQUEST.url).searchParams.get(...)
    pattern-sinks:
      - patterns:
          - pattern-either:
              - patterns:
                  - metavariable-regex:
                      metavariable: $REDIRECT
                      regex: ^(redirect|permanentRedirect)$
                  - pattern-either:
                      - patterns:
                          - pattern-inside: |
                              import { $REDIRECT } from "next/navigation";
                              ...
                          - pattern: $REDIRECT($TARGET, ...)
                      - patterns:
                          - pattern-inside: |
                              import { $REDIRECT as $ALIAS } from "next/navigation";
                              ...
                          - pattern: $ALIAS($TARGET, ...)
              - patterns:
                  - pattern-inside: |
                      import { NextResponse } from "next/server";
                      ...
                  - pattern: NextResponse.redirect($TARGET, ...)
          - focus-metavariable: $TARGET
  - id: nextjs-image-local-ip-enabled
    languages: [typescript, javascript]
    severity: WARNING
    message: Keep local IP access disabled in the Next.js Image Optimization API.
    paths:
      include:
        - next.config.ts
    pattern: "({ ..., images: { ..., dangerouslyAllowLocalIP: true, ... }, ... })"
```

`pattern-sources` задає джерела даних із параметрів URL. `pattern-sinks` описує місця, де ці дані можуть стати адресою редиректу. Друге правило шукає `dangerouslyAllowLocalIP: true` у конфігурації оптимізатора зображень.

**check.yml · `sast`**

<!-- prettier-ignore -->
```yaml
  sast:
    name: Static security analysis
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    env:
      SEMGREP_IMAGE: semgrep/semgrep:1.156.0@sha256:a3d49dc967b8534a6a76628e50c51cbfe33eb7195dc2feab1fdc0f100852c8ef
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - name: Pull Semgrep with anonymous fallback for Docker Hub
        id: image
        run: |
          docker pull "$SEMGREP_IMAGE" || docker --config "$(mktemp -d)" pull "$SEMGREP_IMAGE"
      - name: Run local Semgrep rules
        run: |
          docker run --rm --network none -v "$PWD:/src:ro" -w /src \
            -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=/src \
            "$SEMGREP_IMAGE" \
            semgrep scan --strict --error --metrics=off --disable-version-check \
            --disable-nosem --config .github/semgrep.yml src

      - name: Run Next.js, React and TypeScript rules
        if: ${{ !cancelled() && steps.image.outcome == 'success' }}
        shell: bash
        run: |
          rules_dir=$(mktemp -d "$RUNNER_TEMP/semgrep-rules.XXXXXX")
          trap 'rm -rf "$rules_dir"' EXIT

          for pack in react typescript; do
            curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
              --retry 3 --max-time 30 --output "$rules_dir/$pack.yml" "https://semgrep.dev/c/p/$pack"
          done

          docker run --rm --network none -v "$PWD:/src:ro" -v "$rules_dir:/rules:ro" -w /src \
            -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=/src \
            "$SEMGREP_IMAGE" \
            semgrep scan --strict --error --metrics=off --disable-version-check --disable-nosem --no-rewrite-rule-ids \
            --config .github/semgrep-nextjs.yml --config /rules/react.yml --config /rules/typescript.yml \
            src next.config.ts
```

- `id: image` позначає завантаження образу. За невдачі runner повторює спробу з порожньою конфігурацією Docker.
- Перший контейнер виконує локальні правила. Для другого проходу runner завантажує `p/react` і `p/typescript` через HTTPS і додає локальні правила Next.js. Контейнери читають код і правила без доступу до мережі.
- Другий прохід стартує навіть після знахідки в першому, якщо образ завантажено й запуск не скасовано. `--strict` та `--error` перетворюють помилки сканування та знахідки на помилку job. `--disable-nosem` вимикає придушення знахідок коментарями, `--no-rewrite-rule-ids` зберігає ID правил другого проходу.

**Перевірка.** У **Static security analysis** перевірте обидва проходи й охоплені файли. Відрізняйте знахідку з ID правила та рядком від помилки Docker або завантаження набору правил. [Команди локального відтворення](quality-gates.md#статичний-аналіз-безпеки) використовують Semgrep 1.156.0.

<a name="aggregate"></a>

## 10. Зведіть шість результатів в один обов’язковий статус

**check.yml · `quality_gates`**

<!-- prettier-ignore -->
```yaml
  quality_gates:
    name: Quality gates
    if: ${{ always() }}
    needs: [build, tests, static_checks, dependencies, secrets, sast]
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions: {}
    env:
      RESULTS: ${{ toJSON(needs) }}
    steps:
      - name: Require success from every gate
        run: |
          jq -r 'to_entries[] | "\(.key): \(.value.result)"' <<< "$RESULTS"
          jq -e 'all(.[]; .result == "success")' <<< "$RESULTS" >/dev/null
```

`needs` перелічує шість ID, включно з `build`. `always()` дозволяє підбити підсумок навіть після помилки попереднього job. `permissions: {}` прибирає дозволи токена, бо крок працює лише з переданим JSON. Перший виклик `jq` друкує результати, другий з `-e` повертає помилку, якщо хоча б один результат відрізняється від `success`.

**Перевірка.** Якщо збірка впаде, п’ять залежних jobs будуть `skipped`. Підсумок не може стати успішним ані з `skipped`, ані з `failure` чи `cancelled` у списку. Саме відображувану назву **Quality gates** із `name` оберемо для захисту гілки на кроці 18.

<a name="graph"></a>

### Кадр 02. Побудуйте граф із `needs` та `if`

![Залежності 14 завдань. Build передає результат п’яти перевіркам і напряму в Quality gates. Після демодеплою на тест є чотири незалежні гілки.](workflow/jobs.webp)

Спочатку намалюйте ліву половину за вже написаними завданнями. Праву добудовуйте за кроками 11–16. Суцільна стрілка завжди йде **від попередника до завдання, яке на нього чекає**. Її напрямок зручно читати як «А має завершитися, перш ніж B зможе стартувати».

| Дія в Excalidraw                                                 | Звідки → куди                                                                                | Що пояснює цей зв’язок                                                                                                               |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Ліворуч поставте `build`, далі п’ять прямокутників у стовпчик | `build` → окремо до `tests`, `static_checks`, `dependencies`, `secrets` і `sast`             | У кожного лише один `needs: build`. Між п’ятьма перевірками стрілок немає, вони можуть виконуватись паралельно.                      |
| 2. Праворуч від стовпчика поставте `quality_gates`               | П’ять перевірок → `quality_gates`. Додатково `build` → `quality_gates`                       | Має бути шість вхідних стрілок. Підпис `always()` дозволяє підбити підсумок після помилки. Умова проходження — шість `success`.      |
| 3. Почніть частину релізу                                        | `quality_gates` → `merged_pr`                                                                | Підпишіть «успіх CI та push у main». Для PR, групи злиття й ручного запуску шлях завершується на підсумку CI.                        |
| 4. Додайте пакування                                             | `merged_pr` → `release_build`                                                                | Підпишіть `merged == 'true'`. За `false` завдання `merged_pr` успішне, подальші завдання пропускаються.                              |
| 5. Додайте імітацію тестового стенда                             | `release_build` → `demo_test_deploy`                                                         | Потрібен успіх усього завдання, включно з перевіркою списку рев’юерів.                                                               |
| 6. Праворуч поставте чотири прямокутники у стовпчик              | `demo_test_deploy` → окремо до `browser`, `demo_api_tests`, `demo_e2e_tests` і `demo_deploy` | Позначте два тести `[DEMO]` як необов’язкові. Додайте ручне схвалення всередині `demo_deploy`. Стрілки від `browser` до нього немає. |

**Самоперевірка.** На кадрі 14 завдань та 18 стрілок `needs`. Простежте два сценарії. Після помилки `tests` завдання `quality_gates` обчислює підсумок і зупиняє шлях до релізу. Якщо після злиття падає `browser`, весь запуск невдалий, але запит на схвалення вже міг з’явитися.

<a name="release"></a>

## 11. Дозвольте реліз лише для злитого PR

**`outputs` — як передати результат наступному завданню.** Поле `needs` задає залежність між завданнями. Через `outputs` попередник додатково передає іменовані значення. Тут результат — відповідь на запитання, чи належить коміт злитому PR. На схемі напишіть `merged` над стрілкою до `release_build`.

**check.yml · `merged_pr`**

<!-- prettier-ignore -->
```yaml
  merged_pr:
    name: Confirm merged PR
    needs: quality_gates
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      pull-requests: read
    outputs:
      merged: ${{ steps.check.outputs.merged }}
    steps:
      - id: check
        name: Match the main commit to a merged PR
        env:
          GH_TOKEN: ${{ github.token }}
        shell: bash
        run: |
          merged=$(gh api "repos/$GITHUB_REPOSITORY/commits/$GITHUB_SHA/pulls" |
            jq -r --arg sha "$GITHUB_SHA" 'any(.[]; .merged_at != null and .base.ref == "main" and .merge_commit_sha == $sha)')
          echo "merged=$merged" >> "$GITHUB_OUTPUT"
          if [[ "$merged" != true ]]; then
            echo "Прямий push у main. Реліз пропущено." >> "$GITHUB_STEP_SUMMARY"
          fi
```

`needs: quality_gates` та умова `if` разом вимагають успішного CI для push у `main`. Дозвіл `pull-requests: read` дає змогу [знайти PR за комітом](https://docs.github.com/en/rest/commits/commits#list-pull-requests-associated-with-a-commit). Зі списку потрібен хоча б один PR, у якого є дата злиття, база `main` і `merge_commit_sha`, що збігається з `GITHUB_SHA` цього запуску.

`echo` записує `merged=true` або `merged=false` у `GITHUB_OUTPUT` кроку `check`. `outputs` робить значення доступним наступному job. Відповідь `false` — нормальне завершення перевірки.

| Подія за успішного CI                     | Confirm merged PR        | Build Linux release |
| ----------------------------------------- | ------------------------ | ------------------- |
| PR, черга злиття або ручний запуск        | Пропущено                | Пропущено           |
| Push у `main` без відповідного PR         | Виконано, `merged=false` | Пропущено           |
| Push у `main` із підтвердженим SHA злиття | Виконано, `merged=true`  | Запускається        |

## 12. Запакуйте Linux-збірку й перевірте наявність рев’юера

**check.yml · `release_build`**

<!-- prettier-ignore -->
```yaml
  release_build:
    name: Build Linux release
    needs: merged_pr
    if: needs.merged_pr.outputs.merged == 'true'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      actions: read
    outputs:
      sha256: ${{ steps.package.outputs.sha256 }}
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
      - run: npm ci --no-audit
      - run: npm run build
      - name: Package Linux release
        id: package
        run: |
          npm run package:standalone
          tar -czf dojo-lms-lite-linux-x64.tar.gz -C release .
          echo "sha256=$(sha256sum dojo-lms-lite-linux-x64.tar.gz | cut -d ' ' -f1)" >> "$GITHUB_OUTPUT"
      - uses: actions/upload-artifact@v4
        id: archive
        with:
          name: dojo-lms-lite-linux-x64
          path: dojo-lms-lite-linux-x64.tar.gz
          if-no-files-found: error
          overwrite: true
      - name: Check approval settings before requesting review
        env:
          GH_TOKEN: ${{ github.token }}
          ARCHIVE_URL: ${{ steps.archive.outputs.artifact-url }}
        shell: bash
        run: |
          echo "Демо-реліз \`$GITHUB_SHA\` · [Завантажити Linux-архів]($ARCHIVE_URL)" >> "$GITHUB_STEP_SUMMARY"
          if ! gh api "repos/$GITHUB_REPOSITORY/environments/demo-release" |
            jq -e 'any(.protection_rules[]?; .type == "required_reviewers" and (.reviewers | length) > 0)' >/dev/null; then
            echo "::error::Перевірте Settings → Environments → demo-release → Required reviewers. Потрібен хоча б один рев’юер."
            exit 1
          fi
```

1. Умова порівнює результат кроку 11 із **рядком** `'true'`. Runner Linux x64 заново збирає той самий коміт. [Скрипт пакування](../../scripts/package-standalone.mjs) формує `release/` зі standalone-сервером, ресурсами та допоміжними скриптами.
2. `tar -C release .` кладе вміст каталогу в корінь архіву, включно з прихованим `.next/`. Після розпакування `server.js` має лежати безпосередньо в каталозі призначення.
3. `sha256sum` обчислює контрольну суму файла **`dojo-lms-lite-linux-x64.tar.gz`**. Крок `package` передає її як `outputs.sha256`. Окремо `upload-artifact` публікує файл під назвою **`dojo-lms-lite-linux-x64`** у цьому запуску Actions.
4. Крок `archive` надає URL для **Summary**. Далі з дозволом `actions: read` workflow перевіряє, чи існує `demo-release` з непорожнім списком рев’юерів. Це перевірка налаштування. Рішення людина прийматиме пізніше.

**Перевірка.** У **Summary** знайдіть SHA коміту й посилання на архів. Переконайтеся, що **Check approval settings before requesting review** успішний. Архів може існувати навіть за помилки цього кроку. Поверніться до кроку 3 і повторіть **Re-run failed jobs** після виправлення налаштувань.

Для локальної перевірки структури можна виконати `npm run package:standalone` після збірки та `test -s release/server.js` у чистій робочій копії. Скрипт перезаписує `release/`. Пакет для Linux x64 збирайте саме на Linux x64.

## 13. Передайте контрольну суму через демодеплой

**check.yml · `demo_test_deploy`**

<!-- prettier-ignore -->
```yaml
  demo_test_deploy:
    name: "[DEMO] Deploy to test"
    needs: release_build
    runs-on: ubuntu-latest
    timeout-minutes: 2
    permissions: {}
    outputs:
      sha256: ${{ needs.release_build.outputs.sha256 }}
    steps:
      - name: Simulate test rollout
        run: |
          echo "[DEMO] Розгортаємо збірку $GITHUB_SHA на тестовому стенді"
          sleep 5
          echo "[DEMO] Стенд готовий до перевірок"
          echo "Демо · Тестовий стенд для \`$GITHUB_SHA\`. Розгортання імітовано." >> "$GITHUB_STEP_SUMMARY"
```

`echo` та `sleep` імітують розгортання. `GITHUB_STEP_SUMMARY` залишає запис із SHA коміту. Важлива для наступних jobs дія — передавання `needs.release_build.outputs.sha256` без змін. Якщо цей job зірветься, усі чотири наступні jobs пропустять виконання й запит на схвалення не з’явиться.

<a name="data-flow"></a>

### Кадр 03. Розділіть залежність, значення та файл

![Архів потрапляє до browser і demo_deploy через сховище артефактів GitHub. Контрольна сума потрапляє до них через demo_test_deploy.](workflow/artifacts.webp)

Намалюйте `release_build` зліва, `browser` і `demo_deploy` справа. У центрі залиште два різні шляхи. На цьому кадрі стрілки показують, **що передається**. Залежності запуску вже є на кадрі 02.

| Як малювати                                                                        | Що відбувається в YAML                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Синій пунктир від `release_build` до сховища GitHub, звідти до обох споживачів     | `actions/upload-artifact` публікує архів. Кожен споживач через `actions/download-artifact` отримує файл за тією самою назвою `dojo-lms-lite-linux-x64`. |
| Зелені крапки від `release_build` до `demo_test_deploy`, звідти до обох споживачів | Крок `package` обчислює SHA-256. Завдання публікує рядок через `outputs`, `demo_test_deploy` передає його далі.                                         |
| У кожному кінцевому прямокутнику поставте `sha256sum -c` перед розпакуванням       | Перевірка порівнює вміст отриманого файла з очікуваною сумою. `demo_deploy` виконує цей крок тільки після схвалення.                                    |

**Як прочитати вираз із кількома крапками.** Починайте зліва й щоразу переходьте на один рівень глибше.

1. `steps.package.outputs.sha256` — у поточному завданні знайти крок з `id: package` і прочитати значення `sha256`, записане в `GITHUB_OUTPUT`.
2. `needs.release_build.outputs.sha256` — у `demo_test_deploy` прочитати результат безпосереднього попередника `release_build` і оголосити його власним вихідним значенням.
3. `needs.demo_test_deploy.outputs.sha256` — у `browser` та `demo_deploy` взяти суму від свого безпосереднього попередника й передати її в `env.SHA256` кроку перевірки. Оболонка читає змінну як `$SHA256`.

Архів залишається у сховищі GitHub Actions. Через `demo_test_deploy` проходить тільки контрольна сума. Якщо хочете показати ще й діагностику, домалюйте окремі виходи `tests → unit-coverage` і `browser → playwright-results`. Ці звіти не мають стрілок до демодеплою.

## 14. Запустіть реальні API, UI та accessibility тести на архіві

**check.yml · `browser`**

<!-- prettier-ignore -->
```yaml
  browser:
    name: API and browser tests
    needs: demo_test_deploy
    runs-on: ubuntu-latest
    timeout-minutes: 25
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
      - run: npm ci --no-audit
      - uses: actions/download-artifact@v4
        with:
          name: dojo-lms-lite-linux-x64
      - name: Prepare the release for Playwright
        env:
          SHA256: ${{ needs.demo_test_deploy.outputs.sha256 }}
        run: |
          echo "$SHA256  dojo-lms-lite-linux-x64.tar.gz" | sha256sum -c -
          mkdir -p .next/standalone
          tar -xzf dojo-lms-lite-linux-x64.tar.gz -C .next/standalone
      - run: npx playwright install --with-deps chromium
      - name: Browser smoke
        env:
          PLAYWRIGHT_HTML_OUTPUT_DIR: playwright-report/smoke
        run: npm run test:smoke -- --output test-results/smoke
      - name: API and browser regression
        env:
          PLAYWRIGHT_HTML_OUTPUT_DIR: playwright-report/regression
        run: npm run test:e2e -- --grep-invert '@smoke|@accessibility' --output test-results/regression
      - name: Accessibility
        env:
          PLAYWRIGHT_HTML_OUTPUT_DIR: playwright-report/accessibility
        run: npm run test:accessibility -- --output test-results/accessibility
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: playwright-results
          path: |
            playwright-report/
            test-results/
          if-no-files-found: ignore
          retention-days: 7
```

1. `download-artifact` бере архів **із цього запуску**. `sha256sum -c -` звіряє байти файла з контрольною сумою з кроку 13. Звірка передує розпакуванню. За невідповідності тести зупиняються. Повторної збірки в `browser` немає.
2. Після розпакування в `.next/standalone` встановлюється Chromium. [Конфігурація Playwright](../../playwright.config.ts) викликає [e2e-server.mjs](../../scripts/e2e-server.mjs), який створює тимчасову SQLite, заповнює її синтетичними даними й запускає сервер на `127.0.0.1:3106`. Playwright чекає до 30 секунд на `/api/health`. Наявний сервер не використовується.
3. Перевірте добір тестів локально. `--list` показує сценарії без виконання.

```bash
npx playwright install chromium
npm run test:smoke -- --list
npm run test:e2e -- --grep-invert '@smoke|@accessibility' --list
npm run test:accessibility -- --list
```

| Етап                           | Що має бути в списку для цієї версії LMS                                                                                                                                                             |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser smoke**              | 1 тест із `@smoke` на реєстрацію, збереження сесії та вихід.                                                                                                                                         |
| **API and browser regression** | 8 тестів. Фільтр виключає дві окремі групи, залишаючи 3 [HTTP-сценарії](../../tests/api/security.spec.ts) і 5 [UI-сценаріїв](../../tests/e2e/lms.spec.ts). Для діагностики API є `npm run test:api`. |
| **Accessibility**              | 2 [тести axe-core](../../tests/e2e/accessibility.spec.ts), які перевіряють 3 стани. Це каталог, форма входу й форма після помилки авторизації.                                                       |

4. На локальній збірці з кроку 4 запустіть `npm run test:e2e`. Щоб відтворити поділ на три фази з окремими звітами, виконайте цей блок замість загальної команди.

```bash
PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/smoke \
  npm run test:smoke -- --output test-results/smoke &&
PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/regression \
  npm run test:e2e -- --grep-invert '@smoke|@accessibility' --output test-results/regression &&
PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/accessibility \
  npm run test:accessibility -- --output test-results/accessibility
```

5. Відкрийте звіт через `npx playwright show-report playwright-report` після повного локального прогону. В CI кожна фаза має окрему папку. Axe додає JSON із URL, станом, ID правил, впливом і селекторами. Перевіряються WCAG 2.0/2.1 A та AA. Збій аналізу або порушення рівня `serious` чи `critical` зупиняє job.

**Перевірка.** Три фази виконуються послідовно. Якщо smoke падає, регресія й перевірка доступності пропускаються. За будь-якої помилки без скасування workflow намагається зберегти наявні звіти та трасування збоїв у `playwright-results` на 7 днів.

## 15. Додайте дві паралельні симуляції

**`continue-on-error` — чи вплине помилка на загальний результат.** Значення `true` встановлене лише у двох симуляціях. На схемі позначте їх однаковим кольором і словом «Симуляція». Для справжнього `browser` діє звичайна обробка помилки.

**check.yml · `demo_api_tests`**

<!-- prettier-ignore -->
```yaml
  demo_api_tests:
    name: "[DEMO] API tests"
    needs: demo_test_deploy
    runs-on: ubuntu-latest
    timeout-minutes: 2
    permissions: {}
    continue-on-error: true
    steps:
      - name: Simulate API tests
        run: |
          echo "[DEMO] Перевіряємо API збірки $GITHUB_SHA"
          sleep 4
          echo "[DEMO] GET /api/health → 200"
          sleep 4
          echo "[DEMO] POST /api/courses без авторизації → 401"
          echo "Демо · API на тестовому стенді — 2 імітовані перевірки пройдено." >> "$GITHUB_STEP_SUMMARY"
```

**check.yml · `demo_e2e_tests`**

<!-- prettier-ignore -->
```yaml
  demo_e2e_tests:
    name: "[DEMO] E2E tests"
    needs: demo_test_deploy
    runs-on: ubuntu-latest
    timeout-minutes: 2
    permissions: {}
    continue-on-error: true
    steps:
      - name: Simulate E2E tests
        run: |
          echo "[DEMO] Перевіряємо сценарії студента для збірки $GITHUB_SHA"
          sleep 5
          echo "[DEMO] Вхід і запис на курс — успішно"
          sleep 5
          echo "[DEMO] Виконання вправи та збереження прогресу — успішно"
          echo "Демо · E2E на тестовому стенді — 2 імітовані сценарії пройдено." >> "$GITHUB_STEP_SUMMARY"
```

Обидва завдання залежать безпосередньо від `demo_test_deploy`.

**Перевірка.** Відкрийте журнали. Коди `200` та `401` тут надруковані командами `echo`. Фактичні результати HTTP та браузера шукайте в **API and browser tests**.

## 16. Прив’яжіть останній job до ручного схвалення

**`environment` — хто дозволяє почати виконання.** На схемі додайте позначку «Очікує рішення» всередині `demo_deploy` перед його кроками. GitHub застосує правила середовища з кроку 3, щойно виконається залежність `needs`.

**check.yml · `demo_deploy`, кінець файлу**

<!-- prettier-ignore -->
```yaml
  demo_deploy:
    name: "[DEMO] Deploy to production"
    needs: demo_test_deploy
    environment: demo-release
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions: {}
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: dojo-lms-lite-linux-x64
      - name: Verify approved archive
        env:
          SHA256: ${{ needs.demo_test_deploy.outputs.sha256 }}
        run: echo "$SHA256  dojo-lms-lite-linux-x64.tar.gz" | sha256sum -c -
      - name: Simulate rollout on the runner
        run: |
          echo "[DEMO] Розпаковуємо $GITHUB_SHA у тимчасовий каталог"
          mkdir "$RUNNER_TEMP/demo"
          tar -xzf dojo-lms-lite-linux-x64.tar.gz -C "$RUNNER_TEMP/demo"
          test -s "$RUNNER_TEMP/demo/server.js"
          echo "[DEMO] Імітуємо перезапуск застосунку"
          sleep 3
          echo "[DEMO] Імітуємо GET /api/health → 200 OK"
          echo "✅ Симуляцію деплою \`$GITHUB_SHA\` завершено. VPS залишився без змін." >> "$GITHUB_STEP_SUMMARY"
```

Єдина залежність — `demo_test_deploy`. Тому **Waiting** може з’явитися під час виконання Playwright.

**Перевірка після схвалення.** Цей job знову завантажує архів, звіряє SHA-256, розпаковує в `RUNNER_TEMP/demo` та перевіряє, чи `server.js` непорожній. Очікуйте `dojo-lms-lite-linux-x64.tar.gz: OK` і запис про завершення симуляції в **Summary**. Повідомлення про перезапуск і `GET /api/health` тут імітовані.

<a name="first-pr"></a>

## 17. Опублікуйте зміни й отримайте перший результат PR

1. Переконайтеся, що у вас один workflow і три допоміжні YAML-файли. Повторіть перевірку форматування вже з усіма блоками. Переконайтеся, що зміни не містять локальних даних.

```bash
npm run format:check
git status --short
git add .github/workflows/check.yml .github/dependabot.yml \
  .github/semgrep.yml .github/semgrep-nextjs.yml
git diff --cached --check
git diff --cached --stat
```

2. Якщо файли вже були в `main` і змін немає, використайте найближчий робочий PR або додайте у власній навчальній копії коротку інструкцію до `README.md`, наприклад як запустити `npm run test:smoke` після збірки. Додайте її через `git add README.md`. Для вже відкритого PR перейдіть до пункту 4 з його номером.
3. Перегляньте `git diff --cached`. Створіть коміт з описом своїх змін і відкрийте PR **у вибраному репозиторії**.

```bash
git commit -m "ci: налаштувати перевірки та демонстраційний реліз LMS"
git push -u origin ci/quality-gates
gh pr create -R "$REPO" --base main --head ci/quality-gates --fill
```

4. Після push у робочу гілку першим тригером тут буде відкриття PR. У вкладці **Checks** PR або **Actions → CI and Linux release** відкрийте запуск `pull_request`. Для CLI замініть `123` номером створеного PR.

```bash
PR=123
gh pr view "$PR" -R "$REPO" --json url,baseRefName,headRefOid
gh pr checks "$PR" -R "$REPO" --watch
gh run list -R "$REPO" --event pull_request --limit 5 \
  --json databaseId,workflowName,headSha,status,conclusion,url
```

**Перевірка.** Звірте SHA з останнім комітом PR. Має бути 7 успішних jobs — **Build**, п’ять перевірок після нього й **Quality gates**. Наступні 7 пропущено. У **Summary → Artifacts** знайдіть `unit-coverage`. Залиште PR відкритим для кроку 18.

<a name="protection"></a>

## 18. Зробіть Quality gates обов’язковим і перевірте блокування

1. Після успішного PR відкрийте **Settings → Rules → Rulesets**. Відредагуйте чинне правило для `main` або виберіть [New ruleset → New branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository). Для нового правила вкажіть назву, наприклад `main-ci`, та **Enforcement status → Active**.
2. У **Target branches → Add target** виберіть **Include default branch**, якщо це `main`, або задайте шаблон `main`. Щоб зміни проходили через PR, увімкніть **Require a pull request before merging**. Узгодьте кількість рев’ю коду окремо від схвалення `demo-release`.
3. Увімкніть [Require status checks to pass before merging](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging). Через **Add checks** знайдіть **Quality gates**, перевірте джерело **GitHub Actions** і збережіть правило кнопкою **Create** або **Save changes**. З цього workflow достатньо одного статусу. `browser` на PR пропускається.
4. Якщо використовується класичний захист, відредагуйте **Settings → Branches → Branch protection rules → main** і додайте той самий required check. Збережіть інші обов’язкові статуси й обмеження. Прибирайте старі `verify` або `e2e` лише після перевірки, що вони належали заміненому workflow.

**Перечитайте правило.** Для ruleset перевірте `context` у першій команді. Для класичного захисту використайте другу. За відсутності класичного захисту API може повернути `Branch not protected`.

```bash
gh api "repos/$REPO/rules/branches/main" \
  --jq '.[] | select(.type == "required_status_checks") | .parameters.required_status_checks'
gh api "repos/$REPO/branches/main/protection" --jq '.required_status_checks'
```

**Контрольне падіння у власному навчальному PR.** Використайте обліковий запис без права обходу правила.

1. У [`src/modules/accounts/rules.test.ts`](../../src/modules/accounts/rules.test.ts) тимчасово замініть `assert.equal(isAdmin(null), false)` на `assert.equal(isAdmin(null), true)`. Змініть тільки очікування тесту.
2. Запустіть `npm run test:unit`. Переконайтеся, що падає `only ADMIN has admin privileges`. Закомітьте лише зміну тесту в навчальну гілку й виконайте `git push`.
3. Дочекайтеся падіння **Unit coverage and integration** та **Quality gates**. У PR перевірте, що саме цей required check блокує злиття. Не зливайте коміт із помилкою.
4. Поверніть `false`, виконайте `npm run coverage:unit`, закомітьте виправлення й повторіть `git push`. На новому SHA має зникнути блокування саме від **Quality gates**. Інші вимоги до PR можуть залишитися.

Якщо команда використовує merge queue, перевірте також статус **Quality gates** для SHA події `merge_group` після додавання PR у чергу. Сам запис `merge_group` у YAML не вмикає чергу.

<a name="first-merge"></a>

## 19. Перевірте перший реліз і пройдіть схвалення

1. Після виправлень і необхідних рев’ю злийте підготовлений PR у `main`. У **Actions** відкрийте новий запуск **push** для його SHA. Команди нижче допоможуть відрізнити його від попередніх запусків, які можуть одночасно чекати на схвалення.

```bash
SHA=$(gh pr view "$PR" -R "$REPO" --json mergeCommit --jq .mergeCommit.oid)
gh run list -R "$REPO" --workflow check.yml --event push --commit "$SHA" \
  --json databaseId,headSha,status,conclusion,url
```

2. Підставте `databaseId` потрібного запуску замість `123456789` і перевірте статуси та артефакти. Якщо Playwright ще працює, повторіть команди після завершення **API and browser tests**.

```bash
RUN_ID=123456789
gh run view "$RUN_ID" -R "$REPO" --json event,headSha,jobs,url \
  --jq '.jobs[] | [.name, .status, .conclusion] | @tsv'
gh api "repos/$REPO/actions/runs/$RUN_ID/artifacts" \
  --jq '.artifacts[] | [.name, .expired] | @tsv'
```

3. Переконайтеся, що CI повторно пройшов на коміті злиття, **Confirm merged PR** допустив реліз, **Build Linux release** опублікував архів і **[DEMO] Deploy to test** завершився успішно. Очікуйте `unit-coverage`, `dojo-lms-lite-linux-x64` і `playwright-results`.
4. Перед рішенням звірте SHA коміту, посилання на архів у **Summary** і результати Playwright. Рекомендовано дочекатися справжніх тестів, оскільки YAML дозволяє схвалити демодеплой раніше.
5. Рев’юер відкриває [Review deployments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments), обирає `demo-release` і фіксує рішення. **Approve and deploy** дозволяє перевірку архіву та симуляцію. **Reject** завершує workflow невдало без виконання кроків `demo_deploy`.
6. Після схвалення відкрийте **[DEMO] Deploy to production → Verify approved archive** і перевірте `OK`. Переконайтеся, що в **Summary** є запис про завершення симуляції саме для вашого SHA, а весь запуск має `success`.

**Готово**, коли невдалий тест блокує злиття, а виправлення знімає блокування. Після злиття той самий архів має пройти перевірку в Playwright і в схваленому демодеплої.

### Як повторити лише CI без нового PR

Після появи `check.yml` у `main` відкрийте **Actions → CI and Linux release → Run workflow**, виберіть `main` і підтвердьте запуск. Або виконайте команду нижче з правом запису до репозиторію.

```bash
gh workflow run check.yml -R "$REPO" --ref main
gh run list -R "$REPO" --workflow check.yml --event workflow_dispatch --limit 3
```

Відкрийте новий запуск і звірте результати з таблицею кроку 11. Це також спосіб перевірити всю доступну історію комітів через Gitleaks.

### Приклади запусків у qa-senpai/dojo.lms.lite

Стан під час перевірки 17 грудня 2026 року. В оригінальному репозиторії workflow був активним, у `demo-release` був один рев’юер. Для `main` GitHub повернув `protected: false` і порожній список активних правил. Отже, **Quality gates виконувався, але успіх перевірки не був обов’язковим для злиття**. Крок 18 показує, як перевірити поточний стан у вашій копії.

| Запуск                                                                                           | Що можна побачити                                                                                                                               |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| [Перевірка PR](https://github.com/qa-senpai/dojo.lms.lite/actions/runs/49919413274)              | Усі шість перевірок і підсумок успішні. Етап релізу пропущено.                                                                                  |
| [Ручний запуск](https://github.com/qa-senpai/dojo.lms.lite/actions/runs/49920965642)             | CI пройшов, перевірку злиття пропущено.                                                                                                         |
| [Push у main для `8add71b`](https://github.com/qa-senpai/dojo.lms.lite/actions/runs/49923520618) | **Confirm merged PR** відпрацював, **Build Linux release** пропущено.                                                                           |
| [Push після злиття PR №17](https://github.com/qa-senpai/dojo.lms.lite/actions/runs/49919873922)  | Завантажено три артефакти, усі три фази Playwright пройшли, демодеплой очікував схвалення. Цей запуск передував перенесенню `tests` за `build`. |

<a name="troubleshooting"></a>

## Якщо очікуваного результату немає

| Симптом                                                          | Наступна дія                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| У PR немає запуску                                               | Перевірте базовий репозиторій, шлях `.github/workflows/check.yml`, вкладку **Actions**, дозволи форку, конфлікти злиття та повідомлення `Invalid workflow file`. Звірте відступи й переконайтеся, що `jobs:` один.                                                                                             |
| **Quality gates** не видно в списку або він у стані **Expected** | Перевірте точну назву, джерело, успішний запуск за останні 7 днів і останній SHA. [Ручний запуск не закриває вимогу PR](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).                                                                |
| **Quality gates** червоний                                       | У **Require success from every gate** знайдіть перший `failure` і відкрийте журнал відповідного job. Якщо всі п’ять перевірок пропущено, почніть з **Build**.                                                                                                                                                  |
| Немає кнопки **Run workflow**                                    | [Ручний запуск](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) потребує `workflow_dispatch` у файлі на основній гілці та права запису. Після публікації оберіть **Actions → CI and Linux release → Run workflow → main**. Це перевірить CI й історію Git без релізу. |
| CI успішний, архіву немає                                        | Перевірте подію, гілку, `merge_commit_sha` і **Summary** кроку 11. Після прямого push без відповідного PR це штатний результат.                                                                                                                                                                                |
| Є архів, проте немає **Waiting**                                 | Перевірте останній крок `release_build`, список рев’юерів і статус `demo_test_deploy`. Перевірте, чи дозволено `main` у середовищі.                                                                                                                                                                            |
| Контрольна сума не збігається                                    | Зупиніть перевірку архіву. Звірте ID запуску, назву файла й передавання `sha256` із кроків 12–13. Хеш коміту та контрольна сума файла мають різне призначення.                                                                                                                                                 |
| Playwright впав                                                  | Завантажте `playwright-results` з потрібного запуску. Відкрийте HTML-звіт відповідної фази та trace збою. Локально перевірте `.next/standalone/server.js`, Chromium і доступність порту 3106.                                                                                                                  |
