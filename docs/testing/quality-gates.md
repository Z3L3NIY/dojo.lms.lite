# Quality gates у GitHub Actions

Щоб налаштувати перевірки у своїй копії LMS, пройдіть [покроковий runbook з прикладами YAML](github-actions-runbook.md). Він охоплює перший PR, обов’язковий статус для `main` і ручне схвалення деморелізу.

Workflow `CI and Linux release` запускається на кожному PR, у merge queue, після push у `main` і вручну. Першою стартує лише джоба `Build` (`npm run build`). Після успішної збірки паралельно запускаються `Unit coverage and integration` і чотири перевірки з таблиці. Для проходження `Quality gates` потрібен успіх збірки та всіх п’яти перевірок.

`Unit coverage and integration` запускає `npm run coverage:unit` і `npm run test:integration` з тимчасовою SQLite. Пороги для `src/modules/*/rules.ts` становлять 98% рядків і 89% гілок. LCOV доступний в артефакті `unit-coverage`.

| Перевірка                | Команда та умова                                                                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Статичні перевірки       | `npm run lint`, `npm run format:check`, `npm run check:boundaries`, `npm run check:test-ownership`. Лінт вимагає нуль попереджень і включає перевірку типів. Prettier перевіряє конфігурацію CI, цей гайд та accessibility spec. |
| Залежності               | `npm audit --audit-level=high` блокує `high` і `critical` та помилки реєстру. Dependabot щотижня перевіряє npm і GitHub Actions.                                                                                                 |
| Секрети                  | Gitleaks перевіряє коміти між базовою та кінцевою ревізіями. Ручний запуск перевіряє всю історію поточної ревізії. У журналі залишаються ID правила, файл, рядок і SHA.                                                          |
| Статичний аналіз безпеки | `Static security analysis` запускає локальні правила та набори Next.js, React і TypeScript. Знахідки й помилки сканування або завантаження правил блокують `Quality gates`.                                                      |

## API та браузерні тести після деплою на тестовий стенд

`API and browser tests` запускається лише після успішного `[DEMO] Deploy to test`. У PR, merge queue, ручних запусках та після прямого push без злитого PR ця джоба пропускається.

Джоба перевіряє SHA-256 архіву релізу, розпаковує його в `.next/standalone` і запускає Playwright локально на runner з окремою SQLite. Smoke, API, браузерна регресія й доступність перевіряються на цій збірці. Звіти та трасування збоїв доступні в `playwright-results`. Знахідки axe-core рівнів `serious` і `critical` за WCAG 2.0/2.1 A та AA блокують цю джобу.

Помилки Playwright позначають запуск workflow як невдалий. Ручне схвалення продакшну доступне незалежно від результатів Playwright.

Для локального запуску встановіть Node.js 22.17+, виконайте `npm ci` та `npx playwright install chromium`. Далі запустіть `npm run build`, `npm run coverage:unit`, `npm run test:integration` і `npm run test:e2e`.

Базове покриття бізнес-правил становить 99,19% рядків і 89,61% гілок. Gitleaks має один виняток за точним відбитком старого пароля синтетичної фікстури, що використовує тимчасову БД.

## Статичний аналіз безпеки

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
4. Після успішної збірки `[DEMO] Deploy to test` імітує розгортання на тестовому стенді. Якщо цей етап завершується помилкою, скасований або пропущений, GitHub не запитує схвалення продакшну.
5. Лише після успішного тестового деплою `[DEMO] Deploy to production` переходить у стан **Waiting**. Одночасно з Playwright запускаються `[DEMO] API tests` і `[DEMO] E2E tests`. Ці дві симуляції лише виводять сценарії в журнал і не впливають на статус workflow.
6. Звірте SHA з PR і перевірте результати CI. У **Review deployments** виберіть `demo-release` та натисніть **Approve and deploy** або **Reject**. Для демонстрації обох варіантів використайте два окремі злиття.
7. Після відхилення кроки продакшн-деплою не стартують. Після одного схвалення завдання завантажує архів цього запуску, перевіряє SHA-256 і розпаковує його на тимчасовому runner. Перезапуск і відповідь `GET /api/health` імітуються в журналі з позначкою `[DEMO]`. Застосунок не запускається, запитів до VPS немає. [Розгортання на VPS](../deploy.md) залишається ручним.

### Одноразове налаштування GitHub

У **Settings → Environments → demo-release** увімкніть **Required reviewers**, додайте викладача або команду й натисніть **Save protection rules**. Для демонстрації однією людиною залиште **Prevent self-review** вимкненим. Щоб навіть адміністратор не міг пропустити схвалення, вимкніть **Allow administrators to bypass configured protection rules**. Секрети середовища не потрібні. [Умови доступності та налаштування GitHub Environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) залежать від тарифу та видимості репозиторію.

Якщо середовища або рев’юерів немає чи GitHub API недоступний, останній крок `Build Linux release` завершується помилкою. Перевірте його журнал і правила середовища, потім натисніть **Re-run failed jobs**. До обов’язкових перевірок PR додавайте лише `Quality gates` з цього workflow, адже рішення про реліз приймається після злиття.
