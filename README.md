# PosApp

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.0.5.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Database setup

For a new Supabase database, run `sql/setup_database.sql` first, then run
`sql/migrations/001_gamification.sql` in the Supabase SQL Editor. Apply the migration to
existing databases as well. It adds sale status and idempotency fields, achievement
definitions and award history, and the RPCs used by the app. It does not rewrite sales or
adjust stock; existing sales are treated as completed and their achievements are backfilled.

The current POS has no user accounts, so achievements are shared across the business. Daily
metrics use the `America/Argentina/Buenos_Aires` calendar day. Sales with status `canceled`
are excluded from progress; the application does not currently expose a sale-cancellation
workflow.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
