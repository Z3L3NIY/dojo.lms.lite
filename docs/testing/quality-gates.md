# Quality gates у GitHub Actions

Workflow `CI and Linux release` запускається на кожному PR, у merge queue, після push у `main` і вручну. Job `Quality gates` вимагає успіху всіх перевірок, перелічених у його `needs`.

| Перевірка                | Команда та умова                                                                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Статичні перевірки       | `npm run lint`, `npm run format:check`, `npm run check:boundaries`, `npm run check:test-ownership`. Лінт вимагає нуль попереджень і включає перевірку типів. Prettier перевіряє конфігурацію CI, цей гайд та accessibility spec. |
| Unit і coverage          | `npm run coverage:unit` запускає `npm run test:unit` і вимагає сукупно 98% рядків та 89% гілок у `src/modules/*/rules.ts`. Файли, не завантажені тестами, мають нульове покриття. LCOV доступний в артефакті `unit-coverage`.    |
| Інтеграція               | `npm run test:integration` перевіряє бізнес-операції з тимчасовою SQLite.                                                                                                                                                        |
| Залежності               | `npm audit --audit-level=high` блокує `high` і `critical` та помилки реєстру. Dependabot щотижня перевіряє npm і GitHub Actions.                                                                                                 |
| Секрети                  | Gitleaks перевіряє коміти між базовою та кінцевою ревізіями. Ручний запуск перевіряє всю історію поточної ревізії. У журналі залишаються ID правила, файл, рядок і SHA.                                                          |
| Статичний аналіз безпеки | `Static security analysis` запускає локальні правила та набори Next.js, React і TypeScript. Знахідки й помилки сканування або завантаження правил блокують `Quality gates`.                                                      |
| Збірка і Playwright      | `npm run build`, `npm run test:smoke`, `npm run test:e2e -- --grep-invert '@smoke\|@accessibility'` і `npm run test:accessibility`. Playwright запускає перевірену production-збірку з окремою SQLite.                           |
| Доступність              | axe-core перевіряє каталог, форму входу та стан із помилкою входу. Рівні `serious` і `critical` за правилами WCAG 2.0/2.1 A та AA блокують перевірку. Звіти axe і трасування збоїв доступні в `playwright-results`.              |

Для локального запуску встановіть Node.js 22.17+, запустіть `npm ci` та `npx playwright install chromium`. Команда `npm run test:e2e` без фільтра запускає всі Playwright-тести після збірки. Підсумкову причину збою шукайте в журналі відповідного job, а подробиці виконання Playwright — в `playwright-results`.

Базове покриття бізнес-правил становить 99,19% рядків і 89,61% гілок. Gitleaks має один виняток за точним відбитком старого пароля синтетичної фікстури, що використовує тимчасову БД.

`Static security analysis` перевіряє `src` правилами `.github/semgrep.yml` для прямого виконання коду й сирого HTML. Для перевірки `src` і `next.config.ts` job також завантажує `p/react` і `p/typescript` із Semgrep Registry в тимчасову папку runner та передає їх контейнеру лише для читання. Сканування виконується в контейнерах без доступу до мережі. Публічний `p/nextjs` повернув порожній набір, тому локальні правила `.github/semgrep-nextjs.yml` позначають передавання параметрів запиту до редиректів Next.js і ввімкнений доступ до локальних IP через оптимізатор зображень.

Для локальної перевірки встановіть Semgrep 1.156.0 і запустіть команди з кореня репозиторію з доступом до Semgrep Registry. У CI ID правила, файл і рядок доступні в журналі `Static security analysis`.

```sh
semgrep scan --strict --error --metrics=off --disable-version-check --disable-nosem \
  --config .github/semgrep.yml src

semgrep scan --strict --error --metrics=off --disable-version-check --disable-nosem --no-rewrite-rule-ids \
  --config .github/semgrep-nextjs.yml --config p/react --config p/typescript \
  src next.config.ts
```

Після першого запуску з PR додайте **Quality gates** до required status checks для `main` у GitHub Rulesets або Branch protection. Якщо захист уже вимагає `verify` чи `e2e`, замініть ці статуси новим і збережіть решту правил. Для перевірки правила використовуйте тестовий PR із контрольованим падінням, а після виправлення перевірте, що блокування знято.

## Демо CD після злиття PR

1. Злийте PR у `main`. У **Actions → CI and Linux release** відкрийте запуск для push у `main`. CI повторює перевірки на коміті після злиття. Якщо хоча б одна перевірка не пройшла, CD зупиниться.
2. Після успіху `Quality gates` завдання `Confirm merged PR` звіряє SHA з результатом злиття PR у `main` через [GitHub API](https://docs.github.com/en/rest/commits/commits#list-pull-requests-associated-with-a-commit). Прямий push, ручний запуск, перевірки PR і merge queue не створюють релізу.
3. `Build Linux release` заново збирає цей коміт, виконує `npm run package:standalone` і публікує `dojo-lms-lite-linux-x64`. У **Summary** доступні SHA та посилання на архів. Локально збірку можна повторити командами `npm run build && npm run package:standalone` на Linux x64.
4. Одразу після успішної збірки `[DEMO] Deploy to test` імітує розгортання на тестовому стенді, а `[DEMO] Deploy to production` переходить у стан **Waiting**. Обидві джоби залежать лише від `release_build`. Схвалити продакшн можна, поки триває тестовий деплой або демотести.
5. Після тестового деплою паралельно запускаються `[DEMO] API tests` і `[DEMO] E2E tests`. Усі три джоби тестового стенда лише виводять сценарії в журнал із короткими паузами. Їхні помилки не блокують продакшн. Реальні перевірки API та Playwright залишаються обов’язковими в `Quality gates`.
6. Звірте SHA з PR і перевірте результати CI. У **Review deployments** виберіть `demo-release` та натисніть **Approve and deploy** або **Reject**. Для демонстрації обох варіантів використайте два окремі злиття.
7. Після відхилення кроки продакшн-деплою не стартують. Після одного схвалення завдання завантажує архів цього запуску, перевіряє SHA-256 і розпаковує його на тимчасовому runner. Перезапуск і відповідь `GET /api/health` імітуються в журналі з позначкою `[DEMO]`. Застосунок не запускається, запитів до VPS немає. [Розгортання на VPS](../deploy.md) залишається ручним.

### Одноразове налаштування GitHub

У **Settings → Environments → demo-release** увімкніть **Required reviewers**, додайте викладача або команду й натисніть **Save protection rules**. Для демонстрації однією людиною залиште **Prevent self-review** вимкненим. Щоб навіть адміністратор не міг пропустити схвалення, вимкніть **Allow administrators to bypass configured protection rules**. Секрети середовища не потрібні. [Умови доступності та налаштування GitHub Environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) залежать від тарифу та видимості репозиторію.

Якщо середовища або рев’юерів немає чи GitHub API недоступний, останній крок `Build Linux release` завершується помилкою. Перевірте його журнал і правила середовища, потім натисніть **Re-run failed jobs**. До обов’язкових перевірок PR додавайте лише `Quality gates` з цього workflow, адже рішення про реліз приймається після злиття.
