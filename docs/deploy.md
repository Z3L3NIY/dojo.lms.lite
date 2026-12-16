# Розгортання Dojo LMS Lite

Завантажте `dojo-lms-lite-linux-x64` з успішного запуску GitHub Actions на `main`. Для сервера потрібні Linux x64 та Node.js 22.17 або новіший. Архів містить зібраний застосунок і сценарії обслуговування. Каталог даних зберігайте окремо від релізів, щоб оновлення не замінило SQLite.

Розпакуйте архів у каталог релізу під `/opt/dojo-lite`. Створіть системного користувача `dojo` й каталог `/var/lib/dojo-lite`, доступний йому для запису. У `/etc/dojo-lite.env` задайте `APP_URL` для публічного URL стенда та `DATABASE_PATH=/var/lib/dojo-lite/dojo.sqlite`. Для першого запуску задайте власні `SEED_ADMIN_*` і `SEED_STUDENT_*` та виконайте `node --env-file=/etc/dojo-lite.env seed.cjs` від імені користувача `dojo`.

Для нового релізу спрямуйте `/opt/dojo-lite/current` на каталог розпакованого архіву. Встановіть `deploy/dojo-lite.service` у `/etc/systemd/system/`, виконайте `sudo systemctl daemon-reload` та `sudo systemctl enable --now dojo-lite`. Під час наступного оновлення перезапустіть службу командою `sudo systemctl restart dojo-lite`.

Встановіть `deploy/nginx.conf` у `/etc/nginx/conf.d/` і задайте `server_name` вашого стенда. Перевірте конфігурацію через `sudo nginx -t`, перезавантажте Nginx і перевірте стан служби та `GET /api/health` на адресі стенда.

Перед оновленням створіть резервну копію командою `node --env-file=/etc/dojo-lite.env backup.mjs /absolute/path/to/backup.sqlite` з каталогу поточного релізу. Копію зберігайте поза каталогом релізу.
