import {
  test,
  expect,
  login,
  apiLogin,
  origin,
  createCourse,
} from '../support/helpers';

test('root redirects to courses; registration, session persistence and logout over HTTP', { tag: '@smoke' }, async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/courses$/);
  await expect(
    page.getByRole('heading', { name: 'Курси', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Зареєструватися', exact: true })
    .click();
  await page.getByLabel('Ім’я', { exact: true }).fill('Новий Студент');
  await page
    .getByLabel('Email', { exact: true })
    .fill('new-' + Date.now() + '@dojo.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Password123!');
  await page
    .getByRole('button', { name: 'Зареєструватися', exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
  await page.reload();
  await expect(page.getByText('Ви ще не записані на курси.')).toBeVisible();
  const session = (await context.cookies()).find(
    (c) => c.name === 'dojo_session',
  );
  expect(session?.secure).toBe(false);
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe('Lax');
  await page.getByRole('button', { name: 'Вийти', exact: true }).click();
  await expect(page).toHaveURL(/sign-in/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/sign-in/);
});

test('invalid login reports a useful error and exposes no OAuth buttons', async ({
  page,
}) => {
  await page.goto('/sign-in');
  await expect(page.getByText(/Google|GitHub/)).toHaveCount(0);
  await page.getByLabel('Email', { exact: true }).fill('nobody@dojo.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Password123!');
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toHaveText(
    'Неправильний email або пароль',
  );
});

test('admin creates, edits, reorders and deletes a course and its chapters', async ({
  page,
}) => {
  await login(page);
  await page
    .getByRole('link', { name: 'Керування курсами', exact: true })
    .click();
  const title = 'Browser course ' + Date.now();
  await page.getByLabel('Назва курсу', { exact: true }).fill(title);
  await page
    .getByLabel('Опис курсу (Markdown)', { exact: true })
    .fill('A browser-authored course');
  await page.getByLabel('Категорія', { exact: true }).fill('QA');
  await page
    .getByRole('button', { name: 'Створити курс', exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/courses\/[^/]+$/);
  const courseUrl = page.url();
  await page
    .locator('form')
    .filter({
      has: page.getByRole('button', { name: 'Зберегти курс', exact: true }),
    })
    .getByLabel('Опубліковано', { exact: true })
    .check();
  await page
    .getByRole('button', { name: 'Зберегти курс', exact: true })
    .click();
  await expect(page.getByRole('status')).toHaveText('Збережено');
  await page.getByText('Новий розділ', { exact: true }).click();
  await page.getByLabel('Назва розділу', { exact: true }).fill('Chapter A');
  await page
    .getByRole('button', { name: 'Створити розділ', exact: true })
    .click();
  await expect(page).toHaveURL(/chapters/);
  await page
    .getByLabel('Конспект (Markdown)', { exact: true })
    .fill('# Notes\nReadable content');
  await page.getByLabel('Опубліковано', { exact: true }).check();
  await page
    .getByRole('button', { name: 'Зберегти розділ', exact: true })
    .click();
  await expect(page.getByRole('status')).toHaveText('Збережено');
  await page.goto(courseUrl);
  await page.getByText('Новий розділ', { exact: true }).click();
  await page.getByLabel('Назва розділу', { exact: true }).fill('Chapter B');
  await page
    .getByRole('button', { name: 'Створити розділ', exact: true })
    .click();
  await expect(page).toHaveURL(/chapters/);
  await page.goto(courseUrl);
  await page.getByRole('button', { name: '↑ Chapter B', exact: true }).click();
  await expect(page.locator('ol.list li').first()).toContainText('Chapter B');
  await page.getByLabel('Назва курсу', { exact: true }).fill(title + ' edited');
  await page
    .getByRole('button', { name: 'Зберегти курс', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    title + ' edited',
  );
  page.once('dialog', (dialog) => dialog.accept());
  await page
    .getByRole('button', { name: 'Видалити курс', exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/courses$/);
  await expect(
    page.getByRole('link', { name: title + ' edited', exact: true }),
  ).toHaveCount(0);
});
test('student completes quiz, isolated coding and homework with manual review', async ({
  page,
  browser,
}) => {
  await login(page, 'student');
  await page.goto('/courses/demo-playwright');
  await page
    .getByRole('button', { name: 'Записатися на курс', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Перейти до навчання' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Перейти до навчання' }).click();
  await expect(page).toHaveURL(/\/learn\/demo-playwright\//);
  const lessonUrl = page.url();
  await page
    .getByRole('button', { name: 'Позначити як прочитане', exact: true })
    .click();
  await expect(page.getByText('✓ Конспект прочитано')).toBeVisible();
  await page.getByRole('tab', { name: 'Вправи', exact: true }).click();
  await page.getByLabel('Швидкість написання коду').check();
  await page
    .getByRole('button', { name: 'Перевірити відповідь', exact: true })
    .click();
  await expect(
    page.getByText('Відповідь неправильна. Спробуйте ще раз.'),
  ).toBeVisible();
  await page.getByLabel('Відповідність результату очікуванню').check();
  await page
    .getByRole('button', { name: 'Перевірити відповідь', exact: true })
    .click();
  await expect(page.getByText('✓ Правильно!', { exact: true })).toBeVisible();
  // Only the initial port transfer should reach the page's window listener.
  const runnerMessages = await page.evaluateHandle(() => {
    const messages: { origin: string; ports: number; type: string }[] = [];
    window.addEventListener('message', (event) => {
      const runner = document.querySelector<HTMLIFrameElement>(
        'iframe[src^="/code-runner.html"]',
      );
      if (runner && event.source === runner.contentWindow) {
        messages.push({
          origin: event.origin,
          ports: event.ports.length,
          type: typeof event.data,
        });
      }
    });
    return messages;
  });
  await page
    .getByRole('textbox', { name: 'JavaScript', exact: true })
    .fill('function solve(a,b) { return a+b; }');
  await page
    .getByRole('button', { name: 'Запустити тести', exact: true })
    .click();
  await expect(page.getByText('✓ Тест 3', { exact: false })).toBeVisible();
  expect(await runnerMessages.jsonValue()).toEqual([
    { origin: 'null', ports: 1, type: 'string' },
  ]);
  await page
    .getByRole('textbox', { name: 'JavaScript', exact: true })
    .fill('function solve() { while(true){} }');
  await page
    .getByRole('button', { name: 'Запустити тести', exact: true })
    .click();
  await expect(page.locator('main').getByRole('alert')).toHaveText(
    'Час виконання перевищено (5 секунд)',
    { timeout: 8000 },
  );
  await page.getByRole('tab', { name: 'ДЗ', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Відповідь або посилання', exact: true })
    .fill('Three test scenarios');
  await page
    .getByRole('button', { name: 'Надіслати роботу', exact: true })
    .click();
  await expect(
    page.getByText('Очікує перевірки', { exact: true }),
  ).toBeVisible();
  const adminContext = await browser.newContext({ baseURL: origin });
  const admin = await adminContext.newPage();
  await login(admin);
  await admin.goto('/admin/courses/demo-playwright');
  await admin
    .getByText(/Студент · Тестування та перша перевірка · Очікує перевірки/)
    .click();
  await admin
    .getByRole('combobox', { name: 'Рішення', exact: true })
    .selectOption('REVISION');
  await admin
    .getByRole('textbox', { name: 'Коментар', exact: true })
    .fill('Додайте негативний сценарій');
  await admin.getByRole('button', { name: 'Зберегти перевірку' }).click();
  await expect(
    admin.getByText(
      /Студент · Тестування та перша перевірка · Потрібне доопрацювання/,
    ),
  ).toBeVisible();
  await page.reload();
  await page.getByRole('tab', { name: 'ДЗ', exact: true }).click();
  await expect(page.getByText('Додайте негативний сценарій')).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Відповідь або посилання', exact: true })
    .fill('Success, wrong password, empty email');
  await page
    .getByRole('button', { name: 'Надіслати повторно', exact: true })
    .click();
  await expect(
    page.getByText('Очікує перевірки', { exact: true }),
  ).toBeVisible();
  await admin.reload();
  await admin
    .getByText(/Студент · Тестування та перша перевірка · Очікує перевірки/)
    .click();
  await admin
    .getByRole('combobox', { name: 'Рішення', exact: true })
    .selectOption('ACCEPTED');
  await admin.getByRole('button', { name: 'Зберегти перевірку' }).click();
  await expect(
    admin.getByText(/Студент · Тестування та перша перевірка · Зараховано/),
  ).toBeVisible();
  await adminContext.close();
  await page.goto(lessonUrl);
  await page
    .getByRole('link', { name: 'Наступний розділ →', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Позначити як прочитане', exact: true })
    .click();
  await expect(page.getByText('✓ Конспект прочитано')).toBeVisible();
  await page.goto('/dashboard');
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
  await page.goto('/admin/courses');
  await expect(page).toHaveURL(/dashboard/);
});
test('catalog filters and mobile layout remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/courses');
  await page.getByLabel('Пошук', { exact: true }).fill('no-such-course');
  await page.getByRole('button', { name: 'Знайти', exact: true }).click();
  await expect(
    page.getByText('Курсів не знайдено. Спробуйте інший запит.'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Скинути', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Перші кроки в автоматизації' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: 'temp/test-artifacts/mobile-catalog.png',
    fullPage: true,
  });
});

test('catalog filter form follows the URL after reset, Back and Forward', async ({
  page,
}) => {
  const category = 'Автоматизація';
  const search = page.getByLabel('Пошук', { exact: true });
  const select = page.getByRole('combobox', { name: 'Категорія' });
  const submit = page.getByRole('button', { name: 'Знайти', exact: true });
  const reset = page.getByRole('link', { name: 'Скинути', exact: true });
  const expectForm = async (q: string, selected: string) => {
    await expect
      .poll(() => {
        const { pathname, searchParams } = new URL(page.url());
        return [
          pathname,
          searchParams.get('q') ?? '',
          searchParams.get('category') ?? '',
        ];
      })
      .toEqual(['/courses', q, selected]);
    await expect(search).toHaveValue(q);
    await expect(select).toHaveValue(selected);
  };

  await test.step('reset clears values that were not submitted', async () => {
    await page.goto('/courses');
    await search.fill('not submitted');
    await select.selectOption(category);
    await reset.click();
    await expectForm('', '');
  });
  await test.step('Back and Forward after a search', async () => {
    await search.fill('Перші');
    await select.selectOption(category);
    await submit.click();
    await expectForm('Перші', category);
    await page.goBack();
    await expectForm('', '');
    await page.goForward();
    await expectForm('Перші', category);
  });
  await test.step('reset after a search, then Back and Forward', async () => {
    await search.fill('not submitted');
    await reset.click();
    await expectForm('', '');
    await page.goBack();
    await expectForm('Перші', category);
    await page.goForward();
    await expectForm('', '');
  });
});

test('exercise editor keeps an empty starter and shows the example only for a new exercise', async ({
  page,
}) => {
  await login(page);
  const id = await createCourse(page.request, {
    title: 'Empty starter ' + Date.now(),
  });
  const chapter = await page.request.post('/api/courses/' + id + '/chapters', {
    headers: { Origin: origin },
    data: { title: 'Starter chapter', published: true },
  });
  expect(chapter.status()).toBe(201);
  const chapterId = (await chapter.json()).id;
  const exercise = await page.request.post(
    '/api/courses/' + id + '/chapters/' + chapterId + '/exercises',
    {
      headers: { Origin: origin },
      data: {
        title: 'No starter',
        kind: 'CODE',
        prompt: 'Return the argument',
        tests: [{ input: [1], expected: 1 }],
      },
    },
  );
  expect(exercise.status()).toBe(201);
  await page.goto('/admin/courses/' + id + '/chapters/' + chapterId);
  const editor = (summary: string) =>
    page
      .locator('details')
      .filter({ has: page.locator('summary', { hasText: summary }) });
  const starter = 'Стартовий JavaScript — функція solve';
  await editor('Нова вправа').locator('summary').click();
  await expect(
    editor('Нова вправа').getByRole('textbox', { name: starter, exact: true }),
  ).toHaveValue('function solve(a, b) {\n  return a + b;\n}');
  await editor('No starter').locator('summary').click();
  await expect(
    editor('No starter').getByRole('textbox', { name: starter, exact: true }),
  ).toHaveValue('');
  await editor('No starter')
    .getByRole('button', { name: 'Зберегти вправу', exact: true })
    .click();
  await expect(editor('No starter').getByRole('status')).toHaveText(
    'Збережено',
  );
  const data = await page.request.get(
    '/api/admin/courses/' + id + '/chapters/' + chapterId,
  );
  expect((await data.json()).exercises[0].starter).toBe('');
});

test('admin authors an exercise and uploads a downloadable course file', async ({
  page,
}) => {
  await login(page);
  const id = await createCourse(page.request, {
    title: 'Exercise editor ' + Date.now(),
  });
  const created = await page.request.post('/api/courses/' + id + '/chapters', {
    headers: { Origin: origin },
    data: { title: 'Exercise chapter', published: true },
  });
  expect(created.status()).toBe(201);
  const chapterId = (await created.json()).id;
  await page.goto('/admin/courses/' + id + '/chapters/' + chapterId);
  await page.getByText('Нова вправа', { exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Назва вправи', exact: true })
    .fill('Browser quiz');
  await page
    .getByRole('textbox', { name: 'Умова', exact: true })
    .fill('Choose the first option');
  await page
    .getByRole('button', { name: 'Додати вправу', exact: true })
    .click();
  await expect(
    page.locator('summary').filter({ hasText: 'Browser quiz' }),
  ).toBeVisible();
  await page.goto('/admin/courses/' + id + '/chapters/' + chapterId);
  await page.locator('summary').filter({ hasText: 'Browser quiz' }).click();
  await page
    .getByRole('spinbutton', {
      name: 'Правильна відповідь тесту (нумерація від 0)',
      exact: true,
    })
    .first()
    .fill('1');
  await page
    .getByRole('button', { name: 'Зберегти вправу', exact: true })
    .click();
  await expect(page.getByRole('status')).toHaveText('Збережено');
  const data = await page.request.get(
    '/api/admin/courses/' + id + '/chapters/' + chapterId,
  );
  expect((await data.json()).exercises[0].answer).toBe(1);
  page.once('dialog', (d) => d.accept());
  await page
    .getByRole('button', { name: 'Видалити вправу', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Вправи (0)', exact: true }),
  ).toBeVisible();
  await page.goto('/admin/courses/' + id);
  await page.getByLabel('Файл до 5 MB', { exact: true }).setInputFiles({
    name: 'browser-notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Browser attachment'),
  });
  await page.getByRole('button', { name: 'Додати файл', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'browser-notes.txt', exact: true }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page
    .getByRole('link', { name: 'browser-notes.txt', exact: true })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('browser-notes.txt');
  expect(await download.failure()).toBeNull();
  await page.request.delete('/api/courses/' + id, {
    headers: { Origin: origin },
    data: {},
  });
});

test('upload form rejects an empty or oversized file without sending it', async ({
  page,
}) => {
  await login(page);
  const id = await createCourse(page.request);
  await page.goto('/admin/courses/' + id);
  let uploads = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/attachments'))
      uploads++;
  });
  const limit = 5 * 1024 * 1024;
  const input = page.getByLabel('Файл до 5 MB', { exact: true });
  const button = page.getByRole('button', { name: 'Додати файл', exact: true });
  const error = page.locator('p.error');
  const choose = (name: string, size: number) =>
    input.setInputFiles({
      name,
      mimeType: 'text/plain',
      buffer: Buffer.alloc(size, 'a'),
    });
  for (const size of [6 * 1024 * 1024, limit + 1, 0]) {
    // A reload clears the message, so each size has to produce its own.
    await page.reload();
    await choose('rejected.txt', size);
    await button.click();
    await expect(error).toHaveText('Файл має бути від 1 байта до 5 MB');
    await expect(button).toBeEnabled();
    expect(uploads).toBe(0);
  }
  await choose('exact-limit.txt', limit);
  await button.click();
  await expect(
    page.getByRole('link', { name: 'exact-limit.txt', exact: true }),
  ).toBeVisible();
  await expect(error).toHaveCount(0);
  expect(uploads).toBe(1);
  await page.request.delete('/api/courses/' + id, {
    headers: { Origin: origin },
    data: {},
  });
});

test('a network failure shows a Ukrainian error and keeps the input', async ({
  page,
}) => {
  const error = page.locator('p.error');
  const failRequest = async (url: string, buttonName: string) => {
    const button = page.getByRole('button', { name: buttonName, exact: true });
    await page.route(url, (route) => route.abort('internetdisconnected'));
    await button.click();
    await expect(error).toHaveText('Помилка мережі');
    await expect(button).toBeEnabled();
    await page.unroute(url);
  };

  await page.goto('/sign-in');
  const email = page.getByLabel('Email', { exact: true });
  await email.fill('admin@dojo.test');
  await page.getByLabel('Пароль', { exact: true }).fill('Admin-demo-2026!');
  await failRequest('**/api/auth/sign-in', 'Увійти');
  await expect(email).toHaveValue('admin@dojo.test');

  await login(page);
  const id = await createCourse(page.request);
  const post = async (path: string, data: Record<string, unknown>) => {
    const response = await page.request.post('/api/courses/' + id + path, {
      headers: { Origin: origin },
      data,
    });
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  };
  const chapterId = await post('/chapters', {
    title: 'Network chapter',
    published: true,
  });
  const exercises = '/chapters/' + chapterId + '/exercises';
  await post(exercises, {
    title: 'Network quiz',
    kind: 'QUIZ',
    prompt: 'Choose',
    options: ['First', 'Second'],
    answer: 1,
  });
  await post(exercises, {
    title: 'Network code',
    kind: 'CODE',
    prompt: 'Return the argument',
    tests: [{ input: [1], expected: 1 }],
  });

  await page.goto('/admin/courses/' + id);
  const file = page.getByLabel('Файл до 5 MB', { exact: true });
  await file.setInputFiles({
    name: 'kept.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('kept'),
  });
  await failRequest('**/attachments', 'Додати файл');
  await expect(file).toHaveValue(/kept\.txt$/);

  const openExercises = async () => {
    await page.goto('/learn/' + id + '/' + chapterId);
    await page.getByRole('tab', { name: 'Вправи', exact: true }).click();
  };
  await openExercises();
  const option = page.getByLabel('Second', { exact: true });
  await option.check();
  await failRequest('**/attempt', 'Перевірити відповідь');
  await expect(option).toBeChecked();

  await openExercises();
  const code = page.getByRole('textbox', { name: 'JavaScript', exact: true });
  await code.fill('function solve(a) { return a; }');
  await failRequest('**/attempt', 'Запустити тести');
  await expect(code).toHaveValue('function solve(a) { return a; }');
  // The student's own error must not turn into a network error.
  await code.fill("function solve() { throw new TypeError('Failed to fetch'); }");
  await page
    .getByRole('button', { name: 'Запустити тести', exact: true })
    .click();
  await expect(error).toHaveText('Failed to fetch');

  await page.request.delete('/api/courses/' + id, {
    headers: { Origin: origin },
    data: {},
  });
});

test('lesson tabs: arrows move the focus, Enter and Space open a tab', async ({
  page,
}) => {
  await login(page);
  const id = await createCourse(page.request);
  const post = async (path: string, data: Record<string, unknown>) => {
    const response = await page.request.post('/api/courses/' + id + path, {
      headers: { Origin: origin },
      data,
    });
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  };
  const chapterId = await post('/chapters', {
    title: 'Tabs chapter',
    published: true,
    video_url: 'https://example.com/video',
    homework: 'Describe the result',
  });
  await post('/chapters/' + chapterId + '/exercises', {
    title: 'Tabs quiz',
    kind: 'QUIZ',
    prompt: 'Choose',
    options: ['First', 'Second'],
    answer: 1,
  });
  await page.goto('/learn/' + id + '/' + chapterId);

  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const press = (key: string) => page.keyboard.press(key);
  const expectOpen = async (name: string) => {
    await expect(tab(name)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveCount(
      1,
    );
    await expect(
      page.getByRole('tabpanel', { name, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    // Every tab controls exactly one existing panel that points back to it.
    expect(
      await page.getByRole('tab').evaluateAll((tabs) =>
        tabs.map((item) => {
          const panels = document.querySelectorAll(
            '[id="' + item.getAttribute('aria-controls') + '"]',
          );
          return (
            panels.length === 1 &&
            panels[0].getAttribute('role') === 'tabpanel' &&
            panels[0].getAttribute('aria-labelledby') === item.id
          );
        }),
      ),
    ).toEqual([true, true, true, true]);
  };

  // Arrows wrap, Home and End jump; none of them opens a tab.
  await tab('ДЗ').click();
  const answer = page.getByRole('textbox', {
    name: 'Відповідь або посилання',
    exact: true,
  });
  await answer.fill('Unsaved draft');
  await press('Shift+Tab');
  await expect(tab('ДЗ')).toBeFocused();
  for (const [key, name] of [
    ['ArrowRight', 'Вправи'],
    ['ArrowRight', 'Конспект'],
    ['ArrowLeft', 'Вправи'],
    ['ArrowLeft', 'ДЗ'],
    ['Home', 'Конспект'],
    ['End', 'Вправи'],
    ['Home', 'Конспект'],
  ]) {
    await press(key);
    await expect(tab(name)).toBeFocused();
  }
  for (const key of ['Shift+ArrowRight', 'Control+ArrowRight']) {
    await press(key);
    await expect(tab('Конспект')).toBeFocused();
  }
  await expectOpen('ДЗ');

  // One Tab stop: Tab leaves the list, Shift+Tab returns to the open tab.
  await press('Tab');
  await expect(answer).toBeFocused();
  await expect(answer).toHaveValue('Unsaved draft');
  await press('Shift+Tab');
  await expect(tab('ДЗ')).toBeFocused();

  await press('ArrowRight');
  await press('Enter');
  await expectOpen('Вправи');
  await expect(tab('Вправи')).toBeFocused();
  await press('Home');
  await press('Space');
  await expectOpen('Конспект');
  await expect(tab('Конспект')).toBeFocused();
});

test('pending homework is read-only until the admin asks for a revision', async ({
  page,
  browser,
}) => {
  const adminContext = await browser.newContext({ baseURL: origin });
  const admin = adminContext.request;
  await apiLogin(admin);
  const courseId = await createCourse(admin);
  const chapter = await admin.post('/api/courses/' + courseId + '/chapters', {
    headers: { Origin: origin },
    data: {
      title: 'Pending chapter',
      published: true,
      homework: 'Describe the result',
    },
  });
  expect(chapter.status()).toBe(201);
  const chapterId = (await chapter.json()).id as string;

  await login(page, 'student');
  const enrollment = await page.request.post(
    '/api/courses/' + courseId + '/enroll',
    { headers: { Origin: origin } },
  );
  expect(enrollment.status()).toBe(200);
  const submit = (content: string) =>
    page.request.post(
      '/api/courses/' + courseId + '/chapters/' + chapterId + '/homework',
      { headers: { Origin: origin }, data: { content } },
    );
  const panel = page.getByRole('tabpanel', { name: 'ДЗ', exact: true });
  const answer = panel.getByRole('textbox', {
    name: 'Відповідь або посилання',
    exact: true,
  });
  const openHomework = async () => {
    await page.goto('/learn/' + courseId + '/' + chapterId);
    await page.getByRole('tab', { name: 'ДЗ', exact: true }).click();
  };
  const expectPending = async (content: string) => {
    await expect(
      panel.getByText('Очікує перевірки', { exact: true }),
    ).toBeVisible();
    // The source text is shown as is, with its line breaks.
    expect(await panel.locator('.panel').innerText()).toContain(content);
    await expect(panel.locator('.panel').locator('b, em, h1, a')).toHaveCount(0);
    await expect(panel.locator('form')).toHaveCount(0);
    await expect(panel.getByRole('textbox')).toHaveCount(0);
    await expect(panel.getByRole('button')).toHaveCount(0);
  };

  // The form is open while the homework is sent from another tab.
  await openHomework();
  await expect(answer).toBeVisible();
  const first = '# First *answer*\n<b>bold</b> https://example.test/work';
  const created = await submit(first);
  expect(created.status()).toBe(200);
  expect(await created.json()).toEqual({ ok: true });
  await answer.fill('Second answer');
  await panel
    .getByRole('button', { name: 'Надіслати роботу', exact: true })
    .click();
  await expect(panel.getByRole('alert')).toHaveText(
    'Робота вже очікує перевірки',
  );
  await expect(answer).toHaveValue('Second answer');

  const repeated = await submit('Third answer');
  expect(repeated.status()).toBe(409);
  expect(await repeated.json()).toEqual({
    error: 'Робота вже очікує перевірки',
  });
  await openHomework();
  await expectPending(first);

  const player = await page.request.get(
    '/api/courses/' + courseId + '/chapters/' + chapterId,
  );
  const submissionId = (await player.json()).submission.id as string;
  const feedback = '**Add** an edge case\n\n<b>Then</b> rerun the tests';
  const review = await admin.patch(
    '/api/courses/' + courseId + '/reviews/' + submissionId,
    {
      headers: { Origin: origin },
      data: { status: 'REVISION', feedback },
    },
  );
  expect(review.status()).toBe(200);
  await adminContext.close();

  await openHomework();
  await expect(
    panel.getByText('Потрібне доопрацювання', { exact: true }),
  ).toBeVisible();
  // The comment is plain text with its line breaks too.
  expect(await panel.locator('.panel').innerText()).toContain(feedback);
  await expect(answer).toHaveValue(first);
  await answer.fill('Improved answer');
  await panel
    .getByRole('button', { name: 'Надіслати повторно', exact: true })
    .click();
  await expectPending('Improved answer');
});
