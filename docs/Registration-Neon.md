# Registration on Neon dev

Requires hotfix 002, Node.js 24 and the backend dependencies (npm ci).
Run these commands from the repository root containing frontend, services and tools.

1. In Neon select Orquestra / dev / registration_db / orq_registration. The role needs LOGIN and its new password. Turn connection pooling on.
2. Run `node tools/neon-registration.mjs connect`. After the hidden-input prompt, use Copy snippet in Neon and paste the connection string into the terminal. Press Enter. Do not paste the URL into a shell command or share it.
3. When both connection checks pass, run `node tools/neon-registration.mjs deploy`. This applies the existing Registration migration over the direct connection, then exercises the NestJS Registration endpoints over the pooled connection. The test rolls back its synthetic bookings and outbox records.
4. To repeat only the API test, run `node tools/neon-registration.mjs test`. To check connectivity only, use the `check` command.

The tool validates the selected Neon dev endpoint, account, database ownership and database CONNECT permissions before migrating. It does not create or drop databases, reset migrations, modify other services or start RabbitMQ. Connection strings are saved outside the repository under %LOCALAPPDATA%\.orquestra-dev\registration.env on Windows (or ~/.orquestra-dev/registration.env on other platforms). The file is private to the local account; do not share it or copy it into Git. To rotate credentials, repeat connect after resetting the Neon role password.

The existing local demo remains unchanged. This is the first cloud integration checkpoint, using a real NestJS HTTP test against Registration. The full multi-service runtime, event delivery and the remaining services will be connected separately. Use dev only and synthetic data.
