# Quality gates у GitHub Actions

Workflow `CI and Linux release` запускається на кожному PR, у merge queue, після push у `main` і вручну. Job `Quality gates` вимагає успіху всіх перевірок, перелічених у його `needs`.

| Перевірка                | Команда та умова                                                                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Статичні перевірки       | `npm run lint`, `npm run format:check`, `npm run check:boundaries`, `npm run check:test-ownership`. Лінт вимагає нуль попереджень і включає перевірку типів. Prettier перевіряє конфігурацію CI, цей гайд та accessibility spec. |
| Unit і coverage          | `npm run coverage:unit` запускає `npm run test:unit` і вимагає сукупно 98% рядків та 89% гілок у `src/modules/*/rules.ts`. Файли, не завантажені тестами, мають нульове покриття. LCOV доступний в артефакті `unit-coverage`.    |
| Інтеграція               | `npm run test:integration` перевіряє бізнес-операції з тимчасовою SQLite.                                                                                                                                                        |
| Залежності               | `npm audit --audit-level=high` блокує `high` і `critical` та помилки реєстру. Dependabot щотижня перевіряє npm і GitHub Actions.                                                                                                 |
| Секрети                  | Gitleaks перевіряє коміти між базовою та кінцевою ревізіями. Ручний запуск перевіряє всю історію поточної ревізії. У журналі залишаються ID правила, файл, рядок і SHA.                                                          |
| Статичний аналіз безпеки | `semgrep scan --strict --error --metrics=off --disable-version-check --disable-nosem --config .github/semgrep.yml src` блокує збіги з локальними правилами прямого виконання коду та сирого HTML.                                |
| Огляд наборів Semgrep    | `Semgrep ruleset review` блокує `Quality gates` і збірку Linux-архіву при знахідках у правилах Next.js, React і TypeScript або помилках завантаження правил чи сканування.                                                       |
| Збірка і Playwright      | `npm run build`, `npm run test:smoke`, `npm run test:e2e -- --grep-invert '@smoke\|@accessibility'` і `npm run test:accessibility`. Playwright запускає перевірену production-збірку з окремою SQLite.                           |
| Доступність              | axe-core перевіряє каталог, форму входу та стан із помилкою входу. Рівні `serious` і `critical` за правилами WCAG 2.0/2.1 A та AA блокують перевірку. Звіти axe і трасування збоїв доступні в `playwright-results`.              |
| Linux-архів              | `npm run package:standalone` пакує збірку після проходження перевірок. Артефакт `dojo-lms-lite-linux-x64` публікується після push у `main` або ручного запуску на `main`.                                                        |

Для локального запуску встановіть Node.js 22.17+, запустіть `npm ci` та `npx playwright install chromium`. Команда `npm run test:e2e` без фільтра запускає всі Playwright-тести після збірки. Підсумкову причину збою шукайте в журналі відповідного job, а подробиці виконання Playwright — в `playwright-results`.

Базове покриття бізнес-правил становить 99,19% рядків і 89,61% гілок. Gitleaks має один виняток за точним відбитком старого пароля синтетичної фікстури, що використовує тимчасову БД.

`Semgrep ruleset review` завантажує актуальні `p/react` і `p/typescript` із Semgrep Registry в тимчасову папку runner та передає їх контейнеру лише для читання. Сканер аналізує `src` і `next.config.ts` без доступу до мережі. Публічний `p/nextjs` повернув порожній набір, тому локальні правила `.github/semgrep-nextjs.yml` позначають передавання параметрів запиту до редиректів Next.js і ввімкнений доступ до локальних IP через оптимізатор зображень.

Для локального огляду встановіть Semgrep 1.156.0 і запустіть команду з кореня репозиторію з доступом до Semgrep Registry. У CI ID правила, файл і рядок доступні в журналі `Semgrep ruleset review`.

```sh
semgrep scan --strict --error --metrics=off --disable-version-check --disable-nosem --no-rewrite-rule-ids \
  --config .github/semgrep-nextjs.yml --config p/react --config p/typescript \
  src next.config.ts
```

Після першого запуску з PR додайте **Quality gates** до required status checks для `main` у GitHub Rulesets або Branch protection. Якщо захист уже вимагає `verify` чи `e2e`, замініть ці статуси новим і збережіть решту правил. Для перевірки правила використовуйте тестовий PR із контрольованим падінням, а після виправлення перевірте, що блокування знято.

Розгортання на VPS виконується вручну за [інструкцією розгортання](../deploy.md). Для гейтів схвалення, canary і перевірок після деплою потрібні відповідно захищене середовище з власниками, розподіл трафіку з метриками та адреса стенда, яка повертає ідентифікатор розгорнутої ревізії.
