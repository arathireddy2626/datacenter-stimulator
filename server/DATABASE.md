# MySQL setup

The API uses a MySQL 8 database configured through the root `.env` file. Copy
the database settings from `mysql.env.example` into `.env`, create the configured
database, and run:

```text
npm run db:migrate
npm run db:seed
```

Set `BOOTSTRAP_ADMIN_USERNAME` and `BOOTSTRAP_ADMIN_PASSWORD` before the first
seed to create the initial administrator. The seed stores a scrypt password hash;
it does not create demo accounts. Remove the bootstrap password from `.env`
after the administrator account is created.

For local MySQL development using `caching_sha2_password` without TLS, set
`MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=true` in `.env`. This option is restricted to
loopback hosts and should not be used for remote databases; configure TLS for
remote connections.

After running the migration and seed commands, start the app on the same browser
origin that contains the existing local data. Sign in as the bootstrap
administrator, open **Administration → Accounts & groups**, and choose **Import
local data into MySQL**. The import is additive, can run once, and leaves the
browser copy intact. Imported profiles get random password hashes and require
an administrator to issue a temporary password before users can sign in. Email
outbox contents and passwords are deliberately excluded.

Run the app with `npm run start:all`. The API refuses protected requests unless
MySQL is configured, and the schema migration is explicit so starting the mail
server does not silently alter a database.
